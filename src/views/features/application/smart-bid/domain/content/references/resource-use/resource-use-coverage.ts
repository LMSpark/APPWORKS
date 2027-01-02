/**
 * @module app:views/features/application/smart-bid/domain/content/references/resource-use/resource-use-coverage
 * 职责：第17项按当时用途和字段核原资料决定链。
 * 边界：按使用和知悉时点检查，禁止跨企业沿用。
 * AI用途：验证接收人、用途、字段及失效时间。
 */
import {canonicalSnapshotValue} from '../../revision-snapshot-hash'
import {buildResourceUseRecord,parseResourceUseTime as time,type prepareResourceUseDecision} from './resource-use-decision'
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 供时点检查使用的资料决定记录。 */
type Decision=Awaited<ReturnType<typeof prepareResourceUseDecision>>['record']
const scopeFields=['sourceEnterpriseId','recipientEnterpriseId','projectId','applicationRef','resourceVersionId','decisionChainId'] as const
/** 限定资料决定链及收发企业的匹配字段。 */
type Scope=Pick<Decision,(typeof scopeFields)[number]>

/** 字段须逐一有据，撤销只影响原决定具体列出的用途和字段。 */
export function checkRegisteredResourceUse(input:Scope&Readonly<{
 purposeId:string;recipientId:string;fieldIds:readonly string[];useAt:string;knownAt:string
}>,source:Readonly<{
 versions:ReadonlyArray<Readonly<{versionId:string;record:Decision;assertCurrent:()=>void}>>
 assertCurrent:()=>void
}>){
 source.assertCurrent()
 const versions=[...source.versions]
 // 使用结论只覆盖原字段、用途和时点，追加撤销或替换决定后须重新核定。
 const capture=()=>{
  for(const version of versions)version.assertCurrent()
  if(source.versions.length!==versions.length||versions.some((entry,index)=>source.versions[index]!==entry))
   throw Error('RESOURCE_USE_VERSION_CHAIN')
  return canonicalSnapshotValue([scopeFields.map(field=>input[field]),input.purposeId,input.recipientId,
   input.fieldIds,input.useAt,input.knownAt,versions.map(({versionId,record})=>[versionId,record])])
 }
 const originalScope=capture()
 const assertCurrent=()=>{
  source.assertCurrent()
  if(capture()!==originalScope)throw Error('RESOURCE_USE_COVERAGE_SCOPE')
 }
 assertCurrent()
 const {purposeId,recipientId,fieldIds}=input
 const seen=new Set<string>(),requested=new Set(fieldIds)
 if(![...scopeFields.map(field=>input[field]),purposeId,recipientId,...fieldIds].every(identity)||
  !requested.size||requested.size!==fieldIds.length)throw Error('RESOURCE_USE_COVERAGE_SCOPE')
 const useAt=time(input.useAt),knownAt=time(input.knownAt)
 const decisions=new Map<string,Readonly<{state:'ALLOWED'|'DENIED'|'REVOKED'|'EXPIRED';versionId:string;decisionRef:string}>>()
 let previous:string|null=null
 for(const {versionId,record:original} of versions){
  const record=buildResourceUseRecord(original,original)
  if(!identity(versionId)||seen.has(versionId)||record.expectedVersion!==previous||
   scopeFields.some(field=>record[field]!==input[field]))throw Error('RESOURCE_USE_VERSION_CHAIN')
  seen.add(versionId)
  previous=versionId
  if(time(record.effectiveAt)>useAt||time(record.knownAt)>knownAt)continue
  const use=record.uses.find(item=>item.purposeId===purposeId&&item.recipientId===recipientId)
  if(!use){
   if(record.intent==='CHANGE'){
    for(const fieldId of requested)if(decisions.get(fieldId)?.state==='ALLOWED')
     decisions.set(fieldId,Object.freeze({state:'REVOKED',versionId,decisionRef:record.decisionRef}))
   }
   continue
  }
  if(record.intent==='CHANGE'){
   const retained=new Set(use.fieldIds)
   for(const fieldId of decisions.keys())if(!retained.has(fieldId))
    decisions.set(fieldId,Object.freeze({state:'REVOKED',versionId,decisionRef:record.decisionRef}))
  }
  const state=record.intent==='DENY'?'DENIED':record.intent==='REVOKE'?'REVOKED':time(use.expiresAt)<=useAt?'EXPIRED':'ALLOWED'
  for(const fieldId of use.fieldIds)if(requested.has(fieldId)){
   const prior=decisions.get(fieldId)
   const next=prior?.state==='REVOKED'&&record.intent!=='REVOKE'?'REVOKED':state
   decisions.set(fieldId,Object.freeze({state:next,versionId,decisionRef:record.decisionRef}))
  }
 }
 const fields=Object.freeze(fieldIds.map(fieldId=>Object.freeze({fieldId,
  ...(decisions.get(fieldId)??{state:'PENDING',versionId:null,decisionRef:null})})))
 assertCurrent()
 return Object.freeze({allowed:fields.every(field=>field.state==='ALLOWED'),fields,assertCurrent})
}

