import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, inject, nextTick, onUnmounted, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, useRoute, useRouter } from 'vue-router'
import type { RuntimeNavigation } from '@spark-appworks/spark-app'
import { appPageUiState, closeAppDialog, useNav, useSystemPageDirtySource } from '@spark-appworks/spark-app'
import { PAGE_SERVICE, useSparkComponent, type PageServiceCapability } from '@spark-appworks/spark-component'
import { createDynamicRouter } from '../../../../packages/spark-app/src/router/dynamic'
import { SystemPageIdentityResolver } from '../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-resolver'
import { setDynamicRouter } from '../../../../packages/spark-app/src/navigation/nav-access'
import { NAVIGATION_ACTION_REGISTRY_KEY, type NavigationActionRegistry } from '../../../../packages/spark-app/src/navigation/action-registry'
import { activateLowcodeApplication } from '@/platform-adapters/application-access/lowcode-application-entry'
import { ProjectNavigationGuard } from '@/services/project/navigation/project-navigation-guard'
import App from '../../../../src/App.vue'

const ThemeConfiguratorModeProbe = defineComponent({
  emits: ['update:mode'],
  setup(_, { emit }) {
    return () => h('div', [
      h('button', { 'data-mode-switch': true, onClick: () => emit('update:mode', 'single') }, 'single'),
    ])
  },
})
const ThemeConfiguratorBothModesProbe = defineComponent({
  emits: ['update:mode'],
  setup(_, { emit }) {
    return () => h('div', [
      h('button', { 'data-mode-switch': 'single', onClick: () => emit('update:mode', 'single') }, 'single'),
      h('button', { 'data-mode-switch': 'multi', onClick: () => emit('update:mode', 'multi') }, 'multi'),
    ])
  },
})
const mountedWrappers: Array<{ exists: () => boolean; unmount: () => void }> = []
const devSystemLifecycle = { mounted: 0, unmounted: 0 }
const principal = vi.hoisted((): {enterpriseName: string; applicationId: string | null; username: string} => ({ enterpriseName: 'acme', applicationId: 'project', username: 'tester' }))

function deferred<T>(): Readonly<{
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}> {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function mountApp(options: Parameters<typeof mount>[1]) {
  const wrapper = mount(App, options)
  mountedWrappers.push(wrapper)
  return wrapper
}

afterEach(() => {
  for (const wrapper of mountedWrappers.splice(0)) {
    if (wrapper.exists()) wrapper.unmount()
  }
  vi.restoreAllMocks()
  vi.mocked(activateLowcodeApplication).mockReset()
  principal.applicationId = 'project'
})

vi.mock('@/platform-adapters/lowcode-http', () => ({
  hasLowcodeSession: () => true,
  lowcodeApi: { session: {get: () => ({enterprise: {id: 'ENT-1'}})}, platform: { logout: vi.fn(() => new Promise<void>(() => undefined)),
    cancelPendingApplicationSelection: vi.fn(), captureAuthenticationScope: () => () => true } },
  lowcodeRequestHeaders: () => ({}),
  readLowcodePrincipal: () => principal,
}))
vi.mock('@/platform-adapters/application-access/lowcode-application-entry', () => ({
  activateLowcodeApplication: vi.fn(),
  enterLowcodeApplicationCatalog: vi.fn(),
}))
vi.mock('@/platform-adapters/project/project-shell', () => ({
  registerShellNavRootListener: () => () => undefined, reloadAndSyncNavigation: vi.fn(),
  syncCommittedNavigationFromRouter: vi.fn(), resetAppProjectWorkspace: vi.fn(),
}))
vi.mock('@/services/sse-events', () => ({ onPageConfigChange: () => () => undefined }))
vi.mock('@/registries/vue-page-registry', () => ({ getPublicPaths: () => new Set(['/login', '/']) }))

let mountedNavigationActions: NavigationActionRegistry | null = null
let nativeUnmounts = 0

const AppLayoutProbe = defineComponent({
  setup(_, { slots }) {
    return () => h('main', Object.values(slots).flatMap(slot => slot?.() ?? []))
  },
})

const AppHeaderProbe = defineComponent({
  setup(_, { slots }) {
    mountedNavigationActions = inject(NAVIGATION_ACTION_REGISTRY_KEY, null)
    return () => h('header', slots['nav']?.())
  },
})

const NavigationProjectionProbe = defineComponent({
  props: {items: Array},
  setup(props) {
    return () => h('nav', {'data-navigation-projection': true}, props.items?.map(item =>
      typeof item === 'object' && item !== null && 'id' in item ? String(item.id) : '').join(' '))
  },
})

const page = defineComponent({
  name: 'NativeFixture',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const count = ref(0)
    onUnmounted(() => { nativeUnmounts++ })
    const queryValues = route.query['a']
    return () => h('button', {
      'data-node': route.meta['nodeId'], 'data-full-path': route.fullPath,
      'data-router': typeof router.push, 'data-query-values': Array.isArray(queryValues) ? queryValues.join(',') : String(queryValues),
      'data-query-frozen': Object.isFrozen(route.query),
      'data-query-array-frozen': Object.isFrozen(queryValues),
      'data-matched-frozen': Object.isFrozen(route.matched),
      'data-record-frozen': Object.isFrozen(route.matched[0]),
      onClick: () => count.value++,
    }, `${String(route.meta['nodeId'])}:${count.value}`)
  },
})

async function setupIdentity(component = page) {
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  let failNavigationLoad = false
  let navigation = {
    id: 'root', title: 'Root', childPlacement: 'header' as const, projectId: 'project',
    items: [
        { id: 'system-node', title: 'Dashboard', path: '/dashboard' },
      { id: 'system-node-two', title: 'Dashboard Two', itemKind: 'system-page' as const, path: '/dashboard' },
    ],
  }
  const dynamic = createDynamicRouter({
    router,
    pageComponent: page,
    applicationPathPrefix: '/apps/:projectId',
    loadNavigation: async () => { if (failNavigationLoad) throw new Error('navigation load failed'); return navigation },
    componentMap: { '/dashboard': component },
  })
  await dynamic.registerRoutes()
  return { router, dynamic, setNavigation: (next: typeof navigation) => { navigation = next },
    setFailNavigationLoad: (next: boolean) => { failNavigationLoad = next } }
}

