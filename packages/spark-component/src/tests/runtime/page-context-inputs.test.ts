import {expect, it, vi} from 'vitest'
import {createApp, defineComponent, h, markRaw, nextTick, ref} from 'vue'
import {sparkResolvePageRootContext, sparkResolveParentContext} from '../../core/capability-context'
import {createMemoryHistory, createRouter} from 'vue-router'
import {ElMessageBox} from 'element-plus'
import {PageRuntime, PageTool} from '@spark-appworks/spark-project-model'
import {buildPageContext} from '../../page/context/buildPageContext'
import {createPageComponentRegistry} from '../../page/context/page-component-registry'
import {buildPageService} from '../../page/services/buildPageService'
import {Spark, SparkPageRenderer, registerAllRenderers, reloadDisplayLocation} from '../../index'

it('releases only the unmounted page root on reuse of one definition', async () => {
  const tool=new PageTool({pageId:'tickets'})
  tool.hydrateFileText('rule.json','[]')
  tool.markLoaded()
  async function open() {
    const runtime=markRaw(new PageRuntime({tool,scenarioIds:[],loadScenario:vi.fn()}))
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/',component:defineComponent({render:()=>h('div')})}]})
    await router.push('/')
    const host=document.createElement('div')
    const app=createApp({render:()=>h(SparkPageRenderer,{pageRuntime:runtime,routeSnapshot:{path:'/',fullPath:'/',name:null,params:{},query:{},hash:''}})})
    app.use(Spark.createPlugin()).use(router).mount(host)
    await vi.waitFor(()=>expect(host.querySelector('.spark-page-container')).toBeTruthy())
    await nextTick()
    const root=host.querySelector('.spark-page-container')
    if (!(root instanceof HTMLElement)) throw Error('missing rendered root')
    return {root,close:()=>{app.unmount();runtime.dispose()}}
  }
  const x=await open(), y=await open()
  const first=sparkResolvePageRootContext(x.root), second=sparkResolvePageRootContext(y.root)
  x.close()
  try {
    expect(first).toBeTruthy()
    expect(second).toBeTruthy()
    expect(second).not.toBe(first)
    expect(sparkResolveParentContext({pageRoot:y.root})).toBe(second)
    expect(sparkResolveParentContext({pageRoot:x.root})===null).toBe(true)
  } finally {y.close()}
  expect(sparkResolvePageRootContext(y.root)===null).toBe(true)
})

it('exposes only declared page inputs and expires the script context on abort', async () => {
  const loadScenario=vi.fn()
  const runtime=new PageRuntime({pageId:'orders',scenarioIds:['S'],deferredScenarioIds:['S'],loadScenario,
    scenarioInputs:{S:{shared:'shared'}},viewInputs:{'S@Order@list':{status:'open'}},
    nodeInputs:{declarations:{expanded:{type:'boolean',defaultValue:false}},args:{}}})
  await runtime.load()
  const controller=new AbortController()
  const router=createRouter({history:createMemoryHistory(),routes:[]})
  const context=buildPageContext({pageRuntime:runtime,signal:controller.signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{expanded:'true'},hash:''},pageService:buildPageService(router)})
  expect(context.$page.inputs).toEqual({expanded:false})
  expect(Object.isFrozen(context.$page.inputs)).toBe(true)
  expect(loadScenario).not.toHaveBeenCalled()
  const {get, list, getApi, getApisByType} = context.$components
  const { $el, $query, $queryAll } = context
  controller.abort()
  for (const access of [() => get('item'), () => list(), () => getApi('item'), () => getApisByType('button'),
    () => $el(), () => $query('button'), () => $queryAll('button')]) {
    expect(access).toThrow('PAGE_RUNTIME_STALE')
  }
  expect(()=>context.$page.inputs).toThrow('PAGE_RUNTIME_STALE')
  runtime.dispose()
})

it('does not dispatch a host command from a preview even when a host is supplied', async () => {
  const runtime = new PageRuntime({pageId:'orders', scenarioIds:[], loadScenario:vi.fn(),
    source:{mode:'preview',sourceRevision:'preview:orders',publicationRef:null,scenarioIds:[]}})
  const invoke = vi.fn(async () => 'submitted')
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  const context = buildPageContext({pageRuntime:runtime,signal:new AbortController().signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{},hash:''},pageService:buildPageService(router),
    host:{runtime,assertCurrent:()=>{},invoke}})
  try {
    await expect(context.$page.invokeHostCommand('submit')).rejects.toThrow('PAGE_HOST_COMMAND_UNAVAILABLE')
    expect(invoke).not.toHaveBeenCalled()
  } finally {runtime.dispose()}
})

it('preserves current dialog errors and checks page expiry even with a tab guard', async () => {
  const runtime = new PageRuntime({pageId:'orders',scenarioIds:[],loadScenario:vi.fn()})
  const controller = new AbortController()
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  const failure = new Error('dialog unavailable')
  const showAlert = vi.fn(async () => { throw failure })
  const context = buildPageContext({pageRuntime:runtime,signal:controller.signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{},hash:''},
    pageService:{...buildPageService(router),showAlert},captureInteraction:()=>()=>undefined})
  try {
    await expect(context.$page.showAlert('first')).rejects.toBe(failure)
    const pending = context.$page.showAlert('second')
    controller.abort()
    await expect(pending).rejects.toThrow('PAGE_RUNTIME_STALE')
    await expect(context.$page.showAlert('third')).rejects.toThrow('PAGE_RUNTIME_STALE')
    expect(showAlert).toHaveBeenCalledTimes(2)
  } finally {runtime.dispose()}
})

