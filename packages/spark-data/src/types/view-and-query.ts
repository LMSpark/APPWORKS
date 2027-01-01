/**
 * @module @spark-appworks/spark-data:types/view-and-query
 * 职责：描述命名视图的查询、排序、聚合和结果配置。
 * 边界：查询参数只约束读取范围，不改变表级服务合同。
 * AI用途：核对筛选、分页和排序怎样进入一次视图调用。
 */
import type { DataViewFilterTree } from '../query/filter/data-view-filter-contract'
import type { DataViewKey } from '../core/data-view-key'
import type { DataRow } from './foundation'
import type { ColumnType, DataColumnOptionsView } from './column-and-table'
import type { TreeConfig } from './tree'
import type { CommitMode } from './request-state'

// ═══════════════════════════════════════════════════════
// 7. 过滤 & 排序
//
// 树形过滤表达式和排序数组，用于视图级数据筛选和排序。
// ═══════════════════════════════════════════════════════

/** 排序方向（小写） */
export type SortDirection = 'asc' | 'desc'

/** 排序规则项（direction 默认 'asc'） */
export type SortField = {
  /** 排序字段名 */
  field: string
  /** 排序方向，默认升序 */
  direction?: SortDirection}

/**
 * 排序表达式——统一数组格式，UI 和服务端提交共用。
 *
 * @example
 * ```ts
 * // 单字段升序（direction 可省略，默认 'asc'）
 * [{ field: 'name' }]
 * // 多字段排序
 * [{ field: 'age', direction: 'desc' }, { field: 'name' }]
 * ```
 */
export type SortExpression = SortField[]

// ═══════════════════════════════════════════════════════
// 8. 视图级元数据 & 聚合
//
// ViewMetadata 是 DataView 的序列化形状，描述行数据、过滤、排序、聚合等视图层配置。
// ═══════════════════════════════════════════════════════

/**
 * 视图聚合函数类型。
 *
 * 配置在 `ViewMetadata.aggregates`（运行时为 `view.aggregates`）上。DataView 会先
 * 对 `computeExpression` 求值，再按 aggregates 的 key 生成输出行：
 * `view.aggregateResult[key]` / `view.selectionAggregateResult[key]`。
 *
 * - `sum`   — `Number(raw ?? 0)` 累加；null/undefined 按 0，非数字会得到 NaN
 * - `count` — 非 null/undefined 值计数（空字符串也计数）
 * - `avg`   — 对可转为数字的值求平均；空集或无有效数字 → 0
 * - `min`   — 可转为数字的最小值；空集或无有效数字 → undefined
 * - `max`   — 可转为数字的最大值；空集或无有效数字 → undefined
 * - `join`  — 字符串拼接（默认 `", "` 分隔，跳过 null/undefined/空串；空集 → ''）
 */
export type AggregateType = 'sum' | 'count' | 'avg' | 'min' | 'max' | 'join'

/** 视图聚合输出行（key 来自 aggregates 的输出字段名） */
export type AggregateResultRow = {
  [field: string]: number | string | undefined}

/**
 * 单个聚合列配置。
 *
 * - `type`  — 聚合函数（sum / count / avg / min / max / join）
 * - `field` — 源字段名（省略时默认与 key 同名），可指向基础列或计算列
 * - `separator` — `join` 的字符串分隔符
 *
 * @example
 * ```json
 * {
 *   "totalPrice": { "type": "sum", "field": "price" },
 *   "avgScore":   { "type": "avg", "field": "score" }
 * }
 * ```
 */
export type AggregateColumnConfig = {
  /** 聚合函数类型 */
  type: AggregateType
  /**
   * 源字段名（聚合哪个字段的值；省略时默认取与 aggregates 的 key 同名的字段）。
   *
   * 注意：`field` 只决定从行里读哪个源字段，结果仍写入 aggregates 的 key。
   */
  field?: string
  /** join 聚合分隔符（默认 ', '），仅 type='join' 时有效 */
  separator?: string}

