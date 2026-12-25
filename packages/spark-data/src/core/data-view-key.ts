/**
 * @module @spark-appworks/spark-data:core/data-view-key
 * 职责：提供 spark-data 数据管线中的 data view key 能力，支撑 DataSet、DataTable、DataView、树或 CRUD 状态协作。
 * 边界：保持框架无关，只维护数据模型和操作协议，不导入 Vue、Element Plus 或应用路由。
 * AI用途：处理页面数据绑定、DataViewKey、行状态、树结构或 CRUD 行为时，用本模块确认数据层语义。
 */
/**
 * DataViewKey — DataView location and member access helpers.
 *
 * DataViewKey locates a DataView:
 *   - `tableName@viewId`
 *   - `scenarioId@modelName@viewId` (also reads existing `#scenarioId@modelName@viewId`)
 *
 * DataMember identifies a DataView output member. dataField optionally reads a
 * business field/path from object-shaped members including currentRow or
 * aggregateResult.
 */

import { deepClone, isRecord } from '@spark-appworks/spark-utils'
import type { DataView } from '../data-view/data-view'
import { isDataRow } from './data-row-guards'
import type {
  AggregateResultRow,
  DataColumn,
  DataRow,
  DataSetContract,
  DataSource,
} from '../types'

/** 组件可从命名视图读取的成员，涵盖值、行、列、选择、汇总、分页和请求状态。 */
export enum DataMember {
  /** 原生绑定值：有 dataField 时为字段值，无 dataField 时为选中主键数组；不使用 DataView.value 的字符串序列化。 */
  Value = 'value',
    /** 当前视图已装载的数据行，分页时只代表当前结果页。 */
Rows = 'rows',
    /** 当前视图提供的列定义，供组件解析字段信息。 */
Columns = 'columns',
    /** 作为当前取值指针的记录，独立于选中行集合。 */
CurrentRow = 'currentRow',
    /** 当前选择的行记录集合，区别于主键数组和当前行。 */
SelectedRows = 'selectedRows',
    /** 本次查询范围的聚合结果，不能按当前分页行自行代算。 */
AggregateResult = 'aggregateResult',
    /** 选中记录范围的聚合结果，区别于整个查询范围的汇总。 */
SelectionAggregateResult = 'selectionAggregateResult',
    /** 本次查询返回的记录总数，分页时可大于已装载行数。 */
Total = 'total',
    /** 当前视图查询使用的页码。 */
Page = 'page',
    /** 每页请求的记录条数。 */
PageSize = 'pageSize',
    /** 当前视图查询所在的请求阶段，供展示准备、装载和失败等状态。 */
RequestState = 'requestState',
    /** 视图当前是否正在执行数据变更。 */
Mutating = 'mutating',
    /** 装载数据时产生的错误，用于区分读取失败和正常空结果。 */
LoadingError = 'loadingError',
    /** 执行数据变更时记录的错误，独立于查询装载错误。 */
MutatingError = 'mutatingError',
}

/**
 * 视图绑定键。
 * 完整键为 `scenarioId@modelName@viewId`；仅声明主场景时可用 `modelName@viewId`。
 * 旧 `#` 前缀只兼容读取，新配置不生成。裸名称在编译期拒绝。
 */
export type DataViewKey =
  | `${string}@${string}`
  | `${string}@${string}@${string}`
  | `#${string}@${string}@${string}`

/** 拆解视图键得到的作用域、表名与视图名，保留原键和旧式跨页前缀标记。 */
export type DataViewKeyDescriptor = {
  /** 完整绑定的数据空间身份；不能用显示名称或目标输入参数代替。 */
  scope?: string
  /** 局部绑定的表键；有scope时为正式模型名称，本地模型使用自身表名。 */
  tableName: string
  /** DataView id. */
  viewId: string
  /** Original dataViewKey string. */
  raw: string
  /** Whether this key uses the cross-page `#scope` prefix. */
  crossPage?: boolean}

/** 在已解析的视图键上指定要读取的成员及可选字段，供绑定和诊断使用。 */
export type DataViewMemberDescriptor = DataViewKeyDescriptor & {
  /** DataView output member. */
    dataMember: DataMember
    /** Optional business field/path inside object-shaped members. */
    dataField?: string}