it('only delivers host failures to the initiating activation and refuses inactive dispatch', async () => {
  const runtime = new PageRuntime({pageId:'orders',scenarioIds:[],loadScenario:vi.fn()})
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  const failure = new Error('host rejected')
  const invoke = vi.fn(async () => {throw failure})
  let active = true
  const context = buildPageContext({pageRuntime:runtime,signal:new AbortController().signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{},hash:''},pageService:buildPageService(router),
    host:{runtime,assertCurrent:()=>{},invoke},captureInteraction:()=>()=>{if (!active) throw Error('interaction expired')}})
  try {
    await expect(context.$page.invokeHostCommand('edit')).rejects.toBe(failure)
    const pending = context.$page.invokeHostCommand('edit')
    active = false
    await expect(pending).rejects.toThrow('interaction expired')
    await expect(context.$page.invokeHostCommand('edit')).rejects.toThrow('interaction expired')
    expect(invoke).toHaveBeenCalledTimes(2)
  } finally {runtime.dispose()}
})

it('does not deliver a late choice from a host that ignores caller cancellation',async()=>{
  const runtime=new PageRuntime({pageId:'orders',scenarioIds:[],loadScenario:vi.fn()})
  const router=createRouter({history:createMemoryHistory(),routes:[]})
  const caller=new AbortController()
  const options=[{label:'Ticket',value:'K'}]
  const selectEntities=vi.fn(async()=>options)
  const context=buildPageContext({pageRuntime:runtime,signal:new AbortController().signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{},hash:''},pageService:{...buildPageService(router),selectEntities}})
  try {
    const pending=context.$page.selectEntities({signal:caller.signal,options})
    caller.abort()
    await expect(pending).resolves.toBeNull()
    await expect(context.$page.selectEntities({signal:caller.signal,options})).resolves.toBeNull()
    expect(selectEntities).toHaveBeenCalledOnce()
    await expect(context.$page.selectEntities({options})).resolves.toEqual(options)
    const failure=new Error('selection unavailable')
    selectEntities.mockRejectedValueOnce(failure)
    await expect(context.$page.selectEntities({options})).rejects.toBe(failure)
    const second=new AbortController()
    selectEntities.mockRejectedValueOnce(failure)
    const late=context.$page.selectEntities({options,signal:second.signal})
    second.abort()
    await expect(late).resolves.toBeNull()
  } finally {runtime.dispose()}
})

it('expires retained API methods by registration and script lifetime', async () => {
  const runtime = new PageRuntime({pageId:'orders',scenarioIds:[],loadScenario:vi.fn()})
  const controller = new AbortController()
  let active = true
  const registry = createPageComponentRegistry()
  const context = buildPageContext({pageRuntime:runtime,signal:controller.signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{},hash:''},
    pageService:buildPageService(createRouter({history:createMemoryHistory(),routes:[]})),getComponentRegistry:()=>registry,
    captureInteraction:()=>()=>{if (!active) throw Error('inactive tab')}})
  const refresh = vi.fn((key:string) => key)
  const api = Object.freeze({refresh, get reload() { return refresh }, label:'orders', read() { return this.label }})
  const entry = {id:'orders',type:'r-table',api}
  registry.registerApi(entry)
  registry.registerApi({...entry,id:'other'})
  try {
    const table = context.$components.getApi<typeof api>('orders')!
    const [first,second] = context.$components.getApisByType<typeof api>('r-table')
    expect(first).toBe(table)
    expect(table.read()).toBe('orders')
    const saved = first!.reload
    expect(saved).toBe(table.refresh)
    active = false
    expect(() => saved('inactive')).toThrow('inactive tab')
    active = true
    expect(table.refresh('one')).toBe('one')
    registry.unregisterApi('orders')
    registry.registerApi(entry)
    expect(() => saved('stale')).toThrow('PAGE_RUNTIME_STALE')
    expect(() => table.refresh('stale')).toThrow('PAGE_RUNTIME_STALE')
    expect(second!.refresh('two')).toBe('two')
    const current = context.$components.getApi<typeof api>('orders')!.refresh
    expect(current('three')).toBe('three')
    controller.abort()
    expect(() => current('aborted')).toThrow('PAGE_RUNTIME_STALE')
    expect(refresh.mock.calls).toEqual([['one'],['two'],['three']])
  } finally {runtime.dispose()}
})

it.each(['copy','upload'])('keeps %s completion and errors in the originating activation', async kind => {
  const runtime = new PageRuntime({pageId:'ticket',scenarioIds:[],loadScenario:vi.fn()})
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  let activation = 1
  const failure = Error('original failure')
  const dispatch = vi.fn(async () => {})
  const context = buildPageContext({pageRuntime:runtime,signal:new AbortController().signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{},hash:''},
    captureInteraction() {
      const original = activation
      return () => {if (!original || original !== activation) throw Error('inactive')}
    },
    pageService:{...buildPageService(router),copyText:dispatch,uploadFiles:async()=>{await dispatch();return []}},
  })
  const invoke = async () => kind === 'copy' ? context.$page.copyText('K') : context.$page.uploadFiles({action:'/upload',files:[]})
  try {
    const pending = invoke()
    activation = 0
    await expect(pending).rejects.toThrow('inactive')
    await expect(invoke()).rejects.toThrow('inactive')
    expect(dispatch).toHaveBeenCalledOnce()
    activation = 2
    dispatch.mockRejectedValueOnce(failure)
    const late = invoke()
    activation = 3
    await expect(late).rejects.toThrow('inactive')
    dispatch.mockRejectedValueOnce(failure)
    await expect(invoke()).rejects.toBe(failure)
    await invoke()
    expect(dispatch).toHaveBeenCalledTimes(4)
  } finally {runtime.dispose()}
})

