<!--
@module app:App
职责：提供主应用 App 能力，围绕模块入口、副作用注册或内部组合逻辑连接视图、服务、布局和应用路由。
边界：只处理 app 层编排和 UI 入口，不定义底层包的核心协议，也不绕过配置真源。
AI用途：需要理解应用入口、平台视图或业务服务接线时，用本模块定位 App。
-->
<template>
  <!-- 登录页：无布局框架 -->
  <router-view v-if="isLoginPage" />

  <!-- 业务页：完整布局 -->
  <template v-else>
    <AppLayout
      :header-first="headerFirst"
      :show-header="true"
      :show-breadcrumb="mode === 'single'"
      :show-tab-bar="mode === 'multi'"
      :show-footer="showFooter"
      :show-sidebar="nav.regionVisibility.value.sidebar"
      :show-right-sidebar="false"
      :collapsed="sidebarCollapsed"
    >
      <template #sidebar>
        <AppSidebar
          :title="'SPARK'"
          :collapsed="sidebarCollapsed"
          :items="nav.regionItems.value.sidebar"
        />
      </template>

      <template #header>
        <AppHeader
          :title="headerTitle"
          :is-dark="isDark"
          :collapsed="sidebarCollapsed"
          :collapsible="nav.regionVisibility.value.sidebar"
          :username="currentUsername"
          :toolbar-items="nav.regionItems.value.toolbar"
          :user-menu-items="nav.regionItems.value.userMenu"
          @toggle-collapse="sidebarCollapsed = !sidebarCollapsed"
          @user-command="handleUserCommand"
        >
          <template #nav>
            <NavHeaderBar
              v-if="nav.regionVisibility.value.header"
              :items="nav.regionItems.value.header"
            />
          </template>
        </AppHeader>
      </template>

      <template #breadcrumb>
        <AppBreadcrumb>
          <template v-if="nav.moduleContext.value" #trailing>
            <NavContextSelector :state="nav.moduleContext.value" />
          </template>
        </AppBreadcrumb>
      </template>

      <template #tab-bar>
        <AppTabBar>
          <template v-if="nav.moduleContext.value" #trailing>
            <NavContextSelector :state="nav.moduleContext.value" />
          </template>
        </AppTabBar>
      </template>

      <router-view v-slot="{ Component }">
        <div v-if="contextGuard" class="app-context-guard">
          <div class="app-context-guard__badge">Context Required</div>
          <h2>{{ contextGuard.title }}</h2>
          <p>{{ contextGuard.message }}</p>
          <div class="app-context-guard__meta">
            <span>当前路径：{{ route.path }}</span>
            <span v-if="contextGuard.expectedPath">建议路径：{{ contextGuard.expectedPath }}</span>
          </div>
          <div class="app-context-guard__actions">
            <RendererButton class="app-context-guard__primary" :label="contextGuard.primaryActionLabel" @click="handleContextGuardPrimary" />
            <RendererButton
              v-if="contextGuard.expectedPath"
              class="app-context-guard__secondary"
              label="跳转到作用域路径"
              @click="jumpToExpectedContext"
            />
          </div>
        </div>
        <div v-if="(configPending || configIssueMessage) && !contextGuard" role="status">
          {{ configIssueMessage || '页面配置已有新发布。' }}
          <RendererButton label="刷新配置" button-size="small" :disabled="configRefreshing" :loading="configRefreshing" @click="reloadCurrentConfiguration" />
          <span v-if="configRefreshError">{{ configRefreshError }}</span>
        </div>
        <div v-if="isConfigPageRoute && !contextGuard && !activeManagedView" role="alert">当前页面已不可用，请从导航菜单重新选择。</div>
        <keep-alive :include="runtimeNames">
          <component v-if="!contextGuard && activeManagedView" :is="activeManagedView" :key="activeManagedInstanceId" ref="runtimeRenderer" />
        </keep-alive>
        <keep-alive v-if="mode === 'multi'">
          <component v-if="!contextGuard && !activeManagedView && !isSystemPageIdentityHost && !isConfigPageRoute" :is="Component" :key="route.fullPath" />
        </keep-alive>
        <component v-if="mode === 'multi' && !contextGuard && !activeManagedView && isSystemPageIdentityHost" :is="Component" :key="route.fullPath" />
        <transition v-if="mode === 'single'" name="fade" mode="out-in">
          <component v-if="!contextGuard && !activeManagedView && !isConfigPageRoute" :is="Component" :key="route.fullPath" />
        </transition>
      </router-view>

      <template #footer>
        <AppFooter />
      </template>
    </AppLayout>

    <ThemeConfigurator
      v-model="showConfigurator"
      v-model:header-first="headerFirst"
      v-model:collapsed="sidebarCollapsed"
      v-model:show-footer="showFooter"
      :mode="mode"
      @update:mode="setMode"
    />

    <!-- page-ui host 承载应用壳层的对话框和选择器。 -->
    <AppPageUiHost />
  </template>
