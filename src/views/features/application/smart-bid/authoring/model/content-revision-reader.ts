import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/smart-bid/authoring/model/content-revision-reader
 * 职责：在正文宿主的原运行实例内读取精确候选和当前头修订索引。
 * 边界：只查询原DataView，不复制修订、读取快照载荷或执行保存/采用；不提供并发提交保证。
 * AI用途：正文预演先核项目头及精确索引，再沿snapshotHash读取已验证的完整快照资源。
 */
import {buildDataViewKey,type DataView,type DataViewFilterTree} from '@spark-appworks/spark-data'
import {assertRegistrationViewRefreshable} from '../../authority/original-registration-view'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {identity} from '@/views/features/application/smart-bid/domain/identity-shared'

/** 当前正文宿主提供的运行实例和作用域，不从候选重建认证信息。 */
export type ContentRevisionReadHost=Readonly<{
 /** 在当前页面调用内解析场景和视图的运行实例。 */
 runtime:Pick<PageRuntime,'resolveView'>;
   /** 定位本次装配或读取的场景，区别于页面工具标识。 */
   scenarioId:string;
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:string;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>
/** 空项目首稿必须明确传null；非空头只接受完整精确ID。 */
export type ContentRevisionSelection=Readonly<{
  /** 定位本次预览或采纳的候选修订，独立于当前正式版本。 */
  candidateRevisionId:string;
  /** 用于防止覆盖后来变更的预期当前版本。 */
  expectedHead:string|null
}>
/** 下游继续绑定原视图；这只是修订索引，完整快照及当次采用另核。 */
export type ContentRevisionReadBinding=Readonly<{
 /** 定位候选修订记录的视图地址。 */
 candidateDataViewKey:DataViewKey;
   /** 定位当前生效版本的视图地址。 */
   headDataViewKey:DataViewKey|null;
   /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
   assertCurrent:()=>void
}>

/** 编制读取所需的AND常驻条件；不解释成额外授权或替代正式查询过滤。 */
export function hasContentScopeCondition(view:DataView,field:string,value:unknown):boolean {
 const includes=(node:DataViewFilterTree):boolean=>{
  if('logic' in node)return node.logic==='and'&&node.filters.some(includes)
  if(node.field!==field||node.operator!=='eq')return false
  if(typeof value==='string')return node.value===value
  return isRecord(node.value)&&isRecord(value)&&node.value['Type']===value['Type']&&node.value['ParamName']===value['ParamName']
 }
 return view.scopeFilter!==undefined&&includes(view.scopeFilter)
}
function valid(view:DataView,parameter:string,status:string):boolean {
 return view.dataTable?.modelBinding?.modelName==='ContentRevision'&&view.commitMode==='staged'&&view.filterExpression===undefined
  &&hasContentScopeCondition(view,'projectId',{Type:'GetInputParam',ParamName:'projectId'})
  &&hasContentScopeCondition(view,'id',{Type:'GetInputParam',ParamName:parameter})&&hasContentScopeCondition(view,'status',status)
}
/** 正式查询已报告完整且唯一的匹配结果。 */
export function hasCompleteSingleContentResult(view:DataView):boolean {
 return view.isCompleteResult(1)
}
function available(view:DataView,target:{projectId:string;id:string;status:string}):boolean {
 const {projectId,id,status}=target
 const row=view.rows[0]
 return !view.loadingError&&!view.hasEditingChanges()&&hasCompleteSingleContentResult(view)&&row?.['id']===id&&row['projectId']===projectId
  &&row['status']===status&&identity(row['snapshotHash'])
  &&['id','projectId','status','snapshotHash'].every(field=>view.fieldAccess(row,field).read==='visible')
}

/** 查询前后均核宿主与精确参数；首稿不查询头视图，迟到结果不产生有效绑定。 */
export async function readContentRevisions(host:ContentRevisionReadHost,input:ContentRevisionSelection):Promise<ContentRevisionReadBinding> {
 const {runtime,scenarioId,projectId,assertCurrent:assertHost}=host
 const {candidateRevisionId,expectedHead}=input
 assertHost()
 if(!identity(scenarioId)||!identity(projectId)||!identity(candidateRevisionId)||expectedHead!==null&&!identity(expectedHead))
  throw Error('CONTENT_REVISION_IDENTITY_REQUIRED')
 const projectDataViewKey=buildDataViewKey('ContentProject','selectedProject',scenarioId)
 const project=runtime.resolveView(projectDataViewKey)
 if(!project||project.dataTable?.modelBinding?.modelName!=='ContentProject'||project.queryContext['projectId']!==projectId
  ||project.filterExpression!==undefined
  ||!hasContentScopeCondition(project,'projectId',{Type:'GetInputParam',ParamName:'projectId'}))throw Error('CONTENT_REVISION_PROJECT_REQUIRED')
 const candidateDataViewKey=buildDataViewKey('ContentRevision','selectedCandidate',scenarioId)
 const headDataViewKey=expectedHead===null?null:buildDataViewKey('ContentRevision','selectedHead',scenarioId)
 const candidate=runtime.resolveView(candidateDataViewKey),head=headDataViewKey?runtime.resolveView(headDataViewKey):undefined
 if(!candidate||!valid(candidate,'candidateRevisionId','CANDIDATE')||expectedHead!==null&&(!head||!valid(head,'expectedHead','ADOPTED')))
  throw Error('CONTENT_REVISION_SCOPE_REQUIRED')
 assertRegistrationViewRefreshable(project,'CONTENT_REVISION_STALE')
 assertRegistrationViewRefreshable(candidate,'CONTENT_REVISION_STALE')
 if(head)assertRegistrationViewRefreshable(head,'CONTENT_REVISION_STALE')
 const projectRead=await project.requestRefresh({defer:false})
 assertHost()
 if(runtime.resolveView(projectDataViewKey)!==project||projectRead.refreshStatus==='invalidated')throw Error('CONTENT_REVISION_STALE')
 if(projectRead.refreshStatus!=='read')throw Error('CONTENT_REVISION_HEAD_CHANGED')
 const matchesHead=()=>{
  const row=project.rows[0]
  return !project.loadingError&&!project.hasEditingChanges()&&project.queryContext['projectId']===projectId
   &&project.filterExpression===undefined
   &&hasContentScopeCondition(project,'projectId',{Type:'GetInputParam',ParamName:'projectId'})
   &&hasCompleteSingleContentResult(project)&&row?.['projectId']===projectId&&row['headRevisionId']===expectedHead
   &&['projectId','headRevisionId'].every(field=>project.fieldAccess(row,field).read==='visible')
 }
 if(!matchesHead())throw Error('CONTENT_REVISION_HEAD_CHANGED')
 const assertProjectResult=project.captureReadResult()
 const projectRow=project.rows[0]
 if(!projectRow)throw Error('CONTENT_REVISION_HEAD_CHANGED')
 const assertProjectRow=project.captureReadRow(projectRow,['projectId','headRevisionId'])
 const entries=[{key:candidateDataViewKey,view:candidate,id:candidateRevisionId,parameter:'candidateRevisionId',status:'CANDIDATE'},
  ...(headDataViewKey&&head&&expectedHead!==null?[{key:headDataViewKey,view:head,id:expectedHead,parameter:'expectedHead',status:'ADOPTED'}]:[])]
 for(const item of entries){
  if(item.view.hasEditingChanges())throw Error('CONTENT_REVISION_UNAVAILABLE')
  assertRegistrationViewRefreshable(item.view,'CONTENT_REVISION_STALE')
  item.view.queryContext={...item.view.queryContext,projectId,[item.parameter]:item.id}
 }
 const assertScope=()=>{
  assertHost()
  if(runtime.resolveView(projectDataViewKey)!==project||entries.some(item=>runtime.resolveView(item.key)!==item.view))
   throw Error('CONTENT_REVISION_STALE')
  assertProjectResult();assertProjectRow()
  if(!matchesHead()||entries.some(item=>!valid(item.view,item.parameter,item.status)
   ||item.view.queryContext['projectId']!==projectId||item.view.queryContext[item.parameter]!==item.id))
   throw Error('CONTENT_REVISION_STALE')
 }
 assertScope()
 const assertRows=()=>{if(entries.some(item=>!available(item.view,{projectId,id:item.id,status:item.status})))throw Error('CONTENT_REVISION_UNAVAILABLE')}
 const proofs=await Promise.all(entries.map(async item=>{
  item.view.assertResultReplacementAllowed()
  const read=await item.view.requestRefresh({defer:false})
  assertScope()
  if(read.refreshStatus==='invalidated')throw Error('CONTENT_REVISION_STALE')
  const row=item.view.rows[0]
  if(read.refreshStatus!=='read'||!row||!available(item.view,{projectId,id:item.id,status:item.status}))
   throw Error('CONTENT_REVISION_UNAVAILABLE')
  return {result:item.view.captureReadResult(),row:item.view.captureReadRow(row,['id','projectId','status','snapshotHash'])}
 }))
 const assertCurrent=()=>{
  assertScope();proofs.forEach(proof=>{proof.result();proof.row()});assertRows()
 }
 assertCurrent()
 return Object.freeze({candidateDataViewKey,headDataViewKey,assertCurrent})
}

/** 基准由原候选固定，首候选只有当前项目仍空头时才可保留空基准。 */
export async function readContentRevisionBasis(host:ContentRevisionReadHost,revisions:ContentRevisionReadBinding):Promise<Readonly<{
 dataViewKey:DataViewKey|null;assertCurrent:()=>void
}>>{
 const {runtime,projectId}=host
 const candidate=runtime.resolveView(revisions.candidateDataViewKey),candidateRow=candidate?.rows[0]
 host.assertCurrent();revisions.assertCurrent()
 if(!candidate||candidateRow?.['projectId']!==projectId)throw Error('CONTENT_REVISION_BASIS_REQUIRED')
 const assertCandidateBasis=candidate.captureReadRow(candidateRow,['basisRevisionId'])
 const basisRevisionId=candidateRow['basisRevisionId']
 const assertCandidate=()=>{
  host.assertCurrent();revisions.assertCurrent();assertCandidateBasis()
  if(runtime.resolveView(revisions.candidateDataViewKey)!==candidate)throw Error('CONTENT_REVISION_STALE')
 }
 if(basisRevisionId===null&&revisions.headDataViewKey===null){
  assertCandidate()
  return Object.freeze({dataViewKey:null,assertCurrent:assertCandidate})
 }
 if(!identity(basisRevisionId)||revisions.headDataViewKey===null)throw Error('CONTENT_REVISION_BASIS_REQUIRED')
 return readAdoptedContentRevision({...host,assertCurrent:assertCandidate},{kind:'basis',revisionId:basisRevisionId})
}

/** 按固定引用读取历史已采用索引，不读取或替换项目当前头。 */
export async function readAdoptedContentRevision(host:ContentRevisionReadHost,selection:Readonly<{kind:'basis'|'merge';revisionId:string}>){
 const {runtime,scenarioId,projectId}=host,{kind,revisionId}=selection
 host.assertCurrent()
 if(![scenarioId,projectId,revisionId].every(identity))throw Error('CONTENT_REVISION_IDENTITY_REQUIRED')
 const viewName=kind==='basis'?'selectedBasis':'selectedAdoptionRevision'
 const parameter=kind==='basis'?'basisRevisionId':'mergeRevisionId'
 const dataViewKey=buildDataViewKey('ContentRevision',viewName,scenarioId),view=runtime.resolveView(dataViewKey)
 if(!view||!valid(view,parameter,'ADOPTED'))throw Error('CONTENT_REVISION_SCOPE_REQUIRED')
 if(view.hasEditingChanges())throw Error('CONTENT_REVISION_UNAVAILABLE')
 assertRegistrationViewRefreshable(view,'CONTENT_REVISION_STALE')
 view.queryContext={...view.queryContext,projectId,[parameter]:revisionId}
 const assertScope=()=>{
  host.assertCurrent()
  if(runtime.resolveView(dataViewKey)!==view||!valid(view,parameter,'ADOPTED')||
   view.queryContext['projectId']!==projectId||view.queryContext[parameter]!==revisionId)throw Error('CONTENT_REVISION_STALE')
 }
 assertScope()
 view.assertResultReplacementAllowed()
 const read=await view.requestRefresh({defer:false})
 assertScope()
 if(read.refreshStatus==='invalidated')throw Error('CONTENT_REVISION_STALE')
 const target={projectId,id:revisionId,status:'ADOPTED'},row=view.rows[0]
 if(read.refreshStatus!=='read'||!row||!available(view,target))throw Error('CONTENT_REVISION_UNAVAILABLE')
 const assertResult=view.captureReadResult(),assertRow=view.captureReadRow(row,['id','projectId','status','snapshotHash'])
 return Object.freeze({dataViewKey,assertCurrent:()=>{
  assertScope();assertResult();assertRow()
  if(!available(view,target))throw Error('CONTENT_REVISION_UNAVAILABLE')
 }})
}
