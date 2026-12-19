/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/authority-grant-decision
 * 职责：第55项按原决定、委托链和准予登记范围构造确定的委托决定版本。
 * 边界：只准备决定和核对原请求结果，不重发或补造登记。
 * AI用途：核验原决定主体、授权依据、预期前版及回读摘要。
 */
import {parseDecisionTime} from '../../decision-time'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'

/** 企业与委托链的联合身份。 */
type GrantScope=Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId:string;
  /** 用于回读原授权关系的正式标识。 */
  grantId:string
}>
/** 指定办理意图、决定引用、原请求键及预期前版的登记输入。 */
type Request=GrantScope&Readonly<{
 /** 用于关联本次请求、回执和独立复核的正式键。 */
 requestKey:string;
   /** 提交前要求目标仍保持的版本。 */
   expectedVersion:string|null;
   /** 本次申请或操作明确声明的意图。 */
   intent:'REGISTER'|'CHANGE'|'REVOKE';
   /** 定位本次操作所依据的正式决定。 */
   decisionRef:string
}>
/** 限定代表人、项目、对象和有效期的原授权决定。 */
type DecisionSource=GrantScope&Readonly<{
 /** 定位本次操作所依据的正式决定。 */
 decisionRef:string;
   /** 本次申请或操作明确声明的意图。 */
   intent:Request['intent'];
   /** 定位作出业务决定的具体人员。 */
   decisionMakerId:string;
   /** 指向作出本次决定所依据的权限记录。 */
   decisionAuthorityRef:string;
   /** 定位在当前业务范围内受托办理的人员。 */
   representativeId:string
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string|null;
   /** 本次明确要求或允许执行的动作集合。 */
   actions:readonly string[];
   /** 限定本次操作所涉及的对象引用。 */
   objectRefs:readonly string[]
 /** 标识该记录实际开始生效的时点。 */
 effectiveAt:string;
   /** 相关授权或材料的有效截止时间。 */
   expiresAt:string;
   /** 记录该事实何时已知，独立于业务生效时间。 */
   knownAt:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
export const parseGrantTime=(value:string)=>parseDecisionTime(value,'AUTHORITY_GRANT_TIME')

/** 动作和对象只按集合匹配，缺项、重复或非数组均撤销原证明。 */
function matchesGrantSet(current:readonly string[],expected:readonly string[]){
 const remaining=new Set(expected)
 return Array.isArray(current)&&current.length===expected.length&&
  current.every((value:string)=>remaining.delete(value))&&remaining.size===0
}

/** 正式写入须再核原版；构造的载荷保留原来源和预期版本。 */
export async function prepareAuthorityGrantDecision(request:Request,source:DecisionSource){
 source.assertCurrent()
 const {enterpriseId,grantId,requestKey,expectedVersion,intent,decisionRef}=request
 const {decisionMakerId,decisionAuthorityRef,representativeId,projectId,effectiveAt,expiresAt,knownAt}=source
 if(![enterpriseId,grantId,requestKey,decisionRef,decisionMakerId,decisionAuthorityRef,representativeId].every(identity)||
  !['REGISTER','CHANGE','REVOKE'].includes(intent)||
  enterpriseId!==source.enterpriseId||grantId!==source.grantId||decisionRef!==source.decisionRef||intent!==source.intent||
  projectId!==null&&!identity(projectId)||(intent==='REGISTER'?expectedVersion!==null:!identity(expectedVersion)))
  throw Error('AUTHORITY_GRANT_SCOPE')
 const actions=Object.freeze([...source.actions].sort()),objectRefs=Object.freeze([...source.objectRefs].sort())
 if(!actions.length||[actions,objectRefs].some(values=>!values.every(identity)||new Set(values).size!==values.length)||
  parseGrantTime(expiresAt)<=parseGrantTime(effectiveAt))throw Error('AUTHORITY_GRANT_EVIDENCE')
 parseGrantTime(knownAt)
 const record=Object.freeze({
   /** 定位目标企业的正式标识，不能由企业名称推断。 */
   enterpriseId,
   /** 用于回读原授权关系的正式标识。 */
   grantId,
   /** 用于关联本次请求、回执和独立复核的正式键。 */
   requestKey,
     /** 提交前要求目标仍保持的版本。 */
     expectedVersion,
     /** 本次申请或操作明确声明的意图。 */
     intent,
     /** 定位本次操作所依据的正式决定。 */
     decisionRef,
  /** 定位作出业务决定的具体人员。 */
  decisionMakerId,
    /** 指向作出本次决定所依据的权限记录。 */
    decisionAuthorityRef,
    /** 定位在当前业务范围内受托办理的人员。 */
    representativeId,
    /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
    projectId,
      /** 本次明确要求或允许执行的动作集合。 */
      actions,
      /** 限定本次操作所涉及的对象引用。 */
      objectRefs,
      /** 标识该记录实际开始生效的时点。 */
      effectiveAt,
      /** 相关授权或材料的有效截止时间。 */
      expiresAt,
      /** 记录该事实何时已知，独立于业务生效时间。 */
      knownAt})
 const requestDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(record))
 const assertCurrent=()=>{
  source.assertCurrent()
  const requested=['enterpriseId','grantId','requestKey','expectedVersion','intent','decisionRef'] as const
  const decided=['enterpriseId','grantId','decisionRef','intent','decisionMakerId','decisionAuthorityRef',
   'representativeId','projectId','effectiveAt','expiresAt','knownAt'] as const
  if(requested.some(key=>request[key]!==record[key])||decided.some(key=>source[key]!==record[key])||
   !matchesGrantSet(source.actions,actions)||!matchesGrantSet(source.objectRefs,objectRefs))
   throw Error('AUTHORITY_GRANT_SCOPE')
 }
 assertCurrent()
 return Object.freeze({
   /** 本次决策所依据的原始业务记录。 */
   record,
   /** 用于确认核验对象与原请求内容一致的摘要。 */
   requestDigest,
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent})
}

