import type { DataViewKey } from '@spark-appworks/spark-data'
/**
 * @module app:views/features/application/smart-bid/authoring/model/content-authoring-host
 * 职责：以当前认证作者及明确项目装配正文编制的原生运行实例。
 * 边界：仅编排原 PageRuntime/DataView；不复制草稿、不提交CRUD、不替代服务端授权或权威保存。
 * AI用途：导航宿主已核实页面身份后，打开正文工作区并将原实例交正文组件。
 */
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {buildDataViewKey, RequestState, type DataView, type DataViewFilterTree} from '@spark-appworks/spark-data'
import type {PageRuntime,PageTool} from '@spark-appworks/spark-project-model'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {snapshotReferenceIdentity} from '../../domain/content/references/snapshot-reference-values'
import {matchesRegistrationBindings} from '../../authority/original-registration-view'
import {readPublishedEnterpriseOwner} from '../../authority/published-enterprise-owner'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {hasCompleteSingleContentResult,readContentRevisions,type ContentRevisionSelection,type ContentRevisionReadBinding} from './content-revision-reader'
import {readContentNodeVersion,type ContentNodeVersionSelection,type ContentNodeVersionBinding} from './content-node-version-reader'
import {readContentSnapshotIndex,type ContentSnapshotSelection,type ContentSnapshotIndexBinding} from './hashes/content-snapshot-reader'
import {readContentSnapshotNodes,type ContentSnapshotNodesBinding} from './content-snapshot-nodes'
import {readCandidateContent,type ContentCandidateBinding} from './content-candidate-reader'
import {readContentFactVersion,type ContentFactVersionSelection,type ContentFactVersionBinding} from './content-fact-version-reader'
import {readContentBaselineFact,type ContentBaselineFactSelection,type ContentBaselineFactBinding} from './content-baseline-reader'
import {readContentAdoption,type ContentAdoptionSelection} from './adoption/content-adoption-reader'

/** 导航宿主核实的应用、页面和数据空间，以及本次明确选中的业务目标。作者不由调用参数提供。 */
export type ContentAuthoringTarget = Readonly<{
 /** 定位本次操作所属应用的正式标识。 */
 applicationId:string;
   /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
   pageId:string;
   /** 定位本次装配或读取的场景，区别于页面工具标识。 */
   scenarioId:string;
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:string;
     /** 定位本次编辑所用草稿，独立于已发布修订。 */
     draftId:string
}>
/** 直接交给正文组件的原实例绑定；pending只表示尚未写回字段的交互，不保存业务数据。 */
export type ContentAuthoringBinding = Readonly<{
 /** 在当前页面调用内解析场景和视图的运行实例。 */
 runtime:PageRuntime;
   /** 在本次页面调用内定位已声明视图的绑定地址。 */
   dataViewKey:DataViewKey;
   /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
   projectId:string;
     /** 定位本次编辑所用草稿，独立于已发布修订。 */
     draftId:string;
     /** 执行本次业务动作的登录人标识。 */
     actorUserId:string
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void;
   /** 登记当前未决操作，供切换与离开检查。 */
   setPending:(value:boolean)=>void
 /** 查询原候选/头修订索引；完整快照与采用另核。 */
 readRevisions:(selection:ContentRevisionSelection)=>Promise<ContentRevisionReadBinding>
 /** 原节点版本读取；完整快照成员关系仍由快照装配核对。 */
 readNodeVersion:(selection:ContentNodeVersionSelection)=>Promise<ContentNodeVersionBinding>
 /** 读取并核同版清单摘要；业务闭包及修订匹配仍另核。 */
 readSnapshotIndex:(selection:ContentSnapshotSelection)=>Promise<ContentSnapshotIndexBinding>
 /** 沿完整成员视图装配本次已核清单节点；其它分组和采用另核。 */
 readSnapshotNodes:(snapshot:ContentSnapshotIndexBinding)=>Promise<ContentSnapshotNodesBinding>
 /** 候选索引、同版依据、清单摘要和完整节点串联；完整业务闭包及采用另核。 */
 readCandidateContent:(selection:ContentRevisionSelection)=>Promise<ContentCandidateBinding>
 /** 只读原事实键版本；基线归属和本次使用准用仍须原责任域核验。 */
 readFactVersion:(selection:ContentFactVersionSelection)=>Promise<ContentFactVersionBinding>
 /** 按基线及事实身份读取已锁定内容。 */
 readBaselineFact:(selection:ContentBaselineFactSelection)=>Promise<ContentBaselineFactBinding>
 /** 只读原请求关联的采用行；实际原办理结果另核。 */
 readOriginalAdoption:(selection:ContentAdoptionSelection)=>ReturnType<typeof readContentAdoption>
}>

