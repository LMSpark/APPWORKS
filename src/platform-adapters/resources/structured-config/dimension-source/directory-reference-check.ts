/**
 * @module app:lowcode/resources/structured-config/dimension-source/directory-reference-check
 * 职责：按维度目录原代码和正式行键确认删除前的正式引用。
 */
import type {DataRow, DataSet, DataView} from '@spark-appworks/spark-data'
import {requireView} from './view-support'

type DirectoryReference = Readonly<{
  modelName: string
  viewId: string
  queryContext: DataView['queryContext']
  message: string
}>

type DirectoryIdentity = Readonly<{id: string | number; codeField: string; code: string}>

async function assertOriginalDirectoryRecord(view: DataView, original: DirectoryIdentity, assertCurrent: () => void): Promise<void> {
  assertCurrent()
  const {id, codeField, code} = original
  const key = view.primaryKey
  const probe = view.createQueryView(`dimensionDirectory_${crypto.randomUUID()}`)
  try {
    probe.queryContext = {...view.queryContext}
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields: [key, codeField]}
    const result = await probe.loadFromServer({page: 1, pageSize: 2, filter: {field: key, operator: 'eq', value: id}})
    assertCurrent()
    const row = probe.rows[0]
    if (!result.success || probe.countReported !== true || probe.rows.length !== 1 || probe.total !== 1
      || probe.nextPageAvailable === true || row?.[key] !== id || probe.getPkKey(row) !== id) {
      throw Error('无法重新确认唯一原目录记录', {cause: result.error ?? probe.loadingError})
    }
    probe.captureReadRow(row, [key, codeField])()
    if (row[codeField] !== code) throw Error('原目录编码已变化，请重新打开该记录')
    if (probe.deleteActionState(row) !== 'enabled') throw Error('当前原目录记录不允许删除')
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}

async function assertReferenceAbsent(dataSet: DataSet, reference: DirectoryReference, assertCurrent: () => void): Promise<void> {
  assertCurrent()
  const {modelName, viewId, queryContext, message} = reference
  const template = requireView(dataSet, modelName, viewId)
  if (template.dataTable?.modelBinding?.modelName !== modelName) throw Error('维度目录引用模型身份不一致')
  const probe = template.createQueryView(`dimensionReference_${crypto.randomUUID()}`)
  try {
    probe.queryContext = queryContext
    probe.queryConfig = {...probe.queryConfig, cacheType: 'none'}
    const result = await probe.requestRefresh({defer: false})
    assertCurrent()
    if (!result.success || result.refreshStatus !== 'read') {
      throw Error('无法确认原目录引用', {cause: result.error ?? probe.loadingError})
    }
    probe.captureReadResult()()
    if (probe.rows.length > 0) throw Error(message)
    if (probe.countReported !== true || probe.total !== 0 || probe.nextPageAvailable === true) throw Error('无法确认原目录引用')
  } finally {
    if (!probe.destroyed) probe.dataTable?.destroyView(probe.viewId)
  }
}

/** 复用正式引用视图的筛选，仅接纳当前执行域可证明的精确空结果。 */
export async function assertDimensionDirectoryUnreferenced(
  view: DataView, row: DataRow, assertCurrent: () => void,
): Promise<void> {
  const dataSet = view.dataSet, model = view.dataTable?.modelBinding?.modelName
  const definition = model === 'Bil_Dimension_Definition'
  if (!dataSet || (!definition && model !== 'Bil_Dimension_Biz_Category')) throw Error('维度目录删除模型未登记')
  const field = definition ? 'definition_code' : 'biz_category_code'
  const code = row[field], id = view.getPkKey(row)
  if (view.primaryKey !== (definition ? 'id' : 'rowid') || typeof code !== 'string' || !code.trim() || id === undefined) {
    throw Error('缺少原目录记录编码或正式主键')
  }
  const assertRow = view.captureReadRow(row, [view.primaryKey, field])
  const check = () => {assertCurrent(); assertRow()}
  await assertOriginalDirectoryRecord(view, {id, codeField: field, code}, check)
  const references: readonly DirectoryReference[] = definition ? [
    {modelName: 'Bil_Dimension_Source_Mapping', viewId: 'byDefinition',
      queryContext: {definitionId: String(id), definitionCode: code}, message: '该维度已被来源映射引用，不能删除'},
    {modelName: 'Bil_Dimension_Rule_Result', viewId: 'byDimCode',
      queryContext: {dimCode: code}, message: '该维度已被规则结果引用，不能删除'},
  ] : [
    {modelName: 'Bil_Dimension_Rule', viewId: 'byCategory',
      queryContext: {bizCategory: code}, message: '该业务分类已被规则引用，不能删除'},
    {modelName: 'Bil_Dimension_Rule_Template', viewId: 'byCategory',
      queryContext: {bizCategory: code}, message: '该业务分类已被事件合同引用，不能删除'},
  ]
  for (const reference of references) await assertReferenceAbsent(dataSet, reference, check)
}
