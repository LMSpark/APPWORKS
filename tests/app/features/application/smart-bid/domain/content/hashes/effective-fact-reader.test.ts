import {expect,it,vi} from 'vitest'
import {readEffectiveFactDependencies} from '@/views/features/application/smart-bid/authoring/model/hashes/effective-fact-reader'
import {createCandidateReadFixture} from '../../../../../../../support/fixtures/smart-bid/content-candidate-fixture'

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