</template>

<script setup lang="ts">
import {protectPageChanges} from '@/services/application-entry/page-unload-protection'
import { computed, onMounted, onUnmounted, provide, reactive, ref, watch, type ComponentPublicInstance } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as SparkAppRuntime from '@spark-appworks/spark-app'
import type { RuntimeNavigation } from '@spark-appworks/spark-app'
import { PAGE_RUNTIME_SERVICES, PAGE_SERVICE, buildPageService } from '@spark-appworks/spark-component'
import {
  MODULE_CONTEXT,
  RendererButton,
  useSparkComponent,
  type ModuleContextCapability,
} from '@spark-appworks/spark-component'
import type { ContextSnapshot } from '@spark-appworks/spark-utils'
import {
  hasLowcodeSession,
  lowcodeApi,
  lowcodeRequestHeaders,
  readLowcodePrincipal,
} from '@/platform-adapters/lowcode-http'
import { resetAppProjectWorkspace } from '@/platform-adapters/project/project-shell'
import {
  registerShellNavRootListener,
  reloadAndSyncNavigation,
  syncCommittedNavigationFromRouter,
} from '@/platform-adapters/project/project-shell'
import AppLayout from '@/layout/AppLayout.vue'
import AppHeader from '@/layout/AppHeader.vue'
import AppBreadcrumb from '@/layout/AppBreadcrumb.vue'
import AppFooter from '@/layout/AppFooter.vue'
import AppSidebar from '@/layout/AppSidebar.vue'
import AppTabBar from '@/layout/AppTabBar.vue'
import NavHeaderBar from '@/layout/NavHeaderBar.vue'
import NavContextSelector from '@/layout/NavContextSelector.vue'
import ThemeConfigurator from '@/layout/ThemeConfigurator.vue'
import { onPageConfigChange, type FileChangeEvent } from '@/services/sse-events'
import { loadProjectUiSettings, saveProjectUiSettings } from '@/services/project/project-settings'
import { APPLICATION_CATALOG_PROJECT_ID, PLATFORM_PATH_PREFIX, buildApplicationPath, buildApplicationRootPath, parseApplicationPathScope, stripApplicationPath } from '@/platform-adapters/application-access/application-scope'
import { lowcodePlatformNavigation } from '@/platform-adapters/application-access/system-navigation'
import { getPublicPaths } from '@/registries/vue-page-registry'

const {
  AppPageUiHost,
  appPageUiService,
  createNavigationActionRegistry,
  getDynamicRouter,
  getNavTree,
  NAVIGATION_ACTION_REGISTRY_KEY,
  refreshRoutes,
  setColorSchemeStorageScope,
  useColorScheme,
  useNavigation,
  useTabPages,
  useTheme,
} = SparkAppRuntime

const { sparkProvide } = useSparkComponent({ type: 'app-shell' })

const route = useRoute()
const router = useRouter()
const pageService = buildPageService(router, { pageService: appPageUiService })
const isLoginPage = computed(() => route.path === '/login' || route.path === '/')
const isSystemPageIdentityHost = computed(() => route.meta['systemPageIdentityHost'] === true)
const isConfigPageRoute = computed(() => route.meta['type'] === 'config-page')
const publicPaths = getPublicPaths()
const currentUsername = computed(() => {
  const principal = readLowcodePrincipal()
  return principal?.displayName ?? principal?.username ?? '管理员'
})

function isPlatformWorkspacePath(path: string): boolean {
  return path === PLATFORM_PATH_PREFIX || path.startsWith(`${PLATFORM_PATH_PREFIX}/`)
}

