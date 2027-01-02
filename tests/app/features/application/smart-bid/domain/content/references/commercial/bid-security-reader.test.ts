import {expect,it,vi} from 'vitest'
import {responseScenarioViews} from '@/views/features/application/smart-bid/response/model/response-scenario-views'
import {DataSet} from '@spark-appworks/spark-data'
import {readRegisteredBidSecurity} from '@/views/features/application/smart-bid/response/model/bid-security-reader'
import {createBidResponseScriptHost} from '@/views/features/application/smart-bid/response/ui/entry/response-script-host'
import script from '@/views/features/application/smart-bid/response/page10/script.js?raw'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('reads the specified security requirement before requesting finance receipts',async()=>{
 const row={id:'SEC',scopeRef:'LOT',requirementVersion:'R1',liablePartyRef:'BIDDER',clauseRef:'CLAUSE',
  terms:{kind:'REQUIRED',methodRef:'CASH',milestones:['RECEIVED'],deadline:10}}
 const scenarioViews=responseScenarioViews({ApprovedPrice:'id',BidSecurity:'id',PriceSheet:'id',ResponseAssignment:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{BidSecurity:{
  modelBinding:{modelName:'BidSecurity',modelId:'M'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.BidSecurity},
 }}})
 try{
  const view=ds.getView('BidSecurity','selectedSecurityRequirement')
  if(!view)throw Error('TEST_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'BidSecurity'})
  let hidden:string[]=[],liablePartyRef=row.liablePartyRef
  view.bindQueryExecutor({executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'security',readScope:()=> 'security',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,liablePartyRef,lingma_sys_params:{r:[],e:[],h:hidden,m:[],d:false}}]}}}),
  })})
  const host={scenarioId:'S',scopeRef:'LOT',runtime:{resolveView:(key:string)=>key==='S@BidSecurity@selectedSecurityRequirement'?view:undefined,
   generation:1,isLoaded:true,destroyed:false},
   assertCurrent:()=>{}}
  const target={requirementVersion:'R1',liablePartyRef:'BIDDER',asOf:10}
  type ReadReceipts=Parameters<typeof readRegisteredBidSecurity>[2]
  const readReceipts=vi.fn<ReadReceipts>(async(requirement)=>[{
   scopeRef:requirement.scopeRef,requirementVersion:requirement.requirementVersion,liablePartyRef:requirement.liablePartyRef,
   receiptRef:'BANK',kind:'RECEIVED',methodRef:'CASH',effectiveAt:9,knownAt:10,assertCurrent:()=>{},
  }])
  const result=await readRegisteredBidSecurity(host,target,readReceipts)
  expect(result).toMatchObject({state:'VERIFIED',clauseRef:'CLAUSE',proofRefs:['BANK']})
  expect(view.queryContext).toMatchObject({scopeRef:'LOT',requirementVersion:'R1',liablePartyRef:'BIDDER'})
  hidden=['terms']
  await expect(readRegisteredBidSecurity(host,target,readReceipts)).rejects.toThrow()
  expect(()=>result.assertCurrent()).toThrow()
  hidden=[]
  liablePartyRef='OTHER'
  await expect(readRegisteredBidSecurity(host,target,readReceipts)).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(readReceipts).toHaveBeenCalledTimes(1)
  liablePartyRef='BIDDER'
  const page=createBidResponseScriptHost(host.runtime,{...host,asOf:8,purposeRef:'BID',rateOnly:false},
   {readSecurityReceipts:readReceipts,readPriceEvidence:async()=>{throw Error('UNEXPECTED_PRICE_READ')}})
  const signal=new AbortController().signal
  expect(()=>page.invoke('bid.response.readSecurity',{...target},signal)).toThrow('BID_SECURITY_PAGE_REQUEST')
  for(const field of ['requirement','party','scope','time','reader']){
   const scope={...host,asOf:10,purposeRef:'BID',rateOnly:false}
   const sources={readSecurityReceipts:readReceipts,readPriceEvidence:async()=>{throw Error('NO_PRICE')}}
   const response=createBidResponseScriptHost(host.runtime,scope,sources)
   const input={requirementVersion:'R1',liablePartyRef:'BIDDER'}
   const proof=await response.invoke('bid.response.readSecurity',input,signal)
   expect(proof).toMatchObject({state:'VERIFIED'})
   if(field==='requirement')input.requirementVersion='R2'
   if(field==='party')input.liablePartyRef='OTHER'
   if(field==='scope')scope.scopeRef='OTHER'
   if(field==='time')scope.asOf=8
   if(field==='reader')sources.readSecurityReceipts=vi.fn<ReadReceipts>(async()=>[])
   expect.soft(proof.assertCurrent,field).toThrow('BID_SECURITY_PAGE_STALE')
  }
 }finally{ds.destroy()}
})

it('reads a second original security requirement without keeping the previous version identity',async()=>{
 const first={id:'SEC',scopeRef:'LOT',requirementVersion:'R1',liablePartyRef:'BIDDER',clauseRef:'CLAUSE',
  terms:{kind:'REQUIRED',methodRef:'CASH',milestones:['RECEIVED'],deadline:10}}
 const second={...first,id:'SEC2',requirementVersion:'R2',clauseRef:'CLAUSE2'}
 const catalog=[first,second]
 const scenarioViews=responseScenarioViews({ApprovedPrice:'id',BidSecurity:'id',PriceSheet:'id',ResponseAssignment:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{BidSecurity:{
  modelBinding:{modelName:'BidSecurity',modelId:'M'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.BidSecurity},
 }}})
 const view=ds.getView('BidSecurity','selectedSecurityRequirement')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'BidSecurity'})
 view.bindQueryExecutor({executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.requirementVersion===params.context?.['requirementVersion'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'security',readScope:()=>'security',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',scopeRef:'LOT',runtime:{resolveView:(key:string)=>key==='S@BidSecurity@selectedSecurityRequirement'?view:undefined},
  assertCurrent:()=>{}}
 const readReceipts:Parameters<typeof readRegisteredBidSecurity>[2]=async(requirement)=>[{
  scopeRef:requirement.scopeRef,requirementVersion:requirement.requirementVersion,liablePartyRef:requirement.liablePartyRef,
  receiptRef:'BANK',kind:'RECEIVED',methodRef:'CASH',effectiveAt:9,knownAt:10,assertCurrent:()=>{},
 }]
 try{
  const opened=await readRegisteredBidSecurity(host,{requirementVersion:'R1',liablePartyRef:'BIDDER',asOf:10},readReceipts)
  opened.assertCurrent()
  const next=await readRegisteredBidSecurity(host,{requirementVersion:'R2',liablePartyRef:'BIDDER',asOf:10},readReceipts)
  expect(view.queryContext).toMatchObject({scopeRef:'LOT',requirementVersion:'R2',liablePartyRef:'BIDDER'})
  expect(next).toMatchObject({state:'VERIFIED',clauseRef:'CLAUSE2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
