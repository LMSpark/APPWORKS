/**
 * @module app:views/features/application/smart-bid/authority/resource-version-reader
 * 职责：页05读取固定编号的企业资料原版及出处。
 * 边界：历史目录与原版内容独立查询，按原行和版本核对出处及可读范围。
 * AI用途：由历史原行定位资料版本，核实版本身份，区分附件不可读和附件为空。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {buildDataViewKey,type DataRow,type DataView,type ViewMetadata} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {capturePageSelection,assertRegistrationViewRefreshable,matchesOriginalRegistrationScope,originalRegistrationView,readOriginalRegistrationView} from './original-registration-view'

const fields=['id','typeVersion','validFrom','validTo','sourceTerms','rights']
const model='ResourceVersion',viewName='originalVersion'
const error='BID_RESOURCE_VERSION_SCOPE'
const historyFields=['resourceId','id','version','typeVersion','createdAt']

/** 资料和版本均为明确原请求参数，由正式查询执行企业资料可读范围。 */
export function resourceVersionReadView(primaryKey:string){
 return originalRegistrationView(primaryKey,['resourceId','version'],[...fields,'files'])
}

/** 本资料的历史只查询元信息；原文及出处通过明确版本读取。 */
export function resourceVersionHistoryView(primaryKey:string):ViewMetadata{
 if(!identity(primaryKey))throw Error(error)
 return {commitMode:'staged',autoLoad:false,autoSelectFirst:false,autoCurrentFirst:false,
  scopeFilter:{field:'resourceId',operator:'eq',value:{Type:'GetInputParam',ParamName:'resourceId'}},
  queryConfig:{autoQuery:false,cacheType:'none',pagination:'paged',allPages:true,fields:[...new Set([primaryKey,...historyFields])]}}
}

