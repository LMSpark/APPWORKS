/**
 * @module app:views/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-release
 * 职责：按原调配记录核准释放所需的义务终止证据。
 * 边界：仅确认释放依据，不直接解除占用。
 * AI用途：逐笔比对调配与义务终止凭据。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 企业及项目内待释放的调配身份。 */
type Allocation=Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId:string;
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 定位本次资源分配的正式记录。 */
    allocationRef:string
  }>
/** 关联原调配、终止时间与证据的义务记录。 */
type ObligationEnd=Allocation&Readonly<{
  /** 定位具体需要履行的原要求。 */
  obligationRef:string;
  /** 定位支撑本次结论的证据材料。 */
  evidenceRef:string;
  /** 本次业务活动实际结束的时间。 */
  endedAt:number;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

/** obligationRefs 来自原调配的完整义务清单。释放决定仍由正式调配命令办理。 */
export function checkResourceAllocationRelease(input:Readonly<{
 allocation:Allocation;obligationRefs:readonly string[];effectiveAt:number
 evidence:readonly ObligationEnd[];assertCurrent:()=>void
}>){
 input.assertCurrent()
 const {allocation:{enterpriseId,projectId,allocationRef},effectiveAt,evidence}=input
 const obligations=new Set(input.obligationRefs)
 if(![enterpriseId,projectId,allocationRef,...obligations].every(identity)||!Number.isSafeInteger(effectiveAt)||
  obligations.size!==input.obligationRefs.length)throw Error('BID_RESOURCE_RELEASE_SCOPE')
 const proven=new Set<string>()
 const ended=new Set<string>()
 const evidenceRefs:string[]=[]
 for(const item of evidence){
  item.assertCurrent()
  if(item.enterpriseId!==enterpriseId||item.projectId!==projectId||item.allocationRef!==allocationRef||
   !identity(item.evidenceRef)||!obligations.has(item.obligationRef)||proven.has(item.obligationRef)||
   !Number.isSafeInteger(item.endedAt))throw Error('BID_RESOURCE_RELEASE_SCOPE')
  if(item.endedAt<=effectiveAt){
   ended.add(item.obligationRef)
   evidenceRefs.push(item.evidenceRef)
  }
  proven.add(item.obligationRef)
 }
 const pending=Object.freeze([...obligations].filter(ref=>!ended.has(ref)).sort())
 input.assertCurrent()
 return pending.length
  ? Object.freeze({state:'KEEP_OCCUPIED' as const,pending})
  : Object.freeze({state:'READY_FOR_RELEASE_DECISION' as const,allocationRef,effectiveAt,evidenceRefs:Object.freeze(evidenceRefs.sort())})
}
