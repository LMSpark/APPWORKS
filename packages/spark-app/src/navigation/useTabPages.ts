/**
 * @module @spark-appworks/spark-app:navigation/useTabPages
 * 职责：按运行实例保存页面标签及调用地址。
 * 边界：关闭先校验脏状态，由路由 owner 释放实例。
 * AI用途：定位多场景调用的标签切换、导航取消和关闭规则。
 */
import { onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter, type RouteLocationNormalizedLoaded, type Router } from 'vue-router'
import { getDynamicRouter } from './nav-access'
import { SYSTEM_PAGE_NAVIGATION_ID_QUERY, type RuntimeNavigation, type RuntimeNavigationItem } from './runtime-navigation'

/** 一个已打开页面的标签投影；工具实例用 instanceId 定位，fullPath 保留调用参数。 */
export type TabPage = {
  /** 在标签页集合中区分独立打开项的标识。 */
  id: string
  /** 页面在所属执行域内的路由路径。 */
  path: string
  /** 应用壳展示入口或页面时使用的标题。 */
  title: string
  /** 应用壳展示时使用的图标。 */
  icon?: string
  /** 匹配路由登记的名称。 */
  name?: string
  /** 用于区分运行实例的组件名称。 */
  runtimeName?: string
  /** 标明该标签页关联的系统页面。 */
  systemPage?: boolean
  /** 本次路由或页面实际所属的应用标识。 */
  projectId?: string
  /** 是否允许用户关闭当前标签页。 */
  closable: boolean
  /** 含本次路由查询参数的完整地址。 */
  fullPath: string
}
/** 单页或多标签显示方式；切换模式仍遵守实例脏状态检查。 */
export type PageMode = 'single' | 'multi'
/** 标签导航入口配置；注入的导航必须等待完成，失败不得释放原实例。 */
export type UseTabPagesOptions = {
  /** 把标签页切换交给宿主导航。 */
  navigate?: (fullPath: string) => Promise<void> | void
}
const tabs = ref<TabPage[]>([])
const activeTab = ref('')
const mode = ref<PageMode>('multi')
let watchInstalled = false

/** 节点按导航身份识别。原生页的身份标记不属于调用参数，配置页的附加场景按集合比较。 */
function callKey(target: Pick<RouteLocationNormalizedLoaded, 'query' | 'hash'>, native: boolean): string {
  const query = Object.keys(target.query).sort()
    .filter(key => !native || key !== SYSTEM_PAGE_NAVIGATION_ID_QUERY)
    .map(key => {
      const value = target.query[key]
      return [key, !native && key === 'additionalScenarioIds' && Array.isArray(value) ? [...value].sort() : value]
    })
  return JSON.stringify([query, target.hash])
}

