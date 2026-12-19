/**
 * @module app:views/features/application/smart-bid/domain/content/references/response/response-draft
 * 职责：动作36核当前承办任务及引用后生成待核答复。
 * 边界：拟答需另行复核，正文保留原节点引用。
 * AI用途：将当前签收任务与正文及证据关联。
 */
import {assertRevisionResponseText} from '../revision-response-text'
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'
import {checkResponseTaskAuthor} from './response-task'

/** 拟答所属分工、要求版本与指定目标。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 锁定本次引用、比较和审查所依据的业务基线。 */
    baselineId:string;
    /** 定位本次责任分派，核对应答和任务的归属。 */
    assignmentId:string;
    /** 关联同一来源对象的不同修订。 */
    lineageId:string;
    /** 与对象身份配对使用的版本值，核对时保持原版本。 */
    version:string;
    /** 关联本次处理所针对的具体对象。 */
    targetRef:string
  }>
/** 复核拟答来源是否仍在有效范围内。 */
type Proof=Readonly<{
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 章节锚点或含结构化数据的独立陈述。 */
type Body=Readonly<{chapterId:string;anchorNodeId:string}>|Readonly<{statement:string;data:Readonly<Record<string,unknown>>}>
/** 附可用性判定及复核入口的事实、资料或资格引用。 */
type Evidence=Readonly<{
  /** 用于重新定位原对象的正式引用。 */
  ref:string;
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'FACT'|'MATERIAL'|'QUALIFICATION';
  /** 判断材料对指定用途是否仍可使用。 */
  usable:boolean;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
const fields=['projectId','baselineId','assignmentId','lineageId','version','targetRef'] as const

/** 只接受原任务当前承办人及规定落点；章内正文仍由原节点承载。 */
export function prepareResponseDraft(input:Scope&Readonly<{authorRef:string;at:number;body:Body}>,source:Scope&Proof&Readonly<{
 task:Parameters<typeof checkResponseTaskAuthor>[1];chapterId?:string;allowedNodeIds:readonly string[]
 requiredEvidence:ReadonlyArray<Pick<Evidence,'kind'|'ref'>>;evidence:readonly Evidence[]
}>){
 const evidence=[...source.evidence]
 source.assertCurrent()
 if(![...fields.map(key=>input[key]),input.authorRef].every(identity)||fields.some(key=>source[key]!==input[key]))
  throw Error('BID_RESPONSE_DRAFT_SCOPE')
 const {taskRef,assignmentVersion,acceptanceRef,assertCurrent:assertTask}=checkResponseTaskAuthor(input,source.task)
 const assertCurrent=()=>{source.assertCurrent();assertTask();for(const item of evidence)item.assertCurrent()}
 assertCurrent()
 const {body}=input
 if('chapterId' in body){
  if(!identity(body.chapterId)||body.chapterId!==source.chapterId||!source.allowedNodeIds.includes(body.anchorNodeId)||
   Object.hasOwn(body,'statement')||Object.hasOwn(body,'data'))throw Error('BID_RESPONSE_DRAFT_BODY')
 }else{
  if(source.chapterId!==undefined||typeof body.statement!=='string'||!body.statement.trim())
   throw Error('BID_RESPONSE_DRAFT_BODY')
  assertRevisionResponseText([body],source.allowedNodeIds)
 }
 const key=(item:Pick<Evidence,'kind'|'ref'>)=>JSON.stringify([item.kind,item.ref])
 const expected=new Set(source.requiredEvidence.map(key))
 if(expected.size!==source.requiredEvidence.length||source.requiredEvidence.some(item=>!identity(item.ref)||
  !['FACT','MATERIAL','QUALIFICATION'].includes(item.kind)))throw Error('BID_RESPONSE_DRAFT_EVIDENCE')
 const evidenceRefs=evidence.map(item=>{
  if(!expected.delete(key(item))||item.usable!==true)throw Error('BID_RESPONSE_DRAFT_EVIDENCE')
  return Object.freeze({kind:item.kind,ref:item.ref})
 })
 if(expected.size)throw Error('BID_RESPONSE_DRAFT_EVIDENCE')
 return Object.freeze({
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:input.projectId,
     /** 锁定本次引用、比较和审查所依据的业务基线。 */
     baselineId:input.baselineId,
     /** 定位本次责任分派，核对应答和任务的归属。 */
     assignmentId:input.assignmentId,
  /** 关联同一来源对象的不同修订。 */
  lineageId:input.lineageId,
    /** 与对象身份配对使用的版本值，核对时保持原版本。 */
    version:input.version,
    /** 关联本次处理所针对的具体对象。 */
    targetRef:input.targetRef,
    /** 指向本项应答或材料的编制人。 */
    authorRef:input.authorRef,
  /** 本次提交的实际正文。 */
  body:structuredClone(body),
    /** 关联本次处理所依据的任务记录。 */
    taskRef,
    /** 核对分派后职责范围是否改变的版本。 */
    assignmentVersion,
    /** 追溯本次交付的验收记录。 */
    acceptanceRef,
    /** 支撑本次判断的各项证据引用。 */
    evidenceRefs:Object.freeze(evidenceRefs),
    /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
    assertCurrent})
}
