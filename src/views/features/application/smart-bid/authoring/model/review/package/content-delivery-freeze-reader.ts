/**
 * @module app:views/features/application/smart-bid/authoring/model/review/package/content-delivery-freeze-reader
 * 职责：通过指定 DataView 查询原冻结，不读取当前选件指针。
 * 边界：查空或原键冲突时不能用新选件重建原冻结。
 * AI用途：按原冻结请求查询，区分确认冻结和结果未定。
 */
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {readOriginalDeliveryFreeze} from '@/views/features/application/smart-bid/domain/content/review/delivery-freeze-recovery'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {isRecord} from '@spark-appworks/spark-utils'
import {assertRegistrationViewRefreshable,matchesOriginalRegistrationScope} from '../../../../authority/original-registration-view'
import type {ContentRevisionReadHost} from '../../content-revision-reader'

/** 限定独立回读所用的原冻结请求身份。 */
type Request=Parameters<typeof readOriginalDeliveryFreeze>[0]
type Frozen=Extract<Awaited<ReturnType<typeof readOriginalDeliveryFreeze>>,{status:'FROZEN'}>
const scopeFields=['projectId','requestKey','requestDigest']
const fields=[...scopeFields,'groupScope','status','terminalRef','frozenResult']
const groupFields=['enterpriseId','projectId','lotId','roundId','stageId','obligationGroupId']
const memberFields=['manifestId','manifestVersion','position','fileVersionId','fileHash']
const resultFields=['requestKey','requestDigest','selectionId','selectionVersion','memberSetHash','selectionHash']
const referenceFields=['targetBasisRefs','compatibilityRefs','checkedStateRefs']
function isGroupScope(value:unknown):value is Request['groupScope']{
 return isRecord(value)&&groupFields.every(field=>identity(value[field]))
}
function isFrozenRecord(value:unknown):value is Frozen['record']{
 if(!isRecord(value))return false
 const {groupScope,expectedSelectionVersion,members}=value
 return isGroupScope(groupScope)&&resultFields.every(field=>identity(value[field]))&&
  (expectedSelectionVersion===null||identity(expectedSelectionVersion))&&
  referenceFields.every(field=>{const refs=value[field];return Array.isArray(refs)&&refs.every(identity)})&&
  Array.isArray(members)&&members.every(member=>isRecord(member)&&memberFields.every(field=>identity(member[field])))
}
function valid(view:DataView){
 return view.dataTable?.modelBinding?.modelName==='DeliveryManifest'&&view.commitMode==='staged'&&
  view.queryConfig.autoQuery===false&&view.queryConfig.pagination==='none'&&
  (view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')&&
  matchesOriginalRegistrationScope(view,scopeFields.map(field=>[field,field]))
}

/** 查询固定请求；只有完整且身份一致的回读可以交给恢复核验。 */
export function readRegisteredDeliveryFreeze(host:ContentRevisionReadHost,request:Request){
 const {runtime,scenarioId,projectId}=host
 host.assertCurrent()
 if(!identity(scenarioId)||projectId!==request.groupScope.projectId)throw Error('DELIVERY_FREEZE_REQUEST_SCOPE')
 return readOriginalDeliveryFreeze(request,{assertCurrent:()=>host.assertCurrent(),lookup:async selection=>{
  const key=buildDataViewKey('DeliveryManifest','originalFreeze',scenarioId),view=runtime.resolveView(key)
  if(!view||!valid(view)||view.hasEditingChanges())throw Error('DELIVERY_FREEZE_VIEW_REQUIRED')
  const context={projectId,requestKey:selection.requestKey,requestDigest:selection.requestDigest}
  assertRegistrationViewRefreshable(view,'DELIVERY_FREEZE_STALE')
  view.queryContext={...view.queryContext,...context}
  const assertScope=()=>{
   host.assertCurrent()
   if(host.projectId!==projectId||host.scenarioId!==scenarioId||host.runtime!==runtime||
    runtime.resolveView(key)!==view||!valid(view)||view.loadingError||view.hasEditingChanges()||
    Object.entries(context).some(([field,value])=>view.queryContext[field]!==value))throw Error('DELIVERY_FREEZE_STALE')
  }
  const read=await view.requestRefresh({defer:false})
  if(read.refreshStatus!=='read')throw Error('DELIVERY_FREEZE_STALE')
  assertScope()
  if(!view.isCompleteResult()||view.rows.length>1)
   throw Error('DELIVERY_FREEZE_READ_INCOMPLETE')
  const assertResult=view.captureReadResult(),row=view.rows[0]
  if(!row)return {status:'UNKNOWN',request:selection,assertCurrent:()=>{assertScope();assertResult()}}
  const {groupScope,status,terminalRef,frozenResult}=row
  if(Object.entries(context).some(([field,value])=>row[field]!==value)||!isGroupScope(groupScope))
   throw Error('DELIVERY_FREEZE_REQUEST_SCOPE')
  const original={...context,groupScope}
  const required=fields.filter(field=>field!=='terminalRef'&&field!=='frozenResult'||
   field==='terminalRef'&&status==='NOT_EFFECTIVE'||field==='frozenResult'&&status==='FROZEN')
  const assertRow=view.captureReadRow(row,required)
  const assertCurrent=()=>{assertScope();assertResult();assertRow()}
  assertCurrent()
  if(status==='UNKNOWN')return {status,request:original,assertCurrent}
  if(status==='NOT_EFFECTIVE'&&identity(terminalRef))return {status,request:original,terminalRef,assertCurrent}
  if(status==='FROZEN'&&isFrozenRecord(frozenResult))return {status,request:original,record:frozenResult,assertCurrent}
  throw Error('DELIVERY_FREEZE_READ_EVIDENCE')
 }})
}
