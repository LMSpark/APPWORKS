/**
 * @module app:views/features/application/smart-bid/collaboration/tasks/bid-findings-script-host
 * 职责：页15回查当前任务固定目标的原检查问题。
 * 边界：项目、场景和本次目标必须保持一致，回查命令不能发起新的登记。
 * AI用途：区分准备、派发与原请求回查，换目标或提交方后禁止继续派发。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {capturePageSelection} from '../../authority/original-registration-view'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readFindingsForCompletedCoverage} from '../../authoring/model/review/content-review-findings-reader'
import {prepareRegisteredBidFindingRecheck,readBidFindingRecheckResult} from './bid-finding-recheck-reader'
import {prepareRegisteredBidFinding,readBidFindingRegistrationResult} from './bid-finding-registration-reader'
import type {SmartBidPageActionSubmit} from '../../authoring/ui/entry/publication/smart-bid-action-source'

/** 当前任务已完成检查及其问题读取需要的宿主和覆盖来源。 */
type Read=Parameters<typeof readFindingsForCompletedCoverage>
/** 按原问题及预期版本取得整改证据并准备复验的调用参数。 */
type Recheck=Parameters<typeof prepareRegisteredBidFindingRecheck>
/** 按已完成检查取得问题与观察依据并准备登记的调用参数。 */
type Registration=Parameters<typeof prepareRegisteredBidFinding>

