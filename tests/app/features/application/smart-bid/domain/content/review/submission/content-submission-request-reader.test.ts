import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {contentSubmissionScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {readRegisteredSubmissionRequest} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-request-reader'
import {readRegisteredSubmissionEvents} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-events-reader'
import {createContentSubmissionScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host'
import page13 from '@/views/features/application/smart-bid/authoring/page13/script.js?raw'
import page14 from '@/views/features/application/smart-bid/authoring/page14/script.js?raw'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('reads a fixed original request and rejects payload drift despite an unchanged stored digest',async()=>{
 const payload={projectId:'P',attemptRef:'A',requestKey:'Q',channelId:'PORTAL',enterpriseId:'ENT',objectRef:'LOT',priorAttemptRef:'OLD'}
 const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.submission-request/1',payload]))
 const row={id:'A',projectId:'P',requestKey:'Q',requestDigest,requestPayload:payload}
 const exact={projectId:'P',attemptRef:'A',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL',requestDigest}
 const event={...exact,kind:'DISPATCHED',eventRef:'EVENT',actualObjectRef:'PACKAGE'}
 const originalEvents={...exact,id:'A',events:Array.of<Record<string,unknown>>(event),combinedWithdrawalTarget:null as string|null}
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionAttempt:{
  modelBinding:{modelId:'M',modelName:'SubmissionAttempt'},columns:Object.keys({...row,...originalEvents}).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalRequest:pageViews.SubmissionAttempt.originalRequest,originalEvents:pageViews.SubmissionAttempt.originalEvents},
 }}})
 const view=ds.getView('SubmissionAttempt','originalRequest')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionAttempt'})
 let rows:typeof row[]=[]
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 view.bindQueryExecutor({save,executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:rows.length,Items:rows.map(item=>({...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))}}}),
 })})
 const eventView=ds.getView('SubmissionAttempt','originalEvents')
 if(!eventView)throw Error('TEST_SUBMISSION_EVENT_VIEW_REQUIRED')
 const eventTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionAttempt'})
 let eventRowVisible=true
 const executeEvents=vi.fn(async()=>{
  const items=eventRowVisible?[{...originalEvents,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]:[]
  return new DataSpaceQueryContext({identity:eventTable.identity,scope:'events',readScope:()=> 'events',
   snapshot:eventTable.applyResult({Result:{primaryKeyField:'id',data:{Count:items.length,Items:items}}}),
  })
 })
 eventView.bindQueryExecutor({save,executeQuery:executeEvents})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionAttempt@originalRequest'?view:
  key==='S@SubmissionAttempt@originalEvents'?eventView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const original={...payload,requestDigest}
 try{
  const missing=await readRegisteredSubmissionRequest(host,original)
  expect(missing.state).toBe('UNKNOWN')
  host.projectId='OTHER'
  expect(()=>missing.assertCurrent()).toThrow('SUBMISSION_REQUEST_READ_STALE')
  host.projectId='P'
  const page=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host)
  const signal=new AbortController().signal
  const readPage=()=>page.invoke('content.submission.readOriginal',original,signal)
  view.filterExpression={field:'id',operator:'eq',value:'OTHER'}
  await expect(readPage()).rejects.toThrow('SUBMISSION_REQUEST_READ_VIEW')
  view.filterExpression=undefined
  await expect(readPage()).resolves.toMatchObject({status:'UNKNOWN',registered:false})
  expect(executeEvents).not.toHaveBeenCalled()
  rows=[row]
  const result=await readRegisteredSubmissionRequest(host,original)
  expect(result).toMatchObject({state:'REGISTERED',attemptRef:'A',requestDigest})
  original.requestDigest='a'.repeat(64)
  expect(()=>result.assertCurrent()).toThrow('SUBMISSION_REQUEST_READ_STALE')
  original.requestDigest=requestDigest
  eventView.filterExpression={field:'id',operator:'eq',value:'OTHER'}
  await expect(readPage()).rejects.toThrow('SUBMISSION_EVENTS_VIEW_REQUIRED')
  expect(executeEvents).not.toHaveBeenCalled()
  eventView.filterExpression=undefined
  const projected=await readPage()
  expect(projected).toMatchObject({status:'DISPATCHED',registered:true,evidenceRef:'EVENT'})
  expect(executeEvents).toHaveBeenCalledOnce()
  expect(eventView.queryContext).toMatchObject(exact)
  originalEvents.combinedWithdrawalTarget='OLD'
  await expect(readPage()).rejects.toThrow('SUBMISSION_PAGE_WITHDRAWAL_SCOPE')
  originalEvents.combinedWithdrawalTarget=null
  event.channelId='OTHER'
  await expect(readPage()).rejects.toThrow('SUBMISSION_EVENTS_EVIDENCE')
  rows=[{...row,requestPayload:{...payload,channelId:'OTHER'}}]
  await expect(readRegisteredSubmissionRequest(host,original)).rejects.toThrow('SUBMISSION_REQUEST_READ_CONFLICT')
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(()=>projected.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  const combinedPayload={...payload,combinedWithdrawalTarget:'WITHDRAW_TARGET'}
  const combinedDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.submission-request/1',combinedPayload]))
  rows=[{...row,requestDigest:combinedDigest,requestPayload:combinedPayload}]
  originalEvents.requestDigest=combinedDigest
  Object.assign(event,{channelId:'PORTAL',requestDigest:combinedDigest})
  const readCombined=()=>page.invoke('content.submission.readOriginal',{...original,requestDigest:combinedDigest},signal)
  eventRowVisible=false
  await expect(readCombined()).resolves.toMatchObject({status:'UNKNOWN',registered:true,
   combinedWithdrawalTarget:'WITHDRAW_TARGET',newDelivery:null,oldWithdrawal:null})
  eventRowVisible=true
  await expect(readCombined()).rejects.toThrow('SUBMISSION_PAGE_WITHDRAWAL_SCOPE')
  originalEvents.combinedWithdrawalTarget=combinedPayload.combinedWithdrawalTarget
  await expect(readCombined()).resolves.toMatchObject({status:'PARTIAL',newDelivery:{evidenceRef:'EVENT'},oldWithdrawal:null})
  expect(save).not.toHaveBeenCalled()
  originalEvents.events.push({...exact,requestDigest:combinedDigest,kind:'NOT_EXECUTED',eventRef:'TERM'})
  await expect(readCombined()).resolves.toMatchObject({registered:true,status:'UNKNOWN',observations:[
   {kind:'DISPATCHED',actualObjectRef:'PACKAGE'},{kind:'NOT_EXECUTED',eventRef:'TERM'},
  ]})
  expect(save).not.toHaveBeenCalled()
  const base={...exact,requestDigest:combinedDigest,eventRef:'TERM'}
  for(const conflict of [
   {kind:'NOT_EXECUTED',actualObjectRef:'PACKAGE'},
   {kind:'NOT_EXECUTED',targetAttemptRef:'WITHDRAW_TARGET'},
   {kind:'NOT_EXECUTED',fileVersionId:'FILE'},
   {kind:'NOT_EXECUTED',uploadEventRef:'UPLOAD'},
   {kind:'UPLOADED',fileVersionId:'FILE',actualObjectRef:'PACKAGE'},
   {kind:'DISPATCHED',actualObjectRef:'PACKAGE',targetAttemptRef:'WITHDRAW_TARGET'},
   {kind:'WITHDRAWAL_SENT',targetAttemptRef:'WITHDRAW_TARGET',actualObjectRef:'PACKAGE'},
  ]){
   originalEvents.events=[{...base,...conflict}]
   await expect.soft(readCombined()).rejects.toThrow('SUBMISSION_EVENTS_EVIDENCE')
  }
  originalEvents.events=[{...base,kind:'NOT_EXECUTED'}]
  await expect(readCombined()).resolves.toMatchObject({status:'NOT_EXECUTED',evidenceRef:'TERM'})
  expect(save).not.toHaveBeenCalled()
  for(const script of [page13,page14])expect(script.trim()).toBe('')
  for(const field of ['attemptRef','requestKey','requestDigest'] as const){
   const input={...original,requestDigest:combinedDigest}
   const invoke=()=>page.invoke('content.submission.readOriginal',input,signal)
   const prior=await invoke()
   const previous=input[field]
   input[field]='OTHER'
   expect.soft(prior.assertCurrent).toThrow('SUBMISSION_PAGE_STALE')
   input[field]=previous
   executeEvents.mockClear()
   const pending=invoke()
   input[field]='OTHER'
   await expect.soft(pending).rejects.toThrow('SUBMISSION_PAGE_STALE')
   expect.soft(executeEvents).not.toHaveBeenCalled()
  }
  expect(save).not.toHaveBeenCalled()
 }finally{ds.destroy()}
})


