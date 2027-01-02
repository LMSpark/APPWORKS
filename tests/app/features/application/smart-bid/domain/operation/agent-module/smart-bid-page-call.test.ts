import {afterEach,expect,it,vi} from 'vitest'
import {config,flushPromises,mount,type DOMWrapper} from '@vue/test-utils'
import {defineComponent,h} from 'vue'
import {createMemoryHistory,createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {readFile} from 'node:fs/promises'
import {PageRuntimePool} from '../../../../../../../../packages/spark-app/src/router/page-runtime-pool'
import {resolve} from 'node:path'
import {DataSet,DataSpaceRuntimeApi,DataSpaceQueryContext,DataSpaceQueryTable,bindDataSetCommandSubmit,ensureDataSetResourceView,type DataRow} from '@spark-appworks/spark-data'
import {HttpClientBase,type RequestConfig,type HttpResponse} from '@spark-appworks/spark-utils'
import {PageRuntime,PageTool} from '@spark-appworks/spark-project-model'
import {Spark,SparkPageRenderer,registerAllRenderers,type PageCommandHost} from '@spark-appworks/spark-component'
import {preparePublishedSmartBidPageCall} from '@/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {contentSubmissionScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {bidFindingsScenarioViews} from '@/views/features/application/smart-bid/collaboration/tasks/bid-findings-scenario-views'
import {createPageToolPublicationManifest} from '@spark-appworks/spark-page-delivery'
import type {AiAgentTurnBridgeOptions} from '@/services/ai/ai-turn-bridge'
import type {AiAgentTurnCallbacks} from '@spark-appworks/spark-ai/agent'
import * as page19Target from '@/views/features/application/smart-bid/authoring/ui/entry/content-review-target'
import * as page19ActionSource from '@/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-action-source'
import {prepareConfigurationRelease} from '@/views/features/application/smart-bid/domain/content/references/configuration/configuration-release-decision'
import {buildApplicationPath,buildConfigPageNavigationPath} from '@/platform-adapters/application-access/application-scope'
const app = 'D8490EC99436A8B9AFDE205BE3153802'
const state=vi.hoisted(()=>({script:'',sent:false,mode:'',forwarded:vi.fn()}))
vi.mock('@/platform-adapters/lowcode-http',()=>({lowcodeApi:{
 session:{get:()=>({identity:{userId:'FIXTURE_USER',enterpriseId:null},enterprise:{id:'ORG'}})},readRequestScope:()=>({
  token:'FIXTURE_SESSION',headers:{'X-AppId':'D8490EC99436A8B9AFDE205BE3153802'},
 }),
}}))
vi.mock('@/services/ai/ai-turn-bridge',()=>({
 createAiAgentTurnCallbacks:(options:AiAgentTurnBridgeOptions={})=>{
  const callbacks:AiAgentTurnCallbacks={
   prepareSession:async()=>undefined,
   executeTurn:async input=>{
    if(state.sent)return {text:'settled',toolCalls:[]}
    state.sent=true
    options.onAccepted?.({sessionId:'SSE-SESSION',turnId:'SSE-TURN',localTurnId:input.turn.turnId})
    if(state.mode==='interrupted')throw Error('LOCAL_TURN_INTERRUPTED')
    if(state.mode==='empty')return {text:'settled without action',toolCalls:[]}
    return {text:'',toolCalls:[{id:'CALL',type:'function',function:{
     name:'model_script',arguments:JSON.stringify({script:state.script}),
    }}]}
   },
   appendMessages:async input=>{state.forwarded(input.messages)},
  }
  return callbacks
 },
}))
afterEach(()=>{vi.unstubAllGlobals();state.sent=false;state.forwarded.mockReset()})


function captureActionFeedback() {
  let notify!: () => void
  const observed = new Promise<void>(resolve => { notify = resolve })
  const record = (_message: string) => notify()
  return {
    observed,
    messages: {success: vi.fn(record), error: vi.fn(record), warning: vi.fn(), info: vi.fn()},
  }
}

const cases=[
 {title:'签署与递交',directory:'authoring/page13',pageId:'smart-bid-authoring-page13',action:'提交递交或撤回',success:'递交请求已提交',operationId:'51',
  prompt:'办理递交或撤回',inputs:{attemptRef:'SEND',combinedWithdrawalTarget:'PREVIOUS'},
  query:{plannedRequestKey:'ORIGINAL',plannedAttemptRef:'SEND',plannedWithdrawalTarget:'PREVIOUS'}},
 {title:'制件与审定',directory:'authoring/page12',pageId:'smart-bid-authoring-page12',action:'提交签后件登记',success:'签后件登记已提交',operationId:'41',
  prompt:'登记制作完成的文件',inputs:{record:{selectionRef:'ORIGINAL'}},query:{signedRegistrationRef:'ORIGINAL'}},
 {title:'签署与递交',directory:'authoring/page13',pageId:'smart-bid-authoring-page13',action:'提交冻结',success:'交付选件冻结已提交',operationId:'48',
  prompt:'冻结交付清单',inputs:{selectionRef:'ORIGINAL'},query:{freezeSelectionRef:'ORIGINAL'}},
 {title:'任务与问题',directory:'collaboration/tasks/page15',pageId:'smart-bid-collaboration-page15',action:'提交问题或检查覆盖登记',success:'问题登记已提交',operationId:'43',
  prompt:'登记问题',inputs:{checkRef:'CHECK'},query:{findingRegistrationKey:'ORIGINAL',findingCheckRef:'CHECK'}},
]

it.each([
 ...cases.flatMap(page=>['empty','interrupted','mismatched','confirmed'].map(mode=>({page,mode}))),
 {mode:'confirmed',page:{title:'首次递交',directory:'authoring/page13',pageId:'smart-bid-authoring-page13',
  action:'提交递交或撤回',success:'递交请求已提交',operationId:'51',prompt:'办理递交或撤回',
  inputs:{attemptRef:'SEND',combinedWithdrawalTarget:null},query:{plannedRequestKey:'ORIGINAL',plannedAttemptRef:'SEND'}}},
])(
 'publishes the real $page.title action message only with an original receipt for $mode',async({page,mode})=>{
  registerAllRenderers()
  state.mode=mode
  vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>{
   const href=input instanceof Request?input.url:String(input)
   const pathname=new URL(href,globalThis.location.href).pathname
   if(!pathname.startsWith('/dts-class-model/'))throw Error('External fetch refused by local fixture')
   return new Response((await readFile(resolve('generated',pathname.slice(1)))).toString('utf8'),{
    headers:{'Content-Type':'application/json'},
   })
  }))
  const scenarioId='SPACE',pageId=page.pageId
  const dataSet=DataSet.fromJson({scenarioId,tables:{}})
  const view=ensureDataSetResourceView({dataSet,tableName:'SmartBidAction',resource:{resourceType:'command',resourceId:'smart-bid:action'},
   columns:[{name:'commandId',primary:true},...['operationId','registrationId','businessInstanceId','runtimeInstanceId','requestKey','prompt','receiptRef']
    .map(name=>({name})),{name:'inputs',type:'json'}]})
  const submit=vi.fn(async row=>({...row,receiptRef:'RECEIPT',
   ...(mode==='mismatched'?{requestKey:'DIFFERENT-REQUEST'}:{})}))
  bindDataSetCommandSubmit(view,{resource:{resourceType:'command',resourceId:'smart-bid:action'},
   guard:()=>{},inputFields:['operationId','registrationId','businessInstanceId','runtimeInstanceId','requestKey','prompt','inputs'],
   createKey:()=> 'ORIGINAL-COMMAND',submit,verify:async()=>undefined})
  await view.refresh()
  const tool=new PageTool({pageId})
  for(const filename of ['rule.json','script.js','style.css'] as const){
   const content=await readFile(resolve('src/views/features/application/smart-bid',page.directory,filename),'utf8')
   tool.hydrateFileText(filename,content)
  }
  tool.markLoaded()
  const path=`/apps/${app}/fixture`
  const query={projectId:'PROJECT',scenarioId,...page.query}
  const entry=preparePublishedSmartBidPageCall({path,query,meta:{
   title:page.title,type:'config-page',nodeId:'NODE',pageId,blueprintScenarioId:scenarioId,
   tool:{projectId:app,pageId},
  }})
  if(!entry)throw Error('Missing published SmartBid action host')
  const runtime=new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
   scenarioInputs:entry.scenarioInputs,loadScenario:async()=>dataSet})
  await runtime.load()
  const host=entry.createHost(runtime)
  state.script=`return await this.dispatchOperation(${JSON.stringify({operationId:page.operationId,
   registrationId:'SmartBidOperationModule',businessInstanceId:'PROJECT',runtimeInstanceId:runtime.call.instanceId,
   requestKey:'ORIGINAL',prompt:page.prompt,inputs:page.inputs})})`
  const router=createRouter({history:createMemoryHistory(),routes:[{path,component:defineComponent({render:()=>h('div')})}]})
  await router.push({path,query})
  await router.isReady()
  const previous={...config.global.stubs},stubs={...previous}
  for(const key of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[key]
  config.global.stubs=stubs
  const {observed,messages}=captureActionFeedback()
  const errors=vi.fn()
  const wrapper=mount(SparkPageRenderer,{attachTo:document.body,props:{pageRuntime:runtime,host,messageService:messages,
   routeSnapshot:{path,fullPath:router.currentRoute.value.fullPath,name:null,params:{},query,hash:''},onError:errors},
   global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  try{
   await flushPromises()
   expect(errors).not.toHaveBeenCalled()
   await view.refresh()
   if(page.operationId==='51'&&mode==='confirmed'&&'plannedWithdrawalTarget' in page.query){
    if(!('invoke' in host))throw Error('Missing submission host')
    for(const [requestKey,attemptRef,combinedWithdrawalTarget] of [
     ['OTHER','SEND','PREVIOUS'],['ORIGINAL','OTHER','PREVIOUS'],['ORIGINAL','SEND','SEND'],['ORIGINAL','SEND',null],
    ]){
     await expect.soft(host.invoke('smart-bid.dispatch',{operationId:'51',requestKey,prompt:page.prompt,
      inputs:{attemptRef,combinedWithdrawalTarget}},new AbortController().signal)).rejects.toThrow('递交请求与本次办理计划不符')
    }
    expect.soft(submit).not.toHaveBeenCalled()
   }
   const button=wrapper.findAll('button').find(item=>item.text()===page.action)
   if(!button)throw Error('The actual published action button was not rendered')
   await button.trigger('click')
   await observed
   await flushPromises()
   expect(messages.success.mock.calls.length+messages.error.mock.calls.length).toBe(1)
   if(mode==='confirmed'){
    expect(submit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({operationId:page.operationId,requestKey:'ORIGINAL'}),expect.anything())
    expect(messages.success).toHaveBeenCalledExactlyOnceWith(page.success)
   }else{
    expect(submit).toHaveBeenCalledTimes(mode==='mismatched'?1:0)
    expect(messages.success).not.toHaveBeenCalled()
    expect(messages.error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(mode==='interrupted'?'回传中断':'原业务回执'))
   }
  }finally{wrapper.unmount();runtime.dispose();config.global.stubs=previous}
 })

const applicationId='D8490EC99436A8B9AFDE205BE3153802'

it.each(['empty','matched','wrong-digest','wrong-project','wrong-tool','event-retry','self-prior','withdraw-prior','missing-project'] as const)(
 'reads the original request from the real published Page13 button for %s',async mode=>{
  registerAllRenderers()
  const scenarioId='SPACE',pageId=mode==='wrong-tool'?'other-submission-tool':'smart-bid-authoring-page13'
  const projectId='PROJECT',attemptRef='ATTEMPT',requestKey='REQUEST'
  const payload={projectId,attemptRef,requestKey,channelId:'PORTAL',enterpriseId:'ENT',objectRef:'LOT',
   priorAttemptRef:mode==='self-prior'?attemptRef:mode==='withdraw-prior'?'OLD':null,
   ...(mode==='withdraw-prior'?{combinedWithdrawalTarget:'OLD'}:{})}
  const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.submission-request/1',payload]))
  const exact={projectId,attemptRef,requestDigest,lotId:'LOT',subjectId:'ENT',channelId:'PORTAL'}
  const requestRows=mode==='empty'?[]:[{id:attemptRef,projectId:mode==='wrong-project'?'OTHER':projectId,
   requestKey,requestDigest,requestPayload:payload}]
  const eventRows=[{...exact,id:attemptRef,events:[{...exact,kind:'DISPATCHED',eventRef:'EVENT',actualObjectRef:'PACKAGE'}],
   combinedWithdrawalTarget:null}]
  const named=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
  const dataSet=DataSet.fromJson({scenarioId,tables:{SubmissionAttempt:{
   modelBinding:{modelId:'ATTEMPT_MODEL',modelName:'SubmissionAttempt'},
   columns:['id','projectId','requestKey','requestDigest','requestPayload','lotId','subjectId','channelId','events',
    'combinedWithdrawalTarget'].map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{autoLoad:false},originalRequest:named.SubmissionAttempt.originalRequest,originalEvents:named.SubmissionAttempt.originalEvents},
  }}})
  const save=vi.fn(async()=>{throw Error('UNEXPECTED_SUBMISSION_WRITE')})
  const bind=(viewId:string,rows:DataRow[])=>{
   const view=dataSet.getView('SubmissionAttempt',viewId),table=new DataSpaceQueryTable({scenarioId,metaName:'SubmissionAttempt'})
   if(!view)throw Error('Missing test submission view')
   const executeQuery=vi.fn(async()=>new DataSpaceQueryContext({
    identity:table.identity,scope:'original',readScope:()=> 'original',snapshot:table.applyResult({Result:{primaryKeyField:'id',
     data:{Count:rows.length,Items:rows.map(item=>({...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))}}}),
   }))
   view.bindQueryExecutor({save,executeQuery})
   return {view,executeQuery}
  }
  const original=bind('originalRequest',requestRows),events=bind('originalEvents',eventRows)
  if(mode==='event-retry')events.executeQuery.mockRejectedValueOnce(Error('EVENT_SOURCE_UNAVAILABLE'))
  const tool=new PageTool({pageId})
  for(const filename of ['rule.json','script.js','style.css'] as const){
   tool.hydrateFileText(filename,await readFile(resolve('src/views/features/application/smart-bid/authoring/page13',filename),'utf8'))
  }
  tool.markLoaded()
  const path=`/apps/${applicationId}/submission`
  const query={...(mode==='missing-project'?{}:{projectId}),scenarioId,attemptRef,requestKey,requestDigest:mode==='wrong-digest'?'0'.repeat(64):requestDigest}
  const entry=preparePublishedSmartBidPageCall({path,query,meta:{
   title:mode==='matched'?'递交跟踪':'签署与递交',type:'config-page',nodeId:'NODE',pageId,blueprintScenarioId:scenarioId,
   tool:{projectId:applicationId,pageId},
  }})
  if(mode==='wrong-tool'){
   expect(entry).toBeUndefined()
   expect(original.executeQuery).not.toHaveBeenCalled()
   expect(events.executeQuery).not.toHaveBeenCalled()
   expect(save).not.toHaveBeenCalled()
   expect(state.forwarded).not.toHaveBeenCalled()
   dataSet.destroy()
   return
  }
  if(!entry)throw Error('Missing published SmartBid host')
  const runtime=new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
   scenarioInputs:entry.scenarioInputs,loadScenario:async()=>dataSet})
  await runtime.load()
  const host=entry.createHost(runtime)
  const router=createRouter({history:createMemoryHistory(),routes:[{path,component:defineComponent({render:()=>h('div')})}]})
  await router.push({path,query})
  await router.isReady()
  const previous={...config.global.stubs},stubs={...previous}
  for(const key of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[key]
  config.global.stubs=stubs
  const alert=vi.fn(async()=>undefined),error=vi.fn(),onError=vi.fn()
  const wrapper=mount(SparkPageRenderer,{attachTo:document.body,props:{pageRuntime:runtime,host,
   messageService:{success:vi.fn(),error,warning:vi.fn(),info:vi.fn()},confirmService:{alert,confirm:async()=>true},
   routeSnapshot:{path,fullPath:router.currentRoute.value.fullPath,name:null,params:{},query,hash:''},onError},
   global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  try{
   await flushPromises()
   expect(onError).not.toHaveBeenCalled()
   const button=wrapper.findAll('button').find(item=>item.text()==='回查原递交请求')
   if(mode==='missing-project'){
    expect(button).toBeUndefined()
    expect(original.executeQuery).not.toHaveBeenCalled()
    expect(state.forwarded).not.toHaveBeenCalled()
    return
   }
   if(!button)throw Error('The published original-request button was not rendered')
   if(mode==='empty'){
    if(!('invoke' in host))throw Error('Missing submission host')
    for(const [key,attempt] of [['REQUEST','NEW'],['NEW','ATTEMPT']]){
     await expect(host.invoke('smart-bid.dispatch',{operationId:'51',requestKey:key,prompt:'办理递交或撤回',
      inputs:{attemptRef:attempt}},new AbortController().signal)).rejects.toThrow('原递交请求仅可回查')
    }
   }
   await button.trigger('click')
   await vi.waitFor(()=>expect(alert.mock.calls.length+error.mock.calls.length).toBe(1))
   if(mode==='event-retry'){
    expect(alert).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('原递交请求已登记，办理事件回读失败'))
    await button.trigger('click')
    await vi.waitFor(()=>expect(alert).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('"DISPATCHED"'),'原递交记录'))
    expect(error).toHaveBeenCalledTimes(1)
   }else if(mode==='empty'||mode==='matched'){
    expect(error).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(mode==='empty'?'"UNKNOWN"':'"DISPATCHED"'),'原递交记录')
   }else{
    expect(alert).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('SUBMISSION_REQUEST_READ_CONFLICT'))
   }
   expect(original.executeQuery).toHaveBeenCalledTimes(mode==='event-retry'?2:1)
   expect(events.executeQuery).toHaveBeenCalledTimes(mode==='event-retry'?2:mode==='matched'?1:0)
   expect(original.view.queryContext).toMatchObject({projectId,attemptRef,requestKey})
   if(mode==='matched'||mode==='event-retry')expect(events.view.queryContext).toMatchObject(exact)
   expect(save).not.toHaveBeenCalled()
   expect(state.sent).toBe(false)
   expect(state.forwarded).not.toHaveBeenCalled()
  }finally{wrapper.unmount();runtime.dispose();config.global.stubs=previous}
 })

