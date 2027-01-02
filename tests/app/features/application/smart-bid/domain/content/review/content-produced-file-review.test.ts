import {expect,it,vi} from 'vitest'
import {createHash} from 'node:crypto'
import {readCompletedProductionFiles,readProducedFileReviewVersion,readRegisteredProducedFileReviewVersion,readRegisteredProducedFileReviewVersions} from '@/views/features/application/smart-bid/authoring/model/review/content-produced-file-review'
import {recoverProductionRequest} from '@/views/features/application/smart-bid/domain/content/review/production/production-recovery'
import {contentProductionReviewScenarioViews,producedFileScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/production/production-scenario-views'
import {bidFindingsScenarioViews} from '@/views/features/application/smart-bid/collaboration/tasks/bid-findings-scenario-views'
import {DataSet} from '@spark-appworks/spark-data'
import {createContentReviewScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-review-script-host'
import {compareApprovedFileAnswer,readRegisteredFileAnswer,verifyOriginalFormFileAnswer} from '@/views/features/application/smart-bid/authoring/model/review/content-file-answer-reader'
import {mapOriginalForm} from '@/views/features/application/smart-bid/domain/content/references/response/original-form-mapping'
import {originalFormMappingScenarioView} from '@/views/features/application/smart-bid/response/model/original-form-reader'

import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('reopens exactly the fixed production output and independently verifies its bytes',async()=>{
 const selection={projectId:'P',producedFileId:'FILE',productionRequestRef:'REQUEST'}
 const bytes=new TextEncoder().encode('标书实件')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 let current=true
 const original={...selection,revisionId:'R',documentId:'D',fileHash,
  assertCurrent:()=>{if(!current)throw Error('PRODUCTION_STALE')},reopen:vi.fn(async()=>bytes.buffer)}
 const verified=await readProducedFileReviewVersion(selection,async input=>{expect(input).toEqual(selection);return original})
 expect(verified).toMatchObject({revisionId:'R',documentId:'D',versionHash:fileHash})
 await expect(readProducedFileReviewVersion(selection,async()=>({...original,productionRequestRef:'OTHER'})))
  .rejects.toThrow('CONTENT_PRODUCED_FILE_SCOPE')
 expect(original.reopen).toHaveBeenCalledOnce()
 await expect(readProducedFileReviewVersion(selection,async()=>({...original,reopen:async()=>new TextEncoder().encode('异版').buffer})))
  .rejects.toThrow('CONTENT_PRODUCED_FILE_HASH_MISMATCH')
 current=false
 expect(()=>verified.assertCurrent()).toThrow('PRODUCTION_STALE')
})

it('keeps both original file versions current from one complete read and rejects mixed request rows',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const targets=[{producedFileId:'F1',productionRequestRef:'REQ1'},{producedFileId:'F2',productionRequestRef:'REQ2'}]
 const rows=targets.map(({producedFileId:id,productionRequestRef})=>({id,productionRequestRef,projectId:'P',
  revisionId:'R',documentId:'D',fileHash,resourceVersionId:id,usage:null as string|null,
  lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}})).reverse()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(rows[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFiles:producedFileScenarioViews().selectedReviewFiles},
 }}})
 const view=ds.getView('ProducedFile','selectedReviewFiles')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 const executeQuery=vi.fn(async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:rows.length,Items:rows}}}),
 }))
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=vi.fn(async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,
  bytes:bytes.buffer,assertCurrent:()=>{}}))
 try{
  const versions=await readRegisteredProducedFileReviewVersions(host,targets,open)
  expect(versions.map(item=>item.producedFileId)).toEqual(['F1','F2'])
  expect(executeQuery).toHaveBeenCalledOnce()
  for(const version of versions)expect(()=>version.assertCurrent()).not.toThrow()
  const scope={selectionRef:'FIXED',projectId:'P',revisionId:'R',files:targets,approvalIds:[],assertCurrent:()=>{},
   targets:targets.map(({producedFileId})=>({kind:'FILE' as const,targetId:producedFileId,effectiveHash:fileHash,requiredUseIds:[]}))}
  const page=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   readSelection:async()=>scope,
   openFile:open,readField:async()=>{throw Error('UNEXPECTED_FIELD')},
   readDecision:async()=>{throw Error('UNEXPECTED_APPROVAL')},
   readCompleted:async input=>{
    expect(input.targets.map(target=>target.versionHash)).toEqual([fileHash,fileHash])
    return {projectId:'P',revisionId:'R',completed:[],resolveAnchor:()=>{throw Error('UNEXPECTED_FINDING')},assertCurrent:()=>{}}
   },
  })
  const signal=new AbortController().signal
  await expect(page.invoke('content.review.readCoverage',{selectionRef:'OTHER'},signal)).rejects.toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
  const review=await page.invoke('content.review.readCoverage',{selectionRef:'FIXED'},signal)
  if(!('items' in review))throw Error('TEST_REVIEW_COVERAGE_REQUIRED')
  expect(review.items.map(item=>item.state)).toEqual(['CHECK_REQUIRED','CHECK_REQUIRED'])
  expect(review.items).toHaveLength(2)
  const audit=()=>page.invoke('content.review.readCoverage',{selectionRef:'FIXED'},signal)
  targets[1]!.productionRequestRef='REPLACED'
  expect.soft(review.assertCurrent).toThrow('CONTENT_REVIEW_VERSION_SCOPE')
  targets[1]!.productionRequestRef='REQ2'
  scope.revisionId='R2'
  expect.soft(review.assertCurrent).toThrow('CONTENT_REVIEW_VERSION_SCOPE')
  scope.revisionId='R'
  scope.selectionRef='NEXT'
  expect.soft(review.assertCurrent).toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
  scope.selectionRef='FIXED'
  const originalByte=bytes[0]!
  bytes[0]=0
  expect.soft(review.assertCurrent).toThrow('CONTENT_PRODUCED_FILE_HASH_MISMATCH')
  bytes[0]=originalByte
  const before=open.mock.calls.length
  const removed=rows.pop()!
  await expect(audit()).rejects.toThrow('CONTENT_PRODUCED_FILE_NOT_UNIQUE')
  expect(review.assertCurrent).toThrow()
  rows.push({...removed,productionRequestRef:'OTHER'})
  await expect(audit()).rejects.toThrow('CONTENT_PRODUCED_FILE_SCOPE')
  rows[1]={...removed,usage:'READ_ONLY'}
  await expect(audit()).rejects.toThrow('CONTENT_PRODUCED_FILE_READ_ONLY')
  rows[1]=removed
  view.queryConfig={...view.queryConfig,cacheType:'page'}
  await expect.soft(audit()).rejects.toThrow('CONTENT_PRODUCED_FILE_VIEW_REQUIRED')
  expect.soft(open).toHaveBeenCalledTimes(before)
 }finally{ds.destroy()}
})

