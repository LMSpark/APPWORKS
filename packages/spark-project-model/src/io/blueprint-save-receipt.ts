/**
 * @module @spark-appworks/spark-project-model:io/blueprint-save-receipt
 * 职责：把一次人工采纳的节点与原 DataSet 保存回执配对，供原策划请求在整树回读之前接收。
 * 边界：不保存字段值、不推断节点现值。结果未知时只能核验原日志，不重放写入。
 * AI用途：区分服务受理、当前节点匹配和整次策划完成。
 */
import {readSingleViewSaveReceipt,type DataSet,type DataView,type DataSetSaveChangesViewResult} from '@spark-appworks/spark-data'
import type {BlueprintCandidateCommand} from './blueprint-batch-readback'

/** 原项目的一次采纳结果。未应用仅列出原批目标，不提供已保存的节点清单。 */
export type BlueprintSaveReceipt=Readonly<{
  /** 原命令的目标应用。 */
  projectId:string
  /** 来自首次保存或失联后核验原日志。 */
  source:'direct'|'verified'
}> & (Readonly<{
  /** 分项和全部动作均已确认。 */
  state:'confirmed'
  /** 显式指定的新增节点，服务若给出映射必须保留这些键。 */
  createdNodeIds:readonly string[]
  /** 本次修改、移动和排序的原节点。 */
  updatedNodeIds:readonly string[]
}> | Readonly<{
  /** 只在原批全部目标明确未应用时交付。 */
  state:'not-applied'
  /** 人工审查顺序中的全部原节点。 */
  rejectedNodeIds:readonly string[]
}>)

/** 来自原工作区的采纳决定，每次决定只允许一次派发。 */
type ReceiptInput=Readonly<{
  /** 已核准的项目。 */
  projectId:string
  /** 采纳所在的原模型视图，不能由首个派发者自行指定。 */
  view:DataView
  /** 本次确认的完整命令集。 */
  commands:ReadonlyArray<Pick<BlueprintCandidateCommand,'kind'|'nodeId'>>
  /** 原视图、键集与提交资格已核对，实际调用保存前同步登记本批恢复依据。预检失败时不登记。 */
  beforeSave?:()=>void
  /** 只交给发起采纳的运行实例，不写入浏览器存储。 */
  receive:(receipt:BlueprintSaveReceipt)=>void
}>

/** 由原视图 owner 持有的单次 DataSet 调用。 */
type Save=()=>ReturnType<DataSet['saveChanges']>

