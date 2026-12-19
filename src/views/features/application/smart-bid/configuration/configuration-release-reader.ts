/**
 * @module app:views/features/application/smart-bid/configuration/configuration-release-reader
 * 职责：页19通过原启停请求回查历史结果，保留同次指针版。
 * 边界：原请求回执只证明当次办理，不代表配置当前仍启用。
 * AI用途：按原请求键及摘要回查，区分已生效、明确未生效和结果未知。
 */
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readOriginalConfigurationRelease} from '@/views/features/application/smart-bid/domain/content/references/configuration/configuration-release-recovery'
import {originalRegistrationView,readOriginalRegistrationView} from '../authority/original-registration-view'

/**
 * 按配置范围、原请求及版本摘要核验历史启停结果的输入。
 * @property requestKey 用于关联本次请求、回执和独立复核的正式键。
 * @property action 本次明确要求执行的业务动作。
 * @property expectedPointerVersion 变更指向前必须匹配的原指针版本。
 * @property key 在本次操作范围内匹配业务对象的键。
 * @property kind 区分本次判断所依据的业务对象类型。
 * @property scopeId 在原登记中定位适用范围的标识。
 * @property version 与对象身份配对使用的版本值，核对时保持原版本。
 */
type Request=Parameters<typeof readOriginalConfigurationRelease>[0]
const keys=['kind','key','scopeId','requestKey']
const versionFields=['requestDigest','action','versionId','versionDigest','expectedPointerVersion','status']
const error='CONFIGURATION_RELEASE_REGISTERED_READ'

/** 在页19场景装配 ConfigurationRelease@originalRelease 精确查询。 */
export function configurationReleaseReadView(primaryKey:string){
 return originalRegistrationView(primaryKey,keys,[...versionFields,'releaseRef','resultPointerVersion','state','terminalRef'])
}

/** 只读取当前作用域中同一启停请求的原结果，不回查当前指针代替原回执。 */
export function readRegisteredConfigurationRelease(
 host:Parameters<typeof readOriginalRegistrationView>[0]&Readonly<{scopeId:string}>,input:Request){
 host.assertCurrent()
 if(host.scopeId!==input.scopeId)throw Error(error)
 return readOriginalConfigurationRelease(input,{assertCurrent:()=>host.assertCurrent(),lookup:async request=>{
  const {kind,key,scopeId,requestKey}=request
  const read=await readOriginalRegistrationView(host,{model:'ConfigurationRelease',viewName:'originalRelease'},
   {kind,key,scopeId,requestKey})
  const {row}=read
  if(!row)return {...request,status:'UNKNOWN',assertCurrent:read.assertCurrent}
  const {action,versionId,versionDigest,expectedPointerVersion,status,state,releaseRef,resultPointerVersion,terminalRef}=row
  const assertCurrent=read.captureFields([...versionFields,...(status==='APPLIED'?['state','releaseRef','resultPointerVersion']:
   status==='NOT_APPLIED'?['terminalRef']:[])])
  assertCurrent()
  if(row['requestDigest']!==request.requestDigest||action!==request.action||versionId!==request.version.versionId||versionDigest!==request.version.digest||
   expectedPointerVersion!==request.expectedPointerVersion)throw Error(error)
  if(status==='UNKNOWN')return {...request,status,assertCurrent}
  if(status==='NOT_APPLIED'&&identity(terminalRef))return {...request,status,terminalRef,assertCurrent}
  if(status==='APPLIED'&&(state==='ENABLED'||state==='DISABLED')&&identity(releaseRef)&&identity(resultPointerVersion))
   return {...request,status,state,releaseRef,resultPointerVersion,assertCurrent}
  throw Error(error)
 }})
}
