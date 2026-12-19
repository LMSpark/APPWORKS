/**
 * @module @spark-appworks/spark-data:types/resource-relation-and-cascade
 * 职责：定义稳定资源关系、查询输入级联和字段联动状态。
 * 边界：资源关系不自动触发级联，值传递不授予目标权限。
 * AI用途：核对联动两端地址、输入字段及运行状态。
 */
import type { DataViewFilterTree } from '../query/filter/data-view-filter-contract'
import type { DataRow } from './foundation'

// ═══════════════════════════════════════════════════════
// 10. 数据资源关系 & DataView 输入级联
//
// DataResourceRelation 声明稳定资源间的完整过滤条件（数据 Schema）。
// DataViewCascade 只声明视图输入联动（UI/运行 Schema）。
// 两类关系分别索引、分别消费，不再合并成第三种关系。
// ═══════════════════════════════════════════════════════

/**
 * 数据资源关系 — 声明两个 DataTable 所对应资源之间的完整过滤条件。
 *
 * 纯数据结构描述，不涉及 UI 联动。
 * 消费者：计算列聚合函数（$sum/$count）、提交排序与资源结构设计。
 *
 * 条件可使用过滤树支持的运算符和值函数；本地聚合仅执行 DataViewFilterLocal 支持的函数。
 * 条件 field 属于子资源，GetTableField.Field 属于父资源。
 */
export type DataResourceRelationFieldMapping = Readonly<{
  /** 父资源提供关联值的字段。 */
  parentResourceField: string
  /** 子资源用于匹配关联值的字段。 */
  childResourceField: string
}>

/** 两个资源间稳定的关系定义，独立于运行时级联触发。 */
export type DataResourceRelation = {
  /** AppWorks 关系身份；外部适配关系应提供稳定值。 */
  relationId?: string
  /** 原始平台关系 ID，仅用于来源追踪。 */
  sourceRelationId?: string
  /** 关系名称（可选，用于日志和调试） */
  relationName?: string
  /** 父表名 */
  parentTable: string
  /** 子表名 */
  childTable: string

  /** 唯一关系条件真源；field 指向子表，GetTableField.Field 指向父表。函数定义完整保留。 */
  filterExpression: DataViewFilterTree


  // ── 声明性元数据 ──
  /** 父表记录更新时是否级联更新子表 */
  cascadeUpdate?: boolean
  /** 父表记录删除时是否级联删除子表 */
  cascadeDelete?: boolean}

/** DataSet 输入边界接受的历史关系形式；归一输出仅使用 DataResourceRelation。 */
export type DataResourceRelationInput = Omit<DataResourceRelation, 'filterExpression'> & {
  /** 用于匹配父子资源的完整过滤条件。 */
  filterExpression?: DataViewFilterTree
  /** 接收上游关联值的子表字段。 */
  childField?: string
  /** 从父行提取关联值的字段。 */
  parentField?: string
  /** 按字段对声明父子资源之间的匹配关系。 */
  fieldMappings?: readonly DataResourceRelationFieldMapping[]
  /** 以单个字段比较条件构造过滤器。 */
  condition?: Record<string, unknown>
}

/**
 * DataView 输入级联 — 显式声明源/目标 DataView 和字段过滤绑定。
 *
 * 它与 DataResourceRelation 独立，不从资源关系自动推导。
 *
 * @example
 * ```json
 * {
 *   "parentTable": "Users", "childTable": "Orders",
 *   "parentViewId": "userGrid",
 *   "childViewId": "orderGrid",
 *   "filterBindings": [{ "targetField": "userId" }]
 * }
 * ```
 */
export type DataViewCascadeFilterBinding = Readonly<{
  /** 源字段值；省略表示源视图选中行主键数组，指针只参与取值。 */
  sourceField?: string
  /** 作为目标 DataView 查询过滤条件的字段。 */
  targetField: string
  /** 缺省按标量eq/数组in；contains只接受文本，适用于名称等搜索输入。 */
  operator?: 'eq' | 'in' | 'contains'
  /** 空字符串或null不形成筛选；空数组仍表示无候选，不会扩大范围。 */
  omitEmpty?: boolean
  /** 原生值缺失时的公开 Dataset Plan 策略；省略沿既有空值行为。 */
  emptyValueMode?: 'emptyResult' | 'omit' | 'asNull'
}>

/** 父视图原生值到子视图查询输入的映射；与过滤字段绑定共同参与一次级联。 */
export type DataViewCascadeInputBinding = Readonly<{
  /** 省略时取父视图选中主键数组，字段值仍由统一值绑定解析。 */
  sourceField?: string
  /**
   * 查询配置的正式属性路径；不接受任意对象路径或权限属性。
   * `queryContext.<键名>`只写入该调用参数键并保留其他键（如宿主注入的dataSpaceId），撤销时删除该键；同一级联不得与整体queryContext混用。
   */
  target: 'queryContext' | `queryContext.${string}` | 'pageSize' | 'queryConfig.outputType' | 'queryConfig.allPages' | 'queryConfig.maxRows'
    | 'queryConfig.tree.keyField' | 'queryConfig.tree.parentField' | 'queryConfig.tree.nodeId'
    | 'queryConfig.tree.hasChildrenField' | 'queryConfig.tree.mode'
  /** 显式将JSON文本解码为调用参数对象；省略保留原生类型。 */
  format?: 'json'
  /** 空字符串或null撤销此目标属性；不会拆分普通字符串。 */
  omitEmpty?: boolean
  /** 同一父视图中控制该输入的字段值；不满足时撤销目标属性，保留父字段草稿。 */
  when?: Readonly<{field: string; equals: string | number | boolean | null}>
}>