/** 组合视图键、数据成员和可选字段名，供解析组件所绑定的具体数据。 */
export type DataViewMemberInput = {
    /** DataView 定位键。 */
dataViewKey: DataViewKey | undefined
    /** DataView 成员名。 */
dataMember: DataMember | `${DataMember}` | undefined
    /** DataView 成员字段路径。 */
dataField?: string | undefined}

/** 按字符串键读取的对象成员值，字段的实际类型须由消费方收窄。 */
export type DataViewMemberObject = {
  [key: string]: unknown}

// 这里不再为 JS 基础类型保留导出别名，DataView 标量成员直接在联合类型中内联。
/** 视图成员可能返回的行、列、汇总、标量或运行错误，空值与未取得值分别保留。 */
export type DataViewMemberValue =
  | DataRow
  | AggregateResultRow
  | readonly DataRow[]
  | readonly DataColumn[]
  | DataViewMemberObject
  | readonly unknown[]
  | string
  | number
  | boolean
  | bigint
  | symbol
  | null
  | undefined
  | Error

const SEPARATOR = '@'
const CROSS_PAGE_PREFIX = '#'

const DATA_MEMBER_VALUES = new Set<string>(Object.values(DataMember))

const FIELD_ADDRESSABLE_MEMBERS = new Set<DataMember>([
  DataMember.CurrentRow,
  DataMember.AggregateResult,
  DataMember.SelectionAggregateResult,
])

function normalizeDataField(dataField: string | undefined): string | undefined {
  if (typeof dataField !== 'string') return undefined
  const normalized = dataField.trim()
  return normalized.length > 0 ? normalized : undefined
}

function parseDataMember(value: DataViewMemberInput['dataMember']): DataMember | null {
  if (typeof value !== 'string') return null
  return isDataMember(value) ? value : null
}

function isDataMember(value: string): value is DataMember {
  return DATA_MEMBER_VALUES.has(value)
}

function extractDataField(value: unknown, dataField: string): unknown {
  const pathParts = dataField.split('.')
  let current: unknown = value

  for (const part of pathParts) {
    if (isRecord(current) && Object.prototype.hasOwnProperty.call(current, part)) {
      current = current[part]
    } else {
      return undefined
    }
  }

  return current
}

function normalizeDataViewMemberValue(value: unknown): DataViewMemberValue {
  if (value instanceof Error) return value
  if (Array.isArray(value)) return value.map((item: unknown) => item)
  if (isRecord(value)) return value
  if (value === null || value === undefined) return value

  switch (typeof value) {
    case 'string':
    case 'number':
    case 'boolean':
    case 'bigint':
    case 'symbol':
      return value
    case 'undefined':
    case 'object':
    case 'function':
      return undefined
    default:
      return undefined
  }
}

function readDataViewInputValue(view: DataView, field?: string): DataViewMemberValue {
  if (view.destroyed) throw new Error('DATA_VIEW_VALUE_SOURCE: 视图已销毁')
  if (field !== undefined) {
    if (!view.columns.some(column => column.name === field)) {
      throw new Error(`DATA_VIEW_VALUE_FIELD: 字段不存在 ${field}`)
    }
    const pointer = view.currentRow
    if (!pointer) return undefined
    const key = view.getPkKey(pointer)
    const row = key === undefined ? pointer : view.getEditingRow(key)
    if (!row) return undefined
    if (view.fieldAccess(row, field).read !== 'visible') {
      throw new Error(`DATA_VIEW_VALUE_READ: 字段不可读 ${field}`)
    }
    return normalizeDataViewMemberValue(deepClone(row[field]))
  }
  return view.getSelectedValues()
}

function getDataViewMemberValue(view: DataView, dataMember: DataMember, dataField?: string): DataViewMemberValue {
  switch (dataMember) {
    case DataMember.Value: return readDataViewInputValue(view, dataField)
    case DataMember.Rows: return view.rows
    case DataMember.Columns: return view.columns
    case DataMember.CurrentRow: return view.currentRow
    case DataMember.SelectedRows: return view.selectedRows
    case DataMember.AggregateResult: return view.aggregateResult
    case DataMember.SelectionAggregateResult: return view.selectionAggregateResult
    case DataMember.Total: return view.total
    case DataMember.Page: return view.page
    case DataMember.PageSize: return view.pageSize
    case DataMember.RequestState: return view.requestState
    case DataMember.Mutating: return view.mutating
    case DataMember.LoadingError: return view.loadingError
    case DataMember.MutatingError: return view.mutatingError
  }
}