const route={
 path:`/apps/${applicationId}/ai-operation`,
 meta:{title:'AI 作业与核验',type:'config-page',nodeId:'NODE',pageId:'smart-bid-authoring-page18',blueprintScenarioId:'SPACE',
  tool:{projectId:applicationId,pageId:'smart-bid-authoring-page18'}},
 query:{projectId:'PROJECT',scenarioId:'SPACE'},
}

it('opens only the published AI operation route and leaves unrelated tools alone',()=>{
 const prepared=preparePublishedSmartBidPageCall(route)
 expect(prepared).toMatchObject({scenarioInputs:{SPACE:{projectId:'PROJECT'}}})
 expect(preparePublishedSmartBidPageCall({...route,meta:{...route.meta,title:'其他页面'}})).toMatchObject({scenarioInputs:{SPACE:{projectId:'PROJECT'}}})
 expect(preparePublishedSmartBidPageCall(toolRoute('OTHER-TOOL','AI 作业与核验'))).toBeUndefined()
 expect(preparePublishedSmartBidPageCall(toolRoute('OTHER-TOOL','签署与递交'))).toBeUndefined()
 expect(()=>preparePublishedSmartBidPageCall({...route,meta:{...route.meta,pageId:undefined}}))
  .toThrow('SMART_BID_PUBLICATION_IDENTITY_REQUIRED')
})

it.each([
 {title:'制件与审定',pageId:'another-production-tool'},
 {title:'签署与递交',pageId:'another-submission-tool'},
 {title:'其他应用的工具',pageId:'smart-bid-authoring-page18'},
])('leaves unrelated applications using $pageId on the ordinary page path',({title,pageId})=>{
 expect(preparePublishedSmartBidPageCall({
  path:'/apps/OTHER/fixture',
  query:{},
  meta:{title,type:'config-page',nodeId:'OTHER-NODE',pageId,tool:{projectId:'OTHER',pageId}},
 })).toBeUndefined()
})

function toolRoute(pageId:string,title:string){
 return {...route,meta:{...route.meta,pageId,title,tool:{projectId:applicationId,pageId}}}
}

it.each([
 ['smart-bid-knowledge-page16','签署与递交'],
 ['smart-bid-knowledge-page17','配置编审与启用'],
 ['smart-bid-configuration-page19','AI 作业与核验'],
 ['smart-bid-authoring-page12','知识目录与指南'],
 ['smart-bid-authoring-page13','正式递交的新名称'],
 ['smart-bid-collaboration-page15','问题排查'],
])('binds formal tool %s independently of the navigation title %s',(pageId,title)=>{
 expect(preparePublishedSmartBidPageCall(toolRoute(pageId,title))).toMatchObject({scenarioInputs:{SPACE:{projectId:'PROJECT'}}})
})

