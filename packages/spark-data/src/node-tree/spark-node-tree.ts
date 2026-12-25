/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree
 * 职责：提供 spark-data 数据管线中的 spark node tree 能力，支撑 DataSet、DataTable、DataView、树或 CRUD 状态协作。
 * 边界：保持框架无关，只维护数据模型和操作协议，不导入 Vue、Element Plus 或应用路由。
 * AI用途：处理页面数据绑定、DataViewKey、行状态、树结构或 CRUD 行为时，用本模块确认数据层语义。
 */
/**
 * SparkNodeTree - 组件节点树的不可变编辑模型。
 *
 * 围绕单个 SparkNode 实例及其递归子树，提供查询、写入、undo/redo 等完整能力。
 * 是页面设计器中规则编辑能力的真实本体。
 *
 * ┌──────────────────────────────────────────────────────┐
 * │  类型分组（按树编辑生命周期）                          │
 * │                                                      │
 * │  1. 入口常量：  SPARK_PAGE_NODE_TYPE / SPARK_PAGE_ROOT_ID│
 * │  2. JSON 输入： SparkNodeTreeJsonInput                │
 * │                SparkNodeTreeRuleJsonInput             │
 * │  3. 构造参数：  SparkNodeTreeRootParams               │
 * │                SparkNodeTreeFromJsonOptions           │
 * │  4. 查询参数：  SparkNodeTreeLookupParams             │
 * │                SparkNodeTreeChildrenParams            │
 * │                SparkNodeFindByTypeParams              │
 * │  5. 写入参数：  SparkNodeTreeAddParams                │
 * │                SparkNodeTreeAddNodesParams            │
 * │                SparkNodeTreeMoveParams                │
 * │                SparkNodeTreeSetPropsParams            │
 * │                SparkNodeTreeSetPropsBatchParams       │
 * │                SparkNodeTreeReplaceParams             │
 * │                SparkNodeTreeReplaceNodesParams        │
 * │                SparkNodeTreeRemoveParams              │
 * │                SparkNodeTreeRemoveNodesParams         │
 * │  6. 位置/结果：  SparkNodeLocation                    │
 * │                SparkNodeAddResult / AddNodesResult    │
 * │                SparkNodeMoveResult                    │
 * │                SparkNodeSetPropsResult                │
 * │                SparkNodeReplaceResult                 │
 * │                SparkNodeRemoveResult                  │
 * │                SparkNodeFindByTypeMatch/Result        │
 * │  7. 方法名联合：SparkNodeTreeMethodKey                │
 * └──────────────────────────────────────────────────────┘
 */

import { isSparkNode, type SparkNode, type SparkNodeChildren } from './spark-node.js'
import { SnapshotHistory } from '@spark-appworks/spark-utils'
import { createSparkPageRoot } from './spark-node-tree-json.js'
import {
  applyAddNode,
  applyMoveNode,
  applyRemoveNode,
  applyReplaceNode,
  applySetProps,
} from './spark-node-tree-mutations.js'
import {
  normalizeRootFromJsonInput,
  normalizeRuleRootFromJsonInput,
} from './spark-node-tree-json.js'
import {
  buildPathIndexRecursive,
  collectHandlerNamesRecursive,
  countRecursive,
  findByTypeRecursive,
  findLocationRecursive,
  requireLocation,
  resolveParentNode,
} from './spark-node-tree-traversal.js'
import {
  normalizeFindByTypeParams,
  normalizeAddNodesParams,
  normalizeAddParams,
  normalizeChildrenParams,
  normalizeFromJsonOptions,
  normalizeHistoryLimit,
  normalizeLookupParams,
  normalizeMoveParams,
  normalizeRemoveNodesParams,
  normalizeRemoveParams,
  normalizeReplaceNodesParams,
  normalizeReplaceParams,
  normalizeRootParams,
  normalizeSetPropsBatchParams,
  normalizeSetPropsParams,
} from './spark-node-tree-validation.js'
import type {
  SparkNodeAddNodesResult,
  SparkNodeAddResult,
  SparkNodeFindByTypeMatch,
  SparkNodeFindByTypeParams,
  SparkNodeFindByTypeResult,
  SparkNodeMoveResult,
  SparkNodeRemoveNodesResult,
  SparkNodeRemoveResult,
  SparkNodeReplaceNodesResult,
  SparkNodeReplaceResult,
  SparkNodeSetPropsBatchResult,
  SparkNodeSetPropsResult,
  SparkNodeTreeAddNodesParams,
  SparkNodeTreeAddParams,
  SparkNodeTreeChildrenParams,
  SparkNodeTreeFromJsonOptions,
  SparkNodeTreeHistoryStats,
  SparkNodeTreeLookupParams,
  SparkNodeTreeMoveParams,
  SparkNodeTreeRemoveNodesParams,
  SparkNodeTreeRemoveParams,
  SparkNodeTreeReplaceNodesParams,
  SparkNodeTreeReplaceParams,
  SparkNodeTreeRootParams,
  SparkNodeTreeRuleJsonInput,
  SparkNodeTreeSetPropsBatchParams,
  SparkNodeTreeSetPropsParams,
} from './spark-node-tree-types.js'
import type { SparkNodeLocation } from './spark-node-tree-types.js'
import type { DataViewKey } from '../core/data-view-key.js'
import { visitSparkNodeDataViewBindings } from './spark-node-tree-visit-bindings.js'

