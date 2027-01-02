import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import ElementPlus from 'element-plus'
import {Spark, SparkPageRenderer, registerAllRenderers} from '@spark-appworks/spark-component'
import {createMemoryHistory,createRouter} from 'vue-router'
import VXETable from 'vxe-table'
import {DataSet, type DataView, type QueryParams, type DataViewFilterTree, type DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime,PageTool} from '@spark-appworks/spark-project-model'
import {captureContentAuthoringSession,ContentAuthoringHost, type ContentAuthoringTarget} from '@/views/features/application/smart-bid/authoring/model/content-authoring-host'
import ContentDraftWorkspace from '@/views/features/application/smart-bid/authoring/ui/content-draft-workspace.vue'
import {createPublishedContentAuthoringHost,type ContentAuthoringScriptSession} from '@/views/features/application/smart-bid/authoring/ui/entry/content-authoring-script-host'
import {preparePublishedContentAuthoringCall} from '@/views/features/application/smart-bid/authoring/ui/entry/content-authoring-target'
import {preparePublishedSmartBidPageCall} from '@/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import rule from '@/views/features/application/smart-bid/authoring/page11/rule.json?raw'
import script from '@/views/features/application/smart-bid/authoring/page11/script.js?raw'
import style from '@/views/features/application/smart-bid/authoring/page11/style.css?raw'
import {PageRuntimePool} from '../../../../../../packages/spark-app/src/router/page-runtime-pool'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

function isAuthoringSession(value:unknown):value is ContentAuthoringScriptSession{
 return value!==null&&typeof value==='object'&&'assertCurrent' in value&&
  typeof value['assertCurrent']==='function'&&'readOriginalSave' in value&&
  typeof value['readOriginalSave']==='function'
}

const auth = vi.hoisted(() => ({token:'session-1', userId:'U', appId:'APP',enterpriseId:'A',memberEnterprise:'',missing:false}))
const load = vi.hoisted(() => vi.fn())
vi.mock('@/platform-adapters/lowcode-http', () => ({lowcodeApi:{
 session:{get:()=>auth.userId ? {identity:{userId:auth.userId,enterpriseId:auth.memberEnterprise||null},enterprise:{id:auth.missing?null:auth.enterpriseId}} : null},
 readRequestScope:()=>({token:auth.token,headers:{'X-AppId':auth.appId}}),
}}))
vi.mock('@/platform-adapters/data-space/runtime', () => ({loadLowcodeRuntimeScenario:load}))

