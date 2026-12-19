/**
 * @module app:views/features/application/smart-bid/domain/content/references/response/response-task
 * 职责：从同目标的原任务现行版确认拟答资格。
 * 边界：改派后旧签收失效。
 * AI用途：识别已退回、暂停或签收过期的任务。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 限定承办任务的项目、基线、分工、目标及版本。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 锁定本次引用、比较和审查所依据的业务基线。 */
    baselineId:string;
    /** 定位本次责任分派，核对应答和任务的归属。 */
    assignmentId:string;
    /** 关联本次处理所针对的具体对象。 */
    targetRef:string;
    /** 与对象身份配对使用的版本值，核对时保持原版本。 */
    version:string
  }>
/** 办理时点和实际拟答人所在的任务范围。 */
type Execution=Scope&Readonly<{
  /** 指向本项应答或材料的编制人。 */
  authorRef:string;
  /** 当前事件或检查实际发生的时间。 */
  at:number
}>
/** 现行派发版本、承办人、期限、状态与签收记录。 */
type Task=Scope&Readonly<{
 /** 关联本次处理所依据的任务记录。 */
 taskRef:string;
   /** 核对分派后职责范围是否改变的版本。 */
   assignmentVersion:string;
   /** 定位接受本轮任务的执行人。 */
   assigneeRef:string;
   /** 当前任务要求完成的时间上限。 */
   dueAt:number
 /** 本次业务处理所处的阶段。 */
 state:'ASSIGNED'|'ACCEPTED'|'RETURNED'|'SUSPENDED'
 /** 本次交付的实际验收结论。 */
 acceptance?:Readonly<{receiptRef:string;assignmentVersion:string;assigneeRef:string;acceptedAt:number}>
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>
const fields=['projectId','baselineId','assignmentId','targetRef','version'] as const

/** 新承办人须签收当前改派版；旧承办或旧签收不可继续拟答。 */
export function checkResponseTaskAuthor(execution:Execution,task:Task){
 task.assertCurrent()
 const {authorRef,at}=execution
 const {acceptance}=task
 if(fields.some(key=>!identity(execution[key])||execution[key]!==task[key])||
  ![authorRef,task.taskRef,task.assignmentVersion,task.assigneeRef].every(identity)||
  !Number.isSafeInteger(at)||!Number.isSafeInteger(task.dueAt))throw Error('BID_RESPONSE_TASK_SCOPE')
 const current=task.state==='ACCEPTED'&&task.assigneeRef===authorRef&&at<=task.dueAt&&
  acceptance?.assigneeRef===authorRef&&acceptance.assignmentVersion===task.assignmentVersion&&
  identity(acceptance.receiptRef)&&Number.isSafeInteger(acceptance.acceptedAt)&&acceptance.acceptedAt<=at
 if(!current)throw Error('BID_RESPONSE_TASK_NOT_ACCEPTED')
 return Object.freeze({taskRef:task.taskRef,assignmentVersion:task.assignmentVersion,acceptanceRef:acceptance.receiptRef,
  assertCurrent:task.assertCurrent})
}