/** 只消费当前任务已核的目标版本和覆盖，页面不提交另一个检查范围。 */
export function createBidFindingsScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,host:Omit<Read[0],'runtime'>,sources:Readonly<{
  assertCurrent?:()=>void
  readCoverage?:(signal:AbortSignal)=>Promise<Read[1]>
  readRegistration?:(check:Parameters<Registration[2]>[0],signal:AbortSignal)=>ReturnType<Registration[2]>
  readRecheck?:(input:Readonly<{request:Recheck[1];finding:Parameters<Recheck[2]>[0]}>,signal:AbortSignal)=>ReturnType<Recheck[2]>
  submitAction?:SmartBidPageActionSubmit
 }>){
 const {projectId,scenarioId}=host
 let registrationBusy=false,recheckBusy=false
 const assertOwner=()=>{
  host.assertCurrent();sources.assertCurrent?.()
  if(host.projectId!==projectId||host.scenarioId!==scenarioId)throw Error('BID_FINDINGS_PAGE_STALE')
 }
 /** 同一原检查或原问题在途时拒绝竞争准备，避免回调未完成就改写原查询。 */
 const runExclusive=async<T>(kind:'registration'|'recheck',work:()=>Promise<T>)=>{
  if(kind==='registration'?registrationBusy:recheckBusy)throw Error('BID_FINDINGS_PAGE_STALE')
  if(kind==='registration')registrationBusy=true
  else recheckBusy=true
  try{return await work()}
  finally{
   if(kind==='registration')registrationBusy=false
   else recheckBusy=false
  }
 }
 return {runtime,assertCurrent:assertOwner,async invoke(name:string,input:unknown,signal:AbortSignal){
  if(!isRecord(input))throw Error('BID_FINDINGS_PAGE_REQUEST')
  const current=capturePageRuntimeCall(runtime,signal),sameSelection=capturePageSelection(input)
  const {readCoverage,readRegistration,readRecheck,submitAction}=sources
  const registering=name==='bid.tasks.registerFinding',rechecking=name==='bid.tasks.registerRecheck'
  const assertCurrent=()=>{
   assertOwner()
   if(!current()||!sameSelection()||
    ((registering||rechecking)&&sources.submitAction!==submitAction)||
    ((registering||name==='bid.tasks.prepareFindingRegistration')&&sources.readRegistration!==readRegistration)||
    ((rechecking||name==='bid.tasks.prepareRecheck')&&sources.readRecheck!==readRecheck)||
    (name==='bid.tasks.readFindings'&&sources.readCoverage!==readCoverage))throw Error('BID_FINDINGS_PAGE_STALE')
  }
  assertCurrent()
  if(name==='bid.tasks.readFindingRegistration'){
   const {checkRef,requestKey,requestDigest}=input
   if(Object.keys(input).length!==3||!identity(checkRef)||!identity(requestKey)||!identity(requestDigest))
    throw Error('BID_FINDINGS_PAGE_REQUEST')
   return readBidFindingRegistrationResult({...host,runtime,assertCurrent},{checkRef,requestKey,requestDigest})
  }
  if(name==='bid.tasks.prepareFindingRegistration'&&readRegistration){
   const {checkRef,requestKey}=input
   if(Object.keys(input).length!==2||!identity(checkRef)||!identity(requestKey))throw Error('BID_FINDINGS_PAGE_REQUEST')
   return runExclusive('registration',()=>prepareRegisteredBidFinding({...host,runtime,assertCurrent},{checkRef,requestKey},
    check=>readRegistration(check,signal)))
  }
  if(registering&&readRegistration){
   const {checkRef,requestKey,prompt='登记问题或检查覆盖'}=input
   if(Object.keys(input).some(key=>key!=='checkRef'&&key!=='requestKey'&&key!=='prompt')||
    !identity(checkRef)||!identity(requestKey)||typeof prompt!=='string'||!prompt.trim()||!submitAction)
    throw Error('BID_FINDINGS_PAGE_REQUEST')
   return runExclusive('registration',async()=>{
    const prepared=await prepareRegisteredBidFinding({...host,runtime,assertCurrent},{checkRef,requestKey},
     check=>readRegistration(check,signal))
    prepared.assertCurrent()
    return Object.freeze({state:'SUBMITTED' as const,prepared,
     receipt:await submitAction({operationId:'43',requestKey,prompt,
      inputs:{record:prepared.record,requestDigest:prepared.requestDigest}},signal),
     assertCurrent:prepared.assertCurrent})
   })
  }
  if(name==='bid.tasks.readRecheckResult'){
   const {findingId,expectedFindingVersion,requestKey,requestDigest}=input
   if(Object.keys(input).length!==4||!identity(findingId)||!identity(expectedFindingVersion)||!identity(requestKey)||!identity(requestDigest))
    throw Error('BID_FINDINGS_PAGE_REQUEST')
   return readBidFindingRecheckResult({...host,runtime,assertCurrent},
    {projectId:host.projectId,findingId,expectedFindingVersion,requestKey,requestDigest})
  }
  if(name==='bid.tasks.prepareRecheck'&&readRecheck){
   const {findingId,expectedFindingVersion,requestKey}=input
   if(Object.keys(input).length!==3||!identity(findingId)||!identity(expectedFindingVersion)||!identity(requestKey))
    throw Error('BID_FINDINGS_PAGE_REQUEST')
   const request=Object.freeze({projectId:host.projectId,findingId,expectedFindingVersion,requestKey})
   return runExclusive('recheck',()=>prepareRegisteredBidFindingRecheck({...host,runtime,assertCurrent},request,
    finding=>readRecheck({request,finding},signal)))
  }
  if(rechecking&&readRecheck){
   const {findingId,expectedFindingVersion,requestKey,prompt='复验问题'}=input
   if(Object.keys(input).some(key=>!['findingId','expectedFindingVersion','requestKey','prompt'].includes(key))||
    !identity(findingId)||!identity(expectedFindingVersion)||!identity(requestKey)||typeof prompt!=='string'||
    !prompt.trim()||!submitAction)throw Error('BID_FINDINGS_PAGE_REQUEST')
   const request=Object.freeze({projectId:host.projectId,findingId,expectedFindingVersion,requestKey})
   return runExclusive('recheck',async()=>{
    const prepared=await prepareRegisteredBidFindingRecheck({...host,runtime,assertCurrent},request,
     finding=>readRecheck({request,finding},signal))
    prepared.assertCurrent()
    return Object.freeze({state:'SUBMITTED' as const,prepared,
     receipt:await submitAction({operationId:'44',requestKey,prompt,
      inputs:{record:prepared.record,requestDigest:prepared.requestDigest}},signal),
     assertCurrent:prepared.assertCurrent})
   })
  }
  if(name!=='bid.tasks.readFindings'||Object.keys(input).length!==0||!readCoverage)throw Error('BID_FINDINGS_PAGE_REQUEST')
  const source=await readCoverage(signal)
  assertCurrent()
  return readFindingsForCompletedCoverage({...host,runtime,assertCurrent},source)
 }}
}
