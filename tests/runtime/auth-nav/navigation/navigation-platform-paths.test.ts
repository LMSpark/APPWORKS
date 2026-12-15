import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'
import { SYSTEM_PAGE_NAVIGATION_ID_QUERY, type RuntimeNavigation } from '@spark-appworks/spark-app'
import { buildConfigPageNavigationPath } from '@/platform-adapters/application-access/application-scope'
import { useNavigation } from '../../../../packages/spark-app/src/navigation/useNavigation'
import { CROSS_PROJECT_REF_HOST_ROUTE_NAME } from '../../../../packages/spark-app/src/router/cross-project-ref-route'

type NavigateToPath = {
  (path: string): void}

const refreshRoutesMock = vi.hoisted(() => vi.fn<() => Promise<RuntimeNavigation | null>>())
const getDynamicRouterMock = vi.hoisted(() => vi.fn(() => null))

vi.mock('../../../../packages/spark-app/src/navigation/nav-access', () => ({
  getDynamicRouter: getDynamicRouterMock,
  refreshRoutes: refreshRoutesMock,
}))

type MountedNavigationProbe = {
  moduleContext: ReturnType<typeof useNavigation>['moduleContext']
  router: Router
  navigateToPath: NavigateToPath
  setContextValue: ReturnType<typeof useNavigation>['setContextValue']
  navigateTo: ReturnType<typeof useNavigation>['navigateTo']
  isNodeActive: ReturnType<typeof useNavigation>['isNodeActive']}

type NavigationProbeOptions = Readonly<{
  identityHostScenario?: 'dashboard' | 'scope-collision'
}>

const DummyPage = defineComponent({
  name: 'DummyPage',
  setup() {
    return () => h('div')
  },
})

const NAV_ROOT: RuntimeNavigation = {
  id: 'root',
  title: 'root',
  childPlacement: 'header',
  items: [],
}

async function mountNavigationProbe(
  initialPath: string,
  root: RuntimeNavigation = NAV_ROOT,
  options: NavigationProbeOptions = {},
): Promise<MountedNavigationProbe> {
  let navigateToPath: NavigateToPath | null = null
  let navigateTo: ReturnType<typeof useNavigation>['navigateTo'] | null = null
  let isNodeActive: ReturnType<typeof useNavigation>['isNodeActive'] | null = null
  let moduleContext: ReturnType<typeof useNavigation>['moduleContext'] | undefined
  let setContextValue: ReturnType<typeof useNavigation>['setContextValue'] | null = null

  const ProbeRoot = defineComponent({
    name: 'ProbeRoot',
    setup() {
      const navigation = useNavigation(root)
      navigateToPath = navigation.navigateToPath
      navigateTo = navigation.navigateTo
      isNodeActive = navigation.isNodeActive
      moduleContext = navigation.moduleContext
      setContextValue = navigation.setContextValue
      return () => h('div')
    },
  })

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/demo/r-form-compare',
        name: 'demo-r-form-compare',
        component: DummyPage,
        meta: { type: 'system-page' },
      },
      {
        path: '/apps/:projectId/home',
        name: 'application-home',
        component: DummyPage,
        meta: { type: 'system-page' },
      },
      {
        path: '/apps/:projectId/dashboard',
        name: 'application-dashboard',
        component: DummyPage,
        meta: {
          type: 'system-page',
          ...(options.identityHostScenario === undefined ? {} : { systemPageIdentityHost: true }),
        },
      },
      {
        path: '/apps/:projectId/dataset-demo',
        name: 'application-dataset-demo-config',
        component: DummyPage,
        meta: { type: 'config-page', pageId: '06c56d10-4ff6-4c4d-a6ce-772536592c75' },
      },
      {
        path: '/apps/:projectId/dataset-demo',
        name: 'application-dataset-demo-ref',
        component: DummyPage,
        meta: {
          type: 'cross-project-ref',
          refProjectId: 'demo-project',
          refPath: '@app:demo-project/dataset-demo',
          refPageId: 'dataset-demo',
        },
      },
      {
        path: '/apps/:projectId/__ref/:refNodeId',
        name: CROSS_PROJECT_REF_HOST_ROUTE_NAME,
        component: DummyPage,
        meta: {
          type: 'cross-project-ref',
          crossProjectRefHost: true,
        },
      },
    ],
  })

  if (options.identityHostScenario === 'scope-collision') {
    router.addRoute({ path: '/public-home', name: 'public-home', component: DummyPage, meta: { type: 'system-page' } })
    router.addRoute({ path: '/dashboard', name: 'public-dashboard', component: DummyPage,
      meta: { type: 'system-page', systemPageIdentityHost: true } })
    router.addRoute({ path: '/platform/home', name: 'platform-home', component: DummyPage, meta: { type: 'system-page' } })
    router.addRoute({ path: '/platform/dashboard', name: 'platform-dashboard', component: DummyPage,
      meta: { type: 'system-page', systemPageIdentityHost: true } })
  }

  await router.push(initialPath)
  await router.isReady()

  mount(ProbeRoot, {
    global: {
      plugins: [router],
    },
  })

  if (navigateToPath === null) {
    throw new Error('navigation probe did not expose navigateToPath')
  }
  if (navigateTo === null) {
    throw new Error('navigation probe did not expose navigateTo')
  }
  if (isNodeActive === null) throw new Error('navigation probe did not expose isNodeActive')

  const resolvedNavigateToPath: NavigateToPath = navigateToPath
  const resolvedNavigateTo: ReturnType<typeof useNavigation>['navigateTo'] = navigateTo
  const resolvedIsNodeActive: ReturnType<typeof useNavigation>['isNodeActive'] = isNodeActive

  if (setContextValue === null) throw new Error('navigation probe did not expose setContextValue')
  if (!moduleContext) throw new Error('missing module context')
  return { moduleContext, router, navigateToPath: resolvedNavigateToPath, navigateTo: resolvedNavigateTo, isNodeActive: resolvedIsNodeActive, setContextValue }
}

