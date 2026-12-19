/**
 * @module app:views/features/application/smart-bid/domain/content/adoption/adoption-preflight
 * 职责：依据当前业务观察检查固定预演是否需要重做，并准备匹配的采用请求。
 * 边界：无权威查询、持久化或写入；正式执行仍须同次核头、依据及权限。
 * AI用途：采用前对照当前头、阶段、基线和依据，列明须重做预演的原因。
 */
import {compareAdoptionBasisChecks} from './adoption-basis-checks'
import {prepareAdoptionFromApprovedPreview} from './adoption-request'
import {canonicalSnapshotValue} from '../revision-snapshot-hash'
import {snapshotReferenceIdentity,snapshotReferenceRecord} from '../references/snapshot-reference-values'

/** 预演与当前观察各自提供的阶段、基线和检查依据及有效性证明。 */
type AdoptionBasis=Readonly<{
  /** 定位本次内容生产所处的业务阶段。 */
  stageRef:unknown;
  /** 锁定本次引用、比较和审查所依据的业务基线。 */
  baselineId:string;
  /** 逐项记录本次变更依据的核验情况。 */
  basisChecks:unknown;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 将原请求、固定预演选择和当前项目头交给同次采用检查。 */
type AdoptionPreflight=Readonly<{
 /** 本次需要与回执逐项配对的原请求。 */
 request:unknown
 /** 保存前供逐项比较的内容差异。 */
 preview:AdoptionBasis&Readonly<{selection:unknown}>
 /** 作为差异比较基准的当前生效内容。 */
 current:AdoptionBasis&Readonly<{projectId:string;headRevisionId:string|null}>
}>
/** 标识当前头、阶段、基线或检查依据变化引起的重做原因。 */
type RepreviewReason='HEAD_CHANGED'|'STAGE_CHANGED'|'BASELINE_CHANGED'|'BASIS_CHECKS_CHANGED'

/** 当前依据变化时只报告重做条件，不签发可执行证明。 */
export async function prepareCheckedAdoption({request,preview,current}:AdoptionPreflight){
 const assertSources=()=>{preview.assertCurrent();current.assertCurrent()}
 assertSources()
 const selection=snapshotReferenceRecord(preview.selection,'ADOPTION_PREVIEW_REQUIRED')
 if(!snapshotReferenceIdentity(current.projectId)||selection['projectId']!==current.projectId)
  throw Error('ADOPTION_PREFLIGHT_PROJECT')
 if(!snapshotReferenceIdentity(current.baselineId)||!snapshotReferenceIdentity(preview.baselineId)||
  (current.headRevisionId!==null&&!snapshotReferenceIdentity(current.headRevisionId))||
  current.stageRef===null||preview.stageRef===null)throw Error('ADOPTION_PREFLIGHT_BASIS_REQUIRED')
 const basis=compareAdoptionBasisChecks(preview.basisChecks,current.basisChecks)
 // 两侧同时换版仍可能彼此一致，必须分别与此次预演和实核原值比较。
 const capture=()=>canonicalSnapshotValue([
  preview.selection,preview.stageRef,preview.baselineId,preview.basisChecks,
  current.projectId,current.headRevisionId,current.stageRef,current.baselineId,current.basisChecks,
 ])
 const original=capture()
 const assertBasis=()=>{
  assertSources()
  if(capture()!==original)throw Error('ADOPTION_PREFLIGHT_STALE')
 }
 const reasons:RepreviewReason[]=[]
 if(selection['expectedHead']!==current.headRevisionId)reasons.push('HEAD_CHANGED')
 if(canonicalSnapshotValue(preview.stageRef)!==canonicalSnapshotValue(current.stageRef))reasons.push('STAGE_CHANGED')
 if(preview.baselineId!==current.baselineId)reasons.push('BASELINE_CHANGED')
 if(!basis.matches)reasons.push('BASIS_CHECKS_CHANGED')
 if(reasons.length){
  assertBasis()
  return Object.freeze({status:'REPREVIEW_REQUIRED' as const,reasons:Object.freeze(reasons),basisIssues:basis.issues,assertCurrent:assertBasis})
 }
 const prepared=await prepareAdoptionFromApprovedPreview(request,selection)
 const assertCurrent=()=>{
  assertBasis()
  if(canonicalSnapshotValue(request)!==prepared.canonicalInput)throw Error('ADOPTION_PREFLIGHT_STALE')
 }
 assertCurrent()
 return Object.freeze({status:'PREPARED' as const,request:prepared,requiresAtomicCommitChecks:basis.requiresAtomicCommitChecks,assertCurrent})
}