function resolveValueWithField(
  value: DataViewMemberValue,
  dataMember: DataMember,
  dataField: string | undefined,
): DataViewMemberValue {
  if (dataMember === DataMember.Value) return value
  if (dataField === undefined) return value
  if (!FIELD_ADDRESSABLE_MEMBERS.has(dataMember)) return undefined
  if (!isRecord(value)) return undefined
  return normalizeDataViewMemberValue(extractDataField(value, dataField))
}

export function isDataViewKey(dataViewKey: string): dataViewKey is DataViewKey {
  return parseDataViewKey(dataViewKey) !== null
}

/** 把运行时输入收窄为视图绑定键；非字符串或无法解析时返回空。 */
export function readDataViewKey(value: unknown): DataViewKey | undefined {
  return typeof value === 'string' && isDataViewKey(value) ? value : undefined
}

export function parseDataViewKey(dataViewKey: string): DataViewKeyDescriptor | null {
  if (!dataViewKey) return null

  const prefixed = dataViewKey.startsWith(CROSS_PAGE_PREFIX)
  const parts = (prefixed ? dataViewKey.substring(1) : dataViewKey).split(SEPARATOR)
  if (parts.length === 3) {
    const [scope, tableName, viewId] = parts
    if (!scope || !tableName || !viewId) return null
    return { scope, tableName, viewId, raw: dataViewKey, ...(prefixed ? {crossPage: true} : {}) }
  }

  if (prefixed || parts.length !== 2) return null
  const [tableName, viewId] = parts
  if (!tableName || !viewId) return null
  return { tableName, viewId, raw: dataViewKey }
}

export function buildDataViewKey(
  tableName: string,
  viewId = 'default',
  scope?: string,
): DataViewKey {
  const prefix = scope ? `${scope}${SEPARATOR}` : ''
  return `${prefix}${tableName}${SEPARATOR}${viewId}`
}

function resolveBindingTable(descriptor: DataViewKeyDescriptor, dataSet: DataSetContract) {
  if (dataSet.destroyed) return undefined
  if (descriptor.scope === undefined) return dataSet.getTable(descriptor.tableName)
  if (descriptor.scope !== dataSet.scenarioId) return undefined
  const tables = Object.values(dataSet.tables).filter(table => (table.modelBinding?.modelName ?? table.tableName) === descriptor.tableName)
  if (tables.length > 1) throw new Error(`视图绑定模型名称不唯一: ${descriptor.scope}@${descriptor.tableName}`)
  return tables[0]
}

function readAmbiguousTableMessage(error: unknown): string | undefined {
  return error instanceof Error && error.message.startsWith('视图绑定模型名称不唯一:') ? error.message : undefined
}

/** 表可保留已释放视图供清理，运行绑定只接收当前仍可使用的命名视图。 */
function resolveActiveView(descriptor: DataViewKeyDescriptor, dataSet: DataSetContract, member?: DataMember): DataView | undefined {
  const view = resolveBindingTable(descriptor, dataSet)?.getView(descriptor.viewId)
  if (view?.viewId !== descriptor.viewId) return undefined
  if (view.destroyed && member === DataMember.Value) throw new Error('DATA_VIEW_VALUE_SOURCE: 视图已销毁')
  return view.destroyed ? undefined : view
}

export function resolveDataViewKey(
  dataViewKey: DataViewKey | undefined,
  dataSet: DataSetContract | null | undefined,
): DataView | undefined {
  if (!dataViewKey || !dataSet) return undefined
  const descriptor = parseDataViewKey(dataViewKey)
  if (!descriptor) return undefined
  return resolveActiveView(descriptor, dataSet)
}

function parseDataViewMemberDescriptor(input: DataViewMemberInput): DataViewMemberDescriptor | null {
  const key = typeof input.dataViewKey === 'string' ? input.dataViewKey.trim() : ''
  const keyDescriptor = key ? parseDataViewKey(key) : null
  if (!keyDescriptor) return null
  const dataMember = parseDataMember(input.dataMember)
  if (dataMember === null) return null
  const dataField = normalizeDataField(input.dataField)
  return {
    ...keyDescriptor,
    dataMember,
    ...(dataField !== undefined ? { dataField } : {}),
  }
}