export { SPARK_PAGE_NODE_TYPE, SPARK_PAGE_ROOT_ID } from './spark-node-tree-types.js'
export { visitSparkNodeDataViewBindings } from './spark-node-tree-visit-bindings.js'

export type {
  SparkNodeAddNodesResult,
  SparkNodeAddResult,
  SparkNodeFindByTypeMatch,
  SparkNodeFindByTypeParams,
  SparkNodeFindByTypeResult,
  SparkNodeLocation,
  SparkNodeMoveResult,
  SparkNodeRemoveNodesResult,
  SparkNodeRemoveResult,
  SparkNodeReplaceResult,
  SparkNodeReplaceNodesResult,
  SparkNodeSetPropsBatchResult,
  SparkNodeSetPropsResult,
  SparkNodeTreeAddNodesParams,
  SparkNodeTreeAddParams,
  SparkNodeTreeChildrenParams,
  SparkNodeTreeFromJsonOptions,
  SparkNodeTreeHistoryStats,
  SparkNodeTreeJsonInput,
  SparkNodeTreeLookupParams,
  SparkNodeTreeMethodKey,
  SparkNodeTreeMoveParams,
  SparkNodeTreeRemoveNodesParams,
  SparkNodeTreeRemoveParams,
  SparkNodeTreeReplaceNodesItem,
  SparkNodeTreeReplaceNodesParams,
  SparkNodeTreeReplaceParams,
  SparkNodeTreeRootParams,
  SparkNodeTreeRuleJsonInput,
  SparkNodeTreeSetPropsBatchItem,
  SparkNodeTreeSetPropsBatchParams,
  SparkNodeTreeSetPropsParams,
} from './spark-node-tree-types.js'

/** 持有组件树根节点、路径索引和有界历史，统一处理节点编辑与快照恢复。 */
export class SparkNodeTree {
  private _root: SparkNode
  private readonly _history: SnapshotHistory<SparkNode>
  private _version = -1
  private _nodePaths: Map<string, number[]> | null = null

  /**
   * 从 JSON 输入创建 SparkNodeTree。
   *
   * - 支持对象或 JSON 字符串输入
   * - 默认会在反序列化过程中补齐缺失组件 id
   */
  static fromJson(
    json: SparkNode | Record<string, unknown> | string,
    options: SparkNodeTreeFromJsonOptions = {},
  ): SparkNodeTree {
    const next = normalizeFromJsonOptions(options)
    const root = normalizeRootFromJsonInput(json, next.fillMissingComponentId)
    return new SparkNodeTree({
      root,
      ...(next.historyLimit !== undefined ? { historyLimit: next.historyLimit } : {}),
    })
  }

