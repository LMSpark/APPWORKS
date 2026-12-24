import {expect,it,vi} from 'vitest'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {preparePublishedContentAuthoringCall,resolveContentAuthoringTarget,resolvePublishedContentAuthoringTarget,type ContentAuthoringRoute} from '@/views/features/application/smart-bid/authoring/ui/entry/content-authoring-target'
import type {DataViewKey} from '@spark-appworks/spark-data'
import {preparePublishedAuthorityGrantCall,preparePublishedResourceVersionCall,preparePublishedResourceUseCall,preparePublishedBidHandoffCall,preparePublishedTenderFollowupCall,preparePublishedBidResponseCall,preparePublishedResourceAllocationCall,preparePublishedConfigurationReleaseCall,preparePublishedBidClassModelCatalogCall,preparePublishedKnowledgeDirectoryCall,preparePublishedBidFindingsCall,preparePublishedContentDeadlineCall,preparePublishedContentReviewCall,preparePublishedContentSubmissionCall} from '@/views/features/application/smart-bid/authoring/ui/entry/content-review-target'

const auth=vi.hoisted(()=>({token:'SESSION',appId:'D8490EC99436A8B9AFDE205BE3153802',enterpriseId:'ORG'}))
vi.mock('@/platform-adapters/lowcode-http',()=>({lowcodeApi:{
 session:{get:()=>({identity:{userId:'ACTOR',enterpriseId:auth.enterpriseId},enterprise:{id:auth.enterpriseId}})},
 readRequestScope:()=>({token:auth.token,headers:{'X-AppId':auth.appId}}),
}}))

const app='D8490EC99436A8B9AFDE205BE3153802',space='D3BBA1F0780056C837AC35E9825CAD5A'
const route=():ContentAuthoringRoute=>({path:`/apps/${app}/features/application/smart-bid/authoring/entry/content-authoring-page`,
 meta:{type:'config-page',nodeId:'NAV11',pageId:'TOOL11',tool:{projectId:app,pageId:'TOOL11'}},query:{scenarioId:space,projectId:'P',draftId:'D'}})
