import {expect,it} from 'vitest'
import {responseScenarioViews} from '@/views/features/application/smart-bid/response/model/response-scenario-views'
import {DataSet} from '@spark-appworks/spark-data'
import {readRegisteredResponseAssignment} from '@/views/features/application/smart-bid/response/model/response-assignment-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'
import {createBidResponseScriptHost} from '@/views/features/application/smart-bid/response/ui/entry/response-script-host'


it('reopens only the original assignment and preserves separate duties at the same destination',async()=>{
 const row={id:'A',projectId:'P',baselineId:'B',lineageId:'L',version:'V1',assignments:[
  {kind:'FORM_CELL',targetRef:'CELL',duty:'LEAD',assigneeRef:'OWNER',dueAt:10},
  {kind:'FORM_CELL',targetRef:'CELL',duty:'EVIDENCE',assigneeRef:'PROVER',dueAt:10},
 ]}
 const scenarioViews=responseScenarioViews({ApprovedPrice:'id',BidSecurity:'id',PriceSheet:'id',ResponseAssignment:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ResponseAssignment:{modelBinding:{modelName:'ResponseAssignment',modelId:'M'},
  columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.ResponseAssignment},
 }}})
 try{
  const view=ds.getView('ResponseAssignment','selectedResponseAssignment')
  if(!view)throw Error('TEST_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ResponseAssignment'})
  let baselineId='B'
  view.bindQueryExecutor({executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'assignment',readScope:()=> 'assignment',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,baselineId,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
  })})
  const host={scenarioId:'S',projectId:'P',baselineId:'B',assertCurrent:()=>{},
   runtime:{resolveView:(key:string)=>key==='S@ResponseAssignment@selectedResponseAssignment'?view:undefined}}
  const result=await readRegisteredResponseAssignment(host,'A')
  expect(result).toMatchObject({state:'READ',assignmentId:'A',lineageId:'L',version:'V1',assignments:row.assignments})
  baselineId='OTHER'
  await expect(readRegisteredResponseAssignment(host,'A')).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(()=>result.assertCurrent()).toThrow()
  baselineId='B'
  const runtime={...host.runtime,generation:1,isLoaded:true,destroyed:false}
  const page=createBidResponseScriptHost(runtime,{scenarioId:'S',scopeRef:'LOT',purposeRef:'BID',
   rateOnly:false,asOf:10,assertCurrent:host.assertCurrent},{
   assignmentBasis:host,readPriceEvidence:async()=>{throw Error('NO_PRICE')},readSecurityReceipts:async()=>[],
  })
  const signal=new AbortController().signal
  expect(()=>page.invoke('bid.response.readAssignment',{assignmentId:'A',baselineId:'OTHER'},signal))
   .toThrow('BID_RESPONSE_ASSIGNMENT_REQUEST')
  const input={assignmentId:'A'}
  const read=()=>page.invoke('bid.response.readAssignment',input,signal)
  const pending=read()
  input.assignmentId='OTHER'
  await expect.soft(pending).rejects.toThrow('BID_RESPONSE_ASSIGNMENT_STALE')
  input.assignmentId='A'
  const proof=await read()
  if(!proof||typeof proof!=='object'||!('assertCurrent' in proof)||typeof proof.assertCurrent!=='function')
   throw Error('TEST_ASSIGNMENT_PROOF_REQUIRED')
  const {assertCurrent}=proof
  host.baselineId='NEXT'
  expect.soft(()=>assertCurrent()).toThrow('BID_RESPONSE_ASSIGNMENT_STALE')
  expect(signal.aborted).toBe(false)
 }finally{ds.destroy()}
})
