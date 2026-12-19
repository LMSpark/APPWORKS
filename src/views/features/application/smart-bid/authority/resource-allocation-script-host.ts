/**
 * @module app:views/features/application/smart-bid/authority/resource-allocation-script-host
 * 职责：页07在正式占用快照上核指定项目的时段和份额。
 * 边界：占用和释放均只做核验，资料不全时保留待核状态。
 * AI用途：按原申请、时段和份额核对占用冲突，释放时另查每项义务的终结凭据。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {capturePageSelection} from './original-registration-view'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {checkResourceAllocationConflict} from '@/views/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-conflict'

import {checkResourceAllocationRelease} from '@/views/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-release'

/**
 * 核算本次申请与既有占用在重叠时段内的份额及独占约束。
 * @property limit 限制本次操作可处理的数量。
 * @property requested 原请求明确要求的对象或数量。
 * @property occupancies 计算剩余可用范围时考虑的占用记录。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 * @property replacement 本次拟替换原对象的目标内容。
 */
type Allocation=Parameters<typeof checkResourceAllocationConflict>[0]
/** 在企业和项目内按资源版本与申请引用定位占用检查。 */
type Selection=Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId:string;
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 标识所引用资源的具体版本，禁止按名称代换。 */
    resourceVersionId:string;
    /** 追溯本次处理所对应的原始请求。 */
    requestRef:string
  }>
/** 记录本次占用清单的完整性和容量依据，调整时另核原占用及修订。 */
type Snapshot=Selection&Omit<Allocation,'replacement'>&Readonly<{
 /** 标记核验是否已经覆盖所有必要目标。 */
 complete:boolean
 /** 由本次调整申请给出的原占用和修订，须与当前占用快照分别对账。 */
 previous?:Selection&NonNullable<Allocation['replacement']>&Readonly<{assertCurrent:()=>void}>
}>
/**
 * 以原占用、释放时点、义务和终结证据判断能否释放。
 * @property allocation 明确分配给当前对象的范围。
 * @property obligationRefs 本次判断依据的交付义务引用。
 * @property effectiveAt 标识该记录实际开始生效的时点。
 * @property evidence 支撑本次结论的原始材料与回执。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 */
type Release=Parameters<typeof checkResourceAllocationRelease>[0]
/** 按指定占用读取释放依据和完整性，响应本次页面的取消信号。 */
type ReleaseReader=(allocation:Release['allocation'],signal:AbortSignal)=>Promise<Release&Readonly<{complete:boolean}>>

