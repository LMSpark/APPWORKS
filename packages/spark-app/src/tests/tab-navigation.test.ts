import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {expect, it} from 'vitest'
import {useTabPages} from '../navigation/useTabPages'
import {setDynamicRouter} from '../navigation/nav-access'
import {createDynamicRouter} from '../router/dynamic'

it.each(['retired','redirect','current'])('keeps the requested tab when closing others (%s)', async mode => {
  const component = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: ['home','review','other','redirect'].map(name => ({
    path: `/${name}`, component, meta: {title: name, pageId: name},
  }))})
  await router.push('/home')
  let controls: ReturnType<typeof useTabPages> | undefined
  const wrapper = mount(defineComponent({setup() {
    controls = useTabPages()
    return () => null
  }}), {global: {plugins: [router]}})
  if (!controls) throw Error('missing tab controls')
  try {
    await router.push('/review?status=0')
    await router.push('/other')
    await flushPromises()
    if (mode === 'redirect') router.beforeEach(to => to.path === '/review' ? '/redirect' : true)
    const close = controls.closeOthers(mode === 'retired' ? '/missing' : '/review')
    if (mode === 'redirect') await expect(close).rejects.toThrow('导航未完成')
    else await close
    expect(router.currentRoute.value.fullPath).toBe(mode === 'current' ? '/review?status=0' : mode === 'redirect' ? '/redirect' : '/other')
    expect(controls.tabs.value.some(tab => tab.id === '/other')).toBe(mode !== 'current')
    expect(controls.tabs.value.map(tab => tab.id)).toEqual(expect.arrayContaining(['/home','/review']))
  } finally {
    controls.tabs.value = []
    controls.activeTab.value = ''
    wrapper.unmount()
  }
})

it.each(['native', 'configured'])('pins only the current %s home invocation across a home change', async kind => {
  const page = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const native = kind === 'native'
  const path = native ? '/review' : '/__page/review'
  const query = native ? 'tag=A&tag=B' : 'scenarioId=WORK&additionalScenarioIds=B&additionalScenarioIds=A'
  const marker = native ? '&__sparkNavigationId=review' : ''
  const original = `${path}?${query}${marker}&filter=0#part%201`
  const detail = `${path}?${query}${marker}&filter=0&orderId=50#part%201`
  let homePath = original
  const owner = createDynamicRouter({router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
    componentMap: {'/review': page},
    loadNavigation: async () => ({title: 'App', projectId: 'APP', childPlacement: 'header', homePath,
      items: [native
        ? {id: 'review', title: 'Review', path, itemKind: 'system-page'}
        : {id: 'review', title: 'Review', path, itemKind: 'page', tool: {projectId: 'APP', pageId: 'home'}}]}),
  })
  await owner.registerRoutes()
  setDynamicRouter(owner)
  const open = async (target: string) => {
    await router.push(`/apps/APP${target}`)
    await flushPromises()
  }
  await open(original)
  let controls: ReturnType<typeof useTabPages> | undefined
  const wrapper = mount(defineComponent({setup() {
    controls = useTabPages({navigate: async fullPath => {
      await router.push(fullPath)
      if (homePath !== detail) {
        homePath = detail
        await owner.refreshRoutes()
        await flushPromises()
      }
    }})
    return () => null
  }}), {global: {plugins: [router]}})
  if (!controls) throw Error('missing tab controls')
  try {
    const first = controls.activeTab.value
    const equivalent = native ? query : 'additionalScenarioIds=A&additionalScenarioIds=B&scenarioId=WORK'
    await open(`${path}?filter=0&${equivalent}#part%201`)
    expect(controls.tabs.value).toMatchObject([{id: first, closable: false}])
    await open(native ? original.replace('tag=A&tag=B', 'tag=B&tag=A') : original.replace('#part%201', '#part2'))
    const other = controls.activeTab.value
    await open(detail)
    const last = controls.activeTab.value
    expect(controls.tabs.value.map(tab => tab.closable)).toEqual([false, true, true])
    // 关闭详情须先回到另一个标签。等待导航期间，详情已成为新首页。
    await expect(controls.closeTab(last)).rejects.toThrow('原实例保留')
    expect(controls.activeTab.value).toBe(first)
    expect(controls.tabs.value.map(tab => tab.closable)).toEqual([true, true, false])
    await controls.closeAll()
    expect(controls.tabs.value.map(tab => tab.id)).toEqual([last])
    const lookup = (id: string) => native ? owner.getSystemPageInstanceById(id) : owner.getPageRuntimeById(id)
    expect(lookup(first)).toBeUndefined()
    expect(lookup(other)).toBeUndefined()
    expect(lookup(last)).toBeDefined()
  } finally {
    controls.tabs.value = []
    controls.activeTab.value = ''
    wrapper.unmount()
  }
})

