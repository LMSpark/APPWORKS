import {expect,it,vi} from 'vitest'
import {bidProjectScopeScenarioViews} from '@/views/features/application/smart-bid/collaboration/handoff/bid-project-scope-reader'
import {DataSet} from '@spark-appworks/spark-data'
import {assessBidHandoff,compareBidHandoffVersions} from '@/views/features/application/smart-bid/domain/content/review/submission/bid-handoff-evidence'
import {bidHandoffScenarioViews,readRegisteredBidHandoff} from '@/views/features/application/smart-bid/collaboration/handoff/bid-handoff-reader'
import {createBidHandoffScriptHost} from '@/views/features/application/smart-bid/collaboration/handoff/bid-handoff-script-host'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

it('keeps responsibility with the original assignee until the current version is accepted',async()=>{
 const scope={projectId:'P',lotId:'L',roundId:'R',stageId:'RESULT'}
 const item={id:'GUARANTEE',versionRef:'V2',originalAssigneeId:'OWNER',receiverId:'FINANCE',openIssueRefs:['REFUND'],
  followupRef:'QUERY',nextDueAt:'2026-11-19T10:00:00+08:00'}
 const assertCurrent=()=>{}
 const old={...scope,itemId:item.id,versionRef:'V1',receiverId:item.receiverId,taskReceiptRef:'RECEIPT-1',
  state:'ACCEPTED' as const,assertCurrent}
 const assess=(receipts:Parameters<typeof assessBidHandoff>[1]['receipts'])=>
  assessBidHandoff(scope,{items:[item],receipts,assertCurrent})
 expect(assess([old])).toMatchObject({handoffConfirmed:false,items:[{state:'AWAITING_ACCEPTANCE',trackingAssigneeId:'OWNER'}]})
 const current={...old,versionRef:'V2',taskReceiptRef:'RECEIPT-2'}
 expect(assess([old,current])).toMatchObject({handoffConfirmed:true,items:[{state:'ACCEPTED',
  trackingAssigneeId:'FINANCE',openIssueRefs:['REFUND']}]})
 expect(assessBidHandoff(scope,{items:[{...item,followupRef:null}],receipts:[current],assertCurrent}))
  .toMatchObject({items:[{state:'FOLLOWUP_REQUIRED',trackingAssigneeId:'OWNER'}]})
 expect(()=>assess([{...current,receiverId:'OTHER'}])).toThrow('BID_HANDOFF_SCOPE')
 expect(()=>assess([old,{...current,taskReceiptRef:old.taskReceiptRef}])).toThrow('BID_HANDOFF_SCOPE')
 const past=assessBidHandoff(scope,{items:[{...item,versionRef:'V1'}],receipts:[old],assertCurrent})
 expect(compareBidHandoffVersions(past,assess([old])).items).toMatchObject([
  {state:'CHANGED',originalVersionRef:'V1',versionRef:'V2',requiresAcceptance:true,acceptanceReceiptRef:null},
 ])
 expect(compareBidHandoffVersions(past,past).items).toMatchObject([{state:'UNCHANGED',requiresAcceptance:false}])
 expect(()=>compareBidHandoffVersions(past,assess([{...current,taskReceiptRef:old.taskReceiptRef}])))
  .toThrow('BID_HANDOFF_VERSION_DRIFT')
 const reopened=assessBidHandoff(scope,{items:[{...item,versionRef:'V1'}],receipts:[],assertCurrent})
 expect(compareBidHandoffVersions(past,reopened).items).toMatchObject([
  {state:'UNCHANGED',requiresAcceptance:false,acceptanceReceiptRef:'RECEIPT-1'},
 ])
 expect(()=>compareBidHandoffVersions(past,assessBidHandoff(scope,{
  items:[{...item,versionRef:'V1',originalAssigneeId:'OTHER'}],receipts:[old],assertCurrent,
 }))).toThrow('BID_HANDOFF_VERSION_DRIFT')
 expect(compareBidHandoffVersions(past,assessBidHandoff(scope,{items:[],receipts:[],assertCurrent})).removed)
  .toMatchObject([{id:item.id,openIssueRefs:['REFUND'],trackingAssigneeId:'FINANCE'}])
 expect(()=>compareBidHandoffVersions(past,assessBidHandoff(scope,{
  items:[{...item,versionRef:'V1',nextDueAt:'2026-11-20T10:00:00+08:00'}],receipts:[old],assertCurrent,
 }))).toThrow('BID_HANDOFF_VERSION_DRIFT')
 const row={...scope,id:'ROW',handoffId:'H',items:[item]}
 const projectRow={id:'P',projectId:'P',stageRefs:['STAGE-1'],headRevisionId:null as string|null,activeBaselineId:'BASELINE'}
 const baselineRow={id:'BASELINE',projectId:'P',stageRef:'STAGE-1',
  factVersions:[{factId:'FACT',version:1}],requirementVersions:[{lineageId:'CLAUSE',version:'V1'}],
  tenderRecords:[{runId:'RUN',type:'CLAUSES',ordinal:0,recordVersion:'TV1',recordHash:'b'.repeat(64)}]}
 const headRow={id:'HEAD',projectId:'P',status:'ADOPTED',snapshotHash:'a'.repeat(64),stageRef:'PREVIOUS-STAGE',baselineId:'PREVIOUS-BASELINE'}
 const scopeViews=bidProjectScopeScenarioViews({ContentProject:'id',ContentRevision:'id',Baseline:'id'})
 const ds=DataSet.fromJson({scenarioId:'S',tables:{BidHandoff:{
  modelBinding:{modelName:'BidHandoff',modelId:'M'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidHandoffScenarioViews('id')},
 },ContentProject:{
  modelBinding:{modelName:'ContentProject',modelId:'PROJECT-M'},columns:Object.keys(projectRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scopeViews.ContentProject},
 },Baseline:{
  modelBinding:{modelName:'Baseline',modelId:'BASELINE-M'},columns:Object.keys(baselineRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scopeViews.Baseline},
 },ContentRevision:{
  modelBinding:{modelName:'ContentRevision',modelId:'REVISION-M'},columns:Object.keys(headRow).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...scopeViews.ContentRevision},
 }}})
 try{
  const view=ds.getView('BidHandoff','originalHandoff')
  if(!view)throw Error('TEST_HANDOFF_VIEW_REQUIRED')
  const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'BidHandoff'})
  let hidden=false
  let receiptCurrent=true
  view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:table.identity,scope:'handoff',readScope:()=> 'handoff',snapshot:table.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:hidden?['items']:[],m:[],d:false}}]}}}),
  })})
  const previousView=ds.getView('BidHandoff','previousHandoff')
  if(!previousView)throw Error('TEST_PREVIOUS_HANDOFF_VIEW_REQUIRED')
  const previousTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'BidHandoff'})
  previousView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:previousTable.identity,scope:'previous',readScope:()=> 'previous',snapshot:previousTable.applyResult({Result:{primaryKeyField:'id',
    data:{Count:1,Items:[{...row,id:'PREVIOUS',handoffId:'H1',items:[{...item,versionRef:'V1'}],
     lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
  })})
  const projectView=ds.getView('ContentProject','originalProjectScope')
  if(!projectView)throw Error('TEST_PROJECT_SCOPE_VIEW_REQUIRED')
  const projectTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentProject'})
  const projectExists=true
  projectView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:projectTable.identity,scope:'project',readScope:()=> 'project',
   snapshot:projectTable.applyResult({Result:{primaryKeyField:'id',data:{Count:projectExists?1:0,
    Items:projectExists?[{...projectRow,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]:[]}}}),
  })})
  const baseline=ds.getView('Baseline','originalProjectBaseline'),head=ds.getView('ContentRevision','originalProjectHead')
  if(!baseline||!head)throw Error('TEST_PROJECT_POINTER_VIEWS_REQUIRED')
  const hasBaseline=false
  const proof={r:[],e:[],h:[],m:[],d:false}
  const baselineTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'Baseline'})
  baseline.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:baselineTable.identity,scope:'baseline',readScope:()=> 'baseline',
   snapshot:baselineTable.applyResult({Result:{primaryKeyField:'id',data:{Count:hasBaseline?1:0,
    Items:hasBaseline?[{...baselineRow,lingma_sys_params:proof}]:[]}}}),
  })})
  const fixedBaseline=ds.getView('Baseline','originalHeadBaseline')
  if(!fixedBaseline)throw Error('TEST_FIXED_BASELINE_VIEW_REQUIRED')
  const fixedTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'Baseline'})
  const fixedStage='OTHER'
  fixedBaseline.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:fixedTable.identity,scope:'fixed',readScope:()=> 'fixed',
   snapshot:fixedTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,
    Items:[{...baselineRow,id:'PREVIOUS-BASELINE',stageRef:fixedStage,lingma_sys_params:proof}]}}}),
  })})
  const headTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'ContentRevision'})
  const headUnavailable=false
  head.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},async executeQuery(){
   if(headUnavailable)throw Error('TEST_HEAD_QUERY_UNAVAILABLE')
   return new DataSpaceQueryContext({identity:headTable.identity,scope:'head',readScope:()=> 'head',
    snapshot:headTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{...headRow,lingma_sys_params:proof}]}}})})
  }})
  const frozenBaseline=ds.getView('Baseline','originalFrozenBaseline')
  const previousFrozen=ds.getView('Baseline','previousFrozenBaseline')
  if(!frozenBaseline||!previousFrozen)throw Error('TEST_FROZEN_BASELINE_VIEW_REQUIRED')
  const frozenTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'Baseline'})
  const previousFrozenTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'Baseline'})
  previousFrozen.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:previousFrozenTable.identity,scope:'prior-frozen',readScope:()=> 'prior-frozen',
   snapshot:previousFrozenTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{...baselineRow,
    id:'PREVIOUS-BASELINE',stageRef:'PREVIOUS-STAGE',factVersions:[],lingma_sys_params:proof}]}}}),
  })})
  const duplicateFact=false
  frozenBaseline.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
   identity:frozenTable.identity,scope:'frozen',readScope:()=> 'frozen',
   snapshot:frozenTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{...baselineRow,
    factVersions:duplicateFact?[...baselineRow.factVersions,...baselineRow.factVersions]:baselineRow.factVersions,
    lingma_sys_params:proof}]}}}),
  })})
  const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@BidHandoff@originalHandoff'?view:
   key==='S@BidHandoff@previousHandoff'?previousView:key==='S@ContentProject@originalProjectScope'?projectView:
    key==='S@Baseline@originalProjectBaseline'?baseline:key==='S@ContentRevision@originalProjectHead'?head:key==='S@Baseline@originalHeadBaseline'?fixedBaseline:
    key==='S@Baseline@originalFrozenBaseline'?frozenBaseline:key==='S@Baseline@previousFrozenBaseline'?previousFrozen:undefined},
   assertCurrent}
  const hasCurrentReceipt=true
  const readReceipts=vi.fn(async()=>({receipts:hasCurrentReceipt?[old,current]:[old],
   assertCurrent:()=>{if(!receiptCurrent)throw Error('RECEIPT_STALE')}}))
  const selection={lotId:'L',roundId:'R',stageId:'RESULT',handoffId:'H'}
  const registered=await readRegisteredBidHandoff(host,selection,readReceipts)
  expect(readReceipts).toHaveBeenCalledExactlyOnceWith(scope,[item])
  expect(registered).toMatchObject({handoffConfirmed:true,items:[{taskReceiptRef:'RECEIPT-2',trackingAssigneeId:'FINANCE'}]})
  receiptCurrent=false
  expect(()=>registered.assertCurrent()).toThrow('RECEIPT_STALE')
  receiptCurrent=true
  const page=createBidHandoffScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{selection,readReceipts})
  const signal=new AbortController().signal
  const invoke=()=>page.invoke('bid.handoff.readOriginal',{handoffId:'H'},signal)
  await expect(page.invoke('bid.project.readScope',{},signal)).resolves.toMatchObject({
   state:'REGISTERED',projectId:'P',headState:'NOT_FORMED',baselineState:'MISSING',
  })
  await expect(page.invoke('bid.handoff.compareVersions',{handoffId:'H',previousHandoffId:'H1'},signal))
   .resolves.toMatchObject({...scope,handoffId:'H',previousHandoffId:'H1',items:[{state:'CHANGED',originalVersionRef:'V1',versionRef:'V2',previous:{taskReceiptRef:'RECEIPT-1',receiverId:'FINANCE'},acceptanceReceiptRef:'RECEIPT-2',trackingAssigneeId:'FINANCE',openIssueRefs:['REFUND']}]})
  const confirmed=await invoke()
  expect(confirmed).toMatchObject({...scope,handoffId:'H',handoffConfirmed:true})
  readReceipts.mockClear()
  for(const key of ['lotId','roundId','stageId'] as const){
   selection[key]='OTHER'
   expect(confirmed.assertCurrent).toThrow('BID_HANDOFF_PAGE_STALE')
   await expect.soft(invoke()).rejects.toThrow('BID_HANDOFF_PAGE_STALE')
   selection[key]=scope[key]
  }
  host.projectId='OTHER'
  await expect.soft(page.invoke('bid.project.readScope',{},signal)).rejects.toThrow('BID_HANDOFF_PAGE_STALE')
  host.projectId='P'
  expect.soft(readReceipts).not.toHaveBeenCalled()
  readReceipts.mockClear()
  row.roundId='OTHER'
  await expect(invoke()).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  row.roundId=scope.roundId
  view.filterExpression={field:'id',operator:'eq',value:'ROW'}
  await expect(invoke()).rejects.toThrow('BID_HANDOFF_REGISTERED_READ')
  view.filterExpression=undefined
  view.queryConfig={...view.queryConfig,cacheType:'page'}
  await expect(invoke()).rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect.soft(readReceipts).not.toHaveBeenCalled()
  view.queryConfig={...view.queryConfig,cacheType:'none'}
  hidden=true
  await expect(invoke()).rejects.toThrow()
  expect(readReceipts).not.toHaveBeenCalled()
  hidden=false
  const refresh=previousView.requestRefresh.bind(previousView)
  vi.spyOn(previousView,'requestRefresh').mockImplementationOnce(async options=>{
   const result=await refresh(options)
   receiptCurrent=false
   return result
  })
  await expect(page.invoke('bid.handoff.compareVersions',{handoffId:'H',previousHandoffId:'H1'},signal))
   .rejects.toThrow('RECEIPT_STALE')
  expect(readReceipts).toHaveBeenCalledOnce()
  receiptCurrent=true
  readReceipts.mockClear()
  vi.spyOn(previousView,'requestRefresh').mockImplementationOnce(async options=>{
   const result=await refresh(options)
   hidden=true
   await view.requestRefresh({defer:false})
   return result
  })
  await expect(page.invoke('bid.handoff.compareVersions',{handoffId:'H',previousHandoffId:'H1'},signal))
   .rejects.toThrow()
  expect(view.fieldAccess(view.rows[0]!,'items').read).toBe('invisible')
  expect(readReceipts).toHaveBeenCalledOnce()
  hidden=false
  const live={receipts:[current],assertCurrent}
  readReceipts.mockResolvedValueOnce(live)
  const loaded=await invoke()
  loaded.assertCurrent()
  live.receipts=[]
  expect(loaded.assertCurrent).toThrow('BID_HANDOFF_SCOPE')
  readReceipts.mockClear()
  const pair={handoffId:'H',previousHandoffId:'H1'}
  const compare=()=>page.invoke('bid.handoff.compareVersions',pair,signal)
  const changed=compare()
  pair.handoffId='OTHER'
  await expect.soft(changed).rejects.toThrow('BID_HANDOFF_PAGE_STALE')
  expect.soft(readReceipts).not.toHaveBeenCalled()
  pair.handoffId='H'
  readReceipts.mockClear()
  readReceipts.mockImplementationOnce(async()=>{
   pair.previousHandoffId='OTHER'
   return {receipts:[current],assertCurrent}
  })
  await expect.soft(compare()).rejects.toThrow('BID_HANDOFF_PAGE_STALE')
  expect.soft(readReceipts).toHaveBeenCalledOnce()
  pair.previousHandoffId='H1'
  const verified=await compare()
  verified.assertCurrent()
  pair.previousHandoffId='OTHER'
  expect.soft(verified.assertCurrent).toThrow('BID_HANDOFF_PAGE_STALE')
  const direct={...selection}
  const original=await readRegisteredBidHandoff(host,direct,readReceipts)
  direct.handoffId='OTHER'
  expect.soft(original.assertCurrent).toThrow('BID_HANDOFF_REGISTERED_READ')
  readReceipts.mockImplementationOnce(async()=>{
   selection.roundId='R2'
   return {receipts:[current],assertCurrent}
  })
  await expect.soft(invoke()).rejects.toThrow('BID_HANDOFF_PAGE_STALE')

 }finally{ds.destroy()}
})
it('keeps open obligations and their tracker visible across return, removal and replacement',()=>{
 const scope={projectId:'P',lotId:'L',roundId:'R',stageId:'S'}
 const assertCurrent=()=>{}
 const item={id:'DEPOSIT',versionRef:'V1',receiverId:'FINANCE',originalAssigneeId:'OWNER',
  openIssueRefs:['REFUND'],followupRef:'BANK',nextDueAt:'2028-02-29T08:00:00+08:00'}
 const receipt={...scope,itemId:item.id,versionRef:'V1',receiverId:'FINANCE',taskReceiptRef:'R1',state:'ACCEPTED' as const,assertCurrent}
 const past=assessBidHandoff(scope,{items:[item],receipts:[receipt],assertCurrent})
 const compare=(source:Omit<Parameters<typeof assessBidHandoff>[1],'assertCurrent'>)=>
  compareBidHandoffVersions(past,assessBidHandoff(scope,{...source,assertCurrent}))
 expect.soft(compare({items:[item],receipts:[]}).items).toMatchObject([{trackingAssigneeId:'FINANCE',
  acceptanceReceiptRef:'R1',openIssueRefs:['REFUND'],nextDueAt:item.nextDueAt,followupRef:'BANK'}])
 expect.soft(compare({items:[item],receipts:[{...receipt,state:'RETURNED',taskReceiptRef:'R2'}]}).items)
  .toMatchObject([{trackingAssigneeId:'OWNER',acceptanceReceiptRef:null,requiresAcceptance:true,acceptanceState:'RETURNED'}])
 expect.soft(compare({items:[],receipts:[]}).removed).toMatchObject([{taskReceiptRef:'R1',trackingAssigneeId:'FINANCE',openIssueRefs:['REFUND']}])
 expect.soft(()=>compare({items:[{...item,id:'OTHER'}],receipts:[{...receipt,itemId:'OTHER'}]})).toThrow('BID_HANDOFF_VERSION_DRIFT')
 for(const nextDueAt of ['2027-02-29T09:00:00Z','2028-02-29T24:00:00Z','2028-11-31T00:00:00+08:00']){
  const changed={...item,versionRef:'V2',nextDueAt}
  const result=compare({items:[changed],receipts:[{...receipt,versionRef:'V2',taskReceiptRef:'R2'}]})
  expect.soft(result.items).toMatchObject([{state:'CHANGED',acceptanceState:'FOLLOWUP_REQUIRED',requiresAcceptance:true,
   trackingAssigneeId:'OWNER',openIssueRefs:['REFUND'],acceptanceReceiptRef:null}])
 }
})
it('keeps the original receiver and outstanding work when a late correction changes the recipient',()=>{
 const scope={projectId:'P',lotId:'LOT',roundId:'R',stageId:'RESULT'}
 let current=true
 const assertCurrent=()=>{if(!current)throw Error('ORIGINAL_RECEIPT_WITHDRAWN')}
 const item={id:'REFUND',versionRef:'V1',receiverId:'FINANCE',originalAssigneeId:'OWNER',
  openIssueRefs:['BANK'],followupRef:'QUERY',nextDueAt:'2028-02-29T10:00:00Z'}
 const receipt={...scope,itemId:item.id,versionRef:'V1',receiverId:'FINANCE',taskReceiptRef:'R1',state:'ACCEPTED' as const,assertCurrent}
 const original=assessBidHandoff(scope,{items:[item],receipts:[receipt],assertCurrent:()=>{}})
 const revised=assessBidHandoff(scope,{items:[{...item,versionRef:'V2',receiverId:'NEW',openIssueRefs:['BANK','LATE']}],
  receipts:[receipt],assertCurrent:()=>{}})
 const diff=compareBidHandoffVersions(original,revised)
 expect(diff).toMatchObject({...scope,items:[{state:'CHANGED',previous:{...item,taskReceiptRef:'R1',state:'ACCEPTED'},
  receiverId:'NEW',acceptanceReceiptRef:null,requiresAcceptance:true,trackingAssigneeId:'OWNER',openIssueRefs:['BANK','LATE']}]})
 current=false
 expect(diff.assertCurrent).toThrow('ORIGINAL_RECEIPT_WITHDRAWN')
})

