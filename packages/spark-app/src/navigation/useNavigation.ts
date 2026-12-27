/**
 * @module @spark-appworks/spark-app:navigation/useNavigation
 * 职责：提供应用壳层 useNavigation 能力，围绕 UseNavigationOptions 连接导航、认证、插件、主题或 AI 宿主接线。
 * 边界：只负责 spark-app 基础设施和运行时接线，不定义底层 DataSet，也不实现组件渲染细节。
 * AI用途：需要理解应用层如何把路由、服务和组件系统组装起来时，用本模块定位 navigation/useNavigation。
 */
import { computed, inject, provide, reactive, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw, type RouteLocationRaw } from 'vue-router'
import { createLogger } from '../logger'
import { createRequest } from '@spark-appworks/spark-utils'
import { assignDisplayLocation, openDisplayLink } from '@spark-appworks/spark-component'
import { readPrototypeProperty } from '@spark-appworks/spark-utils/internal'
import type { NavigationContext } from './nav-types'
import { NAV_KEY } from './nav-types'
import { getDynamicRouter, refreshRoutes } from './nav-access'
import { CROSS_PROJECT_REF_HOST_ROUTE_NAME } from '../router/cross-project-ref-route'
import { findEnabledNavigationItem, normalizeNavRuntimePath, resolveNavNodeRuntimeTarget, retainsNavigationReference } from './runtime-target'
import type { NavigationActionRegistry } from './action-registry'
import type { ContextItem } from '@spark-appworks/spark-utils'
import type {
  NavigationContextConfig,
  NavigationPlacement,
} from '@spark-appworks/spark-utils'
import type {
  RuntimeNavigation,
  RuntimeNavigationContextState,
  RuntimeNavigationItem,
  RuntimeNavigationRegionItems,
  RuntimeNavigationRegionVisibility,
} from './runtime-navigation'
import { SYSTEM_PAGE_NAVIGATION_ID_QUERY } from './runtime-navigation'

/* ══════════════════════════════════════════════════════════
 * useNavigation — 应用导航核心 composable
 *
 * 在 App.vue 中调用一次，自动通过 Vue provide 向下注入。
 * 子组件通过 useNav() 消费。
 * ══════════════════════════════════════════════════════════ */

const PLATFORM_PATH_PREFIX = '/platform'
type NamedRouteInput = Readonly<{
  routeName: string | symbol
  routePath: string
  inputPath: string
  identityNodeId?: string
  preserveInputPath?: boolean
}>

function contextConfigSignature(config: NavigationContextConfig): string {
  const sourcePart = Array.isArray(config.source)
    ? `static:${JSON.stringify(config.source)}`
    : `remote:${config.source}`

  return JSON.stringify({
    source: sourcePart,
    placeholder: config.placeholder ?? '',
    defaultValue: config.defaultValue ?? null,
    paramName: config.paramName ?? '',
  })
}

function isSameContextConfig(
  a: NavigationContextConfig,
  b: NavigationContextConfig,
): boolean {
  return contextConfigSignature(a) === contextConfigSignature(b)
}

function isNavContextItem(value: unknown): value is ContextItem {
  if (value === null || typeof value !== 'object') return false
  const id = readPrototypeProperty(value, 'id')
  const title = readPrototypeProperty(value, 'title')
  return (typeof id === 'string' || typeof id === 'number') && typeof title === 'string'
}

function isNavContextItemArray(value: unknown): value is readonly ContextItem[] {
  return Array.isArray(value) && value.every(isNavContextItem)
}

/** 约定优先：将简写形式归一化为完整运行导航上下文配置。 */
function normalizeContextConfig(
  input: string | readonly ContextItem[] | NavigationContextConfig,
): NavigationContextConfig {
  // 字符串 → URL 简写
  if (typeof input === 'string') {
    return { source: input }
  }
  // 数组 → 静态列表
  if (isNavContextItemArray(input)) {
    return { source: input }
  }
  // 已是完整配置
  if ('source' in input) return input
  throw new Error('运行导航上下文配置无效')
}

/** 将 source 解析为远程 URL（字符串直接作为 url） */
function resolveRemoteSource(source: string): { url: string } {
  return { url: source }
}