const target = {applicationId:'APP',pageId:'PAGE',scenarioId:'SPACE',projectId:'P',draftId:'D'}
const param = (name:string) => ({Type:'GetInputParam',ParamName:name})
const projectScope:DataViewFilterTree = {field:'projectId',operator:'eq',value:param('projectId')}
const draftScope:DataViewFilterTree = {logic:'and',filters:[projectScope,{field:'userId',operator:'eq',value:param('currentUserId')}]}
const originalStubs={...config.global.stubs}
let wrapper:VueWrapper|undefined
beforeEach(()=>{auth.memberEnterprise='';auth.missing=false;auth.enterpriseId='A';auth.token='session-1';auth.userId='U';auth.appId='APP';load.mockReset()})
afterEach(()=>{wrapper?.unmount();wrapper=undefined;config.global.stubs=originalStubs})
function fixture(scoped=true,hiddenProject:boolean|(()=>boolean)=false,draftKey='draftId',scenarioId='SPACE',projectCount=1,
 readDraftAuthor?:(actor:unknown)=>unknown,receipt?:Readonly<Record<string,string|null>>) {
 const ds=DataSet.fromJson({scenarioId,tables:{
  ContentProject:{modelBinding:{modelId:'PM',modelName:'ContentProject'},columns:[{name:'projectId',type:'string',isPrimaryKey:true}],
   views:{default:{},selectedProject:{...(scoped?{scopeFilter:projectScope}:{}),commitMode:'staged'}}},
  WorkingDraft:{modelBinding:{modelId:'DM',modelName:'WorkingDraft'},columns:[
   {name:draftKey,type:'string',isPrimaryKey:true},{name:'projectId',type:'string'},{name:'userId',type:'string'},{name:'draft',type:'object'},{name:'draftVersion',type:'string'}],
   views:{default:{},personalDraft:{...(scoped?{scopeFilter:draftScope}:{}),commitMode:'staged'}}},
  ContentAdoption:{modelBinding:{modelId:'AM',modelName:'ContentAdoption'},
   columns:['id','projectId','candidateRevisionId','requestKey','requestDigest','previewRef','mergeRevisionId','commitCheckRef']
    .map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
   views:{default:{},selectedAdoption:{commitMode:'staged',scopeFilter:{logic:'and',
    filters:['projectId','candidateRevisionId','requestKey'].map(field=>({field,operator:'eq',value:param(field)}))}}}},
  ...(receipt?{SaveReceipt:{modelBinding:{modelId:'RM',modelName:'SaveReceipt'},
   columns:Object.keys(receipt).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
   views:{default:{},originalSave:{commitMode:'staged' as const,queryConfig:{autoQuery:false},scopeFilter:{logic:'and' as const,
    filters:['projectId','draftId','authorId','requestKey','requestDigest'].map(field=>({field,operator:'eq' as const,value:param(field)}))}}}}}:{}),
 }})
 const draftResult:{emptyCount?:number;version?:string;hide?:string;fail?:boolean}={}
 const queries=vi.fn(async(view:DataView,params:QueryParams)=>{
  const model=view.dataTable!.modelBinding!.modelName
  const query=new DataSpaceQueryTable({scenarioId,metaName:model})
  const personal=model==='WorkingDraft'
  if(personal&&draftResult.fail)throw Error('DRAFT_QUERY_DENIED')
  const rows=personal&&draftResult.emptyCount!==undefined?[]:model==='SaveReceipt'&&receipt?[receipt]:model==='ContentProject'?[{projectId:params.context!['projectId']}]:
   model==='ContentAdoption'?[{id:'A',projectId:params.context!['projectId'],candidateRevisionId:'C',requestKey:'K',
    requestDigest:'DIGEST',previewRef:'PV',mergeRevisionId:'R',commitCheckRef:null}]:[
   {[draftKey]:'D',...(draftResult.version?{draftVersion:draftResult.version}:{}),projectId:params.context!['projectId'],userId:readDraftAuthor?readDraftAuthor(params.context!['currentUserId']):
    params.context!['currentUserId'],draft:{nodes:[],responseChanges:[]}}]
  return new DataSpaceQueryContext({identity:query.identity,scope:'original',readScope:()=> 'original',snapshot:query.applyResult({Result:{
   primaryKeyField:model==='ContentProject'?'projectId':model==='ContentAdoption'||model==='SaveReceipt'?'id':draftKey,data:{Count:model==='ContentProject'?projectCount:personal?draftResult.emptyCount??rows.length:rows.length,Items:rows.map(row=>({...row,
    lingma_sys_params:{r:[],e:['draft'],h:model==='ContentProject'&&(typeof hiddenProject==='function'?hiddenProject():hiddenProject)?['projectId']:personal&&draftResult.hide?[draftResult.hide]:[],m:[],d:false}}))}}})})
 })
 const save=vi.fn(async()=>{throw Error('UNEXPECTED_REMOTE_WRITE')})
 for(const table of Object.values(ds.tables))for(const view of Object.values(table.views))view.bindQueryExecutor({executeQuery:queries,save})
 load.mockResolvedValueOnce(ds)
 return {ds,queries,save,draftResult}
}
it('loads the original views with fixed project and trusted session-author inputs',async()=>{
 const f=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 expect(binding.runtime.getDataSet('SPACE')).toBe(f.ds)
 expect(binding.dataViewKey).toBe('SPACE@WorkingDraft@personalDraft')
 expect(binding.actorUserId).toBe('U')
 expect(f.queries).toHaveBeenCalledTimes(2)
 for(const [,params] of f.queries.mock.calls)expect(params.context).toMatchObject({projectId:'P',currentUserId:'U'})
 const filters=f.queries.mock.calls.map(([,params])=>JSON.stringify(params.filter))
 expect(filters.join(' ')).toContain('projectId')
 expect(filters.join(' ')).toContain('userId')
 const draftFilter=f.queries.mock.calls.find(([view])=>view.dataTable?.modelBinding?.modelName==='WorkingDraft')?.[1].filter
 expect(draftFilter).toMatchObject({logic:'and',filters:expect.arrayContaining([
  {field:'draftId',operator:'eq',value:'D'},
 ])})
 binding.assertCurrent();host.close()
})
it('rejects leftover project filters when opening the original authoring views',async()=>{
 const f=fixture(),host=new ContentAuthoringHost()
 f.ds.getView('ContentProject','selectedProject')!.filterExpression={field:'projectId',operator:'eq',value:'OTHER'}
 try{
  await expect(host.open(target)).rejects.toThrow('CONTENT_AUTHORING_SCOPE_REQUIRED')
  expect(host.binding).toBeUndefined()
  expect(f.queries).not.toHaveBeenCalled()
  expect(f.save).not.toHaveBeenCalled()
 }finally{host.close()}
})
it('revokes the authoring binding when a leftover project filter appears after open',async()=>{
 const f=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 try{
  f.ds.getView('ContentProject','selectedProject')!.filterExpression={field:'projectId',operator:'eq',value:'OTHER'}
  expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{host.close()}
})
it('rejects a partial project result even when the only loaded row matches the requested project',async()=>{
 const f=fixture(true,false,'draftId','SPACE',2),host=new ContentAuthoringHost()
 try{
  await expect(host.open(target)).rejects.toThrow('CONTENT_AUTHORING_TARGET_UNAVAILABLE')
  expect(host.binding).toBeUndefined()
  expect(f.save).not.toHaveBeenCalled()
 }finally{host.close()}
})
it('reads adoption with its original project binding and revokes evidence on session change',async()=>{
 const f=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 const request={candidateRevisionId:'C',requestKey:'K',requestDigest:'DIGEST',previewRef:'PV'}
 try{
  const result=await binding.readOriginalAdoption(request)
  expect(result).toMatchObject({recordFound:true,adoptionRef:'A',mergeRevisionId:'R',commitCheckRef:null,requiresOriginalResultEvidence:true})
  expect(f.queries.mock.calls.at(-1)?.[1].context).toMatchObject({projectId:'P',candidateRevisionId:'C',requestKey:'K'})
  auth.token='session-2'
  expect(()=>result.assertCurrent()).toThrow()
  await expect(binding.readOriginalAdoption(request)).rejects.toThrow()
  expect(f.queries).toHaveBeenCalledTimes(3)
  expect(f.save).not.toHaveBeenCalled()
 }finally{host.close()}
})
it('binds the supplied runtime without taking ownership of it',async()=>{
 const {ds}=fixture()
 const runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:captureContentAuthoringSession(target).scenarioInputs,loadScenario:async()=>ds})
 await runtime.load()
 const host=new ContentAuthoringHost(runtime)
 try{
  const binding=await host.open(target)
  expect(binding.runtime).toBe(runtime)
  expect(load).not.toHaveBeenCalled()
  host.close()
  expect(runtime.isLoaded).toBe(true)
  expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
 }finally{runtime.dispose()}
})
it.each(['project','draft'])('refuses to open the editor with a replacement project read while the %s query is pending',async waitingFor=>{
 const f=fixture(),runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:captureContentAuthoringSession(target).scenarioInputs,loadScenario:async()=>f.ds})
 await runtime.load()
 const host=new ContentAuthoringHost(runtime),execute=f.queries.getMockImplementation()!
 const project=f.ds.getView('ContentProject','selectedProject')!
 const waitingView=waitingFor==='project'?project:f.ds.getView('WorkingDraft','personalDraft')!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 let firstRead=true
 f.queries.mockImplementation(async(view,params)=>{
  if(view===waitingView&&firstRead){firstRead=false;await pending}
  return execute(view,params)
 })
 try{
  const opening=host.open(target).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(firstRead).toBe(false))
  if(waitingFor==='draft'){
   await vi.waitFor(()=>expect(project.rows[0]?.['projectId']).toBe('P'))
   await flushPromises()
  }
  await project.refresh()
  release()
  expect(await opening).toEqual(expect.objectContaining({message:expect.stringContaining(waitingFor==='project'?
   'CONTENT_AUTHORING_STALE':'DATA_VIEW_READ_RESULT')}))
  expect(host.binding).toBeUndefined()
  const fresh=await host.open(target)
  expect(fresh.draftId).toBe('D')
  fresh.assertCurrent()
  expect(f.save).not.toHaveBeenCalled()
 }finally{release();host.close();runtime.dispose()}
})
it('connects the published script to the original runtime only once per load',async()=>{
 const {ds,queries}=fixture(true,false,'id')
 const session=captureContentAuthoringSession(target)
 expect(Object.isFrozen(session.scenarioInputs)).toBe(true)
 expect(Object.isFrozen(session.scenarioInputs[target.scenarioId])).toBe(true)
 const runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:session.scenarioInputs,loadScenario:async()=>ds})
 try{
  const host=createPublishedContentAuthoringHost(runtime,target,{assertSession:session.assertCurrent})
  expect(host.runtime).toBe(runtime)
  await runtime.load()
  const controller=new AbortController()
  await expect(host.invoke('content.authoring.connect',undefined,AbortSignal.abort())).rejects.toThrow('CONTENT_PAGE_RENDER_STALE')
  expect(queries).not.toHaveBeenCalled()
  const connect=()=>host.invoke('content.authoring.connect',undefined,controller.signal)
  const [first,second]=await Promise.all([connect(),connect()])
  if(!isAuthoringSession(first)||!isAuthoringSession(second))throw Error('TEST_AUTHORING_SESSION_REQUIRED')
  first.assertCurrent();second.assertCurrent()
  expect(queries).toHaveBeenCalledTimes(2)
  const originalSave={requestKey:'REQ',requestDigest:'a'.repeat(64),contentDigest:'b'.repeat(64),expectedDraftVersion:'V1'}
  await expect(first.readOriginalSave(originalSave)).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_VIEW_REQUIRED')
  const draft=runtime.resolveView('SPACE@WorkingDraft@personalDraft')!
  const pendingSave=vi.spyOn(draft,'hasUnconfirmedSave','get').mockReturnValue(true)
  try{
   expect(()=>first.assertCurrent()).toThrow('CONTENT_COMMAND_MUTATING')
   const recovery=await connect()
   if(!isAuthoringSession(recovery))throw Error('TEST_AUTHORING_SESSION_REQUIRED')
   await expect(recovery.readOriginalSave(originalSave)).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_VIEW_REQUIRED')
  }finally{pendingSave.mockRestore()}
  expect(queries).toHaveBeenCalledTimes(2)
  controller.abort()
  expect(()=>first.assertCurrent()).toThrow('CONTENT_PAGE_RENDER_STALE')
  await expect(first.readOriginalSave(originalSave)).rejects.toThrow('CONTENT_PAGE_RENDER_STALE')
 }finally{runtime.dispose()}
})
it('拒绝把编制命令的多值标识合并成单值，原回执与请求不符时不得确认',async()=>{
 const input={requestKey:'Q',requestDigest:'a'.repeat(64),contentDigest:'b'.repeat(64),expectedDraftVersion:'V1,V2'}
 const receipt={...input,id:'RC',projectId:'P',draftId:'D',authorId:'U',state:'NOT_SAVED',terminalRef:'STOP'}
 const {ds,queries,save}=fixture(true,false,'draftId','SPACE',1,undefined,receipt)
 const session=captureContentAuthoringSession(target)
 const runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:session.scenarioInputs,loadScenario:async()=>ds})
 try{
  await runtime.load()
  const host=createPublishedContentAuthoringHost(runtime,target,{
   assertSession:session.assertCurrent,receiptDataViewKey:'SPACE@SaveReceipt@originalSave',
  })
  const signal=new AbortController().signal
  const read=(params:unknown)=>host.invoke('content.authoring.readOriginalSave',params,signal)
  await host.invoke('content.authoring.connect',undefined,signal)
  for(const invalid of [{expectedDraftVersion:['V1','V2']},{expectedDraftVersion:undefined},{expectedDraftVersion:''},
   {requestKey:['Q']},{requestDigest:[input.requestDigest]},{contentDigest:[input.contentDigest]}]){
   await expect.soft(read({...input,...invalid})).rejects.toThrow('CONTENT_PAGE_COMMAND_INPUT_REQUIRED')
  }
  await expect.soft(host.invoke('content.authoring.prepareCandidate',{requestKey:'Q',firstBatchId:['B','C']},signal))
   .rejects.toThrow('CONTENT_PAGE_COMMAND_INPUT_REQUIRED')
  expect(queries).toHaveBeenCalledTimes(2)
  await expect(read({...input,expectedDraftVersion:null})).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_SCOPE')
  await expect(read(input)).resolves.toMatchObject({state:'NOT_SAVED',terminalRef:'STOP'})
  expect(save).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})