function resolveActiveProjectId(): string {
  if (isPlatformWorkspacePath(route.path)) return 'platform'
  return parseApplicationPathScope(route.path)?.projectId ?? readLowcodePrincipal()?.applicationId ?? APPLICATION_CATALOG_PROJECT_ID
}

const activeProjectId = ref(resolveActiveProjectId())
const theme = useTheme()
const isDark = computed(() => theme?.isDark ?? false)
const toggleTheme = () => theme?.toggle()
const sidebarCollapsed = ref(false)
const headerFirst = ref(false)
const showFooter = ref(true)
const showConfigurator = ref(false)
const { tabs, mode, setMode } = useTabPages()
useColorScheme()
const activeSettingsScope = ref<string | null>(null)
let isApplyingProjectUiSettings = false
let _stopPageConfigChange: (() => void) | null = null
const runtime = computed(() => {
  const dynamic = getDynamicRouter()
  void dynamic?.systemPageRevision.value
  return contextGuard.value ? undefined : dynamic?.getPageRuntime(router.currentRoute.value)
})
const runtimeView = computed(() => runtime.value ? getDynamicRouter()?.getPageRuntimeView(router.currentRoute.value) : undefined)
const runtimeInstanceId = computed(() => runtime.value?.instanceId)
const systemPageInstance = computed(() => {
  const dynamic = getDynamicRouter()
  if (!dynamic) return undefined
  void dynamic.systemPageRevision.value
  return contextGuard.value ? undefined : dynamic.getSystemPageInstance(router.currentRoute.value)
})
const activeManagedView = computed(() => systemPageInstance.value?.view ?? runtimeView.value)
const activeManagedInstanceId = computed(() => systemPageInstance.value?.instanceId ?? runtimeInstanceId.value)
const runtimeNames = computed(() => tabs.value.flatMap(tab => tab.runtimeName ? [tab.runtimeName] : []))
const runtimeRenderer = ref<ComponentPublicInstance>()
const configurationRevision = ref(0)
const configIssue = ref<Readonly<{instanceId: string; outcome: 'unavailable' | 'conflict'}>>()
const configRefreshing = ref(false)
const configRefreshError = ref('')
const configIssueMessage = computed(() => {
  const issue = configIssue.value
  if (!issue || issue.instanceId !== runtimeInstanceId.value) return ''
  return issue.outcome === 'conflict' ? '同一发布编号返回了不同配置，请核对正式发布。' : '当前页面的发布入口已不可用。'
})
const configPending = computed(() => {
  void configurationRevision.value
  return runtime.value?.configPending === true
})
async function reloadCurrentConfiguration(): Promise<void> {
  const originalInstanceId = runtimeInstanceId.value
  configRefreshing.value = true
  configRefreshError.value = ''
  try {
    const reload: unknown = runtimeRenderer.value === undefined ? undefined : Reflect.get(runtimeRenderer.value, 'reload')
    if (typeof reload !== 'function') throw new Error('当前页面缺少配置刷新能力')
    await Reflect.apply(reload, runtimeRenderer.value, [])
    if (runtimeInstanceId.value === originalInstanceId) configIssue.value = undefined
  } catch (failure) { configRefreshError.value = failure instanceof Error ? failure.message : String(failure) }
  finally { configRefreshing.value = false; configurationRevision.value++ }
}

function toProjectSettingsScope(projectId: string | undefined): string | null {
  if (!projectId) return null
  return `project:${projectId}`
}

function resolveActiveSettingsScope(): string | null {
  if (isPlatformWorkspacePath(route.path)) return 'platform:platform'
  const scoped = parseApplicationPathScope(route.path)
  if (scoped !== null) return toProjectSettingsScope(scoped.projectId)
  const principal = readLowcodePrincipal()
  return toProjectSettingsScope(principal?.applicationId ?? APPLICATION_CATALOG_PROJECT_ID)
}

function normalizeSettingsScope(scopeKey: string | null): string | null {
  if (typeof scopeKey !== 'string') return null
  const trimmed = scopeKey.trim()
  return trimmed.length > 0 ? trimmed : null
}

