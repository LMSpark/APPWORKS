import {expect,it,vi} from 'vitest'
import {authorityScenarioViews} from '@/views/features/application/smart-bid/authority/authority-scenario-views'
import {DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import {createBidResourceVersionHost} from '@/views/features/application/smart-bid/authority/resource-version-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('shows only the requested original metadata and suppresses unauthorized provenance',async()=>{
 const row={id:'VER-ID',resourceId:'RESOURCE',version:'V1',typeVersion:'LICENSE-V3',
  validFrom:null,validTo:'2026-12-31',sourceTerms:{issuer:'ISSUER'},rights:'EXTERNAL',files:[{id:'FILE-1'}],
  createdAt:'2026-11-18T10:00:00+08:00'}
 const scenarioViews=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'id',ResourceUseDecision:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ResourceVersion:{
  modelBinding:{modelName:'ResourceVersion',modelId:'M'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.ResourceVersion},
 }}})
 try{
  const view=ds.getView('ResourceVersion','originalVersion'),history=ds.getView('ResourceVersion','versionHistory')
  if(!view||!history)throw Error('TEST_RESOURCE_VERSION_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ResourceVersion'})
  let hidden:string[]=[],originalId=row.id,originalType=row.typeVersion
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'version',readScope:()=> 'version',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,id:originalId,typeVersion:originalType,lingma_sys_params:{r:[],e:[],h:hidden,m:[],d:false}}]}}}),
  })})
  const historyTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ResourceVersion'})
  let historyCount=2
  history.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:historyTable.identity,scope:'history',readScope:()=> 'history',snapshot:historyTable.applyResult({Result:{primaryKeyField:'id',
    data:{Count:historyCount,Items:[row,{...row,id:'OLD-ID',version:'V0'}].map(item=>({
     ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
    }))}}}),
  })})
  const runtime={resolveView:(key:string)=>key==='S@ResourceVersion@originalVersion'?view:
   key==='S@ResourceVersion@versionHistory'?history:undefined,generation:1,isLoaded:true,destroyed:false}
  const binding={scenarioId:'S',resourceId:'RESOURCE',assertCurrent:()=>{}}
  const page=createBidResourceVersionHost(runtime,binding)
  const signal=new AbortController().signal
  const historyResult=await page.invoke('bid.resources.readHistory',{},signal)
  expect(historyResult).toMatchObject({dataViewKey:'S@ResourceVersion@versionHistory' as DataViewKey,count:2})
  if(!('readVersion' in historyResult)||typeof historyResult.readVersion!=='function')
   throw Error('TEST_RESOURCE_HISTORY_REQUIRED')
  const historyRow=history.rows[0]
  if(!historyRow)throw Error('TEST_RESOURCE_HISTORY_ROW_REQUIRED')
  const loaded=await page.invoke('bid.resources.readHistory',{useLoadedResult:true},signal)
  expect(history.rows[0]).toBe(historyRow)
  if(!('readVersion' in loaded))throw Error('TEST_LOADED_HISTORY_REQUIRED')
  const historyKey=history.getPkKey(historyRow)
  if(typeof historyKey!=='string'&&typeof historyKey!=='number')throw Error('TEST_RESOURCE_HISTORY_KEY_REQUIRED')
  await expect(loaded.readVersion(historyKey,historyRow)).resolves.toMatchObject({
   state:'READ',versionId:'VER-ID',attachmentCount:1,
  })
  const readOriginal=vi.spyOn(view,'requestRefresh')
  for(const selection of [{...historyRow},view.rows[0]]){
   await expect(loaded.readVersion(historyKey,selection)).rejects.toThrow('BID_RESOURCE_VERSION_SCOPE')
  }
  expect(readOriginal).not.toHaveBeenCalled()
  originalType='LICENSE-V4'
  await expect(loaded.readVersion(historyKey,historyRow)).rejects.toThrow('BID_RESOURCE_VERSION_SCOPE')
  originalType=row.typeVersion
  binding.resourceId='OTHER'
  await expect(loaded.readVersion(historyKey,historyRow)).rejects.toThrow('BID_RESOURCE_VERSION_STALE')
  binding.resourceId='RESOURCE'
  expect(readOriginal).toHaveBeenCalledTimes(1)
  const pending=loaded.readVersion(historyKey,historyRow)
  expect(readOriginal).toHaveBeenCalledTimes(2)
  binding.scenarioId='OTHER'
  await expect(pending).rejects.toThrow('BID_RESOURCE_VERSION_STALE')
  binding.scenarioId='S'
  readOriginal.mockRestore()
  await expect(historyResult.readVersion(historyKey,{...historyRow,version:'OTHER'}))
   .rejects.toThrow('BID_RESOURCE_VERSION_SCOPE')
  originalId='DIFFERENT-ID'
  await expect(historyResult.readVersion(historyKey,historyRow))
   .rejects.toThrow('BID_RESOURCE_VERSION_SCOPE')
  originalId=row.id
  hidden=['files']
  const selection={version:'V1'}
  const concealed=await page.invoke('bid.resources.readVersion',selection,signal)
  selection.version='V2'
  expect.soft(concealed.assertCurrent).toThrow('BID_RESOURCE_VERSION_STALE')
  expect(concealed).toMatchObject({state:'READ',versionId:'VER-ID'})
  expect(concealed).not.toHaveProperty('files')
  hidden=['sourceTerms']
  await expect(page.invoke('bid.resources.readVersion',{version:'V1'},signal)).rejects.toThrow('DATA_VIEW_READ_ROW')
  historyCount=3
  await expect(page.invoke('bid.resources.readHistory',{},signal)).rejects.toThrow('BID_RESOURCE_HISTORY_INCOMPLETE')
  await expect(page.invoke('bid.resources.readHistory',{useLoadedResult:true},signal)).rejects.toThrow('BID_RESOURCE_HISTORY_INCOMPLETE')
 }finally{ds.destroy()}
})



