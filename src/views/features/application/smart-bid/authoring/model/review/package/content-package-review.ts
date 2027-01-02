/**
 * @module app:views/features/application/smart-bid/authoring/model/review/package/content-package-review
 * 职责：重开登记电子包，用同一次原始字节及全量解包逐件核对。
 * 边界：原包授权读取、格式适配和全量枚举由调用方负责，不判签审覆盖。
 * AI用途：从原包完整枚举成员，核对漏件、多件和错位。
 */
import {hashContentBytes} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {compareSubmissionPackageMembers} from '@/views/features/application/smart-bid/domain/content/review/submission-package-members'
import {readSubmissionZipInventory} from '@/views/features/application/smart-bid/domain/content/review/submission-zip-inventory'
import {verifyDeliverySelectionDigests} from '@/views/features/application/smart-bid/domain/content/review/delivery-selection-digest'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../../../authority/original-registration-view'
import {readRegisteredDeliveryFreeze} from './content-delivery-freeze-reader'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readRegisteredSubmissionZipSource} from './content-submission-package-reader'

/**
 * 交给成员比较的预期清单与实包成员输入。
 * @property expected 按原记录应当匹配的预期内容。
 * @property packed 本次核对使用的实际装包内容。
 * @property observed 从目标实际读取或检查得到的内容。
 */
type Members=Parameters<typeof compareSubmissionPackageMembers>[0]
/** 为原包核验提供授权字节及成员枚举依据。 */
type PackageSource=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 定位本次组包或递交针对的交付包。 */
   packageId:string;
   /** 用于确认交付包内容未变化的摘要。 */
   packageHash:string;
   /** 按原记录应当匹配的预期内容。 */
   expected:Members['expected'];
   /** 本次核对使用的实际装包内容。 */
   packed:Members['packed']
 /** 以原目标身份重新打开检查材料。 */
 reopen:()=>Promise<ArrayBuffer>;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

/** 从原冻结请求出发核包，保留未知或终结未生效的查询状态。 */
export async function reviewRegisteredDeliveryZipPackage(host:Parameters<typeof readRegisteredDeliveryFreeze>[0],
 request:Parameters<typeof readRegisteredDeliveryFreeze>[1],options:Readonly<{
  package:Parameters<typeof readRegisteredSubmissionZipSource>[1]
  openAuthorized:Parameters<typeof readRegisteredSubmissionZipSource>[2]
  limits:Parameters<typeof readSubmissionZipInventory>[1]
 }>){
 const zipView=host.runtime.resolveView(buildDataViewKey('SubmissionPackage','originalPackedZip',host.scenarioId))
 if(zipView)assertRegistrationViewRefreshable(zipView,'SUBMISSION_ORIGINAL_PACKAGE_STALE')
 const original=await readRegisteredDeliveryFreeze(host,request)
 original.assertCurrent()
 if(original.status!=='FROZEN')return original
 const source=await readRegisteredSubmissionZipSource({...host,assertCurrent:original.assertCurrent},options.package,options.openAuthorized)
 const proof=await readFrozenDeliveryZipPackageMembers(source,original,options.limits)
 return Object.freeze({status:original.status,proof,assertCurrent:proof.assertCurrent})
}

/** 沿原装封证据定位本包应装位置，查第48项原冻结结果及第50项实际电子包。 */
export async function readFrozenDeliveryZipPackageMembers(source:Omit<PackageSource,'expected'>&Readonly<{
 selectionId:string;selectionVersion:string;selectionHash:string;requiredPositions:readonly string[]
}>,original:Readonly<{
 record:Parameters<typeof verifyDeliverySelectionDigests>[0];assertCurrent:()=>void
}>,limits:Parameters<typeof readSubmissionZipInventory>[1]){
 const assertCurrent=()=>{source.assertCurrent();original.assertCurrent()}
 assertCurrent()
 const selection=structuredClone(original.record)
 const {projectId,selectionId,selectionVersion,selectionHash}=source
 if(selection.groupScope.projectId!==projectId||selection.selectionId!==selectionId||
  selection.selectionVersion!==selectionVersion||selection.selectionHash!==selectionHash)
  throw Error('SUBMISSION_FROZEN_SELECTION_SCOPE')
 const positions=new Set(source.requiredPositions)
 if(!positions.size||positions.size!==source.requiredPositions.length||!source.requiredPositions.every(identity))
  throw Error('SUBMISSION_FROZEN_SELECTION_SCOPE')
 const expected=selection.members.filter(member=>positions.has(member.position))
 if(expected.length!==positions.size)throw Error('SUBMISSION_FROZEN_SELECTION_SCOPE')
 const {packageId,packageHash,reopen}=source,packed=structuredClone(source.packed)
 await verifyDeliverySelectionDigests(selection)
 assertCurrent()
 const proof=await readSubmissionZipPackageMembers({projectId,packageId,packageHash,reopen,packed,expected,assertCurrent},limits)
 return Object.freeze({...proof,selectionId,selectionVersion,selectionHash})
}

/** 动作50核对登记为 ZIP 的递交原件。 */
export function readSubmissionZipPackageMembers(source:PackageSource,limits:Parameters<typeof readSubmissionZipInventory>[1]){
 return readSubmissionPackageMembers(source,bytes=>readSubmissionZipInventory(bytes,limits))
}

/** 不用外层附件名或装封声明推断实际成员。 */
export async function readSubmissionPackageMembers(source:PackageSource,
 enumerate:(bytes:ArrayBuffer)=>Promise<Readonly<{
  complete:boolean;members:ReadonlyArray<Readonly<{position:string;bytes:ArrayBuffer}>>
 }>>){
 const {projectId,packageId,packageHash}=source
 source.assertCurrent()
 if(!identity(projectId)||!identity(packageId)||!/^[a-f0-9]{64}$/u.test(packageHash))throw Error('SUBMISSION_PACKAGE_SCOPE')
 const expected=structuredClone(source.expected),packed=structuredClone(source.packed)
 const assertHash=()=>{
  source.assertCurrent()
  if(source.projectId!==projectId||source.packageId!==packageId||source.packageHash!==packageHash)
   throw Error('SUBMISSION_PACKAGE_SCOPE')
 }
 assertHash()
 const bytes=(await source.reopen()).slice(0)
 assertHash()
 if(bytes.byteLength===0||await hashContentBytes(bytes)!==packageHash)throw Error('SUBMISSION_PACKAGE_HASH_MISMATCH')
 assertHash()
 const inventory=await enumerate(bytes)
 assertHash()
 if(!inventory.complete)throw Error('SUBMISSION_PACKAGE_INVENTORY_INCOMPLETE')
 const observed=await Promise.all(inventory.members.map(async({position,bytes:memberBytes})=>({
  position,fileHash:await hashContentBytes(memberBytes),
 })))
 assertHash()
 const result=compareSubmissionPackageMembers({expected,packed,observed})
 assertHash()
 return Object.freeze({
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId,
     /** 定位本次组包或递交针对的交付包。 */
     packageId,
     /** 用于确认交付包内容未变化的摘要。 */
     packageHash,...result,
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:assertHash})
}
