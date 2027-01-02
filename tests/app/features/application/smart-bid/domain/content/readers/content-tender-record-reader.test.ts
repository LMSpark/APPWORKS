import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {readContentTenderRecord} from '@/views/features/application/smart-bid/authoring/model/content-tender-record-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

const ref={runId:'RUN',type:'FORMAT',ordinal:0,recordVersion:'002',recordHash:'a'.repeat(64)}
function fixture(override:Readonly<Record<string,unknown>>={}){
 const row={id:'R',projectId:'P',...ref,payload:{text:'原文'},sourceSpan:{page:1},parseQuality:'LOCATED',confirmStatus:'CONFIRMED',...override}
 const fields=['projectId',...Object.keys(ref)]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderRecord:{modelBinding:{modelId:'M',modelName:'TenderRecord'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id',...(name==='ordinal'?{type:'number' as const}:{})})),
  views:{default:{},selectedTenderRecord:{commitMode:'staged',scopeFilter:{logic:'and',filters:fields.map(field=>({
   field,operator:'eq',value:{Type:'GetInputParam',ParamName:field}
  }))}}}}}})
 const view=ds.getView('TenderRecord','selectedTenderRecord')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderRecord'})
 const query=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',
  snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}})}))
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 view.bindQueryExecutor({executeQuery:query,save})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@TenderRecord@selectedTenderRecord'?view:undefined},assertCurrent:()=>{}}
 return {ds,view,host,save}
}
it('reads the exact confirmed record and withdraws the binding after refresh',async()=>{
 const f=fixture()
 try{
  const result=await readContentTenderRecord(f.host,ref)
  expect(result.dataViewKey).toBe('S@TenderRecord@selectedTenderRecord')
  expect(f.view.queryContext).toMatchObject({projectId:'P',...ref})
  expect(f.view.rows[0]?.['payload']).toEqual({text:'原文'})
  result.assertCurrent()
  await f.view.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('rejects a leftover filter on the original tender record view',async()=>{
 const f=fixture()
 try{
  f.view.filterExpression={field:'confirmStatus',operator:'eq',value:'CONFIRMED'}
  await expect(readContentTenderRecord(f.host,ref)).rejects.toThrow('CONTENT_TENDER_RECORD_SCOPE_REQUIRED')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it.each([{confirmStatus:'REJECTED'},{recordVersion:'2'},{recordHash:'b'.repeat(64)},{parseQuality:'UNUSABLE'}])('rejects unavailable evidence %j',async override=>{
 const f=fixture(override)
 try{await expect(readContentTenderRecord(f.host,ref)).rejects.toThrow('CONTENT_TENDER_RECORD_UNAVAILABLE')}finally{f.ds.destroy()}
})
it.each(['LOCATED','TEXT_ONLY'])('rejects confirmed %s records without a source location',async parseQuality=>{
 const f=fixture({parseQuality,sourceSpan:null})
 try{await expect(readContentTenderRecord(f.host,ref)).rejects.toThrow('CONTENT_TENDER_RECORD_UNAVAILABLE')}finally{f.ds.destroy()}
})
it('reads a second original tender record without keeping the previous record identity',async()=>{
 const first={runId:'RUN',type:'FORMAT',ordinal:0,recordVersion:'002',recordHash:'a'.repeat(64)}
 const second={...first,ordinal:1,recordVersion:'003',recordHash:'b'.repeat(64)}
 const catalog=[{id:'R',projectId:'P',...first,payload:{text:'原文'},sourceSpan:{page:1},parseQuality:'LOCATED',confirmStatus:'CONFIRMED'},
  {id:'R2',projectId:'P',...second,payload:{text:'改文'},sourceSpan:{page:2},parseQuality:'LOCATED',confirmStatus:'CONFIRMED'}]
 const fields=['projectId',...Object.keys(first)]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderRecord:{modelBinding:{modelId:'M',modelName:'TenderRecord'},
  columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id',...(name==='ordinal'?{type:'number' as const}:{})})),
  views:{default:{},selectedTenderRecord:{commitMode:'staged',scopeFilter:{logic:'and',filters:fields.map(field=>({
   field,operator:'eq',value:{Type:'GetInputParam',ParamName:field}
  }))}}}}}})
 const view=ds.getView('TenderRecord','selectedTenderRecord')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderRecord'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.ordinal===params.context?.['ordinal']&&item.recordVersion===params.context?.['recordVersion'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@TenderRecord@selectedTenderRecord'?view:undefined},assertCurrent:()=>{}}
 try{
  const opened=await readContentTenderRecord(host,first)
  opened.assertCurrent()
  const next=await readContentTenderRecord(host,second)
  expect(view.queryContext).toMatchObject({projectId:'P',...second})
  expect(view.rows[0]?.['payload']).toEqual({text:'改文'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original tender record and rejects a competing record read',async()=>{
 const first={runId:'RUN',type:'FORMAT',ordinal:0,recordVersion:'002',recordHash:'a'.repeat(64)}
 const second={...first,ordinal:1,recordVersion:'003',recordHash:'b'.repeat(64)}
 const catalog=[{id:'R',projectId:'P',...first,payload:{text:'原文'},sourceSpan:{page:1},parseQuality:'LOCATED',confirmStatus:'CONFIRMED'},
  {id:'R2',projectId:'P',...second,payload:{text:'改文'},sourceSpan:{page:2},parseQuality:'LOCATED',confirmStatus:'CONFIRMED'}]
 const fields=['projectId',...Object.keys(first)]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderRecord:{modelBinding:{modelId:'M',modelName:'TenderRecord'},
  columns:Object.keys(catalog[0]!).map(name=>({name,isPrimaryKey:name==='id',...(name==='ordinal'?{type:'number' as const}:{})})),
  views:{default:{},selectedTenderRecord:{commitMode:'staged',scopeFilter:{logic:'and',filters:fields.map(field=>({
   field,operator:'eq',value:{Type:'GetInputParam',ParamName:field}
  }))}}}}}})
 const view=ds.getView('TenderRecord','selectedTenderRecord')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderRecord'})
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.ordinal===params.context?.['ordinal']&&item.recordVersion===params.context?.['recordVersion'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({executeQuery:query,save:async()=>{throw Error('NO_WRITE')}})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@TenderRecord@selectedTenderRecord'?view:undefined},assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=catalog.find(item=>item.ordinal===params.context?.['ordinal']&&item.recordVersion===params.context?.['recordVersion'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readContentTenderRecord(host,first).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentTenderRecord(host,second)).rejects.toThrow('CONTENT_TENDER_RECORD_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',...first})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
  expect(view.rows[0]?.['ordinal']).toBe(0)
 }finally{release();ds.destroy()}
})
