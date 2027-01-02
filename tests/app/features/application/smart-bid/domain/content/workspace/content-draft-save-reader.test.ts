import {expect,it,vi} from 'vitest'
import {DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import {readRegisteredOriginalContentDraftSave} from '@/views/features/application/smart-bid/authoring/model/content-draft-save-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('reads only the original authorized save result and keeps a missing result unknown',async()=>{
 const input={requestKey:'Q',requestDigest:'a'.repeat(64),contentDigest:'b'.repeat(64),expectedDraftVersion:'V1'}
 const row={...input,id:'R',projectId:'P',draftId:'D',authorId:'U',state:'SAVED',draftVersion:'V2',receiptRef:'RC'}
 const filters=['projectId','draftId','authorId','requestKey','requestDigest'].map(field=>({field,operator:'eq' as const,
  value:{Type:'GetInputParam',ParamName:field}}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SaveReceipt:{
  modelBinding:{modelId:'R',modelName:'SaveReceipt'},columns:Object.keys(row).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalDraftSave:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',filters}}},
 }}})
 const view=ds.getView('SaveReceipt','originalDraftSave')
 if(!view)throw Error('TEST_RECEIPT_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SaveReceipt'})
 let authorId='U',hidden:string[]=[],missing=false
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:missing?0:1,Items:missing?[]:[{...row,authorId,lingma_sys_params:{r:[],e:[],h:hidden,m:[],d:false}}]}}}),
 })})
 const receiptDataViewKey: DataViewKey='S@SaveReceipt@originalDraftSave'
 const host={runtime:{resolveView:(key:DataViewKey)=>key===receiptDataViewKey?view:undefined},scenarioId:'S',projectId:'P',
  draftId:'D',actorUserId:'U',receiptDataViewKey,assertCurrent:()=>{}}
 try{
  const pending=readRegisteredOriginalContentDraftSave(host,input)
  input.requestKey='NEXT'
  await expect.soft(pending).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_STALE')
  input.requestKey='Q'
  const saved=await readRegisteredOriginalContentDraftSave(host,input)
  input.expectedDraftVersion='V3'
  expect.soft(saved.assertCurrent).toThrow('CONTENT_DRAFT_SAVE_RECEIPT_STALE')
  input.expectedDraftVersion='V1'
  expect(saved).toMatchObject({state:'SAVED',draftVersion:'V2',receiptRef:'RC'})
  expect(view.queryContext).toMatchObject({projectId:'P',draftId:'D',authorId:'U',requestKey:'Q',requestDigest:input.requestDigest})
  host.actorUserId='OTHER'
  expect.soft(saved.assertCurrent).toThrow('CONTENT_DRAFT_SAVE_RECEIPT_STALE')
  host.actorUserId='U'
  view.filterExpression={field:'id',operator:'eq',value:'OTHER'}
  await expect.soft(readRegisteredOriginalContentDraftSave(host,input)).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_VIEW_REQUIRED')
  view.filterExpression=undefined
  hidden=['receiptRef']
  await expect(readRegisteredOriginalContentDraftSave(host,input)).rejects.toThrow('DATA_VIEW_READ_ROW')
  expect(()=>saved.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  hidden=[];authorId='OTHER'
  await expect(readRegisteredOriginalContentDraftSave(host,input)).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_SCOPE')
  missing=true
  await expect(readRegisteredOriginalContentDraftSave(host,input)).resolves.toMatchObject({state:'UNKNOWN'})
  const mismatchedReceiptDataViewKey: DataViewKey='S@OtherReceipt@originalDraftSave'
  const mismatched={...host,receiptDataViewKey:mismatchedReceiptDataViewKey,runtime:{resolveView:()=>view}}
  await expect(readRegisteredOriginalContentDraftSave(mismatched,input)).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_VIEW_REQUIRED')
  view.queryConfig={...view.queryConfig,cacheType:'page'}
  await expect(readRegisteredOriginalContentDraftSave(host,input)).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_VIEW_REQUIRED')
 }finally{ds.destroy()}
})

it('rejects a superseded same-key original draft save read',async()=>{
 const input={requestKey:'Q',requestDigest:'a'.repeat(64),contentDigest:'b'.repeat(64),expectedDraftVersion:'V1'}
 const row={...input,id:'R',projectId:'P',draftId:'D',authorId:'U',state:'SAVED',draftVersion:'V2',receiptRef:'RC'}
 const filters=['projectId','draftId','authorId','requestKey','requestDigest'].map(field=>({field,operator:'eq' as const,
  value:{Type:'GetInputParam',ParamName:field}}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SaveReceipt:{
  modelBinding:{modelId:'R',modelName:'SaveReceipt'},
  columns:Object.keys(row).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalDraftSave:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',filters}}},
 }}})
 const view=ds.getView('SaveReceipt','originalDraftSave')
 if(!view)throw Error('TEST_RECEIPT_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SaveReceipt'})
 let release=()=>{},started=()=>{},calls=0,writes=0
 const entered=new Promise<void>(resolve=>{started=resolve})
 const gate=new Promise<void>(resolve=>{release=resolve})
 view.bindQueryExecutor({save:async()=>{writes++;throw Error('NO_WRITE')},async executeQuery(){
  const current=++calls
  if(current===1){started();await gate}
  const items=current===1?[]:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]
  return new DataSpaceQueryContext({
   identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:items.length,Items:items}}}),
  })
 }})
 const receiptDataViewKey: DataViewKey='S@SaveReceipt@originalDraftSave'
 const host={runtime:{resolveView:(key:DataViewKey)=>key===receiptDataViewKey?view:undefined},scenarioId:'S',projectId:'P',
  draftId:'D',actorUserId:'U',receiptDataViewKey,assertCurrent:()=>{}}
 try{
  const original=readRegisteredOriginalContentDraftSave(host,input).then(value=>({state:value.state}),error=>({error}))
  await entered
  await view.refresh()
  release()
  const result=await original
  expect(result).toHaveProperty('error.message','CONTENT_DRAFT_SAVE_RECEIPT_STALE')
  expect(view.rows[0]).toMatchObject({receiptRef:'RC',state:'SAVED'})
  expect(calls).toBe(2)
  expect(writes).toBe(0)
 }finally{release();ds.destroy()}
})

