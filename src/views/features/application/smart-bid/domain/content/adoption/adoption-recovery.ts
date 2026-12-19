/**
 * @module app:views/features/application/smart-bid/domain/content/adoption/adoption-recovery
 * 职责：将原采用请求、结果观察及原责任域凭据配对。
 * 边界：纯核对，不查询、不写入。观察与凭据应由同一权威业务域读取。
 * AI用途：区分已采用、已证实未提交和缺证据，独立列明缺少的提交检查。
 */
import {snapshotReferenceIdentity} from '../references/snapshot-reference-values'

/** 用项目、候选修订、预演引用及原请求键和摘要定位一次采用。 */
type AdoptionRequest=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 定位本次预览或采纳的候选修订，独立于当前正式版本。 */
   candidateRevisionId:string;
   /** 用于关联本次请求、回执和独立复核的正式键。 */
   requestKey:string;
   /** 用于确认核验对象与原请求内容一致的摘要。 */
   requestDigest:string;
     /** 将用户看到的预览与后续采纳请求配对。 */
     previewRef:string
}>
/** 区分已提交、已证实未提交与尚待查证的结果。 */
type Effect='COMMITTED'|'NOT_COMMITTED'|'UNKNOWN'
/** 原责任域报告的采用状态及其结果凭据引用。 */
type Observation=AdoptionRequest&Readonly<{
  /** 本次动作会对已有内容产生的影响。 */
  effect:Effect;
  /** 定位能够证明处理结果的材料。 */
  resultEvidenceRef?:string
}>
/** 已经从原业务域取得的事实投影。终结凭据含同笔请求的旧执行许可失效依据。 */
type Evidence=AdoptionRequest&Readonly<{
  /** 定位能够证明处理结果的材料。 */
  resultEvidenceRef:string
}>&(
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'COMMITTED';adoptionRef:string;mergeRevisionId:string;commitCheckRef?:string}>
 |Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'NOT_COMMITTED';executionFenceRef:string}>
)
/** 给出原采用结论及缺失证据，区分终结未提交和已提交但缺检查记录。 */
type Recovery=Readonly<
 {
   /** 本次动作会对已有内容产生的影响。 */
   effect:'UNKNOWN';
   /** 本次核对未能取得的必要对象。 */
   missing:ReadonlyArray<'ORIGINAL_RESULT'|'RESULT_EVIDENCE'>
 }
 |{
   /** 本次动作会对已有内容产生的影响。 */
   effect:'NOT_COMMITTED';resultEvidenceRef:string;executionFenceRef:string;
   /** 本次核对未能取得的必要对象。 */
   missing:readonly []
 }
 |{
   /** 本次动作会对已有内容产生的影响。 */
   effect:'COMMITTED';resultEvidenceRef:string;adoptionRef:string;mergeRevisionId:string;commitCheckRef?:string;
   /** 本次核对未能取得的必要对象。 */
   missing:ReadonlyArray<'COMMIT_CHECK'>
 }
>
const identityFields=['projectId','candidateRevisionId','requestKey','requestDigest','previewRef'] as const
function sameRequest(expected:AdoptionRequest,actual:AdoptionRequest):boolean{
 return identityFields.every(field=>expected[field]===actual[field])
}

/** 当前头不参与旧采用事实认定；未取到原凭据时不得用观察状态推定终态。 */
export function inspectAdoptionRecovery(request:AdoptionRequest,observation:Observation|null,evidence:Evidence|null):Recovery{
 if(!identityFields.every(field=>snapshotReferenceIdentity(request[field])))throw Error('ADOPTION_RECOVERY_REQUEST_REQUIRED')
 if(observation===null)return {effect:'UNKNOWN',missing:['ORIGINAL_RESULT']}
 if(!sameRequest(request,observation))throw Error('ADOPTION_RECOVERY_REQUEST_MISMATCH')
 if(!['COMMITTED','NOT_COMMITTED'].includes(observation.effect)||evidence===null||!sameRequest(request,evidence)||evidence.kind!==observation.effect||
  !snapshotReferenceIdentity(evidence.resultEvidenceRef)||evidence.resultEvidenceRef!==observation.resultEvidenceRef)
  return {effect:'UNKNOWN',missing:['RESULT_EVIDENCE']}
 const {resultEvidenceRef}=evidence
 if(evidence.kind==='NOT_COMMITTED'){
  if(!snapshotReferenceIdentity(evidence.executionFenceRef))return {effect:'UNKNOWN',missing:['RESULT_EVIDENCE']}
  return {effect:evidence.kind,resultEvidenceRef,executionFenceRef:evidence.executionFenceRef,missing:[]}
 }
 const {adoptionRef,mergeRevisionId,commitCheckRef}=evidence
 if(!snapshotReferenceIdentity(adoptionRef)||!snapshotReferenceIdentity(mergeRevisionId))return {effect:'UNKNOWN',missing:['RESULT_EVIDENCE']}
 return {effect:evidence.kind,resultEvidenceRef,adoptionRef,mergeRevisionId,
  ...(snapshotReferenceIdentity(commitCheckRef)?{commitCheckRef,missing:[]}:{missing:['COMMIT_CHECK']})}
}