it.each([
 {number:6,prepareCall:preparePublishedResourceUseCall},
 {number:7,prepareCall:preparePublishedResourceAllocationCall},
 {number:8,prepareCall:preparePublishedBidHandoffCall},
 {number:9,prepareCall:preparePublishedTenderFollowupCall},
 {number:10,prepareCall:preparePublishedBidResponseCall},
 {number:12,prepareCall:preparePublishedContentReviewCall},
 {number:13,prepareCall:preparePublishedContentSubmissionCall},
 {number:14,prepareCall:preparePublishedContentDeadlineCall},
 {number:15,prepareCall:preparePublishedBidFindingsCall},
 {number:16,prepareCall:preparePublishedKnowledgeDirectoryCall},
 {number:17,prepareCall:preparePublishedBidClassModelCatalogCall},
])('prepares published page $number inputs for the authorized route and invalidates stale sessions',({number,prepareCall})=>{
 const pageNumber=String(number).padStart(2,'0'),nodeId=`NAV${pageNumber}`,pageId=`TOOL${pageNumber}`
 const entry={applicationId:app,scenarioId:space,nodeId,pageId}
 const reviewRoute={...route(),path:`/apps/${app}/page${pageNumber}`,meta:{type:'config-page',nodeId,pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId}},query:{projectId:'P',scenarioId:space}}
 const createSources=vi.fn(()=>{throw Error('NO_RUNTIME_YET')})
 expect(prepareCall(route(),entry,createSources)).toBeUndefined()
 expect(()=>prepareCall({...reviewRoute,query:{...reviewRoute.query,userId:'OTHER'}},entry,createSources))
  .toThrow('CONTENT_REVIEW_PUBLICATION_IDENTITY_CONFLICT')
 expect(()=>prepareCall({...reviewRoute,meta:{...reviewRoute.meta,blueprintScenarioId:'OTHER'}},entry,createSources))
  .toThrow('CONTENT_REVIEW_PUBLICATION_IDENTITY_CONFLICT')
 expect(()=>prepareCall({...reviewRoute,meta:{...reviewRoute.meta,tool:{projectId:app,pageId:'OTHER'}}},entry,createSources))
  .toThrow('CONTENT_REVIEW_PUBLICATION_IDENTITY_CONFLICT')
 expect(()=>prepareCall({...reviewRoute,query:{...reviewRoute.query,rootKind:'OTHER'}},entry,createSources))
  .toThrow('CONTENT_REVIEW_PUBLICATION_IDENTITY_CONFLICT')
 const prepared=prepareCall(reviewRoute,entry,createSources)
 expect(prepared?.scenarioInputs).toEqual({[space]:{projectId:'P',currentUserId:'ACTOR'}})
 expect(createSources).not.toHaveBeenCalled()
 auth.token='NEXT'
 try{expect(()=>prepared?.assertCurrent()).toThrow('CONTENT_AUTHORING_STALE')}
 finally{auth.token='SESSION'}
})
it.each(['project','actor','missing','released','other-main','enterprise-project','extra-scene','extra-input'])(
 'rejects a mismatched runtime handoff before binding sources: %s',mode=>{
 const enterprise=mode==='enterprise-project'
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV',pageId:'TOOL'}
 const publishedRoute={...route(),meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},
  query:{scenarioId:space,...(enterprise?{}:{projectId:'P'})}}
 const bind=vi.fn(()=>{throw Error('UNEXPECTED_SOURCE_BINDING')})
 const prepared=enterprise?preparePublishedAuthorityGrantCall(publishedRoute,entry,bind)
  :preparePublishedContentDeadlineCall(publishedRoute,entry,bind)
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:mode==='other-main'||mode==='extra-scene'?[space,'OTHER']:[space],
  mainScenarioId:mode==='other-main'?'OTHER':space,
  scenarioInputs:mode==='missing'?{}:{[space]:{projectId:mode==='project'?'OTHER':'P',currentUserId:mode==='actor'?'OTHER':'ACTOR',...(mode==='extra-input'?{includeClosed:true}:{})}},
  loadScenario:async()=>{throw Error('UNEXPECTED_LOAD')}})
 try{
  if(mode==='released')runtime.dispose()
  expect(()=>prepared?.createHost(runtime)).toThrow('CONTENT_REVIEW_PUBLICATION_RUNTIME_CONFLICT')
  expect(bind).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})
