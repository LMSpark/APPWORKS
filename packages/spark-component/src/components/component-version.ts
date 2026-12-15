/**
 * @module @spark-appworks/spark-component:components/component-version
 * 职责：渲染与配置页发布共用显式版本要求，发布过程中按原节点重新读取登记。
 * 边界：只遍历组件位置，业务模型、选项和 JSON Schema 示例不构成组件依赖。
 * AI用途：排查版本不匹配时对照原节点类型、要求及实际登记。
 */
import { isSparkNode, type SparkNode } from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import { getGlobalRegistry } from '../core/system/registry'
import type { ComponentRegistry } from '../core/types'

/** 未指定要求时保留宿主原有分派。显式要求只能由当前登记的精确版本满足。 */
export function componentVersionMatches(node: SparkNode, registered: unknown): boolean {
  if (!node.props || !Object.hasOwn(node.props, 'requiredComponentVersion')) return true
  const required = node.props['requiredComponentVersion']
  return typeof required === 'string' && required.length > 0 && required.trim() === required && required === registered
}

// 这些容器用 useContainerToolbar 把平铺配置投影为 r-toolbar，空区不会挂载。
const itemActionHosts = new Set(['r-table', 'r-list', 'r-tree'])
const toolbarHosts = new Set([...itemActionHosts, 'r-form', 'r-detail', 'r-graph', 'r-virtual-card', 'r-tabs', 'r-collapse', 'r-steps'])

function projectedToolbar(value: unknown): SparkNode | undefined {
  if (!isRecord(value) || !Object.hasOwn(value, 'requiredComponentVersion')) return
  const tail = isRecord(value['tail']) ? value['tail']['children'] : undefined
  if (![value['children'], tail].some(children => Array.isArray(children) && children.some(isSparkNode))) return
  return {type: 'r-toolbar', props: {requiredComponentVersion: value['requiredComponentVersion']}}
}

/** 显式 null 表示宿主未提供登记，锁版节点不可发布。每次新写入前调用返回的检查器，不参与原回执恢复。 */
export function captureComponentVersionCheck(nodes: readonly SparkNode[], registry: ComponentRegistry | null = getGlobalRegistry()): () => void {
  const pinned: SparkNode[] = []
  const visited = new Set<object>()
  function visit(value: unknown): void {
    if (!isRecord(value) || visited.has(value)) return
    visited.add(value)
    visitConfig(value)
    if (isSparkNode(value) && value.props && Object.hasOwn(value.props, 'requiredComponentVersion')) {
      pinned.push({ type: value.type, props: { requiredComponentVersion: value.props['requiredComponentVersion'] } })
    }
    if (!isSparkNode(value) || !isRecord(value.props)) return
    if (toolbarHosts.has(value.type)) {
      const toolbar = projectedToolbar(value.props['toolbar'])
      if (toolbar) pinned.push(toolbar)
    }
    if (itemActionHosts.has(value.type)) {
      const actions = projectedToolbar(value.props['actions'])
      if (actions) pinned.push(actions)
    }
    visitConfig(value.props)
    // 实体选择器及其预设将这两组节点交给候选表格与筛选区。其他业务对象的 fields 不属于组件。
    if (['r-entity-picker','r-user-picker','r-dept-picker','r-product-picker'].includes(value.type)) {
      const candidate = value.props['serverCandidate']
      if (!isRecord(candidate)) return
      for (const key of ['fields','filterFields']) {
        const fields = candidate[key]
        if (Array.isArray(fields)) fields.forEach(visit)
      }
    }
  }
  function visitConfig(value: Record<string, unknown>): void {
    for (const key of ['children', 'contentChildren']) {
      const children = value[key]
      if (Array.isArray(children)) children.forEach(visit)
    }
    for (const key of ['toolbar', 'actions', 'filter', 'header', 'footer', 'tail']) visit(value[key])
  }
  nodes.forEach(visit)
  return () => {
    for (const node of pinned) {
      if (!componentVersionMatches(node, registry?.get(node.type)?.meta?.['componentVersion'])) {
        throw Error(`组件版本不匹配，无法发布 ${node.type}`)
      }
    }
  }
}
