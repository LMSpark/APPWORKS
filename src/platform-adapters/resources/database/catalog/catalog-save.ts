/**
 * @module app:platform-adapters/resources/database/catalog/catalog-save
 * 职责：按目录新增的原行回执固定正式键，供库、表目录各自重读。
 * 边界：提交与核验走原 DataSet，临时查询视图只用于原键不在当前页的情况。
 * AI用途：区分新增待核验和新增已确认但目录读取未完成。
 */
import {DataViewFilter, withQueryView, type DataSet, type DataSetSaveChangesViewResult, type DataView} from '@spark-appworks/spark-data'

/** 输入是原草稿键。只有接纳原行的正式映射后才记下回读键。 */
type CatalogCreation = {
  /** 本次新增的本地行键。 */
  readonly id: string | number
  /** 保存确认后重试只读此正式键。 */
  savedId?: string | number
}

/** 未确认时只查原批次。后续处理出错也要先保留新增回执，不得用草稿键替代缺失映射。 */
export async function confirmCatalogCreation(dataSet: DataSet, view: DataView, edit: CatalogCreation): Promise<string | number> {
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

/** 先刷新原目录，未见目标时再向同表的临时视图精确查证。 */
export async function readSavedCatalogRow(view: DataView, id: string | number, label: string): Promise<void> {
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  if (view.rows.filter(row => view.getPkKey(row) === id).length === 1) return
  const keyFields = view.effectivePkFields
  const [keyField] = keyFields
  if (keyField && keyFields.length === 1 && view.dataTable) {
    const found = await withQueryView(view, 'databaseSaveReadback', async verification => {
      verification.configure({filterExpression: DataViewFilter.condition({field: keyField, operator: 'eq', value: id}).toJSON()})
      await verification.refresh()
      if (verification.loadingError) throw verification.loadingError
      return verification.rows.filter(row => verification.getPkKey(row) === id).length === 1
    })
    if (found) return
  }
  throw new Error(`${label}保存回执成功，但重新读取目录未见该记录（${id}），请勿重复提交`)
}
