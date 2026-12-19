/**
 * @module app:views/features/application/smart-bid/authoring/model/review/deadline/content-deadline-reconciliation
 * 职责：动作54在同一截止判断中逐义务合并同批文件和平台栏。
 * 边界：只读原证据，不据内容一致推断送达、开启或准入，不持久化。
 * AI用途：将同一截止批次的实件与栏位比较结果交给复核人。
 */
import {reconcileDeadlineFieldValues} from './content-deadline-field-reconciliation'
import {reconcileDeadlinePackageMembers} from './content-deadline-package-reconciliation'
import {reconcileSubmissionReceiptEffects} from '@/views/features/application/smart-bid/domain/content/review/submission/submission-receipt-effects'
import {projectSubmissionOpeningDisposition} from '@/views/features/application/smart-bid/domain/content/review/submission/submission-opening-disposition'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {prepareTenderFollowupNotice} from '@/views/features/application/smart-bid/domain/content/references/followup/tender-followup-notice'

/**
 * 提供同批已提交栏位与批准值的比较输入。
 * @property projectId 定位本次投标业务项目，独立于承载页面的应用标识。
 * @property deadline 判断当前操作是否还在时限内的截止点。
 * @property requiredFields 本次校验必须覆盖的字段集合。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 */
type FieldSource=Parameters<typeof reconcileDeadlineFieldValues>[0]
/**
 * 提供同批实包、原办理及成员位置的核对输入。
 * @property projectId 定位本次投标业务项目，独立于承载页面的应用标识。
 * @property deadline 判断当前操作是否还在时限内的截止点。
 * @property requiredMembers 交付规则要求齐备的成员集合。
 * @property links 记录交付要求与实际成员的对应关系。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 */
type PackageSource=Parameters<typeof reconcileDeadlinePackageMembers>[0]

/** 来件中的包引用只在已核截止组合唯一指出原实包时配对。 */
export function matchFollowupNoticeToDeadlinePackage(notice:Readonly<{
 record:Pick<Awaited<ReturnType<typeof prepareTenderFollowupNotice>>['record'],'projectId'|'lotId'|'roundId'|'subjectId'|'originalObjectRef'>
 assertCurrent:()=>void
}>,
 delivery:ReturnType<typeof reconcileDeadlineDelivery>){
 const assertCurrent=()=>{notice.assertCurrent();delivery.assertCurrent()}
 assertCurrent()
 const {projectId,lotId,roundId,subjectId,originalObjectRef}=notice.record
 if(projectId!==delivery.scope.projectId||lotId!==delivery.scope.lotId||roundId!==delivery.roundId||subjectId!==delivery.scope.subjectId)
  throw Error('TENDER_FOLLOWUP_DEADLINE_SCOPE')
 const candidates=delivery.packageChecks.filter(pack=>pack.packageId===originalObjectRef)
 const original=candidates.length===1?candidates[0]:undefined
 return Object.freeze({notice,objectState:original?'IDENTIFIED' as const:'PENDING_PAIR' as const,
  original:original?Object.freeze({packageId:original.packageId,packageHash:original.packageHash,attemptRef:original.attemptRef}):null,
  assertCurrent})
}

/** 后续开启和准入只附在同一批次及原包，原截止时点和结论仍可独立读取。 */
export function attachDeadlinePackageDisposition(delivery:ReturnType<typeof reconcileDeadlineDelivery>,
 binding:Parameters<typeof projectSubmissionOpeningDisposition>[0]&Readonly<{packageHash:string;assertCurrent:()=>void}>,
 source:Parameters<typeof projectSubmissionOpeningDisposition>[1]){
 delivery.assertCurrent()
 binding.assertCurrent()
 const {projectId,lotId,roundId,attemptRef,objectRef,packageHash}=binding
 if(projectId!==delivery.scope.projectId||lotId!==delivery.scope.lotId||roundId!==delivery.roundId||
  !delivery.packageChecks.some(pack=>pack.attemptRef===attemptRef&&pack.packageId===objectRef&&pack.packageHash===packageHash))
  throw Error('SUBMISSION_DEADLINE_DISPOSITION_SCOPE')
 const disposition=projectSubmissionOpeningDisposition({projectId,lotId,roundId,attemptRef,objectRef},source)
 const assertCurrent=()=>{
  delivery.assertCurrent()
  binding.assertCurrent()
  disposition.assertCurrent()
  if(binding.projectId!==projectId||binding.lotId!==lotId||binding.roundId!==roundId||
   binding.attemptRef!==attemptRef||binding.objectRef!==objectRef||binding.packageHash!==packageHash)
   throw Error('SUBMISSION_DEADLINE_DISPOSITION_SCOPE')
 }
 assertCurrent()
 return Object.freeze({delivery,disposition,assertCurrent})
}

/** 用同一次规则核验所得的截止结论选择内容证据，保留结论所用原回执。 */
export function reconcileDeadlineDelivery(input:Parameters<typeof reconcileSubmissionReceiptEffects>[0]&Readonly<{roundId:string}>,
 receipts:Parameters<typeof reconcileSubmissionReceiptEffects>[1],
 options:Readonly<{contents:Omit<FieldSource&PackageSource,'deadline'>;proofs:Parameters<typeof reconcileDeadlineContents>[1]}>){
 const {contents,proofs}=options
 contents.assertCurrent()
 if(contents.projectId!==receipts.scope.projectId||!identity(input.roundId))throw Error('SUBMISSION_DEADLINE_CONTENT_SCOPE')
 const deadline=reconcileSubmissionReceiptEffects(input,receipts)
 const assertCurrent=()=>{contents.assertCurrent();deadline.assertCurrent()}
 const result=reconcileDeadlineContents({...contents,deadline,assertCurrent},proofs)
 return Object.freeze({...result,scope:deadline.scope,roundId:input.roundId,evidence:deadline.evidence,receiptReview:deadline.receiptReview})
}

/** 文件或平台栏任一应交落点未核实，整项内容仍待核。 */
export function reconcileDeadlineContents(source:FieldSource&PackageSource,inputs:Readonly<{
 packages:Parameters<typeof reconcileDeadlinePackageMembers>[1]
 batches:Parameters<typeof reconcileDeadlineFieldValues>[1]
}>){
 const files=reconcileDeadlinePackageMembers(source,inputs.packages)
 const fields=reconcileDeadlineFieldValues(source,inputs.batches)
 const byObligation=new Map(fields.items.map(item=>[item.obligationId,item.fields]))
 const items=files.items.map(item=>{
  const fieldItems=byObligation.get(item.obligationId)
  if(!fieldItems)throw Error('SUBMISSION_DEADLINE_CONTENT_SCOPE')
  const states=[...item.members.map(member=>member.state),...fieldItems.map(field=>field.state)]
  const contentState=states.includes('MISMATCHED')?'MISMATCHED':
   states.length>0&&states.every(state=>state==='MATCHED')?'MATCHED':'PENDING'
  return Object.freeze({...item,contentState,fields:fieldItems})
 })
 const assertCurrent=()=>{files.assertCurrent();fields.assertCurrent()}
 assertCurrent()
 return Object.freeze({projectId:source.projectId,cutoffAt:files.cutoffAt,knownAt:files.knownAt,
  items:Object.freeze(items),packageChecks:files.packageChecks,assertCurrent})
}
