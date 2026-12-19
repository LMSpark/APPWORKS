/**
 * @module app:views/features/application/smart-bid/domain/content/references/followup/tender-followup-notice
 * 职责：第57项固定正式后续通知及其已证边界，供下游分派和期限跟踪。
 * 边界：只归并同一事件各来源的获知记录，原件配对和应答核定另行取证。
 * AI用途：区分补充、更正和撤销，追溯原通知链及各自期限。
 */
import {parseDecisionTime} from '../../decision-time'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 原项目、标段、轮次、投标主体和办理阶段。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 区分同一项目不同标段的范围。 */
    lotId:string;
    /** 限定当前招投标业务所属的轮次。 */
    roundId:string;
    /** 定位本次决定或责任所涉及的主体。 */
    subjectId:string;
    /** 标识项目内当前所处的业务阶段。 */
    stageId:string
  }>
/** 含原件版本、发出与获知时点、前件和许可引用的正式来件。 */
type Notice=Scope&Readonly<{
 /** 定位当前处理的正式通知。 */
 noticeId:string;
   /** 锁定本次材料所依据的文档版本。 */
   documentVersionId:string;
   /** 指向变更前所依据的原对象。 */
   sourceRef:string;
   /** 指向原通知的签发方。 */
   issuerRef:string;
   /** 标识提交或接收记录所使用的渠道。 */
   channelId:string
 /** 区分本次判断所依据的业务对象类型。 */
 kind:'INQUIRY'|'CLARIFICATION'|'REVIEW'|'REPRICE_INVITATION'|'OTHER'
 /** 原通知或目标对象发生的实际变化。 */
 change:'INITIAL'|'SUPPLEMENT'|'CORRECTION'|'CANCELLATION';
   /** 关联本次变更所承接的原通知。 */
   previousNoticeRef:string|null
 /** 定位本次操作发生前的原始对象。 */
 originalObjectRef:string|null;
   /** 原通知或决定正式发出的时间。 */
   issuedAt:string;
   /** 记录该事实何时已知，独立于业务生效时间。 */
   knownAt:string;
   /** 按本次要求应完成回复的截止时间。 */
   replyDueAt:string|null
 /** 指向明确获准的操作范围。 */
 permittedScopeRef:string|null;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
const times=(value:string)=>parseDecisionTime(value,'TENDER_FOLLOWUP_TIME')
const noticeFields=['noticeId','documentVersionId','sourceRef','issuerRef','channelId','kind','change','previousNoticeRef',
 'originalObjectRef','issuedAt','knownAt','replyDueAt','permittedScopeRef'] as const

/** 旧包待配也保留正式来件与期限；报价权限由后续原范围核定。 */
export async function prepareTenderFollowupNotice(scope:Scope,notice:Notice){
 notice.assertCurrent()
 const {projectId,lotId,roundId,subjectId,stageId}=scope
 const {noticeId,documentVersionId,sourceRef,issuerRef,channelId,kind,change,previousNoticeRef,
  originalObjectRef,issuedAt,knownAt,replyDueAt,permittedScopeRef}=notice
 const fields=['projectId','lotId','roundId','subjectId','stageId'] as const
 if(fields.some(key=>!identity(scope[key])||notice[key]!==scope[key])||
  ![noticeId,documentVersionId,sourceRef,issuerRef,channelId].every(identity)||
  !['INQUIRY','CLARIFICATION','REVIEW','REPRICE_INVITATION','OTHER'].includes(kind)||
  !['INITIAL','SUPPLEMENT','CORRECTION','CANCELLATION'].includes(change)||
  (change==='INITIAL'?previousNoticeRef!==null:!identity(previousNoticeRef)||previousNoticeRef===noticeId)||
  [originalObjectRef,permittedScopeRef].some(ref=>ref!==null&&!identity(ref)))
  throw Error('TENDER_FOLLOWUP_SCOPE')
 const issued=times(issuedAt)
 if(times(knownAt)<issued||replyDueAt!==null&&times(replyDueAt)<issued)throw Error('TENDER_FOLLOWUP_TIME')
 const record=Object.freeze({projectId,lotId,roundId,subjectId,stageId,noticeId,documentVersionId,sourceRef,issuerRef,channelId,
  kind,change,previousNoticeRef,originalObjectRef,issuedAt,knownAt,replyDueAt,permittedScopeRef})
 const assertCurrent=()=>{
  notice.assertCurrent()
  if(fields.some(key=>scope[key]!==record[key]||notice[key]!==record[key])||
   noticeFields.some(key=>notice[key]!==record[key]))throw Error('TENDER_FOLLOWUP_SCOPE')
 }
 const digest=await hashCanonicalSnapshotText(canonicalSnapshotValue(['spark-bid.followup-notice/1',record]))
 assertCurrent()
 return Object.freeze({record,digest,objectState:'PENDING_PAIR' as const,
  scopeState:permittedScopeRef===null?'PENDING_SCOPE':'REQUIRES_INTERPRETATION',assertCurrent})
}

/** 按同一原通知归并取得记录，维持原文件版本、事实范围和各入口线索。 */
export async function mergeTenderFollowupNoticeReads(scope:Scope,reads:readonly Notice[]){
 const source=[...reads]
 if(!source.length)throw Error('TENDER_FOLLOWUP_SCOPE')
 const checked=await Promise.all(source.map(notice=>prepareTenderFollowupNotice(scope,notice)))
 const first=checked[0]
 if(!first)throw Error('TENDER_FOLLOWUP_SCOPE')
 const eventRecord=(record:typeof first.record)=>{
  const {sourceRef:_source,knownAt:_known,...event}=record
  return event
 }
 const event=eventRecord(first.record)
 const encoded=canonicalSnapshotValue(['spark-bid.followup-event/1',event])
 const origins=new Map<string,string>()
 for(const {record} of checked){
  if(canonicalSnapshotValue(['spark-bid.followup-event/1',eventRecord(record)])!==encoded)
   throw Error('TENDER_FOLLOWUP_SOURCE_CONFLICT')
  const prior=origins.get(record.sourceRef)
  if(prior===undefined||times(record.knownAt)<times(prior))origins.set(record.sourceRef,record.knownAt)
 }
 const eventDigest=await hashCanonicalSnapshotText(encoded)
 const assertCurrent=()=>{
  for(const read of checked)read.assertCurrent()
  if(reads.length!==source.length||source.some((notice,index)=>reads[index]!==notice))throw Error('TENDER_FOLLOWUP_SCOPE')
 }
 assertCurrent()
 return Object.freeze({event:Object.freeze(event),eventDigest,
  origins:Object.freeze([...origins].map(([sourceRef,knownAt])=>Object.freeze({sourceRef,knownAt}))),assertCurrent})
}

/** 按获知时点核原通知关系，续件保留独立期限，更正或撤销才代替原项。 */
export function projectTenderFollowupNotices(scope:Scope,source:Readonly<{
 knownAt:string;notices:ReadonlyArray<Awaited<ReturnType<typeof mergeTenderFollowupNoticeReads>>>;assertCurrent:()=>void
}>){
 const {knownAt}=source,cutoff=times(knownAt),notices=[...source.notices]
 const original={...scope}
 const assertCurrent=()=>{
  source.assertCurrent()
  for(const notice of notices)notice.assertCurrent()
  if(source.knownAt!==knownAt||source.notices.length!==notices.length||notices.some((item,i)=>source.notices[i]!==item)||
   fields.some(key=>scope[key]!==original[key]))throw Error('TENDER_FOLLOWUP_SCOPE')
 }
 const fields=['projectId','lotId','roundId','subjectId','stageId'] as const
 assertCurrent()
 const all=new Set<string>(),visible=new Map<string,(typeof notices)[number]>()
 if(fields.some(key=>!identity(scope[key])))throw Error('TENDER_FOLLOWUP_SCOPE')
 for(const notice of notices){
  const {event,origins}=notice
  if(fields.some(key=>event[key]!==scope[key])||all.has(event.noticeId))throw Error('TENDER_FOLLOWUP_SCOPE')
  all.add(event.noticeId)
  if(origins.some(origin=>times(origin.knownAt)<=cutoff))visible.set(event.noticeId,notice)
 }
 const replaced=new Map<string,number>(),unresolved=new Set<string>()
 for(const {event} of visible.values()){
  const parentRef=event.previousNoticeRef
  if(parentRef===null)continue
  const parent=visible.get(parentRef)
  if(!parent||times(parent.event.issuedAt)>times(event.issuedAt)){
   unresolved.add(event.noticeId)
   continue
  }
  if(event.change==='CORRECTION'||event.change==='CANCELLATION')replaced.set(parentRef,(replaced.get(parentRef)??0)+1)
 }
 const status=(event:(typeof notices)[number]['event'])=>{
  const path=new Set<string>()
  let parent:typeof event|undefined=event
  while(parent){
   if(path.has(parent.noticeId)||unresolved.has(parent.noticeId))return 'PENDING_LINK'
   if((replaced.get(parent.noticeId)??0)>1)return 'PENDING_CONFLICT'
   path.add(parent.noticeId)
   parent=parent.previousNoticeRef===null?undefined:visible.get(parent.previousNoticeRef)?.event
  }
  return replaced.has(event.noticeId)?'SUPERSEDED':event.change==='CANCELLATION'?'CANCELLED':'ACTIVE'
 }
 const items=[...visible.values()].map(({event,eventDigest,origins})=>Object.freeze({
  event,eventDigest,origins:Object.freeze(origins.filter(origin=>times(origin.knownAt)<=cutoff)),
  state:status(event),
 }))
 assertCurrent()
 return Object.freeze({...scope,
   /** 记录该事实何时已知，独立于业务生效时间。 */
   knownAt,
   /** 本次明细检查需要逐项匹配的记录。 */
   items:Object.freeze(items),
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent})
}
