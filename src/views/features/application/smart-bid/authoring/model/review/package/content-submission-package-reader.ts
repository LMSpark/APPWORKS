/**
 * @module app:views/features/application/smart-bid/authoring/model/review/package/content-submission-package-reader
 * 职责：由 SPARK data 的原装封记录定位第50项应重开的固定原包。
 * 边界：只重开原登记指向的资源版本，不能用同名包替换。
 * AI用途：沿装封办理和资源版本重开实包，再做成员比较。
 */
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {snapshotReferenceFields,snapshotReferenceIdentity as identity,visitSnapshotReferences} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {assertRegistrationViewRefreshable,matchesOriginalRegistrationScope} from '../../../../authority/original-registration-view'
import {hasCompleteSingleContentResult,type ContentRevisionReadHost} from '../../content-revision-reader'
import type {readFrozenDeliveryZipPackageMembers} from './content-package-review'
import type {packFrozenDeliveryZip} from '@/views/features/application/smart-bid/domain/content/review/delivery-zip-packing'
import {hashContentBytes} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'

/**
 * 重开冻结交付包时使用的已定位原包来源。
 * @property selectionId 标识本次明确锁定的选择范围。
 * @property selectionVersion 区分同一选择集合的不同修订。
 * @property selectionHash 核对原选择集合与提交时内容是否一致的摘要。
 * @property requiredPositions 原交付要求中必须覆盖的位置集合。
 */
type Source=Parameters<typeof readFrozenDeliveryZipPackageMembers>[0]
/** 按包键和原装封请求共同定位登记。 */
type Selection=Readonly<{
  /** 定位本次组包或递交针对的交付包。 */
  packageId:string;
  /** 关联本次装包操作的原始请求。 */
  packingRequestRef:string
}>
/** 限定项目、原装封登记与待重开的资源版本。 */
type ResourceScope=Selection&Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 标识所引用资源的具体版本，禁止按名称代换。 */
    resourceVersionId:string
  }>
const scopeFields=[['id','packageId'],['projectId','projectId'],['packingRequestRef','packingRequestRef']] as const
const fields=['id','projectId','packingRequestRef','format','packageHash','resourceVersionId',
 'selectionId','selectionVersion','selectionHash','requiredPositions','packed']