  /**
   * 从 rule.json 输入创建页面树。
   *
   * rule.json 可以是：
   * - 单个 SparkNode：作为页面唯一顶层组件
   * - SparkNode[]：作为页面 children
   * - spark-page 根节点：作为完整页面树
   *
   * 进入 SparkNodeTree 后统一为单根 `spark-page`。
   */
  static fromRuleJson(
    json: SparkNodeTreeRuleJsonInput,
    options: SparkNodeTreeFromJsonOptions = {},
  ): SparkNodeTree {
    const next = normalizeFromJsonOptions(options)
    const root = normalizeRuleRootFromJsonInput(json, next.fillMissingComponentId)
    return new SparkNodeTree({
      root,
      ...(next.historyLimit !== undefined ? { historyLimit: next.historyLimit } : {}),
    })
  }

  /**
   * 从页面 children 创建单根页面树。
   */
  static fromPageChildren(
    children: readonly SparkNode[],
    options: SparkNodeTreeFromJsonOptions = {},
  ): SparkNodeTree {
    return SparkNodeTree.fromJson(createSparkPageRoot(children), options)
  }

  /**
   * 使用一个当前组件实例节点创建树操作实例。
   * 构造时自动创建 version 0 作为初始快照。
   *
   * @param params 根节点和历史栈配置。
   */
  constructor(params: SparkNodeTreeRootParams) {
    const next = normalizeRootParams(params, 'constructor')
    this._root = next.root
    const limit = normalizeHistoryLimit(params.historyLimit)
    this._history = new SnapshotHistory<SparkNode>(limit)
    if (limit > 0) {
      this._version++
      this._history.push(this._root)
    }
  }

  /**
   * 当前实例持有的最新组件实例根节点。
   */
  get root(): SparkNode {
    return this._root
  }

  /**
   * 当前版本号（单调递增）。
   */
  get version(): number {
    return Math.max(this._version, 0)
  }

  /**
   * 导出当前组件实例子树快照。
   */
  toJSON(): SparkNode {
    return this._root
  }

  /**
   * 获取当前绑定子树的完整数据快照。
   * 语义上等价于 toJSON()。
   *
   */
  getAllData(): SparkNode {
    return this.toJSON()
  }

  // ─── Undo / Redo（委托 SnapshotHistory）────────────────────────

  /**
   * 是否可撤销。
   */
  get canUndo(): boolean {
    return this._history.canUndo
  }

  /**
   * 是否可重做。
   */
  get canRedo(): boolean {
    return this._history.canRedo
  }

  /**
   * 当前历史游标位置（供 EditTransaction 记录）。
   */
  get historyCursor(): number {
    return this._history.cursor
  }

  /**
   * 撤销最近一次写操作，还原到上一个快照。
   * 返回撤销后的 root；无可撤销时返回 null 不修改状态。
   */
  undo(): SparkNode | null {
    const snapshot = this._history.undo()
    if (snapshot === null) return null
    this._root = snapshot
    return this._root
  }

  /**
   * 重做最近一次被撤销的写操作。
   * 返回重做后的 root；无可重做时返回 null 不修改状态。
   */
  redo(): SparkNode | null {
    const snapshot = this._history.redo()
    if (snapshot === null) return null
    this._root = snapshot
    return this._root
  }

  /**
   * 清空全部历史，仅保留当前快照。
   */
  clearHistory(): void {
    const current = this._history.current
    this._history.clear()
    if (current !== null) {
      this._history.push(current)
    }
  }

  /**
   * 估算单个快照的节点数量，用于评估历史栈的相对内存占用。
   * 由于不可变树的结构共享特性，实际内存开销小于该值 × 历史长度。
   */
  estimateHistorySize(): number {
    return countRecursive(this._root)
  }

  /**
   * 返回历史栈的统计信息。
   */
  getHistoryStats(): SparkNodeTreeHistoryStats {
    return {
      length: this._history.length,
      cursor: this._history.cursor,
      canUndo: this._history.canUndo,
      canRedo: this._history.canRedo,
    }
  }

