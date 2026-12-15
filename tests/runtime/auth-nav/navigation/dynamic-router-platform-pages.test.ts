import {buildActionRouter} from '../../../../packages/spark-component/src/page/services/providePageRuntimeServices'
import {executeActionDescriptor} from '../../../../packages/spark-component/src/page/actions/action-executor'
import {navigationFixture} from '../../../ui/component/zero-code-events.fixture'
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter, RouterView, START_LOCATION } from 'vue-router'
import type { PageFileReadCommand } from '@spark-appworks/spark-project-model'
import { DataSet, DataViewArrayQuery } from '@spark-appworks/spark-data'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {getSystemPageIdentityCompanions} from '@/registries/vue-page-registry'
import type { RuntimeNavigation } from '@spark-appworks/spark-app'
import { createDynamicRouter, type RuntimeScenarioLoadCommand } from '../../../../packages/spark-app/src/router/dynamic'

const DummyPage = defineComponent({ name: 'DummyPage', template: '<div />' })
const PRE_AUTH_NAV: RuntimeNavigation = { id: 'public', title: 'Public', childPlacement: 'header', items: [
  { id: 'login', title: 'Login', itemKind: 'system-page', path: '/login' },
  { id: 'demo', title: 'Demo', itemKind: 'system-page', path: '/demo/template-dsl' },
] }
const TOOL_NAV: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
  { id: 'orders-node', title: 'Orders', itemKind: 'page', path: '/__page/orders-node?scenarioId=S1', tool: { projectId: 'APP', pageId: 'orders-tool' } },
  { id: 'orders-node-2', title: 'Orders Again', itemKind: 'page', path: '/__page/orders-node-2', tool: { projectId: 'APP', pageId: 'orders-tool' } },
] }

async function setup(navigation: RuntimeNavigation = TOOL_NAV, readNavigationScope?: () => {projectId:string; scopeKey:string}) {
  const requests: PageFileReadCommand[] = []
  const readPageFile = async (command: PageFileReadCommand) => { requests.push(command); return command.fileName === 'rule.json' ? '[]' : '' }
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  const loadScenario = vi.fn(async ({ scenarioId }: RuntimeScenarioLoadCommand) => DataSet.fromJson({ scenarioId, dataSetName: scenarioId, tables: {} }))
  const dynamic = createDynamicRouter({ router, readPageFile, readNavigationScope, pageComponent: DummyPage, applicationPathPrefix: '/apps/:projectId', loadNavigation: async () => navigation, loadScenario })
  await dynamic.registerRoutes()
  return { router, dynamic, requests, loadScenario }
}

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolvePromise: (value: T) => void = () => undefined
  let rejectPromise: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve
    rejectPromise = reject
  })
  return { promise, resolve: resolvePromise, reject: rejectPromise }
}

function pageNavigation(id: string): RuntimeNavigation {
  return {
    id,
    title: id,
    childPlacement: 'header',
    items: [{ id, title: id, itemKind: 'page', path: `/${id}`, tool: { projectId: 'APP', pageId: `tool-${id}` } }],
  }
}

function navigationWithInvalidRoute(id: string): RuntimeNavigation {
  const navigation = pageNavigation(id)
  return {
    ...navigation,
    items: [...navigation.items,
      { id: 'malformed-node', title: 'Malformed', itemKind: 'page', path: '/broken/:id(', tool: { projectId: 'APP', pageId: 'tool-malformed' } }],
  }
}

type NavigationHarnessOptions = { preAuth?: RuntimeNavigation; platform?: boolean; platformEnabled?: () => boolean }

function navigationHarness(options: NavigationHarnessOptions = {}) {
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  const loads: Deferred<RuntimeNavigation>[] = []
  const platformLoads: Deferred<RuntimeNavigation>[] = []
  let platformLoadCount = 0
  const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
    loadNavigation: () => {
      const next = loads.shift()
      if (!next) return Promise.reject(new Error('missing navigation fixture'))
      return next.promise
    },
    ...(options.platform === true ? {
      loadPlatformNavigation: () => {
        platformLoadCount++
        const next = platformLoads.shift()
        if (!next) return Promise.reject(new Error('missing platform fixture'))
        return next.promise
      },
      isPlatformNavigationEnabled: options.platformEnabled ?? (() => true),
    } : {}),
    ...(options.preAuth === undefined ? {} : { preAuthNavTree: options.preAuth }),
    applicationPathPrefix: '/apps/:projectId' })
  return { router, dynamic, loads, platformLoads, platformLoadCount: () => platformLoadCount }
}

