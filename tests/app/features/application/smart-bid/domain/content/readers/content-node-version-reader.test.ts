import {webcrypto} from 'node:crypto'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {DataSet,parseDataViewKey} from '@spark-appworks/spark-data'
import {readContentNodeVersion} from '@/views/features/application/smart-bid/authoring/model/content-node-version-reader'
import {hashContentNode} from '@/views/features/application/smart-bid/domain/content-node-hash'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

beforeEach(()=>vi.stubGlobal('crypto',webcrypto));afterEach(()=>vi.unstubAllGlobals())
const node=()=>({nodeId:'N',parentId:'C',index:1,type:'paragraph',class:[],value:'投标承诺',data:{}})
async function fixture(options:{count?:number|null;duplicate?:boolean;hidden?:boolean;wrongPayload?:boolean;wrongHash?:boolean}={}){
 const hash=await hashContentNode(node()),q=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentNodeVersion'})
 const scope={logic:'and' as const,filters:['projectId','nodeId','nodeHash'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ContentNodeVersion:{modelBinding:{modelId:'MODEL',modelName:'ContentNodeVersion'},
  columns:[{name:'id',isPrimaryKey:true},{name:'projectId'},{name:'nodeId'},{name:'nodeHash'},{name:'payload',type:'object'}],
  views:{default:{},selectedVersion:{scopeFilter:scope,commitMode:'staged'}}}}})
 const view=ds.getView('ContentNodeVersion','selectedVersion')!,save=vi.fn(async()=>{throw Error('UNEXPECTED_WRITE')})
 const query=vi.fn(async()=>{
  const rows=[{id:'ROW',projectId:'P',nodeId:'N',nodeHash:hash,payload:options.wrongPayload?{...node(),nodeId:'OTHER'}:options.wrongHash?{...node(),value:'被改写'}:node()}]
  if(options.duplicate)rows.push({...rows[0]!,id:'OTHER_ROW'})
  return new DataSpaceQueryContext({identity:q.identity,scope:'q',readScope:()=> 'q',snapshot:q.applyResult({Result:{primaryKeyField:'id',data:{
   ...(options.count===null?{}:{Count:options.count??rows.length}),Items:rows.map(row=>({...row,lingma_sys_params:{r:[],e:[],h:options.hidden?['payload']:[],m:[],d:false}}))}}})})
 })
 view.bindQueryExecutor({executeQuery:query,save})
 let current=true
 const host={runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{if(!current)throw Error('HOST_STALE')}}
 return {host,view,query,save,selection:{nodeId:'N',nodeHash:hash},expire:()=>{current=false}}
}
it('uses the exact original view and recomputes the payload digest without writes',async()=>{
 const f=await fixture(),result=await readContentNodeVersion(f.host,f.selection)
 expect(result.dataViewKey).toBe('S@ContentNodeVersion@selectedVersion')
 expect(f.view.queryContext).toMatchObject({projectId:'P',...f.selection})
 expect(result.requiresSnapshotMembershipCheck).toBe(true)
 result.assertCurrent();expect(f.save).not.toHaveBeenCalled()
})
it.each([{count:2},{count:null},{duplicate:true}])('rejects incomplete, unreported or duplicate semantic results %j',async options=>{
 const f=await fixture(options)
 await expect(readContentNodeVersion(f.host,f.selection)).rejects.toThrow('CONTENT_NODE_VERSION_NOT_UNIQUE')
})
it('rejects unreadable payload and mismatching payload identity or recomputed hash',async()=>{
 for(const options of [{hidden:true},{wrongPayload:true},{wrongHash:true}]){const f=await fixture(options)
  await expect(readContentNodeVersion(f.host,f.selection)).rejects.toThrow()
  expect(f.save).not.toHaveBeenCalled()}
})
it('invalidates the returned proof on same-valued requery and host expiry',async()=>{
 const f=await fixture(),result=await readContentNodeVersion(f.host,f.selection)
 await f.view.refresh();expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
 f.expire();expect(()=>result.assertCurrent()).toThrow('HOST_STALE')
})
it('refuses weakened scope before any query',async()=>{
 const f=await fixture();f.view.configure({scopeFilter:{field:'projectId',operator:'eq',value:{Type:'GetInputParam',ParamName:'projectId'}}})
 await expect(readContentNodeVersion(f.host,f.selection)).rejects.toThrow('CONTENT_NODE_VERSION_SCOPE_REQUIRED')
 expect(f.query).not.toHaveBeenCalled()
})
it('rejects a leftover filter on the original node version view',async()=>{
 const f=await fixture()
 f.view.filterExpression={field:'nodeId',operator:'eq',value:'OTHER'}
 await expect(readContentNodeVersion(f.host,f.selection)).rejects.toThrow('CONTENT_NODE_VERSION_SCOPE_REQUIRED')
 expect(f.query).not.toHaveBeenCalled()
 expect(f.save).not.toHaveBeenCalled()
})
it('refuses empty identities and malformed digests before querying',async()=>{
 const f=await fixture()
 await expect(readContentNodeVersion({...f.host,projectId:''},f.selection)).rejects.toThrow('CONTENT_NODE_VERSION_IDENTITY_REQUIRED')
 await expect(readContentNodeVersion({...f.host,scenarioId:''},f.selection)).rejects.toThrow('CONTENT_NODE_VERSION_IDENTITY_REQUIRED')
 await expect(readContentNodeVersion(f.host,{...f.selection,nodeId:''})).rejects.toThrow('CONTENT_NODE_VERSION_IDENTITY_REQUIRED')
 await expect(readContentNodeVersion(f.host,{...f.selection,nodeHash:'digest'})).rejects.toThrow('CONTENT_NODE_VERSION_IDENTITY_REQUIRED')
 expect(f.query).not.toHaveBeenCalled()
})
it('rejects a payload altered while its original digest is being computed',async()=>{
 const f=await fixture(),digest=webcrypto.subtle.digest.bind(webcrypto.subtle)
 const spy=vi.spyOn(webcrypto.subtle,'digest').mockImplementation(async(algorithm,data)=>{
  const payload=f.view.rows[0]?.['payload']
  if(payload&&typeof payload==='object')Object.defineProperty(payload,'value',{value:'摘要期间被替换',enumerable:true})
  return digest(algorithm,data)
 })
 try{await expect(readContentNodeVersion(f.host,f.selection)).rejects.toThrow('DATA_VIEW_READ_ROW')}
 finally{spy.mockRestore()}
 expect(f.save).not.toHaveBeenCalled()
})
it('reads a second node on the same original view without keeping the previous node identity',async()=>{
 const first=node(),second={...node(),nodeId:'M',value:'第二段'}
 const firstHash=await hashContentNode(first),secondHash=await hashContentNode(second)
 const q=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentNodeVersion'})
 const scope={logic:'and' as const,filters:['projectId','nodeId','nodeHash'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ContentNodeVersion:{modelBinding:{modelId:'MODEL',modelName:'ContentNodeVersion'},
  columns:[{name:'id',isPrimaryKey:true},{name:'projectId'},{name:'nodeId'},{name:'nodeHash'},{name:'payload',type:'object'}],
  views:{default:{},selectedVersion:{scopeFilter:scope,commitMode:'staged'}}}}})
 const view=ds.getView('ContentNodeVersion','selectedVersion')!,save=vi.fn(async()=>{throw Error('UNEXPECTED_WRITE')})
 const query=vi.fn(async(_view,params:{context?:Record<string,unknown>})=>{
  const payload=params.context?.['nodeId']==='M'?second:first
  const nodeHash=params.context?.['nodeId']==='M'?secondHash:firstHash
  return new DataSpaceQueryContext({identity:q.identity,scope:'q',readScope:()=> 'q',snapshot:q.applyResult({Result:{primaryKeyField:'id',data:{
   Count:1,Items:[{id:String(params.context?.['nodeId']),projectId:'P',nodeId:payload.nodeId,nodeHash,payload,
    lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}})})
 })
 view.bindQueryExecutor({executeQuery:query,save})
 const host={runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readContentNodeVersion(host,{nodeId:'N',nodeHash:firstHash})
  opened.assertCurrent()
  const next=await readContentNodeVersion(host,{nodeId:'M',nodeHash:secondHash})
  expect(view.queryContext).toMatchObject({projectId:'P',nodeId:'M',nodeHash:secondHash})
  expect(view.rows[0]?.['nodeId']).toBe('M')
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
  expect(save).not.toHaveBeenCalled()
 }finally{ds.destroy()}
})
it('keeps the in-flight original node version and rejects a competing node read',async()=>{
 const first=node(),second={...node(),nodeId:'M',value:'第二段'}
 const firstHash=await hashContentNode(first),secondHash=await hashContentNode(second)
 const q=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentNodeVersion'})
 const scope={logic:'and' as const,filters:['projectId','nodeId','nodeHash'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ContentNodeVersion:{modelBinding:{modelId:'MODEL',modelName:'ContentNodeVersion'},
  columns:[{name:'id',isPrimaryKey:true},{name:'projectId'},{name:'nodeId'},{name:'nodeHash'},{name:'payload',type:'object'}],
  views:{default:{},selectedVersion:{scopeFilter:scope,commitMode:'staged'}}}}})
 const view=ds.getView('ContentNodeVersion','selectedVersion')!
 const query=vi.fn(async(_view,params:{context?:Record<string,unknown>})=>{
  const payload=params.context?.['nodeId']==='M'?second:first
  const nodeHash=params.context?.['nodeId']==='M'?secondHash:firstHash
  return new DataSpaceQueryContext({identity:q.identity,scope:'q',readScope:()=> 'q',snapshot:q.applyResult({Result:{primaryKeyField:'id',data:{
   Count:1,Items:[{id:String(params.context?.['nodeId']),projectId:'P',nodeId:payload.nodeId,nodeHash,payload,
    lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}})})
 })
 view.bindQueryExecutor({executeQuery:query,save:async()=>{throw Error('UNEXPECTED_WRITE')}})
 const host={runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},
  scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 query.mockImplementationOnce(async(_view,params)=>{
  await pending
  const payload=params.context?.['nodeId']==='M'?second:first
  const nodeHash=params.context?.['nodeId']==='M'?secondHash:firstHash
  return new DataSpaceQueryContext({identity:q.identity,scope:'q',readScope:()=> 'q',snapshot:q.applyResult({Result:{primaryKeyField:'id',data:{
   Count:1,Items:[{id:String(params.context?.['nodeId']),projectId:'P',nodeId:payload.nodeId,nodeHash,payload,
    lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}})})
 })
 try{
  const opened=readContentNodeVersion(host,{nodeId:'N',nodeHash:firstHash}).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentNodeVersion(host,{nodeId:'M',nodeHash:secondHash})).rejects.toThrow('CONTENT_NODE_VERSION_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',nodeId:'N',nodeHash:firstHash})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
  expect(view.rows[0]?.['nodeId']).toBe('N')
 }finally{release();ds.destroy()}
})
