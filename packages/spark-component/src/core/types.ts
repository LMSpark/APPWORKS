/**
 * @module @spark-appworks/spark-component:core/types
 * 职责：定义 types 相关的内部类型契约，支撑渲染器、props、zero-code 和运行时状态协作。
 * 边界：只描述 component-runtime 的类型结构，不直接渲染界面，也不发起数据请求。
 * AI用途：跨文件修改 types 行为或补齐配置类型时，用本模块确认共享类型边界。
 */
/**
 * SPARK 组件系统 - 核心类型定义
 *
 * 设计原则：
 * - 最小化类型，只定义必要的接口
 * - 能力系统通过 capabilities Map 实现（继承自 spark-utils CapabilityContext）
 */

// ============================================================================
// 组件定义（注册表使用）
// ============================================================================

/**
 * 组件定义 - Registry 中的条目
 */
export type ComponentDefinition = {
  /** 组件类型（kebab-case，如 'r-table'） */
  type: string
  /** Vue 组件实现 */
  component: unknown
  /** 扩展元数据 */
  meta?: Record<string, unknown>}

/**
 * 组件 children 传输策略（Registry meta.childrenMode）
 *
 * - `auto`：渲染器按组件声明自动判断；声明了 `children` prop 则走 prop，否则走默认 slot
 * - `prop`：强制将 SparkNode.children 作为 `children` prop 传给组件
 * - `slot`：强制将 SparkNode.children 作为默认 slot 递归渲染
 */
export type ComponentChildrenMode = 'auto' | 'prop' | 'slot'

// ============================================================================

// ============================================================================
// 筛选项配置（RendererFilter.vue 使用）
// ============================================================================

/**
 * 单个筛选项配置
 *
 * 简写：直接写字段名字符串，等价于 `{ field: 'xxx', component: 'text' }`。
 */
export type FilterItemConfig = {
  /** 字段名（映射到数据源字段） */
  field: string
  /** 显示标签（省略则用字段名） */
  label?: string
  /**
   * 输入组件类型（默认 `text`）
   *
   * 内置：`text` | `select` | `date` | `date-range` | `number` | `number-range` | `checkbox` | `radio`
   * 扩展：传任意组件 type 字符串
   */
  component?: 'text' | 'select' | 'date' | 'date-range' | 'number' | 'number-range' | 'checkbox' | 'radio' | (string & {})
  /** 可选项列表（`component = select / radio / checkbox` 时使用） */
  options?: Array<{ label: string; value: unknown }>
  /** 选项字段映射（options 来自 DataView 成员时使用） */
  optionLabelField?: string
    /** option Value Field 字段。 */
optionValueField?: string
  /** 与其他条件的逻辑关系（覆盖全局 filter.logic，默认继承） */
  logic?: 'and' | 'or'
  /** 跨列数（覆盖全局 filter.itemSpan） */
  span?: number
  /** 透传到筛选组件的原生 props（如 placeholder、clearable 等） */
  componentProps?: Record<string, unknown>}

// ============================================================================
// 注册表接口
// ============================================================================

/** 按组件类型与版本登记和查找组件，支持存在性检查、枚举及注销。 */
export type ComponentRegistry = {
  /** 注册一个或多个组件定义到注册表。 */
  register(...args: ComponentRegistrationArgs): void
  /** 省略版本读取默认实现，指定版本只返回精确匹配的登记。 */
  get(type: string, version?: string): ComponentDefinition | undefined
  /** 检查注册表是否包含指定 type。 */
  has(type: string): boolean
  /** 指定版本只撤下并存实现，省略版本则移除该类型的全部登记。 */
  unregister(type: string, version?: string): boolean
  /** 取得默认组件映射，并存版本按类型和版本精确读取。 */
  getAll(): ReadonlyMap<string, ComponentDefinition>
}

/** Component Registration Input 的输入数据。 */
export type ComponentRegistrationInput = Readonly<{
  /** 组件类型标识（kebab-case）。 */
  type: string
  /** Vue 组件实现。 */
  component: unknown
  /** 扩展元数据（如 childrenMode）。 */
  meta?: Record<string, unknown> | undefined
  /** silent 控制覆盖日志。pinnedOnly 为已有默认组件追加仅显式锁版可选的独立实现。 */
  options?: { silent?: boolean; pinnedOnly?: boolean } | undefined
}>

/** 组件登记的两种调用形态，接受完整登记对象或按顺序传入类型、组件与可选元数据。 */
export type ComponentRegistrationArgs =
  | readonly [input: ComponentRegistrationInput]
  | readonly [
    type: string,
    component: unknown,
    meta?: Record<string, unknown>,
    options?: ComponentRegistrationInput['options'],
  ]