/** DataView 对一个 DataTable 资源字段或派生字段的稳定投影。 */
export type DataViewFieldProjection = Readonly<{
  /** 在投影中定位字段声明。 */
  fieldId: string
  /** 区分直接引用资源字段与派生字段。 */
  source: 'resource' | 'derived'
  /** 关联原资源字段的正式标识。 */
  resourceFieldId: string | null
  /** 资源端提供原值的字段名。 */
  resourceField: string
  /** 视图消费投影值时使用的列名。 */
  viewField: string
  /** 确定当前声明所采用的值类型或解释规则。 */
  type: ColumnType
  /** 供界面显示的名称，与实际存储值分开。 */
  label: string
  /** 是否将该字段投影到查询结果。 */
  output: boolean
  /** 多个排序字段的优先级。 */
  sortOrder: number
  /** 指定该列按升序或降序排列。 */
  sortDirection: SortDirection | null
  /** 字段在分组投影中的位置。 */
  group: number
  /** 是否对投影结果去重。 */
  distinct: boolean
  /** 标记投影字段是否参与主键。 */
  primaryKey: boolean
  /** 投影声明保存的取值文本。 */
  value: string
  /** 声明如何从输入或上下文取得目标值。 */
  valueFunction: string
  /** 用于派生取值或判断关联的表达式。 */
  expression: string
}>

/** 后端无关的视图查询上下文；具体适配器解释其中的身份和输入参数。 */
export type DataViewQueryContext = Readonly<Record<string, unknown>>

/** 将目标字段的文本contains条件解释为辅助视图匹配后的值集合；不改变模型关系或选中值。 */
export type DataViewFilterLookupConfig = Readonly<{
  /** 当前视图的正式输出字段；其他操作符继续按原字段值过滤。 */
  field: string
  /** 同一DataSet内的完整空间ID@模型名称@视图名称；不允许回退绑定。 */
  sourceViewKey: DataViewKey
  /** 辅助视图用于文本contains查询的字段，必须可读且未脱敏。 */
  matchField: string
  /** 辅助结果映射到目标字段的原生值；不默认替换成源主键。 */
  valueField: string
}>

/**
 * 数据视图元数据
 *
 * 视图层关注点：行数据、过滤、排序、分页、树配置、聚合、序列化字段。
 * 当表的 resourceType = 'static-data' 时，才应在配置中直接声明 rows；
 * 其他资源类型应把数据视为远端来源，通过 requestData/loadFromServer 等机制获取。
 */
