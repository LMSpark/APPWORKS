/**
 * @module app:views/features/application/smart-bid/domain/content/revision-response-comparison
 * 职责：按三版清单的作答分工比较固定响应内容。
 * 边界：只计算差异；调用方仍须证明清单摘要、完整分工、当前依据和采用权限。
 * AI用途：按作答分工对比三版响应身份与载荷，保留待复核的原依据。
 */
import type {ContentVersionDelta} from '../content-node-comparison'
import {canonicalRevisionSnapshot} from './revision-snapshot-hash'
import {snapshotReferenceIdentity,snapshotReferenceRecord,visitSnapshotReferences} from './references/snapshot-reference-values'

type ResponseVersion=Readonly<{id:string;payload:string}>
/** 按分工保留基准、当前及候选响应身份和差异，使用前须重核依据。 */
export type RevisionResponseComparison=Readonly<{
 /** 定位本次责任分派，核对应答和任务的归属。 */
 assignmentId:string;
   /** 原比较基线中采用的应答标识。 */
   basisResponseId:string|null;
   /** 定位当前生效的应答记录。 */
   currentResponseId:string|null;
   /** 定位拟替换或新增的候选应答。 */
   candidateResponseId:string|null
 /** 按原版本比较得到的变化内容。 */
 delta:ContentVersionDelta;
   /** 要求核对当前依据相对预览是否变化。 */
   requiresCurrentBasisChecks:true
}>

/** 使用快照规范编码比较载荷，保留响应身份用于后续定位和重核。 */
export function compareRevisionResponses(input:Readonly<{
 basis:unknown;current:unknown;candidate:unknown;expectedProjectId?:string
}>):readonly RevisionResponseComparison[]{
 const {basis,current,candidate,expectedProjectId}=input
 const identities=new Map<string,string>()
 let projectId:unknown=expectedProjectId
 const read=(snapshot:unknown)=>{
  const value:unknown=JSON.parse(canonicalRevisionSnapshot(snapshot))
  const manifest=snapshotReferenceRecord(value,'RESPONSE_COMPARISON_MANIFEST')
  projectId??=manifest['projectId']
  if(projectId!==manifest['projectId'])throw Error('RESPONSE_COMPARISON_PROJECT')
  const byAssignment=new Map<string,ResponseVersion>()
  visitSnapshotReferences(manifest['responses'],item=>{
   const row=snapshotReferenceRecord(item,'RESPONSE_COMPARISON_MODEL')
   const {id,assignmentId,revisionId,...payload}=row
   if(!snapshotReferenceIdentity(id)||!snapshotReferenceIdentity(assignmentId)||!snapshotReferenceIdentity(revisionId))
    throw Error('RESPONSE_COMPARISON_MODEL')
   if(byAssignment.has(assignmentId))throw Error('RESPONSE_COMPARISON_ASSIGNMENT_DUPLICATE')
   const identity=JSON.stringify(row),previous=identities.get(id)
   if(previous!==undefined&&previous!==identity)throw Error('RESPONSE_COMPARISON_ID_REUSE')
   identities.set(id,identity)
   byAssignment.set(assignmentId,{id,payload:JSON.stringify(payload)})
  },'RESPONSE_COMPARISON_MODEL')
  return byAssignment
 }
 if((basis===null)!==(current===null))throw Error('RESPONSE_COMPARISON_EMPTY_VERSIONS')
 const b=basis===null?new Map<string,ResponseVersion>():read(basis)
 const o=current===null?new Map<string,ResponseVersion>():read(current)
 const t=read(candidate)
 return [...new Set([...b.keys(),...o.keys(),...t.keys()])].sort().map(assignmentId=>{
  const base=b.get(assignmentId),head=o.get(assignmentId),proposed=t.get(assignmentId)
  const headChanged=head?.payload!==base?.payload,candidateChanged=proposed?.payload!==base?.payload
  const delta:ContentVersionDelta=!headChanged?(candidateChanged?'CANDIDATE_ONLY':'UNCHANGED'):
   !candidateChanged?'CURRENT_ONLY':head?.payload===proposed?.payload?'SAME_CHANGE':'DIVERGED'
  return {assignmentId,basisResponseId:base?.id??null,currentResponseId:head?.id??null,candidateResponseId:proposed?.id??null,
   delta,requiresCurrentBasisChecks:true}
 })
}