export function resolveDataViewMember(
  input: DataViewMemberInput,
  dataSet: DataSetContract | null | undefined,
): DataViewMemberValue {
  if (!dataSet) return undefined
  const descriptor = parseDataViewMemberDescriptor(input)
  if (!descriptor) return undefined
  const view = resolveActiveView(descriptor, dataSet, descriptor.dataMember)
  if (!view) return undefined
  return resolveValueWithField(
    getDataViewMemberValue(view, descriptor.dataMember, descriptor.dataField),
    descriptor.dataMember,
    descriptor.dataField,
  )
}

/** 一次成功的成员取值，携带解析描述、数据来源和本次读取的值。 */
export type DataViewMemberBinding = {
    /** 类型判别字段。 */
kind: 'value'
    /** 当前值。 */
value: DataViewMemberValue
    /** 来源对象。 */
source: DataSource
    /** 解析后的视图身份与成员定位信息，供本次绑定取值。 */
descriptor: DataViewMemberDescriptor}

export function resolveDataViewMemberBinding(
  input: DataViewMemberInput,
  dataSet: DataSetContract | null | undefined,
): DataViewMemberBinding | null {
  if (!dataSet) return null
  const descriptor = parseDataViewMemberDescriptor(input)
  if (!descriptor) return null
  const view = resolveActiveView(descriptor, dataSet, descriptor.dataMember)
  if (!view) return null
  const value = resolveValueWithField(
    getDataViewMemberValue(view, descriptor.dataMember, descriptor.dataField),
    descriptor.dataMember,
    descriptor.dataField,
  )
  return {
    kind: 'value',
    value,
    source: view,
    descriptor,
  }
}

/** 区分视图键有效、键格式不合法以及数据集、表或视图缺失、模型名称不唯一的定位结果。 */
export type DataViewKeyDiagnosticStatus =
  | 'ok'
  | 'invalid-key'
  | 'missing-dataset'
  | 'missing-table'
  | 'ambiguous-table'
  | 'missing-view'

/** 保留原始视图键和解析状态，返回可用的视图描述或失败原因。 */
export type DataViewKeyDiagnostic = {
    /** 原视图键是否通过解析和定位检查。 */
ok: boolean
    /** 当前状态。 */
status: DataViewKeyDiagnosticStatus
    /** 调用方提供的视图键，保留用于错误定位。 */
rawKey: string
    /** 解析得到的视图身份，无法解析时为空。 */
descriptor: DataViewKeyDescriptor | null
    /** 用户可读消息。 */
message: string}

/** 在视图定位结果上区分成员错误、当前行或选择为空、字段缺失和成员值不可取。 */
export type DataViewMemberDiagnosticStatus =
  | DataViewKeyDiagnosticStatus
  | 'invalid-member'
  | 'empty-current-row'
  | 'empty-selection'
  | 'missing-field'
  | 'unsupported-data-field'
  | 'value-unavailable'

/** 报告视图成员绑定的解析结果，关联原始键、成员描述和诊断信息。 */
export type DataViewMemberDiagnostic = {
    /** 视图键和成员组合是否符合绑定要求。 */
ok: boolean
    /** 当前状态。 */
status: DataViewMemberDiagnosticStatus
    /** 本次成员诊断对应的原视图键。 */
rawKey: string
    /** 成员绑定的解析结果，无法确定时为空。 */
descriptor: DataViewMemberDescriptor | null
    /** 用户可读消息。 */
message: string}

type DataViewKeyDiagnosticInput = Readonly<{
  status: DataViewKeyDiagnosticStatus
  rawKey: string
  descriptor: DataViewKeyDescriptor | null
  message: string
}>

type DataViewMemberDiagnosticInput = Readonly<{
  status: DataViewMemberDiagnosticStatus
  rawKey: string
  descriptor: DataViewMemberDescriptor | null
  message: string
}>

function dataViewKeyDiagnostic(input: DataViewKeyDiagnosticInput): DataViewKeyDiagnostic {
  const { status, rawKey, descriptor, message } = input
  return {
    ok: status === 'ok',
    status,
    rawKey,
    descriptor,
    message,
  }
}

function dataViewMemberDiagnostic(input: DataViewMemberDiagnosticInput): DataViewMemberDiagnostic {
  const { status, rawKey, descriptor, message } = input
  return {
    ok: status === 'ok',
    status,
    rawKey,
    descriptor,
    message,
  }
}