export type ViewMetadata = {
  /**
   * 查询成功接纳结果后的页面script.js函数名；省略或空字符串禁用。不存脚本体。
   * 页面宿主以{view, dataViewKey, signal}调用；非页面消费者可订阅requestCompleted。
   * 失败、过期响应、初始灌入及普通编辑不触发；函数异常不撤销已接纳的查询结果。
   */
  onRequestComplete?: string
  /** 所属表名 */
  tableName?: string
  /** 视图 ID */
  viewId?: string
  /** 视图对资源字段的稳定投影；viewId 可直接承载外部模型 ID。 */
  fieldProjection?: readonly DataViewFieldProjection[]
  /**
   * 普通新行可提交的完整字段范围，不含原生生成/独立传递的主键。
   * 省略保持既有输出字段合同；空数组不接受普通输入。只收窄输入，不授予权限或扩大查询输出。
   * 显式范围必须由原查询owner的newRowFieldAccess支持，非输出字段仍须属于正式DataTable。
   */
  newRowFields?: readonly string[]
  /** 由 DataView 随查询提交、由 DataTable.crudService 适配的后端无关上下文。 */
  queryContext?: DataViewQueryContext
  /** 查询模式、输出字段、服务器节点参数及读取范围；每次刷新沿用，空对象恢复默认。不含结果或权限。 */
  queryConfig?: Readonly<Pick<QueryParams, 'parentResult' | 'outputType' | 'tree' | 'pagination' | 'allPages' | 'distinct' | 'maxRows' | 'fields' | 'children' | 'sourceInputMode'> & {
    /** 结果缓存：省略/none禁用，page随本次DataSet释放，browser仅当前浏览器会话内复用。需查询适配器支持；刷新、保存及身份变化清除。 */
    cacheType?: 'none' | 'page' | 'browser'
    /** 父输入及过滤输入变化是否自动查询；缺省true，false等待显式查询，不限制翻页和排序。 */
    autoQuery?: boolean
    /** 文本条件的辅助值查询配置；完整取值并核权限，不修改来源视图状态。仅支持一级辅助查询；来源不得有查询级联依赖。 */
    filterLookups?: readonly DataViewFilterLookupConfig[]
  }>
  /**
   * 视图行数据。
   *
   * 当前建模约定：仅当表的 resourceType = 'static-data' 时，才应在配置中直接声明 rows；
   * 其他资源类型应把数据视为远端来源，通过 requestData/loadFromServer 等机制获取。
   */
  rows?: DataRow[]
  /** 过滤表达式 */
  filterExpression?: DataViewFilterTree
  /**
   * 视图常驻范围，只由视图配置设定；每次查询及本地过滤都与级联约束、当前过滤按 AND 合并。
   * setFilter、筛选区和完整表达式编辑只改 filterExpression，不能替换或放宽本范围；GetInputParam 取本视图 queryContext。
   */
  scopeFilter?: DataViewFilterTree
  /** 排序表达式 */
  sortExpression?: SortExpression
  /** 请求成功后自动将 currentRow 设为第一行 */
  autoCurrentFirst?: boolean
  /** 请求成功后自动将 selectedRows 设为第一行 */
  autoSelectFirst?: boolean
  /** 当前页码 */
  page?: number
  /** 每页行数 */
  pageSize?: number
  /** 树结构字段配置（idField/parentIdField/textField/depthLimit/lazy/treeMode），属于视图层关注点 */
  treeConfig?: TreeConfig
  /**
   * 值字段名（用于 value getter/setter 序列化）。
   * 未指定时回退到主键字段。
   *
   * - 单字段：`'code'` → value 返回各选中行的 code 字段值
   * - 多字段（复合值）：`['code', 'region']` → value 以 `:` 连接各字段，如 `'A:US'`
   */
  valueField?: string | string[]
  /**
   * 标签显示字段名（用于 labels / label getter，渲染 tag 时使用）。
   * 未指定时回退到主键值字符串。
   */
  labelField?: string
  /**
   * 值序列化分隔符（默认 ','）。
   *
   * - **非空字符串**（`','` / `'|'` / `';'` 等）：多选模式，value 以此分隔多个主键值
   * - **空字符串 `''`**：单选模式，value 仅保留一个值，赋值时不拆分
   *
   * 通过 `isMultiSelect` getter 可读取当前模式。
   */
  selectionDelimiter?: string
  /**
   * 是否在 DataSet 初始化后自动加载数据（默认 false）。
   *
   * 设为 `true` 时，页面调用渲染层在构建 DataSet 后自动调用 `view.requestData()`，
   * 业务脚本无需在 `__init__` 中手动编写加载代码。
   * DataSet.triggerAutoLoad 遍历所有表的视图，仅对空闲且启用 autoLoad 的视图发起请求；
   * 请求由各视图绑定的数据源执行，父值依赖与在途请求复用由 requestData 处理。
   */
  autoLoad?: boolean
  /**
   * 增删改提交模式（默认 `'immediate'`）。
   *
   * - `'immediate'`（默认）：`addRow` / `editRowById` / `removeRow` 立即调用对应网络 CRUD（如已配置 API）
   * - `'staged'`：仅修改内存并标记脏状态，调用 `saveChanges()` 批量提交
   */
  commitMode?: CommitMode
  /** false 时禁止删除既有记录：删除呈现为 disabled，removeRow 及保存拒绝；撤销本地新增不受影响。 */
  allowDelete?: boolean
  /** 本视图或其查询级联子视图有未提交修改时，拒绝切换当前行与选中行。 */
  lockCurrentWhilePending?: boolean
  /**
   * 本视图的列选项来源：字段名 → optionsView，替换该列的表级 optionsView。
   * 同表多个视图承载不同来源语义时使用；编辑回填、保存引用核对与写回都按当前视图生效，其余列规则不变。
   */
  fieldOptions?: Readonly<Record<string, DataColumnOptionsView>>
  /**
   * 视图级聚合配置——输出名 → 聚合列配置。
   *
   * `aggregates` 是配置态输出，会被 `DataView.toJson()` 持久化；每个 key 是
   * `aggregateResult / selectionAggregateResult` 上的结果字段名。`config.field` 只决定从哪一列取源值，
   * 因而 key 与 field 可以不同。
   *
   * 聚合配置与列定义（`DataColumn.computeExpression`）完全独立：
   * 列负责逐行求值，聚合负责对已求值的行集合做整列汇总。
   * 正式远程owner禁止该本地算法；原配置保留，读取汇总成员抛出aggregateError，不自动转换为fieldProjection。
   */
  aggregates?: Record<string, AggregateColumnConfig>}

