/**
 * @module app:views/features/application/smart-bid/authoring/model/adoption/content-adoption-reader
 * 职责：读取原采用记录并对照固定请求。
 * 边界：只提供原记录读取证明，原子结果凭据及执行终结仍须原责任域核实。
 * AI用途：按项目、候选、请求键、摘要与预演引用查原采用，区分未找到和已登记。
 */
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {CONTENT_ROOT_HASH_CONTRACT} from '@/views/features/application/smart-bid/domain/content/hashes/content-root-hash'
import {assertRegistrationViewRefreshable,matchesOriginalRegistrationScope} from '../../../authority/original-registration-view'
import {hasCompleteSingleContentResult,readAdoptedContentRevision,type ContentRevisionReadHost} from '../content-revision-reader'
import {readAdoptionSnapshot} from './content-adoption-snapshot-reader'

/** 用候选修订、原请求键、请求摘要和预演引用约束同一笔采用。 */
export type ContentAdoptionSelection=Readonly<{
  /** 定位本次预览或采纳的候选修订，独立于当前正式版本。 */
  candidateRevisionId:string;
  /** 用于关联本次请求、回执和独立复核的正式键。 */
  requestKey:string;
  /** 用于确认核验对象与原请求内容一致的摘要。 */
  requestDigest:string;
    /** 将用户看到的预览与后续采纳请求配对。 */
    previewRef:string
  }>
