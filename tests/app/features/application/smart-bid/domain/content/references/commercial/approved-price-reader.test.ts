import {expect,it,vi} from 'vitest'
import {createBidResponseScriptHost} from '@/views/features/application/smart-bid/response/ui/entry/response-script-host'
import {responseScenarioViews} from '@/views/features/application/smart-bid/response/model/response-scenario-views'
import {DataSet} from '@spark-appworks/spark-data'
import {readRegisteredApprovedPrice} from '@/views/features/application/smart-bid/response/model/approved-price-reader'
import {createApprovedPriceScriptHost} from '@/views/features/application/smart-bid/response/ui/entry/approved-price-script-host'
import script from '@/views/features/application/smart-bid/response/page10/script.js?raw'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('reads only the scoped original approval and rejects mismatched or concealed rows',async()=>{
 const row={id:'ID',scopeRef:'LOT',approvalRef:'A',version:'V1',approverRef:'OWNER',value:'0.00',unit:'%',
  detailRef:null,pricingVersion:null,rateOnly:true}
 const sheet={id:'PRICE-ID',scopeRef:'LOT',detailRef:'DETAIL',pricingVersion:'SHEET-V1',currency:'CNY',precision:2,rounding:'HALF_UP',
  lines:[{lineRef:'LINE',quantity:'2',unitPrice:'0.50',reportedAmount:'1.00',unit:'项',sourceRef:'SOURCE'}]}
 const scenarioViews=responseScenarioViews({ApprovedPrice:'id',BidSecurity:'id',PriceSheet:'id',ResponseAssignment:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ApprovedPrice:{
  modelBinding:{modelName:'ApprovedPrice',modelId:'M'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.ApprovedPrice},
 },PriceSheet:{modelBinding:{modelName:'PriceSheet',modelId:'P'},
  columns:Object.keys(sheet).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},...scenarioViews.PriceSheet},
 }}})
 try{
  const view=ds.getView('ApprovedPrice','selectedApprovedPrice')
  const sheetView=ds.getView('PriceSheet','selectedPriceSheet')
  if(!view||!sheetView)throw Error('TEST_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ApprovedPrice'})
  let hidden:string[]=[],version=row.version
  const withSheet=false,sheetHidden:string[]=[]
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'original',readScope:()=> 'original',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,version,...(withSheet?{detailRef:sheet.detailRef,pricingVersion:sheet.pricingVersion,value:'1.00',unit:'CNY',rateOnly:false}:{}),
     lingma_sys_params:{r:[],e:[],h:hidden,m:[],d:false}}]}}}),
  })})
  const sheetTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'PriceSheet'})
  sheetView.bindQueryExecutor({executeQuery:async()=>new DataSpaceQueryContext({
   identity:sheetTable.identity,scope:'sheet',readScope:()=> 'sheet',snapshot:sheetTable.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...sheet,lingma_sys_params:{r:[],e:[],h:sheetHidden,m:[],d:false}}]}}}),
  })})
  const host={scenarioId:'S',scopeRef:'LOT',runtime:{resolveView:(key:string)=>key==='S@ApprovedPrice@selectedApprovedPrice'?view:
   key==='S@PriceSheet@selectedPriceSheet'?sheetView:undefined,
   generation:1,isLoaded:true,destroyed:false},
   assertCurrent:()=>{}}
  type EvidenceReader=Parameters<typeof readRegisteredApprovedPrice>[2]
  const evidence=vi.fn<EvidenceReader>(async(request,{assertCurrent})=>({
   assertCurrent,use:{...request,decisionRef:'USE',state:'USABLE' as const,assertCurrent},
  }))
  const target={approvalRef:'A',version:'V1',purposeRef:'BID',rateOnly:true}
  const page=createApprovedPriceScriptHost(host.runtime,{...host,purposeRef:'BID',rateOnly:true},evidence)
  const controller=new AbortController()
  expect(()=>page.invoke('bid.response.readApprovedPrice',{approvalRef:'A',version:'V1',rateOnly:true},controller.signal))
   .toThrow('BID_APPROVED_PRICE_PAGE_REQUEST')
  const result=await page.invoke('bid.response.readApprovedPrice',{approvalRef:'A',version:'V1'},controller.signal)
  expect(result).toMatchObject({original:'APPROVED',use:'USABLE',version:'V1',value:'0.00'})
  expect(evidence).toHaveBeenCalledWith(expect.objectContaining({purposeRef:'BID'}),expect.objectContaining({
   scopeRef:'LOT',approvalRef:'A',version:'V1',detailRef:null,value:'0.00',unit:'%',rateOnly:true,
  }))
  expect(view.queryContext).toMatchObject({scopeRef:'LOT',approvalRef:'A',version:'V1'})
  controller.abort()
  expect(()=>result.assertCurrent()).toThrow('BID_APPROVED_PRICE_PAGE_STALE')
  version='V2'
  await expect(readRegisteredApprovedPrice(host,target,evidence)).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(()=>result.assertCurrent()).toThrow()
  version='V1'
  hidden=['value']
  await expect(readRegisteredApprovedPrice(host,target,evidence)).rejects.toThrow()
  expect(evidence).toHaveBeenCalledTimes(1)
  hidden=[]
  const scope={...host,purposeRef:'BID',rateOnly:true}
  const decisions={assertCurrent:host.assertCurrent,use:{...target,scopeRef:'LOT',decisionRef:'U',state:'USABLE' as const,assertCurrent:host.assertCurrent}}
  const reader=createApprovedPriceScriptHost(host.runtime,scope,async()=>decisions)
  const read=()=>reader.invoke('bid.response.readApprovedPrice',{approvalRef:'A',version:'V1'},new AbortController().signal)
  const first=await read()
  decisions.use={...decisions.use,decisionRef:'U2'}
  expect.soft(first.assertCurrent).toThrow('BID_APPROVED_PRICE_STALE')
  const pending=read()
  scope.purposeRef='OTHER'
  await expect.soft(pending).rejects.toThrow('BID_APPROVED_PRICE_PAGE_STALE')
  const sources={readPriceEvidence:async()=>decisions,readSecurityReceipts:async()=>[]}
  const response=createBidResponseScriptHost(host.runtime,{...scope,purposeRef:'BID',asOf:10},sources)
  const late=response.invoke('bid.response.readApprovedPrice',{approvalRef:'A',version:'V1'},new AbortController().signal)
  sources.readPriceEvidence=async()=>({...decisions})
  await expect(late).rejects.toThrow('BID_APPROVED_PRICE_PAGE_STALE')
 }finally{ds.destroy()}
})