it('binds the deadline host to the published page runtime and active session',async()=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV14',pageId:'TOOL14'}
 const publishedRoute={path:`/apps/${app}/page14`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{projectId:'P',scenarioId:space}}
 const readDeadline=vi.fn(async()=>{throw Error('UNEXPECTED_DEADLINE_SOURCE')})
 const createSources=vi.fn(()=>({readDeadline}))
 const prepared=preparePublishedContentDeadlineCall(publishedRoute,entry,createSources)
 if(!prepared)throw Error('TEST_DEADLINE_ENTRY_REQUIRED')
 const loadScenario=async()=>{throw Error('UNEXPECTED_SCENARIO_LOAD')}
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:{[space]:{projectId:'P',currentUserId:'ACTOR'}},deferredScenarioIds:[space],loadScenario})
 const wrongRuntime=new PageRuntime({pageId:entry.pageId,scenarioIds:[],loadScenario})
 try{
  expect(()=>prepared.createHost(wrongRuntime)).toThrow('CONTENT_REVIEW_PUBLICATION_RUNTIME_CONFLICT')
  await runtime.load()
  const host=prepared.createHost(runtime)
  expect(host.runtime).toBe(runtime)
  expect(createSources).toHaveBeenCalledExactlyOnceWith(runtime,expect.objectContaining({projectId:'P',scenarioId:space}))
  auth.token='NEXT'
  await expect(host.invoke('content.submission.readDeadline',{deadlineRef:'D'},new AbortController().signal))
   .rejects.toThrow('CONTENT_AUTHORING_STALE')
  expect(readDeadline).not.toHaveBeenCalled()
 }finally{auth.token='SESSION';runtime.dispose();wrongRuntime.dispose()}
})
it('binds page 17 to the model root supplied by the published runtime',async()=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV17',pageId:'TOOL17'}
 const publishedRoute={path:`/apps/${app}/page17`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{projectId:'P',scenarioId:space}}
 const executeTool=vi.fn(async()=>({ok:true as const,data:{
  rootKind:'OperationRoute',models:[{kind:'OperationRoute',attributes:[],methods:[]}],
 }}))
 let rootCurrent=true
 const bindRoot=vi.fn(()=>({classModel:{executeTool},rootKind:'OperationRoute',
  assertCurrent:()=>{if(!rootCurrent)throw Error('ROOT_CHANGED')}}))
 const prepared=preparePublishedBidClassModelCatalogCall(publishedRoute,entry,bindRoot)
 if(!prepared)throw Error('TEST_MODEL_CATALOG_ENTRY_REQUIRED')
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:{[space]:{projectId:'P',currentUserId:'ACTOR'}},deferredScenarioIds:[space],
  loadScenario:async()=>{throw Error('UNEXPECTED_SCENARIO_LOAD')}})
 try{
  await runtime.load()
  const host=prepared.createHost(runtime)
  expect(bindRoot).toHaveBeenCalledExactlyOnceWith(runtime,expect.objectContaining({projectId:'P',scenarioId:space}))
  const signal=new AbortController().signal
  const catalog=await host.invoke('bid.models.readCatalog',{},signal)
  expect(catalog.rootKind).toBe('OperationRoute')
  const result=bindRoot.mock.results[0]
  if(result?.type!=='return')throw Error('TEST_ROOT_REQUIRED')
  const binding=result.value
  const original=binding.classModel
  binding.classModel={executeTool}
  expect.soft(catalog.assertCurrent).toThrow('BID_MODEL_ROOT_STALE')
  binding.classModel=original
  binding.rootKind='OTHER'
  expect.soft(host.assertCurrent).toThrow('BID_MODEL_ROOT_STALE')
  binding.rootKind='OperationRoute'
  rootCurrent=false
  expect(()=>catalog.assertCurrent()).toThrow('ROOT_CHANGED')
  await expect(host.invoke('bid.models.readCatalog',{},signal)).rejects.toThrow('ROOT_CHANGED')
  expect(executeTool).toHaveBeenCalledOnce()
 }finally{runtime.dispose()}
})
it('binds page 19 to the current configuration scope and rejects route scope overrides',async()=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV19',pageId:'TOOL19'}
 const publishedRoute={path:`/apps/${app}/page19`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{projectId:'P',scenarioId:space}}
 let scopeCurrent=true
 const bindScope=vi.fn(()=>({scopeId:'AUTHORIZED',assertCurrent:()=>{if(!scopeCurrent)throw Error('SCOPE_STALE')}}))
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:{[space]:{projectId:'P',currentUserId:'ACTOR'}},deferredScenarioIds:[space],
  loadScenario:async()=>{throw Error('UNEXPECTED_SCENARIO_LOAD')}})
 try{
  expect(()=>preparePublishedConfigurationReleaseCall({...publishedRoute,query:{...publishedRoute.query,scopeId:'OTHER'}},entry,bindScope))
   .toThrow('CONFIGURATION_RELEASE_PAGE_SCOPE')
  expect(bindScope).not.toHaveBeenCalled()
  const host=preparePublishedConfigurationReleaseCall(publishedRoute,entry,bindScope)?.createHost(runtime)
  expect(host?.runtime).toBe(runtime)
  expect(bindScope).toHaveBeenCalledExactlyOnceWith(runtime,expect.objectContaining({projectId:'P',scenarioId:space}))
  scopeCurrent=false
  expect(()=>host?.assertCurrent()).toThrow('SCOPE_STALE')
 }finally{runtime.dispose()}
})
it('requires page 10 evidence sources to match the published project',()=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV10',pageId:'TOOL10'}
 const publishedRoute={path:`/apps/${app}/page10`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{projectId:'P',scenarioId:space}}
 let projectId='OTHER'
 const read=vi.fn(async()=>{throw Error('UNEXPECTED_COMMITMENT_READ')})
 const context={scopeRef:'LOT',purposeRef:'USE',rateOnly:false,asOf:10,assertCurrent:()=>{}}
 const bind=()=>({context,sources:{commitmentBasis:{projectId,read,assertCurrent:context.assertCurrent},
  readPriceEvidence:read,readSecurityReceipts:async()=>[]}})
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:{[space]:{projectId:'P',currentUserId:'ACTOR'}},deferredScenarioIds:[space],
  loadScenario:async()=>{throw Error('UNEXPECTED_SCENARIO_LOAD')}})
 try{
  expect(()=>preparePublishedBidResponseCall({...publishedRoute,query:{...publishedRoute.query,purposeRef:'OTHER'}},entry,bind))
   .toThrow('BID_RESPONSE_PUBLICATION_SCOPE')
  const prepared=preparePublishedBidResponseCall(publishedRoute,entry,bind)
  expect(()=>prepared?.createHost(runtime)).toThrow('BID_RESPONSE_PUBLICATION_SCOPE')
  projectId='P'
  expect(prepared?.createHost(runtime).runtime).toBe(runtime)
  expect(read).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})