describe('DynamicRouter formal routes and runtime calls', () => {
  it('rematches a config URL that arrived before its navigation route was registered', async () => {
    const router=createRouter({history:createMemoryHistory(),routes:[]})
    const pending=deferred<RuntimeNavigation>()
    const dynamic=createDynamicRouter({router,pageComponent:DummyPage,applicationPathPrefix:'/apps/:projectId',
      loadNavigation:()=>pending.promise})
    await router.push('/apps/APP/__page/orders-node?scenarioId=S1')
    expect(router.currentRoute.value.meta['type']).toBeUndefined()
    const registering=dynamic.registerRoutes()
    pending.resolve(TOOL_NAV)
    await registering
    expect(router.currentRoute.value.meta).toMatchObject({type:'config-page',nodeId:'orders-node',pageId:'orders-tool'})
    expect(dynamic.getPageRuntimeView(router.currentRoute.value)).toBeDefined()
  })

  it('publishes only the newest completed refresh and removes routes from stale trees', async () => {
    const { router, dynamic, loads } = navigationHarness()
    const initial = deferred<RuntimeNavigation>()
    loads.push(initial)
    initial.resolve(pageNavigation('baseline'))
    await dynamic.registerRoutes()

    const older = deferred<RuntimeNavigation>()
    const newer = deferred<RuntimeNavigation>()
    loads.push(older, newer)
    const olderRefresh = dynamic.refreshRoutes()
    const newerRefresh = dynamic.refreshRoutes()
    newer.resolve(pageNavigation('newer'))
    const newerResult = await newerRefresh
    older.resolve(pageNavigation('older'))
    const olderResult = await olderRefresh

    expect(newerResult?.id).toBe('newer')
    expect(olderResult?.id).toBe('newer')
    expect(dynamic.getNavTree()?.id).toBe('newer')
    expect(router.getRoutes().find(route => route.name === 'nav-newer')?.meta['title']).toBe('newer')
    expect(router.getRoutes().some(route => route.name === 'nav-older')).toBe(false)
    expect(dynamic.getRegisteredRoutes()).toContain('/apps/:projectId/newer')
    expect(dynamic.getRegisteredRoutes()).not.toContain('/apps/:projectId/older')
    expect(dynamic.getRegisteredRoutes()).not.toContain('/apps/:projectId/baseline')
  })

  it('does not publish an older success while a newer refresh is pending', async () => {
    const { router, dynamic, loads } = navigationHarness()
    const initial = deferred<RuntimeNavigation>()
    loads.push(initial)
    initial.resolve(pageNavigation('baseline'))
    await dynamic.registerRoutes()

    const older = deferred<RuntimeNavigation>()
    const newer = deferred<RuntimeNavigation>()
    loads.push(older, newer)
    const olderRefresh = dynamic.refreshRoutes()
    const newerRefresh = dynamic.refreshRoutes()
    older.resolve(pageNavigation('older'))
    expect(await olderRefresh).toEqual(pageNavigation('baseline'))
    expect(dynamic.getNavTree()?.id).toBe('baseline')
    expect(router.getRoutes().some(route => route.name === 'nav-older')).toBe(false)
    newer.resolve(pageNavigation('newer'))
    await newerRefresh
    expect(dynamic.getNavTree()?.id).toBe('newer')
  })

  it.each([{ status: 401 }, { status: 500 }])('does not let stale failure $status fall back over the latest tree', async failure => {
    const { router, dynamic, loads } = navigationHarness({ preAuth: PRE_AUTH_NAV })
    const initial = deferred<RuntimeNavigation>()
    loads.push(initial)
    initial.resolve(pageNavigation('baseline'))
    await dynamic.registerRoutes()
    const older = deferred<RuntimeNavigation>()
    const newer = deferred<RuntimeNavigation>()
    loads.push(older, newer)
    const olderRefresh = dynamic.refreshRoutes()
    const newerRefresh = dynamic.refreshRoutes()
    newer.resolve(pageNavigation('newer'))
    await newerRefresh
    const error = Object.assign(new Error(`failure ${failure.status}`), failure)
    older.reject(error)
    await expect(olderRefresh).rejects.toBe(error)
    expect(dynamic.getNavTree()?.id).toBe('newer')
    expect(router.getRoutes().some(route => route.name === 'nav-newer')).toBe(true)
    expect(router.getRoutes().some(route => route.name === 'nav-public-login')).toBe(false)
    expect(dynamic.getRegisteredRoutes()).toContain('/apps/:projectId/newer')
    expect(dynamic.getRegisteredRoutes()).not.toContain('/login')
  })

  it('lets a refresh win over an initial pending register', async () => {
    const { router, dynamic, loads } = navigationHarness()
    const initial = deferred<RuntimeNavigation>()
    const refresh = deferred<RuntimeNavigation>()
    loads.push(initial, refresh)
    const initialRegister = dynamic.registerRoutes()
    const winningRefresh = dynamic.refreshRoutes()
    refresh.resolve(pageNavigation('winner'))
    expect((await winningRefresh)?.id).toBe('winner')
    initial.resolve(pageNavigation('stale-initial'))
    await initialRegister
    expect(dynamic.getNavTree()?.id).toBe('winner')
    expect(router.getRoutes().some(route => route.name === 'nav-stale-initial')).toBe(false)
  })

  it('removes platform routes if the platform entry is disabled during loading', async () => {
    let enabled = true
    const {router, dynamic, loads, platformLoads, platformLoadCount} = navigationHarness({
      platform: true, platformEnabled: () => enabled,
    })
    const app = deferred<RuntimeNavigation>(), initial = deferred<RuntimeNavigation>()
    loads.push(app)
    platformLoads.push(initial)
    app.resolve(pageNavigation('original'))
    initial.resolve(pageNavigation('old'))
    await dynamic.registerRoutes()
    expect(router.hasRoute('nav-platform-old')).toBe(true)

    const next = deferred<RuntimeNavigation>(), late = deferred<RuntimeNavigation>()
    loads.push(next)
    platformLoads.push(late)
    const refresh = dynamic.refreshRoutes()
    next.resolve(pageNavigation('current'))
    await vi.waitFor(() => expect(platformLoadCount()).toBe(2))
    enabled = false
    late.resolve(pageNavigation('late'))
    await refresh
    expect(router.hasRoute('nav-platform-old')).toBe(false)
    expect(router.hasRoute('nav-platform-late')).toBe(false)
    expect(router.hasRoute('nav-current')).toBe(true)
  })

  it('discards the first platform response across disable and re-enable while preserving the application', async () => {
    const enabled = ref(true)
    const {router, dynamic, loads, platformLoads, platformLoadCount} = navigationHarness({
      platform: true, platformEnabled: () => enabled.value,
    })
    const app = deferred<RuntimeNavigation>(), late = deferred<RuntimeNavigation>()
    loads.push(app)
    platformLoads.push(late)
    app.resolve(pageNavigation('current'))
    const registering = dynamic.registerRoutes()
    await vi.waitFor(() => expect(platformLoadCount()).toBe(1))
    enabled.value = false
    enabled.value = true
    late.resolve(pageNavigation('late'))
    await registering
    expect(router.hasRoute('nav-platform-late')).toBe(false)
    expect(router.hasRoute('nav-current')).toBe(true)
  })

  it('publishes the application without waiting for a retired platform read and ignores its late failure', async () => {
    const enabled = ref(true)
    const {router, dynamic, loads, platformLoads, platformLoadCount} = navigationHarness({
      platform: true, platformEnabled: () => enabled.value, preAuth: PRE_AUTH_NAV,
    })
    const app = deferred<RuntimeNavigation>(), late = deferred<RuntimeNavigation>()
    loads.push(app)
    platformLoads.push(late)
    app.resolve(pageNavigation('active'))
    const pending = dynamic.refreshRoutes()
    await vi.waitFor(() => expect(platformLoadCount()).toBe(1))
    expect(router.hasRoute('nav-active')).toBe(false)
    enabled.value = false
    try {
      await vi.waitFor(() => expect(router.hasRoute('nav-active')).toBe(true))
      expect((await pending)?.id).toBe('active')
    } finally {
      late.reject(Object.assign(Error('旧平台入口已失效'), {status: 401}))
      await pending
    }
    expect(dynamic.getApplicationNavTree()?.id).toBe('active')
    expect(router.hasRoute('nav-active')).toBe(true)
    expect(router.hasRoute('nav-public-login')).toBe(false)
  })

  it('commits only the application when a non-reactive platform reports failure after deactivation', async () => {
    let enabled = true
    const {router, dynamic, loads, platformLoads, platformLoadCount} = navigationHarness({
      platform: true, platformEnabled: () => enabled, preAuth: PRE_AUTH_NAV,
    })
    const app = deferred<RuntimeNavigation>(), late = deferred<RuntimeNavigation>()
    loads.push(app)
    platformLoads.push(late)
    app.resolve(pageNavigation('available'))
    const pending = dynamic.refreshRoutes()
    await vi.waitFor(() => expect(platformLoadCount()).toBe(1))
    enabled = false
    late.reject(Error('已停用的平台读取失败'))
    await expect(pending).resolves.toMatchObject({id: 'available'})
    expect(router.hasRoute('nav-available')).toBe(true)
  })

  it('waits for platform navigation before publishing a refresh', async () => {
    const { router, dynamic, loads, platformLoads } = navigationHarness({ platform: true })
    const initial = deferred<RuntimeNavigation>()
    const initialPlatform = deferred<RuntimeNavigation>()
    loads.push(initial)
    platformLoads.push(initialPlatform)
    initial.resolve(pageNavigation('baseline'))
    initialPlatform.resolve(pageNavigation('platform-baseline'))
    await dynamic.registerRoutes()

    const older = deferred<RuntimeNavigation>()
    const newer = deferred<RuntimeNavigation>()
    const olderPlatform = deferred<RuntimeNavigation>()
    const newerPlatform = deferred<RuntimeNavigation>()
    loads.push(older, newer)
    platformLoads.push(olderPlatform, newerPlatform)
    const olderRefresh = dynamic.refreshRoutes()
    older.resolve(pageNavigation('older'))
    await Promise.resolve()
    expect(dynamic.getNavTree()?.id).toBe('baseline')
    expect(router.getRoutes().some(route => route.name === 'nav-older')).toBe(false)

    const newerRefresh = dynamic.refreshRoutes()
    newer.resolve(pageNavigation('newer'))
    newerPlatform.resolve(pageNavigation('platform-newer'))
    await newerRefresh
    olderPlatform.resolve(pageNavigation('platform-older'))
    expect((await olderRefresh)?.id).toBe('newer')
    expect(dynamic.getNavTree()?.id).toBe('newer')
    expect(router.getRoutes().some(route => route.name === 'nav-platform-platform-newer')).toBe(true)
    expect(router.getRoutes().some(route => route.name === 'nav-platform-platform-older')).toBe(false)
  })

  it('skips stale platform loading when an older tenant load finishes after a newer commit', async () => {
    const { dynamic, loads, platformLoads, platformLoadCount } = navigationHarness({ platform: true })
    const initial = deferred<RuntimeNavigation>()
    const initialPlatform = deferred<RuntimeNavigation>()
    loads.push(initial)
    platformLoads.push(initialPlatform)
    initial.resolve(pageNavigation('baseline'))
    initialPlatform.resolve(pageNavigation('platform-baseline'))
    await dynamic.registerRoutes()

    const older = deferred<RuntimeNavigation>()
    const newer = deferred<RuntimeNavigation>()
    const newerPlatform = deferred<RuntimeNavigation>()
    loads.push(older, newer)
    platformLoads.push(newerPlatform)
    const olderRefresh = dynamic.refreshRoutes()
    const newerRefresh = dynamic.refreshRoutes()
    newer.resolve(pageNavigation('newer'))
    newerPlatform.resolve(pageNavigation('platform-newer'))
    await newerRefresh
    older.resolve(pageNavigation('older'))
    expect((await olderRefresh)?.id).toBe('newer')
    expect(platformLoadCount()).toBe(2)
    expect(dynamic.getNavTree()?.id).toBe('newer')
  })

  it('discards both pending trees when execution identity changes during platform navigation reading', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const projectId = 'APP'
    let scopeKey = 'initial'
    let appTree = {...pageNavigation('original'), projectId}
    let platform: () => Promise<RuntimeNavigation> = async () => pageNavigation('platform-original')
    const dynamic = createDynamicRouter({router, pageComponent: DummyPage, applicationPathPrefix: '/apps/:projectId',
      readNavigationScope: () => ({projectId, scopeKey}), loadNavigation: async () => appTree,
      isPlatformNavigationEnabled: () => true, loadPlatformNavigation: () => platform(), preAuthNavTree: PRE_AUTH_NAV})
    await dynamic.registerRoutes()
    const started = deferred<void>(), delayedPlatform = deferred<RuntimeNavigation>()
    appTree = {...pageNavigation('updated'), projectId}
    platform = () => {started.resolve(); return delayedPlatform.promise}
    const pending = dynamic.refreshRoutes()
    await started.promise
    scopeKey = 'different-session'
    expect(dynamic.getNavTree()).toEqual(PRE_AUTH_NAV)
    expect(dynamic.getApplicationNavTree()).toBeNull()
    delayedPlatform.resolve(pageNavigation('platform-updated'))
    await expect(pending).rejects.toThrow('导航读取所属的登录或应用范围已失效')
    expect(dynamic.getNavTree()).toEqual(PRE_AUTH_NAV)
    expect(dynamic.getApplicationNavTree()).toBeNull()
    expect(router.hasRoute('nav-original')).toBe(false)
    expect(router.hasRoute('nav-updated')).toBe(false)
    expect(router.hasRoute('nav-platform-platform-updated')).toBe(false)
  })

  it.each([{ status: 401 }, { status: 500 }])('falls back to pre-auth on latest refresh failure $status and clears authorized routes', async failure => {
    const { router, dynamic, loads } = navigationHarness({ preAuth: PRE_AUTH_NAV })
    const initial = deferred<RuntimeNavigation>()
    loads.push(initial)
    initial.resolve(pageNavigation('authorized'))
    await dynamic.registerRoutes()
    const rejected = deferred<RuntimeNavigation>()
    loads.push(rejected)
    const refresh = dynamic.refreshRoutes()
    const error = Object.assign(new Error(`failure ${failure.status}`), failure)
    rejected.reject(error)
    if (failure.status === 401) await expect(refresh).resolves.toEqual(PRE_AUTH_NAV)
    else await expect(refresh).rejects.toBe(error)
    expect(dynamic.getNavTree()).toEqual(PRE_AUTH_NAV)
    expect(router.getRoutes().some(route => route.name === 'nav-authorized')).toBe(false)
    expect(dynamic.getRegisteredRoutes()).toContain('/login')
    expect(dynamic.getRegisteredRoutes()).not.toContain('/apps/:projectId/authorized')
  })

  it('retains the committed tree when refresh or register fails without pre-auth navigation', async () => {
    const { router, dynamic, loads } = navigationHarness()
    const initial = deferred<RuntimeNavigation>()
    loads.push(initial)
    initial.resolve(pageNavigation('committed'))
    await dynamic.registerRoutes()

    const refreshFailure = deferred<RuntimeNavigation>()
    loads.push(refreshFailure)
    const refresh = dynamic.refreshRoutes()
    const refreshError = new Error('refresh failed')
    refreshFailure.reject(refreshError)
    await expect(refresh).rejects.toBe(refreshError)

    const registerFailure = deferred<RuntimeNavigation>()
    loads.push(registerFailure)
    const registration = dynamic.registerRoutes()
    const registerError = new Error('register failed')
    registerFailure.reject(registerError)
    await expect(registration).rejects.toBe(registerError)

    expect(dynamic.getNavTree()?.id).toBe('committed')
    expect(router.getRoutes().some(route => route.name === 'nav-committed')).toBe(true)
    expect(dynamic.getRegisteredRoutes()).toContain('/apps/:projectId/committed')
  })

  it('restores managed route snapshots after a synchronous addRoute failure', async () => {
    const { router, dynamic, loads } = navigationHarness()
    router.addRoute({ path: '/external-static', name: 'external-static', component: DummyPage, meta: { marker: 'outside' } })
    const initial = deferred<RuntimeNavigation>()
    loads.push(initial)
    initial.resolve(pageNavigation('baseline'))
    await dynamic.registerRoutes()
    const baseline = router.getRoutes().find(route => route.name === 'nav-baseline')
    const baselineComponent = baseline?.components?.['default']
    const baselineProps = baseline?.props['default']
    const baselineMeta = baseline?.meta

    const refreshFailure = deferred<RuntimeNavigation>()
    loads.push(refreshFailure)
    const refresh = dynamic.refreshRoutes()
    refreshFailure.resolve(navigationWithInvalidRoute('refresh-candidate'))
    await expect(refresh).rejects.toThrow('Unfinished custom RegExp')

    expect(dynamic.getNavTree()?.id).toBe('baseline')
    expect(router.getRoutes().find(route => route.name === 'nav-baseline')?.components?.['default']).toBe(baselineComponent)
    expect(router.getRoutes().find(route => route.name === 'nav-baseline')?.props['default']).toBe(baselineProps)
    expect(router.getRoutes().find(route => route.name === 'nav-baseline')?.meta).toEqual(baselineMeta)
    expect(router.getRoutes().some(route => route.name === 'nav-refresh-candidate')).toBe(false)
    expect(router.getRoutes().some(route => route.name === 'nav-malformed-node')).toBe(false)
    expect(router.getRoutes().find(route => route.name === 'external-static')?.meta['marker']).toBe('outside')

    const registerFailure = deferred<RuntimeNavigation>()
    loads.push(registerFailure)
    const registration = dynamic.registerRoutes()
    registerFailure.resolve(navigationWithInvalidRoute('register-candidate'))
    await expect(registration).rejects.toThrow('Unfinished custom RegExp')
    expect(dynamic.getNavTree()?.id).toBe('baseline')
    expect(router.getRoutes().find(route => route.name === 'nav-baseline')?.components?.['default']).toBe(baselineComponent)
    expect(router.getRoutes().find(route => route.name === 'external-static')?.meta['marker']).toBe('outside')
    expect(router.getRoutes().some(route => route.name === 'nav-register-candidate')).toBe(false)
    expect(router.getRoutes().some(route => route.name === 'nav-malformed-node')).toBe(false)
  })

  it('falls back after restoring managed routes when refresh commit fails synchronously', async () => {
    const { router, dynamic, loads } = navigationHarness({ preAuth: PRE_AUTH_NAV })
    router.addRoute({ path: '/external-static', name: 'external-static', component: DummyPage, meta: { marker: 'outside' } })
    const initial = deferred<RuntimeNavigation>()
    loads.push(initial)
    initial.resolve(pageNavigation('authorized'))
    await dynamic.registerRoutes()

    const refreshFailure = deferred<RuntimeNavigation>()
    loads.push(refreshFailure)
    const refresh = dynamic.refreshRoutes()
    refreshFailure.resolve(navigationWithInvalidRoute('refresh-candidate'))
    await expect(refresh).rejects.toThrow('Unfinished custom RegExp')

    expect(dynamic.getNavTree()).toEqual(PRE_AUTH_NAV)
    expect(dynamic.getRegisteredRoutes()).toContain('/login')
    expect(dynamic.getRegisteredRoutes()).not.toContain('/apps/:projectId/authorized')
    expect(router.getRoutes().some(route => route.name === 'nav-authorized')).toBe(false)
    expect(router.getRoutes().some(route => route.name === 'nav-refresh-candidate')).toBe(false)
    expect(router.getRoutes().some(route => route.name === 'nav-malformed-node')).toBe(false)
    expect(router.getRoutes().find(route => route.name === 'external-static')?.meta['marker']).toBe('outside')
  })

  it('retains the cross-project ref host on sequential refreshes', async () => {
    const { router, dynamic, loads } = navigationHarness()
    const initial = deferred<RuntimeNavigation>()
    const next = deferred<RuntimeNavigation>()
    loads.push(initial, next)
    initial.resolve(pageNavigation('first'))
    await dynamic.registerRoutes()
    next.resolve(pageNavigation('second'))
    await dynamic.refreshRoutes()
    expect(router.getRoutes().some(route => route.meta['crossProjectRefHost'] === true)).toBe(true)
    expect(dynamic.getRegisteredRoutes()).toContain('/apps/:projectId/__ref/:refNodeId')
  })

  it('falls back to pre-auth only when navigation returns 401', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => { throw Object.assign(new Error('Unauthorized'), { status: 401 }) }, preAuthNavTree: PRE_AUTH_NAV, applicationPathPrefix: '/apps/:projectId', componentMap: { '/demo/template-dsl': DummyPage } })
    await dynamic.registerRoutes()
    expect(dynamic.getRegisteredRoutes()).toContain('/login')
    expect(dynamic.getRegisteredRoutes()).toContain('/demo/template-dsl')
    expect(dynamic.getNavTree()).toEqual(PRE_AUTH_NAV)
  })

  it('registers paths without query and creates no runtime during registration', async () => {
    const { router, dynamic, requests, loadScenario } = await setup()
    const route = router.getRoutes().find(item => item.name === 'nav-orders-node')
    expect(route?.path).toBe('/apps/:projectId/__page/orders-node')
    expect(route?.meta['pageId']).toBe('orders-tool')
    expect(route?.meta).not.toHaveProperty('dataSpaceBinding')
    expect(dynamic.getPageRuntimeNames()).toEqual([])
    expect(requests).toEqual([])
    expect(loadScenario).not.toHaveBeenCalled()
  })

  it('isolates the same application and tool before the next session commits navigation', async () => {
    let scopeKey = 'tenant-A'
    const {router, dynamic, requests, loadScenario} = await setup(TOOL_NAV, () => ({projectId:'APP', scopeKey}))
    const path = '/apps/APP/__page/orders-node?scenarioId=S1'
    await router.push(path)
    const original = dynamic.getPageRuntime(router.currentRoute.value)!
    expect(dynamic.getPageRuntimeById(original.instanceId)).toBe(original)
    expect(dynamic.getPageRuntimeNames()).toHaveLength(1)
    scopeKey = 'tenant-B'
    expect(dynamic.getPageRuntime(router.currentRoute.value)).toBeUndefined()
    expect.soft(dynamic.getPageRuntimeById(original.instanceId) === undefined).toBe(true)
    expect.soft(dynamic.getPageRuntimeNames()).toEqual([])
    await expect.soft(original.load()).rejects.toThrow(/PAGE_RUNTIME_STALE/)
    expect.soft(requests).toHaveLength(0)
    expect.soft(loadScenario).not.toHaveBeenCalled()
    await dynamic.refreshRoutes()
    await router.push(path)
    expect(original.destroyed).toBe(true)
    const current = dynamic.getPageRuntime(router.currentRoute.value)!
    expect(current.instanceId).not.toBe(original.instanceId)
    expect(dynamic.getPageRuntimeById(original.instanceId)).toBeUndefined()
    await current.load()
    expect(current.getDataSet('S1')?.destroyed).toBe(false)
    expect(dynamic.getPageRuntimeNames()).toHaveLength(1)
    dynamic.disposePageRuntimes()
  })

  it('loads independent scenarios and published files once per call; reordered query reactivates the instance', async () => {
    const { router, dynamic, requests, loadScenario } = await setup()
    await router.push('/apps/APP/__page/orders-node?scenarioId=S1&additionalScenarioIds=S3&additionalScenarioIds=S2&zero=0&bare&blank=')
    const first = dynamic.getPageRuntime(router.currentRoute.value)
    if (!first) throw new Error('missing runtime')
    await first.load()
    expect(loadScenario.mock.calls.map(([command]) => command.scenarioId)).toEqual(['S1', 'S2', 'S3'])
    expect(requests).toHaveLength(3)
    expect(requests.every(command => command.versionId === undefined && command.pageId === 'orders-tool' && command.projectId === 'APP')).toBe(true)
    expect(first.getDataSet('S1')).not.toBe(first.getDataSet('S2'))
    await router.push('/apps/APP/__page/orders-node?blank=&bare&zero=0&additionalScenarioIds=S2&additionalScenarioIds=S3&scenarioId=S1')
    expect(dynamic.getPageRuntime(router.currentRoute.value)).toBe(first)
    await router.push('/apps/APP/__page/orders-node?scenarioId=S2')
    const second = dynamic.getPageRuntime(router.currentRoute.value)
    expect(second?.instanceId).not.toBe(first.instanceId)
    await router.push('/apps/APP/__page/orders-node-2?scenarioId=S1')
    expect(dynamic.getPageRuntime(router.currentRoute.value)?.instanceId).not.toBe(first.instanceId)
    expect(dynamic.getPageRuntimeNames()).toHaveLength(3)
  })

  it.each(['scenarioId', 'scenarioId=', 'scenarioId=S1&scenarioId=S2', 'additionalScenarioIds=', 'additionalScenarioIds=S1&additionalScenarioIds=S1', 'scenarioId=S1&additionalScenarioIds=S1'])('rejects ambiguous call parameters %s', async query => {
    const { router, dynamic, loadScenario } = await setup()
    await router.push(`/apps/APP/__page/orders-node?${query}`)
    expect(() => dynamic.getPageRuntime(router.currentRoute.value)).toThrow()
    expect(loadScenario).not.toHaveBeenCalled()
    expect(dynamic.getPageRuntimeNames()).toEqual([])
  })

  it('retains more than ten calls and refuses dirty closure before releasing any state', async () => {
    const { router, dynamic } = await setup()
    for (let index = 0; index < 12; index++) {
      await router.push(`/apps/APP/__page/orders-node?scenarioId=S${index}`)
      dynamic.getPageRuntime(router.currentRoute.value)
    }
    expect(dynamic.getPageRuntimeNames()).toHaveLength(12)
    const current = dynamic.getPageRuntime(router.currentRoute.value)
    if (!current) throw new Error('missing runtime')
    const draft = {isDirty:true,subscribe:()=>()=>undefined}
    current.setExternalDirtySource('orders-editor',draft)
    expect(() => dynamic.closePageRuntime(current.instanceId)).toThrow('未保存')
    expect(current.destroyed).toBe(false)
    expect(dynamic.getPageRuntimeNames()).toHaveLength(12)
    draft.isDirty=false
    current.setExternalDirtySource('orders-editor',null)
    dynamic.closePageRuntime(current.instanceId)
    expect(current.destroyed).toBe(true)
    expect(dynamic.getPageRuntimeNames()).toHaveLength(11)
    dynamic.disposePageRuntimes()
    expect(dynamic.getPageRuntimeNames()).toEqual([])
  })

  it('leaves an open working configuration alone when a file hint has no publication proof', async () => {
    const { router, dynamic } = await setup()
    await router.push('/apps/APP/__page/orders-node?scenarioId=S1')
    const current = dynamic.getPageRuntime(router.currentRoute.value)
    await expect(dynamic.checkPublishedPageConfiguration(router.currentRoute.value, 'orders-tool')).resolves.toBeUndefined()
    expect(current?.configPending).toBe(false)
    expect(dynamic.getPageRuntime(router.currentRoute.value)).toBe(current)
    expect(current?.destroyed).toBe(false)
  })

  it.each(['tool', 'page', 'group'])('rejects late files after a navigation change to %s during the read', async mode => {
    const navigation = { ...TOOL_NAV, items: [...TOOL_NAV.items] }
    const requests: PageFileReadCommand[] = []
    const started = deferred<void>(), finish = deferred<void>()
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage, applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => navigation, readPageFile: async command => {
        requests.push(command)
        started.resolve(); await finish.promise
        return command.fileName === 'rule.json' ? '[]' : ''
      } })
    await dynamic.registerRoutes()
    await router.push('/apps/APP/__page/orders-node')
    const runtime = dynamic.getPageRuntime(router.currentRoute.value)
    if (!runtime) throw new Error('missing runtime')
    const loading = runtime.load()
    await started.promise
    if (mode === 'group') {
      navigation.items = [{id: 'maintenance', title: 'Maintenance', itemKind: 'module', disabled: true, children: navigation.items}]
    } else {
      navigation.items = navigation.items.map(item => {
        if (item.id !== 'orders-node' || !item.tool) return item
        return mode === 'page' ? {...item, disabled: true} : {...item, tool: {...item.tool, pageId: 'orders-tool-next'}}
      })
    }
    await dynamic.refreshRoutes()
    finish.resolve()
    await expect(loading).rejects.toThrow('蓝图工具绑定已改变')
    expect(runtime.isLoaded).toBe(false)
    navigation.items = [...TOOL_NAV.items]
    await dynamic.refreshRoutes()
    await runtime.reload()
    expect(runtime.isLoaded).toBe(true)
    expect(requests.slice(3).every(command => command.versionId === undefined)).toBe(true)
  })

  it('releases a late scenario when the published scene binding changes after reading the files', async () => {
    const navigation = {...TOOL_NAV, items: [...TOOL_NAV.items]}
    const started = deferred<void>(), finish = deferred<void>()
    const dataSet = DataSet.fromJson({scenarioId: 'S1', dataSetName: 'S1', tables: {}})
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const dynamic = createDynamicRouter({router, pageComponent: DummyPage, applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => navigation, readPageFile: async command => command.fileName === 'rule.json' ? '[]' : '',
      loadScenario: async () => {started.resolve(); await finish.promise; return dataSet},
    })
    await dynamic.registerRoutes()
    await router.push('/apps/APP/__page/orders-node?scenarioId=S1')
    const runtime = dynamic.getPageRuntime(router.currentRoute.value)
    if (!runtime) throw new Error('missing runtime')
    const loading = runtime.load()
    await started.promise
    navigation.items = navigation.items.map(item => {
      if (item.id !== 'orders-node' || !item.tool) return item
      return {...item, blueprintScenarioId: 'S2'}
    })
    await dynamic.refreshRoutes()
    finish.resolve()
    await expect(loading).rejects.toThrow('蓝图工具绑定已改变')
    expect(dataSet.destroyed).toBe(true)
    expect(runtime.isLoaded).toBe(false)
  })

  it('reopens a node after its blueprint acquires an explicit scene binding', async () => {
    const navigation = {...TOOL_NAV, items: [...TOOL_NAV.items]}
    const {router, dynamic} = await setup(navigation)
    const path = '/apps/APP/__page/orders-node?scenarioId=S1'
    await router.push(path)
    const previous = dynamic.getPageRuntime(router.currentRoute.value)
    if (!previous) throw new Error('missing original runtime')
    await previous.load()
    navigation.items = navigation.items.map(item => item.id === 'orders-node' ? {...item, blueprintScenarioId: 'S1'} : item)
    await dynamic.refreshRoutes()
    await router.push('/apps/APP/__page/orders-node-2')
    await router.push(path)
    const reopened = dynamic.getPageRuntime(router.currentRoute.value)
    if (!reopened) throw new Error('missing rebound runtime')
    expect(reopened).not.toBe(previous)
    await reopened.load()
    expect(reopened.getDataSet('S1')?.scenarioId).toBe('S1')
    expect(previous.destroyed).toBe(false)
  })

  it('reloads the latest files in the retained instance and rejects changed tool identity', async () => {
    const navigation: RuntimeNavigation = { ...TOOL_NAV, items: [...TOOL_NAV.items] }
    const { router, dynamic, requests } = await setup(navigation)
    await router.push('/apps/APP/__page/orders-node?scenarioId=S1')
    const current = dynamic.getPageRuntime(router.currentRoute.value)
    if (!current) throw new Error('missing runtime')
    await current.load()
    const before = current.getDataSet('S1')
    current.markConfigPending()
    await dynamic.refreshRoutes()
    await current.reload()
    expect(current.configPending).toBe(false)
    expect(current.getDataSet('S1')).not.toBe(before)
    expect(requests.slice(-3).every(command => command.versionId === undefined)).toBe(true)
    navigation.items = navigation.items.filter(item => item.id !== 'orders-node')
    current.markConfigPending()
    await dynamic.refreshRoutes()
    await expect(current.reload()).rejects.toThrow('蓝图工具绑定已改变')
    expect(current.configPending).toBe(true)
    expect(requests).toHaveLength(6)
  })

  it('keeps native and iframe routing separate from config assembly', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { title: 'App', childPlacement: 'header', items: [
      { id: 'dashboard', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' },
      { id: 'docs', title: 'Docs', itemKind: 'link', linkTarget: 'iframe', path: 'https://example.com/docs' },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage, loadNavigation: async () => navigation,
      applicationPathPrefix: '/apps/:projectId', componentMap: { '/dashboard': DummyPage } })
    await dynamic.registerRoutes()
    const host = router.getRoutes().find(route => route.path === '/apps/:projectId/dashboard')
    expect(host?.meta['type']).toBe('system-page')
    expect(host?.meta).not.toHaveProperty('nodeId')
    await router.push('/apps/APP/dashboard')
    expect(router.currentRoute.value.meta['nodeId']).toBe('dashboard')
    expect(router.getRoutes().find(route => route.name === 'nav-docs')?.meta['linkUrl']).toBe('https://example.com/docs')
    expect(dynamic.getPageRuntimeNames()).toEqual([])
  })

  it('renames a business route parameter that collides with the application scope', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { title: 'App', childPlacement: 'header', items: [
      { id: 'overview', title: 'Overview', itemKind: 'system-page', path: '/bid/projects/:projectId/overview' },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage, loadNavigation: async () => navigation,
      applicationPathPrefix: '/apps/:projectId', componentMap: { '/bid/projects/:projectId/overview': DummyPage } })
    await dynamic.registerRoutes()
    const host = router.getRoutes().find(route => route.path.includes('/bid/projects/:businessProjectId/overview'))
    expect(host?.path).toBe('/apps/:projectId/bid/projects/:businessProjectId/overview')
    await router.push('/apps/APP/bid/projects/BID-1/overview')
    expect(router.currentRoute.value.params).toMatchObject({projectId: 'APP', businessProjectId: 'BID-1'})
  })

  it('uses one path host and resolves the selected same-path system-page owner per navigation', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'view-one', title: 'View One', description: 'First description', icon: 'first-icon', permissionMode: 'none',
        itemKind: 'system-page', path: '/shared?view=one', tool: { projectId: 'APP', pageId: 'page-one' } },
      { id: 'view-two', title: 'View Two', description: 'Second description', icon: 'second-icon', permissionMode: 'masked',
        itemKind: 'system-page', path: '/shared?view=two', tool: { projectId: 'APP', pageId: 'page-two' } },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': DummyPage } })

    await dynamic.registerRoutes()
    const hosts = router.getRoutes().filter(route => route.path === '/apps/:projectId/shared')
    await router.push('/apps/APP/shared?view=two')

    expect(hosts).toHaveLength(1)
    expect(hosts[0]?.meta).not.toHaveProperty('nodeId')
    expect(hosts[0]?.meta).not.toHaveProperty('title')
    expect(router.currentRoute.value.meta['nodeId']).toBe('view-two')
    expect(router.currentRoute.value.meta['title']).toBe('View Two')
    expect(router.currentRoute.value.meta).toMatchObject({
      pageId: 'page-two',
      description: 'Second description',
      icon: 'second-icon',
      permissionMode: 'masked',
    })
  })

  it('uses identity hosts for mapped page-kind owners as well as system-page owners', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'page-one', title: 'Page One', itemKind: 'page', path: '/shared?view=one', tool: { projectId: 'APP', pageId: 'tool-one' } },
      { id: 'page-two', title: 'Page Two', itemKind: 'page', path: '/shared?view=two', tool: { projectId: 'APP', pageId: 'tool-two' } },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': DummyPage } })

    await dynamic.registerRoutes()
    const hosts = router.getRoutes().filter(route => route.meta['systemPageIdentityHost'] === true)
    await router.push('/apps/APP/shared?view=two&__sparkNavigationId=page-two')

    expect(hosts).toHaveLength(1)
    expect(router.currentRoute.value.meta['nodeId']).toBe('page-two')
    expect(router.currentRoute.value.meta['pageId']).toBe('tool-two')
  })

  it('requires every explicit target query value even when an owner marker is present', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'scenario-view', title: 'Scenario View', itemKind: 'system-page', path: '/shared?scenarioId=S1' },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': DummyPage } })
    await dynamic.registerRoutes()

    await router.push('/apps/APP/shared?__sparkNavigationId=scenario-view')

    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    await router.push('/apps/APP/shared')
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
  })

  it('rejects an application marker when the route project differs from the committed navigation project', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { id: 'root', projectId: 'APP-A', title: 'App A', childPlacement: 'header', items: [
      { id: 'application-view', title: 'Application View', itemKind: 'system-page', path: '/shared' },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': DummyPage } })
    await dynamic.registerRoutes()

    await router.push('/apps/APP-B/shared?__sparkNavigationId=application-view')
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    expect(router.currentRoute.value.meta).not.toHaveProperty('nodeId')

    await router.push('/apps/APP-A/shared?__sparkNavigationId=application-view')
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('resolved')
    expect(router.currentRoute.value.meta['nodeId']).toBe('application-view')

    const unscopedRouter = createRouter({ history: createMemoryHistory(), routes: [] })
    const unscopedNavigation: RuntimeNavigation = { id: 'catalog', title: 'Catalog', childPlacement: 'header', items: [
      { id: 'catalog-view', title: 'Catalog View', itemKind: 'system-page', path: '/shared' },
    ] }
    const unscopedDynamic = createDynamicRouter({ router: unscopedRouter, pageComponent: DummyPage,
      loadNavigation: async () => unscopedNavigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': DummyPage } })
    await unscopedDynamic.registerRoutes()
    await unscopedRouter.push('/apps/APP-B/shared?__sparkNavigationId=catalog-view')
    expect(unscopedRouter.currentRoute.value.meta['systemPageIdentityState']).toBe('resolved')
  })

  it('treats question marks after a target hash as hash text rather than configured query', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'hash-view', title: 'Hash View', itemKind: 'system-page', path: '/shared#details?mode=A' },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': DummyPage } })
    await dynamic.registerRoutes()

    await router.push('/apps/APP/shared?__sparkNavigationId=hash-view#details?mode=A')

    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('resolved')
    expect(router.currentRoute.value.hash).toBe('#details?mode=A')
  })

  it('rejects system-page targets that already use the reserved identity query key', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'forged-view', title: 'Forged View', itemKind: 'system-page', path: '/shared?__sparkNavigationId=other' },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': DummyPage } })

    await expect(dynamic.registerRoutes()).rejects.toThrow('系统页面目标使用保留身份参数：forged-view')
    expect(router.getRoutes().some(route => route.path === '/apps/:projectId/shared')).toBe(false)
  })

  it('shows an identity error and mounts no business page for ambiguous or invalid markers', async () => {
    let businessMounts = 0
    const BusinessPage = defineComponent({
      name: 'BusinessPage',
      setup() {
        businessMounts++
        return () => h('div', 'business-page')
      },
    })
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'view-one', title: 'View One', itemKind: 'system-page', path: '/shared?view=one' },
      { id: 'view-two', title: 'View Two', itemKind: 'system-page', path: '/shared?view=two' },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': BusinessPage } })
    const App = defineComponent({ setup: () => () => h(RouterView) })
    await dynamic.registerRoutes()
    await router.push('/apps/APP/shared?__sparkNavigationId=missing')
    const wrapper = mount(App, { global: { plugins: [router] } })

    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    expect(wrapper.text()).toContain('请从导航菜单重新选择')
    expect(wrapper.text()).not.toContain('business-page')
    expect(businessMounts).toBe(0)

    for (const path of [
      '/apps/APP/shared?view=one&__sparkNavigationId=view-two',
      '/apps/APP/shared?__sparkNavigationId=view-one&__sparkNavigationId=view-two',
      '/apps/APP/shared?unrelated=value',
    ]) {
      await router.push(path)
      await nextTick()
      expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
      expect(businessMounts).toBe(0)
    }
    wrapper.unmount()
  })

  it('shows a neutral switching state instead of the identity error while the application scope switches', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'view-one', title: 'View One', itemKind: 'system-page', path: '/shared' },
    ] }
    const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
      loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
      componentMap: { '/shared': defineComponent({ setup: () => () => h('div', 'business-page') }) } })
    const App = defineComponent({ setup: () => () => h(RouterView) })
    await dynamic.registerRoutes()
    await router.push('/apps/APP/shared')
    const wrapper = mount(App, { global: { plugins: [router] } })
    expect(wrapper.text()).toContain('business-page')

    dynamic.resetSystemPageInstances()
    await nextTick()
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    expect(wrapper.find('[role="status"]').text()).toContain('正在切换应用')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('business-page')

    await dynamic.refreshRoutes()
    await nextTick()
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.find('[role="alert"]').text()).toContain('原页面身份已失效')
    wrapper.unmount()
  })

  it('restores the formal route after a failed refresh and drops a manually attached alias', async () => {
    const Login = defineComponent({ name: 'LoginPage', template: '<div />' })
    const Other = defineComponent({ name: 'OtherPage', template: '<div />' })
    let navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'login', title: 'Login', itemKind: 'system-page', path: '/login' },
    ] }
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({
      router,
      readPageFile: async () => '',
      pageComponent: DummyPage,
      componentMap: { '/login': Login, '/other': Other },
      loadNavigation: async () => navigation,
      loadScenario: async ({ scenarioId }) => DataSet.fromJson({ scenarioId, dataSetName: scenarioId, tables: {} }),
    })
    await dynamic.registerRoutes()
    const formal = router.getRoutes().find(route => route.path.endsWith('/login') && route.aliasOf === undefined)
    expect(formal?.name).toBeTypeOf('string')
    router.addRoute({ path: formal!.path, name: formal!.name!, component: Login, alias: '/legacy-login' })
    expect(router.getRoutes().some(route => route.path === '/legacy-login')).toBe(true)

    navigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
      { id: 'other', title: 'Other', itemKind: 'system-page', path: '/other?__sparkNavigationId=blocked' },
    ] }
    await expect(dynamic.refreshRoutes()).rejects.toThrow('系统页面目标使用保留身份参数')
    expect(router.getRoutes().some(route => route.path === '/legacy-login')).toBe(false)
    expect(router.getRoutes().some(route => route.aliasOf !== undefined)).toBe(false)
    expect(router.getRoutes().some(route => route.path.endsWith('/login'))).toBe(true)
  })
})

