import { describe, it, expect, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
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
