/**
 * @module @spark-appworks/spark-reference-data:dimension-collection
 * 职责：核维度来源子集合的父键、同层名称及同绑定父候选，限定后续编辑可沿用的原查询。
 * 边界：只核当前可读的绑定，模型归属和字段身份由宿主按节点正式模型另核。
 * AI用途：把来源选择、提交前复查和已保存绑定重开的集合判断保持一致。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {inspectDimensionHierarchy} from './dimension-hierarchy'

/** 只在所属来源绑定中解释父子关系。 */
type CollectionLink = Readonly<{
  /** 来源集合的原键。 */
  id: string
  /** 所属绑定，禁止跨绑定选父项。 */
  binding_id: string
  /** 已显式填写的父集合键或无父项的空串。 */
  parent_collection_id: string
  /** 名称限同一父级内唯一。 */
  collection_name: string
}>

const reserved = new Set(['__proto__', 'prototype', 'constructor'])
const model = 'Bil_Dimension_Source_Collection'
const indexFields = ['id', 'binding_id', 'collection_name', 'source_model_meta_name', 'sort_no'] as const

function hasBindingScope(view: DataView, bindingId: string): boolean {
  const filter = view.filterExpression
  if (!filter || !('field' in filter) || filter.field !== 'binding_id' || filter.operator !== 'eq') return false
  const param = filter.value
  return param !== null && typeof param === 'object' && 'Type' in param && param['Type'] === 'GetInputParam'
    && param['ParamName'] === 'bindingId' && Object.keys(param).length === 2 && !view.scopeFilter
    && view.queryContext['bindingId'] === bindingId && view.dataTable?.modelBinding?.modelName === model && view.primaryKey === 'id'
}

function readableRows(view: DataView, bindingId: string, fields: readonly string[]): Map<string | number, DataRow> {
  if (!hasBindingScope(view, bindingId) || !view.isIdleQueryResult() || !view.isCompleteResult()) {
    throw Error('来源集合查询范围不符或未读全')
  }
  const rows = new Map<string | number, DataRow>()
  for (const row of view.rows) {
    view.captureReadRow(row, fields)
    const key = view.getPkKey(row)
    if (key === undefined || row['id'] !== key || rows.has(key)) throw Error('来源集合身份不唯一')
    if (row['binding_id'] !== bindingId) throw Error('来源集合绑定归属不符')
    rows.set(key, row)
  }
  return rows
}

function code(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim()
}

/** 来源绑定所属的集合结构与父候选。所有检查都在调用方已授权的原视图内执行。 */
export class DimensionSourceCollections {
  /** 保护未编辑的父链、模型和关联字段，提交后须连同原键一起回读。 */
  static readonly fields = Object.freeze([...indexFields, 'parent_collection_id', 'source_model_id', 'parent_key_field_id',
    'parent_key_field_name', 'child_key_field_id', 'child_key_field_name', 'child_pk_field_id', 'child_pk_field_name'])

  /** 编辑中的集合允许待填名称，列规则最终判必填。父项必须存在于本次未删除行内。 */
  static validate(collections: readonly CollectionLink[], bindingId: string): void {
    const parents = new Map<string, string | null>(), names = new Set<string>()
    for (const {id, binding_id, parent_collection_id: parent, collection_name: name} of collections) {
      if (!code(id) || parents.has(id)) throw Error('来源集合身份缺失或重复')
      if (!code(bindingId) || binding_id !== bindingId) throw Error('来源集合绑定归属不符')
      if (parent !== '' && !code(parent)) throw Error('来源集合的父集合身份无效')
      parents.set(id, parent === '' ? null : parent)
      if (reserved.has(name.toLowerCase())) throw Error(`来源集合名称不能使用 ${name}`)
      const sibling = `${parent}\u0000${name}`
      if (name && names.has(sibling)) throw Error(`同层来源集合名称重复：${name}`)
      names.add(sibling)
    }
    const {issue} = inspectDimensionHierarchy(parents)
    if (issue?.kind === 'missing') throw Error('来源集合的父集合不存在于本次可读范围')
    if (issue) throw Error(`来源集合关系存在环：${issue.key}`)
  }

  /** 只接受原绑定完整查询或据其建立的同范围临时查询。缺列或遮蔽不能按无父项处理。 */
  static checkRows(view: DataView, bindingId: string): void {
    const rows = readableRows(view, bindingId, this.fields)
    const links: CollectionLink[] = []
    for (const [id, row] of rows) {
      const parent = row['parent_collection_id'], name = row['collection_name']
      if (parent !== null && parent !== '' && !code(parent)) throw Error('来源集合的父集合身份缺失或无效')
      if (!code(name) || !code(row['source_model_meta_name']) || !code(row['source_model_id'])) throw Error('来源集合名称或模型身份缺失')
      links.push({id: String(id), binding_id: bindingId, parent_collection_id: parent ?? '', collection_name: name})
    }
    this.validate(links, bindingId)
  }

  /** 逐原键核对正式明细与父候选。任一视图被替换后，旧绑定不得继续交给事件或协议。 */
  static capture(details: DataView, parents: DataView, bindingId: string): () => void {
    const data = details.dataSet
    if (!data || parents.dataSet !== data || data.getView(model, 'byBinding') !== details
      || data.getView(model, 'parentsByBinding') !== parents) throw Error('来源集合视图不属于同一绑定空间')
    this.checkRows(details, bindingId)
    const candidates = readableRows(parents, bindingId, indexFields)
    if (candidates.size !== details.rows.length) throw Error('父集合候选未覆盖本次来源集合')
    for (const row of details.rows) {
      const key = details.getPkKey(row)
      const other = key === undefined ? undefined : candidates.get(key)
      if (!other || indexFields.some(field => row[field] === undefined || !Object.is(row[field], other[field]))) {
        throw Error('父集合候选与当前来源集合不一致，请重新读取')
      }
    }
    const detailScope = details.captureReadResult(), parentScope = parents.captureReadResult()
    return () => {
      try {detailScope(); parentScope()}
      catch (cause) {throw Error('来源集合或父集合候选已变化，请重新选择来源', {cause})}
    }
  }
}
