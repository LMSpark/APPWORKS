/**
 * @module app:views/features/application/smart-bid/response/model/response-assignment-reader
 * 职责：按固定编制范围回读原答复分工及各落点职责。
 * 边界：仅接受原查询可读字段，供证职责不能直接拟答。
 * AI用途：按原分工键选取同一落点的具体职责。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {originalRegistrationView,readOriginalRegistrationView} from '../../authority/original-registration-view'
import {prepareResponseDraft} from '@/views/features/application/smart-bid/domain/content/references/response/response-draft'

const model='ResponseAssignment',viewName='selectedResponseAssignment'
const keys=['projectId','baselineId','id']
const fields=['lineageId','version','assignments']
const error='BID_RESPONSE_ORIGINAL_ASSIGNMENT'

/** 读原分工，不从当前承办人或相同落点反推分工身份。 */
export function responseAssignmentReadView(primaryKey:string){
 return originalRegistrationView(primaryKey,keys,fields)
}

export async function readRegisteredResponseAssignment(
 host:Parameters<typeof readOriginalRegistrationView>[0]&Readonly<{projectId:string;baselineId:string}>,
 assignmentId:string,
){
 const {projectId,baselineId}=host
 if(![projectId,baselineId,assignmentId].every(identity))throw Error(error)
 const result=await readOriginalRegistrationView(host,{model,viewName},{projectId,baselineId,id:assignmentId})
 if(!result.row)return Object.freeze({state:'UNAVAILABLE' as const,assertCurrent:result.assertCurrent})
 const assertCurrent=result.captureFields(fields)
 assertCurrent()
 const {lineageId,version,assignments}=result.row
 if(!identity(lineageId)||!identity(version)||!Array.isArray(assignments)||!assignments.length)throw Error(error)
 const seen=new Set<string>()
 const rows=Object.freeze(assignments.map((item:unknown)=>{
  if(!isRecord(item))throw Error(error)
  const {targetRef,kind,duty,assigneeRef,dueAt}=item
  if(!identity(targetRef)||!identity(assigneeRef)||typeof dueAt!=='number'||!Number.isSafeInteger(dueAt)||
   (kind!=='DOCUMENT'&&kind!=='FORM_CELL'&&kind!=='PLATFORM_FIELD')||
   (duty!=='LEAD'&&duty!=='SEPARATE'&&duty!=='EVIDENCE'))throw Error(error)
  const key=JSON.stringify([kind,targetRef,duty])
  if(seen.has(key))throw Error(error)
  seen.add(key)
  return Object.freeze({
    /** 关联本次处理所针对的具体对象。 */
    targetRef,
    /** 区分本次判断所依据的业务对象类型。 */
    kind,
    /** 明确本次分派要求履行的职责。 */
    duty,
    /** 定位接受本轮任务的执行人。 */
    assigneeRef,
    /** 当前任务要求完成的时间上限。 */
    dueAt})
 }))
 return Object.freeze({
   /** 本次业务处理所处的阶段。 */
   state:'READ' as const,
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId,
     /** 锁定本次引用、比较和审查所依据的业务基线。 */
     baselineId,
     /** 定位本次责任分派，核对应答和任务的归属。 */
     assignmentId,
     /** 关联同一来源对象的不同修订。 */
     lineageId,
     /** 与对象身份配对使用的版本值，核对时保持原版本。 */
     version,
     /** 已登记的责任分派及目标范围。 */
     assignments:rows,
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent})
}

/**
 * 由原分工和页面填写内容组成的拟答输入。
 * @property authorRef 指向本项应答或材料的编制人。
 * @property at 当前事件或检查实际发生的时间。
 * @property body 本次提交的实际正文。
 */
type DraftInput=Parameters<typeof prepareResponseDraft>[0]
/**
 * 办理任务、允许节点与必需证据的核验来源。
 * @property task 本次负责办理的具体业务任务。
 * @property chapterId 原文中定位目标章节的标识。
 * @property allowedNodeIds 限定本次操作明确可涉及的节点范围。
 * @property requiredEvidence 完成当前任务必须取得的证明材料。
 * @property evidence 支撑本次结论的原始材料与回执。
 */
type DraftSource=Parameters<typeof prepareResponseDraft>[1]
/** 已从原视图成功回读的正式分工。 */
type RegisteredAssignment=Extract<Awaited<ReturnType<typeof readRegisteredResponseAssignment>>,{state:'READ'}>
/** 原分工中一个落点的一项承办职责。 */
type Duty=RegisteredAssignment['assignments'][number]

/** 先核原分工的要求版及落点职责，再向原任务责任方取得现行办理证明。 */
export async function prepareRegisteredResponseDraft(
 host:Parameters<typeof readRegisteredResponseAssignment>[0],
 target:Pick<DraftInput,'assignmentId'|'targetRef'|'authorRef'|'at'|'body'>&Pick<Duty,'kind'|'duty'>,
 readSource:(assignment:RegisteredAssignment,destination:Duty)=>Promise<DraftSource>,
){
 const {assignmentId,targetRef,authorRef,at,body,kind,duty}=target
 const original=await readRegisteredResponseAssignment(host,assignmentId)
 if(original.state!=='READ')throw Error(error)
 const destination=original.assignments.find(item=>item.targetRef===targetRef&&item.kind===kind&&item.duty===duty)
 if(!destination||duty==='EVIDENCE')throw Error(error)
 const source=await readSource(original,destination)
 const {projectId,baselineId,lineageId,version}=original
 const assertCurrent=()=>{original.assertCurrent();source.assertCurrent()}
 return prepareResponseDraft({projectId,baselineId,assignmentId,lineageId,version,targetRef,authorRef,at,body},
  {...source,assertCurrent})
}
