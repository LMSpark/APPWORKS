/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/channel-receipt-pairing
 * 职责：第53项将接收方回执配回原办理，保留原事件与各取得来源。
 * 边界：多笔候选无法唯一配对时保留待核，收件效力另行判断。
 * AI用途：按原渠道、操作和对象引用区分递交及撤回回执。
 */
import {parseDecisionTime} from '../../decision-time'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'

/** 回执和原办理必须一致的项目、标段、主体和渠道。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 区分同一项目不同标段的范围。 */
    lotId:string;
    /** 定位本次决定或责任所涉及的主体。 */
    subjectId:string;
    /** 标识提交或接收记录所使用的渠道。 */
    channelId:string
  }>
/** 含事件与获知时点、来源及对应操作的渠道记录。 */
type Receipt=Scope&Readonly<{
 /** 定位本次处理所关联的原始事件。 */
 eventRef:string;
   /** 指向变更前所依据的原对象。 */
   sourceRef:string;
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'RECEIVED'|'REJECTED'|'WITHDRAWAL_CONFIRMED'
 /** 业务事件实际发生的时间。 */
 eventAt:string;
   /** 记录该事实何时已知，独立于业务生效时间。 */
   knownAt:string;
   /** 指向结果所对应的原始操作。 */
   operationRef:string|null;
   /** 定位本次事件所作用的原始对象。 */
   objectRef:string|null
}>
/** 可与原回执配对的办理试次及可选撤回目标。 */
type Candidate=Scope&Readonly<{
  /** 按原始尝试关联请求、回执和后续核验。 */
  attemptRef:string;
  /** 指向结果所对应的原始操作。 */
  operationRef:string|null;
  /** 定位本次事件所作用的原始对象。 */
  objectRef:string|null;
  /** 精确指向拟撤回的原业务对象。 */
  withdrawalTargetRef?:string
}>
const time=(value:string)=>parseDecisionTime(value,'CHANNEL_RECEIPT_TIME')

/** 候选由原渠道记录提供；项目、主体或相同报价不足以配批。 */
export function pairOriginalChannelReceipt(scope:Scope,receiptReads:readonly Receipt[],attempts:readonly Candidate[]){
 const keys=['projectId','lotId','subjectId','channelId'] as const
 const matchesScope=(record:Scope)=>keys.every(key=>identity(scope[key])&&record[key]===scope[key])
 const first=receiptReads[0]
 if(!first||!identity(first.eventRef))throw Error('CHANNEL_RECEIPT_SCOPE')
 const eventTime=time(first.eventAt),sources=new Map<string,string>()
 for(const receipt of receiptReads){
  const known=time(receipt.knownAt)
  if(!matchesScope(receipt)||receipt.eventRef!==first.eventRef||!identity(receipt.sourceRef)||
   !['RECEIVED','REJECTED','WITHDRAWAL_CONFIRMED'].includes(receipt.kind)||
   [receipt.operationRef,receipt.objectRef].some(value=>value!==null&&!identity(value)))throw Error('CHANNEL_RECEIPT_SCOPE')
  if(receipt.kind!==first.kind||time(receipt.eventAt)!==eventTime||receipt.operationRef!==first.operationRef||receipt.objectRef!==first.objectRef)
   throw Error('CHANNEL_RECEIPT_CONFLICT')
  if(known<eventTime)throw Error('CHANNEL_RECEIPT_TIME')
  const earlier=sources.get(receipt.sourceRef)
  if(earlier===undefined||known<time(earlier))sources.set(receipt.sourceRef,receipt.knownAt)
 }
 const seen=new Set<string>()
 const compatible=attempts.filter(attempt=>{
  if(!matchesScope(attempt)||!identity(attempt.attemptRef)||seen.has(attempt.attemptRef)||
   attempt.withdrawalTargetRef!==undefined&&(!identity(attempt.withdrawalTargetRef)||attempt.withdrawalTargetRef===attempt.attemptRef)||
   [attempt.operationRef,attempt.objectRef].some(value=>value!==null&&!identity(value)))throw Error('CHANNEL_RECEIPT_SCOPE')
  seen.add(attempt.attemptRef)
  return (first.kind==='WITHDRAWAL_CONFIRMED'?attempt.withdrawalTargetRef!==undefined:
   first.kind==='RECEIVED'?attempt.withdrawalTargetRef===undefined:true)&&
   (first.operationRef!==null||first.objectRef!==null)&&
   (first.operationRef===null||first.operationRef===attempt.operationRef)&&
   (first.objectRef===null||first.objectRef===attempt.objectRef)
 })
 const paired=compatible.length===1?compatible[0]:undefined
 const attemptRef=paired?.attemptRef??null
 return Object.freeze({
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:first.projectId,
     /** 区分同一项目不同标段的范围。 */
     lotId:first.lotId,
     /** 定位本次决定或责任所涉及的主体。 */
     subjectId:first.subjectId,
     /** 标识提交或接收记录所使用的渠道。 */
     channelId:first.channelId,
  /** 定位本次处理所关联的原始事件。 */
  eventRef:first.eventRef,
    /** 区分本次判断所依据的业务对象类型。 */
    kind:first.kind,
    /** 业务事件实际发生的时间。 */
    eventAt:first.eventAt,
    /** 按原始尝试关联请求、回执和后续核验。 */
    attemptRef,
    /** 指向结果所对应的原始操作。 */
    operationRef:first.operationRef,
    /** 定位本次事件所作用的原始对象。 */
    objectRef:first.objectRef,
  /** 精确指向拟撤回的原业务对象。 */
  withdrawalTargetRef:paired?.withdrawalTargetRef??null,
  /** 本次业务处理所处的阶段。 */
  state:attemptRef===null?'PENDING_PAIR':'PAIRED',
  /** 追溯本轮判断所引用的业务来源。 */
  sources:Object.freeze([...sources].map(([sourceRef,knownAt])=>Object.freeze({sourceRef,knownAt})))})
}
