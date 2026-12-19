/**
 * @module app:views/features/application/smart-bid/authoring/model/review/content-review-coverage-reader
 * 职责：用固定审定范围、原批准及本次检查证明读取动作45覆盖结果。
 * 边界：只组合原证据；检查写入、审定决策及交付放行由原业务动作负责。
 * AI用途：汇总批准与检查时保留各自的原记录和失效检查。
 */
import {compareReviewCoverage} from '@/views/features/application/smart-bid/domain/content/review/review-coverage'
import {projectReviewChecks} from '@/views/features/application/smart-bid/domain/content/review/review-check-evidence'
import {canonicalSnapshotValue} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {readApprovalCoverageEvidence} from './content-approval-coverage'
import {readFindingsForCompletedCoverage} from './content-review-findings-reader'
import type {ContentRevisionReadHost} from '../content-revision-reader'

/**
 * 覆盖比较所需的固定目标及其原证明集合。
 * @property targets 本轮检查或提交必须覆盖的目标。
 * @property approvals 本次核验所依据的审批记录。
 * @property checks 当前目标要求逐项执行的检查。
 */
type CoverageInput=Parameters<typeof compareReviewCoverage>[0]
/** 确定本轮项目、修订和目标清单，并保留失效检查。 */
type CoverageSelection=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
    revisionId:string;
    /** 本轮检查或提交必须覆盖的目标。 */
    targets:CoverageInput['targets'];
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>
/** 同一修订的已完成检查和问题记录，二者须分别确认。 */
type CoverageChecks=Readonly<{
 /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
 projectId:string;
   /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
   revisionId:string
 /** 记录本次实际完成的处理范围。 */
 completed:Parameters<typeof projectReviewChecks>[0];
   /** 记录待整改或进一步核对的问题。 */
   findings:Parameters<typeof projectReviewChecks>[1]
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>
/** 原批准与判定共同确认的覆盖范围。 */
type ApprovalProof=Awaited<ReturnType<typeof readApprovalCoverageEvidence>>
/**
 * 为已完成检查提供可核对的问题查询输入。
 * @property projectId 定位本次投标业务项目，独立于承载页面的应用标识。
 * @property revisionId 定位本次明确采用的修订，不能按最近更新时间替换。
 * @property completed 记录本次实际完成的处理范围。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 * @property resolveAnchor 按原文和版本定位证据锚点。
 */
type CompletedCoverageSource=Parameters<typeof readFindingsForCompletedCoverage>[1]

/** 当前检查必须来自所选修订；旧批准沿原判定证据比较有效摘要。 */
export async function readContentReviewCoverage(selection:CoverageSelection,approvals:readonly ApprovalProof[],
 readChecks:(input:Readonly<{projectId:string;revisionId:string;targets:CoverageInput['targets']}>)=>Promise<CoverageChecks>){
 selection.assertCurrent()
 const {projectId,revisionId}=selection
 if(!identity(projectId)||!identity(revisionId))throw Error('CONTENT_REVIEW_COVERAGE_SCOPE')
 const targets=Object.freeze(selection.targets.map(target=>Object.freeze({
  ...target,requiredUseIds:Object.freeze([...target.requiredUseIds]),
 })))
 const proofs=[...approvals]
 for(const approval of proofs){
  approval.assertCurrent()
  if(approval.projectId!==projectId)throw Error('CONTENT_REVIEW_COVERAGE_SCOPE')
 }
 const original=canonicalSnapshotValue(targets)
 const approved=canonicalSnapshotValue(proofs.map(item=>item.evidence))
 const current=await readChecks(Object.freeze({projectId,revisionId,targets}))
 current.assertCurrent()
 const evidence=()=>canonicalSnapshotValue([current.completed,current.findings])
 const checked=evidence()
 const assertCurrent=()=>{
  selection.assertCurrent();current.assertCurrent()
  for(const approval of proofs)approval.assertCurrent()
  if(current.projectId!==projectId||current.revisionId!==revisionId)throw Error('CONTENT_REVIEW_CHECK_REVISION')
  if(selection.projectId!==projectId||selection.revisionId!==revisionId||canonicalSnapshotValue(selection.targets)!==original||
   approvals.length!==proofs.length||proofs.some((item,i)=>approvals[i]!==item||item.projectId!==projectId)||
   canonicalSnapshotValue(proofs.map(item=>item.evidence))!==approved||evidence()!==checked)
   throw Error('CONTENT_REVIEW_COVERAGE_STALE')
 }
 assertCurrent()
 const result=compareReviewCoverage({targets,approvals:proofs.flatMap(approval=>approval.evidence),
  checks:projectReviewChecks(current.completed,current.findings)})
 return Object.freeze({...result,assertCurrent})
}

/** 使用本轮完成记录和原 CheckFinding DataView 执行动作45的覆盖读取。 */
export async function readContentReviewCoverageFromFindings(host:ContentRevisionReadHost,selection:CoverageSelection,
 sources:Readonly<{approvals:readonly ApprovalProof[];readCompleted:(input:Readonly<{
  projectId:string;revisionId:string;targets:CoverageInput['targets']
 }>)=>Promise<CompletedCoverageSource>}>){
 const {projectId,scenarioId,runtime}=host,{revisionId,targets:originalTargets}=selection,{approvals,readCompleted}=sources
 const assertCurrent=()=>{
  host.assertCurrent();selection.assertCurrent()
  if(host.projectId!==projectId||host.scenarioId!==scenarioId||host.runtime!==runtime||selection.revisionId!==revisionId||
   selection.targets!==originalTargets||sources.approvals!==approvals||sources.readCompleted!==readCompleted)
   throw Error('CONTENT_REVIEW_COVERAGE_STALE')
  if(selection.projectId!==projectId)throw Error('CONTENT_REVIEW_COVERAGE_SCOPE')
 }
 assertCurrent()

 return readContentReviewCoverage({...selection,assertCurrent},sources.approvals,async input=>{
  const source=await sources.readCompleted(input)
  assertCurrent();source.assertCurrent()
  if(source.projectId!==input.projectId||source.revisionId!==input.revisionId)throw Error('CONTENT_REVIEW_CHECK_REVISION')
  const targetKey=({kind,targetId,effectiveHash,versionHash}:Omit<CoverageInput['targets'][number],'requiredUseIds'>)=>
   JSON.stringify([kind,targetId,effectiveHash,versionHash])
  const targets=new Set(input.targets.map(targetKey))
  if(source.completed.some(item=>!targets.has(targetKey(item))))throw Error('CONTENT_REVIEW_COVERAGE_SCOPE')
  return readFindingsForCompletedCoverage({...host,assertCurrent},source)
 })
}
