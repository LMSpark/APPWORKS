/**
 * @module app:lowcode/resources/structured-config/workflow-definition/save-receipt
 * 职责：保留工作流普通保存发起的原批次，核验只消费这次保存的原视图与原目标。
 * 边界：只编排 SPARK Data 的写入与恢复，保留原视图草稿，核验阶段不发业务保存。
 * AI用途：设计定义、节点、布局和连线复用同一批次归属与原回执检查。
 */
import {captureSaveReceiptCheck,type DataSet,type DataSetSaveChangesOptions,type DataSetSaveChangesResult,type DataView} from '@spark-appworks/spark-data'

const ownedBatches=new WeakMap<DataView,string>()

/** 提交当前原视图。未知时只核验本入口捕获的批次，明确未生效后保留草稿供人工重试。 */
export async function settleWorkflowSave(view:DataView,id?:string|number):Promise<DataSetSaveChangesResult|'verified'|'not-submitted'>{
 const dataSet=view.dataSet
 if(!dataSet)throw Error('工作流保存缺少原数据空间')
 const original=dataSet.saveJournal
 if(view.hasUnconfirmedSave){
  if(!original.batchId||ownedBatches.get(view)!==original.batchId)throw Error('请通过原工作流操作核验保存结果')
  const result=id===undefined?await dataSet.verifyViewSave(view):await dataSet.verifyRecordSave(view,id)
  if(result.settlement==='confirmed'){ownedBatches.delete(view);return 'verified'}
  if(result.settlement==='not-applied'){
   dataSet.releaseSettledSaveJournal(original.batchId)
   ownedBatches.delete(view)
   throw Error('原保存明确未生效，已保留草稿，请显式重试',{cause:result.journal.originalError})
  }
  throw result.journal.originalError??Error('原工作流保存未完整确认')
 }

 if(original.batchId&&!original.completed)throw Error('请先处理原工作流保存批次')
 const saving=id===undefined?dataSet.saveView(view):dataSet.saveRecord(view,id)
 const batchId=dataSet.saveJournal.batchId
 try{
  const result=await saving
  if(!('state' in result)){
   if(result.followUpError)throw Error(`保存已确认，后续处理失败：${result.followUpError.message}`,{cause:result.followUpError})
   return result
  }
  if(result.state==='confirmed')return result.receipt
  if(result.state==='not-submitted')return result.state
  if(result.state==='partial')throw Error(`部分变更已确认：${result.error.message}`,{cause:result.error})
  if(result.state==='follow-up-failed')throw Error(`保存已确认，后续处理失败：${result.error.message}`,{cause:result.error})
  throw result.error
 }catch(cause){
  const journal=dataSet.saveJournal
  const target=journal.views.find(item=>item.tableName===view.tableName&&item.viewId===view.viewId)
  if(batchId&&batchId!==original.batchId&&journal.batchId===batchId&&target){
   if(target.state==='unknown')ownedBatches.set(view,batchId)
   if(journal.views.length===1&&journal.currentRecoverableAction==='discard-not-applied')dataSet.releaseSettledSaveJournal(batchId)
  }
  throw cause
 }
}

/** 一次多视图保存的发起入口。模型可供多个节点共用，不能单独标识原操作。 */
type WorkflowBatch=Readonly<{
 /** 当前调用装配的空间实例，按表和视图定位数据。 */
 dataSet:DataSet
 /** 定位当前执行或设计所依据的工作流定义。 */
 workflowId:string
 /** 标识当前编码或流程图中的目标节点。 */
 nodeId:string
 /** 本次操作按职责分别使用的视图集合。 */
 views:readonly DataView[]
}> & (Readonly<{
  /** 标明本次引用或变更所属的资源类别。 */
  kind:'start'
}>|Readonly<{
  /** 标明本次引用或变更所属的资源类别。 */
  kind:'query'|'operation';modelId:string}>)

/** 只记发起方和批次号，原始行键、变更及回执由 DataSet 日志持有。 */
const batches=new WeakMap<DataSet,{batchId:string;owner:WorkflowBatch}>()

/** 显式提交字段与派生配置，不借当前保存入口续发另一批次。 */
export async function saveWorkflowBatch(owner:WorkflowBatch,targets:DataSetSaveChangesOptions){
 const {dataSet}=owner,previous=dataSet.saveJournal
 if(previous.batchId&&!previous.completed)throw Error('请先处理原工作流保存批次')
 if(!targets.views?.length||targets.applyEditingRows===false)throw Error('工作流保存缺少原编辑范围')
 const check=captureSaveReceiptCheck(targets.views.map(({tableName,viewId='default',ids})=>{
  const view=dataSet.getView(tableName,viewId)
  if(!view||!owner.views.includes(view))throw Error('工作流保存视图与原操作不符')
  return {view,ids}
 }))
 const saving=dataSet.saveChanges(targets)
 const batchId=dataSet.saveJournal.batchId
 try{
  const result=await saving
  if(result.success&&!check(result.data))throw Error('工作流保存分项与原提交范围不一致，请核验原提交')
  if(result.data?.followUpError)throw Error('工作流配置已确认，后续处理失败',{cause:result.data.followUpError})
  return result
 }finally{
  const journal=dataSet.saveJournal
  if(batchId&&batchId!==previous.batchId&&journal.batchId===batchId){
   if(journal.views.some(item=>item.state==='unknown'))batches.set(dataSet,{batchId,owner})
   else if(journal.currentRecoverableAction==='discard-not-applied')dataSet.releaseSettledSaveJournal(batchId)
  }
 }
}

/** 仅按原批次核验，禁止同模型另一节点或其他操作接管结果、重算派生值或重发保存。 */
export async function verifyWorkflowBatch(current:WorkflowBatch){
 const {dataSet}=current,owned=batches.get(dataSet),original=owned?.owner
 if(!owned||!original||owned.batchId!==dataSet.saveJournal.batchId||original.kind!==current.kind||
    original.workflowId!==current.workflowId||original.nodeId!==current.nodeId||
    (original.kind!=='start'&&current.kind!=='start'&&original.modelId!==current.modelId)||
    original.views.length!==current.views.length||original.views.some((view,index)=>view!==current.views[index]))
  throw Error('请通过原工作流操作核验保存结果')
 const result=await dataSet.verifySaveJournalAndRead({batchId:owned.batchId,receiptViews:original.views,readbackViews:[]})
 if(result.settlement==='unknown')throw result.verificationError??Error('工作流配置仍待核验')
 batches.delete(dataSet)
 if(result.settlement==='confirmed')return {success:true,message:'工作流配置保存结果已核验'}
 if(result.settlement==='pending')throw Error('原回执已核验，仍有未提交项，请重新确认')
 dataSet.releaseSettledSaveJournal(owned.batchId)
 const labels=new Map([['Base_DataSet','开始参数'],['Base_WorkflowNodeDefinition',original.kind==='start'?'开始输出':'节点输出'],
  ['Base_DataModel_Field','字段'],['Base_DataModel','模型']])
 const summary=result.journal.views.map(item=>`${labels.get(item.tableName)??item.tableName}${item.state==='applied'?'已确认':'未生效'}`)
 throw Error(`${summary.join('，')}，已保留未生效草稿，请重新确认`,{cause:result.journal.originalError})
}
