/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-validation
 * 职责：校验并规范化树操作的节点输入、标识和位置参数。
 * 边界：参数有效不代表页面已发布或绑定的视图可读取。
 * AI用途：排查树编辑和文档导入时的参数错误。
 */
import { normalizeSparkNode, type SparkNode } from './spark-node.js'
import type {
  SparkNodeTreeAddNodesParams,
  SparkNodeTreeAddParams,
  SparkNodeTreeChildrenParams,
  SparkNodeTreeFromJsonOptions,
  SparkNodeTreeLookupParams,
  SparkNodeTreeMoveParams,
  SparkNodeFindByTypeParams,
  SparkNodeTreeRemoveNodesParams,
  SparkNodeTreeRemoveParams,
  SparkNodeTreeReplaceNodesParams,
  SparkNodeTreeReplaceParams,
  SparkNodeTreeRootParams,
  SparkNodeTreeSetPropsBatchParams,
  SparkNodeTreeSetPropsParams,
} from './spark-node-tree-types.js'

export const SPARK_NODE_TREE_DEFAULT_HISTORY_LIMIT = 50

/**
 * 归一化 historyLimit 参数。
 */
export function normalizeHistoryLimit(value: number | undefined): number {
  if (value === undefined) return SPARK_NODE_TREE_DEFAULT_HISTORY_LIMIT
  if (!Number.isInteger(value) || value < 0) return SPARK_NODE_TREE_DEFAULT_HISTORY_LIMIT
  return value
}

/**
 * 归一化构造参数。
 */
export function normalizeRootParams(
  params: SparkNodeTreeRootParams,
  methodName: string,
): SparkNodeTreeRootParams {
  const next = requireObjectArg(params, `${methodName}.params`)
  return {
    root: requireSparkNode(next.root, `${methodName}.root`),
  }
}

/**
 * 归一化 fromJson 选项。
 */
export function normalizeFromJsonOptions(
  options: SparkNodeTreeFromJsonOptions,
): Required<Pick<SparkNodeTreeFromJsonOptions, 'fillMissingComponentId'>> & Pick<SparkNodeTreeFromJsonOptions, 'historyLimit'> {
  const next = requireObjectArg(options, 'fromJson.options')
  if (next.fillMissingComponentId !== undefined && typeof next.fillMissingComponentId !== 'boolean') {
    throw new Error('fromJson.options.fillMissingComponentId must be a boolean')
  }
  if (next.historyLimit !== undefined && (!Number.isInteger(next.historyLimit) || next.historyLimit < 0)) {
    throw new Error('fromJson.options.historyLimit must be a non-negative integer')
  }

  return {
    fillMissingComponentId: next.fillMissingComponentId ?? true,
    ...(next.historyLimit !== undefined ? { historyLimit: next.historyLimit } : {}),
  }
}

/**
 * 归一化 nodeId 查询参数。
 */
export function normalizeLookupParams(
  params: SparkNodeTreeLookupParams,
  methodName: string,
): SparkNodeTreeLookupParams {
  const next = requireObjectArg(params, `${methodName}.params`)
  return {
    componentId: requireNonEmptyString(next.componentId, `${methodName}.componentId`),
  }
}

/**
 * 归一化 children 选择参数。
 */
export function normalizeChildrenParams(
  params: SparkNodeTreeChildrenParams,
  methodName: string,
): SparkNodeTreeChildrenParams {
  const next = requireObjectArg(params, `${methodName}.params`)
  if (next.parentComponentId === undefined) {
    return {}
  }

  const parentComponentId = normalizeOptionalNodeId(next.parentComponentId, `${methodName}.parentComponentId`)
  return parentComponentId === undefined ? {} : { parentComponentId }
}

/**
 * 归一化 addNode 输入参数。
 */
export function normalizeAddParams(params: SparkNodeTreeAddParams): SparkNodeTreeAddParams {
  const next = requireObjectArg(params, 'addNode.params')
  if (next.index !== undefined) {
    assertNonNegativeInteger(next.index, 'addNode.index')
  }

  const parentComponentId = next.parentComponentId === undefined
    ? undefined
    : normalizeOptionalNodeId(next.parentComponentId, 'addNode.parentComponentId')

  return {
    node: requireSparkNode(next.node, 'addNode.node'),
    ...(parentComponentId !== undefined ? { parentComponentId } : {}),
    ...(next.index !== undefined ? { index: next.index } : {}),
  }
}

/**
 * 归一化 addNodes 输入参数。
 */
