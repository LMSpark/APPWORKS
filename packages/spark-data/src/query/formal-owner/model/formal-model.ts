/**
 * @module @spark-appworks/spark-data:query/formal-owner/model/formal-model
 * 职责：描述正式模型、字段、来源及投影所需的登记信息。
 * 边界：模型名称和来源标识不能代替行身份或本次查询许可。
 * AI用途：核对来源字段怎样映射到正式字段及视图投影。
 */
import type { DataViewFieldProjection, TableResourceType } from '../../../types'
import type { DataViewFilterValueFunction } from '../../filter/data-view-filter-contract'

/** 所属模型中的正式字段、规范名、主键标记、输出属性和原始声明。 */
export type FormalModelField = Readonly<{
  /** 字段在正式模型中的标识。 */
  id: string
  /** 指向字段所属或绑定的正式模型标识。 */
  modelId: string
  /** 供表达式引用的名称，与显示标签分开。 */
  name: string
  /** 用于匹配元数据的规范字段名。 */
  canonicalName: string
  /** 确定当前声明所采用的值类型或解释规则。 */
  type: string
  /** 标记字段是否参与主键。 */
  primaryKey: boolean
  /** 面向模型使用方的字段含义。 */
  description: string
  /** 是否将该字段投影到查询结果。 */
  output: boolean
  /** 该字段是否按计算规则生成。 */
  computed: boolean
  /** 排序时各字段的优先次序。 */
  order: number
  /** 指定该字段采用的排序方向。 */
  orderType: string
  /** 字段元数据中声明的智能新增约束。 */
  allowAIAdd?: boolean
  /** 保留服务原始记录，便于追溯规范化结果。 */
  raw: Readonly<Record<string, unknown>>
}>

/** 来源目录以正式字段键、物理名和原生类型识别一列。 */
type FormalSourceColumn = Pick<FormalModelField, 'id' | 'name' | 'type' | 'primaryKey'>

/** 指定业务读取所需的原生列。主键必须在必读列内，可选列不得成为定位条件。 */
export type FormalReadProjection<Fields extends readonly [string,...string[]] = readonly [string,...string[]]> = Readonly<{
  /** 选中来源的正式表名，不能替代模型注册名。 */
  sourceName: string
  /** 由来源主键登记核实的唯一业务键。 */
  primaryKey: NoInfer<Fields[number]>
  /** 依消费顺序列出必须存在的原生输出。 */
  fields: Fields
  /** 仅在来源确有登记时纳入预览。 */
  optionalFields?: readonly string[]
}>

/** 当前目录已核到的单表，不接受业务行或前端构造的主键。 */
type FormalProjectionSource<Column extends FormalSourceColumn> = Readonly<{
  /** 实际选择的物理表名。 */
  sourceName: string
  /** 原表的完整列登记，含非输出和隔离列。 */
  columns: readonly Column[]
}>

/** 数据库登记中排除企业隔离列后必须恰好剩一个业务主键。 */
export function formalSourcePrimaryKey(fields: ReadonlyArray<Pick<FormalModelField,'name'|'primaryKey'>>): string | undefined {
  const keys = fields.filter(field => field.primaryKey && field.name.trim().length > 0 && field.name.toLowerCase() !== 'lingma_sys_ent')
  return keys.length === 1 ? keys[0]?.name : undefined
}

/** 从本次选表的真实列投影读取合同。保持来源身份和类型，不合并同名字段、不补默认列。 */
export function resolveFormalReadProjection<const Fields extends readonly [string,...string[]], Column extends FormalSourceColumn>(
  contract: FormalReadProjection<Fields>,
  source: FormalProjectionSource<Column>,
): readonly Column[] {
  const {sourceName, columns} = source
  if (!sourceName.trim() || sourceName !== contract.sourceName || !contract.fields.includes(contract.primaryKey)
    || formalSourcePrimaryKey(columns) !== contract.primaryKey) throw Error('回读来源或业务主键与合同不符')
  const byName = new Map<string,Column>(), identities = new Set<string>()
  for (const field of columns) {
    const name = field.name.toLowerCase()
    if (name.length === 0 || name.trim() !== name || !field.id.trim() || !field.type.trim() ||
      byName.has(name) || identities.has(field.id)) throw Error('原生列登记不完整或不唯一')
    byName.set(name, field)
    identities.add(field.id)
  }
  const selected: Column[] = [], seen = new Set<string>()
  for (const name of [...contract.fields, ...contract.optionalFields ?? []]) {
    const normalized = name.toLowerCase()
    if (!name.trim() || name.trim() !== name || normalized === 'lingma_sys_ent' || seen.has(normalized)) throw Error('回读字段无效或重复')
    seen.add(normalized)
    const field = byName.get(normalized)
    if (!field && !contract.fields.includes(name)) continue
    if (field?.name !== name) throw Error(`原表缺少同名原生字段 ${name}`)
    selected.push(field)
  }
  return Object.freeze(selected)
}