it.each(['unknown','returned','removed','receiver','version','unchanged'])('移交复核保留原签收边界 %s',mode=>{
 const scope={projectId:'P',lotId:'LOT',roundId:'R',stageId:'RESULT'}
 const assertCurrent=()=>{}
 const item={id:'REFUND',versionRef:'V1',receiverId:'FINANCE',originalAssigneeId:'OWNER',
  openIssueRefs:['BANK'],followupRef:'QUERY',nextDueAt:'2028-02-29T10:00:00Z'}
 const receipt={...scope,itemId:item.id,versionRef:item.versionRef,receiverId:item.receiverId,
  taskReceiptRef:'R1',state:'ACCEPTED' as const,assertCurrent}
 const previous=assessBidHandoff(scope,{items:[item],receipts:[receipt],assertCurrent})
 const latest={...receipt,taskReceiptRef:'R2'}
 const source={items:[item],receipts:[latest],assertCurrent}
 const compare=()=>compareBidHandoffVersions(previous,assessBidHandoff(scope,source))
 if(mode==='unknown'){
  Reflect.set(latest,'state','UNKNOWN')
  expect(compare).toThrow('BID_HANDOFF_SCOPE')
  return
 }
 const result=compare()
 expect(result.items[0]).toMatchObject({acceptanceReceiptRef:'R2',trackingAssigneeId:'FINANCE'})
 item.openIssueRefs.push('OTHER')
 expect.soft(result.assertCurrent).toThrow('BID_HANDOFF_SCOPE')
 item.openIssueRefs.pop()
 if(mode==='returned')Reflect.set(latest,'state','RETURNED')
 if(mode==='removed')source.receipts.length=0
 if(mode==='receiver')latest.receiverId='OTHER'
 if(mode==='version')latest.versionRef='V2'
 if(mode==='unchanged')expect(result.assertCurrent).not.toThrow()
 else expect(result.assertCurrent).toThrow('BID_HANDOFF_SCOPE')
 if(mode==='returned')expect(compare().items[0]).toMatchObject({acceptanceState:'RETURNED',requiresAcceptance:true,
  acceptanceReceiptRef:null,trackingAssigneeId:'OWNER',openIssueRefs:['BANK']})
})