const scenarioBoundary = vi.hoisted(() => ({load: vi.fn()}))
vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/data-space/runtime')>(),
  loadLowcodeRuntimeScenario: scenarioBoundary.load,
}))

describe('system page main scenario admission', () => {
  it.each([
    {name: 'authorized matching scene', registered: 'FORM-A', companion: undefined, expected: 'FORM-A', reads: ['FORM-A']},
    {name: 'different authorized scene', registered: 'FORM-B', companion: undefined, expected: 'FORM-A', reads: []},
    {name: 'missing scene with URL field', registered: undefined, companion: undefined, expected: 'FORM-A', reads: []},
    {name: 'explicit companion scene', registered: 'FORM-A', companion: 'FORM-C', expected: 'FORM-C', reads: ['FORM-C']},
    {name: 'different companion scene', registered: 'FORM-A', companion: 'FORM-D', expected: 'FORM-C', reads: []},
  ])('admits only the declared main scene for $name', async ({registered, companion, expected, reads}) => {
    expect(getSystemPageIdentityCompanions().some(item => item.hostPath.length > 0)).toBe(true)
    scenarioBoundary.load.mockReset()
    scenarioBoundary.load.mockImplementation(async ({scenarioId}: {scenarioId: string}) => {
      const dataSet = DataSet.fromJson({scenarioId, tables: {Items: {
        resourceType: 'static-data', resourceId: 'array', modelBinding: {modelId: 'ITEMS-MODEL', modelName: 'Items'},
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}], views: {default: {autoLoad: false}},
      }}})
      const view = dataSet.getView('Items')!
      view.bindQueryExecutor(new DataViewArrayQuery(view, [], () => {}))
      return dataSet
    })
    const page = defineComponent({
      setup() {
        const state = useFeaturePageRuntime({scenarioId: expected, modelName: 'Items', componentType: 'feature-scenario-probe', title: '验证页'})
        return () => h('main', state.ready.value ? 'READY' : state.error.value || 'LOADING')
      },
    })
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const dynamic = createDynamicRouter({
      router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
      componentMap: {'/main': page, '/companion': page},
      systemPageIdentityCompanions: companion === undefined ? [] : [{path: '/companion', hostPath: '/main', scenarioId: companion}],
      loadNavigation: async () => ({id: 'ROOT', projectId: 'APP', title: 'APP', childPlacement: 'header',
        items: [{id: 'NODE', title: '该用户的正式入口', itemKind: 'system-page', path: '/main',
          ...(registered === undefined ? {} : {blueprintScenarioId: registered})}]})
    })
    await dynamic.registerRoutes()
    const path = `/apps/APP/${companion === undefined ? 'main' : 'companion'}`
    await router.push(`${path}?scenarioId=FORM-A&__sparkNavigationId=NODE`)
    const verify = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!verify) throw new Error('缺少已授权原生宿主实例')
    const wrapper = mount(verify.view, {global: {plugins: [router]}})
    try {
      await vi.waitFor(() => expect(wrapper.text()).not.toBe('LOADING'))
      expect(scenarioBoundary.load.mock.calls.map(([input]) => input.scenarioId)).toEqual(reads)
      if (companion !== undefined) expect(router.currentRoute.value.meta).toMatchObject({
        nodeId: 'NODE', blueprintScenarioId: registered, companionScenarioId: companion,
      })
      if (reads.length > 0) expect(wrapper.text()).toBe('READY')
      else expect(wrapper.text()).toContain('主场景')
    } finally {
      wrapper.unmount()
      dynamic.closeSystemPageInstance(verify.instanceId)
    }
  })
})