/** 来源输入的登记标识、名称及可选的取值函数。 */
export type DataSpaceSourceInputBinding = Readonly<{
  /** 源输入参数绑定所关联的标识。 */
  id: string
  /** 供表达式引用的名称，与显示标签分开。 */
  name: string
  /** 声明如何从输入或上下文取得目标值。 */
  valueFunction?: DataViewFilterValueFunction
}>

/** 正式模型与来源、主键、字段清单及来源输入的绑定信息。 */
export type FormalModelDescriptor = Readonly<{
  /** 由服务分配的正式模型标识。 */
  id: string
  /** 服务识别的模型元数据名称。 */
  metaName: string
  /** 供表达式引用的名称，与显示标签分开。 */
  name: string
  /** 映射正式模型的数据源名称。 */
  sourceName: string
  /** 追溯模型绑定的数据源标识。 */
  sourceId: string
  /** 本次核实的物理表登记行键。与数据库 ID 分开，仅用于同源复查，不表示资源所有权或许可。 */
  sourceTableId?: string
  /** 区分模型读取所采用的数据源类型。 */
  sourceType: string
  /** 定位记录所用的主键定义。 */
  primaryKey: string
  /** 标记该模型是否为业务主模型。 */
  businessMain: boolean
  /** 模型正式字段及其输出和主键约束。 */
  fields: readonly FormalModelField[]
  /** 保留服务原始记录，便于追溯规范化结果。 */
  raw: Readonly<Record<string, unknown>>
  /** 将运行时输入映射到数据源参数的规则。 */
  sourceInputBindings?: readonly DataSpaceSourceInputBinding[]
}>

const FORMAL_RESOURCE_TYPES: Readonly<Record<string, TableResourceType>> = {
  数据库表: 'database-table',
  数据库视图: 'database-view',
  视图: 'logical-view',
  字典: 'dictionary',
  接口: 'third-party-api',
  平台接口: 'third-party-api',
  JSON: 'json',
  文件: 'file',
  数组: 'static-data',
  表: 'database-table',
  table: 'database-table',
}

export function resolveFormalTableResource(model: Pick<FormalModelDescriptor, 'sourceType' | 'sourceName'>) {
  const resourceId = model.sourceName.trim()
  const resourceType = FORMAL_RESOURCE_TYPES[model.sourceType]
  if (!resourceId) throw new Error('正式模型来源名不能为空')
  if (resourceType === undefined) throw new Error(`未知正式模型资源类型: ${model.sourceType}`)
  return Object.freeze({resourceType, resourceId})
}

function sameSemanticValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (typeof left !== typeof right || left === null || right === null || typeof left !== 'object') return false
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((value, index) => sameSemanticValue(value, right[index]))
  }
  const leftRecord: Record<string, unknown> = { ...left }
  const rightRecord: Record<string, unknown> = { ...right }
  const leftKeys = Object.keys(leftRecord).sort()
  const rightKeys = Object.keys(rightRecord).sort()
  return leftKeys.length === rightKeys.length && leftKeys.every((key, index) =>
    key === rightKeys[index] && sameSemanticValue(leftRecord[key], rightRecord[key]))
}

function sameFormalOutput(left: FormalModelField, right: FormalModelField): boolean {
  return left.name === right.name && left.canonicalName === right.canonicalName && left.type === right.type
    && left.primaryKey === right.primaryKey && left.description === right.description && left.output === right.output
    && left.computed === right.computed && left.order === right.order && left.orderType === right.orderType
    && left.allowAIAdd === right.allowAIAdd
    && ['Group', 'Value', 'ValueFun', 'Expression', 'Distinct'].every(key => {
      const read = (row: Readonly<Record<string, unknown>>) =>
        Object.keys(row).find(name => name.toLowerCase() === key.toLowerCase())
      const leftKey = read(left.raw), rightKey = read(right.raw)
      return leftKey === undefined || rightKey === undefined
        ? leftKey === rightKey
        : sameSemanticValue(left.raw[leftKey], right.raw[rightKey])
    })
}

/**
 * 来源提供的原始字段名与模型自有主键分开。数据库表须显式传入来源字段，
 * 动态读取的类型仍由运行时核实，不能用空串表示缺失。
 */
export type FormalKeyBinding<Source = unknown> =
  | Readonly<{
    /** 使用已核实的来源键，需要映射到唯一正式输出。 */
    kind: 'source'
    /** 来源原字段名，不是投影别名。 */
    name: string
  }>
  | (Source extends '数据库表' | '表' | 'table' ? never : Readonly<{
    /** 由非表模型的声明和字段决定，也允许无键只读。 */
    kind: 'model'
    /** 禁止同时传入另一份来源声明。 */
    name?: never
  }>)

/** 主键解析只读取来源标签、模型名和字段，不依赖已算出的主键或运行权限。 */
type FormalKeyModel<Source extends string> = Pick<FormalModelDescriptor, 'metaName' | 'fields'> & Readonly<{
  /** 保留来源类型字面量，使已知数据库表必须传入来源字段。 */
  sourceType: Source
}>

