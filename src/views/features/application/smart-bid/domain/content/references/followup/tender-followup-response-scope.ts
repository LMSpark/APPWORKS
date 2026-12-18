/**
 * @module app:views/features/application/smart-bid/domain/content/references/followup/tender-followup-response-scope
 * 职责：第57项通知向应答任务交接时核解释、修正和重新报价的原范围。
 * 边界：仅对当前有效通知和指定动作判定，不延伸到其他目标。
 * AI用途：核实解释、修正或重新报价能否覆盖本次请求的全部对象。
 */
import type {projectTenderFollowupNotices} from './tender-followup-notice'
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 按获知时点投影的原通知及替代关系。 */
type Timeline=ReturnType<typeof projectTenderFollowupNotices>
/** 须逐项核定的解释、修正或重新报价动作。 */
type Action='EXPLAIN'|'CORRECT'|'REPRICE'
/** 由原通知摘要、许可范围、规则及各动作目标组成的独立核定依据。 */
type Proof=Readonly<{
 noticeId:string;eventDigest:string;permittedScopeRef:string;ruleRef:string
 allowed:ReadonlyArray<Readonly<{action:Action;targetRefs:readonly string[]}>>
 assertCurrent:()=>void
}>

/** 现行正式通知和独立原文核定均成立时才给出当次答复范围。 */
export function checkTenderFollowupResponseScope(timeline:Timeline,request:Readonly<{
 noticeId:string;action:Action;targetRefs:readonly string[]
}>,proof:Proof|undefined){
 const checkSource=()=>{timeline.assertCurrent();proof?.assertCurrent()}
 checkSource()
 const {noticeId,action}=request,targetRefs=Object.freeze([...request.targetRefs])
 const error='TENDER_FOLLOWUP_RESPONSE_SCOPE'
 if(![noticeId,...targetRefs].every(identity)||!targetRefs.length||new Set(targetRefs).size!==targetRefs.length||
  !['EXPLAIN','CORRECT','REPRICE'].includes(action))throw Error(error)
 const item=timeline.items.find(entry=>entry.event.noticeId===noticeId)
 const assertCurrent=()=>{
  checkSource()
  if(request.noticeId!==noticeId||request.action!==action||request.targetRefs.length!==targetRefs.length||
   targetRefs.some((target,i)=>request.targetRefs[i]!==target))throw Error(error)
 }
 const result={noticeId,action,targetRefs,assertCurrent}
 if(item?.state!=='ACTIVE')return Object.freeze({...result,state:'NOTICE_REQUIRED' as const})
 const {event,eventDigest}=item
 if(!proof||event.permittedScopeRef===null)return Object.freeze({...result,state:'SCOPE_REQUIRED' as const})
 if(proof.noticeId!==noticeId||proof.eventDigest!==eventDigest||proof.permittedScopeRef!==event.permittedScopeRef||
  !identity(proof.ruleRef))throw Error(error)
 const matched=proof.allowed.filter(entry=>entry.action===action)
 const allowed=matched[0]?.targetRefs
 if(matched.length>1||allowed!==undefined&&(!allowed.every(identity)||new Set(allowed).size!==allowed.length))throw Error(error)
 const permitted=allowed!==undefined&&targetRefs.every(target=>allowed.includes(target))
 const {ruleRef}=proof
 const original=allowed&&[...allowed]
 const assertPermission=()=>{
  assertCurrent()
  const entries=proof.allowed.filter(entry=>entry.action===action)
  const targets=entries[0]?.targetRefs
  if(proof.noticeId!==noticeId||proof.eventDigest!==eventDigest||proof.permittedScopeRef!==event.permittedScopeRef||
   proof.ruleRef!==ruleRef||entries.length!==matched.length||targets?.length!==original?.length||
   original?.some((target,i)=>targets?.[i]!==target))throw Error(error)
 }
 return Object.freeze({...result,eventDigest,ruleRef,assertCurrent:assertPermission,replyDueAt:event.replyDueAt,channelId:event.channelId,
  state:permitted?'ALLOWED':'OUTSIDE_SCOPE'})
}
