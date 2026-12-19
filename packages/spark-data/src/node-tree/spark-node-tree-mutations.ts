/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-mutations
 * 职责：按节点标识执行添加、移动、更新、替换和删除。
 * 边界：沿修改路径构建新树，保留原树供历史和其他读取者使用。
 * AI用途：选择节点变更方式并核对父节点及插入位置。
 */
import { isSparkNode, type SparkNode, type SparkNodeChildren } from './spark-node.js'
import { copySparkNode } from './spark-node-tree-node-copy.js'
import { readSparkNodeTreeNodeId } from './spark-node-tree-node-copy.js'
import type {
  SparkNodeAddResult,
  SparkNodeLocation,
  SparkNodeMoveResult,
  SparkNodeRemoveResult,
  SparkNodeReplaceResult,
  SparkNodeSetPropsResult,
  SparkNodeTreeAddParams,
  SparkNodeTreeMoveParams,
  SparkNodeTreeRemoveParams,
  SparkNodeTreeReplaceParams,
  SparkNodeTreeSetPropsParams,
} from './spark-node-tree-types.js'
import {
  clampInsertIndex,
  findLocationRecursive,
  requireLocation,
  resolveParentNode,
} from './spark-node-tree-traversal.js'

/**
 * 路径重写的内部返回结构。
 */
export type NodeRewriteResult<TResult> = {
  /** 改写后接替当前位置的节点。 */
  next: SparkNode | null
  /** 本次重写是否实际改变了节点树。 */
  changed: boolean
  /** 由改写回调返回的业务结果。 */
  result: TResult | null
}

export function applyAddNode(
  root: SparkNode,
  params: SparkNodeTreeAddParams,
): { nextRoot: SparkNode; result: SparkNodeAddResult } {
  const parent = resolveParentNode(root, params.parentComponentId)
  const currentChildren = parent.children ?? []
  const index = clampInsertIndex(params.index, currentChildren.length)
  const nextChildren = [...currentChildren]
  nextChildren.splice(index, 0, params.node)

  if (params.parentComponentId === null || params.parentComponentId === undefined) {
    return {
      nextRoot: copySparkNode({ node: root, nextChildren }),
      result: {
        node: params.node,
        index,
      },
    }
  }

  const rewritten = rewriteNodeById({
    current: root,
    targetNodeId: params.parentComponentId,
    updater: (location) => ({
      nextNode: copySparkNode({ node: location.node, nextChildren }),
      result: {
        node: params.node,
        index,
      },
    }),
  })
  const { next, result } = assertRewriteSucceeded(rewritten, 'addNode')
  return {
    nextRoot: next,
    result,
  }
}

/**
 * 对 moveNode 做一次不可变写入。
 */
export function applyMoveNode(
  root: SparkNode,
  params: SparkNodeTreeMoveParams,
): { nextRoot: SparkNode; result: SparkNodeMoveResult } {
  const location = requireLocation(root, params.componentId)
  if (location.parent === null) {
    throw new Error('Cannot move root node')
  }

  if (params.parentComponentId !== null && params.parentComponentId !== undefined) {
    if (findLocationRecursive({
      current: location.node,
      targetNodeId: params.parentComponentId,
      parent: null,
      index: -1,
      depth: 0,
    }) !== null) {
      throw new Error('Cannot move node into itself or descendant')
    }
    requireLocation(root, params.parentComponentId)
  }

  const removed = applyRemoveNode(root, { componentId: params.componentId })
  const added = applyAddNode(removed.nextRoot, {
    node: removed.result.removed,
    ...(params.parentComponentId !== undefined ? { parentComponentId: params.parentComponentId } : {}),
    ...(params.index !== undefined ? { index: params.index } : {}),
  })

  return {
    nextRoot: added.nextRoot,
    result: {
      componentId: params.componentId,
      fromParentComponentId: readSparkNodeTreeNodeId(location.parent) ?? null,
      toParentComponentId: params.parentComponentId ?? null,
      previousIndex: location.index,
      index: added.result.index,
    },
  }
}

/**
 * 对 setProps 做一次不可变写入。
 */
