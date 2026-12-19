/**
 * @module @spark-appworks/spark-data:query/filter/data-view-filter-contract
 * 职责：声明公开过滤树与值函数编辑契约。
 * 边界：树数据不含后端协议字段，编辑目录不授权函数执行。
 * AI用途：生成字段条件、逻辑组和编辑校验上下文。
 */
import type { DATA_VIEW_FILTER_OPERATORS } from './data-view-filter-catalog'

/** 公开过滤树的运算符；取自统一目录，不使用后端协议缩写。 */
export type DataViewFilterOperator = typeof DATA_VIEW_FILTER_OPERATORS[number]
/** 过滤值的递归 JSON 数据；解析拒绝非有限数、循环与数组空洞。 */
export type DataViewFilterJsonValue = null | boolean | number | string
  | readonly DataViewFilterJsonValue[] | DataViewFilterJsonObject
/** 过滤值对象；保留值函数扩展字段的原始 JSON 值。 */
export type DataViewFilterJsonObject = { readonly [key: string]: DataViewFilterJsonValue }

/** 字段条件；一元运算省略 value，其余运算要求显式值并保留空值。 */
export type DataViewFilterCondition = Readonly<{
  /** 在所属行或字段配置中定位目标列。 */
  field: string
  /** 决定比较规则与取值形状的运算符。 */
  operator: DataViewFilterOperator
  /** 按运算符解释的比较值。 */
  value?: DataViewFilterJsonValue
}>
/** and/or 条件组；子项继续使用同一公开过滤树，空组仍是合法结构。 */
export type DataViewFilterGroup = Readonly<{
  /** 决定子条件按全部或任一命中组合。 */
  logic: 'and' | 'or'
  /** 按当前逻辑组合的条件或嵌套分组。 */
  filters: readonly DataViewFilterTree[]
}>
/** 公开过滤树只由字段条件或逻辑组组成，不混入协议 Type/Filters。 */
export type DataViewFilterTree = DataViewFilterCondition | DataViewFilterGroup
/** 过滤解析或编辑校验的问题；path 指向原树中的出错位置。 */
export type DataViewFilterIssue = Readonly<{
  /** 便于调用方区分过滤表达式错误的分类码。 */
  code: 'invalid-json' | 'invalid-node' | 'invalid-operator' | 'field-required'
    | 'value-required' | 'invalid-value-function' | 'invalid-value' | 'cycle'
    | 'unknown-field' | 'operator-not-allowed' | 'max-depth' | 'max-rules'
  /** 定位错误所在的过滤条件或分组。 */
  path: string
  /** 向调用方解释当前处理结果或失败原因。 */
  message: string
}>
/** 编辑校验使用的字段类型与运算符集合；显式空集合不采用默认目录。 */
export type DataViewFilterField = Readonly<{
  /** 供表达式引用的名称，与显示标签分开。 */
  name: string
  /** 确定当前声明所采用的值类型或解释规则。 */
  type: 'text' | 'number' | 'boolean' | 'date' | 'datetime' | 'select'
  /** 该字段允许使用的比较运算符。 */
  operators?: readonly DataViewFilterOperator[]
}>
/** 已有过滤树的编辑校验边界，提供字段与深度、条件数限制。 */
export type DataViewFilterValidationContext = Readonly<{
  /** 校验引用时可用的字段及其运算符。 */
  fields: readonly DataViewFilterField[]
  /** 允许的最大分组嵌套深度。 */
  maxDepth?: number
  /** 限制表达式中允许的条件数量。 */
  maxRules?: number
  /** 仅编辑校验使用；未提供时不把编辑器目录当作后端函数白名单。 */
  valueFunctions?: DataViewFilterFunctionContext
}>

