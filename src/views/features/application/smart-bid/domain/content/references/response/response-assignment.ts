/**
 * @module app:views/features/application/smart-bid/domain/content/references/response/response-assignment
 * 职责：动作34对照固定基线及应交清单核全答复分工。
 * 边界：分工清单不授予资料访问权。
 * AI用途：按落点和职责核全承办人及期限。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 原项目基线下的要求谱系及版本。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 锁定本次引用、比较和审查所依据的业务基线。 */
    baselineId:string;
    /** 关联同一来源对象的不同修订。 */
    lineageId:string;
    /** 与对象身份配对使用的版本值，核对时保持原版本。 */
    version:string
  }>
/** 由交付类型、目标和职责区分的应答位置。 */
type Destination=Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'DOCUMENT'|'FORM_CELL'|'PLATFORM_FIELD';
  /** 关联本次处理所针对的具体对象。 */
  targetRef:string;
  /** 明确本次分派要求履行的职责。 */
  duty:'LEAD'|'SEPARATE'|'EVIDENCE'
}>
/** 具体职责的承办人和截止时间。 */
type Assignment=Destination&Readonly<{
  /** 定位接受本轮任务的执行人。 */
  assigneeRef:string;
  /** 当前任务要求完成的时间上限。 */
  dueAt:number
}>
/** 重新核验分工清单来源的入口。 */
type Proof=Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
const destinationKey=(item:Destination)=>JSON.stringify([item.kind,item.targetRef,item.duty])
const validDestination=(item:Destination)=>['DOCUMENT','FORM_CELL','PLATFORM_FIELD'].includes(item.kind)&&identity(item.targetRef)&&
 ['LEAD','SEPARATE','EVIDENCE'].includes(item.duty)

/** 落点由上游完整清单提供；按同范围确认每位承办人的目标资料访问权。 */
export function prepareResponseAssignment(input:Scope&Readonly<{assignmentRef:string;assignments:readonly Assignment[]}>,source:Scope&Proof&Readonly<{
 destinations:readonly Destination[]
 canAccess:(assignment:Assignment)=>boolean
}>){
 source.assertCurrent()
 const {projectId,baselineId,lineageId,version,assignmentRef}=input
 if(![projectId,baselineId,lineageId,version,assignmentRef].every(identity)||projectId!==source.projectId||
  baselineId!==source.baselineId||lineageId!==source.lineageId||version!==source.version)throw Error('BID_RESPONSE_ASSIGNMENT_SCOPE')
 const destinations=new Set(source.destinations.map(destinationKey))
 if(!destinations.size||destinations.size!==source.destinations.length||!source.destinations.every(validDestination))
  throw Error('BID_RESPONSE_ASSIGNMENT_DESTINATIONS')
 const original=new Set(destinations)
 const rows=input.assignments.map(item=>{
  if(!validDestination(item)||!destinations.delete(destinationKey(item))||!identity(item.assigneeRef)||
   !Number.isSafeInteger(item.dueAt))throw Error('BID_RESPONSE_ASSIGNMENT_TARGET')
  return Object.freeze({kind:item.kind,targetRef:item.targetRef,duty:item.duty,assigneeRef:item.assigneeRef,dueAt:item.dueAt})
 })
 if(destinations.size)throw Error('BID_RESPONSE_ASSIGNMENT_INCOMPLETE')
 source.assertCurrent()
 const matches=(scope:Scope)=>scope.projectId===projectId&&scope.baselineId===baselineId&&
  scope.lineageId===lineageId&&scope.version===version
 const check=(initial:boolean)=>{
  source.assertCurrent()
  const allowed=rows.every(row=>source.canAccess(row)===true)
  source.assertCurrent()
  if(!allowed&&initial)throw Error('BID_RESPONSE_ASSIGNMENT_TARGET')
  const remaining=new Set(original)
  if(!allowed||!matches(input)||!matches(source)||input.assignmentRef!==assignmentRef||
   source.destinations.length!==original.size||!source.destinations.every(item=>remaining.delete(destinationKey(item)))||
   remaining.size||input.assignments.length!==rows.length||rows.some((row,index)=>{
    const item=input.assignments[index]
    return !item||destinationKey(item)!==destinationKey(row)||item.assigneeRef!==row.assigneeRef||item.dueAt!==row.dueAt
   }))throw Error('BID_RESPONSE_ASSIGNMENT_STALE')
 }
 check(true)
 return Object.freeze({projectId,baselineId,lineageId,version,assignmentRef,
  assignments:Object.freeze(rows),assertCurrent:()=>check(false)})
}