it('refuses a command without a bound source while keeping reads on the same page', async () => {
  const runtime = new PageRuntime({pageId:'orders',scenarioIds:[],loadScenario:vi.fn()})
  const controller = new AbortController()
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  const invoke = vi.fn(() => 'original')
  const context = buildPageContext({pageRuntime:runtime,signal:controller.signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{},hash:''},pageService:buildPageService(router),
    host:{runtime,assertCurrent() {},supportsCommand:name=>name==='read',invoke}})
  try {
    await expect(context.$page.invokeHostCommand('submit')).rejects.toThrow('PAGE_HOST_COMMAND_UNAVAILABLE')
    await expect(context.$page.invokeHostCommand('read')).resolves.toBe('original')
    expect(invoke).toHaveBeenCalledExactlyOnceWith('read',undefined,controller.signal)
  } finally {controller.abort();runtime.dispose()}
})

it('rethrows unexpected dialog failures instead of treating them as close', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const failure = new Error('dialog unavailable')
  const confirm = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValueOnce(failure)
  try {
    await expect(service.showDialog({content: '继续', showCancelButton: true})).rejects.toBe(failure)
    confirm.mockRejectedValueOnce('cancel')
    await expect(service.showDialog({content: '继续', showCancelButton: true})).resolves.toBe('cancel')
    confirm.mockRejectedValueOnce('close')
    await expect(service.showDialog({content: '继续', showCancelButton: true})).resolves.toBe('close')
  } finally {confirm.mockRestore()}
})

it('surfaces navigation failure instead of logging it away', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: {template: '<div />'}}]})
  await router.push('/')
  const failure = new Error('navigation blocked')
  vi.spyOn(router, 'push').mockRejectedValueOnce(failure)
  const service = buildPageService(router)
  await expect(Promise.resolve(service.navigate('/missing'))).rejects.toBe(failure)
  const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
  const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
    pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
  try {
    vi.spyOn(router, 'push').mockRejectedValueOnce(failure)
    await expect(Promise.resolve(context.$page.navigate('/missing'))).rejects.toBe(failure)
  } finally {runtime.dispose()}
})

async function waitForSelectorDialog(): Promise<ParentNode> {
  await vi.waitFor(() => expect(document.querySelector('.el-overlay .r-selector-body')).not.toBeNull())
  const body = document.querySelector('.el-overlay .r-selector-body')
  if (!body) throw new Error('standard selector dialog did not open')
  return body.closest('.el-dialog') ?? document.body
}

async function clickSelectorButton(text: string): Promise<void> {
  const dialog = await waitForSelectorDialog()
  const button = Array.from(dialog.querySelectorAll('button')).find(item => item.textContent?.trim() === text)
  if (!button) throw new Error(`standard selector button missing: ${text}`)
  button.click()
  await vi.waitFor(() => expect(document.querySelector('.el-overlay .r-selector-body')).toBeNull())
}

async function chooseSelectorValue(value: string): Promise<void> {
  const dialog = await waitForSelectorDialog()
  const input = dialog.querySelector(`input[value="${value}"]`)
  if (!(input instanceof HTMLInputElement)) throw new Error(`standard selector option missing: ${value}`)
  input.click()
}

it('opens default entity selection through the standard selector without window.prompt', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const options = [{label: 'Ticket', value: 'K'}]
  const prompt = vi.spyOn(window, 'prompt')
  try {
    vi.stubGlobal('prompt', undefined)
    const cancelled = service.selectEntities({options})
    await clickSelectorButton('取消')
    await expect(cancelled).resolves.toBeNull()
    const selected = service.selectEntities({options})
    await chooseSelectorValue('K')
    await clickSelectorButton('确定')
    await expect(selected).resolves.toEqual(options)
    const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
    const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
      pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
    try {
      const pageSelected = context.$page.selectEntities({options})
      await chooseSelectorValue('K')
      await clickSelectorButton('确定')
      await expect(pageSelected).resolves.toEqual(options)
    } finally {runtime.dispose()}
    expect(prompt).not.toHaveBeenCalled()
  } finally {prompt.mockRestore(); vi.unstubAllGlobals()}
})

it('registers the standard message and loading components for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-message')?.component).toBeTruthy()
  expect(Spark.getRegistry().get('r-loading')?.component).toBeTruthy()
})

it('rethrows injected messageService failures instead of falling back to another toast', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const failure = new Error('HOST_MESSAGE_FAILED')
  const service = buildPageService(router, {
    messageService: {
      info: () => { throw failure },
      success: () => { throw failure },
      warning: () => { throw failure },
      error: () => { throw failure },
    },
  })
  expect(() => service.showMessage('host-failed', 'error')).toThrow(failure)
  const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
  const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
    pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
  try {
    expect(() => context.$page.showMessage('page-host-failed', 'warning')).toThrow(failure)
    expect(document.body.textContent).not.toContain('host-failed')
    expect(document.body.textContent).not.toContain('page-host-failed')
  } finally {runtime.dispose()}
})

