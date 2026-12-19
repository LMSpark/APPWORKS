/**
 * @module app:views/features/application/smart-bid/domain/content/review/finding/review-finding-registration
 * 职责：第43项固定原对象、检查覆盖和多份问题观察。
 * 边界：构造待登记 JSON，未执行检查与空查询不产生检查覆盖。
 * AI用途：按对象版本、位置与问题代码归集观察，区分仅覆盖和问题登记。
 */
import {readDecisionTime} from '../../decision-time'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import type {ReviewFindingTarget} from './review-finding-recheck'

/** 指定项目、原请求键与受检对象版本的登记输入。 */
type Request=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
  /** 用于关联本次请求、回执和独立复核的正式键。 */
  requestKey:string;
    /** 本次操作需按原始身份精确匹配的对象。 */
    target:ReviewFindingTarget
  }>
/** 同一受检位置和问题代码下的单份证据。 */
type Observation=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 本次操作需按原始身份精确匹配的对象。 */
   target:ReviewFindingTarget;
   /** 定位本次核验所关联的原始位置。 */
   positionRef:string;
   /** 用于区分问题或结果的业务码。 */
   code:string;
   /** 定位支撑本次结论的证据材料。 */
   evidenceRef:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 问题身份、位置、严重性及可选整改人。 */
type Finding=Readonly<{
 /** 精确定位需要跟踪的检查问题。 */
 findingId:string;
   /** 定位本次核验所关联的原始位置。 */
   positionRef:string;
   /** 用于区分问题或结果的业务码。 */
   code:string;
   /** 区分问题对使用或交付造成的影响程度。 */
   severity:'BLOCK'|'CONFIRM'|'HINT';
   /** 标识负责修正当前问题的人员。 */
   remediatorId:string|null
}>
/** 已完成检查的规则、权限、时间与问题观察集合。 */
type Source=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 本次操作需按原始身份精确匹配的对象。 */
   target:ReviewFindingTarget;
   /** 定位本次检查所对应的原记录。 */
   checkRef:string;
   /** 定位本次核查实际采用的业务规则。 */
   ruleRef:string;
   /** 指向应独立核验的授权依据，仅持有引用不能放行。 */
   authorityRef:string
 /** 标识本次独立复核的人员。 */
 reviewerId:string;
   /** 本次核验实际发生的时间。 */
   checkedAt:string;
   /** 本项检查要求处理的具体问题。 */
   finding:Finding|null;
   /** 支撑结论的实际观察结果。 */
   observations:readonly Observation[];
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
const kinds=['CONTENT','FILE','FIELD','PACKAGE','SUBMISSION','VALIDATION']
const sameTarget=(a:ReviewFindingTarget,b:ReviewFindingTarget)=>
 a.kind===b.kind&&a.targetId===b.targetId&&a.versionRef===b.versionRef&&a.effectiveHash===b.effectiveHash

/** 问题观察须落在同一版的位置和规则差异；有原检查凭据才可登记仅覆盖。 */
export async function prepareReviewFindingRegistration(request:Request,source:Source){
 const {projectId,requestKey,target}=request,{checkRef,ruleRef,authorityRef,reviewerId,checkedAt}=source
 const observations=[...source.observations]
 const assertSources=()=>{source.assertCurrent();for(const observation of observations)observation.assertCurrent()}
 assertSources()
 const error='REVIEW_FINDING_REGISTRATION_SCOPE'
 if(projectId!==source.projectId||!sameTarget(target,source.target)||!kinds.includes(target.kind)||
  ![projectId,requestKey,target.targetId,target.versionRef,checkRef,ruleRef,authorityRef,reviewerId].every(identity)||
  !/^[a-f0-9]{64}$/u.test(target.effectiveHash)||readDecisionTime(checkedAt)===undefined)
  throw Error(error)
 const finding=source.finding===null?null:Object.freeze({...source.finding})
 if(finding&&(![finding.findingId,finding.positionRef,finding.code].every(identity)||
  !['BLOCK','CONFIRM','HINT'].includes(finding.severity)||(finding.remediatorId!==null&&!identity(finding.remediatorId))))throw Error(error)
 if((finding===null)!==(observations.length===0))throw Error(error)
 const evidenceRefs=new Set<string>()
 for(const observation of observations){
  if(!finding||observation.projectId!==projectId||!sameTarget(observation.target,target)||
   observation.positionRef!==finding.positionRef||observation.code!==finding.code||!identity(observation.evidenceRef))throw Error(error)
  evidenceRefs.add(observation.evidenceRef)
 }
 const record=Object.freeze({projectId,requestKey,target:Object.freeze({...target}),checkRef,ruleRef,authorityRef,reviewerId,
  checkedAt,finding,evidenceRefs:Object.freeze([...evidenceRefs].sort())})
 const refs=observations.map(item=>item.evidenceRef)
 const assertCurrent=()=>{
  assertSources()
  if(request.projectId!==projectId||request.requestKey!==requestKey||!sameTarget(request.target,record.target)||
   source.projectId!==projectId||!sameTarget(source.target,record.target)||source.checkRef!==checkRef||
   source.ruleRef!==ruleRef||source.authorityRef!==authorityRef||source.reviewerId!==reviewerId||source.checkedAt!==checkedAt||
   canonicalSnapshotValue(source.finding)!==canonicalSnapshotValue(finding)||source.observations.length!==observations.length||
   observations.some((item,i)=>source.observations[i]!==item||item.projectId!==projectId||!sameTarget(item.target,record.target)||
    item.positionRef!==finding?.positionRef||item.code!==finding.code||item.evidenceRef!==refs[i]))
   throw Error('REVIEW_FINDING_REGISTRATION_STALE')
 }
 const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.review-finding-registration/1',record]))
 assertCurrent()
 return Object.freeze({record,requestDigest,assertCurrent})
}
