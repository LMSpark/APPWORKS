import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {readContentReviewFindings,readFindingsForCompletedCoverage} from '@/views/features/application/smart-bid/authoring/model/review/content-review-findings-reader'
import {readContentReviewCoverageFromFindings} from '@/views/features/application/smart-bid/authoring/model/review/content-review-coverage-reader'
import {createBidFindingsScriptHost} from '@/views/features/application/smart-bid/collaboration/tasks/bid-findings-script-host'
import {prepareReviewFindingRecheck} from '@/views/features/application/smart-bid/domain/content/review/finding/review-finding-recheck'
import {prepareReviewFindingRegistration} from '@/views/features/application/smart-bid/domain/content/review/finding/review-finding-registration'
import {bidFindingsScenarioViews} from '@/views/features/application/smart-bid/collaboration/tasks/bid-findings-scenario-views'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('accepts complete zero findings and rejects findings from a different checker version',async()=>{
 const selection={targetHash:'a'.repeat(64),checkerHash:'b'.repeat(64)}
 const row={id:'F',projectId:'P',...selection,anchor:{nodeId:'N'},code:'V8',severity:'BLOCK',status:'OPEN',message:'缺证'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelId:'M',modelName:'CheckFinding'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFindings:bidFindingsScenarioViews('id').selectedReviewFindings},
 }}})
 const view=ds.getView('CheckFinding','selectedReviewFindings')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 let rows:Array<typeof row>=[]
 const executeQuery=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
   ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }))}}})}))
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 view.bindQueryExecutor({save,executeQuery})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const result=await readContentReviewFindings(host,[selection])
  expect(result.records).toEqual([])
  expect(view.filterExpression).toMatchObject({logic:'or',filters:[{logic:'and',filters:[
   {field:'targetHash',operator:'eq',value:selection.targetHash},{field:'checkerHash',operator:'eq',value:selection.checkerHash},
  ]}]})
  rows=[row]
  expect((await readContentReviewFindings(host,[selection])).records[0]).toMatchObject({id:'F',severity:'BLOCK'})
  let coverageCurrent=true
  const coverage={projectId:'P',revisionId:'R',completed:[{...selection,kind:'FILE' as const,targetId:'D',
   effectiveHash:'d'.repeat(64),versionHash:'e'.repeat(64),checkRef:'CHECK',checkedUses:[]}],
  assertCurrent:()=>{if(!coverageCurrent)throw Error('COVERAGE_STALE')},
  resolveAnchor:(anchor:unknown)=>{expect(anchor).toEqual({nodeId:'N'});return {kind:'FILE' as const,targetId:'D'}}}
  const combined=await readFindingsForCompletedCoverage(host,coverage)
  expect(combined.findings).toEqual([{id:'F',kind:'FILE',targetId:'D',effectiveHash:'d'.repeat(64),status:'OPEN',severity:'BLOCK'}])
  coverageCurrent=false
  expect(()=>combined.assertCurrent()).toThrow('COVERAGE_STALE')
  coverageCurrent=true
  const target={kind:'FILE' as const,targetId:'D',effectiveHash:'d'.repeat(64),versionHash:'e'.repeat(64),requiredUseIds:[]}
  const request={projectId:'P',revisionId:'R',targets:[target],assertCurrent:()=>{}}
  const review=await readContentReviewCoverageFromFindings(host,request,{approvals:[],readCompleted:async()=>coverage})
  expect(review.items[0]?.state).toBe('BLOCKED')
  coverage.completed.splice(0)
  expect.soft(review.assertCurrent).toThrow('CONTENT_REVIEW_FINDINGS_STALE')
  coverage.completed.push({...selection,kind:'FILE',targetId:'D',effectiveHash:target.effectiveHash,
   versionHash:target.versionHash,checkRef:'CHECK',checkedUses:[]})
  const pendingReview=readContentReviewCoverageFromFindings(host,request,{approvals:[],readCompleted:async()=>coverage})
  request.revisionId='NEXT'
  await expect.soft(pendingReview).rejects.toThrow('CONTENT_REVIEW_COVERAGE_STALE')
  request.revisionId='R'
  const page=createBidFindingsScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{readCoverage:async()=>coverage})
  const read=()=>page.invoke('bid.tasks.readFindings',{},new AbortController().signal)
  await expect(read()).resolves.toMatchObject({findings:[{id:'F',status:'OPEN'}]})
  rows=[{...row,checkerHash:'c'.repeat(64)}]
  await expect(read()).rejects.toThrow('CONTENT_REVIEW_FINDINGS_SCOPE')
  rows=[]
  view.queryConfig={...view.queryConfig,cacheType:'page'}
  await expect.soft(read()).rejects.toThrow('CONTENT_REVIEW_FINDINGS_VIEW_REQUIRED')
  view.queryConfig={...view.queryConfig,cacheType:'none'}
  const execute=executeQuery.getMockImplementation()!
  let release=()=>{}
  const pending=new Promise<void>(resolve=>{release=resolve})
  executeQuery.mockImplementationOnce(async()=>{
   const old=await execute()
   await pending
   return old
  })
  executeQuery.mockClear()
  const first=read().catch(error=>error)
  try{
   await vi.waitFor(()=>expect(executeQuery).toHaveBeenCalledTimes(1))
   await view.refresh()
  }finally{release()}
  expect.soft(await first).toMatchObject({message:'CONTENT_REVIEW_FINDINGS_STALE'})
  expect(save).not.toHaveBeenCalled()
 }finally{ds.destroy()}
})

