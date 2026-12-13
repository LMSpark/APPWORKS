import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createDynamicRouter } from '../../router/dynamic'
import type { RuntimeNavigation } from '../../navigation/runtime-navigation'

const DummyPage = defineComponent({ name: 'DummyPage', template: '<div />' })

const APP_NAV: RuntimeNavigation = {
  id: 'root',
  projectId: 'P1',
  title: 'app',
  childPlacement: 'header',
  items: [
    { id: 'untargeted', title: '未绑定', itemKind: 'page', path: '/legacy/form.html', children: [] },
    { id: 'targeted', title: '已绑定', itemKind: 'page', path: '/orders',
      tool: { projectId: 'P1', pageId: 'orders-tool' }, blueprintScenarioId: 'orders-space', children: [] },
  ],
}

describe('DynamicRouter untargeted config page', () => {
  it('keeps disabled entries visible without registering their routes or descendants', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const menu: RuntimeNavigation = {...APP_NAV, items: [
      {id: 'paused', title: 'Paused', itemKind: 'page', path: '/paused', disabled: true},
      {id: 'folder', title: 'Folder', itemKind: 'module', disabled: true, children: APP_NAV.items},
      {id: 'ready', title: 'Ready', itemKind: 'page', path: '/ready', tool: {projectId: 'P1', pageId: 'ready'}},
    ]}
    const dynamic = createDynamicRouter({router, pageComponent: DummyPage, loadNavigation: async () => menu})
    await dynamic.registerRoutes()
    expect(dynamic.getApplicationNavTree()?.items).toEqual(menu.items)
    expect(router.hasRoute('nav-ready')).toBe(true)
    expect(router.hasRoute('nav-paused')).toBe(false)
    expect(router.hasRoute('nav-targeted')).toBe(false)
    expect(router.hasRoute('nav-untargeted')).toBe(false)
  })

  it('registers an explicit error route for the untargeted node without failing the navigation', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamicRouter = createDynamicRouter({
      router,
      pageComponent: DummyPage,
      loadNavigation: vi.fn().mockResolvedValue(APP_NAV),
      preAuthNavTree: { id: 'pre', title: 'pre', childPlacement: 'header', items: [] },
      isAuthenticated: () => true,
    })

    await expect(dynamicRouter.registerRoutes()).resolves.toBeUndefined()

    const routes = router.getRoutes()
    const untargeted = routes.find(route => route.name === 'nav-untargeted')
    const targeted = routes.find(route => route.name === 'nav-targeted')
    expect(untargeted?.meta).toMatchObject({ type: 'invalid-config-page', pageId: 'untargeted', nodeId: 'untargeted' })
    expect(targeted?.meta).toMatchObject({
      type: 'config-page', pageId: 'orders-tool', nodeId: 'targeted', blueprintScenarioId: 'orders-space',
    })
  })

  it('rejects a conflicting main scenario before opening the registered node', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const dynamic = createDynamicRouter({
      router, pageComponent: DummyPage, loadNavigation: async () => APP_NAV,
      preAuthNavTree: {id:'pre', title:'pre', childPlacement:'header', items:[]},
      isAuthenticated: () => true,
    })
    await dynamic.registerRoutes()
    await router.push({name:'nav-targeted', query:{scenarioId:'other-space'}})
    expect(() => dynamic.getPageRuntime(router.currentRoute.value)).toThrow(/scenarioId/)
  })
})
