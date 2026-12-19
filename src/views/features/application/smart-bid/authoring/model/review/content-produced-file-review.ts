/**
 * @module app:views/features/application/smart-bid/authoring/model/review/content-produced-file-review
 * 职责：为动作45重新打开动作41登记的电子实件并复算文件摘要。
 * 边界：文件和登记读取方核原授权；不登记、签署、保存或代纸件验收。
 * AI用途：重开制作文件并核对版本及内容摘要，排除已被替换的附件。
 */
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {captureOutputBytes} from '@/views/features/application/smart-bid/domain/content/review/production/verified-output-bytes'
import {buildDataViewKey,type DataView} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable,matchesOriginalRegistrationScope,matchesRegistrationBindings} from '../../../authority/original-registration-view'
import {hasCompleteSingleContentResult,type ContentRevisionReadHost} from '../content-revision-reader'
import type {recoverProductionRequest} from '@/views/features/application/smart-bid/domain/content/review/production/production-recovery'

/** 项目内按制作请求和实件键定位原登记。 */
type FileSelection=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 精确定位本轮生成的产出文件。 */
    producedFileId:string;
    /** 追溯该文件对应的原始制作请求。 */
    productionRequestRef:string
  }>
/** 原登记给出的制作文件身份和资源版本，用于授权重开。 */
type RegisteredFile=FileSelection&Readonly<{
 /** 定位本次明确采用的修订，不能按最近更新时间替换。 */
 revisionId:string;
   /** 标识要检查或交付的文档，版本另行核对。 */
   documentId:string;
   /** 核对目标文件内容是否发生变化的摘要。 */
   fileHash:string
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void;
   /** 以原目标身份重新打开检查材料。 */
   reopen:()=>Promise<ArrayBuffer>
}>
/** 在已限定项目内指定制作文件和原请求。 */
type FileTarget=Omit<FileSelection,'projectId'>
/** 按登记资源版本取得获准读取的原件，供复算摘要。 */
type OpenAuthorized=(input:FileSelection&Readonly<{resourceVersionId:string}>)=>Promise<Readonly<{
 projectId:string;resourceVersionId:string;bytes:ArrayBuffer;assertCurrent:()=>void
}>>

/** 沿原制作请求及文件身份重开，读实件字节产生可交审核的版本摘要。 */
export async function readProducedFileReviewVersion(selection:FileSelection,readOriginal:(input:FileSelection)=>Promise<RegisteredFile>){
 const {projectId,producedFileId,productionRequestRef}=selection
 if(![projectId,producedFileId,productionRequestRef].every(identity))throw Error('CONTENT_PRODUCED_FILE_SCOPE')
 const record=await readOriginal(Object.freeze({projectId,producedFileId,productionRequestRef}))
 record.assertCurrent()
 const {revisionId,documentId,fileHash}=record
 if(record.projectId!==projectId||record.producedFileId!==producedFileId||record.productionRequestRef!==productionRequestRef||
  !identity(revisionId)||!identity(documentId)||!/^[a-f0-9]{64}$/u.test(fileHash))throw Error('CONTENT_PRODUCED_FILE_SCOPE')
 const bytes=await record.reopen()
 record.assertCurrent()
 if(bytes.byteLength===0)throw Error('CONTENT_PRODUCED_FILE_EMPTY')
 const assertResource=()=>{
  record.assertCurrent()
  if(selection.projectId!==projectId||selection.producedFileId!==producedFileId||selection.productionRequestRef!==productionRequestRef||
   record.projectId!==projectId||record.producedFileId!==producedFileId||record.productionRequestRef!==productionRequestRef||
   record.revisionId!==revisionId||record.documentId!==documentId||record.fileHash!==fileHash)throw Error('CONTENT_PRODUCED_FILE_SCOPE')
 }
 const assertCurrent=await captureOutputBytes({bytes},fileHash,{assertResource,error:'CONTENT_PRODUCED_FILE_HASH_MISMATCH'})
 return Object.freeze({projectId,producedFileId,productionRequestRef,revisionId,documentId,versionHash:fileHash,assertCurrent})
}

const fields=['id','projectId','productionRequestRef','revisionId','documentId','fileHash','resourceVersionId','usage']
const scopeFields=[['projectId','projectId'],['id','producedFileId'],['productionRequestRef','productionRequestRef']] as const
function valid(view:DataView,name:string):boolean{
 if(view.viewId!==name||view.dataTable?.modelBinding?.modelName!=='ProducedFile'||view.commitMode!=='staged'||
  view.queryConfig.autoQuery!==false||(view.queryConfig.cacheType??'none')!=='none')return false
 if(name==='selectedReviewFiles')return view.queryConfig.allPages===true&&view.queryConfig.pagination==='paged'&&
  matchesRegistrationBindings(view,[['projectId','projectId']])
 return matchesOriginalRegistrationScope(view,name==='selectedReviewFile'?scopeFields:scopeFields.slice(0,2))
}

