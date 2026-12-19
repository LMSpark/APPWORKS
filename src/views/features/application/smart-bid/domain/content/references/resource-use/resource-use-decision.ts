/**
 * @module app:views/features/application/smart-bid/domain/content/references/resource-use/resource-use-decision
 * 职责：第56项绑定来源企业的决定、原件版本和接收方的逐项用途。
 * 边界：准备决定与确认登记分开处理。
 * AI用途：为许可变更和撤销选择原决定及前版。
 */
import {parseDecisionTime} from '../../decision-time'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 收发企业、项目、申请、资源版本和决定链。 */
type Scope=Readonly<{
 /** 定位提供原始材料的企业。 */
 sourceEnterpriseId:string;
   /** 标识被允许接收该内容的企业。 */
   recipientEnterpriseId:string;
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:string;
     /** 追溯本次决定所依据的原申请。 */
     applicationRef:string;
     /** 标识所引用资源的具体版本，禁止按名称代换。 */
     resourceVersionId:string;
     /** 用于串联同一事项各次决定的标识。 */
     decisionChainId:string
}>
/** 许可、拒绝、变更或撤销的办理意图。 */
type Intent='ALLOW'|'DENY'|'CHANGE'|'REVOKE'
/** 指定接收人和用途可用的字段及截止时间。 */
type Use=Readonly<{
  /** 定位本次使用所声明的用途。 */
  purposeId:string;
  /** 明确本次披露或移交的接收对象。 */
  recipientId:string;
  /** 本次操作明确涉及的字段标识集合。 */
  fieldIds:readonly string[];
    /** 相关授权或材料的有效截止时间。 */
    expiresAt:string
  }>
/** 来源企业的决定人、权限依据、生效与知悉时间及用途。 */
type Decision=Scope&Readonly<{
 /** 定位本次操作所依据的正式决定。 */
 decisionRef:string;
   /** 定位作出本次决定的企业。 */
   decisionEnterpriseId:string;
   /** 定位作出业务决定的具体人员。 */
   decisionMakerId:string;
   /** 指向应独立核验的授权依据，仅持有引用不能放行。 */
   authorityRef:string;
   /** 本次申请或操作明确声明的意图。 */
   intent:Intent
 /** 标识该记录实际开始生效的时点。 */
 effectiveAt:string;
   /** 记录该事实何时已知，独立于业务生效时间。 */
   knownAt:string;
   /** 需要逐项检查的材料使用记录。 */
   uses:readonly Use[];
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
export const parseResourceUseTime=(value:string)=>parseDecisionTime(value,'RESOURCE_USE_DECISION_TIME')
const scopeFields=['sourceEnterpriseId','recipientEnterpriseId','projectId','applicationRef','resourceVersionId','decisionChainId'] as const
const useKey=({purposeId,recipientId}:Pick<Use,'purposeId'|'recipientId'>)=>JSON.stringify([purposeId,recipientId])

/** 含原请求键和预期前版的决定登记输入。 */
type DecisionRequest=Scope&Readonly<{
 /** 定位本次操作所依据的正式决定。 */
 decisionRef:string;
   /** 用于关联本次请求、回执和独立复核的正式键。 */
   requestKey:string;
     /** 提交前要求目标仍保持的版本。 */
     expectedVersion:string|null;
     /** 本次申请或操作明确声明的意图。 */
     intent:Intent
}>

/** 登记和使用均核对决定来源、链首或前版、用途和字段范围。 */
export function buildResourceUseRecord(request:DecisionRequest,source:Omit<Decision,'assertCurrent'>){
 const {decisionRef,requestKey,expectedVersion,intent}=request
 const {decisionEnterpriseId,decisionMakerId,authorityRef,effectiveAt,knownAt}=source
 if(scopeFields.some(field=>!identity(request[field])||request[field]!==source[field])||
  ![decisionRef,requestKey,decisionMakerId,authorityRef].every(identity)||
  decisionEnterpriseId!==request.sourceEnterpriseId||decisionRef!==source.decisionRef||intent!==source.intent||
  !['ALLOW','DENY','CHANGE','REVOKE'].includes(intent)||
  (intent==='CHANGE'||intent==='REVOKE'? !identity(expectedVersion):expectedVersion!==null))
  throw Error('RESOURCE_USE_DECISION_SCOPE')
 const effective=parseResourceUseTime(effectiveAt)
 parseResourceUseTime(knownAt)
 const keys=new Set<string>()
 const uses=source.uses.map(({purposeId,recipientId,fieldIds,expiresAt})=>{
  const key=useKey({purposeId,recipientId})
  if(![purposeId,recipientId,...fieldIds].every(identity)||keys.has(key)||!fieldIds.length||
   new Set(fieldIds).size!==fieldIds.length||parseResourceUseTime(expiresAt)<=effective)throw Error('RESOURCE_USE_DECISION_USES')
  keys.add(key)
  return Object.freeze({purposeId,recipientId,fieldIds:Object.freeze([...fieldIds].sort()),expiresAt})
 })
 if(!uses.length)throw Error('RESOURCE_USE_DECISION_USES')
 uses.sort((left,right)=>{
  const a=useKey(left),b=useKey(right)
  return a<b?-1:a>b?1:0
 })
 const {sourceEnterpriseId,recipientEnterpriseId,projectId,applicationRef,resourceVersionId,decisionChainId}=request
 return Object.freeze({
   /** 定位提供原始材料的企业。 */
   sourceEnterpriseId,
   /** 标识被允许接收该内容的企业。 */
   recipientEnterpriseId,
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId,
     /** 追溯本次决定所依据的原申请。 */
     applicationRef,
     /** 标识所引用资源的具体版本，禁止按名称代换。 */
     resourceVersionId,
     /** 用于串联同一事项各次决定的标识。 */
     decisionChainId,
  /** 定位本次操作所依据的正式决定。 */
  decisionRef,
    /** 用于关联本次请求、回执和独立复核的正式键。 */
    requestKey,
      /** 提交前要求目标仍保持的版本。 */
      expectedVersion,
      /** 本次申请或操作明确声明的意图。 */
      intent,
      /** 定位作出本次决定的企业。 */
      decisionEnterpriseId,
      /** 定位作出业务决定的具体人员。 */
      decisionMakerId,
  /** 指向应独立核验的授权依据，仅持有引用不能放行。 */
  authorityRef,
    /** 标识该记录实际开始生效的时点。 */
    effectiveAt,
    /** 记录该事实何时已知，独立于业务生效时间。 */
    knownAt,
    /** 需要逐项检查的材料使用记录。 */
    uses:Object.freeze(uses)})
}

/** 正式登记只对已核的原版决定计算请求摘要。 */
export async function prepareResourceUseDecision(request:DecisionRequest,source:Decision){
 source.assertCurrent()
 const record=buildResourceUseRecord(request,source)
 const original=canonicalSnapshotValue(record)
 const assertCurrent=()=>{
  source.assertCurrent()
  if(canonicalSnapshotValue(buildResourceUseRecord(request,source))!==original)
   throw Error('RESOURCE_USE_DECISION_SCOPE')
 }
 const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.resource-use-decision/1',record]))
 assertCurrent()
 return Object.freeze({
   /** 本次决策所依据的原始业务记录。 */
   record,
   /** 用于确认核验对象与原请求内容一致的摘要。 */
   requestDigest,
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent})
}

/** 登记前已计算摘要的资料使用决定。 */
type Prepared=Awaited<ReturnType<typeof prepareResourceUseDecision>>
/** 按原范围、请求键和摘要对应登记结果。 */
type RegistrationKey=Scope&Readonly<{
  /** 用于关联本次请求、回执和独立复核的正式键。 */
  requestKey:string;
  /** 用于确认核验对象与原请求内容一致的摘要。 */
  requestDigest:string
}>
/** 附原次有效性检查的分状态登记结果。 */
type RegistrationOutcome=RegistrationKey&Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'REGISTERED';versionId:string;record:Prepared['record']}>|
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'REJECTED';receiptRef:string}>|
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'UNKNOWN'
 }>
)