it('retains the separately registered scene for the flow workbench identity companion', () => {
  expect(getSystemPageIdentityCompanions().find(item => item.path.endsWith('/flow-workbench-todo-panel'))).toMatchObject({
    hostPath: '/features/system/flow-monitor/ui/flow-monitor-page', scenarioId: 'A5BADCEE11D2438CB9E75C2453A220A6',
  })
})


it('leaves the initial URL to Vue Router when public root exists during first registration', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  const replace = vi.spyOn(router, 'replace')
  const loadNavigation = vi.fn(async () => TOOL_NAV)
  const dynamic = createDynamicRouter({
    router, pageComponent: DummyPage, loadNavigation, isAuthenticated: () => false,
    preAuthNavTree: { ...PRE_AUTH_NAV, items: [
      { id: 'public-home', title: 'Public', itemKind: 'system-page', path: '/' }, ...PRE_AUTH_NAV.items,
    ] },
    componentMap: { '/': DummyPage, '/login': DummyPage, '/demo/template-dsl': DummyPage },
  })

  await dynamic.registerRoutes()

  expect(router.currentRoute.value).toBe(START_LOCATION)
  expect(replace).not.toHaveBeenCalled()
  expect(loadNavigation).not.toHaveBeenCalled()
  await router.push('/login?source=direct#login')
  expect(router.currentRoute.value.fullPath).toBe('/login?source=direct#login')
  expect(router.currentRoute.value.meta['nodeId']).toBe('login')
})