/** 配置跨应用跳转、请求头读取和导航命令注册表。 */
type UseNavigationOptions = {
  /** 跨应用导航回调：检测到 @app:projectId/path 格式时调用，由调用方实现项目切换逻辑 */
  onCrossAppNavigate?: (projectId: string, path: string) => Promise<void>
  /** 返回额外请求头（如 Authorization），用于远程上下文数据加载 */
  getHeaders?: () => Record<string, string>
  /** system-action 命令执行器 */
  actionRegistry?: NavigationActionRegistry
  /** 菜单与模块选择发起的路由请求被拒绝时，交宿主向用户说明原因。 */
  onNavigationError?: (error: unknown) => void
}

export function useNavigation(navRoot: RuntimeNavigation, _options?: UseNavigationOptions): NavigationContext {
  const route = useRoute()
  const router = useRouter()

  // ── 活动路径（从根到当前叶子） ──
  const _activePath = ref<RuntimeNavigationItem[]>([])

  // ── 角标动态覆写 ──
  const _badges = reactive<Record<string, string | number | undefined>>({})

  // ── 模块上下文（单一状态，作用域 = 模块下全部页面） ──
  const _moduleContext = ref<RuntimeNavigationContextState | null>(null)

  /** 模块节点缓存（key = moduleId），避免切换子页面时重建 */
  const _contextByModule = new Map<string, RuntimeNavigationContextState>()

  // ── 路由变化 → 重算活动路径 + 模块上下文 ──

  /** 从实际路由路径中剥离工作台前缀（/apps/:projectId/xxx 或 /platform/xxx → /xxx） */
  function stripWorkspacePrefix(path: string): string {
    const match = /^\/apps\/[^/]+(.*)$/.exec(path)
    if (match) return match[1] ?? '/'
    if (path === PLATFORM_PATH_PREFIX) return '/'
    if (path.startsWith(`${PLATFORM_PATH_PREFIX}/`)) return path.slice(PLATFORM_PATH_PREFIX.length) || '/'
    return path
  }

  function normalizeComparablePath(path: string): string {
    return normalizeNavRuntimePath(stripWorkspacePrefix(path))
  }

  function resolveNodeRoutePath(node: RuntimeNavigationItem): string | null {
    const target = resolveNavNodeRuntimeTarget(node)
    return target.kind === 'route' ? target.path : null
  }

  /** 为裸路径添加当前应用前缀（/xxx → /apps/{projectId}/xxx） */
  function addApplicationPrefix(path: string): string {
    const normalized = normalizeNavRuntimePath(path)
    const projectId = route.params['projectId']

    // 兼容导航里写了应用模板路径的场景：替换为当前应用 ID。
    if (normalized.startsWith('/apps/:projectId')) {
      const resolvedProject = typeof projectId === 'string' && projectId ? projectId : 'homepage'
      return normalizeNavRuntimePath(normalized.replace('/apps/:projectId', `/apps/${resolvedProject}`))
    }

    if (normalized.startsWith('/apps/')) return normalized
    if (normalized === PLATFORM_PATH_PREFIX || normalized.startsWith(`${PLATFORM_PATH_PREFIX}/`)) return normalized

    if (route.path === PLATFORM_PATH_PREFIX || route.path.startsWith(`${PLATFORM_PATH_PREFIX}/`)) {
      return normalizeNavRuntimePath(`${PLATFORM_PATH_PREFIX}${normalized}`)
    }

    if (typeof projectId === 'string' && projectId) return normalizeNavRuntimePath(`/apps/${projectId}${normalized}`)
    return normalized
  }

  // 区域投影会把操作移出父组，保留完整分支的禁用状态供旧菜单引用与路径选择共同检查。
  const disabledIds = computed(() => {
    const ids = new Set<string>()
    function collect(nodes: readonly RuntimeNavigationItem[], inherited: boolean): void {
      for (const node of nodes) {
        const disabled = inherited || node.disabled === true
        if (disabled) ids.add(node.id)
        if (node.children) collect(node.children, disabled)
      }
    }
    collect(navRoot.items, false)
    return ids
  })

  // 模块标识只在当前导航树内有效。即使切域后立即切回，也要先释放原选择。
  const contextScope = [() => navRoot.projectId, () => navRoot.id, () => navRoot.items, () => route.params['projectId']] as const
  watch(contextScope, () => {
    _contextByModule.clear()
    _moduleContext.value = null
  }, {flush: 'sync'})

  watch(
    [() => route.path, () => route.query, () => route.meta, () => route.meta['nodeId'], () => route.meta['systemPageIdentityState'],
      ...contextScope, disabledIds, () => getDynamicRouter()?.systemPageRevision.value],
    ([path]) => {
      _activePath.value = findActivePath(navRoot.items, normalizeComparablePath(path))
      syncModuleContext()
    },
    { immediate: true },
  )

  /* ────────────────────────────────────────────
   * 节点排序 & 过滤
   * ──────────────────────────────────────────── */

  function sortNodes(nodes: RuntimeNavigationItem[]): RuntimeNavigationItem[] {
    return [...nodes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  }

  function filterVisible(nodes: RuntimeNavigationItem[]): RuntimeNavigationItem[] {
    return sortNodes(nodes).filter((n) => !n.hidden)
  }

  /* ────────────────────────────────────────────
   * 活动路径查找（DFS）
   * ──────────────────────────────────────────── */

  // 场景和业务参数属于本次调用。用路由登记的蓝图节点定位菜单，切域或工具改绑后不借用旧节点。
  function matchesActiveNode(node: RuntimeNavigationItem, targetPath: string): boolean {
    const meta = route.meta
    if (meta['systemPageIdentityHost'] === true) {
      return meta['systemPageIdentityState'] === 'resolved' && node.id === meta['nodeId']
    }
    if (meta['type'] === 'invalid-config-page') return false
    if (meta['type'] === 'config-page') {
      const tool = meta['tool']
      const projectId = route.params['projectId']
      return node.id === meta['nodeId'] && node.tool !== undefined
        && typeof tool === 'object' && tool !== null && 'projectId' in tool && 'pageId' in tool
        && node.tool.projectId === tool.projectId && node.tool.pageId === tool.pageId
        && (projectId === undefined || projectId === tool.projectId)
        && (navRoot.projectId === undefined || navRoot.projectId === tool.projectId)
        && node.blueprintScenarioId === meta['blueprintScenarioId']
    }
    const nodePath = resolveNodeRoutePath(node)
    return nodePath !== null && normalizeComparablePath(nodePath) === targetPath
  }

  function findActivePath(nodes: RuntimeNavigationItem[], targetPath: string): RuntimeNavigationItem[] {
    for (const node of sortNodes(nodes)) {
      if (disabledIds.value.has(node.id)) continue
      if (matchesActiveNode(node, targetPath)) return [node]
      if (node.children?.length) {
        const sub = findActivePath(node.children, targetPath)
        if (sub.length > 0) return [node, ...sub]
      }
    }
    return []
  }

  /* ────────────────────────────────────────────
   * 区域派生
   * ──────────────────────────────────────────── */

  const regionItems = computed<RuntimeNavigationRegionItems>(() => {
    const regions: RuntimeNavigationRegionItems = { header: [], sidebar: [], toolbar: [], userMenu: [] }
    const claimedPlacements = new Set<NavigationPlacement>([navRoot.childPlacement])

    // 根级子项：toolbar/user-menu 组提取到对应区域，其余放入 root childPlacement 指定区域
    const rootVisible = filterVisible(navRoot.items)
    const normalRoots: RuntimeNavigationItem[] = []
    for (const child of rootVisible) {
      if (child.disabled && (child.childPlacement === 'toolbar' || child.childPlacement === 'user-menu') && child.children?.length) continue
      if (child.childPlacement === 'toolbar' && child.children?.length) {
        regions.toolbar = filterVisible(child.children)
      } else if (child.childPlacement === 'user-menu' && child.children?.length) {
        regions.userMenu = filterVisible(child.children)
      } else {
        normalRoots.push(child)
      }
    }
    regions[navRoot.childPlacement] = normalRoots

    // 沿活动路径，每个有子节点的非叶节点根据 childPlacement 放入对应区域
    for (const node of _activePath.value) {
      if (node.hidden) break
      if (!node.children?.length) continue
      const placement = resolveNavigationPlacement(node)
      // parent / flat / toolbar / user-menu 不创建新区域
      if (placement === 'parent' || placement === 'flat' || placement === 'toolbar' || placement === 'user-menu') continue
      // 同一区域只投影离根最近的一层；更深层节点交给区域内递归导航渲染，避免点击子项后把当前层整体替换掉。
      if (claimedPlacements.has(placement)) continue
      regions[placement] = filterVisible(node.children)
      claimedPlacements.add(placement)
    }

    return regions
  })

  const regionVisibility = computed<RuntimeNavigationRegionVisibility>(() => ({
    header: regionItems.value.header.length > 0,
    sidebar: regionItems.value.sidebar.length > 0,
    toolbar: regionItems.value.toolbar.length > 0,
    userMenu: regionItems.value.userMenu.length > 0,
  }))

  /** 解析 childPlacement（'parent' 向上追溯到祖先的非 parent 值） */
  function resolveNavigationPlacement(node: RuntimeNavigationItem): NavigationPlacement {
    const placement = node.childPlacement ?? 'sidebar'
    if (placement !== 'parent') return placement

    // 沿 activePath 向上查找最近的非 'parent' 祖先
    const idx = _activePath.value.indexOf(node)
    for (let i = idx - 1; i >= 0; i--) {
      const ancestor = _activePath.value[i]
      if (!ancestor) continue
      const ap = ancestor.childPlacement ?? 'sidebar'
      if (ap !== 'parent') return ap
    }

    // 兜底：回退到 root 的 childPlacement
    return navRoot.childPlacement
  }

  /* ────────────────────────────────────────────
   * 模块上下文管理（父级 = 模块 ID，作用域 = 模块下全部页面）
   * ──────────────────────────────────────────── */

  function syncModuleContext() {
    // 模块 = activePath 中的第一个节点（根的直接子节点）
    const moduleNode = _activePath.value[0]
    if (moduleNode?.context === undefined) {
      _moduleContext.value = null
      return
    }

    // 约定优先：归一化简写为完整运行导航上下文配置。
    const config = normalizeContextConfig(moduleNode.context)

    // 同模块复用已有状态
    const cached = _contextByModule.get(moduleNode.id)
    if (cached && isSameContextConfig(cached.config, config)) {
      if (config.paramName) cached.selected = restoreContextValue(config, cached.items)
      _moduleContext.value = cached
      return
    }

    const state: RuntimeNavigationContextState = reactive({
      config,
      nodeId: moduleNode.id,
      selected: restoreContextValue(config),
      items: [],
      loading: false,
      error: null,
    })
    _contextByModule.set(moduleNode.id, state)
    void loadContextItems(state)
    _moduleContext.value = state
  }

  async function loadContextItems(state: RuntimeNavigationContextState) {
    const { source } = state.config

    // 静态数据
    if (typeof source !== 'string') {
      state.items = [...source]
      return
    }

    // 约定优先：字符串 source 解析为 { url }
    const remote = resolveRemoteSource(source)
    // 远程加载
    state.loading = true
    state.error = null
    try {
      const client = createRequest()
      const headers = _options?.getHeaders?.() ?? {}
      const data = await client.request<unknown>({
        url: remote.url,
        method: 'GET',
        headers,
      })

      if (_contextByModule.get(state.nodeId) !== state) return
      if (!isNavContextItemArray(data)) throw new Error('模块上下文候选格式无效')
      state.items = [...data]
      if (!state.config.paramName || _moduleContext.value === state) {
        state.selected = restoreContextValue(state.config, data)
      }
    } catch (e) {
      if (_contextByModule.get(state.nodeId) !== state) return
      state.error = e instanceof Error ? e.message : String(e)
    } finally {
      state.loading = false
    }
  }

  // URL 只有文本表示，数字和同名文本不能靠候选顺序消歧。
  function resolveContextItem(items: readonly ContextItem[], value: string | number, fromUrl: boolean): string | number | null {
    const matches = items.filter(item => fromUrl ? String(item.id) === String(value) : item.id === value)
    return matches.length === 1 ? matches[0]?.id ?? null : null
  }

  function restoreContextValue(
    config: NavigationContextConfig,
    items: readonly ContextItem[] = typeof config.source === 'string' ? [] : config.source,
  ): string | number | null {
    const key = config.paramName
    if (!key || !Object.hasOwn(route.query, key)) {
      return config.defaultValue === undefined ? null : resolveContextItem(items, config.defaultValue, false)
    }
    const value = route.query[key]
    if (typeof value !== 'string' || value === '') return null
    return resolveContextItem(items, value, true)
  }

  /** 菜单不等待路由结果。正常取消由路由维持原选择，异常拒绝交回宿主。 */
  function submitRoute(target: RouteLocationRaw, method: 'push' | 'replace' = 'push'): void {
    void router[method](target).catch(navigationFailed)
  }

  function navigationFailed(error: unknown): void {
    if (_options?.onNavigationError) _options.onNavigationError(error)
    else createLogger('navigation').error('页面导航失败', error instanceof Error ? error : {error: String(error)})
  }

  function setContextValue(value: string | number | null) {
    const state = _moduleContext.value
    if (!state) return
    if (value !== null && resolveContextItem(state.items, value, Boolean(state.config.paramName)) !== value) return
    if (!state.config.paramName) {
      state.selected = value
      return
    }

    // 由已提交的路由反向同步选择，守卫取消时保留原页面上下文。
    const paramName = state.config.paramName
    const query: LocationQueryRaw = {...route.query}
    if (value !== null) query[paramName] = String(value)
    else if (state.config.defaultValue !== undefined) query[paramName] = ''
    else query[paramName] = undefined
    submitRoute({query, hash: route.hash}, 'replace')
  }

  /* ────────────────────────────────────────────
   * 导航操作
   * ──────────────────────────────────────────── */

  function namedRoute(command: NamedRouteInput): RouteLocationRaw {
    const projectId = route.params['projectId']
    const params: Record<string, string> = {}
    if (command.routePath.startsWith('/apps/')) {
      if (typeof projectId === 'string' && projectId) {
        params['projectId'] = projectId
      }
    }
    const requested = router.resolve(command.inputPath)
    const query = { ...requested.query }
    if (command.identityNodeId !== undefined) {
      if (Object.prototype.hasOwnProperty.call(query, SYSTEM_PAGE_NAVIGATION_ID_QUERY)) {
        throw new Error(`系统页面目标使用保留身份参数：${command.identityNodeId}`)
      }
      query[SYSTEM_PAGE_NAVIGATION_ID_QUERY] = command.identityNodeId
    }
    return {
      ...(command.preserveInputPath ? {path: requested.path} : {name: command.routeName}),
      query,
      hash: requested.hash,
      ...(Object.keys(params).length > 0 ? { params } : {}),
    }
  }

  function ensureCrossProjectRefHostRoute(): boolean {
    const existing = router.getRoutes().find(routeRecord => routeRecord.name === CROSS_PROJECT_REF_HOST_ROUTE_NAME)
    const defaultProps = readPrototypeProperty(existing?.props, 'default')
    return existing?.meta['crossProjectRefHost'] === true && typeof defaultProps === 'function'
  }

  async function navigateToRefNode(node: RuntimeNavigationItem): Promise<void> {
    const target = resolveNavNodeRuntimeTarget(node)
    if (target.kind !== 'route') return

    const refNodeId = node.id
    const source = router.currentRoute.value
    const projectId = route.params['projectId']
    const original = {...node}
    const host = getDynamicRouter()
    const owner = host?.getApplicationNavTree()?.projectId ?? navRoot.projectId ?? projectId
    const refreshed = await refreshRoutes().catch(() => null)
    if (!refreshed || router.currentRoute.value !== source || getDynamicRouter() !== host
      || typeof owner !== 'string' || !owner.trim() || refreshed.projectId !== owner
      || (projectId !== undefined && projectId !== owner)
      || (host && host.getApplicationNavTree()?.projectId !== owner)
      || !retainsNavigationReference(refreshed.items, original)) return
    if (typeof projectId === 'string' && projectId && ensureCrossProjectRefHostRoute()) {
      submitRoute({
        name: CROSS_PROJECT_REF_HOST_ROUTE_NAME,
        params: {
          projectId,
          refNodeId,
        },
      })
      return
    }

    const targetPath = addApplicationPrefix(target.path)
    submitRoute(targetPath)
  }

  /** 普通跳转和新窗口使用同一次路由解析，保留重复参数、片段与原生页节点身份。 */
  function pageLocation(path: string, identityNode?: RuntimeNavigationItem): RouteLocationRaw {
    const targetPath = addApplicationPrefix(path)
    if (identityNode !== undefined) {
      const resolvedTarget = router.resolve(targetPath)
      const selectedRoute = router.getRoutes().find(routeRecord => routeRecord.name === resolvedTarget.name)
      if (selectedRoute?.meta['systemPageIdentityHost'] === true && selectedRoute.name !== undefined) {
        return namedRoute({
          routeName: selectedRoute.name,
          routePath: selectedRoute.path,
          inputPath: targetPath,
          identityNodeId: identityNode.id,
        })
      }
    }

    const normalizedInputPath = normalizeNavRuntimePath(path.split(/[?#]/, 1)[0] ?? '')
    const exactSystemRoute = router
      .getRoutes()
      .find((routeRecord) =>
        routeRecord.meta['type'] === 'system-page' &&
        normalizeNavRuntimePath(routeRecord.path) === normalizedInputPath
      )

    if (exactSystemRoute?.name !== undefined) {
      return namedRoute({ routeName: exactSystemRoute.name, routePath: exactSystemRoute.path, inputPath: path })
    }

    const targetComparablePath = normalizeComparablePath(targetPath.split(/[?#]/, 1)[0] ?? '')

    // 从路由表查找 vue-component 路由（路由注册时由 DynamicRouter 写入 meta.type）
    const vueRoute = router
      .getRoutes()
      .find((routeRecord) =>
        routeRecord.meta['type'] === 'system-page' &&
        normalizeComparablePath(routeRecord.path) === targetComparablePath
      )

    if (vueRoute?.name !== undefined) {
      return namedRoute({ routeName: vueRoute.name, routePath: vueRoute.path, inputPath: targetPath })
    }

    const crossProjectRoute = router
      .getRoutes()
      .find((routeRecord) =>
        routeRecord.meta['type'] === 'cross-project-ref' &&
        normalizeComparablePath(routeRecord.path) === targetComparablePath
      )

    if (crossProjectRoute?.name !== undefined) {
      return namedRoute({ routeName: crossProjectRoute.name, routePath: crossProjectRoute.path, inputPath: targetPath })
    }

    return targetPath
  }

  function navigateByPath(path: string, identityNode?: RuntimeNavigationItem): void {
    if (identityNode?.linkTarget === 'new-tab') {
      const current = findEnabledNavigationItem(navRoot.items, identityNode.id)
      const projectId = route.params['projectId']
      if (!current?.path || current.linkTarget !== 'new-tab' || current.itemKind !== identityNode.itemKind
        || (current.itemKind !== 'page' && current.itemKind !== 'system-page')
        || current.path !== identityNode.path || normalizeNavRuntimePath(current.path) !== normalizeNavRuntimePath(path)
        || current.tool?.projectId !== identityNode.tool?.projectId || current.tool?.pageId !== identityNode.tool?.pageId
        || current.blueprintScenarioId !== identityNode.blueprintScenarioId
        || typeof projectId !== 'string' || !projectId || navRoot.projectId !== projectId) {
        navigationFailed(new Error('页面入口已变化，请刷新菜单后重试'))
        return
      }
      const destination = router.resolve(pageLocation(path, current))
      if (!destination.matched.length || destination.params['projectId'] !== projectId) {
        navigationFailed(new Error('新窗口目标不属于当前应用的已登记路由'))
        return
      }
      void openDisplayLink(destination.href).catch(navigationFailed)
      return
    }
    // 跨应用导航：@app:projectId/path → 委托给外部回调
    if (path.startsWith('@app:') && _options?.onCrossAppNavigate) {
      const match = /^@app:([^/]+)(\/.*)?$/.exec(path)
      if (match?.[1]) {
        void _options.onCrossAppNavigate(match[1], match[2] ?? '/')
        return
      }
    }

    submitRoute(pageLocation(path, identityNode))
  }

  function navigateToPath(path: string, node?: RuntimeNavigationItem) {
    if (node && (node.disabled || disabledIds.value.has(node.id))) return
    navigateByPath(path, node)
  }

  function navigateTo(node: RuntimeNavigationItem) {
    if (node.disabled || disabledIds.value.has(node.id)) return
    const target = resolveNavNodeRuntimeTarget(node)

    if (target.kind === 'action') {
      void _options?.actionRegistry?.execute(target.command, { node, source: 'navigation' })
      return
    }

    // self 链接：当前窗口导航（同源+跨项目走 switchAndReload，同项目走 router.push，跨域走 location.href）
    if (target.kind === 'external' && target.mode === 'self' && target.href !== '') {
      const url = target.href
      try {
        const parsed = new URL(url, window.location.origin)
        if (parsed.origin === window.location.origin) {
          // 解析目标路径中的 projectId：/apps/{projectId}/...
          const segments = parsed.pathname.replace(/^\/+/, '').split('/')
          const targetProjectId = segments[0] === 'apps' ? segments[1] : undefined
          const currentProjectId = typeof route.params['projectId'] === 'string' ? route.params['projectId'] : undefined
          if (targetProjectId && currentProjectId && targetProjectId !== currentProjectId && _options?.onCrossAppNavigate) {
            // 跨项目：提取 projectId 之后的路径段
            const innerPath = `/${segments.slice(2).join('/')}${parsed.search}${parsed.hash}`
            void _options.onCrossAppNavigate(targetProjectId, innerPath)
          } else {
            submitRoute(parsed.pathname + parsed.search + parsed.hash)
          }
        } else {
          void assignDisplayLocation(url).catch((error: unknown) => {
            _options?.onNavigationError?.(error)
          })
        }
      } catch {
        void assignDisplayLocation(url).catch((error: unknown) => {
          _options?.onNavigationError?.(error)
        })
      }
      return
    }

    // new-tab 外部链接：直接新标签页打开
    if (target.kind === 'external' && target.mode === 'new-tab' && target.href !== '') {
      void openDisplayLink(target.href).catch((error: unknown) => {
        _options?.onNavigationError?.(error)
      })
      return
    }

    // iframe 外部链接：跳转到虚拟路由
    if (target.kind === 'route' && target.routeKind === 'external-link') {
      navigateByPath(target.path)
      return
    }

    // 跨工程引用：进入本项目宿主路由，再由 CrossProjectRefPage 加载目标项目页面。
    if (target.kind === 'route' && target.routeKind === 'cross-project-ref') {
      void navigateToRefNode(node)
      return
    }

    // 重定向
    if (target.kind === 'container' && target.redirect !== undefined) {
      navigateByPath(target.redirect)
      return
    }

    // 叶子节点
    if (target.kind === 'route') {
      if (target.routeKind === 'page') {
        navigateByPath(target.path, node)
      } else {
        navigateByPath(target.path)
      }
      return
    }

    // 组节点：跳转到第一个可见叶子
    if (node.children?.length) {
      const leaf = findFirstLeaf(node.children)
      if (leaf !== undefined) {
        navigateTo(leaf)
      }
    }
  }

  function findFirstLeaf(nodes: RuntimeNavigationItem[]): RuntimeNavigationItem | undefined {
    for (const node of filterVisible(nodes)) {
      if (node.disabled) continue
      if (resolveNodeRoutePath(node) !== null) return node
      if (node.children?.length) {
        const leaf = findFirstLeaf(node.children)
        if (leaf) return leaf
      }
    }
    return undefined
  }

  /* ────────────────────────────────────────────
   * 角标
   * ──────────────────────────────────────────── */

  function getBadge(nodeId: string): string | number | undefined {
    return _badges[nodeId]
  }

  function setBadge(nodeId: string, value: string | number | undefined) {
    _badges[nodeId] = value
  }

  /* ────────────────────────────────────────────
   * 活动判断
   * ──────────────────────────────────────────── */

  function isNodeActive(node: RuntimeNavigationItem): boolean {
    return _activePath.value.some((n) => n.id === node.id)
  }

  /* ── 组装上下文并 provide ── */

  const context: NavigationContext = {
    activePath: computed(() => _activePath.value),
    regionItems,
    regionVisibility,
    moduleContext: computed(() => _moduleContext.value),
    navigateTo,
    navigateToPath,
    setContextValue,
    isNodeActive,
    getBadge,
    setBadge,
  }

  provide(NAV_KEY, context)

  return context
}

/* ══════════════════════════════════════════════════════════
 * useNav — 子组件消费导航上下文
 * ══════════════════════════════════════════════════════════ */

export function useNav(): NavigationContext | null {
  return inject(NAV_KEY, null)
}