it('registers one issue identity across matching observations and requires positive proof for coverage alone',async()=>{
 const target={kind:'FILE' as const,targetId:'DOC',versionRef:'V1',effectiveHash:'a'.repeat(64)}
 const request={projectId:'P',requestKey:'Q',target}
 const assertCurrent=()=>{}
 const finding={findingId:'F',positionRef:'PAGE-3',code:'MISMATCH',severity:'BLOCK' as const,remediatorId:null}
 const observation={projectId:'P',target,positionRef:'PAGE-3',code:'MISMATCH',evidenceRef:'SOURCE-2',assertCurrent}
 const earlier={...observation,evidenceRef:'SOURCE-1'}
 const source={projectId:'P',target,checkRef:'CHECK',ruleRef:'RULE-V1',authorityRef:'AUTH',reviewerId:'REVIEWER',
  checkedAt:'2026-11-18T10:00:00+08:00',finding,observations:[observation,earlier],assertCurrent}
 const prepared=await prepareReviewFindingRegistration(request,source)
 expect(prepared.record).toMatchObject({finding,evidenceRefs:['SOURCE-1','SOURCE-2']})
 const changing=prepareReviewFindingRegistration(request,source)
 observation.evidenceRef='REPLACED'
 await expect.soft(changing).rejects.toThrow('REVIEW_FINDING_REGISTRATION_STALE')
 expect.soft(prepared.assertCurrent).toThrow('REVIEW_FINDING_REGISTRATION_STALE')
 observation.evidenceRef='SOURCE-2'
 await expect.soft(prepareReviewFindingRegistration(request,{...source,checkedAt:'2026-02-30T10:00:00Z'}))
  .rejects.toThrow('REVIEW_FINDING_REGISTRATION_SCOPE')
 expect((await prepareReviewFindingRegistration(request,{...source,observations:[earlier,observation]})).requestDigest)
  .toBe(prepared.requestDigest)
 await expect(prepareReviewFindingRegistration(request,{...source,observations:[{...observation,positionRef:'OTHER'}]}))
  .rejects.toThrow('REVIEW_FINDING_REGISTRATION_SCOPE')
 await expect(prepareReviewFindingRegistration(request,{...source,observations:[]})).rejects.toThrow('REVIEW_FINDING_REGISTRATION_SCOPE')
 const coverage={...source,finding:null,observations:[]}
 const covered=await prepareReviewFindingRegistration(request,coverage)
 expect(covered.record).toMatchObject({checkRef:'CHECK',finding:null})
 await expect(prepareReviewFindingRegistration(request,{...coverage,checkRef:''})).rejects.toThrow('REVIEW_FINDING_REGISTRATION_SCOPE')
 const checkRow={id:'CHECK',projectId:'P',checkRef:'CHECK',state:'COMPLETED',targetKind:target.kind,targetId:target.targetId,
  targetVersionRef:target.versionRef,effectiveHash:target.effectiveHash,ruleRef:source.ruleRef,authorityRef:source.authorityRef,
  reviewerId:source.reviewerId,checkedAt:source.checkedAt}
 let saved=false
 const resultRow={id:'RESULT',projectId:'P',checkRef:'CHECK',requestKey:'Q',requestDigest:prepared.requestDigest,
  findingId:finding.findingId}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelName:'CheckFinding',modelId:'CHECK-M'},columns:Object.keys({...checkRow,...resultRow}).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidFindingsScenarioViews('id')},
 }}})
 try{
 const view=ds.getView('CheckFinding','originalCompletedCheck')
 if(!view)throw Error('TEST_COMPLETED_CHECK_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'coverage',readScope:()=> 'coverage',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...checkRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const registration=ds.getView('CheckFinding','originalFindingRegistration')
 if(!registration)throw Error('TEST_FINDING_REGISTRATION_VIEW_REQUIRED')
 const resultTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 registration.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:resultTable.identity,scope:'registration',readScope:()=> 'registration',
  snapshot:resultTable.applyResult({Result:{primaryKeyField:'id',data:{Count:saved?1:0,
   Items:saved?[{...resultRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]:[]}}}),
 })})
 const runtime={resolveView:(key:string)=>key==='S@CheckFinding@originalCompletedCheck'?view:
  key==='S@CheckFinding@originalFindingRegistration'?registration:undefined,generation:1,isLoaded:true,destroyed:false}
 const hasFinding=true
 const readRegistration=vi.fn(async()=>hasFinding?{finding,observations:source.observations,assertCurrent}:
  {finding:null,observations:[],assertCurrent})
 const submitAction=vi.fn(async()=>({receiptRef:'REGISTERED'}))
 const page=createBidFindingsScriptHost(runtime,{projectId:'P',scenarioId:'S',assertCurrent},{
  readCoverage:async()=>{throw Error('UNEXPECTED_COVERAGE')},readRegistration,submitAction,
 })
 const originalInput={checkRef:'CHECK',requestKey:'Q'}
 submitAction.mockImplementationOnce(async()=>{
  originalInput.requestKey='NEXT'
  return {receiptRef:'REGISTERED'}
 })
 const registrationSignal=new AbortController().signal
 const submitted=await page.invoke('bid.tasks.registerFinding',originalInput,registrationSignal)
 expect(submitted.assertCurrent).toThrow('BID_FINDINGS_PAGE_STALE')
 expect(submitted).toMatchObject({state:'SUBMITTED',receipt:{receiptRef:'REGISTERED'}})
 expect(submitAction).toHaveBeenCalledWith(expect.objectContaining({operationId:'43',requestKey:'Q'}),registrationSignal)
 readRegistration.mockClear()
 const registrationInput={checkRef:'CHECK',requestKey:'Q2'}
 const pending=page.invoke('bid.tasks.registerFinding',registrationInput,new AbortController().signal)
 registrationInput.checkRef='OTHER'
 await expect.soft(pending).rejects.toThrow('BID_FINDINGS_PAGE_STALE')
 expect.soft(readRegistration).not.toHaveBeenCalled()
 expect.soft(submitAction).toHaveBeenCalledOnce()
 const query={checkRef:'CHECK',requestKey:'Q',requestDigest:prepared.requestDigest}
 const recover=()=>page.invoke('bid.tasks.readFindingRegistration',query,new AbortController().signal)
 await expect(recover()).resolves.toMatchObject({state:'UNKNOWN'})
 saved=true
 const registered=await recover()
 expect(registered).toMatchObject({state:'REGISTERED',registrationRef:'RESULT',findingId:'F'})
 query.requestDigest=covered.requestDigest
 expect(registered.assertCurrent).toThrow('BID_FINDINGS_PAGE_STALE')
 await expect(recover()).rejects.toThrow('REVIEW_FINDING_REGISTRATION_RESULT_SCOPE')
 expect(readRegistration).not.toHaveBeenCalled()
 readRegistration.mockImplementationOnce(async()=>{
  const selected={finding,observations:source.observations,assertCurrent}
  queueMicrotask(()=>queueMicrotask(()=>{selected.observations=[]}))
  return selected
 })
 await expect.soft(page.invoke('bid.tasks.registerFinding',{checkRef:'CHECK',requestKey:'Q3'},new AbortController().signal))
  .rejects.toThrow('REVIEW_FINDING_REGISTRATION_STALE')
 expect(readRegistration).toHaveBeenCalledOnce()
 expect(submitAction).toHaveBeenCalledOnce()
 }finally{ds.destroy()}
})