function isHistoryView(view:DataView){
 return view.dataTable?.modelBinding?.modelName===model&&view.commitMode==='staged'&&view.queryConfig.autoQuery===false&&
  view.queryConfig.allPages===true&&(view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')&&
  matchesOriginalRegistrationScope(view,[['resourceId','resourceId']])
}

async function readHistory(host:Parameters<typeof readOriginalRegistrationView>[0],resourceId:string,loaded = false){
 const {runtime,scenarioId}=host
 const dataViewKey=buildDataViewKey(model,'versionHistory',scenarioId),view=runtime.resolveView(dataViewKey)
 if(!view||!isHistoryView(view)||view.hasEditingChanges())throw Error(error)
 assertRegistrationViewRefreshable(view,error)
 if(!loaded)view.queryContext={...view.queryContext,resourceId}
 const assertScope=()=>{
  host.assertCurrent()
  if(runtime.resolveView(dataViewKey)!==view||!isHistoryView(view)||view.loadingError||view.hasEditingChanges()||
   view.queryContext['resourceId']!==resourceId)throw Error(error)
 }
 if(!loaded){
  const refreshed=await view.requestRefresh({defer:false})
  if(refreshed.refreshStatus!=='read')throw Error(error)
 }
 assertScope()
 if(!view.isCompleteResult())throw Error('BID_RESOURCE_HISTORY_INCOMPLETE')
 const assertResult=view.captureReadResult(),knownVersions=new Set<string>(),knownIds=new Set<string>()
 const entries=new Map<string|number,Readonly<{row:DataRow;version:string;id:string;typeVersion:string}>>()
 const proofs=view.rows.map(row=>{
  const proof=view.captureReadRow(row,[...new Set([view.primaryKey,...historyFields])])
  const {id,version,typeVersion,createdAt}=row
  const rowKey=view.getPkKey(row)
  if(row['resourceId']!==resourceId||!identity(id)||!identity(version)||!identity(typeVersion)||!identity(createdAt)||
   !(identity(rowKey)||(typeof rowKey==='number'&&Number.isSafeInteger(rowKey)))||knownVersions.has(version)||knownIds.has(id)||entries.has(rowKey))throw Error(error)
  knownVersions.add(version)
  knownIds.add(id)
  entries.set(rowKey,Object.freeze({row,version,id,typeVersion}))
  return proof
 })
 const assertCurrent=()=>{assertScope();assertResult();for(const proof of proofs)proof()}
 assertCurrent()
 return Object.freeze({dataViewKey,count:proofs.length,assertCurrent,async readVersion(rowKey:string|number,selection:unknown){
  assertCurrent()
  const entry=entries.get(rowKey)
  if(!entry||selection!==entry.row)throw Error(error)
  const result=await readVersion({...host,assertCurrent},{resourceId,version:entry.version})
  assertCurrent()
  if(result.state==='READ'&&(result.versionId!==entry.id||result.typeVersion!==entry.typeVersion))throw Error(error)
  return result
 }})
}

async function readVersion(host:Parameters<typeof readOriginalRegistrationView>[0],selection:Readonly<{resourceId:string;version:string}>){
 const read=await readOriginalRegistrationView(host,{model,viewName},selection)
 const {row}=read
 if(!row)return Object.freeze({state:'UNAVAILABLE' as const,assertCurrent:read.assertCurrent})
 const assertRow=read.captureFields(fields)
 assertRow()
 const {id:versionId,typeVersion,validFrom,validTo,sourceTerms,rights}=row
 if(!identity(versionId)||!identity(typeVersion)||(validFrom!==null&&!identity(validFrom))||
  (validTo!==null&&!identity(validTo))||(rights!=='EXTERNAL'&&rights!=='INTERNAL'))throw Error(error)
 let attachmentCount:number|undefined
 let assertAttachments:(()=>void)|undefined
 if(Array.isArray(row['files'])){
  try{
   const proof=read.captureFields(['files'])
   proof()
   attachmentCount=row['files'].length
   assertAttachments=proof
  }catch{
   assertRow()
  }
 }
 return Object.freeze({state:'READ' as const,...selection,versionId,typeVersion,validFrom,validTo,rights,
  sourceTerms:structuredClone(sourceTerms),attachmentCount,assertCurrent:()=>{assertRow();assertAttachments?.()}})
}

/** 受限于宿主提供的原资料身份，页面只提供待核版本。 */
export function createBidResourceVersionHost<Runtime extends Pick<PageRuntime,'resolveView'|'generation'|'isLoaded'|'destroyed'>>(
 runtime:Runtime,host:Omit<Parameters<typeof readOriginalRegistrationView>[0],'runtime'>&Readonly<{resourceId:string}>){
 const {resourceId,scenarioId}=host
 const assertOwner=()=>{
  host.assertCurrent()
  if(host.resourceId!==resourceId||host.scenarioId!==scenarioId)throw Error('BID_RESOURCE_VERSION_STALE')
 }
 return {runtime,assertCurrent:assertOwner,async invoke(name:string,input:unknown,signal:AbortSignal){
  if(!isRecord(input)||!identity(resourceId)||!identity(host.scenarioId))throw Error(error)
  const current=capturePageRuntimeCall(runtime,signal),sameInput=capturePageSelection(input)
  const assertCurrent=()=>{
   assertOwner()
   if(!current()||!sameInput())throw Error('BID_RESOURCE_VERSION_STALE')
  }
  assertCurrent()
  if(name==='bid.resources.readHistory'&&Object.keys(input).length===0)return readHistory({...host,runtime,assertCurrent},resourceId)
  if(name==='bid.resources.readHistory'&&Object.keys(input).length===1&&input['useLoadedResult']===true)
   return readHistory({...host,runtime,assertCurrent},resourceId,true)
  if(name!=='bid.resources.readVersion'||Object.keys(input).length!==1||!identity(input['version']))throw Error(error)
  return readVersion({...host,runtime,assertCurrent},{resourceId,version:input['version']})
 }}
}