it('rejects a different handoff project or a route-provided round at the published entry',()=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV08',pageId:'TOOL08'}
 const publishedRoute={path:`/apps/${app}/page08`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{projectId:'P',scenarioId:space}}
 const readReceipts=vi.fn(async()=>{throw Error('UNEXPECTED_RECEIPTS')})
 const bind=()=>({projectId:'OTHER',assertCurrent:()=>{},options:{selection:{lotId:'LOT',roundId:'R',stageId:'STAGE'},readReceipts}})
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:{[space]:{projectId:'P',currentUserId:'ACTOR'}},deferredScenarioIds:[space],
  loadScenario:async()=>{throw Error('UNEXPECTED_SCENARIO_LOAD')}})
 try{
  expect(()=>preparePublishedBidHandoffCall({...publishedRoute,query:{...publishedRoute.query,roundId:'OTHER'}},entry,bind))
   .toThrow('BID_TENDER_PUBLICATION_SCOPE')
  const prepared=preparePublishedBidHandoffCall(publishedRoute,entry,bind)
  expect(()=>prepared?.createHost(runtime)).toThrow('BID_TENDER_PUBLICATION_SCOPE')
  const binding={...bind(),projectId:'P'}
  const host=preparePublishedBidHandoffCall(publishedRoute,entry,()=>binding)?.createHost(runtime)
  if(!host)throw Error('TEST_HANDOFF_HOST_REQUIRED')
  host.assertCurrent()
  binding.projectId='OTHER'
  expect.soft(host.assertCurrent).toThrow('BID_TENDER_PUBLICATION_SCOPE')
  binding.projectId='P'
  binding.options=bind().options
  expect.soft(host.assertCurrent).toThrow('BID_TENDER_PUBLICATION_SCOPE')
  expect(readReceipts).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})