// ═══════════════════════════════════════════════════════
// 16. CRUD 服务类型
//
// CRUD 操作结果、查询参数、批量结果和运行策略配置。
// ═══════════════════════════════════════════════════════

/** CRUD 结果共用的诊断字段；成功和失败必须由 success 判别。 */
export type CrudResultDetails = {
  /** 错误消息或成功提示。 */
  message?: string
  /** 机器可读错误码。 */
  code?: string
  /** 结果产生时间。 */
  timestamp?: number
}

/** 已确认成功的 CRUD 结果；data 仍可省略以兼容无载荷操作。 */
export type CrudSuccess<T = unknown> = CrudResultDetails & {
  /** 成功分支的静态判别值。 */
  success: true
  /** 成功不携带失败原因，通用诊断读取此属性只会得到 undefined。 */
  error?: never
  /** 成功时的返回数据。 */
  data?: T
}

/** 明确失败的 CRUD 结果；失败分支不得被调用方解释为成功。 */
export type CrudFailure<T = unknown> = CrudResultDetails & {
  /** 失败分支的静态判别值。 */
  success: false
  /** 资源可能附带的失败上下文，不代表写入已应用。 */
  data?: T
  /** 失败原因。 */
  error?: Error
}

/** CRUD 操作结果；调用方按 success 穷举成功与失败分支。 */
export type CrudResult<T = unknown> = CrudSuccess<T> | CrudFailure<T>

/** 本次 DataView 刷新调用的结果。延期的 success 表示已登记，实际读取仍待执行。 */
export type DataViewRefreshResult = Readonly<CrudResult & {
  /** 说明刷新是否生效及是否需要后续处理。 */
  refreshStatus: 'read' | 'deferred' | 'failed' | 'invalidated'
}>

/** 显式Join子查询计划；模型使用同场景正式注册名，过滤和字段由所属模型查询责任方校验。 */
export type DataViewQueryChild = Readonly<{
  /** 同场景正式模型名称，不是内部表键或物理资源名称。 */
  modelName: string
  /** 本模型非空、不重复的正式输出字段名，不允许覆盖输出别名。 */
  fields: readonly string[]
  /** 本子模型的过滤树；不在浏览器对已返回行模拟SQL连接过滤。 */
  filter?: DataViewFilterTree
  /** 显式后继子查询；不从模型关系自动展开，不配置独立分页。 */
  children?: readonly DataViewQueryChild[]
}>

/**
 * 分页查询参数 - 支持权限快照传递
 */