  /**
   * 加载新的根节点，替换当前根并以新根作为历史基线重新开始。
   * 清空既有历史栈，等价于 DataSetCrudTool.replaceFromJson。
   *
   * @param newRoot 新的根节点。
   */
  loadRoot(newRoot: SparkNode): void {
    const next = normalizeRootParams({ root: newRoot }, 'loadRoot')
    this._root = next.root
    this._history.clear()
    this._version = 0
    this._history.push(this._root)
  }

  /**
   * 替换当前根节点并将变更提交到历史（可 undo/redo）。
   * 用于“文本整体替换”等粗粒度写操作，保留既有历史栈。
   *
   * @param newRoot 新的根节点。
   */
  replaceRoot(newRoot: SparkNode): void {
    const next = normalizeRootParams({ root: newRoot }, 'replaceRoot')
    this._commitWrite(next.root, 'replaceRoot')
  }

  // ─── 内部历史管理 ──────────────────────────────────────────────

  /**
   * 写操作确认成功后调用：更新 root 并追加历史快照。
   */
  private _commitWrite(nextRoot: SparkNode, _label: string): void {
    this._root = nextRoot
    this._version++
    this._history.push(this._root)
    this._nodePaths = null
  }

  // ─── 路径索引：将 O(n) 查找降为 O(depth) ────────────────────────

  private _buildPathIndex(): Map<string, number[]> {
    const index = new Map<string, number[]>()
    buildPathIndexRecursive(this._root, [], index)
    return index
  }

  private _ensurePathIndex(): Map<string, number[]> {
    this._nodePaths ??= this._buildPathIndex()
    return this._nodePaths
  }

  private _findNodeByPath(path: number[]): SparkNode | null {
    let node = this._root
    for (const idx of path) {
      if (!Array.isArray(node.children) || idx >= node.children.length) return null
      const candidate = node.children[idx]
      if (!isSparkNode(candidate)) return null
      node = candidate
    }
    return node
  }

  // ─── 查询 / 统计 API：供设计时工具读取、定位目标节点、推导下一步修改策略 ───────────

  /**
   * 按 componentId 查找节点；未命中时返回 null。
   *
   * @param params 节点查找参数。
   */
  getNode(params: SparkNodeTreeLookupParams): SparkNode | null {
    const next = normalizeLookupParams(params, 'getNode')
    const path = this._ensurePathIndex().get(next.componentId)
    if (path !== undefined) {
      return this._findNodeByPath(path)
    }
    return findLocationRecursive({
      current: this._root,
      targetNodeId: next.componentId,
      parent: null,
      index: -1,
      depth: 0,
    })?.node ?? null
  }

  /**
   * 获取节点在树中的完整位置信息；未命中时返回 null。
   *
   * @param params 节点查找参数。
   */
  getLocation(params: SparkNodeTreeLookupParams): SparkNodeLocation | null {
    const next = normalizeLookupParams(params, 'getLocation')
    const path = this._ensurePathIndex().get(next.componentId)
    if (path !== undefined) {
      const node = this._findNodeByPath(path)
      if (node) {
        const parentPath = path.slice(0, -1)
        const parent = parentPath.length > 0 ? this._findNodeByPath(parentPath) : null
        const lastIndex = path.at(-1)
        if (lastIndex === undefined) {
          throw new Error(`Path for node "${next.componentId}" is invalid`)
        }
        return { node, parent, index: lastIndex, depth: path.length }
      }
    }
    return findLocationRecursive({
      current: this._root,
      targetNodeId: next.componentId,
      parent: null,
      index: -1,
      depth: 0,
    })
  }

  /**
   * 判断指定 componentId 是否存在。
   *
   * @param params 节点查找参数。
   */
  hasNode(params: SparkNodeTreeLookupParams): boolean {
    return this.getNode(normalizeLookupParams(params, 'hasNode')) !== null
  }

  /**
    * 获取目标节点的直接父节点；当前绑定 root 或未命中时返回 null。
   *
   * @param params 节点查找参数。
   */
  getParent(params: SparkNodeTreeLookupParams): SparkNode | null {
    return this.getLocation(normalizeLookupParams(params, 'getParent'))?.parent ?? null
  }