it('shows default page messages through the standard message component', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const service = buildPageService(router)
  service.showMessage('standard-toast', 'success')
  await vi.waitFor(() => expect(document.body.textContent).toContain('standard-toast'))
  const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
  const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
    pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
  try {
    context.$page.showMessage('page-standard-toast', 'info')
    await vi.waitFor(() => expect(document.body.textContent).toContain('page-standard-toast'))
  } finally {runtime.dispose()}
})

it('opens and closes the global loading overlay, including nested show calls', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const service = buildPageService(router)
  try {
    service.showLoading(true, 'saving')
    await vi.waitFor(() => expect(document.querySelector('.el-loading-mask')).not.toBeNull())
    service.showLoading(true, 'saving')
    service.showLoading(false)
    expect(document.querySelector('.el-loading-mask')).not.toBeNull()
    service.showLoading(false)
    await vi.waitFor(() => expect(document.querySelector('.el-loading-mask')).toBeNull())
    const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
    const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
      pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
    try {
      context.$page.showLoading(true, 'page-saving')
      await vi.waitFor(() => expect(document.querySelector('.el-loading-mask')).not.toBeNull())
      context.$page.showLoading(false)
      await vi.waitFor(() => expect(document.querySelector('.el-loading-mask')).toBeNull())
    } finally {runtime.dispose()}
  } finally {
    service.showLoading(false)
  }
})

it('uses a host loading overlay when pageService.showLoading is provided', () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const showLoading = vi.fn()
  const service = buildPageService(router, {pageService: {showLoading}})
  service.showLoading(true, 'host-loading')
  service.showLoading(false)
  expect(showLoading.mock.calls).toEqual([[true, 'host-loading'], [false, undefined]])
  const failure = new Error('HOST_LOADING_FAILED')
  showLoading.mockImplementation(() => { throw failure })
  expect(() => service.showLoading(true)).toThrow(failure)
})

it('registers the standard message box component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-message-box')?.component).toBeTruthy()
})

it('rethrows injected confirmService failures instead of falling back to another dialog', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const failure = new Error('HOST_CONFIRM_FAILED')
  const confirm = vi.spyOn(ElMessageBox, 'confirm')
  const alert = vi.spyOn(ElMessageBox, 'alert')
  const prompt = vi.spyOn(ElMessageBox, 'prompt')
  const service = buildPageService(router, {
    confirmService: {
      confirm: async () => { throw failure },
      alert: async () => { throw failure },
      prompt: async () => { throw failure },
    },
  })
  try {
    await expect(service.showConfirm('host-confirm')).rejects.toBe(failure)
    await expect(service.showAlert('host-alert')).rejects.toBe(failure)
    await expect(service.showPrompt('host-prompt')).rejects.toBe(failure)
    expect(confirm).not.toHaveBeenCalled()
    expect(alert).not.toHaveBeenCalled()
    expect(prompt).not.toHaveBeenCalled()
  } finally {
    confirm.mockRestore()
    alert.mockRestore()
    prompt.mockRestore()
  }
})

function resolvedMessageBox(value = '') {
  return Object.assign('confirm', {value, action: 'confirm' as const})
}

it('keeps default confirm, alert, prompt and dialog cancel semantics', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const service = buildPageService(router)
  const confirm = vi.spyOn(ElMessageBox, 'confirm')
  const alert = vi.spyOn(ElMessageBox, 'alert')
  const prompt = vi.spyOn(ElMessageBox, 'prompt')
  try {
    confirm.mockResolvedValueOnce(resolvedMessageBox())
    await expect(service.showConfirm('继续')).resolves.toBe(true)
    confirm.mockRejectedValueOnce('cancel')
    await expect(service.showConfirm('继续')).resolves.toBe(false)
    confirm.mockRejectedValueOnce('close')
    await expect(service.showConfirm('继续')).resolves.toBe(false)
    alert.mockResolvedValueOnce(resolvedMessageBox())
    await expect(service.showAlert('提示')).resolves.toBeUndefined()
    alert.mockRejectedValueOnce('close')
    await expect(service.showAlert('提示')).resolves.toBeUndefined()
    prompt.mockResolvedValueOnce(resolvedMessageBox('typed'))
    await expect(service.showPrompt('请输入')).resolves.toBe('typed')
    prompt.mockRejectedValueOnce('cancel')
    await expect(service.showPrompt('请输入')).resolves.toBeNull()
    confirm.mockResolvedValueOnce(resolvedMessageBox())
    await expect(service.showDialog({content: '继续', showCancelButton: true})).resolves.toBe('confirm')
    confirm.mockRejectedValueOnce('cancel')
    await expect(service.showDialog({content: '继续', showCancelButton: true})).resolves.toBe('cancel')
    confirm.mockRejectedValueOnce('close')
    await expect(service.showDialog({content: '继续', showCancelButton: true})).resolves.toBe('close')
  } finally {
    confirm.mockRestore()
    alert.mockRestore()
    prompt.mockRestore()
  }
})

it('rethrows unexpected confirm, alert and prompt failures instead of treating them as close', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const service = buildPageService(router)
  const failure = new Error('message box unavailable')
  const confirm = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValueOnce(failure)
  const alert = vi.spyOn(ElMessageBox, 'alert').mockRejectedValueOnce(failure)
  const prompt = vi.spyOn(ElMessageBox, 'prompt').mockRejectedValueOnce(failure)
  try {
    await expect(service.showConfirm('继续')).rejects.toBe(failure)
    await expect(service.showAlert('提示')).rejects.toBe(failure)
    await expect(service.showPrompt('请输入')).rejects.toBe(failure)
  } finally {
    confirm.mockRestore()
    alert.mockRestore()
    prompt.mockRestore()
  }
})

