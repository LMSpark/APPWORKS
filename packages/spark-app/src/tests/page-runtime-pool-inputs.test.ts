import {expect, it, vi} from 'vitest'
import {createApp, defineComponent, h} from 'vue'
import type {PageCommandHost} from '@spark-appworks/spark-component'
import {createMemoryHistory, createRouter} from 'vue-router'
import {DataSet} from '@spark-appworks/spark-data'
import {sha256} from '@spark-appworks/spark-utils'
import {PageRuntimePool,type PublishedPageCommandSource} from '../router/page-runtime-pool'

it.each(['nodeInputs', 'viewInputs', 'pageInputs'])('keeps %s out of a configuration route snapshot', async key => {
  const page = defineComponent({})
  const router = createRouter({history: createMemoryHistory(), routes: [{
    path: '/orders', component: page,
    meta: {type: 'config-page', nodeId: 'pending', tool: {projectId: 'APP', pageId: 'orders'}},
  }]})
  const preparePageCall = vi.fn(() => ({
    scenarioInputs: {}, nodeInputs: {declarations: {mode: {type: 'string' as const, fixed: 'pending'}}, args: {}},
    assertCurrent() {},
  }))
  const readPageFiles = vi.fn(), loadScenario = vi.fn()
  const pool = new PageRuntimePool({pageComponent: page, readPageFile: undefined, readPageFiles, loadScenario,
    preparePageCall, readNavTree: () => null, refreshRoutes: async () => undefined})
  try {
    for (const suffix of [key, `${key}=&${key}=all`, `${key}=%7B%7D`, `filter=a?b&${key}=all`]) {
      await router.push(`/orders?${suffix}`)
      expect(() => pool.getPageRuntime(router.currentRoute.value)).toThrow(key)
      expect(() => pool.getPageRuntime({...router.currentRoute.value, query: {}})).toThrow(key)
    }
    expect(preparePageCall).not.toHaveBeenCalled()
    expect(readPageFiles).not.toHaveBeenCalled()
    expect(loadScenario).not.toHaveBeenCalled()
    await router.push('/orders?filter=all')
    expect(pool.getPageRuntime(router.currentRoute.value)?.call.pageInputs).toEqual({mode: 'pending'})
  } finally {pool.invalidatePageRuntimes()}
})

it('keeps each command source on its own page instance', async () => {
  const page = defineComponent((props: {host: PageCommandHost}) =>
    () => h('button', {disabled: !props.host.supportsCommand?.('submit')}), {props:['host']})
  const router = createRouter({history:createMemoryHistory(),routes:[{
    path:'/orders',component:page,meta:{type:'config-page',nodeId:'pending',tool:{projectId:'APP',pageId:'orders'}},
  }]})
  const invoke = vi.fn()
  const pool = new PageRuntimePool({pageComponent:page,readPageFile:undefined,loadScenario:undefined,
    readNavTree:()=>null,refreshRoutes:async()=>undefined,
    preparePageCall: route => ({
      scenarioInputs:{},assertCurrent() {},
      createHost:runtime=>({
        runtime,assertCurrent() {},invoke,
        supportsCommand(name) {return this.runtime === runtime && name === route.query['command']},
      }),
    }),
  })
  const root = document.createElement('div')
  const apps: ReturnType<typeof createApp>[] = []
  try {
    for (const command of ['read','submit']) {
      await router.push({path:'/orders',query:{command}})
      const view = pool.getPageRuntimeView(router.currentRoute.value)
      if (!view) throw Error('Missing orders page')
      const app = createApp(view)
      apps.push(app)
      app.mount(root.appendChild(document.createElement('div')))
    }
    expect(Array.from(root.querySelectorAll('button'),button=>button.disabled)).toEqual([true,false])
    expect(invoke).not.toHaveBeenCalled()
  } finally {
    for (const app of apps) app.unmount()
    pool.invalidatePageRuntimes()
  }
})

it.each(['missing', 'other'])('rejects a published route if its application projection is %s', async mode => {
  const page = defineComponent({})
  const tool = {projectId: 'APP', pageId: 'orders'}
  const router = createRouter({history: createMemoryHistory(), routes: [{
    path: '/orders', component: page, meta: {type: 'config-page', nodeId: 'pending', tool},
  }]})
  await router.push('/orders')
  const tree = {projectId: 'APP', title: 'App', childPlacement: 'header' as const,
    items: [{id: 'pending', title: 'Orders', path: '/orders', tool}]}
  const resolvePageNavigationReceipt = vi.fn()
  const pool = new PageRuntimePool({pageComponent: page, readPageFile: undefined, loadScenario: vi.fn(),
    resolvePageNavigationReceipt, readNavTree: () => tree, refreshRoutes: async () => undefined,
    readApplicationNavTree: () => mode === 'other' ? {...tree, projectId: 'OTHER'} : null})
  try {
    expect(pool.getPageRuntime(router.currentRoute.value)).toBeUndefined()
    expect(resolvePageNavigationReceipt).not.toHaveBeenCalled()
  } finally {pool.invalidatePageRuntimes()}
})