function applyProjectSettingsScope(scopeKey: string | null, force = false): void {
  const normalizedScope = normalizeSettingsScope(scopeKey)
  if (!force && activeSettingsScope.value === normalizedScope) return

  activeSettingsScope.value = normalizedScope
  theme?.setStorageScope(normalizedScope)
  setColorSchemeStorageScope(normalizedScope)

  const settings = loadProjectUiSettings(normalizedScope)
  isApplyingProjectUiSettings = true
  try {
    headerFirst.value = settings.headerFirst
    sidebarCollapsed.value = settings.sidebarCollapsed
    showFooter.value = settings.showFooter
    setMode(settings.pageMode)
  } finally {
    isApplyingProjectUiSettings = false
  }
}

function persistCurrentProjectUiSettings(): void {
  if (isApplyingProjectUiSettings) return
  saveProjectUiSettings(activeSettingsScope.value, {
    headerFirst: headerFirst.value,
    sidebarCollapsed: sidebarCollapsed.value,
    showFooter: showFooter.value,
    pageMode: mode.value,
  })
}

watch([headerFirst, sidebarCollapsed, showFooter, mode], persistCurrentProjectUiSettings, { flush: 'sync' })

type AppContextGuardState = {
  title: string
  message: string
  primaryActionLabel: string
  expectedPath?: string}

const contextGuard = computed<AppContextGuardState | null>(() => {
  if (isLoginPage.value) return null

  const currentPath = route.path
  const scoped = parseApplicationPathScope(currentPath)
  const authenticated = hasLowcodeSession()
  const principal = readLowcodePrincipal()

  if (scoped === null) {
    if (publicPaths.has(currentPath)) return null
    if (isPlatformWorkspacePath(currentPath) && authenticated && principal?.applicationId === null) return null
    const projectId = principal?.applicationId ?? APPLICATION_CATALOG_PROJECT_ID
    const expectedPath = principal
      ? buildApplicationPath({ projectId }, currentPath)
      : undefined
    return {
      title: '当前页面缺少应用路径',
      message: '这个业务页需要在 /apps/{projectId}/... 作用域下运行。外部浏览器有数据而内嵌浏览器没数据，通常是当前浏览器上下文未进入正确应用路径或未完成登录。',
      primaryActionLabel: principal ? '进入当前应用首页' : '前往登录页',
      ...(expectedPath !== undefined ? { expectedPath } : {}),
    }
  }

  if (!authenticated || !principal) {
    return {
      title: '当前浏览器上下文未登录',
      message: '该页面依赖当前浏览器中的 lowcode 会话。内嵌浏览器与外部浏览器不共享登录态，所以这里需要单独登录。',
      primaryActionLabel: '前往登录页',
      expectedPath: '/login',
    }
  }

  const applicationId = principal.applicationId ?? APPLICATION_CATALOG_PROJECT_ID
  if (scoped.projectId !== applicationId) {
    const restPath = stripApplicationPath(currentPath)
    const expectedPath = restPath
      ? buildApplicationPath({ projectId: applicationId }, restPath)
      : buildApplicationRootPath({ projectId: applicationId })
    return {
      title: 'URL 作用域与本地上下文不一致',
      message: '当前 URL 应用与 lowcode 会话上下文不一致。继续渲染会导致场景身份错位。',
      primaryActionLabel: '切回当前应用',
      expectedPath,
    }
  }

  return null
})

async function handleContextGuardPrimary(): Promise<void> {
  if (contextGuard.value?.primaryActionLabel === '前往登录页') {
    await router.replace('/login')
    return
  }
  jumpToExpectedContext()
}

function jumpToExpectedContext(): void {
  const expectedPath = contextGuard.value?.expectedPath
  if (!expectedPath) return
  void router.replace(expectedPath)
}

const navigationActionRegistry = createNavigationActionRegistry()
provide(NAVIGATION_ACTION_REGISTRY_KEY, navigationActionRegistry)

function emitNavigationAction(command: string): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('spark:navigation-action', { detail: { command } }))
}

async function toggleFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return
  if (document.fullscreenElement) {
    await document.exitFullscreen()
    return
  }
  await document.documentElement.requestFullscreen()
}