it('opens only the original registered resource version read through SPARK data',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const selection={producedFileId:'F',productionRequestRef:'REQUEST'}
 const row={id:'F',projectId:'P',productionRequestRef:'REQUEST',revisionId:'R',documentId:'D',
  fileHash:createHash('sha256').update(bytes).digest('hex'),resourceVersionId:'RESOURCE-V1',usage:null as string|null}
 const answer={id:'OBS',projectId:'P',producedFileId:'F',revisionId:'R',documentId:'D',fileHash:row.fileHash,
  locationRef:'PAGE-1-TOTAL',value:'0.00',unit:'元',originalFormPlacement:null as Record<string,unknown>|null}
 const {ProducedFile,AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...ProducedFile},
 },AnswerLocation:{
  modelBinding:{modelId:'ANSWER',modelName:'AnswerLocation'},
  columns:Object.keys(answer).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},selectedFileObservation:AnswerLocation.selectedFileObservation},
 }}})
 const view=ds.getView('ProducedFile','selectedReviewFile')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 let hideUsage=false
 for(const name of ['selectedReviewFile','selectedObservedReviewFile'])ds.getView('ProducedFile',name)!.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:hideUsage?['usage']:[],m:[],d:false}}]}}}),
 })})
 const answers=ds.getView('AnswerLocation','selectedFileObservation')
 if(!answers)throw Error('TEST_FILE_ANSWER_VIEW_REQUIRED')
 const answerTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 let hidden=false
 answers.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:answerTable.identity,scope:'a',readScope:()=> 'a',snapshot:answerTable.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...answer,lingma_sys_params:{r:[],e:[],h:hidden?['value']:[],m:[],d:false}}]}}}),
 })})
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedFileObservation'?answers:key==='S@ProducedFile@selectedObservedReviewFile'?ds.getView('ProducedFile','selectedObservedReviewFile'):view},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let current=true
 const open=vi.fn(async()=>({projectId:'P',resourceVersionId:'RESOURCE-V1',bytes:bytes.buffer,
  assertCurrent:()=>{if(!current)throw Error('RESOURCE_STALE')}}))
 try{
  const result=await readRegisteredProducedFileReviewVersion(host,selection,open)
  expect(open).toHaveBeenCalledWith({...selection,projectId:'P',resourceVersionId:'RESOURCE-V1'})
  expect(result.versionHash).toBe(row.fileHash)
  current=false
  expect(()=>result.assertCurrent()).toThrow('RESOURCE_STALE')
  current=true
  await expect(readRegisteredProducedFileReviewVersion(host,{...selection,productionRequestRef:'OTHER'},open))
   .rejects.toThrow('CONTENT_PRODUCED_FILE_SCOPE')
  expect(open).toHaveBeenCalledOnce()
  await expect(readRegisteredProducedFileReviewVersion(host,selection,async()=>({...await open(),resourceVersionId:'OTHER'})))
   .rejects.toThrow('CONTENT_PRODUCED_FILE_RESOURCE_MISMATCH')
  expect(()=>result.assertCurrent()).toThrow()
  const production={projectId:'P',documentId:'D',revisionId:'R',requestKey:'RUN',inputDigest:'a'.repeat(64),purpose:'FORMAL' as const}
  const recover=(fileHash:string)=>recoverProductionRequest(production,{assertCurrent:host.assertCurrent,lookup:async()=>({
   request:production,state:'COMPLETED',assertCurrent:host.assertCurrent,
   files:[{...selection,fileHash,completedScopeRefs:['TOTAL']}],
  })})
  const completed=await recover(row.fileHash),mismatching=await recover('c'.repeat(64))
  if(completed.state!=='COMPLETED'||mismatching.state!=='COMPLETED')throw Error('TEST_PRODUCTION_RECEIPT_REQUIRED')
  await expect(readCompletedProductionFiles(host,completed,open)).resolves.toMatchObject({
   files:[{producedFileId:'F',versionHash:row.fileHash,completedScopeRefs:['TOTAL']}],
  })
  await expect(readCompletedProductionFiles(host,mismatching,open)).rejects.toThrow('CONTENT_PRODUCED_FILE_RECEIPT_SCOPE')
  const selected={...selection,observationId:'OBS',locationRef:'PAGE-1-TOTAL'}
  const approved={projectId:'P',revisionId:'R',producedFileId:'F',fileHash:row.fileHash,locationRef:selected.locationRef,
   approvalRef:'APP',value:'1.00',unit:'元',assertCurrent:host.assertCurrent}
  const form={projectId:'P',formRef:'FORM',formVersion:'V1'}
  const mapping=mapOriginalForm({...form,assertCurrent:()=>{},cells:[
   {cellRef:'T',rowRef:'1',columnRef:'TOTAL',meaningRef:'PRICE',fillerRef:'P',unit:'元',displayRef:'DECIMAL'},
  ]},{...form,fillerRef:'P',mappings:[{fieldRef:'TOTAL',cellRef:'T',meaningRef:'PRICE'}]})
  const placement={...form,fieldRef:'TOTAL',cellRef:'T',locationRef:selected.locationRef,revisionId:'R',
   producedFileId:'F',fileHash:row.fileHash,assertCurrent:()=>{}}
  answers.filterExpression={field:'id',operator:'eq',value:'OBS'}
  await expect(readRegisteredFileAnswer(host,'OBS',open)).rejects.toThrow('CONTENT_FILE_ANSWER_VIEW_REQUIRED')
  answers.filterExpression=undefined
  const unused=async()=>{throw Error('UNEXPECTED_REVIEW_CALL')}
  const pending=vi.fn(async()=>undefined)
  const page=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   readSelection:unused,openFile:open,readField:unused,readDecision:unused,readCompleted:unused,
   readProductionSelection:async requestedRef=>({selectionRef:requestedRef==='PENDING'?'PENDING':'RUN',request:production,source:{
    ...(requestedRef==='PENDING'?{lookup:pending}:{
     lookup:async()=>({request:production,state:'COMPLETED' as const,assertCurrent:host.assertCurrent,
      files:[{...selection,fileHash:row.fileHash,completedScopeRefs:['TOTAL']}] }),
    }),
    assertCurrent:host.assertCurrent,
   }}),
   readFileObservationContext:async()=>({projectId:'P',observationId:'OBS',approved,originalForm:{mapping,placement},assertCurrent:host.assertCurrent}),
  })
  const recoverySignal=new AbortController()
  const openCount=open.mock.calls.length
  await expect(page.invoke('content.review.recoverProduction',{selectionRef:'PENDING'},recoverySignal.signal))
   .resolves.toMatchObject({state:'UNKNOWN'})
  expect(pending).toHaveBeenCalledWith(production)
  expect(open).toHaveBeenCalledTimes(openCount)
  await expect(page.invoke('content.review.recoverProduction',{selectionRef:'OTHER'},recoverySignal.signal))
   .rejects.toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
  const recovered=await page.invoke('content.review.recoverProduction',{selectionRef:'RUN'},recoverySignal.signal)
  expect(recovered).toMatchObject({state:'COMPLETED',verifiedFiles:[{producedFileId:'F',versionHash:row.fileHash}]})
  recoverySignal.abort()
  expect(()=>recovered.assertCurrent()).toThrow('CONTENT_REVIEW_PAGE_STALE')
  const basePage=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   readSelection:unused,openFile:open,readField:unused,readDecision:unused,readCompleted:unused,
  })
  await expect(basePage.invoke('content.review.readFileObservation',{selectionRef:'OBS'},new AbortController().signal))
   .resolves.toMatchObject({locationRef:'PAGE-1-TOTAL',file:{productionRequestRef:'REQUEST'}})
  const callsBeforeWrongObservation=open.mock.calls.length
  await expect(basePage.invoke('content.review.readFileObservation',{selectionRef:'OTHER'},new AbortController().signal))
   .rejects.toThrow('CONTENT_FILE_ANSWER_SCOPE')
  expect(open).toHaveBeenCalledTimes(callsBeforeWrongObservation)
  const observed=await page.invoke('content.review.readFileObservation',{selectionRef:'OBS'},new AbortController().signal)
  expect(observed).toMatchObject({locationRef:'PAGE-1-TOTAL',observedValueJson:'"0.00"',unit:'元',file:{versionHash:row.fileHash},
   comparison:{state:'MISMATCHED',approvalRef:'APP',valueJson:'"1.00"'},form:{formVersion:'V1',cellRef:'T',unitMatched:true}})
  if(!('file' in observed))throw Error('TEST_FILE_ANSWER_REQUIRED')
  expect(()=>compareApprovedFileAnswer(observed,{...approved,locationRef:'OTHER'})).toThrow('CONTENT_FILE_ANSWER_APPROVAL_SCOPE')
  const verified=verifyOriginalFormFileAnswer(observed,mapping,placement)
  expect(verified).toMatchObject({formVersion:'V1',cellRef:'T',unitMatched:true})
  expect(()=>verifyOriginalFormFileAnswer(observed,mapping,{...placement,formVersion:'V2'})).toThrow('CONTENT_FILE_ANSWER_FORM_SCOPE')
  answer.originalFormPlacement={formRef:'FORM',formVersion:'V1'}
  await expect(page.invoke('content.review.readFileObservation',{selectionRef:'OBS'},new AbortController().signal))
   .rejects.toThrow('CONTENT_FILE_ANSWER_FORM_SCOPE')
  answer.originalFormPlacement=null
  answer.fileHash='a'.repeat(64)
  await expect(readRegisteredFileAnswer(host,'OBS',open)).rejects.toThrow('CONTENT_FILE_ANSWER_SCOPE')
  expect(()=>observed.assertCurrent()).toThrow()
  expect(()=>verified.assertCurrent()).toThrow()
  answer.fileHash=row.fileHash
  const opened=open.mock.calls.length
  row.usage='READ_ONLY'
  await expect.soft(readCompletedProductionFiles(host,completed,open)).rejects.toThrow('CONTENT_PRODUCED_FILE_READ_ONLY')
  await expect.soft(readRegisteredFileAnswer(host,'OBS',open)).rejects.toThrow('CONTENT_PRODUCED_FILE_READ_ONLY')
  row.usage=''
  await expect(readCompletedProductionFiles(host,completed,open)).rejects.toThrow('CONTENT_PRODUCED_FILE_SCOPE')
  row.usage=null
  hideUsage=true
  await expect(readCompletedProductionFiles(host,completed,open)).rejects.toThrow('DATA_VIEW_READ_ROW')
  hideUsage=false
  view.filterExpression={field:'id',operator:'eq',value:'F'}
  await expect.soft(readCompletedProductionFiles(host,completed,open)).rejects.toThrow('CONTENT_PRODUCED_FILE_VIEW_REQUIRED')
  view.filterExpression=undefined
  expect.soft(open).toHaveBeenCalledTimes(opened)
  hidden=true
  await expect(readRegisteredFileAnswer(host,'OBS',open)).rejects.toThrow('DATA_VIEW_READ_ROW')
 }finally{ds.destroy()}
})

