/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/content-review-target
 * 职责：按正式发布身份为审定、知识和配置业务页准备业务宿主。
 * 边界：只装配当前会话和命名场景的业务来源，操作资格仍取本次查询。
 * AI用途：按页面用途选择项目或企业绑定，检查作用域、原始证据及其失效条件。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {captureContentAuthoringSession} from '../../model/content-authoring-host'
import type {ContentAuthoringRoute} from './content-authoring-target'
import {createContentReviewScriptHost} from './content-review-script-host'
import {createContentSubmissionScriptHost} from './content-submission-script-host'
import {createBidHandoffScriptHost} from '../../../collaboration/handoff/bid-handoff-script-host'
import {createTenderFollowupScriptHost} from '../../../followup/tender-followup-script-host'
import {createBidFindingsScriptHost} from '../../../collaboration/tasks/bid-findings-script-host'

import {createKnowledgeDirectoryScriptHost} from '../../../knowledge/knowledge-directory-script-host'
import {createBidClassModelCatalogHost} from '../../../knowledge/class-model-catalog-script-host'
import {createBidResponseScriptHost} from '../../../response/ui/entry/response-script-host'
import {createAuthorityGrantScriptHost} from '../../../authority/authority-grant-script-host'
import {createBidResourceVersionHost} from '../../../authority/resource-version-reader'
import {createResourceUseScriptHost} from '../../../authority/resource-use-script-host'
import {createResourceAllocationScriptHost} from '../../../authority/resource-allocation-script-host'
import {createConfigurationReleaseScriptHost} from '../../../configuration/configuration-release-script-host'
import {verifyPublishedEnterpriseOwner,type PublishedEnterpriseBinding} from '../../../authority/published-enterprise-owner'
import {withSmartBidPageActionSubmit} from './publication/smart-bid-action-source'
import {bindPublishedPageRuntime,matchesPublishedPageBinding,type PublishedPageEntry} from './publication/published-page-binding'


/** 从发布会话取得业务项目、场景及有效性检查。 */
type Scope=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

/** 正式导航绑定和会话固定后，才在实例池所建运行时装配审定数据来源。 */
export function preparePublishedContentReviewCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 createSources:(runtime:PageRuntime,scope:Scope)=>Parameters<typeof createContentReviewScriptHost>[2],
){
 return preparePublishedCall(route,entry,(runtime,scope)=>createContentReviewScriptHost(runtime,scope,
  withSmartBidPageActionSubmit({runtime,scope,
   sources:createSources(runtime,scope)})))
}

/** 页13递交的签署、封装和渠道证据在本次正式运行实例中装配。 */
export function preparePublishedContentSubmissionCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 createSources:(runtime:PageRuntime,scope:Scope)=>NonNullable<Parameters<typeof createContentSubmissionScriptHost>[2]>,
){
 return preparePublishedCall(route,entry,(runtime,scope)=>createContentSubmissionScriptHost(runtime,scope,
  withSmartBidPageActionSubmit({runtime,scope,
   sources:createSources(runtime,scope)})))
}

/**
 * 给递交脚本提供原办理、截止核对与装封等业务来源。
 * @property assertCurrent 在采用结果或发起下一步前核对原调用仍有效，失效即中止。
 * @property readDeadline 读取本次递交适用的时限。
 * @property readPackageSelection 按选择记录取得交付包清单。
 * @property paperEvidence 本次纸质交付所需的证明材料。
 * @property readPaperPackingSelection 获取纸质封装范围与份本选择。
 * @property readPackageRelease 核对原交付包的放行记录。
 * @property readSubmissionPreparation 读取当前递交前的准备记录。
 * @property readSignatureSelection 按原选择定位待签署材料。
 * @property readOriginalSignatureSelection 读取原签署请求指定的材料与位置。
 * @property readFreezeSelection 取得冻结时明确选定的对象范围。
 * @property readPackingSelection 获取本次装包操作选定的成员。
 * @property submitAction 提交本轮已经核验的业务动作。
 */
type SubmissionSources=NonNullable<Parameters<typeof createContentSubmissionScriptHost>[2]>

