/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission-reconciliation
 * 职责：按动作54指定截止与获知时点，逐项归并已经核定效力的渠道事件。
 * 边界：事件的生效条件由原规则和渠道证据核定；本函数不认定开启、准入或审批值相符。
 * AI用途：按事项和时点归并收件、替换与撤回，标出效力冲突。
 */
import {parseDecisionTime} from '../decision-time'
import {snapshotReferenceIdentity as identity} from '../references/snapshot-reference-values'

/** 带生效和获知时点的收件、撤回或替换事实。 */
type Effect=Readonly<{
 /** 定位本次处理所关联的原始事件。 */
 eventRef:string;
   /** 定位原始履约要求，供核对交付覆盖范围。 */
   obligationId:string;
   /** 按原始尝试关联请求、回执和后续核验。 */
   attemptRef:string;
   /** 标识该记录实际开始生效的时点。 */
   effectiveAt:string;
   /** 记录该事实何时已知，独立于业务生效时间。 */
   knownAt:string
}> & (Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'RECEIVED'
}>|Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'WITHDRAWN'
}>|Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'REPLACED';priorAttemptRef:string}>)
/** 截止、获知和生效时点必须带时区，避免按浏览器本地时间解释。 */
export function parseSubmissionReconciliationTime(value:string):number{
 return parseDecisionTime(value,'SUBMISSION_RECONCILIATION_TIME')
}

function sameEffect(left:Effect,right:Effect):boolean{
 return left.kind===right.kind&&left.attemptRef===right.attemptRef&&
  (left.kind!=='REPLACED'||right.kind==='REPLACED'&&left.priorAttemptRef===right.priorAttemptRef)
}

/** 空证据保持待核，撤回以后的失败新件不能恢复旧件。 */
export function reconcileSubmissionDeadline(input:Readonly<{
 cutoffAt:string;knownAt:string;obligationIds:readonly string[];effects:readonly Effect[]
}>){
 const cutoff=parseSubmissionReconciliationTime(input.cutoffAt),known=parseSubmissionReconciliationTime(input.knownAt)
 const obligations=new Set(input.obligationIds)
 if(obligations.size!==input.obligationIds.length||!input.obligationIds.every(identity))throw Error('SUBMISSION_RECONCILIATION_SCOPE')
 const seen=new Set<string>(),byObligation=new Map<string,Array<{event:Effect;effective:number}>>()
 for(const event of input.effects){
  const {eventRef,obligationId,attemptRef}=event,key=JSON.stringify([obligationId,eventRef])
  if(!['RECEIVED','WITHDRAWN','REPLACED'].includes(event.kind)||
   !obligations.has(obligationId)||!identity(eventRef)||!identity(attemptRef)||seen.has(key))throw Error('SUBMISSION_RECONCILIATION_SCOPE')
  seen.add(key)
  const effective=parseSubmissionReconciliationTime(event.effectiveAt)
  const acquired=parseSubmissionReconciliationTime(event.knownAt)
  if(effective>cutoff||acquired>known)continue
  const list=byObligation.get(obligationId)??[]
  list.push({event,effective});byObligation.set(obligationId,list)
 }
 const items=input.obligationIds.map(obligationId=>{
  const events=(byObligation.get(obligationId)??[]).sort((a,b)=>a.effective-b.effective)
  let current:string|null=null,previous:typeof events[number]|undefined,needsResolution=false
  const retiredAttempts=new Set<string>()
  let effectiveWithdrawal=false
  for(const entry of events){
   const {event,effective}=entry
   if(previous?.effective===effective){
    if(sameEffect(previous.event,event))continue
    needsResolution=true
    break
   }
   previous=entry
   if(event.kind==='RECEIVED'){
    if(retiredAttempts.has(event.attemptRef)||(current!==null&&current!==event.attemptRef)){needsResolution=true;break}
    current=event.attemptRef
   }else if(event.kind==='REPLACED'){
    if(!identity(event.priorAttemptRef)||event.priorAttemptRef===event.attemptRef||current!==event.priorAttemptRef||retiredAttempts.has(event.attemptRef)){needsResolution=true;break}
    retiredAttempts.add(event.priorAttemptRef)
    current=event.attemptRef
   }else{
    retiredAttempts.add(event.attemptRef)
    if(current===event.attemptRef){
     current=null
     effectiveWithdrawal=true
    }
   }
  }
  const state=needsResolution?'PENDING_EFFECT':current!==null?'EFFECTIVE_ATTEMPT':effectiveWithdrawal?'WITHDRAWN':'PENDING_DELIVERY'
  return Object.freeze({obligationId,state,attemptRef:needsResolution?null:current,
   eventRefs:Object.freeze(events.map(item=>item.event.eventRef))})
 })
 return Object.freeze({
   /** 限定纳入本轮判断的截止时间。 */
   cutoffAt:input.cutoffAt,
   /** 记录该事实何时已知，独立于业务生效时间。 */
   knownAt:input.knownAt,
   /** 本次明细检查需要逐项匹配的记录。 */
   items:Object.freeze(items)})
}
