/**
 * @module app:platform-adapters/resources/semi-structured/save-receipt
 * 职责：半结构化资源保存入口消费原视图分项回执及原批次核验。
 * 边界：业务后置提交、页面状态与独立回读由调用者处理。
 */
import type {DataView} from '@spark-appworks/spark-data'

type ConfirmedSave = Readonly<{verified: boolean; followUpError?: Error}>
type SaveRecordTarget = Readonly<{id: string | number; operation: 'create' | 'update' | 'delete'}>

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
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: []})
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
