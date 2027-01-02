import {expect,it} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {readPlatformSubmissionReceipt} from '@/views/features/application/smart-bid/authoring/model/review/submission/content-submission-receipt-reader'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'

function setupReceipt(){
 const row={id:'REC',projectId:'P',revisionId:'R',attemptRef:'SEND',eventKind:'RECEIVED',observationRefs:['OBS']}
 const filters=([['projectId','projectId'],['id','receiptRef'],['attemptRef','attemptRef']] as const)
  .map(([field,ParamName])=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName}}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ChannelReceipt:{
  modelBinding:{modelId:'M',modelName:'ChannelReceipt'},columns:Object.keys(row).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformReceipt:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',filters}}},
 }}})
 const view=ds.getView('ChannelReceipt','selectedPlatformReceipt')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async()=>new DataSpaceQueryContext({
  identity:table.identity,scope:'q',readScope:()=> 'q',snapshot:table.applyResult({Result:{primaryKeyField:'id',
   data:{Count:1,Items:[{...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false}}]}}}),
 })})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 const selection={receiptRef:'REC',attemptRef:'SEND',revisionId:'R'}
 return {ds,host,selection,view,row}
}

it.each(['projectId','scenarioId','runtime','revisionId','attemptRef','receiptRef'] as const)('invalidates reception on change of %s',async field=>{
 const {ds,host,selection}=setupReceipt()
 try{
  const receipt=await readPlatformSubmissionReceipt(host,selection)
  if(field==='runtime')host.runtime={...host.runtime}
  else if(field==='projectId'||field==='scenarioId')host[field]='OTHER'
  else selection[field]='OTHER'
  expect(()=>receipt.assertCurrent()).toThrow('CONTENT_PLATFORM_RECEIPT_STALE')
 }finally{ds.destroy()}
})

it('protects the in-flight reception and refuses extra filters',async()=>{
 const {ds,host,selection,view}=setupReceipt()
 try{
  const pending=readPlatformSubmissionReceipt(host,selection)
  const competing=readPlatformSubmissionReceipt(host,{...selection,receiptRef:'OTHER'})
  await Promise.all([expect(competing).rejects.toThrow('CONTENT_PLATFORM_RECEIPT_STALE'),
   expect(pending).resolves.toMatchObject({receiptRef:'REC'})])
  expect(view.queryContext['receiptRef']).toBe('REC')
  view.filterExpression={field:'id',operator:'eq',value:'OTHER'}
  await expect(readPlatformSubmissionReceipt(host,selection)).rejects.toThrow('CONTENT_PLATFORM_RECEIPT_VIEW')
 }finally{ds.destroy()}
})

it('rejects a changed revision before returning the receipt',async()=>{
 const {ds,host,selection}=setupReceipt()
 try{
  const pending=readPlatformSubmissionReceipt(host,selection)
  selection.revisionId='R2'
  await expect(pending).rejects.toThrow('CONTENT_PLATFORM_RECEIPT_STALE')
 }finally{ds.destroy()}
})

it('uses only the original channel reception event and its explicitly covered observations',async()=>{
 const {ds,host,selection,view,row}=setupReceipt()
 try{
  const receipt=await readPlatformSubmissionReceipt(host,selection)
  expect(receipt.observationRefs).toEqual(['OBS'])
  const config=view.queryConfig
  view.queryConfig={...config,cacheType:'page'}
  expect(()=>receipt.assertCurrent()).toThrow('CONTENT_PLATFORM_RECEIPT_STALE')
  await expect(readPlatformSubmissionReceipt(host,selection)).rejects.toThrow('CONTENT_PLATFORM_RECEIPT_VIEW')
  view.queryConfig=config
  row.eventKind='WITHDRAWN'
  await expect(readPlatformSubmissionReceipt(host,selection)).rejects.toThrow('CONTENT_PLATFORM_RECEIPT_NOT_ACCEPTED')
  expect(()=>receipt.assertCurrent()).toThrow('DATA_VIEW_READ_RESULT')
 }finally{ds.destroy()}
})

it('reads a second original platform receipt without keeping the previous receipt identity',async()=>{
 const first={id:'REC',projectId:'P',revisionId:'R',attemptRef:'SEND',eventKind:'RECEIVED',observationRefs:['OBS']}
 const second={...first,id:'REC2',attemptRef:'SEND2',observationRefs:['OBS2']}
 const catalog=[first,second]
 const filters=([['projectId','projectId'],['id','receiptRef'],['attemptRef','attemptRef']] as const)
  .map(([field,ParamName])=>({field,operator:'eq' as const,value:{Type:'GetInputParam',ParamName}}))
 const ds=DataSet.fromJson({scenarioId:'S',tables:{ChannelReceipt:{
  modelBinding:{modelId:'M',modelName:'ChannelReceipt'},columns:Object.keys(first).map(name=>({name,isPrimaryKey:name==='id'})),
  views:{default:{},selectedPlatformReceipt:{commitMode:'staged',queryConfig:{autoQuery:false},scopeFilter:{logic:'and',filters}}},
 }}})
 const view=ds.getView('ChannelReceipt','selectedPlatformReceipt')!,table=new DataSpaceQueryTable({scenarioId:'S',metaName:'ChannelReceipt'})
 view.bindQueryExecutor({save:async()=>{throw Error('NO_WRITE')},executeQuery:async(_view,params)=>{
  const row=catalog.find(item=>item.id===params.context?.['receiptRef']&&item.attemptRef===params.context?.['attemptRef'])
  return new DataSpaceQueryContext({identity:table.identity,scope:'q',readScope:()=>'q',
   snapshot:table.applyResult({Result:{primaryKeyField:'id',data:{Count:row?1:0,Items:row?[{
    ...row,lingma_sys_params:{r:[],e:[],h:[],m:[],d:false},
   }]:[]}}})})
 }})
 const host={runtime:{resolveView:()=>view},scenarioId:'S',projectId:'P',assertCurrent:()=>{}}
 try{
  const opened=await readPlatformSubmissionReceipt(host,{receiptRef:'REC',attemptRef:'SEND',revisionId:'R'})
  opened.assertCurrent()
  const next=await readPlatformSubmissionReceipt(host,{receiptRef:'REC2',attemptRef:'SEND2',revisionId:'R'})
  expect(view.queryContext).toMatchObject({projectId:'P',receiptRef:'REC2',attemptRef:'SEND2'})
  expect(next.observationRefs).toEqual(['OBS2'])
  expect(()=>opened.assertCurrent()).toThrow()
  next.assertCurrent()
 }finally{ds.destroy()}
})
