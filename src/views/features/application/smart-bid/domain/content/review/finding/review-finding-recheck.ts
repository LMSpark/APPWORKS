/**
 * @module app:views/features/application/smart-bid/domain/content/review/finding/review-finding-recheck
 * 职责：第44项按原问题版本、整改证据和复核权限固定本次复验决定。
 * 边界：只生成待登记决定，不关闭原问题或代写整改结果。
 * AI用途：核对整改人、复核人、本版证据和豁免凭据，识别失效决定。
 */
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'

/** 复验所属项目与原问题身份。 */
type Scope=Readonly<{projectId:string;findingId:string}>
/** 含对象种类、身份、版本及有效内容摘要的受检目标。 */
export type ReviewFindingTarget=Readonly<{kind:'CONTENT'|'FILE'|'FIELD'|'PACKAGE'|'SUBMISSION'|'VALIDATION';targetId:string;versionRef:string;effectiveHash:string}>
/** 绑定原目标与整改人的现行问题版本。 */
type Finding=Scope&Readonly<{versionRef:string;target:ReviewFindingTarget;remediatorId:string;assertCurrent:()=>void}>
/** 同一问题版下待复核目标的整改证据。 */
type Evidence=Scope&Readonly<{findingVersionRef:string;target:ReviewFindingTarget;evidenceRef:string;assertCurrent:()=>void}>
/** 限定复核人、权限、规则、独立性及豁免依据的处理结论。 */
type Decision=Scope&Readonly<{
 findingVersionRef:string;target:ReviewFindingTarget;reviewerId:string;authorityRef:string;ruleRef:string
 outcome:'UNRESOLVED'|'CORRECTED'|'FALSE_POSITIVE'|'WAIVED';waiverRef:string|null;independenceRequired:boolean;assertCurrent:()=>void
}>
const kinds=['CONTENT','FILE','FIELD','PACKAGE','SUBMISSION','VALIDATION']
const outcomes=['UNRESOLVED','CORRECTED','FALSE_POSITIVE','WAIVED']
const assertTarget=(target:ReviewFindingTarget)=>{
 if(!kinds.includes(target.kind)||![target.targetId,target.versionRef].every(identity)||!/^[a-f0-9]{64}$/u.test(target.effectiveHash))
  throw Error('REVIEW_FINDING_RECHECK_TARGET')
}
const matchesTarget=(a:ReviewFindingTarget,b:ReviewFindingTarget)=>
 a.kind===b.kind&&a.targetId===b.targetId&&a.versionRef===b.versionRef&&a.effectiveHash===b.effectiveHash

/** 按预期问题版追加同一决定，放行须有本版证据且满足独立复核规则。 */
export async function prepareReviewFindingRecheck(request:Scope&Readonly<{expectedFindingVersion:string;requestKey:string}>,
 source:Readonly<{finding:Finding;decision:Decision;evidence:Evidence}>){
 const {finding,decision,evidence}=source,{projectId,findingId,expectedFindingVersion,requestKey}=request
 const assertSources=()=>{finding.assertCurrent();decision.assertCurrent();evidence.assertCurrent()}
 assertSources()
 if(![projectId,findingId,expectedFindingVersion,requestKey,finding.remediatorId,decision.reviewerId,decision.authorityRef,
  decision.ruleRef,evidence.evidenceRef].every(identity)||
  [finding,decision,evidence].some(item=>item.projectId!==projectId||item.findingId!==findingId)||
  [finding.versionRef,decision.findingVersionRef,evidence.findingVersionRef].some(version=>version!==expectedFindingVersion))
  throw Error('REVIEW_FINDING_RECHECK_SCOPE')
 const original=finding.target,checked=decision.target
 for(const target of [original,checked,evidence.target])assertTarget(target)
 if(original.kind!==checked.kind||original.targetId!==checked.targetId||!matchesTarget(checked,evidence.target))
  throw Error('REVIEW_FINDING_RECHECK_TARGET')
 const {outcome,waiverRef,independenceRequired}=decision
 if(!outcomes.includes(outcome)||typeof independenceRequired!=='boolean'||
  (independenceRequired&&decision.reviewerId===finding.remediatorId)||
  (outcome==='WAIVED'?!identity(waiverRef):waiverRef!==null))
  throw Error('REVIEW_FINDING_RECHECK_DECISION')
 const record=Object.freeze({projectId,findingId,expectedFindingVersion,requestKey,originalTarget:Object.freeze({...original}),
  checkedTarget:Object.freeze({...checked}),outcome,waiverRef,independenceRequired,evidenceRef:evidence.evidenceRef,
  reviewerId:decision.reviewerId,authorityRef:decision.authorityRef,ruleRef:decision.ruleRef})
 const {remediatorId}=finding
 const assertCurrent=()=>{
  assertSources()
  if(source.finding!==finding||source.decision!==decision||source.evidence!==evidence||
   request.requestKey!==requestKey||request.expectedFindingVersion!==expectedFindingVersion||
   [request,finding,decision,evidence].some(item=>item.projectId!==projectId||item.findingId!==findingId)||
   finding.versionRef!==expectedFindingVersion||finding.remediatorId!==remediatorId||
   decision.findingVersionRef!==expectedFindingVersion||evidence.findingVersionRef!==expectedFindingVersion||
   !matchesTarget(finding.target,record.originalTarget)||!matchesTarget(decision.target,record.checkedTarget)||
   !matchesTarget(evidence.target,record.checkedTarget)||evidence.evidenceRef!==record.evidenceRef||
   decision.reviewerId!==record.reviewerId||decision.authorityRef!==record.authorityRef||decision.ruleRef!==record.ruleRef||
   decision.outcome!==outcome||decision.waiverRef!==waiverRef||decision.independenceRequired!==independenceRequired)
   throw Error('REVIEW_FINDING_RECHECK_STALE')
 }
 const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.review-finding-recheck/1',record]))
 assertCurrent()
 return Object.freeze({record,requestDigest,assertCurrent})
}