it('checks a pinned configured home before releasing any background call in single mode', async () => {
  const page = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const path = '/__page/orders'
  const homePath = `${path}?scenarioId=WORK`
  const owner = createDynamicRouter({router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
    loadNavigation: async () => ({title: 'App', projectId: 'APP', childPlacement: 'header', homePath,
      items: [{id: 'orders', title: 'Orders', path, itemKind: 'page', tool: {projectId: 'APP', pageId: 'orders'}}]}),
  })
  await owner.registerRoutes()
  setDynamicRouter(owner)
  const open = async (suffix: string) => {
    await router.push(`/apps/APP${homePath}${suffix}`)
    await flushPromises()
    const call = owner.getPageRuntime(router.currentRoute.value)
    if (!call) throw Error('missing order page')
    return call
  }
  const earlier = await open('&orderId=49')
  let controls: ReturnType<typeof useTabPages> | undefined
  const wrapper = mount(defineComponent({setup() {
    controls = useTabPages()
    return () => null
  }}), {global: {plugins: [router]}})
  if (!controls) throw Error('missing tab controls')
  const tabs = controls
  const homeDraft = {isDirty: true, subscribe: () => () => {}}
  const activeDraft = {isDirty: true, subscribe: () => () => {}}
  try {
    const home = await open('')
    home.setExternalDirtySource('draft', homeDraft)
    const active = await open('&orderId=50')
    active.setExternalDirtySource('draft', activeDraft)
    expect(tabs.tabs.value.map(tab => tab.closable)).toEqual([true, false, true])
    expect(() => tabs.setMode('single')).toThrow('未保存')
    expect(tabs.mode.value).toBe('multi')
    expect(tabs.tabs.value.map(tab => tab.id)).toEqual([earlier.instanceId, home.instanceId, active.instanceId])
    expect([earlier.destroyed, home.destroyed, active.destroyed]).toEqual([false, false, false])
    homeDraft.isDirty = false
    tabs.setMode('single')
    expect(tabs.mode.value).toBe('single')
    expect(tabs.tabs.value.map(tab => tab.id)).toEqual([active.instanceId])
    expect([earlier.destroyed, home.destroyed, active.destroyed]).toEqual([true, true, false])
    expect(active.isDirty).toBe(true)
    tabs.setMode('multi')
    expect((await open('')).instanceId).not.toBe(home.instanceId)
  } finally {
    homeDraft.isDirty = false
    activeDraft.isDirty = false
    tabs.setMode('multi')
    tabs.tabs.value = []
    tabs.activeTab.value = ''
    wrapper.unmount()
    owner.disposePageRuntimes()
  }
})

it.each(['single', 'multi'])('rechecks the configured draft at commit in %s mode', async mode => {
  const page = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const path = '/__page/orders'
  const owner = createDynamicRouter({router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
    loadNavigation: async () => ({title: 'App', projectId: 'APP', childPlacement: 'header',
      items: [{id: 'orders', title: 'Orders', path, itemKind: 'page', tool: {projectId: 'APP', pageId: 'orders'}}]}),
  })
  await owner.registerRoutes()
  setDynamicRouter(owner)
  const source = `/apps/APP${path}?scenarioId=WORK`
  const target = `${source}&orderId=50`
  await router.push(source)
  const original = owner.getPageRuntime(router.currentRoute.value)
  if (!original) throw Error('missing source')
  const draft = {isDirty: false, subscribe: () => () => {}}
  original.setExternalDirtySource('draft', draft)
  let controls: ReturnType<typeof useTabPages> | undefined
  const errors: unknown[] = []
  const wrapper = mount(defineComponent({setup() {
    controls = useTabPages()
    return () => null
  }}), {global: {plugins: [router], config: {errorHandler: error => errors.push(error)}}})
  if (!controls) throw Error('missing tab controls')
  controls.setMode('single')
  const tabs = controls
  const pause = router.beforeResolve(() => {
    draft.isDirty = true
    if (mode === 'multi') tabs.setMode('multi')
  })
  try {
    if (mode === 'single') {
      await expect(router.replace(target)).rejects.toThrow('未保存')
      expect(router.currentRoute.value.fullPath).toBe(source)
      expect(router.options.history.location).toBe(source)
      expect(tabs.activeTab.value).toBe(original.instanceId)
      expect(original.isDirty).toBe(true)
      expect(owner.getPageRuntimeNames()).toHaveLength(1)
      pause()
      draft.isDirty = false
      await router.replace(target)
    } else await router.replace(target)
    await flushPromises()
    expect(errors).toEqual([])
    expect(router.currentRoute.value.fullPath).toBe(target)
    expect(tabs.activeTab.value).toBe(owner.getPageRuntime(router.currentRoute.value)?.instanceId)
    expect(original.destroyed).toBe(mode === 'single')
    expect(tabs.tabs.value).toHaveLength(mode === 'single' ? 1 : 2)
  } finally {
    pause()
    draft.isDirty = false
    tabs.setMode('multi')
    tabs.tabs.value = []
    tabs.activeTab.value = ''
    wrapper.unmount()
    owner.disposePageRuntimes()
  }
})