it('keeps ordinary menus reachable and requires an explicit project before standard submission',async()=>{
 for(const pageId of ['smart-bid-authoring-page12','smart-bid-collaboration-page15']){
  expect(preparePublishedSmartBidPageCall({...toolRoute(pageId,'改名的菜单'),query:{}})).toBeUndefined()
 }
 const pageId='smart-bid-authoring-page13'
 expect(()=>preparePublishedSmartBidPageCall({...toolRoute(pageId,'普通递交菜单'),query:{scenarioId:'OTHER'}}))
  .toThrow('SMART_BID_PAGE_ACTION_PUBLICATION_REQUIRED')
 expect(()=>preparePublishedSmartBidPageCall({...toolRoute(pageId,'普通递交菜单'),query:{projectId:'PROJECT'}}))
  .toThrow('SMART_BID_PAGE_ACTION_PUBLICATION_REQUIRED')
 const prepared=preparePublishedSmartBidPageCall({...toolRoute(pageId,'普通递交菜单'),query:{}})
 if(!prepared)throw Error('Missing Page13 read host')
 const runtime=new PageRuntime({pageId,scenarioIds:['SPACE'],mainScenarioId:'SPACE',
  scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>{throw Error('Missing project cannot load a scenario')}})
 try{
  const host=prepared.createHost(runtime)
  if(!('invoke' in host))throw Error('Missing Page13 invocation')
  await expect(host.invoke('smart-bid.dispatch',{operationId:'48',requestKey:'REQUEST',prompt:'冻结',inputs:{}},
   new AbortController().signal)).rejects.toThrow('SMART_BID_PAGE_ACTION_PROJECT_REQUIRED')
 }finally{runtime.dispose()}
})

it('requires a selected project for project configuration',()=>{
 expect(()=>preparePublishedSmartBidPageCall({
  ...toolRoute('smart-bid-configuration-page19','配置编审与启用'),
  query:{scenarioId:'SPACE'},
 })).toThrow('CONTENT_REVIEW_PUBLICATION_IDENTITY_CONFLICT')
})

it('binds reused page 18 navigation by page identity instead of node title',()=>{
 const prepared=preparePublishedSmartBidPageCall({
  ...route,
  meta:{...route.meta,title:'输入回读',pageId:'smart-bid-authoring-page18',
   tool:{projectId:applicationId,pageId:'smart-bid-authoring-page18'}},
 })
 expect(prepared).toMatchObject({scenarioInputs:{SPACE:{projectId:'PROJECT'}}})
})

const ordinaryPublishedTools=[
 ['smart-bid-authoring-page14','authoring/page14'],
 ['smart-bid-knowledge-page16','knowledge/page16'],
 ['smart-bid-knowledge-page17','knowledge/page17'],
 ['smart-bid-authoring-page18','authoring/page18'],
 ['smart-bid-configuration-page19','configuration/page19'],
] as const

it.each(ordinaryPublishedTools.flatMap(([pageId,directory])=>[false,true].map(generated=>({pageId,directory,generated}))))('opens the ordinary published menu for $pageId generated=$generated',async({pageId,directory,generated})=>{
 const scenarioId='D3BBA1F0780056C837AC35E9825CAD5A',nodeId='AUTHORIZED-NODE'
 const tool={projectId:applicationId,pageId}
 const path=`/apps/${applicationId}/__page/${nodeId}`
 const item={id:nodeId,title:'正式工具',itemKind:'page' as const,path:generated?buildApplicationPath({projectId:applicationId},buildConfigPageNavigationPath(nodeId,scenarioId)):path,tool,blueprintScenarioId:scenarioId}
 const router=createRouter({history:createMemoryHistory(),routes:[{path,component:SparkPageRenderer,
  meta:{type:'config-page',nodeId,pageId,tool,blueprintScenarioId:scenarioId,title:item.title},
 }]})
 await router.push(item.path)
 const files=await Promise.all((['rule.json','script.js','style.css'] as const).map(async fileName=>({
  fileName,version:1,text:await readFile(resolve('src/views/features/application/smart-bid',directory,fileName),'utf8'),
 })))
 const manifest=await createPageToolPublicationManifest({pageId,files,
  pagedata:[{scenarioId,version:1,sourceRevision:'scene-v1',text:JSON.stringify({scenarioId,tables:{}})}],
 })
 const resolvePageNavigationReceipt=vi.fn(async()=>({state:'READY' as const,files,assertCurrent(){},
  publication:{manifest,publicationRef:'r=1;s=1;t=1;m=1',assertCurrent(){}},
 }))
 const loadScenario=vi.fn(async()=>new DataSet({scenarioId,dataSetName:scenarioId,tables:{}}))
 const pool=new PageRuntimePool({pageComponent:SparkPageRenderer,preparePageCall:preparePublishedSmartBidPageCall,
  readPageFile:undefined,resolvePageNavigationReceipt,loadScenario,
  readNavTree:()=>({title:'投标',childPlacement:'header',items:[item]}),refreshRoutes:async()=>{}})
 try{
  const runtime=pool.getPageRuntime(router.currentRoute.value)
  if(!runtime)throw Error('Missing ordinary SmartBid runtime')
  await runtime.load()
  expect(runtime.source).toMatchObject({mode:'published',publicationRef:'r=1;s=1;t=1;m=1'})
  expect(runtime.call.mainScenarioId).toBe(scenarioId)
  expect(runtime.call.scenarioInputs).toBeUndefined()
  expect(resolvePageNavigationReceipt).toHaveBeenCalledExactlyOnceWith({
   projectId:applicationId,pageId,nodeId,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
  })
  expect(loadScenario).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({projectId:applicationId,scenarioId,
   pagedata:expect.objectContaining({scenarioId,sourceRevision:'scene-v1'}),
  }))
  expect(state.sent).toBe(false)
  expect(state.forwarded).not.toHaveBeenCalled()
 }finally{pool.disposePageRuntimes()}
})

it.each(ordinaryPublishedTools)('keeps publication identity and scoped call checks for %s',pageId=>{
 const published=toolRoute(pageId,'正式工具')
 const ordinary={...published,query:{}}
 expect(()=>preparePublishedSmartBidPageCall({...ordinary,meta:{...ordinary.meta,blueprintScenarioId:undefined}}))
  .toThrow('SMART_BID_PUBLICATION_IDENTITY_REQUIRED')
 expect(()=>preparePublishedSmartBidPageCall({...ordinary,meta:{...ordinary.meta,programmaticTool:true}}))
  .toThrow('SMART_BID_PUBLICATION_IDENTITY_CONFLICT')
 for(const query of [{projectId:'PROJECT'},{scenarioId:'OTHER'},{scenarioId:'SPACE',actorUserId:'OTHER'}]){
  expect(()=>preparePublishedSmartBidPageCall({...published,query})).toThrow('SMART_BID_PUBLICATION_IDENTITY_CONFLICT')
 }
 expect(preparePublishedSmartBidPageCall(published)).toMatchObject({scenarioInputs:{SPACE:{projectId:'PROJECT'}}})
})

it('opens both authorized Page15 menu nodes as independent ordinary instances',async()=>{
 const pageId='smart-bid-collaboration-page15',scenarioId='SPACE'
 const tool={projectId:applicationId,pageId}
 const items=['2D6E6B35F32B2B478F135FD0E65A6824','7804AC9D8D2C20019B82E0A745467D20'].map((id,index)=>({
  id,title:index===0?'任务与警示':'检查问题',itemKind:'page' as const,tool,blueprintScenarioId:scenarioId,
 }))
 const router=createRouter({history:createMemoryHistory(),routes:items.map(item=>({
  path:`/apps/${applicationId}/__page/${item.id}`,component:SparkPageRenderer,
  meta:{type:'config-page',nodeId:item.id,pageId,tool,blueprintScenarioId:scenarioId,title:item.title},
 }))})
 const loadScenario=vi.fn(async()=>new DataSet({scenarioId,dataSetName:scenarioId,tables:{}}))
 const pool=new PageRuntimePool({pageComponent:SparkPageRenderer,preparePageCall:preparePublishedSmartBidPageCall,
  readPageFile:({fileName})=>readFile(resolve('src/views/features/application/smart-bid/collaboration/tasks/page15',fileName),'utf8'),
  loadScenario,readNavTree:()=>({title:'投标',childPlacement:'header',items}),refreshRoutes:async()=>{}})
 try{
  const opened:PageRuntime[]=[]
  for(const item of router.getRoutes()){
   await router.push(item.path)
   const runtime=pool.getPageRuntime(router.currentRoute.value)
   if(!runtime)throw Error('Missing ordinary Page15 runtime')
   await runtime.load()
   expect(runtime.call.mainScenarioId).toBe(scenarioId)
   expect(runtime.call.scenarioInputs).toBeUndefined()
   opened.push(runtime)
  }
  expect(opened).toHaveLength(2)
  expect(opened[0]?.instanceId).not.toBe(opened[1]?.instanceId)
  expect(opened[0]?.getDataSet(scenarioId)).not.toBe(opened[1]?.getDataSet(scenarioId))
  expect(loadScenario).toHaveBeenCalledTimes(2)
  expect(state.forwarded).not.toHaveBeenCalled()
 }finally{pool.disposePageRuntimes()}
})