it.each([
  ['/shared?view=one', '', false],
  ['/shared?view=one&key=K', '', false],
  ['/shared?view=one', '&__sparkNavigationId=view-one', true],
  ['/shared?view=two', '', true],
] as const)('rechecks refreshed owners for %s with marker %s', async (path, marker, retained) => {
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  let navigation: RuntimeNavigation = { id: 'root', projectId: 'APP', title: 'App', childPlacement: 'header', items: [
    { id: 'view-one', title: 'One', itemKind: 'system-page', path: '/shared?view=one', tool: { projectId: 'APP', pageId: 'one' } },
  ] }
  const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
    loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
    componentMap: { '/shared': DummyPage } })
  await dynamic.registerRoutes()
  await router.push(`/apps/APP/shared?view=one&key=K${marker}`)
  const current = router.currentRoute.value
  const snapshot = { ...current, meta: { ...current.meta } }
  const original = dynamic.getSystemPageInstance(current)
  expect(original).toBeDefined()
  navigation = { ...navigation, items: [...navigation.items,
    { id: 'view-two', title: 'Two', itemKind: 'system-page', path, tool: { projectId: 'APP', pageId: 'two' } },
  ] }
  await dynamic.refreshRoutes()
  expect(router.currentRoute.value.meta['nodeId']).toBe(retained ? 'view-one' : undefined)
  expect(Boolean(dynamic.getSystemPageInstance(snapshot))).toBe(retained)
})

