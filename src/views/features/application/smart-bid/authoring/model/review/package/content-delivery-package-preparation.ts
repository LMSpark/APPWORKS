/**
 * @module app:views/features/application/smart-bid/authoring/model/review/package/content-delivery-package-preparation
 * 职责：第49项在获得本次用途和封装范围证明后，从原冻结读回制待核包。
 * 边界：本轮用途须逐件核实，历史冻结不授予当前制包权。
 * AI用途：按原冻结清单逐件复核用途、版本和位置后准备电子包。
 */
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {packFrozenDeliveryZip} from '@/views/features/application/smart-bid/domain/content/review/delivery-zip-packing'
import {readRegisteredDeliveryFreeze} from './content-delivery-freeze-reader'

/** 提供原冻结登记视图及执行域有效性检查。 */
type Host=Parameters<typeof readRegisteredDeliveryFreeze>[0]
/** 制包前用于重新核查冻结结果的原请求。 */
type Request=Parameters<typeof readRegisteredDeliveryFreeze>[1]
/** 指定封装位置、原件读取方式与单件字节上限。 */
type Packing=Parameters<typeof packFrozenDeliveryZip>[0]
/** 本轮用途核验限定的选件版本、摘要和封装位置。 */
type UseScope=Readonly<{request:Request;selectionId:string;selectionVersion:string;selectionHash:string;positions:readonly string[]}>
/** 逐位置核对实际文件版本及其允许用途。 */
type MemberUse=Readonly<{position:string;fileVersionId:string;usage:string|null}>
/** 保留本次许可、位置覆盖及逐件用途，制包期间重核。 */
type UseProof=Readonly<{allowed:boolean;selectionHash:string;positions:readonly string[];
 members:readonly MemberUse[];assertCurrent:()=>void}>

/** 原冻结成功只证明历史结果，当前封装仍须核同一选件及位置。 */
export async function prepareRegisteredDeliveryZipPackage(host:Host,request:Request,input:Pick<Packing,'positions'|'maxMemberBytes'|'openOriginal'>&Readonly<{
 readCurrentUse:(scope:UseScope)=>Promise<UseProof>
}>){
 const positions=Object.freeze([...input.positions])
 const {maxMemberBytes,openOriginal,readCurrentUse}=input
 const original=await readRegisteredDeliveryFreeze(host,request)
 original.assertCurrent()
 if(original.status!=='FROZEN')return original
 const {record}=original
 const {groupScope,requestKey,requestDigest,selectionId,selectionVersion,selectionHash}=record
 const proof=await readCurrentUse(Object.freeze({
  request:Object.freeze({groupScope,requestKey,requestDigest}),selectionId,selectionVersion,selectionHash,positions,
 }))
 const frozenMembers=new Map(record.members.map(member=>[member.position,member]))
 const requested=new Set(positions)
 // 原件读取、封包完成及登记回查都要复核当前许可和每个位置的用途。
 const assertCurrent=()=>{
  original.assertCurrent()
  proof.assertCurrent()
  const approved=new Set(proof.positions)
  if(proof.allowed!==true||proof.selectionHash!==selectionHash||approved.size!==proof.positions.length||
   positions.length!==approved.size||requested.size!==positions.length||positions.some(position=>!approved.has(position)))
   throw Error('DELIVERY_PACK_CURRENT_USE_REQUIRED')
  const currentMembers=new Map(proof.members.map(member=>[member.position,member]))
  if(currentMembers.size!==positions.length||currentMembers.size!==proof.members.length||positions.some(position=>{
   const member=currentMembers.get(position),frozen=frozenMembers.get(position)
   if(!member||!frozen)return true
   return member.fileVersionId!==frozen.fileVersionId||
    member.usage==='READ_ONLY'||(member.usage!==null&&!identity(member.usage))
  }))throw Error('DELIVERY_PACK_MEMBER_USE_REQUIRED')
 }
 assertCurrent()
 const candidate=await packFrozenDeliveryZip({record,positions,maxMemberBytes,openOriginal,assertCurrent})
 return Object.freeze({status:'PREPARED' as const,candidate,assertCurrent:candidate.assertCurrent})
}
