/**
 * @module app:views/features/application/smart-bid/authority/authority-grant-script-host
 * 职责：页04宿主在当前企业和页面实例内回查原代表委托登记。
 * 边界：只接收原委托、请求键与摘要，企业和场景由宿主给出，登记命令未开放。
 * AI用途：核验代表委托回查的原参数和当前企业，切换场景后重新绑定。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {captureAuthorityPageInput} from './original-registration-view'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readRegisteredAuthorityGrantRegistration} from './authority-grant-registration-reader'

/** 企业和场景身份由已发布调用宿主提供。 */
export function createAuthorityGrantScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,scope:Omit<Parameters<typeof readRegisteredAuthorityGrantRegistration>[0],'runtime'>){
 const {enterpriseId,scenarioId}=scope
 const assertOwner=()=>{
  scope.assertCurrent()
  if(scope.enterpriseId!==enterpriseId||scope.scenarioId!==scenarioId)throw Error('AUTHORITY_GRANT_PAGE_STALE')
 }
 return {runtime,assertCurrent:assertOwner,invoke(name:string,input:unknown,signal:AbortSignal){
  if(name==='authority.grant.register')throw Error('AUTHORITY_GRANT_COMMAND_CONTRACT_UNAVAILABLE')
  if(name!=='authority.grant.readRegistration'||!isRecord(input))throw Error('AUTHORITY_GRANT_PAGE_REQUEST')
  const {grantId,requestKey,requestDigest}=input
  if(!identity(grantId)||!identity(requestKey)||!identity(requestDigest)||Object.hasOwn(input,'enterpriseId'))
   throw Error('AUTHORITY_GRANT_PAGE_REQUEST')
  const current=capturePageRuntimeCall(runtime,signal),sameInput=captureAuthorityPageInput(input)
  const assertCurrent=()=>{
   assertOwner()
   if(!current()||!sameInput())
    throw Error('AUTHORITY_GRANT_PAGE_STALE')
  }
  assertCurrent()
  return readRegisteredAuthorityGrantRegistration({enterpriseId,scenarioId,runtime,assertCurrent},
   {enterpriseId,grantId,requestKey,requestDigest})
 }}
}
