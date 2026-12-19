/**
 * @module app:views/features/application/smart-bid/domain/content/references/response/response-review
 * 职责：动作37核对原拟答、本次复核位置及其证明和验证引用。
 * 边界：不以整稿通过代替逐位置核验。
 * AI用途：核对内容摘要及需额外验证的位置。
 */
import type {prepareResponseDraft} from './response-draft'
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'

/** 经任务和引用检查的原拟答结果。 */
type Draft=ReturnType<typeof prepareResponseDraft>
/** 绑定内容摘要和人工智能验证要求的复核位置。 */
type Position=Readonly<{
  /** 定位本次核验所关联的原始位置。 */
  positionRef:string;
  /** 用于核对提交内容与复核内容的摘要。 */
  contentHash:string;
  /** 标记该项内容是否仍需核验智能生成结果。 */
  requiresAiVerification:boolean
}>
/** 对应本版位置的复核结论及验证凭据。 */
type Check=Pick<Position,'positionRef'|'contentHash'>&Readonly<{
 /** 标记本次提交或移交是否已被受理。 */
 accepted:boolean;
   /** 指向本次审查结论的原记录。 */
   reviewRef:string;
   /** 定位智能生成内容的专项核验记录。 */
   aiVerificationRef:string|null;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

/** 明确复核的每个位置须关联本版原文及证据，制件后位置另列。 */
export async function reviewResponseDraft(draft:Draft,source:Readonly<{
 draftHash:string;reviewerRef:string;ruleVersionRef:string
 deviation:'NONE'|'POSITIVE'|'NEGATIVE'|null;deviationAllowed:boolean
 positions:readonly Position[];checks:readonly Check[];deferredPositionRefs:readonly string[];assertCurrent:()=>void
}>){
 const checks=source.checks.map(check=>({...check}))
 const assertSource=()=>{draft.assertCurrent();source.assertCurrent();for(const check of checks)check.assertCurrent()}
 assertSource()
 const positionsInput=source.positions.map(position=>({...position}))
 const deferredPositionRefs=Object.freeze([...source.deferredPositionRefs].sort())
 const {reviewerRef,ruleVersionRef,deviation,deviationAllowed,draftHash:expectedDraftHash}=source
 const {assertCurrent:_proof,...document}=draft
 const documentText=canonicalSnapshotValue(document)
 const assertCurrent=()=>{
  assertSource()
  if(canonicalSnapshotValue(document)!==documentText)throw Error('BID_RESPONSE_REVIEW_VERSION')
 }
 const [draftHash,bodyHash]=await Promise.all([
  hashCanonicalSnapshotText(documentText),
  'chapterId' in draft.body?null:hashCanonicalSnapshotText(canonicalSnapshotValue(draft.body)),
 ])
 assertCurrent()
 if(draftHash!==expectedDraftHash||![reviewerRef,ruleVersionRef].every(identity)||
  (deviation!==null&&(!deviationAllowed||!['NONE','POSITIVE','NEGATIVE'].includes(deviation))))
  throw Error('BID_RESPONSE_REVIEW_SCOPE')
 const positions=new Map(positionsInput.map(item=>[item.positionRef,item]))
 if(!positions.size||positions.size!==positionsInput.length||positionsInput.some(item=>
  !identity(item.positionRef)||!/^[a-f0-9]{64}$/u.test(item.contentHash)||typeof item.requiresAiVerification!=='boolean')||
  deferredPositionRefs.some(ref=>positions.has(ref))||!deferredPositionRefs.every(identity)||new Set(deferredPositionRefs).size!==deferredPositionRefs.length)
  throw Error('BID_RESPONSE_REVIEW_POSITIONS')
 if(bodyHash!==null&&positions.get(draft.targetRef)?.contentHash!==bodyHash)throw Error('BID_RESPONSE_REVIEW_VERSION')
 const byPosition=new Map<string,Check>()
 for(const check of checks){
  const position=positions.get(check.positionRef)
  if(!position||byPosition.has(check.positionRef)||check.contentHash!==position.contentHash||!identity(check.reviewRef)||
   typeof check.accepted!=='boolean'||(check.aiVerificationRef!==null&&!identity(check.aiVerificationRef)))
   throw Error('BID_RESPONSE_REVIEW_EVIDENCE')
  byPosition.set(check.positionRef,check)
 }
 positionsInput.sort((left,right)=>left.positionRef<right.positionRef?-1:left.positionRef>right.positionRef?1:0)
 const results=Object.freeze(positionsInput.map(position=>{
  const check=byPosition.get(position.positionRef)
  const verified=check?.accepted===true&&(!position.requiresAiVerification||check.aiVerificationRef!==null)
  return Object.freeze({positionRef:position.positionRef,contentHash:position.contentHash,verified,reviewRef:check?.reviewRef??null,
   aiVerificationRef:check?.aiVerificationRef??null})
 }))
 const verified=results.every(item=>item.verified)
 // 待核快照不随迟到决定升级。已核快照交给编制时，原决定和待核范围必须仍有效。
 const assertReview=()=>{
  assertCurrent()
  if(!verified)return
  if(source.draftHash!==expectedDraftHash||source.reviewerRef!==reviewerRef||source.ruleVersionRef!==ruleVersionRef||
   source.deviation!==deviation||source.deviationAllowed!==deviationAllowed||
   source.positions.length!==positions.size||source.checks.length!==byPosition.size||
   new Set(source.positions.map(item=>item.positionRef)).size!==positions.size||
   new Set(source.checks.map(item=>item.positionRef)).size!==byPosition.size||
   source.positions.some(item=>{
    const original=positions.get(item.positionRef)
    return original?.contentHash!==item.contentHash||item.requiresAiVerification!==original.requiresAiVerification
   })||source.checks.some(item=>{
    const original=byPosition.get(item.positionRef)
    return original?.assertCurrent!==item.assertCurrent||item.accepted!==original.accepted||
     item.contentHash!==original.contentHash||item.reviewRef!==original.reviewRef||item.aiVerificationRef!==original.aiVerificationRef
   })||source.deferredPositionRefs.length!==deferredPositionRefs.length||
   [...source.deferredPositionRefs].sort().some((ref,index)=>ref!==deferredPositionRefs[index]))
   throw Error('BID_RESPONSE_REVIEW_STALE')
 }
 assertReview()
 return Object.freeze({draftHash,assignmentId:draft.assignmentId,targetRef:draft.targetRef,
  reviewerRef,ruleVersionRef,verified,deviation,positions:results,
  deferredPositionRefs,assertCurrent:assertReview})
}

/** 候选只取同分工、同落点的已核拟答，仍携带制件后待核位置。 */
export async function readReviewedResponseForCandidate(
 target:Readonly<{projectId:string;baselineId:string;assignmentId:string;targetRef:string}>,
 draft:Draft,review:Awaited<ReturnType<typeof reviewResponseDraft>>,
){
 const {projectId,baselineId,assignmentId,targetRef}=target
 const assertCurrent=()=>{
  draft.assertCurrent()
  review.assertCurrent()
  if(target.projectId!==projectId||target.baselineId!==baselineId||target.assignmentId!==assignmentId||target.targetRef!==targetRef)
   throw Error('BID_RESPONSE_CANDIDATE_SCOPE')
 }
 assertCurrent()
 if(draft.projectId!==target.projectId||draft.baselineId!==target.baselineId||
  draft.assignmentId!==target.assignmentId||draft.targetRef!==target.targetRef||
  review.assignmentId!==target.assignmentId||review.targetRef!==target.targetRef||!review.verified)
  throw Error('BID_RESPONSE_CANDIDATE_SCOPE')
 const {assertCurrent:_proof,...record}=draft
 const snapshot=structuredClone(record)
 const snapshotText=canonicalSnapshotValue(snapshot)
 const reviewRecord=Object.freeze({draftHash:review.draftHash,reviewerRef:review.reviewerRef,
  ruleVersionRef:review.ruleVersionRef,deviation:review.deviation,positions:review.positions,
  deferredPositionRefs:review.deferredPositionRefs})
 const [draftHash,reviewHash]=await Promise.all([
  hashCanonicalSnapshotText(snapshotText),
  hashCanonicalSnapshotText(canonicalSnapshotValue(reviewRecord)),
 ])
 if(draftHash!==review.draftHash)
  throw Error('BID_RESPONSE_CANDIDATE_VERSION')
 assertCurrent()
 return Object.freeze({response:snapshot,draftHash,reviewHash,reviewRecord,deviation:review.deviation,
  reviewedPositions:review.positions,deferredPositionRefs:review.deferredPositionRefs,assertCurrent:()=>{
   assertCurrent()
   if(canonicalSnapshotValue(snapshot)!==snapshotText)throw Error('BID_RESPONSE_CANDIDATE_VERSION')
  }})
}
