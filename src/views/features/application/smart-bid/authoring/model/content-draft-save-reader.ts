import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/smart-bid/authoring/model/content-draft-save-reader
 * 职责：从正式办理记录的命名视图回查页11原保存结果。
 * 边界：只读原办理命名视图，草稿编辑与原保存命令各自维护状态。
 * AI用途：检查保存结果未知时是否可以从原办理视图确认结果。
 */
import {parseDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable,matchesOriginalRegistrationScope} from '../../authority/original-registration-view'
import {readOriginalContentDraftSave} from '@/views/features/application/smart-bid/domain/content/draft/content-draft-save-recovery'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {ContentRevisionReadHost} from './content-revision-reader'

/** 独立于当前草稿内容的原保存回查请求。 */
type Request=Parameters<typeof readOriginalContentDraftSave>[0]
const keys=['projectId','draftId','authorId','requestKey','requestDigest'] as const
const fields=[...keys,'expectedDraftVersion','contentDigest','state']

/** 原办理视图地址由正式场景交付，原作者只能取当前会话。 */
export function readRegisteredOriginalContentDraftSave(host:ContentRevisionReadHost&Readonly<{
 draftId:string;actorUserId:string;receiptDataViewKey:DataViewKey
}>,input:Omit<Request,'projectId'|'draftId'|'authorId'>){
 const {runtime,scenarioId,projectId,draftId,actorUserId,receiptDataViewKey:key}=host
 const error='CONTENT_DRAFT_SAVE_RECEIPT_SCOPE'
 const {requestKey,requestDigest,contentDigest,expectedDraftVersion}=input
 const assertHost=()=>{
  host.assertCurrent()
  if(input.requestKey!==requestKey||input.requestDigest!==requestDigest||input.contentDigest!==contentDigest||
   input.expectedDraftVersion!==expectedDraftVersion||host.runtime!==runtime||host.scenarioId!==scenarioId||host.projectId!==projectId||host.draftId!==draftId||
   host.actorUserId!==actorUserId||host.receiptDataViewKey!==key)throw Error('CONTENT_DRAFT_SAVE_RECEIPT_STALE')
 }
 assertHost()
 const parsed=parseDataViewKey(key)
 if(!identity(scenarioId)||parsed?.scope!==scenarioId||parsed.tableName==='WorkingDraft')throw Error(error)
 const valid=(view:DataView)=>view.dataTable?.modelBinding?.modelName===parsed.tableName&&view.viewId===parsed.viewId&&
  view.commitMode==='staged'&&view.queryConfig.autoQuery===false&&
  (view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')&&
  matchesOriginalRegistrationScope(view,keys.map(field=>[field,field]))
 return readOriginalContentDraftSave({requestKey,requestDigest,contentDigest,expectedDraftVersion,projectId,draftId,authorId:actorUserId},{
  assertCurrent:assertHost,
  async lookup(request){
   const context={projectId,draftId,authorId:request.authorId,requestKey,requestDigest}
   const view=runtime.resolveView(key)
   if(!view||!valid(view)||view.hasEditingChanges())throw Error('CONTENT_DRAFT_SAVE_RECEIPT_VIEW_REQUIRED')
   assertRegistrationViewRefreshable(view,'CONTENT_DRAFT_SAVE_RECEIPT_STALE')
   view.queryContext={...view.queryContext,...context}
   const assertScope=()=>{
    assertHost()
    if(runtime.resolveView(key)!==view||!valid(view)||view.loadingError||view.hasEditingChanges()||
     keys.some(field=>view.queryContext[field]!==context[field]))throw Error('CONTENT_DRAFT_SAVE_RECEIPT_STALE')
   }
   const refreshed=await view.requestRefresh({defer:false})
   if(!refreshed.success||refreshed.refreshStatus!=='read')throw Error('CONTENT_DRAFT_SAVE_RECEIPT_STALE')
   assertScope()
   if(!view.isCompleteResult()||view.rows.length>1)
    throw Error('CONTENT_DRAFT_SAVE_RECEIPT_INCOMPLETE')
   const assertResult=view.captureReadResult(),row=view.rows[0]
   if(!row)return {...request,state:'UNKNOWN',assertCurrent:()=>{assertScope();assertResult()}}
   const {state,draftVersion,receiptRef,terminalRef}=row
   const assertRow=view.captureReadRow(row,state==='SAVED'?[...fields,'draftVersion','receiptRef']:
    state==='NOT_SAVED'?[...fields,'terminalRef']:fields)
   const assertCurrent=()=>{assertScope();assertResult();assertRow()}
   if(Object.entries(request).some(([field,value])=>row[field]!==value))throw Error(error)
   if(state==='SAVED'&&identity(draftVersion)&&identity(receiptRef))return {...request,state,draftVersion,receiptRef,assertCurrent}
   if(state==='NOT_SAVED'&&identity(terminalRef))return {...request,state,terminalRef,assertCurrent}
   if(state==='UNKNOWN')return {...request,state,assertCurrent}
   throw Error(error)
  },
 })
}