it('batch-reads a second produced file set without keeping the previous file filter',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const catalog=['F1','F2','F3'].map(id=>({id,productionRequestRef:`REQ-${id}`,projectId:'P',
  revisionId:'R',documentId:'D',fileHash,resourceVersionId:id,usage:null as string|null}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFiles:producedFileScenarioViews().selectedReviewFiles},
 }}})
 const view=ds.getView('ProducedFile','selectedReviewFiles')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 const executeQuery=vi.fn(async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   const item=node as {logic?:unknown;filters?:unknown;field?:unknown;value?:unknown}
   if(Array.isArray(item.filters)){for(const child of item.filters)collect(child);return}
   if(item.field==='id'&&typeof item.value==='string')requested.add(item.value)
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.id))
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,bytes:bytes.buffer,assertCurrent:()=>{}})
 try{
  const first=await readRegisteredProducedFileReviewVersions(host,[
   {producedFileId:'F1',productionRequestRef:'REQ-F1'},{producedFileId:'F2',productionRequestRef:'REQ-F2'},
  ],open)
  expect(first.map(item=>item.producedFileId)).toEqual(['F1','F2'])
  const second=await readRegisteredProducedFileReviewVersions(host,[
   {producedFileId:'F3',productionRequestRef:'REQ-F3'},
  ],open)
  expect(second.map(item=>item.producedFileId)).toEqual(['F3'])
  expect(JSON.stringify(view.filterExpression)).toContain('"F3"')
  expect(JSON.stringify(view.filterExpression)).not.toContain('"F1"')
  expect(()=>first[0]?.assertCurrent()).toThrow()
  second[0]?.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original produced file batch and rejects a competing file set read',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const catalog=['F1','F2'].map(id=>({id,productionRequestRef:`REQ-${id}`,projectId:'P',
  revisionId:'R',documentId:'D',fileHash,resourceVersionId:id,usage:null as string|null}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFiles:producedFileScenarioViews().selectedReviewFiles},
 }}})
 const view=ds.getView('ProducedFile','selectedReviewFiles')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 const executeQuery=vi.fn(async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   const item=node as {logic?:unknown;filters?:unknown;field?:unknown;value?:unknown}
   if(Array.isArray(item.filters)){for(const child of item.filters)collect(child);return}
   if(item.field==='id'&&typeof item.value==='string')requested.add(item.value)
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.id))
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,bytes:bytes.buffer,assertCurrent:()=>{}})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 executeQuery.mockImplementationOnce(async(_view,params)=>{
  await pending
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   const item=node as {logic?:unknown;filters?:unknown;field?:unknown;value?:unknown}
   if(Array.isArray(item.filters)){for(const child of item.filters)collect(child);return}
   if(item.field==='id'&&typeof item.value==='string')requested.add(item.value)
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.id))
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 })
 try{
  const opened=readRegisteredProducedFileReviewVersions(host,[{producedFileId:'F1',productionRequestRef:'REQ-F1'}],open)
   .catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(executeQuery).toHaveBeenCalledOnce())
  await expect(readRegisteredProducedFileReviewVersions(host,[{producedFileId:'F2',productionRequestRef:'REQ-F2'}],open))
   .rejects.toThrow('CONTENT_PRODUCED_FILE_STALE')
  expect(JSON.stringify(view.filterExpression)).toContain('"F1"')
  expect(JSON.stringify(view.filterExpression)).not.toContain('"F2"')
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(!Array.isArray(result))throw Error('TEST_PRODUCED_FILE_BATCH_REQUIRED')
  expect(result.map(item=>typeof item==='object'&&item!==null&&'producedFileId' in item?item.producedFileId:undefined)).toEqual(['F1'])
  const first=result[0]
  if(first===null||typeof first!=='object'||!('assertCurrent' in first)||typeof first.assertCurrent!=='function')
   throw Error('TEST_PRODUCED_FILE_BATCH_REQUIRED')
  first.assertCurrent()
 }finally{release();ds.destroy()}
})