it('reads a second original handoff without keeping the previous handoff identity',async()=>{
 const scope={projectId:'P',lotId:'L',roundId:'R',stageId:'RESULT'}
 const item={id:'GUARANTEE',versionRef:'V2',originalAssigneeId:'OWNER',receiverId:'FINANCE',openIssueRefs:['REFUND'],
  followupRef:'QUERY',nextDueAt:'2026-11-19T10:00:00+08:00'}
 const first={...scope,id:'ROW',handoffId:'H',items:[item]}
 const second={...first,id:'ROW2',handoffId:'H2'}
 const catalog=[first,second]
 const ds=DataSet.fromJson({scenarioId:'S',tables:{BidHandoff:{
  modelBinding:{modelName:'BidHandoff',modelId:'M'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidHandoffScenarioViews('id')},
 }}})
 const view=ds.getView('BidHandoff','originalHandoff')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'BidHandoff'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.handoffId===params.context?.['handoffId'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'handoff',readScope:()=>'handoff',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@BidHandoff@originalHandoff'?view:undefined},
  assertCurrent:()=>{}}
 const readReceipts=async()=>({receipts:[],assertCurrent:()=>{}})
 try{
  const opened=await readRegisteredBidHandoff(host,{lotId:'L',roundId:'R',stageId:'RESULT',handoffId:'H'},readReceipts)
  opened.assertCurrent()
  const next=await readRegisteredBidHandoff(host,{lotId:'L',roundId:'R',stageId:'RESULT',handoffId:'H2'},readReceipts)
  expect(view.queryContext).toMatchObject({projectId:'P',lotId:'L',roundId:'R',stageId:'RESULT',handoffId:'H2'})
  expect(next).toMatchObject({handoffId:'H2'})
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
it('keeps the in-flight original previous handoff and rejects a competing version compare',async()=>{
 const scope={projectId:'P',lotId:'L',roundId:'R',stageId:'RESULT'}
 const item={id:'GUARANTEE',versionRef:'V2',originalAssigneeId:'OWNER',receiverId:'FINANCE',openIssueRefs:['REFUND'],
  followupRef:'QUERY',nextDueAt:'2026-11-19T10:00:00+08:00'}
 const current={...scope,id:'ROW',handoffId:'H',items:[item]}
 const previous={...scope,id:'PREVIOUS',handoffId:'H1',items:[{...item,versionRef:'V1'}]}
 const ds=DataSet.fromJson({scenarioId:'S',tables:{BidHandoff:{
  modelBinding:{modelName:'BidHandoff',modelId:'M'},columns:Object.keys(current).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},...bidHandoffScenarioViews('id')},
 }}})
 const view=ds.getView('BidHandoff','originalHandoff')
 const previousView=ds.getView('BidHandoff','previousHandoff')
 if(!view||!previousView)throw Error('TEST_HANDOFF_COMPARE_VIEWS_REQUIRED')
 const table=new DataSpaceQueryTable({scenarioId:'S',metaName:'BidHandoff'})
 const previousTable=new DataSpaceQueryTable({scenarioId:'S',metaName:'BidHandoff'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'handoff',readScope:()=> 'handoff',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...current,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const executePrevious=async()=>new DataSpaceQueryContext({identity:previousTable.identity,scope:'previous',readScope:()=> 'previous',
  snapshot:previousTable.applyResult({Result:{primaryKeyField:'id',data:{Count:1,Items:[{
   ...previous,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
  }]}}})})
 let release=()=>{}
 const pending=new Promise<void>(resolve=>{release=resolve})
 const previousQuery=vi.fn(async()=>{await pending;return executePrevious()})
 previousView.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:previousQuery})
 const host={scenarioId:'S',projectId:'P',runtime:{resolveView:(key:string)=>key==='S@BidHandoff@originalHandoff'?view:
  key==='S@BidHandoff@previousHandoff'?previousView:undefined},assertCurrent:()=>{}}
 const readReceipts=async()=>({receipts:[],assertCurrent:()=>{}})
 const page=createBidHandoffScriptHost({...host.runtime,generation:1,isLoaded:true,destroyed:false},host,{
  selection:scope,readReceipts,
 })
 const signal=new AbortController().signal
 try{
  const opened=page.invoke('bid.handoff.compareVersions',{handoffId:'H',previousHandoffId:'H1'},signal).catch((error:unknown)=>error)
  await vi.waitFor(()=>expect(previousQuery).toHaveBeenCalledOnce())
  await expect(page.invoke('bid.handoff.compareVersions',{handoffId:'H',previousHandoffId:'H1'},signal))
   .rejects.toThrow('ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  expect(view.queryContext).toMatchObject({projectId:'P',lotId:'L',roundId:'R',stageId:'RESULT',handoffId:'H'})
  expect(previousView.queryContext).toMatchObject({projectId:'P',handoffId:'H1'})
  release()
  const result=await opened
  if(result instanceof Error)throw result
  if(result===null||typeof result!=='object'||!('handoffId' in result))
   throw Error('TEST_HANDOFF_COMPARE_PROOF_REQUIRED')
  expect(result).toMatchObject({handoffId:'H',previousHandoffId:'H1'})
 }finally{release();ds.destroy()}
})
