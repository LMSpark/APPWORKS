/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/submission-receipt-effects
 * 职责：将第53项已配对事件及适用规则判定交给第54项截止对账。
 * 边界：按已知来源和规则决定计算，渠道事件不直接等于递交生效。
 * AI用途：把收件、替换或撤回判定交给截止对账并追溯每项来源。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import type {pairOriginalChannelReceipt} from './channel-receipt-pairing'
import {reconcileSubmissionDeadline,parseSubmissionReconciliationTime as time} from '../submission-reconciliation'

/** 已归并取得来源的渠道事件及配对结果。 */
type Receipt=ReturnType<typeof pairOriginalChannelReceipt>
/**
 * 指定截止点、获知时点和应交事项的对账参数。
 * @property cutoffAt 限定纳入本轮判断的截止时间。
 * @property knownAt 记录该事实何时已知，独立于业务生效时间。
 * @property obligationIds 本次需要覆盖的履约要求标识。
 * @property effects 本次决定对已有业务对象产生的影响。
 */
type DeadlineInput=Parameters<typeof reconcileSubmissionDeadline>[0]
/** 纳入截止对账的单项递交效力事件。 */
type Effect=DeadlineInput['effects'][number]
/** 具备原规则和有效性证明的渠道效力判断。 */
type Decision=Omit<Effect,'knownAt'|'kind'>&Readonly<{
 /** 记录该事实何时已知，独立于业务生效时间。 */
 knownAt:string;
   /** 定位本次核查实际采用的业务规则。 */
   ruleRef:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>&(Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'RECEIVED'|'WITHDRAWN'
}>|Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'REPLACED';priorAttemptRef:string}>)

/** 交接当时已知的渠道事件。已判定仅覆盖列出的义务，截止效力仍由逐项对账给出。 */
function reviewReceipts(receipts:readonly Receipt[],effects:readonly Effect[],known:number){
 const obligations=new Map<string,string[]>()
 for(const effect of effects){
  if(time(effect.knownAt)>known)continue
  const list=obligations.get(effect.eventRef)??[]
  list.push(effect.obligationId)
  obligations.set(effect.eventRef,list)
 }
 return Object.freeze(receipts.flatMap(receipt=>{
  const {eventRef,eventAt,kind,operationRef,objectRef,attemptRef,withdrawalTargetRef}=receipt
  const occurred=time(eventAt)
  const sources=receipt.sources.filter(item=>{
   const acquired=time(item.knownAt)
   if(acquired<occurred)throw Error('SUBMISSION_RECONCILIATION_TIME')
   return acquired<=known
  })
  if(!sources.length)return []
  const obligationIds=Object.freeze(obligations.get(eventRef)??[])
  const status=receipt.state==='PENDING_PAIR'?'PENDING_PAIR':kind==='REJECTED'?'REJECTED':
   obligationIds.length?'ADJUDICATED':'PENDING_EFFECT'
  return [Object.freeze({eventRef,eventAt,kind,operationRef,objectRef,attemptRef,withdrawalTargetRef,
   status,obligationIds,sources:Object.freeze(sources)})]
 }))
}

