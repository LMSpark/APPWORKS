/**
 * @module app:views/features/application/smart-bid/authoring/model/review/deadline/content-deadline-package-reconciliation
 * 职责：给截止义务关联经渠道记录唯一定位的原实包及同位置成员。
 * 边界：包关联来自原办理证据；只投影已核成员，不改变送达或准入状态。
 * AI用途：核对每项义务对应的办理、包摘要和装入位置。
 */
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {reconcileSubmissionDeadline} from '@/views/features/application/smart-bid/domain/content/review/submission-reconciliation'
import type {readSubmissionPackageMembers} from '../package/content-package-review'

/** 限定原实包成员核对所用的截止办理范围。 */
type Deadline=ReturnType<typeof reconcileSubmissionDeadline>
/**
 * 原包解包后经核对的成员及其来源证明。
 * @property members 原包实际解出的成员及其逐项问题。
 * @property membershipMatches 核对实装成员与选定清单是否相符的结论。
 */
type ReviewedPackage=Awaited<ReturnType<typeof readSubmissionPackageMembers>>
/** 将义务和装入位置绑定到原办理、包身份及摘要。 */
type PackageLink=Readonly<{
 /** 定位原始履约要求，供核对交付覆盖范围。 */
 obligationId:string;
   /** 按原始尝试关联请求、回执和后续核验。 */
   attemptRef:string;
   /** 定位本次组包或递交针对的交付包。 */
   packageId:string;
   /** 用于确认交付包内容未变化的摘要。 */
   packageHash:string;
   /** 定位目标在指定结构或交付清单中的位置。 */
   position:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 按义务与包内位置共同识别应交成员。 */
type RequiredMember=Readonly<{
  /** 定位原始履约要求，供核对交付覆盖范围。 */
  obligationId:string;
  /** 定位目标在指定结构或交付清单中的位置。 */
  position:string
}>
const memberKey=({obligationId,position}:RequiredMember)=>JSON.stringify([obligationId,position])
const linkKey=({obligationId,position}:RequiredMember,attemptRef:string)=>JSON.stringify([obligationId,position,attemptRef])

/** 只使用有效批次中渠道实际指出的包和位置；其它批次不能补缺。 */
export function reconcileDeadlinePackageMembers(source:Readonly<{
 projectId:string;deadline:Deadline;requiredMembers:readonly RequiredMember[];links:readonly PackageLink[];assertCurrent:()=>void
}>,packages:readonly ReviewedPackage[]){
 const links=[...source.links],proofs=[...packages]
 const snapshots=links.map(link=>Object.freeze({
  link,obligationId:link.obligationId,attemptRef:link.attemptRef,packageId:link.packageId,
  packageHash:link.packageHash,position:link.position,
 }))
 const proofSnapshots=proofs.map(item=>Object.freeze({item,packageId:item.packageId,packageHash:item.packageHash}))
 const assertCurrent=()=>{
  source.assertCurrent()
  for(const snapshot of snapshots){
   snapshot.link.assertCurrent()
   if(snapshot.link.obligationId!==snapshot.obligationId||snapshot.link.attemptRef!==snapshot.attemptRef||
    snapshot.link.packageId!==snapshot.packageId||snapshot.link.packageHash!==snapshot.packageHash||
    snapshot.link.position!==snapshot.position)throw Error('SUBMISSION_PACKAGE_RECONCILIATION_SCOPE')
  }
  for(const proof of proofSnapshots){
   proof.item.assertCurrent()
   if(proof.item.packageId!==proof.packageId||proof.item.packageHash!==proof.packageHash)
    throw Error('SUBMISSION_PACKAGE_RECONCILIATION_SCOPE')
  }
 }
 assertCurrent()
 const obligations=new Set(source.deadline.items.map(item=>item.obligationId))
 const required=new Set<string>()
 for(const member of source.requiredMembers){
  const key=memberKey(member)
  if(!obligations.has(member.obligationId)||!identity(member.position)||required.has(key))
   throw Error('SUBMISSION_PACKAGE_RECONCILIATION_SCOPE')
  required.add(key)
 }
 const byMember=new Map<string,PackageLink>()
 for(const link of links){
  const key=linkKey(link,link.attemptRef)
  if(!required.has(memberKey(link))||byMember.has(key)||
   ![link.attemptRef,link.packageId,link.position].every(identity)||!/^[a-f0-9]{64}$/u.test(link.packageHash))
   throw Error('SUBMISSION_PACKAGE_RECONCILIATION_SCOPE')
  byMember.set(key,link)
 }
 const byPackage=new Map(proofs.map(item=>[item.packageId,item]))
 if(byPackage.size!==proofs.length||proofs.some(item=>item.projectId!==source.projectId))throw Error('SUBMISSION_PACKAGE_RECONCILIATION_SCOPE')
 const checks=new Map<string,Readonly<{
  attemptRef:string;packageId:string;packageHash:string;membershipMatches:boolean;issues:ReviewedPackage['members']
 }>>()
 const items=source.deadline.items.map(item=>{
  const members=source.requiredMembers.filter(entry=>entry.obligationId===item.obligationId).map(entry=>{
   const link=item.state==='EFFECTIVE_ATTEMPT'&&item.attemptRef!==null?
    byMember.get(linkKey(entry,item.attemptRef)):undefined
   const pack=link?byPackage.get(link.packageId):undefined
   const verified=link&&pack?.packageHash===link.packageHash?pack:undefined
   if(verified&&link){
    const key=JSON.stringify([link.attemptRef,verified.packageId])
    if(!checks.has(key))checks.set(key,Object.freeze({
     attemptRef:link.attemptRef,packageId:verified.packageId,packageHash:verified.packageHash,
     membershipMatches:verified.membershipMatches,issues:Object.freeze(verified.members.filter(value=>value.issues.length>0)),
    }))
   }
   const member=verified?.members.find(value=>value.position===entry.position)
   const state=!member?'PENDING':member.issues.length?'MISMATCHED':'MATCHED'
   return Object.freeze({position:entry.position,packageId:verified?.packageId??null,state})
  })
  const contentState=members.some(member=>member.state==='MISMATCHED')?'MISMATCHED':
   members.length&&members.every(member=>member.state==='MATCHED')?'MATCHED':'PENDING'
  return Object.freeze({...item,members:Object.freeze(members),contentState})
 })
 assertCurrent()
 return Object.freeze({items:Object.freeze(items),packageChecks:Object.freeze([...checks.values()]),
  cutoffAt:source.deadline.cutoffAt,knownAt:source.deadline.knownAt,assertCurrent})
}