/**
 * 把已核实的来源主键映射到正式输出。数据库表不能用声明替代来源证明。
 * 同一物理键的重复投影须语义等价，保留原字段登记，非表允许没有行键的只读结果。
 */
export function resolveFormalPrimaryKey<const Source extends string>(
  model: FormalKeyModel<Source>,
  declaration: string,
  binding: FormalKeyBinding<NoInfer<Source>>,
): string {
  const {fields, metaName} = model
  const physical = FORMAL_RESOURCE_TYPES[model.sourceType] === 'database-table'
  if (binding.kind === 'source' && (!binding.name.trim() || binding.name !== binding.name.trim())) {
    throw new Error(`数据空间模型 ${metaName} 的来源主键无效`)
  }
  const sourcePrimaryKey = binding.kind === 'source' ? binding.name : undefined
  // GetData 从逗号分隔的主键声明中排除企业隔离列。本地仅支持唯一业务键，不截取多业务键中的第一项。
  const business = declaration.split(',').map(name => name.trim()).filter(name => name.length > 0 && name.toLowerCase() !== 'lingma_sys_ent')
  if (declaration.trim() && business.length !== 1) throw new Error(`数据空间模型 ${metaName} 的正式主键声明不唯一或缺少业务键`)
  const declared = business[0] ?? ''
  const declaredMatches = fields.filter(field => field.name === declared || field.canonicalName === declared)
  const candidates = sourcePrimaryKey ? fields.filter(field => field.name === sourcePrimaryKey)
    : declared ? declaredMatches : fields.filter(field => field.primaryKey)
  if (!physical && !sourcePrimaryKey && !declared && !candidates.length) return ''
  const key = candidates[0]
  if (!key?.canonicalName.trim() || (physical && !sourcePrimaryKey)
    || (!sourcePrimaryKey && candidates.length !== 1)
    || candidates.some(field => !sameFormalOutput(key, field) || !field.primaryKey || !field.output || field.computed
      || field.name.toLowerCase() === 'lingma_sys_ent')
    || fields.some(field => field.canonicalName === key.canonicalName && !candidates.includes(field))
    || (sourcePrimaryKey && declared && (!declaredMatches.length || declaredMatches.some(field => field.name !== sourcePrimaryKey)))) {
    throw new Error(`数据空间模型 ${metaName} 的正式主键无法映射到唯一有效输出字段`)
  }
  return key.canonicalName
}

function resolveFieldsByName(model: FormalModelDescriptor, outputOnly: boolean): readonly FormalModelField[] {
  const fields: FormalModelField[] = []
  const byCanonicalName = new Map<string, FormalModelField>()
  for (const field of model.fields) {
    if (outputOnly && !field.output) continue
    const existing = byCanonicalName.get(field.canonicalName)
    if (existing === undefined) {
      byCanonicalName.set(field.canonicalName, field)
      fields.push(field)
    } else if (!sameFormalOutput(existing, field)) {
      throw new Error(`正式模型${outputOnly ? '输出' : ''}字段重复: ${model.metaName}`)
    }
  }
  return Object.freeze(fields)
}

export function resolveFormalOutputFields(model: FormalModelDescriptor): readonly FormalModelField[] {
  return resolveFieldsByName(model, true)
}

export function resolveFormalFields(model: FormalModelDescriptor): readonly FormalModelField[] {
  return resolveFieldsByName(model, false)
}

export function resolveFormalNewRowFields(
  model: FormalModelDescriptor,
  names: readonly string[],
): readonly FormalModelField[] {
  const fields = resolveFormalFields(model), physical = new Set<string>(), result: FormalModelField[] = []
  if (new Set(names).size !== names.length) throw new Error('SPARK_NEW_ROW_INPUT: 新行字段范围重复')
  for (const name of names) {
    const field = fields.find(candidate => candidate.canonicalName === name)
    if (!field || field.primaryKey || name === model.primaryKey || field.computed || name === '_pk'
      || name.startsWith('lingma_sys_') || field.name.startsWith('lingma_sys_') || physical.has(field.name.toLowerCase())) {
      throw new Error(`SPARK_NEW_ROW_INPUT: 新行字段须为唯一正式普通输入: ${name}`)
    }
    physical.add(field.name.toLowerCase())
    result.push(field)
  }
  return Object.freeze(result)
}

export function createFormalFieldProjection(model: FormalModelDescriptor): DataViewFieldProjection[] {
  return resolveFormalFields(model).map(field => ({
    fieldId: field.id, source: 'resource', resourceFieldId: field.id, resourceField: field.canonicalName,
    viewField: field.canonicalName, type: field.type || 'string', label: field.description || field.canonicalName,
    output: field.output, sortOrder: 0, sortDirection: null, group: 0, distinct: false, primaryKey: field.primaryKey,
    value: '', valueFunction: '', expression: '',
  }))
}
