/**
 * @module app:views/features/application/smart-bid/domain/content/references/response/response-task
 * 职责：从同目标的原任务现行版确认拟答资格。
 * 边界：改派后旧签收失效。
 * AI用途：识别已退回、暂停或签收过期的任务。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 限定承办任务的项目、基线、分工、目标及版本。 */
type Scope=Readonly<{projectId:string;baselineId:string;assignmentId:string;targetRef:string;version:string}>
/** 办理时点和实际拟答人所在的任务范围。 */
type Execution=Scope&Readonly<{authorRef:string;at:number}>
/** 现行派发版本、承办人、期限、状态与签收记录。 */
type Task=Scope&Readonly<{
 taskRef:string;assignmentVersion:string;assigneeRef:string;dueAt:number
 state:'ASSIGNED'|'ACCEPTED'|'RETURNED'|'SUSPENDED'
 acceptance?:Readonly<{receiptRef:string;assignmentVersion:string;assigneeRef:string;acceptedAt:number}>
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
