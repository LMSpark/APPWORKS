/**
 * @module @spark-appworks/spark-data:types/column-and-table
 * 职责：定义列类型、计算规则、选项来源及表字段配置。
 * 边界：列声明不能覆盖原行权限，候选值不等同于正式提交值。
 * AI用途：选择字段类型并核对计算列和选项绑定。
 */
import type { DataViewFilterFunctionCapability } from '../query/filter/data-view-filter-contract'
import type { Method } from '@spark-appworks/spark-utils'
import type { DataRow } from './foundation'

// ═══════════════════════════════════════════════════════
// 2. 列类型系统
//
// 描述 DataTable 中每一列的值类型、验证属性和渲染元数据。
// 类型映射 → 列定义 → 计算列，是数据模型的最小构建块。
// ═══════════════════════════════════════════════════════

/**
 * 列类型字面量联合——涵盖 DataValidator 中所有已知类型。
 *
 * 末尾的 `(string & {})` 保持对自定义类型的开放性，同时不影响已知值的自动补全。
 */
export type ColumnType =
  // 数字类
  | 'number' | 'int' | 'integer' | 'decimal' | 'float' | 'double'
  // 字符串类
  | 'string' | 'varchar' | 'text'
  // 布尔
  | 'boolean' | 'bool'
  // 日期
  | 'date' | 'datetime' | 'time'
  // 复合
  | 'object' | 'array'
  // 枚举
  | 'enum'
  // 自定义扩展（保留开放，不影响已知值提示）
  | (string & {})

/** ColumnType → TypeScript 类型映射表，用于泛型推断和类型匹配 */
export type ColumnTypeMap = {
  // 数字类
  /** 通用数字列值。 */
  number: number
  /** 整数列值。 */
  int: number
  /** 整数列值的完整写法。 */
  integer: number
  /** 十进制数字列值。 */
  decimal: number
  /** 单精度浮点列值。 */
  float: number
  /** 双精度浮点列值。 */
  double: number
  // 字符串类
  /** 通用字符串列值。 */
  string: string
  /** 变长字符串列值。 */
  varchar: string
  /** 长文本列值。 */
  text: string
  // 布尔
  /** 布尔列值。 */
  boolean: boolean
  /** 布尔列值的短写。 */
  bool: boolean
  // 日期
  /** 日期列值，允许 Date 或 ISO 日期字符串。 */
  date: Date | string
  /** 日期时间列值，允许 Date 或 ISO 日期时间字符串。 */
  datetime: Date | string
  /** 时间列值。 */
  time: string
  // 复合
  /** 对象列值。 */
  object: Record<string, unknown>
  /** 数组列值。 */
  array: unknown[]
  // 枚举
  /** 枚举列值。 */
  enum: string | number
}

/**
 * 根据 ColumnType 字符串推断对应的 TypeScript 值类型。
 *
 * @example
 * ```ts
 * type T = InferColumnValue<'number'>  // number
 * type S = InferColumnValue<'date'>    // Date | string
 * type U = InferColumnValue<'json'>    // unknown（未注册到 ColumnTypeMap）
 * ```
 */
export type InferColumnValue<T extends ColumnType> =
  T extends keyof ColumnTypeMap ? ColumnTypeMap[T] : unknown

/** 计算列函数签名：接收当前行，返回计算值 */
export type ComputedColumnFn = {
  (row: DataRow): unknown}

/** 同一 DataSet 内的选项来源视图；viewId 省略为 default。 */
export type DataColumnOptionSource = {
  /** 同一页面运行实例中的同伴空间 ID；声明时 tableName 为该空间的正式模型名称。 */
  scope?: string
  /** 在所属数据空间内定位表的键。 */
  tableName: string
  /** 在所属表内定位命名视图。 */
  viewId?: string
  /** 与列值比较的选项字段。 */
  valueField: string
  /** 值函数候选的显示字段，省略用 valueField。 */
  labelField?: string
}

/** 列值引用核对配置；context 为选项查询参数名到本行字段名，fill 为本行目标字段到选项字段。 */
export type DataColumnOptionsView = DataColumnOptionSource & {
  /** 为候选查询指定上下文字段映射。 */
  context?: Record<string, string>
  /** 从候选行取值并回填目标字段的映射。 */
  fill?: Record<string, string>
}

/**
 * 值函数列：text 允许普通文本或值函数 JSON；json 须为 JSON 对象或数组，json-object 须为对象，
 * 其中字符串节点按值函数核对。sources 提供输入参数及接口公共参数候选。
 */
export type DataColumnValueFunction = {
  /** 区分文本、序列化文档与对象形式的输入。 */
  format: 'text' | 'json' | 'json-object'
  /** 限定当前环境支持的取值能力。 */
  capabilities?: DataViewFilterFunctionCapability[]
  /** 提供输入值的来源声明。 */
  sources?: {
    inputParams?: DataColumnOptionSource
    apiPublicParams?: DataColumnOptionSource
  }
}

