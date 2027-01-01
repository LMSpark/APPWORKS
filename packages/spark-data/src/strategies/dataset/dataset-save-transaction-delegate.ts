/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-save-transaction-delegate
 * 职责：DataSet 事务保存——收集各视图变更为事务操作、经事务端点一次提交，并在成功后同步本地脏追踪与新增行身份。
 * 边界：场景保存不提供事务（由 DataSetSaveScopeDelegate 拒绝）；本委托不持有保存状态，只经 DataSetSaveHost 读取共享 HTTP 客户端与保存配置。
 * AI用途：核查事务端点提交的操作集合与成功后同步的新行身份。
 */

import type {
  CrudResult, DataRow, DataSetSaveChangesOptions, DataSetSaveChangesResult, DataSetSaveChangesViewResult,
  DataSetTransactionOperation, DataSetTransactionRequest, DataSetTransactionResponse, HttpEndpoint,
} from '../../types'
import type {
  DataSetSaveChangesTarget, DataSetTransactionOperationPlan, DataSetTransactionViewPlan,
} from '../../dataset/dataset-save-journal-types'
import {
  dataRowFromRecord, emptyDataSetSaveChangesResult, hasEditingChanges, hasPendingChanges, mergeViewResult, toUploadRecord,
} from '../../dataset/dataset-save-journal-support'
import { dataSetAsRecord } from '../../dataset/dataset-config-from-json'
import type { DataView } from '../../data-view/data-view'
import { createCrudService } from '../crud/crud-service'
import type { DataSetSaveHost } from './dataset-save-host'

/** 事务保存委托。 */
export class DataSetSaveTransactionDelegate {
  /** @param host 本 DataSet 的窄宿主。 */
  constructor(private readonly host: DataSetSaveHost) {}

  /** 按事务范围提交已捕获的变更。 */
  async saveChangesInTransaction(
    targets: DataSetSaveChangesTarget[],
    options?: DataSetSaveChangesOptions,
  ): Promise<CrudResult<DataSetSaveChangesResult>> {
    const result = emptyDataSetSaveChangesResult(targets.length)
    const shouldApplyEditingRows = options?.applyEditingRows ?? true
    const viewPlans: DataSetTransactionViewPlan[] = []

    for (const target of targets) {
      const view = target.view
      const shouldApply = shouldApplyEditingRows && hasEditingChanges(view, target.ids)
      const shouldSave = hasPendingChanges(view, target.ids)
      if (!shouldApply && !shouldSave) continue

      const viewResult: DataSetSaveChangesViewResult = {
        tableName: view.tableName,
        viewId: view.viewId,
        appliedEditingRows: 0,
        failedEditingRows: 0,
        createdCount: 0,
        savedCount: 0,
        deletedCount: 0,
        failedCount: 0,
        failedIds: [],
        failedErrors: {},
      }

      if (shouldApply) {
        const applyResult = await view.applyEditingRows(target.ids)
        const applyData = applyResult.data
        viewResult.appliedEditingRows = applyData?.appliedCount ?? 0
        viewResult.failedEditingRows = applyData?.failedCount ?? 0
        if (applyData) {
          viewResult.failedIds.push(...applyData.failedIds)
          Object.assign(viewResult.failedErrors, applyData.failedErrors)
        }
      }

      if (viewResult.failedEditingRows > 0) {
        mergeViewResult(result, viewResult)
        continue
      }

      const operations = this.collectTransactionOperations(view, target.ids, viewResult)
      if (operations.length === 0) {
        mergeViewResult(result, viewResult)
        continue
      }
      viewPlans.push({ viewResult, operations })
    }

    if (result.failedEditingRows > 0) {
      return {
        success: false,
        message: `事务保存中止：编辑态失败 ${result.failedEditingRows}`,
        data: result,
      }
    }

    const operationPlans = viewPlans.flatMap(plan => plan.operations)
    if (operationPlans.length === 0) {
      return {
        success: true,
        message: `保存 ${result.viewResults.length} 个视图：新增 0，更新 0，删除 0`,
        data: result,
      }
    }

    const transaction = this.resolveSaveChangesTransaction(options)
    const request: DataSetTransactionRequest = {
      operations: operationPlans.map(plan => plan.operation),
    }
    if (transaction.requestId !== undefined) request.requestId = transaction.requestId

    const service = createCrudService(
      { transaction: transaction.endpoint },
      this.host.getSharedHttpClient(),
      () => this.host.getRequestTemplateParams(),
    )
    const transactionResult = await service.executeTransaction<DataSetTransactionResponse>(request)
    const transactionError = transactionResult.success === false ? transactionResult.error : undefined
    if (!transactionResult.success || !transactionResult.data) {
      const message = transactionResult.message ?? transactionError?.message ?? '事务提交失败'
      for (const plan of viewPlans) {
        plan.viewResult.createdCount = 0
        plan.viewResult.savedCount = 0
        plan.viewResult.deletedCount = 0
        plan.viewResult.failedCount = plan.operations.length
        plan.viewResult.failedIds.push(...plan.operations.map(op => op.id))
        plan.viewResult.failedErrors['*'] = message
        mergeViewResult(result, plan.viewResult)
      }
      const failure: CrudResult<DataSetSaveChangesResult> = {
        success: false,
        message,
        data: result,
      }
      if (transactionError !== undefined) failure.error = transactionError
      return failure
    }

    this.applySuccessfulTransactionOperations(operationPlans, transactionResult.data)
    for (const plan of viewPlans) mergeViewResult(result, plan.viewResult)
    result.transaction = transactionResult.data

    return {
      success: true,
      message: `事务保存 ${result.viewResults.length} 个视图：新增 ${result.createdCount}，更新 ${result.savedCount}，删除 ${result.deletedCount}`,
      data: result,
    }
  }

