import {expect,it} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {readOriginalExportRegistration,readOriginalSignedRegistration} from '@/views/features/application/smart-bid/authoring/model/review/production/production-registration-reader'
import {producedFileScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/production/production-scenario-views'
import {createContentReviewScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-review-script-host'

import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'



it('recovers a signed output only for the same signing request',async()=>{
 const signing={requestKey:'Q',requestDigest:'a'.repeat(64),objectVersion:'V1',signerRef:'SIGNER',positionRef:'FIELD'}
 const record={projectId:'P',documentId:'D',revisionId:'R',signatureOperationRef:'OP',signatureRecordId:'SIGNATURE',
  originalFileId:'BEFORE',originalHash:'b'.repeat(64),signedObjectRef:'AFTER',resourceVersionId:'V2',fileHash:'c'.repeat(64),signing}
 const row={...record,id:'ORIGINAL'}
 let persistedSigning={...signing}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...producedFileScenarioViews()},
 }}})
 try{
  const view=ds.getView('ProducedFile','originalSignedRegistration')!
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
  view.bindQueryExecutor({save:async()=>{throw Error('UNEXPECTED_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'signed',readScope:()=> 'signed',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[
    {...row,signing:persistedSigning,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}},
   ]}}}),
  })})
  const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
  const read=()=>readOriginalSignedRegistration(host,{record,assertCurrent:()=>{}})
  const original=await read()
  expect(original).toMatchObject({state:'REGISTERED',producedFileId:'ORIGINAL',resourceVersionId:'V2'})
  expect(view.queryContext).toMatchObject({projectId:'P',signatureOperationRef:'OP',signedObjectRef:'AFTER'})
  signing.positionRef='MOVED'
  expect.soft(original.assertCurrent).toThrow('BID_EXPORT_REGISTRATION_STALE')
  signing.positionRef='FIELD'
  persistedSigning={...signing,positionRef:'OTHER'}
  await expect(read()).rejects.toThrow('BID_SIGNED_REGISTRATION_REQUEST_MISMATCH')
  expect(()=>original.assertCurrent()).toThrow()
 }finally{ds.destroy()}
})

