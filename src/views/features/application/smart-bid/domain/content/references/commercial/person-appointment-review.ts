/**
 * @module app:views/features/application/smart-bid/domain/content/references/commercial/person-appointment-review
 * 职责：动作25按已核人员材料、企业用人决定和调配证明确认同一拟任关系。
 * 边界：人员材料、企业决定与调配证明分别核验，不代替原企业任命。
 * AI用途：按岗位、项目和期间核验拟任人员及企业调配依据。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 共同定位拟任人员及其用人单位。 */
type PersonScope=Readonly<{
  /** 关联具体人员的正式标识。 */
  personId:string;
  /** 定位该人员任职的企业。 */
  employerId:string
}>
/** 将人员限定于申报企业、项目、岗位和本次使用范围。 */
type AppointmentScope=PersonScope&Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId:string;
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 定位本次核验所关联的原始位置。 */
    positionRef:string;
    /** 指向原操作允许覆盖的范围。 */
    scopeRef:string;
    /** 指向明确登记的业务用途。 */
    purposeRef:string
  }>
/** 本次拟任关系须覆盖的起止时点。 */
type Period=Readonly<{
  /** 用于定位目标片段的起始位置。 */
  start:number;
  /** 限定目标片段范围的结束位置。 */
  end:number
}>
/** 使用拟任材料和用人决定前复核原依据的检查。 */
type Proof=Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 核对拟任资格所需的人员、企业决定及调配证明。 */
type AppointmentEvidence=Readonly<{
 /** 本次核验所用的证明材料。 */
 material:PersonScope&Proof&Readonly<{versionRef:string}>
 /** 确认本次人员任用的依据。 */
 appointment:AppointmentScope&Period&Proof&Readonly<{decisionRef:string}>
 /** 标明相关人员或资源在目标范围内的可用情况。 */
 availability:(Period&Proof&Readonly<{restricted:false}>)|(Period&Proof&Readonly<{restricted:true
  allocation?:AppointmentScope&Period&Proof&Readonly<{decisionRef:string;intent:'ASSIGN'|'ADJUST'|'RELEASE'}>
 }>)
}>
const scopeFields=['personId','employerId','enterpriseId','projectId','positionRef','scopeRef','purposeRef'] as const

/** 时段为经来源核实的时间戳，返回拟任核验及下游可回查的引用。 */
export function reviewPersonAppointment(request:AppointmentScope&Period,evidence:AppointmentEvidence){
 const {material,appointment,availability}=evidence
 const allocation=availability.restricted?availability.allocation:undefined
 const original={...request},person={...material}
 const {start,end,restricted}=availability,assignment=allocation?{...allocation}:undefined
 const appointed={...appointment}
 const assertCurrent=()=>{
  material.assertCurrent();appointment.assertCurrent();availability.assertCurrent();allocation?.assertCurrent()
  if(evidence.material!==material||evidence.appointment!==appointment||evidence.availability!==availability||
   material.versionRef!==person.versionRef||material.personId!==person.personId||material.employerId!==person.employerId||
   appointment.decisionRef!==appointed.decisionRef||appointment.start!==appointed.start||appointment.end!==appointed.end||
   request.start!==original.start||request.end!==original.end||availability.start!==start||availability.end!==end||
   availability.restricted!==restricted||(availability.restricted&&availability.allocation!==allocation)||
   allocation?.decisionRef!==assignment?.decisionRef||allocation?.intent!==assignment?.intent||
   allocation?.start!==assignment?.start||allocation?.end!==assignment?.end||
   scopeFields.some(key=>request[key]!==original[key]||appointment[key]!==appointed[key]||allocation?.[key]!==assignment?.[key]))
   throw Error('BID_PERSON_APPOINTMENT_STALE')
 }
 assertCurrent()
 if(![...scopeFields.map(key=>request[key]),material.versionRef,appointment.decisionRef].every(identity)||
  material.personId!==request.personId||material.employerId!==request.employerId||
  scopeFields.some(key=>appointment[key]!==request[key]||(allocation!==undefined&&allocation[key]!==request[key]))||
  (allocation!==undefined&&(!identity(allocation.decisionRef)||!['ASSIGN','ADJUST','RELEASE'].includes(allocation.intent))))
  throw Error('BID_PERSON_APPOINTMENT_SCOPE')
 for(const period of [request,appointment,availability,...(allocation?[allocation]:[])])
  if(!Number.isSafeInteger(period.start)||!Number.isSafeInteger(period.end)||period.start>=period.end)
   throw Error('BID_PERSON_APPOINTMENT_PERIOD')
 const covers=(period:Period)=>period.start<=request.start&&period.end>=request.end
 if(!covers(appointment)||!covers(availability))return Object.freeze({state:'AVAILABILITY_PENDING' as const,assertCurrent})
 if(availability.restricted&&(!allocation||allocation.intent==='RELEASE'||!covers(allocation)))
  return Object.freeze({state:'ALLOCATION_PENDING' as const,assertCurrent})
 return Object.freeze({state:'VERIFIED' as const,personId:request.personId,employerId:request.employerId,
  enterpriseId:request.enterpriseId,projectId:request.projectId,positionRef:request.positionRef,scopeRef:request.scopeRef,
  purposeRef:request.purposeRef,start:request.start,end:request.end,
  materialVersionRef:material.versionRef,appointmentDecisionRef:appointment.decisionRef,
  allocationDecisionRef:allocation?.decisionRef??null,assertCurrent})
}
