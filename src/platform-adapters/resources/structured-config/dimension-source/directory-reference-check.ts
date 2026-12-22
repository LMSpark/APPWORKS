/**
 * @module app:lowcode/resources/structured-config/dimension-source/directory-reference-check
 * 职责：以原查询的可读身份和定义版本复核目录删除。
 * 边界：仅核当前人可查的正式引用，最终删除和并发条件由服务裁决。
 * AI用途：确认前捕获原行，确认后先核引用，再按原键检查目标与当次删除许可。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {withQueryView} from '@spark-appworks/spark-data'
import {DimensionDefinitionVersion} from '@spark-appworks/spark-reference-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {captureSourceReadScope, readDimensionReference} from './source-readback'
import {formalBit, requireView, text} from './view-support'

/** 已登记的四个引用查询，筛选仍从原场景读取。 */
type DirectoryReference = Readonly<{
  /** 正式引用模型名。 */
  modelName: string
  /** 该模型中负责检查引用的命名视图。 */
  viewId: 'byDefinition' | 'byDimCode' | 'byCategory'
  /** 本次原键和编码对应的输入。 */
  queryContext: DataView['queryContext']
  /** 存在引用时说明具体来源。 */
  message: string
}>

/** 只为本次确认保留显示文本和复核操作，不传递原行权限。 */
type DirectoryDeletion = Readonly<{
  /** 从可读原查询取得的目标名称和编码。 */
  label: string
  /** 同一确认窗口关闭后、暂存前调用。 */
  verify: () => Promise<void>
}>

function usesInput(filter: DataView['filterExpression'], field: string, param: string): boolean {
  if (!filter || !('field' in filter) || filter.field !== field || filter.operator !== 'eq') return false
  const value = filter.value
  return isRecord(value) && value['Type'] === 'GetInputParam' && value['ParamName'] === param && Object.keys(value).length === 2
}

/** 映射须按键或编码命中。附加条件或缺任一分支都会把局部空集误当成无引用。 */
function coversReference(view: DataView, reference: DirectoryReference): boolean {
  const filter = view.filterExpression
  if (view.scopeFilter || view.dataTable?.modelBinding?.modelName !== reference.modelName || !filter) return false
  if (reference.viewId === 'byCategory') return usesInput(filter, 'biz_category', 'bizCategory')
  if (reference.viewId === 'byDimCode') return usesInput(filter, 'dim_code', 'dimCode')
  if (!('logic' in filter) || filter.logic !== 'or' || filter.filters.length !== 2) return false
  return filter.filters.some(item => usesInput(item, 'target_definition_id', 'definitionId'))
    && filter.filters.some(item => usesInput(item, 'target_definition_code', 'definitionCode'))
}

/** 只查本笔删除涉及的引用视图，不刷新目录或其他常驻视图。 */
function directoryReferences(definition: boolean, id: string | number, code: string): readonly DirectoryReference[] {
  return definition ? [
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
}

/** 按正式键重读目标，复用原视图的执行域和查询能力。 */
type DirectoryProbe = Readonly<{
  /** 原查询视图。 */
  view: DataView
  /** 本次确认的正式原生主键。 */
  id: string | number
  /** 与原行一致的核对字段。 */
  fields: string[]
  /** 核对原窗口、原行和全部引用视图。 */
  check: () => void
  /** 比较本次确认内容与最新可读原行。 */
  compare: (row: DataRow) => void
}>

async function assertOriginalDirectoryRecord({view, id, fields, check, compare}: DirectoryProbe): Promise<void> {
  check()
  const key = view.primaryKey
  await withQueryView(view, 'dimensionDirectory', async probe => {
    probe.queryContext = {...view.queryContext}
    probe.queryConfig = {...probe.queryConfig, allPages: false, pagination: 'paged', cacheType: 'none', fields}
    const result = await probe.loadFromServer({page: 1, pageSize: 2, filter: {field: key, operator: 'eq', value: id}})
    check()
    const row = probe.rows[0]
    if (!result.success || !probe.isCompleteResult(1) || row?.[key] !== id || probe.getPkKey(row) !== id) {
      throw Error('无法重新确认唯一原目录记录', {cause: result.error ?? probe.loadingError})
    }
    probe.captureReadRow(row, fields)()
    compare(row)
    if (probe.deleteActionState(row) !== 'enabled') throw Error('当前原目录记录不允许删除')
  })
}

/** 确认期间不发请求。核对版本一致性时不附加启用条件，历史记录仍按原删除许可处理。 */
export function captureDimensionDirectoryDeletion(view: DataView, row: DataRow, assertCurrent: () => void): DirectoryDeletion {
  assertCurrent()
  const dataSet = view.dataSet, model = view.dataTable?.modelBinding?.modelName
  const definition = model === 'Bil_Dimension_Definition'
  if (!dataSet || (!definition && model !== 'Bil_Dimension_Biz_Category')) throw Error('维度目录删除模型未登记')
  const field = definition ? 'definition_code' : 'biz_category_code'
  const nameField = definition ? 'definition_name' : 'biz_category_name'
  const fields = [view.primaryKey, field, nameField, 'status']
  if (definition) fields.push('version_no', 'effective_from', 'effective_to')
  const assertRow = view.captureReadRow(row, fields)
  const code = row[field], id = view.getPkKey(row), name = row[nameField], status = formalBit(row['status'])
  if (view.primaryKey !== (definition ? 'id' : 'rowid') || typeof code !== 'string' || !code.trim() || id === undefined || row[view.primaryKey] !== id) {
    throw Error('缺少原目录记录编码或正式主键')
  }
  if (status === undefined) throw Error('原目录状态无法确认')
  const version = definition ? DimensionDefinitionVersion.read(row, '原目录') : undefined
  const compare = (fresh: DataRow) => {
    if (fresh[field] !== code) throw Error('原目录编码已变化，请重新打开该记录')
    if (fresh[nameField] !== name) throw Error('原目录名称已变化，请重新打开该记录')
    if (formalBit(fresh['status']) !== status) throw Error('原目录状态已变化，请重新打开该记录')
    version?.assertUnchanged(fresh, '原目录')
  }
  const references = directoryReferences(definition, id, code).map(reference => {
    const template = requireView(dataSet, reference.modelName, reference.viewId)
    return {reference, template, assertScope: captureSourceReadScope(template)}
  })
  const check = () => {
    assertCurrent()
    assertRow()
    if (view.deleteActionState(row) !== 'enabled') throw Error('当前原目录记录不允许删除')
    for (const {reference, template, assertScope} of references) {
      if (requireView(dataSet, reference.modelName, reference.viewId) !== template || !coversReference(template, reference)) {
        throw Error('无法确认原目录引用范围，请核对场景视图')
      }
      assertScope()
    }
  }
  const verify = async () => {
    for (const {reference, template} of references) {
      await readDimensionReference({template, queryContext: reference.queryContext, assertCurrent: check, failure: '无法确认原目录引用'}, probe => {
        if (!coversReference(probe, reference)) throw Error('无法确认原目录引用范围')
        if (probe.rows.length > 0) throw Error(reference.message)
        if (!probe.isCompleteResult(0)) throw Error('无法确认原目录引用')
      })
    }
    await assertOriginalDirectoryRecord({view, id, fields, check, compare})
    check()
  }
  const label = text(name) ? `${text(name)}（${code}）` : code
  return {label: version ? `${label} 第 ${version.revision} 版` : label, verify}
}