it('registers the standard selector component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-selector')?.component).toBeTruthy()
})

it('opens default entity selection without window.prompt', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const service = buildPageService(router)
  const options = [{label: 'Ticket', value: 'K'}]
  const prompt = vi.spyOn(window, 'prompt').mockReturnValue('K')
  try {
    const pending = service.selectEntities({options})
    expect(prompt).not.toHaveBeenCalled()
    await chooseSelectorValue('K')
    await clickSelectorButton('确定')
    await expect(pending).resolves.toEqual(options)
  } finally {
    prompt.mockRestore()
  }
})

it('treats confirming an empty candidate list as an empty selection', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const pending = service.selectEntities({multiple: true, currentValue: [], options: []})
  await clickSelectorButton('确定')
  await expect(pending).resolves.toEqual([])
})

it('returns null when default entity selection is cancelled or aborted', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const options = [{label: 'Ticket', value: 'K'}]
  const cancelled = service.selectEntities({options})
  await clickSelectorButton('取消')
  await expect(cancelled).resolves.toBeNull()
  const controller = new AbortController()
  const aborted = service.selectEntities({options, signal: controller.signal})
  await waitForSelectorDialog()
  controller.abort()
  await expect(aborted).resolves.toBeNull()
  await vi.waitFor(() => expect(document.querySelector('.el-overlay .r-selector-body')).toBeNull())
})

it('rethrows injected selectEntities failures instead of falling back to another selector', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const failure = new Error('HOST_SELECT_FAILED')
  const prompt = vi.spyOn(window, 'prompt')
  const service = buildPageService(router, {
    pageService: {
      selectEntities: async () => { throw failure },
    },
  })
  try {
    await expect(service.selectEntities({options: [{label: 'Ticket', value: 'K'}]})).rejects.toBe(failure)
    expect(prompt).not.toHaveBeenCalled()
  } finally {
    prompt.mockRestore()
  }
})

it('registers the standard file picker component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-file-picker')?.component).toBeTruthy()
})

it('opens default file browsing through the standard file picker', async () => {
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  let input: HTMLInputElement | null = null
  try {
    const pending = service.browseFiles({accept: '.json', multiple: true})
    input = document.querySelector<HTMLInputElement>('input[type="file"].r-file-picker')
    expect(input).not.toBeNull()
    expect(input?.accept).toBe('.json')
    expect(input?.multiple).toBe(true)
    const selected = new File(['{}'], 'document.json', {type: 'application/json', lastModified: 123})
    Object.defineProperty(input, 'files', {value: [selected], configurable: true})
    input?.dispatchEvent(new Event('change'))
    await expect(pending).resolves.toEqual([{
      name: selected.name, size: selected.size, type: selected.type, lastModified: selected.lastModified, file: selected,
    }])
  } finally {
    input?.remove()
    click.mockRestore()
  }
})

it('returns an empty file selection when default browsing is cancelled', async () => {
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  let input: HTMLInputElement | null = null
  try {
    const pending = service.browseFiles()
    input = document.querySelector<HTMLInputElement>('input[type="file"]')
    if (!input) throw new Error('file picker input missing')
    input.dispatchEvent(new Event('cancel'))
    await expect(pending).resolves.toEqual([])
  } finally {
    input?.remove()
    click.mockRestore()
  }
})

it('rethrows injected browseFiles failures instead of falling back to another picker', async () => {
  const failure = new Error('HOST_BROWSE_FAILED')
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
    pageService: {
      browseFiles: async () => { throw failure },
    },
  })
  try {
    await expect(service.browseFiles({accept: '.txt'})).rejects.toBe(failure)
    expect(click).not.toHaveBeenCalled()
    expect(document.querySelector('input[type="file"]')).toBeNull()
  } finally {
    click.mockRestore()
  }
})

it('opens the standard file picker when default upload has no explicit files', async () => {
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  let input: HTMLInputElement | null = null
  try {
    const pending = service.uploadFiles({action: '/upload'})
    input = document.querySelector<HTMLInputElement>('input[type="file"].r-file-picker')
    expect(input).not.toBeNull()
    input?.dispatchEvent(new Event('cancel'))
    await expect(pending).resolves.toEqual([])
  } finally {
    input?.remove()
    click.mockRestore()
  }
})

it('registers the standard clipboard component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-clipboard')?.component).toBeTruthy()
})

it('writes default clipboard text through the standard clipboard component', async () => {
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  let resolveWrite: (() => void) | undefined
  const writeText = vi.fn(() => new Promise<void>(resolve => { resolveWrite = resolve }))
  Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText}})
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  try {
    const pending = service.copyText('standard-copy')
    expect(document.querySelector('.r-clipboard')).not.toBeNull()
    expect(writeText).toHaveBeenCalledWith('standard-copy')
    resolveWrite?.()
    await expect(pending).resolves.toBeUndefined()
    const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
    const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
      pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
    try {
      const pagePending = context.$page.copyText('page-standard-copy')
      expect(writeText).toHaveBeenCalledWith('page-standard-copy')
      resolveWrite?.()
      await expect(pagePending).resolves.toBeUndefined()
    } finally {runtime.dispose()}
  } finally {
    document.querySelectorAll('.r-clipboard').forEach(node => node.remove())
    if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('fails explicitly when default clipboard writing is unavailable or rejected', async () => {
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  try {
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: undefined})
    await expect(service.copyText('unavailable')).rejects.toThrow('当前环境不支持剪贴板写入')
    const nativeError = new Error('native clipboard denied')
    const writeText = vi.fn(async () => { throw nativeError })
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText}})
    await expect(service.copyText('denied')).rejects.toBe(nativeError)
    expect(writeText).toHaveBeenCalledTimes(1)
  } finally {
    document.querySelectorAll('.r-clipboard').forEach(node => node.remove())
    if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('registers the standard file download component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-file-download')?.component).toBeTruthy()
})

