import {expect,it,vi} from 'vitest'
import {DataSet,parseDataViewKey} from '@spark-appworks/spark-data'
import {readContentRequirement,readEffectiveRequirementVersions} from '@/views/features/application/smart-bid/authoring/model/content-requirement-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

async function fixture(options:{count?:number|null;wrong?:string;hidden?:string}={}){
 const record={id:'REQ',projectId:'P',lineageId:'L',version:'002',kind:'FORMAT',text:'原件文字',score:null,
  sourceSpan:null,supportingSpans:[],sourceRecord:null,parseQuality:'TEXT_ONLY',checks:[],constraint:null,applicability:{},status:'ADOPTED'}
 const scope={logic:'and' as const,filters:['projectId','lineageId','version'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Requirement:{modelBinding:{modelId:'M',modelName:'Requirement'},
  columns:Object.keys(record).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedRequirement:{commitMode:'staged',scopeFilter:scope},
   effectiveRequirementVersions:{commitMode:'staged',scopeFilter:scope.filters[0]!,
    queryConfig:{autoQuery:false,allPages:true,pagination:'paged'}}}}}})
 const view=ds.getView('Requirement','selectedRequirement')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Requirement'})
 const save=vi.fn(async()=>{throw Error('UNEXPECTED_WRITE')})
 const query=vi.fn(async()=>new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{
  ...(options.count===null?{}:{Count:options.count??1}),Items:[{...record,...(options.wrong?{[options.wrong]:'OTHER'}:{}),lingma_sys_params:{r:[],e:[],h:options.hidden?[options.hidden]:[],m:[],d:false}}],
 }}})}))
 view.bindQueryExecutor({executeQuery:query,save})
 const effective=ds.getView('Requirement','effectiveRequirementVersions')!
 effective.bindQueryExecutor({executeQuery:query,save})
 let current=true
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},assertCurrent:()=>{if(!current)throw Error('HOST_STALE')}}
 return {ds,host,view,effective,save,query,expire:()=>{current=false}}
}

