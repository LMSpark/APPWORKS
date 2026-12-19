/**
 * @module @spark-appworks/spark-json-document:tree/tree-types
 * 职责：提供 JSON Document/schema 处理中的 tree types 能力，支撑 schema 标准化、审计和元数据保留。
 * 边界：只处理 JSON schema/document 结构，不耦合应用页面、Vue 组件或 AI 会话状态。
 * AI用途：校验或标准化配置 schema 时，用本模块确认 JSON 文档层的规则来源。
 */
/**
 * ═══════════════════════════════════════════════════════════════
 * tree/tree-types.ts — 树模型类型定义
 * ═══════════════════════════════════════════════════════════════
 */

import type { JsonPath, JsonValue, JsonObject } from '../core'

// ── 节点类型枚举 ───────────────────────────────────────────────

/** 文档树节点的六种 JSON 类型，用于区分容器与标量编辑方式。 */
export type JsonNodeType = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null'

// ── 树节点（纯模型，6 字段）─────────────────────────────────

/** 用父节点、路径片段和顺序表达一个对象字段或数组项，保留标量值及节点身份。 */
export type JsonTreeNode = {
  /** 节点 UUID */
  readonly id: string
  /** 父节点 ID；根节点为 null */
  readonly parentId: string | null
  /** 在父容器中的键 (string) 或索引 (number) */
  readonly segment: string | number
  /** 节点类型 */
  readonly type: JsonNodeType
  /** 叶子节点的原始值 */
  readonly value: string | number | boolean | null
  /** 同级排序权重（parentId 相同的节点按此排序） */
  readonly order: number
}

// ── 显示行（toDisplayRows 输出）──────────────────────────────

/** 在原节点上补充完整路径、层深、子项数和可用的编辑操作，供树形界面直接显示。 */
export type TreeDisplayNode = JsonTreeNode & {
  /** 嵌套深度（根 = 0） */
  readonly depth: number
  /** 从根到此节点的路径 */
  readonly path: JsonPath
  /** 直接子节点数量 */
  readonly childCount: number
  /** 键是否可重命名 */
  readonly keyEditable: boolean
  /** 类型是否可切换 */
  readonly typeEditable: boolean
  /** 是否可删除 */
  readonly deletable: boolean
  /** 是否可在此容器内新增子项；由节点类型和新增策略共同确定。 */
  readonly childAddable: boolean
  /** 是否可新增同级项；核对实际父容器的新增策略，根节点为false。 */
  readonly siblingAddable: boolean
}

// ── 树模型 ────────────────────────────────────────────────────

/**
 * 以节点唯一标识为键的只读树索引。
 * @property entries 按插入顺序迭代节点标识与节点的配对。
 * @property forEach 按插入顺序将节点、标识和只读索引交给回调。
 * @property get 按节点标识读取，未命中返回 undefined。
 * @property has 检查该节点标识是否还在当前树中。
 * @property keys 迭代当前树中的节点标识。
 * @property size 当前索引包含的节点数。
 * @property values 按索引插入顺序迭代节点，层级顺序由父子关系决定。
 */
export type TreeModel = ReadonlyMap<string, JsonTreeNode>

// ── Mutation 结果 ─────────────────────────────────────────────

/** 返回变更后的 JSON 树、应聚焦的节点及需要展开的节点，无需展开时为 null。 */
export type MutationResult = {
  /** 变更后的新树模型 */
  readonly model: TreeModel
  /** 操作后应聚焦的节点 ID */
  readonly focusId: string
  /** 操作后应展开的节点 ID（null 表示无需展开） */
  readonly expandId: string | null
}

// ── 变更输入类型 ──────────────────────────────────────────────

/** 按节点唯一标识在指定 JSON 树中修改键名，可附带编辑限制。 */
export type RenameNodeKeyInput = Readonly<{
  /** 待操作的目标树模型；函数返回新的不可变模型，不修改原实例。 */
  model: TreeModel
  /** 目标节点的 UUID。 */
  uid: string
  /** 重命名后的新键名。 */
  nextKeyInput: string
  /** 变更策略约束；可覆盖 canEditKey、isProtected 等默认行为。 */
  policy?: Partial<JsonTreePolicy>
}>

/** 为指定 JSON 树节点选择目标值类型，并按传入的编辑策略处理变更。 */
export type UpdateNodeTypeInput = Readonly<{
  /** 待操作的目标树模型；函数返回新的不可变模型，不修改原实例。 */
  model: TreeModel
  /** 目标节点的 UUID。 */
  uid: string
  /** 要切换到的目标类型；类型转换会按规则重置 value。 */
  nextType: JsonNodeType
  /** 变更策略约束；可覆盖 canEditType、isProtected 等默认行为。 */
  policy?: Partial<JsonTreePolicy>
}>

// ── 策略接口 ─────────────────────────────────────────────────

/** 按路径限制键名、类型和子项编辑，并为新增节点提供默认值、候选和联动规则。 */
export type JsonTreePolicy = {
  /** 根节点显示标签。默认 '$' */
  rootLabel?: string
  /** 该路径是否受保护（不可删除）。默认全部可删除 */
  isProtected?(path: JsonPath): boolean
  /** 该路径的键是否可重命名。默认：对象属性可改，数组索引不可改 */
  canEditKey?(path: JsonPath): boolean
  /** 该路径的类型是否可切换。默认：除根节点外均可 */
  canEditType?(path: JsonPath): boolean
  /** 是否允许向此路径的容器新增子项。默认允许；新增同级项使用父容器路径。与不可删除的isProtected独立，不限制已有子项的值或类型。 */
  canAddChild?(parentPath: JsonPath): boolean
  /** 为目标对象建议新子键名 */
  suggestChildKey?(target: JsonObject, parentPath: JsonPath): string
  /** 为数组添加子项时的默认值 */
  createDefaultArrayItem?(parentPath: JsonPath): JsonValue
  /** 为对象添加子项时的默认值 */
  createDefaultObjectValue?(parentPath: JsonPath, key: string): JsonValue
  /** 返回该路径的可选值列表（用于下拉选择，优先级低于 Schema enum） */
  getValueOptions?(path: JsonPath): string[] | undefined
  /** 返回该路径的带标签下拉选项。优先级最高：getValueLabels > Schema enum > getValueOptions */
  getValueLabels?(path: JsonPath): Array<{ label: string; value: string }> | undefined
  /** 值变更后需要自动填充到文档的补丁。返回的条目中已有的键不会被覆盖 */
  getAutoPopulate?(changedPath: JsonPath, newValue: JsonValue): AutoPopulateEntry[] | undefined
}

/**
 * 自动填充条目：在 targetPath 指向的对象上合并 entries 键值对。
 * - 若 targetPath 处不是 object，跳过
 * - 若某 key 已存在且新旧值都是 object，递归一层合并（仅补缺）
 * - 若某 key 已存在且不都是 object，跳过（不覆盖）
 */
export type AutoPopulateEntry = {
    /** 触发联动填充后接收字段的目标对象路径。 */
targetPath: JsonPath
    /** 写入目标对象的字段及其对应 JSON 值。 */
entries: Record<string, JsonValue>
}

// ── 平铺文档类型 ──────────────────────────────────────────────

/** 以根容器类型和有序节点行保存 JSON 文档，供树编辑后按父子关系重建原结构。 */
export type FlatJsonTreeDocument = {
    /** 还原平铺节点时确定根容器为对象或数组，空文档也保留该区别。 */
readonly rootType: 'object' | 'array'
    /** 行数据集合。 */
readonly rows: JsonTreeNode[]
}
