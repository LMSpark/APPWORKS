/**
 * @module @spark-appworks/spark-app:navigation/runtime-target
 * 职责：提供应用壳层 runtime-target 能力，围绕 NavNodeRouteTargetKind、NavNodeRouteTarget、NavNodeExternalTarget 等 7 个公开契约 连接导航、认证、插件、主题或 AI 宿主接线。
 * 边界：只负责 spark-app 基础设施和运行时接线，不定义底层 DataSet，也不实现组件渲染细节。
 * AI用途：需要理解应用层如何把路由、服务和组件系统组装起来时，用本模块定位 navigation/runtime-target。
 */
import type { NavigationLinkTarget } from '@spark-appworks/spark-utils'
import type { RuntimeNavigationItem } from './runtime-navigation'

/** 标明路由目标来自普通页面、外部链接或跨项目引用，供导航解析器区分路径含义。 */
export type NavNodeRouteTargetKind = 'page' | 'external-link' | 'cross-project-ref'

/** 已解析为应用内路由的导航目标，保留路径和原导航种类。 */
export type NavNodeRouteTarget = {
    /** 类型判别字段。 */
kind: 'route'
    /** 路由指向的页面、外链或跨项目引用类型，决定其对应的渲染方式。 */
routeKind: NavNodeRouteTargetKind
    /** 资源路径。 */
path: string}

/** 外链打开方式；NavigationLinkTarget 去掉 iframe（iframe 走壳内路由宿主）。 */
export type NavNodeExternalLinkMode = Exclude<NavigationLinkTarget, 'iframe'>

/** 需要打开外部地址的导航目标，同时声明链接地址和打开方式。 */
export type NavNodeExternalTarget = {
    /** 类型判别字段。 */
kind: 'external'
    /** 浏览器打开外链的方式，嵌入框架由路由目标处理。 */
mode: NavNodeExternalLinkMode
    /** 浏览器实际打开的外链地址。 */
href: string}

/** 导航触发的已命名命令，交由动作注册表查找执行方。 */
export type NavNodeActionTarget = {
    /** 类型判别字段。 */
kind: 'action'
    /** 点击动作节点时用于查找处理器的命令名。 */
command: string}

/** 组织下级节点的导航容器，可提供进入容器时使用的重定向地址。 */
export type NavNodeContainerTarget = {
    /** 类型判别字段。 */
kind: 'container'
    /** 进入分组节点后转往的路径，未配置时保留容器目标。 */
redirect?: string}

/** 导航节点解析后的去向，按种类分别交给路由、外链、动作或容器处理。 */
export type NavNodeRuntimeTarget =
  | NavNodeRouteTarget
  | NavNodeExternalTarget
  | NavNodeActionTarget
  | NavNodeContainerTarget

/** 只规范路由路径的首尾斜杠，保留查询值与片段中的斜杠。 */
export function normalizeNavRuntimePath(path: string): string {
  const trimmed = path.trim()
  const boundary = trimmed.search(/[?#]/)
  const pathname = boundary < 0 ? trimmed : trimmed.slice(0, boundary)
  const suffix = boundary < 0 ? '' : trimmed.slice(boundary)
  const absolute = pathname.startsWith('/') ? pathname : `/${pathname}`
  return (absolute.replace(/\/+$/, '') || '/') + suffix
}

function normalizeActionCommand(value: string): string {
  return value.trim().replace(/^\/+/, '')
}

function resolveRefHostPath(node: RuntimeNavigationItem): string {
  const explicitPath = typeof node.path === 'string' ? normalizeNavRuntimePath(node.path) : ''
  if (explicitPath.includes('/__ref/')) return explicitPath
  return normalizeNavRuntimePath(`/__ref/${encodeURIComponent(node.id)}`)
}

export function resolveNavNodeRuntimeTarget(node: RuntimeNavigationItem): NavNodeRuntimeTarget {
  const nodeKind = node.itemKind ?? 'page'

  if (nodeKind === 'system-action') {
    const command = typeof node.path === 'string' && node.path.trim() !== ''
      ? normalizeActionCommand(node.path)
      : node.id
    return { kind: 'action', command }
  }

  const redirect = typeof node.redirect === 'string' && node.redirect.trim() !== ''
    ? normalizeNavRuntimePath(node.redirect)
    : undefined

  if (nodeKind === 'module' || nodeKind === 'system-directory') {
    return redirect === undefined ? { kind: 'container' } : { kind: 'container', redirect }
  }

  if (nodeKind === 'ref') {
    return {
      kind: 'route',
      routeKind: 'cross-project-ref',
      path: resolveRefHostPath(node),
    }
  }

  if (nodeKind === 'link') {
    const href = typeof node.path === 'string' ? node.path.trim() : ''
    if (node.linkTarget === 'new-tab') {
      return { kind: 'external', mode: 'new-tab', href }
    }
    if (node.linkTarget === 'self') {
      return { kind: 'external', mode: 'self', href }
    }
    if (href === '') {
      return redirect === undefined ? { kind: 'container' } : { kind: 'container', redirect }
    }
    return {
      kind: 'route',
      routeKind: 'external-link',
      path: normalizeNavRuntimePath(`/__link/${encodeURIComponent(node.id)}`),
    }
  }

  const path = typeof node.path === 'string' && node.path.trim() !== ''
    ? normalizeNavRuntimePath(node.path)
    : ''
  if (path !== '') {
    return { kind: 'route', routeKind: 'page', path }
  }

  return redirect === undefined ? { kind: 'container' } : { kind: 'container', redirect }
}

/** 新窗口和跨项目引用共用菜单唯一性及父级禁用判断。 */
export function findEnabledNavigationItem(items: readonly RuntimeNavigationItem[], id: string): RuntimeNavigationItem | undefined {
  let matches = 0
  let reference: RuntimeNavigationItem | undefined
  function visit(nodes: readonly RuntimeNavigationItem[], disabled: boolean): void {
    for (const node of nodes) {
      const blocked = disabled || node.disabled === true
      if (node.id === id) {
        matches++
        if (!blocked && !node.refBroken) reference = node
      }
      if (node.children) visit(node.children, blocked)
    }
  }
  visit(items, false)
  return matches === 1 ? reference : undefined
}

/** 引用宿主只能接收正式引用节点。 */
export function findNavigationReference(items: readonly RuntimeNavigationItem[], id: string): RuntimeNavigationItem | undefined {
  const node = findEnabledNavigationItem(items, id)
  return node?.itemKind === 'ref' ? node : undefined
}

/** 标题和排序变化不影响原目标。 */
export function retainsNavigationReference(items: readonly RuntimeNavigationItem[], original: RuntimeNavigationItem): boolean {
  const node = findNavigationReference(items, original.id)
  return node !== undefined && node.refId === original.refId && node.refProjectId === original.refProjectId
    && node.refPath === original.refPath && node.path === original.path
}