const parameters=['projectId','candidateRevisionId','requestKey'] as const
const fields=['id',...parameters,'requestDigest','previewRef','mergeRevisionId','commitCheckRef']
function validScope(view:DataView):boolean{
 return view.dataTable?.modelBinding?.modelName==='ContentAdoption'&&view.commitMode==='staged'&&
  (view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')&&
  matchesOriginalRegistrationScope(view,parameters.map(field=>[field,field]))
}

/** 读取精确原请求；空结果只证明当前查询未返回该记录。 */
export async function readContentAdoption(host:ContentRevisionReadHost,input:ContentAdoptionSelection){
 const {runtime,scenarioId,projectId}=host,{candidateRevisionId,requestKey,requestDigest,previewRef}=input
 host.assertCurrent()
 if(![scenarioId,projectId,candidateRevisionId,requestKey,requestDigest,previewRef].every(identity))
  throw Error('CONTENT_ADOPTION_IDENTITY_REQUIRED')
 const dataViewKey=buildDataViewKey('ContentAdoption','selectedAdoption',scenarioId),view=runtime.resolveView(dataViewKey)
 if(!view||!validScope(view))throw Error('CONTENT_ADOPTION_SCOPE_REQUIRED')
 if(view.hasEditingChanges())throw Error('CONTENT_ADOPTION_EDITING')
 assertRegistrationViewRefreshable(view,'CONTENT_ADOPTION_STALE')
 const expected={projectId,candidateRevisionId,requestKey}
 view.queryContext={...view.queryContext,...expected}
 const assertSelection=()=>{
  host.assertCurrent()
  if(host.runtime!==runtime||host.scenarioId!==scenarioId||host.projectId!==projectId||
   input.candidateRevisionId!==candidateRevisionId||input.requestKey!==requestKey||
   input.requestDigest!==requestDigest||input.previewRef!==previewRef||
   runtime.resolveView(dataViewKey)!==view||!validScope(view)||view.hasEditingChanges()||
   parameters.some(field=>view.queryContext[field]!==expected[field]))throw Error('CONTENT_ADOPTION_STALE')
 }
 // 上一次失败撤销旧证明，允许本次在原选择上重新查询。
 assertSelection()
 const read=await view.requestRefresh({defer:false})
 const assertScope=()=>{
  assertSelection()
  if(view.loadingError)throw Error('CONTENT_ADOPTION_STALE')
 }
 assertScope()
 if(!read.success||read.refreshStatus!=='read')throw Error('CONTENT_ADOPTION_STALE')
 const assertResult=view.captureReadResult()
 const completeEmpty=view.isCompleteResult(0)
 if(completeEmpty)return Object.freeze({dataViewKey,recordFound:false,requiresOriginalResultEvidence:true,assertCurrent:()=>{assertScope();assertResult()}})
 if(!hasCompleteSingleContentResult(view))throw Error('CONTENT_ADOPTION_NOT_UNIQUE')
 const row=view.rows[0]
 if(!row)throw Error('CONTENT_ADOPTION_NOT_UNIQUE')
 const assertRow=view.captureReadRow(row,fields)
 const mergeRevisionId=row['mergeRevisionId']
 if(parameters.some(field=>row[field]!==expected[field])||row['requestDigest']!==requestDigest||row['previewRef']!==previewRef||
  !identity(row['id'])||!identity(mergeRevisionId))throw Error('CONTENT_ADOPTION_REQUEST_MISMATCH')
 const assertCurrent=()=>{assertScope();assertResult();assertRow()}
 const boundHost={...host,assertCurrent}
 const {id:adoptionRef,commitCheckRef}=row
 return Object.freeze({dataViewKey,recordFound:true,adoptionRef,mergeRevisionId,
  commitCheckRef:identity(commitCheckRef)?commitCheckRef:null,requiresOriginalResultEvidence:true,assertCurrent,
  async readMergeRevision(){
   const merge=await readAdoptedContentRevision(boundHost,{kind:'merge',revisionId:mergeRevisionId})
   return Object.freeze({...merge,readSnapshot:()=>readAdoptionSnapshot(boundHost,merge)})
  }})
}

/** 分别核原登记、合并修订和快照；下游缺证时仍交可用的原登记。 */
export async function inspectRegisteredAdoption(host:ContentRevisionReadHost,input:ContentAdoptionSelection){
 const laterViews=[
  ['ContentRevision','selectedAdoptionRevision','CONTENT_REVISION_STALE'],
  ['RevisionSnapshot','selectedAdoptionSnapshot','CONTENT_SNAPSHOT_STALE'],
  ['ContentNodeVersion','adoptionSnapshotMembers','CONTENT_SNAPSHOT_NODES_STALE'],
  ['Baseline','selectedBaseline','CONTENT_BASELINE_STALE'],
 ] as const
 for(const [model,viewName,stale] of laterViews){
  const later=host.runtime.resolveView(buildDataViewKey(model,viewName,host.scenarioId))
  if(later)assertRegistrationViewRefreshable(later,stale)
 }
 const original=await readContentAdoption(host,input)
 if(!original.recordFound)return original
 let merge:Awaited<ReturnType<typeof original.readMergeRevision>>
 try{
  merge=await original.readMergeRevision()
  merge.assertCurrent()
 }catch{
  original.assertCurrent()
  return Object.freeze({...original,revisionEvidence:'UNVERIFIED' as const})
 }
 try{
  const snapshot=await merge.readSnapshot()
  snapshot.assertCurrent()
  const result={...original,revisionEvidence:'SNAPSHOT_VERIFIED' as const,baselineId:snapshot.snapshot.index.baselineId,
   nodeCount:snapshot.snapshot.index.nodes.length}
  try{
   const root=await snapshot.verifyRootHash(CONTENT_ROOT_HASH_CONTRACT)
   return Object.freeze({...result,...root})
  }catch(cause){
   snapshot.assertCurrent()
   const rootHashMismatch=cause instanceof Error&&cause.message==='CONTENT_ROOT_HASH_MISMATCH'
   return Object.freeze({...result,rootHashVerified:false as const,rootHashMismatch,assertCurrent:snapshot.assertCurrent})
  }
 }catch{
  merge.assertCurrent()
  return Object.freeze({...original,revisionEvidence:'REVISION_READ' as const,assertCurrent:merge.assertCurrent})
 }
}