  /**
   * 读取当前组件实例或指定子组件的直接 children。
   *
   * 返回的是 children 的浅拷贝，避免调用方直接改写实例内部数组引用。
   *
   * @param params 子节点读取参数；省略时读取当前根节点 children。
   */
  listChildren(params: SparkNodeTreeChildrenParams = {}): SparkNodeChildren {
    const next = normalizeChildrenParams(params, 'listChildren')
    const parent = resolveParentNode(this._root, next.parentComponentId)
    return [...(parent.children ?? [])]
  }

  /**
   * 统计当前组件实例子树中的结构节点数量。
   *
   */
  countNodes(): number {
    return countRecursive(this._root)
  }

  /**
   * 收集当前组件实例子树中出现过的全部唯一 DataView 定位键。
   *
   * 包括节点绑定、动态选项/边绑定、工具栏/动作/筛选/头尾区域中的结构化绑定，
   * 以及 Graph 等组件声明的 additionalNodeSources。普通业务 payload 和静态 options
   * 不作为绑定配置递归解释。
   *
   */
  collectDataViewKeys(): Set<DataViewKey> {
    const keys = new Set<DataViewKey>()
    visitSparkNodeDataViewBindings([this._root], key => keys.add(key))
    return keys
  }

  /**
   * 收集当前组件实例子树中 props.on 里声明过的全部唯一处理器名。
   *
   */
  collectHandlerNames(): Set<string> {
    const handlers = new Set<string>()
    collectHandlerNamesRecursive(this._root, handlers)
    return handlers
  }

  // ─── 写入 API：供设计时工具把新 SparkNode 写入树中，或修改既有节点结构 / 属性 ─────────

  /**
   * 按组件类型名递归搜索子树，返回所有匹配节点的真实 id、深度和父 id。
   *
   * 典型用法：当调用方知道目标组件类型（如 'r-tabs'）但不知道其节点 id 时，
   * 调用此方法可一步获取可直接用于 getNode / setProps / removeNode 的真实 id。
   *
   * @param params 组件类型查询参数。
   */
  findByType(params: SparkNodeFindByTypeParams): SparkNodeFindByTypeResult {
    const next = normalizeFindByTypeParams(params)
    const startNode = next.startComponentId !== undefined
      ? requireLocation(this._root, next.startComponentId).node
      : this._root
    const allMatches: SparkNodeFindByTypeMatch[] = []
    findByTypeRecursive({
      current: startNode,
      targetType: next.type,
      parentId: null,
      depth: 0,
      out: allMatches,
      limit: next.limit,
    })
    return { matches: allMatches, total: allMatches.length }
  }

  /**
   * 向当前组件实例或指定子组件的 children 中添加一个新节点。
   *
   * 这是“先构造 SparkNode，再放入 SparkNodeTree”这条链路的最直接入口。
   *
   * @param params 单节点添加参数。
   */
  addNode(params: SparkNodeTreeAddParams): SparkNodeAddResult {
    const next = normalizeAddParams(params)
    const operation = applyAddNode(this._root, next)
    this._commitWrite(operation.nextRoot, 'addNode')
    return operation.result
  }

  /**
   * 向同一个子组件容器批量插入多个新节点。
   *
   * - nodes 按传入顺序依次插入
   * - index 省略时整体追加到末尾
   * - index 提供时，从该位置开始连续插入
   *
   * @param params 批量节点添加参数。
   */
  addNodes(params: SparkNodeTreeAddNodesParams): SparkNodeAddNodesResult {
    const next = normalizeAddNodesParams(params)
    let workingRoot = this._root
    let nextIndex = next.index
    const indexes: number[] = []

    for (const node of next.nodes) {
      const operation = applyAddNode(workingRoot, {
        node,
        ...(next.parentComponentId !== undefined ? { parentComponentId: next.parentComponentId } : {}),
        ...(nextIndex !== undefined ? { index: nextIndex } : {}),
      })
      workingRoot = operation.nextRoot
      indexes.push(operation.result.index)
      if (nextIndex !== undefined) {
        nextIndex = operation.result.index + 1
      }
    }

    this._commitWrite(workingRoot, 'addNodes')
    return {
      nodes: [...next.nodes],
      indexes,
    }
  }

