/**
 * @module app:views/features/application/smart-bid/collaboration/tasks/bid-finding-recheck-reader
 * 职责：第44项先按项目与预期版本读取原问题，再核其整改和复核证据。
 * 边界：按原问题版本定位复验，准备证据与回查已登记结果分别执行。
 * AI用途：用问题版本、整改对象和复核证据准备复验，再凭请求键及摘要核对结论。
 */
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {prepareReviewFindingRecheck} from '@/views/features/application/smart-bid/domain/content/review/finding/review-finding-recheck'
import {originalRegistrationView,readOriginalRegistrationView} from '../../authority/original-registration-view'

/** 按预期问题版本准备复验所需的请求与证据参数。 */
type Recheck=Parameters<typeof prepareReviewFindingRecheck>
/**
 * 原问题之外的整改依据与复核决定，须匹配同一问题和目标。
 * @property decision 有关申请或操作的正式决定。
 * @property evidence 支撑本次结论的原始材料与回执。
 */
type EvidenceSource=Omit<Recheck[1],'finding'>
const keys=['projectId','findingId','versionRef']
const fields=['targetKind','targetId','targetVersionRef','effectiveHash','remediatorId']
const kinds=['CONTENT','FILE','FIELD','PACKAGE','SUBMISSION','VALIDATION'] as const
const error='REVIEW_FINDING_ORIGINAL_REQUIRED'

/** 装配页15的 CheckFinding@originalRecheckFinding。 */
export function bidFindingRecheckView(primaryKey:string){
 return originalRegistrationView(primaryKey,keys,fields)
}

/** 原问题正式可读且身份匹配后，才读取当前复核决定与改后证据。 */
export async function prepareRegisteredBidFindingRecheck(
 host:Parameters<typeof readOriginalRegistrationView>[0]&Readonly<{projectId:string}>,request:Recheck[0],
 readEvidence:(finding:Recheck[1]['finding'])=>Promise<EvidenceSource>){
 host.assertCurrent()
 const {projectId,findingId,expectedFindingVersion,requestKey}=request
 if(projectId!==host.projectId||![projectId,findingId,expectedFindingVersion,requestKey].every(identity))throw Error(error)
 const read=await readOriginalRegistrationView(host,{model:'CheckFinding',viewName:'originalRecheckFinding'},
  {projectId,findingId,versionRef:expectedFindingVersion})
 const {row}=read
 if(!row)throw Error(error)
 const assertCurrent=read.captureFields(fields)
 assertCurrent()
 const {targetKind,targetId,targetVersionRef,effectiveHash,remediatorId}=row
 const kind=kinds.find(value=>value===targetKind)
 if(!kind||!identity(targetId)||!identity(targetVersionRef)||!identity(effectiveHash)||!identity(remediatorId)||
  !/^[a-f0-9]{64}$/u.test(effectiveHash))throw Error(error)
 const target=Object.freeze({kind,targetId,versionRef:targetVersionRef,effectiveHash})
 const finding=Object.freeze({projectId,findingId,versionRef:expectedFindingVersion,target,remediatorId,assertCurrent})
 const evidence=await readEvidence(finding)
 // 摘要计算和提交前均须能察觉来源整体替换。
 return prepareReviewFindingRecheck(request,{
  finding,
  get decision(){return evidence.decision},
  get evidence(){return evidence.evidence},
 })
}

const resultKeys=['projectId','findingId','expectedFindingVersion','requestKey']
const resultFields=['id','requestDigest','outcome','evidenceRef']
const outcomes=['UNRESOLVED','CORRECTED','FALSE_POSITIVE','WAIVED'] as const

/** 按原问题版和请求键定位已追加的复验结论。 */
export function bidFindingRecheckResultView(primaryKey:string){
 return originalRegistrationView(primaryKey,resultKeys,resultFields)
}

/** 复验回执丢失时只认同一请求摘要下的原结论。 */
export async function readBidFindingRecheckResult(
 host:Parameters<typeof prepareRegisteredBidFindingRecheck>[0],
 request:Recheck[0]&Readonly<{requestDigest:string}>){
 const {projectId,findingId,expectedFindingVersion,requestKey,requestDigest}=request
 host.assertCurrent()
 const resultError='REVIEW_FINDING_RECHECK_RESULT_SCOPE'
 if(projectId!==host.projectId||![projectId,findingId,expectedFindingVersion,requestKey].every(identity)||
  !/^[a-f0-9]{64}$/u.test(requestDigest))throw Error(resultError)
 const read=await readOriginalRegistrationView(host,{model:'CheckFinding',viewName:'originalRecheckResult'},
  {projectId,findingId,expectedFindingVersion,requestKey})
 if(!read.row)return Object.freeze({state:'UNKNOWN' as const,assertCurrent:read.assertCurrent})
 const assertCurrent=read.captureFields(resultFields)
 assertCurrent()
 const {id:recheckRef,evidenceRef}=read.row
 const outcome=outcomes.find(value=>value===read.row?.['outcome'])
 if(read.row['requestDigest']!==requestDigest||!identity(recheckRef)||!identity(evidenceRef)||!outcome)throw Error(resultError)
 return Object.freeze({state:'REGISTERED' as const,recheckRef,outcome,evidenceRef,assertCurrent})
}
