import {expect,it,vi} from 'vitest'
import {DataSet,parseDataViewKey} from '@spark-appworks/spark-data'
import {readContentFactVersion,verifyRegisteredCommitmentFact} from '@/views/features/application/smart-bid/authoring/model/content-fact-version-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

async function fixture(options:{value?:unknown;status?:string;count?:number|null;wrong?:string;hidden?:string;record?:Record<string,unknown>}={}){
 const record={id:'FV_ORIGINAL',projectId:'P',key:'PRICE',version:2,kind:'PRICE',value:Object.hasOwn(options,'value')?options.value:'0.00',
  unit:'元',sourceIds:[{id:'SOURCE',version:'original'}],claimId:'CLAIM_ORIGINAL',scopeRef:{projectId:'P',stage:'BID'},
  decisionRefs:[{id:'APPROVAL',version:'A1'}],dependencyRefs:[],promiseTerms:null,sourceRecord:null,status:options.status??'ADOPTED',...options.record}
 const scope={logic:'and' as const,filters:['projectId','key','version'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{FactVersion:{modelBinding:{modelId:'M',modelName:'FactVersion'},
  columns:Object.keys(record).map(name=>({name,isPrimaryKey:name==='id',...(name==='version'?{type:'number' as const}:{})})),
  views:{default:{},selectedFactVersion:{commitMode:'staged',scopeFilter:scope}}}}})
 const view=ds.getView('FactVersion','selectedFactVersion')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'FactVersion'})
 const save=vi.fn(async()=>{throw Error('UNEXPECTED_WRITE')})
 const query=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{
  ...(options.count===null?{}:{Count:options.count??1}),Items:[{...record,...(options.wrong?{[options.wrong]:'OTHER'}:{}),lingma_sys_params:{r:[],e:[],h:options.hidden?[options.hidden]:[],m:[],d:false}}],
 }}})}))
 view.bindQueryExecutor({executeQuery:query,save})
 let current=true
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},assertCurrent:()=>{if(!current)throw Error('HOST_STALE')}}
 return {ds,host,view,save,query,expire:()=>{current=false}}
}

