/**
 * @module app:views/features/application/smart-bid/authoring/model/review/content-approval-coverage
 * 职责：按原判定记录将批准映射到实际审定的文件和平台栏。
 * 边界：判定读取方核批准时的授权、原范围及结果；本函数不推断整标批准涵盖哪些事项。
 * AI用途：核实判定轨迹与批准生效摘要后，按实件和栏位逐项对账。
 */
import {snapshotReferenceFields,snapshotReferenceIdentity,visitSnapshotReferences} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {readContentApproval} from './content-approval-reader'

/** 按原批准键回读的审定记录，供核对判定来源。 */
type OriginalApproval=Awaited<ReturnType<typeof readContentApproval>>
/** 固定修订、授权、判定轨迹及批准目标，使用前须重核有效性。 */
type OriginalDecision=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
   revisionId:string;
   /** 定位本次动作所依据的审批记录。 */
   approvalRef:string;
   /** 指向应独立核验的授权依据，仅持有引用不能放行。 */
   authorityRef:string;
   /** 追溯原始决定及其产生过程。 */
   decisionTraceRef:string;
   /** 核对获批内容是否与实际采用内容一致的摘要。 */
   approvalEffectiveHash:string;
   /** 原审批明确覆盖的操作目标。 */
   approvedTargets:unknown
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>

/** 沿同一原批准和判定引用读取精确已批准范围。 */
export async function readApprovalCoverageEvidence(approval:OriginalApproval,
 readDecision:(ref:string)=>Promise<OriginalDecision>){
 approval.assertCurrent()
 const decision=await readDecision(approval.decisionTraceRef)
 const assertCurrent=()=>{approval.assertCurrent();decision.assertCurrent()}
 assertCurrent()
 if(decision.projectId!==approval.projectId||decision.revisionId!==approval.revisionId||decision.approvalRef!==approval.approvalRef||
  decision.authorityRef!==approval.authorityRef||decision.decisionTraceRef!==approval.decisionTraceRef||
  decision.approvalEffectiveHash!==approval.effectiveHash)throw Error('CONTENT_APPROVAL_TRACE_MISMATCH')
 const evidence:Array<Readonly<{kind:'FILE'|'FIELD';targetId:string;effectiveHash:string;versionHash:string;approvalRef:string}>>=[],seen=new Set<string>()
 const error='CONTENT_APPROVAL_TRACE_SCOPE'
 visitSnapshotReferences(decision.approvedTargets,item=>{
  const {kind,targetId,effectiveHash,versionHash}=snapshotReferenceFields(item,['kind','targetId','effectiveHash','versionHash'],error)
  if((kind!=='FILE'&&kind!=='FIELD')||!snapshotReferenceIdentity(targetId)||typeof effectiveHash!=='string'||
   !/^[a-f0-9]{64}$/u.test(effectiveHash)||typeof versionHash!=='string'||!/^[a-f0-9]{64}$/u.test(versionHash)||
   kind==='FIELD'&&approval.scope!=='PROJECT')throw Error(error)
  const key=JSON.stringify([kind,targetId])
  if(seen.has(key))throw Error(error)
  seen.add(key)
  evidence.push(Object.freeze({kind,targetId,effectiveHash,versionHash,approvalRef:approval.approvalRef}))
 },error)
 return Object.freeze({
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:approval.projectId,
     /** 支撑本次结论的原始材料与回执。 */
     evidence:Object.freeze(evidence),
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent})
}
