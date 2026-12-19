/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/submission-opening-disposition
 * 职责：第54项按可识别原包分别展示开启和准入的正式处置。
 * 边界：开启和准入分别依据原处置，同阶段冲突不得自行裁决。
 * AI用途：逐包列出开启与准入的原事件和冲突情况。
 */
import {parseDecisionTime} from '../../decision-time'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'

/** 开启与准入处置对应的标段、轮次和原试次对象。 */
type ObjectScope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 区分同一项目不同标段的范围。 */
    lotId:string;
    /** 限定当前招投标业务所属的轮次。 */
    roundId:string;
    /** 按原始尝试关联请求、回执和后续核验。 */
    attemptRef:string;
    /** 定位本次事件所作用的原始对象。 */
    objectRef:string
  }>
/** 带出具方和获知时点的开启或准入决定。 */
type Disposition=ObjectScope&Readonly<{
  /** 定位本次处理所关联的原始事件。 */
  eventRef:string;
  /** 指向原通知的签发方。 */
  issuerRef:string;
  /** 业务事件实际发生的时间。 */
  eventAt:string;
  /** 记录该事实何时已知，独立于业务生效时间。 */
  knownAt:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 记录本次材料或观测所处的业务阶段。 */
   stage:'OPENING';
   /** 本次业务处理所处的阶段。 */
   state:'OPENED'|'OPEN_FAILED'
 }>|
 Readonly<{
   /** 记录本次材料或观测所处的业务阶段。 */
   stage:'ADMISSIBILITY';
   /** 本次业务处理所处的阶段。 */
   state:'ADMITTED'|'EXCLUDED'
 }>
)
const stageStates={
 OPENING:['OPENED','OPEN_FAILED'],
 ADMISSIBILITY:['ADMITTED','EXCLUDED'],
} satisfies Record<Disposition['stage'],readonly string[]>
const time=(value:string)=>parseDecisionTime(value,'SUBMISSION_DISPOSITION_TIME')

/** 各阶段独立核证，相反记录交原出具方确认，不按到达时间覆盖。 */
export function projectSubmissionOpeningDisposition(scope:ObjectScope,source:Readonly<{
 knownAt:string;records:readonly Disposition[];assertCurrent:()=>void
}>){
 const records=[...source.records],known=time(source.knownAt)
 const identityText=()=>JSON.stringify([scope.projectId,scope.lotId,scope.roundId,scope.attemptRef,scope.objectRef,source.knownAt,
  records.map(r=>[r.projectId,r.lotId,r.roundId,r.attemptRef,r.objectRef,r.eventRef,r.issuerRef,r.eventAt,r.knownAt,r.stage,r.state])])
 const original=identityText()
 const assertCurrent=()=>{
  source.assertCurrent()
  for(const record of records)record.assertCurrent()
  if(source.records.length!==records.length||records.some((record,i)=>source.records[i]!==record)||identityText()!==original)
   throw Error('SUBMISSION_DISPOSITION_SCOPE')
 }
 assertCurrent()
 const fields=['projectId','lotId','roundId','attemptRef','objectRef'] as const
 const seen=new Set<string>(),visible:Disposition[]=[]
 if(!fields.every(key=>identity(scope[key])))throw Error('SUBMISSION_DISPOSITION_SCOPE')
 for(const record of records){
  if(fields.some(key=>record[key]!==scope[key])||!identity(record.eventRef)||!identity(record.issuerRef)||seen.has(record.eventRef))
   throw Error('SUBMISSION_DISPOSITION_SCOPE')
  seen.add(record.eventRef)
  const states:readonly string[]|undefined=Object.hasOwn(stageStates,record.stage)?stageStates[record.stage]:undefined
  if(!states?.includes(record.state))throw Error('SUBMISSION_DISPOSITION_STAGE')
  const eventAt=time(record.eventAt),knownAt=time(record.knownAt)
  if(knownAt<eventAt)throw Error('SUBMISSION_DISPOSITION_TIME')
  if(knownAt<=known)visible.push(record)
 }
 const project=(stage:Disposition['stage'])=>{
  const evidence=visible.filter(record=>record.stage===stage)
   .map(({eventRef,issuerRef,eventAt,knownAt,state})=>Object.freeze({eventRef,issuerRef,eventAt,knownAt,state}))
  const states=new Set(evidence.map(record=>record.state))
  const state=states.size>1?'PENDING_CONFLICT':evidence[0]?.state??'PENDING'
  return Object.freeze({state,evidence:Object.freeze(evidence)})
 }
 return Object.freeze({...scope,knownAt:source.knownAt,
  opening:project('OPENING'),admissibility:project('ADMISSIBILITY'),assertCurrent})
}
