/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-save-scope-delegate
 * 职责：保存范围的解析与前置校验——目标视图归属、按资源关系排序的目标集合、场景模型身份冲突检查，以及保存期间的级联挂起。
 * 边界：不持有保存状态、不派发保存；只经 DataSetSaveHost 读取 DataSet，场景外/内保存的实际写入归 DataSetSaveExecutionDelegate。
 * AI用途：核对保存目标归属和资源依赖顺序，检查执行期间的级联挂起范围。
 */

import type { DataSetSaveChangesOptions } from '../../types'
import type { DataSetSaveChangesTarget } from '../../dataset/dataset-save-journal-types'
import { hasEditingChanges, hasPendingChanges } from '../../dataset/dataset-save-journal-support'
import type { DataTable } from '../../data-table'
import type { DataView } from '../../data-view/data-view'
import type { DataSetSaveHost } from './dataset-save-host'

/** 保存范围委托。 */
export class DataSetSaveScopeDelegate {
  /** @param host 本 DataSet 的窄宿主。 */
  constructor(private readonly host: DataSetSaveHost) {}

  /** 判断待恢复视图是否仍归本空间持有。 */
  ownsSaveRecoveryView(view: DataView): boolean {
    return !this.host.isDestroyed() && !view.destroyed && view.dataSet === this.host.getDataSet() && this.host.getView(view.tableName, view.viewId) === view
  }

  /** 把提交范围解析为视图及行键。 */
  resolveSaveChangesTargets(options?: DataSetSaveChangesOptions): DataSetSaveChangesTarget[] {
    const targets: DataSetSaveChangesTarget[] = []
    const seen = new Set<string>()

    if (options?.views !== undefined) {
      for (const selector of options.views) {
        const viewId = selector.viewId ?? 'default'
        const key = `${selector.tableName}@${viewId}`
        if (seen.has(key)) throw new Error(`DataSet.saveChanges: duplicate view selector "${key}"`)
        const view = this.host.getView(selector.tableName, viewId)
        if (!view) throw new Error(`DataSet.saveChanges: view not found "${key}"`)
        seen.add(key)
        targets.push({ view, ...(selector.ids !== undefined ? { ids: selector.ids } : {}) })
      }
    } else {
      for (const table of Object.values(this.host.getTables())) {
        table.forEachView(view => {
          targets.push({ view })
        })
      }
    }

    const tableOrder = this.getSaveChangesTableOrder()
    targets.sort((a, b) => {
      const tableDiff = (tableOrder.get(a.view.tableName) ?? Number.MAX_SAFE_INTEGER)
        - (tableOrder.get(b.view.tableName) ?? Number.MAX_SAFE_INTEGER)
      if (tableDiff !== 0) return tableDiff
      if (a.view.viewId === b.view.viewId) return 0
      if (a.view.viewId === 'default') return -1
      if (b.view.viewId === 'default') return 1
      return a.view.viewId.localeCompare(b.view.viewId)
    })
    return targets
  }

  private getSaveChangesTableOrder(): Map<string, number> {
    const tableNames = Object.keys(this.host.getTables())
    const children = new Map<string, Set<string>>()
    const inDegree = new Map<string, number>()
    for (const tableName of tableNames) {
      children.set(tableName, new Set())
      inDegree.set(tableName, 0)
    }

    for (const relation of this.host.getResourceRelations() ?? []) {
      if (!children.has(relation.parentTable) || !children.has(relation.childTable)) continue
      if (relation.parentTable === relation.childTable) continue
      const childSet = children.get(relation.parentTable)
      if (!childSet || childSet.has(relation.childTable)) continue
      childSet.add(relation.childTable)
      inDegree.set(relation.childTable, (inDegree.get(relation.childTable) ?? 0) + 1)
    }

    const queue = tableNames.filter(tableName => (inDegree.get(tableName) ?? 0) === 0)
    const ordered: string[] = []
    for (const tableName of queue) {
      ordered.push(tableName)
      for (const childTable of children.get(tableName) ?? []) {
        const nextDegree = (inDegree.get(childTable) ?? 0) - 1
        inDegree.set(childTable, nextDegree)
        if (nextDegree === 0) queue.push(childTable)
      }
    }

    for (const tableName of tableNames) {
      if (!ordered.includes(tableName)) ordered.push(tableName)
    }
    return new Map(ordered.map((tableName, index) => [tableName, index]))
  }

  /** 核对目标是否属于本次场景的可提交范围。 */
  assertScenarioSaveTargets(
    targets: DataSetSaveChangesTarget[],
    mode: NonNullable<DataSetSaveChangesOptions['mode']>,
    options?: DataSetSaveChangesOptions,
  ): void {
    const active = targets.filter(target => hasPendingChanges(target.view, target.ids)
      || ((options?.applyEditingRows ?? true) && hasEditingChanges(target.view, target.ids)))
    if (this.host.getScenarioId() === undefined) {
      if (active.some(target => target.view.dataTable?.modelBinding !== undefined)) {
        throw new Error('DATA_SET_SAVE_IDENTITY: 模型保存必须绑定明确场景')
      }
      return
    }
    if (mode === 'transaction') {
      throw new Error('DATA_SET_SAVE_TRANSACTION_UNSUPPORTED: SPARK save 不提供事务保证')
    }
    const modelIds = new Map<string, DataTable>()
    const modelNames = new Map<string, DataTable>()
    const records = new Map<DataTable, Set<string>>()
    for (const {view, ids} of active) {
      if (view.dataSet !== this.host.getDataSet()) throw new Error('DATA_SET_SAVE_IDENTITY: 保存视图不属于当前场景运行实例')
      const table = view.dataTable, binding = table?.modelBinding
      if (!table || (binding === undefined && (table.resourceType === undefined || table.resourceId === undefined || table.resourceId === ''))) {
        throw new Error(`DATA_SET_SAVE_IDENTITY: ${view.tableName}@${view.viewId} 缺少正式模型或显式资源绑定`)
      }
      const modelId = binding ? JSON.stringify(['model', binding.modelId]) : JSON.stringify(['resource', table.resourceType, table.resourceId])
      const modelName = binding?.modelName ?? table.tableName
      if ((modelIds.has(modelId) && modelIds.get(modelId) !== table)
        || (modelNames.has(modelName) && modelNames.get(modelName) !== table)) {
        throw new Error(`DATA_SET_SAVE_MODEL_CONFLICT: ${modelName} 对应不同 DataTable 身份`)
      }
      modelIds.set(modelId, table)
      modelNames.set(modelName, table)
      const previous = records.get(table) ?? new Set<string>()
      const keys = view.getQuerySaveRowKeys({...(ids === undefined ? {} : {ids}), includeEditingRows: options?.applyEditingRows ?? true})
      if (keys.some(key => key !== '' && previous.has(key))) {
        throw new Error(`DATA_SET_SAVE_MODEL_CONFLICT: ${modelName} 的同一记录不能从多个视图一起保存`)
      }
      keys.forEach(key => previous.add(key))
      records.set(table, previous)
    }
  }

  /** 在处理期间暂停级联联动。 */
  async withCascadeSuspended<T>(work: () => Promise<T>): Promise<T> {
    const views: DataView[] = []
    for (const table of Object.values(this.host.getTables())) {
      table.forEachView((view) => {
        view.cascade.teardownCascade()
        views.push(view)
      })
    }

    try {
      return await work()
    } finally {
      await Promise.resolve()
      for (const view of views) {
        if (!view.destroyed) view.cascade.setupCascade()
      }
    }
  }
}
