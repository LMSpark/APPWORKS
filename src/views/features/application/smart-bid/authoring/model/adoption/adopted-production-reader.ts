/**
 * @module app:views/features/application/smart-bid/authoring/model/adoption/adopted-production-reader
 * 职责：以原采用及同版内容根证明准备正式制件输入。
 * 边界：只接纳已提交的原采用，独立回读合并修订和册节点，不用后来的头修订替代。
 * AI用途：制件前后复核原结果、采用引用和提交实核凭据，变更后停止交接。
 */
import {inspectAdoptionRecovery} from '@/views/features/application/smart-bid/domain/content/adoption/adoption-recovery'
import {CONTENT_ROOT_HASH_CONTRACT} from '@/views/features/application/smart-bid/domain/content/hashes/content-root-hash'
import {prepareProductionRequest} from '@/views/features/application/smart-bid/domain/content/review/production/production-request'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../../authority/original-registration-view'
import {readContentAdoption} from './content-adoption-reader'
import {isRecord} from '@spark-appworks/spark-utils'

/** 沿原请求、结果凭据和提交实核恢复采用时使用的参数组。 */
type RecoveryInput=Parameters<typeof inspectAdoptionRecovery>
/** 准备制件所需的请求、同版修订和证据参数，实际输出另行核验。 */
type Production=Parameters<typeof prepareProductionRequest>

/** 正式制件既需原责任域提交实核，也需本次独立读取同版修订和册节点。 */
export async function prepareAdoptedProduction(
 host:Parameters<typeof readContentAdoption>[0],
 input:Omit<Production[0],'purpose'>,
 source:Readonly<{adoption:RecoveryInput;assertCurrent:()=>void;readEvidence:(version:Production[1])=>Promise<Production[2]>}>,
){
 source.assertCurrent()
 const request=structuredClone(input)
 const result=inspectAdoptionRecovery(...source.adoption)
 const [adoptionRequest]=source.adoption
 const error='BID_PRODUCTION_ADOPTION_REQUIRED'
 if(result.effect!=='COMMITTED'||!result.commitCheckRef||adoptionRequest.projectId!==host.projectId||
  request.projectId!==host.projectId||result.mergeRevisionId!==request.revisionId)throw Error(error)
 const {runtime,projectId,scenarioId}=host
 const {readEvidence}=source
 // 旧采用可以在新头产生后回读，制件仍须匹配原次提交实核和合并修订。
 const assertAdoption=()=>{
  host.assertCurrent()
  source.assertCurrent()
  if(host.runtime!==runtime||host.projectId!==projectId||host.scenarioId!==scenarioId||
   source.adoption[0]!==adoptionRequest||adoptionRequest.projectId!==projectId||source.readEvidence!==readEvidence)throw Error(error)
  const current=inspectAdoptionRecovery(...source.adoption)
  if(current.effect!=='COMMITTED'||current.resultEvidenceRef!==result.resultEvidenceRef||
   current.adoptionRef!==result.adoptionRef||current.mergeRevisionId!==result.mergeRevisionId||
   current.commitCheckRef!==result.commitCheckRef)throw Error(error)
 }
 const scopedHost={...host,assertCurrent:assertAdoption}
 const laterViews=[
  ['ContentRevision','selectedAdoptionRevision','CONTENT_REVISION_STALE'],
  ['RevisionSnapshot','selectedAdoptionSnapshot','CONTENT_SNAPSHOT_STALE'],
  ['ContentNodeVersion','adoptionSnapshotMembers','CONTENT_SNAPSHOT_NODES_STALE'],
  ['Baseline','selectedBaseline','CONTENT_BASELINE_STALE'],
 ] as const
 for(const [model,viewName,stale] of laterViews){
  const later=runtime.resolveView(buildDataViewKey(model,viewName,scenarioId))
  if(later)assertRegistrationViewRefreshable(later,stale)
 }
 const original=await readContentAdoption(scopedHost,adoptionRequest)
 if(!original.recordFound)throw Error(error)
 original.assertCurrent()
 if(original.adoptionRef!==result.adoptionRef||original.commitCheckRef!==result.commitCheckRef||
  original.mergeRevisionId!==result.mergeRevisionId)throw Error(error)
 const merge=await original.readMergeRevision()
 const snapshot=await merge.readSnapshot()
 const documentView=snapshot.nodes.dataViewKey?host.runtime.resolveView(snapshot.nodes.dataViewKey):undefined
 const document=documentView?.rows.find(item=>item['nodeId']===request.documentId)
 const payload=document?.['payload']
 if(snapshot.snapshot.index.baselineId!==request.baselineId||!isRecord(payload)||payload['type']!=='document')
  throw Error('BID_PRODUCTION_DOCUMENT_REQUIRED')
 const root=await snapshot.verifyRootHash(CONTENT_ROOT_HASH_CONTRACT)
 const version=Object.freeze({projectId:host.projectId,documentId:request.documentId,revisionId:result.mergeRevisionId,
  baselineId:snapshot.snapshot.index.baselineId,state:'ADOPTED' as const,rootHash:root.rootHash,assertCurrent:root.assertCurrent})
 assertAdoption()
 const evidence=await readEvidence(version)
 assertAdoption()
 return prepareProductionRequest({...request,purpose:'FORMAL'},version,evidence)
}
