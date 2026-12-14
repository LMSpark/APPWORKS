import {expect, it, vi} from 'vitest'
import {ref} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {buildPageContext} from '../../page/context/buildPageContext'
import {buildPageService} from '../../page/services/buildPageService'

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