navigationActionRegistry.register('profile', () => {
  emitNavigationAction('profile')
})
navigationActionRegistry.register('settings', () => {
  showConfigurator.value = true
})
navigationActionRegistry.register('home', async () => {
  const principal = readLowcodePrincipal()
  try {
    if (principal) {
      await router.push(buildApplicationPath({ projectId: APPLICATION_CATALOG_PROJECT_ID }, '/app-list'))
    } else {
      await router.push('/')
    }
  } catch (error: unknown) {
    pageService.showMessage(error instanceof Error ? error.message : String(error), 'error')
  }
})
navigationActionRegistry.register('platform', async () => {
  try {
    const homePath = lowcodePlatformNavigation().homePath
    if (homePath === undefined) throw new Error('平台工作台没有登记页面')
    await router.push(`${PLATFORM_PATH_PREFIX}${homePath}`)
  } catch (error: unknown) {
    pageService.showMessage(error instanceof Error ? error.message : String(error), 'error')
  }
})
navigationActionRegistry.register('logout', () => {
  getDynamicRouter()?.resetSystemPageInstances()
  resetAppProjectWorkspace()
  void lowcodeApi.platform.logout().catch((error: unknown) => {
    if (lowcodeApi.session.get() === null) {
      pageService.showMessage(error instanceof Error ? error.message : String(error), 'error')
    }
  }).finally(() => {
    if (lowcodeApi.session.get() === null) {
      window.location.replace(router.resolve('/').href)
    }
  })
})
navigationActionRegistry.register('search', () => {
  emitNavigationAction('search')
})
navigationActionRegistry.register('fullscreen', () => {
  void toggleFullscreen()
})
navigationActionRegistry.register('notifications', () => {
  emitNavigationAction('notifications')
})
navigationActionRegistry.register('theme-toggle', () => {
  toggleTheme()
})

/* ── 导航模型（预认证时使用 preAuthNavTree，登录后使用远程导航树） ── */
const _navRoot = reactive<RuntimeNavigation>({ title: '', childPlacement: 'header', items: [] })
const headerTitle = computed(() => {
  if (activeProjectId.value === 'platform') return 'SPARK 平台管理'
  if (activeProjectId.value === APPLICATION_CATALOG_PROJECT_ID) return 'SPARK 应用工场'
  const name = _navRoot.projectId === activeProjectId.value ? _navRoot.title.trim() : ''
  return name.length > 0 ? `SPARK · ${name}` : 'SPARK'
})
const nav = useNavigation(_navRoot, {
  onCrossAppNavigate: handleCrossAppNavigate,
  getHeaders: lowcodeRequestHeaders,
  actionRegistry: navigationActionRegistry,
})
sparkProvide(PAGE_RUNTIME_SERVICES, { pageService: appPageUiService })
sparkProvide(PAGE_SERVICE, pageService)
const pageModuleContext = computed<ContextSnapshot | null>(() => {
  const state = nav.moduleContext.value
  if (!state) return null
  return {
    selected: state.selected,
    items: state.items,
    nodeId: state.nodeId,
  }
})
type ModuleContextChangeHandler = {
  (next: ContextSnapshot | null, prev: ContextSnapshot | null): void}
const moduleContextListeners = new Set<ModuleContextChangeHandler>()

function cloneModuleContext(value: ContextSnapshot | null | undefined): ContextSnapshot | null {
  if (!value) return null
  const safeItems = Array.isArray(value.items) ? value.items : []
  return {
    nodeId: value.nodeId,
    selected: value.selected,
    items: safeItems.map(item => ({ id: item.id, title: item.title })),
  }
}

function moduleContextSignature(value: ContextSnapshot | null | undefined): string {
  if (!value) return ''
  const safeItems = Array.isArray(value.items) ? value.items : []
  return JSON.stringify({
    nodeId: value.nodeId,
    selected: value.selected,
    items: safeItems.map(item => ({ id: item.id, title: item.title })),
  })
}

function emitModuleContextChange(
  next: ContextSnapshot | null | undefined,
  prev: ContextSnapshot | null | undefined,
): void {
  const nextSnapshot = cloneModuleContext(next)
  const prevSnapshot = cloneModuleContext(prev)
  for (const handler of moduleContextListeners) {
    try {
      handler(nextSnapshot, prevSnapshot)
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.error('[App] 模块上下文变化订阅回调执行失败', error)
      }
    }
  }
}

