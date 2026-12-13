/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-types
 * 职责：声明组件树的节点、操作参数、结果和序列化形状。
 * 边界：树的结构声明不包含运行实例的业务行或访问许可。
 * AI用途：按操作选择节点定位与返回值类型。
 */
import type { SparkNode } from './spark-node.js'

/** 页面根节点类型标识符 */
export const SPARK_PAGE_NODE_TYPE = 'spark-page'
/** 页面根节点默认 ID */
export const SPARK_PAGE_ROOT_ID = 'spark-page-root'

/** fromJson 的输入：SparkNode 对象、任意对象或 JSON 字符串 */
export type SparkNodeTreeJsonInput = SparkNode | Record<string, unknown> | string

/**
 * fromRuleJson 的输入：rule.json 的合法形态。
 * 可以是单个节点、节点数组、任意对象或数组、JSON 字符串。
 */
export type SparkNodeTreeRuleJsonInput =
  | SparkNode
  | readonly SparkNode[]
  | Record<string, unknown>
  | ReadonlyArray<Record<string, unknown>>
  | string

// ═══════════════════════════════════════════════════════
// 3. 构造参数
//
// 创建 SparkNodeTree 实例时传入的参数。
// ═══════════════════════════════════════════════════════

/** 创建 SparkNodeTree 实例的输入参数 */
export type SparkNodeTreeRootParams = {
  /** 当前被编辑的组件实例节点，可以是任意 SparkNode */
  root: SparkNode
  /** 历史记录最大条目数，默认 50；设为 0 时禁用 undo/redo */
  historyLimit?: number
}

/** SparkNodeTree.fromJson 的可选参数 */
export type SparkNodeTreeFromJsonOptions = {
  /** 历史记录最大条目数 */
  historyLimit?: number
  /** 是否在反序列化时为缺失 id 的节点自动补齐组件 id，默认 true */
  fillMissingComponentId?: boolean
}

/** SparkNodeTree 历史栈状态摘要。 */
export type SparkNodeTreeHistoryStats = {
  /** 历史快照条目数。 */
  length: number
  /** 当前历史游标位置。 */
  cursor: number
  /** 当前是否可以撤销。 */
  canUndo: boolean
  /** 当前是否可以重做。 */
  canRedo: boolean
}

// ═══════════════════════════════════════════════════════
// 4. 查询参数
//
// 查询类方法（只读，不修改树状态）的输入参数。
// ═══════════════════════════════════════════════════════

/** 按 componentId 查找节点的参数 */
export type SparkNodeTreeLookupParams = {
  /** 组件节点 ID */
  componentId: string
}

/** 定位父节点 children 的参数 */
export type SparkNodeTreeChildrenParams = {
  /** 父节点 ID，省略时表示当前根节点 */
  parentComponentId?: string | null
}

/** findByType 的查询参数 */
export type SparkNodeFindByTypeParams = {
  /** 要搜索的组件类型名，精确匹配 */
  type: string
  /** 可选，从哪个节点开始向下递归搜索，省略时从根节点开始 */
  startComponentId?: string
  /** 可选，最多返回多少条匹配结果，默认不限制 */
  limit?: number
}

// ═══════════════════════════════════════════════════════
// 5. 写入参数
//
// 写入类方法（修改树状态，触发历史快照）的输入参数。
// ═══════════════════════════════════════════════════════

/** 添加单个节点的参数 */
export type SparkNodeTreeAddParams = SparkNodeTreeChildrenParams & {
  /** 待添加的节点 */
  node: SparkNode
  /** 插入位置索引，省略时追加到末尾 */
  index?: number
}

/** 批量添加节点的参数 */
export type SparkNodeTreeAddNodesParams = SparkNodeTreeChildrenParams & {
  /** 待添加的节点列表 */
  nodes: SparkNode[]
  /** 起始插入位置索引 */
  index?: number
}

/** 移动已有节点的参数 */
export type SparkNodeTreeMoveParams = SparkNodeTreeChildrenParams & {
  /** 待移动节点的 ID */
  componentId: string
  /** 目标插入位置索引 */
  index?: number
}

/** 设置单个节点 props 的参数 */
export type SparkNodeTreeSetPropsParams = SparkNodeTreeLookupParams & {
  /** 待设置的属性键值对 */
  props: Record<string, unknown>
  /** 是否浅合并，false 时表示直接替换 */
  merge?: boolean
}

/** 批量设置节点 props 的单项参数 */
export type SparkNodeTreeSetPropsBatchItem = SparkNodeTreeLookupParams & {
  /** 待设置的属性键值对 */
  props: Record<string, unknown>
  /** 是否浅合并 */
  merge?: boolean
}

/** 批量设置节点 props 的参数 */
export type SparkNodeTreeSetPropsBatchParams = {
  /** 批量设置项列表 */
  items: SparkNodeTreeSetPropsBatchItem[]
}

