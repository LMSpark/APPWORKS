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
type GrantScope=Readonly<{enterpriseId:string;grantId:string}>
/** 指定办理意图、决定引用、原请求键及预期前版的登记输入。 */
type Request=GrantScope&Readonly<{
 requestKey:string;expectedVersion:string|null;intent:'REGISTER'|'CHANGE'|'REVOKE';decisionRef:string
}>
/** 限定代表人、项目、对象和有效期的原授权决定。 */
type DecisionSource=GrantScope&Readonly<{
 decisionRef:string;intent:Request['intent'];decisionMakerId:string;decisionAuthorityRef:string;representativeId:string
 projectId:string|null;actions:readonly string[];objectRefs:readonly string[]
 effectiveAt:string;expiresAt:string;knownAt:string;assertCurrent:()=>void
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
 const record=Object.freeze({enterpriseId,grantId,requestKey,expectedVersion,intent,decisionRef,
  decisionMakerId,decisionAuthorityRef,representativeId,projectId,actions,objectRefs,effectiveAt,expiresAt,knownAt})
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
 return Object.freeze({record,requestDigest,assertCurrent})
}

/** 附请求摘要和有效性检查的待登记委托。 */
type Prepared=Awaited<ReturnType<typeof prepareAuthorityGrantDecision>>
/** 绑定原委托链、请求键和摘要的回查身份。 */
type RegistrationIdentity=GrantScope&Readonly<{requestKey:string;requestDigest:string}>
/** 原请求的登记版本、拒绝决定或待确认结果。 */
type RegistrationResult=RegistrationIdentity&Readonly<{assertCurrent:()=>void}>&(
 Readonly<{status:'REGISTERED';versionId:string;record:Prepared['record']}>|
 Readonly<{status:'REJECTED';decisionRef:string}>|
 Readonly<{status:'UNKNOWN'}>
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