/** 页14从本次运行实例回读原截止记录，正式证据齐备后才计算截止组合。 */
export function preparePublishedContentDeadlineCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 createSources:(runtime:PageRuntime,scope:Scope)=>SubmissionSources,
){
 return preparePublishedContentSubmissionCall(route,entry,createSources)
}

/** 页15使用正式运行实例读取原问题、登记及复验。 */
export function preparePublishedBidFindingsCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 createSources:(runtime:PageRuntime,scope:Scope)=>Parameters<typeof createBidFindingsScriptHost>[2],
){
 return preparePublishedCall(route,entry,(runtime,scope)=>createBidFindingsScriptHost(runtime,scope,
  withSmartBidPageActionSubmit({runtime,scope,
   sources:createSources(runtime,scope)})))
}

/** 将模型运行时及根类型限定在本次有效调用中。 */
type RootBinding<ClassModel>=Readonly<{
  /** 用于解析本次调用约束的正式模型。 */
  classModel:ClassModel;
  /** 决定从哪类根模型进入业务对象。 */
  rootKind:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

/** 原模型实例或根类型变更时，目录和已读取的指南同时失效。 */
function captureModelRoot<Model>(scope:Scope,root:RootBinding<Model>){
 const {classModel,rootKind}=root
 return ()=>{
  scope.assertCurrent()
  root.assertCurrent()
  if(root.classModel!==classModel||root.rootKind!==rootKind)throw Error('BID_MODEL_ROOT_STALE')
 }
}

/** 页16消费正式绑定的知识目录及模型根。 */
export function preparePublishedKnowledgeDirectoryCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindRoot:(runtime:PageRuntime,scope:Scope)=>RootBinding<Parameters<typeof createKnowledgeDirectoryScriptHost>[1]>,
){
 return preparePublishedCall(route,entry,(runtime,scope)=>{
  const root=bindRoot(runtime,scope)
  return createKnowledgeDirectoryScriptHost(runtime,root.classModel,{...scope,rootKind:root.rootKind,
   assertCurrent:captureModelRoot(scope,root)})
 })
}

/** 页17从发布实例的可信模型根读取目录及指南。 */
export function preparePublishedBidClassModelCatalogCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindRoot:(runtime:PageRuntime,scope:Scope)=>RootBinding<Parameters<typeof createBidClassModelCatalogHost>[1]>,
){
 return preparePublishedCall(route,entry,(runtime,scope)=>{
  const root=bindRoot(runtime,scope)
  return createBidClassModelCatalogHost(runtime,root.classModel,{rootKind:root.rootKind,
   assertCurrent:captureModelRoot(scope,root)})
 })
}

/** 配置版本办理脚本所需的运行实例、范围及业务能力。 */
type ConfigurationHost=Parameters<typeof createConfigurationReleaseScriptHost>

/** 页19配置作用域和影响证据由当前运行实例的正式绑定提供。 */
export function preparePublishedConfigurationReleaseCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindScope:(runtime:PageRuntime,scope:Scope)=>NonNullable<ConfigurationHost[2]>&Readonly<{
  scopeId:string;assertCurrent:()=>void
  configurationScope?:NonNullable<ConfigurationHost[1]['configurationScope']>
 }>,
){
 const prepared=preparePublishedCall(route,entry,(runtime,scope)=>{
  const binding=bindScope(runtime,scope)
  const assertCurrent=captureConfigurationBinding(scope,binding)
  assertCurrent()
  if(!identity(binding.scopeId))throw Error('CONFIGURATION_RELEASE_PAGE_SCOPE')
  return createConfigurationReleaseScriptHost(runtime,{scenarioId:scope.scenarioId,scopeId:binding.scopeId,assertCurrent,
   ...(binding.configurationScope===undefined?{}:{configurationScope:binding.configurationScope})},
   binding)
 })
 if(prepared&&Object.hasOwn(route.query,'scopeId'))throw Error('CONFIGURATION_RELEASE_PAGE_SCOPE')
 return prepared
}

