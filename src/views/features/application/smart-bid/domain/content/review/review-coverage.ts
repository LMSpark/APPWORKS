/**
 * @module app:views/features/application/smart-bid/domain/content/review/review-coverage
 * 职责：逐项比较动作45的本轮审定范围、原批准与阻断检查。
 * 边界：输入来自授权读取；只确定覆盖及差距，不批准或保存。
 * AI用途：逐文件和栏位定位缺批准、版本变化、阻断和用途缺证。
 */
import {snapshotReferenceIdentity as identity} from '../references/snapshot-reference-values'

/** 用对象种类、身份和两项摘要区分的审定对象。 */
type Target=Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'FILE'|'FIELD';
  /** 在当前业务范围内精确定位操作对象。 */
  targetId:string;
  /** 用于匹配当前实际生效内容的摘要。 */
  effectiveHash:string;
  /** 锁定指定来源版本的核验摘要。 */
  versionHash:string
}>
/** 本轮须逐项核准用途的文件或栏位。 */
type ReviewTarget=Target&Readonly<{
  /** 本轮必须覆盖的使用场景标识。 */
  requiredUseIds:readonly string[]
}>
/** 绑定原批准引用和受批版本的目标证据。 */
type ApprovalEvidence=Target&Readonly<{
  /** 定位本次动作所依据的审批记录。 */
  approvalRef:string
}>
/** 当前版本检查引用、未决阻断及逐项用途凭据。 */
type ReviewCheck=Target&Readonly<{
  /** 定位本次检查所对应的原记录。 */
  checkRef:string;
  /** 尚未解决且会阻止继续处理的问题标识。 */
  openBlockerIds:readonly string[];
 /** 已经完成核验的实际用途集合。 */
 checkedUses:ReadonlyArray<Readonly<{id:string;useCheckRef:string}>>}>
/** 逐目标的覆盖结果及未通过原因。 */
type CoverageState='COVERED'|'NO_APPROVAL'|'CHANGED'|'CHECK_REQUIRED'|'BLOCKED'|'USE_CHECK_REQUIRED'
const key=({kind,targetId}:Target)=>JSON.stringify([kind,targetId])
const targetKinds=new Set(['FILE','FIELD'])
function index<T extends Target>(records:readonly T[]):Map<string,T>{
 const indexed=new Map<string,T>()
 for(const record of records){
  const id=key(record)
  if(!targetKinds.has(record.kind)||!identity(record.targetId)||!/^[a-f0-9]{64}$/u.test(record.effectiveHash)||!/^[a-f0-9]{64}$/u.test(record.versionHash)||
   indexed.has(id))throw Error('CONTENT_REVIEW_COVERAGE_SCOPE')
  indexed.set(id,record)
 }
 return indexed
}

/** 文件和平台栏分别核对；无阻断必须有同版检查证据。 */
export function compareReviewCoverage(input:Readonly<{
 targets:readonly ReviewTarget[];approvals:readonly ApprovalEvidence[];checks:readonly ReviewCheck[]
}>){
 const targets=index(input.targets),checks=index(input.checks)
 const approvals=new Map<string,Map<string,ApprovalEvidence>>()
 for(const approval of input.approvals){
  const id=key(approval)
  if(!targets.has(id)||!/^[a-f0-9]{64}$/u.test(approval.effectiveHash)||!/^[a-f0-9]{64}$/u.test(approval.versionHash))
   throw Error('CONTENT_REVIEW_COVERAGE_SCOPE')
  const candidates=approvals.get(id)??new Map<string,ApprovalEvidence>()
  if(!identity(approval.approvalRef)||candidates.has(approval.approvalRef))throw Error('CONTENT_REVIEW_COVERAGE_EVIDENCE')
  candidates.set(approval.approvalRef,approval)
  approvals.set(id,candidates)
 }
 for(const id of checks.keys())if(!targets.has(id))throw Error('CONTENT_REVIEW_COVERAGE_SCOPE')
 const items=[...targets].map(([id,target])=>{
  const candidates=[...(approvals.get(id)?.values()??[])],check=checks.get(id)
  const matching=candidates.filter(approval=>approval.effectiveHash===target.effectiveHash&&approval.versionHash===target.versionHash)
  const matchingApprovalRefs=Object.freeze(matching.map(approval=>approval.approvalRef).sort())
  const uses=new Set(check?.checkedUses.map(item=>item.id))
  if(!target.requiredUseIds.every(identity)||new Set(target.requiredUseIds).size!==target.requiredUseIds.length||
   check&&(!identity(check.checkRef)||!check.openBlockerIds.every(identity)||
   uses.size!==check.checkedUses.length||!check.checkedUses.every(item=>identity(item.id)&&identity(item.useCheckRef))))
   throw Error('CONTENT_REVIEW_COVERAGE_EVIDENCE')
  let state:CoverageState='COVERED'
  if(check?.effectiveHash!==target.effectiveHash||check.versionHash!==target.versionHash)state='CHECK_REQUIRED'
  else if(check.openBlockerIds.length)state='BLOCKED'
  else if(!candidates.length)state='NO_APPROVAL'
  else if(!matching.length)state='CHANGED'
  else if(target.requiredUseIds.some(useId=>!uses.has(useId)))state='USE_CHECK_REQUIRED'
  return Object.freeze({kind:target.kind,targetId:target.targetId,effectiveHash:target.effectiveHash,versionHash:target.versionHash,state,
   approvalRef:(matching.length===1?matching[0]:matching.length===0&&candidates.length===1?candidates[0]:undefined)?.approvalRef??null,
   matchingApprovalRefs,checkRef:check?.checkRef??null})
 })
 return Object.freeze({complete:items.length>0&&items.every(item=>item.state==='COVERED'),items:Object.freeze(items)})
}
