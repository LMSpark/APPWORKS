/** @module action-save-receipt */
import { isRecord } from '@spark-appworks/spark-utils'
import type { DataSetSaveChangesResult, DataView } from '@spark-appworks/spark-data'

const counts = ['createdCount', 'savedCount', 'deletedCount', 'appliedEditingRows'] as const

/** 未编辑的目标可省略分项。成功续接前须核对实际返回的视图、失败明细与计数。 */
export function matchesSuccessfulSave(receipt: DataSetSaveChangesResult, targets: ReadonlySet<DataView>): boolean {
  if (!Array.isArray(receipt.viewResults) || !Number.isSafeInteger(receipt.viewCount)
    || receipt.viewCount < receipt.viewResults.length || receipt.viewCount > targets.size
    || !Array.isArray(receipt.failedViews) || receipt.failedViews.length !== 0
    || receipt.failedCount !== 0 || receipt.failedEditingRows !== 0) return false

  const remaining = new Set(Array.from(targets, view => JSON.stringify([view.tableName, view.viewId])))
  const totals = {createdCount: 0, savedCount: 0, deletedCount: 0, appliedEditingRows: 0}
  for (const item of receipt.viewResults) {
    if (!isRecord(item) || typeof item.tableName !== 'string' || typeof item.viewId !== 'string'
      || !remaining.delete(JSON.stringify([item.tableName, item.viewId]))
      || item.failedCount !== 0 || item.failedEditingRows !== 0
      || !Array.isArray(item.failedIds) || item.failedIds.length !== 0
      || !isRecord(item.failedErrors)
      || Object.keys(item.failedErrors).length !== 0) return false
    for (const key of counts) {
      if (!Number.isSafeInteger(item[key]) || item[key] < 0) return false
      totals[key] += item[key]
    }
  }
  return counts.every(key => Number.isSafeInteger(receipt[key]) && receipt[key] === totals[key])
}