it.each([
  ['view=one&key=0&flag=false', true],
  ['view=two&key=0', false],
  ['view=one&view=two', false],
  ['view=one&view=one', false],
  ['view=one&__sparkNavigationId=other', false],
  ['key=0', false],
] as const)('checks fixed parameters from a configuration route before opening a native page: %s', async (query, allowed) => {
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  const navigation: RuntimeNavigation = { ...TOOL_NAV, items: [...TOOL_NAV.items,
    { id: 'native', title: 'Native', itemKind: 'system-page', path: '/shared?view=one' },
  ] }
  const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
    loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
    componentMap: { '/shared': DummyPage } })
  await dynamic.registerRoutes()
  await router.push('/apps/APP/__page/orders-node?scenarioId=S1')
  expect(router.currentRoute.value.meta['type']).toBe('config-page')
  await router.push(`/apps/APP/shared?__sparkNavigationId=native&${query}`)
  const target = router.currentRoute.value
  expect(target.meta['nodeId']).toBe(allowed ? 'native' : undefined)
  expect(Boolean(dynamic.getSystemPageInstance(target))).toBe(allowed)
  if (allowed) expect(target.query).toMatchObject({ view: 'one', key: '0', flag: 'false' })
})

it.each(['one', 'two', 'redirect'])('continues native navigation only on original admission: %s', async mode => {
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  const navigation: RuntimeNavigation = { ...TOOL_NAV, items: [...TOOL_NAV.items,
    { id: 'native', title: 'Native', itemKind: 'system-page', path: '/shared?view=one' },
  ] }
  const dynamic = createDynamicRouter({ router, pageComponent: DummyPage,
    loadNavigation: async () => navigation, applicationPathPrefix: '/apps/:projectId',
    componentMap: { '/shared': DummyPage } })
  await dynamic.registerRoutes()
  await router.push('/apps/APP/__page/orders-node?scenarioId=S1')
  if (mode === 'redirect') router.beforeEach(to => to.query['key'] === '42' ? {path: to.path, query: {...to.query, key: '1'}} : true)
  const {ds,view,ctx,service} = await navigationFixture('A/B&key=1')
  const actionRouter = buildActionRouter(router)
  ctx.getRouter = () => actionRouter
  try {
    const path = `/apps/APP/shared?__sparkNavigationId=native&view=${mode === 'two' ? 'two' : 'one'}&key={id}&name={name}`
    await executeActionDescriptor({action:'navigate',path,then:{action:'show-message',message:'done'}},ctx,{eventArgs:[view.rows[1]]})
    const target = router.currentRoute.value
    expect(target.query).toMatchObject({key: mode === 'redirect' ? '1' : '42', name:'A/B&key=1'})
    expect(Boolean(dynamic.getSystemPageInstance(target))).toBe(mode !== 'two')
    if (mode === 'one') expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
    else expect(service.showMessage).not.toHaveBeenCalledWith('done',expect.anything())
  } finally { ds.destroy() }
})
