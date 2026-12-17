import {describe, expect, it, vi} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, onBeforeUnmount, watch} from 'vue'
import {createMemoryHistory, createRouter, useRoute} from 'vue-router'
import {createFlowBusinessPageRegistry, createFlowBusinessTabBuilder} from '@/views/features/workflow/flow-runtime/run-page/model/flow-run-business-tab'
import FlowRunRouteRenderer from '@/views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer.vue'

vi.mock('@spark-appworks/spark-component', () => ({DisplayAlert: defineComponent({props: ['title'], template: '<div>{{ title }}</div>'})}))

describe('embedded workflow business route', () => {
  const source = {flowObjectId:'instance', flowModelId:'model', stepId:'step', busRowId:'fallback'}
  it.each(['rowid=A&rowid=B', 'rowid=A&%72owid=A', 'busRowid=&busRowid=B'])('拒绝重复业务参数 %s', queryString => {
    const build = createFlowBusinessTabBuilder(() => new Set(['/business']))
    const resolve = vi.fn()
    const tab = build({tabKey: 'form', label: '业务', sourcePath: '/business', queryString}, {resolve}, source)
    expect(tab.routeLocation).toBeNull()
    expect(tab.routeError).toContain('业务表单参数重复')
    expect(resolve).not.toHaveBeenCalled()
  })

  it('多值引用不挂载子页，修正后按同一正式键交给路由和组件', async () => {
    const read = vi.fn()
    const Child = defineComponent({props: ['rowid', 'note'], setup(props) {
      read(useRoute().query['rowid'], props['rowid'], props['note'])
      return () => h('p', '业务详情')
    }})
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/business', component: Child}]})
    const registry = {set: vi.fn()}
    const wrapper = mount(FlowRunRouteRenderer, {props: {
      route: router.resolve('/business?rowid=A&rowid=B'), cacheKey: 'bad', tabKey: 'form', registry,
    }, global: {plugins: [router]}})
    try {
      await flushPromises()
      expect(read).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('业务表单参数重复')
      expect(registry.set).toHaveBeenLastCalledWith('form', null)
      const build = createFlowBusinessTabBuilder(() => new Set(['/business']))
      const tab = build({tabKey: 'form', label: '业务', sourcePath: '/business', queryString: 'rowid=A%26B&note='}, router, source)
      await wrapper.setProps({route: tab.routeLocation!, cacheKey: tab.cacheKey})
      await flushPromises()
      expect(read).toHaveBeenCalledExactlyOnceWith('A&B', 'A&B', '')
    } finally {wrapper.unmount()}
  })

  it('同一表单切换对象时，原监听、卸载和迟到读取均保留原路由', async () => {
    const reads: string[] = [], exits: string[] = []
    const pending: Array<() => string> = []
    const registry = {set: vi.fn()}
    const Child = defineComponent({props: ['rowid'], setup(props, {expose}) {
      const route = useRoute()
      const key = () => String(route.query['rowid'])
      expose({flowSubmit: key})
      pending.push(key)
      watch(key, value => reads.push(value), {immediate: true, flush: 'sync'})
      onBeforeUnmount(() => exits.push(key()))
      return () => h('p', [key(), String(props['rowid'])].join('/'))
    }})
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/business', component: Child}]})
    await router.push('/business?rowid=outer')
    const wrapper = mount(FlowRunRouteRenderer, {props: {
      route: router.resolve('/business?rowid=first'), cacheKey: 'shared', tabKey: 'form', registry,
    }, global: {plugins: [router]}})
    try {
      await flushPromises()
      expect(wrapper.text()).toBe('first/first')
      expect(registry.set).toHaveBeenLastCalledWith('form', expect.objectContaining({flowSubmit: pending[0]}))
      await wrapper.setProps({route: router.resolve('/business?rowid=second')})
      await flushPromises()
      expect(wrapper.text()).toBe('second/second')
      expect(registry.set).toHaveBeenLastCalledWith('form', expect.objectContaining({flowSubmit: pending[1]}))
      expect.soft(reads).toEqual(['first', 'second'])
      expect.soft(exits).toEqual(['first'])
      expect.soft(pending.map(read => read())).toEqual(['first', 'second'])
      expect(router.currentRoute.value.query['rowid']).toBe('outer')
    } finally {wrapper.unmount()}
  })

  it.each(['flowobjid=other', 'flowid=other', 'stepid=', 'busRowid=explicit', 'bus-rowid=other',
    'work-form-id=other', 'formkey=other', 'pageParam=other', '%66lowobjid=other'])('blocks a conflicting host identity %s before mounting', async query => {
    const read = vi.fn()
    const Child = defineComponent({setup() {read(useRoute().query); return () => h('p', '业务详情')}})
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/business', component: Child}]})
    const registry = {set: vi.fn()}
    const wrapper = mount(FlowRunRouteRenderer, {props: {
      route: router.resolve(`/business?${query}`), cacheKey:'context', tabKey:'form', registry,
      fallbackProps: {flowid:'model', flowobjid:'instance', stepid:'step', workFormId:'form', pageParam:'saved', busRowid:'fallback'},
    }, global: {plugins:[router]}})
    try {
      await flushPromises()
      expect(read).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('宿主')
      expect(registry.set).toHaveBeenLastCalledWith('form', null)
    } finally {wrapper.unmount()}
  })

  it('keeps matching workflow identity and independent business filters', async () => {
    const Child = defineComponent({
      props: ['flowid', 'flowobjid', 'stepid', 'workFormId', 'pageParam', 'busRowid'],
      setup(props) {const route = useRoute(); return () => h('p', JSON.stringify({props, query:route.query}))},
    })
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/business', component: Child}]})
    await router.push('/business')
    const wrapper = mount(FlowRunRouteRenderer, {props: {
      route: router.resolve('/business?busRowid=fallback&flowobjid=instance&formkey=form&rowid=explicit&filter=0'), cacheKey: 'context', tabKey: 'form', registry: {set: vi.fn()},
      fallbackProps: {flowid: 'model', flowobjid: 'instance', stepid: 'step', workFormId: 'form', pageParam: 'saved', busRowid: 'fallback'},
    }, global: {plugins: [router]}})
    try {
      await flushPromises()
      expect(JSON.parse(wrapper.text())).toEqual({
        props: {flowid: 'model', flowobjid: 'instance', stepid: 'step', workFormId: 'form', pageParam: 'saved', busRowid: 'fallback'},
        query: {busRowid:'fallback', flowobjid:'instance', formkey:'form', rowid:'explicit', filter:'0'},
      })
      await wrapper.setProps({fallbackProps: {flowid:'model', flowobjid:'next', stepid:'step', workFormId:'form', pageParam:'saved', busRowid:'fallback'}})
      await flushPromises()
      expect(wrapper.text()).toContain('宿主')
    } finally {wrapper.unmount()}
  })

  it('binds a real exposed callback to its original receiver for exactly one mount', async () => {
    const receiver = {key:'original', flowSubmit() {return this.key}}
    const Child = defineComponent({setup(_props, {expose}) {expose(receiver); return () => h('p', 'business')}})
    const router = createRouter({history:createMemoryHistory(), routes:[{path:'/business', component:Child}]})
    await router.push('/business')
    const registry = createFlowBusinessPageRegistry()
    const wrapper = mount(FlowRunRouteRenderer, {props: {route:router.resolve('/business'), cacheKey:'first', tabKey:'form', registry}, global:{plugins:[router]}})
    try {
      await flushPromises()
      const first = registry.get('form')
      expect(first?.flowSubmit?.()).toBe('original')
      expect(registry.get('form')).toBe(first)
      await wrapper.setProps({cacheKey:'second'})
      await flushPromises()
      expect(registry.get('form')).not.toBe(first)
      expect(registry.get('form')?.flowSubmit?.()).toBe('original')
      receiver.flowSubmit = () => 'replacement'
      expect(() => registry.get('form')).toThrow('业务表单回调')
    } finally {wrapper.unmount()}
    expect(registry.get('form')).toBeNull()
  })

  it('rejects a malformed callback without making absent optional callbacks mandatory', () => {
    const registry = createFlowBusinessPageRegistry()
    registry.set('F1', {})
    expect(registry.get('F1')).toEqual({})
    const invalid = {}
    Reflect.set(invalid, 'flowSubmitEnd', 'not callable')
    registry.set('F1', invalid)
    expect(() => registry.get('F1')).toThrow('业务表单回调')
    registry.clear()
    expect(registry.get('F1')).toBeNull()
  })

  it('registers exposed business callbacks and removes them when unmounted', async () => {
    const flowSubmit = vi.fn(() => true)
    const Child = defineComponent({setup(_props, {expose}) {expose({flowSubmit}); return () => h('p', 'business')}})
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/business', component: Child}]})
    await router.push('/business')
    const registry = {set: vi.fn()}
    const wrapper = mount(FlowRunRouteRenderer, {props: {route: router.resolve('/business'), cacheKey: 'business', tabKey: 'form', registry}, global: {plugins: [router]}})
    await flushPromises()
    expect(registry.set).toHaveBeenLastCalledWith('form', expect.objectContaining({flowSubmit}))
    await wrapper.setProps({tabKey: 'next-form', cacheKey: 'next-context'})
    await flushPromises()
    expect(registry.set).toHaveBeenCalledWith('form', null)
    expect(registry.set).toHaveBeenLastCalledWith('next-form', expect.objectContaining({flowSubmit}))
    wrapper.unmount()
    expect(registry.set).toHaveBeenLastCalledWith('next-form', null)
  })

  it('provides the business route to a real child and updates it when the target changes', async () => {
    const Child = defineComponent({setup() {const route = useRoute(); return () => h('p', `${route.path}:${String(route.query['rowid'])}`)}})
    const router = createRouter({history: createMemoryHistory(), routes: [
      {path: '/run', component: Child},
      {path: '/business', component: Child},
    ]})
    await router.push('/run?rowid=outer')
    await router.isReady()
    const wrapper = mount(FlowRunRouteRenderer, {props: {
      route: router.resolve('/business?rowid=first'), cacheKey: 'first', tabKey: 'form', registry: {set: vi.fn()},
    }, global: {plugins: [router]}})
    try {
      await flushPromises()
      expect(wrapper.text()).toBe('/business:first')
      await wrapper.setProps({route: router.resolve('/business?rowid=second'), cacheKey: 'second'})
      await flushPromises()
      expect(wrapper.text()).toBe('/business:second')
      await wrapper.setProps({route: router.resolve('/business'), cacheKey: 'third'})
      await flushPromises()
      expect(wrapper.text()).toBe('/business:undefined')
      expect(router.currentRoute.value.fullPath).toBe('/run?rowid=outer')
    } finally {wrapper.unmount()}
  })
})
