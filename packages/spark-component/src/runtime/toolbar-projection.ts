/**
 * @module @spark-appworks/spark-component:runtime/toolbar-projection
 * 职责：识别容器实际投影为 r-toolbar 的平铺区域。
 * 边界：只读直接区域及尾区的结构节点，不加载 Vue 或业务数据。
 * AI用途：发布预检和升级清单按相同的宿主与区域定位工具栏。
 */
import {isSparkNode, type SparkNode} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'

// 这些容器用 useContainerToolbar 把平铺配置投影为 r-toolbar，空区不会挂载。
const itemActionHosts = new Set(['r-table', 'r-list', 'r-tree'])
const toolbarHosts = new Set([...itemActionHosts, 'r-form', 'r-detail', 'r-graph', 'r-virtual-card', 'r-tabs', 'r-collapse', 'r-steps'])

/** 静态检查可依据宿主标记待核绑定，不能据此推断区域有可挂载内容。 */
export function supportsToolbarSlot(host: string, slot: string): boolean {
  return slot === 'toolbar' ? toolbarHosts.has(host) : slot === 'actions' && itemActionHosts.has(host)
}

/** 对应 useContainerToolbar 的主区和尾区，空区不挂载。 */
export function projectsToolbar(host: string | SparkNode, slot: string, value: unknown): boolean {
  const type = typeof host === 'string' ? host : host.type
  const rows = typeof host !== 'string' && type === 'r-json' && host.props?.['mode'] === 'rows' && slot === 'toolbar'
  if ((!rows && !supportsToolbarSlot(type, slot)) || !isRecord(value)) return false
  const tail = isRecord(value['tail']) ? value['tail']['children'] : undefined
  return [value['children'], tail].some(children => Array.isArray(children) && children.some(isSparkNode))
}
