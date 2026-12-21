/**
 * @module app:platform-adapters/resources/database/catalog/catalog-save
 * 职责：按原行回执固定正式键，供服务器、库、表目录重读。
 * 边界：提交与核验走原 DataSet，临时查询视图只用于原键不在当前页的情况。
 * AI用途：区分新增待核验和新增已确认但目录读取未完成。
 */
import {queryRecordPresence, type DataSet, type DataSetSaveChangesViewResult, type DataView} from '@spark-appworks/spark-data'

/** 从原操作键开始，只有接纳原行的对应回执后才记录回读键。 */
type CatalogSave = {
  /** 新增草稿或原查询记录的键。 */
  readonly id: string | number
  /** 保存确认后重试只读此正式键。 */
  savedId?: string | number
}

/** 未确认时只查原批次。后续处理出错也要先保留新增回执，不得用草稿键替代缺失映射。 */
export async function confirmCatalogCreation(dataSet: DataSet, view: DataView, edit: CatalogSave): Promise<string | number> {
  if (edit.savedId !== undefined) return edit.savedId
  const id = edit.id
  let detail: Readonly<DataSetSaveChangesViewResult> | undefined
  let followUpError: Error | undefined
  if (view.hasUnconfirmedSave) {
    const verification = await dataSet.verifyRecordSave(view, id)
    if (verification.settlement !== 'confirmed') {
      throw verification.verificationError ?? verification.journal.originalError ?? Error('目录新增仍未确认')
    }
    if (verification.confirmedViewResults?.length === 1) detail = verification.confirmedViewResults[0]
  } else {
    if (!view.dirtyTracking.isPendingCreate(id)) throw Error('原新增草稿已变化，请核对原回执')
    const receipt = await dataSet.saveRecord(view, id)
    detail = receipt.viewResults[0]
    followUpError = receipt.followUpError
  }
  const mapping = detail?.createdIdentities?.[0]
  if (detail?.tableName !== view.tableName || detail.viewId !== view.viewId || detail.createdCount !== 1
    || detail.savedCount !== 0 || detail.deletedCount !== 0 || detail.createdIdentities?.length !== 1
    || mapping?.submittedId !== id
    || (typeof mapping.savedId === 'string' ? !mapping.savedId.trim() : !Number.isFinite(mapping.savedId))) {
    throw Error('目录新增回执缺少原行对应的正式键')
  }
  edit.savedId = mapping.savedId
  if (followUpError) throw Error(`新增已确认，后续处理失败：${followUpError.message}`, {cause: followUpError})
  return mapping.savedId
}

/** 更新只接受原记录回执。已确认的后续失败只重读，核验过程中出现的新草稿留在原视图。 */
export async function saveCatalogUpdate(dataSet: DataSet, view: DataView, edit: CatalogSave): Promise<void> {
  if (view.dataSet !== dataSet || dataSet.getView(view.tableName, view.viewId) !== view) throw Error('目录实例已变化')
  if (edit.savedId === undefined) {
    if (view.hasUnconfirmedSave) {
      const result = await dataSet.verifyRecordSave(view, edit.id)
      if (result.settlement !== 'confirmed') throw result.verificationError ?? result.journal.originalError ?? Error('原目录编辑未确认')
      edit.savedId = edit.id
      if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) return
    } else {
      const receipt = await dataSet.saveRecord(view, edit.id)
      edit.savedId = edit.id
      if (receipt.followUpError) throw Error(`编辑已确认，后续处理失败：${receipt.followUpError.message}`, {cause: receipt.followUpError})
    }
  }
  try {
    await readSavedCatalogRow(view, edit.savedId, '目录')
  } catch (cause) {
    throw Error(`编辑已确认，目录回读失败：${cause instanceof Error ? cause.message : String(cause)}`, {cause})
  }
}

/** 先刷新原目录，未见目标时再向同表的临时视图精确查证。 */
export async function readSavedCatalogRow(view: DataView, id: string | number, label: string): Promise<void> {
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  if (view.isIdleQueryResult() && view.rows.filter(row => view.getPkKey(row) === id).length === 1) return
  if (await queryRecordPresence(view, id, 'databaseSaveReadback')) return
  if (label === '注册服务器') throw Error(`注册已被后端接纳，但重新读取目录未见该服务器（${id}），请勿重复注册`)
  throw new Error(`${label}保存回执成功，但重新读取目录未见该记录（${id}），请勿重复提交`)
}
