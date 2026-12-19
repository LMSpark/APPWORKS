/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-traversal
 * 职责：递归定位节点并生成路径索引与统计结果。
 * 边界：遍历只读取当前树，索引不能跨树版本直接套用。
 * AI用途：核对目标节点、父节点、兄弟位置和深度。
 */
import { isSparkNode, type SparkNode } from './spark-node.js'
import { readSparkNodeTreeNodeId } from './spark-node-tree-node-copy.js'
import type {
  SparkNodeFindByTypeMatch,
  SparkNodeLocation,
} from './spark-node-tree-types.js'

export function clampInsertIndex(index: number | undefined, length: number): number {
  if (index === undefined) return length
  return Math.min(index, length)
}

/** 定位目标所需的当前节点、父节点、同级位置与深度。 */
export type FindLocationRecursiveState = {
  /** 本轮递归正在访问的节点。 */
  current: SparkNode
  /** 按唯一标识匹配目标节点。 */
  targetNodeId: string
  /** 当前节点的直接父节点。 */
  parent: SparkNode | null
  /** 节点在父级子列表中的位置。 */
  index: number
  /** 当前节点所处的递归层级。 */
  depth: number}

export function findLocationRecursive(state: FindLocationRecursiveState): SparkNodeLocation | null {
  const { current, targetNodeId, parent, index, depth } = state
  if (readSparkNodeTreeNodeId(current) === targetNodeId) {
    return { node: current, parent, index, depth }
  }

  if (!Array.isArray(current.children) || current.children.length === 0) return null

  for (let childIndex = 0; childIndex < current.children.length; childIndex += 1) {
    const child = current.children[childIndex]
    if (!isSparkNode(child)) continue
    const found = findLocationRecursive({
      current: child,
      targetNodeId,
      parent: current,
      index: childIndex,
      depth: depth + 1,
    })
    if (found !== null) return found
  }

  return null
}

/**
 * 递归构建 nodeId → path 的映射表，path 是从根到该节点的 children 索引序列。
 */
export function buildPathIndexRecursive(
  current: SparkNode,
  path: number[],
  index: Map<string, number[]>,
): void {
  const id = readSparkNodeTreeNodeId(current)
  if (id !== undefined) {
    index.set(id, [...path])
  }
  if (!Array.isArray(current.children) || current.children.length === 0) return
  for (let i = 0; i < current.children.length; i++) {
    const child = current.children[i]
    if (!isSparkNode(child)) continue
    buildPathIndexRecursive(child, [...path, i], index)
  }
}

/**
 * 强制要求某个节点存在；不存在时立即 fail-fast。
 */
export function requireLocation(root: SparkNode, targetNodeId: string): SparkNodeLocation {
  const location = findLocationRecursive({
    current: root,
    targetNodeId,
    parent: null,
    index: -1,
    depth: 0,
  })
  if (location === null) {
    throw new Error(`Node "${targetNodeId}" not found`)
  }
  return location
}

/**
 * 解析 parentId 对应的父节点。
 */
export function resolveParentNode(root: SparkNode, parentId: string | null | undefined): SparkNode {
  if (parentId === null || parentId === undefined) return root
  return requireLocation(root, parentId).node
}

/**
 * 递归收集类型匹配的节点，结果按深度优先顺序追加到 out 数组。
 * 当提供 limit 且已收集足够结果时提前终止遍历。
 */
export type FindByTypeRecursiveState = {
  /** 本轮递归正在访问的节点。 */
  current: SparkNode
  /** 限定需要收集的组件类型。 */
  targetType: string
  /** 定位当前节点所属的父节点。 */
  parentId: string | null | undefined
  /** 当前节点所处的递归层级。 */
  depth: number
  /** 累积本次递归命中的节点。 */
  out: SparkNodeFindByTypeMatch[]
  /** 限制最多收集的匹配数。 */
  limit: number | undefined}

export function findByTypeRecursive(state: FindByTypeRecursiveState): boolean {
  const { current, targetType, parentId, depth, out, limit } = state
  if (current.type === targetType) {
    out.push({
      id: readSparkNodeTreeNodeId(current),
      type: current.type,
      depth,
      parentId,
    })
    if (limit !== undefined && out.length >= limit) return true
  }

  if (!Array.isArray(current.children) || current.children.length === 0) return false

  const currentId = readSparkNodeTreeNodeId(current)
  for (const child of current.children) {
    if (!isSparkNode(child)) continue
    if (findByTypeRecursive({
      current: child,
      targetType,
      parentId: currentId,
      depth: depth + 1,
      out,
      limit,
    })) return true
  }
  return false
}

export function countRecursive(node: SparkNode): number {
  let count = 1
  if (!Array.isArray(node.children)) return count
  for (const child of node.children) {
    if (isSparkNode(child)) count += countRecursive(child)
  }
  return count
}

/**
 * 递归收集所有 props.on 中声明的处理器名。
 */
export function collectHandlerNamesRecursive(node: SparkNode, out: Set<string>): void {
  const on = node.props?.['on']
  if (on !== null && typeof on === 'object') {
    for (const key of Object.keys(on)) {
      const desc = Object.getOwnPropertyDescriptor(on, key)
      if (desc && typeof desc.value === 'string' && desc.value.length > 0) {
        out.add(desc.value)
      }
    }
  }
  if (!Array.isArray(node.children)) return
  for (const child of node.children) {
    if (isSparkNode(child)) collectHandlerNamesRecursive(child, out)
  }
}