/** 页07由本次正式实例绑定企业及原占用快照读取方。 */
export function preparePublishedResourceAllocationCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
  bindSources:(runtime:PageRuntime,scope:Scope)=>Parameters<typeof createResourceAllocationScriptHost>[2]&
  Partial<PublishedEnterpriseBinding>&Readonly<{assertCurrent:()=>void}>,
){
 const prepared=preparePublishedCall(route,entry,(runtime,scope)=>{
   const sources=bindSources(runtime,scope)
   if(sources.enterpriseId!==undefined&&!identity(sources.enterpriseId))throw Error('BID_AUTHORITY_PUBLICATION_SCOPE')
  const binding=verifyPublishedEnterpriseOwner(scope.assertCurrent)
  const sourceEnterprise=sources.enterpriseId
  const assertCurrent=()=>{
   sources.assertCurrent()
   binding.assertCurrent()
   if(sources.enterpriseId!==sourceEnterprise||sourceEnterprise!==undefined&&sourceEnterprise!==binding.enterpriseId)
    throw Error('BID_AUTHORITY_ENTERPRISE_OWNER_CONFLICT')
  }
  assertCurrent()
  return createResourceAllocationScriptHost(runtime,{enterpriseId:binding.enterpriseId,projectId:scope.projectId,assertCurrent},
    sources)
 })
 if(prepared&&Object.hasOwn(route.query,'enterpriseId'))throw Error('BID_RESOURCE_ALLOCATION_PAGE_SCOPE')
 return prepared
}

/** 响应脚本接收的本次运行实例、响应上下文及证据来源。 */
type ResponseHost=Parameters<typeof createBidResponseScriptHost>
/** 由宿主提供响应上下文和来源，场景身份另取发布入口。 */
type ResponseBinding=Readonly<{
  /** 保留当前操作所对应的执行范围与输入。 */
  context:Omit<ResponseHost[1],'scenarioId'>;
    /** 追溯本轮判断所引用的业务来源。 */
    sources:ResponseHost[2]
 }>

/** 页10绑定已发布项目及本轮响应范围，原证据由同一实例读取。 */
export function preparePublishedBidResponseCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindResponse:(runtime:PageRuntime,scope:Scope)=>ResponseBinding,
){
 const prepared=preparePublishedCall(route,entry,(runtime,scope)=>{
  const binding=bindResponse(runtime,scope)
  const {context,sources}=binding
  const assertCurrent=captureResponseScope(scope,binding)
  assertCurrent()
  return createBidResponseScriptHost(runtime,{...context,scenarioId:scope.scenarioId,assertCurrent},sources)
 })
 if(prepared&&['scopeRef','purposeRef','asOf','rateOnly'].some(key=>Object.hasOwn(route.query,key)))
  throw Error('BID_RESPONSE_PUBLICATION_SCOPE')
 return prepared
}

/** 把业务选项与原项目及其失效检查共同传给发布页。 */
type PublishedScopeBinding<Options>=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 限定本次读取或业务操作采用的选项。 */
    options:Options;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

/** 页08原移交与签收按本轮正式绑定的标段和阶段读取。 */
export function preparePublishedBidHandoffCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindHandoff:(runtime:PageRuntime,scope:Scope)=>PublishedScopeBinding<Parameters<typeof createBidHandoffScriptHost>[2]>,
){
 return preparePublishedTenderScopeCall(route,entry,{bind:bindHandoff,createHost:createBidHandoffScriptHost})
}

/** 页09沿同一项目、轮次和主体查询正式通知。 */
export function preparePublishedTenderFollowupCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindFollowup:(runtime:PageRuntime,scope:Scope)=>PublishedScopeBinding<Parameters<typeof createTenderFollowupScriptHost>[2]>,
){
 return preparePublishedTenderScopeCall(route,entry,{bind:bindFollowup,createHost:createTenderFollowupScriptHost})
}

function preparePublishedTenderScopeCall<Options,Host>(
 route:ContentAuthoringRoute,entry:PublishedPageEntry,
 {bind,createHost}:Readonly<{bind:(runtime:PageRuntime,scope:Scope)=>PublishedScopeBinding<Options>
  createHost:(runtime:PageRuntime,scope:Scope,options:Options)=>Host}>,
){
 const prepared=preparePublishedCall(route,entry,(runtime,scope)=>{
  const binding=bind(runtime,scope),options=binding.options
  const assertCurrent=()=>{
   scope.assertCurrent();binding.assertCurrent()
   if(binding.projectId!==scope.projectId||binding.options!==options)throw Error('BID_TENDER_PUBLICATION_SCOPE')
  }
  assertCurrent()
  return createHost(runtime,{...scope,assertCurrent},options)
 })
 if(prepared&&['lotId','roundId','stageId','subjectId'].some(key=>Object.hasOwn(route.query,key)))
  throw Error('BID_TENDER_PUBLICATION_SCOPE')
 return prepared
}

