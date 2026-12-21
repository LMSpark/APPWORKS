/**
 * @module app:lowcode/resources/database/catalog/object-view-ops
 * 职责：按记录键检查目录行删除状态，暂存删除并单独保存该行。
 * 边界：只处理原视图的目标记录，未确认时保留待核状态，删除确认后另验刷新。
 * AI用途：报告删除结果时区分提交失败、后续处理失败与目录回读失败。
 */
import {queryRecordPresence, type DataSet, type DataView} from '@spark-appworks/spark-data'

/** 只有原提交确认后才保存一次回读目标，未知结果由 DataSet 的原批次持有。 */
const pendingReads = new WeakMap<DataView, Readonly<{
  /** 已确认删除的正式行键。 */
  id: string | number
  /** 回读不得切换执行方或常驻查询范围。 */
  current: () => boolean
}>>()

/** 已经移出选择集的目标只按原视图的唯一待核删除或回读记录恢复。 */
export function pendingCatalogDeletion(view: DataView): string | number | undefined {
  const confirmed = pendingReads.get(view)
  if (confirmed) return confirmed.id
  if (!view.hasUnconfirmedSave) return undefined
  const ids = view.dirtyTracking.pendingDeleteIds
  return ids.size === 1 ? [...ids][0] : undefined
}

/** 确认框只可执行当前阶段的动作，核验和回读均不依赖已从列表移除的行。 */
export function catalogDeletePhase(view: DataView, id: string | number): 'delete' | 'verify' | 'readback' {
  if (pendingReads.get(view)?.id === id) return 'readback'
  return view.hasUnconfirmedSave ? 'verify' : 'delete'
}

export function databaseCatalogCanDeleteRow(view: DataView, id: string | number): boolean {
  if (!String(id).trim() || !view.isIdleQueryResult()) return false
  const matches = view.rows.filter(item => view.getPkKey(item) === id)
  const target = matches[0]
  return !!target && matches.length === 1 && view.deleteActionState(target) === 'enabled'
}

async function confirmDeletion(dataSet: DataSet, view: DataView, id: string | number): Promise<void> {
  const current = view.captureIndependentQuerySource()
  if (!current()) throw Error('删除的目录来源已失效')
  if (view.hasUnconfirmedSave) {
    if (!view.dirtyTracking.isPendingDelete(id)) throw Error('请核验原删除目标')
    const result = await dataSet.verifyRecordSave(view, id)
    if (result.settlement !== 'confirmed') {
      if (result.settlement === 'not-applied') {
        view.discardPendingChanges([id])
        throw Error('已核验原删除未生效，请重新确认')
      }
      throw result.verificationError ?? Error('删除结果尚未确认，请核验原提交')
    }
    pendingReads.set(view, {id, current})
    return
  }
  if (!databaseCatalogCanDeleteRow(view, id)) throw Error('当前不能删除该记录')
  await view.removeRow(id)
  if (!view.dirtyTracking.isPendingDelete(id)) throw Error('原记录未暂存删除')
  const receipt = await dataSet.saveRecord(view, id).catch((cause: unknown) => {
    if (view.hasUnconfirmedSave) throw Error('删除结果尚未确认，请核验原提交，不要重复删除', {cause})
    view.discardPendingChanges([id])
    throw cause
  })
  pendingReads.set(view, {id, current})
  if (receipt.followUpError) throw Error(`删除已确认，后续处理失败：${receipt.followUpError.message}`, {cause: receipt.followUpError})
}

/** 一次只处理确认框中的原键。目录删行回执与本次授权范围内不再可见分开确认。 */
export async function databaseCatalogDeleteRow(dataSet: DataSet, view: DataView, id: string | number): Promise<void> {
  if (view.mutating || view.dataSet !== dataSet || dataSet.getView(view.tableName, view.viewId) !== view) throw Error('原删除视图不可用')
  if (pendingReads.get(view)?.id !== id) await confirmDeletion(dataSet, view, id)
  const proof = pendingReads.get(view)
  try {
    if (proof?.id !== id || !proof.current()) throw Error('原删除范围已变化')
    const result = await view.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw result.error ?? Error(result.message ?? '未完成本次读取')
    if (!proof.current() || view.rows.some(item => view.getPkKey(item) === id)
      || await queryRecordPresence(view, id, 'databaseDeleteReadback')) throw Error('未能确认原记录已从目录移除')
    if (pendingReads.get(view) !== proof || !proof.current()) throw Error('原删除范围已变化')
    pendingReads.delete(view)
  } catch (cause) {
    throw Error(`删除已确认，目录回读失败：${cause instanceof Error ? cause.message : String(cause)}`, {cause})
  }
}