/** 本人草稿精确读全零行时只保留原办理的查询范围，不产生编辑器或草稿权限。 */
export type ContentReceiptScope=Pick<ContentAuthoringBinding,'runtime'|'projectId'|'draftId'|'actorUserId'|'assertCurrent'>
 & Pick<ContentAuthoringTarget,'scenarioId'>

function isCompleteEmptyDraft(view:DataView,draftId:string):boolean{
 const filter=view.filterExpression
 return !!filter&&'field' in filter&&filter.field===view.primaryKey&&filter.operator==='eq'&&filter.value===draftId
  &&(view.queryConfig.cacheType===undefined||view.queryConfig.cacheType==='none')
  &&matchesRegistrationBindings(view,[['projectId','projectId'],['userId','currentUserId']])
  &&view.isCompleteResult(0)
}

function hasRequiredEquality(filter:DataViewFilterTree,field:string,matches:(value:unknown)=>boolean):boolean {
 if('logic' in filter)return filter.logic==='and'&&filter.filters.some(child=>hasRequiredEquality(child,field,matches))
 return filter.field===field&&filter.operator==='eq'&&matches(filter.value)
}
/** 换草稿时改写原主键等值，保留其余页面筛选；不得把上一草稿键 AND 进本次查询。 */
function bindCurrentDraftKey(existing:DataViewFilterTree|undefined,field:string,draftId:string):DataViewFilterTree {
 const originalKey:DataViewFilterTree={field,operator:'eq',value:draftId}
 if(!existing)return originalKey
 const replaced=replacePrimaryKeyEquality(existing,field,draftId)
 return hasRequiredEquality(replaced,field,value=>value===draftId)?replaced:{logic:'and',filters:[replaced,originalKey]}
}
function replacePrimaryKeyEquality(filter:DataViewFilterTree,field:string,draftId:string):DataViewFilterTree {
 if('logic' in filter)return {logic:filter.logic,filters:filter.filters.map(child=>replacePrimaryKeyEquality(child,field,draftId))}
 return filter.field===field&&filter.operator==='eq'?{field,operator:'eq',value:draftId}:filter
}
function scoped(view:DataView, field:string, parameter:string):boolean {
 const filter=view.scopeFilter
 return filter!==undefined&&hasRequiredEquality(filter,field,value=>isRecord(value)
  &&value['Type']==='GetInputParam'&&value['ParamName']===parameter)
}
function validScope(project:DataView,draft:DataView):boolean {
 return project.dataTable?.modelBinding?.modelName==='ContentProject'&&project.filterExpression===undefined
  && draft.dataTable?.modelBinding?.modelName==='WorkingDraft' && draft.commitMode==='staged'
  && scoped(project,'projectId','projectId') && scoped(draft,'projectId','projectId') && scoped(draft,'userId','currentUserId')
}
function readableProject(view:DataView,projectId:string):boolean {
 const row=view.rows[0]
 return view.filterExpression===undefined&&hasCompleteSingleContentResult(view)&&row?.['projectId']===projectId
  &&view.fieldAccess(row,'projectId').read==='visible'
}
/** 原视图正在准备、查询、延期刷新或变更时，不能改写本次编制目标。 */
function authoringViewRefreshBlocked(view:DataView):boolean{
 return !view.destroyed&&(view.refreshPending||view.mutating
  ||view.requestState===RequestState.Preparing||view.requestState===RequestState.Loading)
}
/** 等待原视图离开在途读取，再允许后一次打开改写草稿键。视图销毁即中止。 */
function waitForAuthoringViewRefreshable(view:DataView):Promise<void>{
 if(!authoringViewRefreshBlocked(view))return Promise.resolve()
 return new Promise((resolve,reject)=>{
  const check=()=>{
   if(view.destroyed){
    cleanup()
    reject(Error('CONTENT_AUTHORING_STALE: 正文编制的会话或目标已失效'))
    return
   }
   if(!authoringViewRefreshBlocked(view)){cleanup();resolve()}
  }
  const cleanup=()=>{
   view.events.off('requestStateChanged',check)
   view.events.off('mutatingChanged',check)
   view.events.off('disposing',check)
  }
  view.events.on('requestStateChanged',check)
  view.events.on('mutatingChanged',check)
  view.events.on('disposing',check)
  check()
 })
}
async function waitForAuthoringViewsRefreshable(views:readonly DataView[]):Promise<void>{
 await Promise.all(views.map(waitForAuthoringViewRefreshable))
}