describe('useNavigation platform paths', () => {
  it('does not restore another navigation instance selection for the same module', async () => {
    const root = {...NAV_ROOT, items: [{id: 'shared', title: 'Home', path: '/home',
      context: {source: [{id: 'D1', title: 'Department'}]}}]}
    const first = await mountNavigationProbe('/apps/homepage/home', root)
    first.setContextValue('D1')
    expect(first.moduleContext.value?.selected).toBe('D1')
    const second = await mountNavigationProbe('/apps/homepage/home', root)
    expect(second.moduleContext.value?.selected).toBeNull()
  })

  it.each(['', '?dept=removed', '?dept=0'])('exposes only a unique current module option for %s', async query => {
    const {moduleContext, setContextValue, router} = await mountNavigationProbe(`/apps/homepage/home${query}`, {
      ...NAV_ROOT, items: [{id: 'orders', title: 'Orders', path: '/home', context: {
        source: [{id: 0, title: 'Number'}, {id: '0', title: 'Text'}, {id: 'B', title: 'Current'}],
        paramName: 'dept', defaultValue: 'removed',
      }}],
    })
    expect(moduleContext.value?.selected).toBeNull()
    const replace = vi.spyOn(router, 'replace')
    setContextValue('removed')
    setContextValue(0)
    expect(replace).not.toHaveBeenCalled()
    setContextValue('B')
    await flushPromises()
    expect(moduleContext.value?.selected).toBe('B')
  })

  it('tracks confirmed query changes and history without losing the page fragment', async () => {
    const path = '/apps/homepage/home'
    const {router, moduleContext, setContextValue} = await mountNavigationProbe(`${path}?dept=A#details`, {
      ...NAV_ROOT, items: [{id: 'orders', title: 'Orders', path: '/home',
        context: {source: [{id: 'A', title: 'A'}, {id: 'B', title: 'B'}, {id: 0, title: 'Zero'}], paramName: 'dept', defaultValue: 'A'}}],
    })
    const selected = () => moduleContext.value?.selected
    await router.push(`${path}?dept=B#details`)
    expect(selected()).toBe('B')
    router.back()
    await flushPromises()
    expect(selected()).toBe('A')
    setContextValue(0)
    await flushPromises()
    expect(selected()).toBe(0)
    expect(router.currentRoute.value.fullPath).toBe(`${path}?dept=0#details`)
    setContextValue(null)
    await flushPromises()
    expect(selected()).toBeNull()
    expect(router.currentRoute.value.query['dept']).toBe('')
    await router.push(path)
    expect(selected()).toBe('A')
    router.beforeEach(() => false)
    setContextValue('B')
    await flushPromises()
    expect(selected()).toBe('A')
  })

  it.each(['?dept=', '?dept', '?dept=A&dept=B'])('keeps a non-scalar or empty selection unset for %s', async query => {
    const {moduleContext} = await mountNavigationProbe(`/apps/homepage/home${query}`, {
      ...NAV_ROOT, items: [{id: 'orders', title: 'Orders', path: '/home',
        context: {source: [], paramName: 'dept', defaultValue: 'A'}}],
    })
    expect(moduleContext.value?.selected).toBeNull()
  })

  it('keeps repeated scenario arguments when a module context changes', async () => {
    const { router, setContextValue } = await mountNavigationProbe('/apps/homepage/home?additionalScenarioIds=S2&additionalScenarioIds=S3&bare&blank=', {
      ...NAV_ROOT, items: [{ id: 'module', title: 'Module', path: '/home', itemKind: 'system-page',
        context: { source: [{ id: 'D1', title: 'Department' }], paramName: 'dept' } }],
    })
    setContextValue('D1')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ additionalScenarioIds: ['S2', 'S3'], bare: null, blank: '', dept: 'D1' })
    setContextValue(null)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({additionalScenarioIds: ['S2', 'S3'], bare: null, blank: ''})
  })
  beforeEach(() => {
    refreshRoutesMock.mockReset()
    refreshRoutesMock.mockResolvedValue(null)
  })

  it('keeps platform system pages unprefixed when current route is application scoped', async () => {
    const { router, navigateToPath } = await mountNavigationProbe('/apps/homepage/home')

    navigateToPath('/demo/r-form-compare')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/demo/r-form-compare')
  })

  it('still prefixes application system pages from bare paths', async () => {
    const { router, navigateToPath } = await mountNavigationProbe('/apps/homepage/home')

    navigateToPath('/dashboard?scenarioId=S1&additionalScenarioIds=S2&additionalScenarioIds=S3&bare&blank=#section')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/apps/homepage/dashboard')
    expect(router.currentRoute.value.query).toEqual({ scenarioId: 'S1', additionalScenarioIds: ['S2', 'S3'], bare: null, blank: '' })
    expect(router.currentRoute.value.hash).toBe('#section')
  })

  it('navigates a config node with its tool identity and scenario call parameter', async () => {
    const node={id:'orders-node',title:'Orders',itemKind:'page' as const,
      path:buildConfigPageNavigationPath('orders-node','SPACE & 2'),
      tool:{projectId:'homepage',pageId:'orders-tool'}}
    const {router,navigateTo}=await mountNavigationProbe('/apps/homepage/home',{...NAV_ROOT,items:[node]})
    router.addRoute({path:'/apps/:projectId/__page/orders-node',name:'nav-orders-node',component:DummyPage,
      meta:{type:'config-page',nodeId:node.id,tool:node.tool}})
    navigateTo(node)
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/apps/homepage/__page/orders-node')
    expect(router.currentRoute.value.query).toEqual({scenarioId:'SPACE & 2'})
    expect(router.currentRoute.value.meta['tool']).toEqual(node.tool)
  })

  it('excludes disabled branches from active paths and direct navigation by child', async () => {
    const child = {id: 'paused', title: 'Paused', itemKind: 'page' as const, path: '/dashboard'}
    const ready = {...child, id: 'ready'}
    const {router, navigateTo, isNodeActive} = await mountNavigationProbe('/apps/homepage/dashboard', {
      ...NAV_ROOT, items: [{id: 'parent', title: 'Parent', itemKind: 'module', disabled: true, children: [child]}, ready],
    })
    expect(isNodeActive(child)).toBe(false)
    expect(isNodeActive(ready)).toBe(true)
    const push = vi.spyOn(router, 'push')
    navigateTo(child)
    await flushPromises()
    expect(push).not.toHaveBeenCalled()
  })

  it('navigates same-path mapped page nodes with their identity and derives active state from route meta', async () => {
    const first = { id: 'dashboard-one', title: 'Dashboard One', itemKind: 'page' as const, path: '/dashboard?view=one' }
    const second = { id: 'dashboard-two', title: 'Dashboard Two', itemKind: 'page' as const, path: '/dashboard?view=two' }
    const { router, navigateTo, navigateToPath, isNodeActive } = await mountNavigationProbe('/apps/homepage/home', {
      ...NAV_ROOT, items: [first, second],
    }, { identityHostScenario: 'dashboard' })
    router.beforeResolve(to => {
      const identity = to.query[SYSTEM_PAGE_NAVIGATION_ID_QUERY]
      if (typeof identity === 'string') {
        to.meta['nodeId'] = identity
        to.meta['systemPageIdentityState'] = 'resolved'
      } else {
        delete to.meta['nodeId']
        to.meta['systemPageIdentityState'] = 'error'
      }
    })

    navigateTo(second)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'two', [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: 'dashboard-two' })
    expect(router.currentRoute.value.meta['nodeId']).toBe('dashboard-two')
    expect(isNodeActive(second)).toBe(true)
    expect(isNodeActive(first)).toBe(false)

    navigateToPath('/dashboard?view=one')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'one' })
    expect(isNodeActive(first)).toBe(false)
    expect(isNodeActive(second)).toBe(false)
  })

  it('fails closed for reserved target markers and navigates groups through the actual leaf node', async () => {
    const leaf = { id: 'leaf', title: 'Leaf', itemKind: 'system-page' as const, path: '/dashboard#details?mode=A' }
    const group = { id: 'group', title: 'Group', itemKind: 'module' as const, children: [leaf] }
    const { router, navigateTo } = await mountNavigationProbe('/apps/homepage/home', {
      ...NAV_ROOT, items: [group],
    }, { identityHostScenario: 'dashboard' })

    navigateTo(group)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: 'leaf' })
    expect(router.currentRoute.value.hash).toBe('#details?mode=A')

    await router.push('/apps/homepage/home')
    expect(() => navigateTo({ id: 'reserved', title: 'Reserved', itemKind: 'system-page', path: `/dashboard?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=forged` }))
      .toThrow('系统页面目标使用保留身份参数：reserved')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/apps/homepage/home')
  })

  it.each([
    ['/apps/homepage/home', 'application-dashboard', '/apps/homepage/dashboard'],
    ['/platform/home', 'platform-dashboard', '/platform/dashboard'],
    ['/public-home', 'public-dashboard', '/dashboard'],
  ])('selects the %s route when public, application, and platform identity hosts share a path', async (initialPath, routeName, targetPath) => {
    const node = { id: `node-${routeName}`, title: routeName, itemKind: 'system-page' as const, path: '/dashboard' }
    const { router, navigateTo } = await mountNavigationProbe(initialPath, { ...NAV_ROOT, items: [node] }, { identityHostScenario: 'scope-collision' })
    router.beforeResolve(to => {
      const identity = to.query[SYSTEM_PAGE_NAVIGATION_ID_QUERY]
      if (typeof identity === 'string') {
        to.meta['nodeId'] = identity
        to.meta['systemPageIdentityState'] = 'resolved'
      }
    })

    navigateTo(node)
    await flushPromises()

    expect(router.currentRoute.value.name).toBe(routeName)
    expect(router.currentRoute.value.path).toBe(targetPath)
    expect(router.currentRoute.value.query[SYSTEM_PAGE_NAVIGATION_ID_QUERY]).toBe(node.id)
  })

  it('uses the named cross-project route when another route has the same path', async () => {
    const { router, navigateToPath } = await mountNavigationProbe('/apps/homepage/home')

    navigateToPath('/dataset-demo')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('application-dataset-demo-ref')
    expect(router.currentRoute.value.meta['refProjectId']).toBe('demo-project')
  })

  it('refreshes stale routes and opens ref nodes through the host route', async () => {
    const { router, navigateTo } = await mountNavigationProbe('/apps/homepage/home')

    const node = {
      id: '06c56d10-4ff6-4c4d-a6ce-772536592c75',
      title: 'project list ref',
      itemKind: 'ref' as const,
      path: '/project-list',
      refPath: '@app:engineering-pm/project-list',
      refProjectId: 'engineering-pm',
      children: [],
    }
    refreshRoutesMock.mockResolvedValueOnce({...NAV_ROOT, projectId: 'homepage', items: [
      {id: 'group', title: '菜单', children: [{...node, title: '新标题'}]},
    ]})
    navigateTo(node)
    await flushPromises()

    expect(refreshRoutesMock).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.name).toBe(CROSS_PROJECT_REF_HOST_ROUTE_NAME)
    expect(router.currentRoute.value.params['refNodeId']).toBe('06c56d10-4ff6-4c4d-a6ce-772536592c75')
    expect(router.hasRoute(CROSS_PROJECT_REF_HOST_ROUTE_NAME)).toBe(true)
  })

  it.each(['failed', 'empty', 'removed', 'disabled parent', 'broken', 'duplicate', 'other project', 'retargeted', 'changed in place'])(
    'keeps the source when the reference refresh is %s', async mode => {
      const {router, navigateTo} = await mountNavigationProbe('/apps/homepage/home')
      const node = {id: 'link', title: '原引用', itemKind: 'ref' as const, refPath: '@app:orders/list', refProjectId: 'orders'}
      const tree: RuntimeNavigation = {...NAV_ROOT, projectId: 'homepage', items: [node]}
      if (mode === 'removed') tree.items = []
      if (mode === 'disabled parent') tree.items = [{id: 'group', title: '菜单', disabled: true, children: [node]}]
      if (mode === 'broken') tree.items = [{...node, refBroken: true}]
      if (mode === 'duplicate') tree.items.push({...node})
      if (mode === 'other project') tree.projectId = 'other'
      if (mode === 'retargeted') tree.items = [{...node, refProjectId: 'other'}]
      if (mode === 'failed') refreshRoutesMock.mockRejectedValueOnce(Error('读取失败'))
      else refreshRoutesMock.mockResolvedValueOnce(mode === 'empty' ? null : tree)
      const push = vi.spyOn(router, 'push')
      navigateTo(node)
      if (mode === 'changed in place') node.refPath = '@app:orders/other'
      await flushPromises()
      expect(refreshRoutesMock).toHaveBeenCalledOnce()
      expect(push).not.toHaveBeenCalled()
      expect(router.currentRoute.value.path).toBe('/apps/homepage/home')
    },
  )

  it('ends the original reference navigation when a later route is committed during refresh', async () => {
    const {router, navigateTo} = await mountNavigationProbe('/apps/homepage/home')
    let finishRefresh: () => void = () => undefined
    const node = {id: 'old-reference', title: '原引用', itemKind: 'ref' as const, refPath: '@app:engineering-pm/project-list'}
    refreshRoutesMock.mockImplementationOnce(() => new Promise(resolve => {
      finishRefresh = () => resolve({...NAV_ROOT, projectId: 'homepage', items: [node]})
    }))
    navigateTo(node)
    expect(refreshRoutesMock).toHaveBeenCalledOnce()
    await router.push('/apps/APP-B/dashboard')
    finishRefresh()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/apps/APP-B/dashboard')
  })
})