async function handlePageConfigChange(event: FileChangeEvent): Promise<void> {
  const subscription = _stopPageConfigChange
  const current = router.currentRoute.value
  if (!subscription || current.meta['type'] !== 'config-page' || contextGuard.value) return
  try {
    const instanceId = runtimeInstanceId.value
    if (!instanceId) return
    const result = await getDynamicRouter()?.checkPublishedPageConfiguration(current, event.pageId)
    if (!result || subscription !== _stopPageConfigChange || router.currentRoute.value !== current
      || runtimeInstanceId.value !== instanceId) return
    configIssue.value = result === 'unavailable' || result === 'conflict' ? {instanceId, outcome: result} : undefined
    configurationRevision.value++
  } catch { /* 待核提示可以在路由切换中失效，正式页面继续按原入口处理。 */ }
}

const moduleContextCapability: ModuleContextCapability = {
  getCurrent() {
    return cloneModuleContext(pageModuleContext.value)
  },
  subscribe(handler) {
    moduleContextListeners.add(handler)
    return () => {
      moduleContextListeners.delete(handler)
    }
  },
}
sparkProvide(MODULE_CONTEXT, moduleContextCapability)

let _prevModuleContext = pageModuleContext.value
watch(
  () => moduleContextSignature(pageModuleContext.value),
  () => {
    const next = pageModuleContext.value
    const prev = _prevModuleContext
    _prevModuleContext = next
    emitModuleContextChange(next, prev)
  },
)

watch(
  () => route.path,
  () => {
    activeProjectId.value = resolveActiveProjectId()
    applyProjectSettingsScope(resolveActiveSettingsScope())
    syncAppNavProjectionFromRouter()
  },
  { immediate: true },
)

watch(() => getDynamicRouter()?.systemPageRevision.value, syncAppNavProjectionFromRouter)

let unregisterShellNavListener: (() => void) | null = null

/** 将导航树数据写入 _navRoot 响应对象（驱动 useNavigation UI） */
function applyNavTree(navData: RuntimeNavigation | null): void {
  const safeItems = Array.isArray(navData?.items) ? navData.items : []
  _navRoot.items = safeItems
  if (navData) {
    _navRoot.childPlacement = navData.childPlacement
    _navRoot.title = navData.title
    if (navData.projectId !== undefined) _navRoot.projectId = navData.projectId
    else delete _navRoot.projectId
    return
  }
  _navRoot.title = ''
  delete _navRoot.projectId
  if (import.meta.env.DEV) console.warn('[Nav] ⚠️ 导航树为空')
}

function syncAppNavProjectionFromRouter(): void {
  applyNavTree(getNavTree())
}

async function reloadNavigation(): Promise<void> {
  await reloadAndSyncNavigation()
}

function reloadNavigationFromEvent(): void {
  void reloadNavigation().catch((error: unknown) => pageService.showMessage(error instanceof Error ? error.message : String(error), 'error'))
}

function syncPageConfigSubscription(): void {
  if (!hasLowcodeSession() || isLoginPage.value) {
    _stopPageConfigChange?.()
    _stopPageConfigChange = null
    return
  }
  if (_stopPageConfigChange === null) {
    _stopPageConfigChange = onPageConfigChange(handlePageConfigChange)
  }
}

onMounted(() => {
  window.addEventListener('beforeunload', protectPageChanges)
  // APP 公共 SSE 在壳层接入 lowcode 页面配置事件。
  syncPageConfigSubscription()
  unregisterShellNavListener = registerShellNavRootListener(applyNavTree)

  // start.ts 已在 mount 前调用 registerRoutes() 注册路由 + 加载导航树
  // 此处同步读取已加载的导航树并写入 _navRoot + editor.project，不发起重复 HTTP 请求
  if (hasLowcodeSession()) {
    syncCommittedNavigationFromRouter()
  } else {
    syncAppNavProjectionFromRouter()
  }

  // 暴露开发工具到 window.__sparkDev（刷新路由使用）
  Object.defineProperty(window, '__sparkDev', {
    value: { reloadNavigation, refreshRoutes, router },
    configurable: true,
    writable: true,
  })

  // 允许任意组件通过自定义事件触发导航重新加载
  window.addEventListener('spark:reloadNavigation', reloadNavigationFromEvent)
})

onUnmounted(() => {
  window.removeEventListener('beforeunload', protectPageChanges)
  window.removeEventListener('spark:reloadNavigation', reloadNavigationFromEvent)
  unregisterShellNavListener?.()
  unregisterShellNavListener = null
  moduleContextListeners.clear()
  _stopPageConfigChange?.()
  _stopPageConfigChange = null
})

