/**
 * @module app:views/features/application/smart-bid/authoring/model/review/content-review-workspace
 * 职责：按动作45固定清单读取实件、拟填栏、原批准及检查结果。
 * 边界：只装配本轮证据，不产生批准或替代制作登记。
 * AI用途：按固定清单组织审定读取，标明缺少的文件或栏位证据。
 */
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../../authority/original-registration-view'
import {readContentApprovals} from './content-approval-reader'
import {readApprovalCoverageEvidence} from './content-approval-coverage'
import {readRegisteredProducedFileReviewVersions} from './content-produced-file-review'
import {readContentReviewCoverageFromFindings} from './content-review-coverage-reader'
import {bindReviewVersions} from './content-review-versions'
import type {ContentRevisionReadHost} from '../content-revision-reader'

/**
 * 本轮待绑定版本的审定目标和修订范围。
 * @property targets 本轮检查或提交必须覆盖的目标。
 */
type ReviewSelection=Parameters<typeof bindReviewVersions>[0]
/** 本轮批读制作登记时需要的单件定位信息。 */
type FileTarget=Parameters<typeof readRegisteredProducedFileReviewVersions>[1][number]
/** 供本轮审定绑定的单个栏位版本依据。 */
type FieldProof=Extract<Parameters<typeof bindReviewVersions>[1][number],{kind:'FIELD'}>['source']

/** 审定范围由固定清单交入，证据始终随原查询和来源失效。 */
export async function readContentReviewWorkspace(host:ContentRevisionReadHost,selection:ReviewSelection&Readonly<{
 files:readonly FileTarget[];approvalIds:readonly string[]
}>,sources:Readonly<{
 openFile:Parameters<typeof readRegisteredProducedFileReviewVersions>[2]
 readField:(input:Readonly<{projectId:string;revisionId:string;fieldId:string}>)=>Promise<FieldProof>
 readDecision:Parameters<typeof readApprovalCoverageEvidence>[1]
 readCompleted:Parameters<typeof readContentReviewCoverageFromFindings>[2]['readCompleted']
}>){
 const assertOwner=()=>{host.assertCurrent();selection.assertCurrent()}
 assertOwner()
 const {projectId,revisionId}=selection
 if(projectId!==host.projectId)throw Error('CONTENT_REVIEW_COVERAGE_SCOPE')
 const targets=structuredClone(selection.targets),files=structuredClone(selection.files),approvalIds=[...selection.approvalIds]
 const {scenarioId,runtime}=host
 const {openFile,readField,readDecision,readCompleted}=sources
 const assertCurrent=()=>{
  assertOwner()
  if(host.projectId!==projectId||host.runtime!==runtime||host.scenarioId!==scenarioId||
   selection.projectId!==projectId||selection.revisionId!==revisionId||
   sources.openFile!==openFile||sources.readField!==readField||sources.readDecision!==readDecision||sources.readCompleted!==readCompleted||
   selection.approvalIds.length!==approvalIds.length||approvalIds.some((id,i)=>selection.approvalIds[i]!==id)||
   selection.files.length!==files.length||files.some((file,i)=>file.producedFileId!==selection.files[i]?.producedFileId||
    file.productionRequestRef!==selection.files[i].productionRequestRef)||
   selection.targets.length!==targets.length||targets.some((target,i)=>{
    const current=selection.targets[i]
    return current?.kind!==target.kind||current.targetId!==target.targetId||current.effectiveHash!==target.effectiveHash||
     current.requiredUseIds.length!==target.requiredUseIds.length||target.requiredUseIds.some((id,j)=>current.requiredUseIds[j]!==id)
   }))throw Error('CONTENT_REVIEW_VERSION_SCOPE')
 }
 const fileIds=new Set(files.map(file=>file.producedFileId))
 const requestedFiles=targets.filter(target=>target.kind==='FILE')
 if(requestedFiles.length!==files.length||fileIds.size!==files.length||
  requestedFiles.some(target=>!fileIds.delete(target.targetId)))throw Error('CONTENT_REVIEW_VERSION_SCOPE')
 if(approvalIds.length){
  const approvalsView=runtime.resolveView(buildDataViewKey('Approval','selectedContentApprovals',scenarioId))
  if(approvalsView)assertRegistrationViewRefreshable(approvalsView,'CONTENT_APPROVAL_STALE')
 }
 const findingsView=runtime.resolveView(buildDataViewKey('CheckFinding','selectedReviewFindings',scenarioId))
 if(findingsView)assertRegistrationViewRefreshable(findingsView,'CONTENT_REVIEW_FINDINGS_STALE')
 const scopedHost={...host,assertCurrent}
 const actualFiles=await readRegisteredProducedFileReviewVersions(scopedHost,files,sources.openFile)
 const approvedFields:Array<{kind:'FIELD';source:FieldProof}>=[]
 for(const {kind,targetId} of targets){
  if(kind!=='FIELD')continue
  assertCurrent()
  const source=await sources.readField(Object.freeze({projectId,revisionId,fieldId:targetId}))
  if(source.fieldId!==targetId)throw Error('CONTENT_REVIEW_VERSION_SCOPE')
  approvedFields.push({kind,source})
 }
 const versioned=bindReviewVersions({projectId,revisionId,targets,assertCurrent},[
  ...actualFiles.map(source=>({kind:'FILE' as const,source})),...approvedFields,
 ])
 const records=await readContentApprovals({...host,assertCurrent:versioned.assertCurrent},approvalIds)
 const approvals=await Promise.all(records.map(record=>readApprovalCoverageEvidence(record,sources.readDecision)))
 return readContentReviewCoverageFromFindings(host,versioned,{approvals,readCompleted:sources.readCompleted})
}
