/**
 * @module @spark-appworks/spark-component:components/component-version
 * 职责：渲染与配置页发布共用显式版本要求，发布过程中按原节点重新读取登记。
 * 边界：只遍历组件位置，业务模型、选项和 JSON Schema 示例不构成组件依赖。
 * AI用途：排查版本不匹配时对照原节点类型、要求及实际登记。
 */
import { isSparkNode, type SparkNode } from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'
import { projectsToolbar } from '../runtime/toolbar-projection.js'
import { getGlobalRegistry } from '../core/system/registry'
import type { ComponentRegistry } from '../core/types'

/** 未指定要求时保留宿主原有分派。显式要求只能由当前登记的精确版本满足。 */
export function componentVersionMatches(node: SparkNode, registered: unknown): boolean {
  if (!node.props || !Object.hasOwn(node.props, 'requiredComponentVersion')) return true
  const required = node.props['requiredComponentVersion']
  return typeof required === 'string' && required.length > 0 && required.trim() === required && required === registered
}

/** 显式 null 表示宿主未提供登记，锁版节点不可发布。每次新写入前调用返回的检查器，不参与原回执恢复。 */
export function captureComponentVersionCheck(nodes: readonly SparkNode[], registry: ComponentRegistry | null = getGlobalRegistry(), scope: 'pinned' | 'standard' = 'pinned'): () => void {
  // 标准组件候选还须有实际登记；宿主自定义标签及原生标签仍按显式锁版处理。
  const required = new Set<string>()
  const pinned: SparkNode[] = []
  const visited = new Set<object>()
  function visit(value: unknown): void {
    if (!isRecord(value) || visited.has(value)) return
    visited.add(value)
    visitConfig(value)
    if (scope === 'standard' && isSparkNode(value) && value.type.startsWith('r-')) required.add(value.type)
    if (isSparkNode(value) && value.props && Object.hasOwn(value.props, 'requiredComponentVersion')) {
      pinned.push({ type: value.type, props: { requiredComponentVersion: value.props['requiredComponentVersion'] } })
    }
    if (!isSparkNode(value) || !isRecord(value.props)) return
    for (const slot of ['toolbar', 'actions', 'filter']) {
      const area = value.props[slot]
      if (!isRecord(area)) continue
      // 表格只要声明筛选区就会挂载 r-filter，工具栏需有主区或尾区内容。
      if (slot === 'filter' ? value.type !== 'r-table' : !projectsToolbar(value, slot, area)) continue
      const type = slot === 'filter' ? 'r-filter' : 'r-toolbar'
      if (scope === 'standard') required.add(type)
      if (Object.hasOwn(area, 'requiredComponentVersion')) {
        pinned.push({type, props: {requiredComponentVersion: area['requiredComponentVersion']}})
      }
    }
    visitConfig(value.props)
    // 实体选择器及其预设将这两组节点交给候选表格与筛选区；可搜索且有筛选字段时还会投影 r-filter。其他业务对象的 fields 不属于组件。
    if (['r-entity-picker','r-user-picker','r-dept-picker','r-product-picker'].includes(value.type)) {
      const candidate = value.props['serverCandidate']
      if (!isRecord(candidate)) return
      const filterFields = candidate['filterFields']
      if (scope === 'standard' && value.props['searchable'] !== false && Array.isArray(filterFields) && filterFields.length > 0) {
        required.add('r-filter')
      }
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
    const missing = [...required].filter(type => !registry?.has(type))
    if (missing.length) throw Error(`页面引用未登记的标准组件 ${missing.join('、')}`)
    for (const node of pinned) {
      if (!componentVersionMatches(node, resolveComponentDefinition(node, registry)?.meta?.['componentVersion'])) {
        throw Error(`组件版本不匹配，无法发布 ${node.type}`)
      }
    }
  }
}

/** 只读原配置的显式版本。列组由表格直接投影，不能用未挂载的并存组件证明版本。 */
export function resolveComponentDefinition(node: SparkNode, registry: ComponentRegistry | null | undefined) {
  const version = node.props && Object.hasOwn(node.props, 'requiredComponentVersion')
    ? node.props['requiredComponentVersion'] : undefined
  return registry?.get(node.type, node.type !== 'r-column-group' && typeof version === 'string' ? version : undefined)
}