export function normalizeAddNodesParams(params: SparkNodeTreeAddNodesParams): SparkNodeTreeAddNodesParams {
  const next = requireObjectArg(params, 'addNodes.params')
  if (next.index !== undefined) {
    assertNonNegativeInteger(next.index, 'addNodes.index')
  }

  const parentComponentId = next.parentComponentId === undefined
    ? undefined
    : normalizeOptionalNodeId(next.parentComponentId, 'addNodes.parentComponentId')

  return {
    nodes: requireNonEmptySparkNodeArray(next.nodes, 'addNodes.nodes'),
    ...(parentComponentId !== undefined ? { parentComponentId } : {}),
    ...(next.index !== undefined ? { index: next.index } : {}),
  }
}

/**
 * 归一化 moveNode 输入参数。
 */
export function normalizeMoveParams(params: SparkNodeTreeMoveParams): SparkNodeTreeMoveParams {
  const next = requireObjectArg(params, 'moveNode.params')
  if (next.index !== undefined) {
    assertNonNegativeInteger(next.index, 'moveNode.index')
  }

  const parentComponentId = next.parentComponentId === undefined
    ? undefined
    : normalizeOptionalNodeId(next.parentComponentId, 'moveNode.parentComponentId')

  return {
    componentId: requireNonEmptyString(next.componentId, 'moveNode.componentId'),
    ...(parentComponentId !== undefined ? { parentComponentId } : {}),
    ...(next.index !== undefined ? { index: next.index } : {}),
  }
}

/**
 * 归一化 setProps 输入参数。
 */
export function normalizeSetPropsParams(params: SparkNodeTreeSetPropsParams): SparkNodeTreeSetPropsParams {
  const next = requireObjectArg(params, 'setProps.params')
  return {
    componentId: requireNonEmptyString(next.componentId, 'setProps.componentId'),
    props: requireRecord(next.props, 'setProps.props'),
    ...(next.merge !== undefined ? { merge: next.merge } : {}),
  }
}

/**
 * 归一化 setPropsBatch 输入参数。
 */
export function normalizeSetPropsBatchParams(
  params: SparkNodeTreeSetPropsBatchParams,
): SparkNodeTreeSetPropsBatchParams {
  const next = requireObjectArg(params, 'setPropsBatch.params')
  const items = requireObjectArray(next.items, 'setPropsBatch.items').map((item, index) => {
    return {
      componentId: requireNonEmptyString(
        typeof item['componentId'] === 'string' ? item['componentId'] : undefined,
        `setPropsBatch.items[${index}].componentId`,
      ),
      props: requireRecord(item['props'], `setPropsBatch.items[${index}].props`),
      ...(item['merge'] !== undefined ? { merge: requireBoolean(item['merge'], `setPropsBatch.items[${index}].merge`) } : {}),
    }
  })
  assertUniqueNodeIds(items.map((item) => item.componentId), 'setPropsBatch.items')
  return { items }
}

/**
 * 归一化 replaceNode 输入参数。
 */
export function normalizeReplaceParams(params: SparkNodeTreeReplaceParams): SparkNodeTreeReplaceParams {
  const next = requireObjectArg(params, 'replaceNode.params')
  return {
    componentId: requireNonEmptyString(next.componentId, 'replaceNode.componentId'),
    node: requireSparkNode(next.node, 'replaceNode.node'),
  }
}

/**
 * 归一化 replaceNodes 输入参数。
 */
export function normalizeReplaceNodesParams(
  params: SparkNodeTreeReplaceNodesParams,
): SparkNodeTreeReplaceNodesParams {
  const next = requireObjectArg(params, 'replaceNodes.params')
  const items = requireObjectArray(next.items, 'replaceNodes.items').map((item, index) => {
    return {
      componentId: requireNonEmptyString(
        typeof item['componentId'] === 'string' ? item['componentId'] : undefined,
        `replaceNodes.items[${index}].componentId`,
      ),
      node: requireSparkNode(item['node'], `replaceNodes.items[${index}].node`),
    }
  })
  assertUniqueNodeIds(items.map((item) => item.componentId), 'replaceNodes.items')
  return { items }
}

/**
 * 归一化 removeNode 输入参数。
 */
export function normalizeRemoveParams(params: SparkNodeTreeRemoveParams): SparkNodeTreeRemoveParams {
  return normalizeLookupParams(params, 'removeNode')
}

/**
 * 归一化 removeNodes 输入参数。
 */