function readOwnDraft(view:DataView,target:ContentAuthoringTarget,actorUserId:string) {
 const row=view.rows[0]
 if(hasCompleteSingleContentResult(view)&&row!==undefined&&view.getPkKey(row)===target.draftId&&
  row['projectId']===target.projectId&&row['userId']===actorUserId&&
  [view.primaryKey,'projectId','userId','draft'].every(field=>view.fieldAccess(row,field).read==='visible'))return row
 return undefined
}

/** 一次正文编制宿主；未保存输入/原视图编辑均阻止换目标，过期装配不能发布新绑定。 */
export function captureContentAuthoringSession(target: Pick<ContentAuthoringTarget,'applicationId'|'scenarioId'>&Readonly<{projectId?:string}>) {
 const actorUserId = lowcodeApi.session.get()?.identity.userId
 const scope = lowcodeApi.readRequestScope()
 if (!snapshotReferenceIdentity(actorUserId) || scope.headers['X-AppId'] !== target.applicationId) {
  throw Error('CONTENT_AUTHORING_IDENTITY_REQUIRED: 当前作者或应用与目标不符')
 }
 const applicationId = target.applicationId
 const owner=readPublishedEnterpriseOwner(()=>{
  const current = lowcodeApi.readRequestScope()
  if (current.token !== scope.token || current.headers['X-AppId'] !== applicationId
   || lowcodeApi.session.get()?.identity.userId !== actorUserId) {
   throw Error('CONTENT_AUTHORING_STALE: 正文编制的会话或目标已失效')
  }
 })
 return {
  actorUserId,enterpriseId:owner.enterpriseId,assertCurrent:owner.assertCurrent,
  scenarioInputs: Object.freeze({[target.scenarioId]: Object.freeze({...(target.projectId===undefined?{}:{projectId:target.projectId}),currentUserId:actorUserId})}),
 }
}

