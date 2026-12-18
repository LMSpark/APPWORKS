import {afterEach,describe,expect,it,vi} from 'vitest'
import {mount} from '@vue/test-utils'
import {defineComponent} from 'vue'
import {createMemoryHistory,createRouter} from 'vue-router'
import {createDynamicRouter, setDynamicRouter} from '@spark-appworks/spark-app'
import {DataSet,DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {LowcodeRealtimeEvent} from '@spark-appworks/spark-ai/agent'
import {ProjectNavigationGuard} from '@/services/project/navigation/project-navigation-guard'
import {preparePublishedContentAuthoringCall} from '@/views/features/application/smart-bid/authoring/ui/entry/content-authoring-target'
import {preparePublishedSmartBidPageCall} from '@/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call'
import {createPageToolPublicationManifest} from '@/platform-adapters/page-delivery/page-tool-publication'
import {onPageConfigChange} from '@/services/sse-events'
import {DataSpaceFixtureHttpClient} from '../../data-space/formal-owner/runtime-api.fixture'

type FixtureSession = {
  selected: string | null
  generation: number
  emitEvent: ((event: LowcodeRealtimeEvent) => void) | null
  connects: number
}
const state = vi.hoisted((): FixtureSession => ({
  selected: null,
  generation: 0,
  emitEvent: null,
  connects: 0,
}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  hasLowcodeSession: () => true,
  readLowcodePrincipal: () => ({applicationId:state.selected}),
  lowcodeApi:{
    session:{get:()=>({identity:{userId:'FIXTURE_USER',enterpriseId:null},enterprise:{id:'ORG'}})},
    readRequestScope:()=>({token:String(state.generation),headers:{'X-AppId':state.selected}}),
    platform:{captureAuthenticationScope:()=>()=>true,cancelPendingApplicationSelection:()=>undefined},
  },
  lowcodeDesignFileUpload:{},
  lowcodeRealtime:{
    connect(options:{onEvent(event:LowcodeRealtimeEvent):void}){
      state.connects++
      state.emitEvent=options.onEvent
      return {closed:new Promise(()=>undefined),close:()=>{state.emitEvent=null}}
    },
    decodeNotification:()=>null,
  },
}))
vi.mock('@/platform-adapters/application-access/lowcode-application-entry',()=>({
  activateLowcodeApplication: async (projectId:string,_signal:AbortSignal,beforeCommit: (target: {id: string; appType: string}) => void | Promise<void>) => {
    await beforeCommit({id: projectId, appType: '4'})
    state.selected=projectId
    const original=++state.generation
    return {assertCurrent(){if(state.generation!==original||state.selected!==projectId)throw Error('Fixture selected application changed')}}
  },
  enterLowcodeApplicationCatalog:()=>{throw Error('Unexpected catalog selection')},
}))

const smartBid='D8490EC99436A8B9AFDE205BE3153802'
const another='fixture-other-application'
const nodeId='shared-node'
const scene='fixture-shared-scene'
const pageId='smart-bid-authoring-page13'
const businessId='fixture-bid-record'
const pathFor=(projectId:string)=>`/apps/${projectId}/__page/${nodeId}`
const title='Fixture configured page'
const recovery=vi.fn()
const disposeCallbacks:Array<()=>void>=[]
afterEach(()=>{for(const dispose of disposeCallbacks.splice(0).reverse())dispose();state.selected=null;state.generation=0;state.connects=0;recovery.mockClear()})

