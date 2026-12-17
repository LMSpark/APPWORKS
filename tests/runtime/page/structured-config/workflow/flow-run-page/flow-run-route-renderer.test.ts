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
    const registry = createFlowBusinessPageRegistry()
    const wrapper = mount(FlowRunRouteRenderer, {props: {
      route: router.resolve('/business?rowid=A&rowid=B'), cacheKey: 'bad', tabKey: 'form', registry,
    }, global: {plugins: [router]}})
    try {
      await flushPromises()
      expect(read).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('业务表单参数重复')
      expect(registry.get('form')).toBeNull()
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
    const registry = createFlowBusinessPageRegistry()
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
      expect(registry.get('form')?.flowSubmit?.()).toBe(pending[0]!())
      await wrapper.setProps({route: router.resolve('/business?rowid=second')})
      await flushPromises()
      expect(wrapper.text()).toBe('second/second')
      expect(registry.get('form')?.flowSubmit?.()).toBe(pending[1]!())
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
    const registry = createFlowBusinessPageRegistry()
    const wrapper = mount(FlowRunRouteRenderer, {props: {
      route: router.resolve(`/business?${query}`), cacheKey:'context', tabKey:'form', registry,
      fallbackProps: {flowid:'model', flowobjid:'instance', stepid:'step', workFormId:'form', pageParam:'saved', busRowid:'fallback'},
    }, global: {plugins:[router]}})
    try {
      await flushPromises()
      expect(read).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('宿主')
      expect(registry.get('form')).toBeNull()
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
      route: router.resolve('/business?busRowid=fallback&flowobjid=instance&formkey=form&rowid=explicit&filter=0'), cacheKey: 'context', tabKey: 'form', registry: createFlowBusinessPageRegistry(),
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
    registry.begin('F1').mount({})
    expect(registry.get('F1')).toEqual({})
    const invalid = {}
    Reflect.set(invalid, 'flowSubmitEnd', 'not callable')
    registry.begin('F1').mount(invalid)
    expect(() => registry.get('F1')).toThrow('业务表单回调')
    registry.clear()
    expect(registry.get('F1')).toBeNull()
  })

  it('registers exposed business callbacks and removes them when unmounted', async () => {
    const flowSubmit = vi.fn(() => true)
    const Child = defineComponent({setup(_props, {expose}) {expose({flowSubmit}); return () => h('p', 'business')}})
    const router = createRouter({history: createMemoryHistory(), routes: [{path: '/business', component: Child}]})
    await router.push('/business')
    const registry = createFlowBusinessPageRegistry()
    const wrapper = mount(FlowRunRouteRenderer, {props: {route: router.resolve('/business'), cacheKey: 'business', tabKey: 'form', registry}, global: {plugins: [router]}})
    await flushPromises()
    expect(registry.get('form')?.flowSubmit?.()).toBe(true)
    await wrapper.setProps({tabKey: 'next-form', cacheKey: 'next-context'})
    await flushPromises()
    expect(registry.get('form')).toBeNull()
    expect(registry.get('next-form')?.flowSubmit?.()).toBe(true)
    wrapper.unmount()
    expect(registry.get('next-form')).toBeNull()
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
      route: router.resolve('/business?rowid=first'), cacheKey: 'first', tabKey: 'form', registry: createFlowBusinessPageRegistry(),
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

describe('P17 business form ownership', () => {
  const Child = defineComponent({props:['stepid'], setup(props,{expose}){
    const step = props['stepid']
    expose({flowSubmit:()=>step})
    return ()=>h('p', step)
  }})
  const host = (stepid:string) => ({flowid:'model',flowobjid:'instance',stepid,workFormId:'shared',busRowid:'BUS1'})

  it.each(['old-release','late-load','clear','current-load'])('isolates the same form across steps after %s',async mode=>{
    let finish!: (child:typeof Child)=>void
    const pending = new Promise<typeof Child>(resolve=>{finish=resolve})
    const router=createRouter({history:createMemoryHistory(),routes:[
      {path:'/slow',component:()=>pending},{path:'/business',component:Child},
    ]})
    const registry=createFlowBusinessPageRegistry()
    const show=(step:string,path:string)=>mount(FlowRunRouteRenderer,{props:{
      route:router.resolve(path),tabKey:'shared',cacheKey:'same',fallbackProps:host(step),registry,
    },global:{plugins:[router]}})
    const old=show('S1',mode==='old-release'?'/business':'/slow')
    await flushPromises()
    if(mode==='current-load'){
      expect(old.text()).toContain('业务页面加载中')
      finish(Child);await flushPromises()
      try{expect(registry.get('shared')?.flowSubmit?.(),old.text()).toBe('S1')}finally{old.unmount()}
      return
    }
    if(mode==='clear'){
      registry.clear()
      finish(Child);await flushPromises()
      try{expect(registry.get('shared')).toBeNull()}finally{old.unmount()}
      return
    }
    const current=show('S2','/business')
    try{
      await flushPromises()
      const active=registry.get('shared')
      expect(active?.flowSubmit?.()).toBe('S2')
      finish(Child);await flushPromises()
      expect.soft(registry.get('shared')).toBe(active)
      old.unmount()
      expect(registry.get('shared')).toBe(active)
    }finally{current.unmount()}
    expect(registry.get('shared')).toBeNull()
  })

  it('moves a mounted form only to its new registry and releases the original owner',async()=>{
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/business',component:Child}]})
    const first=createFlowBusinessPageRegistry(),second=createFlowBusinessPageRegistry()
    const wrapper=mount(FlowRunRouteRenderer,{props:{route:router.resolve('/business'),cacheKey:'same',tabKey:'shared',fallbackProps:host('S1'),registry:first},global:{plugins:[router]}})
    try{
      await flushPromises()
      expect(first.get('shared')?.flowSubmit?.()).toBe('S1')
      await wrapper.setProps({registry:second});await flushPromises()
      expect(first.get('shared')).toBeNull()
      expect(second.get('shared')?.flowSubmit?.()).toBe('S1')
    }finally{wrapper.unmount()}
    expect(second.get('shared')).toBeNull()
  })
})
it('P17 retains the original pre-save requirement on the mounted receiver',()=>{
  const registry=createFlowBusinessPageRegistry()
  const receiver={flowSaveRequired:true,flowSubmitEnd:()=>()=>true}
  registry.begin('F1').mount(receiver)
  expect(registry.get('F1')?.flowSaveRequired).toBe(true)
  receiver.flowSaveRequired=false
  expect(()=>registry.get('F1')).toThrow('表单保存要求')
  Reflect.set(receiver,'flowSaveRequired','false')
  registry.begin('F1').mount(receiver)
  expect(()=>registry.get('F1')).toThrow('表单保存要求')
})