export function applySetProps(
  root: SparkNode,
  params: SparkNodeTreeSetPropsParams,
): { nextRoot: SparkNode; result: SparkNodeSetPropsResult } {
  const location = requireLocation(root, params.componentId)
  const nextProps = params.merge === false
    ? { ...params.props }
    : { ...(location.node.props ?? {}), ...params.props }

  const rewritten = rewriteNodeById({
    current: root,
    targetNodeId: params.componentId,
    updater: (currentLocation) => {
      const nextNode = copySparkNode({ node: currentLocation.node, nextProps })
      return {
        nextNode,
        result: {
          node: nextNode,
        },
      }
    },
  })

  const { next, result } = assertRewriteSucceeded(rewritten, 'setProps')
  return {
    nextRoot: next,
    result,
  }
}

/**
 * 对 replaceNode 做一次不可变写入。
 */
export function applyReplaceNode(
  root: SparkNode,
  params: SparkNodeTreeReplaceParams,
): { nextRoot: SparkNode; result: SparkNodeReplaceResult } {
  const previous = requireLocation(root, params.componentId).node

  const rewritten = rewriteNodeById({
    current: root,
    targetNodeId: params.componentId,
    updater: () => ({
      nextNode: params.node,
      result: {
        node: params.node,
        previous,
      },
    }),
  })

  const { next, result } = assertRewriteSucceeded(rewritten, 'replaceNode')
  return {
    nextRoot: next,
    result,
  }
}

/**
 * 对 removeNode 做一次不可变写入。
 */
export function applyRemoveNode(
  root: SparkNode,
  params: SparkNodeTreeRemoveParams,
): { nextRoot: SparkNode; result: SparkNodeRemoveResult } {
  const location = requireLocation(root, params.componentId)
  if (location.parent === null) {
    throw new Error('Cannot remove root node')
  }

  const rewritten = rewriteNodeById({
    current: root,
    targetNodeId: params.componentId,
    updater: (currentLocation) => ({
      nextNode: null,
      result: {
        removed: currentLocation.node,
        index: location.index,
      },
    }),
  })

  const { next, result } = assertRewriteSucceeded(rewritten, 'removeNode')
  return {
    nextRoot: next,
    result,
  }
}

/** 沿当前分支定位目标并返回新节点与业务结果的改写请求。 */
export type RewriteNodeByIdRequest<TResult> = {
  /** 本轮递归正在访问的节点。 */
  current: SparkNode,
  /** 按唯一标识匹配目标节点。 */
  targetNodeId: string
  /** 命中目标后应用的节点改写函数。 */
  updater: (location: SparkNodeLocation) => { nextNode: SparkNode | null; result: TResult }
  /** 当前节点的直接父节点。 */
  parent?: SparkNode | null
  /** 节点在父级子列表中的位置。 */
  index?: number
  /** 当前节点所处的递归层级。 */
  depth?: number}

export function rewriteNodeById<TResult>(request: RewriteNodeByIdRequest<TResult>): NodeRewriteResult<TResult> {
  const {
    current,
    targetNodeId,
    updater,
    parent = null,
    index = -1,
    depth = 0,
  } = request
  if (readSparkNodeTreeNodeId(current) === targetNodeId) {
    const updated = updater({ node: current, parent, index, depth })
    return {
      next: updated.nextNode,
      changed: true,
      result: updated.result,
    }
  }

  if (!Array.isArray(current.children) || current.children.length === 0) {
    return { next: current, changed: false, result: null }
  }

  let changed = false
  let result: TResult | null = null
  const nextChildren: SparkNodeChildren = []

  for (let childIndex = 0; childIndex < current.children.length; childIndex += 1) {
    const child = current.children[childIndex]
    if (child === undefined) continue
    if (!isSparkNode(child)) {
      nextChildren.push(child)
      continue
    }

    const childResult = rewriteNodeById({
      current: child,
      targetNodeId,
      updater,
      parent: current,
      index: childIndex,
      depth: depth + 1,
    })
    if (!childResult.changed) {
      nextChildren.push(child)
      continue
    }

    changed = true
    result = childResult.result
    if (childResult.next !== null) {
      nextChildren.push(childResult.next)
    }
  }

  if (!changed) {
    return { next: current, changed: false, result: null }
  }

  return {
    next: copySparkNode({ node: current, nextChildren }),
    changed: true,
    result,
  }
}

export function assertRewriteSucceeded<TResult>(
  rewriteResult: NodeRewriteResult<TResult>,
  action: string,
): { next: SparkNode; result: TResult } {
  if (!rewriteResult.changed || rewriteResult.next === null || rewriteResult.result === null) {
    throw new Error(`SparkNodeTree.${action} failed unexpectedly`)
  }
  return {
    next: rewriteResult.next,
    result: rewriteResult.result,
  }
}