/** 附请求摘要和有效性检查的待登记委托。 */
type Prepared=Awaited<ReturnType<typeof prepareAuthorityGrantDecision>>
/** 绑定原委托链、请求键和摘要的回查身份。 */
type RegistrationIdentity=GrantScope&Readonly<{
  /** 用于关联本次请求、回执和独立复核的正式键。 */
  requestKey:string;
  /** 用于确认核验对象与原请求内容一致的摘要。 */
  requestDigest:string
}>
/** 原请求的登记版本、拒绝决定或待确认结果。 */
type RegistrationResult=RegistrationIdentity&Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'REGISTERED';versionId:string;record:Prepared['record']}>|
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'REJECTED';decisionRef:string}>|
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'UNKNOWN'
 }>
)

/** 丢失回执后只查原请求，已登记结果须能复算同一决定摘要。 */
export async function readOriginalAuthorityGrantRegistration(input:RegistrationIdentity,source:Readonly<{
 lookup:(request:RegistrationIdentity)=>Promise<RegistrationResult|undefined>;assertCurrent:()=>void
}>){
 source.assertCurrent()
 const {enterpriseId,grantId,requestKey,requestDigest}=input
 const request=Object.freeze({enterpriseId,grantId,requestKey,requestDigest})
 const error='AUTHORITY_GRANT_REGISTRATION_SCOPE'
 if(![enterpriseId,grantId,requestKey].every(identity)||!/^[a-f0-9]{64}$/u.test(requestDigest))throw Error(error)
 const result=await source.lookup(request)
 const fields=['enterpriseId','grantId','requestKey','requestDigest'] as const
 const status=result?.status
 const rejected=result?.status==='REJECTED'?result.decisionRef:undefined
 const registered=result?.status==='REGISTERED'?canonicalSnapshotValue([result.versionId,result.record]):undefined
 const assertCurrent=()=>{
  source.assertCurrent();result?.assertCurrent()
  if(fields.some(key=>input[key]!==request[key]||result&&result[key]!==request[key])||result?.status!==status||
   result?.status==='REJECTED'&&result.decisionRef!==rejected||
   result?.status==='REGISTERED'&&canonicalSnapshotValue([result.versionId,result.record])!==registered)throw Error(error)
 }
 assertCurrent()
 if(!result)return Object.freeze({status:'UNKNOWN' as const,assertCurrent})

 if(result.status==='UNKNOWN')return Object.freeze({status:result.status,assertCurrent})
 if(result.status==='REJECTED'){
  if(!identity(result.decisionRef))throw Error(error)
  return Object.freeze({status:result.status,decisionRef:result.decisionRef,assertCurrent})
 }
 const {versionId}=result
 const record=structuredClone(result.record)
 if(!identity(versionId)||versionId===record.expectedVersion||
  record.enterpriseId!==enterpriseId||record.grantId!==grantId||record.requestKey!==requestKey)throw Error(error)
 const recovered=await prepareAuthorityGrantDecision(record,{...record,assertCurrent})
 if(recovered.requestDigest!==requestDigest||canonicalSnapshotValue(record)!==canonicalSnapshotValue(recovered.record))throw Error(error)
 assertCurrent()
 return Object.freeze({status:result.status,versionId,record:recovered.record,assertCurrent})
}