it('prepares recheck only for the expected finding version and matching target evidence',async()=>{
 const scope={projectId:'P',findingId:'F'}
 const original={kind:'FILE' as const,targetId:'DOC',versionRef:'V1',effectiveHash:'a'.repeat(64)}
 const changed={...original,versionRef:'V2',effectiveHash:'b'.repeat(64)}
 const request={...scope,expectedFindingVersion:'F1',requestKey:'Q'}
 const current=true
 const assertCurrent=()=>{if(!current)throw Error('EVIDENCE_STALE')}
 const finding={...scope,versionRef:'F1',target:original,remediatorId:'AUTHOR',assertCurrent}
 const evidence={...scope,findingVersionRef:'F1',target:changed,evidenceRef:'RESOURCE-V2',assertCurrent}
 const decision={...scope,findingVersionRef:'F1',target:changed,reviewerId:'REVIEWER',authorityRef:'AUTH',
  ruleRef:'RULE-V1',outcome:'CORRECTED' as const,waiverRef:null,independenceRequired:true,assertCurrent}
 const source={finding,evidence,decision}
 const prepared=await prepareReviewFindingRecheck(request,source)
 expect(prepared.record).toMatchObject({originalTarget:original,checkedTarget:changed,outcome:'CORRECTED',expectedFindingVersion:'F1'})
 expect((await prepareReviewFindingRecheck(request,source)).requestDigest).toBe(prepared.requestDigest)
 await expect(prepareReviewFindingRecheck({...request,expectedFindingVersion:'F2'},source)).rejects.toThrow('REVIEW_FINDING_RECHECK_SCOPE')
 await expect(prepareReviewFindingRecheck(request,{...source,evidence:{...evidence,target:original}}))
  .rejects.toThrow('REVIEW_FINDING_RECHECK_TARGET')
 await expect(prepareReviewFindingRecheck(request,{...source,decision:{...decision,reviewerId:'AUTHOR'}}))
  .rejects.toThrow('REVIEW_FINDING_RECHECK_DECISION')
 await expect(prepareReviewFindingRecheck(request,{...source,decision:{...decision,outcome:'WAIVED'}}))
  .rejects.toThrow('REVIEW_FINDING_RECHECK_DECISION')
 const row={id:'F1',...scope,versionRef:'F1',targetKind:original.kind,targetId:original.targetId,
  targetVersionRef:original.versionRef,effectiveHash:original.effectiveHash,remediatorId:'AUTHOR'}
 let registered=false
 const resultRow={...request,id:'RECHECK',requestDigest:prepared.requestDigest,outcome:'CORRECTED',evidenceRef:'RESOURCE-V2'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelName:'CheckFinding',modelId:'M'},columns:Object.keys({...row,...resultRow}).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidFindingsScenarioViews('id')},
 }}})
 try{
 const view=ds.getView('CheckFinding','originalRecheckFinding')
 if(!view)throw Error('TEST_ORIGINAL_FINDING_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 const hidden=false
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'recheck',readScope:()=> 'recheck',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:hidden?['targetVersionRef']:[],m:[],d:false}}]}}}),
 })})
 const resultView=ds.getView('CheckFinding','originalRecheckResult')
 if(!resultView)throw Error('TEST_RECHECK_RESULT_VIEW_REQUIRED')
 const resultTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 resultView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:resultTable.identity,scope:'result',readScope:()=> 'result',
  snapshot:resultTable.applyResult({Result:{primaryKeyField:'id',data:{Count:registered?1:0,
   Items:registered?[{...resultRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]:[]}}}),
 })})
 const runtime={resolveView:(key:string)=>key==='S@CheckFinding@originalRecheckFinding'?view:
  key==='S@CheckFinding@originalRecheckResult'?resultView:undefined,
  generation:1,isLoaded:true,destroyed:false}
 const readRecheck=vi.fn(async()=>({decision,evidence}))
 const submitAction=vi.fn(async()=>({receiptRef:'RECHECKED'}))
 const owner={projectId:'P',scenarioId:'S',assertCurrent}
 const sources={readCoverage:async()=>{throw Error('UNEXPECTED_COVERAGE')},readRecheck,submitAction}
 const page=createBidFindingsScriptHost(runtime,owner,sources)
 const recheckSignal=new AbortController().signal
 const submitted=await page.invoke('bid.tasks.registerRecheck',{findingId:'F',expectedFindingVersion:'F1',requestKey:'Q'},
  recheckSignal)
 expect(submitted).toMatchObject({state:'SUBMITTED',receipt:{receiptRef:'RECHECKED'}})
 expect(submitAction).toHaveBeenCalledWith(expect.objectContaining({operationId:'44',requestKey:'Q'}),recheckSignal)
 readRecheck.mockClear()
 const query={findingId:'F',expectedFindingVersion:'F1',requestKey:'Q',requestDigest:prepared.requestDigest}
 const lookup=()=>page.invoke('bid.tasks.readRecheckResult',query,new AbortController().signal)
 const missing=await lookup()
 expect(missing).toMatchObject({state:'UNKNOWN'})
 query.expectedFindingVersion='F2'
 expect.soft(missing.assertCurrent).toThrow('BID_FINDINGS_PAGE_STALE')
 query.expectedFindingVersion='F1'
 owner.projectId='OTHER'
 expect.soft(page.assertCurrent).toThrow('BID_FINDINGS_PAGE_STALE')
 owner.projectId='P'
 registered=true
 await expect(lookup()).resolves.toMatchObject({state:'REGISTERED',outcome:'CORRECTED',evidenceRef:'RESOURCE-V2'})
 resultRow.requestDigest='c'.repeat(64)
 await expect(lookup()).rejects.toThrow('REVIEW_FINDING_RECHECK_RESULT_SCOPE')
 expect(readRecheck).not.toHaveBeenCalled()
 readRecheck.mockImplementationOnce(async()=>{
  queueMicrotask(()=>{decision.findingVersionRef='F2'})
  return {decision,evidence}
 })
 await expect(page.invoke('bid.tasks.registerRecheck',{findingId:'F',expectedFindingVersion:'F1',requestKey:'Q2'},
  new AbortController().signal)).rejects.toThrow()
 expect(submitAction).toHaveBeenCalledOnce()
 decision.findingVersionRef='F1'
 for(const key of ['decision','evidence'] as const){
  const current={decision,evidence}
  readRecheck.mockImplementationOnce(async()=>{
   queueMicrotask(()=>queueMicrotask(()=>{
    if(key==='decision')current.decision={...decision,reviewerId:'OTHER'}
    else current.evidence={...evidence,evidenceRef:'OTHER'}
   }))
   return current
  })
  await expect.soft(page.invoke('bid.tasks.registerRecheck',{findingId:'F',expectedFindingVersion:'F1',requestKey:key},
   new AbortController().signal)).rejects.toThrow('REVIEW_FINDING_RECHECK_STALE')
 }
 expect(submitAction).toHaveBeenCalledOnce()
 const replacement=vi.fn(async()=>({receiptRef:'OTHER'}))
 readRecheck.mockImplementationOnce(async()=>{
  sources.submitAction=replacement
  return {decision,evidence}
 })
 const retry={findingId:'F',expectedFindingVersion:'F1',requestKey:'ORIGINAL'}
 await expect.soft(page.invoke('bid.tasks.registerRecheck',retry,new AbortController().signal)).rejects.toThrow('BID_FINDINGS_PAGE_STALE')
 expect.soft(replacement).not.toHaveBeenCalled()
 sources.submitAction=submitAction
 expect.soft(submitAction).toHaveBeenCalledOnce()
 const second=prepareReviewFindingRecheck(request,source)
 evidence.evidenceRef='OTHER'
 await expect.soft(second).rejects.toThrow('REVIEW_FINDING_RECHECK_STALE')
 expect.soft(prepared.assertCurrent).toThrow('REVIEW_FINDING_RECHECK_STALE')
 }finally{ds.destroy()}
})
it('does not report a filtered subset of resolved findings as complete coverage',async()=>{
 const config=bidFindingsScenarioViews('id').selectedReviewFindings
 config.scopeFilter={logic:'and',filters:[
  {field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}},
  {field:'status',operator:'eq',value:'RESOLVED'},
 ]}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelId:'M',modelName:'CheckFinding'},columns:['id','projectId','status'].map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFindings:config},
 }}})
 try{
  const view=ds.getView('CheckFinding','selectedReviewFindings')!
  const query=vi.spyOn(view,'requestRefresh')
  const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
  await expect(readContentReviewFindings(host,[{targetHash:'a'.repeat(64),checkerHash:'b'.repeat(64)}]))
   .rejects.toThrow('CONTENT_REVIEW_FINDINGS_VIEW_REQUIRED')
  expect(query).not.toHaveBeenCalled()
 }finally{ds.destroy()}
})