/** 企业入口只沿用当前场景和会话检查，不接收业务项目键。 */
type EnterpriseScope=Omit<Scope,'projectId'>
/** 从当前有效绑定取得正式企业身份，切换后重新核验。 */
type EnterpriseBinding=Readonly<{
  /** 定位目标企业的正式标识，不能由企业名称推断。 */
  enterpriseId:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

/** 页04从企业级发布实例取得委托企业。 */
export function preparePublishedAuthorityGrantCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindEnterprise?:(runtime:PageRuntime,scope:EnterpriseScope)=>EnterpriseBinding,
){
 return preparePublishedEnterpriseCall(route,entry,{forbidden:['enterpriseId'],createHost:(runtime,scope)=>{
  const bound=bindEnterprise?.(runtime,scope)
  const binding=verifyPublishedEnterpriseOwner(scope.assertCurrent,bound)
  if(!identity(binding.enterpriseId))throw Error('BID_AUTHORITY_PUBLICATION_SCOPE')
  return createAuthorityGrantScriptHost(runtime,{...scope,enterpriseId:binding.enterpriseId,
   assertCurrent:()=>{scope.assertCurrent();binding.assertCurrent()}})
 }})
}

/** 页05从企业级发布实例读取已选原资料及其历史。 */
export function preparePublishedResourceVersionCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindResource:(runtime:PageRuntime,scope:EnterpriseScope)=>Readonly<{resourceId:string;assertCurrent:()=>void}>,
){
 return preparePublishedEnterpriseCall(route,entry,{forbidden:['resourceId','enterpriseId'],createHost:(runtime,scope)=>{
  const binding=bindResource(runtime,scope)
  const {resourceId}=binding
  if(!identity(resourceId))throw Error('BID_AUTHORITY_PUBLICATION_SCOPE')
  const assertCurrent=()=>{
   binding.assertCurrent()
   scope.assertCurrent()
   if(binding.resourceId!==resourceId)throw Error('BID_RESOURCE_VERSION_STALE')
  }
  assertCurrent()
  return createBidResourceVersionHost(runtime,{...scope,resourceId,assertCurrent})
 }})
}

/** 页06按当前项目及可信企业读取原用途决定。 */
export function preparePublishedResourceUseCall(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 bindEnterprise?:(runtime:PageRuntime,scope:Scope)=>EnterpriseBinding,
){
 const prepared=preparePublishedCall(route,entry,(runtime,scope)=>{
  const bound=bindEnterprise?.(runtime,scope)
  const binding=verifyPublishedEnterpriseOwner(scope.assertCurrent,bound)
  if(!identity(binding.enterpriseId))throw Error('BID_AUTHORITY_PUBLICATION_SCOPE')
  return createResourceUseScriptHost(runtime,{...scope,enterpriseId:binding.enterpriseId,
   assertCurrent:()=>{scope.assertCurrent();binding.assertCurrent()}})
 })
 if(prepared&&Object.hasOwn(route.query,'enterpriseId'))throw Error('BID_AUTHORITY_PUBLICATION_SCOPE')
 return prepared
}

function preparePublishedEnterpriseCall<Host>(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 {forbidden,createHost}:Readonly<{forbidden:readonly string[];createHost:(runtime:PageRuntime,scope:EnterpriseScope)=>Host}>,
){
 if(!matchesPublishedNavigation(route,entry))return undefined
 if(forbidden.some(key=>Object.hasOwn(route.query,key))||Object.hasOwn(route.query,'projectId'))
  throw Error('BID_AUTHORITY_PUBLICATION_SCOPE')
 const {applicationId,scenarioId}=entry
 const session=captureContentAuthoringSession({applicationId,scenarioId})
 return bindPublishedRuntime(entry,session,runtime=>createHost(runtime,{scenarioId,assertCurrent:session.assertCurrent}))
}

