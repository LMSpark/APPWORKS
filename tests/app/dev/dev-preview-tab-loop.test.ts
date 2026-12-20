import {resolve} from 'node:path'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DevPreviewTab from '@/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue'
import { createDevStateWithConfigPages, isolateAppProjectWorkspaceForTest } from './dev-state-test-fixture'
import { DataSet, type DataRow } from '@spark-appworks/spark-data'
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import { PageRuntime, ProjectWorkspace, ScenarioDefinitionResource } from '@spark-appworks/spark-project-model'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY as SCENARIO } from '@/platform-adapters/api'
import { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import { lowcodeApi } from '@/platform-adapters/lowcode-http'
import { Request, type RequestConfig } from '@spark-appworks/spark-utils'
import metadataScenario from '../../../config/pages/data-platform/data-space-design/pagedata.json'
import workbenchPreviewScenario from '../../../config/pages/application/project-blueprint/pagedata.json'
import pdfPreviewScenario from '../../../config/pages/semi-structured/pdf-inspect-catalog/pagedata.json'
import { useDevState } from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'

const SwitchStub = defineComponent({
  name: 'ElSwitch',
  props: {
    modelValue: Boolean,
  },
  emits: ['update:modelValue'],
  setup() {
    return () => h('span', { class: 'el-switch-stub' })
  },
})

const ButtonStub = defineComponent({
  name: 'ElButton',
  emits: ['click'],
  setup(_, { emit, slots }) {
    return () => h('button', { type: 'button', onClick: () => emit('click') }, slots['default']?.())
  },
})

const RendererStub = defineComponent({
  name: 'SparkPageRenderer',
  props: {
    pageRuntime: Object,
    routeSnapshot: Object,
  },
  setup(props) {
    return () => h('div', { class: 'renderer-stub', 'data-page-id': props.pageRuntime?.['pageId'] })
  },
})

const editingRuntimes:PageRuntime[]=[]
async function createPreviewState(call?: FormalPreviewCall,staticTarget='cfg:cascade-demo') {
  isolateAppProjectWorkspaceForTest()
  const state = call ? createFormalPreviewDevState() : createDevStateWithConfigPages([{pageId:'cascade-demo',nodeId:'cascade-node',title:'Cascade'}], 'cascade-demo')
  state.project.getActivePage()?.markLoaded()
  const getActivePage = vi.spyOn(state.project,'getActivePage')
  const navigation={rowid:'cascade-node',SysId:state.projectId,prowid:'000000',name:'Cascade',FunName:'Cascade',conType:'Navitem',NavigationUrl:call ? `cfg:cascade-demo?additionalScenarioIds=${call.additional}` : staticTarget,conid:call?.main ?? ''}
  const dataSet=DataSet.fromJson({scenarioId:SCENARIO,tables:{Base_NavigationInfo:{
    modelBinding:{modelId:`${SCENARIO}p000`,modelName:'Base_NavigationInfo'},
    columns:Object.keys(navigation).map(name=>({name,type:'string',isPrimaryKey:name==='rowid'})),views:{default:{}},
  },Files:{resourceType:'static-data',columns:[{name:'fileName',type:'string',isPrimaryKey:true},{name:'pageId',type:'string'},{name:'text',type:'string'}],
    views:{default:{},...Object.fromEntries(state.pageFileNames.map(fileName=>[fileName,{rows:[{fileName,pageId:'cascade-demo',text:fileName==='rule.json'?'[]':''}]}]))},
  }}})
  dataSet.getView('Base_NavigationInfo')!.bindQueryExecutor({queryColumns:view=>view.columns,executeQuery:async()=>({
    rows:[navigation],total:1,rowKey:(row:Readonly<DataRow>)=>row['rowid'],
    assertIdentity:(identity:{scenarioId:string;metaName:string})=>{if(identity.scenarioId!==SCENARIO||identity.metaName!=='Base_NavigationInfo')throw new Error('wrong navigation identity')},
    fieldAccess:()=>({read:'visible' as const,write:'denied' as const,component:'readonly' as const,required:false,writeMode:'readonly' as const}),
    readFieldAccess:()=> 'visible' as const,addActionState:()=> 'disabled' as const,editActionState:()=> 'disabled' as const,
    deleteActionState:()=> 'disabled' as const,createChildActionState:()=> 'disabled' as const,viewActionState:()=> 'enabled' as const,
  })})
  const owner=new BlueprintWorkspaceDataView(dataSet,state.projectId,()=>{})
  await owner.load('cascade-node')
  state.project.selectNode('cascade-node')
  const runtime=new PageRuntime({pageId:'dev-system',scenarioIds:[SCENARIO],mainScenarioId:SCENARIO,loadScenario:async()=>dataSet})
  await runtime.load();editingRuntimes.push(runtime)
  state.blueprintWorkspaceDataView.value=owner;state.blueprintPageRuntime.value=runtime
  const rows=new Map<string,DataRow>()
  for(const fileName of state.pageFileNames){const view=dataSet.getView('Files',fileName)!;view.setCurrentRowById(fileName);rows.set(fileName,view.currentRow!)}
  vi.spyOn(state,'loadPageToolFileDataView').mockImplementation(async({pageId,fileName})=>{
    const row=rows.get(fileName)!
    if(pageId!==row['pageId'])throw new Error('wrong file identity')
    return dataSet.getView('Files',fileName)!
  })
  vi.spyOn(state,'pageToolFileDataViewState').mockImplementation((pageId,fileName)=>{
    const view=dataSet.getView('Files',fileName)!,row=view.currentRow,id=row&&view.getPkKey(row)
    if(!row||id===null||id===undefined||row['pageId']!==pageId||row['fileName']!==fileName)throw Error('wrong preview file')
    return {view,row,id,dirty:view.hasEditingChanges(id),unconfirmed:view.hasUnconfirmedSave}
  })
  return {state,projectRevision:state.projectRevision,getActivePage,rows}
}

const priorSession=lowcodeApi.session.get()
const priorApplication=lowcodeApi.application.get()
function restoreLowcodeContext(){
  lowcodeApi.session.clear();if(priorSession)lowcodeApi.session.save(priorSession)
  lowcodeApi.application.clear();if(priorApplication)lowcodeApi.application.save(priorApplication)
}

type FormalPreviewCall = Readonly<{main: string; additional: string}>
const previewCall = {main: 'PREVIEW-ORDERS-SCENARIO', additional: pdfPreviewScenario.scenarioId} as const
const originalPreviewOwner = 'PREVIEW-USER'
const previewProject = 'APP-PREVIEW'
const testModel = (id: string) => id === previewCall.main ? 'PreviewOrders' : 'PreviewPayments'
const modelIdentity = (id: string) => `${id  }-MODEL`

function createFormalPreviewDevState() {
  const app = lowcodeApi.application.get()
  if (!app) throw new Error('Missing test application')
  lowcodeApi.application.save({...app, application: {...app.application, id: previewProject}})
  const state = useDevState()
  state.project.replaceBlueprintTree({nodeId:'preview-root',parentNodeId:'',projectId:previewProject,kind:'module',
    capability:{name:'Preview'},source:{},children:[{nodeId:'cascade-node',parentNodeId:'preview-root',
      projectId:previewProject,kind:'page',capability:{name:'Preview tool'},
      navigation:{title:'Preview tool',target:'cfg:cascade-demo',order:0,publishInMenu:true,showChildren:true,beginGroup:false},source:{}}]})
  state.selectPage('cascade-demo')
  return state
}

function makePreviewDefinitions(scenarioId: string,pageSize=20) {
  const name = testModel(scenarioId)
  const projections=scenarioId===previewCall.additional ? {PdfInspectionLimits:pdfPreviewScenario.tables.PdfInspectionLimits}
    : {ProjectToolFile:workbenchPreviewScenario.tables.ProjectToolFile}
  const text = JSON.stringify({scenarioId, schemaVersion:2, resourceRelations:[], tables:{
    ...projections,
    [name]:{modelBinding:{modelId:modelIdentity(scenarioId),modelName:name},
      views:{default:{autoLoad:false,pageSize,queryConfig:{cacheType:'none',fields:['rowid','label']}}}},
  }})
  const workspace = new ProjectWorkspace({projectId:previewProject,blueprint:{},
    scenarioViews:{readScope:()=>previewProject,readText:async()=>text}})
  const tables = Object.fromEntries(Object.entries(metadataScenario.tables)
    .filter(([,table])=>'resourceId' in table&&table.resourceId.startsWith('pagedata:')))
  const definitions = DataSet.fromJson({scenarioId:metadataScenario.scenarioId,tables})
  const resource = new ScenarioDefinitionResource({workspace,metadataScenarioId:metadataScenario.scenarioId,
    targetScenarioId:scenarioId,assertCurrent:()=>undefined,validate:async()=>undefined})
  for (const table of Object.values(definitions.tables)) for (const view of table.viewList) {
    view.queryContext = {...view.queryContext,dataSpaceId:scenarioId}
    view.bindQueryExecutor(resource,{resource:{resourceType:'file',resourceId:table.resourceId!}})
  }
  return {definitions,dispose:()=>{definitions.destroy();workspace.dispose()}}
}

async function mountFormalPreview() {
  const {state} = await createPreviewState(previewCall)
  const definitions = new Map(Object.values(previewCall).map(id=>[id,makePreviewDefinitions(id)]))
  const readDefinitions = vi.spyOn(state.editor,'loadScenarioDefinitions').mockImplementation(async ({scenarioId})=>{
    const source=definitions.get(scenarioId)
    if(!source)throw new Error(`Unexpected scene definition: ${scenarioId}`)
    return source.definitions
  })
  const design = lowcodeApi.dataSpace.design
  const readSpace = vi.spyOn(design,'readSpaceDefinition').mockImplementation(async ({dataSpaceId})=>({dataSpaceId,name:'Preview',raw:{}}))
  const readModels = vi.spyOn(design,'readModelBatch').mockImplementation(async ({dataSpaceId,metaNames})=>{
    const name=testModel(dataSpaceId),modelId=modelIdentity(dataSpaceId)
    expect(metaNames).toEqual([name])
    return [{id:modelId,name,metaName:name,sourceType:'table',sourceId:'FIXTURE-DATABASE',sourceName:name,primaryKey:'rowid',businessMain:false,raw:{},
      fields:['rowid','label'].map((field,order)=>({id:`${modelId}-${field}`,modelId,name:field,canonicalName:field,
        type:'varchar',description:field,primaryKey:field==='rowid',output:true,computed:false,order,orderType:'',raw:{}}))}]
  })
  const net = vi.fn(async (request:RequestConfig)=>{
    if(request.url==='/api/File/content/text'){
      expect(request.data).toMatchObject({customPath:`${previewProject}/fixture-preview-tool`,fileName:'script.js'})
      return {status:200,statusText:'OK',headers:{},data:{Code:200,Result:'const previewText = true'}}
    }
    if(request.url==='/api/File/inspect/limits'){
      return {status:200,statusText:'OK',headers:{},data:{Code:200,Result:{protocolVersion:'2.0',
        maxFiles:4,maxFileBytes:1024,maxTotalFileBytes:4096,maxTotalSourceBytes:8192,maxZipBytes:4096,
        maxZipEntries:16,maxPages:32,maxTextCharsPerPage:512,maxRenderedPixels:4096}}}
    }
    if(request.url!=='/api/DataOperation/GetData')throw new Error(`Unexpected preview request ${request.url}`)
    const actor = lowcodeApi.session.get()?.identity.userId
    const row={rowid:'PREVIEW-ROW',label:String(actor),lingma_sys_key:'row-key',lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}
    return {status:200,statusText:'OK',headers:{},data:{Code:200,Result:{primaryKeyField:'rowid',allowAdd:false,
      lingma_sys_key:'table-key',data:{Items:[row],Count:1}}}}
  })
  const original = Object.getOwnPropertyDescriptor(Request.prototype,'executeRequest')
  if (!original) throw new Error('Missing HTTP transport')
  Object.defineProperty(Request.prototype,'executeRequest',{...original,value:net})
  const wrapper = mount(DevPreviewTab,{
    props:{state,refreshToken:0},
    global:{stubs:{ElAlert:true,ElButton:ButtonStub,ElEmpty:true,ElIcon:true,ElSwitch:SwitchStub,Loading:true,DisplayIcon:true,SparkPageRenderer:RendererStub}},
  })
  const runtime = () => {
    const instance = wrapper.findComponent(RendererStub).props('pageRuntime')
    if (!(instance instanceof PageRuntime)) throw new Error('Missing real preview runtime')
    return instance
  }
  const view = (scenarioId: string) => runtime().resolveView(`${scenarioId}@${testModel(scenarioId)}@default`)
  const reopen = async () => {await wrapper.setProps({refreshToken:1});await flushPromises()}
  const dispose=()=>{
    wrapper.unmount()
    Object.defineProperty(Request.prototype,'executeRequest',original)
    readDefinitions.mockRestore();readSpace.mockRestore();readModels.mockRestore()
    for(const source of definitions.values())source.dispose()
  }
  try {
    await flushPromises()
    const replaceDefinition=(id:string)=>{
      definitions.get(id)?.dispose()
      definitions.set(id,makePreviewDefinitions(id,37))
    }
    return {runtime,view,reopen,dispose,net,state,replaceDefinition,wrapper}
  } catch (error) {
    dispose()
    throw error
  }
}


describe('DevPreviewTab live refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    lowcodeApi.session.save({accessToken:'preview-test-access',refreshToken:'preview-test-refresh',accessExpiresAt:Date.now()+60_000,
      refreshExpiresAt:Date.now()+120_000,identity:{userId:'PREVIEW-USER',account:'preview',displayName:'Preview',enterpriseId:'ENT',enterpriseShortName:'Enterprise',role:null,raw:{}},
      enterprise:{id:'ENT',name:'Enterprise',code:'ENT',shortName:'Enterprise',shortCode:'ENT',raw:{}}})
    lowcodeApi.application.save({application:{id:'homepage',code:'homepage',name:'Homepage',description:'',enterpriseId:'ENT',enterpriseShortName:'Enterprise',isDefault:false},navigationRootId:'root'})
  })

  afterEach(() => {
    editingRuntimes.splice(0).forEach(runtime=>runtime.dispose())
    vi.useRealTimers()
    restoreLowcodeContext()
  })

  it('does not rebuild preview when editor revision changes but in-memory page files are unchanged', async () => {
    const { state, projectRevision,rows } = await createPreviewState()

    const wrapper = mount(DevPreviewTab, {
      props: {
        state,
        refreshToken: 0,
      },
      global: {
        stubs: {
          ElAlert: true,
          ElButton: ButtonStub,
          ElEmpty: true,
          ElIcon: true,
          ElSwitch: SwitchStub,
          Loading: true,
          DisplayIcon: true,
          SparkPageRenderer: RendererStub,
        },
      },
    })

    await flushPromises()
    const instance = wrapper.findComponent(RendererStub).props('pageRuntime')

    projectRevision.value += 1
    await nextTick()
    vi.advanceTimersByTime(600)
    await nextTick()

    await flushPromises()
    expect(wrapper.findComponent(RendererStub).props('pageRuntime')).toBe(instance)

    rows.get('script.js')!['text']='console.log("changed")'
    state.externalDataViewRevision.value += 1
    await nextTick()
    vi.advanceTimersByTime(600)
    await nextTick()

    await flushPromises()
    const replacement = wrapper.findComponent(RendererStub).props('pageRuntime')
    expect(replacement).not.toBe(instance)
    expect(instance?.['destroyed']).toBe(true)
    wrapper.unmount()
    expect(replacement?.['destroyed']).toBe(true)
  })

  it('does not mount a static preview with an explicit empty scenario input',async()=>{
    const {state}=await createPreviewState(undefined,'cfg:cascade-demo?scenarioInputs=%7B%7D')
    const wrapper=mount(DevPreviewTab,{
      props:{state,refreshToken:0},
      global:{stubs:{DisplayAlert:true,ElButton:ButtonStub,ElEmpty:true,ElIcon:true,ElSwitch:SwitchStub,Loading:true,DisplayIcon:true,SparkPageRenderer:RendererStub}},
    })
    try{
      await flushPromises()
      expect(wrapper.findComponent(RendererStub).exists()).toBe(false)
      expect(wrapper.html()).toContain('静态页面')
    }finally{wrapper.unmount()}
  })

  it('loads all three files through their DataViews without invoking the PageTool owner loader', async () => {
    const { state } = await createPreviewState()
    const fileViewLoad = vi.spyOn(state, 'loadPageToolFileDataView')
    const wrapper = mount(DevPreviewTab, {
      props: { state, refreshToken: 0 },
      global: { stubs: { ElAlert: true, ElButton: ButtonStub, ElEmpty: true, ElIcon: true, ElSwitch: SwitchStub, Loading: true, DisplayIcon: true, SparkPageRenderer: RendererStub } },
    })
    await flushPromises()
    expect(Reflect.has(state.editor, 'ensureActivePageFilesLoaded')).toBe(false)
    expect(fileViewLoad.mock.calls.map(([input]) => input.fileName).sort()).toEqual(['rule.json', 'script.js', 'style.css'])
    expect(fileViewLoad.mock.calls.every(([input]) => input.pageId === 'cascade-demo')).toBe(true)
    expect(wrapper.findComponent(RendererStub).props('routeSnapshot')).toMatchObject({
      path:'/apps/homepage/__page/cascade-node',
      fullPath:'/apps/homepage/__page/cascade-node',
      params:{projectId:'homepage'},
      query:{},
    })
    wrapper.unmount()
  })


  it.each(['same-application identity change', 'same-identity credential renewal'] as const)('keeps the original scope of preview files during %s', async reason => {
    const {state} = await createPreviewState()
    const load = state.loadPageToolFileDataView.bind(state)
    const file = await load({pageId: 'cascade-demo', fileName: 'rule.json'})
    let release = () => {}
    const delayed = new Promise<typeof file>(resolve => {release = () => resolve(file)})
    const loadFile = vi.spyOn(state, 'loadPageToolFileDataView').mockReturnValueOnce(delayed)
    const wrapper = mount(DevPreviewTab, {
      props: {state, refreshToken: 0},
      global: {stubs: {ElAlert: true, ElButton: ButtonStub, ElEmpty: true, ElIcon: true, ElSwitch: SwitchStub, Loading: true, DisplayIcon: true, SparkPageRenderer: RendererStub}},
    })
    try {
      await flushPromises()
      expect(loadFile.mock.calls.length).toBeGreaterThanOrEqual(3)
      const old = lowcodeApi.session.get()
      if (!old) throw Error('preview session missing')
      const originalScope = lowcodeApi.readRequestScope()
      const renewed = reason === 'same-identity credential renewal'
      if (renewed) lowcodeApi.session.save({...old, accessExpiresAt: old.accessExpiresAt + 30_000})
      else lowcodeApi.session.save({...old, identity: {...old.identity, userId: 'NEXT-PREVIEW-USER'}})
      const currentScope = lowcodeApi.readRequestScope()
      expect(currentScope.headers['X-AppId']).toBe(originalScope.headers['X-AppId'])
      expect(currentScope.token === originalScope.token).toBe(renewed)
      release()
      await flushPromises()
      expect(wrapper.findComponent(RendererStub).exists()).toBe(renewed)
      expect(wrapper.find('.error-panel').exists()).toBe(!renewed)
      if (!renewed) {
        await wrapper.setProps({refreshToken: 1})
        await flushPromises()
        expect(wrapper.findComponent(RendererStub).exists()).toBe(true)
      }
    } finally {release();wrapper.unmount()}
  })
  it('only refreshes on tab requests when the DataView auto-refresh switch is enabled',async()=>{
    const {state}=await createPreviewState()
    const wrapper=mount(DevPreviewTab,{
      props:{state,refreshToken:0},
      global:{stubs:{ElAlert:true,ElButton:ButtonStub,ElEmpty:true,ElIcon:true,ElSwitch:SwitchStub,Loading:true,DisplayIcon:true,SparkPageRenderer:RendererStub}},
    })
    try{
      await flushPromises()
      const original=wrapper.findComponent(RendererStub).props('pageRuntime')
      const switches=wrapper.findAllComponents(SwitchStub)
      expect(switches).toHaveLength(2)
      switches[1]!.vm.$emit('update:modelValue',false);await flushPromises()
      await wrapper.setProps({refreshToken:1});await flushPromises()
      expect(wrapper.findComponent(RendererStub).props('pageRuntime')).toBe(original)
      switches[1]!.vm.$emit('update:modelValue',true);await flushPromises()
      await wrapper.setProps({refreshToken:2});await flushPromises()
      expect(wrapper.findComponent(RendererStub).props('pageRuntime')).not.toBe(original)
      expect(original?.['destroyed']).toBe(true)
    }finally{wrapper.unmount()}
  })

  it('retains the preview owner and blocks node changes while preview work is pending', async () => {
    const {state}=await createPreviewState()
    let pending: (() => boolean) | undefined
    const registerPreviewGuard=(check:()=>boolean)=>{
      pending=check
      return ()=>{pending=undefined}
    }
    const wrapper=mount(DevPreviewTab,{
      props:{state,refreshToken:0,registerPreviewGuard},
      global:{stubs:{ElAlert:true,ElButton:ButtonStub,ElEmpty:true,ElIcon:true,ElSwitch:SwitchStub,Loading:true,DisplayIcon:true,SparkPageRenderer:RendererStub}},
    })
    try{
      await flushPromises()
      const runtime=wrapper.findComponent(RendererStub).props('pageRuntime')
      if(!(runtime instanceof PageRuntime))throw new Error('preview runtime missing')
      const content=runtime.getContent('preview-draft')
      expect(content.acceptRead('saved')).toBe(true)
      content.setDraft('unsaved')
      expect(pending?.()).toBe(true)
      expect(state.hasAnyDirty.value).toBe(true)
      const selected=state.selectedNode.value
      if(!selected)throw new Error('selected node missing')
      await state.selectNode({...selected,nodeId:'different-node'})
      expect(state.selectedNode.value?.nodeId).toBe(selected.nodeId)
      expect(state.statusMessages.value[0]?.text).toContain('未保存')
      expect(await state.openEditingProject({projectId:'different-project'},{force:true})).toBe(false)
      state.removeNodeFromTree(selected)
      expect(runtime.destroyed).toBe(false)
      const saveDefinitions=vi.spyOn(state.editor,'saveDirtyScenarioDefinitions')
      const submit=vi.fn(async()=>{})
      const preparation=vi.spyOn(state.editor,'prepareDirtyScenarioSave').mockReturnValueOnce(submit)
      try {
        await state.saveAll()
        expect(saveDefinitions).not.toHaveBeenCalled()
        expect(submit).not.toHaveBeenCalled()
      } finally { preparation.mockRestore(); saveDefinitions.mockRestore() }
      expect(state.statusMessages.value[0]?.text).toContain('预览不能提交正式数据')
      await wrapper.setProps({refreshToken:1});await flushPromises()
      expect(runtime.destroyed).toBe(false)
      expect(content.draft).toBe('unsaved')
      content.discardDraft()
      expect(pending?.()).toBe(false)
      await expect(content.startWrite({kind:'save',submitted:'write',expectedContent:'saved',run:async()=>{throw new Error('unknown receipt')}})).rejects.toThrow('unknown receipt')
      expect(content.status).toBe('unknown')
      expect(pending?.()).toBe(true)
      await wrapper.setProps({refreshToken:2});await flushPromises()
      expect(runtime.destroyed).toBe(false)
      const read=content.offerRemote('saved',content.revision)
      content.adoptRemote(read,content.revision)
      expect(pending?.()).toBe(false)
    }finally{wrapper.unmount()}
    expect(pending).toBeUndefined()
  })

  it('retires a clean preview synchronously before an asynchronous node switch',async()=>{
    const {state}=await createPreviewState()
    const owner=state.blueprintWorkspaceDataView.value
    const selected=state.selectedNode.value
    if(!owner||!selected)throw new Error('preview owner missing')
    let release:(value:BlueprintWorkspaceDataView)=>void=()=>{}
    const pendingOwner=new Promise<BlueprintWorkspaceDataView>(resolve=>{release=resolve})
    vi.spyOn(state,'loadBlueprintWorkspaceDataView').mockReturnValueOnce(pendingOwner)
    vi.spyOn(owner,'load').mockRejectedValueOnce(new Error('target unavailable'))
    const wrapper=mount(DevPreviewTab,{
      props:{state,refreshToken:0},
      global:{stubs:{ElAlert:true,ElButton:ButtonStub,ElEmpty:true,ElIcon:true,ElSwitch:SwitchStub,Loading:true,DisplayIcon:true,SparkPageRenderer:RendererStub}},
    })
    try{
      await flushPromises()
      const runtime=wrapper.findComponent(RendererStub).props('pageRuntime')
      if(!(runtime instanceof PageRuntime))throw new Error('preview runtime missing')
      const content=runtime.getContent('race')
      expect(content.acceptRead('saved')).toBe(true)
      const switching=state.selectNode({...selected,nodeId:'different-node'})
      const rejected=expect(switching).rejects.toThrow('target unavailable')
      expect(runtime.destroyed).toBe(true)
      expect(()=>content.setDraft('late change')).toThrow('PAGE_CONTENT_DISPOSED')
      await wrapper.setProps({refreshToken:1});await flushPromises()
      expect(wrapper.findComponent(RendererStub).exists()).toBe(false)
      release(owner)
      await rejected
      await vi.advanceTimersByTimeAsync(600);await flushPromises()
      expect(wrapper.findComponent(RendererStub).exists()).toBe(true)
      expect(state.selectedNode.value?.nodeId).toBe(selected.nodeId)
    }finally{release(owner);wrapper.unmount()}
  })

  it('resumes preview after a config-page deletion is rejected',async()=>{
    const {state}=await createPreviewState()
    const selected=state.selectedNode.value
    if(!selected)throw new Error('selected node missing')
    const wrapper=mount(DevPreviewTab,{
      props:{state,refreshToken:0},
      global:{stubs:{ElAlert:true,ElButton:ButtonStub,ElEmpty:true,ElIcon:true,ElSwitch:SwitchStub,Loading:true,DisplayIcon:true,SparkPageRenderer:RendererStub}},
    })
    try{
      await flushPromises()
      expect(wrapper.findComponent(RendererStub).exists()).toBe(true)
      state.removeNodeFromTree({...selected,projectId:'different-project'})
      await flushPromises()
      expect(state.statusMessages.value[0]?.text).toContain('删除目标项目身份不匹配')
      await vi.advanceTimersByTimeAsync(600);await flushPromises()
      expect(wrapper.findComponent(RendererStub).exists()).toBe(true)
    }finally{wrapper.unmount()}
  })

  it('配置变化立即释放装配中的预览，迟到结果不替换新实例',async()=>{
    const fixture=await mountFormalPreview()
    const acquire=vi.spyOn(NativePageRuntimeSession.prototype,'acquire')
    let resume=()=>{}
    const wait=new Promise<void>(resolve=>{resume=resolve})
    const read=vi.mocked(lowcodeApi.dataSpace.design.readSpaceDefinition)
    read.mockImplementationOnce(async ({dataSpaceId})=>{
      await wait
      return {dataSpaceId,name:'Preview',raw:{}}
    })
    try{
      await fixture.reopen()
      const pending=acquire.mock.results.at(-1)?.value
      if(!(pending instanceof PageRuntime))throw Error('未取得预览装配实例')
      expect(pending.destroyed).toBe(false)
      expect(pending.isLoaded).toBe(false)
      fixture.state.notifyExternalDataViewChanged()
      expect(pending.destroyed).toBe(true)
      await vi.advanceTimersByTimeAsync(501)
      await flushPromises()
      const successor=fixture.runtime()
      expect(successor).not.toBe(pending)
      resume()
      await flushPromises()
      expect(fixture.runtime()).toBe(successor)
      expect(successor.isLoaded).toBe(true)
      expect(fixture.net).not.toHaveBeenCalled()
    }finally{resume();await flushPromises();acquire.mockRestore();fixture.dispose()}
  })

  it.each(['main','additional'] as const)('tracks the actual %s definition in the preview revision',async key=>{
    const fixture=await mountFormalPreview()
    try{
      const id=previewCall[key]
      const before=fixture.runtime()
      const revision=before.source.sourceRevision
      expect(fixture.view(id)?.pageSize).toBe(20)
      fixture.replaceDefinition(id)
      await fixture.reopen()
      const after=fixture.runtime()
      expect(before.destroyed).toBe(true)
      expect(fixture.view(id)?.pageSize).toBe(37)
      expect(after.source.sourceRevision).not.toBe(revision)
      expect(after.source.publicationRef).toBeNull()
      expect(fixture.net).not.toHaveBeenCalled()
    }finally{fixture.dispose()}
  })

  it.each(['switch-person','login-again','application-roundtrip','credential-renewal'] as const)(
    'keeps loaded main and companion queries in their original preview scope (%s)', async scenario=>{
      const fixture=await mountFormalPreview()
      try {
        const runtime=fixture.runtime()
        const {main,additional}=previewCall
        const before=lowcodeApi.readRequestScope()
        const originalMain=fixture.view(main), originalPartner=fixture.view(additional)
        expect(runtime.call.scenarioIds).toEqual([main,additional])
        if(!originalMain||!originalPartner)throw new Error('Missing formal preview view')
        for(const original of [originalMain,originalPartner]){
          const completed=await original.requestRefresh({defer:false})
          expect(completed.refreshStatus).toBe('read')
          expect(original.rows[0]?.['label']).toBe(originalPreviewOwner)
        }
        expect(fixture.net.mock.calls).toHaveLength(2)
        const old=lowcodeApi.session.get(),app=lowcodeApi.application.get()
        if(!old||!app)throw new Error('Missing fixture identity')
        if(scenario==='switch-person'){
          lowcodeApi.session.save({...old,identity:{...old.identity,userId:'PREVIEW-SUCCESSOR'}})
        }else if(scenario==='login-again'){
          lowcodeApi.session.clear()
          lowcodeApi.session.save(old)
          lowcodeApi.application.save(app)
        }else if(scenario==='application-roundtrip'){
          lowcodeApi.application.save({...app,application:{...app.application,id:'ANOTHER-APP'}})
          lowcodeApi.application.save(app)
        }else{
          lowcodeApi.session.save({...old,accessToken:'renewed-preview-fixture',accessExpiresAt:old.accessExpiresAt+30_000})
        }
        const renewal=scenario==='credential-renewal', current=lowcodeApi.readRequestScope()
        expect(current.headers['X-AppId']).toBe(before.headers['X-AppId'])
        expect(current.token===before.token).toBe(renewal)
        const results=await Promise.all([originalMain.requestRefresh({defer:false}),originalPartner.requestRefresh({defer:false})])
        expect(fixture.net.mock.calls).toHaveLength(renewal ? 4 : 2)
        expect(results.map(result=>result.refreshStatus)).toEqual(renewal ? ['read','read'] : ['failed','failed'])
        expect(originalMain.rows[0]?.['label']).toBe(originalPreviewOwner)
        if(!renewal){
          expect(results.map(result=>result.message)).toEqual(Array(2).fill(expect.stringContaining('SPARK_EXECUTION_SCOPE_STALE')))
          await fixture.reopen()
          expect(runtime.destroyed).toBe(true)
          expect(fixture.runtime()).not.toBe(runtime)
          const successor=fixture.view(main)
          if(!successor)throw new Error('Missing formal successor view')
          expect((await successor.requestRefresh({defer:false})).refreshStatus).toBe('read')
          expect(successor.rows[0]?.['label']).toBe(scenario==='switch-person'?'PREVIEW-SUCCESSOR':originalPreviewOwner)
          expect(fixture.net.mock.calls).toHaveLength(3)
        }else{
          expect(fixture.runtime()).toBe(runtime)
        }
        expect(fixture.net.mock.calls.map(([request])=>request.url)).toEqual(Array(fixture.net.mock.calls.length).fill('/api/DataOperation/GetData'))
      }finally{fixture.dispose()}
    },
  )

  it.each(['other-view-first','same-view-first'] as const)(
    'preserves the registered PDF projection after its own runtime notifications (%s)', async mode=>{
      const fixture=await mountFormalPreview()
      try {
        const runtime=fixture.runtime()
        const limits=runtime.resolveView(`${previewCall.additional}@PdfInspectionLimits@default`)
        const first=mode==='other-view-first' ? fixture.view(previewCall.main) : limits
        if(!first||!limits)throw new Error('Missing actual projection or model view')
        const savedRevision=fixture.state.externalDataViewRevision.value
        expect((await first.requestRefresh({defer:false})).refreshStatus).toBe('read')
        await flushPromises()
        expect(fixture.state.externalDataViewRevision.value).toBeGreaterThan(savedRevision)
        expect(fixture.runtime()).toBe(runtime)

        const afterOwnChanges=await limits.requestRefresh({defer:false})
        expect(afterOwnChanges.refreshStatus,afterOwnChanges.message).toBe('read')
        expect(limits.rows.map(row=>row['maxFiles'])).toEqual([4])
        expect(fixture.net.mock.calls.map(([request])=>request.url)).toEqual([
          mode==='other-view-first' ? '/api/DataOperation/GetData' : '/api/File/inspect/limits', '/api/File/inspect/limits',
        ])
      }finally{fixture.dispose()}
    },
  )

  it.each(['notification', 'changed script'] as const)('blocks the old projection and allows explicit reopen after %s',async change=>{
    const fixture=await mountFormalPreview()
    try {
      const runtime=fixture.runtime()
      const limits=runtime.resolveView(`${previewCall.additional}@PdfInspectionLimits@default`)
      if(!limits)throw new Error('Missing actual projection')
      if (change === 'notification') fixture.state.notifyExternalDataViewChanged()
      else fixture.state.pageToolFileDataViewState('cascade-demo', 'script.js').row['text'] = '// revised'
      const old=await limits.requestRefresh({defer:false})
      expect(old.refreshStatus).toBe('failed')
      expect(old.message).toContain(change === 'notification' ? 'PAGE_PREVIEW_STALE' : 'PAGE_PREVIEW_FILE_STALE')
      expect(fixture.net).not.toHaveBeenCalled()
      await fixture.reopen()
      expect(runtime.destroyed).toBe(true)
      if (change === 'changed script') expect(fixture.runtime().source.sourceRevision).toContain('// revised')
      const fresh=fixture.runtime().resolveView(`${previewCall.additional}@PdfInspectionLimits@default`)
      if(!fresh)throw new Error('Missing successor projection')
      expect((await fresh.requestRefresh({defer:false})).refreshStatus).toBe('read')
      expect(fixture.net).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({url:'/api/File/inspect/limits'}))
    }finally{fixture.dispose()}
  })

  it('reads the registered tool file after a preview query and keeps the original file identity',async()=>{
    const fixture=await mountFormalPreview()
    try {
      const runtime=fixture.runtime()
      const orders=fixture.view(previewCall.main)
      const file=runtime.resolveView(`${previewCall.main}@ProjectToolFile@default`)
      if(!orders||!file)throw new Error('Missing model or tool file consumer')
      expect((await orders.requestRefresh({defer:false})).refreshStatus).toBe('read')
      await flushPromises()
      file.queryContext={...file.queryContext,pageId:'fixture-preview-tool',fileName:'script.js'}
      const result=await file.requestRefresh({defer:false})
      expect(result.refreshStatus,result.message).toBe('read')
      expect(file.rows[0]).toMatchObject({pageId:'fixture-preview-tool',fileName:'script.js',text:'const previewText = true'})
      expect(fixture.net.mock.calls.map(([request])=>request.url)).toEqual(['/api/DataOperation/GetData','/api/File/content/text'])
      expect(fixture.runtime()).toBe(runtime)
    }finally{fixture.dispose()}
  })

  it('does not let an already loaded PDF projection query under a successor login',async()=>{
    const fixture=await mountFormalPreview()
    try {
      const limits=fixture.runtime().resolveView(`${previewCall.additional}@PdfInspectionLimits@default`)
      const before=lowcodeApi.session.get()
      if(!limits||!before)throw new Error('Missing preview or identity')
      expect((await limits.requestRefresh({defer:false})).refreshStatus).toBe('read')
      lowcodeApi.session.save({...before,identity:{...before.identity,userId:'PREVIEW-SUCCESSOR'}})
      const rejected=await limits.requestRefresh({defer:false})
      expect(rejected.refreshStatus).toBe('failed')
      expect(fixture.net).toHaveBeenCalledOnce()
      await fixture.reopen()
      const newView=fixture.runtime().resolveView(`${previewCall.additional}@PdfInspectionLimits@default`)
      if(!newView)throw new Error('Missing successor projection')
      expect((await newView.requestRefresh({defer:false})).refreshStatus).toBe('read')
      expect(fixture.net).toHaveBeenCalledTimes(2)
    }finally{fixture.dispose()}
  })

  it('主场景与附加场景均可查询，预览实例拒绝视图和整组提交',async()=>{
    const fixture=await mountFormalPreview()
    try {
      for(const id of [previewCall.main,previewCall.additional]){
        const view=fixture.view(id)
        if(!view?.dataSet)throw Error('缺少预览场景视图')
        expect((await view.requestRefresh({defer:false})).refreshStatus).toBe('read')
        await expect(view.dataSet.saveView(view)).rejects.toThrow('DATASET_PREVIEW')
        await expect(view.dataSet.saveChanges()).rejects.toThrow('DATASET_PREVIEW')
      }
      expect(fixture.net.mock.calls.map(([request])=>request.url)).toEqual(['/api/DataOperation/GetData','/api/DataOperation/GetData'])
    }finally{fixture.dispose()}
  })
  it.each(['vue:/cascade-demo','cfg:another-page','cfg:cascade-demo?unexpected=1'])(
    '预览目标 %s 与当前配置页面不符时不读取旧工具',async target=>{
      const {state}=await createPreviewState(undefined,target)
      const wrapper=mount(DevPreviewTab,{
        props:{state,refreshToken:0},
        global:{stubs:{DisplayAlert:true,ElButton:ButtonStub,ElEmpty:true,ElIcon:true,ElSwitch:SwitchStub,Loading:true,DisplayIcon:true,SparkPageRenderer:RendererStub}},
      })
      try{
        for(const refreshToken of [0,1]){
          if(refreshToken)await wrapper.setProps({refreshToken})
          await flushPromises()
          expect(wrapper.findComponent(RendererStub).exists()).toBe(false)
          expect(wrapper.html()).toContain('配置工具调用目标与页面身份不符')
          expect(state.loadPageToolFileDataView).not.toHaveBeenCalled()
        }
      }finally{wrapper.unmount()}
    },
  )

  it.each(['rule.json', 'script.js', 'style.css'] as const)('预览刷新时 %s 正文不可读，不再挂载旧页面', async fileName => {
    const {state} = await createPreviewState()
    const file = await state.loadPageToolFileDataView({pageId: 'cascade-demo', fileName})
    const access = file.fieldAccess.bind(file)
    const wrapper = mount(DevPreviewTab, {
      props: {state, refreshToken: 0},
      global: {stubs: {DisplayAlert: true, ElButton: ButtonStub, ElEmpty: true, ElIcon: true, ElSwitch: SwitchStub,
        Loading: true, DisplayIcon: true, SparkPageRenderer: RendererStub}},
    })
    try {
      await flushPromises()
      expect(wrapper.findComponent(RendererStub).exists()).toBe(true)
      for (const read of ['masked', 'invisible'] as const) {
        vi.spyOn(file, 'fieldAccess').mockImplementation((row, field) =>
          field === 'text' ? {...access(row, field), read} : access(row, field))
        await wrapper.setProps({refreshToken: read === 'masked' ? 1 : 2})
        await flushPromises()
        expect(wrapper.findComponent(RendererStub).exists()).toBe(false)
        expect(wrapper.html()).toContain('PAGE_PREVIEW_FILE_ACCESS')
      }
    } finally {wrapper.unmount()}
  })

  it.each(['正文变化', '原视图被替换', '回执待核验'] as const)('读取主场景期间脚本%s，不用旧稿打开预览', async change => {
    const {state, rows} = await createPreviewState(previewCall)
    const file = await state.loadPageToolFileDataView({pageId: 'cascade-demo', fileName: 'script.js'})
    const source = makePreviewDefinitions(previewCall.main)
    const original = vi.mocked(state.pageToolFileDataViewState).getMockImplementation()!
    const read = vi.spyOn(state.editor, 'loadScenarioDefinitions').mockImplementation(async () => {
      if (change === '正文变化') rows.get('script.js')!['text'] = '// revised'
      if (change === '回执待核验') vi.spyOn(file, 'hasUnconfirmedSave', 'get').mockReturnValue(true)
      if (change === '原视图被替换') {
        vi.mocked(state.pageToolFileDataViewState).mockImplementation((pageId, name) => {
          const current = original(pageId, name)
          return name === 'script.js' ? {...current, view: original(pageId, 'style.css').view} : current
        })
      }
      return source.definitions
    })
    const wrapper = mount(DevPreviewTab, {
      props: {state, refreshToken: 0},
      global: {stubs: {DisplayAlert: true, ElButton: ButtonStub, ElEmpty: true, ElIcon: true, ElSwitch: SwitchStub,
        Loading: true, DisplayIcon: true, SparkPageRenderer: RendererStub}},
    })
    try {
      await flushPromises()
      expect(read).toHaveBeenCalledExactlyOnceWith({scenarioId: previewCall.main})
      expect(wrapper.findComponent(RendererStub).exists()).toBe(false)
      expect(wrapper.html()).toContain(change === '回执待核验' ? 'PAGE_PREVIEW_FILE_UNKNOWN' : 'PAGE_PREVIEW_FILE_STALE')
    } finally {wrapper.unmount(); source.dispose()}
  })

  it('读取主场景定义期间脚本失去读取许可，停止附加场景和页面装配', async () => {
    const {state} = await createPreviewState(previewCall)
    const file = await state.loadPageToolFileDataView({pageId: 'cascade-demo', fileName: 'script.js'})
    const access = file.fieldAccess.bind(file)
    const source = makePreviewDefinitions(previewCall.main)
    const read = vi.spyOn(state.editor, 'loadScenarioDefinitions').mockImplementation(async () => {
      vi.spyOn(file, 'fieldAccess').mockImplementation((row, field) =>
        field === 'text' ? {...access(row, field), read: 'invisible'} : access(row, field))
      return source.definitions
    })
    const wrapper = mount(DevPreviewTab, {
      props: {state, refreshToken: 0},
      global: {stubs: {DisplayAlert: true, ElButton: ButtonStub, ElEmpty: true, ElIcon: true, ElSwitch: SwitchStub,
        Loading: true, DisplayIcon: true, SparkPageRenderer: RendererStub}},
    })
    try {
      await flushPromises()
      expect(read).toHaveBeenCalledExactlyOnceWith({scenarioId: previewCall.main})
      expect(wrapper.findComponent(RendererStub).exists()).toBe(false)
      expect(wrapper.html()).toContain('PAGE_PREVIEW_FILE_ACCESS')
    } finally {wrapper.unmount(); source.dispose()}
  })

  it.each(['NavigationUrl', 'conid'] as const)('刷新发现节点 %s 不再可读时释放旧预览，恢复后独立重开', async field => {
    const fixture = await mountFormalPreview()
    try {
      const previous = fixture.runtime()
      const owner = fixture.state.blueprintWorkspaceDataView.value!
      const canRead = owner.canRead.bind(owner)
      const access = vi.spyOn(owner, 'canRead').mockImplementation(key => key !== field && canRead(key))
      await fixture.reopen()
      expect(previous.destroyed).toBe(true)
      expect(fixture.wrapper.findComponent(RendererStub).exists()).toBe(false)
      expect(fixture.net).not.toHaveBeenCalled()
      access.mockRestore()
      await fixture.wrapper.setProps({refreshToken: 2})
      await flushPromises()
      expect(fixture.runtime()).not.toBe(previous)
    } finally {fixture.dispose()}
  })
})
