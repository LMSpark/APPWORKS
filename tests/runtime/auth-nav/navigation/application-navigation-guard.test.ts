import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, createWebHistory, isNavigationFailure, NavigationFailureType, RouterView, useRoute, type RouteLocationNormalized, type Router } from 'vue-router'
import { HttpClientBase, type HttpResponse, type RequestConfig } from '@spark-appworks/spark-utils'
import { LowcodeApi } from '@/platform-adapters/api'
import { SYSTEM_PAGE_NAVIGATION_ID_QUERY, type RuntimeNavigation, type RuntimePageNavigationReceipt } from '@spark-appworks/spark-app'
import { SparkData } from '@spark-appworks/spark-data'
import { PAGE_TOOL_FILE_NAMES, PageRuntime } from '@spark-appworks/spark-project-model'
import { SparkPageRenderer } from '@spark-appworks/spark-component'
import type { LowcodeApplicationSelectionReceipt } from '@/platform-adapters/api'
import { createDynamicRouter, type DynamicRouterOptions } from '../../../../packages/spark-app/src/router/dynamic'
import type { BusinessHomeCandidate } from '@/platform-adapters/application-access/lowcode-navigation'
import { setDynamicRouter } from '../../../../packages/spark-app/src/navigation/nav-access'
import { captureEnterpriseLandingNavigation, ApplicationNavigationGuard, pushApplicationBusinessHome, replaceEnterpriseDefaultApplication } from '@/services/application-entry/application-navigation-guard'
import { activateLowcodeApplication, enterLowcodeApplicationCatalog } from '@/platform-adapters/application-access/lowcode-application-entry'

type GuardPrincipal = { enterpriseName: string; applicationId: string | null }
type BeforeAppCommit = Parameters<typeof activateLowcodeApplication>[2]
type GuardTestState = {
  loggedIn: boolean
  principal: GuardPrincipal | null
  receiptError: Error | null
  cancelPendingSelection: () => void
  activation: (applicationId: string, signal?: AbortSignal, beforeCommit?: BeforeAppCommit) => Promise<LowcodeApplicationSelectionReceipt>
  catalog: () => LowcodeApplicationSelectionReceipt
  makeReceipt: () => LowcodeApplicationSelectionReceipt
}

const testState = vi.hoisted((): GuardTestState => ({
  loggedIn: true,
  principal: { enterpriseName: 'acme', applicationId: 'APP-A' },
  receiptError: null,
  cancelPendingSelection: vi.fn(),
  makeReceipt: () => ({ assertCurrent() {
    if (testState.receiptError !== null) throw testState.receiptError
  } }),
  activation: async (applicationId, signal, beforeCommit) => {
    signal?.throwIfAborted()
    beforeCommit?.({id: applicationId, appType: '4'})
    testState.principal = { enterpriseName: 'acme', applicationId }
    return testState.makeReceipt()
  },
  catalog: () => {
    testState.principal = { enterpriseName: 'acme', applicationId: null }
    return testState.makeReceipt()
  },
}))

vi.mock('@/platform-adapters/lowcode-http', () => ({
  lowcodeApi: { platform: { captureAuthenticationScope: () => () => testState.loggedIn, cancelPendingApplicationSelection: () => testState.cancelPendingSelection() } },
  hasLowcodeSession: () => testState.loggedIn,
  readLowcodePrincipal: () => testState.principal,
}))
vi.mock('@/platform-adapters/application-access/lowcode-application-entry', () => ({
  activateLowcodeApplication: vi.fn(async (applicationId: string, signal?: AbortSignal, beforeCommit?: BeforeAppCommit) => {
    return testState.activation(applicationId, signal, beforeCommit)
  }),
  enterLowcodeApplicationCatalog: vi.fn(() => testState.catalog()),
}))

const page = defineComponent({ setup: () => () => h('div', 'page') })