  private resolveSaveChangesTransaction(options?: DataSetSaveChangesOptions): {
    endpoint: HttpEndpoint
    requestId?: string
  } {
    const endpoint = options?.transaction?.endpoint ?? this.host.getSaveChangesConfig()?.transaction?.endpoint
    if (!endpoint) {
      throw new Error('DataSet.saveChanges(transaction): transaction endpoint not configured')
    }
    const requestId = options?.transaction?.requestId ?? this.host.getSaveChangesConfig()?.transaction?.requestId
    return requestId === undefined ? { endpoint } : { endpoint, requestId }
  }

  private collectTransactionOperations(
    view: DataView,
    ids: Array<string | number> | undefined,
    viewResult: DataSetSaveChangesViewResult,
  ): DataSetTransactionOperationPlan[] {
    const idFilter = ids !== undefined ? new Set<string | number>(ids) : undefined
    const includesId = (id: string | number): boolean => idFilter === undefined || idFilter.has(id)
    const plans: DataSetTransactionOperationPlan[] = []
    const rowById = new Map<string | number, DataRow>()
    for (const row of view.rows) {
      const rowId = view.getPkKey(row)
      if (rowId !== undefined) rowById.set(rowId, row)
    }
    const pendingCreateRows = new Map<string | number, DataRow>()
    for (const row of view.dirtyTracking.pendingCreateRows) {
      const rowId = view.getPkKey(row)
      if (rowId !== undefined) pendingCreateRows.set(rowId, row)
    }

    for (const id of view.dirtyTracking.pendingCreateIds) {
      if (!includesId(id)) continue
      const row = pendingCreateRows.get(id) ?? rowById.get(id)
      if (!row) throw new Error(`DataSet.saveChanges(transaction): pending create row not found ${view.tableName}@${view.viewId}:${String(id)}`)
      const operation: DataSetTransactionOperation = {
        operationId: this.buildTransactionOperationId('create', view, id),
        tableName: view.tableName,
        op: 'create',
        data: toUploadRecord(view.stripComputedColumns({ ...row })),
      }
      plans.push({ operation, view, id, kind: 'create' })
      viewResult.createdCount++
    }

    for (const id of view.dirtyTracking.dirtyRowIds) {
      if (!includesId(id)) continue
      const row = rowById.get(id)
      if (!row) throw new Error(`DataSet.saveChanges(transaction): dirty row not found ${view.tableName}@${view.viewId}:${String(id)}`)
      const operation: DataSetTransactionOperation = {
        operationId: this.buildTransactionOperationId('update', view, id),
        tableName: view.tableName,
        op: 'update',
        pk: view.buildServerPk(row),
        data: toUploadRecord(view.stripComputedColumns({ ...row })),
      }
      plans.push({ operation, view, id, kind: 'update' })
      viewResult.savedCount++
    }

    for (const id of view.dirtyTracking.pendingDeleteIds) {
      if (!includesId(id)) continue
      const snapshot = view.dirtyTracking.getPendingDeleteSnapshot(id)
      if (!snapshot && view.primaryKey === '_pk') {
        throw new Error('Cannot submit without the original business primary key fields')
      }
      const operation: DataSetTransactionOperation = {
        operationId: this.buildTransactionOperationId('delete', view, id),
        tableName: view.tableName,
        op: 'delete',
        pk: snapshot ? view.buildServerPk(snapshot) : { [view.primaryKey]: id },
      }
      plans.push({ operation, view, id, kind: 'delete' })
      viewResult.deletedCount++
    }

    return plans
  }

  private buildTransactionOperationId(
    kind: DataSetTransactionOperation['op'],
    view: DataView,
    id: string | number,
  ): string {
    return `${view.tableName}@${view.viewId}:${kind}:${String(id)}`
  }

  private applySuccessfulTransactionOperations(
    plans: DataSetTransactionOperationPlan[],
    response: DataSetTransactionResponse,
  ): void {
    const resultByOperationId = new Map<string, unknown>()
    for (const item of response.results ?? []) {
      if (typeof item.operationId === 'string') resultByOperationId.set(item.operationId, item.result)
    }

    for (const plan of plans) {
      const operationId = plan.operation.operationId
      const rawResult = operationId ? resultByOperationId.get(operationId) : undefined
      const serverRow = dataSetAsRecord(rawResult)
      if (plan.kind === 'create') {
        plan.view.dirtyTracking.cancelCreate(plan.id)
        if (serverRow) this.syncTransactionCreatedRow(plan.view, plan.id, dataRowFromRecord(serverRow))
        continue
      }
      if (plan.kind === 'update') {
        plan.view.dirtyTracking.clearDirty(plan.id)
        if (serverRow) plan.view.updateRowById(plan.id, dataRowFromRecord(serverRow))
        continue
      }
      plan.view.dirtyTracking.cancelDelete(plan.id)
    }
  }

  private syncTransactionCreatedRow(view: DataView, localId: string | number, serverRow: DataRow): void {
    const serverId = view.getPkKey(serverRow)
    if (serverId !== undefined && serverId !== localId) {
      view.deleteRowById(localId)
      view.appendRow(serverRow)
      return
    }
    view.updateRowById(localId, serverRow)
  }
}