/** 管理当前企业和作者的正文运行实例，按业务项目与草稿原键装配，未保存编辑阻止切换。 */
export class ContentAuthoringHost {
 readonly #session=new NativePageRuntimeSession()
 #generation=0
 #binding:ContentAuthoringBinding|undefined
 #key:string|undefined
 #tool:PageTool|undefined
 #pending=false
 #opening:Promise<ContentAuthoringBinding|ContentReceiptScope>|undefined
 #openingKey:string|undefined
 #openingTool:PageTool|undefined
 #openingMode:'original-save'|undefined
 /** 由导航实例池传入时，运行实例继续由实例池负责装载和释放。 */
 constructor(private readonly borrowedRuntime?:PageRuntime){}
 /** 将当前业务输入定位到正式视图的绑定。 */
 get binding():ContentAuthoringBinding|undefined{return this.#binding}
 /** 检查本次调用是否仍有待处理操作。 */
 get hasPending():boolean{return this.#pending || (this.borrowedRuntime??this.#session.runtime)?.isDirty===true}

 /** 装配正式空间，按本次项目、认证作者和正式草稿键查询；目标或认证代次变化创建新实例。 */
 open(input:ContentAuthoringTarget,tool?:PageTool):Promise<ContentAuthoringBinding>
 /** 发布页带原保存定位时允许返回独立的回查范围。原生编制仍需本人原行。 */
 open(input:ContentAuthoringTarget,tool:undefined,mode:'original-save'):Promise<ContentAuthoringBinding|ContentReceiptScope>
 async open(input:ContentAuthoringTarget,tool?:PageTool,mode?:'original-save'):Promise<ContentAuthoringBinding|ContentReceiptScope> {
  const target=Object.freeze({...input})
  if((['applicationId','pageId','scenarioId','projectId','draftId'] as const).some(name=>{
   const value=target[name]
   return typeof value!=='string'||!value.trim()||value.trim()!==value
  }))
   throw Error('CONTENT_AUTHORING_IDENTITY_REQUIRED: 缺少明确的编制目标')
  if(tool&&(tool.pageId!==target.pageId||!tool.isLoaded))throw Error('CONTENT_AUTHORING_TOOL_IDENTITY_REQUIRED')
  const session = captureContentAuthoringSession(target)
  const {actorUserId} = session
  const borrowed=this.borrowedRuntime
  const borrowedInputs=borrowed?.call.scenarioInputs?.[target.scenarioId]
  if(borrowed&&(!borrowed.isLoaded||borrowed.pageId!==target.pageId
   ||borrowed.call.scenarioIds.length!==1||borrowed.call.scenarioIds[0]!==target.scenarioId
   ||borrowedInputs?.['projectId']!==target.projectId||borrowedInputs['currentUserId']!==actorUserId
   ||tool!==undefined&&borrowed.tool!==tool))
   throw Error('CONTENT_AUTHORING_RUNTIME_IDENTITY_REQUIRED')
  const key=JSON.stringify([target.applicationId,target.pageId,target.scenarioId,target.projectId,target.draftId,session.enterpriseId,lowcodeApi.readRequestScope().token,actorUserId])
  if(this.#key===key && this.#binding&&this.#tool===tool){this.#binding.assertCurrent();return this.#binding}
  if(this.#opening&&this.#openingKey===key&&this.#openingTool===tool&&this.#openingMode===mode)return this.#opening
  if(this.hasPending)throw Error('CONTENT_AUTHORING_PENDING: 请先处理原项目的未保存编辑')
  const opening=this.#openLoaded({target,tool,mode,key,session,borrowed})
  this.#opening=opening;this.#openingKey=key;this.#openingTool=tool;this.#openingMode=mode
  try{return await opening}
  finally{
   if(this.#opening===opening){
    this.#opening=undefined;this.#openingKey=undefined;this.#openingTool=undefined;this.#openingMode=undefined
   }
  }
 }
 /** 按已核目标装配原视图；同目标在途打开共用本次装配，避免竞争打开作废首查。 */
 async #openLoaded(options:Readonly<{
  target:ContentAuthoringTarget
  tool:PageTool|undefined
  mode:'original-save'|undefined
  key:string
  session:ReturnType<typeof captureContentAuthoringSession>
  borrowed:PageRuntime|undefined
 }>):Promise<ContentAuthoringBinding|ContentReceiptScope>{
  const {target,tool,mode,key,session,borrowed}=options
  const {actorUserId}=session
  const own=++this.#generation
  this.#binding=undefined;this.#key=undefined;this.#tool=undefined;this.#pending=false
  try {
   const runtime=borrowed??this.#session.acquire({...(tool?{tool}:{pageId:target.pageId}),scenarioIds:[target.scenarioId],targetId:key,
    scenarioInputs:session.scenarioInputs,
    loadScenario:scenarioId=>loadLowcodeRuntimeScenario({projectId:target.applicationId,scenarioId})})
   if(!borrowed)await runtime.load()
   const runtimeCall=capturePageRuntimeCall(runtime)
   const runtimeCurrent=()=>runtimeCall()
    &&(borrowed!==undefined||this.#session.isCurrent(runtime))
   const projectKey=buildDataViewKey('ContentProject','selectedProject',target.scenarioId)
   const draftKey=buildDataViewKey('WorkingDraft','personalDraft',target.scenarioId)
   let views:DataView[]=[]
   const assertScope=()=>{
    session.assertCurrent()
    const [project,draft]=views
    if(own!==this.#generation||!runtimeCurrent()
     ||views.some(view=>view.queryContext['projectId']!==target.projectId||view.queryContext['currentUserId']!==actorUserId)
     ||views.length>0 && (!project||!draft||runtime.resolveView(projectKey)!==project
      ||runtime.resolveView(draftKey)!==draft||!validScope(project,draft)))
     throw Error('CONTENT_AUTHORING_STALE: 正文编制的会话或目标已失效')
   }
   assertScope()
   const project=runtime.resolveView(projectKey)
   const draft=runtime.resolveView(draftKey)
   if(!project||!draft||!validScope(project,draft))
    throw Error('CONTENT_AUTHORING_SCOPE_REQUIRED: 缺少项目或当前作者的正式常驻范围')
   views=[project,draft];assertScope()
   await waitForAuthoringViewsRefreshable(views)
   assertScope()
   draft.filterExpression=bindCurrentDraftKey(draft.filterExpression,draft.primaryKey,target.draftId)
   const initialReads=await Promise.all(views.map(async view=>{
    view.assertResultReplacementAllowed()
    const read=await view.requestRefresh({defer:false})
    assertScope()
    if(!read.success||read.refreshStatus!=='read'||view.loadingError){
     if(read.refreshStatus==='failed'&&view.loadingError)throw view.loadingError
     throw Error('CONTENT_AUTHORING_STALE: 正文编制的首次查询已失效')
    }
    return view.captureReadResult()
   }))
   assertScope()
   for(const assertRead of initialReads)assertRead()
   const projectRow=project.rows[0]
   if(mode==='original-save'&&borrowed&&projectRow&&readableProject(project,target.projectId)&&isCompleteEmptyDraft(draft,target.draftId)){
    const assertProject=project.captureReadRow(projectRow,['projectId'])
    const assertCurrent=()=>{
     assertScope()
     for(const assertRead of initialReads)assertRead()
     assertProject()
     if(project.loadingError||draft.loadingError||!readableProject(project,target.projectId)||!isCompleteEmptyDraft(draft,target.draftId))
      throw Error('CONTENT_AUTHORING_STALE: 原保存查询范围已失效')
    }
    assertCurrent()
    return Object.freeze({runtime,scenarioId:target.scenarioId,projectId:target.projectId,draftId:target.draftId,actorUserId,assertCurrent})
   }
   const draftRow=readOwnDraft(draft,target,actorUserId)
   if(!readableProject(project,target.projectId)||!draftRow)
    throw Error('CONTENT_AUTHORING_TARGET_UNAVAILABLE: 本项目或当前作者的指定草稿不可读取')
   const assertDraftRead=draft.captureReadRow(draftRow,[draft.primaryKey,'projectId','userId'])
   const assertCurrent=()=>{
    assertScope()
    if(project.loadingError||draft.loadingError||!readableProject(project,target.projectId)||!readOwnDraft(draft,target,actorUserId))
     throw Error('CONTENT_AUTHORING_STALE: 正文编制的会话或目标已失效')
    assertDraftRead()
   }
   const binding:ContentAuthoringBinding=Object.freeze({runtime,
    dataViewKey:draftKey,
    projectId:target.projectId,draftId:target.draftId,actorUserId,assertCurrent,
    readRevisions:selection=>readContentRevisions({runtime,scenarioId:target.scenarioId,projectId:target.projectId,assertCurrent},selection),
    readNodeVersion:selection=>readContentNodeVersion({runtime,scenarioId:target.scenarioId,projectId:target.projectId,assertCurrent},selection),
    readSnapshotIndex:selection=>readContentSnapshotIndex({runtime,scenarioId:target.scenarioId,projectId:target.projectId,assertCurrent},selection),
    readSnapshotNodes:snapshot=>readContentSnapshotNodes({runtime,scenarioId:target.scenarioId,projectId:target.projectId,assertCurrent},snapshot),
    readCandidateContent:selection=>readCandidateContent({runtime,scenarioId:target.scenarioId,projectId:target.projectId,assertCurrent},selection),
    readFactVersion:selection=>readContentFactVersion({runtime,scenarioId:target.scenarioId,projectId:target.projectId,assertCurrent},selection),
    readBaselineFact:selection=>readContentBaselineFact({runtime,scenarioId:target.scenarioId,projectId:target.projectId,assertCurrent},selection),
    readOriginalAdoption:selection=>readContentAdoption({runtime,scenarioId:target.scenarioId,projectId:target.projectId,assertCurrent},selection),
    setPending:(value:boolean)=>{
     if(own!==this.#generation||!runtimeCurrent())return
     // 失效只能保留未写回输入的保护；旧回调不能清除它并放行销毁。
     if(value){this.#pending=true;return}
     try{assertCurrent();this.#pending=false}catch{/* 保留当前未保存输入。 */}
    },
   })
   this.#binding=binding;this.#key=key;this.#tool=tool
   return binding
  } catch(cause){if(own===this.#generation)this.#session.dispose();throw cause}
 }

 /** 正常离页前调用；未保存编辑必须先通过原组件取消或正式保存，不能隐式丢弃。 */
 close():void {
  if(this.hasPending)throw Error('CONTENT_AUTHORING_PENDING: 请先处理未保存编辑')
  this.#generation++;this.#binding=undefined;this.#key=undefined;this.#tool=undefined;this.#pending=false;this.#session.dispose()
 }
}