it.each([
 {pageNumber:'04',prepareCall:preparePublishedAuthorityGrantCall,field:'enterpriseId'},
 {pageNumber:'05',prepareCall:preparePublishedResourceVersionCall,field:'resourceId'},
])('prepares enterprise page $pageNumber without a project and rejects URL binding overrides',({pageNumber,prepareCall,field})=>{
 const entry={applicationId:app,scenarioId:space,nodeId:`NAV${pageNumber}`,pageId:`TOOL${pageNumber}`}
 const publishedRoute={path:`/apps/${app}/page${pageNumber}`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{scenarioId:space}}
 const binding=vi.fn(()=>({enterpriseId:'ORG',resourceId:'RESOURCE',assertCurrent:()=>{}}))
 expect(prepareCall(publishedRoute,entry,binding)?.scenarioInputs).toEqual({[space]:{currentUserId:'ACTOR'}})
 expect(()=>prepareCall({...publishedRoute,query:{...publishedRoute.query,[field]:'OTHER'}},entry,binding))
  .toThrow('BID_AUTHORITY_PUBLICATION_SCOPE')
 expect(()=>prepareCall({...publishedRoute,query:{...publishedRoute.query,projectId:'OTHER'}},entry,binding))
  .toThrow('BID_AUTHORITY_PUBLICATION_SCOPE')
 expect(binding).not.toHaveBeenCalled()
})
it.each([
 {pageNumber:'04',prepareCall:preparePublishedAuthorityGrantCall},
 {pageNumber:'06',prepareCall:preparePublishedResourceUseCall},
])('binds page $pageNumber to the authenticated enterprise without a URL owner',({pageNumber,prepareCall})=>{
 const entry={applicationId:app,scenarioId:space,nodeId:`NAV${pageNumber}`,pageId:`TOOL${pageNumber}`}
 const publishedRoute={path:`/apps/${app}/page${pageNumber}`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},
  query:{scenarioId:space,...(pageNumber==='06'?{projectId:'P'}:{})}}
 const prepared=prepareCall(publishedRoute,entry)
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:prepared!.scenarioInputs,loadScenario:async()=>{throw Error('UNEXPECTED')}})
 try{
  const host=prepared?.createHost(runtime)
  expect(host?.assertCurrent).toBeTypeOf('function')
  auth.enterpriseId='OTHER'
  expect(()=>host?.assertCurrent()).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
  expect(()=>prepared?.createHost(runtime)).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
 }finally{auth.enterpriseId='ORG';runtime.dispose()}
})
it('withdraws the page 06 owner when the enterprise binding changes inside the same session',()=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV06',pageId:'TOOL06'}
 const route={path:`/apps/${app}/page06`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{scenarioId:space,projectId:'P'}}
 const binding={enterpriseId:'ORG',assertCurrent:()=>{}}
 const prepared=preparePublishedResourceUseCall(route,entry,()=>binding)
 if(!prepared)throw Error('TEST_RESOURCE_USE_CALL_REQUIRED')
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>{throw Error('UNEXPECTED')}})
 try{
  const host=prepared.createHost(runtime)
  host.assertCurrent()
  binding.enterpriseId='OTHER'
  expect(host.assertCurrent).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_CONFLICT')
 }finally{runtime.dispose()}
})
it('rejects an authority binding for a different authenticated enterprise',()=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV04',pageId:'TOOL04'}
 const publishedRoute={path:`/apps/${app}/page04`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{scenarioId:space}}
 const prepared=preparePublishedAuthorityGrantCall(publishedRoute,entry,
  ()=>({enterpriseId:'OTHER',assertCurrent:()=>{}}))
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:prepared!.scenarioInputs,loadScenario:async()=>{throw Error('UNEXPECTED')}})
 try{expect(()=>prepared?.createHost(runtime)).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_CONFLICT')}
 finally{runtime.dispose()}
})
it('wires page 07 allocation sources to the authenticated enterprise',()=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV07',pageId:'TOOL07'}
 const publishedRoute={path:`/apps/${app}/page07`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{scenarioId:space,projectId:'P'}}
 const readSnapshot=vi.fn(async()=>{throw Error('UNEXPECTED')})
 const prepared=preparePublishedResourceAllocationCall(publishedRoute,entry,
  ()=>({readSnapshot,assertCurrent:()=>{}}))
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:prepared!.scenarioInputs,loadScenario:async()=>{throw Error('UNEXPECTED')}})
 try{
  const host=prepared?.createHost(runtime)
  expect(host?.runtime).toBe(runtime)
  expect(readSnapshot).not.toHaveBeenCalled()
 }finally{runtime.dispose()}
})
it('dispatches only the published node and tool pair in the declared space',()=>{
 const entry={nodeId:'NAV11',pageId:'TOOL11'}
 expect(resolvePublishedContentAuthoringTarget(route(),entry)?.draftId).toBe('D')
 expect(resolvePublishedContentAuthoringTarget(route(),{...entry,nodeId:'OTHER'})).toBeUndefined()
 for(const receiptDataViewKey of ['OTHER@SaveReceipt@originalSave',`${space}@WorkingDraft@personalDraft`,'SaveReceipt@originalSave'] as const satisfies readonly DataViewKey[]){
  expect(()=>resolvePublishedContentAuthoringTarget(route(),{...entry,receiptDataViewKey}))
   .toThrow('CONTENT_AUTHORING_PUBLICATION_RECEIPT_CONFLICT')
 }
 expect(()=>resolvePublishedContentAuthoringTarget(route(),{...entry,pageId:'OTHER'})).toThrow('PUBLICATION_IDENTITY_CONFLICT')
 expect(()=>resolvePublishedContentAuthoringTarget({...route(),query:{...route().query,additionalScenarioIds:'OTHER'}},entry))
  .toThrow('PUBLICATION_IDENTITY_CONFLICT')
 expect(()=>resolvePublishedContentAuthoringTarget({...route(),meta:{...route().meta,blueprintScenarioId:'OTHER'}},entry))
  .toThrow('CONTENT_AUTHORING_ENTRY_IDENTITY_CONFLICT')
 expect(resolvePublishedContentAuthoringTarget({...route(),meta:{...route().meta,blueprintScenarioId:space}},entry)?.scenarioId).toBe(space)
})
function productionAuthoringRoute():ContentAuthoringRoute{
 const input=route(),pageId='smart-bid-authoring-page11'
 return {...input,meta:{...input.meta,pageId,blueprintScenarioId:space,tool:{projectId:app,pageId}}}
}
it('binds the registered production page 11 tool and the authorized navigation node',()=>{
 const target=productionAuthoringRoute()
 const prepared=preparePublishedContentAuthoringCall(target)
 expect(prepared?.scenarioInputs).toEqual({[space]:{projectId:'P',currentUserId:'ACTOR'}})
 expect(resolvePublishedContentAuthoringTarget(target)?.pageId).toBe('smart-bid-authoring-page11')
})
it('does not require a content-authoring draft for another published SmartBid page',()=>{
 const target=route(),tool={projectId:app,pageId:'smart-bid-authority-page06'}
 expect(preparePublishedContentAuthoringCall({...target,meta:{...target.meta,pageId:'smart-bid-authority-page06',tool},query:{scenarioId:space}}))
  .toBeUndefined()
})
it('leaves page 11 on the ordinary published-page renderer without a draft identity',()=>{
 const target=productionAuthoringRoute()
 expect(preparePublishedContentAuthoringCall({...target,query:{scenarioId:space}})).toBeUndefined()
})
it('takes page and space identity from resolved navigation while keeping explicit project/draft',()=>{
 const target=resolveContentAuthoringTarget(route())
 expect(target).toEqual({applicationId:app,pageId:'TOOL11',scenarioId:space,projectId:'P',draftId:'D'})
 expect(Object.hasOwn(target,'actorUserId')).toBe(false)
})
it('distinguishes the formal navigation node from its bound tool page identity',()=>{
 const target=resolveContentAuthoringTarget({path:`/apps/${app}/page11`,meta:{type:'config-page',nodeId:'NAV11',pageId:'TOOL11',tool:{projectId:app,pageId:'TOOL11'}},
  query:{scenarioId:space,projectId:'P',draftId:'D'}})
 expect(target.pageId).toBe('TOOL11')
 expect(target.scenarioId).toBe(space)
})
it.each([
 {path:'/apps/OLD/features/application/smart-bid/authoring/entry/content-authoring-page'},
 {path:'/platform/features/application/smart-bid/authoring/entry/content-authoring-page'},
 {meta:{...route().meta,type:'system-page'}},
 {meta:{...route().meta,tool:{projectId:'OTHER',pageId:'TOOL11'}}},
 {meta:{...route().meta,nodeId:undefined}},
 {meta:{...route().meta,pageId:'NAV11'}},
 {meta:{...route().meta,programmaticTool:true}},
 {meta:{nodeId:'NAV11',blueprintScenarioId:space,systemPageIdentityState:'resolved'}},
 {query:{scenarioId:space,projectId:['P','OTHER'],draftId:'D'}},
 {query:{scenarioId:space,projectId:' P',draftId:'D'}},
 {query:{scenarioId:space,projectId:'P'}},
 {query:{projectId:'P',draftId:'D',scenarioId:'OTHER'}},
 {query:{scenarioId:space,projectId:'P',draftId:'D',actorUserId:'ROUTE_USER'}},
 {query:{scenarioId:space,projectId:'P',draftId:'D',scenarioInputs:JSON.stringify({[space]:{currentUserId:'ROUTE_USER'}})}},
])('rejects incomplete or conflicting entry identity %j',patch=>{
 expect(()=>resolveContentAuthoringTarget({...route(),...patch})).toThrow()
})

