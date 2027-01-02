/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/authority-grant-coverage
 * 职责：第27项按办理和获知时点核已有登记委托链的代表权。
 * 边界：仅判断原委托链对指定办理的覆盖，个人入口与服务授权另核。
 * AI用途：按办理时点与获知时点检查代表人、动作、对象及撤销版本。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import {canonicalSnapshotValue} from '../../revision-snapshot-hash'
import {parseGrantTime as time,type prepareAuthorityGrantDecision} from './authority-grant-decision'

/** 供代表权判断的原委托决定记录。 */
type Grant=Awaited<ReturnType<typeof prepareAuthorityGrantDecision>>['record']
/** 附登记版本与有效性检查的委托依据。 */
type Version=Readonly<{
  /** 定位原始对象的特定版本。 */
  versionId:string;
  /** 本次决策所依据的原始业务记录。 */
  record:Grant;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 按原版本链核指定事项，旧版不覆盖查明已生效的撤销。 */
export function checkRegisteredAuthorityGrant(input:Readonly<{
 enterpriseId:string;grantId:string;representativeId:string;projectId:string|null;action:string;objectRef:string
 actionAt:string;knownAt:string
}>,source:Readonly<{versions:readonly Version[];assertCurrent:()=>void}>){
 source.assertCurrent()
 const versions=[...source.versions]
 // 下游生成签署摘要或核对递交件期间，原委托可能被换版或追加撤销。
 const chain=()=>{
  for(const version of versions)version.assertCurrent()
  if(source.versions.length!==versions.length||versions.some((version,index)=>source.versions[index]!==version))
   throw Error('AUTHORITY_GRANT_VERSION_CHAIN')
  return canonicalSnapshotValue(versions.map(({versionId,record})=>[versionId,record]))
 }
 const original=chain()
 const requested={...input}
 const fields=['enterpriseId','grantId','representativeId','projectId','action','objectRef','actionAt','knownAt'] as const
 const assertCurrent=()=>{
  source.assertCurrent()
  if(chain()!==original)throw Error('AUTHORITY_GRANT_VERSION_CHAIN')
  if(fields.some(key=>input[key]!==requested[key]))throw Error('AUTHORITY_GRANT_SCOPE')
 }
 const {enterpriseId,grantId,representativeId,projectId,action,objectRef}=input
 if(![enterpriseId,grantId,representativeId,action,objectRef].every(identity)||projectId!==null&&!identity(projectId))
  throw Error('AUTHORITY_GRANT_SCOPE')
 const actionAt=time(input.actionAt),knownAt=time(input.knownAt)
 const seen=new Set<string>()
 let prior:string|null=null,selected:Version|undefined,revoked=false
 for(const version of versions){
  const {record,versionId}=version
  if(!identity(versionId)||seen.has(versionId)||record.enterpriseId!==enterpriseId||record.grantId!==grantId||
   !['REGISTER','CHANGE','REVOKE'].includes(record.intent)||
   [record.actions,record.objectRefs].some(values=>!Array.isArray(values)||!values.every(identity))||
   record.expectedVersion!==prior||(prior===null)!==(record.intent==='REGISTER'))
   throw Error('AUTHORITY_GRANT_VERSION_CHAIN')
  seen.add(versionId)
  prior=versionId
  if(time(record.effectiveAt)<=actionAt&&time(record.knownAt)<=knownAt){
   selected=version
   if(record.intent==='REVOKE')revoked=true
  }
 }
 const record=selected?.record
 const state=record===undefined?'PENDING':
  revoked||record.intent==='REVOKE'?'REVOKED':
   record.representativeId!==representativeId||record.projectId!==null&&record.projectId!==projectId||
   !record.actions.includes(action)||!record.objectRefs.includes(objectRef)||time(record.expiresAt)<=actionAt?'OUTSIDE_SCOPE':'COVERED'
 assertCurrent()
 return Object.freeze({state,versionId:selected?.versionId??null,decisionRef:record?.decisionRef??null,assertCurrent})
}
