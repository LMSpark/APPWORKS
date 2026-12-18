/**
 * @module app:views/features/application/application-manager/model/application-save-recovery
 * 职责：核对应用维护的原保存批次，识别只需补办负责人的原始范围。
 * 边界：仅检查原日志与目标，不修改日志、草稿或授权结果。
 * AI用途：区分本次恢复和下一批编辑，避免重复派发或用新草稿核对旧回执。
 */
import type {DataSetSaveJournal, DataView} from '@spark-appworks/spark-data'

/** 仅当唯一未完成分项与负责人原视图、原键一致时，才可独立续办。 */
export function pendingApplicationOwnerBatch(journal: DataSetSaveJournal, owner: DataView, id: string | number | undefined): string | undefined {
  if (journal.completed || !journal.batchId || id === undefined) return undefined
  const outstanding = journal.views.filter(item => item.state !== 'applied')
  const [target] = outstanding
  return outstanding.length === 1 && target?.tableName === owner.tableName && target.viewId === owner.viewId
    && target.ids.length === 1 && target.ids[0] === id ? journal.batchId : undefined
}

/** 只允许原批各分项的结算状态推进，表、视图、来源和原行键必须保持一致。 */
export function assertApplicationRecovery(original: DataSetSaveJournal, result: DataSetSaveJournal, current: DataSetSaveJournal): void {
  const matches = (journal: DataSetSaveJournal) => journal.batchId === original.batchId
    && journal.views.length === original.views.length && original.views.every((item, index) => {
      const next = journal.views[index]
      return next?.tableName === item.tableName && next.viewId === item.viewId && next.owner === item.owner
        && next.resourceType === item.resourceType && next.ids.length === item.ids.length
        && item.ids.every((id, position) => next.ids[position] === id)
    })
  if (!matches(result) || !matches(current) || result.views.some((item, index) =>
    item.state !== current.views[index]?.state || item.confirmedCount !== current.views[index].confirmedCount)) {
    throw Error('原保存批次或办理对象已变化')
  }
}
