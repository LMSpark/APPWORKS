import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {readEffectiveFactDependencies} from '@/views/features/application/smart-bid/authoring/model/hashes/effective-fact-reader'
import {createCandidateReadFixture} from '../../../../../../../support/fixtures/smart-bid/content-candidate-fixture'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

const scope={baselineId:'B',stageRef:{id:'ST',version:'1'},usedFactIds:['PRICE']}
it('batches only exact fixed keys and versions and loses its proof on baseline refresh',async()=>{
 const f=await createCandidateReadFixture('populated')
 try{
  const result=await readEffectiveFactDependencies(f.host,scope)
  expect(result.factDependencyHash).toMatch(/^[a-f0-9]{64}$/u)
  expect(result.displayHashes.map(item=>item.factId)).toEqual(['PRICE'])
  const query=f.query.mock.calls.find(([view])=>view.viewId==='effectiveFactVersions')
  expect(query?.[0].filterExpression).toMatchObject({logic:'or',filters:[{logic:'and',filters:[
   {field:'key',operator:'eq',value:'PRICE'},{field:'version',operator:'eq',value:2},
  ]}]})
  expect(f.query).toHaveBeenCalledTimes(2)
  result.assertCurrent()
  await f.ds.getView('Baseline','selectedBaseline')!.refresh()
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('skips the facts query when the supplied scope has no used facts',async()=>{
 const f=await createCandidateReadFixture()
 try{
  const result=await readEffectiveFactDependencies(f.host,{...scope,usedFactIds:[]})
  expect(result.displayHashes).toEqual([])
  expect(f.query).toHaveBeenCalledTimes(1)
 }finally{f.ds.destroy()}
})
it('rejects a changed fact list during baseline lookup and after hashing',async()=>{
 const f=await createCandidateReadFixture('populated')
 try{
  const usedFactIds=['PRICE']
  const pending=readEffectiveFactDependencies(f.host,{...scope,usedFactIds})
  usedFactIds.length=0
  await expect.soft(pending).rejects.toThrow('EFFECTIVE_FACT_SCOPE')
  usedFactIds.push('PRICE')
  const proof=await readEffectiveFactDependencies(f.host,{...scope,usedFactIds})
  usedFactIds[0]='OTHER'
  expect.soft(proof.assertCurrent).toThrow('EFFECTIVE_FACT_SCOPE')
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('reads the same original fact set again without keeping the previous query proof',async()=>{
 const f=await createCandidateReadFixture('populated')
 try{
  const opened=await readEffectiveFactDependencies(f.host,scope)
  opened.assertCurrent()
  const next=await readEffectiveFactDependencies(f.host,scope)
  expect(next.displayHashes.map(item=>item.factId)).toEqual(['PRICE'])
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
  expect(f.save).not.toHaveBeenCalled()
 }finally{f.ds.destroy()}
})
it('reads a second original fact set without keeping the previous fact filter',async()=>{
 const facts=[{id:'FV2',projectId:'P',key:'PRICE',version:2,kind:'PRICE',value:'0.00',unit:'元',sourceIds:[],
  claimId:null,scopeRef:null,decisionRefs:[],dependencyRefs:[],promiseTerms:null,sourceRecord:null,status:'ADOPTED'},
  {id:'FV3',projectId:'P',key:'TAX',version:1,kind:'TAX',value:'0.00',unit:'元',sourceIds:[],
  claimId:null,scopeRef:null,decisionRefs:[],dependencyRefs:[],promiseTerms:null,sourceRecord:null,status:'ADOPTED'}]
 const baseline={id:'B',projectId:'P',stageRef:{id:'ST',version:'1'},factVersions:[{factId:'PRICE',version:2},{factId:'TAX',version:1}]}
 const scopeFilter={logic:'and' as const,filters:[
  {field:'projectId',operator:'eq' as const,value:{Type:'GetInputParam',ParamName:'projectId'}},
  {field:'id',operator:'eq' as const,value:{Type:'GetInputParam',ParamName:'baselineId'}},
 ]}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{
  Baseline:{modelBinding:{modelId:'BM',modelName:'Baseline'},
   columns:[{name:'id',isPrimaryKey:true},{name:'projectId'},{name:'stageRef',type:'object'},{name:'factVersions',type:'object'}],
   views:{default:{},selectedBaseline:{commitMode:'staged',scopeFilter}}},
  FactVersion:{modelBinding:{modelId:'FM',modelName:'FactVersion'},
   columns:Object.keys(facts[0]!).map(name=>({name,isPrimaryKey:name==='id',type:name==='version'?'number':['value','sourceIds','scopeRef','decisionRefs','dependencyRefs','promiseTerms','sourceRecord'].includes(name)?'object':'string'})),
   views:{default:{},effectiveFactVersions:{commitMode:'staged',queryConfig:{allPages:true,pagination:'paged',autoQuery:false},
    scopeFilter:{field:'projectId',operator:'eq' as const,value:{Type:'GetInputParam',ParamName:'projectId'}}}}},
 }})
 const baselineView=ds.getView('Baseline','selectedBaseline')!,factView=ds.getView('FactVersion','effectiveFactVersions')!
 const baselines=new DataSpaceQueryTable({scenarioId:'S',metaName:'Baseline'}),table=new DataSpaceQueryTable({scenarioId:'S',metaName:'FactVersion'})
 baselineView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:baselines.identity,scope:'q',readScope:()=>'q',snapshot:baselines.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...baseline,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 factView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const requested=new Set<string>()
  const collect=(node:unknown)=>{
   if(node===null||typeof node!=='object')return
   if('filters' in node&&Array.isArray(node.filters)){for(const child of node.filters)collect(child);return}
   if('field' in node&&node.field==='key'&&'value' in node&&typeof node.value==='string')requested.add(node.value)
  }
  collect(params.filter)
  const rows=facts.filter(item=>requested.has(item.key))
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:rows.length,Items:rows.map(item=>({
    ...item,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }))}}})})
 }})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@Baseline@selectedBaseline'?baselineView
  :key==='S@FactVersion@effectiveFactVersions'?factView:undefined},assertCurrent:()=>{}}
 try{
  const first=await readEffectiveFactDependencies(host,{baselineId:'B',stageRef:{id:'ST',version:'1'},usedFactIds:['PRICE']})
  expect(first.displayHashes.map(item=>item.factId)).toEqual(['PRICE'])
  const second=await readEffectiveFactDependencies(host,{baselineId:'B',stageRef:{id:'ST',version:'1'},usedFactIds:['TAX']})
  expect(second.displayHashes.map(item=>item.factId)).toEqual(['TAX'])
  expect(JSON.stringify(factView.filterExpression)).toContain('"TAX"')
  expect(JSON.stringify(factView.filterExpression)).not.toContain('"PRICE"')
  expect(()=>first.assertCurrent()).toThrow()
  second.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original fact batch and rejects a competing fact read',async()=>{
 const f=await createCandidateReadFixture('populated')
 const execute=f.query.getMockImplementation()
 if(!execute)throw Error('TEST_EFFECTIVE_FACT_QUERY_REQUIRED')
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 f.query.mockImplementation(async view=>{
  if(view.viewId==='effectiveFactVersions')await pending
  return execute(view)
 })
 try{
  const opened=readEffectiveFactDependencies(f.host,scope).catch(error=>error)
  await vi.waitFor(()=>expect(f.query.mock.calls.some(([view])=>view.viewId==='effectiveFactVersions')).toBe(true))
  await expect(readEffectiveFactDependencies(f.host,scope)).rejects.toThrow('EFFECTIVE_FACT_VIEW_STALE')
  expect(f.ds.getView('FactVersion','effectiveFactVersions')!.queryContext['projectId']).toBe('P')
  release()
  const result=await opened
  if(result instanceof Error)throw result
  result.assertCurrent()
 }finally{release();f.ds.destroy()}
})
