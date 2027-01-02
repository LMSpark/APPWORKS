import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {contentSubmissionScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {readRegisteredChannelReceiptPairing} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-channel-receipt-pairing-reader'
import {createContentSubmissionScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it.each(['exact','receipt','candidate','filtered-receipt','filtered-attempts','ambiguous','switch-project','switch-scenario','switch-receipt'] as const)('pairs only readable receipt evidence with one exact original operation: %s',async mode=>{
 const scope={projectId:'P',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL'}
 const time='2026-11-18T12:00:00+08:00'
 const row={...scope,id:'REC',eventRef:'EVENT',eventKind:'RECEIVED',eventAt:time,operationRef:mode==='ambiguous'||mode==='filtered-attempts'?null:'OP',objectRef:'PACKAGE',
  sources:[{sourceRef:'SOURCE',knownAt:time}]}
 const candidateRow={...scope,id:'A',operationRef:'OP',actualObjectRef:'PACKAGE',withdrawalTargetRef:null as string|null}
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ChannelReceipt:{
  modelBinding:{modelId:'M',modelName:'ChannelReceipt'},
  columns:Object.keys(row).map(name=>({name,type:name==='sources'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},...pageViews.ChannelReceipt},
 },SubmissionAttempt:{
  modelBinding:{modelId:'ATTEMPT',modelName:'SubmissionAttempt'},
  columns:Object.keys(candidateRow).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},receiptCandidates:pageViews.SubmissionAttempt.receiptCandidates},
 }}})
 const view=ds.getView('ChannelReceipt','originalPairing')
 if(!view)throw Error('TEST_RECEIPT_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 let paused=false,successor=false
 let release:()=>void=()=>{}
 const gate=new Promise<void>(resolve=>{release=resolve})
 async function pause(branch:'receipt'|'candidate'):Promise<void>{
  if(mode!==branch||paused)return
  paused=true
  await gate
 }
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 view.bindQueryExecutor({save,executeQuery:async()=>{
  const sourceRef=successor?'SUCCESSOR':'SOURCE'
  await pause('receipt')
  return new DataSpaceQueryContext({
   identity:table.identity,scope:'r',readScope:()=> 'r',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,sources:[{sourceRef,knownAt:time}],lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
  })
 }})
 const candidateView=ds.getView('SubmissionAttempt','receiptCandidates')
 if(!candidateView)throw Error('TEST_RECEIPT_CANDIDATES_VIEW_REQUIRED')
 const attemptTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionAttempt'})
 candidateView.bindQueryExecutor({save,executeQuery:async()=>{
  const id=successor?'SUCCESSOR':candidateRow.id
  await pause('candidate')
  const all=[{...candidateRow,id}]
  if((mode==='ambiguous'||mode==='filtered-attempts')&&!candidateView.filterExpression)
   all.push({...candidateRow,id:'B',operationRef:'OTHER'})
  return new DataSpaceQueryContext({
   identity:attemptTable.identity,scope:'attempts',readScope:()=> 'attempts',snapshot:attemptTable.applyResult({Result:{primaryKeyField:'id',
    data:{Count:all.length,Items:all.map(item=>({...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))}}}),
  })
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@ChannelReceipt@originalPairing'?view:
  key==='S@SubmissionAttempt@receiptCandidates'?candidateView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const original={...scope,attemptRef:'A',operationRef:'OP',objectRef:'PACKAGE'}
 try{
  const page=createContentSubmissionScriptHost({...host.runtime,generation:1,destroyed:false,isLoaded:true},host)
  const signal=new AbortController().signal
  const read=()=>page.invoke('content.submission.readReceipt',{receiptRef:'REC'},signal)
  if(mode==='filtered-receipt'||mode==='filtered-attempts'){
   const target=mode==='filtered-receipt'?view:candidateView
   target.filterExpression={field:'id',operator:'eq',value:mode==='filtered-receipt'?'REC':'A'}
   const refresh=vi.spyOn(target,'requestRefresh')
   await expect(read()).rejects.toThrow(mode==='filtered-receipt'?'CHANNEL_RECEIPT_READ_VIEW_REQUIRED':'CHANNEL_RECEIPT_CANDIDATE_VIEW_REQUIRED')
   expect(refresh).not.toHaveBeenCalled()
   expect(save).not.toHaveBeenCalled()
   return
  }
  if(mode==='ambiguous'){
   const pending=await read()
   expect(pending).toMatchObject({state:'PENDING_PAIR',attemptRef:null,operationRef:null,objectRef:'PACKAGE'})
   row.operationRef='OTHER'
   const paired=await read()
   expect(paired).toMatchObject({state:'PAIRED',attemptRef:'B',receiptRef:'REC'})
   expect(()=>pending.assertCurrent()).toThrow()
   candidateView.filterExpression={field:'id',operator:'eq',value:'A'}
   expect(()=>paired.assertCurrent()).toThrow('CHANNEL_RECEIPT_CANDIDATE_STALE')
   expect(save).not.toHaveBeenCalled()
   return
  }
  if(mode.startsWith('switch-')){
   const input={receiptRef:'REC'}
   const invoke=()=>page.invoke('content.submission.readReceipt',input,signal)
   const change=()=>{
    if(mode==='switch-project')host.projectId='OTHER'
    if(mode==='switch-scenario')host.scenarioId='OTHER'
    if(mode==='switch-receipt')input.receiptRef='OTHER'
   }
   const result=await invoke()
   change()
   expect.soft(result.assertCurrent).toThrow('SUBMISSION_PAGE_STALE')
   host.projectId='P'
   host.scenarioId='S'
   input.receiptRef='REC'
   const refresh=vi.spyOn(candidateView,'requestRefresh')
   const pending=invoke()
   change()
   await expect.soft(pending).rejects.toThrow('SUBMISSION_PAGE_STALE')
   expect.soft(refresh).not.toHaveBeenCalled()
   expect(save).not.toHaveBeenCalled()
   return
  }
  if(mode!=='exact'){
   const result=page.invoke('content.submission.readReceipt',{receiptRef:'REC'},signal).then(value=>({value}),error=>({error}))
   await vi.waitFor(()=>expect(paused).toBe(true))
   successor=true
   const replaced=mode==='receipt'?view:candidateView
   await replaced.refresh()
   release()
   expect(await result).toEqual({error:expect.objectContaining({message:mode==='receipt'
    ?'CHANNEL_RECEIPT_READ_STALE':'CHANNEL_RECEIPT_CANDIDATE_STALE'})})
   const row=mode==='receipt'?{sources:[{sourceRef:'SUCCESSOR'}]}:{id:'SUCCESSOR'}
   expect(replaced.rows[0]).toMatchObject(row)
   expect(save).not.toHaveBeenCalled()
   return
  }
  const paired=await readRegisteredChannelReceiptPairing(host,'REC',async(input,receipt)=>{
   expect(input).toEqual(scope)
   expect(receipt).toEqual({eventRef:'EVENT',operationRef:'OP',objectRef:'PACKAGE'})
   return {attempts:[original],assertCurrent:()=>{}}
  })
  expect(paired).toMatchObject({state:'PAIRED',attemptRef:'A',sources:[{sourceRef:'SOURCE',knownAt:time}]})
  await expect(readRegisteredChannelReceiptPairing(host,'REC',async()=>({
   attempts:[{...original,withdrawalTargetRef:'OLD'}],assertCurrent:()=>{},
  }))).resolves.toMatchObject({state:'PENDING_PAIR',attemptRef:null})
  await expect(page.invoke('content.submission.readReceipt',{receiptRef:'REC'},signal)).resolves.toMatchObject({state:'PAIRED',attemptRef:'A'})
  expect(save).not.toHaveBeenCalled()
 }finally{release();ds.destroy()}
})

it('keeps the in-flight original channel receipt and rejects a competing receipt read',async()=>{
 const scope={projectId:'P',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL'}
 const time='2026-11-18T12:00:00+08:00'
 const first={...scope,id:'REC',eventRef:'EVENT',eventKind:'RECEIVED',eventAt:time,operationRef:'OP',objectRef:'PACKAGE',
  sources:[{sourceRef:'SOURCE',knownAt:time}]}
 const second={...first,id:'REC2',eventRef:'EVENT2',operationRef:'OP2',sources:[{sourceRef:'SOURCE2',knownAt:time}]}
 const catalog=[first,second]
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ChannelReceipt:{
  modelBinding:{modelId:'M',modelName:'ChannelReceipt'},
  columns:Object.keys(first).map(name=>({name,type:name==='sources'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},...pageViews.ChannelReceipt},
 }}})
 const view=ds.getView('ChannelReceipt','originalPairing')
 if(!view)throw Error('TEST_RECEIPT_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['receiptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'r',readScope:()=>'r',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const host={runtime:{resolveView:(key:string)=>key==='S@ChannelReceipt@originalPairing'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=catalog.find(item=>item.id===params.context?.['receiptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'r',readScope:()=>'r',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readRegisteredChannelReceiptPairing(host,'REC',async(_input,receipt)=>({
   attempts:[{...scope,attemptRef:'A',operationRef:receipt.operationRef,objectRef:receipt.objectRef}],
   assertCurrent:()=>{},
  })).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readRegisteredChannelReceiptPairing(host,'REC2',async(_input,receipt)=>({
   attempts:[{...scope,attemptRef:'A2',operationRef:receipt.operationRef,objectRef:receipt.objectRef}],
   assertCurrent:()=>{},
  }))).rejects.toThrow('CHANNEL_RECEIPT_READ_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',receiptRef:'REC'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_CHANNEL_RECEIPT_PROOF_REQUIRED')
  expect(result).toMatchObject({state:'PAIRED',attemptRef:'A',receiptRef:'REC'})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})

it('reads a second original channel receipt without keeping the previous receipt identity',async()=>{
 const scope={projectId:'P',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL'}
 const time='2026-11-18T12:00:00+08:00'
 const first={...scope,id:'REC',eventRef:'EVENT',eventKind:'RECEIVED',eventAt:time,operationRef:'OP',objectRef:'PACKAGE',
  sources:[{sourceRef:'SOURCE',knownAt:time}]}
 const second={...first,id:'REC2',eventRef:'EVENT2',operationRef:'OP2',sources:[{sourceRef:'SOURCE2',knownAt:time}]}
 const catalog=[first,second]
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ChannelReceipt:{
  modelBinding:{modelId:'M',modelName:'ChannelReceipt'},
  columns:Object.keys(first).map(name=>({name,type:name==='sources'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},...pageViews.ChannelReceipt},
 }}})
 const view=ds.getView('ChannelReceipt','originalPairing')
 if(!view)throw Error('TEST_RECEIPT_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['receiptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'r',readScope:()=>'r',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@ChannelReceipt@originalPairing'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredChannelReceiptPairing(host,'REC',async(_input,receipt)=>({
   attempts:[{...scope,attemptRef:'A',operationRef:receipt.operationRef,objectRef:receipt.objectRef}],
   assertCurrent:()=>{},
  }))
  opened.assertCurrent()
  const next=await readRegisteredChannelReceiptPairing(host,'REC2',async(_input,receipt)=>({
   attempts:[{...scope,attemptRef:'A2',operationRef:receipt.operationRef,objectRef:receipt.objectRef}],
   assertCurrent:()=>{},
  }))
  expect(view.queryContext).toMatchObject({projectId:'P',receiptRef:'REC2'})
  expect(next).toMatchObject({state:'PAIRED',attemptRef:'A2',receiptRef:'REC2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original receipt candidates and rejects a competing receipt read',async()=>{
 const scope={projectId:'P',lotId:'LOT',subjectId:'ENT',channelId:'PORTAL'}
 const time='2026-11-18T12:00:00+08:00'
 const first={...scope,id:'REC',eventRef:'EVENT',eventKind:'RECEIVED',eventAt:time,operationRef:'OP',objectRef:'PACKAGE',
  sources:[{sourceRef:'SOURCE',knownAt:time}]}
 const second={...first,id:'REC2',eventRef:'EVENT2',operationRef:'OP2',sources:[{sourceRef:'SOURCE2',knownAt:time}]}
 const catalog=[first,second]
 const candidateRow={...scope,id:'A',operationRef:'OP',actualObjectRef:'PACKAGE',withdrawalTargetRef:null as string|null}
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ChannelReceipt:{
  modelBinding:{modelId:'M',modelName:'ChannelReceipt'},
  columns:Object.keys(first).map(name=>({name,type:name==='sources'?'object':'string',isPrimaryKey:name==='id'})),
  views:{default:{},...pageViews.ChannelReceipt},
 },SubmissionAttempt:{
  modelBinding:{modelId:'ATTEMPT',modelName:'SubmissionAttempt'},
  columns:Object.keys(candidateRow).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},receiptCandidates:pageViews.SubmissionAttempt.receiptCandidates},
 }}})
 const view=ds.getView('ChannelReceipt','originalPairing')
 if(!view)throw Error('TEST_RECEIPT_VIEW_REQUIRED')
 const candidateView=ds.getView('SubmissionAttempt','receiptCandidates')
 if(!candidateView)throw Error('TEST_RECEIPT_CANDIDATES_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['receiptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'r',readScope:()=>'r',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const attemptTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'SubmissionAttempt'})
 const candidateQuery=vi.fn(async()=>new DataSpaceQueryContext({
  identity:attemptTable.identity,scope:'attempts',readScope:()=>'attempts',
  snapshot:attemptTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...candidateRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}}),
 }))
 candidateView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:candidateQuery})
 const host={runtime:{resolveView:(key:string)=>key==='S@ChannelReceipt@originalPairing'?view:
  key==='S@SubmissionAttempt@receiptCandidates'?candidateView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 candidateQuery.mockImplementationOnce(async()=>{
  await pending
  return new DataSpaceQueryContext({
   identity:attemptTable.identity,scope:'attempts',readScope:()=>'attempts',
   snapshot:attemptTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
    ...candidateRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]}}}),
  })
 })
 try{
  const page=createContentSubmissionScriptHost({...host.runtime,generation:1,destroyed:false,isLoaded:true},host)
  const signal=new AbortController().signal
  const opened=page.invoke('content.submission.readReceipt',{receiptRef:'REC'},signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(candidateQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('content.submission.readReceipt',{receiptRef:'REC2'},signal))
   .rejects.toThrow('CHANNEL_RECEIPT_CANDIDATE_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',receiptRef:'REC'})
  expect(candidateView.queryContext).toMatchObject({...scope})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_CHANNEL_RECEIPT_PROOF_REQUIRED')
  expect(result).toMatchObject({state:'PAIRED',attemptRef:'A',receiptRef:'REC'})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