/** 使用资料时须同时满足的调配条件。 */
type AllocationRequirement=Readonly<{
 /** 标明原声明是否对指定用途另设限制。 */
 unrestricted?:false
 /** 用于定位目标片段的起始位置。 */
 start:string;
   /** 限定目标片段范围的结束位置。 */
   end:string;
   /** 本次分配或占用的资源单位数。 */
   units:number;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
 /** 有关申请或操作的正式决定。 */
 decision?:Readonly<{
  enterpriseId:string;projectId:string;resourceVersionId:string;allocationRef:string
  intent:'ASSIGN'|'ADJUST'|'RELEASE'
  start:string;end:string;effectiveAt:string;knownAt:string;units:number;assertCurrent:()=>void
 }>
}>

/** 动作17同时核原用途决定和宿主企业现行的项目调配。 */
export function checkApplicableResourceUse(input:Parameters<typeof checkRegisteredResourceUse>[0],
 source:Parameters<typeof checkRegisteredResourceUse>[1],allocation:AllocationRequirement|Readonly<{
  unrestricted:true;assertCurrent:()=>void
 }>){
 const coverage=checkRegisteredResourceUse(input,source)
 const unrestricted=allocation.unrestricted
 const assertRequirement=()=>{
  coverage.assertCurrent();allocation.assertCurrent()
  if(allocation.unrestricted!==unrestricted)throw Error('RESOURCE_USE_ALLOCATION_SCOPE')
 }
 assertRequirement()
 if(allocation.unrestricted===true)return Object.freeze({...coverage,allocationRef:null,assertCurrent:assertRequirement})
 const {decision,units}=allocation
 const start=time(allocation.start),end=time(allocation.end)
 if(start>=end||!Number.isSafeInteger(units)||units<1)throw Error('RESOURCE_USE_ALLOCATION_SCOPE')
 const captureAllocation=()=>{
  decision?.assertCurrent()
  if(allocation.decision!==decision)throw Error('RESOURCE_USE_ALLOCATION_SCOPE')
  return canonicalSnapshotValue([allocation.start,allocation.end,allocation.units,decision?
   [decision.enterpriseId,decision.projectId,decision.resourceVersionId,decision.allocationRef,decision.intent,
    decision.start,decision.end,decision.effectiveAt,decision.knownAt,decision.units]:null])
 }
 const originalAllocation=captureAllocation()
 const assertCurrent=()=>{
  assertRequirement()
  if(captureAllocation()!==originalAllocation)throw Error('RESOURCE_USE_ALLOCATION_SCOPE')
 }
 assertCurrent()
 if(decision&&(decision.enterpriseId!==input.recipientEnterpriseId||decision.projectId!==input.projectId||
  decision.resourceVersionId!==input.resourceVersionId||!identity(decision.allocationRef)||
  !['ASSIGN','ADJUST','RELEASE'].includes(decision.intent)))
  throw Error('RESOURCE_USE_ALLOCATION_SCOPE')
 const matched=decision!==undefined&&decision.intent!=='RELEASE'&&Number.isSafeInteger(decision.units)&&decision.units>=units&&
  time(decision.start)<=start&&time(decision.end)>=end&&time(decision.effectiveAt)<=Math.min(start,time(input.useAt))&&
  time(decision.knownAt)<=time(input.knownAt)
 return Object.freeze({...coverage,allowed:coverage.allowed&&matched,allocationRef:matched?decision.allocationRef:null,assertCurrent})
}