it('independently verifies every prepared field against the version and identity in the receipt',async()=>{
 const expected={projectId:'P',scopeRef:'LOT',key:'PRICE',kind:'PRICE' as const,value:'0.00',unit:'元',
  claimId:'CLAIM',sourceIds:['SOURCE'],decisionRefs:['APPROVAL'],dependencyRefs:['A1']}
 const f=await fixture({record:expected})
 try{
  const target={expected,receipt:{key:'PRICE',id:'FV_ORIGINAL',version:2},assertReceiptCurrent:()=>{}}
  const result=await verifyRegisteredCommitmentFact(f.host,target)
  expect(result).toMatchObject({registrationVerified:true,requiresUseCheck:true})
  await expect(verifyRegisteredCommitmentFact(f.host,{...target,expected:{...expected,decisionRefs:['OTHER']}}))
   .rejects.toThrow('BID_FACT_REGISTERED_MISMATCH')
  expect(()=>result.assertCurrent()).toThrow()
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})

it.each(['0.00',0,false,null,''])('preserves the exact original value %j without granting baseline membership or current use',async value=>{
 const f=await fixture({value})
 try{
  const binding=await readContentFactVersion(f.host,{factId:'PRICE',version:2})
  expect(binding.dataViewKey).toBe('S@FactVersion@selectedFactVersion')
  expect(f.view.queryContext).toMatchObject({projectId:'P',key:'PRICE',version:2})
  expect(f.view.rows[0]?.['value']).toBe(value)
  expect(f.view.rows[0]?.['decisionRefs']).toEqual([{id:'APPROVAL',version:'A1'}])
  expect(binding.requiresBaselineMembershipCheck).toBe(true)
  expect(binding.requiresUseCheck).toBe(true)
  binding.assertCurrent();expect(f.save).not.toHaveBeenCalled();expect(f.view.hasEditingChanges()).toBe(false)
 }finally{f.ds.destroy()}
})
it.each(['CANDIDATE','REJECTED'])('reads original status %s without converting it into use permission',async status=>{
 const f=await fixture({status})
 try{const binding=await readContentFactVersion(f.host,{factId:'PRICE',version:2});expect(binding.requiresUseCheck).toBe(true);expect(f.view.rows[0]?.['status']).toBe(status)}finally{f.ds.destroy()}
})
it.each([{count:2},{count:null},{wrong:'projectId'},{wrong:'key'},{wrong:'version'},{hidden:'decisionRefs'},{hidden:'value'}])('rejects ambiguous, wrong or unreadable records %j',async options=>{
 const f=await fixture(options)
 try{await expect(readContentFactVersion(f.host,{factId:'PRICE',version:2})).rejects.toThrow();expect(f.save).not.toHaveBeenCalled()}finally{f.ds.destroy()}
})
it('invalidates the binding on a same-valued refresh and on host replacement',async()=>{
 const f=await fixture()
 try{const binding=await readContentFactVersion(f.host,{factId:'PRICE',version:2});await f.view.refresh();expect(()=>binding.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT');f.expire();expect(()=>binding.assertCurrent()).toThrow('HOST_STALE')}finally{f.ds.destroy()}
})
it('rejects a weakened formal scope and invalid version before dispatch',async()=>{
 const f=await fixture()
 try{
  await expect(readContentFactVersion(f.host,{factId:'PRICE',version:NaN})).rejects.toThrow('CONTENT_FACT_VERSION_IDENTITY_REQUIRED')
  f.view.configure({scopeFilter:{field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}}})
  await expect(readContentFactVersion(f.host,{factId:'PRICE',version:2})).rejects.toThrow('CONTENT_FACT_VERSION_SCOPE_REQUIRED')
  expect(f.query).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('rejects source-decision replacement after the original fact was read',async()=>{
 const f=await fixture()
 try{
  const binding=await readContentFactVersion(f.host,{factId:'PRICE',version:2})
  const row=f.view.rows[0]!
  Object.defineProperty(row,'decisionRefs',{value:[{id:'OTHER_APPROVAL',version:'A2'}],enumerable:true})
  expect(()=>binding.assertCurrent()).toThrow('DATA_VIEW_READ_ROW')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('does not publish a binding when the host expires during its formal query',async()=>{
 const f=await fixture(),execute=f.query.getMockImplementation()!
 try{
  f.query.mockImplementationOnce(async()=>{const result=await execute();f.expire();return result})
  await expect(readContentFactVersion(f.host,{factId:'PRICE',version:2})).rejects.toThrow('HOST_STALE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('rejects a leftover filter on the original fact version view',async()=>{
 const f=await fixture()
 try{
  f.view.filterExpression={field:'status',operator:'eq',value:'DRAFT'}
  await expect(readContentFactVersion(f.host,{factId:'PRICE',version:2})).rejects.toThrow('CONTENT_FACT_VERSION_SCOPE_REQUIRED')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('reads a second original fact version without keeping the previous version identity',async()=>{
 const first={id:'FV_ORIGINAL',projectId:'P',key:'PRICE',version:2,kind:'PRICE',value:'0.00',
  unit:'元',sourceIds:[{id:'SOURCE',version:'original'}],claimId:'CLAIM_ORIGINAL',scopeRef:{projectId:'P',stage:'BID'},
  decisionRefs:[{id:'APPROVAL',version:'A1'}],dependencyRefs:[],promiseTerms:null,sourceRecord:null,status:'ADOPTED'}
 const second={...first,id:'FV_NEXT',version:3,value:'1.00'}
 const catalog=[first,second]
 const scope={logic:'and' as const,filters:['projectId','key','version'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{FactVersion:{modelBinding:{modelId:'M',modelName:'FactVersion'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id',...(name==='version'?{type:'number' as const}:{})})),
  views:{default:{},selectedFactVersion:{commitMode:'staged',scopeFilter:scope}}}}})
 const view=ds.getView('FactVersion','selectedFactVersion')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'FactVersion'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.key===params.context?.['key']&&item.version===params.context?.['version'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},assertCurrent:()=>{}}
 try{
  const opened=await readContentFactVersion(host,{factId:'PRICE',version:2})
  opened.assertCurrent()
  const next=await readContentFactVersion(host,{factId:'PRICE',version:3})
  expect(view.queryContext).toMatchObject({projectId:'P',key:'PRICE',version:3})
  expect(view.rows[0]?.['value']).toBe('1.00')
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original fact version and rejects a competing version read',async()=>{
 const first={id:'FV_ORIGINAL',projectId:'P',key:'PRICE',version:2,kind:'PRICE',value:'0.00',
  unit:'元',sourceIds:[{id:'SOURCE',version:'original'}],claimId:'CLAIM_ORIGINAL',scopeRef:{projectId:'P',stage:'BID'},
  decisionRefs:[{id:'APPROVAL',version:'A1'}],dependencyRefs:[],promiseTerms:null,sourceRecord:null,status:'ADOPTED'}
 const second={...first,id:'FV_NEXT',version:3,value:'1.00'}
 const catalog=[first,second]
 const scope={logic:'and' as const,filters:['projectId','key','version'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{FactVersion:{modelBinding:{modelId:'M',modelName:'FactVersion'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id',...(name==='version'?{type:'number' as const}:{})})),
  views:{default:{},selectedFactVersion:{commitMode:'staged',scopeFilter:scope}}}}})
 const view=ds.getView('FactVersion','selectedFactVersion')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'FactVersion'})
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.key===params.context?.['key']&&item.version===params.context?.['version'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:query})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=catalog.find(item=>item.key===params.context?.['key']&&item.version===params.context?.['version'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readContentFactVersion(host,{factId:'PRICE',version:2}).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentFactVersion(host,{factId:'PRICE',version:3})).rejects.toThrow('CONTENT_FACT_VERSION_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',key:'PRICE',version:2})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
  expect(view.rows[0]?.['version']).toBe(2)
 }finally{release();ds.destroy()}
})
