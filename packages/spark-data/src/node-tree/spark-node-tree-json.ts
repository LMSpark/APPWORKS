/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-json
 * 职责：从规则文档解析组件树并按选项补齐缺少的组件标识。
 * 边界：已有标识必须保留，生成时需避开已占用的标识。
 * AI用途：定位导入规则时的节点路径和标识冲突。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import { isSparkNode, normalizeSparkNode, type SparkNode } from './spark-node.js'
import {
  SPARK_PAGE_NODE_TYPE,
  SPARK_PAGE_ROOT_ID,
} from './spark-node-tree-types.js'
import type {
  SparkNodeTreeJsonInput,
  SparkNodeTreeRuleJsonInput,
} from './spark-node-tree-types.js'
import { readSparkNodeTreeNodeId } from './spark-node-tree-node-copy.js'
import { requireSparkNode } from './spark-node-tree-validation.js'

export function createSparkPageRoot(children: readonly SparkNode[] = []): SparkNode {
  return {
    type: SPARK_PAGE_NODE_TYPE,
    id: SPARK_PAGE_ROOT_ID,
    children: [...children],
  }
}

export function normalizeRootFromJsonInput(
  json: SparkNodeTreeJsonInput,
  fillMissingComponentId: boolean,
): SparkNode {
  const parsed = parseSparkNodeJsonInput(json)
  const root = requireSparkNode(parsed, 'fromJson.root')
  return normalizeSparkNodeWithComponentIds(root, fillMissingComponentId)
}

export function normalizeRuleRootFromJsonInput(
  json: SparkNodeTreeRuleJsonInput,
  fillMissingComponentId: boolean,
): SparkNode {
  const parsed = parseSparkNodeJsonInput(json)
  if (Array.isArray(parsed)) {
    return normalizeSparkNodeWithComponentIds(createSparkPageRoot(requireRuleChildren(parsed)), fillMissingComponentId)
  }
  if (!isSparkNode(parsed)) {
    throw new Error('rule.json 顶层必须是 SparkNode 或 SparkNode[]')
  }

  const normalized = requireSparkNode(parsed, 'rule.json.root')
  if (normalized.type === SPARK_PAGE_NODE_TYPE) {
    return normalizeSparkNodeWithComponentIds(normalizeSparkPageRoot(normalized), fillMissingComponentId)
  }
  return normalizeSparkNodeWithComponentIds(createSparkPageRoot([normalized]), fillMissingComponentId)
}

export function normalizeSparkPageRoot(root: SparkNode): SparkNode {
  const children = Array.isArray(root.children) ? requireRuleChildren(root.children) : []
  return {
    ...root,
    id: readSparkNodeTreeNodeId(root) ?? SPARK_PAGE_ROOT_ID,
    children,
  }
}

export function requireRuleChildren(children: readonly unknown[]): SparkNode[] {
  return children.map((child, index) => {
    if (!isSparkNode(child)) {
      throw new Error(`rule.json 节点必须是 SparkNode：第 ${index} 项需要非空字符串 type`)
    }
    return requireSparkNode(child, `rule.json[${index}]`)
  })
}

export function parseSparkNodeJsonInput(json: SparkNodeTreeJsonInput | SparkNodeTreeRuleJsonInput): unknown {
  if (typeof json !== 'string') return json
  const trimmed = json.trim()
  if (trimmed.length === 0) {
    throw new Error('fromJson.json must not be an empty string')
  }

  try {
    return parseJsonValue(trimmed)
  } catch {
    throw new Error('fromJson.json must be valid JSON')
  }
}

/**
 * 递归归一化整棵节点树，并按需补齐缺失组件 id。
 */
export function normalizeSparkNodeWithComponentIds(root: SparkNode, fillMissingComponentId: boolean): SparkNode {
  const usedIds = new Set<string>()
  return normalizeSparkNodeWithComponentIdsRecursive({
    node: root,
    fillMissingComponentId,
    usedIds,
    path: [0],
  })
}

/** 当前节点、补齐标识开关、已使用标识集合和节点路径。 */
export type NormalizeSparkNodeRecursiveInput = Readonly<{
  /** 待复制或规范化的组件节点。 */
  node: SparkNode
  /** 是否为缺少标识的组件补建标识。 */
  fillMissingComponentId: boolean
  /** 已占用的节点标识集合，用于避免重复。 */
  usedIds: Set<string>
  /** 当前节点在组件树中的递归路径。 */
  path: number[]
}>

export function normalizeSparkNodeWithComponentIdsRecursive(input: NormalizeSparkNodeRecursiveInput): SparkNode {
  const { node, fillMissingComponentId, usedIds, path } = input
  const normalized = normalizeSparkNode(node)

  const sourceChildren = normalized.children ?? []
  const children = sourceChildren.map((child, index) => {
    if (!isSparkNode(child)) return child
    return normalizeSparkNodeWithComponentIdsRecursive({
      node: child,
      fillMissingComponentId,
      usedIds,
      path: [...path, index],
    })
  })

  let componentId = readSparkNodeTreeNodeId(normalized)
  if (componentId === undefined && fillMissingComponentId) {
    componentId = generateAutoComponentId(normalized.type, path)
  }

  if (componentId !== undefined) {
    if (usedIds.has(componentId)) {
      throw new Error(`fromJson.componentId duplicated: ${componentId}`)
    }
    usedIds.add(componentId)
  }

  const nextProps = normalized.props !== undefined && Object.keys(normalized.props).length > 0
    ? { ...normalized.props }
    : undefined

  const nextNode: SparkNode = {
    type: normalized.type,
    ...(componentId !== undefined ? { id: componentId } : {}),
    ...(nextProps !== undefined ? { props: nextProps } : {}),
    children,
  }

  return nextNode
}

export function generateAutoComponentId(type: string, path: number[]): string {
  const safeType = type.replace(/[^a-zA-Z0-9_-]/g, '-') || 'node'
  return `${safeType}__${path.join('_')}`
}
