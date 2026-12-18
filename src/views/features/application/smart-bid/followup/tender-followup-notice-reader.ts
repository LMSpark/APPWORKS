/**
 * @module app:views/features/application/smart-bid/followup/tender-followup-notice-reader
 * 职责：第57项从原通知 DataView 形成指定获知时点的通知链。
 * 边界：按获知时点排除未来通知，保留范围及时间的复核依据。
 * AI用途：从完整原查询重建指定时间可见的通知及来源。
 */
import {assertRegistrationViewRefreshable,matchesOriginalRegistrationScope} from '../authority/original-registration-view'
import {buildDataViewKey,type DataView,type ViewMetadata} from '@spark-appworks/spark-data'
import {mergeTenderFollowupNoticeReads,projectTenderFollowupNotices} from '@/views/features/application/smart-bid/domain/content/references/followup/tender-followup-notice'
import {parseDecisionTime} from '@/views/features/application/smart-bid/domain/content/decision-time'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import type {ContentRevisionReadHost} from '../authoring/model/content-revision-reader'

/** 原通知读取和归并共用的五项业务身份。 */
type Scope=Parameters<typeof projectTenderFollowupNotices>[0]
type Notice=Parameters<typeof mergeTenderFollowupNoticeReads>[1][number]
const keys=['projectId','lotId','roundId','subjectId','stageId'] as const
const required=['noticeId','documentVersionId','sourceRef','issuerRef','channelId','issuedAt','knownAt'] as const
const optional=['previousNoticeRef','originalObjectRef','replyDueAt','permittedScopeRef'] as const
const fields=[...keys,...required,...optional,'kind','change']
const model='TenderFollowup',viewName='officialNotices',error='TENDER_FOLLOWUP_READ_SCOPE'
const kinds=['INQUIRY','CLARIFICATION','REVIEW','REPRICE_INVITATION','OTHER'] as const
const changes=['INITIAL','SUPPLEMENT','CORRECTION','CANCELLATION'] as const

/** 读取同一范围的完整原通知集合，避免把截断的父链归为缺失。 */
export function tenderFollowupNoticeView(primaryKey:string):ViewMetadata{
 if(!identity(primaryKey))throw Error(error)
 return {commitMode:'staged',autoLoad:false,autoSelectFirst:false,autoCurrentFirst:false,
  scopeFilter:{logic:'and',filters:keys.map(field=>({field,operator:'eq',value:{Type:'GetInputParam',ParamName:field}}))},
  queryConfig:{autoQuery:false,cacheType:'none',allPages:true,fields:[...new Set([primaryKey,...fields])]}}
}

function valid(view:DataView){
 return view.dataTable?.modelBinding?.modelName===model&&view.commitMode==='staged'&&
  view.queryConfig.autoQuery===false&&view.queryConfig.allPages===true&&
  (view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')&&
  matchesOriginalRegistrationScope(view,keys.map(field=>[field,field]))
}

function instant(value:string){
 return parseDecisionTime(value,'TENDER_FOLLOWUP_READ_TIME')
}

/** 只归并截至查询时点已经获知的读取证据，并在使用前复核原视图身份。 */
export async function readRegisteredTenderFollowupNotices(host:ContentRevisionReadHost,selection:Omit<Scope,'projectId'>,
 knownAt:string){
 const {runtime,scenarioId,projectId}=host
 const {lotId,roundId,subjectId,stageId}=selection
 const scope={projectId,lotId,roundId,subjectId,stageId}
 host.assertCurrent()
 if(![scenarioId,...Object.values(scope)].every(identity))throw Error(error)
 const cutoff=instant(knownAt)
 const key=buildDataViewKey(model,viewName,scenarioId),view=runtime.resolveView(key)
 if(!view||!valid(view)||view.hasEditingChanges())throw Error('TENDER_FOLLOWUP_VIEW_REQUIRED')
 assertRegistrationViewRefreshable(view,error)
 view.queryContext={...view.queryContext,...scope}
 const assertScope=()=>{
  host.assertCurrent()
  if(host.projectId!==projectId||host.scenarioId!==scenarioId||host.runtime!==runtime||selection.lotId!==lotId||
   selection.roundId!==roundId||selection.subjectId!==subjectId||selection.stageId!==stageId||
   runtime.resolveView(key)!==view||!valid(view)||view.loadingError||view.hasEditingChanges()||
   keys.some(field=>view.queryContext[field]!==scope[field]))throw Error(error)
 }
 const read=await view.requestRefresh({defer:false})
 if(read.refreshStatus!=='read')throw Error(error)
 assertScope()
 if(!view.isCompleteResult())
  throw Error('TENDER_FOLLOWUP_READ_INCOMPLETE')
 const assertRead=view.captureReadResult()
 const assertCurrent=()=>{assertScope();assertRead()}
 const excluded:Array<()=>void>=[]
 const groups=new Map<string,Notice[]>()
 for(const row of view.rows){
  const assertKnown=view.captureReadRow(row,[...keys,'knownAt'])
  assertKnown()
  if(keys.some(field=>row[field]!==scope[field])||!identity(row['knownAt']))throw Error(error)
  if(instant(row['knownAt'])>cutoff){
   excluded.push(assertKnown)
   continue
  }
  const assertRow=view.captureReadRow(row,fields)
  assertRow()
  const {noticeId,documentVersionId,sourceRef,issuerRef,channelId,issuedAt,previousNoticeRef,originalObjectRef,replyDueAt,permittedScopeRef}=row
  const kind=kinds.find(value=>value===row['kind']),change=changes.find(value=>value===row['change'])
  if(!kind||!change||!identity(noticeId)||!identity(documentVersionId)||!identity(sourceRef)||!identity(issuerRef)||
   !identity(channelId)||!identity(issuedAt)||(previousNoticeRef!==null&&!identity(previousNoticeRef))||
   (originalObjectRef!==null&&!identity(originalObjectRef))||(replyDueAt!==null&&!identity(replyDueAt))||
   (permittedScopeRef!==null&&!identity(permittedScopeRef)))throw Error(error)
  const entries=groups.get(noticeId)??[]
  entries.push({...scope,noticeId,documentVersionId,sourceRef,issuerRef,channelId,kind,change,issuedAt,knownAt:row['knownAt'],
   previousNoticeRef,originalObjectRef,replyDueAt,permittedScopeRef,assertCurrent:()=>{assertCurrent();assertRow()}})
  groups.set(noticeId,entries)
 }
 const notices=await Promise.all([...groups.values()].map(entries=>mergeTenderFollowupNoticeReads(scope,entries)))
 return projectTenderFollowupNotices(scope,{knownAt,notices,assertCurrent:()=>{
  assertCurrent()
  for(const check of excluded)check()
 }})
}