/** 必须取得本次查询结果，禁止借用另一次刷新留下的登记。 */
async function refreshRegistration(view:DataView){
 const result=await view.requestRefresh({defer:false})
 if(result.refreshStatus!=='read'||view.loadingError)throw Error('CONTENT_PRODUCED_FILE_STALE')
}
/** 读取原 ProducedFile 记录及资源版本后，由原附件读取能力重开电子实件。 */
export async function readRegisteredProducedFileReviewVersion(host:ContentRevisionReadHost,
 input:Readonly<{producedFileId:string;productionRequestRef?:string}>,openAuthorized:OpenAuthorized){
 const {runtime,scenarioId,projectId}=host,{producedFileId,productionRequestRef}=input
 const requireRequest=productionRequestRef!==undefined
 host.assertCurrent()
 if(![scenarioId,projectId,producedFileId,...(requireRequest?[productionRequestRef]:[])].every(identity))
  throw Error('CONTENT_PRODUCED_FILE_SCOPE')
 const viewName=requireRequest?'selectedReviewFile':'selectedObservedReviewFile'
 const dataViewKey=buildDataViewKey('ProducedFile',viewName,scenarioId),view=runtime.resolveView(dataViewKey)
 if(!view||!valid(view,viewName)||view.hasEditingChanges())throw Error('CONTENT_PRODUCED_FILE_VIEW_REQUIRED')
 assertRegistrationViewRefreshable(view,'CONTENT_PRODUCED_FILE_STALE')
 const context={projectId,producedFileId,...(requireRequest?{productionRequestRef}:{})}
 view.queryContext={...view.queryContext,...context}
 const assertScope=()=>{
  host.assertCurrent()
  if(runtime.resolveView(dataViewKey)!==view||!valid(view,viewName)||view.loadingError||view.hasEditingChanges()||
   Object.entries(context).some(([field,value])=>view.queryContext[field]!==value))throw Error('CONTENT_PRODUCED_FILE_STALE')
 }
 await refreshRegistration(view);assertScope()
 const row=view.rows[0]
 if(!row||!hasCompleteSingleContentResult(view))throw Error('CONTENT_PRODUCED_FILE_NOT_UNIQUE')
 const requestRef=row['productionRequestRef']
 if(!identity(requestRef)||(requireRequest&&requestRef!==productionRequestRef))throw Error('CONTENT_PRODUCED_FILE_SCOPE')
 const selection={projectId,producedFileId,productionRequestRef:requestRef}
 const record=bindRegisteredFile({view,row,selection,assertScope,assertResult:view.captureReadResult(),openAuthorized})
 return readProducedFileReviewVersion(selection,()=>Promise.resolve(record))
}

/** 核回执与实际登记实件是否同一制作、同册和同一文件字节。 */
export async function readCompletedProductionFiles(
 host:ContentRevisionReadHost,
 completed:Extract<Awaited<ReturnType<typeof recoverProductionRequest>>,{state:'COMPLETED'|'PARTIAL'}>,
 openAuthorized:OpenAuthorized,
){
 const {request,files}=completed
 const assertScope=()=>{host.assertCurrent();completed.assertCurrent()}
 assertScope()
 if(request.projectId!==host.projectId)throw Error('CONTENT_PRODUCED_FILE_RECEIPT_SCOPE')
 const scopedHost={...host,assertCurrent:assertScope}
 const first=files[0]
 if(!first)throw Error('CONTENT_PRODUCED_FILE_RECEIPT_SCOPE')
 const versions=files.length===1?[await readRegisteredProducedFileReviewVersion(scopedHost,first,openAuthorized)]:
  await readRegisteredProducedFileReviewVersions(scopedHost,files,openAuthorized)
 const verified=versions.map((file,index)=>{
  const expected=files[index]
  if(file.producedFileId!==expected?.producedFileId||file.revisionId!==request.revisionId||
   file.documentId!==request.documentId||file.versionHash!==expected.fileHash)
   throw Error('CONTENT_PRODUCED_FILE_RECEIPT_SCOPE')
  file.assertCurrent()
  return Object.freeze({...file,completedScopeRefs:expected.completedScopeRefs})
 })
 return Object.freeze({files:Object.freeze(verified),assertCurrent:()=>{
  assertScope()
  for(const file of verified)file.assertCurrent()
 }})
}