it.each(['another-refresh','same-action','filtered','restricted','cached','loaded-filter'] as const)(
 'keeps Page05 history attached to its own query under %s', async mode=>{
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ResourceVersion'})
  const fields=['id','resourceId','version','typeVersion','createdAt']
  const views=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'id',ResourceUseDecision:'id'})
  const config=views.ResourceVersion.versionHistory
  if(mode==='restricted')config.scopeFilter={logic:'and',filters:[
   {field:'resourceId',operator:'eq',value:{Type:'GetInputParam',ParamName:'resourceId'}},
   {field:'version',operator:'eq',value:'V1'},
  ]}
  const dataSet=DataSet.fromJson({scenarioId:'S',tables:{ResourceVersion:{
   modelBinding:{modelName:'ResourceVersion',modelId:'M'},
   columns:fields.map(name=>({name,isPrimaryKey:name==='id'})),
   views:{default:{},...views.ResourceVersion},
  }}})
  const view=dataSet.getView('ResourceVersion','versionHistory')
  if(!view)throw Error('TEST_HISTORY_VIEW_REQUIRED')
  let release=()=>{}
  const firstGate=new Promise<void>(resolve=>{release=resolve})
  const execute=vi.fn(async()=>{
   const query=execute.mock.calls.length
   if(query===1)await firstGate
   const rows=query===1?[{id:'VER-A',version:'V1'}]:[{id:'VER-B',version:'V2'},{id:'VER-C',version:'V3'}]
   return new DataSpaceQueryContext({identity:table.identity,scope:'history',readScope:()=> 'history',
    snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(row=>({
     ...row,resourceId:'RESOURCE',typeVersion:'LICENSE',createdAt:'2026-11-27T08:00:00Z',
     lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
    }))}}}),
   })
  })
  const save=vi.fn(async()=>{throw Error('UNEXPECTED_HISTORY_WRITE')})
  view.bindQueryExecutor({executeQuery:execute,save})
  const runtime={resolveView:(key:string)=>key==='S@ResourceVersion@versionHistory'?view:undefined,generation:1,isLoaded:true,destroyed:false}
  const host=createBidResourceVersionHost(runtime,{scenarioId:'S',resourceId:'RESOURCE',assertCurrent:()=>{}})
  const signal=new AbortController().signal
  const read=()=>host.invoke('bid.resources.readHistory',{},signal)
  const settled=(result:ReturnType<typeof read>)=>result.then(value=>({value}),error=>({error}))
  if(mode==='filtered'||mode==='restricted'||mode==='cached'||mode==='loaded-filter'){
   release()
   try{
    if(mode==='loaded-filter')await expect(read()).resolves.toMatchObject({count:1})
    if(mode==='filtered'||mode==='loaded-filter')view.filterExpression={field:'version',operator:'eq',value:'V1'}
    if(mode==='cached')view.queryConfig={...view.queryConfig,cacheType:'page'}
    const result=mode==='loaded-filter'?host.invoke('bid.resources.readHistory',{useLoadedResult:true},signal):read()
    await expect(result).rejects.toThrow('BID_RESOURCE_VERSION_SCOPE')
    expect(execute).toHaveBeenCalledTimes(mode==='loaded-filter'?1:0)
    expect(save).not.toHaveBeenCalled()
   }finally{dataSet.destroy()}
   return
  }
  const original=settled(read())
  try{
   await vi.waitFor(()=>expect(execute).toHaveBeenCalledTimes(1))
   if(mode==='another-refresh'){
    await view.refresh()
    expect(view.rows.map(row=>row['id'])).toEqual(['VER-B','VER-C'])
    release()
    expect(await original).toMatchObject({error:expect.objectContaining({message:'BID_RESOURCE_VERSION_SCOPE'})})
    expect(view.rows.map(row=>row['id'])).toEqual(['VER-B','VER-C'])
   }else{
    expect(await settled(read())).toMatchObject({error:expect.objectContaining({message:'BID_RESOURCE_VERSION_SCOPE'})})
    expect(execute).toHaveBeenCalledTimes(1)
    release()
    expect(await original).toMatchObject({value:{count:1}})
    await expect(read()).resolves.toMatchObject({count:2})
    expect(execute).toHaveBeenCalledTimes(2)
   }
   expect(save).not.toHaveBeenCalled()
  }finally{release();await original;dataSet.destroy()}
 })