it.each([
 ['registration','exact'],['recheck','exact'],['registration','empty'],
 ['recheck','foreign-project'],['registration','digest-conflict'],['recheck','hidden-evidence'],
 ['registration','wrong-check'],['recheck','wrong-version'],['registration','wrong-request'],['recheck','empty'],
 ['registration','incomplete'],['recheck','duplicate'],['registration','hidden-key'],['recheck','query-failure'],['registration','coverage'],
] as const)('reads the published Page15 %s button through formal query wire for %s',async (kind,outcome)=>{
 const scenarioId='FINDINGS_SPACE',projectId='PROJECT',pageId='smart-bid-collaboration-page15'
 const registration=kind==='registration',requestDigest='a'.repeat(64)
 const nodeId=registration?'2D6E6B35F32B2B478F135FD0E65A6824':'7804AC9D8D2C20019B82E0A745467D20'
 const viewName=registration?'originalFindingRegistration':'originalRecheckResult'
 const query={projectId,scenarioId,...(registration
  ?{findingCheckRef:'CHECK',findingRegistrationKey:'REQUEST',findingRegistrationDigest:requestDigest}
  :{findingId:'FINDING',expectedFindingVersion:'VERSION',recheckRequestKey:'REQUEST',recheckRequestDigest:requestDigest})}
 const requestContext=registration?{projectId,checkRef:'CHECK',requestKey:'REQUEST'}
  :{projectId,findingId:'FINDING',expectedFindingVersion:'VERSION',requestKey:'REQUEST'}
 const row={...requestContext,id:'RESULT',projectId:outcome==='foreign-project'?'OTHER':projectId,
  requestDigest:outcome==='digest-conflict'?'b'.repeat(64):requestDigest,
  ...(registration?{findingId:outcome==='coverage'?null:'FINDING'}:{outcome:'CORRECTED',evidenceRef:'EVIDENCE'})}
 if(outcome==='wrong-check') Object.assign(row,{checkRef:'OTHER'})
 if(outcome==='wrong-version') Object.assign(row,{expectedFindingVersion:'OTHER'})
 if(outcome==='wrong-request') row.requestKey='OTHER'
 const dataSet=DataSet.fromJson({scenarioId,tables:{CheckFinding:{
  modelBinding:{modelId:'CHECK_FINDING_MODEL',modelName:'CheckFinding'},
  columns:Object.keys(row).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{autoLoad:false},[viewName]:bidFindingsScenarioViews('id')[viewName]},
 }}})
 const view=dataSet.getView('CheckFinding',viewName)!
 const dispatched:RequestConfig[]=[]
 const protectedFields=outcome==='hidden-evidence'?['evidenceRef']:outcome==='hidden-key'?['requestKey']:[]
 const selected={...row,lingma_sys_key:'fixture-row',lingma_sys_params:{r:[],e:[],h:protectedFields,m:[],d:false}}
 const requestedRows=outcome==='empty'||outcome==='incomplete'?[]:outcome==='duplicate'?[selected,{...selected,id:'OTHER_RESULT'}]:[selected]
 const total=outcome==='incomplete'?1:requestedRows.length
 class CheckFindingHttp extends HttpClientBase {
  protected override async executeRequest(request:RequestConfig):Promise<HttpResponse<unknown>>{
   dispatched.push(request)
   if(request.url!=='/api/DataOperation/GetData')throw Error('UNEXPECTED_FINDING_WRITE')
   const data=outcome==='query-failure'?{Code:1003,Message:'fixture query failed'}:{Code:200,Result:{primaryKeyField:'id',allowAdd:false,
    data:{Items:requestedRows,Count:total}}}
   return {data,status:200,statusText:'OK',headers:{}}
  }
 }
 const http=new CheckFindingHttp({retry:0})
 const api=new DataSpaceRuntimeApi({http,readScope:()=>({token:'fixture',headers:{'X-AppId':app}})})
 const table=dataSet.getTable('CheckFinding')!
 api.bindModelTable(table,{id:'CHECK_FINDING_MODEL',name:'CheckFinding',metaName:'CheckFinding',sourceName:'FixtureFindings',
  sourceId:'DB',sourceType:'table',primaryKey:'id',businessMain:false,raw:{},fields:Object.keys(row).map((key,order)=>({
   id:key,modelId:'CHECK_FINDING_MODEL',name:key,canonicalName:key,type:'string',primaryKey:key==='id',description:'',output:true,computed:false,order,orderType:'',raw:{},
  }))})
 const tool=new PageTool({pageId})
 for(const fileName of ['rule.json','script.js','style.css'] as const){
  tool.hydrateFileText(fileName,await readFile(resolve('src/views/features/application/smart-bid/collaboration/tasks/page15',fileName),'utf8'))
 }
 tool.markLoaded()
 const path=`/apps/${app}/__page/${nodeId}`
 const entry=preparePublishedSmartBidPageCall({path,query,meta:{
  title:registration?'任务与警示':'检查问题',type:'config-page',nodeId,pageId,blueprintScenarioId:scenarioId,tool:{projectId:app,pageId},
 }})
 if(!entry)throw Error('MISSING_PUBLISHED_FINDING_HOST')
 const runtime=new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
  scenarioInputs:entry.scenarioInputs,loadScenario:async()=>dataSet})
 const router=createRouter({history:createMemoryHistory(),routes:[{path,component:defineComponent({render:()=>h('div')})}]})
 await router.push({path,query})
 await router.isReady()
 const previous={...config.global.stubs},stubs={...previous}
 for(const name of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[name]
 config.global.stubs=stubs
 registerAllRenderers()
 await runtime.load()
 let report!:()=>void
 const feedback=new Promise<void>(resolve=>{report=resolve})
 const alert=vi.fn(async(_text:string,_title?:string)=>{report()})
 const error=vi.fn((_message:string)=>{report()})
 const host=entry.createHost(runtime)
 const wrapper=mount(SparkPageRenderer,{attachTo:document.body,props:{pageRuntime:runtime,host,
  messageService:{success:vi.fn(),error,warning:vi.fn(),info:vi.fn()},confirmService:{alert,confirm:async()=>true},
  routeSnapshot:{path,fullPath:router.currentRoute.value.fullPath,name:null,params:{},query,hash:''}},
  global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
 try{
  await flushPromises()
  const button=wrapper.findAll('button').find(el=>el.text()===(registration?'回查原问题登记':'回查原复验结果'))
  if(!button)throw Error('MISSING_PAGE15_ORIGINAL_RESULT_BUTTON')
  expect.soft(wrapper.findAll('button').map(el=>el.text())).not.toContain(registration?'提交问题或检查覆盖登记':'提交问题复验')
  if(outcome==='empty'){
   if(!('invoke' in host))throw Error('MISSING_FINDINGS_COMMAND')
   await expect.soft(host.invoke('smart-bid.dispatch',{operationId:registration?'43':'44',requestKey:'REQUEST',
    prompt:'办理',inputs:registration?{checkRef:'CHECK'}:{findingId:'FINDING',expectedFindingVersion:'VERSION'}},
    new AbortController().signal)).rejects.toThrow('原问题办理仅可回查')
  }
  await button.trigger('click')
  await feedback
  expect(alert.mock.calls.length+error.mock.calls.length).toBe(1)
  expect(dispatched).toHaveLength(1)
  const wire=dispatched[0]!
  expect(wire).toMatchObject({method:'POST',url:'/api/DataOperation/GetData',headers:{'x-FormKey':scenarioId,'X-AppId':app}})
  expect(wire.data).toMatchObject({Table:[{Name:'CheckFinding',Filter:{Type:'and',Filters:Object.entries(requestContext).map(([Field,Value])=>
   ({Type:'cond',Field,Operator:'equal',ValueFun:{Type:'GetConstValue',Value}}))},
   inputParams:expect.arrayContaining([...Object.entries(requestContext).map(([Name,Value])=>({Name,Value})),{Name:'currentUserId',Value:'FIXTURE_USER'}]),
  }]})
  expect(view.queryContext).toMatchObject(requestContext)
  if(outcome==='exact'||outcome==='empty'||outcome==='coverage'){
   expect(error).not.toHaveBeenCalled()
   expect(JSON.parse(alert.mock.calls[0]?.[0]??'null')).toMatchObject(outcome==='empty'?{state:'UNKNOWN'}
    :registration?{state:'REGISTERED',registrationRef:'RESULT',findingId:outcome==='coverage'?null:'FINDING'}
    :{state:'REGISTERED',recheckRef:'RESULT',outcome:'CORRECTED',evidenceRef:'EVIDENCE'})
  }else{
   expect(alert).not.toHaveBeenCalled()
   expect(error).toHaveBeenCalledOnce()
  }
  expect(state.sent).toBe(false)
  expect(state.forwarded).not.toHaveBeenCalled()
 }finally{wrapper.unmount();runtime.dispose();config.global.stubs=previous}
})

it.each(cases.flatMap(page=>['reload','dispose','abort'].flatMap(change=>[true,false].map(during=>({page,change,during})))))(
 'limits the $page.title receipt to its original page call on $change during submit: $during',async({page,change,during})=>{
 const prepare=(key:string)=>preparePublishedSmartBidPageCall({...toolRoute(page.pageId,page.title),
  query:{...route.query,...Object.fromEntries(Object.entries(page.query).map(([name,value])=>[name,value==='ORIGINAL'?key:value]))}})
 const prepared=prepare('FIRST')
 if(!prepared)throw Error('Missing standard action host')
 const tool=new PageTool({pageId:page.pageId})
 for(const filename of ['rule.json','script.js','style.css'] as const){
  tool.hydrateFileText(filename,await readFile(resolve('src/views/features/application/smart-bid',page.directory,filename),'utf8'))
 }
 tool.markLoaded()
 const runtime=new PageRuntime({tool,mainScenarioId:'SPACE',scenarioIds:['SPACE'],
  scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>DataSet.fromJson({scenarioId:'SPACE',tables:{}})})
 const controller=new AbortController()
 const invalidate=async()=>{
  if(change==='reload')await runtime.reload()
  else if(change==='dispose')runtime.dispose()
  else controller.abort()
 }
 const submit=vi.fn<page19ActionSource.SmartBidPageActionSubmit>(async action=>{
  if(during&&action.requestKey==='FIRST')await invalidate()
  return {state:'ACTION_APPLIED',requestKey:action.requestKey}
 })
 const source=vi.spyOn(page19ActionSource,'createSmartBidPageActionSubmit').mockReturnValue(submit)
 try{
  await runtime.load()
  const host=prepared.createHost(runtime)
  const invoke=(requestKey:string,signal:AbortSignal,active=host)=>active.invoke('smart-bid.dispatch',{
   operationId:page.operationId,registrationId:'SmartBidOperationModule',businessInstanceId:'PROJECT',
   runtimeInstanceId:runtime.instanceId,requestKey,prompt:page.prompt,inputs:page.operationId==='41'?{record:{selectionRef:requestKey}}:page.operationId==='48'?{selectionRef:requestKey}:page.inputs,
  },signal)
  const pending=invoke('FIRST',controller.signal)
  if(during)await expect(pending).rejects.toThrow('SMART_BID_PAGE_ACTION_STALE')
  else{
   const receipt=await pending
   if(!receipt||typeof receipt!=='object'||!('assertCurrent' in receipt)||typeof receipt.assertCurrent!=='function')
    throw Error('Missing receipt guard')
   receipt.assertCurrent()
   await invalidate()
   expect(receipt.assertCurrent).toThrow('SMART_BID_PAGE_ACTION_STALE')
  }
  expect(submit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({requestKey:'FIRST'}),controller.signal)
  if(change==='reload'){
   const error=page.operationId==='51'?'递交请求与本次办理计划不符':'SMART_BID_PAGE_ACTION_SCOPE'
   await expect(invoke('SECOND',new AbortController().signal)).rejects.toThrow(error)
   expect(submit).toHaveBeenCalledOnce()
   const next=prepare('SECOND')
   if(!next)throw Error('Missing new action plan')
   const nextHost=next.createHost(runtime)
   // 新请求使用新入口捕获的目标。
   await expect(invoke('SECOND',new AbortController().signal,nextHost)).resolves.toMatchObject({requestKey:'SECOND'})
   expect(submit).toHaveBeenCalledTimes(2)
  }
 }finally{source.mockRestore();runtime.dispose()}
})

it.each(['missing','other','extra','shared','peer','view','page','reordered'])(
 'matches the prepared action inputs before creating a host (%s)',mode=>{
 const pageId='smart-bid-authoring-page12'
 const companions=['B','A']
 const prepared=preparePublishedSmartBidPageCall({...toolRoute(pageId,'制件与审定'),
  query:{...route.query,additionalScenarioIds:companions}})
 if(!prepared)throw Error('Missing standard action host')
 companions[0]='OTHER'
 const scenarioIds=mode==='missing'?['SPACE','A']:mode==='other'?['SPACE','A','OTHER']
  :mode==='extra'?['SPACE','A','B','OTHER']:['SPACE','A','B']
 const loadScenario=vi.fn(async()=>{throw Error('Unexpected load')})
 const runtime=new PageRuntime({pageId,scenarioIds,mainScenarioId:'SPACE',loadScenario,
  scenarioInputs:mode==='shared'?{SPACE:{...prepared.scenarioInputs['SPACE'],includeClosed:true}}
   :mode==='peer'?{...prepared.scenarioInputs,A:{projectId:'OTHER'}}:prepared.scenarioInputs,
  ...(mode==='view'?{viewInputs:{'A@Orders@default':{limit:0}}}:{}),
  ...(mode==='page'?{nodeInputs:{declarations:{edit:{type:'boolean',fixed:true}},args:{}}}:{}),
 })
 try{
  if(mode==='reordered')expect(prepared.createHost(runtime)).toMatchObject({runtime})
  else expect(()=>prepared.createHost(runtime)).toThrow('SMART_BID_PAGE_ACTION_RUNTIME_CONFLICT')
  expect(loadScenario).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})

it.each(['SPACE',' AUX','',null,['AUX','AUX']].map(additionalScenarioIds=>({additionalScenarioIds})))(
 'rejects invalid companion declarations ($additionalScenarioIds)',({additionalScenarioIds})=>{
 expect(()=>preparePublishedSmartBidPageCall({...toolRoute('smart-bid-authoring-page12','制件与审定'),
  query:{...route.query,additionalScenarioIds}})).toThrow('SMART_BID_PAGE_ACTION_PUBLICATION_REQUIRED')
})

it('preserves auxiliary scenario bindings for standard action pages',()=>{
 const prepared=preparePublishedSmartBidPageCall({...toolRoute('smart-bid-authoring-page12','制件与审定'),
  query:{...route.query,additionalScenarioIds:'AUX'}})
 if(!prepared)throw Error('Missing standard action host')
 const runtime=new PageRuntime({pageId:'smart-bid-authoring-page12',scenarioIds:['SPACE','AUX'],mainScenarioId:'SPACE',
  scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>{throw Error('Host binding cannot load a scenario')}})
 try{expect(prepared.createHost(runtime)).toMatchObject({runtime})}
 finally{runtime.dispose()}
})

it.each([
 {mainScenarioId:'AUX',projectId:'PROJECT',currentUserId:'FIXTURE_USER'},
 {mainScenarioId:'SPACE',projectId:'OTHER',currentUserId:'FIXTURE_USER'},
 {mainScenarioId:'SPACE',projectId:'PROJECT',currentUserId:'OTHER'},
])('rejects a standard action runtime with mismatched $mainScenarioId $projectId $currentUserId',binding=>{
 const prepared=preparePublishedSmartBidPageCall({...toolRoute('smart-bid-authoring-page12','制件与审定'),
  query:{...route.query,additionalScenarioIds:'AUX'}})
 if(!prepared)throw Error('Missing standard action host')
 const runtime=new PageRuntime({pageId:'smart-bid-authoring-page12',scenarioIds:['SPACE','AUX'],mainScenarioId:binding.mainScenarioId,
  scenarioInputs:{SPACE:{projectId:binding.projectId,currentUserId:binding.currentUserId}},
  loadScenario:async()=>{throw Error('Host binding cannot load a scenario')}})
 try{expect(()=>prepared.createHost(runtime)).toThrow('SMART_BID_PAGE_ACTION_RUNTIME_CONFLICT')}
 finally{runtime.dispose()}
})

it('rejects blank command identities on standard action pages',async()=>{
 const prepared=preparePublishedSmartBidPageCall(toolRoute('smart-bid-authoring-page12','制件与审定'))
 if(!prepared)throw Error('Missing standard action host')
 const runtime=new PageRuntime({pageId:'smart-bid-authoring-page12',scenarioIds:['SPACE'],mainScenarioId:'SPACE',
  scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>{throw Error('Invalid command cannot load a scenario')}})
 try{
  const host=prepared.createHost(runtime)
  if(!('invoke' in host))throw Error('Missing standard action invocation')
  await expect(host.invoke('smart-bid.dispatch',{operationId:' ',requestKey:'',prompt:'采用',inputs:{}},
   new AbortController().signal)).rejects.toThrow('SMART_BID_PAGE_ACTION_COMMAND_REQUIRED')
 }finally{runtime.dispose()}
})

it('does not give a different published tool the Page14 deadline host by title',()=>{
 const pageId='another-deadline-tool',scenarioId='DEADLINE_SPACE'
 expect(preparePublishedSmartBidPageCall({path:`/apps/${app}/fixture`,query:{projectId:'PROJECT',scenarioId,deadlineRef:'DEADLINE'},meta:{
  title:'回执与截止核对',type:'config-page',nodeId:'NODE',pageId,blueprintScenarioId:scenarioId,tool:{projectId:app,pageId},
 }})).toBeUndefined()
})

it.each(['exact','wrong-project','invalid-time','invalid-day','cached-view','same-key-successor'] as const)('checks the published Page14 original deadline for %s',async outcome=>{
  const scenarioId='DEADLINE_SPACE',pageId='smart-bid-authoring-page14',projectId='PROJECT',deadlineRef='DEADLINE'
  const time='2026-11-18T10:00:00+08:00'
  const row={id:deadlineRef,projectId:outcome==='wrong-project'?'OTHER':projectId,lotId:'LOT',roundId:'ROUND',
   stageId:'STAGE',subjectId:'ENT',channelId:'PORTAL',cutoffAt:outcome==='invalid-day'?'2026-11-31T10:00:00+08:00':time,
   knownAt:outcome==='invalid-time'?'2026-11-18T10:00:00':time,obligationIds:['O']}
  const named=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
  const dataSet=DataSet.fromJson({scenarioId,tables:{SubmissionReconciliation:{
   modelBinding:{modelId:'DEADLINE_MODEL',modelName:'SubmissionReconciliation'},
   columns:Object.keys(row).map(name=>({name,type:name==='obligationIds'?'object':'string',isPrimaryKey:name==='id'})),
   views:{default:{autoLoad:false},...named.SubmissionReconciliation},
  }}})
  const view=dataSet.getView('SubmissionReconciliation','originalDeadline')
  if(!view)throw Error('Missing original deadline view')
  if(outcome==='cached-view')view.queryConfig={...view.queryConfig,cacheType:'page'}
  const table=new DataSpaceQueryTable({scenarioId,metaName:'SubmissionReconciliation'})
  const successorTime='2026-11-18T12:00:00+08:00'
  const successor={...row,cutoffAt:successorTime,knownAt:successorTime,obligationIds:['SUCCESSOR-ONLY']}
  const resultFor=(record:typeof row)=>new DataSpaceQueryContext({
   identity:table.identity,scope:'fixture',readScope:()=> 'fixture',snapshot:table.applyResult({Result:{
    primaryKeyField:'id',data:{Count:1,Items:[{...record,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]},
   }}),
  })
  const read=vi.fn(async()=>resultFor(outcome==='same-key-successor'?successor:row))
  let releaseOriginal:(()=>void)|undefined
  if(outcome==='same-key-successor')read.mockImplementationOnce(async()=>{
   await new Promise<void>(resolve=>{releaseOriginal=resolve})
   return resultFor(row)
  })
  const save=vi.fn(async()=>{throw Error('NO_DEADLINE_WRITE')})
  view.bindQueryExecutor({save,executeQuery:read})
  const tool=new PageTool({pageId})
  const text=await readFile(resolve('src/views/features/application/smart-bid/authoring/page14/rule.json'),'utf8')
  tool.hydrateFileText('rule.json',text)
  tool.markLoaded()
  const path=`/apps/${app}/fixture`,query={projectId,scenarioId,deadlineRef}
  const entry=preparePublishedSmartBidPageCall({path,query,meta:{
   title:'签署与递交',type:'config-page',nodeId:'NODE',pageId,blueprintScenarioId:scenarioId,tool:{projectId:app,pageId},
  }})
  if(!entry)throw Error('Missing published deadline host')
  const runtime=new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
   scenarioInputs:entry.scenarioInputs,loadScenario:async()=>dataSet})
  try{
   await runtime.load()
   expect(text).toContain('"command":"content.submission.readDeadline"')
   registerAllRenderers()
   const router=createRouter({history:createMemoryHistory(),routes:[{path,component:defineComponent({render:()=>h('div')})}]})
   await router.push({path,query})
   await router.isReady()
   const previous={...config.global.stubs},stubs={...previous}
   for(const name of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[name]
   config.global.stubs=stubs
   const alert=vi.fn(async(_text:string,_title?:string)=>undefined),error=vi.fn(),onError=vi.fn()
   const wrapper=mount(SparkPageRenderer,{attachTo:document.body,props:{pageRuntime:runtime,host:entry.createHost(runtime),
    messageService:{success:vi.fn(),error,warning:vi.fn(),info:vi.fn()},confirmService:{alert,confirm:async()=>true},
    routeSnapshot:{path,fullPath:router.currentRoute.value.fullPath,name:null,params:{},query,hash:''},onError},
    global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
   try{
    await flushPromises()
    expect(onError).not.toHaveBeenCalled()
    const button=wrapper.findAll('button').find(item=>item.text()==='核对截止有效组合')
    if(!button)throw Error('The original deadline button is missing')
    await button.trigger('click')
    if(outcome==='same-key-successor'){
     await vi.waitFor(()=>expect(releaseOriginal).toBeTypeOf('function'))
     try{
      await view.refresh()
      expect(read).toHaveBeenCalledTimes(2)
      expect(view.rows[0]).toMatchObject({id:deadlineRef,projectId,cutoffAt:successorTime,obligationIds:['SUCCESSOR-ONLY']})
      expect(alert).not.toHaveBeenCalled()
     }finally{releaseOriginal?.()}
    }
    await vi.waitFor(()=>expect(alert.mock.calls.length+error.mock.calls.length).toBe(1))
    if(outcome==='same-key-successor'){
     expect.soft(alert.mock.calls.map(([message])=>message)).not.toEqual(
      expect.arrayContaining([expect.stringContaining(successorTime)]))
     expect.soft(alert).not.toHaveBeenCalled()
     expect.soft(error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('SUBMISSION_DEADLINE_READ_STALE'))
     alert.mockClear()
     error.mockClear()
     await button.trigger('click')
     await vi.waitFor(()=>expect(alert).toHaveBeenCalledTimes(1))
     expect(JSON.parse(alert.mock.calls[0]?.[0]??'null')).toMatchObject({
      deadlineRef,cutoffAt:successorTime,knownAt:successorTime,obligationIds:['SUCCESSOR-ONLY'],
     })
     expect(error).not.toHaveBeenCalled()
     expect(state.forwarded).not.toHaveBeenCalled()
    }else if(outcome==='exact'){
     expect(error).not.toHaveBeenCalled()
     expect(alert).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('渠道回执与义务履行证据待核'),'截止有效组合')
     expect(JSON.parse(alert.mock.calls[0]?.[0]??'null')).toMatchObject({
      status:'UNKNOWN',deadlineRef,scope:{projectId,lotId:'LOT',subjectId:'ENT',channelId:'PORTAL'},roundId:'ROUND',
      stageId:'STAGE',cutoffAt:time,knownAt:time,obligationIds:['O'],
     })
    }else{
     expect(alert).not.toHaveBeenCalled()
     const code={
      'wrong-project':'SUBMISSION_DEADLINE_READ_SCOPE',
      'invalid-time':'SUBMISSION_RECONCILIATION_TIME',
      'invalid-day':'SUBMISSION_RECONCILIATION_TIME',
      'cached-view':'SUBMISSION_DEADLINE_VIEW_REQUIRED',
     }[outcome]
     expect(error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(code))
    }
   }finally{wrapper.unmount();config.global.stubs=previous}
   if(outcome!=='cached-view')expect(view.queryContext).toMatchObject({projectId,deadlineRef})
   const expectedReads={'cached-view':0,'same-key-successor':3,exact:1,'wrong-project':1,'invalid-time':1,'invalid-day':1}
   expect(read).toHaveBeenCalledTimes(expectedReads[outcome])
   expect(save).not.toHaveBeenCalled()
  }finally{runtime.dispose()}
})

it.each([{operationId:'60',action:'ENABLE'}, {operationId:'61',action:'DISABLE'}] as const)(
 'passes the original Page19 cancellation signal into operation $operationId',async ({operationId,action})=>{
  const select=vi.spyOn(page19Target,'preparePublishedConfigurationReleaseCall').mockReturnValue(undefined)
  const submit=vi.fn<page19ActionSource.SmartBidPageActionSubmit>(async()=>({}))
  const source=vi.spyOn(page19ActionSource,'createSmartBidPageActionSubmit').mockReturnValue(submit)
  const pageId='smart-bid-configuration-page19',scenarioId='SPACE',projectId='PROJECT'
  const tool=new PageTool({pageId})
  const runtime=new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
   loadScenario:async()=>DataSet.fromJson({scenarioId,tables:{}})})
  try{
   preparePublishedSmartBidPageCall({path:`/apps/${app}/fixture`,query:{projectId,scenarioId},meta:{
    title:'配置编审与启用',type:'config-page',nodeId:'NODE',pageId,blueprintScenarioId:scenarioId,tool:{projectId:app,pageId},
   }})
   const bind=select.mock.calls[0]?.[2]
   if(!bind)throw Error('Missing the production release binding')
   const assertCurrent=()=>undefined
   const binding=bind(runtime,{projectId,scenarioId,assertCurrent})
   const scope={kind:'recipe',key:'RECIPE',scopeId:projectId}
   const common={...scope,authorityRef:'AUTHORITY',decisionRef:'DECISION',assertCurrent}
   const version={versionId:'VERSION',digest:'a'.repeat(64)}
   const decision=action==='ENABLE'
    ? {...common,action,candidate:version,typeCheckRef:'TYPE',closureCheckRef:'CLOSURE',reviewRef:'REVIEW'}
    : {...common,action,original:version,effectiveAt:'2026-11-27T10:00:00Z',stopScope:'NEW_SELECTION' as const}
   const prepared=await prepareConfigurationRelease(scope,{requestKey:'REQUEST',expectedPointerVersion:'POINTER'},decision)
   const controller=new AbortController()
   controller.abort()
   const callback=action==='ENABLE'?binding.submitEnable:binding.submitDisable
   if(!callback)throw Error('Missing the configured production operation')
   await callback(prepared,controller.signal)
   expect(submit).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({operationId,requestKey:'REQUEST',inputs:prepared.record}),controller.signal)
  }finally{runtime.dispose();source.mockRestore();select.mockRestore()}
 })