it('reads a second original signed registration without keeping the previous signing identity',async()=>{
 const signing={requestKey:'Q',requestDigest:'a'.repeat(64),objectVersion:'V1',signerRef:'SIGNER',positionRef:'FIELD'}
 const first={projectId:'P',documentId:'D',revisionId:'R',signatureOperationRef:'OP',signatureRecordId:'SIGNATURE',
  originalFileId:'BEFORE',originalHash:'b'.repeat(64),signedObjectRef:'AFTER',resourceVersionId:'V2',fileHash:'c'.repeat(64),signing}
 const second={...first,signatureOperationRef:'OP2',signatureRecordId:'SIGNATURE-2',signedObjectRef:'AFTER-2',
  resourceVersionId:'V3',fileHash:'d'.repeat(64)}
 const catalog=[{...first,id:'ORIGINAL'},{...second,id:'NEXT'}]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...producedFileScenarioViews()},
 }}})
 const view=ds.getView('ProducedFile','originalSignedRegistration')!
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 view.bindQueryExecutor({save:async()=>{throw Error('UNEXPECTED_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.signatureOperationRef===params.context?.['signatureOperationRef']
   &&item.signedObjectRef===params.context?.['signedObjectRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'signed',readScope:()=>'signed',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readOriginalSignedRegistration(host,{record:first,assertCurrent:()=>{}})
  opened.assertCurrent()
  const next=await readOriginalSignedRegistration(host,{record:second,assertCurrent:()=>{}})
  expect(view.queryContext).toMatchObject({projectId:'P',signatureOperationRef:'OP2',signedObjectRef:'AFTER-2'})
  expect(next).toMatchObject({state:'REGISTERED',producedFileId:'NEXT',resourceVersionId:'V3'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('reads the original registration, rejects a different hash and keeps an empty result unknown',async()=>{
 const record={projectId:'P',documentId:'D',revisionId:'R',requestKey:'Q',inputDigest:'a'.repeat(64),productionRequestRef:'RUN',
  outputRef:'DOCX',resourceVersionId:'NEW',fileHash:'b'.repeat(64),templateVersionRef:'T',ruleVersionRef:'RULE',formVersionRef:null}
 const row={...record,id:'ORIGINAL',resourceVersionId:'V1',lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}
 const rows=[row]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...producedFileScenarioViews()},
 }}})
 const view=ds.getView('ProducedFile','originalExportRegistration')!
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 view.bindQueryExecutor({save:async()=>{throw Error('UNEXPECTED_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows}}}),
 })})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const prepared={record,assertCurrent:()=>{}}
 const read=()=>readOriginalExportRegistration(host,prepared)
 try{
  const original=await read()
  expect(original).toMatchObject({state:'REGISTERED',producedFileId:'ORIGINAL',resourceVersionId:'V1'})
  const queryConfig=view.queryConfig
  view.queryConfig={...queryConfig,cacheType:'page'}
  expect(()=>original.assertCurrent()).toThrow('BID_EXPORT_REGISTRATION_STALE')
  await expect(read()).rejects.toThrow('BID_EXPORT_REGISTRATION_VIEW_REQUIRED')
  view.queryConfig=queryConfig
  const unused=async()=>{throw Error('UNEXPECTED_REVIEW_CALL')}
  const page=createContentReviewScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
   readSelection:unused,openFile:unused,readField:unused,readDecision:unused,readCompleted:unused,
   readExportRegistrationSelection:async()=>({selectionRef:'EXPORT',prepared}),
  })
  const signal=new AbortController().signal
  await expect(page.invoke('content.review.readExportRegistration',{selectionRef:'OTHER'},signal))
   .rejects.toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
  await expect(page.invoke('content.review.readExportRegistration',{selectionRef:'EXPORT'},signal))
   .resolves.toMatchObject({state:'REGISTERED',producedFileId:'ORIGINAL'})
  expect(signal.aborted).toBe(false)
  const reread=()=>page.invoke('content.review.readExportRegistration',{selectionRef:'EXPORT'},signal)
  row.fileHash='c'.repeat(64)
  await expect(reread()).rejects.toThrow('BID_EXPORT_REGISTRATION_HASH_CONFLICT')
  rows.pop()
  const missing=await reread()
  expect(missing).toMatchObject({state:'UNKNOWN'})
  view.filterExpression={field:'id',operator:'eq',value:'OTHER'}
  expect.soft(missing.assertCurrent).toThrow('BID_EXPORT_REGISTRATION_STALE')
  await expect.soft(reread()).rejects.toThrow('BID_EXPORT_REGISTRATION_VIEW_REQUIRED')
  view.filterExpression=undefined
  row.fileHash=record.fileHash
  rows.push(row)
  await expect(reread()).resolves.toMatchObject({state:'REGISTERED',resourceVersionId:'V1'})
  const selection={selectionRef:'EXPORT'}
  const pending=page.invoke('content.review.readExportRegistration',selection,signal)
  selection.selectionRef='NEXT'
  await expect.soft(pending).rejects.toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
  const registered=await reread()
  host.projectId='OTHER'
  expect.soft(registered.assertCurrent).toThrow('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
 }finally{ds.destroy()}
})

it('reads a second original export registration without keeping the previous request identity',async()=>{
 const first={projectId:'P',documentId:'D',revisionId:'R',requestKey:'Q',inputDigest:'a'.repeat(64),productionRequestRef:'RUN',
  outputRef:'DOCX',resourceVersionId:'NEW',fileHash:'b'.repeat(64),templateVersionRef:'T',ruleVersionRef:'RULE',formVersionRef:null}
 const second={...first,requestKey:'NEXT',fileHash:'c'.repeat(64),productionRequestRef:'RUN2'}
 const catalog=[{...first,id:'ORIGINAL',resourceVersionId:'V1'},{...second,id:'NEXT-FILE',resourceVersionId:'V2'}]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ProducedFile:{
  modelBinding:{modelId:'M',modelName:'ProducedFile'},columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...producedFileScenarioViews()},
 }}})
 const view=ds.getView('ProducedFile','originalExportRegistration')!
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ProducedFile'})
 view.bindQueryExecutor({save:async()=>{throw Error('UNEXPECTED_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey']&&item.outputRef===params.context?.['outputRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readOriginalExportRegistration(host,{record:first,assertCurrent:()=>{}})
  opened.assertCurrent()
  const next=await readOriginalExportRegistration(host,{record:second,assertCurrent:()=>{}})
  expect(view.queryContext).toMatchObject({projectId:'P',requestKey:'NEXT',outputRef:'DOCX'})
  expect(next).toMatchObject({state:'REGISTERED',producedFileId:'NEXT-FILE',resourceVersionId:'V2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