export type QueryParams = {
  /** 读取同DataSet父视图当前行的直接子结果；只引用完整父键与正式子模型名，不发独立HTTP。 */
  parentResult?: Readonly<{
    /** 父视图的空间ID@正式模型名@视图ID。 */
    dataViewKey: DataViewKey
    /** 本目标视图所属的正式直接子模型Name。 */
    childModelName: string
  }>
  /** paged保留既有分页；none显式不发送分页参数，与显式页码/页大小及allPages冲突。 */
  pagination?: 'paged' | 'none'
  /** 页码 */
  page?: number
  /** 每页大小 */
  pageSize?: number
  /** 请求查询责任方读取过滤条件下的完整集合；省略或false保留分页。SPARK API逐页校验后一次发布结果。 */
  allPages?: boolean
  /** 请求服务器在查询结果上应用 DISTINCT，不在前端对已返回行去重；省略时由责任方按false处理。 */
  distinct?: boolean
  /** 完整集合允许的最大行数，正安全整数；SPARK API省略时为50000，超限报错而非截断。 */
  maxRows?: number
  /**
   * 查询责任方的输出模式。SPARK API默认Table；SelfRefData表示完整节点集合。
   * JSON来源可直接返回节点集合；需要定位节点时另配tree，来源要求由正式查询责任方校验。
   * DataView通过queryConfig持有此配置，过滤、排序、分页及刷新均沿用。
   */
  outputType?: string
  /** Join、Navigation与HierarchyData使用的显式子计划，场景继承根查询；嵌套最多64层，不允许祖先同名模型或同层重复。 */
  children?: readonly DataViewQueryChild[]
  /**
   * 正式资源来源入参的解释方式。省略或mapped按保存的取值映射解析context；direct按来源参数名直接读取context中的JSON值。
   * direct用于接口/逻辑视图来源测试，须提供全部正式来源参数，不执行其取值函数；不改变查询身份、数据权限或持久定义。
   * 由支持正式来源绑定的查询责任方执行，不能把此属性作为后端协议字段透传。
   */
  sourceInputMode?: 'mapped' | 'direct'
  /**
   * 显式服务器节点查询参数，交由正式查询owner执行；不同于DataView.treeConfig的树呈现结构。
   * 字段使用视图输出名，由正式模型绑定owner映射到模型Name；不从当前行或模型关系猜测节点。
   */
  tree?: Readonly<{
    /** 节点主键字段，非空。 */
    keyField: string
    /** 父节点字段，非空。 */
    parentField: string
    /** 本次查询的节点ID，非空字符串；根值也须显式提供。 */
    nodeId: string
    /** 子节点存在标志字段；省略时SPARK API使用hasChild。 */
    hasChildrenField?: string
    /** child查询直接子节点；parent定位祖先及各级同级节点；省略时为child。 */
    mode?: 'child' | 'parent'
  }>
  /** 排序字符串 */
  sort?: string
  /** 过滤条件 */
  filter?: DataViewFilterTree
  /** 搜索关键字 */
  search?: string
  /** 要查询的输出字段名；可由queryConfig持久声明，省略时使用视图投影。身份及依赖字段由查询适配器补齐。 */
  fields?: readonly string[]
  /** 要包含的关联数据 */
  include?: string[]
  /** 视图 ID */
  viewId?: string
  /** 视图配置 */
  viewConfig?: ViewMetadata
  /** 当前 DataView 的字段投影。 */
  projection?: readonly DataViewFieldProjection[]
  /** 当前 DataView 的运行查询上下文。 */
  context?: DataViewQueryContext
  /** 树模式 */
  treeMode?: 'flat' | 'nested'
  /** 父节点 ID */
  parentId?: string | number | null
  /** 根节点 ID */
  rootId?: string | number | null
  /** 最大展开深度 */
  depthLimit?: number
  /** 最大返回行数 */
  limit?: number

  /** 扩展参数 */
  [key: string]: unknown}

/** 批量操作结果 */
export type BatchResult = {
  /** 成功数量 */
  successCount: number
  /** 失败数量 */
  failureCount: number
  /** 各操作结果列表 */
  results: CrudResult[]
  /** 错误列表 */
  errors: Error[]
  /** 总耗时（毫秒） */
  totalTime?: number}