/** 原登记未知只回查同一请求；已登记的拒绝决定仍保留其正式版本。 */
export async function readOriginalResourceUseRegistration(input:RegistrationKey,source:Readonly<{
 lookup:(request:RegistrationKey)=>Promise<RegistrationOutcome|undefined>;assertCurrent:()=>void
}>){
 source.assertCurrent()
 const {sourceEnterpriseId,recipientEnterpriseId,projectId,applicationRef,resourceVersionId,decisionChainId,requestKey,requestDigest}=input
 const request=Object.freeze({sourceEnterpriseId,recipientEnterpriseId,projectId,applicationRef,resourceVersionId,
  decisionChainId,requestKey,requestDigest})
 const error='RESOURCE_USE_REGISTRATION_SCOPE'
 if(!scopeFields.every(field=>identity(request[field]))||!identity(request.requestKey)||
  !/^[a-f0-9]{64}$/u.test(request.requestDigest))throw Error(error)
 const result=await source.lookup(request)
 const assertCurrent=()=>{source.assertCurrent();result?.assertCurrent()}
 assertCurrent()
 if(!result)return Object.freeze({status:'UNKNOWN' as const,assertCurrent})
 if(scopeFields.some(field=>result[field]!==request[field])||
  result.requestKey!==request.requestKey||result.requestDigest!==request.requestDigest)throw Error(error)
 if(result.status==='UNKNOWN')return Object.freeze({status:result.status,assertCurrent})
 if(result.status==='REJECTED'){
  if(!identity(result.receiptRef))throw Error(error)
  return Object.freeze({status:result.status,receiptRef:result.receiptRef,assertCurrent})
 }
 const record=structuredClone(result.record),{versionId}=result
 if(!identity(versionId)||versionId===record.expectedVersion||
  scopeFields.some(field=>record[field]!==request[field])||record.requestKey!==request.requestKey)throw Error(error)
 const recovered=await prepareResourceUseDecision(record,{...record,assertCurrent})
 if(recovered.requestDigest!==request.requestDigest||canonicalSnapshotValue(record)!==canonicalSnapshotValue(recovered.record))
  throw Error(error)
 assertCurrent()
 return Object.freeze({status:result.status,versionId,record:recovered.record,assertCurrent})
}