describe('system page identity pool', () => {
  it('mounts just one native page per project after switching and keeps ordinary tab state', async () => {
    const liveProjects: string[] = []
    const native = defineComponent({
      name: 'ProjectSwitchNativeProbe',
      setup() {
        const projectId = String(useRoute().params['projectId'])
        liveProjects.push(projectId)
        onUnmounted(() => { liveProjects.splice(liveProjects.indexOf(projectId), 1) })
        return () => h('span', { 'data-native-project': true }, projectId)
      },
    })
    const ordinaryTab = defineComponent({
      name: 'OrdinaryTabProbe',
      setup() {
        const count = ref(0)
        return () => h('button', { 'data-ordinary-tab': true, onClick: () => { count.value++ } }, count.value)
      },
    })
    const { router, dynamic, setNavigation } = await setupIdentity(native)
    setDynamicRouter(dynamic)
    router.addRoute({ path: '/apps/:projectId/ordinary', component: ordinaryTab })
    await router.push('/apps/project/dashboard?__sparkNavigationId=system-node')
    const wrapper = mountApp({ global: {
      plugins: [router],
      stubs: {
        AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
        AppSidebar: true, AppTabBar: true, NavHeaderBar: true, NavContextSelector: true,
        ThemeConfigurator: ThemeConfiguratorBothModesProbe, AppPageUiHost: true,
      },
    } })
    await flushPromises()
    await wrapper.get('[data-mode-switch="multi"]').trigger('click')
    expect(liveProjects).toEqual(['project'])

    for (const projectId of ['other', 'project']) {
      dynamic.resetSystemPageInstances()
      await flushPromises()
      expect(wrapper.get('.system-page-identity-switching').text()).toContain('正在切换应用')
      expect(liveProjects).toEqual([])
      setNavigation({ id: 'root', title: 'Root', childPlacement: 'header', projectId,
        items: [{ id: 'system-node', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' }] })
      await dynamic.refreshRoutes({ projectId, assertCurrent: () => undefined })
      principal.applicationId = projectId
      await router.push(`/apps/${projectId}/dashboard?__sparkNavigationId=system-node`)
      await flushPromises()
      expect(wrapper.get('[data-native-project]').text()).toBe(projectId)
      expect(liveProjects).toEqual([projectId])
    }

    await router.push('/apps/project/ordinary?tab=first')
    await flushPromises()
    await wrapper.get('[data-ordinary-tab]').trigger('click')
    await router.push('/apps/project/ordinary?tab=second')
    await flushPromises()
    expect(wrapper.get('[data-ordinary-tab]').text()).toBe('0')
    await router.push('/apps/project/ordinary?tab=first')
    await flushPromises()
    expect(wrapper.get('[data-ordinary-tab]').text()).toBe('1')
  })

  it('provides the real shell page service to native system pages', async () => {
    const services: PageServiceCapability[] = []
    const consumer = defineComponent({
      name: 'NativePageServiceProbe',
      setup() {
        const { sparkConsume } = useSparkComponent({ type: 'native-page-service-probe' })
        const service = sparkConsume(PAGE_SERVICE)
        if (service) services.push(service)
        return () => h('span', { 'data-page-service': service ? 'ready' : 'missing' })
      },
    })
    const { router, dynamic } = await setupIdentity(consumer)
    setDynamicRouter(dynamic)
    await router.push('/apps/project/dashboard?__sparkNavigationId=system-node')
    const wrapper = mountApp({ global: {
      plugins: [router],
      stubs: {
        AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
        AppSidebar: true, NavHeaderBar: true, NavContextSelector: true, ThemeConfigurator: true, AppPageUiHost: true,
      },
    } })
    await flushPromises()
    expect(wrapper.get('[data-page-service]').attributes('data-page-service')).toBe('ready')
    const service = services[0]
    if (!service) throw new Error('native page service missing')
    const dialog = service.showDialog({ title: '宿主对话框', content: '测试' })
    try {
      expect(appPageUiState.dialog.visible).toBe(true)
      expect(appPageUiState.dialog.title).toBe('宿主对话框')
    } finally { closeAppDialog() }
    await expect(dialog).resolves.toBe('close')
  })

  it.each([
    ['single', 'dirty'], ['single', 'unknown'], ['multi', 'dirty'], ['multi', 'unknown'],
  ] as const)(
    'preserves a %s-mode DevSystem with a %s owner and applies that mode\'s navigation guard', async (mode, ownerState) => {
      devSystemLifecycle.mounted = 0
      devSystemLifecycle.unmounted = 0
      const ownerFlags = ref({ dirty: ownerState === 'dirty', unknown: ownerState === 'unknown' })
      const devSystemPage = defineComponent({
        name: 'DevSystem',
        setup() {
          const count = ref(0)
          devSystemLifecycle.mounted += 1
          useSystemPageDirtySource({ get isDirty() { return ownerFlags.value.dirty || ownerFlags.value.unknown } })
          onUnmounted(() => { devSystemLifecycle.unmounted += 1 })
          return () => h('button', { 'data-dev-state': true, onClick: () => { count.value += 1 } }, `DevSystem:${count.value}`)
        },
      })
      const router = createRouter({ history: createMemoryHistory(), routes: [] })
      const dynamic = createDynamicRouter({
        router,
        pageComponent: page,
        applicationPathPrefix: '/apps/:projectId',
        loadNavigation: async () => ({ id: 'root', title: 'Root', childPlacement: 'header', projectId: 'project', items: [
          { id: 'dev-system', title: 'Developer Workbench', path: '/dev' },
          { id: 'reports', title: 'Reports', path: '/reports' },
        ] }),
        componentMap: { '/dev': devSystemPage, '/reports': page },
      })
      await dynamic.registerRoutes()
      setDynamicRouter(dynamic)
      const devPath = '/apps/project/dev?__sparkNavigationId=dev-system'
      await router.push(devPath)
      const originalInstance = dynamic.getSystemPageInstance(router.currentRoute.value)
      if (!originalInstance) throw new Error('DevSystem system-page instance missing')
      const wrapper = mountApp({ global: {
        plugins: [router],
        stubs: {
          AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
          AppSidebar: true, NavHeaderBar: true, NavContextSelector: true, AppPageUiHost: true,
          ThemeConfigurator: ThemeConfiguratorBothModesProbe,
        },
      } })
      await flushPromises()
      await wrapper.get(`[data-mode-switch="${mode}"]`).trigger('click')
      await flushPromises()
      await wrapper.get('[data-dev-state]').trigger('click')
      expect(wrapper.get('[data-dev-state]').text()).toBe('DevSystem:1')
      expect(originalInstance.isDirty).toBe(true)
      if (ownerState === 'dirty') ownerFlags.value = { dirty: false, unknown: true }

      if (mode === 'single') {
        await expect(router.push('/apps/project/reports?__sparkNavigationId=reports')).rejects.toThrow(/系统页面有未保存修改/)
        expect(router.currentRoute.value.fullPath).toBe(devPath)
      } else {
        await router.push('/apps/project/reports?__sparkNavigationId=reports')
        await flushPromises()
        expect(wrapper.text()).toContain('Reports')
        expect(dynamic.getSystemPageInstanceById(originalInstance.instanceId)?.instanceId).toBe(originalInstance.instanceId)
        expect(() => dynamic.closeSystemPageInstance(originalInstance.instanceId)).toThrow(/系统页面有未保存修改/)
        await router.push(devPath)
        await flushPromises()
      }
      expect(wrapper.get('[data-dev-state]').text()).toBe('DevSystem:1')
      expect(devSystemLifecycle.mounted).toBe(1)
      expect(devSystemLifecycle.unmounted).toBe(0)
      expect(dynamic.getSystemPageInstanceById(originalInstance.instanceId)?.instanceId).toBe(originalInstance.instanceId)
      ownerFlags.value = { dirty: false, unknown: false }
      expect(() => dynamic.closeSystemPageInstance(originalInstance.instanceId)).not.toThrow()
      expect(dynamic.getSystemPageInstanceById(originalInstance.instanceId)).toBeUndefined()
    },
  )

  it.each(['old-success', 'old-failure'] as const)(
    'does not let a pre-reset %s navigation refresh unlock native owner registration', async (outcome) => {
      const router = createRouter({ history: createMemoryHistory(), routes: [] })
      const oldLoad = deferred<RuntimeNavigation>()
      const pageNavigation: RuntimeNavigation = {
        id: 'root', title: 'Root', childPlacement: 'header', projectId: 'project',
        items: [{ id: 'system-node', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' }],
      }
      const preAuthNavigation: RuntimeNavigation = { ...pageNavigation, projectId: 'public' }
      let loadCount = 0
      const dynamic = createDynamicRouter({
        router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
        preAuthNavTree: preAuthNavigation,
        loadNavigation: () => {
          loadCount += 1
          if (loadCount === 2) return oldLoad.promise
          return Promise.resolve(pageNavigation)
        },
        componentMap: { '/dashboard': page },
      })
      await dynamic.registerRoutes()
      await router.push('/apps/project/dashboard?__sparkNavigationId=system-node')
      expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()

      const oldRefresh = dynamic.refreshRoutes()
      await vi.waitFor(() => expect(loadCount).toBe(2))
      dynamic.resetSystemPageInstances()
      if (outcome === 'old-success') oldLoad.resolve(pageNavigation)
      else oldLoad.reject(new Error('old navigation failed'))
      if (outcome === 'old-success') await expect(oldRefresh).resolves.toBeDefined()
      else await expect(oldRefresh).rejects.toThrow('old navigation failed')

      if (outcome === 'old-failure') {
        expect(router.resolve('/dashboard?__sparkNavigationId=system-node').matched).toHaveLength(0)
      }
      await router.push('/apps/project/dashboard?after-reset=1&__sparkNavigationId=system-node')
      expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
      if (outcome === 'old-success') {
        expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
      }

      await dynamic.refreshRoutes()
      await router.push('/apps/project/dashboard?after-recovery=1&__sparkNavigationId=system-node')
      expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
      expect(loadCount).toBe(3)
    },
  )

  it('reuses selected owners for query key reordering and snapshots their route', async () => {
    const { router, dynamic } = await setupIdentity()
    await router.push('/apps/project/dashboard?a=1&a=2&b=&__sparkNavigationId=system-node#x')
    const firstRoute = router.currentRoute.value
    const first = dynamic.getSystemPageInstance(firstRoute)
    expect(first).toBeDefined()
    if (!first) throw new Error('selected owner instance missing')
    expect(SystemPageIdentityResolver.forRouter(router).resolveComponent(firstRoute)).toBe(first?.view)
    const snapshotView = mount(first.view, { global: { plugins: [router] } })
    expect(snapshotView.get('button').attributes('data-full-path')).toBe(firstRoute.fullPath)
    expect(snapshotView.get('button').attributes('data-query-frozen')).toBe('true')
    expect(snapshotView.get('button').attributes('data-query-array-frozen')).toBe('true')
    expect(snapshotView.get('button').attributes('data-matched-frozen')).toBe('false')
    expect(snapshotView.get('button').attributes('data-record-frozen')).toBe('false')
    const originalArray = firstRoute.query['a']
    if (!Array.isArray(originalArray)) throw new Error('expected repeated query values')
    expect(Object.isFrozen(originalArray)).toBe(false)
    originalArray.push('three')
    expect(snapshotView.get('button').attributes('data-query-values')).toBe('1,2')
    snapshotView.unmount()
    await router.push('/apps/project/dashboard?b=&a=1&a=2&__sparkNavigationId=system-node#x')
    const reordered = dynamic.getSystemPageInstance(router.currentRoute.value)
    expect(reordered?.instanceId).toBe(first?.instanceId)
    expect(Object.keys(reordered ?? {}).sort()).toEqual(['componentName', 'instanceId', 'isDirty', 'view'])
    expect(first?.view).toBeDefined()
  })

  it('separates query arrays, null, empty values, hashes, and scope identities', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({
      router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => ({ id: 'root', title: 'Root', childPlacement: 'header', projectId: 'project',
        items: [{ id: 'system-node', title: 'Dashboard', path: '/dashboard' }] }),
      loadPlatformNavigation: async () => ({ id: 'platform', title: 'Platform', childPlacement: 'header',
        items: [{ id: 'system-node', title: 'Dashboard', path: '/dashboard' }] }),
      isPlatformNavigationEnabled: () => true,
      componentMap: { '/dashboard': page },
    })
    await dynamic.registerRoutes()
    const read = async (path: string) => {
      await router.push(path)
      return dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
    }
    const base = await read('/apps/project/dashboard?values=one&values=two&empty=&blank&__sparkNavigationId=system-node#section')
    expect(await read('/apps/project/dashboard?blank&values=one&values=two&empty=&__sparkNavigationId=system-node#section')).toBe(base)
    expect(await read('/apps/project/dashboard?values=two&values=one&empty=&blank&__sparkNavigationId=system-node#section')).not.toBe(base)
    expect(await read('/apps/project/dashboard?values=one&values=two&empty=&blank&__sparkNavigationId=system-node#other')).not.toBe(base)
    expect(await read('/apps/project/dashboard?values=one&values=two&empty&blank&__sparkNavigationId=system-node#section')).not.toBe(base)
    expect(await read('/apps/other/project/dashboard?values=one&values=two&empty=&blank&__sparkNavigationId=system-node#section')).not.toBe(base)
    expect(await read('/platform/dashboard?values=one&values=two&empty=&blank&__sparkNavigationId=system-node#section')).not.toBe(base)
  })

  it('retires an open platform tab independently and needs a fresh registration before re-entry', async () => {
    principal.applicationId = null
    const enabled = ref(true)
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const dynamic = createDynamicRouter({
      router, pageComponent: page, componentMap: {'/dashboard': page}, applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => ({id: 'app', title: '应用', childPlacement: 'header', projectId: 'project', items: []}),
      loadPlatformNavigation: async () => ({id: 'platform', title: '平台', childPlacement: 'header',
        items: [{id: 'platform-node', title: '平台工作台', path: '/dashboard'}]}),
      isPlatformNavigationEnabled: () => enabled.value,
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    await router.push('/platform/dashboard')
    const wrapper = mountApp({global: {plugins: [router], stubs: {AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe,
      AppBreadcrumb: true, AppFooter: true, AppSidebar: true, NavHeaderBar: true,
      NavContextSelector: true, ThemeConfigurator: true, AppPageUiHost: true}}})
    try {
      await flushPromises()
      const original = dynamic.getSystemPageInstance(router.currentRoute.value)
      if (!original) throw Error('缺少平台实例')
      expect(wrapper.get('[data-node=platform-node]').text()).toBe('platform-node:0')
      const hasTab = () => wrapper.findAll('.app-tab-bar__tab').some(tab => tab.text().includes('平台工作台'))
      expect(hasTab()).toBe(true)
      enabled.value = false
      await flushPromises()
      expect(hasTab()).toBe(false)
      expect(wrapper.find('[data-node=platform-node]').exists()).toBe(false)
      enabled.value = true
      expect(dynamic.getSystemPageInstanceById(original.instanceId)).toBeUndefined()
      await dynamic.refreshRoutes()
      await router.push('/platform/dashboard?again=1')
      await flushPromises()
      expect(wrapper.get('[data-node=platform-node]').text()).toBe('platform-node:0')
      expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).not.toBe(original.instanceId)
    } finally {
      wrapper.unmount()
    }
  })

  it('keeps native state in the real App KeepAlive and releases a closed instance once', async () => {
    nativeUnmounts = 0
    const { router, dynamic } = await setupIdentity()
    setDynamicRouter(dynamic)
    await router.push('/apps/project/dashboard?view=one&__sparkNavigationId=system-node')
    const wrapper = mountApp({ global: {
      plugins: [router],
      stubs: {
        AppLayout: AppLayoutProbe,
        AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true, AppSidebar: true,
        NavHeaderBar: true, NavContextSelector: true, ThemeConfigurator: true, AppPageUiHost: true,
      },
    } })
    await flushPromises()
    const original = dynamic.getSystemPageInstance(router.currentRoute.value)
    expect(wrapper.get('button').attributes('data-router')).toBe('function')
    await wrapper.get('button').trigger('click')
    await router.push('/apps/project/dashboard?view=two&__sparkNavigationId=system-node-two')
    await flushPromises()
    expect(wrapper.get('button').text()).toBe('system-node-two:0')
    await router.push('/apps/project/dashboard?view=one&__sparkNavigationId=system-node')
    await flushPromises()
    expect(wrapper.get('button').text()).toBe('system-node:1')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBe(original?.instanceId)
    if (!original) throw new Error('native page instance missing')
    expect(wrapper.get('button').attributes('data-full-path')).toContain('view=one')
    const cancel = router.beforeEach(() => false)
    const activeTab = wrapper.findAll('.app-tab-bar__tab').find(tab => tab.text().startsWith('Dashboard×'))
    if (!activeTab) throw new Error('active native tab missing')
    await activeTab.find('.app-tab-bar__tab-close').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.meta['nodeId']).toBe('system-node')
    expect(dynamic.getSystemPageInstanceById(original.instanceId)).toBeDefined()
    cancel()
    const closableTab = wrapper.findAll('.app-tab-bar__tab').find(tab => tab.text().startsWith('Dashboard×'))
    if (!closableTab) throw new Error('native tab missing after cancelled close')
    await closableTab.find('.app-tab-bar__tab-close').trigger('click')
    await flushPromises()
    await nextTick()
    await flushPromises()
    expect(router.currentRoute.value.meta['nodeId']).toBe('system-node-two')
    expect(dynamic.getSystemPageInstanceById(original.instanceId)).toBeUndefined()
    expect(nativeUnmounts).toBe(1)
    await router.push('/apps/project/dashboard?view=one&__sparkNavigationId=system-node')
    await flushPromises()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).not.toBe(original.instanceId)
    expect(wrapper.get('button').text()).toBe('system-node:0')
    wrapper.unmount()
  })

  it('reconciles revoked owners in the mounted App and preserves unchanged owner state', async () => {
    nativeUnmounts = 0
    const { router, dynamic, setNavigation } = await setupIdentity()
    setDynamicRouter(dynamic)
    await router.push('/apps/project/dashboard?__sparkNavigationId=system-node')
    const wrapper = mountApp({ global: {
      plugins: [router],
      stubs: {
        AppLayout: AppLayoutProbe,
        AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true, AppSidebar: true, AppTabBar: true,
        NavHeaderBar: true, NavContextSelector: true, ThemeConfigurator: true, AppPageUiHost: true,
      },
    } })
    await flushPromises()
    const original = dynamic.getSystemPageInstance(router.currentRoute.value)
    await wrapper.get('button').trigger('click')
    setNavigation({
      id: 'root', title: 'Root', childPlacement: 'header', projectId: 'project',
      items: [
        { id: 'system-node', title: 'Dashboard renamed', itemKind: 'system-page', path: '/dashboard' },
        { id: 'system-node-two', title: 'Dashboard Two', itemKind: 'system-page', path: '/dashboard' },
      ],
    })
    await dynamic.refreshRoutes()
    await flushPromises()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBe(original?.instanceId)
    expect(wrapper.get('button').text()).toBe('system-node:1')
    setNavigation({ id: 'root', title: 'Root', childPlacement: 'header', projectId: 'project', items: [] })
    await dynamic.refreshRoutes()
    await flushPromises()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(wrapper.find('button').exists()).toBe(false)
    expect(nativeUnmounts).toBe(1)
    wrapper.unmount()
  })

  it('keeps a markerless selected owner fixed when a same-path candidate remains', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    let navigation = {
      id: 'root', title: 'Root', childPlacement: 'header' as const, projectId: 'project',
      items: [
        { id: 'selected', title: 'Selected', path: '/dashboard?view=one&detail=full' },
        { id: 'fallback', title: 'Fallback', path: '/dashboard?view=one' },
      ],
    }
    const dynamic = createDynamicRouter({ router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => navigation, componentMap: { '/dashboard': page } })
    await dynamic.registerRoutes()
    await router.push('/apps/project/dashboard?view=one&detail=full')
    expect(router.currentRoute.value.meta['nodeId']).toBe('selected')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
    const fallback = navigation.items[1]
    if (!fallback) throw new Error('fallback owner missing')
    navigation = { ...navigation, items: [fallback] }
    await dynamic.refreshRoutes()
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    expect(router.currentRoute.value.meta['nodeId']).toBeUndefined()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
  })

  it('invalidates a current owner when its component binding changes to a same-name component', async () => {
    const { router, dynamic } = await setupIdentity()
    await router.push('/apps/project/dashboard?__sparkNavigationId=system-node')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
    const replacement = defineComponent({ name: 'NativeFixture', setup() { return () => h('button', 'replacement') } })
    const replacementDynamic = createDynamicRouter({ router, pageComponent: page,
      applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => ({ id: 'root', title: 'Root', childPlacement: 'header', projectId: 'project',
        items: [{ id: 'system-node', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' }] }),
      componentMap: { '/dashboard': replacement },
    })
    await replacementDynamic.registerRoutes()
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    expect(replacementDynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
  })

  it('checks cfg cleanliness before project reset and resets native pages on logout without that guard', async () => {
    const { router, dynamic } = await setupIdentity()
    setDynamicRouter(dynamic)
    await router.push('/apps/project/dashboard?__sparkNavigationId=system-node')
    const wrapper = mountApp({ global: {
      plugins: [router],
      stubs: {
        AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
        AppSidebar: true, AppTabBar: true, NavHeaderBar: true, NavContextSelector: true,
        ThemeConfigurator: true, AppPageUiHost: true,
      },
    } })
    await flushPromises()
    const assertClean = vi.spyOn(dynamic, 'assertPageRuntimesClean').mockImplementation(() => { throw new Error('dirty cfg page') })
    const resetNative = vi.spyOn(dynamic, 'resetSystemPageInstances')
    const guard = new ProjectNavigationGuard({
      router,
      publicPaths: new Set(['/login', '/']),
      publicHomePath: '/',
      isPlatformWorkspacePath: path => path.startsWith('/platform'),
      reportRecovery: vi.fn(),
    })
    router.beforeEach((to, from) => guard.resolve(to, from))
    router.beforeResolve(to => guard.commit(to))
    router.onError(() => undefined)
    await expect(router.push('/apps/other/dashboard')).rejects.toThrow('dirty cfg page')
    expect(activateLowcodeApplication).not.toHaveBeenCalled()
    expect(resetNative).not.toHaveBeenCalled()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
    const actions = mountedNavigationActions
    if (!actions) throw new Error('navigation action registry was not provided')
    await actions.execute('logout')
    expect(resetNative).toHaveBeenCalledOnce()
    expect(assertClean).toHaveBeenCalledOnce()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
    wrapper.unmount()
  })

  it('uses the resolved home identity while allowing another owner at the same path to close', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({ router, pageComponent: page,
      applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => ({ id: 'root', title: 'Root', childPlacement: 'header', projectId: 'project',
        homePath: '/dashboard?__sparkNavigationId=report', items: [
          { id: 'landing', title: 'Landing', path: '/dashboard' },
          { id: 'report', title: 'Report', path: '/dashboard' },
        ] }),
      componentMap: { '/dashboard': page },
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    await router.push('/apps/project/dashboard?__sparkNavigationId=landing')
    const wrapper = mountApp({ global: {
      plugins: [router],
      stubs: {
        AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
        AppSidebar: true, NavHeaderBar: true, NavContextSelector: true, ThemeConfigurator: true, AppPageUiHost: true,
      },
    } })
    await flushPromises()
    const landingTab = wrapper.findAll('.app-tab-bar__tab').find(tab => tab.text().includes('Landing'))
    expect(landingTab?.find('.app-tab-bar__tab-close').exists()).toBe(true)
    await router.push('/apps/project/dashboard?__sparkNavigationId=report')
    await flushPromises()
    const reportTab = wrapper.findAll('.app-tab-bar__tab').find(tab => tab.text().includes('Report'))
    expect(reportTab?.find('.app-tab-bar__tab-close').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps reset scope locked until a new owner table commits', async () => {
    const { router, dynamic, setNavigation, setFailNavigationLoad } = await setupIdentity()
    await router.push('/apps/project/dashboard?__sparkNavigationId=system-node')
    setDynamicRouter(dynamic)
    const wrapper = mountApp({ global: {
      plugins: [router],
      stubs: {
        AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
        AppSidebar: true, NavContextSelector: true,
        ThemeConfigurator: ThemeConfiguratorModeProbe, AppPageUiHost: true,
      },
    } })
    await flushPromises()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
    dynamic.resetSystemPageInstances()
    await flushPromises()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
    expect(router.currentRoute.value.meta['nodeId']).toBeUndefined()
    expect(wrapper.find('.app-tab-bar__tab').exists()).toBe(false)
    expect(wrapper.find('.nav-header-bar__item--active').exists()).toBe(false)
    expect(wrapper.find('[role="status"]').text()).toContain('正在切换应用')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    setFailNavigationLoad(true)
    await expect(dynamic.refreshRoutes()).rejects.toThrow('navigation load failed')
    await router.push('/apps/project/dashboard?view=after-reset&__sparkNavigationId=system-node')
    await flushPromises()
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
    expect(wrapper.find('.app-tab-bar__tab').exists()).toBe(false)
    expect(wrapper.find('.nav-header-bar__item--active').exists()).toBe(false)
    setFailNavigationLoad(false)
    setNavigation({
      id: 'root', title: 'Root', childPlacement: 'header', projectId: 'other',
      items: [{ id: 'system-node', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' }],
    })
    await dynamic.refreshRoutes()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
    await router.push('/apps/other/dashboard?__sparkNavigationId=system-node')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
    wrapper.unmount()
  })

  it.each(['read failure', 'old credential', 'explicit denial', 'lost session', 'other project response', 'same project new session',
    'new session during read', 'registration failure', 'owner removed'] as const)(
    'settles the original native draft after a scoped navigation refresh with %s', async mode => {
      const editor = defineComponent({setup() {
        const draft = ref('')
        useSystemPageDirtySource({get isDirty() {return draft.value !== ''}})
        return () => h('input', {'data-native-draft': true, value: draft.value, onInput: (event: Event) => {
          if (event.target instanceof HTMLInputElement) draft.value = event.target.value
        }})
      }})
      const router = createRouter({history: createMemoryHistory(), routes: []})
      const node = {id: 'draft-node', title: '原项目配置', itemKind: 'system-page' as const, path: '/draft', blueprintScenarioId: 'S'}
      const originalTree = {id: 'root', title: '原项目', childPlacement: 'header' as const, projectId: 'project', items: [node]}
      const publicTree = {id: 'public', title: '公开入口', childPlacement: 'header' as const, items: []}
      let active = true
      let scopeKey = 'initial-session'
      let fallbackExposedOldView = false
      let exposedById = false
      let read: () => Promise<RuntimeNavigation> = async () => originalTree
      const dynamic = createDynamicRouter({router, pageComponent: editor, componentMap: {'/draft': editor},
        applicationPathPrefix: '/apps/:projectId', preAuthNavTree: publicTree, isAuthenticated: () => active,
        readNavigationScope: () => active ? {projectId: 'project', scopeKey} : undefined, loadNavigation: () => read()})
      await dynamic.registerRoutes()
      await router.push('/apps/project/draft?__sparkNavigationId=draft-node')
      setDynamicRouter(dynamic)
      const wrapper = mountApp({global: {plugins: [router], stubs: {AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe,
        AppBreadcrumb: true, AppFooter: true, AppSidebar: true, AppTabBar: true, NavHeaderBar: NavigationProjectionProbe,
        NavContextSelector: true, ThemeConfigurator: true, AppPageUiHost: true}}})
      await flushPromises()
      expect(wrapper.get('[data-navigation-projection]').text()).toContain('draft-node')
      await wrapper.get('input[data-native-draft]').setValue('原草稿')
      const original = dynamic.getSystemPageInstance(router.currentRoute.value)
      if (!original?.isDirty) throw Error('缺少原项目待办实例')

      if (mode === 'same project new session') {
        scopeKey = 'new-session'
        expect(dynamic.getSystemPageInstanceById(original.instanceId)).toBeUndefined()
        await dynamic.refreshRoutes()
      } else if (mode === 'owner removed') {
        read = async () => ({...originalTree, items: []})
        await dynamic.refreshRoutes()
      } else {
        const failure = new Error('导航读取失败')
        if (mode === 'old credential') Object.assign(failure, {status: 401})
        if (mode === 'explicit denial') Object.assign(failure, {deniedNavigationProjectId: 'project'})
        if (mode === 'other project response') read = async () => ({...originalTree, projectId: 'other'})
        else if (mode === 'registration failure') read = async () => ({...originalTree, items: [node,
          {id: 'invalid', title: '格式错误', path: '/invalid/:id(', itemKind: 'page', tool: {projectId: 'project', pageId: 'invalid'}}]})
        else read = async () => {
          if (mode === 'lost session') active = false
          if (mode === 'new session during read') {
            scopeKey = 'new-session'
            exposedById = dynamic.getSystemPageInstanceById(original.instanceId) !== undefined
            fallbackExposedOldView = SystemPageIdentityResolver.forRouter(router).resolveComponent(router.currentRoute.value) !== undefined
            return originalTree
          }
          if (mode === 'lost session') exposedById = dynamic.getSystemPageInstanceById(original.instanceId) !== undefined
          throw failure
        }
        await expect(dynamic.refreshRoutes()).rejects.toThrow()
      }
      await flushPromises()
      expect(fallbackExposedOldView).toBe(false)
      expect(exposedById).toBe(false)

      if (['read failure', 'old credential', 'other project response', 'registration failure'].includes(mode)) {
        expect(dynamic.getApplicationNavTree()).toBe(originalTree)
        expect(dynamic.getSystemPageInstanceById(original.instanceId)?.isDirty).toBe(true)
        expect(wrapper.get<HTMLInputElement>('input[data-native-draft]').element.value).toBe('原草稿')
        read = async () => ({...originalTree, items: [{...node, title: '已重新读取'}]})
        await dynamic.refreshRoutes()
        expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBe(original.instanceId)
      } else {
        expect(dynamic.getSystemPageInstanceById(original.instanceId)).toBeUndefined()
        expect(wrapper.find('input[data-native-draft]').exists()).toBe(false)
        expect(dynamic.getApplicationNavTree()?.id ?? 'public')
          .toBe(['owner removed', 'same project new session'].includes(mode) ? 'root' : 'public')
        if (mode !== 'same project new session') expect(wrapper.find('[data-navigation-projection]').exists()).toBe(false)
      }
    })

  it('retains a configured runtime on a transient failure and removes its tab and renderer on formal denial', async () => {
    const configuredPage = defineComponent({setup: () => () => h('div', {'data-scoped-config': true}, '配置页内容')})
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const projectId = 'project'
    const navigation: RuntimeNavigation = {id: 'root', title: '原项目', childPlacement: 'header', projectId, items: [
      {id: 'configured', title: '配置页', path: '/configured', itemKind: 'page', tool: {projectId, pageId: 'tool'}},
    ]}
    let failure: Error | undefined
    const dynamic = createDynamicRouter({router, pageComponent: configuredPage, applicationPathPrefix: '/apps/:projectId',
      preAuthNavTree: {title: '公开入口', childPlacement: 'header', items: []}, readNavigationScope: () => ({projectId, scopeKey: 'initial'}),
      loadNavigation: async () => {if (failure) throw failure; return navigation}})
    await dynamic.registerRoutes()
    await router.push('/apps/project/configured')
    setDynamicRouter(dynamic)
    const wrapper = mountApp({global: {plugins: [router], stubs: {AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe,
      AppBreadcrumb: true, AppFooter: true, AppSidebar: true, NavHeaderBar: true, NavContextSelector: true,
      ThemeConfigurator: true, AppPageUiHost: true}}})
    await flushPromises()
    const original = dynamic.getPageRuntime(router.currentRoute.value)
    if (!original) throw Error('缺少原配置页实例')
    vi.spyOn(original, 'isDirty', 'get').mockReturnValue(true)
    expect(wrapper.find('[data-scoped-config]').exists()).toBe(true)
    failure = new Error('暂时打不开导航')
    await expect(dynamic.refreshRoutes()).rejects.toBe(failure)
    await flushPromises()
    expect(dynamic.getPageRuntime(router.currentRoute.value)).toBe(original)
    expect(wrapper.find('[data-scoped-config]').exists()).toBe(true)
    failure = Object.assign(new Error('当前应用正式入口不可用'), {deniedNavigationProjectId: projectId})
    await expect(dynamic.refreshRoutes()).rejects.toBe(failure)
    await flushPromises()
    expect(original.destroyed).toBe(true)
    expect(dynamic.getPageRuntime(router.currentRoute.value)).toBeUndefined()
    expect(wrapper.find('[data-scoped-config]').exists()).toBe(false)
    expect(wrapper.find('.app-tab-bar__tab').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('当前页面已不可用')
  })

  it('refuses single mode for a pending pinned home and lets the user retry after verification', async () => {
    const key = 'spark-ui-settings:tenant:ENT-1:project:project'
    const prior = localStorage.getItem(key)
    const initial = JSON.stringify({pageMode: 'multi'})
    const pending = ref(true)
    const released: string[] = []
    const services: PageServiceCapability[] = []
    const orders = defineComponent({setup() {
      const service = useSparkComponent({type: 'orders'}).sparkConsume(PAGE_SERVICE)
      if (service) services.push(service)
      const order = String(useRoute().query['orderId'] ?? 'home')
      useSystemPageDirtySource({get isDirty() { return order === 'home' && pending.value }})
      onUnmounted(() => { released.push(order) })
      return () => h('span', {'data-order': true}, order)
    }})
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const homePath = '/orders?__sparkNavigationId=orders'
    const dynamic = createDynamicRouter({router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => ({title: 'Root', childPlacement: 'header', projectId: 'project', homePath,
        items: [{id: 'orders', title: 'Orders', path: '/orders', itemKind: 'system-page'}]}),
      componentMap: {'/orders': orders},
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    await router.push(`/apps/project${homePath}`)
    const home = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!home) throw Error('missing home')
    localStorage.setItem(key, initial)
    try {
      const wrapper = mountApp({global: {plugins: [router], stubs: {
        AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
        AppSidebar: true, NavHeaderBar: true, NavContextSelector: true, AppPageUiHost: true,
        ThemeConfigurator: ThemeConfiguratorBothModesProbe,
      }}})
      await flushPromises()
      const service = services[0]
      if (!service) throw Error('missing host service')
      const showMessage = vi.spyOn(service, 'showMessage').mockImplementation(() => undefined)
      const detail = `/apps/project${homePath}&orderId=50`
      await router.push(detail)
      await flushPromises()
      const single = wrapper.get('[data-mode-switch="single"]')
      await single.trigger('click')
      await flushPromises()
      expect(showMessage).toHaveBeenCalledWith(expect.stringContaining('待核验提交'), 'error')
      expect(localStorage.getItem(key)).toBe(initial)
      expect(dynamic.getSystemPageInstanceById(home.instanceId)?.isDirty).toBe(true)
      expect(released).toEqual([])
      expect(wrapper.get('[data-order]').text()).toBe('50')
      pending.value = false
      await single.trigger('click')
      await flushPromises()
      expect(localStorage.getItem(key)).toContain('"pageMode":"single"')
      expect(dynamic.getSystemPageInstanceById(home.instanceId)).toBeUndefined()
      expect(released).toEqual(['home'])
      await router.push(`/apps/project${homePath}&orderId=51`)
      await flushPromises()
      expect(wrapper.get('[data-order]').text()).toBe('51')
      expect(released).toEqual(['home', '50'])
      expect(showMessage).toHaveBeenCalledOnce()
    } finally {
      if (prior === null) localStorage.removeItem(key)
      else localStorage.setItem(key, prior)
    }
  })

  it('unmounts inactive native instances in single mode and preserves them on failed owner refresh', async () => {
    nativeUnmounts = 0
    let failLoad = false
    const navigation = {
      id: 'root', title: 'Root', childPlacement: 'header' as const, projectId: 'project',
      items: [
        { id: 'one', title: 'One', path: '/dashboard' },
        { id: 'two', title: 'Two', path: '/dashboard' },
      ],
    }
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({ router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => { if (failLoad) throw new Error('refresh failed'); return navigation },
      componentMap: { '/dashboard': page },
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    await router.push('/apps/project/dashboard?__sparkNavigationId=one')
    const wrapper = mountApp({ global: {
      plugins: [router],
      stubs: {
        AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
        AppSidebar: true, NavHeaderBar: true, NavContextSelector: true, AppPageUiHost: true,
        ThemeConfigurator: ThemeConfiguratorModeProbe,
      },
    } })
    await flushPromises()
    const first = dynamic.getSystemPageInstance(router.currentRoute.value)
    await router.push('/apps/project/dashboard?__sparkNavigationId=two')
    await flushPromises()
    expect(first).toBeDefined()
    expect(dynamic.getSystemPageInstanceById(first?.instanceId ?? '')).toBeDefined()
    failLoad = true
    await expect(dynamic.refreshRoutes()).rejects.toThrow('refresh failed')
    expect(dynamic.getSystemPageInstanceById(first?.instanceId ?? '')).toBeDefined()
    failLoad = false
    await wrapper.get('[data-mode-switch]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.app-tab-bar__tab')).toHaveLength(1)
    expect(dynamic.getSystemPageInstanceById(first?.instanceId ?? '')).toBeUndefined()
    expect(nativeUnmounts).toBe(1)
    wrapper.unmount()
  })

  it('reports a late single-page departure refusal from the shell menu and retries the same target', async () => {
    const pending = ref(false)
    const services: PageServiceCapability[] = []
    const editor = defineComponent({setup() {
      const nav = useNav()
      const service = useSparkComponent({type: 'departure-editor'}).sparkConsume(PAGE_SERVICE)
      if (service) services.push(service)
      const node = useRoute().meta['nodeId']
      useSystemPageDirtySource({get isDirty() { return pending.value }})
      return () => h('button', {'data-next': true,
        onClick: () => nav?.navigateToPath('/dashboard?__sparkNavigationId=system-node-two')}, String(node))
    }})
    const {router, dynamic} = await setupIdentity(editor)
    setDynamicRouter(dynamic)
    const source = '/apps/project/dashboard?__sparkNavigationId=system-node'
    await router.push(source)
    const original = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!original) throw Error('missing native editor')
    const waiting = deferred<void>()
    const resume = deferred<void>()
    router.beforeResolve(async () => { waiting.resolve(); await resume.promise })
    const wrapper = mountApp({global: {plugins: [router], stubs: {
      AppLayout: AppLayoutProbe, AppHeader: AppHeaderProbe, AppBreadcrumb: true, AppFooter: true,
      AppSidebar: true, NavHeaderBar: true, NavContextSelector: true, AppPageUiHost: true,
      ThemeConfigurator: ThemeConfiguratorBothModesProbe,
    }}})
    await flushPromises()
    const service = services[0]
    if (!service) throw Error('missing host service')
    const message = vi.spyOn(service, 'showMessage').mockImplementation(() => undefined)
    await wrapper.get('[data-mode-switch="single"]').trigger('click')
    await wrapper.get('[data-next]').trigger('click')
    await waiting.promise
    pending.value = true
    resume.resolve()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(source)
    expect(wrapper.get('[data-next]').text()).toBe('system-node')
    expect(message).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('待核验提交'), 'error')
    expect(dynamic.getSystemPageInstanceById(original.instanceId)?.isDirty).toBe(true)
    pending.value = false
    await wrapper.get('[data-next]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-next]').text()).toBe('system-node-two')
    expect(dynamic.getSystemPageInstanceById(original.instanceId)).toBeUndefined()
    await wrapper.get('[data-mode-switch="multi"]').trigger('click')
  })

  it('preserves native instances and reset locks when malformed routes fail the navigation commit', async () => {
    const { router, dynamic, setNavigation } = await setupIdentity()
    await router.push('/apps/project/dashboard?__sparkNavigationId=system-node')
    const current = router.currentRoute.value
    const instance = dynamic.getSystemPageInstance(current)
    expect(instance).toBeDefined()
    setNavigation({
      id: 'root', title: 'Root', childPlacement: 'header', projectId: 'project',
      items: [{ id: 'system-node', title: 'Dashboard', path: '/broken/:id(' }],
    })
    await expect(dynamic.refreshRoutes()).rejects.toThrow('Unfinished custom RegExp')
    expect(dynamic.getSystemPageInstanceById(instance?.instanceId ?? '')).toBeDefined()
    expect(dynamic.getSystemPageInstance(current)?.instanceId).toBe(instance?.instanceId)

    dynamic.resetSystemPageInstances()
    await expect(dynamic.refreshRoutes()).rejects.toThrow('Unfinished custom RegExp')
    await router.push('/apps/project/dashboard?afterCommitFailure=1&__sparkNavigationId=system-node')
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
  })
})