it.each(['smart-bid-configuration-page19','smart-bid-authority-page06'])('keeps %s out of the production authoring host even with a draft',pageId=>{
 const original=productionAuthoringRoute()
 const candidate={...original,meta:{...original.meta,pageId,title:'标书正文编制',tool:{projectId:app,pageId}}}
 expect(resolvePublishedContentAuthoringTarget(candidate)).toBeUndefined()
 expect(preparePublishedContentAuthoringCall(candidate)).toBeUndefined()
})
it.each([undefined,'OTHER'])('requires scene %s to come from the authorized production navigation',blueprintScenarioId=>{
 const original=productionAuthoringRoute()
 const candidate={...original,meta:{...original.meta,blueprintScenarioId}}
 expect(()=>preparePublishedContentAuthoringCall(candidate)).toThrow(/CONTENT_AUTHORING_(?:PUBLICATION|ENTRY)_IDENTITY_CONFLICT/)
})

it.each(['resource','enterprise','before-open'])('invalidates the original page 05 binding on %s change',mode=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV05',pageId:'TOOL05'}
 const published={path:`/apps/${app}/page05`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{scenarioId:space}}
 const binding={resourceId:'RESOURCE',assertCurrent:()=>{}}
 const prepared=preparePublishedResourceVersionCall(published,entry,()=>binding)
 if(!prepared)throw Error('TEST_RESOURCE_CALL_REQUIRED')
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>{throw Error('UNEXPECTED')}})
 try{
  if(mode==='before-open'){
   auth.enterpriseId='OTHER'
   expect(()=>prepared.createHost(runtime)).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
   return
  }
  const host=prepared.createHost(runtime)
  host.assertCurrent()
  if(mode==='resource')binding.resourceId='OTHER'
  else auth.enterpriseId='OTHER'
  expect(host.assertCurrent).toThrow(mode==='resource'?'BID_RESOURCE_VERSION_STALE':'BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
 }finally{auth.enterpriseId='ORG';runtime.dispose()}
})

