/**
 * @module app:views/features/application/smart-bid/authoring/model/review/production/candidate-production-reader
 * 职责：动作40从固定候选及原册节点准备供审稿制作请求。
 * 边界：供审稿不构成正式交付件或采用决定。
 * AI用途：从指定候选和册节点生成可追溯的供审稿制作输入。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../../../authority/original-registration-view'
import {CONTENT_ROOT_HASH_CONTRACT} from '@/views/features/application/smart-bid/domain/content/hashes/content-root-hash'
import {prepareProductionRequest} from '@/views/features/application/smart-bid/domain/content/review/production/production-request'
import {readCandidateContent} from '../../content-candidate-reader'

/** 制作请求所需参数组，供固定候选和原册节点复用。 */
type Production=Parameters<typeof prepareProductionRequest>

/** 供审请求复用候选的正式节点与根摘要证明，不沿当前活动修订猜选。 */
export async function prepareCandidateProduction(
 host:Parameters<typeof readCandidateContent>[0],
 input:Readonly<{selection:Parameters<typeof readCandidateContent>[1];request:Omit<Production[0],'purpose'>}>,
 readEvidence:(version:Production[1])=>Promise<Production[2]>,
){
 const selection={...input.selection}
 const request={...input.request,outputOptions:structuredClone(input.request.outputOptions)}
 if(request.projectId!==host.projectId||request.revisionId!==selection.candidateRevisionId)
  throw Error('BID_PRODUCTION_CANDIDATE_SCOPE')
 const laterViews=[
  ['RevisionSnapshot','selectedSnapshot','CONTENT_SNAPSHOT_STALE'],
  ['ContentNodeVersion','snapshotMembers','CONTENT_SNAPSHOT_NODES_STALE'],
  ['Baseline','selectedBaseline','CONTENT_BASELINE_STALE'],
 ] as const
 for(const [model,viewName,stale] of laterViews){
  const later=host.runtime.resolveView(buildDataViewKey(model,viewName,host.scenarioId))
  if(later)assertRegistrationViewRefreshable(later,stale)
 }
 const candidate=await readCandidateContent(host,selection)
 candidate.assertCurrent()
 const {snapshot,nodes}=candidate
 const view=nodes.dataViewKey?host.runtime.resolveView(nodes.dataViewKey):undefined
 const payload=view?.rows.find(item=>item['nodeId']===request.documentId)?.['payload']
 if(snapshot.index.baselineId!==request.baselineId||!isRecord(payload)||payload['type']!=='document')
  throw Error('BID_PRODUCTION_DOCUMENT_REQUIRED')
 const root=await candidate.verifyRootHash(CONTENT_ROOT_HASH_CONTRACT)
 const version=Object.freeze({projectId:request.projectId,documentId:request.documentId,revisionId:selection.candidateRevisionId,
  baselineId:snapshot.index.baselineId,state:'CANDIDATE' as const,rootHash:root.rootHash,assertCurrent:root.assertCurrent})
 const evidence=await readEvidence(version)
 return prepareProductionRequest({...request,purpose:'REVIEW'},version,evidence)
}
