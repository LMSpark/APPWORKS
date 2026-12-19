/**
 * @module app:views/features/application/smart-bid/domain/content/references/commercial/commitment-approval-coverage
 * 职责：动作30逐字段核同范围、同用途的批准依据。
 * 边界：已核字段可准备待追加事实，正式版本由登记方分配。
 * AI用途：逐字段检查原批准值、单位和用途，保留待核字段。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'
import type {reviewApprovedPrice} from './approved-price-review'
import type {reviewPersonAppointment} from './person-appointment-review'

/** 待核承诺的字段键、类别、原值与计量单位。 */
type Field=Readonly<{
  /** 在本次操作范围内匹配业务对象的键。 */
  key:string;
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'PRICE'|'PERSON'|'OTHER';
  /** 按当前业务对象合同解释的原始值。 */
  value:string;
  /** 解释业务数值时采用的计量单位。 */
  unit:string|null
}>
/** 限定字段、范围和用途的批准依据及其准用状态。 */
type Approval=Field&Readonly<{
 /** 指向原操作允许覆盖的范围。 */
 scopeRef:string;
   /** 指向明确登记的业务用途。 */
   purposeRef:string;
   /** 共同支持本次结论的决定记录。 */
   decisionRefs:readonly string[]
 /** 判断材料对指定用途是否仍可使用。 */
 usable:boolean;
   /** 锁定所采用来源的具体版本。 */
   sourceVersion?:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>&(Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'PERSON';projectId:string}>|Readonly<{
  /** 区分本次判断所依据的业务对象类型。 */
  kind:'PRICE'|'OTHER'
}>)

/** 动作30保留动作29的原批准和本次用途决定，不重新判定准用。 */
export function priceCommitmentApproval(key:string,review:ReturnType<typeof reviewApprovedPrice>):Approval|undefined{
 review.assertCurrent()
 if(review.original!=='APPROVED')return undefined
 const {scopeRef,purposeRef,value,unit,approvalRef,useDecisionRef,assertCurrent,version}=review
 return Object.freeze({key,kind:'PRICE',scopeRef,purposeRef,value,unit,assertCurrent,sourceVersion:version,
  usable:review.use==='USABLE'&&useDecisionRef!==null,
  decisionRefs:Object.freeze(useDecisionRef?[approvalRef,useDecisionRef]:[approvalRef])})
}

/** 只有已核的人员拟任关系可作为承诺的人选依据。 */
export function personCommitmentApproval(key:string,review:ReturnType<typeof reviewPersonAppointment>):Approval|undefined{
 review.assertCurrent()
 if(review.state!=='VERIFIED')return undefined
 const {projectId,scopeRef,purposeRef,personId,appointmentDecisionRef,allocationDecisionRef,materialVersionRef,assertCurrent}=review
 return Object.freeze({key,kind:'PERSON',projectId,scopeRef,purposeRef,value:personId,unit:null,assertCurrent,
  sourceVersion:materialVersionRef,usable:true,
  decisionRefs:Object.freeze(allocationDecisionRef?[appointmentDecisionRef,allocationDecisionRef]:[appointmentDecisionRef])})
}

function sameField(original:Field,current:Field|undefined){
 return current?.key===original.key&&current.kind===original.kind&&
  current.value===original.value&&current.unit===original.unit
}

function sameRefs(original:readonly string[],current:readonly string[]){
 return original.length===current.length&&original.every((ref,i)=>current[i]===ref)
}