it.each(['ORG',undefined])('rejects page 07 source reassignment from %s before the next lookup',async enterpriseId=>{
 const entry={applicationId:app,scenarioId:space,nodeId:'NAV07',pageId:'TOOL07'}
 const published={path:`/apps/${app}/page07`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{scenarioId:space,projectId:'P'}}
 const source:{enterpriseId?:string;assertCurrent:()=>void;readSnapshot:()=>Promise<never>}={
  ...(enterpriseId?{enterpriseId}:{}),assertCurrent:()=>{},readSnapshot:vi.fn(async()=>{throw Error('UNEXPECTED')})}
 const prepared=preparePublishedResourceAllocationCall(published,entry,()=>source)
 if(!prepared)throw Error('TEST_ALLOCATION_REQUIRED')
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:prepared.scenarioInputs,loadScenario:async()=>{throw Error('UNEXPECTED')}})
 try{
  const host=prepared.createHost(runtime)
  host.assertCurrent()
  source.enterpriseId='OTHER'
  await expect(host.invoke('bid.resources.checkAllocation',{resourceVersionId:'VERSION',requestRef:'ORIGINAL'},new AbortController().signal))
   .rejects.toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_CONFLICT')
  expect(source.readSnapshot).not.toHaveBeenCalled()
  auth.enterpriseId='OTHER'
  try{expect(()=>prepared.createHost(runtime)).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')}
  finally{auth.enterpriseId='ORG'}
 }finally{runtime.dispose()}
})

