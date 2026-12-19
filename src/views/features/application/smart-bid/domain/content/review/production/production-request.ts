/**
 * @module app:views/features/application/smart-bid/domain/content/review/production/production-request
 * 职责：动作40固定制件用途、修订和可追溯输入，形成待登记的制作请求。
 * 边界：候选修订仅供审阅，正式制件须使用已采用修订。
 * AI用途：核对模板、原表、事实、附件及输出选项后计算请求摘要。
 */
import {snapshotReferenceIdentity as identity} from '../../references/snapshot-reference-values'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../../revision-snapshot-hash'

/** 制作所依据的项目、文档、修订及基线。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 标识要检查或交付的文档，版本另行核对。 */
    documentId:string;
    /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
    revisionId:string;
    /** 锁定本次引用、比较和审查所依据的业务基线。 */
    baselineId:string
  }>
/** 带内容根摘要与采用状态的修订证明。 */
type Version=Scope&Readonly<{
  /** 本次业务处理所处的阶段。 */
  state:'CANDIDATE'|'ADOPTED';
  /** 核对整棵内容树的根摘要。 */
  rootHash:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 本轮制作的模板、规则、表单、事实和附件依据。 */
type Evidence=Scope&Readonly<{
 /** 锁定本次生成所采用的模板版本。 */
 templateVersionRef:string;
   /** 锁定校验时采用的规则版本。 */
   ruleVersionRef:string;
   /** 指向构成正文依据的原始事实。 */
   factRefs:readonly string[]
 /** 标明本次交付是否必须附带表单。 */
 formRequired:boolean;
   /** 定位本次填报应采用的具体表单版本。 */
   formVersionRef:string|null;
   /** 逐项核对交付要求中必须包含的附件。 */
   requiredAttachmentRefs:readonly string[];
   /** 实际随本次内容提交的附件引用。 */
   attachmentRefs:readonly string[]
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>
const scopeFields=['projectId','documentId','revisionId','baselineId'] as const

/** 引用以集合参与制作，换序不改变依据，增删、替换或重复均须重核。 */
function sameReferences(current:readonly string[],original:readonly string[]){
 if(current.length!==original.length)return false
 const ordered=[...current].sort()
 return original.every((ref,index)=>ordered[index]===ref)
}

/** 正式出件只接受已采用修订，规定的表与附件分别核齐。 */
export async function prepareProductionRequest(input:Scope&Readonly<{
 requestKey:string;purpose:'REVIEW'|'FORMAL';toolVersionRef:string;outputOptions:Readonly<Record<string,unknown>>
}>,version:Version,evidence:Evidence){
 const assertCurrent=()=>{version.assertCurrent();evidence.assertCurrent()}
 assertCurrent()
 if(![...scopeFields.map(key=>input[key]),input.requestKey,input.toolVersionRef,evidence.templateVersionRef,
  evidence.ruleVersionRef].every(identity)||scopeFields.some(key=>input[key]!==version[key]||input[key]!==evidence[key])||
  !/^[a-f0-9]{64}$/u.test(version.rootHash)||!['REVIEW','FORMAL'].includes(input.purpose)||
  (input.purpose==='REVIEW'?version.state!=='CANDIDATE':version.state!=='ADOPTED'))
  throw Error('BID_PRODUCTION_SCOPE')
 const {factRefs,requiredAttachmentRefs,attachmentRefs,formVersionRef}=evidence
 if(typeof evidence.formRequired!=='boolean'||(evidence.formRequired&&!identity(formVersionRef))||
  (formVersionRef!==null&&!identity(formVersionRef))||
  [factRefs,requiredAttachmentRefs,attachmentRefs].some(refs=>new Set(refs).size!==refs.length||!refs.every(identity))||
  requiredAttachmentRefs.some(ref=>!attachmentRefs.includes(ref)))throw Error('BID_PRODUCTION_EVIDENCE')
 const {projectId,documentId,revisionId,baselineId,requestKey,purpose,toolVersionRef}=input
 const payload={
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId,
     /** 标识要检查或交付的文档，版本另行核对。 */
     documentId,
     /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
     revisionId,baselineId,
   /** 用于关联本次请求、回执和独立复核的正式键。 */
   requestKey,
     /** 明确说明本次材料的使用目的。 */
     purpose,toolVersionRef,
  outputOptions:structuredClone(input.outputOptions),rootHash:version.rootHash,
  templateVersionRef:evidence.templateVersionRef,ruleVersionRef:evidence.ruleVersionRef,formVersionRef,
  factRefs:Object.freeze([...factRefs].sort()),attachmentRefs:Object.freeze([...attachmentRefs].sort())}
 const inputText=canonicalSnapshotValue(payload)
 const required=[...requiredAttachmentRefs].sort(),formRequired=evidence.formRequired,state=version.state
 const assertPrepared=()=>{
  assertCurrent()
  if(scopeFields.some(key=>version[key]!==payload[key]||evidence[key]!==payload[key])||
   version.state!==state||version.rootHash!==payload.rootHash||
   evidence.templateVersionRef!==payload.templateVersionRef||evidence.ruleVersionRef!==payload.ruleVersionRef||
   evidence.formRequired!==formRequired||evidence.formVersionRef!==formVersionRef||
   !sameReferences(evidence.requiredAttachmentRefs,required)||!sameReferences(evidence.attachmentRefs,payload.attachmentRefs)||
   !sameReferences(evidence.factRefs,payload.factRefs)||canonicalSnapshotValue(payload)!==inputText)
   throw Error('BID_PRODUCTION_REQUEST_CHANGED')
 }
 const inputDigest=await hashCanonicalSnapshotText(inputText)
 assertPrepared()
 return Object.freeze({
   /** 本次需要与回执逐项配对的原请求。 */
   request:Object.freeze({...payload,
   /** 匹配本次执行所依据的输入摘要。 */
   inputDigest}),
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:assertPrepared})
}