const digest=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value)
const error='SUBMISSION_ORIGINAL_PACKAGE_SCOPE'
function valid(view:DataView){
 return view.dataTable?.modelBinding?.modelName==='SubmissionPackage'&&view.commitMode==='staged'&&view.queryConfig.autoQuery===false&&
  (view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')&&
  matchesOriginalRegistrationScope(view,scopeFields)
}

/** 按原装封请求找唯一登记；空查保留未知。 */
export async function readPackingRegistrationIdentity(host:ContentRevisionReadHost,packingRequestRef:string,format:'ZIP'|'PAPER'){
 const {runtime,scenarioId,projectId}=host
 host.assertCurrent()
 if(![scenarioId,projectId,packingRequestRef].every(identity))throw Error(error)
 const key=buildDataViewKey('SubmissionPackage',format==='ZIP'?'originalPackedZipByRequest':'originalPackedPaperByRequest',scenarioId)
 const view=runtime.resolveView(key),context={projectId,packingRequestRef,format}
 const isRequestView=(target:DataView)=>target.dataTable?.modelBinding?.modelName==='SubmissionPackage'&&
  target.commitMode==='staged'&&target.queryConfig.autoQuery===false&&
  (target.queryConfig.cacheType===undefined||target.queryConfig.cacheType==='none')&&
  matchesOriginalRegistrationScope(target,Object.keys(context).map(field=>[field,field]))
 if(!view||!isRequestView(view)||view.hasEditingChanges())throw Error('SUBMISSION_ORIGINAL_PACKAGE_VIEW')
 assertRegistrationViewRefreshable(view,'SUBMISSION_ORIGINAL_PACKAGE_STALE')
 view.queryContext={...view.queryContext,...context}
 const assertScope=()=>{
  host.assertCurrent()
  if(host.runtime!==runtime||host.projectId!==projectId||host.scenarioId!==scenarioId||
   runtime.resolveView(key)!==view||!isRequestView(view)||view.loadingError||view.hasEditingChanges()||
   Object.entries(context).some(([field,value])=>view.queryContext[field]!==value))throw Error('SUBMISSION_ORIGINAL_PACKAGE_STALE')
 }
 const refreshed=await view.requestRefresh({defer:false})
 if(!refreshed.success||refreshed.refreshStatus!=='read')throw Error('SUBMISSION_ORIGINAL_PACKAGE_STALE')
 assertScope()
 if(!view.isCompleteResult()||view.rows.length>1)
  throw Error('SUBMISSION_ORIGINAL_PACKAGE_NOT_UNIQUE')
 const assertResult=view.captureReadResult(),row=view.rows[0]
 if(!row)return Object.freeze({status:'REGISTRATION_UNKNOWN' as const,assertCurrent:()=>{assertScope();assertResult()}})
 const assertRow=view.captureReadRow(row,['id','projectId','packingRequestRef','format'])
 const packageId=row['id']
 if(!identity(packageId)||row['projectId']!==projectId||row['packingRequestRef']!==packingRequestRef||row['format']!==format)
  throw Error(error)
 return Object.freeze({status:'REGISTERED' as const,packageId,packingRequestRef,assertCurrent:()=>{
  assertScope();assertResult();assertRow()
 }})
}

/** 保留候选包元数据及授权读取入口，原字节另行取得。 */
type PackingEvidence=Readonly<{
 /** 待与当前版本逐项对照的候选内容。 */
 candidate:Omit<Awaited<ReturnType<typeof packFrozenDeliveryZip>>,'bytes'>
 /** 核实本次用途与授权后打开目标材料。 */
 openAuthorized:Parameters<typeof readRegisteredSubmissionZipSource>[2]
}>

/** 核原请求登记所指的电子实包。 */
export async function recoverRegisteredPackingCandidate(host:ContentRevisionReadHost,packingRequestRef:string,
 evidence:PackingEvidence){
 const {candidate}=evidence
 if(candidate.projectId!==host.projectId)throw Error(error)
 const zipView=host.runtime.resolveView(buildDataViewKey('SubmissionPackage','originalPackedZip',host.scenarioId))
 if(zipView)assertRegistrationViewRefreshable(zipView,'SUBMISSION_ORIGINAL_PACKAGE_STALE')
 const registration=await readPackingRegistrationIdentity({...host,assertCurrent:()=>{
  host.assertCurrent();candidate.assertCurrent()
 }},packingRequestRef,'ZIP')
 if(registration.status!=='REGISTERED')return registration
 const verified=await verifyRegisteredPackingCandidate({...host,assertCurrent:registration.assertCurrent},registration,evidence)
 return Object.freeze({status:'REGISTRATION_VERIFIED' as const,verified,assertCurrent:verified.assertCurrent})
}

/** 核本次装封回执所指原登记及实包，给下游交付同版证据。 */
export async function verifyRegisteredPackingCandidate(host:ContentRevisionReadHost,input:Selection,
 {candidate,openAuthorized}:PackingEvidence){
 const assertScope=()=>{host.assertCurrent();candidate.assertCurrent()}
 assertScope()
 if(candidate.projectId!==host.projectId)throw Error(error)
 const source=await readRegisteredSubmissionZipSource({...host,assertCurrent:assertScope},input,openAuthorized)
 const positions=new Set(source.requiredPositions)
 const packed=new Map(source.packed.map(member=>[member.position,member]))
 const candidatePositions=new Set(candidate.packed.map(member=>member.position))
 if(source.selectionId!==candidate.selectionId||source.selectionVersion!==candidate.selectionVersion||
  source.selectionHash!==candidate.selectionHash||source.packageHash!==candidate.packageHash||
  positions.size!==candidate.packed.length||candidatePositions.size!==candidate.packed.length||
  packed.size!==candidate.packed.length||
  candidate.packed.some(member=>{
   const original=packed.get(member.position)
   return !positions.has(member.position)||original?.fileVersionId!==member.fileVersionId||original.fileHash!==member.fileHash
  }))throw Error(error)
 const bytes=await source.reopen()
 if(await hashContentBytes(bytes)!==candidate.packageHash)throw Error('SUBMISSION_ORIGINAL_PACKAGE_HASH')
 source.assertCurrent()
 return Object.freeze({projectId:source.projectId,packageId:source.packageId,packageHash:source.packageHash,
  selectionHash:source.selectionHash,assertCurrent:source.assertCurrent})
}

/** 只重开原记录授权的资源版本，查询换代或附件授权失效时撤销原证明。 */
export async function readRegisteredSubmissionZipSource(host:ContentRevisionReadHost,input:Selection,
 openAuthorized:(scope:ResourceScope)=>Promise<Readonly<{projectId:string;resourceVersionId:string;bytes:ArrayBuffer;assertCurrent:()=>void}>>):Promise<Source>{
 const {runtime,scenarioId,projectId}=host,{packageId,packingRequestRef}=input
 host.assertCurrent()
 if(![scenarioId,projectId,packageId,packingRequestRef].every(identity))throw Error(error)
 const key=buildDataViewKey('SubmissionPackage','originalPackedZip',scenarioId),view=runtime.resolveView(key)
 if(!view||!valid(view)||view.hasEditingChanges())throw Error('SUBMISSION_ORIGINAL_PACKAGE_VIEW')
 const context={projectId,packageId,packingRequestRef}
 assertRegistrationViewRefreshable(view,'SUBMISSION_ORIGINAL_PACKAGE_STALE')
 view.queryContext={...view.queryContext,...context}
 const assertScope=()=>{
  host.assertCurrent()
  if(host.runtime!==runtime||host.projectId!==projectId||host.scenarioId!==scenarioId||
   runtime.resolveView(key)!==view||!valid(view)||view.loadingError||view.hasEditingChanges()||
   Object.entries(context).some(([field,value])=>view.queryContext[field]!==value))throw Error('SUBMISSION_ORIGINAL_PACKAGE_STALE')
 }
 const refreshed=await view.requestRefresh({defer:false})
 if(!refreshed.success||refreshed.refreshStatus!=='read')throw Error('SUBMISSION_ORIGINAL_PACKAGE_STALE')
 assertScope()
 if(!hasCompleteSingleContentResult(view))throw Error('SUBMISSION_ORIGINAL_PACKAGE_NOT_UNIQUE')
 const row=view.rows[0]
 if(row?.['id']!==packageId||row['projectId']!==projectId||row['packingRequestRef']!==packingRequestRef||row['format']!=='ZIP')
  throw Error(error)
 const assertRead=view.captureReadResult(),assertRow=view.captureReadRow(row,fields)
 const {packageHash,resourceVersionId,selectionId,selectionVersion,selectionHash}=row
 if(!identity(resourceVersionId)||!identity(selectionId)||!identity(selectionVersion)||!digest(selectionHash)||!digest(packageHash))
  throw Error(error)
 const requiredPositions:string[]=[],packed:Array<Source['packed'][number]>=[]
 visitSnapshotReferences(row['requiredPositions'],position=>{
  if(!identity(position)||requiredPositions.includes(position))throw Error(error)
  requiredPositions.push(position)
 },error)
 const packedPositions=new Set<string>()
 visitSnapshotReferences(row['packed'],item=>{
  const {position,fileVersionId,fileHash}=snapshotReferenceFields(item,['position','fileVersionId','fileHash'],error)
  if(!identity(position)||packedPositions.has(position)||!identity(fileVersionId)||!digest(fileHash))throw Error(error)
  packedPositions.add(position)
  packed.push(Object.freeze({position,fileVersionId,fileHash}))
 },error)
 const assertCurrent=()=>{assertScope();assertRead();assertRow();assertResource?.()}
 let assertResource:(()=>void)|undefined
 assertCurrent()
 return Object.freeze({projectId,packageId,packageHash,selectionId,selectionVersion,selectionHash,
  requiredPositions:Object.freeze(requiredPositions),packed:Object.freeze(packed),assertCurrent,reopen:async()=>{
   assertCurrent()
   const resource=await openAuthorized(Object.freeze({...context,resourceVersionId}))
   assertCurrent()
   if(resource.projectId!==projectId||resource.resourceVersionId!==resourceVersionId)throw Error(error)
   resource.assertCurrent()
   assertResource=()=>resource.assertCurrent()
   return resource.bytes
  }})
}
