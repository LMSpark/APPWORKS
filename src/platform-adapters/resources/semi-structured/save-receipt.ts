/**
 * @module app:platform-adapters/resources/semi-structured/save-receipt
 * 职责：半结构化资源保存入口消费原视图分项回执及原批次核验。
 * 边界：业务后置提交、页面状态与独立回读由调用者处理。
 * AI用途：识别文件、JSON、Excel 和 PDF 的共用提交入口，区分原回执核验、明确未应用以及已确认后的处理失败。
 */
import type {DataView} from '@spark-appworks/spark-data'

/** 已确认的本次保存。调用方据此识别结果来自普通提交还是原批次核验。 */
type ConfirmedSave = Readonly<{
  /** 是否经过原未确认批次的核验并接纳原回执。 */
  verified: boolean
  /** 已确认保存后的后续处理错误。调用方可处理后续事项，仍须保留原确认。 */
  followUpError?: Error
}>
/** 由调用方从同一正式视图指定的原记录及预期操作。 */
type SaveRecordTarget = Readonly<{
  /** 原视图使用的正式行键。新增时使用该视图当前记录的暂存键。 */
  id: string | number
  /** 预期新增、更新或删除。回执须确认对应的实际操作。 */
  operation: 'create' | 'update' | 'delete'
  /** 与正式分配关联的业务保存，不能用同值现态代替原请求终态。 */
  requireOriginalReceipt?: true
}>

/** 接纳本视图或指定行操作的回执，结果未知时只核验原 DataSet 批次。 */
export async function settleSemiStructuredSave(view: DataView, record?: SaveRecordTarget): Promise<ConfirmedSave> {
  const dataSet = view.dataSet
  if (!dataSet) throw new Error('保存缺少原数据空间')
  if (view.hasUnconfirmedSave) {
    const {batchId, views} = dataSet.saveJournal
    const original = views.find(item => item.tableName === view.tableName && item.viewId === view.viewId && item.state === 'unknown')
    if (!batchId || !original || record && (original.ids.length !== 1 || original.ids[0] !== record.id)) {
      throw new Error('请通过原保存入口核验结果')
    }
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: [],
      ...(record?.requireOriginalReceipt ? {requireOriginalReceipt: true} : {})})
    if (result.settlement === 'confirmed') return {verified: true}
    const cause = result.verificationError ?? result.journal.originalError
    if (result.settlement === 'not-applied') {
      dataSet.releaseSettledSaveJournal(batchId)
      throw new Error('原保存明确未生效，已保留草稿，请重新确认保存', {cause})
    }
    throw cause ?? new Error('原保存批次尚未完整确认')
  }

  if (record) {
    const {id, operation} = record
    const creating = view.dirtyTracking.isPendingCreate(id)
    const deleting = view.dirtyTracking.isPendingDelete(id)
    if (operation === 'create' && !creating) throw new Error('本次未提交目录新增')
    if (operation === 'delete' && !deleting) throw new Error('本次未提交删除')
    if (operation === 'update' && (creating || deleting)) throw new Error('原记录已不属于存量编辑')
    const receipt = await dataSet.saveRecord(view, id)
    const count = {create: receipt.createdCount, update: receipt.savedCount, delete: receipt.deletedCount}[operation]
    if (count !== 1) throw new Error('没有取得原记录的操作回执')
    return {verified: false, ...(receipt.followUpError ? {followUpError: receipt.followUpError} : {})}
  }

  const result = await dataSet.saveView(view)
  if (result.state === 'confirmed') return {verified: false}
  if (result.state === 'not-submitted') throw new Error('本次未提交变更')
  if (result.state === 'follow-up-failed') return {verified: false, followUpError: result.error}
  if (result.state === 'partial') throw new Error(`部分变更已确认：${result.error.message}`, {cause: result.error})
  throw result.error
}