export function normalizeRemoveNodesParams(
  params: SparkNodeTreeRemoveNodesParams,
): SparkNodeTreeRemoveNodesParams {
  const next = requireObjectArg(params, 'removeNodes.params')
  const componentIds = requireNonEmptyStringArray(next.componentIds, 'removeNodes.componentIds')
  assertUniqueNodeIds(componentIds, 'removeNodes.componentIds')
  return { componentIds }
}

export function requireNonEmptyString(value: string | undefined, fieldName: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${fieldName} must be a non-empty string`)
  }
  return value
}

export function requireBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${fieldName} must be a boolean`)
  }
  return value
}

/**
 * 断言输入是对象参数。
 */
export function requireObjectArg<T extends object>(value: T | undefined | null, fieldName: string): T {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${fieldName} must be an object`)
  }
  return value
}

/**
 * 断言输入至少是一个像 SparkNode 的对象。
 */
export function assertNodeLike(node: unknown, fieldName: string): asserts node is SparkNode {
  if (typeof node !== 'object' || node === null) {
    throw new Error(`${fieldName} must be a SparkNode with a non-empty type`)
  }

  if (!('type' in node) || typeof node.type !== 'string' || node.type.length === 0) {
    throw new Error(`${fieldName} must be a SparkNode with a non-empty type`)
  }
}

/**
 * 断言并返回 SparkNode。
 */
export function requireSparkNode(value: unknown, fieldName: string): SparkNode {
  assertNodeLike(value, fieldName)
  return normalizeSparkNode(value)
}

/**
 * 断言输入是可作为 props 使用的对象记录。
 */
export function requireRecord(value: unknown, fieldName: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${fieldName} must be an object`)
  }
  const result: Record<string, unknown> = {}
  for (const key of Object.getOwnPropertyNames(value)) {
    const desc = Object.getOwnPropertyDescriptor(value, key)
    if (desc) result[key] = desc.value
  }
  return result
}

/**
 * 归一化可选节点 ID。
 */
export function normalizeOptionalNodeId(
  value: string | null | undefined,
  fieldName: string,
): string | null | undefined {
  if (value === null || value === undefined) {
    return value
  }
  return requireNonEmptyString(value, fieldName)
}

/**
 * 断言数值是非负整数。
 */
export function assertNonNegativeInteger(value: number, fieldName: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative integer`)
  }
}

/**
 * 断言 childIds 是非空字符串数组。
 */
export function requireNonEmptyStringArray(value: unknown, fieldName: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${fieldName} must be a non-empty array`)
  }

  return value.map((entry, index) => requireNonEmptyString(
    typeof entry === 'string' ? entry : undefined,
    `${fieldName}[${index}]`,
  ))
}

/**
 * 断言输入是对象数组。
 */
export function requireObjectArray(value: unknown, fieldName: string): Array<Record<string, unknown>> {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${fieldName} must be a non-empty array`)
  }

  return value.map((entry, index) => requireRecord(entry, `${fieldName}[${index}]`))
}

/**
 * 断言输入是 SparkNode 数组。
 */
export function requireNonEmptySparkNodeArray(value: unknown, fieldName: string): SparkNode[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`${fieldName} must be a non-empty array`)
  }

  return value.map((entry, index) => requireSparkNode(entry, `${fieldName}[${index}]`))
}

/**
 * 断言 nodeId 列表中不存在重复项。
 */
export function assertUniqueNodeIds(nodeIds: string[], fieldName: string): void {
  const seen = new Set<string>()
  for (const currentNodeId of nodeIds) {
    if (seen.has(currentNodeId)) {
      throw new Error(`Duplicate node id "${currentNodeId}" in ${fieldName}`)
    }
    seen.add(currentNodeId)
  }
}

export function normalizeFindByTypeParams(params: SparkNodeFindByTypeParams): SparkNodeFindByTypeParams {
  const next = requireObjectArg(params, 'findByType.params')
  const type = requireNonEmptyString(
    typeof next.type === 'string' ? next.type : undefined,
    'findByType.type',
  )

  const startComponentId = next.startComponentId === undefined
    ? undefined
    : requireNonEmptyString(
        typeof next.startComponentId === 'string' ? next.startComponentId : undefined,
        'findByType.startComponentId',
      )

  if (next.limit !== undefined) {
    assertNonNegativeInteger(next.limit, 'findByType.limit')
  }

  return {
    type,
    ...(startComponentId !== undefined ? { startComponentId } : {}),
    ...(next.limit !== undefined ? { limit: next.limit } : {}),
  }
}