export function diagnoseDataViewKey(
  rawKey: string,
  dataSet: DataSetContract | null | undefined,
): DataViewKeyDiagnostic {
  const normalizedKey = typeof rawKey === 'string' ? rawKey.trim() : ''
  const descriptor = normalizedKey ? parseDataViewKey(normalizedKey) : null
  if (!descriptor) {
    return dataViewKeyDiagnostic({ status: 'invalid-key', rawKey, descriptor: null, message: `无效 DataViewKey: ${rawKey}` })
  }
  if (!dataSet) {
    return dataViewKeyDiagnostic({ status: 'missing-dataset', rawKey, descriptor, message: `DataSet 未就绪: ${rawKey}` })
  }
  let table: ReturnType<typeof resolveBindingTable>
  try {
    table = resolveBindingTable(descriptor, dataSet)
  } catch (error) {
    const message = readAmbiguousTableMessage(error)
    if (!message) throw error
    return dataViewKeyDiagnostic({ status: 'ambiguous-table', rawKey, descriptor, message })
  }
  if (!table) {
    return dataViewKeyDiagnostic({ status: 'missing-table', rawKey, descriptor, message: `DataViewKey 表不存在: ${descriptor.tableName}` })
  }
  const view = table.getView(descriptor.viewId)
  if (view?.viewId !== descriptor.viewId) {
    return dataViewKeyDiagnostic({ status: 'missing-view', rawKey, descriptor, message: `DataViewKey 视图不存在: ${descriptor.tableName}@${descriptor.viewId}` })
  }
  if (view.destroyed) return dataViewKeyDiagnostic({status:'missing-view',rawKey,descriptor,message:`DataViewKey 视图已释放: ${rawKey}`})
  return dataViewKeyDiagnostic({ status: 'ok', rawKey, descriptor, message: `DataViewKey 可解析: ${rawKey}` })
}