/**
 * 数据列定义
 *
 * 分为两个部分：
 * - **数据属性**（name, type, isPrimaryKey, ...）：描述数据结构，供校验 / 计算列 / CRUD 使用
 * - **渲染属性**（label, visible, editable, ...）：描述 UI 呈现方式，供表格 / 表单组件消费
 *
 * 渲染属性均为可选，不影响纯数据层使用。
 * UI 组件通过 `DataSource.columns` 或 `DataView.columns` 读取列元数据。
 */
export type DataColumn = {
  /** 列名称 */
  name: string
  /**
   * 列值类型。已知类型见 `ColumnType`；未知业务类型按 unknown 处理。
   *
   * 常用值：`'string'` | `'number'` | `'boolean'` | `'date'` | `'datetime'`
   */
  type: ColumnType
  /** 列标题（UI 表头 / 表单标签 / 描述列标题）。未设置时 UI 回退到 `name` */
  label?: string
  /** 是否允许数据库 NULL 值 */
  allowDBNull?: boolean
  /** 默认值 */
  defaultValue?: unknown
  /** 是否为主键字段 */
  isPrimaryKey?: boolean
  /** 是否自增 */
  autoIncrement?: boolean
  /**
   * 正式模型字段是否允许作为通用 AI 批量新增的生成目标列。
   * 该标志属于 DataTable.columns 字段元数据，不是业务行或 DataView 配置；未设置时按未启用处理。
   * 此标志不授予数据权限，仍须消费原新增权限与字段权限。
   */
  allowAIAdd?: boolean

  /**
   * 是否为框架计算列（如 `_pk`）。
   *
   * 计算列的值由框架自动维护，不参与序列化（`DataTable.toJson()` 自动排除）。
   * UI 组件可通过 `columns.filter(c => !c.isComputed)` 获取用户定义列。
   */
  isComputed?: boolean

  // ── 验证属性 ──
  // 字段级验证元数据，UI 层通过 DataView.columns 读取并自动生成表单验证规则。
  // spark-data 保持框架无关，验证规则到 Element Plus FormItemRule 的转换由渲染层完成。

  /**
   * UI 必填标记。
   *
   * - `true`：表单中必填（生成 required 验证规则）
   * - 未设置时回退到 `!allowDBNull`（allowDBNull 显式为 false 也视为必填）
   */
  required?: boolean
  /** 字符串最小长度（仅 type 为 string 系列时生效） */
  minLength?: number
  /** 字符串最大长度（仅 type 为 string 系列时生效） */
  maxLength?: number
  /** 数值最小值（仅 type 为 number 系列时生效） */
  min?: number
  /** 数值最大值（仅 type 为 number 系列时生效） */
  max?: number
  /**
   * 正则校验模式（字符串形式，运行时编译为 RegExp）。
   *
   * @example `"^[\\w.-]+@[\\w.-]+\\.\\w+$"`
   */
  pattern?: string
  /** 正则校验失败时的自定义提示消息。未设置时使用默认提示 */
  patternMessage?: string
  /** 字符串首尾空白：reject 保存时拒绝，normalize 保存前去除；两者都把纯空白视为空值。 */
  trim?: 'reject' | 'normalize'
  /** 保存后本视图保留行中的非空值不得重复；只核已加载及待提交行，不替代服务端约束。 */
  unique?: boolean
  /** 仅本视图待新增行可写；既有行字段只读，保存拒绝对其修改。 */
  immutable?: boolean
  /** 保存前核对非空值在选项视图中唯一存在；fill 在本字段新增或变更时把匹配选项写回本行。 */
  optionsView?: DataColumnOptionsView
  /** 值函数字段，保存前按 DataViewFilter 值函数合同校验。 */
  valueFunction?: DataColumnValueFunction

  // ── 计算字段属性 ──

  /**
   * 计算列表达式（JS 表达式字符串）。
   *
   * 行字段直接引用（无需前缀），外部上下文通过 `ctx` 对象引用，
   * 子表聚合通过 `$sum` / `$count` / `$avg` / `$min` / `$max` / `$list` / `$join` 函数。
   * 当前源码按 DataResourceRelation 的 `childTable` 匹配子资源 default 视图。
   * 计算列先于 `view.aggregates` 求值，因此视图级聚合可以聚合计算列。
   *
   * @example
   * `"price * qty"`
   * `"firstName + ' ' + lastName"`
   * `"ctx.taxRate ? amount * ctx.taxRate : amount"`
   * `"$sum('OrderItems', 'amount')"`
   * `"$count('OrderItems')"`
   * `"$join('Tags', 'name', ' | ')"`
   */
  computeExpression?: string

  /**
   * 枚举选项（`type` 为 `enum` 时由标准组件 autoColumns 生成 `r-select`）。
   */
  enumOptions?: ReadonlyArray<Readonly<{value: string; label: string}>>
}