function navigationFor(projectId: string): RuntimeNavigation {
  return {
    id: 'root', title: 'Root', projectId, homePath: '/dashboard', childPlacement: 'header',
    items: [{ id: 'dashboard', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' }],
  }
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

const platformNavigation: RuntimeNavigation = {
  id: 'platform', title: 'Platform', homePath: '/audit', childPlacement: 'header',
  items: [{ id: 'audit', title: 'Audit', itemKind: 'system-page', path: '/audit' }],
}

type TestPageRuntimeOptions = Pick<DynamicRouterOptions, 'resolvePageNavigationReceipt' | 'loadScenario' | 'pageComponent'>
type GuardFixtureOptions = Partial<TestPageRuntimeOptions> & Readonly<{requiresStartupLogin?: boolean; formalRefreshRecovery?: boolean}>

async function createGuardRouter(withPlatformNavigation = false, history = createMemoryHistory(), options: GuardFixtureOptions = {}) {
  const {requiresStartupLogin = false, formalRefreshRecovery = false, ...runtime} = options
  const router = createRouter({ history, routes: [
    { path: '/', component: page },
    { path: '/login', component: page },
    { path: '/about', component: page },
    { path: '/platform', component: page },
  ] })
  let loadNavigation: () => Promise<RuntimeNavigation> = async () => navigationFor(testState.principal?.applicationId ?? 'homepage')
  let readBusinessHomeCandidates: (tree: RuntimeNavigation) => readonly BusinessHomeCandidate[] = () => []
  const reportRecovery = vi.fn()
  const guard = new ApplicationNavigationGuard({
    router,
    reportRecovery,
    publicPaths: new Set(['/','/login','/about']),
    publicHomePath: '/',
    requiresStartupLogin,
    isPlatformWorkspacePath: (path) => path === '/platform' || path.startsWith('/platform/'),
    readBusinessHomeCandidates: tree => readBusinessHomeCandidates(tree),
  })
  const dynamic = createDynamicRouter({
    router,
    pageComponent: page,
    applicationPathPrefix: '/apps/:projectId',
    loadNavigation: () => loadNavigation(),
    componentMap: { '/dashboard': page, '/audit': page, '/app-list': page },
    ...runtime,
    ...(formalRefreshRecovery ? {
      readNavigationScope: () => ({projectId: testState.principal?.applicationId ?? 'homepage', scopeKey: 'fixture-session'}),
      captureDeniedNavigationRecovery: () => guard.captureDeniedApplicationRecovery(),
    } : {}),
    ...(withPlatformNavigation ? {
      loadPlatformNavigation: () => Promise.resolve(platformNavigation),
      isPlatformNavigationEnabled: () => testState.loggedIn,
      platformPathPrefix: '/platform',
    } : {}),
  })
  await dynamic.registerRoutes()
  setDynamicRouter(dynamic)
  const errors: unknown[] = []
  router.onError((error) => errors.push(error))
  guard.installRouteSubmission()
  router.beforeEach((to, from) => guard.resolve(to, from))
  router.beforeResolve((to) => guard.commit(to))
  return {
    router,
    dynamic,
    errors,
    reportRecovery,
    setLoadNavigation(loader: () => Promise<RuntimeNavigation>) { loadNavigation = loader },
    setReadBusinessHomeCandidates(reader: typeof readBusinessHomeCandidates) {readBusinessHomeCandidates = reader},
  }
}

const historyCleanups: Array<() => void> = []

function createBrowserHistoryFixture() {
  window.history.replaceState(null, '', '/')
  const history = createWebHistory()
  historyCleanups.push(() => {
    history.destroy()
    window.history.replaceState(null, '', '/')
  })
  return history
}

class ScopeHttpClient extends HttpClientBase {
  protected override async executeRequest(_config: RequestConfig): Promise<HttpResponse<unknown>> {
    return { data: null, status: 200, statusText: 'OK', headers: {} }
  }
}

class ScopeStorage {
  readonly #values = new Map<string, string>()
  getItem(key: string): string | null { return this.#values.get(key) ?? null }
  setItem(key: string, value: string): void { this.#values.set(key, value) }
  removeItem(key: string): void { this.#values.delete(key) }
}

const scopeApi = new LowcodeApi({ http: new ScopeHttpClient(), sessionStorage: new ScopeStorage() })

function rememberSession(api = scopeApi): void {
  api.session.save({
    accessToken: 'fixture-access', refreshToken: 'fixture-refresh',
    accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
    identity: { userId: 'USER-1', account: 'fixture', displayName: 'fixture', enterpriseId: 'TENANT-1',
      enterpriseShortName: 'acme', role: null, raw: {} },
    enterprise: { id: 'TENANT-1', name: 'acme', code: 'acme', shortName: 'acme', shortCode: 'acme', raw: {} },
  })
}

function rememberApplication(applicationId: string): void {
  testState.principal = { enterpriseName: 'acme', applicationId }
  scopeApi.application.save({
    application: { id: applicationId, code: applicationId, name: applicationId, description: '',
      enterpriseId: 'OWNER-1', enterpriseShortName: 'owner', isDefault: false },
    navigationRootId: `ROOT-${applicationId}`,
  })
}

function completeActivation(
  applicationId: string,
  signal?: AbortSignal,
  beforeCommit?: BeforeAppCommit,
): LowcodeApplicationSelectionReceipt {
  signal?.throwIfAborted()
  beforeCommit?.({id: applicationId, appType: '4'})
  rememberApplication(applicationId)
  return testState.makeReceipt()
}

function holdActivation(applicationId: string) {
  const started = deferred<void>()
  let settle: (() => void) | undefined
  testState.activation = (id, signal, beforeCommit) => new Promise((resolve, reject) => {
    const fail = () => reject(signal?.reason ?? new Error('应用选择已取消'))
    if (id !== applicationId) {
      resolve(completeActivation(id, signal, beforeCommit))
      return
    }
    if (signal?.aborted) {
      fail()
      return
    }
    signal?.addEventListener('abort', fail, { once: true })
    started.resolve()
    settle = () => {
      if (signal?.aborted) return
      resolve(completeActivation(id, signal, beforeCommit))
    }
  })
  return { started: started.promise, release() { settle?.() } }
}

function holdFirstAssembly(setLoadNavigation: (loader: () => Promise<RuntimeNavigation>) => void) {
  const started = deferred<void>()
  const gate = deferred<RuntimeNavigation>()
  let held = false
  setLoadNavigation(() => {
    if (!held) {
      held = true
      started.resolve()
      return gate.promise
    }
    return Promise.resolve(navigationFor(testState.principal?.applicationId ?? 'homepage'))
  })
  return { started: started.promise, release(navigation: RuntimeNavigation) { gate.resolve(navigation) } }
}

afterEach(() => {
  historyCleanups.splice(0).forEach(cleanup => cleanup())
  scopeApi.session.clear()
  scopeApi.application.clear()
  testState.loggedIn = true
  testState.principal = { enterpriseName: 'acme', applicationId: 'APP-A' }
  testState.receiptError = null
  testState.activation = async (applicationId, signal, beforeCommit) => {
    signal?.throwIfAborted()
    beforeCommit?.({id: applicationId, appType: '4'})
    testState.principal = { enterpriseName: 'acme', applicationId }
    return testState.makeReceipt()
  }
  testState.catalog = () => {
    testState.principal = { enterpriseName: 'acme', applicationId: null }
    return testState.makeReceipt()
  }
  vi.clearAllMocks()
})

describe('ApplicationNavigationGuard', () => {
  it('leaves a denied open application using the authorized enterprise directory', async () => {
    const {router, dynamic, setLoadNavigation} = await createGuardRouter(false, createBrowserHistoryFixture(), {formalRefreshRecovery: true})
    await router.push('/apps/APP-A/dashboard')
    const original = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!original) throw Error('缺少原系统页实例')
    const denial = Object.assign(new Error('当前应用的正式导航入口不可用'), {deniedNavigationProjectId: 'APP-A'})
    const queried: string[] = []
    setLoadNavigation(async () => {
      const current = testState.principal?.applicationId ?? 'homepage'
      queried.push(current)
      if (current === 'APP-A') throw denial
      return {...navigationFor(current), items: [{id: 'apps', title: '应用目录', itemKind: 'system-page', path: '/app-list'}]}
    })
    await expect(dynamic.refreshRoutes()).rejects.toBe(denial)
    expect(router.currentRoute.value.path).toBe('/apps/homepage/app-list')
    expect(router.options.history.location).toBe(router.currentRoute.value.fullPath)
    expect(router.options.history.state['back']).toBeNull()
    expect(testState.principal?.applicationId).toBeNull()
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('homepage')
    expect(dynamic.getSystemPageInstanceById(original.instanceId)).toBeUndefined()
    expect(queried).toEqual(['APP-A', 'homepage'])
  })

  it('does not reopen the denied application if the enterprise directory cannot be read', async () => {
    const {router, dynamic, setLoadNavigation} = await createGuardRouter(false, createMemoryHistory(), {formalRefreshRecovery: true})
    await router.push('/apps/APP-A/dashboard')
    const denial = Object.assign(new Error('当前应用的正式导航入口不可用'), {deniedNavigationProjectId: 'APP-A'})
    const catalogError = Error('企业目录读取失败')
    const queried: string[] = []
    setLoadNavigation(async () => {
      const current = testState.principal?.applicationId ?? 'homepage'
      queried.push(current)
      throw current === 'APP-A' ? denial : catalogError
    })
    await expect(dynamic.refreshRoutes()).rejects.toMatchObject({errors: [denial, catalogError]})
    expect(testState.principal?.applicationId).toBeNull()
    expect(dynamic.getApplicationNavTree()).toBeNull()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
    expect(queried).toEqual(['APP-A', 'homepage'])
  })

  it('does not overwrite a later application chosen while the denied application directory is loading', async () => {
    const {router, dynamic, setLoadNavigation} = await createGuardRouter(false, createMemoryHistory(), {formalRefreshRecovery: true})
    await router.push('/apps/APP-A/dashboard')
    const denial = Object.assign(Error('当前应用的正式导航入口不可用'), {deniedNavigationProjectId: 'APP-A'})
    const started = deferred<void>(), catalog = deferred<RuntimeNavigation>()
    setLoadNavigation(async () => {
      const projectId = testState.principal?.applicationId
      if (projectId === 'APP-A') throw denial
      if (projectId === 'APP-B') return navigationFor(projectId)
      started.resolve()
      return catalog.promise
    })
    const rejected = expect(dynamic.refreshRoutes()).rejects.toBe(denial)
    await started.promise
    await router.push('/apps/APP-B/dashboard')
    catalog.resolve({...navigationFor('homepage'), items: [{id: 'apps', title: '应用目录', itemKind: 'system-page', path: '/app-list'}]})
    await rejected
    expect(testState.principal?.applicationId).toBe('APP-B')
    expect(router.currentRoute.value.path).toBe('/apps/APP-B/dashboard')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-B')
  })

  it.each(['temporary failure', 'different application denial', 'late denial'] as const)(
    'does not enter the directory for a %s', async mode => {
      const {router, dynamic, setLoadNavigation} = await createGuardRouter(false, createMemoryHistory(), {formalRefreshRecovery: true})
      await router.push('/apps/APP-A/dashboard')
      const original = dynamic.getSystemPageInstance(router.currentRoute.value)
      const pending = deferred<RuntimeNavigation>()
      const failure = Object.assign(Error('正式导航读取出错'), mode === 'temporary failure' ? {} :
        {deniedNavigationProjectId: mode === 'different application denial' ? 'APP-B' : 'APP-A'})
      setLoadNavigation(() => testState.principal?.applicationId === 'APP-B' ? Promise.resolve(navigationFor('APP-B')) : pending.promise)
      const checked = expect(dynamic.refreshRoutes()).rejects.toBe(failure)
      if (mode === 'late denial') await router.push('/apps/APP-B/dashboard')
      pending.reject(failure)
      await checked
      const projectId = mode === 'late denial' ? 'APP-B' : 'APP-A'
      expect(testState.principal?.applicationId).toBe(projectId)
      expect(router.currentRoute.value.path).toBe(`/apps/${projectId}/dashboard`)
      expect(dynamic.getApplicationNavTree()?.projectId).toBe(projectId)
      if (mode !== 'late denial') expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBe(original?.instanceId)
    },
  )

  it.each([['/', '/login'], ['/apps/APP-A/dashboard', '/login'], ['/login', '/login'], ['/about', '/about']])(
    'opens an appropriate public route for %s on recovered startup', async (initial, expected) => {
      testState.loggedIn = false
      const {router} = await createGuardRouter(false, undefined, {requiresStartupLogin:true})
      await router.push(initial)
      expect(router.currentRoute.value.path).toBe(expected)
      expect(activateLowcodeApplication).not.toHaveBeenCalled()
      await router.push('/about')
      await router.push('/')
      expect(router.currentRoute.value.path).toBe('/')
    },
  )
  it.each(['leaf', 'root'])('preserves back and forward entries on a cross-app %s push', async target => {
    const { router, dynamic, errors } = await createGuardRouter(false, createBrowserHistoryFixture())
    const source = '/apps/APP-A/dashboard?tab=original#source'
    const destination = '/apps/APP-B/dashboard?tab=target#destination'
    await router.push(source)
    const sourceLength = window.history.length
    await router.push(target === 'leaf' ? destination : '/apps/APP-B?tab=target#destination')
    expect(router.currentRoute.value.fullPath).toBe(destination)
    expect(testState.principal?.applicationId).toBe('APP-B')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-B')
    expect(window.history.length).toBe(sourceLength + 1)

    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(source))
    expect(testState.principal?.applicationId).toBe('APP-A')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
    expect(router.currentRoute.value.matched.length).toBeGreaterThan(0)

    router.forward()
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(destination))
    expect(testState.principal?.applicationId).toBe('APP-B')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-B')
    expect(window.history.length).toBe(sourceLength + 1)
    expect(errors).toEqual([])
  })

  it('keeps explicit cross-app navigation replacement limited to the current entry', async () => {
    const { router, dynamic } = await createGuardRouter(false, createBrowserHistoryFixture())
    const source = '/apps/APP-A/dashboard?step=one'
    await router.push(source)
    await router.push('/apps/APP-A/dashboard?step=two')
    const previousLength = window.history.length
    const destination = '/apps/APP-B/dashboard?step=three'
    await router.replace(destination)
    expect(router.currentRoute.value.fullPath).toBe(destination)
    expect(window.history.length).toBe(previousLength)

    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(source))
    expect(testState.principal?.applicationId).toBe('APP-A')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
  })

  it('preserves public and unauthenticated routing decisions', async () => {
    const { router } = await createGuardRouter()
    testState.loggedIn = false

    await router.push('/about')
    expect(router.currentRoute.value.path).toBe('/about')
    await router.push('/platform')
    expect(router.currentRoute.value.path).toBe('/')
    await router.push('/apps/APP-A/dashboard?view=private#section')
    expect(router.currentRoute.value.path).toBe('/')
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('keeps authenticated public utilities and redirects non-tenant paths home', async () => {
    const { router } = await createGuardRouter()

    await router.push('/about')
    expect(router.currentRoute.value.path).toBe('/about')
    await router.push('/not-tenant?source=direct#top')
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-A/dashboard')
  })

  it('enters the platform workspace from the catalog scope, leaving an active application first', async () => {
    const { router, dynamic } = await createGuardRouter(true)
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')

    await router.push('/platform/audit?tab=audit#list')
    expect(router.currentRoute.value.fullPath).toBe('/platform/audit?tab=audit#list')
    expect(vi.mocked(enterLowcodeApplicationCatalog)).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('homepage')
    expect(dynamic.getNavTree()?.id).toBe('platform')

    await router.push('/about')
    await router.push('/platform/audit')
    expect(router.currentRoute.value.path).toBe('/platform/audit')
    expect(vi.mocked(enterLowcodeApplicationCatalog)).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('returns from the platform workspace to the catalog by the committed application navigation owner', async () => {
    testState.principal = { enterpriseName: 'acme', applicationId: null }
    const { router, dynamic, errors } = await createGuardRouter(true)
    await router.push('/platform/audit')
    expect(router.currentRoute.value.path).toBe('/platform/audit')
    expect(dynamic.getNavTree()?.projectId).toBeUndefined()
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')

    await router.push('/apps/homepage/dashboard?from=platform')

    expect(router.currentRoute.value.fullPath).toBe('/apps/homepage/dashboard?from=platform')
    expect(dynamic.getNavTree()?.projectId).toBe('homepage')
    expect(vi.mocked(enterLowcodeApplicationCatalog)).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
    expect(errors).toEqual([])
  })

  it('does not select or refresh when the URL already matches the current application', async () => {
    const { router, dynamic } = await createGuardRouter()
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')

    await router.push('/apps/APP-A/dashboard?view=one#part')

    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-A/dashboard?view=one#part')
    expect(vi.mocked(activateLowcodeApplication)).not.toHaveBeenCalled()
    expect(vi.mocked(enterLowcodeApplicationCatalog)).not.toHaveBeenCalled()
    expect(testState.cancelPendingSelection).toHaveBeenCalledOnce()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('selects an application or catalog once and restores the original query/hash', async () => {
    const { router, dynamic } = await createGuardRouter()
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')

    await router.push('/apps/APP-B/dashboard?tab=reports#chart')
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/dashboard?tab=reports#chart')
    expect(vi.mocked(activateLowcodeApplication)).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()

    await router.push('/apps/homepage/dashboard?tab=catalog#top')
    expect(router.currentRoute.value.fullPath).toBe('/apps/homepage/dashboard?tab=catalog#top')
    expect(vi.mocked(enterLowcodeApplicationCatalog)).toHaveBeenCalledOnce()
    expect(testState.principal?.applicationId).toBeNull()
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('cancels an activation that completes after a newer same-app query navigation', async () => {
    const { router, dynamic } = await createGuardRouter()
    await router.push('/apps/APP-A/dashboard?before=activation')
    const originalInstance = dynamic.getSystemPageInstance(router.currentRoute.value)
    expect(originalInstance).toBeDefined()
    let releaseActivation: (() => void) | undefined
    testState.activation = (applicationId, signal) => new Promise((resolve, reject) => {
      releaseActivation = () => {
        if (signal?.aborted) {
          reject(signal.reason)
          return
        }
        testState.principal = { enterpriseName: 'acme', applicationId }
        resolve(testState.makeReceipt())
      }
    })
    const dispose = vi.spyOn(dynamic, 'disposePageRuntimes')
    const reset = vi.spyOn(dynamic, 'resetSystemPageInstances')
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')
    const oldNavigation = router.push('/apps/APP-B/dashboard?from=A#old')
    await vi.waitFor(() => expect(releaseActivation).toBeDefined())

    await router.push('/apps/APP-A/dashboard?from=B#current')
    releaseActivation?.()
    await oldNavigation

    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-A/dashboard?from=B#current')
    expect(testState.principal?.applicationId).toBe('APP-A')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
    expect(reset).not.toHaveBeenCalled()
    expect(dispose).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('reselects and refreshes when principal matches the route but the loaded navigation owner is stale', async () => {
    const { router, dynamic } = await createGuardRouter()
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')
    testState.principal = { enterpriseName: 'acme', applicationId: 'APP-B' }

    await router.push('/apps/APP-B/dashboard?view=latest#owner')

    expect(testState.principal?.applicationId).toBe('APP-B')
    expect(vi.mocked(activateLowcodeApplication)).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
    expect(dynamic.getNavTree()?.projectId).toBe('APP-B')
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/dashboard?view=latest#owner')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
  })

  it('restores the source and reports a wrong target navigation owner', async () => {
    const { router, dynamic, reportRecovery, setLoadNavigation } = await createGuardRouter()
    await router.push('/apps/APP-A/dashboard')
    const original = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
    const load = vi.fn(async () => navigationFor('APP-A'))
    setLoadNavigation(load)

    await router.push('/apps/APP-B/dashboard?view=wrong-owner')

    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-A/dashboard')
    expect(testState.principal?.applicationId).toBe('APP-A')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBeDefined()
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).not.toBe(original)
    expect(vi.mocked(activateLowcodeApplication).mock.calls.map(call => call[0])).toEqual(['APP-B', 'APP-A'])
    expect(load).toHaveBeenCalledTimes(2)
    expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({message: expect.stringContaining('归属不一致')}))
  })

  it('cancels a stale activation failure without forwarding it to Router onError', async () => {
    const { router, errors } = await createGuardRouter()
    let rejectActivation: ((reason: unknown) => void) | undefined
    const staleError = new Error('late activation failure')
    testState.activation = () => new Promise((_resolve, reject) => { rejectActivation = reject })
    const oldNavigation = router.push('/apps/APP-B/dashboard?from=A#old').then(
      () => undefined,
      (error: unknown) => error,
    )
    await vi.waitFor(() => expect(rejectActivation).toBeDefined())

    await router.push('/apps/APP-A/dashboard?from=B#current')
    rejectActivation?.(staleError)
    await oldNavigation

    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-A/dashboard?from=B#current')
    expect(errors).not.toContain(staleError)
  })

  it('does not redirect over a newer same-path query/hash after refresh completes', async () => {
    const { router, dynamic, setLoadNavigation } = await createGuardRouter()
    const oldRefresh = deferred<RuntimeNavigation>()
    const newRefresh = deferred<RuntimeNavigation>()
    let loadCount = 0
    setLoadNavigation(() => {
      loadCount += 1
      return loadCount === 1 ? oldRefresh.promise : newRefresh.promise
    })
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')
    const oldNavigation = router.push('/apps/APP-B/dashboard?from=A#old')
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())

    const newNavigation = router.push('/apps/APP-B/dashboard?from=B#current')
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2))
    oldRefresh.resolve(navigationFor('APP-A'))
    await oldNavigation
    newRefresh.resolve(navigationFor('APP-B'))
    await newNavigation

    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/dashboard?from=B#current')
    expect(dynamic.getNavTree()?.projectId).toBe('APP-B')
  })

  it('cancels a stale refresh failure instead of reporting it as a current route error', async () => {
    const { router, dynamic, errors, setLoadNavigation } = await createGuardRouter()
    const oldRefresh = deferred<RuntimeNavigation>()
    const newRefresh = deferred<RuntimeNavigation>()
    let loadCount = 0
    setLoadNavigation(() => {
      loadCount += 1
      return loadCount === 1 ? oldRefresh.promise : newRefresh.promise
    })
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')
    const staleError = new Error('late navigation failure')
    const oldNavigation = router.push('/apps/APP-B/dashboard?from=A#old').then(
      () => undefined,
      (error: unknown) => error,
    )
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())

    const newNavigation = router.push('/apps/APP-B/dashboard?from=B#current')
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2))
    oldRefresh.reject(staleError)
    await oldNavigation
    newRefresh.resolve(navigationFor('APP-B'))
    await newNavigation

    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/dashboard?from=B#current')
    expect(errors).not.toContain(staleError)
    expect(dynamic.getNavTree()?.projectId).toBe('APP-B')
  })

  it('preserves the current activation error and reports both navigation and recovery failures', async () => {
    const activationFixture = await createGuardRouter()
    const activationError = new Error('activation failed')
    testState.activation = () => Promise.reject(activationError)

    await expect(activationFixture.router.push('/apps/APP-B/dashboard')).rejects.toBe(activationError)
    expect(activationFixture.errors).toContain(activationError)

    const refreshFixture = await createGuardRouter()
    testState.activation = async (applicationId) => {
      testState.principal = { enterpriseName: 'acme', applicationId }
      return testState.makeReceipt()
    }
    const refreshError = new Error('refresh failed')
    const recoveryError = new Error('directory navigation failed')
    refreshFixture.setLoadNavigation(() => Promise.reject(testState.principal?.applicationId === null ? recoveryError : refreshError))

    await expect(refreshFixture.router.push('/apps/APP-B/dashboard')).rejects.toMatchObject({errors: [refreshError, recoveryError]})
    expect(refreshFixture.errors).toEqual([expect.objectContaining({errors: [refreshError, recoveryError]})])
  })

  it('rejects a still-current guard when its platform receipt expires during refresh', async () => {
    const { router, dynamic, errors, setLoadNavigation } = await createGuardRouter()
    const gate = deferred<RuntimeNavigation>()
    setLoadNavigation(() => gate.promise)
    const refresh = vi.spyOn(dynamic, 'refreshRoutes')
    const receiptError = new Error('selection receipt expired')
    const navigation = router.push('/apps/APP-B/dashboard?from=A#old')
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    testState.receiptError = receiptError
    gate.resolve(navigationFor('APP-B'))

    await expect(navigation).rejects.toBe(receiptError)
    expect(errors).toContain(receiptError)
  })

  it('rejects dirty configuration before native reset or application selection', async () => {
    const { router, dynamic } = await createGuardRouter()
    const dirtyError = new Error('dirty page')
    const clean = vi.spyOn(dynamic, 'assertPageRuntimesClean').mockImplementation(() => { throw dirtyError })
    const reset = vi.spyOn(dynamic, 'resetSystemPageInstances')

    await expect(router.push('/apps/APP-B/dashboard')).rejects.toBe(dirtyError)

    expect(clean).toHaveBeenCalledOnce()
    expect(reset).not.toHaveBeenCalled()
    expect(vi.mocked(activateLowcodeApplication)).not.toHaveBeenCalled()
  })
  it('preserves edits made while application activation is pending', async () => {
    const {router, dynamic} = await createGuardRouter()
    const gate = deferred<LowcodeApplicationSelectionReceipt>()
    testState.activation = async (_id, _signal, beforeCommit) => {
      const receipt = await gate.promise
      beforeCommit?.({id: _id, appType: '4'})
      return receipt
    }
    const clean = vi.spyOn(dynamic, 'assertPageRuntimesClean')
    const reset = vi.spyOn(dynamic, 'resetSystemPageInstances')
    const dispose = vi.spyOn(dynamic, 'disposePageRuntimes')
    const navigation = router.push('/apps/APP-B/dashboard')
    await vi.waitFor(() => expect(activateLowcodeApplication).toHaveBeenCalledOnce())
    clean.mockImplementation(() => {throw new Error('new pending edits')})
    gate.resolve(testState.makeReceipt())
    await expect(navigation).rejects.toThrow('new pending edits')
    expect(reset).not.toHaveBeenCalled()
    expect(dispose).not.toHaveBeenCalled()
  })

  it.each(['push', 'replace'] as const)(
    'keeps the source scope when %s submits the current address before application selection finishes',
    async (method) => {
      const source = '/apps/APP-A/dashboard?tab=original#source'
      rememberSession()
      rememberApplication('APP-A')
      const { router, dynamic } = await createGuardRouter(false, createBrowserHistoryFixture())
      await router.push(source)
      const instanceId = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
      const historyLength = window.history.length
      const held = holdActivation('APP-B')
      const superseded = router.push('/apps/APP-B/dashboard?tab=target#destination')
      await held.started
      const reentry = await router[method](source)
      held.release()
      await superseded

      expect(isNavigationFailure(reentry, NavigationFailureType.duplicated)).toBe(false)
      expect(router.currentRoute.value.fullPath).toBe(source)
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-A')
      expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
      expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBe(instanceId)
      expect(window.history.length).toBe(historyLength)
      expect(vi.mocked(activateLowcodeApplication).mock.calls.find((call) => call[0] === 'APP-B')?.[1]?.aborted).toBe(true)
    },
  )

  it.each(['push', 'replace'] as const)(
    'reassembles the source application when %s submits the current address after selection and before navigation assembly',
    async (method) => {
      const source = '/apps/APP-A/dashboard?tab=original#source'
      rememberSession()
      rememberApplication('APP-A')
      const { router, dynamic, setLoadNavigation } = await createGuardRouter(false, createBrowserHistoryFixture())
      await router.push(source)
      const instanceId = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
      const historyLength = window.history.length
      testState.activation = (applicationId, signal, beforeCommit) => Promise.resolve(completeActivation(applicationId, signal, beforeCommit))
      const assembly = holdFirstAssembly(setLoadNavigation)
      const superseded = router.push('/apps/APP-B/dashboard?tab=target#destination')
      await assembly.started
      expect(router.currentRoute.value.fullPath).toBe(source)
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-B')

      const reentry = await router[method](source)
      assembly.release(navigationFor('APP-B'))
      await superseded

      expect(isNavigationFailure(reentry, NavigationFailureType.duplicated)).toBe(false)
      expect(router.currentRoute.value.fullPath).toBe(source)
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-A')
      expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
      const restored = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
      expect(restored).toBeDefined()
      expect(restored).not.toBe(instanceId)
      expect(window.history.length).toBe(historyLength)
    },
  )

  it('lets a newer application win when it is submitted during same-address reentry', async () => {
    const source = '/apps/APP-A/dashboard?tab=original#source'
    const destination = '/apps/APP-C/dashboard?tab=next#later'
    rememberSession()
    rememberApplication('APP-A')
    const { router, dynamic, setLoadNavigation } = await createGuardRouter(false, createBrowserHistoryFixture())
    await router.push(source)
    const reentrySelection = deferred<void>()
    testState.activation = (applicationId, signal, beforeCommit) => {
      if (applicationId !== 'APP-A') return Promise.resolve(completeActivation(applicationId, signal, beforeCommit))
      return new Promise((resolve, reject) => {
        const fail = () => reject(signal?.reason ?? new Error('应用选择已取消'))
        if (signal?.aborted) {
          fail()
          return
        }
        signal?.addEventListener('abort', fail, { once: true })
        reentrySelection.resolve()
      })
    }
    const assembly = holdFirstAssembly(setLoadNavigation)
    const superseded = router.push('/apps/APP-B/dashboard?tab=target#destination')
    await assembly.started
    const reentry = router.push(source)
    await reentrySelection.promise
    const current = router.push(destination)
    assembly.release(navigationFor('APP-B'))
    const reentryResult = await reentry
    await current
    await superseded

    expect(isNavigationFailure(reentryResult, NavigationFailureType.duplicated)).toBe(false)
    expect(router.currentRoute.value.fullPath).toBe(destination)
    expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-C')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-C')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBeDefined()
  })

  it('keeps an idle same-address push as a duplicate navigation', async () => {
    const source = '/apps/APP-A/dashboard?tab=original#source'
    rememberSession()
    rememberApplication('APP-A')
    const { router, dynamic } = await createGuardRouter()
    await router.push(source)
    const instanceId = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId

    const reentry = await router.push(source)

    expect(isNavigationFailure(reentry, NavigationFailureType.duplicated)).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe(source)
    expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-A')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBe(instanceId)
  })

  it.each(['pending', 'aborted'] as const)('repairs the original history entry after target routes are assembled (%s)', async phase => {
    const source = '/apps/APP-A/dashboard?tab=original#source'
    rememberSession()
    rememberApplication('APP-A')
    const {router, dynamic} = await createGuardRouter(false, createBrowserHistoryFixture())
    await router.push({path:'/apps/APP-A/dashboard', query:{tab:'original'}, hash:'#source', state:{fixtureTab:'source'}})
    const historyLength = window.history.length
    const original = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
    testState.activation = (applicationId, signal, beforeCommit) => Promise.resolve(completeActivation(applicationId, signal, beforeCommit))
    const entering = deferred<void>(), release = deferred<void>()
    const remove = router.beforeResolve(async to => {
      if (to.redirectedFrom && to.path === '/apps/APP-B/dashboard') {
        entering.resolve()
        if (phase === 'aborted') return false
        await release.promise
      }
      return undefined
    })
    const switchApplication = router.push('/apps/APP-B/dashboard?tab=target#destination')
    try {
      await entering.promise
      expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-B')
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-B')
      if (phase === 'aborted') expect(isNavigationFailure(await switchApplication, NavigationFailureType.aborted)).toBe(true)
      expect(router.currentRoute.value.fullPath).toBe(source)
      await router.push(source)
      expect(router.currentRoute.value.fullPath).toBe(source)
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-A')
      expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
      const restored = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
      expect(restored).toBeDefined()
      expect(restored).not.toBe(original)
      expect(window.history.length).toBe(historyLength)
      expect(window.history.state).toMatchObject({fixtureTab:'source'})
      release.resolve()
      await switchApplication
      const next = '/apps/APP-C/dashboard?tab=next#next'
      await router.push(next)
      router.back()
      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(source))
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-A')
      router.forward()
      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(next))
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-C')
    } finally {
      remove()
      release.resolve()
      await switchApplication
    }
  })

  it('keeps the latest same-address result duplicated while an obsolete guard is still waiting', async () => {
    const source = '/apps/APP-A/dashboard?tab=source#source'
    const current = '/apps/APP-C/dashboard?tab=current#current'
    rememberSession()
    rememberApplication('APP-A')
    const {router, dynamic, setLoadNavigation} = await createGuardRouter(false, createBrowserHistoryFixture())
    await router.push(source)
    testState.activation = (applicationId, signal, beforeCommit) => Promise.resolve(completeActivation(applicationId, signal, beforeCommit))
    const assembly = holdFirstAssembly(setLoadNavigation)
    const obsolete = router.push('/apps/APP-B/dashboard')
    try {
      await assembly.started
      await router.push(current)
      const length = window.history.length
      const instanceId = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
      expect(isNavigationFailure(await router.push(current), NavigationFailureType.duplicated)).toBe(true)
      expect(window.history.length).toBe(length)
      expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBe(instanceId)
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-C')
    } finally {
      assembly.release(navigationFor('APP-B'))
      await obsolete
    }
  })

  it.each(['abort', 'error'] as const)('automatically restores an already-open application after a final %s', async outcome => {
    const source = '/apps/APP-A/dashboard?tab=source#source'
    rememberSession()
    rememberApplication('APP-A')
    const {router, dynamic, reportRecovery} = await createGuardRouter(false, createBrowserHistoryFixture())
    await router.push({path:'/apps/APP-A/dashboard',query:{tab:'source'},hash:'#source',state:{originalEntry:'A'}})
    testState.activation = (id, signal, beforeCommit) => Promise.resolve(completeActivation(id, signal, beforeCommit))
    const length = window.history.length
    const original = dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId
    const lateError = new Error('target late guard failed')
    router.beforeResolve(to => {
      if (to.path !== '/apps/APP-B/dashboard' || !to.redirectedFrom) return undefined
      if (outcome === 'error') throw lateError
      return false
    })
    const switching = router.push('/apps/APP-B/dashboard?tab=target')
    if (outcome === 'error') await expect(switching).rejects.toBe(lateError)
    else expect(isNavigationFailure(await switching, NavigationFailureType.aborted)).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe(source)
    expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-A')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toEqual(expect.any(String))
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).not.toBe(original)
    expect(window.history.length).toBe(length)
    expect(window.history.state).toMatchObject({originalEntry:'A'})
    expect(reportRecovery).toHaveBeenCalledOnce()
  })

  it.each(['before-reentry', 'after-reentry'] as const)('restores the original browser history entry for a rejected back navigation %s', async phase => {
    const source = '/apps/APP-A/dashboard?tab=source#source', target = '/apps/APP-B/dashboard?tab=target#target'
    rememberSession()
    rememberApplication('APP-B')
    const {router, dynamic} = await createGuardRouter(false, createBrowserHistoryFixture())
    testState.activation = (id, signal, beforeCommit) => Promise.resolve(completeActivation(id, signal, beforeCommit))
    await router.push({path:'/apps/APP-B/dashboard',query:{tab:'target'},hash:'#target',state:{originalEntry:'B'}})
    await router.push({path:'/apps/APP-A/dashboard',query:{tab:'source'},hash:'#source',state:{originalEntry:'A'}})
    const length = window.history.length
    const rejected = deferred<void>()
    const rejectTarget = (to: RouteLocationNormalized) => {
      if (to.fullPath !== target) return undefined
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-B')
      rejected.resolve()
      return false
    }
    const remove = phase === 'before-reentry' ? router.beforeEach(rejectTarget) : router.beforeResolve(to => to.redirectedFrom ? rejectTarget(to) : undefined)
    try {
      router.back()
      await rejected.promise
      await vi.waitFor(() => {
        expect(router.currentRoute.value.fullPath).toBe(source)
        expect(router.options.history.location).toBe(source)
        expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-A')
        expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-A')
      })
      expect(window.history.state).toMatchObject({originalEntry:'A'})
      remove()
      router.back()
      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(target))
      expect(window.history.state).toMatchObject({originalEntry:'B'})
      router.forward()
      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(source))
      expect(window.history.length).toBe(length)
    } finally {remove()}
  })

  it('abandons the original application recovery when a newer application is selected', async () => {
    rememberSession()
    rememberApplication('APP-A')
    const {router,dynamic,reportRecovery} = await createGuardRouter(false, createBrowserHistoryFixture())
    await router.push('/apps/APP-A/dashboard?tab=source#source')
    const restoring = holdActivation('APP-A')
    router.beforeResolve(to => to.redirectedFrom && to.path === '/apps/APP-B/dashboard' ? false : undefined)
    const original = router.push('/apps/APP-B/dashboard')
    await restoring.started
    await router.push('/apps/APP-C/dashboard?tab=newer#newer')
    restoring.release()
    expect(isNavigationFailure(await original, NavigationFailureType.aborted)).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-C/dashboard?tab=newer#newer')
    expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-C')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-C')
    expect(reportRecovery).not.toHaveBeenCalled()
  })

  it('leaves a signed-out session untouched when an old target finishes with a late abort', async () => {
    rememberSession()
    rememberApplication('APP-A')
    const {router,reportRecovery} = await createGuardRouter()
    await router.push('/apps/APP-A/dashboard')
    testState.activation = (id, signal, beforeCommit) => Promise.resolve(completeActivation(id, signal, beforeCommit))
    const entered = deferred<void>(), release = deferred<void>()
    router.beforeResolve(async to => {
      if (to.redirectedFrom && to.path === '/apps/APP-B/dashboard') {
        entered.resolve()
        await release.promise
        return false
      }
      return undefined
    })
    const switching = router.push('/apps/APP-B/dashboard')
    await entered.promise
    testState.loggedIn = false
    scopeApi.application.clear()
    scopeApi.session.clear()
    release.resolve()
    expect(isNavigationFailure(await switching, NavigationFailureType.aborted)).toBe(true)
    expect(activateLowcodeApplication).toHaveBeenCalledTimes(1)
    expect(scopeApi.application.get()).toBeNull()
    expect(scopeApi.session.get()).toBeNull()
    expect(reportRecovery).not.toHaveBeenCalled()
  })

  it('lets a new application wait for a rejected native history move to be undone', async () => {
    const target = '/apps/APP-B/dashboard?tab=target', source = '/apps/APP-A/dashboard?tab=source', next = '/apps/APP-C/dashboard?tab=newer'
    rememberSession()
    rememberApplication('APP-B')
    const {router} = await createGuardRouter(false, createBrowserHistoryFixture())
    testState.activation = (id, signal, beforeCommit) => Promise.resolve(completeActivation(id, signal, beforeCommit))
    await router.push(target)
    await router.push(source)
    const length = window.history.length
    const newer = deferred<ReturnType<Router['push']>>()
    const removeGuard = router.beforeResolve(to => to.redirectedFrom && to.fullPath === target ? false : undefined)
    const removeAfter = router.afterEach((to, _from, failure) => {
      if (to.fullPath === target && isNavigationFailure(failure, NavigationFailureType.aborted)) newer.resolve(router.push(next))
    })
    try {
      router.back()
      await newer.promise
      expect(router.currentRoute.value.fullPath).toBe(next)
      expect(window.history.length).toBe(length + 1)
      expect(scopeApi.readRequestScope().headers['X-AppId']).toBe('APP-C')
      removeGuard(); removeAfter()
      router.back()
      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(source))
      router.back()
      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(target))
    } finally {removeGuard(); removeAfter()}
  })

  it('uses the directory when the original page lost its authorized navigation during recovery', async () => {
    rememberSession()
    rememberApplication('APP-A')
    const {router,dynamic,reportRecovery,setLoadNavigation} = await createGuardRouter(false, createBrowserHistoryFixture())
    await router.push('/apps/APP-A/dashboard?tab=source')
    const length = window.history.length
    testState.activation = (id, signal, beforeCommit) => Promise.resolve(completeActivation(id, signal, beforeCommit))
    const catalog = testState.catalog
    testState.catalog = () => {scopeApi.application.clear(); return catalog()}
    setLoadNavigation(async () => {
      const project = testState.principal?.applicationId
      if (project === 'APP-B') return navigationFor(project)
      if (project === 'APP-A') return {...navigationFor(project), items:[]}
      return {id:'catalog',title:'目录',projectId:'homepage',homePath:'/app-list',childPlacement:'header',
        items:[{id:'app-list',title:'应用目录',itemKind:'system-page',path:'/app-list'}]}
    })
    router.beforeResolve(to => to.redirectedFrom && to.path === '/apps/APP-B/dashboard' ? false : undefined)
    const failure = await router.push('/apps/APP-B/dashboard')
    expect(isNavigationFailure(failure, NavigationFailureType.aborted)).toBe(true)
    expect(router.currentRoute.value.path).toBe('/apps/homepage/app-list')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('homepage')
    expect(scopeApi.application.get()).toBeNull()
    expect(scopeApi.readAuthenticatedRequestScope().headers['X-AppId']).toBeUndefined()
    expect(window.history.length).toBe(length)
    expect(reportRecovery).toHaveBeenCalledOnce()
  })
})



