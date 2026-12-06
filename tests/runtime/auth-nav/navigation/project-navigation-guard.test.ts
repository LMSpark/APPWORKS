import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, createWebHistory, isNavigationFailure, NavigationFailureType, type Router } from 'vue-router'
import { HttpClientBase, type HttpResponse, type RequestConfig } from '@spark-appworks/spark-utils'
import { LowcodeApi } from '@/platform-adapters/api'
import type { RuntimeNavigation } from '@spark-appworks/spark-app'
import type { LowcodeApplicationSelectionReceipt } from '@/platform-adapters/api'
import { createDynamicRouter } from '../../../../packages/spark-app/src/router/dynamic'
import { setDynamicRouter } from '../../../../packages/spark-app/src/navigation/nav-access'
import { ProjectNavigationGuard } from '@/services/project/navigation/project-navigation-guard'
import { activateLowcodeApplication, enterLowcodeApplicationCatalog } from '@/platform-adapters/application-access/lowcode-application-entry'

type GuardPrincipal = { enterpriseName: string; applicationId: string | null }
type GuardTestState = {
  loggedIn: boolean
  principal: GuardPrincipal | null
  receiptError: Error | null
  cancelPendingSelection: () => void
  activation: (applicationId: string, signal?: AbortSignal, beforeCommit?: () => void) => Promise<LowcodeApplicationSelectionReceipt>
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
    beforeCommit?.()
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
  activateLowcodeApplication: vi.fn(async (applicationId: string, signal?: AbortSignal, beforeCommit?: () => void) => {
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

async function createGuardRouter(withPlatformNavigation = false, history = createMemoryHistory(), options: Readonly<{formalRefreshRecovery?: boolean}> = {}) {
  const router = createRouter({ history, routes: [
    { path: '/', component: page },
    { path: '/login', component: page },
    { path: '/about', component: page },
    { path: '/platform', component: page },
  ] })
  let scopeKey = 'fixture-session'
  let loadNavigation: () => Promise<RuntimeNavigation> = async () => navigationFor(testState.principal?.applicationId ?? 'homepage')
  const dynamic = createDynamicRouter({
    router,
    pageComponent: page,
    applicationPathPrefix: '/apps/:projectId',
    loadNavigation: () => loadNavigation(),
    componentMap: { '/dashboard': page, '/audit': page, '/app-list': page },
    ...(options.formalRefreshRecovery ? {
      isAuthenticated: () => testState.loggedIn,
      readNavigationScope: () => ({projectId: testState.principal?.applicationId ?? 'homepage', scopeKey}),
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
  const reportRecovery = vi.fn()
  const guard = new ProjectNavigationGuard({
    router,
    reportRecovery,
    publicPaths: new Set(['/','/login','/about']),
    publicHomePath: '/',
    isPlatformWorkspacePath: (path) => path === '/platform' || path.startsWith('/platform/'),
  })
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
    setScopeKey(value: string) {scopeKey = value},
    setLoadNavigation(loader: () => Promise<RuntimeNavigation>) { loadNavigation = loader },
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

function rememberSession(): void {
  scopeApi.session.save({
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
  beforeCommit?: () => void,
): LowcodeApplicationSelectionReceipt {
  signal?.throwIfAborted()
  beforeCommit?.()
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
    beforeCommit?.()
    testState.principal = { enterpriseName: 'acme', applicationId }
    return testState.makeReceipt()
  }
  testState.catalog = () => {
    testState.principal = { enterpriseName: 'acme', applicationId: null }
    return testState.makeReceipt()
  }
  vi.clearAllMocks()
})

describe('ProjectNavigationGuard', () => {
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

  it('discards a denial belonging to an earlier session for the same application', async () => {
    const {router, dynamic, setLoadNavigation, setScopeKey} = await createGuardRouter(false, createMemoryHistory(), {formalRefreshRecovery: true})
    await router.push('/apps/APP-A/dashboard')
    const original = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!original) throw Error('缺少原系统页实例')
    const pending = deferred<RuntimeNavigation>()
    const load = vi.fn(() => pending.promise)
    setLoadNavigation(load)
    const denial = Object.assign(Error('旧会话的正式导航拒绝'), {deniedNavigationProjectId: 'APP-A'})
    const refresh = expect(dynamic.refreshRoutes()).rejects.toBe(denial)
    setScopeKey('another-session')
    pending.reject(denial)
    await refresh
    expect(enterLowcodeApplicationCatalog).not.toHaveBeenCalled()
    expect(dynamic.getSystemPageInstanceById(original.instanceId)).toBeUndefined()
    expect(load).toHaveBeenCalledOnce()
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
      beforeCommit?.()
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
})



describe('initial application navigation', () => {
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
    const guard = new ProjectNavigationGuard({
      router,
      publicPaths: new Set(['/']),
      publicHomePath: '/',
      isPlatformWorkspacePath: path => path.startsWith('/platform'),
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
