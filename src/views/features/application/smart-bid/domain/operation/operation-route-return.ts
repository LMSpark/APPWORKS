/**
 * @module app:views/features/application/smart-bid/domain/operation/operation-route-return
 * 职责：核同一已派发路线工艺的原返回身份与原生 JSON。
 * 边界：只核原派发和候选来源，不办理采用或发布。
 * AI用途：检查指南、原回执、实发目录与工位适配，区分未完成和可交候选。
 */
import {readComposedOperationRouteCandidate} from './operation-station-fit'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '../content/references/snapshot-reference-values'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '../content/revision-snapshot-hash'
import type {verifyOriginalOperationRouteDispatch} from './operation-route-dispatch-evidence'

/** 项目内一次运行试次的请求身份、目标摘要及配置版本锁。 */
type Scope=Readonly<{
 /** 关联同一轮执行与结果的标识。 */
 runId:string;
   /** 按原始尝试关联请求、回执和后续核验。 */
   attemptRef:string;
   /** 用于关联本次请求、回执和独立复核的正式键。 */
   requestKey:string;
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:string;
     /** 本轮处理目标相对原记录的核对摘要。 */
     targetDigest:string;
     /** 用于判定任务配置在执行期间是否变化的摘要。 */
     configurationLockHash:string
}>
/** 原试次返回凭据，仅完整状态可以提供待核路线输出。 */
type Receipt=Scope&Readonly<{
  /** 关联本次提交取得的正式回执。 */
  receiptRef:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>&(
 Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'COMPLETE';output:unknown}>|Readonly<{
   /** 本次业务处理所处的阶段。 */
   state:'PARTIAL'|'FAILED'|'UNKNOWN'
 }>
)
const fields=['runId','attemptRef','requestKey','projectId','targetDigest','configurationLockHash'] as const
/** 实发目录缺失或路线引用超出实发目录时的候选拒收原因。 */
type CandidateIssue='DISPATCH_CATALOG_REQUIRED'|'OUTSIDE_DISPATCH_CATALOG'

/** 用第05项实发证明和原指南核第06项，发送内容不合时暂不交候选。 */
export async function verifyDispatchedOperationRouteReturn(
 dispatch:Awaited<ReturnType<typeof verifyOriginalOperationRouteDispatch>>,receipt:Receipt,
 source:Parameters<typeof verifyOperationRouteReturn>[2]&Readonly<{
  guideRef:string;configurationLockHash:string;assertGuideCurrent:()=>void
 }>){
 const {guideRef,configurationLockHash}=source
 const assertCurrent=()=>{
  dispatch.assertCurrent();source.assertCurrent();source.assertGuideCurrent()
  if(guideRef!==source.guideRef||configurationLockHash!==source.configurationLockHash)
   throw Error('OPERATION_ROUTE_RETURN_GUIDE_SCOPE')
 }
 assertCurrent()
 if(dispatch.state!=='MATCHED'||dispatch.inputJson===null)return Object.freeze({state:'DISPATCH_EVIDENCE_REQUIRED' as const,assertCurrent})
 if(!identity(source.guideRef)||source.configurationLockHash!==dispatch.scope.configurationLockHash)
  throw Error('OPERATION_ROUTE_RETURN_GUIDE_SCOPE')
 const actualInputJson=dispatch.inputJson
 const verified=await verifyOperationRouteReturn(dispatch.scope,receipt,{catalog:source.catalog,match:source.match,assertCurrent,
  checkCandidateScope(candidate){
   const input:unknown=JSON.parse(actualInputJson)
   if(!isRecord(input)||!Array.isArray(input['stationCatalog'])||!Array.isArray(input['routeCatalog']))
    return 'DISPATCH_CATALOG_REQUIRED'
   const stations=new Set(input['stationCatalog'].filter(isRecord).map(item=>item['ref']).filter(identity))
   const routes=new Set(input['routeCatalog'].map(canonicalSnapshotValue))
   if(candidate.nodes.some(node=>node.type==='task'&&!stations.has(node.data.stationRef)||
    node.type==='call'&&!routes.has(canonicalSnapshotValue(node.data.routeRef))))return 'OUTSIDE_DISPATCH_CATALOG'
   return undefined
  }})
 return Object.freeze({...verified,dispatchRef:dispatch.dispatchRef,actualInputDigest:dispatch.actualInputDigest,guideRef})
}

/** 只校验原返回，不将工艺完成或候选通过视为发布。 */
export async function verifyOperationRouteReturn(scope:Scope,receipt:Receipt,source:Readonly<{
 catalog:NonNullable<Parameters<typeof readComposedOperationRouteCandidate>[1]>
 match:Parameters<typeof readComposedOperationRouteCandidate>[2]
 assertCurrent:()=>void
 checkCandidateScope?:(candidate:ReturnType<typeof readComposedOperationRouteCandidate>)=>CandidateIssue|undefined
}>){
 const assertSource=()=>{source.assertCurrent();receipt.assertCurrent()}
 assertSource()
 if(fields.some(key=>!identity(scope[key])||scope[key]!==receipt[key])||!identity(receipt.receiptRef)||
  !['COMPLETE','PARTIAL','FAILED','UNKNOWN'].includes(receipt.state)||
  ![scope.targetDigest,scope.configurationLockHash].every(value=>/^[a-f0-9]{64}$/u.test(value)))
  throw Error('OPERATION_ROUTE_RETURN_SCOPE')
 const {receiptRef,state}=receipt
 const fixedScope={...scope}
 const assertOriginal=()=>{
  assertSource()
  if(receipt.receiptRef!==receiptRef||receipt.state!==state||fields.some(key=>receipt[key]!==fixedScope[key]))
   throw Error('OPERATION_ROUTE_RETURN_SCOPE')
 }
 if(receipt.state!=='COMPLETE')return Object.freeze({state,receiptRef,assertCurrent:assertOriginal})
 const candidate=readComposedOperationRouteCandidate(receipt.output,source.catalog,source.match)
 const candidateJson=canonicalSnapshotValue(candidate)
 const assertCurrent=()=>{
  assertOriginal()
  if(canonicalSnapshotValue(receipt.output)!==candidateJson)throw Error('OPERATION_ROUTE_RETURN_SCOPE')
 }
 const issue=source.checkCandidateScope?.(candidate)
 if(issue){
  assertCurrent()
  return Object.freeze({state:issue,receiptRef,assertCurrent})
 }

 const candidateDigest=await hashCanonicalSnapshotText(candidateJson)
 assertCurrent()
 return Object.freeze({state:'VERIFIED_CANDIDATE' as const,receiptRef,candidateJson,candidateDigest,assertCurrent})
}
