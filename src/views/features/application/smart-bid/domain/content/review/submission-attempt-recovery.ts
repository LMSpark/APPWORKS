/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission-attempt-recovery
 * 职责：第52项核对原办理结果，区分上传、实发、撤回及权威未执行。
 * 边界：原请求回查不能代替渠道收件，组合办理分别核实发和撤回。
 * AI用途：核对原请求的上传文件、发出对象及撤回目标，保留冲突线索。
 */
import {snapshotReferenceIdentity as identity} from '../references/snapshot-reference-values'

/** 按项目、标段、主体、渠道、试次及原请求摘要限定的恢复范围。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 区分同一项目不同标段的范围。 */
    lotId:string;
    /** 定位本次决定或责任所涉及的主体。 */
    subjectId:string;
    /** 标识提交或接收记录所使用的渠道。 */
    channelId:string;
    /** 按原始尝试关联请求、回执和后续核验。 */
    attemptRef:string;
  /** 用于确认核验对象与原请求内容一致的摘要。 */
  requestDigest:string
}>
/** 同一试次的上传、实发、撤回或权威未执行记录。 */
type Event=Scope&Readonly<{
  /** 定位本次处理所关联的原始事件。 */
  eventRef:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'UPLOADED';fileVersionId:string}>|
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'DISPATCHED';actualObjectRef:string;uploadEventRef?:string}>|
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'WITHDRAWAL_SENT';targetAttemptRef:string}>|
 Readonly<{
   /** 区分本次判断所依据的业务对象类型。 */
   kind:'NOT_EXECUTED'
 }>
)

/** 留存逐笔可读线索。冲突时不得从这些线索推断唯一结果或重新派发。 */
function readObservation(event:Event,uploads:ReadonlyMap<string,string>,target:string|undefined){
 const {eventRef,kind}=event
 const error='SUBMISSION_ATTEMPT_RECOVERY_EVIDENCE'
 if(kind==='UPLOADED')return Object.freeze({kind,eventRef,fileVersionId:event.fileVersionId})
 if(kind==='NOT_EXECUTED')return Object.freeze({kind,eventRef})
 if(kind==='WITHDRAWAL_SENT'){
  const {targetAttemptRef}=event
  if(!identity(targetAttemptRef)||targetAttemptRef===event.attemptRef||target!==undefined&&targetAttemptRef!==target)
   throw Error(error)
  return Object.freeze({kind,eventRef,targetAttemptRef})
 }
 const {actualObjectRef,uploadEventRef}=event
 if(!identity(actualObjectRef)||uploadEventRef!==undefined&&!identity(uploadEventRef))throw Error(error)
 return Object.freeze({kind,eventRef,actualObjectRef,uploadEventRef:uploadEventRef??null,
  uploadedFileVersionId:uploadEventRef===undefined?null:uploads.get(uploadEventRef)??null})
}

