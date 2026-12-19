/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/tender-outcome-evidence
 * 职责：第58项按主体和轮次固定可证的正式阶段结果，保留更正前的原记录。
 * 边界：只依据原件和明确的更正关系，阶段结果不能反推原递交。
 * AI用途：区分推荐、最终结果和轮次终止，追踪更正及关联通知。
 */
import {parseDecisionTime} from '../../decision-time'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import type {projectTenderFollowupNotices} from '../../references/followup/tender-followup-notice'

/** 项目、标段、轮次、阶段及投标主体组成的结果范围。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 区分同一项目不同标段的范围。 */
    lotId:string;
    /** 限定当前招投标业务所属的轮次。 */
    roundId:string;
    /** 标识项目内当前所处的业务阶段。 */
    stageId:string;
    /** 定位本次决定或责任所涉及的主体。 */
    subjectId:string
  }>
/** 投标主体的资格、推荐及中标结果类别。 */
type SubjectOutcome='QUALIFIED'|'DISQUALIFIED'|'RECOMMENDED'|'AWARDED'|'NOT_AWARDED'
/** 主体结果或轮次终止的正式原件与更正引用。 */
type Event=Omit<Scope,'subjectId'>&Readonly<{
 /** 定位本次处理所关联的原始事件。 */
 eventRef:string;
   /** 指向原通知的签发方。 */
   issuerRef:string;
   /** 锁定本次材料所依据的文档版本。 */
   documentVersionId:string;
   /** 业务事件实际发生的时间。 */
   eventAt:string;
   /** 记录该事实何时已知，独立于业务生效时间。 */
   knownAt:string
 /** 指向本次正式取代的原记录。 */
 supersedesRef:string|null;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>&(Readonly<{
  /** 定位本次决定或责任所涉及的主体。 */
  subjectId:string;
  /** 区分本次判断所依据的业务对象类型。 */
  kind:SubjectOutcome
}>|Readonly<{
  /** 定位本次决定或责任所涉及的主体。 */
  subjectId:null;
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'ROUND_TERMINATED'
}>)
const time=(value:string)=>parseDecisionTime(value,'TENDER_OUTCOME_TIME')

/** 仅按正式原件确定结果，公告日期或总价不用于反推递交事实。 */
export function projectTenderOutcome(scope:Scope,source:Readonly<{
 knownAt:string;officialEvents:readonly Event[];assertCurrent:()=>void
}>){
 const events=[...source.officialEvents]
 const identityText=()=>JSON.stringify([scope.projectId,scope.lotId,scope.roundId,scope.stageId,scope.subjectId,source.knownAt,
  events.map(e=>[e.projectId,e.lotId,e.roundId,e.stageId,e.subjectId,e.eventRef,e.issuerRef,e.documentVersionId,
   e.eventAt,e.knownAt,e.supersedesRef,e.kind])])
 const original=identityText()
 const assertCurrent=()=>{
  source.assertCurrent()
  for(const event of events)event.assertCurrent()
  if(source.officialEvents.length!==events.length||events.some((event,i)=>source.officialEvents[i]!==event)||
   identityText()!==original)throw Error('TENDER_OUTCOME_SCOPE')
 }
 assertCurrent()
 const fields=['projectId','lotId','roundId','stageId'] as const
 if(![...fields.map(key=>scope[key]),scope.subjectId].every(identity))throw Error('TENDER_OUTCOME_SCOPE')
 const knownAt=time(source.knownAt)
 const known=new Map<string,Event>(),seen=new Set<string>()
 for(const event of events){
  const expectedSubject=event.kind==='ROUND_TERMINATED'?null:scope.subjectId
  if(fields.some(key=>event[key]!==scope[key])||event.subjectId!==expectedSubject||
   ![event.eventRef,event.issuerRef,event.documentVersionId].every(identity)||seen.has(event.eventRef))
   throw Error('TENDER_OUTCOME_SCOPE')
  seen.add(event.eventRef)
  const eventTime=time(event.eventAt),acquiredTime=time(event.knownAt)
  if(acquiredTime<eventTime)throw Error('TENDER_OUTCOME_TIME')
  if(acquiredTime<=knownAt)known.set(event.eventRef,event)
 }
 const superseded=new Set<string>(),pending=new Set<string>()
 for(const event of known.values()){
  if(event.supersedesRef===null)continue
  const prior=known.get(event.supersedesRef)
  if(!prior){pending.add(event.eventRef);continue}
  if(prior===event||prior.subjectId!==event.subjectId||time(prior.eventAt)>=time(event.eventAt))
   throw Error('TENDER_OUTCOME_CORRECTION_SCOPE')
  superseded.add(prior.eventRef)
 }
 const unresolved=(event:Event)=>{
  let ancestor:Event|undefined=event
  while(ancestor){
   if(pending.has(ancestor.eventRef))return true
   ancestor=ancestor.supersedesRef===null?undefined:known.get(ancestor.supersedesRef)
  }
  return false
 }
 const pendingEvents=[...known.values()].filter(unresolved)
 const active=[...known.values()].filter(event=>!superseded.has(event.eventRef)&&!unresolved(event))
 const subjects=active.filter(event=>event.subjectId!==null&&event.kind!=='RECOMMENDED')
 const kinds=new Set(subjects.map(event=>event.kind))
 const recommended=active.some(event=>event.kind==='RECOMMENDED')
 const subjectState=pendingEvents.some(event=>event.subjectId!==null)?'PENDING_CORRECTION':
  kinds.size>1?'PENDING_CONFLICT':subjects[0]?.kind??(recommended?'RECOMMENDED':'PENDING')
 const roundState=pendingEvents.some(event=>event.subjectId===null)?'PENDING_CORRECTION':
  active.some(event=>event.kind==='ROUND_TERMINATED')?'TERMINATED':'UNCONFIRMED'
 const compareEvents=(left:Event,right:Event)=>time(left.eventAt)-time(right.eventAt)||
  (left.eventRef<right.eventRef?-1:left.eventRef>right.eventRef?1:0)
 const evidence=[...known.values()].sort(compareEvents).map(({eventRef,issuerRef,documentVersionId,kind,eventAt,knownAt:acquiredAt,supersedesRef})=>
  Object.freeze({eventRef,issuerRef,documentVersionId,kind,eventAt,acquiredAt,supersedesRef}))
 assertCurrent()
 return Object.freeze({...scope,knownAt:source.knownAt,subjectState,roundState,evidence:Object.freeze(evidence),
  pendingCorrectionRefs:Object.freeze(pendingEvents.sort(compareEvents).map(event=>event.eventRef)),assertCurrent})
}

/** 已被更正的通知仍可供追溯原处置，关联由正式处置原据提供。 */
export function linkTenderOutcomeFollowup(outcome:ReturnType<typeof projectTenderOutcome>,
 notices:ReturnType<typeof projectTenderFollowupNotices>,link:Readonly<{
 outcomeEventRef:string;noticeId:string;noticeDigest:string;linkRef:string;assertCurrent:()=>void
 }>){
 const {outcomeEventRef,noticeId,noticeDigest,linkRef}=link
 const assertCurrent=()=>{
  outcome.assertCurrent();notices.assertCurrent();link.assertCurrent()
  if(link.outcomeEventRef!==outcomeEventRef||link.noticeId!==noticeId||link.noticeDigest!==noticeDigest||link.linkRef!==linkRef)
   throw Error('TENDER_OUTCOME_FOLLOWUP_SCOPE')
 }
 assertCurrent()
 const fields=['projectId','lotId','roundId','stageId','subjectId'] as const
 if(fields.some(field=>outcome[field]!==notices[field])||
  ![link.outcomeEventRef,link.noticeId,link.linkRef].every(identity)||!/^[a-f0-9]{64}$/u.test(link.noticeDigest))
  throw Error('TENDER_OUTCOME_FOLLOWUP_SCOPE')
 const result=outcome.evidence.find(event=>event.eventRef===link.outcomeEventRef)
 const item=notices.items.find(notice=>notice.event.noticeId===link.noticeId)
 if(!result||!item)return Object.freeze({state:'PENDING_LINK' as const,assertCurrent})
 if(item.eventDigest!==link.noticeDigest||time(item.event.issuedAt)>time(result.eventAt)||result.kind==='ROUND_TERMINATED')
  throw Error('TENDER_OUTCOME_FOLLOWUP_SCOPE')
 return Object.freeze({state:'LINKED' as const,outcomeEventRef:result.eventRef,noticeId:item.event.noticeId,
  noticeDigest:item.eventDigest,noticeVersionId:item.event.documentVersionId,linkRef:link.linkRef,assertCurrent})
}