it('batch-reads a second findings set without keeping the previous checker filter',async()=>{
 const first={targetHash:'a'.repeat(64),checkerHash:'b'.repeat(64)}
 const second={targetHash:'c'.repeat(64),checkerHash:'d'.repeat(64)}
 const catalog=[{id:'F',projectId:'P',...first,anchor:{nodeId:'N'},code:'V8',severity:'BLOCK',status:'OPEN',message:'缺证'},
  {id:'G',projectId:'P',...second,anchor:{nodeId:'M'},code:'V9',severity:'BLOCK',status:'OPEN',message:'缺件'}]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelId:'M',modelName:'CheckFinding'},
  columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFindings:bidFindingsScenarioViews('id').selectedReviewFindings},
 }}})
 const view=ds.getView('CheckFinding','selectedReviewFindings')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   if('filters' in node&&Array.isArray(node.filters)){for(const child of node.filters)collect(child);return}
   if('field' in node&&node.field==='targetHash'&&'value' in node&&typeof node.value==='string')requested.add(node.value)
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.targetHash))
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 }})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readContentReviewFindings(host,[first])
  expect(opened.records.map(item=>item['id'])).toEqual(['F'])
  opened.assertCurrent()
  const next=await readContentReviewFindings(host,[second])
  expect(JSON.stringify(view.filterExpression)).toContain(second.targetHash)
  expect(JSON.stringify(view.filterExpression)).not.toContain(first.targetHash)
  expect(next.records.map(item=>item['id'])).toEqual(['G'])
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original findings batch and rejects a competing batch read',async()=>{
 const first={targetHash:'a'.repeat(64),checkerHash:'b'.repeat(64)}
 const second={targetHash:'c'.repeat(64),checkerHash:'d'.repeat(64)}
 const catalog=[{id:'F',projectId:'P',...first,anchor:{nodeId:'N'},code:'V8',severity:'BLOCK',status:'OPEN',message:'缺证'},
  {id:'G',projectId:'P',...second,anchor:{nodeId:'M'},code:'V9',severity:'BLOCK',status:'OPEN',message:'缺件'}]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelId:'M',modelName:'CheckFinding'},
  columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFindings:bidFindingsScenarioViews('id').selectedReviewFindings},
 }}})
 const view=ds.getView('CheckFinding','selectedReviewFindings')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 const query=vi.fn(async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   if('filters' in node&&Array.isArray(node.filters)){for(const child of node.filters)collect(child);return}
   if('field' in node&&node.field==='targetHash'&&'value' in node&&typeof node.value==='string')requested.add(node.value)
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.targetHash))
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  return query.getMockImplementation()!(_view,params)
 })
 try{
  const opened=readContentReviewFindings(host,[first]).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentReviewFindings(host,[second])).rejects.toThrow('CONTENT_REVIEW_FINDINGS_STALE')
  expect(JSON.stringify(view.filterExpression)).toContain(first.targetHash)
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
 }finally{release();ds.destroy()}
})

