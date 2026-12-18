/**
 * @module app:views/features/application/smart-bid/domain/content/review/submission/submission-opening-disposition
 * 职责：第54项按可识别原包分别展示开启和准入的正式处置。
 * 边界：开启和准入分别依据原处置，同阶段冲突不得自行裁决。
 * AI用途：逐包列出开启与准入的原事件和冲突情况。
 */
import {parseDecisionTime} from '../../decision-time'
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'

/** 开启与准入处置对应的标段、轮次和原试次对象。 */
type ObjectScope=Readonly<{projectId:string;lotId:string;roundId:string;attemptRef:string;objectRef:string}>
/** 带出具方和获知时点的开启或准入决定。 */
type Disposition=ObjectScope&Readonly<{eventRef:string;issuerRef:string;eventAt:string;knownAt:string;assertCurrent:()=>void}>&(
 Readonly<{stage:'OPENING';state:'OPENED'|'OPEN_FAILED'}>|
 Readonly<{stage:'ADMISSIBILITY';state:'ADMITTED'|'EXCLUDED'}>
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