it.each(['request','events'] as const)('Page13 rejects a superseded same-key %s query',async kind=>{
 const payload={projectId:'P',attemptRef:'A',requestKey:'Q',channelId:'PORTAL',enterpriseId:'ENT',objectRef:'LOT',priorAttemptRef:null}
 const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.submission-request/1',payload]))
 const wanted={projectId:'P',attemptRef:'A',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL',requestDigest}
 const event={...wanted,eventRef:'EVENT',kind:'DISPATCHED',actualObjectRef:'PACKAGE'}
 const row={...wanted,id:'A',requestKey:'Q',requestPayload:payload,events:[event],combinedWithdrawalTarget:null}
 const views=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const dataSet=DataSet.fromJson({scenarioId:'S',tables:{SubmissionAttempt:{
  modelBinding:{modelName:'SubmissionAttempt',modelId:'M'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalRequest:views.SubmissionAttempt.originalRequest,originalEvents:views.SubmissionAttempt.originalEvents},
 }}})
 const save=vi.fn(async()=>{throw Error('UNEXPECTED_SUBMISSION_WRITE')})
 let release=()=>{}
 const first=new Promise<void>(resolve=>{release=resolve})
 const mount=(name:'originalRequest'|'originalEvents',hold:boolean)=>{
  const view=dataSet.getView('SubmissionAttempt',name)
  if(!view)throw Error('TEST_SUBMISSION_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionAttempt'})
  let queries=0
  const execute=vi.fn(async()=>{
   const initial=++queries===1
   if(initial&&hold)await first
   const rows=initial&&hold?[]:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]
   return new DataSpaceQueryContext({identity:table.identity,scope:name,readScope:()=>name,
    snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows}}}),
   })
  })
  view.bindQueryExecutor({executeQuery:execute,save})
  return {view,execute}
 }
 const request=mount('originalRequest',kind==='request'),events=mount('originalEvents',kind==='events')
 const runtime={resolveView:(key:string)=>key==='S@SubmissionAttempt@originalRequest'?request.view:
  key==='S@SubmissionAttempt@originalEvents'?events.view:undefined,generation:1,isLoaded:true,destroyed:false}
 const host=createContentSubmissionScriptHost(runtime,{scenarioId:'S',projectId:'P',assertCurrent:()=>{}})
 const signal=new AbortController().signal
 const read=()=>host.invoke('content.submission.readOriginal',{...payload,requestDigest},signal)
 const selected=kind==='request'?request:events
 const outcome=read().then(value=>({value}),error=>({error}))
 try{
  await vi.waitFor(()=>expect(selected.execute).toHaveBeenCalledTimes(1))
  await selected.view.refresh()
  expect(selected.view.rows).toHaveLength(1)
  release()
  expect(await outcome).toMatchObject({error:expect.objectContaining({
   message:kind==='request'?'SUBMISSION_REQUEST_READ_STALE':'SUBMISSION_EVENTS_STALE',
  })})
  expect(events.execute).toHaveBeenCalledTimes(kind==='request'?0:2)
  await expect(read()).resolves.toMatchObject({status:'DISPATCHED',registered:true,evidenceRef:'EVENT'})
  expect(save).not.toHaveBeenCalled()
 }finally{release();await outcome;dataSet.destroy()}
})

