/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-node-copy
 * 不可变 SparkNode 浅拷贝与 KEEP 哨兵。
 */
import { nodeId, type SparkNode, type SparkNodeChildren } from './spark-node.js'

export const SPARK_NODE_TREE_KEEP_COPY = Symbol('spark-node-tree:keep')

export type SparkNodeTreeKeepCopyValue = typeof SPARK_NODE_TREE_KEEP_COPY

export const readSparkNodeTreeNodeId = nodeId

export function buildSparkNode(params: {
  type: string
  id?: string
  props?: Record<string, unknown>
  children?: SparkNodeChildren
}): SparkNode {
  const normalizedId = typeof params.id === 'string' ? params.id : undefined

  return {
    type: params.type,
    ...(normalizedId !== undefined ? { id: normalizedId } : {}),
    ...(params.props !== undefined ? { props: params.props } : {}),
    ...(params.children !== undefined ? { children: params.children } : {}),
  }
}

/**
 * 基于旧节点复制出一个新节点，并允许对部分字段做定点替换。
 */
export type CopySparkNodeInput = Readonly<{
  node: SparkNode
  nextType?: string | SparkNodeTreeKeepCopyValue | undefined
  nextProps?: Record<string, unknown> | undefined | SparkNodeTreeKeepCopyValue
  nextChildren?: SparkNodeChildren | undefined | SparkNodeTreeKeepCopyValue
}>

export function copySparkNode(input: CopySparkNodeInput): SparkNode {
  const { node } = input
  const nextType = Object.prototype.hasOwnProperty.call(input, 'nextType') ? input.nextType ?? SPARK_NODE_TREE_KEEP_COPY : SPARK_NODE_TREE_KEEP_COPY
  const nextProps = Object.prototype.hasOwnProperty.call(input, 'nextProps') ? input.nextProps : SPARK_NODE_TREE_KEEP_COPY
  const nextChildren = Object.prototype.hasOwnProperty.call(input, 'nextChildren') ? input.nextChildren : SPARK_NODE_TREE_KEEP_COPY
  const type = nextType === SPARK_NODE_TREE_KEEP_COPY ? node.type : nextType
  const props = nextProps === SPARK_NODE_TREE_KEEP_COPY ? node.props : nextProps
  const children = nextChildren === SPARK_NODE_TREE_KEEP_COPY ? node.children : nextChildren
  const nextId = readSparkNodeTreeNodeId(node)

  return buildSparkNode({
    type,
    ...(nextId !== undefined ? { id: nextId } : {}),
    ...(props !== undefined ? { props } : {}),
    ...(children !== undefined ? { children } : {}),
  })
}