it.each([true,false])('binds only a verified published rule to a generic host, invalidating stale and edited instances (revoked %s)',async revoked=>{
  const rule='[{"type":"r-button","props":{"label":"原业务动作"}}]'
  const files=[{fileName:'rule.json',version:1,text:rule},{fileName:'script.js',version:1,text:''},{fileName:'style.css',version:1,text:''}] as const
  const fileProofs=await Promise.all(files.map(async({fileName,version,text})=>({fileName,version,sha256:await sha256(text)})))
  const publication={publicationRef:'P1',assertCurrent:()=>{},manifest:{schemaVersion:2 as const,pageId:'TOOL',sourceRevision:'R1',scenarioIds:['S'],
    dataset:[{scenarioId:'S',fileName:'S.dataset.json',sha256:'proof',sourceRevision:'plan'}],files:fileProofs}}
  const component=defineComponent({render:()=>h('div')})
  const tool={projectId:'APP',pageId:'TOOL'}
  const router=createRouter({history:createMemoryHistory(),routes:[{path:'/orders',component,meta:{type:'config-page',nodeId:'N',blueprintScenarioId:'S',tool}}]})
  await router.push('/orders')
  const sources:PublishedPageCommandSource[]=[]
  let allowed=true
  const recheck=vi.fn(async()=>allowed?undefined:{state:'BLUEPRINT_ONLY' as const,assertCurrent(){},unavailableForLanding:true as const})
  const pool=new PageRuntimePool({pageComponent:component,readPageFile:undefined,readCurrentRoute:()=>router.currentRoute.value,
    readNavTree:()=>({projectId:'APP',title:'App',childPlacement:'header',items:[{id:'N',title:'Order',path:'/orders',tool,blueprintScenarioId:'S'}]}),
    refreshRoutes:async()=>undefined,resolvePageNavigationReceipt:async()=>({state:'READY',publication,files,recheck,assertCurrent(){}}),
    loadScenario:async()=>DataSet.fromJson({scenarioId:'S',tables:{}}),
    createPublishedHost:source=>{sources.push(source);return {runtime:source.runtime,assertCurrent(){},invoke:vi.fn()}},
  })
  const pending=await pool.preparePageRuntime(router.currentRoute.value,()=>{})
  if ('unavailable' in pending) throw pending.unavailable
  try {
    const original=await pending.readDelivery()
    expect(original).toMatchObject({publicationRef:'P1',sourceRevision:'R1'})
    expect(original.instanceId).toBeTruthy()
    expect(sources).toHaveLength(0)
    if (revoked) {
      allowed=false
      await expect(pending.readDelivery()).rejects.toThrow('BLUEPRINT_ONLY')
      allowed=true
    }
  } finally {pending.dispose()}
  await expect(pending.readDelivery()).rejects.toThrow('失效')
  recheck.mockClear()
  const view=pool.getPageRuntimeView(router.currentRoute.value)
  if (!view) throw Error('missing view')
  const app=createApp(view)
  app.mount(document.createElement('div'))
  try {
    const source=sources[0]!
    expect(source).toMatchObject({projectId:'APP',scenarioId:'S',nodeId:'N'})
    expect(source.readRule).toThrow()
    await source.runtime.load()
    expect(source.readRule()).toBe(rule)
    await source.verifyEntry()
    expect(recheck).toHaveBeenCalledTimes(2)
    if (revoked) {
      allowed=false
      await expect(source.verifyEntry()).rejects.toThrow('BLUEPRINT_ONLY')
      allowed=true
      await expect(source.verifyEntry()).rejects.toThrow('STALE')
      expect(recheck).toHaveBeenCalledTimes(3)
    }
    expect(()=>source.runtime.tool.setFileText('rule.json','[]')).toThrow('PAGE_TOOL_FILE_VIEW_REQUIRED')
    source.runtime.tool.hydrateFileText('rule.json','[]')
    expect(source.readRule).toThrow()
    pool.invalidatePageRuntimes()
    expect(source.readRule).toThrow()
  }finally{app.unmount();pool.invalidatePageRuntimes()}
})