it('reads a second original submission request without keeping the previous request identity',async()=>{
 const firstPayload={projectId:'P',attemptRef:'A',requestKey:'Q',channelId:'PORTAL',enterpriseId:'ENT',objectRef:'LOT',priorAttemptRef:'OLD'}
 const secondPayload={...firstPayload,attemptRef:'A2',requestKey:'NEXT'}
 const firstDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.submission-request/1',firstPayload]))
 const secondDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.submission-request/1',secondPayload]))
 const catalog=[{id:'A',projectId:'P',requestKey:'Q',requestDigest:firstDigest,requestPayload:firstPayload},
  {id:'A2',projectId:'P',requestKey:'NEXT',requestDigest:secondDigest,requestPayload:secondPayload}]
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionAttempt:{
  modelBinding:{modelId:'M',modelName:'SubmissionAttempt'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalRequest:pageViews.SubmissionAttempt.originalRequest},
 }}})
 const view=ds.getView('SubmissionAttempt','originalRequest')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionAttempt'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['attemptRef']&&item.requestKey===params.context?.['requestKey'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionAttempt@originalRequest'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredSubmissionRequest(host,{...firstPayload,requestDigest:firstDigest})
  opened.assertCurrent()
  const next=await readRegisteredSubmissionRequest(host,{...secondPayload,requestDigest:secondDigest})
  expect(view.queryContext).toMatchObject({projectId:'P',attemptRef:'A2',requestKey:'NEXT'})
  expect(next).toMatchObject({state:'REGISTERED',attemptRef:'A2',requestDigest:secondDigest})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('reads a second original submission event set without keeping the previous attempt identity',async()=>{
 const firstScope={projectId:'P',attemptRef:'A',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL',requestDigest:'a'.repeat(64)}
 const secondScope={...firstScope,attemptRef:'A2',requestDigest:'b'.repeat(64)}
 const catalog=[{...firstScope,id:'A',events:[{...firstScope,kind:'DISPATCHED',eventRef:'EVENT',actualObjectRef:'PACKAGE'}],combinedWithdrawalTarget:null},
  {...secondScope,id:'A2',events:[{...secondScope,kind:'DISPATCHED',eventRef:'EVENT2',actualObjectRef:'PACKAGE2'}],combinedWithdrawalTarget:null}]
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionAttempt:{
  modelBinding:{modelId:'M',modelName:'SubmissionAttempt'},
  columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalEvents:pageViews.SubmissionAttempt.originalEvents},
 }}})
 const view=ds.getView('SubmissionAttempt','originalEvents')
 if(!view)throw Error('TEST_SUBMISSION_EVENT_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionAttempt'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['attemptRef']&&item.requestDigest===params.context?.['requestDigest'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'events',readScope:()=>'events',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionAttempt@originalEvents'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredSubmissionEvents(host,firstScope)
  opened.assertCurrent()
  const next=await readRegisteredSubmissionEvents(host,secondScope)
  expect(view.queryContext).toMatchObject({projectId:'P',attemptRef:'A2',requestDigest:secondScope.requestDigest})
  expect(next).toMatchObject({recordFound:true,events:[{eventRef:'EVENT2',kind:'DISPATCHED'}]})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original submission events and rejects a competing original read',async()=>{
 const firstPayload={projectId:'P',attemptRef:'A',requestKey:'Q',channelId:'PORTAL',enterpriseId:'ENT',objectRef:'LOT',priorAttemptRef:null}
 const secondPayload={...firstPayload,attemptRef:'A2',requestKey:'NEXT'}
 const firstDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.submission-request/1',firstPayload]))
 const secondDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.submission-request/1',secondPayload]))
 const requests=[{id:'A',projectId:'P',requestKey:'Q',requestDigest:firstDigest,requestPayload:firstPayload},
  {id:'A2',projectId:'P',requestKey:'NEXT',requestDigest:secondDigest,requestPayload:secondPayload}]
 const events=[{projectId:'P',attemptRef:'A',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL',requestDigest:firstDigest,id:'A',
  events:[{projectId:'P',attemptRef:'A',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL',requestDigest:firstDigest,
   kind:'DISPATCHED',eventRef:'EVENT',actualObjectRef:'PACKAGE'}],combinedWithdrawalTarget:null},
  {projectId:'P',attemptRef:'A2',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL',requestDigest:secondDigest,id:'A2',
  events:[{projectId:'P',attemptRef:'A2',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL',requestDigest:secondDigest,
   kind:'DISPATCHED',eventRef:'EVENT2',actualObjectRef:'PACKAGE2'}],combinedWithdrawalTarget:null}]
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SubmissionAttempt:{
  modelBinding:{modelId:'M',modelName:'SubmissionAttempt'},
  columns:Object.keys({...requests[0],...events[0]}).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},originalRequest:pageViews.SubmissionAttempt.originalRequest,originalEvents:pageViews.SubmissionAttempt.originalEvents},
 }}})
 const view=ds.getView('SubmissionAttempt','originalRequest')
 const eventView=ds.getView('SubmissionAttempt','originalEvents')
 if(!view||!eventView)throw Error('TEST_SUBMISSION_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionAttempt'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=requests.find(item=>item.id===params.context?.['attemptRef']&&item.requestKey===params.context?.['requestKey'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const eventQuery=vi.fn(async(_view,params)=>{
  const row=events.find(item=>item.id===params.context?.['attemptRef']&&item.requestDigest===params.context?.['requestDigest'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'events',readScope:()=>'events',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 eventView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:eventQuery})
 const host={runtime:{resolveView:(key:string)=>key==='S@SubmissionAttempt@originalRequest'?view:
  key==='S@SubmissionAttempt@originalEvents'?eventView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 eventQuery.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=events.find(item=>item.id===params.context?.['attemptRef']&&item.requestDigest===params.context?.['requestDigest'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'events',readScope:()=>'events',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const page=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host)
  const signal=new AbortController().signal
  const opened=page.invoke('content.submission.readOriginal',{...firstPayload,requestDigest:firstDigest},signal)
   .catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(eventQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('content.submission.readOriginal',{...secondPayload,requestDigest:secondDigest},signal))
   .rejects.toThrow('SUBMISSION_EVENTS_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',attemptRef:'A',requestKey:'Q'})
  expect(eventView.queryContext).toMatchObject({projectId:'P',attemptRef:'A',requestDigest:firstDigest})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_SUBMISSION_ORIGINAL_PROOF_REQUIRED')
  expect(result).toMatchObject({status:'DISPATCHED',registered:true,evidenceRef:'EVENT'})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