/** 只解析首页声明，不进入该地址，也不为核对标签而创建实例。 */
function resolveHome(tree: RuntimeNavigation | null, router: Router) {
  const path = tree?.homePath
  if (!tree || !path) return undefined
  const home = path.split(/[?#]/, 1)[0] ?? ''
  // 以已匹配的路径解析查询和片段，保持与实际路由相同的解码规则。
  const target = router.resolve(router.currentRoute.value.path + path.slice(home.length))
  const marker = target.query[SYSTEM_PAGE_NAVIGATION_ID_QUERY]
  const nodes: string[] = []
  function collect(items: readonly RuntimeNavigationItem[]): void {
    for (const item of items) {
      if (item.path?.split(/[?#]/, 1)[0] === home && (marker === undefined || marker === item.id)) nodes.push(item.id)
      if (item.children) collect(item.children)
    }
  }
  collect(tree.items)
  if (nodes.length !== 1) return undefined
  return {nodeId: nodes[0], native: callKey(target, true), configured: callKey(target, false)}
}

// 导航重新投影后，后台标签也要跟随所属工作区的首页变化。
const applicationHome = shallowRef<ReturnType<typeof resolveHome>>()
const platformHome = shallowRef<ReturnType<typeof resolveHome>>()
const publicHome = shallowRef<ReturnType<typeof resolveHome>>()

function toTab(route: RouteLocationNormalizedLoaded, router: Router): TabPage | null {
  const title = route.meta['title']
  if (typeof title !== 'string' || !title) return null
  const owner = getDynamicRouter()
  const systemPage = owner?.getSystemPageInstance(route)
  if (route.meta['systemPageIdentityHost'] === true && systemPage === undefined) return null
  const runtime = owner?.getPageRuntime(route)
  if (route.meta['type'] === 'config-page' && runtime === undefined) return null
  const view = runtime ? owner?.getPageRuntimeView(route) : undefined
  const pageId = route.meta['pageId']
  const tree = owner?.getNavTree() ?? null
  const scope = route.meta['systemPageIdentityScope']
  const home = scope === 'platform' ? platformHome : scope === 'public' ? publicHome : applicationHome
  const nodeId = route.meta['nodeId']
  const managed = systemPage !== undefined || runtime !== undefined
  if (managed) home.value = resolveHome(tree, router)
  const kind = systemPage ? 'native' : 'configured'
  const key = callKey(route, systemPage !== undefined)
  const legacyPath = tree?.homePath?.split(/[?#]/, 1)[0]
  const fixedLegacy = pageId === 'dashboard' || pageId === 'home' || (legacyPath !== undefined && route.path.endsWith(legacyPath))
  return { id: systemPage?.instanceId ?? runtime?.instanceId ?? route.path, path: route.path, title,
    ...(typeof route.params['projectId'] === 'string' ? { projectId: route.params['projectId'] } : {}),
    ...(typeof route.meta['icon'] === 'string' ? { icon: route.meta['icon'] } : {}),
    ...(typeof route.name === 'string' ? { name: route.name } : {}),
    ...(systemPage?.componentName ? { runtimeName: systemPage.componentName } : view?.name ? { runtimeName: view.name } : {}),
    ...(systemPage ? { systemPage: true } : {}),
    get closable() {
      if (!managed) return !fixedLegacy
      const pinned = home.value
      return !pinned || nodeId !== pinned.nodeId || key !== pinned[kind]
    },
    fullPath: route.fullPath }
}

/** 单页只保留当前调用，首页的固定标记仅限制多页签下的手动关闭。 */
function hasManagedInstance(tab: TabPage): boolean {
  return tab.runtimeName !== undefined || tab.systemPage === true
}

function assertClean(candidates: readonly TabPage[]): void {
  const owner = getDynamicRouter()
  for (const tab of candidates) {
    const runtime = tab.runtimeName ? owner?.getPageRuntimeById(tab.id) : undefined
    runtime?.assertCanLeave()
    if (tab.systemPage) owner?.assertSystemPageClean(tab.id)
  }
}
function release(candidates: readonly TabPage[]): void {
  for (const tab of candidates) {
    if (tab.systemPage) getDynamicRouter()?.closeSystemPageInstance(tab.id)
    else if (tab.runtimeName) getDynamicRouter()?.closePageRuntime(tab.id)
  }
  const ids = new Set(candidates.map(tab => tab.id))
  tabs.value = tabs.value.filter(tab => !ids.has(tab.id))
}

export function useTabPages(options?: UseTabPagesOptions) {
  const route = useRoute()
  const router = useRouter()
  async function navigate(fullPath: string): Promise<void> {
    if (options?.navigate) await options.navigate(fullPath)
    else if (await router.push(fullPath)) throw new Error('页面导航已取消，原实例保留')
  }

  if (!watchInstalled) {
    watchInstalled = true
    function checkActivePage(): void {
      if (mode.value !== 'single') return
      const previous = tabs.value.find(tab => tab.id === activeTab.value)
      if (previous) assertClean([previous])
    }
    let removeFinalCheck: (() => void) | undefined
    function clearFinalCheck(): void {
      removeFinalCheck?.()
      removeFinalCheck = undefined
    }
    const removeGuard = router.beforeEach((to, from) => {
      clearFinalCheck()
      if (to.fullPath === from.fullPath) return
      checkActivePage()
      // 排在本次导航已有的异步守卫之后。等待期间可能产生新编辑，或切换成多页签。
      const remove = router.beforeResolve(target => {
        if (target !== to || removeFinalCheck !== remove) return
        clearFinalCheck()
        if (router.currentRoute.value === from) checkActivePage()
      })
      removeFinalCheck = remove
    })
    const stop = watch([() => route.fullPath, () => getDynamicRouter()?.systemPageRevision.value], () => {
      const owner = getDynamicRouter()
      const projectId = route.params['projectId']
      tabs.value = tabs.value.filter(item => (!item.systemPage || owner?.getSystemPageInstanceById(item.id) !== undefined)
        && (item.runtimeName === undefined || item.systemPage === true || owner?.getPageRuntimeById(item.id) !== undefined)
        && (typeof projectId !== 'string' || item.projectId === undefined || item.projectId === projectId))
      const tab = toTab(router.currentRoute.value, router)
      if (!tab) {
        if (!tabs.value.some(item => item.id === activeTab.value)) activeTab.value = ''
        return
      }
      if (mode.value === 'single') {
        const previous = tabs.value.filter(item => item.id !== tab.id && hasManagedInstance(item))
        assertClean(previous)
        release(previous)
      }
      activeTab.value = tab.id
      const index = tabs.value.findIndex(item => item.id === tab.id)
      if (index < 0) tabs.value.push(tab)
      else tabs.value[index] = tab
    }, { immediate: true })
    onScopeDispose(() => {
      stop()
      removeGuard()
      clearFinalCheck()
      watchInstalled = false
    })
  }

  async function close(candidates: readonly TabPage[], retained?: TabPage): Promise<void> {
    assertClean(candidates)
    const removing = new Set(candidates.map(tab => tab.id))
    if (removing.has(activeTab.value)) {
      const target = retained ?? tabs.value.find(tab => !removing.has(tab.id))
      if (!target) throw new Error('请先打开另一个页面再关闭当前唯一页面')
      await navigate(target.fullPath)
      if (activeTab.value !== target.id || router.currentRoute.value.fullPath !== target.fullPath
        || candidates.some(tab => !tab.closable || !tabs.value.includes(tab))) throw new Error('页面导航未完成，原实例保留')
      // 导航等待中任一页都可能产生编辑或开始提交，先复核整组再释放第一个实例。
      assertClean(candidates)
    }
    release(candidates)
  }
  async function closeTab(id: string): Promise<void> {
    const tab = tabs.value.find(item => item.id === id)
    if (tab?.closable) await close([tab])
  }
  async function closeOthers(id: string): Promise<void> {
    const retained = tabs.value.find(tab => tab.id === id)
    if (!retained) return
    await close(tabs.value.filter(tab => tab.id !== id && tab.closable), retained)
  }
  async function closeAll(): Promise<void> { await close(tabs.value.filter(tab => tab.closable)) }
  async function switchTo(id: string): Promise<void> {
    const tab = tabs.value.find(item => item.id === id)
    if (tab) await navigate(tab.fullPath)
  }
  function setMode(next: PageMode): void {
    if (next === 'single') {
      const candidates = tabs.value.filter(tab => tab.id !== activeTab.value && (hasManagedInstance(tab) || tab.closable))
      assertClean(candidates)
      release(candidates)
    }
    mode.value = next
  }
  return { tabs, activeTab, mode, closeTab, closeOthers, closeAll, switchTo, setMode }
}
