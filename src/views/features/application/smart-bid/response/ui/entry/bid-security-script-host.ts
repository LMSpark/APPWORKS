/**
 * @module app:views/features/application/smart-bid/response/ui/entry/bid-security-script-host
 * 职责：在页10可信编制范围及观察时点核担保。
 * 边界：页面只选要求版本和承担方，观察时点由宿主提供。
 * AI用途：检查担保选择、编制范围或时点变化是否使旧回执失效。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readRegisteredBidSecurity} from '../../model/bid-security-reader'

/** 宿主提供的担保场景、编制范围及观察时点。 */
type Scope=Omit<Parameters<typeof readRegisteredBidSecurity>[0],'runtime'>&Readonly<{
  /** 核对状态时采用的业务时点。 */
  asOf:number
}>

/** 页面只传担保要求版本及承担方；实际范围由编制宿主给定。 */
export function createBidSecurityScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,scope:Scope,readReceipts:Parameters<typeof readRegisteredBidSecurity>[2],
){
 return {runtime,assertCurrent:scope.assertCurrent,invoke(name:string,input:unknown,signal:AbortSignal){
  if(name!=='bid.response.readSecurity'||!isRecord(input)||Object.keys(input).length!==2)
   throw Error('BID_SECURITY_PAGE_REQUEST')
  const {requirementVersion,liablePartyRef}=input
  if(!identity(requirementVersion)||!identity(liablePartyRef))throw Error('BID_SECURITY_PAGE_REQUEST')
  const {scenarioId,scopeRef,asOf}=scope
  const current=capturePageRuntimeCall(runtime,signal)
  const assertCurrent=()=>{
   scope.assertCurrent()
   if(!current()||scope.scenarioId!==scenarioId||scope.scopeRef!==scopeRef||scope.asOf!==asOf||
    input['requirementVersion']!==requirementVersion||input['liablePartyRef']!==liablePartyRef)
    throw Error('BID_SECURITY_PAGE_STALE')
  }
  return readRegisteredBidSecurity({...scope,runtime,assertCurrent},{requirementVersion,liablePartyRef,asOf:scope.asOf},readReceipts)
 }}
}
