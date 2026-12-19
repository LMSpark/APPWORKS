/**
 * @module app:views/features/application/smart-bid/collaboration/handoff/bid-handoff-reader
 * 职责：第59项读原移交清单，并沿原任务来源核当前版签收。
 * 边界：原任务签收由正式任务来源提供；移交视图只持有清单及可追溯的事项身份。
 * AI用途：沿标段、轮次和阶段打开原清单，按事项版本验证签收。
 */
import {originalRegistrationView,readOriginalRegistrationView} from '../../authority/original-registration-view'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {assessBidHandoff} from '@/views/features/application/smart-bid/domain/content/review/submission/bid-handoff-evidence'
import type {ContentRevisionReadHost} from '../../authoring/model/content-revision-reader'

/** 项目、标段、轮次和阶段共同限定移交核对范围。 */
type Scope=Parameters<typeof assessBidHandoff>[0]
/**
 * 原清单事项及正式任务签收记录，使用前复核来源有效性。
 * @property items 本次明细检查需要逐项匹配的记录。
 * @property receipts 用于确认本次处理结果的原始回执。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 */
type Source=Parameters<typeof assessBidHandoff>[1]
/** 单项移交的原负责人、接收人、版本及待跟进问题。 */
type Item=Source['items'][number]
const keys=['projectId','lotId','roundId','stageId','handoffId'] as const
const error='BID_HANDOFF_REGISTERED_READ'

/** 页08所属场景按原清单标识固定移交范围。 */
export function bidHandoffReadView(primaryKey:string){
 if(!identity(primaryKey))throw Error(error)
 return originalRegistrationView(primaryKey,keys,['items'])
}

/** 前后清单各用本次场景的独立 DataView，保留两次读取证明。 */
export function bidHandoffScenarioViews(primaryKey:string){
 return {originalHandoff:bidHandoffReadView(primaryKey),previousHandoff:bidHandoffReadView(primaryKey)}
}

function readItem(value:unknown):Item{
 if(!isRecord(value))throw Error(error)
 const {id,versionRef,originalAssigneeId,receiverId,openIssueRefs,followupRef,nextDueAt}=value
 if(!identity(id)||!identity(versionRef)||!identity(originalAssigneeId)||!identity(receiverId)||
  (followupRef!==null&&!identity(followupRef))||(nextDueAt!==null&&!identity(nextDueAt))||!Array.isArray(openIssueRefs))
  throw Error(error)
 const issues=Array.from<unknown>(openIssueRefs)
 if(!issues.every(identity))throw Error(error)
 return Object.freeze({id,versionRef,originalAssigneeId,receiverId,followupRef,nextDueAt,openIssueRefs:Object.freeze(issues)})
}

/** 先核唯一原清单和原可读字段，再请正式任务来源读取其签收。 */
export async function readRegisteredBidHandoff(host:ContentRevisionReadHost,
 selection:Omit<Scope,'projectId'>&Readonly<{handoffId:string;role?:'current'|'previous'}>,
 readReceipts:(scope:Scope,items:readonly Item[])=>Promise<Pick<Source,'receipts'|'assertCurrent'>>){
 const {scenarioId,projectId}=host,{lotId,roundId,stageId,handoffId,role='current'}=selection
 const scope=Object.freeze({projectId,lotId,roundId,stageId}),query={...scope,handoffId}
 host.assertCurrent()
 if(![scenarioId,...Object.values(query)].every(identity))throw Error(error)
 const viewName=role==='previous'?'previousHandoff':'originalHandoff'
 const read=await readOriginalRegistrationView(host,{model:'BidHandoff',viewName,scopeError:error},query)
 const {row}=read
 if(!row||!Array.isArray(row['items']))throw Error(error)
 const assertItems=read.captureFields(['items'])
 const assertCurrent=()=>{
  assertItems()
  if(selection.handoffId!==handoffId||selection.lotId!==lotId||selection.roundId!==roundId||
   selection.stageId!==stageId||(selection.role??'current')!==role)throw Error(error)
 }
 assertCurrent()
 const items=Object.freeze(Array.from<unknown>(row['items']).map(readItem))
 const selected=await readReceipts(scope,items)
 const result=assessBidHandoff(scope,{items,get receipts(){return selected.receipts},assertCurrent:()=>{assertCurrent();selected.assertCurrent()}})
 return Object.freeze({...result,handoffId})
}
