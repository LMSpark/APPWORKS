/**
 * @module app:views/features/application/smart-bid/collaboration/tasks/bid-findings-script-host
 * 职责：页15回查当前任务固定目标的原检查问题。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readFindingsForCompletedCoverage} from '../../authoring/model/review/content-review-findings-reader'
import {prepareRegisteredBidFindingRecheck,readBidFindingRecheckResult} from './bid-finding-recheck-reader'
import {prepareRegisteredBidFinding,readBidFindingRegistrationResult} from './bid-finding-registration-reader'
import type {SmartBidPageActionSubmit} from '../../authoring/ui/entry/publication/smart-bid-action-source'

type Read=Parameters<typeof readFindingsForCompletedCoverage>
type Recheck=Parameters<typeof prepareRegisteredBidFindingRecheck>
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
 const assertOwner=()=>{host.assertCurrent();sources.assertCurrent?.()}
 return {runtime,assertCurrent:assertOwner,async invoke(name:string,input:unknown,signal:AbortSignal){
  if(!isRecord(input))throw Error('BID_FINDINGS_PAGE_REQUEST')
  const current=capturePageRuntimeCall(runtime,signal)
  const assertCurrent=()=>{
   assertOwner()
   if(!current())throw Error('BID_FINDINGS_PAGE_STALE')
  }
  assertCurrent()
  if(name==='bid.tasks.readFindingRegistration'){
   const {checkRef,requestKey,requestDigest}=input
   if(Object.keys(input).length!==3||!identity(checkRef)||!identity(requestKey)||!identity(requestDigest))
    throw Error('BID_FINDINGS_PAGE_REQUEST')
   return readBidFindingRegistrationResult({...host,runtime,assertCurrent},{checkRef,requestKey,requestDigest})
  }
  if(name==='bid.tasks.prepareFindingRegistration'&&sources.readRegistration){
   const {checkRef,requestKey}=input
   if(Object.keys(input).length!==2||!identity(checkRef)||!identity(requestKey))throw Error('BID_FINDINGS_PAGE_REQUEST')
   const readRegistration=sources.readRegistration
   return prepareRegisteredBidFinding({...host,runtime,assertCurrent},{checkRef,requestKey},check=>readRegistration(check,signal))
  }
  if(name==='bid.tasks.registerFinding'&&sources.readRegistration){
   const {checkRef,requestKey,prompt='登记问题或检查覆盖'}=input
   if(Object.keys(input).some(key=>key!=='checkRef'&&key!=='requestKey'&&key!=='prompt')||
    !identity(checkRef)||!identity(requestKey)||typeof prompt!=='string'||!prompt.trim()||!sources.submitAction)
    throw Error('BID_FINDINGS_PAGE_REQUEST')
   const prepared=await prepareRegisteredBidFinding({...host,runtime,assertCurrent},{checkRef,requestKey},
    check=>sources.readRegistration?.(check,signal)??Promise.reject(Error('BID_FINDINGS_PAGE_REQUEST')))
   prepared.assertCurrent()
   return Object.freeze({state:'SUBMITTED' as const,prepared,
    receipt:await sources.submitAction({operationId:'43',requestKey,prompt,
     inputs:{record:prepared.record,requestDigest:prepared.requestDigest}}),
    assertCurrent:prepared.assertCurrent})
  }
  if(name==='bid.tasks.readRecheckResult'){
   const {findingId,expectedFindingVersion,requestKey,requestDigest}=input
   if(Object.keys(input).length!==4||!identity(findingId)||!identity(expectedFindingVersion)||!identity(requestKey)||!identity(requestDigest))
    throw Error('BID_FINDINGS_PAGE_REQUEST')
   return readBidFindingRecheckResult({...host,runtime,assertCurrent},
    {projectId:host.projectId,findingId,expectedFindingVersion,requestKey,requestDigest})
  }
  if(name==='bid.tasks.prepareRecheck'&&sources.readRecheck){
   const {findingId,expectedFindingVersion,requestKey}=input
   if(Object.keys(input).length!==3||!identity(findingId)||!identity(expectedFindingVersion)||!identity(requestKey))
    throw Error('BID_FINDINGS_PAGE_REQUEST')
   const request=Object.freeze({projectId:host.projectId,findingId,expectedFindingVersion,requestKey})
   const readRecheck=sources.readRecheck
   return prepareRegisteredBidFindingRecheck({...host,runtime,assertCurrent},request,finding=>readRecheck({request,finding},signal))
  }
  if(name==='bid.tasks.registerRecheck'&&sources.readRecheck){
   const {findingId,expectedFindingVersion,requestKey,prompt='复验问题'}=input
   if(Object.keys(input).some(key=>!['findingId','expectedFindingVersion','requestKey','prompt'].includes(key))||
    !identity(findingId)||!identity(expectedFindingVersion)||!identity(requestKey)||typeof prompt!=='string'||
    !prompt.trim()||!sources.submitAction)throw Error('BID_FINDINGS_PAGE_REQUEST')
   const request=Object.freeze({projectId:host.projectId,findingId,expectedFindingVersion,requestKey})
   const prepared=await prepareRegisteredBidFindingRecheck({...host,runtime,assertCurrent},request,
    finding=>sources.readRecheck?.({request,finding},signal)??Promise.reject(Error('BID_FINDINGS_PAGE_REQUEST')))
   prepared.assertCurrent()
   return Object.freeze({state:'SUBMITTED' as const,prepared,
    receipt:await sources.submitAction({operationId:'44',requestKey,prompt,
     inputs:{record:prepared.record,requestDigest:prepared.requestDigest}}),
    assertCurrent:prepared.assertCurrent})
  }
  if(name!=='bid.tasks.readFindings'||Object.keys(input).length!==0||!sources.readCoverage)throw Error('BID_FINDINGS_PAGE_REQUEST')
  const source=await sources.readCoverage(signal)
  assertCurrent()
  return readFindingsForCompletedCoverage({...host,runtime,assertCurrent},source)
 }}
}
