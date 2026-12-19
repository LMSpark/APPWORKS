/**
 * @module app:views/features/application/smart-bid/domain/content/review/finding/review-finding-recheck
 * 职责：第44项按原问题版本、整改证据和复核权限固定本次复验决定。
 * 边界：只生成待登记决定，不关闭原问题或代写整改结果。
 * AI用途：核对整改人、复核人、本版证据和豁免凭据，识别失效决定。
 */
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'

/** 复验所属项目与原问题身份。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 精确定位需要跟踪的检查问题。 */
    findingId:string
  }>
/** 含对象种类、身份、版本及有效内容摘要的受检目标。 */
export type ReviewFindingTarget=Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'CONTENT'|'FILE'|'FIELD'|'PACKAGE'|'SUBMISSION'|'VALIDATION';
  /** 在当前业务范围内精确定位操作对象。 */
  targetId:string;
  /** 指向本次采用的具体版本。 */
  versionRef:string;
  /** 用于匹配当前实际生效内容的摘要。 */
  effectiveHash:string
}>
/** 绑定原目标与整改人的现行问题版本。 */
type Finding=Scope&Readonly<{
  /** 指向本次采用的具体版本。 */
  versionRef:string;
  /** 本次操作需按原始身份精确匹配的对象。 */
  target:ReviewFindingTarget;
  /** 标识负责修正当前问题的人员。 */
  remediatorId:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 同一问题版下待复核目标的整改证据。 */
type Evidence=Scope&Readonly<{
  /** 核对整改与复核对应的问题版本。 */
  findingVersionRef:string;
  /** 本次操作需按原始身份精确匹配的对象。 */
  target:ReviewFindingTarget;
  /** 定位支撑本次结论的证据材料。 */
  evidenceRef:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 限定复核人、权限、规则、独立性及豁免依据的处理结论。 */
type Decision=Scope&Readonly<{
 /** 核对整改与复核对应的问题版本。 */
 findingVersionRef:string;
   /** 本次操作需按原始身份精确匹配的对象。 */
   target:ReviewFindingTarget;
   /** 标识本次独立复核的人员。 */
   reviewerId:string;
   /** 指向应独立核验的授权依据，仅持有引用不能放行。 */
   authorityRef:string;
   /** 定位本次核查实际采用的业务规则。 */
   ruleRef:string
 /** 记录该项核验或处理的实际结论。 */
 outcome:'UNRESOLVED'|'CORRECTED'|'FALSE_POSITIVE'|'WAIVED';
   /** 关联明确批准的例外处理记录。 */
   waiverRef:string|null;
   /** 标记是否要求复核人与原经办人相互独立。 */
   independenceRequired:boolean;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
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