/** 金额和人选分别核据。有任一待核字段时整项承诺不进入登记。 */
export function checkCommitmentApprovalCoverage(input:Readonly<{
 projectId:string;scopeRef:string;purposeRef:string;fields:readonly Field[];approvals:readonly Approval[];assertCurrent:()=>void
}>){
 const {projectId,scopeRef,purposeRef,fields}=input
 const approvals=[...input.approvals]
 const originalFields=fields.map(field=>({...field}))
 const originalApprovals=approvals.map(item=>({...item,decisionRefs:[...item.decisionRefs]}))
 const assertCurrent=()=>{
  input.assertCurrent()
  for(const item of approvals)item.assertCurrent()
  if(input.projectId!==projectId||input.scopeRef!==scopeRef||input.purposeRef!==purposeRef||
   input.fields.length!==originalFields.length||originalFields.some((field,i)=>!sameField(field,input.fields[i]))||
   input.approvals.length!==approvals.length||originalApprovals.some((original,i)=>{
    const item=input.approvals[i]
    return !item||item!==approvals[i]||!sameField(original,item)||item.scopeRef!==original.scopeRef||item.purposeRef!==original.purposeRef||
     (item.kind==='PERSON'&&original.kind==='PERSON'&&item.projectId!==original.projectId)||item.sourceVersion!==original.sourceVersion||
     item.usable!==original.usable||!sameRefs(original.decisionRefs,item.decisionRefs)
   }))throw Error('BID_COMMITMENT_STALE')
 }
 assertCurrent()
 const expected=new Map(fields.map(item=>[item.key,item]))
 if(!identity(projectId)||!identity(scopeRef)||!identity(purposeRef)||!fields.length||expected.size!==fields.length||
  fields.some(item=>!identity(item.key)||!['PRICE','PERSON','OTHER'].includes(item.kind)))throw Error('BID_COMMITMENT_SCOPE')
 const byKey=new Map<string,Approval>()
 for(const item of approvals){
  const field=expected.get(item.key)
  if(!field||byKey.has(item.key)||item.kind!==field.kind||item.scopeRef!==scopeRef||item.purposeRef!==purposeRef||
   (item.kind==='PERSON'&&item.projectId!==projectId)||typeof item.usable!=='boolean'||!item.decisionRefs.every(identity)||
   (item.sourceVersion!==undefined&&!identity(item.sourceVersion)))throw Error('BID_COMMITMENT_APPROVAL_SCOPE')
  byKey.set(item.key,item)
 }
 const results=Object.freeze(fields.map(field=>{
  const approval=byKey.get(field.key)
  const verified=approval?.usable===true&&approval.decisionRefs.length>0&&
   field.value.trim().length>0&&approval.value===field.value&&approval.unit===field.unit
  return Object.freeze({key:field.key,kind:field.kind,value:field.value,unit:field.unit,
   state:verified?'VERIFIED' as const:'PENDING' as const,
   decisionRefs:Object.freeze(verified?[...new Set(approval.decisionRefs)].sort():[]),
   ...(verified&&approval.sourceVersion!==undefined?{sourceVersion:approval.sourceVersion}:{})})
 }))
 assertCurrent()
 return Object.freeze({projectId,scopeRef,purposeRef,ready:results.every(result=>result.state==='VERIFIED'),fields:results,assertCurrent})
}

/** 从动作30已核结果生成待追加事实，版本分配和提交由正式写入入口负责。 */
export function prepareApprovedCommitmentFacts(
 coverage:ReturnType<typeof checkCommitmentApprovalCoverage>,
 source:Readonly<{
  projectId:string;scopeRef:string;sourceIds:readonly string[];claimId:string|null;assertCurrent:()=>void
 }>,
){
 const originalIds=[...source.sourceIds],originalClaim=source.claimId
 const assertCurrent=()=>{
  coverage.assertCurrent()
  source.assertCurrent()
  if(source.projectId!==coverage.projectId||source.scopeRef!==coverage.scopeRef||
   source.claimId!==originalClaim||!sameRefs(originalIds,source.sourceIds))throw Error('BID_COMMITMENT_FACT_SOURCE')
 }
 assertCurrent()
 if(!coverage.ready)throw Error('BID_COMMITMENT_FACT_PENDING')
 const {projectId,sourceIds,claimId}=source
 if(projectId!==coverage.projectId||source.scopeRef!==coverage.scopeRef||!sourceIds.length||!sourceIds.every(identity)||
  (claimId!==null&&!identity(claimId)))throw Error('BID_COMMITMENT_FACT_SOURCE')
 const frozenSources=Object.freeze([...new Set(sourceIds)].sort())
 const facts=Object.freeze(coverage.fields.map(field=>Object.freeze({
  projectId,scopeRef:coverage.scopeRef,key:field.key,kind:field.kind,value:field.value,unit:field.unit,
  claimId,sourceIds:frozenSources,decisionRefs:field.decisionRefs,
  dependencyRefs:Object.freeze(field.sourceVersion===undefined?[]:[field.sourceVersion]),
 })))
 return Object.freeze({
   /** 作为本次投标内容依据的事实集合。 */
   facts,
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent})
}