// ═══════════════════════════════════════════════════════
// 3. 表语义元数据
//
// 描述 DataTable 的"资源身份"和"业务角色"，不参与运行时行为，
// 是给 AI 规划、管理后台、建模工具、导出元数据时消费的语义标签。
// ═══════════════════════════════════════════════════════

/**
 * 表资源类型——标记该表背后对应的资源来源或承载形态。
 *
 * 推荐值：
 * - `database-table`   — 直接映射数据库表
 * - `database-view`    — 直接映射数据库视图
 * - `third-party-api`  — 数据由外部第三方 API 提供
 * - `static-data`      — 数据以内联/本地静态资源形式存在（唯一允许直接声明 rows 的资源类型）
 * - `dictionary`       — 明确对应字典/枚举/选项型资源
 * - `logical-view`     — 应用层拼装出的逻辑视图/投影视图
 *
 * 保留 `(string & {})` 扩展口，允许业务侧继续定义更细的资源类型。
 */
export type TableResourceType =
  | 'database-table'
  | 'database-view'
  | 'third-party-api'
  | 'static-data'
  | 'dictionary'
  | 'logical-view'
  | (string & {})

/** 表资源类型推荐值列表，供建模工具和校验使用 */
export const TABLE_RESOURCE_TYPE_RECOMMENDED_VALUES: readonly TableResourceType[] = [
  'database-table',
  'database-view',
  'third-party-api',
  'static-data',
  'dictionary',
  'logical-view',
]

/**
 * 表业务分类——标记当前表在业务模型中的角色。
 *
 * 推荐值：
 * - `master`    — 主表
 * - `child`     — 从表 / 明细表
 * - `reference` — 引用表 / 参考表 / 查找表
 */
export type TableBusinessCategory =
  | 'master'
  | 'child'
  | 'reference'
  | (string & {})

/** 表业务分类推荐值列表 */
export const TABLE_BUSINESS_CATEGORY_RECOMMENDED_VALUES: readonly TableBusinessCategory[] = [
  'master',
  'child',
  'reference',
]

/** 表绑定的后端模型身份；modelName 是查询用的模型 Name，不是物理资源名。 */
export type TableModelBinding = Readonly<{
  /** 指向字段所属或绑定的正式模型标识。 */
  modelId: string
  /** 正式模型的绑定名称，独立于场景内部表键。 */
  modelName: string
}>

/** 表级语义元数据接口，组合资源类型、资源 ID 和业务分类 */
export type TableSemanticMetadata = {
  /** 资源类型：决定该表是否允许直接声明静态 rows */
  resourceType?: TableResourceType
  /** 资源 ID：对应外部系统中的稳定标识，如库表名、字典编码、第三方资源编码或静态资源标识 */
  resourceId?: string
  /** 模型绑定：该表对应的后端模型；未绑定的本地表不声明 */
  modelBinding?: TableModelBinding
  /** 业务分类：标记当前表在业务模型中的角色 */
  businessCategory?: TableBusinessCategory}

// ═══════════════════════════════════════════════════════
// 4. 权限快照
//
// 权限由 lowcode 后端一次性计算并返回；前端只渲染和构造受约束的 mutation。
// ═══════════════════════════════════════════════════════

/** 字段可见性枚举 */
export enum FieldVisibility {
    /** 字段可按本次查询结果正常显示，写入许可另行核对。 */
Visible = 'visible',
    /** 仅展示按授权处理过的脱敏值，不能据此读取原文。 */
Masked = 'masked',
    /** 当前字段不应展示，也不能将原值作为回退内容。 */
Hidden = 'hidden'
}

/** 组件级别枚举 */
export enum ComponentLevel {
    /** 以整个模型为对象的组件层级。 */
Model = 'model',
    /** 针对一次组件实例的配置层级。 */
Instance = 'instance',
    /** 针对模型中具体字段的组件层级。 */
Field = 'field'
}

// ═══════════════════════════════════════════════════════
// 5. HTTP 端点 & 树 API
//
// 定义树操作端点族，是 CRUD API 中树相关部分的基接口。
// ═══════════════════════════════════════════════════════

/** HTTP 端点定义，描述一个 API 请求的完整元数据 */
export type HttpEndpoint = {
  /** 请求 URL */
  url: string
  /** HTTP 方法（复用 spark-utils Method，禁止再内联联合） */
  method?: Method
  /** 请求头 */
  headers?: Record<string, string>
  /** URL 查询参数 */
  params?: Record<string, unknown>
  /** URL 路径参数模板字段列表 */
  pathParams?: string[]
  /** API 基础地址 */
  baseURL?: string
}