it('keeps the in-flight original draft save and rejects a competing request read',async()=>{
 const first={requestKey:'Q',requestDigest:'a'.repeat(64),contentDigest:'b'.repeat(64),expectedDraftVersion:'V1',
  id:'R',projectId:'P',draftId:'D',authorId:'U',state:'SAVED',draftVersion:'V2',receiptRef:'RC'}
 const second={...first,requestKey:'NEXT',requestDigest:'c'.repeat(64),id:'R2',draftVersion:'V3',receiptRef:'RC2'}
 const catalog=[first,second]
 const filters=['projectId','draftId','authorId','requestKey','requestDigest'].map(field=>({field,operator:'eq' as const,
  value:{Type:'GetInputParam',ParamName:field}}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SaveReceipt:{
  modelBinding:{modelId:'R',modelName:'SaveReceipt'},
  columns:Object.keys(first).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalDraftSave:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',filters}}},
 }}})
 const view=ds.getView('SaveReceipt','originalDraftSave')
 if(!view)throw Error('TEST_RECEIPT_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SaveReceipt'})
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey']&&item.requestDigest===params.context?.['requestDigest'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const receiptDataViewKey:DataViewKey='S@SaveReceipt@originalDraftSave'
 const host={runtime:{resolveView:(key:DataViewKey)=>key===receiptDataViewKey?view:undefined},scenarioId:'S',projectId:'P',
  draftId:'D',actorUserId:'U',receiptDataViewKey,assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey']&&item.requestDigest===params.context?.['requestDigest'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readRegisteredOriginalContentDraftSave(host,{requestKey:'Q',requestDigest:first.requestDigest,
   contentDigest:first.contentDigest,expectedDraftVersion:'V1'}).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readRegisteredOriginalContentDraftSave(host,{requestKey:'NEXT',requestDigest:second.requestDigest,
   contentDigest:second.contentDigest,expectedDraftVersion:'V1'})).rejects.toThrow('CONTENT_DRAFT_SAVE_RECEIPT_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',draftId:'D',authorId:'U',requestKey:'Q',requestDigest:first.requestDigest})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_DRAFT_SAVE_PROOF_REQUIRED')
  expect(result).toMatchObject({state:'SAVED',draftVersion:'V2',receiptRef:'RC'})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})

it('reads a second original draft save without keeping the previous request identity',async()=>{
 const first={requestKey:'Q',requestDigest:'a'.repeat(64),contentDigest:'b'.repeat(64),expectedDraftVersion:'V1',
  id:'R',projectId:'P',draftId:'D',authorId:'U',state:'SAVED',draftVersion:'V2',receiptRef:'RC'}
 const second={...first,requestKey:'NEXT',requestDigest:'c'.repeat(64),id:'R2',draftVersion:'V3',receiptRef:'RC2'}
 const catalog=[first,second]
 const filters=['projectId','draftId','authorId','requestKey','requestDigest'].map(field=>({field,operator:'eq' as const,
  value:{Type:'GetInputParam',ParamName:field}}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{SaveReceipt:{
  modelBinding:{modelId:'R',modelName:'SaveReceipt'},columns:Object.keys(first).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},originalDraftSave:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',filters}}},
 }}})
 const view=ds.getView('SaveReceipt','originalDraftSave')
 if(!view)throw Error('TEST_RECEIPT_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'SaveReceipt'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.requestKey===params.context?.['requestKey']&&item.requestDigest===params.context?.['requestDigest'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const receiptDataViewKey:DataViewKey='S@SaveReceipt@originalDraftSave'
 const host={runtime:{resolveView:(key:DataViewKey)=>key===receiptDataViewKey?view:undefined},scenarioId:'S',projectId:'P',
  draftId:'D',actorUserId:'U',receiptDataViewKey,assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredOriginalContentDraftSave(host,{requestKey:'Q',requestDigest:first.requestDigest,
   contentDigest:first.contentDigest,expectedDraftVersion:'V1'})
  opened.assertCurrent()
  const next=await readRegisteredOriginalContentDraftSave(host,{requestKey:'NEXT',requestDigest:second.requestDigest,
   contentDigest:second.contentDigest,expectedDraftVersion:'V1'})
  expect(view.queryContext).toMatchObject({projectId:'P',draftId:'D',authorId:'U',requestKey:'NEXT',requestDigest:second.requestDigest})
  expect(next).toMatchObject({state:'SAVED',draftVersion:'V3',receiptRef:'RC2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
