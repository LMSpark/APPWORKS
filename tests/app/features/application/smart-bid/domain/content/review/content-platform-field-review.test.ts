import {expect,it,vi} from 'vitest'
import {comparePlatformFieldObservation,readPlatformFieldObservation,readPlatformFieldReviewVersion,readSubmittedPlatformField,readSubmittedPlatformFields} from '@/views/features/application/smart-bid/authoring/model/review/content-platform-field-review'
import script from '@/views/features/application/smart-bid/authoring/page12/script.js?raw'
import {contentProductionReviewScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/production/production-scenario-views'
import {contentSubmissionScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {DataSet} from '@spark-appworks/spark-data'
import {createContentReviewScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-review-script-host'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('pins approved proposed value to the exact adopted response and platform field',async()=>{
 const selection={projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F'}
 let current=true
 const original={...selection,responseId:'RESP',fieldRuleRef:'RULE',approvalRef:'APPROVAL',value:false,unit:null,
  assertCurrent:()=>{if(!current)throw Error('FIELD_SOURCE_STALE')}}
 const read=()=>readPlatformFieldReviewVersion(selection,async input=>{expect(input).toEqual(selection);return original})
 const version=await read()
 expect(version.versionHash).toMatch(/^[a-f0-9]{64}$/)
 expect((await read()).versionHash).toBe(version.versionHash)
 const changed=await readPlatformFieldReviewVersion(selection,async()=>({...original,approvalRef:'OTHER'}))
 expect(changed.versionHash).not.toBe(version.versionHash)
 await expect(readPlatformFieldReviewVersion(selection,async()=>({...original,revisionId:'OTHER'})))
  .rejects.toThrow('CONTENT_PLATFORM_FIELD_SCOPE')
 const observation={...selection,stage:'SAVED' as const,attemptRef:'SEND',observationRef:'OBS',value:false,unit:null,assertCurrent:()=>{}}
 expect((await comparePlatformFieldObservation(version,{stage:'SUBMITTED',attemptRef:'SEND'},observation))).toMatchObject({state:'STAGE_REQUIRED',observedStage:'SAVED',observedValueJson:'false'})
 const saved=await comparePlatformFieldObservation(version,{stage:'SAVED',attemptRef:'SEND'},observation)
 expect(saved.state).toBe('MATCHED')
 const submitted={...observation,stage:'SUBMITTED' as const}
 const expected={stage:'SUBMITTED' as const,attemptRef:'SEND'}
 expect((await comparePlatformFieldObservation(version,expected,submitted)).state).toBe('RECEIPT_REQUIRED')
 let receiptCurrent=true
 const submission={projectId:'P',revisionId:'R',attemptRef:'SEND',receiptRef:'RECEIPT',observationRefs:['OBS'],
  assertCurrent:()=>{if(!receiptCurrent)throw Error('RECEIPT_STALE')}}
 await expect(comparePlatformFieldObservation(version,{...expected,submission:{...submission,observationRefs:['OTHER']}},submitted))
  .rejects.toThrow('CONTENT_PLATFORM_FIELD_RECEIPT_SCOPE')
 const compared=await comparePlatformFieldObservation(version,{...expected,submission},submitted)
 expect(compared).toMatchObject({state:'MATCHED',receiptRef:'RECEIPT'})
 receiptCurrent=false
 expect(()=>compared.assertCurrent()).toThrow('RECEIPT_STALE')
 expect((await comparePlatformFieldObservation(version,{stage:'SAVED',attemptRef:'SEND'},{...observation,value:'false'})).state).toBe('MISMATCHED')
 await expect(comparePlatformFieldObservation(version,{stage:'SAVED',attemptRef:'OTHER'},observation))
  .rejects.toThrow('CONTENT_PLATFORM_FIELD_OBSERVATION_SCOPE')
 current=false
 expect(()=>version.assertCurrent()).toThrow('FIELD_SOURCE_STALE')
 expect(()=>saved.assertCurrent()).toThrow('FIELD_SOURCE_STALE')
})

it('reads the original AnswerLocation through the scoped DataView and retains its proof',async()=>{
 const selection={projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F'}
 const approved=await readPlatformFieldReviewVersion(selection,async()=>({...selection,responseId:'RESP',fieldRuleRef:'RULE',
  approvalRef:'APP',value:false,unit:null,assertCurrent:()=>{}}))
 const row={id:'OBS',...selection,attemptRef:'SEND',stage:'SAVED',value:false,unit:null}
 const receiptRow={id:'REC',projectId:'P',revisionId:'R',attemptRef:'SEND',eventKind:'RECEIVED',observationRefs:['OBS']}
 const {AnswerLocation}=contentProductionReviewScenarioViews()
 const {ChannelReceipt}=contentSubmissionScenarioViews({
  SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id',
 })
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformObservation:AnswerLocation.selectedPlatformObservation,
   submittedPlatformObservations:AnswerLocation.submittedPlatformObservations},
 },ChannelReceipt:{
  modelBinding:{modelId:'REC_MODEL',modelName:'ChannelReceipt'},columns:Object.keys(receiptRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformReceipt:ChannelReceipt.selectedPlatformReceipt},
 }}})
 const view=ds.getView('AnswerLocation','selectedPlatformObservation')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const receipt=ds.getView('ChannelReceipt','selectedPlatformReceipt')!,receipts=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 const batch=ds.getView('AnswerLocation','submittedPlatformObservations')!
 batch.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:2,Items:[{...row,id:'OBS2',fieldId:'F2',value:true},row].map(item=>({...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))}}}),
 })})
 receipt.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:receipts.identity,scope:'q',readScope:()=> 'q',snapshot:receipts.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...receiptRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const views=new Map([['S@ChannelReceipt@selectedPlatformReceipt',receipt],['S@AnswerLocation@selectedPlatformObservation',view],
  ['S@AnswerLocation@submittedPlatformObservations',batch]])
 const host={runtime:{resolveView:(key:string)=>views.get(key)},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const input={observationId:'OBS',attemptRef:'SEND',stage:'SAVED' as const}
  view.filterExpression={field:'stage',operator:'eq',value:'DRAFT'}
  await expect(readPlatformFieldObservation(host,approved,input)).rejects.toThrow('CONTENT_PLATFORM_FIELD_OBSERVATION_VIEW')
  view.filterExpression=undefined
  const unused=async()=>{throw Error('UNEXPECTED_REVIEW_CALL')}
  const observationInput:Parameters<typeof readPlatformFieldObservation>[2]=input
  const page=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   readSelection:unused,openFile:unused,readField:unused,readDecision:unused,readCompleted:unused,
   readObservationSelection:async()=>({approved,input:observationInput,assertCurrent:host.assertCurrent}),
  })
  const signal=new AbortController().signal
  await expect(page.invoke('content.review.readPlatformObservation',{selectionRef:'OTHER'},signal))
   .rejects.toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
  const result=await page.invoke('content.review.readPlatformObservation',{selectionRef:'OBS'},signal)
  expect(result).toMatchObject({state:'MATCHED',observedValueJson:'false',unit:null})
  expect((await readPlatformFieldObservation(host,approved,{...input,stage:'SUBMITTED'})).state).toBe('STAGE_REQUIRED')
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  row.stage='SUBMITTED'
  const request={observationId:'OBS',receiptRef:'REC',attemptRef:'SEND'}
  expect(request.observationId).toBe('OBS')
 }finally{ds.destroy()}
})

