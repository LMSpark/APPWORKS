/**
 * @module @spark-appworks/spark-data:query/formal-table-contract
 * 职责：声明正式模型查询的场景身份、执行域、投影及服务请求结构。
 * 边界：运行输入与传输字段分别描述，声明本身不发起请求或授予数据权限。
 * AI用途：核对分页、树、嵌套结果和字段表达式怎样进入正式查询。
 */
import type { DataColumn, QueryParams } from '../types'
import type { FormalModelDescriptor } from './formal-owner/model/formal-model'
import type { DataViewFilter } from './filter/data-view-filter'
import type { DataViewFilterJsonValue } from './filter/data-view-filter-contract'
import type { DataViewFilterWire } from './filter/data-view-filter-codec'

/** 正式查询所属场景及模型名称，独立于场景内部的表键。 */
export type DataSpaceQueryIdentity = Readonly<{scenarioId: string; metaName: string}>

/** 一次服务请求所属执行域的标识与请求头，不能从页面标题推导。 */
export type DataSpaceRequestScope = Readonly<{
  token: string
  headers: Readonly<Record<string, string>>
}>

/** 查询的页序号及每页容量。 */
export type DataSpaceQueryPage = Readonly<{index: number; size: number}>
/** 正式查询复用的树节点定位和读取方向配置。 */
export type DataSpaceQueryTree = NonNullable<QueryParams['tree']>
/** 具名来源参数及其本次实际输入值。 */
export type DataSpaceQueryInput = Readonly<{name: string; value: unknown}>

/** 服务字段声明的取值函数类别及可序列化参数。 */
type DataSpaceQueryValueFunction = Readonly<{Type: string; [key: string]: DataViewFilterJsonValue}>

/** 单个请求字段的来源名、别名、输出和表达式等选项。 */
export type DataSpaceQueryField = Readonly<{
  name: string
  alias?: string | null
  group?: number
  isOutput?: boolean
  expression?: string | null
  order?: number
  orderType?: 'ascending' | 'descending' | null
  valueFun?: DataSpaceQueryValueFunction | null
}>

/** 按正式字段指定的升序或降序规则。 */
type DataSpaceQuerySort = Readonly<{field: string; direction: 'asc' | 'desc'}>

/** 进入协议转换前的查询条件、分页、字段和结果形状选项。 */
export type DataSpaceQueryOptions = Readonly<{
  filter?: DataViewFilter | null
  sort?: readonly DataSpaceQuerySort[]
  pagination?: QueryParams['pagination']
  page?: DataSpaceQueryPage
  allPages?: boolean
  distinct?: boolean
  maxRows?: number
  tree?: DataSpaceQueryTree
  inputParams?: readonly DataSpaceQueryInput[]
  singleFlight?: boolean
  fields?: ReadonlyArray<string | DataSpaceQueryField>
  outputFieldMode?: 'MODEL' | 'REQUEST'
  outputType?: string
  children?: QueryParams['children']
}>

/** 嵌套查询中的模型节点与下级结果声明。 */
export type DataSpaceQueryNestedNode = Readonly<{
  model: FormalModelDescriptor
  columns: readonly DataColumn[]
  children: readonly DataSpaceQueryNestedNode[]
}>

/** 正式模型查询输出的列与嵌套结果映射。 */
export type DataSpaceQueryProjection = Readonly<{
  newRowFields?: readonly string[]
  columns: readonly DataColumn[]
  nested?: Readonly<{mode: 'navigation' | 'hierarchy'; root: DataSpaceQueryNestedNode}>
  owner: object
  signature: string
  assertCurrent: () => void
}>

/** 转换为服务协议后的查询选项，供请求装配使用。 */
export type DataSpaceWireQueryOptions = Readonly<{
  children?: ReadonlyArray<Readonly<{modelName: string; options: DataSpaceWireQueryOptions}>>
  filter?: DataViewFilterWire
  sortFields?: ReadonlyArray<Readonly<{Field: string; OrderType: 'ascending' | 'descending'; Order: number}>>
  pageIndex?: number
  pageSize?: number
  allPages?: boolean
  distinct?: boolean
  maxRows?: number
  outputType?: string
  outputFieldMode?: DataSpaceQueryOptions['outputFieldMode']
  tree?: Readonly<{keyField: string; parentField: string; nodeid: string; hasChildField: string; type: 'child' | 'parent'}>
  fields?: ReadonlyArray<Readonly<{
    Name: string
    AsName?: string | null
    IsOutput: boolean
    Group?: number
    Expression?: string | null
    Order?: number
    OrderType?: 'ascending' | 'descending' | null
    ValueFun?: DataSpaceQueryValueFunction | null
  }>>
  inputParams?: ReadonlyArray<Readonly<{Name: string; Value: unknown}>>
}>

/** 已按正式协议组织的查询请求载荷。 */
export type DataSpaceWireQueryRequest = Readonly<{
  Table: ReadonlyArray<Readonly<Record<string, unknown>>>
  OutputFieldMode?: DataSpaceWireQueryOptions['outputFieldMode']
  PageParam?: Readonly<{index: number; size: number}>
  keyField?: string
  parentField?: string
  nodeid?: string
  hasChildField?: string
  type?: 'child' | 'parent'
}>
