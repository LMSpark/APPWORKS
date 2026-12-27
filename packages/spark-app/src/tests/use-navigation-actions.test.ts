import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, reactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import type { NavigationContext } from '../navigation/nav-types'
import type { RuntimeNavigation, RuntimeNavigationItem } from '../navigation/runtime-navigation'
import { useNavigation } from '../navigation/useNavigation'
import { createNavigationActionRegistry } from '../navigation/action-registry'

const request = vi.hoisted(() => vi.fn())
vi.mock('@spark-appworks/spark-utils', async importOriginal => ({
  ...await importOriginal<typeof import('@spark-appworks/spark-utils')>(),
  createRequest: () => ({request}),
}))

describe('useNavigation system-action handling', () => {
  it.each(['header', 'sidebar'] as const)('keeps sibling entries when a task shares the %s root', async placement => {
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/orders', component: defineComponent({})}]})
    await router.push('/orders')
    const root = reactive<RuntimeNavigation>({title: '应用', childPlacement: placement, items: [
      {id: 'group', title: '任务', itemKind: 'module', childPlacement: placement, children: [
        {id: 'orders', title: '登记', path: '/orders'}, {id: 'dispatch', title: '派单', path: '/dispatch'},
      ]},
      {id: 'list', title: '列表', path: '/list'},
    ]})
    const context: {nav?: NavigationContext} = {}
    const wrapper = mount(defineComponent({setup() {
      context.nav = useNavigation(root)
      return () => null
    }}), {global: {plugins: [router]}})
    try {
      const nav = context.nav!
      const ids = () => nav.regionItems.value[placement].map(item => item.id)
      expect(ids()).toEqual(['group', 'list'])
      root.items[0]!.childPlacement = 'parent'
      expect(ids()).toEqual(['group', 'list'])
      const other = placement === 'sidebar' ? 'header' : 'sidebar'
      root.items[0]!.childPlacement = other
      expect(ids()).toEqual(['group', 'list'])
      expect(nav.regionItems.value[other].map(item => item.id)).toEqual(['orders', 'dispatch'])
      root.items[0]!.hidden = true
      expect(nav.activePath.value.map(item => item.id)).toEqual(['group', 'orders'])
      expect(nav.regionItems.value[other]).toEqual([])
    } finally {wrapper.unmount()}
  })

  it('restores only the registered config node and its module selection in the active project', async () => {
    const tool = {projectId: 'A', pageId: 'orders'}
    const path = '/__page/ORDER'
    const router = createRouter({history: createMemoryHistory(), routes: [{
      path: `/apps/:projectId${path}`, component: defineComponent({}),
      meta: {type: 'config-page', nodeId: 'ORDER', tool, blueprintScenarioId: 'WORK'},
    }]})
    const node: RuntimeNavigationItem = {id: 'ORDER', title: '工单', itemKind: 'page', tool,
      path: `${path}?scenarioId=WORK`, blueprintScenarioId: 'WORK'}
    const unrelated = {...node, id: 'OTHER', path}
    const root = reactive<RuntimeNavigation>({projectId: 'A', title: '应用', childPlacement: 'header', items: [
      unrelated, {id: 'GROUP', title: '任务', itemKind: 'module', children: [node],
        context: {source: [{id: 'B', title: '乙'}], paramName: 'team'}},
    ]})
    const address = `${path}?scenarioId=WORK&team=B`
    await router.push(`/apps/A${address}`)
    const context: {nav?: NavigationContext} = {}
    const wrapper = mount(defineComponent({setup() {
      context.nav = useNavigation(root)
      return () => null
    }}), {global: {plugins: [router]}})
    try {
      const nav = context.nav!
      expect(nav.activePath.value.map(item => item.id)).toEqual(['GROUP', 'ORDER'])
      expect(nav.isNodeActive(unrelated)).toBe(false)
      expect(nav.moduleContext.value?.selected).toBe('B')
      const group = root.items[1]!
      group.disabled = true
      await flushPromises()
      expect(nav.activePath.value).toEqual([])
      expect(nav.moduleContext.value).toBeNull()
      group.disabled = false
      await router.push(`/apps/B${address}`)
      expect(nav.activePath.value).toEqual([])
      await router.push(`/apps/A${address}`)
      expect(nav.isNodeActive(node)).toBe(true)
      root.items = [unrelated, {...group, children: [{...node, tool: {...tool, pageId: 'dispatch'}}]}]
      await flushPromises()
      expect(nav.activePath.value).toEqual([])
    } finally {wrapper.unmount()}
  })

  it('normalizes the path without trimming slashes from query values and fragments', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/orders', component: defineComponent({})}]})
    await router.push('/orders')
    const context: {nav?: NavigationContext} = {}
    const wrapper = mount(defineComponent({setup() {
      context.nav = useNavigation({title: '任务', childPlacement: 'header', items: []})
      return () => null
    }}), {global: {plugins: [router]}})
    try {
      context.nav!.navigateToPath('orders///?folder=docs/')
      await flushPromises()
      expect(router.currentRoute.value.fullPath).toBe('/orders?folder=docs/')
      context.nav!.navigateToPath('/orders/#section/?part=/')
      await flushPromises()
      expect(router.currentRoute.value.hash).toBe('#section/?part=/')
    } finally {wrapper.unmount()}
  })

  it('keeps late candidates out of a replacement tree and reloads identical sources', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: {template: '<div />'}}]})
    await router.push('/?dept=B')
    const root = reactive<RuntimeNavigation>({title: 'Orders', childPlacement: 'header',
      items: [{id: 'shared', title: 'Orders', path: '/', context: {source: '/departments', paramName: 'dept'}}]})
    let resolveFirst: (items: unknown) => void = () => {}
    request.mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve }))
      .mockResolvedValueOnce([{id: 'B', title: 'B'}]).mockResolvedValueOnce([{bad: true}])
    const context: {nav?: NavigationContext} = {}
    mount(defineComponent({setup() {
      context.nav = useNavigation(root)
      return () => null
    }}), {global: {plugins: [router]}})
    const state = context.nav!.moduleContext
    expect(state.value?.loading).toBe(true)
    expect(state.value?.selected).toBeNull()
    root.items = [...root.items]
    await flushPromises()
    expect(state.value?.items).toEqual([{id: 'B', title: 'B'}])
    expect(state.value?.selected).toBe('B')
    resolveFirst([{id: 'A', title: 'A'}])
    await flushPromises()
    expect(state.value?.items).toEqual([{id: 'B', title: 'B'}])
    root.items = [...root.items]
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(3)
    expect(state.value?.items).toEqual([])
    expect(state.value?.error).toContain('候选格式无效')
    expect(state.value?.selected).toBeNull()
  })

  it('executes action commands without pushing unmatched routes', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div />' } }],
    })
    await router.push('/')
    await router.isReady()

    const actionNode: RuntimeNavigationItem = {
      id: 'settings-action',
      title: 'Settings',
      itemKind: 'system-action',
      path: 'settings',
    }
    const navRoot = reactive<RuntimeNavigation>({
      title: '',
      childPlacement: 'header',
      items: [actionNode],
    })
    const registry = createNavigationActionRegistry()
    const handler = vi.fn()
    registry.register('settings', handler)

    const navigationContext: { value?: NavigationContext } = {}
    const Harness = defineComponent({
      setup() {
        navigationContext.value = useNavigation(navRoot, { actionRegistry: registry })
        return () => null
      },
    })

    const push = vi.spyOn(router, 'push')
    mount(Harness, { global: { plugins: [router] } })

    const nav = navigationContext.value
    if (nav === undefined) {
      throw new Error('Navigation context was not initialized')
    }
    nav.navigateTo(actionNode)
    await Promise.resolve()

    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ command: 'settings', node: actionNode }))
    expect(push).not.toHaveBeenCalled()
    const link: RuntimeNavigationItem = {id: 'help', title: 'Help', itemKind: 'link', path: 'https://example.org/', linkTarget: 'new-tab'}
    const open = vi.spyOn(window, 'open').mockReturnValue(window)
    for (const childPlacement of ['toolbar', 'user-menu'] as const) {
      const region = childPlacement === 'toolbar' ? 'toolbar' : 'userMenu'
      navRoot.items = [{id: 'group', title: 'Group', itemKind: 'module', childPlacement, disabled: true, children: [actionNode, link]}]
      handler.mockClear()
      open.mockClear()
      nav.navigateTo(link)
      nav.navigateToPath('/settings', actionNode)
      expect(open).not.toHaveBeenCalled()
      expect(push).not.toHaveBeenCalled()
      nav.navigateTo(actionNode)
      await Promise.resolve()
      expect(handler).not.toHaveBeenCalled()
      expect(nav.regionItems.value[region]).toEqual([])
      const group = navRoot.items[0]!
      group.disabled = false
      expect(nav.regionItems.value[region]).toEqual([actionNode, link])
      nav.navigateTo(link)
      expect(document.querySelector('.r-link-opener')).not.toBeNull()
      expect(open).toHaveBeenCalledOnce()
      nav.navigateTo(actionNode)
      await Promise.resolve()
      expect(handler).toHaveBeenCalledOnce()
    }
    open.mockRestore()
  })

  it.each(['page','system-page'] as const)('opens a %s in a new tab without changing the current route or losing its input', async itemKind => {
    const component = {template: '<div />'}
    const router = createRouter({history:createMemoryHistory('/portal'), routes:[
      {path:'/apps/:projectId/start',component},
      {path:'/apps/:projectId/orders',name:'orders',component,meta:{systemPageIdentityHost:itemKind === 'system-page'}},
    ]})
    await router.push('/apps/P1/start')
    const path = '/orders?item=A&item=B#detail'
    const node: RuntimeNavigationItem = {id:'ORDER',title:'订单',path,itemKind,linkTarget:'new-tab'}
    const root = reactive<RuntimeNavigation>({title:'应用',projectId:'P1',childPlacement:'header',items:[node]})
    const context: {nav?: NavigationContext} = {}
    const onNavigationError = vi.fn()
    const wrapper = mount(defineComponent({setup() {
      context.nav = useNavigation(root,{onNavigationError})
      return () => null
    }}), {global: {plugins:[router]}})
    const open = vi.spyOn(window,'open').mockReturnValue(window)
    try {
      context.nav!.navigateTo(node)
      const extra = itemKind === 'system-page' ? '&__sparkNavigationId=ORDER' : ''
      expect(open).toHaveBeenCalledExactlyOnceWith(
        `${window.location.origin}/portal/apps/P1/orders?item=A&item=B${extra}#detail`, '_blank', 'noopener,noreferrer')
      open.mockReturnValue(null)
      context.nav!.navigateToPath(path,node)
      await flushPromises()
      expect(onNavigationError).toHaveBeenCalledWith(expect.objectContaining({message:'浏览器拦截了打开链接'}))
      root.items = [{...node,path:'/other'}]
      context.nav!.navigateTo(node)
      expect(onNavigationError).toHaveBeenCalledTimes(2)
      root.items = [{...node,disabled:true}]
      context.nav!.navigateTo(node)
      expect(open).toHaveBeenCalledTimes(2)
      expect(router.currentRoute.value.fullPath).toBe('/apps/P1/start')
    } finally {
      open.mockRestore()
      wrapper.unmount()
    }
  })

  it('opens a cross-origin self link through the standard location component', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: {template: '<div />'}}]})
    await router.push('/')
    const root = reactive<RuntimeNavigation>({title: '应用', childPlacement: 'header', items: []})
    const context: {nav?: NavigationContext} = {}
    mount(defineComponent({setup() {
      context.nav = useNavigation(root)
      return () => null
    }}), {global: {plugins: [router]}})
    const assigned: string[] = []
    const original = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        origin: original.origin,
        pathname: original.pathname,
        assign: (url: string) => { assigned.push(url) },
        replace: () => {},
      },
    })
    try {
      context.nav!.navigateTo({id: 'docs', title: 'Docs', itemKind: 'link', path: 'https://docs.example/guide', linkTarget: 'self'})
      expect(document.querySelector('.r-location')).not.toBeNull()
      expect(assigned).toEqual(['https://docs.example/guide'])
    } finally {
      Object.defineProperty(window, 'location', {configurable: true, value: original})
      document.querySelectorAll('.r-location').forEach(node => node.remove())
    }
  })

  it('isolates module selection across project and tree changes even for identical module IDs', async () => {
    const router = createRouter({history: createMemoryHistory(), routes: [
      {path: '/orders', component: {template: '<div />'}}, {path: '/details', component: {template: '<div />'}},
    ]})
    await router.push('/orders')
    const root = reactive<RuntimeNavigation>({projectId: 'A', title: 'A', childPlacement: 'header', items: [
      {id: 'shared', title: 'Orders', itemKind: 'module', context: {source: [{id: 0, title: 'Zero'}]}, children: [
        {id: 'list', title: 'List', path: '/orders'}, {id: 'detail', title: 'Detail', path: '/details'},
      ]},
    ]})
    const context: {nav?: NavigationContext} = {}
    mount(defineComponent({setup() {
      context.nav = useNavigation(root)
      return () => null
    }}), {global: {plugins: [router]}})
    const nav = context.nav!
    nav.setContextValue(0)
    await router.push('/details')
    expect(nav.moduleContext.value?.selected).toBe(0)
    nav.setContextValue('unknown')
    expect(nav.moduleContext.value?.selected).toBe(0)
    root.projectId = 'B'
    await Promise.resolve()
    expect(nav.moduleContext.value?.selected).toBeNull()
    nav.setContextValue(0)
    root.items = [...root.items]
    await Promise.resolve()
    expect(nav.moduleContext.value?.selected).toBeNull()
  })

  it('keeps the first sidebar projection when a deeper active node also resolves to sidebar', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/dev', component: { template: '<div />' } },
        { path: '/dbms', component: { template: '<div />' } },
        { path: '/workflow-designs', component: { template: '<div />' } },
        { path: '/settings', component: { template: '<div />' } },
        { path: '/page-manager', component: { template: '<div />' } },
      ],
    })
    await router.push('/settings')
    await router.isReady()

    const navRoot = reactive<RuntimeNavigation>({
      title: '',
      childPlacement: 'header',
      items: [
        {
          id: 'dev-center',
          itemKind: 'module',
          title: '开发中心',
          childPlacement: 'sidebar',
          children: [
            { id: 'dev', itemKind: 'system-page', title: '开发工作台', path: '/dev' },
            { id: 'dbms', itemKind: 'system-page', title: '数据库管理', path: '/dbms' },
            { id: 'workflow', itemKind: 'system-page', title: '工作流设计', path: '/workflow-designs' },
            {
              id: 'system-config',
              itemKind: 'module',
              title: '系统配置',
              childPlacement: 'sidebar',
              children: [
                { id: 'settings', itemKind: 'system-page', title: '系统设置', path: '/settings' },
                { id: 'page-manager', itemKind: 'system-page', title: '页面管理', path: '/page-manager' },
              ],
            },
          ],
        },
      ],
    })

    const navigationContext: { value?: NavigationContext } = {}
    const Harness = defineComponent({
      setup() {
        navigationContext.value = useNavigation(navRoot)
        return () => null
      },
    })

    mount(Harness, { global: { plugins: [router] } })

    const nav = navigationContext.value
    if (nav === undefined) {
      throw new Error('Navigation context was not initialized')
    }

    expect(nav.regionItems.value.sidebar.map((node) => node.title)).toEqual([
      '开发工作台',
      '数据库管理',
      '工作流设计',
      '系统配置',
    ])
  })
})