/**
 * 树操作端点配置——flat/nested 双模式成套接口族。
 *
 * 每个端点均继承 `HttpEndpoint`，`url` 中可使用 `{id}`、`{parentId}` 等路径占位符。
 * flat 模式（node/children/path/subtree/move/search）与 nested 模式（nested/nestedSearch）可按需配置，互不依赖。
 */
export type TreeApi = {
  /** /tree/node — 获取单节点详情，params: id */
  node?: HttpEndpoint
  /** /tree/children — 获取直接子节点列表，params: parentId, limit? */
  children?: HttpEndpoint & {
    /** 最大返回子节点数，防止宽度爆炸 */
    limit?: number
  }
  /** /tree/path — 获取祖先链 ID 列表，params: id，response: { pathIds: string[] } */
  path?: HttpEndpoint
  /** /tree/subtree — 差量补齐路径区间（expandToNode 使用），params: fromId, toId, includeTargetChildren? */
  subtree?: HttpEndpoint & {
    /** 是否包含目标节点的直接子节点（默认 true） */
    includeTargetChildren?: boolean
  }
  /** /tree/move — 移动节点到新父节点下，params/body: id, newParentId?, index? */
  move?: HttpEndpoint
  /** /tree/search — 扁平模式搜索（返回匹配节点 + pathIds），params: keyword, limit? */
  search?: HttpEndpoint & {
    /** 最大返回匹配节点数，防止搜索结果过大 */
    limit?: number
  }
  /** /tree/nested — 获取嵌套层级树，params: rootId?, depthLimit?, limit?，response: NestedTreeNode[] */
  nested?: HttpEndpoint & {
    /** 最大递归深度，用于限制嵌套树展开层级 */
    depthLimit?: number
    /** 最大返回节点数，用于限制嵌套树总体体量 */
    limit?: number
  }
  /** /tree/nested/search — 层次模式搜索（返回匹配节点 + 嵌套祖先链），params: keyword, limit? */
  nestedSearch?: HttpEndpoint & {
    /** 最大返回匹配节点数，防止层次搜索结果过大 */
    limit?: number
  }}

// ═══════════════════════════════════════════════════════
// 6. 表级元数据 & CRUD API
//
// TableMetadata 是 DataTable 的序列化形状，描述列、API、视图集合。
// ═══════════════════════════════════════════════════════

/**
 * CRUD 操作到端点的映射定义。
 *
 * 语义：描述"每个操作对应哪个接口"。
 * 这里只定义各 CRUD / Tree 操作对应的 URL、HTTP 方法和端点级参数，不包含重试、校验、转换等运行策略。
 */
export type CrudApi = TreeApi & {
  /** 创建单条记录 */
  create?: HttpEndpoint
  /** 拉取单条记录 */
  retrieve?: HttpEndpoint & {
    /** 拉取选项 */
    options?: RetrieveRecordOptions
  }
  /** 更新单条记录 */
  update?: HttpEndpoint
  /** 删除单条记录 */
  delete?: HttpEndpoint
  /** 事务提交端点（一次请求包含多个 CRUD 操作） */
  transaction?: HttpEndpoint
  /** 列表查询端点 */
  list?: HttpEndpoint & {
    /** 分页配置 */
    pagination?: {
      /** 页码参数名 */
      pageParam?: string
      /** 每页大小参数名 */
      sizeParam?: string
      /** 排序参数名 */
      sortParam?: string
    }
  }
  /** 批量操作端点组 */
  batch?: {
    /** 批量创建 */
    create?: HttpEndpoint
    /** 批量更新 */
    update?: HttpEndpoint
    /** 批量删除 */
    delete?: HttpEndpoint
  }
  /** 导入端点 */
  import?: HttpEndpoint
  /** 导出端点 */
  export?: HttpEndpoint}

/** 单条记录拉取选项 */
export type RetrieveRecordOptions = {
  /** 是否将拉取结果同步回本地 rows。默认 true */
  syncToRows?: boolean
  /** 是否将拉取结果设为当前行。默认 false */
  setCurrentRow?: boolean}

/**
 * CRUD 通用运行策略配置。
 *
 * 语义：描述"调用端点时应用什么策略"。
 * 这里定义超时、重试、数据校验，以及请求/响应转换等运行期策略，不负责声明端点映射。
 */
export type CrudOperationConfig = {
  /** 请求超时（毫秒） */
  timeout?: number
  /** 重试次数 */
  retryCount?: number
  // ── 数据处理 ──
  /** 是否校验数据 */
  validateData?: boolean
  /** 原查询保存回执未知时，必须核验原请求终态才能结算；当前行读回仅用于诊断。 */
  requireOriginalReceipt?: true
  /** 请求数据转换函数 */
  transformRequest?: (data: unknown) => unknown
  /** 响应数据转换函数 */
  transformResponse?: (data: unknown, request: unknown) => unknown}
