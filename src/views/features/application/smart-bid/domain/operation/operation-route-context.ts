/**
 * @module app:views/features/application/smart-bid/domain/operation/operation-route-context
 * 职责：第03项固定本试次待发参数与来源，分开保存清单和实际输入摘要。
 * 边界：组织命名输入和来源上下文，正式数据由提供该上下文的 DataView 持有。
 * AI用途：检查工位是否得到指定来源的命名输入。
 */
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../content/revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '../content/references/snapshot-reference-values'
import {readDecisionTime} from '../content/decision-time'
import type {verifyOperationRouteReturn} from './operation-route-return'
import type {readOperationActionGuide} from './guides/operation-action-guide'

/** 读取工艺证据所需的项目、场景和当前会话约束。 */
type Scope=Parameters<typeof verifyOperationRouteReturn>[0]
/** 当前工位的命名输入及其匹配条件。 */
type Slot=Readonly<{
  /** 在任务结构中定位需要填入内容的位置。 */
  slotId:string;
  /** 标记当前交付或填写项是否必须提供。 */
  required:boolean
}>
/** 本试次命名输入所采用的条款谱系和正式版本。 */
type RequirementRead=Readonly<{
  /** 关联同一来源对象的不同修订。 */
  lineageId:string;
  /** 与对象身份配对使用的版本值，核对时保持原版本。 */
  version:string
}>
/** 参与工艺上下文计算的来源证据。 */
type Source=Readonly<{
  /** 在任务结构中定位需要填入内容的位置。 */
  slotId:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'ALLOWED';sourceRef:string;versionRef:string;useRef:string;value:unknown;requirementRead?:RequirementRead}>|
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'MISSING'|'TRIMMED'|'DENIED';reasonRef:string}>
)

/** 缺必需字段只交待补清单，不计算可派发输入。 */
export async function freezeOperationRouteContext(scope:Scope,guide:Readonly<{
 action:Pick<Awaited<ReturnType<typeof readOperationActionGuide>>,'guideRef'|'guideDigest'|'assertCurrent'>
 guideVersionRef:string;createdAt:string;slots:readonly Slot[]
}>,sources:readonly Source[]){
 const evidence=[...sources]
 const {action,createdAt,guideVersionRef}=guide
 const assertCurrent=()=>{action.assertCurrent();for(const item of evidence)item.assertCurrent()}
 assertCurrent()
 const {runId,attemptRef,requestKey,projectId,targetDigest,configurationLockHash}=scope
 const {guideRef,guideDigest}=action
 const error='OPERATION_ROUTE_CONTEXT_SCOPE'
 if(![runId,attemptRef,requestKey,projectId,guideRef,guideVersionRef].every(identity)||
  ![targetDigest,configurationLockHash,guideDigest].every(value=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value))||
  readDecisionTime(createdAt)===undefined)throw Error(error)
 const slots=new Set(guide.slots.map(slot=>slot.slotId))
 const bySlot=new Map(evidence.map(item=>[item.slotId,item]))
 if(slots.size!==guide.slots.length||bySlot.size!==evidence.length||
  guide.slots.some(slot=>!identity(slot.slotId)||typeof slot.required!=='boolean')||
  evidence.some(item=>!slots.has(item.slotId)||!['ALLOWED','MISSING','TRIMMED','DENIED'].includes(item.state)))throw Error(error)
 const entries:Array<readonly [string,unknown]>=[]
 const requirementReads:Array<Readonly<RequirementRead&{fieldPath:string}>>=[]
 const items=guide.slots.map(({slotId,required})=>{
  const selected=bySlot.get(slotId)
  if(selected?.state==='ALLOWED'){
   const {sourceRef,versionRef,useRef,value}=selected
   if(![sourceRef,versionRef,useRef].every(identity))throw Error(error)
   const requirementRead=selected.requirementRead
   if(requirementRead!==undefined){
    if(!identity(requirementRead.lineageId)||requirementRead.version!==versionRef)throw Error(error)
    requirementReads.push(Object.freeze({fieldPath:slotId,lineageId:requirementRead.lineageId,version:versionRef}))
   }
   const snapshot:unknown=JSON.parse(canonicalSnapshotValue(value))
   entries.push([slotId,snapshot])
   return {slotId,required,state:selected.state,sourceRef,versionRef,useRef}
  }
  if(selected&&!identity(selected.reasonRef))throw Error(error)
  return {slotId,required,state:selected?.state??'MISSING',reasonRef:selected?.reasonRef??null}
 })
 const usable=!items.some(item=>item.required&&item.state!=='ALLOWED')
 const inputJson=usable?canonicalSnapshotValue(Object.fromEntries(entries)):null
 const manifestJson=canonicalSnapshotValue({runId,attemptRef,requestKey,projectId,targetDigest,configurationLockHash,
  guideRef,guideVersionRef,guideDigest,createdAt,items,inputJson,...(requirementReads.length?{requirementReads}:{})})
 const [manifestDigest,inputDigest]=await Promise.all([
  hashCanonicalSnapshotText(manifestJson),inputJson===null?null:hashCanonicalSnapshotText(inputJson),
 ])
 assertCurrent()
 return Object.freeze({
   /** 限定当前操作适用的项目、对象和阶段。 */
   scope:Object.freeze({runId,attemptRef,requestKey,projectId,targetDigest,configurationLockHash}),
  /** 指向本次任务使用的操作指南。 */
  guideRef,
    /** 定位本次执行需要读取的具体指南版本。 */
    guideVersionRef,
    /** 核对读取到的指南与指定版本是否一致。 */
    guideDigest,
    /** 判断材料对指定用途是否仍可使用。 */
    usable,
    /** 保留待核验清单的结构化原文。 */
    manifestJson,
    /** 用于核对清单内容是否改变的摘要。 */
    manifestDigest,inputJson,
    /** 匹配本次执行所依据的输入摘要。 */
    inputDigest,
  /** 记录本次实际读取的要求及依据。 */
  requirementReads:Object.freeze(requirementReads),
    /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
    assertCurrent})
}