  /**
   * 把已有节点移动到当前组件实例或指定子组件的 children 中。
   *
   * 返回值只包含移动摘要，不回传完整节点子树，避免结果膨胀。
   *
   * @param params 节点移动参数。
   */
  moveNode(params: SparkNodeTreeMoveParams): SparkNodeMoveResult {
    const next = normalizeMoveParams(params)
    const operation = applyMoveNode(this._root, next)
    this._commitWrite(operation.nextRoot, 'moveNode')
    return operation.result
  }

  /**
   * 设置目标节点的 props。
   *
   * - merge !== false 时，采用浅合并语义
   * - merge === false 时，直接替换整个 props 对象
   *
   * 这类方法承载的是“修改属性值”能力，而不是组件选择能力。
   *
   * @param params props 设置参数。
   */
  setProps(params: SparkNodeTreeSetPropsParams): SparkNodeSetPropsResult {
    const next = normalizeSetPropsParams(params)
    const operation = applySetProps(this._root, next)
    this._commitWrite(operation.nextRoot, 'setProps')
    return operation.result
  }

  /**
   * 批量设置多个节点的 props。
   *
   * @param params 批量 props 设置参数。
   */
  setPropsBatch(params: SparkNodeTreeSetPropsBatchParams): SparkNodeSetPropsBatchResult {
    const next = normalizeSetPropsBatchParams(params)
    let workingRoot = this._root
    const nodes: SparkNode[] = []

    for (const item of next.items) {
      const operation = applySetProps(workingRoot, item)
      workingRoot = operation.nextRoot
      nodes.push(operation.result.node)
    }

    this._commitWrite(workingRoot, 'setPropsBatch')
    return { nodes }
  }

  /**
   * 用一个新的 SparkNode 完整替换目标节点。
   *
   * 这类方法承载的是“修改节点结构”能力：节点 type、props、children 都可以整体替换。
   *
   * @param params 节点替换参数。
   */
  replaceNode(params: SparkNodeTreeReplaceParams): SparkNodeReplaceResult {
    const next = normalizeReplaceParams(params)
    const operation = applyReplaceNode(this._root, next)
    this._commitWrite(operation.nextRoot, 'replaceNode')
    return operation.result
  }

  /**
   * 批量替换多个节点。
   *
   * @param params 批量节点替换参数。
   */
  replaceNodes(params: SparkNodeTreeReplaceNodesParams): SparkNodeReplaceNodesResult {
    const next = normalizeReplaceNodesParams(params)
    let workingRoot = this._root
    const items: SparkNodeReplaceResult[] = []

    for (const item of next.items) {
      const operation = applyReplaceNode(workingRoot, item)
      workingRoot = operation.nextRoot
      items.push(operation.result)
    }

    this._commitWrite(workingRoot, 'replaceNodes')
    return { items }
  }

  /**
   * 删除当前组件实例子树内的指定节点。
   *
   * 当前绑定的 root 自身不允许删除；调用方如果要整体替换当前组件实例，应直接创建新的实例或重建 root。
   *
   * @param params 节点删除参数。
   */
  removeNode(params: SparkNodeTreeRemoveParams): SparkNodeRemoveResult {
    const next = normalizeRemoveParams(params)
    const operation = applyRemoveNode(this._root, next)
    this._commitWrite(operation.nextRoot, 'removeNode')
    return operation.result
  }

  /**
   * 批量删除多个节点。
   *
   * @param params 批量节点删除参数。
   */
  removeNodes(params: SparkNodeTreeRemoveNodesParams): SparkNodeRemoveNodesResult {
    const next = normalizeRemoveNodesParams(params)
    let workingRoot = this._root
    const items: SparkNodeRemoveResult[] = []

    for (const componentId of next.componentIds) {
      const operation = applyRemoveNode(workingRoot, { componentId })
      workingRoot = operation.nextRoot
      items.push(operation.result)
    }

    this._commitWrite(workingRoot, 'removeNodes')
    return { items }
  }

}
