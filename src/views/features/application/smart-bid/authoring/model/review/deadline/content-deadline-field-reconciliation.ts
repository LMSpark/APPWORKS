/**
 * @module app:views/features/application/smart-bid/authoring/model/review/deadline/content-deadline-field-reconciliation
 * 职责：给动作54已核截止批次关联同批平台栏回读及批准值比较。
 * 边界：栏位比对不改变送达、实件装入、开启或准入结论。
 * AI用途：按义务找到同批提交值并与原批准值比较。
 */
import type {reconcileSubmissionDeadline} from '@/views/features/application/smart-bid/domain/content/review/submission-reconciliation'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {readSubmittedPlatformFields} from '../content-platform-field-review'

/** 已完成渠道截止核对的结果，限定栏位比较批次。 */
type Deadline=ReturnType<typeof reconcileSubmissionDeadline>
/** 同次接收回执覆盖的已提交栏位读取结果。 */
type Batch=Awaited<ReturnType<typeof readSubmittedPlatformFields>>
/** 按义务、分工和栏位标识对齐本批实填值。 */
type Field=Readonly<{
  /** 定位原始履约要求，供核对交付覆盖范围。 */
  obligationId:string;
  /** 定位本次责任分派，核对应答和任务的归属。 */
  assignmentId:string;
  /** 在所属模型内定位目标字段的标识。 */
  fieldId:string
}>
const key=(attemptRef:string,assignmentId:string,fieldId:string)=>JSON.stringify([attemptRef,assignmentId,fieldId])

/** 只沿截止有效批次匹配原栏位；已有送达但缺同批值时保持待核。 */
export function reconcileDeadlineFieldValues(source:Readonly<{
 projectId:string;deadline:Deadline;requiredFields:readonly Field[];assertCurrent:()=>void
}>,batches:readonly Batch[]){
 const proofs=[...batches]
 const assertCurrent=()=>{source.assertCurrent();for(const batch of proofs)batch.assertCurrent()}
 assertCurrent()
 const obligations=new Set(source.deadline.items.map(item=>item.obligationId)),seen=new Set<string>()
 for(const {obligationId,assignmentId,fieldId} of source.requiredFields){
  const binding=JSON.stringify([obligationId,assignmentId,fieldId])
  if(!obligations.has(obligationId)||!identity(assignmentId)||!identity(fieldId)||seen.has(binding))
   throw Error('SUBMISSION_FIELD_RECONCILIATION_SCOPE')
  seen.add(binding)
 }
 const observations=new Map<string,{receiptRef:string;result:Batch['results'][number]}>()
 for(const batch of proofs){
  if(batch.projectId!==source.projectId||![batch.attemptRef,batch.receiptRef].every(identity))throw Error('SUBMISSION_FIELD_RECONCILIATION_SCOPE')
  for(const result of batch.results){
   const compared=result.state==='MATCHED'||result.state==='MISMATCHED'
   if(result.attemptRef!==batch.attemptRef||result.expectedStage!=='SUBMITTED'||
    ![result.assignmentId,result.fieldId,result.observationRef].every(identity)||
    (compared&&(result.observedStage!=='SUBMITTED'||result.receiptRef!==batch.receiptRef)))
    throw Error('SUBMISSION_FIELD_RECONCILIATION_SCOPE')
   const id=key(batch.attemptRef,result.assignmentId,result.fieldId)
   if(observations.has(id))throw Error('SUBMISSION_FIELD_RECONCILIATION_SCOPE')
   observations.set(id,{receiptRef:batch.receiptRef,result})
  }
 }
 const items=source.deadline.items.map(item=>{
  const fields=source.requiredFields.filter(field=>field.obligationId===item.obligationId).map(({assignmentId,fieldId})=>{
   const evidence=item.state==='EFFECTIVE_ATTEMPT'&&item.attemptRef!==null?
    observations.get(key(item.attemptRef,assignmentId,fieldId)):undefined
   const state=evidence?.result.state==='MATCHED'?'MATCHED':evidence?.result.state==='MISMATCHED'?'MISMATCHED':'PENDING'
   return Object.freeze({assignmentId,fieldId,state,observationRef:evidence?.result.observationRef??null,receiptRef:state==='PENDING'?null:evidence?.receiptRef??null})
  })
  return Object.freeze({...item,fields:Object.freeze(fields)})
 })
 assertCurrent()
 return Object.freeze({cutoffAt:source.deadline.cutoffAt,knownAt:source.deadline.knownAt,items:Object.freeze(items),assertCurrent})
}