async function mountWorld(otherTool=pageId, formalSnapshots=false){
  const observedHosts:Array<{runtime:PageRuntime;host:unknown}>=[]
  const renderer=defineComponent({props:['pageRuntime','routeSnapshot','host'],setup(props){
    observedHosts.push({runtime:props['pageRuntime'],host:props['host']})
    return ()=>null
  }})
  const router=createRouter({history:createMemoryHistory(),routes:[]})
  let authentication = 0
  const publicationFor = async (projectId: string, toolId: string, revision: string, versions={manifest:1,script:1}) => {
    const files=([
      {fileName:'rule.json',version:1,text:'[]'},
      {fileName:'script.js',version:versions.script,text:`// ${revision}`},
      {fileName:'style.css',version:1,text:''},
    ] as const)
    const manifest=await createPageToolPublicationManifest({pageId:toolId,files,
      pagedata:[{scenarioId:scene,version:1,sourceRevision:revision,text:JSON.stringify({scenarioId:scene,tables:{}})}]})
    const canonicalRef = `r=1;s=${versions.script};t=1;m=${versions.manifest}`
    return {projectId,toolId,files,manifest,revision,versions,canonicalRef,ref:formalSnapshots ? canonicalRef : revision}
  }
  const publications=await Promise.all([
    publicationFor(smartBid,pageId,'fixture-smartbid-publication'),
    publicationFor(another,otherTool,'fixture-other-publication'),
  ])
  const unavailable = new Set<string>()
  const incomplete = new Set<string>()
  let nextReceiptRead: Promise<void> | undefined
  const requests:Array<{projectId:string;pageId:string;nodeId:string}>=[]
  const reads:Array<{projectId:string;sourceRevision:string}>=[]
  const business = new DataSpaceFixtureHttpClient()
  const owner = new DataSpaceRuntimeApi({http:business, readScope:() => ({token:String(state.generation),
    headers:{'X-AppId':state.selected ?? ''}})})
  const dynamic=createDynamicRouter({router,pageComponent:renderer,isAuthenticated:()=>true,applicationPathPrefix:'/apps/:projectId',
    preparePageCall:route=>preparePublishedContentAuthoringCall(route)??preparePublishedSmartBidPageCall(route),
    async loadNavigation(){
      const source=publications.find(item=>item.projectId===state.selected)
      if(!source)throw Error('Expected selected fixture application')
      return {projectId:source.projectId,title,childPlacement:'header',items:[{id:nodeId,title,
        path:`/__page/${nodeId}`,blueprintScenarioId:scene,tool:{projectId:source.projectId,pageId:source.toolId}}]}
    },
    async resolvePageNavigationReceipt(command){
      const origin=publications.find(item=>item.projectId===command.projectId)
      if(!origin)throw Error('Unexpected fixture application')
      expect(command.pageId).toBe(origin.toolId)
      expect(command.nodeId).toBe(nodeId)
      expect(command.scenarioIds).toEqual([scene])
      requests.push({projectId:command.projectId,pageId:command.pageId,nodeId:command.nodeId})
      const scope = state.generation
      const assertCurrent = () => {
        if (scope !== state.generation || state.selected !== command.projectId) throw new Error('原发布请求域已失效')
      }
      const block = nextReceiptRead
      nextReceiptRead = undefined
      await block
      if (unavailable.has(command.projectId)) return {state:'BLUEPRINT_ONLY' as const, unavailableForLanding:true as const, assertCurrent}
      const originalAuthentication = authentication
      return {state:'READY' as const,files:incomplete.has(command.projectId) ? origin.files.slice(0, 2) : origin.files,assertCurrent,
        publication:{manifest:origin.manifest,publicationRef:origin.ref,assertCurrent,
          ...(formalSnapshots ? {manifestFile:{version:origin.versions.manifest,
            canonicalPublicationRef:origin.canonicalRef,
            authenticationIsCurrent:() => authentication === originalAuthentication}} : {})}}
    },
    async loadScenario(command){
      const origin=publications.find(item=>item.projectId===command.projectId)
      if(!origin)throw Error('Unexpected fixture scenario host')
      expect(command.projectId).toBe(state.selected)
      expect(command.pagedata?.sourceRevision).toBe(origin.revision)
      reads.push({projectId:command.projectId, sourceRevision:command.pagedata!.sourceRevision})
      const data = DataSet.fromJson({scenarioId:scene,tables:{Payroll:{modelBinding:{modelId:'MODEL-1',modelName:'Payroll'},
        columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'salary',type:'number'}],views:{default:{commitMode:'staged'}}}}})
      data.getView('Payroll')?.bindQueryExecutor(owner)
      return data
    }
  })
  setDynamicRouter(dynamic)
  const guard=new ProjectNavigationGuard({router,publicPaths:new Set(),publicHomePath:'/',
    isPlatformWorkspacePath:()=>false,reportRecovery:recovery})
  router.beforeEach((to,from)=>guard.resolve(to,from))
  router.beforeResolve(to=>guard.commit(to))
  disposeCallbacks.push(()=>dynamic.disposePageRuntimes())
  async function open(projectId:string){
    await router.push({path:pathFor(projectId),query:{scenarioId:scene,projectId:businessId}})
    expect(router.currentRoute.value.path).toBe(pathFor(projectId))
    const runtime=dynamic.getPageRuntime(router.currentRoute.value)
    if(!runtime)throw Error('Expected ordinary page runtime')
    await runtime.load()
    const component=dynamic.getPageRuntimeView(router.currentRoute.value)
    if(!component)throw Error('Missing page wrapper')
    const wrapper=mount(component)
    disposeCallbacks.push(()=>wrapper.unmount())
    return runtime
  }
  const results: Array<ReturnType<typeof dynamic.checkPublishedPageConfiguration>> = []
  const unsubscribe = onPageConfigChange(event => {
    results.push(dynamic.checkPublishedPageConfiguration(router.currentRoute.value, event.pageId))
  })
  disposeCallbacks.push(unsubscribe)
  state.emitEvent?.({event:'connected',data:{connectionUid:'fixture-connection'}})
  function hint(extra: Record<string, unknown> = {}) {
    const before = results.length
    const payload = {pageId,file:`${smartBid}/${pageId}/rule.json`,timestamp:1767200000000,...extra}
    state.emitEvent?.({event:'message',data:{title:'page-config',content:JSON.stringify(payload)}})
    const result = results[before]
    if (!result) throw new Error('页面文件提示未交付')
    return result
  }
  return {dynamic,router,open,requests,reads,observedHosts,hint,unavailable,incomplete,business,
    async publish(projectId: string, revision: string, options: {reuseManifest?:boolean; scriptVersion?:number} = {}) {
      const index = publications.findIndex(item => item.projectId === projectId)
      const old = publications[index]
      if (!old) throw new Error('发布项目不存在')
      publications[index] = await publicationFor(projectId, old.toolId, revision, {
        manifest:old.versions.manifest + (options.reuseManifest ? 0 : 1), script:options.scriptVersion ?? 1,
      })
    },
    useLegacyReference(projectId: string) {
      const current = publications.find(item => item.projectId === projectId)
      if (!current) throw Error('发布项目不存在')
      current.ref = `manifest=0${current.versions.manifest};style=1;rule=1;script=${current.versions.script}`
    },
    changeAuthentication() {authentication++},
    blockNextReceipt(pending: Promise<void>) {nextReceiptRead = pending},
  }
}