it.each(['missing-request','invalid-digest','partial','failed','hidden-author-draft','hidden-project','filtered',
 'row-appeared','switch-user','switch-enterprise','release','original-only'])('无草稿回查只接受同一次完整读取 %s',async phase=>{
 const applicationId='D8490EC99436A8B9AFDE205BE3153802',scenarioId='D3BBA1F0780056C837AC35E9825CAD5A'
 const pageId='smart-bid-authoring-page11',nodeId='authoring'
 auth.appId=applicationId
 const request={requestKey:'Q',requestDigest:'a'.repeat(64),contentDigest:'b'.repeat(64),expectedDraftVersion:null}
 const receipt={...request,id:'RC',projectId:'P',draftId:'D',authorId:'U',state:'NOT_SAVED',terminalRef:'STOP'}
 const f=fixture(true,phase==='hidden-project','draftId',scenarioId,1,undefined,receipt)
 const draft=f.ds.getView('WorkingDraft','personalDraft')!
 if(phase==='hidden-author-draft')f.draftResult.hide='draft'
 else f.draftResult.emptyCount=phase==='partial'?1:0
 if(phase==='failed')f.draftResult.fail=true
 if(phase==='filtered')draft.filterExpression={field:'draftVersion',operator:'eq',value:'OTHER'}
 const call=preparePublishedContentAuthoringCall({path:`/apps/${applicationId}/__page/${nodeId}`,
  meta:{type:'config-page',nodeId,pageId,blueprintScenarioId:scenarioId,tool:{pageId,projectId:applicationId}},
  query:{scenarioId,projectId:'P',draftId:'D',saveRequestKey:'Q',saveContentDigest:request.contentDigest,
   ...(phase==='missing-request'?{}:{saveRequestDigest:phase==='invalid-digest'?'bad':request.requestDigest})}})
 if(!call)throw Error('TEST_PUBLISHED_AUTHORING_CALL_REQUIRED')
 const runtime=new PageRuntime({pageId,scenarioIds:[scenarioId],scenarioInputs:call.scenarioInputs,loadScenario:async()=>f.ds})
 try{
  await runtime.load()
  const host=call.createHost(runtime),signal=new AbortController().signal
  const connect=host.invoke('content.authoring.connect',undefined,signal)
  if(['row-appeared','switch-user','switch-enterprise','release','original-only'].includes(phase)){
   await expect(connect).resolves.toBeUndefined()
   expect(host.supportsCommand('content.authoring.readOriginalSave')).toBe(true)
   expect(host.supportsCommand('content.authoring.previewCandidate')).toBe(false)
   await expect(host.invoke('content.authoring.readObligations',{},signal)).rejects.toThrow('CONTENT_PAGE_COMMAND_UNKNOWN')
   const read=(input:unknown)=>host.invoke('content.authoring.readOriginalSave',input,signal)
   for(const change of [{requestKey:'OTHER'},{requestDigest:'c'.repeat(64)},{contentDigest:'c'.repeat(64)},{expectedDraftVersion:'V1'}])
    await expect(read({...request,...change})).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_SCOPE')
   expect(f.queries).toHaveBeenCalledTimes(2)
   const result=await read(request)
   expect(result).toMatchObject({state:'NOT_SAVED',terminalRef:'STOP'})
   if(!result||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
    throw Error('TEST_RECEIPT_CHECK_REQUIRED')
   result.assertCurrent()
   if(phase==='original-only')return
   if(phase==='row-appeared'){
    delete f.draftResult.emptyCount
    await draft.refresh()
   }
   if(phase==='switch-user')auth.userId='OTHER'
   if(phase==='switch-enterprise')auth.enterpriseId='B'
   if(phase==='release')runtime.dispose()
   expect(result.assertCurrent).toThrow()
   await expect(read(request)).rejects.toThrow()
   expect(f.queries.mock.calls.filter(([view])=>view.viewId==='originalSave')).toHaveLength(1)
  }else{
   await expect(connect).rejects.toThrow(phase==='failed'?'DRAFT_QUERY_DENIED':'CONTENT_AUTHORING_TARGET_UNAVAILABLE')
   expect(f.queries.mock.calls.some(([view])=>view.viewId==='originalSave')).toBe(false)
  }
 }finally{
  expect(f.save).not.toHaveBeenCalled()
  if(!runtime.destroyed)runtime.dispose()
 }
})

it('同时展示原保存和当前稿对照时，新增本地编辑使合并结果失效，独立原回执仍能核对',async()=>{
 const contentDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue({nodes:[],responseChanges:[]}))
 const input={requestKey:'Q',requestDigest:'a'.repeat(64),contentDigest,expectedDraftVersion:null}
 const receipt={...input,id:'RC',projectId:'P',draftId:'D',authorId:'U',state:'SAVED',draftVersion:'V2',receiptRef:'RC'}
 const f=fixture(true,false,'draftId','SPACE',1,undefined,receipt)
 f.draftResult.version='V2'
 const session=captureContentAuthoringSession(target)
 const runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:session.scenarioInputs,loadScenario:async()=>f.ds})
 try{
  await runtime.load()
  const host=createPublishedContentAuthoringHost(runtime,target,{
   assertSession:session.assertCurrent,receiptDataViewKey:'SPACE@SaveReceipt@originalSave',
  })
  const signal=new AbortController().signal
  const editor=await host.invoke('content.authoring.connect',undefined,signal)
  if(!isAuthoringSession(editor))throw Error('TEST_AUTHORING_SESSION_REQUIRED')
  const read=()=>host.invoke('content.authoring.readOriginalSave',input,signal)
  const combined=await read()
  expect(combined).toMatchObject({state:'SAVED',comparison:{localChanges:false,currentState:'MATCHED'}})
  if(!combined||typeof combined!=='object'||!('assertCurrent' in combined)||typeof combined.assertCurrent!=='function')
   throw Error('TEST_RECEIPT_CHECK_REQUIRED')
  combined.assertCurrent()
  const draft=f.ds.getView('WorkingDraft','personalDraft')!
  draft.updateEditingValue('D','draft',{nodes:[],responseChanges:[{note:'local'}]})
  expect(combined.assertCurrent).toThrow('CONTENT_DRAFT_SAVE_COMPARISON_UNAVAILABLE')
  await expect(read()).resolves.toMatchObject({state:'SAVED',comparison:{localChanges:true,currentState:'MATCHED'}})
  const original=await editor.readOriginalSave(input)
  draft.discardEditingRows()
  expect(original.assertCurrent).not.toThrow()
  expect(original.comparison?.assertCurrent).toThrow('CONTENT_DRAFT_SAVE_COMPARISON_UNAVAILABLE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})

async function acknowledgeOriginalReceipt(click:()=>Promise<unknown>,state:string){
 const boxes=()=>Array.from(document.querySelectorAll<HTMLElement>('.el-message-box'))
 const previous=new Set(boxes())
 await click()
 await vi.waitFor(()=>{
  const box=boxes().find(item=>!previous.has(item)&&item.textContent?.includes('原保存结果'))
  const confirm=box?.querySelector<HTMLButtonElement>('.el-message-box__btns button')
  if(!confirm)throw Error('未显示原保存结果')
  expect(box?.textContent).toContain(`"state":"${state}"`)
  if(state==='SAVED')expect(box?.textContent).toContain('"receiptRef":"RC"')
  if(state==='NOT_SAVED')expect(box?.textContent).toContain('"terminalRef":"STOP"')
  expect(box?.textContent).not.toContain('"comparison":')
  confirm.click()
 })
 await flushPromises()
}

it.each([
 {mode:'edit',expectedDraftVersion:'V1',state:'SAVED'},{mode:'pending',expectedDraftVersion:'V1',state:'UNKNOWN'},
 {mode:'edit',expectedDraftVersion:null,state:'SAVED'},{mode:'pending',expectedDraftVersion:null,state:'UNKNOWN'},
 {mode:'empty',expectedDraftVersion:null,state:'NOT_SAVED'},{mode:'empty',expectedDraftVersion:null,state:'UNKNOWN'},
 {mode:'empty',expectedDraftVersion:'V1',state:'SAVED'},
])('loads page 11 receipt ($mode, prior version $expectedDraftVersion, $state)',async({mode,expectedDraftVersion,state})=>{
 const savePending=mode==='pending'
 registerAllRenderers()
 const stubs={...originalStubs}
 for(const key of ['SparkComponentRenderer','spark-component-renderer','el-table','el-table-column'])delete stubs[key]
 config.global.stubs=stubs
 const applicationId='D8490EC99436A8B9AFDE205BE3153802',scenarioId='D3BBA1F0780056C837AC35E9825CAD5A'
 auth.appId=applicationId
 const requestDigest='a'.repeat(64),contentDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue({nodes:[],responseChanges:[]}))
 const receipt={id:'RECEIPT',projectId:'P',draftId:'D',authorId:'U',requestKey:'Q',requestDigest,contentDigest,
  expectedDraftVersion,state,draftVersion:'V2',receiptRef:'RC',terminalRef:'STOP'}
 const {ds,queries,save,draftResult}=fixture(true,false,'id',scenarioId,1,undefined,receipt)
 if(mode==='empty')draftResult.emptyCount=0
 const receiptDataViewKey: DataViewKey=`${scenarioId}@SaveReceipt@originalSave`
 const entry={nodeId:'fixture-navigation',pageId:'fixture-tool',receiptDataViewKey}
 const tool={pageId:entry.pageId,projectId:applicationId}
 const path=`/apps/${applicationId}/__page/${entry.nodeId}`
 const call=preparePublishedContentAuthoringCall({path,
  meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,blueprintScenarioId:scenarioId,tool},
  query:{scenarioId,projectId:'P',draftId:'D'}},entry)
 if(!call)throw Error('TEST_PUBLISHED_AUTHORING_CALL_REQUIRED')
 const wrongRuntime=new PageRuntime({pageId:'OTHER',scenarioIds:[scenarioId],loadScenario:async()=>ds})
 try{expect(()=>call.createHost(wrongRuntime)).toThrow('CONTENT_AUTHORING_PUBLICATION_RUNTIME_CONFLICT')}
 finally{wrongRuntime.dispose()}
 const wrongAuthor=new PageRuntime({pageId:entry.pageId,scenarioIds:[scenarioId],loadScenario:async()=>ds,
  scenarioInputs:{[scenarioId]:{projectId:'P',currentUserId:'OTHER'}}})
 try{expect(()=>call.createHost(wrongAuthor)).toThrow('CONTENT_AUTHORING_PUBLICATION_RUNTIME_CONFLICT')}
 finally{wrongAuthor.dispose()}
 const router=createRouter({history:createMemoryHistory(),routes:[{path,component:SparkPageRenderer,
  meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,blueprintScenarioId:scenarioId,tool}}]})
 const readPageFiles=vi.fn(async(commands:ReadonlyArray<{fileName:string}>)=>
  commands.map(({fileName})=>fileName==='rule.json'?rule:fileName==='script.js'?script:style))
 const pool=new PageRuntimePool({pageComponent:SparkPageRenderer,readPageFile:undefined,readPageFiles,
  preparePageCall:route=>preparePublishedContentAuthoringCall(route,entry),
  loadScenario:async(input)=>{
   expect(input).toMatchObject({projectId:applicationId,scenarioId,source:expect.any(Object)})
   return ds
  },
  readNavTree:()=>({title:'Fixture',childPlacement:'header',items:[{
   id:entry.nodeId,title:'Fixture tool',itemKind:'page',tool,blueprintScenarioId:scenarioId,
  }]}),
  refreshRoutes:async()=>{},
 })
 try{
  await router.push({path,query:{scenarioId,projectId:'P',draftId:'D',saveRequestKey:'Q',saveRequestDigest:requestDigest,
   saveContentDigest:contentDigest,...(expectedDraftVersion===null?{}:{saveExpectedDraftVersion:expectedDraftVersion})}})
  const route=router.currentRoute.value, runtime=pool.getPageRuntime(route), component=pool.getPageRuntimeView(route)
  if(!runtime||!component)throw Error('Missing pooled authoring page')
  const drafts=ds.getView('WorkingDraft','personalDraft')!
  const saveState=vi.spyOn(drafts,'hasUnconfirmedSave','get').mockImplementation(()=>savePending&&drafts.rows.length>0)
  wrapper=mount(component,{global:{plugins:[router,ElementPlus,VXETable,Spark.createPlugin()]}})
  try{
   await vi.waitFor(()=>expect(wrapper?.text()).toContain('重查原保存结果'),{timeout:4000})
   const refresh=wrapper.findAll('button').find(item=>item.text()==='重查原保存结果')
   if(!refresh)throw Error('TEST_REFRESH_RECEIPT_BUTTON_REQUIRED')
   if(mode==='empty'){
    expect(wrapper.text()).not.toContain('取消本次草稿编辑')
    expect(wrapper.text()).not.toContain('当前个人草稿')
    const plan=wrapper.findAll('button').find(item=>item.text()==='查看分册策划依据')
    expect(plan?.attributes('disabled')).toBeDefined()
    expect(refresh.attributes('disabled')).toBeUndefined()
   }
   await acknowledgeOriginalReceipt(()=>refresh.trigger('click'),state)
  }finally{saveState.mockRestore()}
  if(savePending){
   expect(queries).toHaveBeenCalledTimes(3)
   expect(queries.mock.calls.at(-1)?.[1].context).toMatchObject({projectId:'P',draftId:'D',authorId:'U',requestKey:'Q',requestDigest})
   expect(save).not.toHaveBeenCalled()
   return
  }
  expect(wrapper.text()).toContain('标书正文编制')
  if(mode==='edit')expect(wrapper.text()).toContain('取消本次草稿编辑')
  expect(runtime.getDataSet(scenarioId)).toBe(ds)
  expect(pool.getPageRuntime(route)).toBe(runtime)
  expect(readPageFiles).toHaveBeenCalledOnce()
  expect(queries).toHaveBeenCalledTimes(3)
  expect(queries.mock.calls.at(-1)?.[1].context).toMatchObject({projectId:'P',draftId:'D',authorId:'U',requestKey:'Q',requestDigest})
  expect(load).not.toHaveBeenCalled()
  const button=(label:string)=>wrapper?.findAll('button').find(item=>item.text()===label)
  const refreshReceipt=button('重查原保存结果')
  if(!refreshReceipt)throw Error('TEST_REFRESH_RECEIPT_BUTTON_REQUIRED')
  // 发出查询时上次动作尚未消费回执，等同一入口恢复后再独立重查。
  await vi.waitFor(()=>expect(refreshReceipt.attributes('disabled')).toBeUndefined())
  await acknowledgeOriginalReceipt(()=>refreshReceipt.trigger('click'),state)
  expect(queries).toHaveBeenCalledTimes(4)
  expect(queries.mock.calls.at(-1)?.[1].context).toMatchObject({projectId:'P',draftId:'D',authorId:'U',requestKey:'Q',requestDigest})
  expect(save).not.toHaveBeenCalled()
  expect(Boolean(button('取消本次草稿编辑'))).toBe(mode==='edit')
  pool.closePageRuntime(runtime.instanceId)
  expect(runtime.destroyed).toBe(true)
 }finally{
  wrapper?.unmount();wrapper=undefined
  if(!ds.destroyed)ds.getView('WorkingDraft','personalDraft')?.discardEditingRows()
  pool.disposePageRuntimes()
 }
})
it('invalidates the binding when the runtime no longer resolves the original draft view',async()=>{
 fixture()
 const host=new ContentAuthoringHost(),binding=await host.open(target)
 const resolve=binding.runtime.resolveView.bind(binding.runtime)
 const lookup=vi.spyOn(binding.runtime,'resolveView').mockImplementation(key=>
  key===binding.dataViewKey?undefined:resolve(key))
 try{expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')}
 finally{lookup.mockRestore();host.close()}
})
it('materializes the explicit three-file tool in the same authenticated runtime and rejects a mismatched tool identity',async()=>{
 const f=fixture(),host=new ContentAuthoringHost(),tool=new PageTool({pageId:target.pageId})
 tool.hydrateFileText('rule.json',JSON.stringify([{type:'r-form',props:{dataViewKey:'SPACE@WorkingDraft@personalDraft' as DataViewKey}}]))
 tool.hydrateFileText('script.js','function __init__() {}');tool.hydrateFileText('style.css','');tool.markLoaded()
 const binding=await host.open(target,tool)
 expect(binding.runtime.tool).toBe(tool)
 expect(binding.runtime.materialize().rule[0]?.props?.['dataViewKey']).toBe('SPACE@WorkingDraft@personalDraft')
 expect(binding.runtime.getDataSet('SPACE')).toBe(f.ds);expect(f.queries).toHaveBeenCalledTimes(2)
 host.close()
 const wrong=new PageTool({pageId:'OTHER'});wrong.markLoaded()
 await expect(host.open(target,wrong)).rejects.toThrow('CONTENT_AUTHORING_TOOL_IDENTITY_REQUIRED')
})
it('keeps the same tool instance stable and blocks replacing it while editor input is pending',async()=>{
 fixture();const host=new ContentAuthoringHost(),tool=new PageTool({pageId:target.pageId});tool.markLoaded()
 const first=await host.open(target,tool)
 expect(await host.open(target,tool)).toBe(first)
 const replacement=new PageTool({pageId:target.pageId});replacement.markLoaded()
 first.setPending(true)
 await expect(host.open(target,replacement)).rejects.toThrow('CONTENT_AUTHORING_PENDING')
 first.assertCurrent();expect(first.runtime.tool).toBe(tool)
 first.setPending(false);host.close()
 await expect(host.open(target,new PageTool({pageId:target.pageId}))).rejects.toThrow('CONTENT_AUTHORING_TOOL_IDENTITY_REQUIRED')
})
it('rejects missing identity and unscoped definitions before any business query',async()=>{
 const f=fixture(false),host=new ContentAuthoringHost()
 await expect(host.open(target)).rejects.toThrow('CONTENT_AUTHORING_SCOPE_REQUIRED')
 expect(f.queries).not.toHaveBeenCalled()
 auth.userId=''
 await expect(host.open(target)).rejects.toThrow('CONTENT_AUTHORING_IDENTITY_REQUIRED')
 expect(load).toHaveBeenCalledTimes(1)
})
it('connects revision reads to the same host guard and refuses incomplete selections before queries',async()=>{
 const f=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 await expect(binding.readRevisions({candidateRevisionId:'',expectedHead:null})).rejects.toThrow('CONTENT_REVISION_IDENTITY_REQUIRED')
 await expect(binding.readNodeVersion({nodeId:'N',nodeHash:''})).rejects.toThrow('CONTENT_NODE_VERSION_IDENTITY_REQUIRED')
 expect(f.queries).toHaveBeenCalledTimes(2)
 host.close()
 await expect(binding.readRevisions({candidateRevisionId:'C',expectedHead:null})).rejects.toThrow('CONTENT_AUTHORING_STALE')
 await expect(binding.readNodeVersion({nodeId:'N',nodeHash:'a'.repeat(64)})).rejects.toThrow('CONTENT_AUTHORING_STALE')
 expect(f.queries).toHaveBeenCalledTimes(2)
})
it('refuses a project whose identity is hidden even when its raw value matches the selected project',async()=>{
 const f=fixture(true,true),host=new ContentAuthoringHost()
 await expect(host.open(target)).rejects.toThrow('CONTENT_AUTHORING_TARGET_UNAVAILABLE')
 expect(host.binding).toBeUndefined()
 expect(f.save).not.toHaveBeenCalled()
})
it('invalidates the binding when a refreshed project identity is no longer readable',async()=>{
 let hidden=false
 const f=fixture(true,()=>hidden),host=new ContentAuthoringHost(),binding=await host.open(target)
 hidden=true
 await f.ds.getView('ContentProject','selectedProject')!.refresh()
 expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
 expect(f.save).not.toHaveBeenCalled()
 host.close()
})
it('revokes the opened draft binding when the returned author changes under the same draft key',async()=>{
 let draftAuthor='U'
 const f=fixture(true,false,'draftId','SPACE',1,()=>draftAuthor)
 const host=new ContentAuthoringHost(),binding=await host.open(target)
 try{
  draftAuthor='OTHER'
  await f.ds.getView('WorkingDraft','personalDraft')!.refresh()
  expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{host.close()}
})
it('revokes the editing binding after a formal refresh fails',async()=>{
 const f=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 try{
  const view=f.ds.getView('WorkingDraft','personalDraft')!
  f.queries.mockRejectedValueOnce(Error('DRAFT_QUERY_FAILED'))
  await view.refresh()
  expect(view.loadingError).toBeTruthy()
  expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{host.close()}
})
it('rejects OR scope and a route-supplied author cannot replace the authenticated author',async()=>{
 const f=fixture(),view=f.ds.getView('WorkingDraft','personalDraft')!
 view.configure({scopeFilter:{logic:'or',filters:[projectScope,{field:'userId',operator:'eq',value:param('currentUserId')}]}})
 const supplied={...target,actorUserId:'OTHER'}
 await expect(new ContentAuthoringHost().open(supplied)).rejects.toThrow('CONTENT_AUTHORING_SCOPE_REQUIRED')
 expect(f.queries).not.toHaveBeenCalled()
})
it('keeps unsaved input and original row edits when a target switch is refused',async()=>{
 const f=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 binding.setPending(true)
 await expect(host.open({...target,projectId:'OTHER'})).rejects.toThrow('CONTENT_AUTHORING_PENDING')
 expect(binding.runtime.destroyed).toBe(false)
 expect(load).toHaveBeenCalledTimes(1)
 binding.setPending(false)
 const view=f.ds.getView('WorkingDraft','personalDraft')!
 view.updateEditingValue('D','draft',{nodes:[],responseChanges:[{note:'local'}]})
 expect(()=>host.close()).toThrow('CONTENT_AUTHORING_PENDING')
 expect(view.hasEditingChanges('D')).toBe(true)
 view.discardEditingRows(['D'])
 fixture()
 const next=await host.open({...target,projectId:'OTHER'})
 expect(next.runtime).not.toBe(binding.runtime)
 expect(binding.runtime.destroyed).toBe(true)
 expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
 binding.setPending(true)
 expect(host.hasPending).toBe(false)
 host.close()
})
it('invalidates old callbacks on session or query-context changes while retaining local edits',async()=>{
 const f=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 const view=f.ds.getView('WorkingDraft','personalDraft')!
 view.updateEditingValue('D','draft',{nodes:[],responseChanges:[{note:'retained'}]})
 auth.token='session-2'
 expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
 await expect(host.open(target)).rejects.toThrow('CONTENT_AUTHORING_PENDING')
 expect(view.hasEditingChanges('D')).toBe(true)
 auth.token='session-1';view.queryContext={...view.queryContext,projectId:'OTHER'}
 expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
})
it('cannot publish a late loading runtime after a new target becomes current',async()=>{
 const first=fixture(),second=fixture()
 let resolve!: (ds:DataSet)=>void
 load.mockReset().mockImplementationOnce(()=>new Promise<DataSet>(done=>{resolve=done})).mockResolvedValueOnce(second.ds)
 const host=new ContentAuthoringHost(),late=host.open(target)
 const rejected=expect(late).rejects.toThrow()
 const current=await host.open({...target,projectId:'NEXT'})
 resolve(first.ds);await rejected
 expect(host.binding).toBe(current)
 expect(current.runtime.destroyed).toBe(false)
 expect(first.queries).not.toHaveBeenCalled()
 host.close()
})
it('captures target values instead of retaining a caller-owned mutable object',async()=>{
 fixture()
 const host=new ContentAuthoringHost(),mutable={...target},binding=await host.open(mutable)
 mutable.projectId='REPLACED'
 expect(binding.projectId).toBe('P')
 expect(()=>binding.assertCurrent()).not.toThrow()
 host.close()
})
it('refuses immediate draft persistence and detects a weakened scope after load',async()=>{
 const f=fixture(),view=f.ds.getView('WorkingDraft','personalDraft')!
 view.configure({commitMode:'immediate'})
 await expect(new ContentAuthoringHost().open(target)).rejects.toThrow('CONTENT_AUTHORING_SCOPE_REQUIRED')
 expect(f.queries).not.toHaveBeenCalled()
 const next=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 next.ds.getView('WorkingDraft','personalDraft')!.configure({scopeFilter:{field:'projectId',operator:'eq',value:param('projectId')}})
 expect(()=>binding.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')
 host.close()
})
it('takes the author from authentication and rejects an application mismatch before loading',async()=>{
 fixture()
 const host=new ContentAuthoringHost(),supplied={...target,actorUserId:'ROUTE_USER'}
 const binding=await host.open(supplied)
 expect(binding.actorUserId).toBe('U')
 host.close();load.mockClear();auth.appId='OTHER_APP'
 await expect(host.open(target)).rejects.toThrow('CONTENT_AUTHORING_IDENTITY_REQUIRED')
 expect(load).not.toHaveBeenCalled()
})
it('does not let an invalidated input callback clear pending and destroy unsaved input',async()=>{
 fixture()
 const host=new ContentAuthoringHost(),binding=await host.open(target)
 binding.setPending(true);auth.token='replaced'
 binding.setPending(false)
 expect(host.hasPending).toBe(true)
 expect(()=>host.close()).toThrow('CONTENT_AUTHORING_PENDING')
 expect(binding.runtime.destroyed).toBe(false)
})
it('rejects missing required target keys without withdrawing the current clean binding',async()=>{
 fixture()
 const host=new ContentAuthoringHost(),binding=await host.open(target)
 const missing=Object.fromEntries(Object.entries(target).filter(([key])=>key!=='pageId')) as ContentAuthoringTarget
 await expect(host.open(missing)).rejects.toThrow('CONTENT_AUTHORING_IDENTITY_REQUIRED')
 expect(host.binding).toBe(binding)
 binding.assertCurrent();host.close()
})
it('hands its original binding to the standard draft workspace, whose cancel keeps the host safe to close',async()=>{
 registerAllRenderers()
 const f=fixture(),host=new ContentAuthoringHost(),binding=await host.open(target)
 const stubs={...originalStubs}
 for(const key of ['SparkComponentRenderer','spark-component-renderer','el-table','el-table-column'])delete stubs[key]
 config.global.stubs=stubs
 wrapper=mount(ContentDraftWorkspace,{attachTo:document.body,props:{runtime:binding.runtime,dataViewKey:binding.dataViewKey,
  projectId:binding.projectId,draftId:binding.draftId,actorUserId:binding.actorUserId,assertCurrent:binding.assertCurrent,onPending:binding.setPending},
  global:{plugins:[ElementPlus,Spark.createPlugin()]}})
 await flushPromises()
 const view=f.ds.getView('WorkingDraft','personalDraft')!
 view.updateEditingValue('D','draft',{nodes:[],responseChanges:[{note:'local'}]});await flushPromises()
 expect(host.hasPending).toBe(true)
 await expect(f.ds.saveChanges()).rejects.toThrow('CONTENT_DRAFT_REMOTE_SAVE_UNAVAILABLE')
 expect(f.save).not.toHaveBeenCalled()
 await wrapper.get('button[data-action="cancel-content-draft"]').trigger('click');await flushPromises()
 expect(view.hasEditingChanges('D')).toBe(false)
 expect(host.hasPending).toBe(false)
 wrapper.unmount();wrapper=undefined;host.close()
 expect(binding.runtime.destroyed).toBe(true)
})

it('keeps the real Page19 configuration host when production dispatch receives an unrelated draft parameter',async()=>{
 const applicationId='D8490EC99436A8B9AFDE205BE3153802',scenarioId='D3BBA1F0780056C837AC35E9825CAD5A'
 const pageId='smart-bid-configuration-page19'
 auth.appId=applicationId
 const incoming={path:`/apps/${applicationId}/__page/CONFIG-NODE`,
  meta:{type:'config-page',nodeId:'CONFIG-NODE',pageId,blueprintScenarioId:scenarioId,tool:{projectId:applicationId,pageId}},
  query:{scenarioId,projectId:'P',draftId:'D'}}
 const prepare=preparePublishedContentAuthoringCall(incoming)??preparePublishedSmartBidPageCall(incoming)
 if(!prepare)throw Error('TEST_CONFIGURATION_ENTRY_REQUIRED')
 const readScenario=vi.fn(async()=>{throw Error('UNEXPECTED_SCENARIO_LOAD')})
 const runtime=new PageRuntime({pageId,scenarioIds:[scenarioId],deferredScenarioIds:[scenarioId],
  scenarioInputs:prepare.scenarioInputs,loadScenario:readScenario})
 try{
  await runtime.load()
  const selected=prepare.createHost(runtime)
  expect(selected.runtime).toBe(runtime)
  expect(isAuthoringSession(selected)).toBe(false)
  await expect(Promise.resolve().then(() => selected.invoke('configuration.release.readCurrentChannel', undefined,
    new AbortController().signal))).rejects.toThrow('CONFIGURATION_RELEASE_PAGE_REQUEST')
  expect(readScenario).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})

it('isolates the same author, project and draft keys across two enterprises and preserves pending edits',async()=>{
 const first=fixture(),host=new ContentAuthoringHost(),original=await host.open(target)
 original.setPending(true)
 auth.enterpriseId='B'
 expect.soft(original.assertCurrent).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
 original.setPending(false)
 expect.soft(host.hasPending).toBe(true)
 await expect.soft(host.open(target)).rejects.toThrow('CONTENT_AUTHORING_PENDING')
 expect(first.save).not.toHaveBeenCalled()
 expect(load).toHaveBeenCalledTimes(1)
 auth.enterpriseId='A'
 original.setPending(false)
 const second=fixture()
 auth.enterpriseId='B'
 const reopened=await host.open(target)
 expect(reopened.runtime).not.toBe(original.runtime)
 expect(original.runtime.destroyed).toBe(true)
 expect(reopened.runtime.getDataSet('SPACE')).toBe(second.ds)
 expect(second.queries).toHaveBeenCalledTimes(2)
 expect(second.save).not.toHaveBeenCalled()
 reopened.assertCurrent()
 host.close()
})

it('does not read the draft when the enterprise changes while the scenario loads',async()=>{
 const host=new ContentAuthoringHost()
 const {ds,queries,save}=fixture()
 load.mockReset().mockImplementationOnce(async()=>{auth.enterpriseId='B';return ds})
 await expect(host.open(target)).rejects.toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
 expect(queries).not.toHaveBeenCalled()
 expect(save).not.toHaveBeenCalled()
 expect(host.binding).toBeUndefined()
})

it('requires an authenticated enterprise before loading the draft',async()=>{
 auth.enterpriseId=''
 await expect(new ContentAuthoringHost().open(target)).rejects.toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_REQUIRED')
 expect(load).not.toHaveBeenCalled()
})

it('同一编制目标从配置工具切到原生页时重新装配并独立查询',async()=>{
 const first=fixture(),second=fixture(),host=new ContentAuthoringHost()
 const tool=new PageTool({pageId:target.pageId})
 tool.markLoaded()
 try{
  const original=await host.open(target,tool)
  const native=await host.open(target)
  expect(original.runtime.destroyed).toBe(true)
  expect(first.ds.destroyed).toBe(true)
  expect(native.runtime.getDataSet(target.scenarioId)).toBe(second.ds)
  expect(second.queries).toHaveBeenCalledTimes(2)
  expect(await host.open(target)).toBe(native)
  expect(load).toHaveBeenCalledTimes(2)
  expect(first.save).not.toHaveBeenCalled()
  expect(second.save).not.toHaveBeenCalled()
 }finally{host.close()}
})

it.each(['missing','conflict','author','loading','opened'])('编制宿主拒绝企业身份缺失、冲突和非原作者 %s',async phase=>{
 const host=new ContentAuthoringHost(),{ds,queries,save}=fixture()
 try {
  if(phase==='opened'){
   const binding=await host.open(target)
   auth.memberEnterprise='B'
   expect(binding.assertCurrent).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
   await expect(binding.readRevisions({candidateRevisionId:'C',expectedHead:null})).rejects.toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
   expect(queries).toHaveBeenCalledTimes(2)
  }else{
   if(phase==='missing'){auth.memberEnterprise='A';auth.missing=true}
   if(phase==='conflict')auth.memberEnterprise='B'
   if(phase==='author')auth.userId=' U'
   if(phase==='loading')load.mockReset().mockImplementationOnce(async()=>{auth.memberEnterprise='B';return ds})
   await expect(host.open(target)).rejects.toThrow(phase==='author'?'CONTENT_AUTHORING_IDENTITY_REQUIRED':
    phase==='loading'?'BID_AUTHORITY_ENTERPRISE_OWNER_STALE':'BID_AUTHORITY_ENTERPRISE_OWNER_REQUIRED')
   if(phase!=='loading')expect(load).not.toHaveBeenCalled()
   expect(queries).not.toHaveBeenCalled()
   expect(host.binding).toBeUndefined()
  }
  expect(save).not.toHaveBeenCalled()
 }finally{host.close()}
})
function requestedDraftId(filter:unknown,field='draftId'):string|undefined{
 if(filter===null||typeof filter!=='object')return undefined
 const node=filter as {logic?:unknown;filters?:unknown;field?:unknown;operator?:unknown;value?:unknown}
 if(node.logic==='and'&&Array.isArray(node.filters)){
  const found=[...new Set(node.filters.map(child=>requestedDraftId(child,field)).filter((value):value is string=>typeof value==='string'))]
  return found.length===1?found[0]:undefined
 }
 return node.field===field&&node.operator==='eq'&&typeof node.value==='string'?node.value:undefined
}
it('opens a second draft on the same borrowed runtime without keeping the previous draft key',async()=>{
 const f=fixture(),session=captureContentAuthoringSession(target)
 const runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:session.scenarioInputs,loadScenario:async()=>f.ds})
 await runtime.load()
 const execute=f.queries.getMockImplementation()!
 f.queries.mockImplementation(async(view,params)=>{
  if(view.dataTable?.modelBinding?.modelName!=='WorkingDraft')return execute(view,params)
  const draftId=requestedDraftId(params.filter)
  if(draftId===undefined)return execute(view,params)
  const query=new DataSpaceQueryTable({scenarioId:target.scenarioId,metaName:'WorkingDraft'})
  return new DataSpaceQueryContext({identity:query.identity,scope:'original',readScope:()=>'original',snapshot:query.applyResult({Result:{
   primaryKeyField:'draftId',data:{Count:1,Items:[{draftId,projectId:params.context!['projectId'],userId:params.context!['currentUserId'],
    draft:{nodes:[],responseChanges:[]},lingma_sys_params:{r:[],e:['draft'],h:[],m:[],d:false}}]}}})})
 })
 const host=new ContentAuthoringHost(runtime)
 try{
  const first=await host.open(target)
  expect(first.draftId).toBe('D')
  const next={...target,draftId:'E'}
  const second=await host.open(next)
  expect(second.draftId).toBe('E')
  const draft=f.ds.getView('WorkingDraft','personalDraft')!
  expect(requestedDraftId(draft.filterExpression)).toBe('E')
  expect(JSON.stringify(draft.filterExpression)).not.toContain('"D"')
  second.assertCurrent()
  expect(f.save).not.toHaveBeenCalled()
 }finally{host.close();runtime.dispose()}
})
it('opens another draft on a native host after releasing the previous runtime',async()=>{
 const host=new ContentAuthoringHost()
 try{
  const firstFixture=fixture()
  const first=await host.open(target)
  expect(first.draftId).toBe('D')
  const secondFixture=fixture()
  const execute=secondFixture.queries.getMockImplementation()!
  secondFixture.queries.mockImplementation(async(view,params)=>{
   if(view.dataTable?.modelBinding?.modelName!=='WorkingDraft')return execute(view,params)
   const draftId=requestedDraftId(params.filter)
   if(draftId===undefined)return execute(view,params)
   const query=new DataSpaceQueryTable({scenarioId:target.scenarioId,metaName:'WorkingDraft'})
   return new DataSpaceQueryContext({identity:query.identity,scope:'original',readScope:()=>'original',snapshot:query.applyResult({Result:{
    primaryKeyField:'draftId',data:{Count:1,Items:[{draftId,projectId:params.context!['projectId'],userId:params.context!['currentUserId'],
     draft:{nodes:[],responseChanges:[]},lingma_sys_params:{r:[],e:['draft'],h:[],m:[],d:false}}]}}})})
  })
  const second=await host.open({...target,draftId:'E'})
  expect(second.runtime).not.toBe(first.runtime)
  expect(second.draftId).toBe('E')
  expect(requestedDraftId(secondFixture.ds.getView('WorkingDraft','personalDraft')!.filterExpression)).toBe('E')
  expect(firstFixture.save).not.toHaveBeenCalled()
  expect(secondFixture.save).not.toHaveBeenCalled()
  second.assertCurrent()
 }finally{host.close()}
})
it('keeps the in-flight authoring open and shares a competing same-target open',async()=>{
 const f=fixture(),runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:captureContentAuthoringSession(target).scenarioInputs,loadScenario:async()=>f.ds})
 await runtime.load()
 const host=new ContentAuthoringHost(runtime),execute=f.queries.getMockImplementation()!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 let firstRead=true
 f.queries.mockImplementation(async(view,params)=>{
  if(firstRead){firstRead=false;await pending}
  return execute(view,params)
 })
 try{
  const opening=host.open(target)
  await vi.waitFor(()=>expect(firstRead).toBe(false))
  const competing=host.open(target)
  release()
  const [first,second]=await Promise.all([opening,competing])
  expect(first).toMatchObject({draftId:'D',projectId:'P'})
  expect(second).toBe(first)
  first.assertCurrent()
  expect(host.binding).toBe(first)
 }finally{release();host.close();runtime.dispose()}
})
it('keeps a competing draft switch from leaving the authoring host unbound',async()=>{
 const f=fixture(),runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:captureContentAuthoringSession(target).scenarioInputs,loadScenario:async()=>f.ds})
 await runtime.load()
 const host=new ContentAuthoringHost(runtime),execute=f.queries.getMockImplementation()!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 let firstRead=true
 f.queries.mockImplementation(async(view,params)=>{
  if(view.dataTable?.modelBinding?.modelName==='WorkingDraft'){
   const draftId=requestedDraftId(params.filter)
   if(draftId!==undefined){
    if(firstRead){firstRead=false;await pending}
    const query=new DataSpaceQueryTable({scenarioId:target.scenarioId,metaName:'WorkingDraft'})
    return new DataSpaceQueryContext({identity:query.identity,scope:'original',readScope:()=>'original',snapshot:query.applyResult({Result:{
     primaryKeyField:'draftId',data:{Count:1,Items:[{draftId,projectId:params.context!['projectId'],userId:params.context!['currentUserId'],
      draft:{nodes:[],responseChanges:[]},lingma_sys_params:{r:[],e:['draft'],h:[],m:[],d:false}}]}}})})
   }
  }
  if(firstRead){firstRead=false;await pending}
  return execute(view,params)
 })
 try{
  const opening=host.open(target).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(firstRead).toBe(false))
  const competing=host.open({...target,draftId:'E'}).catch((error:unknown)=>error)
  release()
  const first=await opening,second=await competing
  expect(first).toEqual(expect.objectContaining({message:expect.stringContaining('CONTENT_AUTHORING_STALE')}))
  if(second instanceof Error)throw second
  if(second===null||typeof second!=='object'||!('assertCurrent' in second)||typeof second.assertCurrent!=='function')
   throw Error('TEST_AUTHORING_BINDING_REQUIRED')
  expect(second).toMatchObject({draftId:'E',projectId:'P'})
  expect(host.binding).toBe(second)
  second.assertCurrent()
 }finally{release();host.close();runtime.dispose()}
})
it('keeps a native in-flight authoring open and shares a competing same-target open',async()=>{
 const f=fixture(),execute=f.queries.getMockImplementation()!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 let firstRead=true
 f.queries.mockImplementation(async(view,params)=>{
  if(firstRead){firstRead=false;await pending}
  return execute(view,params)
 })
 const host=new ContentAuthoringHost()
 try{
  const opening=host.open(target)
  await vi.waitFor(()=>expect(firstRead).toBe(false))
  const competing=host.open(target)
  release()
  const [first,second]=await Promise.all([opening,competing])
  expect(first).toMatchObject({draftId:'D',projectId:'P'})
  expect(second).toBe(first)
  first.assertCurrent()
  expect(host.binding).toBe(first)
 }finally{release();host.close()}
})
it('keeps a native competing project switch from leaving the authoring host unbound',async()=>{
 const firstFixture=fixture(),secondFixture=fixture()
 const execute=firstFixture.queries.getMockImplementation()!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 let firstRead=true
 firstFixture.queries.mockImplementation(async(view,params)=>{
  if(firstRead){firstRead=false;await pending}
  return execute(view,params)
 })
 const host=new ContentAuthoringHost()
 try{
  const opening=host.open(target).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(firstRead).toBe(false))
  const competing=host.open({...target,projectId:'NEXT'}).catch((error:unknown)=>error)
  release()
  const first=await opening,second=await competing
  expect(first).toEqual(expect.objectContaining({message:expect.stringContaining('CONTENT_AUTHORING_STALE')}))
  if(second instanceof Error)throw second
  if(second===null||typeof second!=='object'||!('assertCurrent' in second)||typeof second.assertCurrent!=='function')
   throw Error('TEST_AUTHORING_BINDING_REQUIRED')
  expect(second).toMatchObject({draftId:'D',projectId:'NEXT'})
  expect(host.binding).toBe(second)
  expect(secondFixture.queries).toHaveBeenCalled()
  expect(firstFixture.save).not.toHaveBeenCalled()
  expect(secondFixture.save).not.toHaveBeenCalled()
  second.assertCurrent()
 }finally{release();host.close()}
})
it('releases the in-flight native open and reopens the original draft on a new instance',async()=>{
 const first=fixture(),second=fixture(),execute=first.queries.getMockImplementation()!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 let firstRead=true
 first.queries.mockImplementation(async(view,params)=>{
  if(firstRead){firstRead=false;await pending}
  return execute(view,params)
 })
 const host=new ContentAuthoringHost()
 try{
  const opening=host.open(target).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(firstRead).toBe(false))
  host.close()
  release()
  expect(await opening).toEqual(expect.objectContaining({message:expect.stringContaining('CONTENT_AUTHORING_STALE')}))
  expect(host.binding).toBeUndefined()
  const reopened=await host.open(target)
  expect(reopened.draftId).toBe('D')
  expect(second.queries).toHaveBeenCalled()
  reopened.assertCurrent()
  expect(first.save).not.toHaveBeenCalled()
  expect(second.save).not.toHaveBeenCalled()
 }finally{release();if(host.binding)host.close()}
})
it('shares an in-flight published connect while the original authoring query is still open',async()=>{
 const f=fixture(),session=captureContentAuthoringSession(target)
 const runtime=new PageRuntime({pageId:target.pageId,scenarioIds:[target.scenarioId],
  scenarioInputs:session.scenarioInputs,loadScenario:async()=>f.ds})
 await runtime.load()
 const execute=f.queries.getMockImplementation()!
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 let firstRead=true
 f.queries.mockImplementation(async(view,params)=>{
  if(firstRead){firstRead=false;await pending}
  return execute(view,params)
 })
 try{
  const host=createPublishedContentAuthoringHost(runtime,target,{assertSession:session.assertCurrent})
  const signal=new AbortController().signal
  const first=host.invoke('content.authoring.connect',undefined,signal)
  await vi.waitFor(()=>expect(firstRead).toBe(false))
  const second=host.invoke('content.authoring.connect',undefined,signal)
  release()
  const [opened,again]=await Promise.all([first,second])
  if(!isAuthoringSession(opened)||!isAuthoringSession(again))throw Error('TEST_AUTHORING_SESSION_REQUIRED')
  opened.assertCurrent()
  again.assertCurrent()
  expect(f.queries).toHaveBeenCalledTimes(2)
  expect(f.save).not.toHaveBeenCalled()
 }finally{release();runtime.dispose()}
})