/** 替换单个节点的参数 */
export type SparkNodeTreeReplaceParams = SparkNodeTreeLookupParams & {
  /** 用于替换的新节点 */
  node: SparkNode
}

/** 批量替换节点的单项参数 */
export type SparkNodeTreeReplaceNodesItem = SparkNodeTreeLookupParams & {
  /** 用于替换的新节点 */
  node: SparkNode
}

/** 批量替换节点的参数 */
export type SparkNodeTreeReplaceNodesParams = {
  /** 批量替换项列表 */
  items: SparkNodeTreeReplaceNodesItem[]
}

/** 删除单个节点的参数 */
export type SparkNodeTreeRemoveParams = {
  /** 待删除节点的 ID */
  componentId: string
}

/** 批量删除节点的参数 */
export type SparkNodeTreeRemoveNodesParams = {
  /** 待删除的节点 ID 列表 */
  componentIds: string[]
}

// ═══════════════════════════════════════════════════════
// 6. 位置信息 / 返回结果
//
// 查询和写入方法的返回值类型。
// ═══════════════════════════════════════════════════════

/** 节点在树中的位置信息 */
export type SparkNodeLocation = {
  /** 命中的节点本身 */
  node: SparkNode
  /** 直接父节点，根节点时为 null */
  parent: SparkNode | null
  /** 在父节点 children 中的索引，根节点时为 -1 */
  index: number
  /** 深度，根节点为 0 */
  depth: number
}

/** addNode 的返回结果 */
export type SparkNodeAddResult = {
  /** 已添加的节点 */
  node: SparkNode
  /** 插入位置索引 */
  index: number
}

/** addNodes 的返回结果 */
export type SparkNodeAddNodesResult = {
  /** 已添加的节点列表 */
  nodes: SparkNode[]
  /** 各节点的插入位置索引 */
  indexes: number[]
}

/** moveNode 的返回结果 */
export type SparkNodeMoveResult = {
  /** 被移动的节点 ID */
  componentId: string
  /** 原父节点 ID */
  fromParentComponentId: string | null
  /** 新父节点 ID */
  toParentComponentId: string | null
  /** 原位置索引 */
  previousIndex: number
  /** 新位置索引 */
  index: number
}

/** setProps 的返回结果 */
export type SparkNodeSetPropsResult = {
  /** 设置属性后的节点 */
  node: SparkNode
}

/** setPropsBatch 的返回结果 */
export type SparkNodeSetPropsBatchResult = {
  /** 设置属性后的节点列表 */
  nodes: SparkNode[]
}

/** replaceNode 的返回结果 */
export type SparkNodeReplaceResult = {
  /** 替换后的新节点 */
  node: SparkNode
  /** 被替换的旧节点 */
  previous: SparkNode
}

/** replaceNodes 的返回结果 */
export type SparkNodeReplaceNodesResult = {
  /** 各节点的替换结果 */
  items: SparkNodeReplaceResult[]
}

/** removeNode 的返回结果 */
export type SparkNodeRemoveResult = {
  /** 被删除的节点 */
  removed: SparkNode
  /** 被删除时的位置索引 */
  index: number
}

/** removeNodes 的返回结果 */
export type SparkNodeRemoveNodesResult = {
  /** 各节点的删除结果 */
  items: SparkNodeRemoveResult[]
}

/** findByType 单条匹配结果 */
export type SparkNodeFindByTypeMatch = {
  /** 节点的真实 id，未设置 id 时为 undefined */
  id: string | undefined
  /** 组件类型名 */
  type: string
  /** 节点在树中的深度 */
  depth: number
  /** 直接父节点 id，根节点时为 null，父节点未设置 id 时为 undefined */
  parentId: string | null | undefined
}

/** findByType 的返回结果 */
export type SparkNodeFindByTypeResult = {
  /** 按深度优先顺序排列的匹配结果 */
  matches: SparkNodeFindByTypeMatch[]
  /** 命中数；提供 limit 且提前终止时等于 matches.length */
  total: number
}

// ═══════════════════════════════════════════════════════
// 7. 方法名联合
//
// SparkNodeTree 所有公开方法的键名集合，用于动态分发。
// ═══════════════════════════════════════════════════════

/** SparkNodeTree 公开方法键名联合类型 */
export type SparkNodeTreeMethodKey =
  | 'getNode'
  | 'getLocation'
  | 'hasNode'
  | 'getParent'
  | 'listChildren'
  | 'countNodes'
  | 'getAllData'
  | 'collectDataViewKeys'
  | 'collectHandlerNames'
  | 'findByType'
  | 'addNode'
  | 'addNodes'
  | 'moveNode'
  | 'setProps'
  | 'setPropsBatch'
  | 'replaceNode'
  | 'replaceNodes'
  | 'removeNode'
  | 'removeNodes'