it('reads a second original approved price without keeping the previous approval identity',async()=>{
 const first={id:'ID',scopeRef:'LOT',approvalRef:'A',version:'V1',approverRef:'OWNER',value:'0.00',unit:'%',
  detailRef:null,pricingVersion:null,rateOnly:true}
 const second={...first,id:'ID2',approvalRef:'B',version:'V2',value:'1.00'}
 const catalog=[first,second]
 const scenarioViews=responseScenarioViews({ApprovedPrice:'id',BidSecurity:'id',PriceSheet:'id',ResponseAssignment:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ApprovedPrice:{
  modelBinding:{modelName:'ApprovedPrice',modelId:'M'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.ApprovedPrice},
 }}})
 const view=ds.getView('ApprovedPrice','selectedApprovedPrice')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ApprovedPrice'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.approvalRef===params.context?.['approvalRef']&&item.version===params.context?.['version'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'original',readScope:()=>'original',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',scopeRef:'LOT',runtime:{resolveView:(key:string)=>key==='S@ApprovedPrice@selectedApprovedPrice'?view:undefined},
  assertCurrent:()=>{}}
 const evidence=async(request:Parameters<typeof readRegisteredApprovedPrice>[1]&{scopeRef:string},approval:{assertCurrent:()=>void})=>({
  assertCurrent:approval.assertCurrent,use:{...request,decisionRef:'USE',state:'USABLE' as const,assertCurrent:approval.assertCurrent},
 })
 try{
  const opened=await readRegisteredApprovedPrice(host,{approvalRef:'A',version:'V1',purposeRef:'BID',rateOnly:true},evidence)
  opened.assertCurrent()
  const next=await readRegisteredApprovedPrice(host,{approvalRef:'B',version:'V2',purposeRef:'BID',rateOnly:true},evidence)
  expect(view.queryContext).toMatchObject({scopeRef:'LOT',approvalRef:'B',version:'V2'})
  expect(next).toMatchObject({original:'APPROVED',version:'V2',value:'1.00'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})

it('keeps the in-flight original price sheet and rejects a competing approval read',async()=>{
 const first={id:'ID',scopeRef:'LOT',approvalRef:'A',version:'V1',approverRef:'OWNER',value:'1.00',unit:'CNY',
  detailRef:'DETAIL',pricingVersion:'SHEET-V1',rateOnly:false}
 const second={...first,id:'ID2',approvalRef:'B',version:'V2',detailRef:'DETAIL2',pricingVersion:'SHEET-V2'}
 const firstSheet={id:'PRICE-ID',scopeRef:'LOT',detailRef:'DETAIL',pricingVersion:'SHEET-V1',currency:'CNY',precision:2,
  rounding:'HALF_UP',lines:[{lineRef:'LINE',quantity:'2',unitPrice:'0.50',reportedAmount:'1.00',unit:'项',sourceRef:'SOURCE'}]}
 const secondSheet={...firstSheet,id:'PRICE-ID2',detailRef:'DETAIL2',pricingVersion:'SHEET-V2'}
 const approvals=[first,second],sheets=[firstSheet,secondSheet]
 const scenarioViews=responseScenarioViews({ApprovedPrice:'id',BidSecurity:'id',PriceSheet:'id',ResponseAssignment:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ApprovedPrice:{
  modelBinding:{modelName:'ApprovedPrice',modelId:'M'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scenarioViews.ApprovedPrice},
 },PriceSheet:{modelBinding:{modelName:'PriceSheet',modelId:'P'},
  columns:Object.keys(firstSheet).map(name=>({name,isPrimaryKey:name==='id'})),views:{default:{},...scenarioViews.PriceSheet},
 }}})
 const view=ds.getView('ApprovedPrice','selectedApprovedPrice')
 const sheetView=ds.getView('PriceSheet','selectedPriceSheet')
 if(!view||!sheetView)throw Error('TEST_APPROVED_PRICE_VIEW_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ApprovedPrice'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=approvals.find(item=>item.approvalRef===params.context?.['approvalRef']&&item.version===params.context?.['version'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'original',readScope:()=>'original',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const sheetTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'PriceSheet'})
 const sheetQuery=vi.fn(async(_view,params)=>{
  const row=sheets.find(item=>item.detailRef===params.context?.['detailRef']&&item.pricingVersion===params.context?.['pricingVersion'])
  return new DataSpaceQueryContext({identity:sheetTable.identity,scope:'sheet',readScope:()=>'sheet',
   snapshot:sheetTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 sheetView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:sheetQuery})
 const host={scenarioId:'S',scopeRef:'LOT',runtime:{resolveView:(key:string)=>key==='S@ApprovedPrice@selectedApprovedPrice'?view:
  key==='S@PriceSheet@selectedPriceSheet'?sheetView:undefined},assertCurrent:()=>{}}
 const evidence=async(request:Parameters<typeof readRegisteredApprovedPrice>[1]&{scopeRef:string},approval:{assertCurrent:()=>void})=>({
  assertCurrent:approval.assertCurrent,use:{...request,decisionRef:'USE',state:'USABLE' as const,assertCurrent:approval.assertCurrent},
 })
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 sheetQuery.mockImplementationOnce(async(_view,params)=>{
  await pending
  const row=sheets.find(item=>item.detailRef===params.context?.['detailRef']&&item.pricingVersion===params.context?.['pricingVersion'])
  return new DataSpaceQueryContext({identity:sheetTable.identity,scope:'sheet',readScope:()=>'sheet',
   snapshot:sheetTable.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 })
 try{
  const opened=readRegisteredApprovedPrice(host,{approvalRef:'A',version:'V1',purposeRef:'BID',rateOnly:false},evidence)
   .catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(sheetQuery).toHaveBeenCalledOnce())
  await expect(readRegisteredApprovedPrice(host,{approvalRef:'B',version:'V2',purposeRef:'BID',rateOnly:false},evidence))
   .rejects.toThrow('BID_PRICE_SHEET_EVIDENCE')
  expect(view.queryContext).toMatchObject({scopeRef:'LOT',approvalRef:'A',version:'V1'})
  expect(sheetView.queryContext).toMatchObject({scopeRef:'LOT',detailRef:'DETAIL',pricingVersion:'SHEET-V1'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('assertCurrent' in result)||typeof result.assertCurrent!=='function')
   throw Error('TEST_APPROVED_PRICE_PROOF_REQUIRED')
  expect(result).toMatchObject({original:'APPROVED',version:'V1',value:'1.00'})
  result.assertCurrent()
 }finally{release();ds.destroy()}
})