it('saves default file bytes through the standard file download component', async () => {
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:standard-download')
  const revokeObjectURL = vi.fn()
  const browserURL = URL
  vi.stubGlobal('URL', class extends browserURL {
    static override createObjectURL = createObjectURL
    static override revokeObjectURL = revokeObjectURL
  })
  const clicked: HTMLAnchorElement[] = []
  const browserClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push(this)
  })
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  try {
    await service.downloadFile({fileName: 'a.txt', bytes: new Uint8Array([0, 255, 42])})
    expect(document.querySelector('.r-file-download')).not.toBeNull()
    expect(clicked).toHaveLength(1)
    expect(clicked[0]?.download).toBe('a.txt')
    expect(clicked[0]?.href).toBe('blob:standard-download')
    const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
    const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
      pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
    try {
      await context.$page.downloadFile({fileName: 'b.txt', bytes: new Uint8Array([1])})
      expect(clicked).toHaveLength(2)
      expect(clicked[1]?.download).toBe('b.txt')
    } finally {runtime.dispose()}
  } finally {
    browserClick.mockRestore()
    document.querySelectorAll('.r-file-download').forEach(node => node.remove())
    vi.unstubAllGlobals()
  }
})

it('fails explicitly when default file download input is missing or unsupported', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  await expect(service.downloadFile({fileName: '', bytes: new Uint8Array([1])})).rejects.toThrow('文件下载缺少正式文件名')
  await expect(service.downloadFile({fileName: 'a.txt', bytes: new Uint8Array()})).rejects.toThrow('文件下载缺少正式字节')
  const createObjectURL = URL.createObjectURL
  try {
    Object.defineProperty(URL, 'createObjectURL', {configurable: true, value: undefined})
    await expect(service.downloadFile({fileName: 'a.txt', bytes: new Uint8Array([1])})).rejects.toThrow('当前环境不支持文件下载')
  } finally {
    Object.defineProperty(URL, 'createObjectURL', {configurable: true, value: createObjectURL})
    document.querySelectorAll('.r-file-download').forEach(node => node.remove())
  }
})

it('registers the standard link opener component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-link-opener')?.component).toBeTruthy()
})

it('opens default external links through the standard link opener', async () => {
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(window)
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  try {
    await service.openUrl('https://external.example/path?app=1#home')
    expect(document.querySelector('.r-link-opener')).not.toBeNull()
    expect(openWindow).toHaveBeenCalledWith('https://external.example/path?app=1#home', '_blank', 'noopener,noreferrer')
    const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
    const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
      pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
    try {
      await context.$page.openUrl('/apps/APP-1')
      expect(openWindow).toHaveBeenCalledWith(`${window.location.origin}/apps/APP-1`, '_blank', 'noopener,noreferrer')
    } finally {runtime.dispose()}
  } finally {
    openWindow.mockRestore()
    document.querySelectorAll('.r-link-opener').forEach(node => node.remove())
  }
})

it('fails explicitly when default link opening is invalid, blocked, or unsupported', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  await expect(service.openUrl('')).rejects.toThrow('打开链接缺少正式地址')
  await expect(service.openUrl('javascript:alert(1)')).rejects.toThrow('打开链接地址无效')
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(null)
  try {
    await expect(service.openUrl('https://external.example/path')).rejects.toThrow('浏览器拦截了打开链接')
  } finally {
    openWindow.mockRestore()
    document.querySelectorAll('.r-link-opener').forEach(node => node.remove())
  }
  const originalOpen = window.open
  try {
    Object.defineProperty(window, 'open', {configurable: true, value: undefined})
    await expect(service.openUrl('https://external.example/path')).rejects.toThrow('当前环境不支持打开链接')
  } finally {
    Object.defineProperty(window, 'open', {configurable: true, value: originalOpen})
  }
})

it('registers the standard location component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-location')?.component).toBeTruthy()
})

function stubLocationNavigation() {
  const assigned: string[] = []
  const replaced: string[] = []
  const original = window.location
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      get href() { return original.href },
      set href(value: string) { assigned.push(String(value)) },
      origin: original.origin,
      pathname: original.pathname,
      assign: (url: string) => { assigned.push(url) },
      replace: (url: string) => { replaced.push(url) },
    },
  })
  return {
    assigned,
    replaced,
    restore() {
      Object.defineProperty(window, 'location', {configurable: true, value: original})
    },
  }
}