it('reads a second original finding registration without keeping the previous request identity',async()=>{
 const target={kind:'CONTENT' as const,targetId:'NODE',versionRef:'REV',effectiveHash:'a'.repeat(64)}
 const firstCheck={id:'CHECK',projectId:'P',checkRef:'CHECK',state:'COMPLETED',targetKind:target.kind,targetId:target.targetId,
  targetVersionRef:target.versionRef,effectiveHash:target.effectiveHash,ruleRef:'RULE-V1',authorityRef:'AUTH',
  reviewerId:'REVIEWER',checkedAt:'2026-11-18T10:00:00+08:00'}
 const secondCheck={...firstCheck,id:'CHECK2',checkRef:'CHECK2'}
 const checks=[firstCheck,secondCheck]
 const request={projectId:'P',requestKey:'Q',target}
 const finding={findingId:'F',positionRef:'PAGE-3',code:'MISMATCH',severity:'BLOCK' as const,remediatorId:null}
 const observation={projectId:'P',target,positionRef:'PAGE-3',code:'MISMATCH',evidenceRef:'SOURCE-2',assertCurrent:()=>{}}
 const source={projectId:'P',target,checkRef:'CHECK',ruleRef:firstCheck.ruleRef,authorityRef:firstCheck.authorityRef,
  reviewerId:firstCheck.reviewerId,checkedAt:firstCheck.checkedAt,finding,observations:[observation],assertCurrent:()=>{}}
 const firstPrepared=await prepareReviewFindingRegistration(request,source)
 const secondPrepared=await prepareReviewFindingRegistration({...request,requestKey:'Q2'},{...source,checkRef:'CHECK2'})
 const firstResult={id:'RESULT',projectId:'P',checkRef:'CHECK',requestKey:'Q',requestDigest:firstPrepared.requestDigest,findingId:'F'}
 const secondResult={id:'RESULT2',projectId:'P',checkRef:'CHECK2',requestKey:'Q2',requestDigest:secondPrepared.requestDigest,findingId:'F'}
 const results=[firstResult,secondResult]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelName:'CheckFinding',modelId:'CHECK-M'},columns:Object.keys({...firstCheck,...firstResult}).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidFindingsScenarioViews('id')},
 }}})
 const view=ds.getView('CheckFinding','originalCompletedCheck')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=checks.find(item=>item.checkRef===params.context?.['checkRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'coverage',readScope:()=>'coverage',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const registration=ds.getView('CheckFinding','originalFindingRegistration')!,resultTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 registration.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=results.find(item=>item.requestKey===params.context?.['requestKey']&&item.checkRef===params.context?.['checkRef'])
  return new DataSpaceQueryContext({identity:resultTable.identity,scope:'registration',readScope:()=>'registration',
   snapshot:resultTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const runtime={resolveView:(key:string)=>key==='S@CheckFinding@originalCompletedCheck'?view:
  key==='S@CheckFinding@originalFindingRegistration'?registration:undefined,generation:1,isLoaded:true,destroyed:false}
 const page=createBidFindingsScriptHost(runtime,{projectId:'P',scenarioId:'S',assertCurrent:()=>{}},{
  readCoverage:async()=>{throw Error('UNEXPECTED_COVERAGE')},
  readRegistration:async()=>({finding,observations:source.observations,assertCurrent:()=>{}}),
  submitAction:async()=>({receiptRef:'REGISTERED'}),
 })
 try{
  const opened=await page.invoke('bid.tasks.readFindingRegistration',
   {checkRef:'CHECK',requestKey:'Q',requestDigest:firstPrepared.requestDigest},new AbortController().signal)
  if(!opened||typeof opened!=='object'||!('assertCurrent' in opened)||typeof opened.assertCurrent!=='function')
   throw Error('TEST_FINDING_REGISTRATION_PROOF_REQUIRED')
  opened.assertCurrent()
  const next=await page.invoke('bid.tasks.readFindingRegistration',
   {checkRef:'CHECK2',requestKey:'Q2',requestDigest:secondPrepared.requestDigest},new AbortController().signal)
  expect(registration.queryContext).toMatchObject({projectId:'P',checkRef:'CHECK2',requestKey:'Q2'})
  expect(next).toMatchObject({state:'REGISTERED',registrationRef:'RESULT2'})
  expect(()=>opened.assertCurrent()).toThrow()
  if(!next||typeof next!=='object'||!('assertCurrent' in next)||typeof next.assertCurrent!=='function')
   throw Error('TEST_FINDING_REGISTRATION_PROOF_REQUIRED')
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('reads a second original finding recheck result without keeping the previous request identity',async()=>{
 const scope={projectId:'P',findingId:'F'}
 const original={kind:'FILE' as const,targetId:'DOC',versionRef:'V1',effectiveHash:'a'.repeat(64)}
 const changed={...original,versionRef:'V2',effectiveHash:'b'.repeat(64)}
 const firstRequest={...scope,expectedFindingVersion:'F1',requestKey:'Q'}
 const secondRequest={...firstRequest,requestKey:'Q2'}
 const finding={...scope,versionRef:'F1',target:original,remediatorId:'AUTHOR',assertCurrent:()=>{}}
 const evidence={...scope,findingVersionRef:'F1',target:changed,evidenceRef:'RESOURCE-V2',assertCurrent:()=>{}}
 const decision={...scope,findingVersionRef:'F1',target:changed,reviewerId:'REVIEWER',authorityRef:'AUTH',
  ruleRef:'RULE-V1',outcome:'CORRECTED' as const,waiverRef:null,independenceRequired:true,assertCurrent:()=>{}}
 const first=await prepareReviewFindingRecheck(firstRequest,{finding,evidence,decision})
 const second=await prepareReviewFindingRecheck(secondRequest,{finding,evidence,decision})
 const catalog=[
  {id:'RECHECK',projectId:'P',findingId:'F',expectedFindingVersion:'F1',requestKey:'Q',
   requestDigest:first.requestDigest,outcome:'CORRECTED',evidenceRef:'RESOURCE-V2'},
  {id:'RECHECK2',projectId:'P',findingId:'F',expectedFindingVersion:'F1',requestKey:'Q2',
   requestDigest:second.requestDigest,outcome:'CORRECTED',evidenceRef:'RESOURCE-V3'},
 ]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelName:'CheckFinding',modelId:'M'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidFindingsScenarioViews('id')},
 }}})
 const view=ds.getView('CheckFinding','originalRecheckResult')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'result',readScope:()=>'result',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const runtime={resolveView:(key:string)=>key==='S@CheckFinding@originalRecheckResult'?view:undefined,
  generation:1,isLoaded:true,destroyed:false}
 const page=createBidFindingsScriptHost(runtime,{projectId:'P',scenarioId:'S',assertCurrent:()=>{}},{
  readCoverage:async()=>{throw Error('UNEXPECTED_COVERAGE')},
  readRecheck:async()=>{throw Error('UNEXPECTED_RECHECK')},
  submitAction:async()=>{throw Error('NO_WRITE')},
 })
 try{
  const opened=await page.invoke('bid.tasks.readRecheckResult',
   {findingId:'F',expectedFindingVersion:'F1',requestKey:'Q',requestDigest:first.requestDigest},new AbortController().signal)
  if(!opened||typeof opened!=='object'||!('assertCurrent' in opened)||typeof opened.assertCurrent!=='function')
   throw Error('TEST_RECHECK_RESULT_PROOF_REQUIRED')
  opened.assertCurrent()
  const next=await page.invoke('bid.tasks.readRecheckResult',
   {findingId:'F',expectedFindingVersion:'F1',requestKey:'Q2',requestDigest:second.requestDigest},new AbortController().signal)
  expect(view.queryContext).toMatchObject({projectId:'P',findingId:'F',expectedFindingVersion:'F1',requestKey:'Q2'})
  expect(next).toMatchObject({state:'REGISTERED',recheckRef:'RECHECK2',evidenceRef:'RESOURCE-V3'})
  expect(()=>opened.assertCurrent()).toThrow()
  if(!next||typeof next!=='object'||!('assertCurrent' in next)||typeof next.assertCurrent!=='function')
   throw Error('TEST_RECHECK_RESULT_PROOF_REQUIRED')
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original findings host read and rejects a competing findings read',async()=>{
 const selection={targetHash:'a'.repeat(64),checkerHash:'b'.repeat(64)}
 const row={id:'F',projectId:'P',...selection,anchor:{nodeId:'N'},code:'V8',severity:'BLOCK',status:'OPEN',message:'缺证'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelId:'M',modelName:'CheckFinding'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFindings:bidFindingsScenarioViews('id').selectedReviewFindings},
 }}})
 const view=ds.getView('CheckFinding','selectedReviewFindings')
 if(!view)throw Error('TEST_FINDINGS_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 const executeQuery=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}})}))
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery})
 const coverage={projectId:'P',revisionId:'R',completed:[{...selection,kind:'FILE' as const,targetId:'D',
  effectiveHash:'d'.repeat(64),versionHash:'e'.repeat(64),checkRef:'CHECK',checkedUses:[]}],
  assertCurrent:()=>{},
  resolveAnchor:(anchor:unknown)=>{expect(anchor).toEqual({nodeId:'N'});return {kind:'FILE' as const,targetId:'D'}}}
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const page=createBidFindingsScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  readCoverage:async()=>coverage,
 })
 const execute=executeQuery.getMockImplementation()
 if(!execute)throw Error('TEST_FINDINGS_QUERY_IMPL_REQUIRED')
 let hang=false,release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 executeQuery.mockImplementation(async()=>{
  if(hang)await pending
  return execute()
 })
 try{
  const opened0=await page.invoke('bid.tasks.readFindings',{},new AbortController().signal)
  if(!opened0||typeof opened0!=='object'||!('assertCurrent' in opened0)||typeof opened0.assertCurrent!=='function')
   throw Error('TEST_FINDINGS_HOST_PROOF_REQUIRED')
  opened0.assertCurrent()
  hang=true
  const opened=page.invoke('bid.tasks.readFindings',{},new AbortController().signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(view.requestState).toBe(2))
  await expect(page.invoke('bid.tasks.readFindings',{},new AbortController().signal))
   .rejects.toThrow('CONTENT_REVIEW_FINDINGS_STALE')
  expect(view.filterExpression).toMatchObject({logic:'or',filters:[{logic:'and',filters:[
   {field:'targetHash',operator:'eq',value:selection.targetHash},{field:'checkerHash',operator:'eq',value:selection.checkerHash},
  ]}]})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_FINDINGS_HOST_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original finding registration and rejects a competing prepare',async()=>{
 const target={kind:'FILE' as const,targetId:'DOC',versionRef:'V1',effectiveHash:'a'.repeat(64)}
 const finding={findingId:'F',positionRef:'PAGE-3',code:'MISMATCH',severity:'BLOCK' as const,remediatorId:null}
 const observation={projectId:'P',target,positionRef:'PAGE-3',code:'MISMATCH',evidenceRef:'SOURCE-2',assertCurrent:()=>{}}
 const checkRow={id:'CHECK',projectId:'P',checkRef:'CHECK',state:'COMPLETED',targetKind:target.kind,targetId:target.targetId,
  targetVersionRef:target.versionRef,effectiveHash:target.effectiveHash,ruleRef:'RULE-V1',authorityRef:'AUTH',
  reviewerId:'REVIEWER',checkedAt:'2026-11-18T10:00:00+08:00'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelName:'CheckFinding',modelId:'CHECK-M'},
  columns:Object.keys(checkRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidFindingsScenarioViews('id')},
 }}})
 const view=ds.getView('CheckFinding','originalCompletedCheck')
 if(!view)throw Error('TEST_COMPLETED_CHECK_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'coverage',readScope:()=>'coverage',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...checkRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 let hang=false,callbackStarted=false,release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const runtime={resolveView:(key:string)=>key==='S@CheckFinding@originalCompletedCheck'?view:undefined,
  generation:1,isLoaded:true,destroyed:false}
 const page=createBidFindingsScriptHost(runtime,{projectId:'P',scenarioId:'S',assertCurrent:()=>{}},{
  readRegistration:async()=>{
   if(hang){callbackStarted=true;await pending}
   return {finding,observations:[observation],assertCurrent:()=>{}}
  },
 })
 try{
  const opened0=await page.invoke('bid.tasks.prepareFindingRegistration',{checkRef:'CHECK',requestKey:'Q'},new AbortController().signal)
  if(!opened0||typeof opened0!=='object'||!('assertCurrent' in opened0)||typeof opened0.assertCurrent!=='function')
   throw Error('TEST_FINDING_PREPARE_PROOF_REQUIRED')
  opened0.assertCurrent()
  hang=true
  const opened=page.invoke('bid.tasks.prepareFindingRegistration',{checkRef:'CHECK',requestKey:'Q'},new AbortController().signal)
   .catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(callbackStarted).toBe(true))
  const competing=page.invoke('bid.tasks.prepareFindingRegistration',{checkRef:'CHECK2',requestKey:'Q2'},new AbortController().signal)
   .catch((error:unknown)=>error)
  await Promise.resolve()
  await expect(competing).resolves.toMatchObject({message:'BID_FINDINGS_PAGE_STALE'})
  expect(view.queryContext).toMatchObject({projectId:'P',checkRef:'CHECK'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_FINDING_PREPARE_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original finding recheck and rejects a competing prepare',async()=>{
 const original={kind:'FILE' as const,targetId:'DOC',versionRef:'V1',effectiveHash:'a'.repeat(64)}
 const changed={...original,versionRef:'V2',effectiveHash:'b'.repeat(64)}
 const evidence={projectId:'P',findingId:'F',findingVersionRef:'F1',target:changed,evidenceRef:'RESOURCE-V2',assertCurrent:()=>{}}
 const decision={projectId:'P',findingId:'F',findingVersionRef:'F1',target:changed,reviewerId:'REVIEWER',authorityRef:'AUTH',
  ruleRef:'RULE-V1',outcome:'CORRECTED' as const,waiverRef:null,independenceRequired:true,assertCurrent:()=>{}}
 const row={id:'F1',projectId:'P',findingId:'F',versionRef:'F1',targetKind:original.kind,targetId:original.targetId,
  targetVersionRef:original.versionRef,effectiveHash:original.effectiveHash,remediatorId:'AUTHOR'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{CheckFinding:{
  modelBinding:{modelName:'CheckFinding',modelId:'M'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidFindingsScenarioViews('id')},
 }}})
 const view=ds.getView('CheckFinding','originalRecheckFinding')
 if(!view)throw Error('TEST_ORIGINAL_FINDING_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'recheck',readScope:()=>'recheck',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 let hang=false,callbackStarted=false,release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const runtime={resolveView:(key:string)=>key==='S@CheckFinding@originalRecheckFinding'?view:undefined,
  generation:1,isLoaded:true,destroyed:false}
 const page=createBidFindingsScriptHost(runtime,{projectId:'P',scenarioId:'S',assertCurrent:()=>{}},{
  readRecheck:async()=>{
   if(hang){callbackStarted=true;await pending}
   return {decision,evidence}
  },
 })
 try{
  const opened0=await page.invoke('bid.tasks.prepareRecheck',
   {findingId:'F',expectedFindingVersion:'F1',requestKey:'Q'},new AbortController().signal)
  if(!opened0||typeof opened0!=='object'||!('assertCurrent' in opened0)||typeof opened0.assertCurrent!=='function')
   throw Error('TEST_RECHECK_PREPARE_PROOF_REQUIRED')
  opened0.assertCurrent()
  hang=true
  const opened=page.invoke('bid.tasks.prepareRecheck',
   {findingId:'F',expectedFindingVersion:'F1',requestKey:'Q'},new AbortController().signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(callbackStarted).toBe(true))
  const competing=page.invoke('bid.tasks.prepareRecheck',
   {findingId:'F2',expectedFindingVersion:'F1',requestKey:'Q2'},new AbortController().signal).catch((error:unknown)=>error)
  await expect(competing).resolves.toMatchObject({message:'BID_FINDINGS_PAGE_STALE'})
  expect(view.queryContext).toMatchObject({projectId:'P',findingId:'F',versionRef:'F1'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_RECHECK_PREPARE_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