export function diagnoseDataViewMember(
  input: DataViewMemberInput,
  dataSet: DataSetContract | null | undefined,
): DataViewMemberDiagnostic {
  const rawKey = typeof input.dataViewKey === 'string' ? input.dataViewKey : ''
  const normalizedKey = rawKey.trim()
  const keyDescriptor = normalizedKey ? parseDataViewKey(normalizedKey) : null
  if (!keyDescriptor) {
    return dataViewMemberDiagnostic({ status: 'invalid-key', rawKey, descriptor: null, message: `无效 DataViewKey: ${rawKey}` })
  }

  const dataMember = parseDataMember(input.dataMember)
  if (dataMember === null) {
    return dataViewMemberDiagnostic({ status: 'invalid-member', rawKey, descriptor: null, message: `无效 DataMember: ${String(input.dataMember)}` })
  }

  const dataField = normalizeDataField(input.dataField)
  const descriptor: DataViewMemberDescriptor = {
    ...keyDescriptor,
    dataMember,
    ...(dataField !== undefined ? { dataField } : {}),
  }

  if (!dataSet) {
    return dataViewMemberDiagnostic({ status: 'missing-dataset', rawKey, descriptor, message: `DataSet 未就绪: ${rawKey}` })
  }

  let table: ReturnType<typeof resolveBindingTable>
  try {
    table = resolveBindingTable(descriptor, dataSet)
  } catch (error) {
    const message = readAmbiguousTableMessage(error)
    if (!message) throw error
    return dataViewMemberDiagnostic({ status: 'ambiguous-table', rawKey, descriptor, message })
  }
  if (!table) {
    return dataViewMemberDiagnostic({ status: 'missing-table', rawKey, descriptor, message: `DataViewKey 表不存在: ${descriptor.tableName}` })
  }

  const view = table.getView(descriptor.viewId)
  if (view?.viewId !== descriptor.viewId) {
    return dataViewMemberDiagnostic({ status: 'missing-view', rawKey, descriptor, message: `DataViewKey 视图不存在: ${descriptor.tableName}@${descriptor.viewId}` })
  }

  if (view.destroyed) return dataViewMemberDiagnostic({status:'value-unavailable',rawKey,descriptor,message:`绑定视图已释放: ${rawKey}`})
  if (descriptor.dataMember === DataMember.Value) {
    const field = descriptor.dataField
    if (field !== undefined && !view.columns.some(column => column.name === field)) {
      return dataViewMemberDiagnostic({status: 'missing-field', rawKey, descriptor, message: `dataField 字段不存在: ${field}`})
    }
    try {
      const value = readDataViewInputValue(view, field)
      if (field !== undefined && value === undefined) {
        return dataViewMemberDiagnostic({status: view.currentRow ? 'missing-field' : 'empty-current-row',
          rawKey, descriptor, message: `绑定字段值尚不可用: ${rawKey}.${field}`})
      }
    } catch (error) {
      return dataViewMemberDiagnostic({status: 'value-unavailable', rawKey, descriptor,
        message: error instanceof Error ? error.message : '绑定值不可用'})
    }
    return dataViewMemberDiagnostic({status: 'ok', rawKey, descriptor, message: `绑定值可解析: ${rawKey}`})
  }
  if ((descriptor.dataMember === DataMember.AggregateResult || descriptor.dataMember === DataMember.SelectionAggregateResult)
    && view.aggregateError) {
    return dataViewMemberDiagnostic({status: 'value-unavailable', rawKey, descriptor, message: view.aggregateError.message})
  }
  const value = getDataViewMemberValue(view, descriptor.dataMember)
  if (descriptor.dataMember === DataMember.CurrentRow && value === null) {
    return dataViewMemberDiagnostic({ status: 'empty-current-row', rawKey, descriptor, message: `DataMember 当前行为空: ${rawKey}` })
  }
  if (descriptor.dataMember === DataMember.SelectedRows && Array.isArray(value) && value.length === 0) {
    return dataViewMemberDiagnostic({ status: 'empty-selection', rawKey, descriptor, message: `DataMember 选中行为空: ${rawKey}` })
  }

  if (descriptor.dataField !== undefined) {
    if (!FIELD_ADDRESSABLE_MEMBERS.has(descriptor.dataMember)) {
      return dataViewMemberDiagnostic({ status: 'unsupported-data-field', rawKey, descriptor, message: `dataField 不适用于当前 DataMember: ${descriptor.dataMember}` })
    }
    if (!isRecord(value)) {
      return dataViewMemberDiagnostic({ status: 'unsupported-data-field', rawKey, descriptor, message: `dataField 不适用于当前值: ${rawKey}` })
    }
    if (extractDataField(value, descriptor.dataField) === undefined) {
      return dataViewMemberDiagnostic({ status: 'missing-field', rawKey, descriptor, message: `dataField 字段不存在: ${descriptor.dataField}` })
    }
  }

  return dataViewMemberDiagnostic({ status: 'ok', rawKey, descriptor, message: `DataView 成员可解析: ${rawKey}` })
}

export function getDataViewIdentity(descriptor: DataViewKeyDescriptor): string {
  if (descriptor.scope !== undefined) return buildDataViewKey(descriptor.tableName, descriptor.viewId, descriptor.scope)
  return `${descriptor.tableName}.${descriptor.viewId}`
}

/** 从绑定上下文解析出的视图及行对象，缺少对应能力时各自返回 null。 */
export type ResolvedDataViewCapabilities = {
  /** Resolved DataView, or null when unavailable. */
  dataSource: DataView | null
  /** Resolved row-like context, or null when unavailable. */
  dataRow: DataRow | null}

export function resolveDataViewCapabilities(
  input: Partial<DataViewMemberInput>,
  dataSet: DataSetContract | null | undefined,
): ResolvedDataViewCapabilities {
  const empty: ResolvedDataViewCapabilities = { dataSource: null, dataRow: null }
  if (!input.dataViewKey || !dataSet) return empty

  const descriptor = parseDataViewKey(input.dataViewKey)
  if (!descriptor) return empty
  const view = resolveActiveView(descriptor, dataSet, parseDataMember(input.dataMember) ?? undefined)
  if (!view) return empty

  if (input.dataMember === undefined) {
    return {
      dataSource: view,
      dataRow: isDataRow(view.currentRow) ? view.currentRow : null,
    }
  }

  const value = resolveDataViewMember({
    dataViewKey: input.dataViewKey,
    dataMember: input.dataMember,
    dataField: input.dataField,
  }, dataSet)

  return {
    dataSource: view,
    dataRow: input.dataMember !== DataMember.Value && isDataRow(value) ? value : null,
  }
}