it('assigns and replaces default same-window locations through the standard location component', async () => {
  const location = stubLocationNavigation()
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  try {
    await service.assignUrl('https://external.example/path?app=1#home')
    expect(document.querySelector('.r-location')).not.toBeNull()
    expect(location.assigned).toEqual(['https://external.example/path?app=1#home'])
    await service.replaceUrl('/login')
    expect(location.replaced).toEqual([`${window.location.origin}/login`])
    const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
    const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
      pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
    try {
      await context.$page.assignUrl('/apps/APP-1')
      expect(location.assigned).toEqual([
        'https://external.example/path?app=1#home',
        `${window.location.origin}/apps/APP-1`,
      ])
    } finally {runtime.dispose()}
  } finally {
    location.restore()
    document.querySelectorAll('.r-location').forEach(node => node.remove())
  }
})

it('reloads the current window through the standard location component', async () => {
  const reloaded: string[] = []
  const original = window.location
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      get href() { return original.href },
      origin: original.origin,
      pathname: original.pathname,
      assign: original.assign.bind(original),
      replace: original.replace.bind(original),
      reload: () => { reloaded.push('reload') },
    },
  })
  try {
    await reloadDisplayLocation()
    expect(document.querySelector('.r-location')).not.toBeNull()
    expect(reloaded).toEqual(['reload'])
  } finally {
    Object.defineProperty(window, 'location', {configurable: true, value: original})
    document.querySelectorAll('.r-location').forEach(node => node.remove())
  }
})

it('fails explicitly when default same-window reload is unsupported', async () => {
  const original = window.location
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      get href() { return original.href },
      origin: original.origin,
      pathname: original.pathname,
      assign: original.assign.bind(original),
      replace: original.replace.bind(original),
    },
  })
  try {
    await expect(reloadDisplayLocation()).rejects.toThrow('当前环境不支持重新加载')
  } finally {
    Object.defineProperty(window, 'location', {configurable: true, value: original})
  }
})

it('fails explicitly when default same-window location is invalid or unsupported', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  await expect(service.assignUrl('')).rejects.toThrow('同窗口跳转缺少正式地址')
  await expect(service.replaceUrl('javascript:alert(1)')).rejects.toThrow('同窗口跳转地址无效')
  const location = stubLocationNavigation()
  try {
    Object.defineProperty(window.location, 'assign', {configurable: true, value: undefined})
    await expect(service.assignUrl('https://external.example/path')).rejects.toThrow('当前环境不支持同窗口跳转')
  } finally {
    location.restore()
  }
})

it('registers the standard fullscreen component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-fullscreen')?.component).toBeTruthy()
})

it('toggles default fullscreen through the standard fullscreen component', async () => {
  const requestFullscreen = vi.fn(async () => {})
  const exitFullscreen = vi.fn(async () => {})
  Object.defineProperty(document.documentElement, 'requestFullscreen', {configurable: true, value: requestFullscreen})
  Object.defineProperty(document, 'exitFullscreen', {configurable: true, value: exitFullscreen})
  Object.defineProperty(document, 'fullscreenElement', {configurable: true, value: null})
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  try {
    await service.toggleFullscreen()
    expect(document.querySelector('.r-fullscreen')).not.toBeNull()
    expect(requestFullscreen).toHaveBeenCalledOnce()
    Object.defineProperty(document, 'fullscreenElement', {configurable: true, value: document.documentElement})
    await service.toggleFullscreen()
    expect(exitFullscreen).toHaveBeenCalledOnce()
    const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
    const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
      pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
    try {
      Object.defineProperty(document, 'fullscreenElement', {configurable: true, value: null})
      await context.$page.toggleFullscreen()
      expect(requestFullscreen).toHaveBeenCalledTimes(2)
    } finally {runtime.dispose()}
  } finally {
    document.querySelectorAll('.r-fullscreen').forEach(node => node.remove())
  }
})

it('fails explicitly when default fullscreen is unsupported', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const originalRequest = document.documentElement.requestFullscreen
  try {
    Object.defineProperty(document.documentElement, 'requestFullscreen', {configurable: true, value: undefined})
    Object.defineProperty(document, 'fullscreenElement', {configurable: true, value: null})
    await expect(service.toggleFullscreen()).rejects.toThrow('当前环境不支持全屏切换')
  } finally {
    Object.defineProperty(document.documentElement, 'requestFullscreen', {configurable: true, value: originalRequest})
    document.querySelectorAll('.r-fullscreen').forEach(node => node.remove())
  }
})

it('registers the standard desktop notification component for page and Vue consumers', () => {
  registerAllRenderers()
  expect(Spark.getRegistry().get('r-desktop-notification')?.component).toBeTruthy()
})

it('reads, requests, and shows default desktop notifications through the standard component', async () => {
  const created: Array<{ title: string; options: NotificationOptions; onclick: (() => void) | null }> = []
  const Fake = vi.fn(function (this: { title: string; options: NotificationOptions; onclick: (() => void) | null }, title: string, options: NotificationOptions) {
    this.title = title
    this.options = options
    this.onclick = null
    created.push(this)
  })
  Object.assign(Fake, { permission: 'granted' as NotificationPermission, requestPermission: vi.fn(async () => 'granted' as NotificationPermission) })
  vi.stubGlobal('Notification', Fake)
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  try {
    expect(service.readDesktopNotificationPermission()).toBe('granted')
    await expect(service.requestDesktopNotificationPermission()).resolves.toBe('granted')
    const clicked = vi.fn()
    await service.showDesktopNotification({title: '审批', body: '有新待办', tag: 'M2', onClick: clicked})
    expect(document.querySelector('.r-desktop-notification')).not.toBeNull()
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ title: '审批', options: { body: '有新待办', tag: 'M2' } })
    created[0]?.onclick?.()
    expect(clicked).toHaveBeenCalledOnce()
    const runtime = new PageRuntime({pageId: 'orders', scenarioIds: [], loadScenario: vi.fn()})
    const context = buildPageContext({pageRuntime: runtime, signal: new AbortController().signal, pageContainer: ref(null),
      pageRoute: {path: '/', fullPath: '/', name: null, params: {}, query: {}, hash: ''}, pageService: service})
    try {
      await context.$page.showDesktopNotification({title: '审批', body: '有新待办'})
      expect(created).toHaveLength(2)
    } finally {runtime.dispose()}
  } finally {
    vi.unstubAllGlobals()
    document.querySelectorAll('.r-desktop-notification').forEach(node => node.remove())
  }
})