it.each(['08','09','10'])('invalidates project page %s after a tenant switch or an in-place binding change',number=>{
 const entry={applicationId:app,scenarioId:space,nodeId:`NAV${number}`,pageId:`TOOL${number}`}
 const published={path:`/apps/${app}/page${number}`,meta:{type:'config-page',nodeId:entry.nodeId,pageId:entry.pageId,
  blueprintScenarioId:space,tool:{projectId:app,pageId:entry.pageId}},query:{projectId:'P',scenarioId:space}}
 const selection={lotId:'L',roundId:'R',subjectId:'ORG',stageId:'STAGE'}
 const read=vi.fn(async()=>{throw Error('UNEXPECTED_READ')})
 const binding={projectId:'P',assertCurrent:()=>{},options:{selection,readReceipts:read}}
 const context={scopeRef:'L',purposeRef:'USE',rateOnly:false,asOf:10,assertCurrent:()=>{}}
 const assignmentBasis={projectId:'P',baselineId:'BASE',assertCurrent:()=>{}}
 const sources={assignmentBasis,readPriceEvidence:read,readSecurityReceipts:async()=>[]}
 const prepared=number==='08'?preparePublishedBidHandoffCall(published,entry,()=>binding)
  :number==='09'?preparePublishedTenderFollowupCall(published,entry,()=>binding)
  :preparePublishedBidResponseCall(published,entry,()=>({context,sources}))
 if(!prepared)throw Error('TEST_PROJECT_CALL_REQUIRED')
 const runtime=new PageRuntime({pageId:entry.pageId,scenarioIds:[space],scenarioInputs:prepared.scenarioInputs,loadScenario:read})
 try{
  const host=prepared.createHost(runtime)
  host.assertCurrent()
  auth.enterpriseId='OTHER'
  expect.soft(host.assertCurrent).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
  expect.soft(()=>prepared.createHost(runtime)).toThrow('BID_AUTHORITY_ENTERPRISE_OWNER_STALE')
  auth.enterpriseId='ORG'
  if(number==='10'){
   for(const change of [
    ()=>{context.asOf=11},
    ()=>{context.scopeRef='CHANGED'},
    ()=>{context.rateOnly=true},
    ()=>{context.purposeRef='OTHER'},
    ()=>{assignmentBasis.projectId='OTHER'},
    ()=>{assignmentBasis.baselineId='NEXT'},
    ()=>{sources.assignmentBasis={...assignmentBasis}},
   ]){
    const original=prepared.createHost(runtime)
    change()
    expect.soft(original.assertCurrent).toThrow('BID_RESPONSE_PUBLICATION_SCOPE')
    context.purposeRef='USE'
    assignmentBasis.projectId='P'
    assignmentBasis.baselineId='BASE'
   }
  }else{
   for(const field of ['lotId','roundId','stageId','subjectId'] as const){
    if(field==='subjectId'&&number==='08')continue
    const original=selection[field]
    selection[field]=field==='roundId'?' R ':''
    expect.soft(()=>prepared.createHost(runtime)).toThrow('BID_TENDER_PUBLICATION_SCOPE')
    selection[field]=original
   }
   selection.roundId='NEXT'
   expect.soft(host.assertCurrent).toThrow(number==='08'?'BID_HANDOFF_PAGE_STALE':'TENDER_FOLLOWUP_PAGE_STALE')
  }
  expect(read).not.toHaveBeenCalled()
 }finally{auth.enterpriseId='ORG';runtime.dispose()}
})
