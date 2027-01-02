import {expect,it,vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {contentSubmissionScenarioViews} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-scenario-views'
import {readRegisteredTenderOutcome} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-tender-outcome-reader'
import {createContentSubmissionScriptHost} from '@/views/features/application/smart-bid/authoring/ui/entry/content-submission-script-host'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it.each(['exact','subject','round'] as const)('keeps recommendations and whole-round decisions separate: %s',async mode=>{
 const scope={projectId:'P',lotId:'LOT',roundId:'R',stageId:'STAGE',subjectId:'ENT'}
 const time='2026-11-18T12:00:00+08:00'
 const row={...scope,id:'ROW',eventRef:'REC',kind:'RECOMMENDED',issuerRef:'ISSUER',documentVersionId:'DOC',
  eventAt:time,knownAt:time,supersedesRef:null}
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderOutcome:{
  modelBinding:{modelId:'M',modelName:'TenderOutcome'},
  columns:Object.keys(row).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},...pageViews.TenderOutcome},
 }}})
 const subject=ds.getView('TenderOutcome','officialSubjectEvents'),round=ds.getView('TenderOutcome','officialRoundEvents')
 if(!subject||!round)throw Error('TEST_OUTCOME_VIEWS_REQUIRED')
 let subjectId='ENT',paused=false,successor=false
 let release:()=>void=()=>{}
 const gate=new Promise<void>(resolve=>{release=resolve})
 const save=vi.fn(async()=>{throw Error('NO_WRITE')})
 for(const [view,isRound] of [[subject,false],[round,true]] as const){
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderOutcome'})
  const original=isRound?{...row,id:'ROUND',eventRef:'STOP',kind:'ROUND_TERMINATED',subjectId:null}:row
  view.bindQueryExecutor({save,executeQuery:async()=>{
   const selected=mode===(isRound?'round':'subject')
   const eventRef=selected&&successor?'SUCCESSOR':original.eventRef
   if(selected&&!paused){paused=true;await gate}
   return new DataSpaceQueryContext({
    identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
     data:{Count:1,Items:[{...original,eventRef,subjectId:isRound?null:subjectId,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
   })
  }})
 }
 const host={runtime:{resolveView:(key:string)=>key==='S@TenderOutcome@officialSubjectEvents'?subject:
  key==='S@TenderOutcome@officialRoundEvents'?round:undefined},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const page=createContentSubmissionScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host)
  const signal=new AbortController().signal
  if(mode!=='exact'){
   const result=page.invoke('content.submission.readOutcome',{...scope,knownAt:time},signal).then(value=>({value}),error=>({error}))
   await vi.waitFor(()=>expect(paused).toBe(true))
   successor=true
   const replaced=mode==='round'?round:subject
   await replaced.refresh()
   release()
   expect(await result).toEqual({error:expect.objectContaining({message:'TENDER_OUTCOME_READ_STALE'})})
   expect(replaced.rows[0]).toMatchObject({eventRef:'SUCCESSOR'})
   expect(save).not.toHaveBeenCalled()
   return
  }
  const hostResult=await page.invoke('content.submission.readOutcome',{...scope,knownAt:time},signal)
  expect(hostResult).toMatchObject({subjectState:'RECOMMENDED',roundState:'TERMINATED'})
  const result=await readRegisteredTenderOutcome(host,{...scope,knownAt:time})
  expect(result).toMatchObject({subjectState:'RECOMMENDED',roundState:'TERMINATED',evidence:[{eventRef:'REC'},{eventRef:'STOP'}]})
  expect(subject.queryContext).toMatchObject(scope)
  expect(round.queryContext).not.toHaveProperty('subjectId')
  subjectId='OTHER'
  await expect(readRegisteredTenderOutcome(host,{...scope,knownAt:time})).rejects.toThrow('TENDER_OUTCOME_READ_SCOPE')
  expect(()=>result.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
  expect(save).not.toHaveBeenCalled()
 }finally{release();ds.destroy()}
})

it('rejects an extra outcome filter that can hide a later correction',async()=>{
 const scope={projectId:'P',lotId:'LOT',roundId:'R',stageId:'STAGE',subjectId:'ENT'}
 const time='2026-11-18T12:00:00+08:00'
 const awarded={...scope,id:'AWARD',eventRef:'AWARD',kind:'AWARDED',issuerRef:'ISSUER',documentVersionId:'DOC',
  eventAt:time,knownAt:time,supersedesRef:null}
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderOutcome:{
  modelBinding:{modelId:'M',modelName:'TenderOutcome'},
  columns:Object.keys(awarded).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},...pageViews.TenderOutcome},
 }}})
 const subject=ds.getView('TenderOutcome','officialSubjectEvents'),round=ds.getView('TenderOutcome','officialRoundEvents')
 if(!subject||!round)throw Error('TEST_OUTCOME_VIEWS_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderOutcome'})
 const proof={r:[],e:[],h:[],m:[],d:false}
 subject.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:2,Items:[
    {...awarded,lingma_sys_params:proof},
    {...awarded,id:'LOSS',eventRef:'LOSS',kind:'NOT_AWARDED',supersedesRef:'AWARD',lingma_sys_params:proof},
   ]}}}),
 })})
 round.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:0,Items:[]}}}),
 })})
 const host={runtime:{resolveView:(key:string)=>key==='S@TenderOutcome@officialSubjectEvents'?subject:
  key==='S@TenderOutcome@officialRoundEvents'?round:undefined},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  subject.filterExpression={field:'kind',operator:'eq',value:'AWARDED'}
  await expect(readRegisteredTenderOutcome(host,{...scope,knownAt:time})).rejects.toThrow('TENDER_OUTCOME_VIEW_REQUIRED')
 }finally{ds.destroy()}
})