const requested={lineageId:'L',version:'002'}
it('batch reads only exact project versions and retains the original result proof',async()=>{
 const f=await fixture()
 try{
  const result=await readEffectiveRequirementVersions(f.host,[requested,requested])
  expect(f.query).toHaveBeenCalledTimes(1)
  expect(f.effective.filterExpression).toMatchObject({logic:'or',filters:[{logic:'and',filters:[
   {field:'lineageId',operator:'eq',value:'L'},{field:'version',operator:'eq',value:'002'},
  ]}]})
  expect(result.records).toEqual([{...requested,requirementContentHash:expect.stringMatching(/^[a-f0-9]{64}$/)}])
  await expect(readEffectiveRequirementVersions(f.host,[{lineageId:'L',version:'003'}])).rejects.toThrow('CONTENT_EFFECTIVE_REQUIREMENT_INCOMPLETE')
  expect(()=>result.assertCurrent()).toThrow()
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('reads the exact version string and preserves original text, without granting use',async()=>{
 const f=await fixture()
 try{
  const result=await readContentRequirement(f.host,requested)
  expect(result.dataViewKey).toBe('S@Requirement@selectedRequirement')
  expect(f.view.queryContext).toMatchObject({projectId:'P',...requested})
  expect(f.view.rows[0]?.['text']).toBe('原件文字')
  expect(result.requiresUseCheck).toBe(true)
  expect(result.requiresBaselineMembershipCheck).toBe(true)
  expect(result.requirementContentHash).toMatch(/^[a-f0-9]{64}$/)
  result.assertCurrent()
  await f.view.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('changes the content digest when original text changes at the same identity',async()=>{
 const f=await fixture(),changed=await fixture({wrong:'text'})
 try{
  const [first,second]=await Promise.all([readContentRequirement(f.host,requested),readContentRequirement(changed.host,requested)])
  expect(first.requirementContentHash).not.toBe(second.requirementContentHash)
 }finally{f.ds.destroy();changed.ds.destroy()}
})
it.each([{wrong:'version',error:'CONTENT_REQUIREMENT_UNAVAILABLE'},{count:2,error:'CONTENT_REQUIREMENT_NOT_UNIQUE'},{hidden:'sourceRecord',error:'DATA_VIEW_READ_ROW'}])('rejects the wrong, ambiguous or unreadable original %j',async options=>{
 const f=await fixture(options)
 try{await expect(readContentRequirement(f.host,requested)).rejects.toThrow(options.error);expect(f.save).not.toHaveBeenCalled()}finally{f.ds.destroy()}
})
it('rejects a leftover filter on the original requirement view',async()=>{
 const f=await fixture()
 try{
  f.view.filterExpression={field:'status',operator:'eq',value:'DRAFT'}
  await expect(readContentRequirement(f.host,requested)).rejects.toThrow('CONTENT_REQUIREMENT_SCOPE_REQUIRED')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('reads a second original requirement without keeping the previous version identity',async()=>{
 const first={id:'REQ',projectId:'P',lineageId:'L',version:'002',kind:'FORMAT',text:'原件文字',score:null,
  sourceSpan:null,supportingSpans:[],sourceRecord:null,parseQuality:'TEXT_ONLY',checks:[],constraint:null,applicability:{},status:'ADOPTED'}
 const second={...first,id:'REQ2',version:'003',text:'改后文字'}
 const catalog=[first,second]
 const scope={logic:'and' as const,filters:['projectId','lineageId','version'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Requirement:{modelBinding:{modelId:'M',modelName:'Requirement'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedRequirement:{commitMode:'staged',scopeFilter:scope},
   effectiveRequirementVersions:{commitMode:'staged',scopeFilter:scope.filters[0]!,
    queryConfig:{autoQuery:false,allPages:true,pagination:'paged'}}}}}})
 const view=ds.getView('Requirement','selectedRequirement')!,effective=ds.getView('Requirement','effectiveRequirementVersions')!
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Requirement'})
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 view.bindQueryExecutor({save,executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.lineageId===params.context?.['lineageId']&&item.version===params.context?.['version'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 effective.bindQueryExecutor({save,executeQuery:async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   if('filters' in node&&Array.isArray(node.filters)){for(const child of node.filters)collect(child);return}
   if('field' in node&&node.field==='version'&&'value' in node&&typeof node.value==='string')requested.add(node.value)
  }
  collect(params.filter)
  const rows=catalog.filter(item=>requested.has(item.version))
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 }})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>{const k=parseDataViewKey(key);return k?ds.getView(k.tableName,k.viewId):undefined}},assertCurrent:()=>{}}
 try{
  const opened=await readContentRequirement(host,{lineageId:'L',version:'002'})
  opened.assertCurrent()
  const next=await readContentRequirement(host,{lineageId:'L',version:'003'})
  expect(view.queryContext).toMatchObject({projectId:'P',lineageId:'L',version:'003'})
  expect(next.requirementContentHash).not.toBe(opened.requirementContentHash)
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
  const firstBatch=await readEffectiveRequirementVersions(host,[{lineageId:'L',version:'002'}])
  firstBatch.assertCurrent()
  const secondBatch=await readEffectiveRequirementVersions(host,[{lineageId:'L',version:'003'}])
  expect(secondBatch.records).toEqual([{lineageId:'L',version:'003',requirementContentHash:next.requirementContentHash}])
  expect(()=>firstBatch.assertCurrent()).toThrow()
  secondBatch.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original requirement and rejects a competing version read',async()=>{
 const first={id:'REQ',projectId:'P',lineageId:'L',version:'002',kind:'FORMAT',text:'原件文字',score:null,
  sourceSpan:null,supportingSpans:[],sourceRecord:null,parseQuality:'TEXT_ONLY',checks:[],constraint:null,applicability:{},status:'ADOPTED'}
 const second={...first,id:'REQ2',version:'003',text:'改后文字'}
 const catalog=[first,second]
 const scope={logic:'and' as const,filters:['projectId','lineageId','version'].map(field=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName:field}}))}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{Requirement:{modelBinding:{modelId:'M',modelName:'Requirement'},
  columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedRequirement:{commitMode:'staged',scopeFilter:scope},
   effectiveRequirementVersions:{commitMode:'staged',scopeFilter:scope.filters[0]!,
    queryConfig:{autoQuery:false,allPages:true,pagination:'paged'}}}}}})
 const view=ds.getView('Requirement','selectedRequirement'),table=new DataSpaceQueryTable({scenarioId:'S',metaName:'Requirement'})
 if(!view)throw Error('TEST_REQUIREMENT_VIEW_REQUIRED')
 const query=vi.fn(async(_view,params)=>{
  const row=catalog.find(item=>item.lineageId===params.context?.['lineageId']&&item.version===params.context?.['version'])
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
  const row=catalog.find(item=>item.lineageId===params.context?.['lineageId']&&item.version===params.context?.['version'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readContentRequirement(host,{lineageId:'L',version:'002'}).catch(error=>error)
  await vi.waitFor(()=>expect(query).toHaveBeenCalledOnce())
  await expect(readContentRequirement(host,{lineageId:'L',version:'003'})).rejects.toThrow('CONTENT_REQUIREMENT_STALE')
  expect(view.queryContext).toMatchObject({projectId:'P',lineageId:'L',version:'002'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
  expect(view.rows[0]?.['version']).toBe('002')
 }finally{release();ds.destroy()}
})
it('keeps the in-flight original requirement batch and rejects a competing batch read',async()=>{
 const f=await fixture()
 const execute=f.query.getMockImplementation()
 if(!execute)throw Error('TEST_REQUIREMENT_QUERY_REQUIRED')
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 f.query.mockImplementationOnce(async(...args)=>{await pending;return execute(...args)})
 try{
  const opened=readEffectiveRequirementVersions(f.host,[requested]).catch(error=>error)
  await vi.waitFor(()=>expect(f.query).toHaveBeenCalledOnce())
  await expect(readEffectiveRequirementVersions(f.host,[{lineageId:'L',version:'003'}]))
   .rejects.toThrow('CONTENT_EFFECTIVE_REQUIREMENT_STALE')
  expect(f.effective.queryContext['projectId']).toBe('P')
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
 }finally{release();f.ds.destroy()}
})
