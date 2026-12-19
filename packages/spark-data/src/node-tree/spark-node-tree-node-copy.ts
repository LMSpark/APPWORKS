/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-node-copy
 * 职责：复制组件节点并区分显式替换与保留原值。
 * 边界：浅拷贝不会隔离嵌套引用，保留标记只供复制过程使用。
 * AI用途：分析节点更新时哪些属性应沿用原值。
 */
import { nodeId, type SparkNode, type SparkNodeChildren } from './spark-node.js'

export const SPARK_NODE_TREE_KEEP_COPY = Symbol('spark-node-tree:keep')

/** 节点浅拷贝时明确保留原属性的标记类型。 */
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
  /** 待复制或规范化的组件节点。 */
  node: SparkNode
  /** 复制后采用的组件类型。 */
  nextType?: string | SparkNodeTreeKeepCopyValue | undefined
  /** 替换副本的组件属性。 */
  nextProps?: Record<string, unknown> | undefined | SparkNodeTreeKeepCopyValue
  /** 替换副本的子节点列表。 */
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