// ── 登录后自动同步导航 UI ──
watch(isLoginPage, (isLogin, wasLogin) => {
  syncPageConfigSubscription()
  if (wasLogin && !isLogin && hasLowcodeSession()) {
    // LoginView 已在跳转前 reloadAndSyncNavigation
    syncCommittedNavigationFromRouter()
  }
})

/* ── Header / 用户菜单命令 ── */
function handleUserCommand(command: string) {
  void navigationActionRegistry.execute(command, { source: 'app-shell' }).then((handled) => {
    if (handled) return

    // 跨应用导航：@app:projectId/path — 切换项目后跳转
    if (command.startsWith('@app:')) {
      void handleCrossAppNavigate(command)
      return
    }

    // 用户菜单导航项：通过 command(=item.path??redirect??id) 找到节点 → nav.navigateTo
    const userMenuItem = nav.regionItems.value.userMenu.find(
      item => (item.path ?? item.redirect ?? item.id) === command
    )
    if (userMenuItem) {
      nav.navigateTo(userMenuItem)
      return
    }

    if (command.startsWith('/')) {
      // 兜底：path 带 '/' 但不在 userMenuItems 中（理论外路径）
      nav.navigateToPath(command)
      return
    }

    if (import.meta.env.DEV) {
      console.error(`[handleUserCommand] 未处理的用户菜单命令: "${command}"`)
    }
  })
}

/**
 * 跨应用导航核心：切换项目后导航到目标路径。
 * 接受两种调用方式：
 * 1. navigateByPath 回调：(projectId, path) 两参数
 * 2. handleUserCommand：(fullPath) 即 "@app:projectId/path" 格式
 */
async function handleCrossAppNavigate(projectIdOrFullPath: string, pathArg?: string) {
  let targetProjectId: string
  let targetPath: string

  if (pathArg !== undefined) {
    // 两参数模式（来自 useNavigation 回调）
    targetProjectId = projectIdOrFullPath
    targetPath = pathArg
  } else {
    // 单参数模式（来自 handleUserCommand，完整 @app: 字符串）
    const match = /^@app:([^/]+)(\/.*)?$/.exec(projectIdOrFullPath)
    if (!match?.[1]) return
    targetProjectId = match[1]
    targetPath = match[2] ?? '/'
  }

  const principal = readLowcodePrincipal()
  if (!principal) return

  try {
    await router.push(buildApplicationPath({ projectId: targetProjectId }, targetPath))
  } catch (error: unknown) {
    pageService.showMessage(error instanceof Error ? error.message : String(error), 'error')
  }
}

</script>

<style scoped>
/* 页面切换动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.app-context-guard {
  margin: 24px;
  padding: 28px 30px;
  border: 1px solid #f0d3aa;
  border-radius: 18px;
  background: linear-gradient(180deg, #fffaf2 0%, #fff4e6 100%);
  box-shadow: 0 14px 36px rgba(88, 56, 16, 0.08);
}

.app-context-guard__badge {
  display: inline-flex;
  align-items: center;
  margin-bottom: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(182, 116, 23, 0.12);
  color: #8f5410;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.app-context-guard h2 {
  margin: 0 0 10px;
  color: #5d3608;
  font-size: 26px;
}

.app-context-guard p {
  margin: 0;
  max-width: 88ch;
  color: #7a5522;
  line-height: 1.7;
}

.app-context-guard__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 16px;
  color: #8f6a38;
  font-size: 13px;
}

.app-context-guard__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 20px;
}

.app-context-guard__primary.el-button,
.app-context-guard__secondary.el-button {
  min-height: 38px;
  margin: 0;
  padding: 0 16px;
  border-radius: 12px;
  transition: all 0.18s ease;
}

.app-context-guard__primary.el-button {
  border: 1px solid #bc7a1e;
  background: #bc7a1e;
  color: #fff;
}

.app-context-guard__primary.el-button:hover {
  background: #a66b1a;
  border-color: #a66b1a;
  color: #fff;
}

.app-context-guard__secondary.el-button {
  border: 1px solid #d5b489;
  background: #fff;
  color: #8a5617;
}

.app-context-guard__secondary.el-button:hover {
  background: #fff7eb;
  border-color: #bc7a1e;
}

</style>
