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
export type DataSpaceQueryIdentity = Readonly<{
  /** 定位本次装配或查询所属的数据场景。 */
  scenarioId: string;
  /** 服务识别的模型元数据名称。 */
  metaName: string
}>

/** 一次服务请求所属执行域的标识与请求头，不能从页面标题推导。 */
export type DataSpaceRequestScope = Readonly<{
  /** 本次请求使用的认证信息，禁止写入日志。 */
  token: string
  /** 当前执行域附加的请求头。 */
  headers: Readonly<Record<string, string>>
}>

/** 查询的页序号及每页容量。 */
export type DataSpaceQueryPage = Readonly<{
  /** 节点在父级子列表中的位置。 */
  index: number;
  /** 每页请求的记录数。 */
  size: number
}>
/** 正式查询复用的树节点定位和读取方向配置。 */
export type DataSpaceQueryTree = NonNullable<QueryParams['tree']>
/** 具名来源参数及其本次实际输入值。 */
export type DataSpaceQueryInput = Readonly<{
  /** 供表达式引用的名称，与显示标签分开。 */
  name: string;
  /** 请求中传递的源参数值。 */
  value: unknown
}>

/** 服务字段声明的取值函数类别及可序列化参数。 */
type DataSpaceQueryValueFunction = Readonly<{
  /** 服务协议用来区分表达式或取值函数的类型标记。 */
  Type: string; [key: string]: DataViewFilterJsonValue}>

/** 单个请求字段的来源名、别名、输出和表达式等选项。 */
export type DataSpaceQueryField = Readonly<{
  /** 供表达式引用的名称，与显示标签分开。 */
  name: string
  /** 字段在输出结果中使用的别名。 */
  alias?: string | null
  /** 字段在分组投影中的位置。 */
  group?: number
  /** 指定参与查询的字段是否同时返回。 */
  isOutput?: boolean
  /** 用于派生取值或判断关联的表达式。 */
  expression?: string | null
  /** 排序时各字段的优先次序。 */
  order?: number
  /** 指定该字段采用的排序方向。 */
  orderType?: 'ascending' | 'descending' | null
  /** 查询字段采用的取值函数声明。 */
  valueFun?: DataSpaceQueryValueFunction | null
}>

/** 按正式字段指定的升序或降序规则。 */
type DataSpaceQuerySort = Readonly<{
  /** 在所属行或字段配置中定位目标列。 */
  field: string;
  /** 指定升序或降序。 */
  direction: 'asc' | 'desc'
}>

/** 进入协议转换前的查询条件、分页、字段和结果形状选项。 */
export type DataSpaceQueryOptions = Readonly<{
  /** 限定返回行的过滤表达式。 */
  filter?: DataViewFilter | null
  /** 按优先级排列的排序条件。 */
  sort?: readonly DataSpaceQuerySort[]
  /** 控制查询是否采用分页。 */
  pagination?: QueryParams['pagination']
  /** 本次查询指定的分页参数。 */
  page?: DataSpaceQueryPage
  /** 是否按页继续读取后续结果。 */
  allPages?: boolean
  /** 是否对投影结果去重。 */
  distinct?: boolean
  /** 限制本次读取允许收集的行数。 */
  maxRows?: number
  /** 树形查询的父子关系与加载配置。 */
  tree?: DataSpaceQueryTree
  /** 传给数据源的具名输入值。 */
  inputParams?: readonly DataSpaceQueryInput[]
  /** 是否合并同时在途的相同查询。 */
  singleFlight?: boolean
  /** 本次查询涉及的字段范围。 */
  fields?: ReadonlyArray<string | DataSpaceQueryField>
  /** 确定查询返回字段的选择方式。 */
  outputFieldMode?: 'MODEL' | 'REQUEST'
  /** 指定服务输出结果的组织形式。 */
  outputType?: string
  /** 描述下一级需要随父项读取的嵌套节点。 */
  children?: QueryParams['children']
}>

/** 嵌套查询中的模型节点与下级结果声明。 */
export type DataSpaceQueryNestedNode = Readonly<{
  /** 当前嵌套查询节点引用的模型。 */
  model: FormalModelDescriptor
  /** 本次处理涉及的列声明。 */
  columns: readonly DataColumn[]
  /** 描述下一级需要随父项读取的嵌套节点。 */
  children: readonly DataSpaceQueryNestedNode[]
}>

/** 正式模型查询输出的列与嵌套结果映射。 */
export type DataSpaceQueryProjection = Readonly<{
  /** 准备新行时可用的投影字段。 */
  newRowFields?: readonly string[]
  /** 本次处理涉及的列声明。 */
  columns: readonly DataColumn[]
  /** 声明层级或导航查询的根节点及模式。 */
  nested?: Readonly<{mode: 'navigation' | 'hierarchy'; root: DataSpaceQueryNestedNode}>
  /** 标识本次投影的持有者，用于核验来源。 */
  owner: object
  /** 用于比较投影配置是否仍一致的签名。 */
  signature: string
  /** 继续处理前核对执行域与请求仍然有效，失效即中止。 */
  assertCurrent: () => void
}>

/** 转换为服务协议后的查询选项，供请求装配使用。 */
export type DataSpaceWireQueryOptions = Readonly<{
  /** 描述下一级需要随父项读取的嵌套节点。 */
  children?: ReadonlyArray<Readonly<{modelName: string; options: DataSpaceWireQueryOptions}>>
  /** 限定返回行的过滤表达式。 */
  filter?: DataViewFilterWire
  /** 按服务约定编码的排序字段序列。 */
  sortFields?: ReadonlyArray<Readonly<{Field: string; OrderType: 'ascending' | 'descending'; Order: number}>>
  /** 请求读取的页序号。 */
  pageIndex?: number
  /** 每页请求的行数上限。 */
  pageSize?: number
  /** 是否按页继续读取后续结果。 */
  allPages?: boolean
  /** 是否对投影结果去重。 */
  distinct?: boolean
  /** 限制本次读取允许收集的行数。 */
  maxRows?: number
  /** 指定服务输出结果的组织形式。 */
  outputType?: string
  /** 确定查询返回字段的选择方式。 */
  outputFieldMode?: DataSpaceQueryOptions['outputFieldMode']
  /** 树形查询的父子关系与加载配置。 */
  tree?: Readonly<{keyField: string; parentField: string; nodeid: string; hasChildField: string; type: 'child' | 'parent'}>
  /** 本次查询涉及的字段范围。 */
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
  /** 传给数据源的具名输入值。 */
  inputParams?: ReadonlyArray<Readonly<{Name: string; Value: unknown}>>
}>

/** 已按正式协议组织的查询请求载荷。 */
export type DataSpaceWireQueryRequest = Readonly<{
  /** 协议中描述目标表与取值范围的查询主体。 */
  Table: ReadonlyArray<Readonly<Record<string, unknown>>>
  /** 按服务协议指定输出字段的选取方式。 */
  OutputFieldMode?: DataSpaceWireQueryOptions['outputFieldMode']
  /** 服务读取指定页所需的分页参数。 */
  PageParam?: Readonly<{index: number; size: number}>
  /** 树查询中用于识别节点的列名。 */
  keyField?: string
  /** 从父行提取关联值的字段。 */
  parentField?: string
  /** 当前展开的树节点标识。 */
  nodeid?: string
  /** 指示节点是否有子项的列名。 */
  hasChildField?: string
  /** 确定当前声明所采用的值类型或解释规则。 */
  type?: 'child' | 'parent'
}>
