import { describe, it, expect, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import {PlatformNavigationSession} from '../../router/platform-navigation-session'
import { createDynamicRouter } from '../../router/dynamic'
import type { RuntimeNavigation } from '../../navigation/runtime-navigation'

const DummyPage = defineComponent({
  name: 'DummyPage',
  template: '<div />',
})

const PRE_AUTH_NAV: RuntimeNavigation = {
  id: 'root',
  title: 'root',
  childPlacement: 'header',
  items: [
    {
      id: 'login-node',
      title: 'login',
      itemKind: 'system-page',
      path: '/login',
      children: [],
    },
    {
      id: 'demo-node',
      title: 'demo',
      itemKind: 'system-page',
      path: '/demo/template-dsl',
      children: [],
    },
  ],
}

describe('DynamicRouter unauthorized fallback', () => {
  it('falls back to preAuthNavTree when loadNavigation returns 401', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const loadNavigation = vi.fn().mockRejectedValue({ status: 401 })

    const dynamicRouter = createDynamicRouter({
      router,
      pageComponent: DummyPage,
      loadNavigation,
      preAuthNavTree: PRE_AUTH_NAV,
      isAuthenticated: () => true,
      applicationPathPrefix: '/apps/:projectId',
    })

    await expect(dynamicRouter.registerRoutes()).resolves.toBeUndefined()
    expect(loadNavigation).toHaveBeenCalledOnce()
    expect(dynamicRouter.getRegisteredRoutes()).toContain('/login')
    expect(dynamicRouter.getRegisteredRoutes()).toContain('/demo/template-dsl')
  })

  it('falls back to preAuthNavTree when loadNavigation returns 401 and user is not authenticated', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const loadNavigation = vi.fn().mockRejectedValue({ status: 401 })

    const dynamicRouter = createDynamicRouter({
      router,
      pageComponent: DummyPage,
      loadNavigation,
      preAuthNavTree: PRE_AUTH_NAV,
      isAuthenticated: () => false,
    })

    await expect(dynamicRouter.registerRoutes()).resolves.toBeUndefined()
    expect(loadNavigation).not.toHaveBeenCalled()
    expect(dynamicRouter.getRegisteredRoutes()).toContain('/login')
  })

  it('releases a pending read when a non-reactive platform switch is observed off', async () => {
    let enabled = true
    const retire = vi.fn()
    const session = new PlatformNavigationSession(() => enabled, retire)
    session.commit(PRE_AUTH_NAV)
    let fail!: (reason: Error) => void
    const delayed = new Promise<RuntimeNavigation>((_, reject) => {fail = reject})
    const pending = session.read(() => delayed)
    enabled = false
    expect(session.current()).toBeNull()
    enabled = true
    fail(new Error('原平台请求失败'))
    await expect(pending).resolves.toBeNull()
    expect(retire).toHaveBeenCalledExactlyOnceWith(PRE_AUTH_NAV)
    expect(session.current()).toBeNull()
    await expect(session.read(async () => {throw Error('新请求失败')})).rejects.toThrow('新请求失败')
  })

  it('retires every overlapping platform read on observed deactivation without affecting a later retry', async () => {
    let enabled = true
    const retire = vi.fn()
    const session = new PlatformNavigationSession(() => enabled, retire)
    session.commit(PRE_AUTH_NAV)
    let finish!: (tree: RuntimeNavigation) => void
    const first = session.read(() => new Promise(resolve => {finish = resolve}))
    const second = session.read(async () => {throw Error('停用期间的失败')})
    enabled = false
    await expect(second).resolves.toBeNull()
    enabled = true
    const retry = session.read(async () => ({...PRE_AUTH_NAV, id: 'fresh'}))
    finish(PRE_AUTH_NAV)
    await expect(first).resolves.toBeNull()
    expect(retire).toHaveBeenCalledExactlyOnceWith(PRE_AUTH_NAV)
    await expect(retry).resolves.toMatchObject({id: 'fresh'})
  })

  it('rechecks an independently disabled platform on access before navigation refresh', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: []})
    let enabled = true
    const dynamic = createDynamicRouter({
      router, pageComponent: DummyPage, componentMap: {'/login': DummyPage},
      applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => ({...PRE_AUTH_NAV, projectId: 'APP'}),
      loadPlatformNavigation: async () => ({...PRE_AUTH_NAV, id: 'platform'}),
      isPlatformNavigationEnabled: () => enabled,
    })
    await dynamic.registerRoutes()
    await router.push('/apps/APP/login')
    const app = dynamic.getSystemPageInstance(router.currentRoute.value)
    await router.push('/platform/login')
    const platform = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!app || !platform) throw Error('缺少同路径应用和平台实例')
    expect(dynamic.getNavTree()?.id).toBe('platform')
    enabled = false
    expect.soft(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
    expect.soft(dynamic.getSystemPageInstanceById(platform.instanceId)).toBeUndefined()
    expect.soft(dynamic.getNavTree()).toBeNull()
    expect(dynamic.getSystemPageInstanceById(app.instanceId)?.view).toBe(app.view)
    await router.push('/platform/login?retry=1')
    expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
    enabled = true
    expect(dynamic.getSystemPageInstanceById(platform.instanceId)).toBeUndefined()
    expect(dynamic.getNavTree()).toBeNull()
  })

  it('keeps a public login instance available by ID while the signed-in navigation is pending', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: []})
    let active = false
    const dynamic = createDynamicRouter({
      router, pageComponent: DummyPage, componentMap: {'/login': DummyPage},
      loadNavigation: vi.fn(), preAuthNavTree: PRE_AUTH_NAV, isAuthenticated: () => active,
      readNavigationScope: () => active ? {projectId: 'project', scopeKey: 'next'} : undefined,
    })
    await dynamic.registerRoutes()
    await router.push('/login')
    const login = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!login) throw Error('公开登录页未装配')
    active = true
    expect(dynamic.getSystemPageInstanceById(login.instanceId)?.view).toBe(login.view)
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId).toBe(login.instanceId)
  })

  it('uses preAuthNavTree when not authenticated without calling loadNavigation', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const loadNavigation = vi.fn()

    const dynamicRouter = createDynamicRouter({
      router,
      pageComponent: DummyPage,
      loadNavigation,
      preAuthNavTree: PRE_AUTH_NAV,
      isAuthenticated: () => false,
    })

    await dynamicRouter.registerRoutes()
    expect(loadNavigation).not.toHaveBeenCalled()
    expect(dynamicRouter.getNavTree()).toEqual(PRE_AUTH_NAV)
  })
})
