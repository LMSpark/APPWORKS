import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/smart-bid/authoring/model/content-tender-record-reader
 * 职责：按固定引用读取同项目已核定的原文解析记录。
 * 边界：限当前宿主的命名视图及原记录，不按标题检索替代版本。
 * AI用途：核对原解析记录时保留查询和行证明，项目或来源失效后重新读取。
 */
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {readTenderRecordReference} from '@/views/features/application/smart-bid/domain/content/references/baseline-tender-records'
import {snapshotReferenceIdentity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {assertRegistrationViewRefreshable} from '../../authority/original-registration-view'
import {hasCompleteSingleContentResult,hasContentScopeCondition,type ContentRevisionReadHost} from './content-revision-reader'

const keys=['projectId','runId','type','ordinal','recordVersion','recordHash']
function scoped(view:DataView):boolean {
 return view.dataTable?.modelBinding?.modelName==='TenderRecord'&&view.commitMode==='staged'&&view.filterExpression===undefined
  &&keys.every(field=>hasContentScopeCondition(view,field,{Type:'GetInputParam',ParamName:field}))
}

/** 返回原视图和失效证明，当前用途由业务调用链另核。 */
export async function readContentTenderRecord(host:ContentRevisionReadHost,reference:unknown,viewName='selectedTenderRecord'):Promise<Readonly<{
 dataViewKey:DataViewKey;assertCurrent:()=>void
}>>{
 const {runtime,scenarioId,projectId}=host
 host.assertCurrent()
 if(!snapshotReferenceIdentity(scenarioId)||!snapshotReferenceIdentity(projectId))throw Error('CONTENT_TENDER_RECORD_IDENTITY_REQUIRED')
 const parameters={projectId,...readTenderRecordReference(reference)}
 const dataViewKey=buildDataViewKey('TenderRecord',viewName,scenarioId)
 const view=runtime.resolveView(dataViewKey)
 if(!view||!scoped(view))throw Error('CONTENT_TENDER_RECORD_SCOPE_REQUIRED')
 if(view.hasEditingChanges())throw Error('CONTENT_TENDER_RECORD_EDITING')
 assertRegistrationViewRefreshable(view,'CONTENT_TENDER_RECORD_STALE')
 view.queryContext={...view.queryContext,...parameters}
 const entries=Object.entries(parameters)
 const assertScope=()=>{
  host.assertCurrent()
  if(runtime.resolveView(dataViewKey)!==view||!scoped(view)||view.hasEditingChanges()
   ||!entries.every(([key,value])=>view.queryContext[key]===value))throw Error('CONTENT_TENDER_RECORD_STALE')
 }
 const read=await view.requestRefresh({defer:false});assertScope()
 if(read.refreshStatus==='invalidated')throw Error('CONTENT_TENDER_RECORD_STALE')
 if(read.refreshStatus!=='read')throw Error('CONTENT_TENDER_RECORD_QUERY_FAILED')
 const assertResult=view.captureReadResult()
 if(!hasCompleteSingleContentResult(view))throw Error('CONTENT_TENDER_RECORD_NOT_UNIQUE')
 const row=view.rows[0]
 if(!row||!snapshotReferenceIdentity(row['id'])||!entries.every(([key,value])=>row[key]===value)
  ||row['sourceSpan']===null||row['sourceSpan']===undefined
  ||row['confirmStatus']!=='CONFIRMED'||!['LOCATED','TEXT_ONLY'].some(quality=>quality===row['parseQuality']))
  throw Error('CONTENT_TENDER_RECORD_UNAVAILABLE')
 const assertRow=view.captureReadRow(row,['id',...keys,'payload','sourceSpan','parseQuality','confirmStatus'])
 const assertCurrent=()=>{assertScope();assertResult();assertRow()}
 assertCurrent()
 return Object.freeze({dataViewKey,assertCurrent})
}
