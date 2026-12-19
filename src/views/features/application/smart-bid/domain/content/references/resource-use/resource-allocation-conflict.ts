/**
 * @module app:views/features/application/smart-bid/domain/content/references/resource-use/resource-allocation-conflict
 * 职责：按同一资源的时段核对限额占用及排他冲突，为主管的调配决定提供依据。
 * 边界：只计算时段冲突，调配须另行决定。
 * AI用途：核算重叠占用量并标出排他时段。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'

/** 资源占用区间、数量和排他要求。 */
type Occupancy=Readonly<{
  /** 用于定位目标片段的起始位置。 */
  start:number;
  /** 限定目标片段范围的结束位置。 */
  end:number;
  /** 本次分配或占用的资源单位数。 */
  units:number;
  /** 标明当前分配是否排斥同时占用。 */
  exclusive:boolean
}>
/** 关联原调配及可选修订的占用记录。 */
type RegisteredOccupancy=Occupancy&Readonly<{
  /** 定位本次资源分配的正式记录。 */
  allocationRef:string;
  /** 指向本次操作锁定的修订。 */
  revisionRef?:string
}>

function validOccupancy(item:Occupancy){
 return Number.isSafeInteger(item.start)&&Number.isSafeInteger(item.end)&&item.start<item.end&&
  Number.isSafeInteger(item.units)&&item.units>0&&typeof item.exclusive==='boolean'
}

/** 输入为经核实的单资源完整占用快照；时段包含起点，结束时释放占用。 */
export function checkResourceAllocationConflict(input:Readonly<{
 limit:number;requested:Occupancy;occupancies:readonly RegisteredOccupancy[];assertCurrent:()=>void
 replacement?:Readonly<{allocationRef:string;revisionRef:string}>
}>){
 input.assertCurrent()
 const {limit,requested,occupancies,replacement}=input
 if(!Number.isSafeInteger(limit)||limit<1||!validOccupancy(requested)||
  occupancies.some(item=>!identity(item.allocationRef)||!validOccupancy(item))||
  new Set(occupancies.map(item=>item.allocationRef)).size!==occupancies.length||
  (replacement!==undefined&&(!identity(replacement.allocationRef)||!identity(replacement.revisionRef)||
   !occupancies.some(item=>item.allocationRef===replacement.allocationRef&&item.revisionRef===replacement.revisionRef))))
  throw Error('BID_RESOURCE_ALLOCATION_SCOPE')
 const activeWindow=occupancies.filter(item=>item.allocationRef!==replacement?.allocationRef&&item.start<requested.end&&item.end>requested.start)
 const boundaries=[...new Set([requested.start,...activeWindow.map(item=>Math.max(item.start,requested.start))])]
  .sort((left,right)=>left-right)
 const capacity=BigInt(limit)
 for(const start of boundaries){
  const concurrent=activeWindow.filter(item=>item.start<=start&&item.end>start)
  const exclusive=concurrent.some(item=>item.exclusive)||requested.exclusive&&concurrent.length>0
  const overLimit=concurrent.reduce((total,item)=>total+BigInt(item.units),BigInt(requested.units))>capacity
  if(exclusive||overLimit)return Object.freeze({state:'CONFLICT' as const,start,exclusive,overLimit,
   allocationRefs:Object.freeze(concurrent.map(item=>item.allocationRef).sort())})
 }
 return Object.freeze({state:'CLEAR' as const})
}
