import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/smart-bid/authoring/model/hashes/content-snapshot-reader
 * 职责：从正文宿主原RevisionSnapshot视图读取固定清单、复核同版摘要并取得节点版本索引。
 * 边界：不写入或缓存快照，不把摘要和索引通过等同业务闭包/rootHash或采用通过。
 * AI用途：先取得原清单读取证明，再按完整成员集合装配节点及其它固定业务记录。
 */
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {readSnapshotNodeIndex,type RevisionSnapshotNodeIndex} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-index'
import {canonicalRevisionSnapshot,hashRevisionSnapshot} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {assertRegistrationViewRefreshable} from '../../../authority/original-registration-view'
import {hasCompleteSingleContentResult,hasContentScopeCondition,type ContentRevisionReadHost} from '../content-revision-reader'

/** 精确快照键；必须来自所选修订或冻结首稿，不能由草稿哈希冒充。 */
export type ContentSnapshotSelection=Readonly<{
  /** 核对冻结快照内容是否一致的摘要。 */
  snapshotHash:string
}>
/** 决定读取基版、当前头、候选或已采用合并版的专用快照视图。 */
export type ContentSnapshotRole='basis'|'head'|'candidate'|'adoption'
const snapshotViews={basis:'selectedBasisSnapshot',head:'selectedHeadSnapshot',candidate:'selectedSnapshot',adoption:'selectedAdoptionSnapshot'} as const
/** 按规范 JSON 对照同版修订携带的项目、基线、阶段和模板。 */
export function assertRevisionManifest(manifest:unknown,row:Readonly<Record<string,unknown>>):asserts manifest is object{
 if(typeof manifest!=='object'||manifest===null||Array.isArray(manifest))throw Error('CONTENT_CANDIDATE_MANIFEST_REQUIRED')
 const original=canonicalRevisionSnapshot(manifest)
 const withRevision=canonicalRevisionSnapshot({...manifest,projectId:row['projectId'],baselineId:row['baselineId'],
  stageRef:row['stageRef'],templateRefs:row['templateRefs']})
 if(original!==withRevision)throw Error('CONTENT_CANDIDATE_REVISION_MISMATCH')
}
/** 原清单绑定和索引；修订阶段/模板/基线匹配及完整校验另核。 */
export type ContentSnapshotIndexBinding=Readonly<{
 /** 在本次页面调用内定位已声明视图的绑定地址。 */
 dataViewKey:DataViewKey;
   /** 区分当前正式版本和待采纳候选版本。 */
   role:ContentSnapshotRole;
   /** 用于定位快照内指定对象的索引。 */
   index:RevisionSnapshotNodeIndex;
   /** 标记清单内容与原摘要是否一致。 */
   manifestHashVerified:true;
   /** 要求核对所选记录仍属于目标修订。 */
   requiresRevisionMatchCheck:true;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
function validScope(view:DataView):boolean {
 return view.dataTable?.modelBinding?.modelName==='RevisionSnapshot'&&view.commitMode==='staged'&&view.filterExpression===undefined
  &&['projectId','snapshotHash'].every(field=>hasContentScopeCondition(view,field,{Type:'GetInputParam',ParamName:field}))
}

/** 沿本次原DataView读取清单索引；同值重新查询也使旧绑定失效，不生成替代快照。 */
export async function readContentSnapshotIndex(host:ContentRevisionReadHost,input:ContentSnapshotSelection,
 role:ContentSnapshotRole='candidate'):Promise<ContentSnapshotIndexBinding> {
 const {runtime,scenarioId,projectId,assertCurrent:assertHost}=host,{snapshotHash}=input
 assertHost()
 if(typeof snapshotHash!=='string'||!/^[a-f0-9]{64}$/u.test(snapshotHash)
  ||typeof projectId!=='string'||projectId.trim().length===0||projectId.trim()!==projectId
  ||typeof scenarioId!=='string'||scenarioId.trim().length===0||scenarioId.trim()!==scenarioId)throw Error('CONTENT_SNAPSHOT_IDENTITY_REQUIRED')
 const dataViewKey=buildDataViewKey('RevisionSnapshot',snapshotViews[role],scenarioId),view=runtime.resolveView(dataViewKey)
 if(!view||!validScope(view))throw Error('CONTENT_SNAPSHOT_SCOPE_REQUIRED')
 if(view.hasEditingChanges())throw Error('CONTENT_SNAPSHOT_EDITING')
 assertRegistrationViewRefreshable(view,'CONTENT_SNAPSHOT_STALE')
 view.queryContext={...view.queryContext,projectId,snapshotHash}
 const assertScope=()=>{
  assertHost()
  if(runtime.resolveView(dataViewKey)!==view||!validScope(view)||view.hasEditingChanges()||view.queryContext['projectId']!==projectId
   ||view.queryContext['snapshotHash']!==snapshotHash)throw Error('CONTENT_SNAPSHOT_STALE')
 }
 await view.refresh();assertScope()
 const assertResult=view.captureReadResult()
 if(!hasCompleteSingleContentResult(view))throw Error('CONTENT_SNAPSHOT_NOT_UNIQUE')
 const row=view.rows[0]
 if(row?.['projectId']!==projectId||row['snapshotHash']!==snapshotHash)throw Error('CONTENT_SNAPSHOT_UNAVAILABLE')
 const assertRow=view.captureReadRow(row,['projectId','snapshotHash','manifest'])
 const index=readSnapshotNodeIndex(row['manifest'],projectId)
 const actualHash=await hashRevisionSnapshot(row['manifest'])
 assertScope();assertResult();assertRow()
 if(actualHash!==snapshotHash)throw Error('CONTENT_SNAPSHOT_HASH_MISMATCH')
 return Object.freeze({dataViewKey,role,index,manifestHashVerified:true,requiresRevisionMatchCheck:true,assertCurrent:()=>{
  assertScope();assertResult();assertRow()
  if(!hasCompleteSingleContentResult(view))throw Error('CONTENT_SNAPSHOT_NOT_UNIQUE')
 }})
}
