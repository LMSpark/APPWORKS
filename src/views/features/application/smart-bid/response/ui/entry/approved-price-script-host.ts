/**
 * @module app:views/features/application/smart-bid/response/ui/entry/approved-price-script-host
 * 职责：页10按已核编制范围查指定批准价。
 * 边界：页面只指定批准号与版本，用途和费率路径由宿主确定。
 * AI用途：确认批准版选择和本次用途未变后再消费结果。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readRegisteredApprovedPrice} from '../../model/approved-price-reader'

/** 宿主核定的编制范围、用途和费率条件。 */
type Scope=Omit<Parameters<typeof readRegisteredApprovedPrice>[0],'runtime'>&Readonly<{
 /** 指向明确登记的业务用途。 */
 purposeRef:string;
   /** 标记该报价是否仅按费率表达。 */
   rateOnly:boolean
}>

/** 页面只指定批准号及版本，准用用途与费率路径由本轮已核依据确定。 */
export function createApprovedPriceScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,scope:Scope,readEvidence:Parameters<typeof readRegisteredApprovedPrice>[2],
){
 return {runtime,assertCurrent:scope.assertCurrent,invoke(name:string,input:unknown,signal:AbortSignal){
  if(name!=='bid.response.readApprovedPrice'||!isRecord(input)||Object.keys(input).length!==2)
   throw Error('BID_APPROVED_PRICE_PAGE_REQUEST')
  const {approvalRef,version}=input
  if(!identity(approvalRef)||!identity(version))throw Error('BID_APPROVED_PRICE_PAGE_REQUEST')
  const {scenarioId,scopeRef}=scope
  const current=capturePageRuntimeCall(runtime,signal)
  const assertCurrent=()=>{
   scope.assertCurrent()
   if(!current()||scope.scenarioId!==scenarioId||scope.scopeRef!==scopeRef||scope.purposeRef!==purposeRef||
    scope.rateOnly!==rateOnly||input['approvalRef']!==approvalRef||input['version']!==version)
    throw Error('BID_APPROVED_PRICE_PAGE_STALE')
  }
  const {purposeRef,rateOnly}=scope
  return readRegisteredApprovedPrice({...scope,runtime,assertCurrent},{approvalRef,version,purposeRef,rateOnly},readEvidence)
 }}
}
