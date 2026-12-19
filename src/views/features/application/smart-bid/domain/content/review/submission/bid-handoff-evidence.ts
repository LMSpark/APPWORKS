/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/bid-handoff-evidence
 * 职责：第59项核本轮实际签收，按固定事项版本交接后续责任。
 * 边界：原版签收只覆盖对应事项和接收方，换版须重新签收。
 * AI用途：检查未结事项的跟踪人、期限和同版签收依据。
 */
import {readDecisionTime} from '../../decision-time'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'

/** 责任移交所属项目、标段、轮次与阶段。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 区分同一项目不同标段的范围。 */
    lotId:string;
    /** 限定当前招投标业务所属的轮次。 */
    roundId:string;
    /** 标识项目内当前所处的业务阶段。 */
    stageId:string
  }>
/** 含原责任人、接收方、遗留问题和期限的版本化事项。 */
type Item=Readonly<{
 /** 在本次对象集合内定位具体记录的标识。 */
 id:string;
   /** 指向本次采用的具体版本。 */
   versionRef:string;
   /** 移交之前承担原任务的人员标识。 */
   originalAssigneeId:string;
   /** 明确接收本次工作或材料的人员。 */
   receiverId:string;
   /** 保留移交时尚未解决的问题引用。 */
   openIssueRefs:readonly string[]
 /** 用于回查本次后续跟进的正式记录。 */
 followupRef:string|null;
   /** 下一次跟进要求完成的截止时间。 */
   nextDueAt:string|null
}>
/** 指定事项版本和接收方的签收或退回凭据。 */
type Receipt=Scope&Readonly<{
 /** 定位本次明细核验的目标条目。 */
 itemId:string;
   /** 指向本次采用的具体版本。 */
   versionRef:string;
   /** 明确接收本次工作或材料的人员。 */
   receiverId:string;
   /** 关联任务受理或执行所取得的回执。 */
   taskReceiptRef:string;
   /** 本次业务处理所处的阶段。 */
   state:'ACCEPTED'|'RETURNED'
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>

/** 当前版有权签收才接续责任；旧版签收保留供回查。 */
export function assessBidHandoff(scope:Scope,source:Readonly<{
 items:readonly Item[];receipts:readonly Receipt[];assertCurrent:()=>void
}>){
 source.assertCurrent()
 const receipts=[...source.receipts]
 for(const receipt of receipts)receipt.assertCurrent()
 const fields=['projectId','lotId','roundId','stageId','itemId','versionRef','receiverId','taskReceiptRef','state'] as const
 const original=receipts.map(receipt=>fields.map(field=>receipt[field]))
 const inventory=()=>JSON.stringify([scope.projectId,scope.lotId,scope.roundId,scope.stageId,
  source.items.map(item=>[item.id,item.versionRef,item.originalAssigneeId,item.receiverId,
   [...item.openIssueRefs].sort(),item.followupRef,item.nextDueAt])])
 const originalItems=inventory()
 const assertCurrent=()=>{
  source.assertCurrent()
  for(const receipt of receipts)receipt.assertCurrent()
  const current=source.receipts
  if(inventory()!==originalItems||current.length!==receipts.length||receipts.some((receipt,index)=>current[index]!==receipt||
   fields.some((field,position)=>receipt[field]!==original[index]?.[position])))throw Error('BID_HANDOFF_SCOPE')
 }
 const keys=['projectId','lotId','roundId','stageId'] as const
 const itemIds=new Set(source.items.map(item=>item.id))
 const error='BID_HANDOFF_SCOPE'
 if(keys.some(key=>!identity(scope[key]))||itemIds.size!==source.items.length)throw Error(error)
 const receiptKey=(id:string,version:string)=>JSON.stringify([id,version])
 const byVersion=new Map<string,Receipt>()
 const receiptRefs=new Set<string>()
 for(const receipt of receipts){
  const key=receiptKey(receipt.itemId,receipt.versionRef)
  if(!['ACCEPTED','RETURNED'].includes(receipt.state)||keys.some(field=>scope[field]!==receipt[field])||!itemIds.has(receipt.itemId)||
   ![receipt.taskReceiptRef,receipt.versionRef,receipt.receiverId].every(identity)||byVersion.has(key)||
   receiptRefs.has(receipt.taskReceiptRef))throw Error(error)
  byVersion.set(key,receipt)
  receiptRefs.add(receipt.taskReceiptRef)
 }
 const items=source.items.map(item=>{
  const {id,versionRef,originalAssigneeId,receiverId,followupRef,nextDueAt}=item
  const openIssueRefs=Object.freeze([...item.openIssueRefs])
  if(![id,versionRef,originalAssigneeId,receiverId,...openIssueRefs].every(identity)||
   new Set(openIssueRefs).size!==openIssueRefs.length)throw Error(error)
  const receipt=byVersion.get(receiptKey(id,versionRef))
  if(receipt&&receipt.receiverId!==receiverId)throw Error(error)
  const hasFollowup=openIssueRefs.length===0||
   identity(followupRef)&&nextDueAt!==null&&readDecisionTime(nextDueAt)!==undefined
  const state=!hasFollowup?'FOLLOWUP_REQUIRED':receipt?.state==='ACCEPTED'?'ACCEPTED':
   receipt?.state==='RETURNED'?'RETURNED':'AWAITING_ACCEPTANCE'
  return Object.freeze({id,versionRef,originalAssigneeId,receiverId,followupRef,nextDueAt,openIssueRefs,state,
   taskReceiptRef:receipt?.taskReceiptRef??null,trackingAssigneeId:state==='ACCEPTED'?receiverId:originalAssigneeId})
 })
 assertCurrent()
 return Object.freeze({...scope,items:Object.freeze(items),handoffConfirmed:items.length>0&&items.every(item=>item.state==='ACCEPTED'),assertCurrent})
}

/** 交接差异保留原版签收，只对新增或换版事项重签。 */
export function compareBidHandoffVersions(previous:ReturnType<typeof assessBidHandoff>,current:ReturnType<typeof assessBidHandoff>){
 const assertCurrent=()=>{previous.assertCurrent();current.assertCurrent()}
 assertCurrent()
 const fields=['projectId','lotId','roundId','stageId'] as const
 if(fields.some(field=>previous[field]!==current[field]))throw Error('BID_HANDOFF_SCOPE')
 const originals=new Map(previous.items.map(item=>[item.id,item]))
 const receiptOwners=new Map(previous.items.filter(item=>item.taskReceiptRef!==null).map(item=>[item.taskReceiptRef,item]))
 const items=current.items.map(item=>{
  const original=originals.get(item.id)
  originals.delete(item.id)
  const owner=receiptOwners.get(item.taskReceiptRef)
  if(owner&&(owner.id!==item.id||owner.versionRef!==item.versionRef))throw Error('BID_HANDOFF_VERSION_DRIFT')
  const unchanged=original?.versionRef===item.versionRef
  if(unchanged){
   const originalIssues=[...original.openIssueRefs].sort(),currentIssues=[...item.openIssueRefs].sort()
   if(original.originalAssigneeId!==item.originalAssigneeId||original.receiverId!==item.receiverId||
    original.followupRef!==item.followupRef||original.nextDueAt!==item.nextDueAt||
    JSON.stringify(originalIssues)!==JSON.stringify(currentIssues))throw Error('BID_HANDOFF_VERSION_DRIFT')
  }
  const evidence=unchanged&&item.state==='AWAITING_ACCEPTANCE'&&original.state==='ACCEPTED'?original:item
  const state=unchanged?'UNCHANGED':original?'CHANGED':'ADDED'
  // 原接收方按旧签收追查更正，新版接收方仍须独立签收。
  return Object.freeze({id:item.id,originalVersionRef:original?.versionRef??null,versionRef:item.versionRef,state,
   previous:original??null,receiverId:item.receiverId,
   acceptanceState:evidence.state,requiresAcceptance:evidence.state!=='ACCEPTED',
   acceptanceReceiptRef:evidence.state==='ACCEPTED'?evidence.taskReceiptRef:null,taskReceiptRef:evidence.taskReceiptRef,
   trackingAssigneeId:evidence.trackingAssigneeId,openIssueRefs:item.openIssueRefs,followupRef:item.followupRef,nextDueAt:item.nextDueAt})
 })
 const removed=Object.freeze([...originals.values()].map(item=>Object.freeze({
  id:item.id,versionRef:item.versionRef,taskReceiptRef:item.taskReceiptRef,openIssueRefs:item.openIssueRefs,trackingAssigneeId:item.trackingAssigneeId,
  followupRef:item.followupRef,nextDueAt:item.nextDueAt,
 })))
 const {projectId,lotId,roundId,stageId}=current
 return Object.freeze({projectId,lotId,roundId,stageId,items:Object.freeze(items),removed,assertCurrent})
}