/** 以 Type 标识的值函数数据；函数实际求值由执行端负责。 */
export type DataViewFilterValueFunction = DataViewFilterJsonObject & Readonly<{
  /** 服务协议用来区分表达式或取值函数的类型标记。 */
  Type: string
}>
/** 值函数编辑器的可选值及禁用状态。 */
export type DataViewFilterValueOption = Readonly<{
  /** 供界面显示的名称，与实际存储值分开。 */
  label: string
  /** 选中选项时写入表达式的值。 */
  value: string | number | boolean
  /** 标记当前候选是否禁止选择。 */
  disabled?: boolean
}>
/** 值函数编辑器可引用的表字段名称及显示标签。 */
export type DataViewFilterFunctionTableField = Readonly<{
  /** 供表达式引用的名称，与显示标签分开。 */
  name: string;
  /** 供界面显示的名称，与实际存储值分开。 */
  label?: string
}>
/** 值函数编辑器的表与字段目录，不代表查询结果或物理表绑定。 */
export type DataViewFilterFunctionTable = Readonly<{
  /** 供表达式引用的名称，与显示标签分开。 */
  name: string
  /** 供界面显示的名称，与实际存储值分开。 */
  label?: string
  /** 该来源表中可供取值的字段。 */
  fields?: readonly DataViewFilterFunctionTableField[]
  /**
   * 字段未提供时，独立编辑器按所选模型或表达式显式引用调用此目录读取器。
   * 显式空 fields 表示已加载的空目录，不再调用；读取失败保留原草稿。
   * 读取器由正式数据 owner 提供并核对身份/数据权限；不查询业务行、不执行值函数，不能序列化进过滤树。
   */
  loadFields?: () => Promise<readonly DataViewFilterFunctionTableField[]>
}>
/** 按流程模型 ID 分组的节点选项，供值函数字段选择。 */
export type DataViewFilterFlowNodeOptions = Readonly<Record<string, readonly DataViewFilterValueOption[]>>
/** 控制扩展值函数编辑入口的能力标识，不授予后端执行权限。 */
export type DataViewFilterFunctionCapability = 'huoshan' | 'api-account' | 'coze-auth'
/** 值函数编辑目录与扩展定义；不作为后端函数白名单。 */
export type DataViewFilterFunctionContext = Readonly<{
  /** 表达式可引用的来源表。 */
  tables?: readonly DataViewFilterFunctionTable[]
  /** 关联取值可选的字段。 */
  relatedFields?: readonly DataViewFilterValueOption[]
  /** 运行环境提供的系统参数候选。 */
  systemParams?: readonly DataViewFilterValueOption[]
  /** 允许选用的分组取值类型。 */
  groupValueTypes?: readonly DataViewFilterValueOption[]
  /** 接口声明的公共参数。 */
  apiPublicParams?: readonly DataViewFilterValueOption[]
  /** 取值函数可选择的输入参数。 */
  inputParams?: readonly DataViewFilterValueOption[]
  /** 可供配置选择的接口账号引用。 */
  apiAccounts?: readonly DataViewFilterValueOption[]
  /** 限定当前环境支持的取值能力。 */
  capabilities?: readonly DataViewFilterFunctionCapability[]
  /** 流程模型候选项。 */
  flowModelOptions?: readonly DataViewFilterValueOption[]
  /** 按流程模型标识索引其可选节点。 */
  flowNodeOptionsByModelId?: DataViewFilterFlowNodeOptions
  /** 可用取值函数及其参数定义。 */
  definitions?: readonly DataViewFilterFunctionDefinition[]
}>
/** 值函数字段的静态选项或依当前函数值计算的选项。 */
export type DataViewFilterFunctionOptions = readonly DataViewFilterValueOption[]
  | ((value: DataViewFilterValueFunction, context: DataViewFilterFunctionContext) => readonly DataViewFilterValueOption[])
/** 根据函数值和编辑上下文判定字段可见性的条件。 */
export type DataViewFilterFunctionPredicate = (value: DataViewFilterValueFunction, context: DataViewFilterFunctionContext) => boolean
/** 值函数编辑字段的控件、必填、选项与可见性声明。 */
export type DataViewFilterFunctionField = Readonly<{
  /** 参数在取值函数配置中的键。 */
  key: string
  /** 供界面显示的名称，与实际存储值分开。 */
  label: string
  /** 编辑该参数所用的控件。 */
  control?: 'text' | 'password' | 'textarea' | 'json' | 'select' | 'checkbox'
  /** 标记函数参数是否必须提供。 */
  required?: boolean
  /** 是否允许同时选取多个值。 */
  multiple?: boolean
  /** 编辑参数时可用的候选来源。 */
  options?: DataViewFilterFunctionOptions
  /** 控制参数在当前配置下是否显示。 */
  visible?: DataViewFilterFunctionPredicate
}>
/** 值函数编辑定义与校验器；只校验数据，不执行后端函数。 */
export type DataViewFilterFunctionDefinition = Readonly<{
  /** 确定当前声明所采用的值类型或解释规则。 */
  type: string
  /** 供界面显示的名称，与实际存储值分开。 */
  label: string
  /** 函数接受的参数及编辑约束。 */
  fields: readonly DataViewFilterFunctionField[]
  /** 判断该取值函数在当前上下文中是否可用。 */
  enabled?: (context: DataViewFilterFunctionContext) => boolean
  /** 核对取值函数参数是否满足当前定义。 */
  validate?: (value: DataViewFilterValueFunction, context: DataViewFilterFunctionContext) => string | null
}>