// Append below the existing Page19 cancellation cases in smart-bid-page-call.test.ts.
// Existing suite owns the isolated login, SSE bridge, renderer imports and cleanup.
it.each((['ENABLE','DISABLE'] as const).flatMap(action =>
 ['empty','interrupted','mismatched','confirmed'].map(mode => ({action,mode}))))(
 'requires original command evidence from the published Page19 $action button for $mode',
 async ({action,mode}) => {
  registerAllRenderers()
  state.mode=mode
  const {configurationChannelReadView,configurationVersionReadView}=await import(
   '@/views/features/application/smart-bid/configuration/configuration-channel-reader')
  const scenarioId='SPACE',projectId='PROJECT',pageId='smart-bid-configuration-page19'
  const enabling=action==='ENABLE',operationId=enabling?'60':'61'
  const scope={kind:'template',key:'PROPOSAL',scopeId:projectId}
  const version={versionId:'VERSION',digest:'a'.repeat(64)}
  const channel={id:'CHANNEL',kind:scope.kind,key:scope.key,scope:'PROJECT',scopeId:projectId,
   version:'P1',state:'ACTIVE',hash:version.digest}
  const immutable={id:'ORIGINAL',kind:scope.kind,key:scope.key,version:version.versionId,hash:version.digest}
  const query={scenarioId,projectId,configurationKind:scope.kind,configurationKey:scope.key,
   configurationVersionId:version.versionId,candidateRequestKey:'REQUEST',disableRequestKey:'REQUEST',disableDecisionRef:'DECISION'}
  const dataSet=DataSet.fromJson({scenarioId,tables:{
   ConfigChannel:{modelBinding:{modelName:'ConfigChannel',modelId:'CHANNEL-MODEL'},
    columns:Object.keys(channel).map(name=>({name,isPrimaryKey:name==='id'})),
    views:{default:{},currentChannel:configurationChannelReadView('id')}},
   ConfigVersion:{modelBinding:{modelName:'ConfigVersion',modelId:'VERSION-MODEL'},
    columns:Object.keys(immutable).map(name=>({name,isPrimaryKey:name==='id'})),
    views:{default:{},originalVersion:configurationVersionReadView('id')}},
  }})
  const refusedSave=vi.fn(async()=>{throw Error('No metadata save is allowed in this fixture')})
  for(const [model,viewName,row] of [
   ['ConfigChannel','currentChannel',channel],['ConfigVersion','originalVersion',immutable],
  ] as const){
   const view=dataSet.getView(model,viewName)
    if(!view)throw Error(`Missing ${model}@${viewName}`)
   const table=new DataSpaceQueryTable({scenarioId,metaName:model})
   view.bindQueryExecutor({save:refusedSave,executeQuery:async()=>new DataSpaceQueryContext({
    identity:table.identity,scope:model,readScope:()=>model,snapshot:table.applyResult({Result:{
     primaryKeyField:'id',data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]},
    }}),
   })})
  }
  const resource={resourceType:'command' as const,resourceId:'smart-bid:action'}
  const command=ensureDataSetResourceView({dataSet,tableName:'SmartBidAction',resource,
   columns:[{name:'commandId',primary:true},...['operationId','registrationId','businessInstanceId',
    'runtimeInstanceId','requestKey','prompt','receiptRef'].map(name=>({name})),{name:'inputs',type:'json'}]})
  let markDispatched!: () => void
  const dispatched = new Promise<void>(resolve => { markDispatched = resolve })
  let returnReceipt!: () => void
  const receiptReady = new Promise<void>(resolve => { returnReceipt = resolve })
  const submit=vi.fn(async(row:DataRow)=>{
   markDispatched()
   await receiptReady
   return {...row,receiptRef:'COMMAND-RECEIPT',...(mode==='mismatched'?{requestKey:'ANOTHER-REQUEST'}:{})}
  })
  bindDataSetCommandSubmit(command,{resource,guard:()=>{},createKey:()=>'ORIGINAL-COMMAND',
   inputFields:['operationId','registrationId','businessInstanceId','runtimeInstanceId','requestKey','prompt','inputs'],
   submit,verify:async()=>undefined})
  vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>{
   const pathname=new URL(input instanceof Request?input.url:String(input),globalThis.location.href).pathname
   if(!pathname.startsWith('/dts-class-model/'))throw Error('External fetch refused by local fixture')
   return new Response(await readFile(resolve('generated',pathname.slice(1)),'utf8'),{
    headers:{'Content-Type':'application/json'},
   })
  }))
  const tool=new PageTool({pageId})
  for(const filename of ['rule.json','script.js','style.css'] as const)
   tool.hydrateFileText(filename,await readFile(resolve('src/views/features/application/smart-bid/configuration/page19',filename),'utf8'))
  tool.markLoaded()
   const path=`/apps/${app}/fixture`
  const original=page19Target.preparePublishedConfigurationReleaseCall
  const binding=vi.spyOn(page19Target,'preparePublishedConfigurationReleaseCall').mockImplementation(
   (route,entry,bind)=>original(route,entry,(runtime,target)=>{
    const configured=bind(runtime,target)
    const trusted={...scope,decisionRef:'DECISION',authorityRef:'AUTHORITY',assertCurrent:target.assertCurrent}
    return {...configured,
     readCandidate:async()=>({decision:{...trusted,action:'ENABLE',candidate:version,typeCheckRef:'TYPE',
      closureCheckRef:'CLOSURE',reviewRef:'REVIEW'},pointer:{...scope,pointerVersion:'P1',version,assertCurrent:target.assertCurrent}}),
     readDisableDecision:async()=>({decision:{...trusted,action:'DISABLE',original:version,
      effectiveAt:'2026-11-27T10:00:00Z',stopScope:'NEW_SELECTION'}}),
    }
   }))
  const previous={...config.global.stubs},stubs={...previous}
  let runtime:PageRuntime|undefined
  let cleanupMount:(()=>void)|undefined
  try{
   const entry=preparePublishedSmartBidPageCall({path,query,meta:{title:'配置编审与启用',type:'config-page',
    nodeId:'NODE',pageId,blueprintScenarioId:scenarioId,tool:{projectId:app,pageId}}})
   if(!entry)throw Error('Missing published Page19 entry')
   runtime=new PageRuntime({tool,scenarioIds:[scenarioId],mainScenarioId:scenarioId,
    scenarioInputs:entry.scenarioInputs,loadScenario:async()=>dataSet})
   await runtime.load()
   const host=entry.createHost(runtime)
   // Build the independent literal command the mock LLM sends to the real action owner.
   const inputs={...scope,requestKey:'REQUEST',expectedPointerVersion:'P1',action,decisionRef:'DECISION',
    authorityRef:'AUTHORITY',version,...(enabling
     ?{targetState:'ENABLED',typeCheckRef:'TYPE',closureCheckRef:'CLOSURE',reviewRef:'REVIEW'}
     :{targetState:'DISABLED',effectiveAt:'2026-11-27T10:00:00Z',stopScope:'NEW_SELECTION'})}
   state.script=`return await this.dispatchOperation(${JSON.stringify({operationId,
    registrationId:'SmartBidOperationModule',businessInstanceId:projectId,runtimeInstanceId:runtime.call.instanceId,
    requestKey:'REQUEST',prompt:enabling?'启用已编审配置版本':'停用已编审配置版本',inputs})})`
   const router=createRouter({history:createMemoryHistory(),routes:[{path,component:defineComponent({render:()=>h('div')})}]})
   await router.push({path,query})
   await router.isReady()
   for(const key of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[key]
   config.global.stubs=stubs
   const {observed,messages}=captureActionFeedback(),onError=vi.fn()
   const wrapper=mount(SparkPageRenderer,{attachTo:document.body,props:{pageRuntime:runtime,host,messageService:messages,
    routeSnapshot:{path,fullPath:router.currentRoute.value.fullPath,name:null,params:{},query,hash:''},onError},
    global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
   cleanupMount=()=>wrapper.unmount()
   await flushPromises()
   expect(onError).not.toHaveBeenCalled()
   await command.refresh()
   const button=wrapper.findAll('button').find(item=>item.text()===(enabling?'提交启用请求':'提交停用请求'))
   if(!button)throw Error('Missing published Page19 submission button')
   await button.trigger('click')
   if(mode==='confirmed'||mode==='mismatched'){
    await dispatched
    expect(submit.mock.calls[0]?.[0]).toMatchObject({operationId,requestKey:'REQUEST',inputs})
    expect(messages.success).not.toHaveBeenCalled()
    expect(messages.error).not.toHaveBeenCalled()
    returnReceipt()
   }
   await observed
   await flushPromises()
   expect(messages.success.mock.calls.length+messages.error.mock.calls.length).toBe(1)
   expect(state.sent).toBe(true)
   expect(refusedSave).not.toHaveBeenCalled()
   expect(submit).toHaveBeenCalledTimes(mode==='confirmed'||mode==='mismatched'?1:0)
   if(mode==='confirmed'){
    expect(messages.success).toHaveBeenCalledExactlyOnceWith(enabling?'配置启用请求已提交':'配置停用请求已提交')
    expect(messages.error).not.toHaveBeenCalled()
   }else{
    expect(messages.success).not.toHaveBeenCalled()
    expect(messages.error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(mode==='interrupted'?'回传中断':'原业务回执'))
   }
  }finally{returnReceipt();cleanupMount?.();runtime?.dispose();binding.mockRestore();config.global.stubs=previous}
 })

it('does not use the application as the project for page 13 recovery or explicit workspace calls',async()=>{
 const pageId='smart-bid-authoring-page13'
 const prepared=preparePublishedSmartBidPageCall({...toolRoute(pageId,'普通菜单'),query:{}})
 if(!prepared)throw Error('Missing ordinary Page13 host')
 expect.soft(prepared.scenarioInputs['SPACE']).not.toHaveProperty('projectId')
 const runtime=new PageRuntime({pageId,scenarioIds:['SPACE'],mainScenarioId:'SPACE',scenarioInputs:prepared.scenarioInputs,
  loadScenario:async()=>{throw Error('UNEXPECTED_LOAD')}})
 try{
  const host=prepared.createHost(runtime)
  if(!('invoke' in host))throw Error('Missing Page13 invocation')
  await expect.soft(host.invoke('content.submission.readOriginal',{
   requestKey:'REQUEST',attemptRef:'ATTEMPT',requestDigest:'a'.repeat(64),
  },new AbortController().signal)).rejects.toThrow('SMART_BID_PAGE_ACTION_PROJECT_REQUIRED')
 }finally{runtime.dispose()}
 for(const toolId of ['smart-bid-authoring-page14','smart-bid-knowledge-page16','smart-bid-knowledge-page17','smart-bid-authoring-page18']){
  expect.soft(()=>preparePublishedSmartBidPageCall({...toolRoute(toolId,'项目办理'),query:{scenarioId:'SPACE'}})).toThrow()
 }
})

it.each([
 {page:'authoring-page12',id:'41',query:{signedRegistrationRef:'K'},inputs:{record:{selectionRef:'K'}}},
 {page:'authoring-page12',id:'41',query:{paperRegistrationRef:'K'},inputs:{record:{selectionRef:'K'}}},
 {page:'authoring-page13',id:'46',query:{signatureSelectionRef:'K'},inputs:{selectionRef:'K'}},
 {page:'authoring-page13',id:'48',query:{freezeSelectionRef:'K'},inputs:{selectionRef:'K'}},
 {page:'authoring-page13',id:'49',query:{packingSelectionRef:'K'},inputs:{selectionRef:'K'}},
 {page:'collaboration-page15',id:'43',query:{findingRegistrationKey:'K',findingCheckRef:'C'},inputs:{checkRef:'C'}},
 {page:'collaboration-page15',id:'44',query:{recheckRequestKey:'K',findingId:'F',expectedFindingVersion:'V'},
  inputs:{findingId:'F',expectedFindingVersion:'V'}},
])('dispatches only the bound $id action and target of $page',async({page,id,query,inputs})=>{
 const pageId=`smart-bid-${page}`
 const entry=preparePublishedSmartBidPageCall({...toolRoute(pageId,'业务办理'),query:{...route.query,...query}})
 if(!entry)throw Error('Missing action entry')
 const runtime=new PageRuntime({pageId,mainScenarioId:'SPACE',scenarioIds:['SPACE'],scenarioInputs:entry.scenarioInputs,
  loadScenario:async()=>DataSet.fromJson({scenarioId:'SPACE',tables:{}})})
 const submit=vi.fn<page19ActionSource.SmartBidPageActionSubmit>(async action=>({state:'ACTION_APPLIED',requestKey:action.requestKey}))
 const mock=vi.spyOn(page19ActionSource,'createSmartBidPageActionSubmit').mockReturnValue(submit)
 try{
  await runtime.load()
  const host=entry.createHost(runtime)
  const invoke=(operationId:string,requestKey:string,values:Record<string,unknown>)=>host.invoke('smart-bid.dispatch',
   {operationId,requestKey,prompt:'办理',inputs:values,registrationId:'SmartBidOperationModule',
    businessInstanceId:'PROJECT',runtimeInstanceId:runtime.instanceId},new AbortController().signal)
  for(const call of [()=>invoke(id,'OTHER',inputs),()=>invoke(id,'K',{...inputs,extra:'OTHER'}),
   ()=>invoke(id,'K',{}),()=>invoke('51','K',{attemptRef:'SEND'})]){
   await expect.soft(call()).rejects.toThrow()
  }
  expect.soft(submit).not.toHaveBeenCalled()
  await expect(invoke(id,'K',inputs)).resolves.toMatchObject({operationId:id,requestKey:'K'})
  expect(submit).toHaveBeenCalledOnce()
 }finally{mock.mockRestore();runtime.dispose()}
})

it.each([
 {ids:['PEER','SPACE'],main:undefined,valid:false},
 {ids:['PEER','SPACE'],main:'PEER',valid:false},
 {ids:['PEER'],main:undefined,valid:false},
 {ids:[],main:undefined,valid:false},
 {ids:['PEER','SPACE'],main:'SPACE',valid:true},
 {ids:['SPACE'],main:undefined,valid:true},
])('binds actions only to the declared scenario in $ids with main $main',({ids,main,valid})=>{
 const runtime=new PageRuntime({pageId:'PAGE',scenarioIds:ids,...(main?{mainScenarioId:main}:{}),loadScenario:async()=>{throw Error('NO_LOAD')}})
 try{
  const bind=()=>page19ActionSource.createSmartBidPageActionSubmit(runtime,{projectId:'PROJECT',scenarioId:'SPACE',assertCurrent:()=>{}})
  if(valid)expect(bind()).toBeTypeOf('function')
  else expect(bind).toThrow('SMART_BID_PAGE_ACTION_SCENARIO_CONFLICT')
 }finally{runtime.dispose()}
})

it.each(ordinaryPublishedTools)('keeps the generated %s menu separate from a business call',pageId=>{
 const published=toolRoute(pageId,'正式工具')
 const nodeId='NODE'
 const path=buildApplicationPath({projectId:applicationId},buildConfigPageNavigationPath(nodeId))
 const entry={...published,path,meta:{...published.meta,nodeId}}
 const scenario={scenarioId:'SPACE'}
 expect(preparePublishedSmartBidPageCall({...entry,query:scenario})).toBeUndefined()
 for(const query of [{...scenario,requestKey:'K'},{...scenario,projectId:''},{scenarioId:'OTHER'}]){
  expect(()=>preparePublishedSmartBidPageCall({...entry,query})).toThrow()
 }
 expect(()=>preparePublishedSmartBidPageCall({...entry,meta:{...entry.meta,nodeId:'OTHER'},query:scenario})).toThrow()
 expect(preparePublishedSmartBidPageCall({...entry,query:{...scenario,projectId:'P'}}))
  .toMatchObject({scenarioInputs:{SPACE:{projectId:'P'}}})
})

it('rejects a changed Page13 handoff before resolving any request view',async()=>{
 const pageId='smart-bid-authoring-page13'
 const original={attemptRef:'ATTEMPT',requestKey:'REQUEST',requestDigest:'a'.repeat(64)}
 const query={...route.query,...original}
 const entry=preparePublishedSmartBidPageCall({...toolRoute(pageId,'原办理'),query})
 if(!entry)throw Error('Missing recovery entry')
 const runtime=new PageRuntime({pageId,mainScenarioId:'SPACE',scenarioIds:['SPACE'],scenarioInputs:entry.scenarioInputs,
  loadScenario:async()=>DataSet.fromJson({scenarioId:'SPACE',tables:{}})})
 try{
  await runtime.load()
  const host=entry.createHost(runtime)
  const resolveView=vi.spyOn(runtime,'resolveView')
  query.requestKey='OTHER'
  for(const change of [{requestKey:'OTHER'},{attemptRef:'OTHER'},{requestDigest:'b'.repeat(64)},{projectId:'OTHER'}]){
   await expect.soft(host.invoke('content.submission.readOriginal',{...original,...change},
    new AbortController().signal)).rejects.toThrow('SMART_BID_ORIGINAL_REQUEST_SCOPE')
  }
  expect(resolveView).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})

const partialHosts=[
 {pageId:'smart-bid-authoring-page12',directory:'authoring/page12',count:10,
  keys:'reviewSelectionRef platformObservationRef fileObservationRef paperObservationRef productionSelectionRef exportRegistrationRef signedRegistrationRef paperRegistrationRef',
  ready:['回读纸件实填值','提交签后件登记','提交纸件登记']},
 {pageId:'smart-bid-authoring-page13',directory:'authoring/page13',count:13,
  keys:'attemptRef requestKey requestDigest freezeSelectionRef packingSelectionRef signatureSelectionRef originalSignatureRef plannedAttemptRef plannedRequestKey packageId packingRequestRef paperPackingSelectionRef paperPackageId paperPackingRequestRef',
  ready:['回查原递交请求','提交冻结','提交电子封装','提交签署办理','提交递交或撤回']},
 {pageId:'smart-bid-collaboration-page15',directory:'collaboration/tasks/page15',count:5,
  keys:'findingCheckRef findingRegistrationKey findingId expectedFindingVersion recheckRequestKey',
  ready:['提交问题或检查覆盖登记','提交问题复验']},
 {pageId:'smart-bid-configuration-page19',directory:'configuration/page19',count:6,
  keys:'configurationKind configurationKey releaseRequestKey releaseRequestDigest configurationVersionId configurationVersionDigest releaseAction expectedPointerVersion candidateRequestKey disableRequestKey disableDecisionRef',
  ready:['读取当前配置指针','查询原启停结果']},
]

it.each(partialHosts)('enables only bound commands on published $pageId',async({pageId,directory,keys,count,ready})=>{
 const query=Object.fromEntries(keys.split(' ').map(key=>[key,key]))
 await withPublishedButtons({pageId,directory,query},buttons=>{
  expect(buttons).toHaveLength(count)
  expect(buttons.filter(button=>!button.element.disabled).map(button=>button.text())).toEqual(ready)
  expect(state.forwarded).not.toHaveBeenCalled()
 })
})

const original={requestKey:'ORIGINAL',attemptRef:'FIRST',requestDigest:'original-proof'}
const plan={plannedRequestKey:'NEXT',plannedAttemptRef:'SECOND'}
const noRepeatCases=[
 {caseName:'repeated original request key',query:{...original,requestKey:['ORIGINAL','ORIGINAL'],...plan,plannedRequestKey:'ORIGINAL'},read:false},
 {caseName:'different original attempts',query:{...original,attemptRef:['FIRST','OTHER'],...plan,plannedAttemptRef:'FIRST'},read:false},
 {caseName:'missing attempt on recovery',query:{requestKey:'ORIGINAL',requestDigest:'original-proof',...plan},read:false},
 {caseName:'empty original digest',query:{...original,requestDigest:'',...plan},read:false},
 {caseName:'same attempt on a new key',query:{...original,...plan,plannedAttemptRef:'FIRST'},read:true},
 {caseName:'same key on a new attempt',query:{...original,...plan,plannedRequestKey:'ORIGINAL'},read:true},
]
it.each(noRepeatCases)('does not submit a recovery link with $caseName',async({query,read})=>{
 const submit=vi.fn<page19ActionSource.SmartBidPageActionSubmit>(async action=>({state:'ACTION_APPLIED',requestKey:action.requestKey}))
 const mock=vi.spyOn(page19ActionSource,'createSmartBidPageActionSubmit').mockReturnValue(submit)
 try{
  await withPublishedButtons({pageId:'smart-bid-authoring-page13',directory:'authoring/page13',
   query:{...query,freezeSelectionRef:'INDEPENDENT',plannedWithdrawalTarget:'PREVIOUS'}},async (buttons,host)=>{
   const send=buttons.find(button=>button.text()==='提交递交或撤回')
   if(!send)throw Error('Missing dispatch button')
   expect.soft(send.element.disabled).toBe(true)
   expect.soft(buttons.some(button=>button.text()==='回查原递交请求')).toBe(read)
   expect(buttons.find(button=>button.text()==='提交冻结')?.element.disabled).toBe(false)
   await send.trigger('click')
   await flushPromises()
   expect.soft(submit).not.toHaveBeenCalled()
   await expect.soft(host.invoke('smart-bid.dispatch',{operationId:'51',requestKey:query.plannedRequestKey,
    prompt:'办理递交或撤回',inputs:{attemptRef:query.plannedAttemptRef,combinedWithdrawalTarget:'PREVIOUS'}},new AbortController().signal)).rejects.toThrow('原递交请求')
   expect(submit).not.toHaveBeenCalled()
  })
 }finally{mock.mockRestore()}
})

it('prepares published page 04 from the authenticated enterprise and keeps unbound authority pages ordinary',async()=>{
 const pageId='smart-bid-authority-page04'
 const published={...toolRoute(pageId,'企业身份与代表授权'),query:{scenarioId:'SPACE'}}
 expect(preparePublishedSmartBidPageCall({...toolRoute(pageId,'普通菜单'),query:{}})).toBeUndefined()
 expect(()=>preparePublishedSmartBidPageCall({...published,query:{...published.query,enterpriseId:'OTHER'}}))
  .toThrow('BID_AUTHORITY_PUBLICATION_SCOPE')
 expect(()=>preparePublishedSmartBidPageCall({...published,query:{...published.query,projectId:'PROJECT'}}))
  .toThrow('BID_AUTHORITY_PUBLICATION_SCOPE')
 const prepared=preparePublishedSmartBidPageCall(published)
 if(!prepared)throw Error('Missing published Page04 host')
 expect(prepared.scenarioInputs).toEqual({SPACE:{currentUserId:'FIXTURE_USER'}})
 const runtime=new PageRuntime({pageId,scenarioIds:['SPACE'],mainScenarioId:'SPACE',
  scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>new DataSet({scenarioId:'SPACE',dataSetName:'SPACE',tables:{}})})
 try{
  await runtime.load()
  const host=prepared.createHost(runtime)
  if(!('invoke' in host))throw Error('Missing Page04 invocation')
  await expect(host.invoke('authority.grant.readRegistration',{
   grantId:'GRANT',requestKey:'REQUEST',requestDigest:'a'.repeat(64),
  },new AbortController().signal)).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(()=>host.invoke('authority.grant.register',{},new AbortController().signal))
   .toThrow('AUTHORITY_GRANT_COMMAND_CONTRACT_UNAVAILABLE')
 }finally{runtime.dispose()}
 for(const unbound of ['smart-bid-authority-page05','smart-bid-authority-page07','smart-bid-collaboration-page08',
  'smart-bid-followup-page09','smart-bid-response-page10']){
  expect(preparePublishedSmartBidPageCall({...toolRoute(unbound,'未绑定页'),query:{scenarioId:'SPACE',projectId:'PROJECT'}}))
   .toBeUndefined()
 }
})

it('prepares published page 06 from the authenticated enterprise and current project',async()=>{
 const pageId='smart-bid-authority-page06'
 const published={...toolRoute(pageId,'资料用途授权'),query:{scenarioId:'SPACE',projectId:'PROJECT'}}
 expect(preparePublishedSmartBidPageCall({...toolRoute(pageId,'普通菜单'),query:{}})).toBeUndefined()
 expect(()=>preparePublishedSmartBidPageCall({...toolRoute(pageId,'项目办理'),query:{scenarioId:'SPACE'}}))
  .toThrow('CONTENT_REVIEW_PUBLICATION_IDENTITY_CONFLICT')
 expect(()=>preparePublishedSmartBidPageCall({...published,query:{...published.query,enterpriseId:'OTHER'}}))
  .toThrow('BID_AUTHORITY_PUBLICATION_SCOPE')
 const prepared=preparePublishedSmartBidPageCall(published)
 if(!prepared)throw Error('Missing published Page06 host')
 expect(prepared.scenarioInputs).toEqual({SPACE:{projectId:'PROJECT',currentUserId:'FIXTURE_USER'}})
 const runtime=new PageRuntime({pageId,scenarioIds:['SPACE'],mainScenarioId:'SPACE',
  scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>new DataSet({scenarioId:'SPACE',dataSetName:'SPACE',tables:{}})})
 try{
  await runtime.load()
  const host=prepared.createHost(runtime)
  if(!('invoke' in host))throw Error('Missing Page06 invocation')
  await expect(host.invoke('authority.resourceUse.readRegistration',{
   sourceEnterpriseId:'ORG',recipientEnterpriseId:'ORG',applicationRef:'APP',
   resourceVersionId:'VER',decisionChainId:'CHAIN',requestKey:'REQUEST',requestDigest:'a'.repeat(64),
  },new AbortController().signal)).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(()=>host.invoke('authority.resourceUse.register',{},new AbortController().signal))
   .toThrow('RESOURCE_USE_COMMAND_CONTRACT_UNAVAILABLE')
 }finally{runtime.dispose()}
})

type PublishedButtonCall=Readonly<{pageId:string;directory:string;query:Record<string,string|string[]>}>
async function withPublishedButtons({pageId,directory,query}:PublishedButtonCall,
 inspect:(buttons:DOMWrapper<HTMLButtonElement>[],host:PageCommandHost)=>void|Promise<void>){
 registerAllRenderers()
 const scenarioId='D3BBA1F0780056C837AC35E9825CAD5A',nodeId='AUTHORIZED-NODE'
 const tool={projectId:applicationId,pageId}
 const path=`/apps/${applicationId}/__page/${nodeId}`
 const item={id:nodeId,title:'办理',itemKind:'page' as const,path,tool,blueprintScenarioId:scenarioId}
 const router=createRouter({history:createMemoryHistory(),routes:[{path,component:SparkPageRenderer,
  meta:{type:'config-page',nodeId,pageId,tool,blueprintScenarioId:scenarioId,title:item.title},
 }]})
 const location=router.resolve({path,query:{projectId:'PROJECT',scenarioId,...query}})
 await router.push(location.fullPath)
 const files=await Promise.all((['rule.json','script.js','style.css'] as const).map(async fileName=>({
  fileName,version:1,text:await readFile(resolve('src/views/features/application/smart-bid',directory,fileName),'utf8'),
 })))
 const manifest=await createPageToolPublicationManifest({pageId,files,
  pagedata:[{scenarioId,version:1,sourceRevision:'scene-v1',text:JSON.stringify({scenarioId,tables:{}})}],
 })
 const pool=new PageRuntimePool({pageComponent:SparkPageRenderer,preparePageCall:preparePublishedSmartBidPageCall,
  readPageFile:undefined,resolvePageNavigationReceipt:async()=>({state:'READY',files,assertCurrent(){},
   publication:{manifest,publicationRef:'r=1;s=1;t=1;m=1',assertCurrent(){}}}),
  loadScenario:async()=>new DataSet({scenarioId,dataSetName:scenarioId,tables:{}}),
  readNavTree:()=>({title:'投标',childPlacement:'header',items:[item]}),refreshRoutes:async()=>{}})
 const previous=config.global.stubs,stubs={...previous}
 for(const key of ['SparkComponentRenderer','spark-component-renderer','el-button'])delete stubs[key]
 try{
  const route=router.currentRoute.value
  await pool.getPageRuntime(route)?.load()
  const view=pool.getPageRuntimeView(route)
  if(!view)throw Error('Missing published page')
  config.global.stubs=stubs
  const wrapper=mount(view,{global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  try{
   await flushPromises()
   const host=wrapper.getComponent(SparkPageRenderer).props('host')
   if(!host)throw Error('Missing published host')
   await inspect(wrapper.findAll('button'),host)
  }finally{wrapper.unmount()}
 }finally{config.global.stubs=previous;pool.disposePageRuntimes()}
}
