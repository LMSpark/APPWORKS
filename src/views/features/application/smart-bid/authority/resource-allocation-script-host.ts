/**
 * @module app:views/features/application/smart-bid/authority/resource-allocation-script-host
 * 职责：页07在正式占用快照上核指定项目的时段和份额。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {checkResourceAllocationConflict} from '@/views/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-conflict'

import {checkResourceAllocationRelease} from '@/views/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-release'

type Allocation=Parameters<typeof checkResourceAllocationConflict>[0]
type Selection=Readonly<{enterpriseId:string;projectId:string;resourceVersionId:string;requestRef:string}>
type Snapshot=Selection&Omit<Allocation,'replacement'>&Readonly<{
 complete:boolean
 /** 由本次调整申请给出的原占用和修订，须与当前占用快照分别对账。 */
 previous?:Selection&NonNullable<Allocation['replacement']>&Readonly<{assertCurrent:()=>void}>
}>
type Release=Parameters<typeof checkResourceAllocationRelease>[0]
type ReleaseReader=(allocation:Release['allocation'],signal:AbortSignal)=>Promise<Release&Readonly<{complete:boolean}>>

/** 查询所需的当前企业从宿主绑定取得，申请引用只用于定位原记录。 */
export function createResourceAllocationScriptHost<Runtime extends Pick<PageRuntime,'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,
 scope:Pick<Selection,'enterpriseId'|'projectId'>&Readonly<{assertCurrent:()=>void}>,
 {readSnapshot,readRelease}:Readonly<{
  readSnapshot:(selection:Selection,signal:AbortSignal)=>Promise<Snapshot>;readRelease?:ReleaseReader
 }>,
){
 return {runtime,assertCurrent:scope.assertCurrent,async invoke(name:string,input:unknown,signal:AbortSignal){
  const error='BID_RESOURCE_ALLOCATION_PAGE_SCOPE'
  if(!isRecord(input)||!identity(scope.enterpriseId)||!identity(scope.projectId))throw Error(error)
  const current=capturePageRuntimeCall(runtime,signal)
  const {enterpriseId,projectId}=scope
  const keys=Object.keys(input),values=keys.map(key=>input[key])
  const assertCurrent=()=>{
   scope.assertCurrent()
   if(!current()||enterpriseId!==scope.enterpriseId||projectId!==scope.projectId||
    keys.length!==Object.keys(input).length||keys.some((key,index)=>input[key]!==values[index]))
    throw Error('BID_RESOURCE_ALLOCATION_PAGE_STALE')
  }
  assertCurrent()
  if(name==='bid.resources.checkRelease'&&readRelease){
   if(Object.keys(input).length!==1||!identity(input['allocationRef']))throw Error(error)
   const allocation=Object.freeze({enterpriseId:scope.enterpriseId,projectId:scope.projectId,allocationRef:input['allocationRef']})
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
  const selection={enterpriseId:scope.enterpriseId,projectId:scope.projectId,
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