describe('shared page configuration under two independent applications',()=>{
  it('selects and reloads publications with the original app even when all local tool and node keys match',async()=>{
    const fixture=await mountWorld()
    const a=await fixture.open(smartBid)
    const aScene=a.getDataSet(scene)
    expect(a.call.scenarioInputs).toEqual({[scene]:{projectId:businessId,currentUserId:'FIXTURE_USER'}})
    expect(fixture.observedHosts.at(-1)?.host).toMatchObject({runtime:a})
    const b=await fixture.open(another)
    expect(b.instanceId).not.toBe(a.instanceId)
    expect(a.destroyed).toBe(true)
    expect(aScene?.destroyed).toBe(true)
    expect(b.call.pageId).toBe(pageId)
    expect(b.source.publicationRef).toBe('fixture-other-publication')
    expect(b.call.scenarioInputs).toBeUndefined()
    expect(fixture.observedHosts.at(-1)?.host).toBeUndefined()
    expect(fixture.requests.map(item=>item.projectId)).toEqual([smartBid,another])
    expect(fixture.reads).toEqual([{projectId:smartBid,sourceRevision:'fixture-smartbid-publication'},
      {projectId:another,sourceRevision:'fixture-other-publication'}])
    const back=await fixture.open(smartBid)
    expect(back.instanceId).not.toBe(a.instanceId)
    expect(fixture.observedHosts.at(-1)?.host).toMatchObject({runtime:back})
    expect(recovery).not.toHaveBeenCalled()
  })

  it.each([{scoped:true,alias:true},{scoped:false,alias:true},{scoped:true,alias:false}])(
    'does not replace the current configuration on an old project file hint: %o',async({scoped,alias})=>{
      const fixture=await mountWorld(alias?pageId:'another-independent-tool')
      await fixture.open(smartBid)
      const b=await fixture.open(another)
      expect(b.configPending).toBe(false)
      expect(state.connects).toBe(1)
      const extra = scoped ? {projectId:smartBid,tenantId:'fixture-tenant',publicationRef:'fixture-smartbid-publication-2'} : {}
      await expect(fixture.hint(extra)).resolves.toBe(alias ? 'current' : undefined)
      expect(b.configPending).toBe(false)
      expect(b.source.publicationRef).toBe('fixture-other-publication')
      expect(fixture.reads).toHaveLength(2)
      expect(fixture.requests.map(item=>item.projectId)).toEqual(alias ? [smartBid,another,another] : [smartBid,another])
    }
  )

  it('uses the current formal publication proof, and refreshes only on an explicit reload', async () => {
    const fixture = await mountWorld()
    const current = await fixture.open(another)
    const previous = current.getDataSet(scene)
    await fixture.publish(another, 'fixture-other-publication-2')
    await expect(fixture.hint({file:'rule.json'})).resolves.toBe('updated')
    expect(current.configPending).toBe(true)
    expect(current.source.publicationRef).toBe('fixture-other-publication')
    expect(current.getDataSet(scene)).toBe(previous)
    expect(fixture.reads).toHaveLength(1)
    await current.reload()
    expect(current.configPending).toBe(false)
    expect(current.source.publicationRef).toBe('fixture-other-publication-2')
    expect(current.getDataSet(scene)).not.toBe(previous)
  })

  it('keeps the old page when a newer pointer has incomplete tool proof', async () => {
    const fixture = await mountWorld()
    const current = await fixture.open(another)
    await fixture.publish(another, 'fixture-other-publication-2')
    fixture.incomplete.add(another)
    await expect(fixture.hint()).resolves.toBeUndefined()
    expect(current.configPending).toBe(false)
    expect(current.source.publicationRef).toBe('fixture-other-publication')
    expect(fixture.reads).toHaveLength(1)
  })

  it.each([1,2])('refuses different content at the same manifest file with script reference %s', async scriptVersion => {
    const fixture = await mountWorld(pageId, true), current = await fixture.open(another)
    const original = current.source, data = current.getDataSet(scene)!
    const view = data.getView('Payroll')!
    await view.loadFromServer()
    fixture.useLegacyReference(another)
    await expect(fixture.hint()).resolves.toBe('current')
    await fixture.publish(another, 'second complete body at the same file', {reuseManifest:true, scriptVersion})
    await view.editRowById('ROW-1', {salary:130})
    try {
      await expect(fixture.hint()).resolves.toBe('conflict')
      expect(current.configPending).toBe(false)
      expect(current.source).toBe(original)
      expect(current.getDataSet(scene)).toBe(data)
      expect(() => data.formalQueryGuard?.()).not.toThrow()
      expect(current.isDirty).toBe(true)
      expect(fixture.business.saveRequests).toHaveLength(0)
    } finally {view.discardPendingChanges()}
    const component = fixture.dynamic.getPageRuntimeView(fixture.router.currentRoute.value)
    if (!component) throw new Error('缺少原发布页面')
    const wrapper = mount(component)
    try {
      const reload: unknown = Reflect.get(wrapper.vm, 'reload')
      if (typeof reload !== 'function') throw new Error('缺少配置刷新入口')
      await expect(Reflect.apply(reload, wrapper.vm, [])).rejects.toThrow('PAGE_PUBLICATION_SNAPSHOT_CONFLICT')
      expect(current.source).toBe(original)
      expect(current.getDataSet(scene)).toBe(data)
      expect(data.destroyed).toBe(false)
    } finally {wrapper.unmount()}
    fixture.dynamic.closePageRuntime(current.instanceId)
    await expect(fixture.open(another)).rejects.toThrow('PAGE_PUBLICATION_SNAPSHOT_CONFLICT')
    await fixture.publish(another, 'valid new snapshot')
    const reopened = await fixture.open(another)
    expect(reopened.source.publicationRef).toBe('r=1;s=1;t=1;m=2')
    expect(reopened.getDataSet(scene)).not.toBe(data)
  })

  it('checks previously observed bytes when switching applications and starts fresh only after authentication changes', async () => {
    const fixture = await mountWorld(pageId, true)
    const a = await fixture.open(smartBid), b = await fixture.open(another)
    expect(a.destroyed).toBe(true)
    expect(b.source.publicationRef).toBe('r=1;s=1;t=1;m=1')
    await fixture.publish(smartBid, 'different bytes in the previous application', {reuseManifest:true})
    await expect(fixture.open(smartBid)).rejects.toThrow('PAGE_PUBLICATION_SNAPSHOT_CONFLICT')
    expect(fixture.reads.map(read => read.projectId)).toEqual([smartBid, another])
    fixture.changeAuthentication()
    const reopened = await fixture.open(smartBid)
    expect(reopened.source.publicationRef).toBe('r=1;s=1;t=1;m=1')
    expect(fixture.reads.at(-1)).toEqual({projectId:smartBid, sourceRevision:'different bytes in the previous application'})
  })

  it('rejects a late formal proof after switching applications', async () => {
    const fixture = await mountWorld()
    const previous = await fixture.open(smartBid)
    await fixture.publish(smartBid, 'fixture-smartbid-publication-2')
    let release = (): void => undefined
    fixture.blockNextReceipt(new Promise<void>(resolve => {release = resolve}))
    const pending = fixture.hint()
    await vi.waitFor(() => expect(fixture.requests).toHaveLength(2))
    const current = await fixture.open(another)
    release()
    await expect(pending).resolves.toBeUndefined()
    expect(previous.destroyed).toBe(true)
    expect(current.configPending).toBe(false)
    expect(current.source.publicationRef).toBe('fixture-other-publication')
  })

  it('reports a formally withdrawn entry without marking a new publication', async () => {
    const fixture = await mountWorld()
    const current = await fixture.open(another)
    fixture.unavailable.add(another)
    await expect(fixture.hint()).resolves.toBe('unavailable')
    expect(current.configPending).toBe(false)
    expect(current.source.publicationRef).toBe('fixture-other-publication')
    expect(fixture.reads).toHaveLength(1)
  })

  it('stops new reads and saves after confirmed withdrawal and keeps the original draft until close', async () => {
    const fixture = await mountWorld(), current = await fixture.open(another)
    const data = current.getDataSet(scene)!, view = data.getView('Payroll')!
    await view.loadFromServer()
    expect(fixture.business.queryRequests).toHaveLength(1)
    await view.editRowById('ROW-1', {salary:125})
    try {
      fixture.unavailable.add(another)
      await expect(fixture.hint()).resolves.toBe('unavailable')
      expect(() => data.formalQueryGuard?.()).toThrow('蓝图工具绑定已改变')
      await expect(data.saveChanges({views:[view]})).rejects.toThrow('蓝图工具绑定已改变')
      expect(fixture.business.saveRequests).toHaveLength(0)
      expect(view.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(current.isDirty).toBe(true)
    } finally {view.discardPendingChanges()}
    fixture.unavailable.delete(another)
    await expect(view.loadFromServer()).rejects.toThrow('蓝图工具绑定已改变')
    expect(fixture.business.queryRequests).toHaveLength(1)
    fixture.dynamic.closePageRuntime(current.instanceId)
    const reopened = await fixture.open(another)
    expect(reopened.instanceId).not.toBe(current.instanceId)
    await reopened.getDataSet(scene)!.getView('Payroll')!.loadFromServer()
    expect(fixture.business.queryRequests).toHaveLength(2)
  })

  it('checks once more when a new hint arrives during a current proof read', async () => {
    const fixture = await mountWorld()
    const current = await fixture.open(another)
    let release = (): void => undefined
    fixture.blockNextReceipt(new Promise<void>(resolve => {release = resolve}))
    const first = fixture.hint()
    await vi.waitFor(() => expect(fixture.requests).toHaveLength(2))
    await fixture.publish(another, 'fixture-other-publication-2')
    const second = fixture.hint()
    const third = fixture.hint()
    expect(fixture.requests).toHaveLength(2)
    release()
    await expect(Promise.all([first,second,third])).resolves.toEqual(['updated','updated','updated'])
    expect(fixture.requests).toHaveLength(3)
    expect(current.configPending).toBe(true)
    expect(current.source.publicationRef).toBe('fixture-other-publication')
  })
})