it.each(['duplicate-id','duplicate-version','distinct'])('页05 独立表主键下核对版本编号和业务身份 %s',async mode=>{
 const views=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'rowid',ResourceUseDecision:'id'})
 const columns=['rowid','id','resourceId','version','typeVersion','createdAt'].map(name=>({name,isPrimaryKey:name==='rowid'}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ResourceVersion:{
  modelBinding:{modelName:'ResourceVersion',modelId:'M'},columns,views:{default:{},...views.ResourceVersion},
 }}})
 try{
  const view=ds.getView('ResourceVersion','versionHistory')!
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ResourceVersion'})
  const row={rowid:'K1',id:'FIRST',resourceId:'RESOURCE',version:'V1',typeVersion:'LICENSE',createdAt:'2026-11-27T08:00:00Z',
   lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}
  const rows=[row,{...row,rowid:'K2',id:mode==='duplicate-id'?row.id:'SECOND',version:mode==='duplicate-version'?row.version:'V2'}]
  const executeQuery=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'history',readScope:()=> 'history',
   snapshot:table.applyResult({Result:{primaryKeyField:'rowid',data:{Count:2,Items:rows}}})}))
  const save=vi.fn(async()=>{throw Error('UNEXPECTED_HISTORY_WRITE')})
  view.bindQueryExecutor({executeQuery,save})
  const runtime={resolveView:(key:string)=>key==='S@ResourceVersion@versionHistory'?view:undefined,generation:1,isLoaded:true,destroyed:false}
  const host=createBidResourceVersionHost(runtime,{scenarioId:'S',resourceId:'RESOURCE',assertCurrent:()=>{}})
  for(const input of [{},{useLoadedResult:true}]){
   const result=host.invoke('bid.resources.readHistory',input,new AbortController().signal)
   if(mode==='distinct')await expect(result).resolves.toMatchObject({count:2})
   else await expect(result).rejects.toThrow('BID_RESOURCE_VERSION_SCOPE')
  }
  expect(executeQuery).toHaveBeenCalledOnce()
  expect(save).not.toHaveBeenCalled()
 }finally{ds.destroy()}
})

