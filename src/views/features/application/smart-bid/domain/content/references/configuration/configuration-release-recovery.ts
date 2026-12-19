/**
 * @module app:views/features/application/smart-bid/domain/content/references/configuration/configuration-release-recovery
 * 职责：第60、61项按原启停请求恢复历史结果。
 * 边界：原次结果须同时匹配请求和版本，查空保持未知，不能自动重发。
 * AI用途：核对原请求、预期指针与结果指针，原回执变化时撤销旧证明。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'
import type {prepareConfigurationRelease} from './configuration-release-decision'

/** 生成原次启停请求时固定的记录与摘要。 */
type Prepared=Awaited<ReturnType<typeof prepareConfigurationRelease>>
/** 回查时须共同匹配的办理键、动作、版本、期望指针和请求摘要。 */
type Request=Pick<Prepared['record'],'kind'|'key'|'scopeId'|'requestKey'|'action'|'version'|'expectedPointerVersion'>&
 Readonly<{
   /** 用于确认核验对象与原请求内容一致的摘要。 */
   requestDigest:string
 }>
/** 区分生效指针回执、未生效终结凭据及未知结果，并保留原次有效性检查。 */
type Receipt=Request&Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'APPLIED';releaseRef:string;resultPointerVersion:string;state:'ENABLED'|'DISABLED'}>|
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'NOT_APPLIED';terminalRef:string}>|
 Readonly<{
   /** 用于区分当前处理结果与未决情况。 */
   status:'UNKNOWN'
 }>
)

/** 空记录保持未知；历史成功只证明当次原指针更新。 */
export async function readOriginalConfigurationRelease(input:Request,source:Readonly<{
 lookup:(request:Request)=>Promise<Receipt|undefined>;assertCurrent:()=>void
}>){
 source.assertCurrent()
 const {kind,key,scopeId,requestKey,requestDigest,action,expectedPointerVersion}=input
 const version=Object.freeze({versionId:input.version.versionId,digest:input.version.digest})
 const error='CONFIGURATION_RELEASE_RECOVERY_SCOPE'
 if(!['ENABLE','DISABLE'].includes(action)||(action==='DISABLE'&&expectedPointerVersion===null)||
  ![kind,key,scopeId,requestKey,version.versionId].every(identity)||
  ![requestDigest,version.digest].every(value=>/^[a-f0-9]{64}$/u.test(value))||
  expectedPointerVersion!==null&&!identity(expectedPointerVersion))throw Error(error)
 const request=Object.freeze({kind,key,scopeId,requestKey,requestDigest,action,expectedPointerVersion,version})
 const receipt=await source.lookup(request)
 const fields=['kind','key','scopeId','requestKey','requestDigest','action','expectedPointerVersion'] as const
 const matches=(value:Request)=>fields.every(field=>value[field]===request[field])&&
  value.version.versionId===version.versionId&&value.version.digest===version.digest
 const status=receipt?.status
 const applied=receipt?.status==='APPLIED'?{
  releaseRef:receipt.releaseRef,resultPointerVersion:receipt.resultPointerVersion,state:receipt.state,
 }:undefined
 const terminalRef=receipt?.status==='NOT_APPLIED'?receipt.terminalRef:undefined
 const assertCurrent=()=>{
  source.assertCurrent()
  receipt?.assertCurrent()
  if(!matches(input)||receipt?.status!==status)throw Error(error)
  if(!receipt)return
  if(!matches(receipt))throw Error(error)
  if(receipt.status==='NOT_APPLIED'&&receipt.terminalRef!==terminalRef)throw Error(error)
  if(receipt.status==='APPLIED'&&(receipt.releaseRef!==applied?.releaseRef||
   receipt.resultPointerVersion!==applied.resultPointerVersion||receipt.state!==applied.state))throw Error(error)
 }
 assertCurrent()
 if(!receipt)return Object.freeze({status:'UNKNOWN' as const,assertCurrent})

 if(!['UNKNOWN','NOT_APPLIED','APPLIED'].includes(receipt.status))
  throw Error(error)
 if(receipt.status==='UNKNOWN')return Object.freeze({status:receipt.status,assertCurrent})
 if(receipt.status==='NOT_APPLIED'){
  if(!identity(receipt.terminalRef))throw Error(error)
  return Object.freeze({status:receipt.status,terminalRef:receipt.terminalRef,assertCurrent})
 }
 if(![receipt.releaseRef,receipt.resultPointerVersion].every(identity)||receipt.resultPointerVersion===expectedPointerVersion||
  receipt.state!==(action==='ENABLE'?'ENABLED':'DISABLED'))throw Error(error)
 return Object.freeze({status:receipt.status,releaseRef:receipt.releaseRef,resultPointerVersion:receipt.resultPointerVersion,
  state:receipt.state,version,assertCurrent})
}