/** 回执配对与效力判定同时具备后入账，补证按实际获知时点重核。 */
export function reconcileSubmissionReceiptEffects(input:Omit<DeadlineInput,'effects'>,source:Readonly<{
 scope:Pick<Receipt,'projectId'|'lotId'|'subjectId'|'channelId'>
 receipts:readonly Receipt[];decisions:readonly Decision[];assertCurrent:()=>void
}>){
 const decisions=[...source.decisions]
 const receipts=[...source.receipts]
 const evidenceKey=()=>JSON.stringify([
  input.cutoffAt,input.knownAt,input.obligationIds,
  [source.scope.projectId,source.scope.lotId,source.scope.subjectId,source.scope.channelId],
  receipts.map(item=>[item.projectId,item.lotId,item.subjectId,item.channelId,item.eventRef,item.eventAt,item.kind,
   item.operationRef,item.objectRef,item.attemptRef,item.withdrawalTargetRef,item.state,
   item.sources.map(origin=>[origin.sourceRef,origin.knownAt])]),
  decisions.map(item=>[item.kind,item.eventRef,item.obligationId,item.attemptRef,item.effectiveAt,item.knownAt,
   item.ruleRef,item.kind==='REPLACED'?item.priorAttemptRef:null]),
 ])
 const original=evidenceKey()
 const assertCurrent=()=>{
  source.assertCurrent()
  for(const decision of decisions)decision.assertCurrent()
  if(source.receipts.length!==receipts.length||receipts.some((item,index)=>source.receipts[index]!==item)||
   source.decisions.length!==decisions.length||decisions.some((item,index)=>source.decisions[index]!==item)||
   evidenceKey()!==original)throw Error('SUBMISSION_RECEIPT_EFFECT_STALE')
 }
 assertCurrent()
 const byEvent=new Map(source.receipts.map(receipt=>[receipt.eventRef,receipt]))
 const error='SUBMISSION_RECEIPT_EFFECT_SCOPE'
 const keys=['projectId','lotId','subjectId','channelId'] as const
 if(byEvent.size!==source.receipts.length||keys.some(key=>!identity(source.scope[key])||
  source.receipts.some(receipt=>receipt[key]!==source.scope[key])))throw Error(error)
 const adjudicated=decisions.map(decision=>{
  const receipt=byEvent.get(decision.eventRef)
  const kind=decision.kind==='WITHDRAWN'?'WITHDRAWAL_CONFIRMED':'RECEIVED'
  if(!['RECEIVED','WITHDRAWN','REPLACED'].includes(decision.kind)||receipt?.state!=='PAIRED'||receipt.kind!==kind||
   (decision.kind==='WITHDRAWN'?receipt.withdrawalTargetRef:receipt.attemptRef)!==decision.attemptRef||
   !identity(decision.ruleRef))throw Error(error)
  const earliest=receipt.sources[0]
  if(!earliest)throw Error(error)
  const eventAt=time(receipt.eventAt)
  if(receipt.sources.some(item=>time(item.knownAt)<eventAt))throw Error('SUBMISSION_RECONCILIATION_TIME')
  const first=receipt.sources.reduce((earlier,item)=>time(item.knownAt)<time(earlier)?item.knownAt:earlier,earliest.knownAt)
  const knownAt=time(first)>time(decision.knownAt)?first:decision.knownAt
  const base={eventRef:decision.eventRef,obligationId:decision.obligationId,attemptRef:decision.attemptRef,
   effectiveAt:decision.effectiveAt,knownAt}
  const effect:Effect=decision.kind==='REPLACED'?{...base,kind:decision.kind,priorAttemptRef:decision.priorAttemptRef}:{...base,kind:decision.kind}
  return {effect,receipt,ruleRef:decision.ruleRef}
 })
 const effects=adjudicated.map(item=>item.effect)
 const result=reconcileSubmissionDeadline({...input,effects})
 const known=time(result.knownAt),cutoff=time(result.cutoffAt)
 const receiptReview=reviewReceipts(source.receipts,effects,known)
 const evidence=adjudicated.filter(({effect})=>time(effect.knownAt)<=known&&time(effect.effectiveAt)<=cutoff)
  .map(({effect,receipt,ruleRef})=>Object.freeze({...effect,ruleRef,receiptEventAt:receipt.eventAt,
   receiptAttemptRef:receipt.attemptRef,
   sources:Object.freeze(receipt.sources.filter(item=>time(item.knownAt)<=known))}))
 assertCurrent()
 return Object.freeze({...result,receiptReview,scope:Object.freeze({...source.scope}),evidence:Object.freeze(evidence),assertCurrent})
}