it('页05 历史目录在表主键不可读时拒绝按隐藏键打开原版',async()=>{
 const views=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'rowid',ResourceUseDecision:'id'})
 const columns=['rowid','id','resourceId','version','typeVersion','createdAt'].map(name=>({name,isPrimaryKey:name==='rowid'}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ResourceVersion:{
  modelBinding:{modelName:'ResourceVersion',modelId:'M'},columns,views:{default:{},...views.ResourceVersion},
 }}})
 try{
  const view=ds.getView('ResourceVersion','versionHistory')!
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ResourceVersion'})
  const row={rowid:'K1',id:'FIRST',resourceId:'RESOURCE',version:'V1',typeVersion:'LICENSE',createdAt:'2026-11-27T08:00:00Z',
   lingma_sys_params:{r:[],e:[],h:['rowid'],m:[],d:false}}
  view.bindQueryExecutor({save:async()=>{throw Error('UNEXPECTED_HISTORY_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'history',readScope:()=> 'history',
   snapshot:table.applyResult({Result:{primaryKeyField:'rowid',data:{Count:1,Items:[row]}}}),
  })})
  const runtime={resolveView:(key:string)=>key==='S@ResourceVersion@versionHistory'?view:undefined,generation:1,isLoaded:true,destroyed:false}
  const host=createBidResourceVersionHost(runtime,{scenarioId:'S',resourceId:'RESOURCE',assertCurrent:()=>{}})
  await expect(host.invoke('bid.resources.readHistory',{},new AbortController().signal)).rejects.toThrow('DATA_VIEW_READ_ROW')
 }finally{ds.destroy()}
})

it('reads a second original resource version without keeping the previous version identity',async()=>{
 const first={id:'VER-ID',resourceId:'RESOURCE',version:'V1',typeVersion:'LICENSE-V3',
  validFrom:null,validTo:'2026-12-31',sourceTerms:{issuer:'ISSUER'},rights:'EXTERNAL',files:[{id:'FILE-1'}],
  createdAt:'2026-11-18T10:00:00+08:00'}
 const second={...first,id:'VER-ID2',version:'V2',typeVersion:'LICENSE-V4'}
 const catalog=[first,second]
 const scenarioViews=authorityScenarioViews({AuthorityGrant:'id',ResourceVersion:'id',ResourceUseDecision:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ResourceVersion:{
  modelBinding:{modelName:'ResourceVersion',modelId:'M'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.ResourceVersion},
 }}})
 try{
  const view=ds.getView('ResourceVersion','originalVersion')
  if(!view)throw Error('TEST_RESOURCE_VERSION_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ResourceVersion'})
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
   const row=catalog.find(item=>item.version===params.context?.['version'])
   return new DataSpaceQueryContext({
    identity:table.identity,scope:'version',readScope:()=>'version',snapshot:table.applyResult({Result:{primaryKeyField:'id',
     data:{Count:row?1:0,Items:row?[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]:[]}}}),
   })
  }})
  const runtime={resolveView:(key:string)=>key==='S@ResourceVersion@originalVersion'?view:undefined,generation:1,isLoaded:true,destroyed:false}
  const page=createBidResourceVersionHost(runtime,{scenarioId:'S',resourceId:'RESOURCE',assertCurrent:()=>{}})
  const signal=new AbortController().signal
  const opened=await page.invoke('bid.resources.readVersion',{version:'V1'},signal)
  if(!opened||typeof opened!=='object'||!('assertCurrent' in opened)||typeof opened.assertCurrent!=='function')
   throw Error('TEST_RESOURCE_VERSION_PROOF_REQUIRED')
  opened.assertCurrent()
  const next=await page.invoke('bid.resources.readVersion',{version:'V2'},signal)
  expect(view.queryContext).toMatchObject({resourceId:'RESOURCE',version:'V2'})
  expect(next).toMatchObject({state:'READ',versionId:'VER-ID2',typeVersion:'LICENSE-V4'})
  expect(()=>opened.assertCurrent()).toThrow()
  if(!next||typeof next!=='object'||!('assertCurrent' in next)||typeof next.assertCurrent!=='function')
   throw Error('TEST_RESOURCE_VERSION_PROOF_REQUIRED')
  next.assertCurrent()
 }finally{ds.destroy()}
})
