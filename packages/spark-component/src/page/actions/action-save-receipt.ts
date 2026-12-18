/**
 * @module @spark-appworks/spark-component:page/actions/action-save-receipt
 * 职责：按表名和视图标识核对保存分项、失败明细及总数，供页面判断能否继续成功动作。
 * 边界：只读原数据集日志和本次回执，不派发保存，不把已确认的旧分项重复计入本次结果。
 * AI用途：排查恢复提交时区分原待核视图、已接纳分项与未提交的旁支草稿。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import { DataSet, type DataSetContract, type DataSetSaveChangesResult, type DataView } from '@spark-appworks/spark-data'

const counts = ['createdCount', 'savedCount', 'deletedCount', 'appliedEditingRows'] as const

/** 只核对本次新接纳的记录。同批恢复时扣除早已确认的分项，派发前撤销不会产生确认。 */
export function captureSaveJournal(owner: DataSetContract, targets: ReadonlySet<DataView>): () => Map<string, number | null> | undefined {
  if (!(owner instanceof DataSet)) return () => undefined
  // 扩大选择范围核验原提交时，新日志可能没有原次的确认数。此时只认原待核视图，不能给旁支草稿记成功。
  const recovering = Array.from(targets).filter(view => view.hasUnconfirmedSave)
  const before = owner.saveJournal
  return () => {
    const after = owner.saveJournal
    const confirmed = new Map<string, number | null>()
    for (const [index, item] of after.views.entries()) {
      if (item.state !== 'applied' || item.confirmedCount === 0) continue
      if (before.batchId === after.batchId && before.views[index]?.state === 'applied') continue
      const key = JSON.stringify([item.tableName, item.viewId])
      confirmed.set(key, (confirmed.get(key) ?? 0) + item.confirmedCount)
    }
    for (const view of recovering) {
      const key = JSON.stringify([view.tableName, view.viewId])
      if (!confirmed.has(key)) confirmed.set(key, null)
    }
    // 未结批次占用公开日志时，另一范围的独立提交不会替换它，不能用旧批次断言本次零写入。
    if (confirmed.size === 0 && before.batchId === after.batchId && !after.completed) return undefined
    return confirmed
  }
}

/** 未编辑的目标可省略分项。成功续接前须核对实际返回的视图、失败明细与计数。 */
export function matchesSuccessfulSave(receipt: DataSetSaveChangesResult, targets: ReadonlySet<DataView>, confirmed: Map<string, number | null> | undefined): boolean {
  if (!Array.isArray(receipt.viewResults) || !Number.isSafeInteger(receipt.viewCount)
    || receipt.viewCount < receipt.viewResults.length || receipt.viewCount > targets.size
    || !Array.isArray(receipt.failedViews) || receipt.failedViews.length !== 0
    || receipt.failedCount !== 0 || receipt.failedEditingRows !== 0) return false

  const remaining = new Set(Array.from(targets, view => JSON.stringify([view.tableName, view.viewId])))
  const totals = {createdCount: 0, savedCount: 0, deletedCount: 0, appliedEditingRows: 0}
  for (const item of receipt.viewResults) {
    if (!isRecord(item) || typeof item.tableName !== 'string' || typeof item.viewId !== 'string'
      || item.failedCount !== 0 || item.failedEditingRows !== 0
      || !Array.isArray(item.failedIds) || item.failedIds.length !== 0
      || !isRecord(item.failedErrors)
      || Object.keys(item.failedErrors).length !== 0) return false
    for (const key of counts) {
      if (!Number.isSafeInteger(item[key]) || item[key] < 0) return false
      totals[key] += item[key]
    }
    const identity = JSON.stringify([item.tableName, item.viewId])
    if (!remaining.delete(identity)) return false
    const expected = confirmed?.get(identity)
    const actual = item.createdCount + item.savedCount + item.deletedCount
    if (confirmed && (expected === null ? actual === 0 : (expected ?? 0) !== actual)) return false
    confirmed?.delete(identity)
  }
  return (confirmed?.size ?? 0) === 0 && counts.every(key => Number.isSafeInteger(receipt[key]) && receipt[key] === totals[key])
}
