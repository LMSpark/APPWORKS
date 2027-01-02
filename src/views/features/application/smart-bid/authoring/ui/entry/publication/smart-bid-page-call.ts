/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/smart-bid-page-call
 * 职责：按正式发布工具 ID 选择 SmartBid 页面宿主，所有身份仍由导航和本次 PageRuntime 校验。
 * 边界：只接已具备正式宿主的页面；未登记工具继续走普通四文件页面。
 * AI用途：按发布工具选择业务宿主，区分普通菜单、原请求回查和新办理的参数。
 */
import {capturePageRuntimeCall,type PageRuntime} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {ClassModelRuntime,createDtsBundleClassModelKnowledgeProvider} from '@spark-appworks/spark-ai/class-model'
import {getDtsClassModelManifestUrl} from '@/services/class-model-artifacts/artifact-urls'
import {buildApplicationPath,buildConfigPageNavigationPath,resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {readRegisteredPaperAnswer} from '../../../model/review/content-paper-answer-reader'
import {captureContentAuthoringSession} from '../../../model/content-authoring-host'
import type {ContentAuthoringRoute} from '../content-authoring-target'
import {createContentSubmissionScriptHost} from '../content-submission-script-host'
import {createBidFindingsScriptHost} from '../../../../collaboration/tasks/bid-findings-script-host'
import {preparePublishedContentOperationCall} from '../content-operation-target'
import {preparePublishedAuthorityGrantCall,preparePublishedBidClassModelCatalogCall,
 preparePublishedConfigurationReleaseCall,preparePublishedContentDeadlineCall,
 preparePublishedKnowledgeDirectoryCall,preparePublishedResourceUseCall} from '../content-review-target'
import {createSmartBidPageActionSubmit} from './smart-bid-action-source'
import {createSmartBidCommand} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-command'
import {bindPublishedPageRuntime,matchesPublishedPageBinding} from './published-page-binding'
import {createSmartBidAgentDispatcher} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-agent-dispatch'

const applicationId='D8490EC99436A8B9AFDE205BE3153802'
const productionPageId='smart-bid-authoring-page12'
const findingsPageId='smart-bid-collaboration-page15'
const submissionPageId='smart-bid-authoring-page13'
const deadlinePageId='smart-bid-authoring-page14'
const knowledgePageId='smart-bid-knowledge-page16'
const catalogPageId='smart-bid-knowledge-page17'
const operationPageId='smart-bid-authoring-page18'
const configurationPageId='smart-bid-configuration-page19'
const authorityGrantPageId='smart-bid-authority-page04'
const resourceUsePageId='smart-bid-authority-page06'
const operationRegistrationId='SmartBidOperationModule'
const standardActionPages=new Set([productionPageId,submissionPageId,findingsPageId])
const registeredPageIds=new Set([
 ...standardActionPages,deadlinePageId,knowledgePageId,catalogPageId,operationPageId,configurationPageId,
 authorityGrantPageId,resourceUsePageId,
])

/** 把已闭合的业务页固定到本次 PageRuntime、ClassModel 和正式命令 owner。 */
export function preparePublishedSmartBidPageCall(route:ContentAuthoringRoute){
 if(resolveExecutionProjectId(route.path)!==applicationId)return undefined
 const nodeId=route.meta['nodeId'],pageId=route.meta['pageId'],scenarioId=route.meta['blueprintScenarioId']
 const normalizedPageId=typeof pageId==='string'?pageId:''
 const tool=route.meta['tool']
 const toolPageId=isRecord(tool)?tool['pageId']:undefined
 if(typeof toolPageId==='string'&&registeredPageIds.has(toolPageId)&&toolPageId!==normalizedPageId)
  throw Error(normalizedPageId?'SMART_BID_PUBLICATION_IDENTITY_CONFLICT':'SMART_BID_PUBLICATION_IDENTITY_REQUIRED')
 if(!registeredPageIds.has(normalizedPageId))return undefined
 if(standardActionPages.has(normalizedPageId))return preparePublishedSmartBidActionCall(route)
 const entry={applicationId,nodeId:typeof nodeId==='string'?nodeId:'',
  pageId:normalizedPageId,scenarioId:typeof scenarioId==='string'?scenarioId:''}
 const ordinaryMenu=isOrdinaryMenu(route,entry)
 if(!matchesPublishedPageBinding(route,entry,{
  identityError:'SMART_BID_PUBLICATION_IDENTITY_REQUIRED',
  conflictError:'SMART_BID_PUBLICATION_IDENTITY_CONFLICT',
  forbiddenQuery:['actorUserId','currentUserId','userId','scenarioInputs','additionalScenarioIds','rootKind'],
  requireScenarioQuery:!ordinaryMenu,
 }))return undefined
 if(ordinaryMenu)return undefined
 if(normalizedPageId===authorityGrantPageId)
  return preparePublishedAuthorityGrantCall(route,entry)
 if(normalizedPageId===resourceUsePageId)
  return preparePublishedResourceUseCall(route,entry)
 if(normalizedPageId===deadlinePageId)
  return preparePublishedContentDeadlineCall(route,entry,()=>({}))
 if(normalizedPageId===knowledgePageId)
  return preparePublishedKnowledgeDirectoryCall(route,entry,(runtime,scope)=>bindModelRoot(runtime,scope.scenarioId))
 if(normalizedPageId===catalogPageId)
  return preparePublishedBidClassModelCatalogCall(route,entry,(runtime,scope)=>bindModelRoot(runtime,scope.scenarioId))
 if(normalizedPageId===configurationPageId)
  return preparePublishedConfigurationReleaseCall(route,entry,(runtime,scope)=>{
   const assertCurrent=scope.assertCurrent
   const submitAction=createSmartBidPageActionSubmit(runtime,scope)
   return {
    scopeId:scope.projectId,configurationScope:'PROJECT',assertCurrent,
    submitEnable:async (prepared,signal)=>submitAction({operationId:'60',requestKey:prepared.record.requestKey,
     prompt:'启用已编审配置版本',inputs:prepared.record},signal),
    submitDisable:async (prepared,signal)=>submitAction({operationId:'61',requestKey:prepared.record.requestKey,
     prompt:'停用已编审配置版本',inputs:prepared.record},signal),
   }

  })
 if(normalizedPageId===operationPageId)
  return preparePublishedContentOperationCall(route,entry,bindOperationRoot)
 return undefined
}

function preparePublishedSmartBidActionCall(route:ContentAuthoringRoute){
 const requestedProjectId=route.query['projectId'],scenarioId=route.meta['blueprintScenarioId']
 if(requestedProjectId!==undefined&&!identity(requestedProjectId)||!identity(scenarioId)
  ||!identity(route.meta['nodeId'])||!identity(route.meta['pageId']))
  throw Error('SMART_BID_PAGE_ACTION_PUBLICATION_REQUIRED')
 const entry={applicationId,nodeId:route.meta['nodeId'],pageId:route.meta['pageId'],scenarioId}
 if(!matchesPublishedPageBinding(route,entry,{
  identityError:'SMART_BID_PAGE_ACTION_PUBLICATION_REQUIRED',
  conflictError:'SMART_BID_PAGE_ACTION_PUBLICATION_REQUIRED',
  forbiddenQuery:['actorUserId','currentUserId','userId','scenarioInputs','rootKind'],
  requireScenarioQuery:requestedProjectId!==undefined,
 }))return undefined
 if(requestedProjectId===undefined&&entry.pageId!==submissionPageId)return undefined
 const projectId=requestedProjectId
 const actionQuery=Object.freeze({...route.query})
 const {plannedRequestKey,plannedAttemptRef,plannedWithdrawalTarget=null}=actionQuery
 const validPlan=identity(plannedRequestKey)&&identity(plannedAttemptRef)&&
  (plannedWithdrawalTarget===null||identity(plannedWithdrawalTarget)&&plannedWithdrawalTarget!==plannedAttemptRef)
 const additional=route.query['additionalScenarioIds']
 const companions:unknown[]=additional===undefined?[]:Array.isArray(additional)?additional:[additional]
 if(!companions.every(identity)||companions.includes(scenarioId)||new Set(companions).size!==companions.length)
  throw Error('SMART_BID_PAGE_ACTION_PUBLICATION_REQUIRED')
 const recoveringRegistration=Object.hasOwn(route.query,'findingRegistrationDigest')
 const recoveringRecheck=Object.hasOwn(route.query,'recheckRequestDigest')
 const session=captureContentAuthoringSession({applicationId,scenarioId,...(projectId===undefined?{}:{projectId})})
 return bindPublishedPageRuntime({entry,session,additionalScenarioIds:companions,
  runtimeConflictError:'SMART_BID_PAGE_ACTION_RUNTIME_CONFLICT',
  requireMainScenario:true,
  createHost(runtime:PageRuntime){
   session.assertCurrent()
   const submit=requestedProjectId===undefined?undefined:createSmartBidPageActionSubmit(runtime,{projectId:requestedProjectId,scenarioId,assertCurrent:session.assertCurrent})
   const submission=projectId!==undefined&&entry.pageId===submissionPageId
    ?createContentSubmissionScriptHost(runtime,{projectId,scenarioId,assertCurrent:session.assertCurrent})
    :undefined
   const findings=projectId!==undefined&&entry.pageId===findingsPageId
    ?createBidFindingsScriptHost(runtime,{projectId,scenarioId,assertCurrent:session.assertCurrent},{})
    :undefined
   // 标准按钮与实际调用共用本次装配结果。未接入的专项读取不能借同页派发入口启用。
   const resolveCommand=(name:string)=>{
    if(!submit)return undefined
    if(findings&&(name==='bid.tasks.readFindingRegistration'||name==='bid.tasks.readRecheckResult'))
     return {host:findings,name} as const
    if(submission&&name==='content.submission.readOriginal')return {host:submission,name} as const
    if(entry.pageId===productionPageId&&name==='content.review.readPaperObservation')return 'paper'
    return name==='smart-bid.dispatch'?'dispatch':undefined
   }
   return Object.freeze({runtime,assertCurrent:session.assertCurrent,
    supportsCommand(name:string,input?:unknown){
     if(resolveCommand(name)===undefined)return false
     if(!submission||name!=='smart-bid.dispatch'||!isRecord(input)||input['operationId']!=='51')return true
     return validPlan&&distinctFromOriginalSubmission(actionQuery,plannedRequestKey,plannedAttemptRef)
    },
    async invoke(name:string,input:unknown,signal:AbortSignal){
    if(projectId===undefined||!submit)throw Error('SMART_BID_PAGE_ACTION_PROJECT_REQUIRED')
    const target=resolveCommand(name)
    if(target===undefined)throw Error('SMART_BID_PAGE_ACTION_COMMAND_REQUIRED')
    if(typeof target==='object')return target.host.invoke(target.name,originalRequestInput(input,actionQuery,target.name),signal)
    // 宿主可跨重载复用，回执只能由发起本次命令的页面代次消费。
    const current=capturePageRuntimeCall(runtime,signal)
    const assertCurrent=()=>{
     session.assertCurrent()
     if(!current())throw Error('SMART_BID_PAGE_ACTION_STALE')
    }
    if(target==='paper'){
     if(!isRecord(input)||Object.keys(input).length!==1||!identity(input['selectionRef']))
      throw Error('CONTENT_REVIEW_PAGE_SELECTION_SCOPE')
     return readRegisteredPaperAnswer({runtime,scenarioId,projectId,assertCurrent},input['selectionRef'])
    }
    const command=createSmartBidCommand(input,{
     registrationId:operationRegistrationId,businessInstanceId:projectId,runtimeInstanceId:runtime.call.instanceId,
     inputError:'SMART_BID_PAGE_ACTION_COMMAND_REQUIRED',scopeError:'SMART_BID_PAGE_ACTION_COMMAND_REQUIRED',
     requireIdentity:true,
    })
    assertCurrent()
    if(submission&&command.operationId==='51'&&!distinctFromOriginalSubmission(actionQuery,command.requestKey,command.inputs['attemptRef']))
     throw Error('原递交请求仅可回查，请核实原办理结果')
    if(submission&&command.operationId==='51'&&(!validPlan||
     command.requestKey!==plannedRequestKey||command.inputs['attemptRef']!==plannedAttemptRef||
     (command.inputs['combinedWithdrawalTarget']??null)!==plannedWithdrawalTarget||
     Object.keys(command.inputs).some(key=>key!=='attemptRef'&&key!=='combinedWithdrawalTarget')))
     throw Error('递交请求与本次办理计划不符')
    if(findings&&(command.operationId==='43'&&recoveringRegistration||command.operationId==='44'&&recoveringRecheck))
     throw Error('原问题办理仅可回查，请核实原登记或复验结果')
    assertPublishedAction(entry.pageId,actionQuery,command)
    const result=await submit({operationId:command.operationId,requestKey:command.requestKey,
     prompt:command.prompt,inputs:command.inputs},signal)
    assertCurrent()
    return Object.freeze({operationId:command.operationId,requestKey:command.requestKey,outcome:result,assertCurrent})
   }})
  },
 })
}

function bindModelRoot(runtime:PageRuntime,scenarioId:string){
 const knowledge=createDtsBundleClassModelKnowledgeProvider({
  dtsClassModelManifestUrl:getDtsClassModelManifestUrl(),rootClassName:operationRegistrationId,
 })
 const classModel=new ClassModelRuntime({knowledge,scriptExecutor:()=>{
  throw Error('SMART_BID_OPERATION_SCRIPT_OWNER_REQUIRED')
 }})
 return Object.freeze({classModel,rootKind:'SmartBidOperationModule',assertCurrent:()=>{
  if(runtime.destroyed||!runtime.isLoaded||!runtime.call.scenarioIds.includes(scenarioId))
   throw Error('SMART_BID_OPERATION_RUNTIME_STALE')
 }})
}

function bindOperationRoot(runtime:PageRuntime,target:Readonly<{scenarioId:string;projectId:string}>){
 const agent=createSmartBidAgentDispatcher({runtime,scenarioId:target.scenarioId,projectId:target.projectId,
  assertCurrent:()=>{if(runtime.destroyed||!runtime.isLoaded)throw Error('SMART_BID_AGENT_RUNTIME_STALE')}})
 return Object.freeze({...agent,dispatchOperation:({input,signal}:Readonly<{input:Parameters<typeof agent.dispatch>[0];signal:AbortSignal}>)=>
  agent.dispatch(input,signal)})
}

/** 只分派本次页面声明的动作和对象，办理权限仍由执行方核实。 */
function assertPublishedAction(pageId:string,query:ContentAuthoringRoute['query'],command:ReturnType<typeof createSmartBidCommand>){
 const {operationId,requestKey,inputs}=command
 const count=Object.keys(inputs).length
 if(pageId===productionPageId&&operationId==='41'){
  const record=inputs['record']
  if((requestKey===query['signedRegistrationRef']||requestKey===query['paperRegistrationRef'])&&
   count===1&&isRecord(record)&&Object.keys(record).length===1&&record['selectionRef']===requestKey)return
 }
 if(pageId===submissionPageId){
  if(operationId==='51')return // 递交及撤回已单独核对原请求和办理计划。
  const selection=operationId==='46'?query['signatureSelectionRef']:operationId==='48'?query['freezeSelectionRef']:
   operationId==='49'?query['packingSelectionRef']:undefined
  if(requestKey===selection&&count===1&&inputs['selectionRef']===requestKey)return
 }
 if(pageId===findingsPageId){
  const {findingCheckRef,findingId,expectedFindingVersion}=query
  if(operationId==='43'&&requestKey===query['findingRegistrationKey']&&count===1&&
   identity(findingCheckRef)&&inputs['checkRef']===findingCheckRef)return
  if(operationId==='44'&&requestKey===query['recheckRequestKey']&&count===2&&
   identity(findingId)&&inputs['findingId']===findingId&&identity(expectedFindingVersion)&&
   inputs['expectedFindingVersion']===expectedFindingVersion)return
 }
 throw Error('SMART_BID_PAGE_ACTION_SCOPE')
}

/** 蓝图菜单自动携带主场景。仅原节点地址可按该声明打开无项目菜单。 */
function isOrdinaryMenu(route:ContentAuthoringRoute,entry:Readonly<{nodeId:string;scenarioId:string}>){
 const keys=Object.keys(route.query)
 if(!keys.length)return true
 if(keys.length!==1||keys[0]!=='scenarioId'||route.query['scenarioId']!==entry.scenarioId||!identity(entry.nodeId))return false
 const path=buildConfigPageNavigationPath(entry.nodeId)
 return route.path===buildApplicationPath({projectId:applicationId},path)
}

/** 移交线索须完整且单值。新计划的请求键和试次均要与原办理分开，原结果仍由正式查询判定。 */
function distinctFromOriginalSubmission(query:ContentAuthoringRoute['query'],key:unknown,attempt:unknown){
 const {requestKey,attemptRef,requestDigest}=query
 if(!['requestKey','attemptRef','requestDigest'].some(field=>Object.hasOwn(query,field)))return true
 return identity(requestKey)&&identity(attemptRef)&&identity(requestDigest)&&key!==requestKey&&attempt!==attemptRef
}

/** 平台移交的原办理只按本次入口定位，项目由宿主提供，查询权限仍由原视图核定。 */
function originalRequestInput(input:unknown,query:ContentAuthoringRoute['query'],
 command:'content.submission.readOriginal'|'bid.tasks.readFindingRegistration'|'bid.tasks.readRecheckResult'){
 const expected:Readonly<Record<string,unknown>>=command==='bid.tasks.readFindingRegistration'
  ?{checkRef:query['findingCheckRef'],requestKey:query['findingRegistrationKey'],requestDigest:query['findingRegistrationDigest']}
  :command==='bid.tasks.readRecheckResult'
   ?{findingId:query['findingId'],expectedFindingVersion:query['expectedFindingVersion'],
     requestKey:query['recheckRequestKey'],requestDigest:query['recheckRequestDigest']}
   :{attemptRef:query['attemptRef'],requestKey:query['requestKey'],requestDigest:query['requestDigest']}
 const fields=Object.keys(expected)
 if(!isRecord(input)||Object.keys(input).length!==fields.length||
  !fields.every(field=>Object.hasOwn(input,field)&&identity(input[field])&&input[field]===expected[field]))
  throw Error('SMART_BID_ORIGINAL_REQUEST_SCOPE')
 return input
}