/** 原生输入值约束目标视图查询；不引用 DataResourceRelation。 */
export type DataViewQueryCascade = {
  /** 标识由上游输入驱动查询的级联。 */
  kind?: 'query'
  /** AppWorks 级联身份。 */
  cascadeId?: string
  /** 原始平台关系 ID，仅用于来源追踪。 */
  sourceRelationId?: string
  /** 源 DataTable 名。 */
  parentTable: string
  /** 源 DataView ID。 */
  parentViewId: string
  /** 目标 DataTable 名。 */
  childTable: string
  /** 目标 DataView ID。 */
  childViewId: string
  /** 源字段到目标过滤字段的绑定。 */
  filterBindings: readonly DataViewCascadeFilterBinding[]
  /** 多个父值共同配置子视图查询；与filterBindings至少有一项，全部校验后应用。 */
  inputBindings?: readonly DataViewCascadeInputBinding[]
  /** 所有父字段条件满足才查询；关闭时清空候选及选择，保留父输入。 */
  when?: ReadonlyArray<Readonly<{field: string; equals: string | number | boolean | null}>>
  /** 源变化时是否自动重新查询目标视图（默认 true）。 */
  autoLoad?: boolean
}

/** 由父输入和子字段目标组成的显式字段联动规则。 */
export type DataViewFieldCascade = Readonly<{
  /** 标识用于更新字段候选或值的级联。 */
  kind: 'field'
  /** 在级联配置中定位本条规则。 */
  cascadeId: string
  /** 在所属数据空间内定位表的键。 */
  tableName: string
  /** 在所属表内定位命名视图。 */
  viewId: string
  /** 接收级联结果的字段。 */
  targetField: string
  /** 原生字段值，或按选项 DataView 配置编码的选中值字符串。 */
  valueFormat: 'native' | 'selection-string'
  /** field 缺省时取该视图选中主键数组；指针和编辑覆盖仅属于取值绑定。 */
  parents: ReadonlyArray<Readonly<{
    /** 在所属数据空间内定位表的键。 */
    tableName: string;
    /** 在所属表内定位命名视图。 */
    viewId: string;
    /** 在所属行或字段配置中定位目标列。 */
    field?: string; parameter: string }>>
  /** scope 为同伴空间 ID 时 tableName 为其正式模型名称；父输入与目标仍属本 DataSet。 */
  optionsView: Readonly<{ scope?: string; tableName: string; viewId: string }>
  /** 约束候选变化时保留或清除选值的方式。 */
  valuePolicy: Readonly<{ mode: 'retain' } | { mode: 'clear' | 'retain-valid';
    clearValue: string | number | boolean | null | ReadonlyArray<string | number | boolean> }>
}>

/** 同一持久关系域中的两种独立运行语义。 */
export type DataViewCascade = DataViewQueryCascade | DataViewFieldCascade

/** 数据集中定位字段级联端点的视图与字段地址。 */
export type DataViewFieldCascadeAddress = Readonly<{
  /** 在所属数据空间内定位表的键。 */
  tableName: string
  /** 在所属表内定位命名视图。 */
  viewId: string
  /** 在所属行或字段配置中定位目标列。 */
  field: string
}>

/** 一次字段级联的运行状态，供消费者判断输入和选项是否可用。 */
export type DataViewFieldCascadeState = Readonly<{
  /** 字段候选的加载与失败状态。 */
  status: 'idle' | 'loading' | 'ready' | 'error'
  /** 本次查询使用的投影、筛选及分页选项。 */
  options: readonly DataRow[]
  /** 当前选值与最新候选的匹配状态。 */
  valueStatus: 'empty' | 'valid' | 'invalid' | 'unverified'
  /** 本次处理未完成时保留的异常信息。 */
  error?: string
}>

/** 唯一定位一个 DataView 输入级联。 */
export type DataViewCascadeSelector = Readonly<{
  /** 在级联配置中定位本条规则。 */
  cascadeId: string
  /** 关系或级联中提供输入的父表。 */
  parentTable?: never
  /** 在父表内定位提供输入的视图。 */
  parentViewId?: never
  /** 关系或级联中接收输入的子表。 */
  childTable?: never
  /** 在子表内定位接收输入的视图。 */
  childViewId?: never
} | {
  /** 关系或级联中提供输入的父表。 */
  parentTable: string
  /** 在父表内定位提供输入的视图。 */
  parentViewId: string
  /** 关系或级联中接收输入的子表。 */
  childTable: string
  /** 在子表内定位接收输入的视图。 */
  childViewId: string
  /** 在级联配置中定位本条规则。 */
  cascadeId?: string
}>
