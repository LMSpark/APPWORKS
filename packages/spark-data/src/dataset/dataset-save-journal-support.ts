/**
 * @module @spark-appworks/spark-data:dataset-save-journal-support
 * 职责：合并视图保存结果并整理记录与历史范围。
 * 边界：汇总结果保留来源差异，不补造原次提交证明。
 * AI用途：检查分项保存结果与历史范围之间的对应关系。
 */
import type {
  DataSetSaveChangesResult,
  DataSetSaveChangesViewResult,
  DataRow,
} from '../types'
import type { DataSetHistoryListOptions, DataSetHistoryScope } from './dataset-history'
import type { DataView } from '../data-view/data-view'

/** 用于确定历史记录归属范围的数据来源信息。 */
export type DataSetHistoryScopeSource = {
  /** 区分历史记录所属的数据空间。 */
  dataSetName: string
  /** 限定历史记录所属的页面工具。 */
  pageId?: string | undefined
}

export function emptyDataSetSaveChangesResult(viewCount: number): DataSetSaveChangesResult {
  return {
    viewCount,
    appliedEditingRows: 0,
    failedEditingRows: 0,
    createdCount: 0,
    savedCount: 0,
    deletedCount: 0,
    failedCount: 0,
    failedViews: [],
    viewResults: [],
  }
}

/** 统计真实回执中的成功行，准备的选择范围及无回执的操作不计入。 */
export function confirmedSaveRowCount(receipt?: Pick<DataSetSaveChangesViewResult, 'createdCount' | 'savedCount' | 'deletedCount'>): number {
  return receipt ? receipt.createdCount + receipt.savedCount + receipt.deletedCount : 0
}

export function hasEditingChanges(view: DataView, ids?: Array<string | number>): boolean {
  return ids === undefined
    ? view.hasEditingChanges()
    : ids.some(id => view.hasEditingChanges(id))
}

export function hasPendingChanges(view: DataView, ids?: Array<string | number>): boolean {
  if (ids === undefined) return view.dirtyTracking.hasPendingChanges()
  return ids.some(id =>
    view.dirtyTracking.isDirty(id)
    || view.dirtyTracking.isPendingCreate(id)
    || view.dirtyTracking.isPendingDelete(id)
  )
}

export function toUploadRecord(data: Partial<DataRow>): Record<string, unknown> {
  return { ...data }
}

export function dataRowFromRecord(record: Record<string, unknown>): DataRow {
  return { ...record }
}

export function dataRowFromValue(value: unknown): DataRow {
  return { value }
}

export function toFilterScalar(value: unknown, fieldName: string): string | number | boolean | null {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  throw new Error(`远端关系过滤字段 "${fieldName}" 只支持 string/number/boolean/null 值`)
}

export function mergeViewResult(target: DataSetSaveChangesResult, viewResult: DataSetSaveChangesViewResult): void {
  target.appliedEditingRows += viewResult.appliedEditingRows
  target.failedEditingRows += viewResult.failedEditingRows
  target.createdCount += viewResult.createdCount
  target.savedCount += viewResult.savedCount
  target.deletedCount += viewResult.deletedCount
  target.failedCount += viewResult.failedCount
  if (viewResult.failedCount > 0 || viewResult.failedEditingRows > 0) {
    target.failedViews.push({ tableName: viewResult.tableName, viewId: viewResult.viewId })
  }
  target.viewResults.push(viewResult)
}

export function buildDataSetHistoryScope(
  dataSet: DataSetHistoryScopeSource,
  options?: Pick<DataSetHistoryListOptions, 'scopeId' | 'namespace'>,
): DataSetHistoryScope {
  return {
    dataSetName: dataSet.dataSetName,
    ...(dataSet.pageId !== undefined ? { pageId: dataSet.pageId } : {}),
    ...(options?.scopeId !== undefined ? { scopeId: options.scopeId } : {}),
    ...(options?.namespace !== undefined ? { namespace: options.namespace } : {}),
  }
}

/** 单记录只允许应用零或一行编辑。提供新增映射时必须恰好覆盖原提交，不能补猜正式键。 */
export function matchesSingleRecordReceipt(
  batch: DataSetSaveChangesResult, receipt: DataSetSaveChangesViewResult, id: string | number,
): boolean {
  if (batch.failedCount !== 0 || batch.failedEditingRows !== 0 || batch.failedViews.length !== 0
    || receipt.failedCount !== 0 || receipt.failedEditingRows !== 0
    || receipt.failedIds.length !== 0 || Object.keys(receipt.failedErrors).length !== 0
    || batch.appliedEditingRows !== receipt.appliedEditingRows
    || (receipt.appliedEditingRows !== 0 && receipt.appliedEditingRows !== 1)
    || batch.createdCount !== receipt.createdCount || batch.savedCount !== receipt.savedCount
    || batch.deletedCount !== receipt.deletedCount) return false
  const mappings = receipt.createdIdentities
  if (mappings === undefined) return true
  if (!Array.isArray(receipt.createdIdentities) || mappings.length !== receipt.createdCount) return false
  if (mappings.length === 0) return true
  const mapping = mappings[0]
  if (mappings.length !== 1 || mapping?.submittedId !== id) return false
  const key = mapping.savedId
  return typeof key === 'string' ? key.trim() !== '' : typeof key === 'number' && Number.isFinite(key)
}
