/**
 * @module app:views/features/application/smart-bid/authority/resource-use-script-host
 * 职责：页06在当前项目及企业上下文回查原资料使用决定。
 * 边界：页面不能指定当前企业或项目，回查结果不能直接授予资料使用权。
 * AI用途：验证原使用决定在当前企业和项目中的适用范围，换版本后重新查询。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {captureAuthorityPageInput} from './original-registration-view'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readRegisteredResourceUseRegistration} from './resource-use-registration-reader'

/** 当前项目和企业由正式宿主提供，页面只提交原决定引用。 */
export function createResourceUseScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,scope:Omit<Parameters<typeof readRegisteredResourceUseRegistration>[0],'runtime'>){
 const {projectId,scenarioId,enterpriseId}=scope
 const assertOwner=()=>{
  scope.assertCurrent()
  if(scope.projectId!==projectId||scope.scenarioId!==scenarioId||scope.enterpriseId!==enterpriseId)
   throw Error('RESOURCE_USE_PAGE_STALE')
 }
 return {runtime,assertCurrent:assertOwner,invoke(name:string,input:unknown,signal:AbortSignal){
  if(name==='authority.resourceUse.register')throw Error('RESOURCE_USE_COMMAND_CONTRACT_UNAVAILABLE')
  if(name!=='authority.resourceUse.readRegistration'||!isRecord(input))throw Error('RESOURCE_USE_PAGE_REQUEST')
  const {sourceEnterpriseId,recipientEnterpriseId,applicationRef,resourceVersionId,decisionChainId,requestKey,requestDigest}=input
  if(!identity(sourceEnterpriseId)||!identity(recipientEnterpriseId)||!identity(applicationRef)||!identity(resourceVersionId)||
   !identity(decisionChainId)||!identity(requestKey)||!identity(requestDigest)||Object.hasOwn(input,'projectId')||Object.hasOwn(input,'enterpriseId'))
   throw Error('RESOURCE_USE_PAGE_REQUEST')
  const current=capturePageRuntimeCall(runtime,signal),sameInput=captureAuthorityPageInput(input)
  const assertCurrent=()=>{
   assertOwner()
   if(!current()||!sameInput())throw Error('RESOURCE_USE_PAGE_STALE')
  }
  assertCurrent()
  return readRegisteredResourceUseRegistration({...scope,runtime,assertCurrent},{
   projectId:scope.projectId,sourceEnterpriseId,recipientEnterpriseId,applicationRef,resourceVersionId,decisionChainId,requestKey,requestDigest,
  })
 }}
}