function preparePublishedCall<Host>(route:ContentAuthoringRoute,entry:PublishedPageEntry,
 createHost:(runtime:PageRuntime,scope:Scope)=>Host){
 if(!matchesPublishedNavigation(route,entry))return undefined
 const projectId=route.query['projectId']
 if(!identity(projectId))throw Error('CONTENT_REVIEW_PUBLICATION_IDENTITY_CONFLICT')
 const {applicationId,scenarioId}=entry
 const session=captureContentAuthoringSession({applicationId,scenarioId,projectId})
 const scope=Object.freeze({projectId,scenarioId,assertCurrent:session.assertCurrent})
 return bindPublishedRuntime(entry,session,runtime=>createHost(runtime,scope))
}

function matchesPublishedNavigation(route:ContentAuthoringRoute,entry:PublishedPageEntry):boolean{
 return matchesPublishedPageBinding(route,entry,{
  identityError:'CONTENT_REVIEW_PUBLICATION_IDENTITY_REQUIRED',
  conflictError:'CONTENT_REVIEW_PUBLICATION_IDENTITY_CONFLICT',
  forbiddenQuery:['actorUserId','currentUserId','userId','scenarioInputs','additionalScenarioIds','rootKind'],
  requireScenarioQuery:true,
 })
}

function bindPublishedRuntime<Host>(entry:PublishedPageEntry,session:ReturnType<typeof captureContentAuthoringSession>,
 createHost:(runtime:PageRuntime)=>Host,
){
 return bindPublishedPageRuntime({
  entry,session,createHost,runtimeConflictError:'CONTENT_REVIEW_PUBLICATION_RUNTIME_CONFLICT',
 })
}

/** 保留本次响应的用途、时点和证据来源，换版后必须重新打开。 */
function captureResponseScope(scope:Scope,binding:ResponseBinding){
 const {context,sources}=binding
 const {scopeRef,purposeRef,asOf,rateOnly}=context
 const {appointmentBasis,commitmentBasis,assignmentBasis,fixedFacts,readPriceEvidence,readSecurityReceipts}=sources
 const baselineId=assignmentBasis?.baselineId,enterpriseId=appointmentBasis?.enterpriseId
 const readAppointment=appointmentBasis?.read,readCommitment=commitmentBasis?.read,readUse=fixedFacts?.readUse
 const facts=fixedFacts?.basis
 const factBaseline=facts?.baselineId,stage=facts?.stageRef,factScope=facts?.scopeRef
 return ()=>{
  context.assertCurrent()
  scope.assertCurrent()
  if(binding.context!==context||binding.sources!==sources||context.scopeRef!==scopeRef||
   context.purposeRef!==purposeRef||context.asOf!==asOf||context.rateOnly!==rateOnly||
   sources.readPriceEvidence!==readPriceEvidence||sources.readSecurityReceipts!==readSecurityReceipts||
   appointmentBasis?.read!==readAppointment||commitmentBasis?.read!==readCommitment||fixedFacts?.readUse!==readUse||
   sources.appointmentBasis!==appointmentBasis||appointmentBasis?.enterpriseId!==enterpriseId||
   sources.commitmentBasis!==commitmentBasis||sources.assignmentBasis!==assignmentBasis||
   assignmentBasis?.baselineId!==baselineId||sources.fixedFacts!==fixedFacts||fixedFacts?.basis!==facts||
   facts?.baselineId!==factBaseline||facts?.stageRef!==stage||facts?.scopeRef!==factScope||
   [appointmentBasis,commitmentBasis,assignmentBasis,fixedFacts].some(source=>source&&source.projectId!==scope.projectId))
   throw Error('BID_RESPONSE_PUBLICATION_SCOPE')
 }
}

/** 发布入口复制作用域后仍须从原绑定复核管理目标。 */
function captureConfigurationBinding(scope:Scope,binding:Pick<ConfigurationHost[1],'scopeId'|'configurationScope'|'assertCurrent'>){
 const {scopeId,configurationScope}=binding
 return ()=>{
  scope.assertCurrent()
  binding.assertCurrent()
  if(binding.scopeId!==scopeId||binding.configurationScope!==configurationScope)
   throw Error('CONFIGURATION_RELEASE_PAGE_STALE')
 }
}