describe('enterprise default application business landing', () => {
  async function openLogin(runtime?: TestPageRuntimeOptions) {
    const fixture = await createGuardRouter(false, undefined, runtime)
    testState.loggedIn = false
    await fixture.router.push('/login')
    testState.loggedIn = true
    fixture.setLoadNavigation(async () => {
      const project = testState.principal?.applicationId
      return project ? navigationFor(project) : {id:'catalog', title:'应用目录', projectId:'homepage',homePath:'/app-list',childPlacement:'header',
        items:[{id:'app-list',title:'应用目录',itemKind:'system-page',path:'/app-list'}]}
    })
    return fixture
  }

  async function readyReceipt(pageId: string, ruleJson = '[]'): Promise<RuntimePageNavigationReceipt> {
    async function digest(value: string) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
      return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
    }
    const files = PAGE_TOOL_FILE_NAMES.map(fileName => ({fileName, version:1, text:fileName === 'rule.json' ? ruleJson : ''}))
    const text = '{"scenarioId":"SCENE","tables":{}}'
    const assertCurrent = () => {}
    return {state:'READY', files, assertCurrent, publication:{publicationRef:'published', assertCurrent, manifest:{
      schemaVersion:1, pageId, scenarioIds:['SCENE'], sourceRevision:'proof',
      files:await Promise.all(files.map(async file => ({fileName:file.fileName, version:file.version, sha256:await digest(file.text)}))),
      pagedata:[{scenarioId:'SCENE', version:1, fileName:'1__pagedata.json', sourceRevision:'proof', text, sha256:await digest(text)}],
    }}}
  }

  async function openConfigLogin(options: Readonly<{
    resolvePageNavigationReceipt: NonNullable<TestPageRuntimeOptions['resolvePageNavigationReceipt']>
    loadScenario?: TestPageRuntimeOptions['loadScenario']
  }>) {
    const mountedRuntime = vi.fn<(runtime: PageRuntime) => void>()
    const renderer = defineComponent({
      inheritAttrs: false,
      props: {pageRuntime:{type:PageRuntime, required:true}},
      setup(props) {
        const route = useRoute()
        mountedRuntime(props.pageRuntime)
        return () => h(SparkPageRenderer, {pageRuntime:props.pageRuntime, routeSnapshot:{...route, name:route.name ?? null}})
      },
    })
    const loadScenario = vi.fn<NonNullable<TestPageRuntimeOptions['loadScenario']>>(options.loadScenario
      ?? (async ({scenarioId}) => SparkData.createDataSet({dataSetName:scenarioId, scenarioId, tables:{}})))
    const fixture = await openLogin({pageComponent:renderer, loadScenario, resolvePageNavigationReceipt:options.resolvePageNavigationReceipt})
    const items = ['FIRST', 'SECOND'].map(id => ({
      id, title:id, path:`/__page/${id}?scenarioId=SCENE`, itemKind:'page' as const,
      blueprintScenarioId:'SCENE', tool:{projectId:'APP-B', pageId:`TOOL-${id}`},
    }))
    const {setLoadNavigation, setReadBusinessHomeCandidates} = fixture
    setLoadNavigation(async () => {
      const projectId = testState.principal?.applicationId
      if (projectId === 'APP-B') return {id:'root', title:'应用', projectId, homePath:'/__page/FIRST?scenarioId=SCENE', childPlacement:'header', items}
      return {id:'catalog', title:'应用目录', projectId:'homepage',homePath:'/app-list',childPlacement:'header',
        items:[{id:'app-list',title:'应用目录',itemKind:'system-page',path:'/app-list'}]}
    })
    setReadBusinessHomeCandidates(tree => tree.projectId === 'APP-B' ? items.map(item => ({nodeId:item.id, path:item.path})) : [])
    return {...fixture, mountedRuntime, loadScenario}
  }

  it.each(['MANIFEST_MISSING','BLUEPRINT_ONLY'] as const)('adopts the next published runtime once after an unavailable %s', async state => {
    const lookup = vi.fn<NonNullable<TestPageRuntimeOptions['resolvePageNavigationReceipt']>>(async ({pageId, nodeId}) => nodeId === 'FIRST'
      ? {state, unavailableForLanding:true, assertCurrent:() => {}}
      : readyReceipt(pageId))
    const {router, dynamic, mountedRuntime, loadScenario, reportRecovery} = await openConfigLogin({resolvePageNavigationReceipt:lookup})
    const wrapper = mount(RouterView, {global:{plugins:[router]}})
    try {
      await replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)
      expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/__page/SECOND?scenarioId=SCENE')
      const runtime = dynamic.getPageRuntime(router.currentRoute.value)
      expect(runtime?.isLoaded).toBe(true)
      await vi.waitFor(() => expect(mountedRuntime).toHaveBeenCalledExactlyOnceWith(runtime))
      expect(lookup.mock.calls.map(([command]) => command.nodeId)).toEqual(['FIRST', 'SECOND'])
      expect(loadScenario).toHaveBeenCalledOnce()
      expect(dynamic.getPageRuntimeNames()).toHaveLength(1)
      expect(reportRecovery).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
      dynamic.disposePageRuntimes()
    }
  })

  it.each(['manifest', 'assembly', 'binding'] as const)('restores the catalog for a %s failure and leaves manual entry available', async failure => {
    const invalidRule = JSON.stringify([{id:'grid', type:'table', props:{dataViewKey:'Missing@default'}}])
    const lookup = vi.fn<NonNullable<TestPageRuntimeOptions['resolvePageNavigationReceipt']>>(async ({pageId}) => failure === 'manifest'
      ? {state:'MANIFEST_MISSING', reason:'发布清单不可读', assertCurrent:() => {}}
      : readyReceipt(pageId, failure === 'binding' ? invalidRule : '[]'))
    const {router, dynamic, loadScenario, reportRecovery} = await openConfigLogin({resolvePageNavigationReceipt:lookup,
      ...(failure === 'assembly' ? {loadScenario:async () => {throw new Error('目标场景无法装配')}} : {}),
    })
    await replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)
    const reason = {manifest:'发布清单不可读',assembly:'目标场景无法装配',binding:'页面绑定的视图不存在'}[failure]
    expect(router.currentRoute.value.fullPath).toBe('/apps/homepage/app-list')
    expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({message:expect.stringContaining(reason)}))
    expect(lookup).toHaveBeenCalledOnce()
    expect(loadScenario).toHaveBeenCalledTimes(failure === 'manifest' ? 0 : 1)
    if (failure === 'binding') expect((await loadScenario.mock.results[0]?.value)?.destroyed).toBe(true)
    expect(dynamic.getPageRuntimeNames()).toEqual([])
    await router.push('/apps/APP-B/__page/FIRST?scenarioId=SCENE')
    expect(lookup).toHaveBeenCalledOnce()
    const manual = dynamic.getPageRuntime(router.currentRoute.value)
    if (!manual) throw new Error('测试页面未进入正式路由')
    const materialize = async () => {await manual.load(); manual.materialize()}
    await expect(materialize()).rejects.toThrow(reason)
    expect(reportRecovery).toHaveBeenCalledOnce()
    dynamic.disposePageRuntimes()
  })

  it('skips a default page whose formal entry is withdrawn during its scene assembly', async () => {
    const recheck = vi.fn(async () => ({state:'BLUEPRINT_ONLY' as const, reason:'原首页入口已撤下',
      unavailableForLanding:true as const, assertCurrent:() => {}}))
    const {router, dynamic, mountedRuntime, loadScenario, reportRecovery} = await openConfigLogin({
      resolvePageNavigationReceipt:async ({pageId, nodeId}) => ({...await readyReceipt(pageId), ...(nodeId === 'FIRST' ? {recheck} : {})}),
    })
    const wrapper = mount(RouterView, {global:{plugins:[router]}})
    try {
      await replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)
      expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/__page/SECOND?scenarioId=SCENE')
      const active = dynamic.getPageRuntime(router.currentRoute.value)
      await vi.waitFor(() => expect(mountedRuntime).toHaveBeenCalledExactlyOnceWith(active))
      expect(recheck).toHaveBeenCalledOnce()
      expect(loadScenario).toHaveBeenCalledTimes(2)
      expect((await loadScenario.mock.results[0]?.value)?.destroyed).toBe(true)
      expect((await loadScenario.mock.results[1]?.value)?.destroyed).toBe(false)
      expect(reportRecovery).not.toHaveBeenCalled()
    } finally {wrapper.unmount(); dynamic.disposePageRuntimes()}
  })

  it('releases the default runtime and enters the directory when the next guard cancels commit', async () => {
    const lookup = vi.fn<NonNullable<TestPageRuntimeOptions['resolvePageNavigationReceipt']>>(async ({pageId}) => readyReceipt(pageId))
    const {router, dynamic, loadScenario, reportRecovery} = await openConfigLogin({resolvePageNavigationReceipt:lookup})
    router.beforeResolve(to => to.path.endsWith('/FIRST') ? false : undefined)
    const failure = await replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)
    expect(isNavigationFailure(failure, NavigationFailureType.aborted)).toBe(true)
    expect(router.currentRoute.value.path).toBe('/apps/homepage/app-list')
    expect(testState.principal?.applicationId).toBeNull()
    expect(loadScenario).toHaveBeenCalledOnce()
    expect((await loadScenario.mock.results[0]?.value)?.destroyed).toBe(true)
    expect(dynamic.getPageRuntimeNames()).toEqual([])
    expect(reportRecovery).toHaveBeenCalledOnce()
  })

  it('recovers once if the publication receipt becomes stale before the resolved page commits', async () => {
    const expired = new Error('首页发布执行域已失效')
    let publicationCurrent = true
    const {router, dynamic, loadScenario, reportRecovery} = await openConfigLogin({
      resolvePageNavigationReceipt:async ({pageId}) => ({...await readyReceipt(pageId), assertCurrent() {
        if (!publicationCurrent) throw expired
      }}),
    })
    router.beforeEach(to => {
      if (to.path.endsWith('/FIRST')) publicationCurrent = false
    })
    await replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)
    expect(router.currentRoute.value.fullPath).toBe('/apps/homepage/app-list')
    expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expired)
    expect((await loadScenario.mock.results[0]?.value)?.destroyed).toBe(true)
    expect(dynamic.getPageRuntimeNames()).toEqual([])
  })

  it('leaves a newer manual target in place when an older default scene fails late', async () => {
    const held = deferred<void>(), started = deferred<void>()
    const lookup = vi.fn<NonNullable<TestPageRuntimeOptions['resolvePageNavigationReceipt']>>(async ({pageId}) => readyReceipt(pageId))
    const {router, dynamic, reportRecovery} = await openConfigLogin({resolvePageNavigationReceipt:lookup,
      loadScenario:async () => {started.resolve(); await held.promise; throw new Error('旧场景失败')},
    })
    const automatic = replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)
    try {
      await started.promise
      await router.push('/apps/APP-B/__page/FIRST?scenarioId=SCENE&manual=1')
    } finally {held.resolve()}
    await automatic
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/__page/FIRST?scenarioId=SCENE&manual=1')
    expect(dynamic.getPageRuntimeNames()).toEqual([])
    expect(reportRecovery).not.toHaveBeenCalled()
  })

  it.each(['APP-A','APP-B'])('uses the authorized business target of default project %s and removes the private query', async project => {
    const {router, dynamic, reportRecovery, setReadBusinessHomeCandidates} = await openLogin()
    const path = `/dashboard?view=business&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard#top`
    const read = vi.fn((tree: RuntimeNavigation) => tree.projectId === project ? [{nodeId:'dashboard', path}] : [])
    setReadBusinessHomeCandidates(read)
    await replaceEnterpriseDefaultApplication(router, project, () => undefined)
    expect(read).toHaveBeenCalledExactlyOnceWith(dynamic.getApplicationNavTree())
    expect(router.currentRoute.value.fullPath).toBe(`/apps/${project}${path}`)
    expect(reportRecovery).not.toHaveBeenCalled()
    expect(testState.principal?.applicationId).toBe(project)
  })


  it.each([
    {status: '6', message: '企业默认应用已停用'},
    {status: undefined, message: '企业默认应用的系统状态不可读取'},
  ])('rejects a current default project status of $status before committing its application', async ({status, message}) => {
    const {router, dynamic, reportRecovery, setReadBusinessHomeCandidates} = await openLogin()
    const directoryApplication = vi.fn(async (id: string, assertCurrent: () => void) => {
      assertCurrent()
      return {id, name: '目标项目', ...(status === undefined ? {} : {appType: status})}
    })
    const api = new LowcodeApi({
      http: new ScopeHttpClient(), sessionStorage: new ScopeStorage(), readApplicationById: directoryApplication,
      readNavigationRootId: async (id, assertCurrent) => {assertCurrent(); return `ROOT-${id}`},
    })
    rememberSession(api)
    testState.principal = {enterpriseName: 'acme', applicationId: null}
    testState.activation = async (id, signal, beforeCommit) => {
      const receipt = await api.platform.activateApplication(id, signal, beforeCommit)
      testState.principal = {enterpriseName: 'acme', applicationId: id}
      return receipt
    }
    const saveApplication = vi.spyOn(api.application, 'save')
    const businessHomes = vi.fn(() => [{nodeId: 'dashboard', path: `/dashboard?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`}])
    setReadBusinessHomeCandidates(businessHomes)

    await replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)

    expect(directoryApplication).toHaveBeenCalledExactlyOnceWith('APP-B', expect.any(Function))
    expect(router.currentRoute.value.fullPath).toBe('/apps/homepage/app-list')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('homepage')
    expect(saveApplication).not.toHaveBeenCalled()
    expect(api.application.get()).toBeNull()
    expect(businessHomes).not.toHaveBeenCalled()
    expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({message}))
  })

  it.each(['默认项目已变更', '原企业查询未返回配置字段'])('restores catalog before default activation when source recheck reports %s', async message => {
    const {router, dynamic, reportRecovery, setReadBusinessHomeCandidates} = await openLogin()
    const readApplicationById = vi.fn(async (id: string) => ({id, name: '目标项目', appType: '4'}))
    const readNavigationRootId = vi.fn(async (id: string) => id)
    const api = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: new ScopeStorage(), readApplicationById, readNavigationRootId})
    rememberSession(api)
    testState.principal = {enterpriseName: 'acme', applicationId: null}
    testState.activation = async (id, signal, beforeCommit) => {
      const receipt = await api.platform.activateApplication(id, signal, beforeCommit)
      testState.principal = {enterpriseName: 'acme', applicationId: id}
      return receipt
    }
    const saveApplication = vi.spyOn(api.application, 'save')
    const businessHomes = vi.fn(() => [{nodeId: 'dashboard', path: '/dashboard'}])
    setReadBusinessHomeCandidates(businessHomes)
    const verifyDefault = vi.fn(async () => {
      expect(readNavigationRootId).toHaveBeenCalledOnce()
      throw Error(message)
    })

    await replaceEnterpriseDefaultApplication(router, 'APP-B', verifyDefault)

    expect(saveApplication).not.toHaveBeenCalled()
    expect(verifyDefault).toHaveBeenCalledOnce()
    expect(businessHomes).not.toHaveBeenCalled()
    expect(router.currentRoute.value.fullPath).toBe('/apps/homepage/app-list')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('homepage')
    expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({message}))
  })

  it('keeps a manual destination when the original enterprise recheck returns late', async () => {
    const {router, reportRecovery} = await openLogin()
    const api = new LowcodeApi({
      http: new ScopeHttpClient(), sessionStorage: new ScopeStorage(),
      readApplicationById: async id => ({id, appType: '4', name: id}),
      readNavigationRootId: async id => id,
    })
    rememberSession(api)
    testState.principal = {enterpriseName: 'acme', applicationId: null}
    testState.activation = async (id, signal, beforeCommit) => {
      const receipt = await api.platform.activateApplication(id, signal, beforeCommit)
      testState.principal = {enterpriseName: 'acme', applicationId: id}
      return receipt
    }
    const save = vi.spyOn(api.application, 'save')
    const started = deferred<void>(), readback = deferred<void>()
    const automatic = replaceEnterpriseDefaultApplication(router, 'APP-B', () => {
      started.resolve()
      return readback.promise
    })
    try {
      await started.promise
      expect(save).not.toHaveBeenCalled()
      await router.push('/apps/APP-A/dashboard')
    } finally {
      readback.resolve()
    }
    await automatic
    expect(router.currentRoute.value.path).toBe('/apps/APP-A/dashboard')
    expect(save.mock.calls.map(([entry]) => entry.application.id)).toEqual(['APP-A'])
    expect(reportRecovery).not.toHaveBeenCalled()
  })

  it('opens a formally authorized business node from an explicit request and keeps the previous history entry', async () => {
    const {router, setLoadNavigation, setReadBusinessHomeCandidates, reportRecovery} = await openLogin()
    await router.push('/about')
    const businessNode = {id:'audit', title:'业务入口', itemKind:'system-page' as const,path:'/audit'}
    setLoadNavigation(async () => {
      const tree = navigationFor(testState.principal?.applicationId ?? 'homepage')
      return {...tree, items:[...tree.items,businessNode]}
    })
    const path = `/audit?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=audit`
    setReadBusinessHomeCandidates(tree => tree.projectId === 'APP-B' ? [{nodeId:'audit',path}] : [])
    await pushApplicationBusinessHome(router, 'APP-B', () => undefined)
    expect(router.currentRoute.value.fullPath).toBe(`/apps/APP-B${path}`)
    expect(router.currentRoute.value.meta['nodeId']).toBe('audit')
    expect(reportRecovery).not.toHaveBeenCalled()
    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/about'))
  })

  it('prepares the next published business configuration for an explicit application entry', async () => {
    const lookup = vi.fn<NonNullable<TestPageRuntimeOptions['resolvePageNavigationReceipt']>>(async ({pageId, nodeId}) =>
      nodeId === 'FIRST' ? {state:'MANIFEST_MISSING', unavailableForLanding:true, assertCurrent:() => {}}
        : readyReceipt(pageId))
    const {router, dynamic, mountedRuntime, loadScenario} = await openConfigLogin({resolvePageNavigationReceipt:lookup})
    await router.push('/about')
    const wrapper = mount(RouterView, {global:{plugins:[router]}})
    try {
      await pushApplicationBusinessHome(router, 'APP-B', () => undefined)
      expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/__page/SECOND?scenarioId=SCENE')
      const current = dynamic.getPageRuntime(router.currentRoute.value)
      expect(current?.isLoaded).toBe(true)
      await vi.waitFor(() => expect(mountedRuntime).toHaveBeenCalledExactlyOnceWith(current))
      expect(lookup.mock.calls.map(([command]) => command.nodeId)).toEqual(['FIRST', 'SECOND'])
      expect(loadScenario).toHaveBeenCalledOnce()
    } finally {
      wrapper.unmount()
      dynamic.disposePageRuntimes()
    }
  })

  it('restores the previous application when a manually opened project has no authorized business target', async () => {
    const {router, reportRecovery} = await openLogin()
    await router.push('/apps/APP-A/dashboard')
    const origin = router.currentRoute.value.fullPath
    await pushApplicationBusinessHome(router, 'APP-B', () => undefined)
    expect(router.currentRoute.value.fullPath).toBe(origin)
    expect(testState.principal?.applicationId).toBe('APP-A')
    expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      message:expect.stringContaining('没有当前用户获准的业务首页'),
    }))
  })

  it('checks the source application relation again before selecting the application after a delayed catalog read', async () => {
    const {router} = await openLogin()
    await router.push('/apps/APP-A/dashboard')
    const origin = router.currentRoute.value.fullPath
    const held = deferred<void>(), started = deferred<void>()
    const activate = testState.activation
    testState.activation = async (project, signal, beforeCommit) => {
      if (project === 'APP-B') {started.resolve(); await held.promise}
      return activate(project, signal, beforeCommit)
    }
    let current = true
    const opening = pushApplicationBusinessHome(router, 'APP-B', () => {
      if (!current) throw Error('原申请读取已失效')
    })
    await started.promise
    current = false
    held.resolve()
    await expect(opening).rejects.toThrow('原申请读取已失效')
    expect(router.currentRoute.value.fullPath).toBe(origin)
    expect(testState.principal?.applicationId).toBe('APP-A')
  })

  it.each(['APP-A','APP-B'])('returns to the directory when %s has only a manual landing and keeps manual entry working', async project => {
    const {router, reportRecovery} = await openLogin()
    await replaceEnterpriseDefaultApplication(router, project, () => undefined)
    expect(router.currentRoute.value.fullPath).toBe('/apps/homepage/app-list')
    expect(testState.principal?.applicationId).toBeNull()
    expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      message:expect.stringContaining('没有当前用户获准的业务首页'),
    }))
    await router.push(`/apps/${project}`)
    expect(router.currentRoute.value.path).toBe(`/apps/${project}/dashboard`)
    expect(testState.principal?.applicationId).toBe(project)
    expect(reportRecovery).toHaveBeenCalledOnce()
  })

  it('does not let an in-flight automatic entry take over a newer manual entry into the same project', async () => {
    const {router, reportRecovery} = await openLogin()
    const held = deferred<void>()
    const started = deferred<void>()
    const original = testState.activation
    let first = true
    testState.activation = async (project, signal, beforeCommit) => {
      if (first) {
        first = false
        started.resolve()
        await held.promise
      }
      return original(project, signal, beforeCommit)
    }
    const capture = captureEnterpriseLandingNavigation(router)
    const automatic = replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)
    try {
      await started.promise
      expect(capture()).toBe(true)
      expect(captureEnterpriseLandingNavigation(router)()).toBe(true)
      await router.push('/apps/APP-B')
      expect(capture()).toBe(false)
    } finally {held.resolve()}
    await automatic
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/dashboard')
    expect(reportRecovery).not.toHaveBeenCalled()
    expect(testState.principal?.applicationId).toBe('APP-B')
  })

  it('retains the failed default and the single failed directory recovery', async () => {
    const {router,setLoadNavigation} = await openLogin()
    const error = new Error('目录读取失败')
    setLoadNavigation(async () => {
      const project = testState.principal?.applicationId
      if (!project) throw error
      return navigationFor(project)
    })
    await expect(replaceEnterpriseDefaultApplication(router, 'APP-B', () => undefined)).rejects.toMatchObject({
      errors:[expect.objectContaining({message:expect.stringContaining('业务首页')}),error],
    })
    expect(enterLowcodeApplicationCatalog).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('invalidates landing intent on a browser history submission while the original route is still displayed', async () => {
    const {router} = await createGuardRouter(false, createBrowserHistoryFixture())
    testState.loggedIn = false
    await router.replace('/about')
    await router.push('/login')
    const held = deferred<void>(), started = deferred<void>()
    router.beforeEach(async to => {
      if (to.path !== '/about') return
      started.resolve()
      await held.promise
    })
    const capture = captureEnterpriseLandingNavigation(router)
    router.back()
    try {
      await started.promise
      expect(router.currentRoute.value.path).toBe('/login')
      expect(capture()).toBe(false)
      expect(captureEnterpriseLandingNavigation(router)()).toBe(false)
    } finally {held.resolve()}
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/about'))
  })
})