/** 仅返回唯一、同请求的原办理事实；上传本身保留为待查线索。 */
export function recoverSubmissionAttempt(scope:Scope,source:Readonly<{events:readonly Event[];assertCurrent:()=>void;
 combinedWithdrawalTarget?:string}>){
 const events=[...source.events]
 const target=source.combinedWithdrawalTarget
 const fields=['projectId','lotId','subjectId','channelId','attemptRef','requestDigest'] as const
 const initial={...scope}
 const snapshots=events.map(event=>({...event}))
 const assertCurrent=()=>{
  source.assertCurrent()
  for(const event of events)event.assertCurrent()
  if(fields.some(key=>scope[key]!==initial[key]))throw Error('SUBMISSION_ATTEMPT_RECOVERY_SCOPE')
  if(source.combinedWithdrawalTarget!==target||source.events.length!==events.length||snapshots.some((snapshot,index)=>{
   const event=source.events[index]
   if(!event||event!==events[index]||event.eventRef!==snapshot.eventRef||event.kind!==snapshot.kind||
    fields.some(key=>event[key]!==snapshot[key]))return true
   if(event.kind==='UPLOADED'&&snapshot.kind==='UPLOADED')return event.fileVersionId!==snapshot.fileVersionId
   if(event.kind==='WITHDRAWAL_SENT'&&snapshot.kind==='WITHDRAWAL_SENT')return event.targetAttemptRef!==snapshot.targetAttemptRef
   return event.kind==='DISPATCHED'&&snapshot.kind==='DISPATCHED'&&
    (event.actualObjectRef!==snapshot.actualObjectRef||event.uploadEventRef!==snapshot.uploadEventRef)
  }))throw Error('SUBMISSION_ATTEMPT_RECOVERY_EVIDENCE')
 }
 assertCurrent()
 const {projectId,lotId,subjectId,channelId,attemptRef,requestDigest}=scope
 if(![projectId,lotId,subjectId,channelId,attemptRef].every(identity)||!/^[a-f0-9]{64}$/u.test(requestDigest))
  throw Error('SUBMISSION_ATTEMPT_RECOVERY_SCOPE')
 const seen=new Set<string>(),uploads=new Map<string,string>()
 for(const event of events){
  if(event.projectId!==projectId||event.lotId!==lotId||event.subjectId!==subjectId||event.channelId!==channelId||
   event.attemptRef!==attemptRef||event.requestDigest!==requestDigest||!identity(event.eventRef)||seen.has(event.eventRef))
   throw Error('SUBMISSION_ATTEMPT_RECOVERY_SCOPE')
  seen.add(event.eventRef)
  if(event.kind==='UPLOADED'){
   if(!identity(event.fileVersionId))throw Error('SUBMISSION_ATTEMPT_RECOVERY_EVIDENCE')
   uploads.set(event.eventRef,event.fileVersionId)
  }
 }
 const observations=Object.freeze(events.map(item=>readObservation(item,uploads,target)))
 const outcomes=observations.filter(item=>item.kind!=='UPLOADED')
 const event=outcomes.length===1?outcomes[0]:undefined
 const base={projectId,lotId,subjectId,channelId,attemptRef,requestDigest,observations,
  eventRefs:Object.freeze([...seen]),assertCurrent}

 if(target!==undefined){
  const error='SUBMISSION_ATTEMPT_RECOVERY_EVIDENCE'
  if(!identity(target)||target===attemptRef)throw Error(error)
  const dispatched=outcomes.filter(item=>item.kind==='DISPATCHED')
  const withdrawn=outcomes.filter(item=>item.kind==='WITHDRAWAL_SENT')
  const terminal=outcomes.filter(item=>item.kind==='NOT_EXECUTED')
  if(terminal.length===1&&outcomes.length===1&&terminal[0])
   return Object.freeze({...base,status:'NOT_EXECUTED' as const,evidenceRef:terminal[0].eventRef})
  if(terminal.length)return Object.freeze({...base,status:'UNKNOWN' as const})
  const dispatch=dispatched.length===1?dispatched[0]:undefined
  const withdrawal=withdrawn.length===1?withdrawn[0]:undefined
  const newDelivery=dispatch&&(dispatch.uploadEventRef===null||dispatch.uploadedFileVersionId!==null)?Object.freeze({
   evidenceRef:dispatch.eventRef,actualObjectRef:dispatch.actualObjectRef,uploadedFileVersionId:dispatch.uploadedFileVersionId,
  }):null
  const oldWithdrawal=withdrawal?Object.freeze({evidenceRef:withdrawal.eventRef,targetAttemptRef:target}):null
  const status=newDelivery&&oldWithdrawal?'COMBINED_SENT':newDelivery||oldWithdrawal?'PARTIAL':'UNKNOWN'
  return Object.freeze({...base,status,newDelivery,oldWithdrawal})
 }
 if(!event)return Object.freeze({...base,status:'UNKNOWN' as const})
 const evidenceRef=event.eventRef
 if(event.kind==='NOT_EXECUTED')return Object.freeze({...base,status:event.kind,evidenceRef})
 if(event.kind==='WITHDRAWAL_SENT'){
  return Object.freeze({...base,status:event.kind,evidenceRef,targetAttemptRef:event.targetAttemptRef})
 }
 const {uploadedFileVersionId}=event
 if(event.uploadEventRef!==null&&uploadedFileVersionId===null)return Object.freeze({...base,status:'UNKNOWN' as const})
 return Object.freeze({...base,status:event.kind,evidenceRef,actualObjectRef:event.actualObjectRef,uploadedFileVersionId})
}