it('reads a second produced file on the same original view without keeping the previous file identity',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const rows=[{id:'F',projectId:'P',productionRequestRef:'REQUEST',revisionId:'R',documentId:'D',fileHash,resourceVersionId:'RESOURCE-V1',usage:null},
  {id:'G',projectId:'P',productionRequestRef:'NEXT',revisionId:'R',documentId:'D',fileHash,resourceVersionId:'RESOURCE-V2',usage:null}]
 const {ProducedFile}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(rows[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFile:ProducedFile.selectedReviewFile},
 }}})
 const view=ds.getView('ProducedFile','selectedReviewFile')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=rows.find(item=>item.id===params.context?.['producedFileId']&&item.productionRequestRef===params.context?.['productionRequestRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@ProducedFile@selectedReviewFile'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,bytes:bytes.buffer,assertCurrent:()=>{}})
 try{
  const first=await readRegisteredProducedFileReviewVersion(host,{producedFileId:'F',productionRequestRef:'REQUEST'},open)
  first.assertCurrent()
  const next=await readRegisteredProducedFileReviewVersion(host,{producedFileId:'G',productionRequestRef:'NEXT'},open)
  expect(view.queryContext).toMatchObject({projectId:'P',producedFileId:'G',productionRequestRef:'NEXT'})
  expect(next.producedFileId).toBe('G')
  expect(()=>first.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('reads a second original file observation without keeping the previous observation identity',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const files=[{id:'F',projectId:'P',productionRequestRef:'REQUEST',revisionId:'R',documentId:'D',fileHash,resourceVersionId:'RESOURCE-V1',usage:null},
  {id:'G',projectId:'P',productionRequestRef:'NEXT',revisionId:'R',documentId:'D',fileHash,resourceVersionId:'RESOURCE-V2',usage:null}]
 const first={id:'OBS',projectId:'P',revisionId:'R',documentId:'D',producedFileId:'F',fileHash,locationRef:'TOTAL',value:'0.00',unit:'元',originalFormPlacement:null}
 const second={...first,id:'OBS2',producedFileId:'G',locationRef:'UNIT',value:'1.00'}
 const observations=[first,second]
 const {ProducedFile,AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(files[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedObservedReviewFile:ProducedFile.selectedObservedReviewFile},
 },AnswerLocation:{
  modelBinding:{modelId:'OBS-M',modelName:'AnswerLocation'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedFileObservation:AnswerLocation.selectedFileObservation},
 }}})
 const fileView=ds.getView('ProducedFile','selectedObservedReviewFile')!,view=ds.getView('AnswerLocation','selectedFileObservation')!
 const fileTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 fileView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=files.find(item=>item.id===params.context?.['producedFileId'])
  return new DataSpaceQueryContext({identity:fileTable.identity,scope:'q',readScope:()=>'q',
   snapshot:fileTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=observations.find(item=>item.id===params.context?.['observationId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedFileObservation'?view:
  key==='S@ProducedFile@selectedObservedReviewFile'?fileView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,bytes:bytes.buffer,assertCurrent:()=>{}})
 try{
  const opened=await readRegisteredFileAnswer(host,'OBS',open)
  opened.assertCurrent()
  const next=await readRegisteredFileAnswer(host,'OBS2',open)
  expect(view.queryContext).toMatchObject({projectId:'P',observationId:'OBS2'})
  expect(next).toMatchObject({observationId:'OBS2',locationRef:'UNIT'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original file answer and rejects a competing observation read',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const files=[{id:'F',projectId:'P',productionRequestRef:'REQUEST',revisionId:'R',documentId:'D',fileHash,resourceVersionId:'RESOURCE-V1',usage:null},
  {id:'G',projectId:'P',productionRequestRef:'NEXT',revisionId:'R',documentId:'D',fileHash,resourceVersionId:'RESOURCE-V2',usage:null}]
 const first={id:'OBS',projectId:'P',revisionId:'R',documentId:'D',producedFileId:'F',fileHash,locationRef:'TOTAL',value:'0.00',unit:'元',originalFormPlacement:null}
 const second={...first,id:'OBS2',producedFileId:'G',locationRef:'UNIT',value:'1.00'}
 const observations=[first,second]
 const {ProducedFile,AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(files[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedObservedReviewFile:ProducedFile.selectedObservedReviewFile},
 },AnswerLocation:{
  modelBinding:{modelId:'OBS-M',modelName:'AnswerLocation'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedFileObservation:AnswerLocation.selectedFileObservation},
 }}})
 const fileView=ds.getView('ProducedFile','selectedObservedReviewFile')!,view=ds.getView('AnswerLocation','selectedFileObservation')!
 const fileTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 fileView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=files.find(item=>item.id===params.context?.['producedFileId'])
  return new DataSpaceQueryContext({identity:fileTable.identity,scope:'q',readScope:()=>'q',
   snapshot:fileTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'AnswerLocation'})
 const query=vi.fn(async(_view,params)=>{
  const row=observations.find(item=>item.id===params.context?.['observationId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedFileObservation'?view:
  key==='S@ProducedFile@selectedObservedReviewFile'?fileView:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,bytes:bytes.buffer,assertCurrent:()=>{}})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=observations.find(item=>item.id===params.context?.['observationId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readRegisteredFileAnswer(host,'OBS',open).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readRegisteredFileAnswer(host,'OBS2',open)).rejects.toThrow('CONTENT_FILE_ANSWER_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',observationId:'OBS'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
  expect(result.observationId).toBe('OBS')
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original file-answer form mapping and rejects a competing observation read',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const file={id:'F',projectId:'P',productionRequestRef:'REQUEST',revisionId:'R',documentId:'D',fileHash,resourceVersionId:'RESOURCE-V1',usage:null}
 const observation={id:'OBS',projectId:'P',revisionId:'R',documentId:'D',producedFileId:'F',fileHash,locationRef:'TOTAL',value:'0.00',unit:'元',
  originalFormPlacement:{templateRef:'T',templateVersion:'1',formRef:'FORM',formVersion:'002',fieldRef:'F',cellRef:'CELL'}}
 const template={id:'TM',projectId:'P',templateRef:'T',templateVersion:'1',baselineId:'B',stageRef:{id:'ST',version:'1'},
  tenderRecordRef:{runId:'RUN',type:'FORMAT',ordinal:0,recordVersion:'002',recordHash:'a'.repeat(64)},
  formRef:'FORM',fillerRef:'P',mappings:[{fieldRef:'F',cellRef:'CELL',meaningRef:'PRICE'}]}
 const baseline={id:'B',projectId:'P',stageRef:{id:'ST',version:'1'},tenderRecords:[template.tenderRecordRef]}
 const tender={id:'TR',projectId:'P',...template.tenderRecordRef,payload:{formRef:'FORM',cells:[{
  cellRef:'CELL',rowRef:'ROW',columnRef:'COL',meaningRef:'PRICE',fillerRef:'P',unit:'元',displayRef:'DECIMAL'}]},
  sourceSpan:{page:1},parseQuality:'LOCATED',confirmStatus:'CONFIRMED'}
 const {ProducedFile,AnswerLocation}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{
  ProducedFile:{modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(file).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},selectedObservedReviewFile:ProducedFile.selectedObservedReviewFile}},
  AnswerLocation:{modelBinding:{modelId:'OBS-M',modelName:'AnswerLocation'},columns:Object.keys(observation).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},selectedFileObservation:AnswerLocation.selectedFileObservation}},
  DocumentTemplate:{modelBinding:{modelId:'TEMPLATE',modelName:'DocumentTemplate'},columns:Object.keys(template).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},originalFormMapping:originalFormMappingScenarioView('id')}},
  Baseline:{modelBinding:{modelId:'BM',modelName:'Baseline'},columns:[{name:'id',isPrimaryKey:true},{name:'projectId'},{name:'stageRef',type:'object'},{name:'tenderRecords',type:'object'}],
   views:{default:{},selectedBaseline:{commitMode:'staged',scopeFilter:{logic:'and',filters:[
    {field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}},
    {field:'id',operator:'eq',value:{Type:'GetInputParam',ParamName:'baselineId'}},
   ]}}}},
  TenderRecord:{modelBinding:{modelId:'TENDER_MODEL',modelName:'TenderRecord'},columns:Object.keys(tender).map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},selectedTenderRecord:{commitMode:'staged',scopeFilter:{logic:'and',
    filters:['projectId','runId','type','ordinal','recordVersion','recordHash'].map(field=>({
     field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field},
    }))}}}},
 }})
 const proof={r:[],e:[],h:[],m:[],d:false}
 const bind=(model:string,viewName:string,row:Record<string,unknown>)=>{
  const view=ds.getView(model,viewName)
  if(!view)throw Error('TEST_FILE_FORM_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:model})
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:viewName,readScope:()=>viewName,
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{...row,lingma_sys_params:proof}]}}}),
  })})
  return view
 }
 const answerView=bind('AnswerLocation','selectedFileObservation',observation)
 bind('ProducedFile','selectedObservedReviewFile',file)
 const templateView=ds.getView('DocumentTemplate','originalFormMapping')
 if(!templateView)throw Error('TEST_FILE_FORM_VIEW_REQUIRED')
 let hang=true,release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const templateTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'DocumentTemplate'})
 templateView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>{
  if(hang){hang=false;await pending}
  return new DataSpaceQueryContext({
   identity:templateTable.identity,scope:'originalFormMapping',readScope:()=>'originalFormMapping',
   snapshot:templateTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{...template,lingma_sys_params:proof}]}}}),
  })
 }})
 bind('Baseline','selectedBaseline',baseline)
 bind('TenderRecord','selectedTenderRecord',tender)
 const host={runtime:{resolveView:(key:string)=>key==='S@AnswerLocation@selectedFileObservation'?answerView:
  key==='S@ProducedFile@selectedObservedReviewFile'?ds.getView('ProducedFile','selectedObservedReviewFile'):
  key==='S@DocumentTemplate@originalFormMapping'?templateView:
  key==='S@Baseline@selectedBaseline'?ds.getView('Baseline','selectedBaseline'):
  key==='S@TenderRecord@selectedTenderRecord'?ds.getView('TenderRecord','selectedTenderRecord'):undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,bytes:bytes.buffer,assertCurrent:()=>{}})
 try{
  const openedAnswer=await readRegisteredFileAnswer(host,'OBS',open)
  const opened=openedAnswer.readOriginalForm().catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(templateView.requestState).toBe(2))
  await expect(readRegisteredFileAnswer(host,'OBS2',open)).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(answerView.queryContext).toMatchObject({projectId:'P',observationId:'OBS'})
  expect(templateView.queryContext).toMatchObject({projectId:'P',templateRef:'T',templateVersion:'1'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_FILE_FORM_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original coverage approvals and rejects a competing coverage read',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const targets=[{producedFileId:'F1',productionRequestRef:'REQ1'}]
 const rows=targets.map(({producedFileId:id,productionRequestRef})=>({id,productionRequestRef,projectId:'P',
  revisionId:'R',documentId:'D',fileHash,resourceVersionId:id,usage:null as string|null,
  lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))
 const approval={id:'A',projectId:'P',nodeId:'D',scope:'DOCUMENT',effectiveHash:'a'.repeat(64),revisionId:'R',approverId:'U',
  note:'',createdAt:'2026-11-18',actorKind:'HUMAN',authorityRef:'AUTH',decisionTraceRef:'TRACE'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(rows[0]??{}).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFiles:producedFileScenarioViews().selectedReviewFiles},
 },Approval:{modelBinding:{modelId:'AP',modelName:'Approval'},columns:Object.keys(approval).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedContentApprovals:{commitMode:'staged',queryConfig:{autoQuery:false,allPages:true,pagination:'paged'},
   scopeFilter:{logic:'and',filters:[{field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}}]}}}}}})
 const view=ds.getView('ProducedFile','selectedReviewFiles')
 const approvalView=ds.getView('Approval','selectedContentApprovals')
 if(!view||!approvalView)throw Error('TEST_COVERAGE_VIEWS_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 const approvalTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'Approval'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:rows.length,Items:rows}}}),
 })})
 const executeApprovals=async()=>new DataSpaceQueryContext({identity:approvalTable.identity,scope:'q',readScope:()=> 'q',
  snapshot:approvalTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...approval,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}})})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const approvalQuery=vi.fn(async()=>{await pending;return executeApprovals()})
 approvalView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:approvalQuery})
 const host={runtime:{resolveView:(key:string)=>key==='S@ProducedFile@selectedReviewFiles'?view:
  key==='S@Approval@selectedContentApprovals'?approvalView:undefined},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,
  bytes:bytes.buffer,assertCurrent:()=>{}})
 const scope={selectionRef:'FIXED',projectId:'P',revisionId:'R',files:targets,approvalIds:['A'],assertCurrent:()=>{},
  targets:targets.map(({producedFileId})=>({kind:'FILE' as const,targetId:producedFileId,effectiveHash:fileHash,requiredUseIds:[]}))}
 const page=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  readSelection:async()=>scope,openFile:open,readField:async()=>{throw Error('UNEXPECTED_FIELD')},
  readDecision:async()=>({projectId:'P',revisionId:'R',approvalRef:'A',authorityRef:'AUTH',decisionTraceRef:'TRACE',
   approvalEffectiveHash:approval.effectiveHash,
   approvedTargets:[{kind:'FILE',targetId:'F1',effectiveHash:fileHash,versionHash:fileHash}],assertCurrent:()=>{}}),
  readCompleted:async()=>({projectId:'P',revisionId:'R',completed:[],resolveAnchor:()=>{throw Error('UNEXPECTED_FINDING')},
   assertCurrent:()=>{}}),
 })
 const signal=new AbortController().signal
 try{
  const opened=page.invoke('content.review.readCoverage',{selectionRef:'FIXED'},signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(approvalQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('content.review.readCoverage',{selectionRef:'FIXED'},signal))
   .rejects.toThrow('CONTENT_APPROVAL_STALE')
  expect(JSON.stringify(view.filterExpression)).toContain('"F1"')
  expect(approvalView.queryContext).toMatchObject({projectId:'P'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_COVERAGE_APPROVAL_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original coverage findings and rejects a competing coverage read',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const targets=[{producedFileId:'F1',productionRequestRef:'REQ1'}]
 const rows=targets.map(({producedFileId:id,productionRequestRef})=>({id,productionRequestRef,projectId:'P',
  revisionId:'R',documentId:'D',fileHash,resourceVersionId:id,usage:null as string|null,
  lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}))
 const finding={id:'FIND',projectId:'P',targetHash:'a'.repeat(64),checkerHash:'b'.repeat(64),
  anchor:{nodeId:'N'},code:'V8',severity:'BLOCK',status:'OPEN',message:'缺证'}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(rows[0]??{}).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFiles:producedFileScenarioViews().selectedReviewFiles},
 },CheckFinding:{
  modelBinding:{modelId:'FIND',modelName:'CheckFinding'},
  columns:Object.keys(finding).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFindings:bidFindingsScenarioViews('id').selectedReviewFindings},
 }}})
 const view=ds.getView('ProducedFile','selectedReviewFiles')
 const findingsView=ds.getView('CheckFinding','selectedReviewFindings')
 if(!view||!findingsView)throw Error('TEST_COVERAGE_FINDINGS_VIEWS_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 const findingsTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'CheckFinding'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:rows.length,Items:rows}}}),
 })})
 const executeFindings=async()=>new DataSpaceQueryContext({identity:findingsTable.identity,scope:'q',readScope:()=> 'q',
  snapshot:findingsTable.applyResult({Result:{primaryKeyField:'id',data:{Count:0,Items:[]}}})})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const findingsQuery=vi.fn(async()=>{await pending;return executeFindings()})
 findingsView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:findingsQuery})
 const host={runtime:{resolveView:(key:string)=>key==='S@ProducedFile@selectedReviewFiles'?view:
  key==='S@CheckFinding@selectedReviewFindings'?findingsView:undefined},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=async({resourceVersionId}:{resourceVersionId:string})=>({projectId:'P',resourceVersionId,
  bytes:bytes.buffer,assertCurrent:()=>{}})
 const scope={selectionRef:'FIXED',projectId:'P',revisionId:'R',files:targets,approvalIds:[],assertCurrent:()=>{},
  targets:targets.map(({producedFileId})=>({kind:'FILE' as const,targetId:producedFileId,effectiveHash:fileHash,requiredUseIds:[]}))}
 const page=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  readSelection:async()=>scope,openFile:open,readField:async()=>{throw Error('UNEXPECTED_FIELD')},
  readDecision:async()=>{throw Error('UNEXPECTED_APPROVAL')},
  readCompleted:async()=>({projectId:'P',revisionId:'R',completed:[{
   kind:'FILE' as const,targetId:'F1',effectiveHash:fileHash,versionHash:fileHash,checkRef:'CHECK',checkedUses:[],
   targetHash:finding.targetHash,checkerHash:finding.checkerHash,
  }],resolveAnchor:()=>{throw Error('UNEXPECTED_FINDING')},assertCurrent:()=>{}}),
 })
 const signal=new AbortController().signal
 try{
  const opened=page.invoke('content.review.readCoverage',{selectionRef:'FIXED'},signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(findingsQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('content.review.readCoverage',{selectionRef:'FIXED'},signal))
   .rejects.toThrow('CONTENT_REVIEW_FINDINGS_STALE')
  expect(JSON.stringify(view.filterExpression)).toContain('"F1"')
  expect(findingsView.queryContext).toMatchObject({projectId:'P'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_COVERAGE_FINDINGS_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original recovered production files and rejects a competing recovery',async()=>{
 const bytes=new TextEncoder().encode('registered file')
 const fileHash=createHash('sha256').update(bytes).digest('hex')
 const selection={producedFileId:'F',productionRequestRef:'REQUEST'}
 const row={id:'F',projectId:'P',productionRequestRef:'REQUEST',revisionId:'R',documentId:'D',
  fileHash,resourceVersionId:'RESOURCE-V1',usage:null as string|null}
 const production={projectId:'P',documentId:'D',revisionId:'R',requestKey:'RUN',inputDigest:'a'.repeat(64),purpose:'FORMAL' as const}
 const {ProducedFile}=contentProductionReviewScenarioViews()
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedReviewFile:ProducedFile.selectedReviewFile},
 }}})
 const view=ds.getView('ProducedFile','selectedReviewFile')
 if(!view)throw Error('TEST_RECOVERED_FILE_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 const executeQuery=async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}})})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const fileQuery=vi.fn(async()=>{await pending;return executeQuery()})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:fileQuery})
 const host={runtime:{resolveView:(key:string)=>key==='S@ProducedFile@selectedReviewFile'?view:undefined},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const open=vi.fn(async()=>({projectId:'P',resourceVersionId:'RESOURCE-V1',bytes:bytes.buffer,assertCurrent:()=>{}}))
 const unused=async()=>{throw Error('UNEXPECTED_REVIEW_CALL')}
 const page=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  readSelection:unused,openFile:open,readField:unused,readDecision:unused,readCompleted:unused,
  readProductionSelection:async()=>({selectionRef:'RUN',request:production,source:{
   lookup:async()=>({request:production,state:'COMPLETED' as const,assertCurrent:host.assertCurrent,
    files:[{...selection,fileHash,completedScopeRefs:['TOTAL']}]}),
   assertCurrent:host.assertCurrent,
  }}),
 })
 const signal=new AbortController().signal
 try{
  const opened=page.invoke('content.review.recoverProduction',{selectionRef:'RUN'},signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(fileQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('content.review.recoverProduction',{selectionRef:'RUN'},signal))
   .rejects.toThrow('CONTENT_PRODUCED_FILE_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',producedFileId:'F',productionRequestRef:'REQUEST'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_RECOVERED_FILE_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