/** 只观察 owner 提供的原次保存。原视图和派发键集合必须与命令一致。 */
export function captureBlueprintReceipt({projectId,commands,view:sourceView,receive,beforeSave}:ReceiptInput):BlueprintReceiptCheck {
  const created=new Set<string>(),updated=new Set<string>()
  for (const {nodeId,kind} of commands) {
    if (!nodeId.trim()||nodeId.trim()!==nodeId||created.has(nodeId)||updated.has(nodeId)||
      !['create','update','move','reorder'].includes(kind)) throw Error('蓝图原命令节点重复或动作无效')
    if (kind==='create') created.add(nodeId)
    else updated.add(nodeId)
  }
  if (!commands.length||!projectId.trim()||projectId.trim()!==projectId) throw Error('蓝图原命令或项目缺失')
  const rejectedNodeIds=Object.freeze(commands.map(item=>item.nodeId))
  const count=rejectedNodeIds.length
  const matches=(ids:ReadonlyArray<string|number>)=>ids.length===count&&new Set(ids).size===count&&
    ids.every(id=>typeof id==='string'&&(created.has(id)||updated.has(id)))
  /** 仅在服务返回新增键映射时逐项核对。 */
  type Mapping=NonNullable<DataSetSaveChangesViewResult['createdIdentities']>[number]
  const original=new WeakSet<DataView>([sourceView])
  let dispatched=false, batchId:string|null=null,rejectedBatchId:string|null=null
  function confirm(item:DataSetSaveChangesViewResult|undefined,view:DataView,source:BlueprintSaveReceipt['source']) {
    const links=item?.createdIdentities
    if (item?.tableName!==view.tableName||item.viewId!==view.viewId||item.createdCount!==created.size||
      item.savedCount!==updated.size||item.deletedCount!==0||item.failedCount!==0||item.failedEditingRows!==0||
      item.failedIds.length||Object.keys(item.failedErrors).length||!Number.isSafeInteger(item.appliedEditingRows)||
      item.appliedEditingRows<0||item.appliedEditingRows>count||
      (links!==undefined&&(!Array.isArray(links)||links.length!==created.size||
        new Set(links.map((link:Mapping)=>link.submittedId)).size!==created.size||
        links.some((link:Mapping)=>typeof link.submittedId!=='string'||!created.has(link.submittedId)||link.savedId!==link.submittedId)))) {
      throw Error('蓝图 DataView 批次回执计数不完整或新增键不符')
    }
    batchId=null
    receive(Object.freeze({projectId,source,state:'confirmed',createdNodeIds:Object.freeze([...created]),updatedNodeIds:Object.freeze([...updated])}))
  }
  function matchesRejection(journal:DataSet['saveJournal'],view:DataView):boolean{
    const entry=journal.views[0]
    return !!journal.batchId&&journal.views.length===1&&entry?.state==='not-applied'&&entry.confirmedCount===0&&
      entry.tableName===view.tableName&&entry.viewId===view.viewId&&matches(entry.ids)
  }
  function rejectBatch(journal:DataSet['saveJournal'],view:DataView,source:BlueprintSaveReceipt['source']){
    if(!matchesRejection(journal,view))throw Error('未应用回执与原批节点不符')
    batchId=null
    rejectedBatchId=journal.batchId
    receive(Object.freeze({projectId,source,state:'not-applied',rejectedNodeIds}))
  }
  const isPending=(view:DataView)=>view.hasUnconfirmedSave
  async function observe(view:DataView,ids:ReadonlyArray<string|number>,save:Save) {
    const ds=view.dataSet
    if (dispatched||!original.has(view)||!matches(ids)||ds?.getView(view.tableName,view.viewId)!==view||view.hasUnconfirmedSave) {
      throw Error('采纳命令与蓝图原提交范围不符或重复派发')
    }
    dispatched=true
    beforeSave?.()
    const previous=ds.saveJournal.batchId
    const empty=(item:Pick<DataSetSaveChangesViewResult,'createdCount'|'savedCount'|'deletedCount'>)=>
      item.createdCount===0&&item.savedCount===0&&item.deletedCount===0
    let mayReject=true
    try {
      const result=await save()
      const data=result.data
      mayReject=!result.success&&(!data||empty(data)&&data.viewResults.every(empty))
      if (result.success) confirm(readSingleViewSaveReceipt(result.data,view),view,'direct')
      return result
    } finally {
      const journal=ds.saveJournal
      if (journal.batchId!==previous) {
        if (isPending(view)) batchId=journal.batchId
        else if (mayReject&&journal.views[0]?.state==='not-applied') rejectBatch(journal,view,'direct')
      }
    }
  }
  async function verify(view:DataView):Promise<'not-applied'|'unknown'|'confirmed'> {
    const ds=view.dataSet
    const journal=ds?.saveJournal,entry=journal?.views[0]
    if (!ds||!original.has(view)||!batchId||journal?.batchId!==batchId||journal.views.length!==1||
        entry?.state!=='unknown'||entry.tableName!==view.tableName||entry.viewId!==view.viewId||!matches(entry.ids)) {
      throw Error('蓝图原批次或保存日志已变化')
    }
    const result=await ds.verifyViewSave(view,{requireOriginalReceipt:true})
    if (result.journal.batchId!==batchId) throw Error('蓝图核验已离开原批次')
    if (result.settlement==='not-applied') {
      if(result.confirmedViewResults?.length)throw Error('未应用回执与已确认分项冲突')
      rejectBatch(result.journal,view,'verified')
      return 'not-applied'
    }
    if (result.settlement!=='confirmed'||result.journal.currentRecoverableAction!=='none') return 'unknown'
    const applied=result.journal.views[0]
    if (result.journal.views.length!==1||applied?.state!=='applied'||applied.tableName!==view.tableName||
      applied.viewId!==view.viewId||applied.confirmedCount!==count||!matches(applied.ids)) throw Error('原回执与采纳节点不符')
    const items=result.confirmedViewResults
    confirm(items?.length===1?items[0]:undefined,view,'verified')
    return 'confirmed'
  }
  function discardRejectedDraft(view:DataView){
    if(!rejectedBatchId)return 'unresolved'
    const ds=view.dataSet
    if(!ds||!original.has(view)||ds.getView(view.tableName,view.viewId)!==view)return 'retained'
    const journal=ds.saveJournal
    if(journal.batchId!==rejectedBatchId||!matchesRejection(journal,view))return 'retained'
    // DataSet 对整批草稿先核原快照，再按原键撤销。用户已改动时一项也不能丢。
    try {
      ds.discardSaveJournalNotApplied()
      return 'discarded'
    } catch {return 'retained'}
  }
  return Object.freeze({observe,verify,discardRejectedDraft})
}

/** 同一工作区只在本批未决期间保留核验能力，不从节点现值重新创建。 */
export type BlueprintReceiptCheck=Readonly<{
  /** 只在原视图和原节点集合一致时派发一次，回执不全不通知采纳成功。 */
  observe:(view:DataView,ids:ReadonlyArray<string|number>,save:Save)=>ReturnType<DataSet['saveChanges']>
  /** 仅撤销原视图明确未应用且未变的采纳草稿。未证拒绝不动，后到编辑保留并交宿主提示。 */
  discardRejectedDraft:(view:DataView)=>'unresolved'|'retained'|'discarded'
  /** 原批失联后只读查证。已确认、未发生、仍未知必须区分，均不重发。 */
  verify:(view:DataView)=>Promise<'not-applied'|'unknown'|'confirmed'>
}>