it('reads a second original platform observation without keeping the previous observation identity',async()=>{
 const selection={projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F'}
 const approved=await readPlatformFieldReviewVersion(selection,async()=>({...selection,responseId:'RESP',fieldRuleRef:'RULE',
  approvalRef:'APP',value:false,unit:null,assertCurrent:()=>{}}))
 const first={id:'OBS',...selection,attemptRef:'SEND',stage:'SAVED',value:false,unit:null}
 const second={...first,id:'OBS2',attemptRef:'SEND2',value:true}
 const catalog=[first,second]
 const {AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformObservation:AnswerLocation.selectedPlatformObservation},
 }}})
 const view=ds.getView('AnswerLocation','selectedPlatformObservation')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['observationId']&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedPlatformObservation'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readPlatformFieldObservation(host,approved,{observationId:'OBS',attemptRef:'SEND',stage:'SAVED'})
  opened.assertCurrent()
  const nextApproved=await readPlatformFieldReviewVersion(selection,async()=>({...selection,responseId:'RESP',fieldRuleRef:'RULE',
   approvalRef:'APP',value:true,unit:null,assertCurrent:()=>{}}))
  const next=await readPlatformFieldObservation(host,nextApproved,{observationId:'OBS2',attemptRef:'SEND2',stage:'SAVED'})
  expect(view.queryContext).toMatchObject({projectId:'P',observationId:'OBS2',attemptRef:'SEND2'})
  expect(next).toMatchObject({state:'MATCHED',observedValueJson:'true'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('batch-reads a second submitted platform field set without keeping the previous observation filter',async()=>{
 const selection={projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F'}
 const approved=await Promise.all(['F','F2','F3'].map(fieldId=>readPlatformFieldReviewVersion({...selection,fieldId},async()=>({
  ...selection,fieldId,responseId:'RESP',fieldRuleRef:'RULE',approvalRef:`APP-${fieldId}`,value:false,unit:null,assertCurrent:()=>{}}))))
 const catalog=[{id:'OBS',projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F',attemptRef:'SEND',stage:'SUBMITTED',value:false,unit:null},
  {id:'OBS2',projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F2',attemptRef:'SEND',stage:'SUBMITTED',value:false,unit:null},
  {id:'OBS3',projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F3',attemptRef:'SEND',stage:'SUBMITTED',value:false,unit:null}]
 const receiptRow={id:'REC',projectId:'P',revisionId:'R',attemptRef:'SEND',eventKind:'RECEIVED',observationRefs:['OBS','OBS2','OBS3']}
 const {AnswerLocation}=contentProductionReviewScenarioViews()
 const {ChannelReceipt}=contentSubmissionScenarioViews({
  SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id',
 })
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},submittedPlatformObservations:AnswerLocation.submittedPlatformObservations},
 },ChannelReceipt:{
  modelBinding:{modelId:'REC_MODEL',modelName:'ChannelReceipt'},columns:Object.keys(receiptRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformReceipt:ChannelReceipt.selectedPlatformReceipt},
 }}})
 const batch=ds.getView('AnswerLocation','submittedPlatformObservations')!,receipt=ds.getView('ChannelReceipt','selectedPlatformReceipt')!
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'}),receipts=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 batch.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   if('filters' in node&&Array.isArray(node.filters)){for(const child of node.filters)collect(child);return}
   if('field' in node&&node.field==='id'&&'value' in node){
    if(typeof node.value==='string')requested.add(node.value)
    else if(Array.isArray(node.value))for(const item of node.value)if(typeof item==='string')requested.add(item)
   }
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.id)&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 }})
 receipt.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:receipts.identity,scope:'q',readScope:()=> 'q',snapshot:receipts.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...receiptRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const views=new Map([['S@ChannelReceipt@selectedPlatformReceipt',receipt],['S@AnswerLocation@submittedPlatformObservations',batch]])
 const host={runtime:{resolveView:(key:string)=>views.get(key)},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const first=await readSubmittedPlatformFields(host,{receiptRef:'REC',attemptRef:'SEND',revisionId:'R',fields:[
   {observationId:'OBS',approved:approved[0]!},{observationId:'OBS2',approved:approved[1]!},
  ]})
  expect(first.results.map(item=>item.fieldId)).toEqual(['F','F2'])
  const second=await readSubmittedPlatformFields(host,{receiptRef:'REC',attemptRef:'SEND',revisionId:'R',fields:[
   {observationId:'OBS3',approved:approved[2]!},
  ]})
  expect(second.results.map(item=>item.fieldId)).toEqual(['F3'])
  expect(JSON.stringify(batch.filterExpression)).toContain('"OBS3"')
  expect(JSON.stringify(batch.filterExpression)).not.toContain('"OBS"')
  expect(()=>first.assertCurrent()).toThrow()
  second.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original submitted platform fields and rejects a competing field set read',async()=>{
 const selection={projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F'}
 const approved=await Promise.all(['F','F2'].map(fieldId=>readPlatformFieldReviewVersion({...selection,fieldId},async()=>({
  ...selection,fieldId,responseId:'RESP',fieldRuleRef:'RULE',approvalRef:`APP-${fieldId}`,value:false,unit:null,assertCurrent:()=>{}}))))
 const catalog=[{id:'OBS',projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F',attemptRef:'SEND',stage:'SUBMITTED',value:false,unit:null},
  {id:'OBS2',projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F2',attemptRef:'SEND',stage:'SUBMITTED',value:false,unit:null}]
 const receiptRow={id:'REC',projectId:'P',revisionId:'R',attemptRef:'SEND',eventKind:'RECEIVED',observationRefs:['OBS','OBS2']}
 const {AnswerLocation}=contentProductionReviewScenarioViews()
 const {ChannelReceipt}=contentSubmissionScenarioViews({
  SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id',
 })
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},submittedPlatformObservations:AnswerLocation.submittedPlatformObservations},
 },ChannelReceipt:{
  modelBinding:{modelId:'REC_MODEL',modelName:'ChannelReceipt'},columns:Object.keys(receiptRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformReceipt:ChannelReceipt.selectedPlatformReceipt},
 }}})
 const batch=ds.getView('AnswerLocation','submittedPlatformObservations')!,receipt=ds.getView('ChannelReceipt','selectedPlatformReceipt')!
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'}),receipts=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 const query=vi.fn(async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   if('filters' in node&&Array.isArray(node.filters)){for(const child of node.filters)collect(child);return}
   if('field' in node&&node.field==='id'&&'value' in node){
    if(typeof node.value==='string')requested.add(node.value)
    else if(Array.isArray(node.value))for(const item of node.value)if(typeof item==='string')requested.add(item)
   }
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.id)&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 })
 batch.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 receipt.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:receipts.identity,scope:'q',readScope:()=> 'q',snapshot:receipts.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...receiptRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const views=new Map([['S@ChannelReceipt@selectedPlatformReceipt',receipt],['S@AnswerLocation@submittedPlatformObservations',batch]])
 const host={runtime:{resolveView:(key:string)=>views.get(key)},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   if('filters' in node&&Array.isArray(node.filters)){for(const child of node.filters)collect(child);return}
   if('field' in node&&node.field==='id'&&'value' in node){
    if(typeof node.value==='string')requested.add(node.value)
    else if(Array.isArray(node.value))for(const item of node.value)if(typeof item==='string')requested.add(item)
   }
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.id)&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 })
 try{
  const opened=readSubmittedPlatformFields(host,{receiptRef:'REC',attemptRef:'SEND',revisionId:'R',fields:[
   {observationId:'OBS',approved:approved[0]!},
  ]}).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readSubmittedPlatformFields(host,{receiptRef:'REC',attemptRef:'SEND',revisionId:'R',fields:[
   {observationId:'OBS2',approved:approved[1]!},
  ]})).rejects.toThrow('CONTENT_PLATFORM_FIELD_OBSERVATION_STALE')
  expect(JSON.stringify(batch.filterExpression)).toContain('"OBS"')
  expect(JSON.stringify(batch.filterExpression)).not.toContain('"OBS2"')
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function'||
   !('results' in result)||!Array.isArray(result.results))throw Error('TEST_SUBMITTED_PLATFORM_FIELDS_REQUIRED')
  result.assertCurrent()
  expect(result.results.map((item:{fieldId:string})=>item.fieldId)).toEqual(['F'])
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original platform observation and rejects a competing observation read',async()=>{
 const selection={projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F'}
 const approved=await readPlatformFieldReviewVersion(selection,async()=>({...selection,responseId:'RESP',fieldRuleRef:'RULE',
  approvalRef:'APP',value:false,unit:null,assertCurrent:()=>{}}))
 const first={id:'OBS',...selection,attemptRef:'SEND',stage:'SAVED',value:false,unit:null}
 const second={...first,id:'OBS2',attemptRef:'SEND2',value:true}
 const catalog=[first,second]
 const {AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformObservation:AnswerLocation.selectedPlatformObservation},
 }}})
 const view=ds.getView('AnswerLocation','selectedPlatformObservation')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['observationId']&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedPlatformObservation'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=catalog.find(item=>item.id===params.context?.['observationId']&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readPlatformFieldObservation(host,approved,{observationId:'OBS',attemptRef:'SEND',stage:'SAVED'}).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readPlatformFieldObservation(host,approved,{observationId:'OBS2',attemptRef:'SEND2',stage:'SAVED'}))
   .rejects.toThrow('CONTENT_PLATFORM_FIELD_OBSERVATION_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',observationId:'OBS',attemptRef:'SEND'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
  expect(result).toMatchObject({state:'MATCHED',observedValueJson:'false'})
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original submitted receipt and rejects a competing observation read',async()=>{
 const selection={projectId:'P',revisionId:'R',assignmentId:'A',fieldId:'F'}
 const approved=await readPlatformFieldReviewVersion(selection,async()=>({...selection,responseId:'RESP',fieldRuleRef:'RULE',
  approvalRef:'APP',value:false,unit:null,assertCurrent:()=>{}}))
 const first={id:'OBS',...selection,attemptRef:'SEND',stage:'SUBMITTED',value:false,unit:null}
 const second={...first,id:'OBS2',attemptRef:'SEND2',value:true}
 const observations=[first,second]
 const firstReceipt={id:'REC',projectId:'P',revisionId:'R',attemptRef:'SEND',eventKind:'RECEIVED',observationRefs:['OBS']}
 const secondReceipt={...firstReceipt,id:'REC2',attemptRef:'SEND2',observationRefs:['OBS2']}
 const receipts=[firstReceipt,secondReceipt]
 const {AnswerLocation}=contentProductionReviewScenarioViews()
 const {ChannelReceipt}=contentSubmissionScenarioViews({
  SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id',
 })
 const ds=DataSet.fromJson({scenarioId:'S',tables:{AnswerLocation:{
  modelBinding:{modelId:'M',modelName:'AnswerLocation'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformObservation:AnswerLocation.selectedPlatformObservation},
 },ChannelReceipt:{
  modelBinding:{modelId:'REC_MODEL',modelName:'ChannelReceipt'},columns:Object.keys(firstReceipt).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformReceipt:ChannelReceipt.selectedPlatformReceipt},
 }}})
 const view=ds.getView('AnswerLocation','selectedPlatformObservation')
 const receipt=ds.getView('ChannelReceipt','selectedPlatformReceipt')
 if(!view||!receipt)throw Error('TEST_PLATFORM_FIELD_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=observations.find(item=>item.id===params.context?.['observationId']&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const receiptTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 const receiptQuery=vi.fn(async(_view,params)=>{
  const row=receipts.find(item=>item.id===params.context?.['receiptRef']&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:receiptTable.identity,scope:'r',readScope:()=>'r',
   snapshot:receiptTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 receipt.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:receiptQuery})
 const views=new Map([['S@ChannelReceipt@selectedPlatformReceipt',receipt],['S@AnswerLocation@selectedPlatformObservation',view]])
 const host={runtime:{resolveView:(key:string)=>views.get(key)},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 receiptQuery.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=receipts.find(item=>item.id===params.context?.['receiptRef']&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:receiptTable.identity,scope:'r',readScope:()=>'r',
   snapshot:receiptTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readSubmittedPlatformField(host,approved,{observationId:'OBS',receiptRef:'REC',attemptRef:'SEND'})
   .catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(receiptQuery).toHaveBeenCalledOnce())
  await expect(readSubmittedPlatformField(host,approved,{observationId:'OBS2',receiptRef:'REC2',attemptRef:'SEND2'}))
   .rejects.toThrow('CONTENT_PLATFORM_RECEIPT_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',observationId:'OBS',attemptRef:'SEND'})
  expect(receipt.queryContext).toMatchObject({projectId:'P',receiptRef:'REC',attemptRef:'SEND'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_SUBMITTED_PLATFORM_FIELD_REQUIRED')
  expect(result).toMatchObject({state:'MATCHED',observedValueJson:'false'})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
