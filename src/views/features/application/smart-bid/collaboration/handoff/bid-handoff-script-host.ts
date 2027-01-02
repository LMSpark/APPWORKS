/**
 * @module app:views/features/application/smart-bid/collaboration/handoff/bid-handoff-script-host
 * 职责：页08按当前项目与轮次回查原移交清单及原任务签收。
 * 边界：只核当前发布范围内的移交和基线，原任务负责签收事实。
 * AI用途：对比本版和前版时分别读取签收，当前版失效后停止追查前版。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {assertRegistrationViewRefreshable,capturePageSelection} from '../../authority/original-registration-view'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {compareBidHandoffVersions} from '@/views/features/application/smart-bid/domain/content/review/submission/bid-handoff-evidence'
import {compareBidFrozenBaselines,readBidFrozenBaseline,readBidProjectScope} from './bid-project-scope-reader'
import {readRegisteredBidHandoff} from './bid-handoff-reader'

/** 原清单回查需要的运行宿主、移交选择和签收来源。 */
type Read=Parameters<typeof readRegisteredBidHandoff>
/** 分别按当前版或前版读取原任务签收，遵循本次调用的取消信号。 */
type ReadReceipts=(scope:Parameters<Read[2]>[0],items:Parameters<Read[2]>[1],signal:AbortSignal,role:'current'|'previous')=>ReturnType<Read[2]>

/** 页面仅提交待查询的移交编号，轮次和签收读取来自当前调用。 */
export function createBidHandoffScriptHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,host:Omit<Read[0],'runtime'>,options:Readonly<{
  selection:Omit<Read[1],'handoffId'>;readReceipts:ReadReceipts;assertCurrent?:()=>void
 }>){
 const {selection,readReceipts}=options
 const scope=Object.freeze({...selection})
 if(![scope.lotId,scope.roundId,scope.stageId].every(identity))throw Error('BID_TENDER_PUBLICATION_SCOPE')
 const {projectId,scenarioId}=host
 const assertOwner=()=>{
  host.assertCurrent();options.assertCurrent?.()
  const active=options.selection
  if(host.projectId!==projectId||host.scenarioId!==scenarioId||active.lotId!==scope.lotId||
   active.roundId!==scope.roundId||active.stageId!==scope.stageId||options.readReceipts!==readReceipts)
   throw Error('BID_HANDOFF_PAGE_STALE')
 }
 return {runtime,assertCurrent:assertOwner,async invoke(name:string,input:unknown,signal:AbortSignal){
  const error='BID_HANDOFF_PAGE_REQUEST'
  if(!isRecord(input))throw Error(error)
  const currentCall=capturePageRuntimeCall(runtime,signal)
  const sameSelection=capturePageSelection(input)
  const assertCurrent=()=>{
   assertOwner()
   if(!currentCall()||!sameSelection())
    throw Error('BID_HANDOFF_PAGE_STALE')
  }
  if(name==='bid.project.readFrozenBaseline'&&Object.keys(input).length===1&&identity(input['baselineId']))
   return readBidFrozenBaseline({...host,runtime,assertCurrent},input['baselineId'])
  if(name==='bid.project.compareFrozenBaselines'){
   const {previousId,currentId}=input
   if(Object.keys(input).length!==2||!identity(previousId)||!identity(currentId)||previousId===currentId)throw Error(error)
   return compareBidFrozenBaselines({...host,runtime,assertCurrent},previousId,currentId)
  }
  if(name==='bid.project.readScope'&&Object.keys(input).length===0)
   return readBidProjectScope({...host,runtime,assertCurrent})
  if(!identity(input['handoffId']))throw Error(error)
  const {handoffId,previousHandoffId}=input
  const compare=name==='bid.handoff.compareVersions'
  if(compare?Object.keys(input).length!==2||!identity(previousHandoffId)||previousHandoffId===handoffId:
   name!=='bid.handoff.readOriginal'||Object.keys(input).length!==1)throw Error(error)
  // 读取前版期间继续核对当前清单和签收，失效后不再请求前版签收。
  const read=(id:string,role:'current'|'previous',check:()=>void)=>readRegisteredBidHandoff({...host,runtime,assertCurrent:check},
   {...scope,handoffId:id,role},(selected,items)=>readReceipts(selected,items,signal,role))
  if(compare){
   const previousView=runtime.resolveView(buildDataViewKey('BidHandoff','previousHandoff',scenarioId))
   if(previousView)assertRegistrationViewRefreshable(previousView,'ORIGINAL_REGISTRATION_VIEW_REQUIRED')
  }
  const current=await read(handoffId,'current',assertCurrent)
  if(!compare||!identity(previousHandoffId))return current
  const previous=await read(previousHandoffId,'previous',current.assertCurrent)
  const comparison=compareBidHandoffVersions(previous,current)
  return Object.freeze({...comparison,handoffId:current.handoffId,previousHandoffId:previous.handoffId})
 }}
}