describe('initial application navigation', () => {
  it.each([
    {selected:'APP-A', initial:'/', destination:'/apps/APP-A/dashboard'},
    {selected:null, initial:'/login', destination:'/apps/homepage/app-list'},
    {selected:'APP-A', initial:'/apps/APP-B/audit?view=direct#focus', destination:'/apps/APP-B/audit?view=direct#focus'},
    {selected:null, initial:'/apps/APP-B/audit?view=direct#focus', destination:'/apps/APP-B/audit?view=direct#focus'},
  ])('preserves a restored session entry at $initial with $selected selected', async ({selected, initial, destination}) => {
    testState.principal = {enterpriseName:'acme', applicationId:selected}
    const {router, dynamic, reportRecovery, setLoadNavigation, setReadBusinessHomeCandidates} = await createGuardRouter()
    setLoadNavigation(async () => {
      const projectId = testState.principal?.applicationId ?? 'homepage'
      if (projectId === 'homepage') return {projectId, id:'catalog', title:'Catalog', childPlacement:'header', homePath:'/app-list',
        items:[{id:'app-list',title:'Catalog',itemKind:'system-page',path:'/app-list'}]}
      return projectId === 'APP-A' ? navigationFor(projectId) : {projectId, id:'audit-root', title:'Audit', childPlacement:'header',
        homePath:'/audit', items:[{id:'audit', title:'Audit', itemKind:'system-page', path:'/audit'}]}
    })
    await dynamic.refreshRoutes({projectId:selected ?? 'homepage', assertCurrent:() => {}})
    const defaultCandidates = vi.fn(() => [])
    setReadBusinessHomeCandidates(defaultCandidates)
    await router.push(initial)
    expect(router.currentRoute.value.fullPath).toBe(destination)
    expect(reportRecovery).not.toHaveBeenCalled()
    expect(defaultCandidates).not.toHaveBeenCalled()
  })

  it.each(['activation', 'navigation'] as const)('opens the registered directory after initial %s failure and can retry', async (failure) => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const error = new Error('Initial target is unavailable')
    let started = false
    let targetAvailable = false
    const navigationReads: string[] = []
    const loadNavigation = async (): Promise<RuntimeNavigation> => {
      const projectId = testState.principal?.applicationId ?? 'homepage'
      navigationReads.push(projectId)
      if (projectId === 'APP-B' && !targetAvailable) throw error
      if (projectId === 'homepage') {
        return { ...navigationFor('homepage'), homePath: '/app-list',
          items: [{ id: 'app-list', title: 'Application directory', path: '/app-list', itemKind: 'system-page' }] }
      }
      return navigationFor(projectId)
    }
    const dynamic = createDynamicRouter({
      router,
      pageComponent: page,
      applicationPathPrefix: '/apps/:projectId',
      isAuthenticated: () => started,
      preAuthNavTree: { id: 'public', title: 'Public', childPlacement: 'header',
        items: [{ id: 'public-home', title: 'Public', path: '/', itemKind: 'system-page' }] },
      loadNavigation,
      componentMap: { '/': page, '/dashboard': page, '/app-list': page },
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    const reportRecovery = vi.fn()
    const guard = new ApplicationNavigationGuard({
      router,
      publicPaths: new Set(['/']),
      publicHomePath: '/',
      isPlatformWorkspacePath: path => path.startsWith('/platform'),
      readBusinessHomeCandidates: () => [],
      reportRecovery,
    })
    guard.installRouteSubmission()
    router.beforeEach((to, from) => guard.resolve(to, from))
    router.beforeResolve(to => guard.commit(to))
    started = true
    const activate = testState.activation
    testState.activation = async (...args) => {
      if (!targetAvailable && failure === 'activation') throw error
      return activate(...args)
    }

    const original = '/apps/APP-B/dashboard?view=explicit#original'
    await router.push(original)

    const directory = router.currentRoute.value
    expect(directory.fullPath).toBe('/apps/homepage/app-list')
    expect(directory.redirectedFrom?.fullPath).toBe(original)
    expect(directory.meta['nodeId']).toBe('app-list')
    expect(testState.principal?.applicationId).toBeNull()
    expect(navigationReads).toEqual(failure === 'activation' ? ['homepage'] : ['APP-B', 'homepage'])
    expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(error)

    targetAvailable = true
    await router.push(original)
    expect(router.currentRoute.value.fullPath).toBe(original)
    expect(router.currentRoute.value.meta['nodeId']).toBe('dashboard')
    expect(dynamic.getApplicationNavTree()?.projectId).toBe('APP-B')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
  })
})