it('reads a second original tender outcome without keeping the previous subject identity',async()=>{
 const scope={projectId:'P',lotId:'LOT',roundId:'R',stageId:'STAGE',subjectId:'ENT'}
 const time='2026-11-18T12:00:00+08:00'
 const first={...scope,id:'ROW',eventRef:'REC',kind:'RECOMMENDED',issuerRef:'ISSUER',documentVersionId:'DOC',
  eventAt:time,knownAt:time,supersedesRef:null}
 const second={...first,id:'ROW2',subjectId:'ENT2',eventRef:'REC2',kind:'AWARDED'}
 const catalog=[first,second]
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderOutcome:{
  modelBinding:{modelId:'M',modelName:'TenderOutcome'},
  columns:Object.keys(first).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},...pageViews.TenderOutcome},
 }}})
 const subject=ds.getView('TenderOutcome','officialSubjectEvents'),round=ds.getView('TenderOutcome','officialRoundEvents')
 if(!subject||!round)throw Error('TEST_OUTCOME_VIEWS_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderOutcome'})
 subject.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.subjectId===params.context?.['subjectId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 round.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=>'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:0,Items:[]}}}),
 })})
 const host={runtime:{resolveView:(key:string)=>key==='S@TenderOutcome@officialSubjectEvents'?subject:
  key==='S@TenderOutcome@officialRoundEvents'?round:undefined},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readRegisteredTenderOutcome(host,{...scope,knownAt:time})
  opened.assertCurrent()
  const next=await readRegisteredTenderOutcome(host,{...scope,subjectId:'ENT2',knownAt:time})
  expect(subject.queryContext).toMatchObject({projectId:'P',lotId:'LOT',roundId:'R',stageId:'STAGE',subjectId:'ENT2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original tender outcome and rejects a competing subject read',async()=>{
 const scope={projectId:'P',lotId:'LOT',roundId:'R',stageId:'STAGE',subjectId:'ENT'}
 const time='2026-11-18T12:00:00+08:00'
 const row={...scope,id:'ROW',eventRef:'REC',kind:'RECOMMENDED',issuerRef:'ISSUER',documentVersionId:'DOC',
  eventAt:time,knownAt:time,supersedesRef:null}
 const pageViews=contentSubmissionScenarioViews({SubmissionAttempt:'id',ChannelReceipt:'id',SubmissionReconciliation:'id',TenderOutcome:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{TenderOutcome:{
  modelBinding:{modelId:'M',modelName:'TenderOutcome'},
  columns:Object.keys(row).map(name=>({name,type:'string',isPrimaryKey:name==='id'})),
  views:{default:{},...pageViews.TenderOutcome},
 }}})
 const subject=ds.getView('TenderOutcome','officialSubjectEvents'),round=ds.getView('TenderOutcome','officialRoundEvents')
 if(!subject||!round)throw Error('TEST_OUTCOME_VIEWS_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'TenderOutcome'})
 subject.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=>'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 let hang=false,release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 round.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>{
  if(hang)await pending
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',snapshot:table.applyResult({
   Result:{primaryKeyField:'id',data:{Count:0,Items:[]}}})})
 }})
 const host={runtime:{resolveView:(key:string)=>key==='S@TenderOutcome@officialSubjectEvents'?subject:
  key==='S@TenderOutcome@officialRoundEvents'?round:undefined},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened0=await readRegisteredTenderOutcome(host,{...scope,knownAt:time})
  opened0.assertCurrent()
  hang=true
  const opened=readRegisteredTenderOutcome(host,{...scope,knownAt:time}).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(round.requestState).toBe(2))
  await expect(readRegisteredTenderOutcome(host,{...scope,subjectId:'ENT2',knownAt:time}))
   .rejects.toThrow('TENDER_OUTCOME_READ_STALE')
  expect(subject.queryContext).toMatchObject({projectId:'P',lotId:'LOT',roundId:'R',stageId:'STAGE',subjectId:'ENT'})
  expect(round.queryContext).toMatchObject({projectId:'P',lotId:'LOT',roundId:'R',stageId:'STAGE'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_OUTCOME_PROOF_REQUIRED')
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