it('fails explicitly when default desktop notification is unsupported or invalid', async () => {
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const original = globalThis.Notification
  try {
    Reflect.deleteProperty(globalThis, 'Notification')
    expect(service.readDesktopNotificationPermission()).toBe('unsupported')
    await expect(service.requestDesktopNotificationPermission()).resolves.toBe('unsupported')
    await expect(service.showDesktopNotification({title: '审批', body: '有新待办'})).rejects.toThrow('当前环境不支持桌面通知')
    Object.defineProperty(globalThis, 'Notification', {configurable: true, value: original})
    await expect(service.showDesktopNotification({title: '', body: '有新待办'})).rejects.toThrow('桌面通知缺少正式标题')
  } finally {
    Object.defineProperty(globalThis, 'Notification', {configurable: true, value: original})
    document.querySelectorAll('.r-desktop-notification').forEach(node => node.remove())
  }
})

it('rethrows injected showDesktopNotification failures instead of falling back to Notification', async () => {
  const failure = new Error('HOST_DESKTOP_NOTIFICATION_FAILED')
  const Fake = vi.fn()
  Object.assign(Fake, { permission: 'granted' as NotificationPermission, requestPermission: vi.fn(async () => 'granted' as NotificationPermission) })
  vi.stubGlobal('Notification', Fake)
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
    pageService: {
      showDesktopNotification: async () => { throw failure },
    },
  })
  try {
    await expect(service.showDesktopNotification({title: '审批', body: '有新待办'})).rejects.toBe(failure)
    expect(Fake).not.toHaveBeenCalled()
    expect(document.querySelector('.r-desktop-notification')).toBeNull()
  } finally {
    vi.unstubAllGlobals()
  }
})

it('rethrows injected toggleFullscreen failures instead of falling back to requestFullscreen', async () => {
  const failure = new Error('HOST_FULLSCREEN_FAILED')
  const requestFullscreen = vi.fn(async () => {})
  Object.defineProperty(document.documentElement, 'requestFullscreen', {configurable: true, value: requestFullscreen})
  Object.defineProperty(document, 'fullscreenElement', {configurable: true, value: null})
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
    pageService: {
      toggleFullscreen: async () => { throw failure },
    },
  })
  await expect(service.toggleFullscreen()).rejects.toBe(failure)
  expect(requestFullscreen).not.toHaveBeenCalled()
  expect(document.querySelector('.r-fullscreen')).toBeNull()
})

it('rethrows injected assignUrl failures instead of falling back to location.assign', async () => {
  const failure = new Error('HOST_ASSIGN_FAILED')
  const location = stubLocationNavigation()
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
    pageService: {
      assignUrl: async () => { throw failure },
    },
  })
  try {
    await expect(service.assignUrl('https://external.example/path')).rejects.toBe(failure)
    expect(location.assigned).toEqual([])
    expect(document.querySelector('.r-location')).toBeNull()
  } finally {
    location.restore()
  }
})

it('rethrows injected openUrl failures instead of falling back to window.open', async () => {
  const failure = new Error('HOST_OPEN_FAILED')
  const openWindow = vi.spyOn(window, 'open').mockReturnValue(window)
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
    pageService: {
      openUrl: async () => { throw failure },
    },
  })
  try {
    await expect(service.openUrl('https://external.example/path')).rejects.toBe(failure)
    expect(openWindow).not.toHaveBeenCalled()
    expect(document.querySelector('.r-link-opener')).toBeNull()
  } finally {
    openWindow.mockRestore()
  }
})

it('rethrows injected downloadFile failures instead of falling back to the default download', async () => {
  const failure = new Error('HOST_DOWNLOAD_FAILED')
  const browserClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
    pageService: {
      downloadFile: async () => { throw failure },
    },
  })
  try {
    await expect(service.downloadFile({fileName: 'a.txt', bytes: new Uint8Array([1])})).rejects.toBe(failure)
    expect(browserClick).not.toHaveBeenCalled()
    expect(document.querySelector('.r-file-download')).toBeNull()
  } finally {
    browserClick.mockRestore()
  }
})

it('rethrows injected copyText failures instead of falling back to the default clipboard', async () => {
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const fallbackWrite = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: fallbackWrite}})
  const failure = new Error('HOST_COPY_FAILED')
  const service = buildPageService(createRouter({history: createMemoryHistory(), routes: []}), {
    pageService: {
      copyText: async () => { throw failure },
    },
  })
  try {
    await expect(service.copyText('host-copy')).rejects.toBe(failure)
    expect(fallbackWrite).not.toHaveBeenCalled()
    expect(document.querySelector('.r-clipboard')).toBeNull()
  } finally {
    if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})
