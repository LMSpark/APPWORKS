/**
 * @module app:lowcode/project/blueprint-workspace/blueprint-workspace-receipt
 * 职责：蓝图工作区保存回执的无状态核对——批次回执计数完整性与被明确拒绝的原保存日志丢弃。
 * 边界：不持有状态；只读回执与保存日志，唯一写入是丢弃“明确未应用”的原日志。
 * AI用途：检查新增和更新分项是否与原批一致，仅在明确拒绝时丢弃对应日志。
 */
import {readSingleViewSaveReceipt, type DataSet, type DataView} from '@spark-appworks/spark-data'

/** 原 DataSet 保存结果，批量确认需核对各操作计数。 */
export type BlueprintSaveResult = Awaited<ReturnType<DataSet['saveChanges']>>

/** 批次回执计数必须与期望的新增/更新数严格一致且无其他动作，否则判定为不完整。 */
export function assertBlueprintBatchSaveCounts(options:Readonly<{
  result:BlueprintSaveResult
  view:DataView
  expectedCreated:number
  expectedSaved?:number
}>):void{
  const {result,view,expectedCreated,expectedSaved=0}=options
  const receipt = readSingleViewSaveReceipt(result.data, view)
  if (result.success !== true || !receipt || receipt.appliedEditingRows > expectedCreated + expectedSaved
    || receipt.createdCount !== expectedCreated || receipt.savedCount !== expectedSaved || receipt.deletedCount !== 0) {
    throw new Error(`蓝图 DataView 批次回执计数不完整：期望新增 ${expectedCreated}、更新 ${expectedSaved} 且无其他动作`)
  }
}

/** 原保存日志只有一个视图、状态明确为 not-applied 且行集与 ids 完全一致时才丢弃，返回是否已丢弃。 */
export function discardRejectedBlueprintSave(options:Readonly<{
  dataSet:DataSet
  view:DataView
  ids:ReadonlyArray<string|number>
}>):boolean{
  const {dataSet,view,ids}=options
  const {views}=dataSet.saveJournal
  const [receipt]=views
  if(views.length!==1||receipt?.state!=='not-applied'||receipt.tableName!==view.tableName
    ||receipt.viewId!==view.viewId||receipt.ids.length!==ids.length||receipt.ids.some(id=>!ids.includes(id)))return false
  dataSet.discardSaveJournalNotApplied()
  return true
}
