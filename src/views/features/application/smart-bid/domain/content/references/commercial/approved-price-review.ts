/**
 * @module app:views/features/application/smart-bid/domain/content/references/commercial/approved-price-review
 * 职责：动作29分别返回原商务批准、本次用途结论及其版本依据。
 * 边界：金额批准与当前用途分别核对，明细不符不得直接用于承诺。
 * AI用途：按原批准版本对照明细、阻断问题和用途决定，分开报告结论。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 报价复核前后用于确认原证据仍有效的检查。 */
type Proof=Readonly<{assertCurrent:()=>void}>
/** 按商务范围、批准引用及版本共同定位报价。 */
type Target=Readonly<{scopeRef:string;approvalRef:string;version:string}>
/** 原批准人确认的价格、单位、明细引用及费率口径。 */
type Price=Target&Proof&Readonly<{approverRef:string;value:string;unit:string;detailRef:string|null;rateOnly:boolean}>
/** 原报价版本所附明细与批准值的一致性证据。 */
type Detail=Target&Proof&Readonly<{detailRef:string;matchesApproval:boolean}>
/** 针对该批准版本和本次用途的准用或限制决定。 */
type Use=Target&Proof&Readonly<{purposeRef:string;decisionRef:string;state:'USABLE'|'RESTRICTED'}>
/** 限定问题所指目标、证据及是否阻断本次使用。 */
type Finding=Target&Proof&Readonly<{findingRef:string;evidenceRef:string;targetRef:string;blocksUse:boolean}>
const targetFields=['scopeRef','approvalRef','version'] as const

/** 仅固定本次核价消费的字段，避免同额换版或覆盖原准用决定。 */
function captureFields<T extends object>(record:T,fields:ReadonlyArray<keyof T>){
 const values=fields.map(field=>record[field])
 return ()=>fields.every((field,index)=>record[field]===values[index])
}

/** 原单或标段要求分项核价时，必须查同版复算，保留原批准状态。 */
export function reviewApprovedPrice(request:Target&Readonly<{purposeRef:string;rateOnly:boolean}>,source:Proof&Readonly<{
 approval?:Price;detail?:Detail;use?:Use;findings?:readonly Finding[]
}>){
 const {approval,detail,use}=source
 const findings=[...(source.findings??[])]
 const sameRequest=captureFields(request,[...targetFields,'purposeRef','rateOnly'])
 const sameApproval=approval&&captureFields(approval,[...targetFields,'approverRef','value','unit','detailRef','rateOnly'])
 const sameDetail=detail&&captureFields(detail,[...targetFields,'detailRef','matchesApproval'])
 const sameUse=use&&captureFields(use,[...targetFields,'purposeRef','decisionRef','state'])
 const sameFindings=findings.map(item=>captureFields(item,[...targetFields,'findingRef','evidenceRef','targetRef','blocksUse']))
 const assertCurrent=()=>{
  source.assertCurrent();approval?.assertCurrent();detail?.assertCurrent();use?.assertCurrent()
  for(const finding of findings)finding.assertCurrent()
  if(!sameRequest()||approval!==source.approval||detail!==source.detail||use!==source.use||
   sameApproval?.()===false||sameDetail?.()===false||sameUse?.()===false||
   findings.length!==(source.findings?.length??0)||
   sameFindings.some((same,index)=>!same()||source.findings?.[index]!==findings[index]))
   throw Error('BID_APPROVED_PRICE_STALE')
 }
 assertCurrent()
 if(![...targetFields.map(field=>request[field]),request.purposeRef].every(identity)||
  [approval,detail,use].some(item=>item&&targetFields.some(field=>item[field]!==request[field]))||
  (use&&(use.purposeRef!==request.purposeRef||!identity(use.decisionRef)||!['USABLE','RESTRICTED'].includes(use.state))))
  throw Error('BID_APPROVED_PRICE_SCOPE')
 if(!approval)return Object.freeze({original:'PENDING_APPROVAL' as const,use:'PENDING' as const,assertCurrent})
 const {approverRef,value,unit,detailRef}=approval
 if(!identity(approverRef)||!identity(unit)||!/^[-+]?\d+(?:\.\d+)?$/u.test(value)||
  (detailRef!==null&&!identity(detailRef))||(detail&&(detail.detailRef!==detailRef||typeof detail.matchesApproval!=='boolean')))
  throw Error('BID_APPROVED_PRICE_EVIDENCE')
 const findingRefs=new Set<string>()
 const blockingFindingRefs:string[]=[]
 for(const finding of findings){
  if(targetFields.some(field=>finding[field]!==request[field])||
   (finding.targetRef!==approval.approvalRef&&finding.targetRef!==detailRef)||
   !identity(finding.findingRef)||!identity(finding.evidenceRef)||findingRefs.has(finding.findingRef)||
   typeof finding.blocksUse!=='boolean')throw Error('BID_APPROVED_PRICE_FINDING')
  findingRefs.add(finding.findingRef)
  if(finding.blocksUse)blockingFindingRefs.push(finding.findingRef)
 }
 const detailStatus=request.rateOnly&&approval.rateOnly&&detailRef===null?'NOT_REQUIRED':
  detail===undefined?'PENDING':detail.matchesApproval?'MATCHED':'DIFFERENCE'
 const detailsSatisfied=detailStatus==='NOT_REQUIRED'||detailStatus==='MATCHED'
 const useState=use?.state==='RESTRICTED'||blockingFindingRefs.length?'RESTRICTED':detailsSatisfied&&use?.state==='USABLE'?'USABLE':'PENDING'
 return Object.freeze({original:'APPROVED' as const,use:useState,scopeRef:request.scopeRef,purposeRef:request.purposeRef,
  approvalRef:approval.approvalRef,version:approval.version,approverRef,value,unit,detailRef,detailStatus,
  useDecisionRef:use?.decisionRef??null,findingRefs:Object.freeze([...findingRefs].sort()),
  blockingFindingRefs:Object.freeze(blockingFindingRefs.sort()),assertCurrent})
}
