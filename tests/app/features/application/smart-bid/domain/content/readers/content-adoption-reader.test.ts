import {expect,it,vi} from 'vitest'
import {createContentReviewScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-review-script-host'
import {hashContentNode} from '@/views/features/application/smart-bid/domain/content-node-hash'
import {createCandidateReadFixture} from '../../../../../../../support/fixtures/smart-bid/content-candidate-fixture'
import {DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import {hashRevisionSnapshot} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {hashRevisionContentRoot} from '@/views/features/application/smart-bid/domain/content/hashes/revision-content-root'
import {inspectRegisteredAdoption,readContentAdoption} from '@/views/features/application/smart-bid/authoring/model/adoption/content-adoption-reader'
import {prepareAdoptedProduction} from '@/views/features/application/smart-bid/authoring/model/adoption/adopted-production-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

const request={candidateRevisionId:'C',requestKey:'K',requestDigest:'D',previewRef:'PV'}
it('recomputes the old merge root from its exact baseline and withdraws proof when the baseline reloads',async()=>{
 const f=fixture({withRoot:true})
 try{
  const result=await inspectRegisteredAdoption(f.host,request)
  expect(result).toMatchObject({revisionEvidence:'SNAPSHOT_VERIFIED',rootHashVerified:true,rootHash:await f.root})
  expect(f.baselineView.queryContext).toMatchObject({projectId:'P',baselineId:'B'})
  expect(f.baselineQuery).toHaveBeenCalledOnce()
  await f.baselineView.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('reports snapshot and revision evidence separately from original registration',async()=>{
 const f=fixture()
 try{
  const complete=await inspectRegisteredAdoption(f.host,request)
  expect(complete).toMatchObject({recordFound:true,revisionEvidence:'SNAPSHOT_VERIFIED',baselineId:'B',nodeCount:0,rootHashVerified:false})
  f.snapshotQuery.mockRejectedValueOnce(Error('SNAPSHOT_UNAVAILABLE'))
  expect(await inspectRegisteredAdoption(f.host,request)).toMatchObject({adoptionRef:'A',revisionEvidence:'REVISION_READ'})
  f.revisionQuery.mockRejectedValueOnce(Error('REVISION_UNAVAILABLE'))
  expect(await inspectRegisteredAdoption(f.host,request)).toMatchObject({adoptionRef:'A',revisionEvidence:'UNVERIFIED'})
  expect(()=>complete.assertCurrent()).toThrow()
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('will not prepare formal production from an adopted index without matching commit evidence',async()=>{
 const f=fixture()
 try{
  const original={...request,projectId:'P'}
  const production={projectId:'P',documentId:'DOC',revisionId:'R',baselineId:'B',requestKey:'MAKE',
   toolVersionRef:'TOOL',outputOptions:{format:'PDF'}}
  const readEvidence=vi.fn(async()=>{throw Error('UNEXPECTED_PRODUCTION_EVIDENCE')})
  const observation={...original,effect:'COMMITTED' as const,resultEvidenceRef:'RESULT'}
  const evidence={...original,kind:'COMMITTED' as const,resultEvidenceRef:'RESULT',adoptionRef:'A',mergeRevisionId:'R'}
  await expect(prepareAdoptedProduction(f.host,production,{adoption:[original,observation,evidence],readEvidence,assertCurrent:()=>{}}))
   .rejects.toThrow('BID_PRODUCTION_ADOPTION_REQUIRED')
  expect(f.query).not.toHaveBeenCalled()
  await expect(prepareAdoptedProduction(f.host,production,{
   adoption:[original,observation,{...evidence,commitCheckRef:'CHECK'}],readEvidence,assertCurrent:()=>{},
  })).rejects.toThrow('BID_PRODUCTION_ADOPTION_REQUIRED')
  expect(f.query).toHaveBeenCalledOnce()
  expect(f.revisionQuery).not.toHaveBeenCalled()
  expect(readEvidence).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('rejects a different original merge even when its adoption and commit references match',async()=>{
 const f=fixture({commitCheckRef:'CHECK'})
 try{
  const original={...request,projectId:'P'}
  const production={projectId:'P',documentId:'DOC',revisionId:'OTHER',baselineId:'B',requestKey:'MAKE',
   toolVersionRef:'TOOL',outputOptions:{format:'PDF'}}
  const readEvidence=vi.fn(async()=>{throw Error('UNEXPECTED_PRODUCTION_EVIDENCE')})
  await expect(prepareAdoptedProduction(f.host,production,{adoption:[
   original,{...original,effect:'COMMITTED',resultEvidenceRef:'RESULT'},
   {...original,kind:'COMMITTED',resultEvidenceRef:'RESULT',adoptionRef:'A',mergeRevisionId:'OTHER',commitCheckRef:'CHECK'},
  ],readEvidence,assertCurrent:()=>{}})).rejects.toThrow('BID_PRODUCTION_ADOPTION_REQUIRED')
  expect(f.revisionQuery).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
function fixture(options:{count?:number;requestDigest?:string;withRoot?:boolean;registeredRoot?:string;commitCheckRef?:string;members?:Array<{nodeId:string;nodeHash:string;payload:typeof document}>}={}){
 const manifest={hashContract:'spark-bid.revision-snapshot/1',projectId:'P',stageRef:{id:'ST'},baselineId:'B',
  templateRefs:[],nodes:options.members?.map(({nodeId,nodeHash})=>({nodeId,nodeHash}))??[],requirementPins:[],responseAssignments:[],responses:[],qualificationReviews:[],sensitiveRefs:[]}
 const hash=hashRevisionSnapshot(manifest)
 const baseline={id:'B',projectId:'P',stageRef:manifest.stageRef,factVersions:[]}
 const root=options.withRoot?hashRevisionContentRoot({manifest,baseline}):null
 const record={id:'A',projectId:'P',...request,mergeRevisionId:'R',commitCheckRef:options.commitCheckRef??null,
  requestDigest:options.requestDigest??request.requestDigest}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ContentAdoption:{modelBinding:{modelId:'M',modelName:'ContentAdoption'},
  columns:Object.keys(record).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},selectedAdoption:{commitMode:'staged',
   scopeFilter:{logic:'and',filters:['projectId','candidateRevisionId','requestKey'].map(field=>({field,operator:'eq',
    value:{Type:'GetInputParam',ParamName:field}}))}}}},
  ContentRevision:{modelBinding:{modelId:'RM',modelName:'ContentRevision'},columns:['id','projectId','status','snapshotHash','stageRef','baselineId','templateRefs','rootHash'].map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},selectedAdoptionRevision:{commitMode:'staged',scopeFilter:{logic:'and',filters:[
    {field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}},
    {field:'id',operator:'eq',value:{Type:'GetInputParam',ParamName:'mergeRevisionId'}},
    {field:'status',operator:'eq',value:'ADOPTED'},
   ]}}}},
  RevisionSnapshot:{modelBinding:{modelId:'SM',modelName:'RevisionSnapshot'},columns:['id','projectId','snapshotHash','manifest'].map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},selectedAdoptionSnapshot:{commitMode:'staged',scopeFilter:{logic:'and',filters:['projectId','snapshotHash'].map(field=>({
    field,operator:'eq',value:{Type:'GetInputParam',ParamName:field}}))}}}},
  ContentNodeVersion:{modelBinding:{modelId:'NM',modelName:'ContentNodeVersion'},
   columns:['id','projectId','nodeId','nodeHash','payload'].map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},adoptionSnapshotMembers:{commitMode:'staged',queryConfig:{allPages:true,pagination:'paged'},
    scopeFilter:{logic:'and',filters:[
     {field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}},
     {field:'nodeHash',operator:'in',value:{Type:'GetInputParam',ParamName:'nodeHashes'}},
    ]}}}},
  Baseline:{modelBinding:{modelId:'BM',modelName:'Baseline'},columns:Object.keys(baseline).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},selectedBaseline:{commitMode:'staged',scopeFilter:{logic:'and',filters:[
    {field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}},
    {field:'id',operator:'eq',value:{Type:'GetInputParam',ParamName:'baselineId'}},
   ]}}}},
 }})
 const view=ds.getView('ContentAdoption','selectedAdoption')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentAdoption'})
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 const query=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:options.count??1,Items:options.count===0?[]:
   [{...record,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}})}))
 view.bindQueryExecutor({executeQuery:query,save})
 const revision=ds.getView('ContentRevision','selectedAdoptionRevision')!,revisionTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentRevision'})
 const revisionQuery=vi.fn(async()=>new DataSpaceQueryContext({identity:revisionTable.identity,scope:'q',readScope:()=> 'q',
  snapshot:revisionTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[
   {id:'R',projectId:'P',status:'ADOPTED',snapshotHash:await hash,baselineId:'B',stageRef:manifest.stageRef,templateRefs:[],
    rootHash:options.registeredRoot??await root,
    lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}},
  ]}}})}))
 revision.bindQueryExecutor({executeQuery:revisionQuery,save})
 const snapshot=ds.getView('RevisionSnapshot','selectedAdoptionSnapshot')!,snapshotTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'RevisionSnapshot'})
 const snapshotQuery=vi.fn(async()=>new DataSpaceQueryContext({identity:snapshotTable.identity,scope:'q',readScope:()=> 'q',
  snapshot:snapshotTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[
   {id:'SN',projectId:'P',snapshotHash:await hash,manifest,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}},
  ]}}})}))
 snapshot.bindQueryExecutor({executeQuery:snapshotQuery,save})
 const baselineView=ds.getView('Baseline','selectedBaseline')!,baselineTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'Baseline'})
 const baselineQuery=vi.fn(async()=>new DataSpaceQueryContext({identity:baselineTable.identity,scope:'q',readScope:()=> 'q',
  snapshot:baselineTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[
   {...baseline,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}},
  ]}}})}))
 baselineView.bindQueryExecutor({executeQuery:baselineQuery,save})
 const nodes=ds.getView('ContentNodeVersion','adoptionSnapshotMembers')!
 const nodeTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentNodeVersion'})
 nodes.bindQueryExecutor({save,executeQuery:async()=>new DataSpaceQueryContext({
  identity:nodeTable.identity,scope:'q',readScope:()=> 'q',snapshot:nodeTable.applyResult({Result:{primaryKeyField:'id',
   data:{Count:options.members?.length??0,Items:options.members?.map(item=>({...item,id:item.nodeId,projectId:'P',
    lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))??[]}}}),
 })})
 const host={scenarioId:'S',projectId:'P',assertCurrent:()=>{},runtime:{resolveView:(key:string)=>
  key==='S@ContentAdoption@selectedAdoption'?view:key==='S@ContentRevision@selectedAdoptionRevision'?revision:
   key==='S@RevisionSnapshot@selectedAdoptionSnapshot'?snapshot:key==='S@Baseline@selectedBaseline'?baselineView:
   key==='S@ContentNodeVersion@adoptionSnapshotMembers'?nodes:undefined}}
 return {host,view,ds,query,revision,revisionQuery,snapshotQuery,baselineView,baselineQuery,root,save}
}
it('keeps the recovered snapshot visible when its registered root contradicts the recomputation',async()=>{
 const f=fixture({registeredRoot:'f'.repeat(64)})
 try{
  const result=await inspectRegisteredAdoption(f.host,request)
  expect(result).toMatchObject({revisionEvidence:'SNAPSHOT_VERIFIED',rootHashVerified:false,rootHashMismatch:true})
  result.assertCurrent()
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('reads the adopted merge revision by the original record and invalidates it when that record is refreshed',async()=>{
 const f=fixture()
 try{
  const adoption=await readContentAdoption(f.host,request)
  if(!adoption.recordFound)throw Error('Expected original adoption')
  const merge=await adoption.readMergeRevision()
  expect(merge.dataViewKey).toBe('S@ContentRevision@selectedAdoptionRevision')
  expect(f.revision.queryContext).toMatchObject({projectId:'P',mergeRevisionId:'R'})
  expect(f.revisionQuery).toHaveBeenCalledTimes(1)
  merge.assertCurrent()
  const original=await merge.readSnapshot()
  expect(original.snapshot.dataViewKey).toBe('S@RevisionSnapshot@selectedAdoptionSnapshot')
  expect(f.revisionQuery).toHaveBeenCalledTimes(1)
  expect(f.snapshotQuery).toHaveBeenCalledTimes(1)
  original.assertCurrent()
  await f.view.refresh()
  expect(()=>original.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(()=>merge.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  await expect(adoption.readMergeRevision()).rejects.toThrow('DATA_VIEW_READ_RESULT')
  expect(f.revisionQuery).toHaveBeenCalledTimes(1)
 }finally{f.ds.destroy()}
})
it('rejects filtered adoption reads before treating an incomplete scope as an empty registration',async()=>{
 const f=fixture({count:0})
 try{
  f.view.filterExpression={field:'id',operator:'eq',value:'OTHER'}
  await expect(readContentAdoption(f.host,request)).rejects.toThrow('CONTENT_ADOPTION_SCOPE_REQUIRED')
  expect(f.query).not.toHaveBeenCalled()
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})

it('keeps the original adoption query bound to its own request while a second read is attempted',async()=>{
 const f=fixture()
 let release!:()=>void
 const waiting=new Promise<void>(resolve=>{release=resolve})
 let started!:()=>void
 const entered=new Promise<void>(resolve=>{started=resolve})
 const query=f.query.getMockImplementation()!
 f.query.mockImplementationOnce(async()=>{started();await waiting;return query()})
 try{
  const first=readContentAdoption(f.host,request)
  void first.catch(()=>undefined)
  await Promise.race([first,entered])
  const second=readContentAdoption(f.host,{...request,requestKey:'OTHER'})
  void second.catch(()=>undefined)
  release()
  await expect(second).rejects.toThrow('CONTENT_ADOPTION_STALE')
  await expect(first).resolves.toMatchObject({recordFound:true,adoptionRef:'A'})
  expect(f.view.queryContext['requestKey']).toBe('K')
  expect(f.query).toHaveBeenCalledOnce()
  expect(f.view.refreshPending).toBe(false)
  expect(f.save).not.toHaveBeenCalled()
 }finally{release();f.ds.destroy()}
})

it('binds the original record without claiming the request outcome',async()=>{
 const f=fixture()
 try{
  const result=await readContentAdoption(f.host,request)
  expect(result).toMatchObject({dataViewKey:'S@ContentAdoption@selectedAdoption' as DataViewKey,recordFound:true,requiresOriginalResultEvidence:true})
  expect(f.view.queryContext).toEqual({projectId:'P',candidateRevisionId:'C',requestKey:'K'})
  result.assertCurrent()
  const queryConfig=f.view.queryConfig
  f.view.queryConfig={...queryConfig,cacheType:'page'}
  expect(()=>result.assertCurrent()).toThrow('CONTENT_ADOPTION_STALE')
  await expect(readContentAdoption(f.host,request)).rejects.toThrow('CONTENT_ADOPTION_SCOPE_REQUIRED')
  f.view.queryConfig=queryConfig
  await f.view.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('distinguishes a complete empty result from a mismatched request or incomplete result',async()=>{
 const empty=fixture({count:0}),wrong=fixture({requestDigest:'OTHER'}),multiple=fixture({count:2})
 try{
  expect(await readContentAdoption(empty.host,request)).toMatchObject({recordFound:false,requiresOriginalResultEvidence:true})
  await expect(readContentAdoption(wrong.host,request)).rejects.toThrow('CONTENT_ADOPTION_REQUEST_MISMATCH')
  await expect(readContentAdoption(multiple.host,request)).rejects.toThrow('CONTENT_ADOPTION_NOT_UNIQUE')
 }finally{empty.ds.destroy();wrong.ds.destroy();multiple.ds.destroy()}
})

const document={nodeId:'D',parentId:'P',index:0,type:'document',class:[],value:'',data:{}}
it.each(['REVIEW','FORMAL'] as const)('page 12 submits only the verified %s manufacturing request',async purpose=>{
 const f=purpose==='REVIEW'?await createCandidateReadFixture('populated',{computeRoot:true}):
  fixture({withRoot:true,commitCheckRef:'CHECK',members:await Promise.all([
   {...document,nodeId:'C',parentId:'D',type:'chapter'},document,
   {...document,nodeId:'H',parentId:'C',type:'heading',value:'报价'},
  ].map(async payload=>({nodeId:payload.nodeId,nodeHash:await hashContentNode(payload),payload})))})
 try{
  const unused=async()=>{throw Error('UNEXPECTED_READ')}
  const submitAction=vi.fn(async()=>({receiptRef:'ACK'}))
  const original={...request,projectId:'P'}
  const revisionId=purpose==='REVIEW'?'C':'R'
  const production={projectId:'P',documentId:'D',revisionId,baselineId:'B',requestKey:'MAKE',
   toolVersionRef:'TOOL',outputOptions:{format:'PDF'}}
  const readEvidence:Parameters<typeof prepareAdoptedProduction>[2]['readEvidence']=async version=>({
   ...version,templateVersionRef:'T',ruleVersionRef:'RULE',factRefs:['F1'],formRequired:false,
   formVersionRef:null,requiredAttachmentRefs:[],attachmentRefs:[],
  })
  let active=true
  const committed={...original,kind:'COMMITTED' as const,resultEvidenceRef:'RESULT',adoptionRef:'A',mergeRevisionId:'R',commitCheckRef:'CHECK'}
  let replaceCheck=false
  const shared={selectionRef:'SELECT',request:production,assertCurrent:()=>{if(!active)throw Error('SELECTION_CHANGED')},
   readEvidence:async(version:Parameters<typeof readEvidence>[0])=>{
    const result=await readEvidence(version)
    if(replaceCheck)committed.commitCheckRef='OTHER'
    return result
   }}
  const page=createContentReviewScriptHost({...f.host.runtime,generation:1,isLoaded:true,destroyed:false},f.host,{
   readSelection:unused,readField:unused,readDecision:unused,readCompleted:unused,openFile:unused,submitAction,
   readProductionInstruction:async()=>purpose==='REVIEW'?{...shared,purpose,selection:{candidateRevisionId:'C',expectedHead:null}}:
    {...shared,purpose,adoption:[original,{...original,effect:'COMMITTED',resultEvidenceRef:'RESULT'},
     committed]},
  })
  const command=purpose==='REVIEW'?'content.review.submitReviewProduction':'content.review.submitFormalProduction'
  const signal=new AbortController().signal
  const input={selectionRef:'SELECT'}
  await expect(page.invoke(command,{...input,revisionId},signal)).rejects.toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
  await expect(page.invoke(purpose==='REVIEW'?'content.review.submitFormalProduction':'content.review.submitReviewProduction',
   input,signal)).rejects.toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
  const pending=page.invoke(command,input,signal)
  active=false
  await expect(pending).rejects.toThrow('SELECTION_CHANGED')
  active=true
  if(purpose==='FORMAL'){
   replaceCheck=true
   await expect.soft(page.invoke(command,input,signal)).rejects.toThrow('BID_PRODUCTION_ADOPTION_REQUIRED')
   replaceCheck=false
   committed.commitCheckRef='CHECK'
  }
  expect(submitAction).not.toHaveBeenCalled()
  await expect(page.invoke(command,input,signal)).resolves.toMatchObject({state:'SUBMITTED',receipt:{receiptRef:'ACK'}})
  expect(submitAction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({operationId:'40',requestKey:'MAKE',
   inputs:expect.objectContaining({purpose,revisionId,documentId:'D',factRefs:['F1'],inputDigest:expect.stringMatching(/^[a-f0-9]{64}$/u)})}),signal)
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})

it.each([0,1])('keeps adoption evidence with its exact request even for %i returned rows',async count=>{
 const f=fixture({count})
 try{
  const selection={...request}
  const pending=readContentAdoption(f.host,selection)
  selection.requestDigest='OTHER'
  await expect.soft(pending).rejects.toThrow('CONTENT_ADOPTION_STALE')
  selection.requestDigest=request.requestDigest
  const result=await readContentAdoption(f.host,selection)
  selection.previewRef='OTHER'
  expect.soft(result.assertCurrent).toThrow('CONTENT_ADOPTION_STALE')
  selection.previewRef=request.previewRef
  f.host.projectId='OTHER'
  expect.soft(result.assertCurrent).toThrow('CONTENT_ADOPTION_STALE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})

it('原请求与凭据同时换项目后不读取同名合并修订',async()=>{
 const f=fixture({commitCheckRef:'CHECK'})
 try{
  const original={...request,projectId:'P'}
  const observation={...original,effect:'COMMITTED' as const,resultEvidenceRef:'RESULT'}
  const evidence={...original,kind:'COMMITTED' as const,resultEvidenceRef:'RESULT',adoptionRef:'A',mergeRevisionId:'R',commitCheckRef:'CHECK'}
  const query=f.query.getMockImplementation()!
  f.query.mockImplementationOnce(async()=>{
   original.projectId=observation.projectId=evidence.projectId='OTHER'
   return query()
  })
  const readEvidence=vi.fn(async()=>{throw Error('UNEXPECTED_PRODUCTION_EVIDENCE')})
  const pending=prepareAdoptedProduction(f.host,{projectId:'P',documentId:'DOC',revisionId:'R',baselineId:'B',
   requestKey:'MAKE',toolVersionRef:'TOOL',outputOptions:{format:'PDF'}},{
   adoption:[original,observation,evidence],readEvidence,assertCurrent:()=>{},
  })
  await expect.soft(pending).rejects.toThrow('BID_PRODUCTION_ADOPTION_REQUIRED')
  expect(f.query).toHaveBeenCalledOnce()
  expect.soft(f.revisionQuery).not.toHaveBeenCalled()
  expect(readEvidence).not.toHaveBeenCalled()
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})

it.each([0,1])('allows explicit original adoption recovery after a failed refresh with %i prior rows',async count=>{
 const f=fixture({count,withRoot:true})
 try{
  const read=()=>inspectRegisteredAdoption(f.host,request)
  const prior=await read()
  prior.assertCurrent()
  f.query.mockRejectedValueOnce(Error('ADOPTION_UNAVAILABLE'))
  await expect(read()).rejects.toThrow()
  expect(()=>prior.assertCurrent()).toThrow()
  expect(f.query).toHaveBeenCalledTimes(2)
  expect(f.revisionQuery).toHaveBeenCalledTimes(count)
  const recovered=await read()
  recovered.assertCurrent()
  expect(recovered).toMatchObject(count?{recordFound:true,adoptionRef:'A',rootHashVerified:true}:
   {recordFound:false,requiresOriginalResultEvidence:true})
  expect(f.view.queryContext).toMatchObject({projectId:'P',candidateRevisionId:'C',requestKey:'K'})
  expect(f.query).toHaveBeenCalledTimes(3)
  expect(f.revisionQuery).toHaveBeenCalledTimes(count*2)
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})

it('reads a second original adoption without keeping the previous request identity',async()=>{
 const first={id:'A',projectId:'P',candidateRevisionId:'C',requestKey:'K',requestDigest:'D',previewRef:'PV',mergeRevisionId:'R',commitCheckRef:null}
 const second={...first,id:'A2',requestKey:'NEXT',requestDigest:'E'}
 const catalog=[first,second]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ContentAdoption:{modelBinding:{modelId:'M',modelName:'ContentAdoption'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},selectedAdoption:{commitMode:'staged',
   scopeFilter:{logic:'and',filters:['projectId','candidateRevisionId','requestKey'].map(field=>({field,operator:'eq',
    value:{Type:'GetInputParam',ParamName:field}}))}}}}}})
 const view=ds.getView('ContentAdoption','selectedAdoption')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentAdoption'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@ContentAdoption@selectedAdoption'?view:undefined},assertCurrent:()=>{}}
 try{
  const opened=await readContentAdoption(host,{candidateRevisionId:'C',requestKey:'K',requestDigest:'D',previewRef:'PV'})
  opened.assertCurrent()
  const next=await readContentAdoption(host,{candidateRevisionId:'C',requestKey:'NEXT',requestDigest:'E',previewRef:'PV'})
  expect(view.queryContext).toMatchObject({projectId:'P',candidateRevisionId:'C',requestKey:'NEXT'})
  expect(next).toMatchObject({recordFound:true,adoptionRef:'A2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('keeps the in-flight original adoption snapshot and rejects a competing adoption inspect',async()=>{
 const f=fixture()
 const execute=f.snapshotQuery.getMockImplementation()
 if(!execute)throw Error('TEST_ADOPTION_SNAPSHOT_QUERY_REQUIRED')
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 f.snapshotQuery.mockImplementationOnce(async()=>{await pending;return execute()})
 try{
  const opened=inspectRegisteredAdoption(f.host,request).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(f.snapshotQuery).toHaveBeenCalledOnce())
  await expect(inspectRegisteredAdoption(f.host,{...request,requestKey:'OTHER'}))
   .rejects.toThrow('CONTENT_SNAPSHOT_STALE')
  expect(f.view.queryContext).toMatchObject({projectId:'P',candidateRevisionId:'C',requestKey:'K'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_ADOPTION_PROOF_REQUIRED')
  expect(result).toMatchObject({recordFound:true,revisionEvidence:'SNAPSHOT_VERIFIED'})
  result.assertCurrent()
 }finally{release();f.ds.destroy()}
})
it('keeps the in-flight original adoption baseline and rejects a competing adoption inspect',async()=>{
 const f=fixture({withRoot:true})
 const execute=f.baselineQuery.getMockImplementation()
 if(!execute)throw Error('TEST_ADOPTION_BASELINE_QUERY_REQUIRED')
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 f.baselineQuery.mockImplementationOnce(async()=>{await pending;return execute()})
 try{
  const opened=inspectRegisteredAdoption(f.host,request).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(f.baselineQuery).toHaveBeenCalledOnce())
  await expect(inspectRegisteredAdoption(f.host,{...request,requestKey:'OTHER'}))
   .rejects.toThrow('CONTENT_BASELINE_STALE')
  expect(f.view.queryContext).toMatchObject({projectId:'P',candidateRevisionId:'C',requestKey:'K'})
  expect(f.baselineView.queryContext).toMatchObject({projectId:'P',baselineId:'B'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_ADOPTION_BASELINE_PROOF_REQUIRED')
  expect(result).toMatchObject({recordFound:true,revisionEvidence:'SNAPSHOT_VERIFIED',rootHashVerified:true})
  result.assertCurrent()
 }finally{release();f.ds.destroy()}
})
it('keeps the in-flight original adopted production baseline and rejects a competing production read',async()=>{
 const members=await Promise.all([
  {...document,nodeId:'C',parentId:'D',type:'chapter'},document,
  {...document,nodeId:'H',parentId:'C',type:'heading',value:'报价'},
 ].map(async payload=>({nodeId:payload.nodeId,nodeHash:await hashContentNode(payload),payload})))
 const f=fixture({withRoot:true,commitCheckRef:'CHECK',members})
 const execute=f.baselineQuery.getMockImplementation()
 if(!execute)throw Error('TEST_ADOPTED_PRODUCTION_BASELINE_QUERY_REQUIRED')
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 f.baselineQuery.mockImplementationOnce(async()=>{await pending;return execute()})
 const original={...request,projectId:'P'}
 const production={projectId:'P',documentId:'D',revisionId:'R',baselineId:'B',requestKey:'MAKE',
  toolVersionRef:'TOOL',outputOptions:{format:'PDF'}}
 const readEvidence:Parameters<typeof prepareAdoptedProduction>[2]['readEvidence']=async version=>({
  ...version,templateVersionRef:'T',ruleVersionRef:'RULE',factRefs:['F1'],formRequired:false,
  formVersionRef:null,requiredAttachmentRefs:[],attachmentRefs:[],
 })
 try{
  const opened=prepareAdoptedProduction(f.host,production,{
   adoption:[original,{...original,effect:'COMMITTED' as const,resultEvidenceRef:'RESULT'},
    {...original,kind:'COMMITTED' as const,resultEvidenceRef:'RESULT',adoptionRef:'A',mergeRevisionId:'R',commitCheckRef:'CHECK'}],
   readEvidence,assertCurrent:()=>{},
  }).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(f.baselineQuery).toHaveBeenCalledOnce())
  await expect(prepareAdoptedProduction(f.host,production,{
   adoption:[original,{...original,effect:'COMMITTED' as const,resultEvidenceRef:'RESULT'},
    {...original,kind:'COMMITTED' as const,resultEvidenceRef:'RESULT',adoptionRef:'A',mergeRevisionId:'R',commitCheckRef:'CHECK'}],
   readEvidence,assertCurrent:()=>{},
  })).rejects.toThrow('CONTENT_BASELINE_STALE')
  expect(f.view.queryContext).toMatchObject({projectId:'P',candidateRevisionId:'C',requestKey:'K'})
  expect(f.baselineView.queryContext).toMatchObject({projectId:'P',baselineId:'B'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_ADOPTED_PRODUCTION_BASELINE_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();f.ds.destroy()}
})