function bindRegisteredFile(input:Readonly<{view:DataView;row:DataView['rows'][number];selection:FileSelection;
 assertScope:()=>void;assertResult:()=>void;openAuthorized:OpenAuthorized}>):RegisteredFile{
  const {view,row,selection,assertScope,assertResult,openAuthorized}=input
  const {projectId,producedFileId,productionRequestRef}=selection
  if(row['id']!==producedFileId||row['projectId']!==projectId||row['productionRequestRef']!==productionRequestRef)
   throw Error('CONTENT_PRODUCED_FILE_SCOPE')
  const {revisionId,documentId,fileHash,resourceVersionId}=row
  if(!identity(revisionId)||!identity(documentId)||!identity(fileHash)||!identity(resourceVersionId))throw Error('CONTENT_PRODUCED_FILE_SCOPE')
  const assertRow=view.captureReadRow(row,fields)
  assertRow()
  if(row['usage']!==null&&!identity(row['usage']))throw Error('CONTENT_PRODUCED_FILE_SCOPE')
  if(row['usage']==='READ_ONLY')throw Error('CONTENT_PRODUCED_FILE_READ_ONLY')
  let assertResource:(()=>void)|undefined
  const assertCurrent=()=>{assertScope();assertResult();assertRow();assertResource?.()}
  return Object.freeze({...selection,revisionId,documentId,fileHash,assertCurrent,reopen:async()=>{
   assertCurrent()
   const resource=await openAuthorized(Object.freeze({...selection,resourceVersionId}))
   assertCurrent()
   if(resource.projectId!==projectId||resource.resourceVersionId!==resourceVersionId)throw Error('CONTENT_PRODUCED_FILE_RESOURCE_MISMATCH')
   resource.assertCurrent()
   const {bytes}=resource
   assertResource=()=>{
    resource.assertCurrent()
    if(resource.projectId!==projectId||resource.resourceVersionId!==resourceVersionId||resource.bytes!==bytes)
     throw Error('CONTENT_PRODUCED_FILE_RESOURCE_MISMATCH')
   }
   return bytes
  }})
}

/** 同一正式查询代次读取多份实件，供一次审核组合。 */
export async function readRegisteredProducedFileReviewVersions(host:ContentRevisionReadHost,inputs:readonly FileTarget[],
 openAuthorized:OpenAuthorized){
 const {runtime,scenarioId,projectId}=host
 host.assertCurrent()
 const targets=inputs.map(({producedFileId,productionRequestRef})=>Object.freeze({projectId,producedFileId,productionRequestRef}))
 const byId=new Map(targets.map(target=>[target.producedFileId,target]))
 if(![scenarioId,projectId].every(identity)||byId.size!==targets.length||
  targets.some(target=>![target.producedFileId,target.productionRequestRef].every(identity)))
  throw Error('CONTENT_PRODUCED_FILE_SCOPE')
 if(!targets.length)return Object.freeze([])
 const key=buildDataViewKey('ProducedFile','selectedReviewFiles',scenarioId),view=runtime.resolveView(key)
 const validBatch=()=>view&&valid(view,'selectedReviewFiles')
 if(!view||!validBatch()||view.hasEditingChanges())throw Error('CONTENT_PRODUCED_FILE_VIEW_REQUIRED')
 assertRegistrationViewRefreshable(view,'CONTENT_PRODUCED_FILE_STALE')
 view.queryContext={...view.queryContext,projectId}
 view.filterExpression={logic:'or',filters:targets.map(({producedFileId,productionRequestRef})=>({logic:'and',filters:[
  {field:'id',operator:'eq',value:producedFileId},{field:'productionRequestRef',operator:'eq',value:productionRequestRef},
 ]}))}
 const signature=JSON.stringify(view.filterExpression)
 const assertScope=()=>{
  host.assertCurrent()
  if(runtime.resolveView(key)!==view||!validBatch()||view.hasEditingChanges()||view.queryContext['projectId']!==projectId||
   JSON.stringify(view.filterExpression)!==signature)throw Error('CONTENT_PRODUCED_FILE_STALE')
 }
 await refreshRegistration(view);assertScope()
 if(!view.isCompleteResult(targets.length))
  throw Error('CONTENT_PRODUCED_FILE_NOT_UNIQUE')
 const assertResult=view.captureReadResult()
 const records=new Map<string,RegisteredFile>()
 for(const row of view.rows){
  const id=row['id'],target=identity(id)?byId.get(id):undefined
  if(!target||records.has(target.producedFileId))throw Error('CONTENT_PRODUCED_FILE_SCOPE')
  records.set(target.producedFileId,bindRegisteredFile({view,row,selection:target,assertScope,
   assertResult,openAuthorized}))
 }
 const versions=[]
 for(const target of targets){
  const record=records.get(target.producedFileId)
  if(!record)throw Error('CONTENT_PRODUCED_FILE_SCOPE')
  versions.push(await readProducedFileReviewVersion(target,()=>Promise.resolve(record)))
 }
 for(const version of versions)version.assertCurrent()
 return Object.freeze(versions)
}