/** 查询所需的当前企业从宿主绑定取得，申请引用只用于定位原记录。 */
export function createResourceAllocationScriptHost<Runtime extends Pick<PageRuntime,'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,
 scope:Pick<Selection,'enterpriseId'|'projectId'>&Readonly<{assertCurrent:()=>void}>,
 {readSnapshot,readRelease}:Readonly<{
  readSnapshot:(selection:Selection,signal:AbortSignal)=>Promise<Snapshot>;readRelease?:ReleaseReader
 }>,
){
 const {enterpriseId,projectId}=scope
 const assertOwner=()=>{
  scope.assertCurrent()
  if(enterpriseId!==scope.enterpriseId||projectId!==scope.projectId)throw Error('BID_RESOURCE_ALLOCATION_PAGE_STALE')
 }
 return {runtime,assertCurrent:assertOwner,async invoke(name:string,input:unknown,signal:AbortSignal){
  const error='BID_RESOURCE_ALLOCATION_PAGE_SCOPE'
  if(!isRecord(input)||!identity(scope.enterpriseId)||!identity(scope.projectId))throw Error(error)
  const current=capturePageRuntimeCall(runtime,signal),sameInput=capturePageSelection(input)
  const assertCurrent=()=>{
   assertOwner()
   if(!current()||!sameInput())
    throw Error('BID_RESOURCE_ALLOCATION_PAGE_STALE')
  }
  assertCurrent()
  if(name==='bid.resources.checkRelease'&&readRelease){
   if(Object.keys(input).length!==1||!identity(input['allocationRef']))throw Error(error)
   const allocation=Object.freeze({enterpriseId,projectId,allocationRef:input['allocationRef']})
   const original=await readRelease(allocation,signal)
   const evidence=[...original.evidence]
   const checkBasis=captureAllocationBasis(()=>[
    original.complete,original.effectiveAt,original.allocation.enterpriseId,original.allocation.projectId,
    original.allocation.allocationRef,original.obligationRefs.length,...original.obligationRefs,
    ...original.evidence.flatMap(item=>[item,item.enterpriseId,item.projectId,item.allocationRef,
     item.obligationRef,item.evidenceRef,item.endedAt]),
   ])
   const assertRelease=()=>{
    assertCurrent()
    original.assertCurrent()
    for(const item of evidence)item.assertCurrent()
    checkBasis()
   }
   assertRelease()
   if((['enterpriseId','projectId','allocationRef'] as const).some(field=>original.allocation[field]!==allocation[field]))throw Error(error)
   if(original.complete!==true)return Object.freeze({state:'PENDING' as const,assertCurrent:assertRelease})
   return Object.freeze({...checkResourceAllocationRelease({...original,evidence,assertCurrent:assertRelease}),assertCurrent:assertRelease})
  }
  if(name!=='bid.resources.checkAllocation'||Object.keys(input).length!==2||
   !identity(input['resourceVersionId'])||!identity(input['requestRef']))throw Error(error)
  const selection={enterpriseId,projectId,
   resourceVersionId:input['resourceVersionId'],requestRef:input['requestRef']}
  const snapshot=await readSnapshot(Object.freeze(selection),signal)
  const previous=snapshot.previous
  const checkBasis=captureAllocationBasis(()=>[
   snapshot.complete,snapshot.enterpriseId,snapshot.projectId,snapshot.resourceVersionId,snapshot.requestRef,
   snapshot.previous,previous?.enterpriseId,previous?.projectId,previous?.resourceVersionId,previous?.requestRef,
   previous?.allocationRef,previous?.revisionRef,snapshot.limit,snapshot.requested.start,snapshot.requested.end,
   snapshot.requested.units,snapshot.requested.exclusive,
   ...snapshot.occupancies.flatMap(item=>[item.allocationRef,item.revisionRef,item.start,item.end,item.units,item.exclusive]),
  ])
  const assertSnapshot=()=>{assertCurrent();snapshot.assertCurrent();previous?.assertCurrent();checkBasis()}
  assertSnapshot()
  if((['enterpriseId','projectId','resourceVersionId','requestRef'] as const).some(field=>snapshot[field]!==selection[field]))throw Error(error)
  if(snapshot.complete!==true)return Object.freeze({state:'PENDING' as const,assertCurrent:assertSnapshot})
  if(previous&&(['enterpriseId','projectId','resourceVersionId','requestRef'] as const).some(field=>previous[field]!==selection[field]))throw Error(error)
  const {limit,requested,occupancies}=snapshot
  const checked=checkResourceAllocationConflict({limit,requested,occupancies,...(previous?{replacement:previous}:{}),
   assertCurrent:assertSnapshot})
  return Object.freeze({...checked,requestRef:selection.requestRef,resourceVersionId:selection.resourceVersionId,limit,
   replacesRevisionRef:previous?.revisionRef??null,
   requested:Object.freeze({...snapshot.requested}),replacesAllocationRef:previous?.allocationRef??null,assertCurrent:assertSnapshot})
 }}
}

/** 占用与释放均以原次读取的依据为准，原对象就地变化也须重新核算。 */
function captureAllocationBasis(read:()=>readonly unknown[]){
 const initial=read()
 return ()=>{
  const now=read()
  if(initial.length!==now.length||initial.some((value,index)=>value!==now[index]))
   throw Error('BID_RESOURCE_ALLOCATION_PAGE_STALE')
 }
}
