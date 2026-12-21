/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host
 * 职责：把本次页18工作区的目录查询与同版指南交给四文件脚本。
 * 边界：把本次 PageRuntime 的工艺能力交给脚本，读写仍由原绑定负责。
 * AI用途：核对页18脚本能够调用哪些当前实例能力。
 */
import {ref,shallowReactive} from 'vue'
import {capturePageRuntimeCall} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {openContentOperationWorkspace} from './content-operation-workspace'
import type {SmartBidOperationModule,SmartBidOperationCommand} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-operation-module'
import {createSmartBidCommand} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-command'
import type {SmartBidAgentDispatchResult} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-agent-dispatch'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {prepareOperationReworkParameter,readDispatch,readOperationDispatchParameter} from '../../model/operation/content-operation-parameter-reader'

/** 工艺页面连接命令的输入形状。 */
type Open=Parameters<typeof openContentOperationWorkspace>
/** 当前可信宿主把已注册 Agent SSE 派发器注入同一 PageRuntime；四文件只提交精确输入。 */
export type ContentOperationDispatch=Readonly<{
 /** 承载本轮编辑与预览的工作区。 */
 workspace?:ReturnType<typeof openContentOperationWorkspace>;
   /** 发起本次业务操作时捕获的输入。 */
   input:SmartBidOperationCommand;
   /** 调用结束或切换目标时用于取消在途读取的信号。 */
   signal:AbortSignal
}>
/** 页18的作业范围与可选派发能力，限定操作模块和运行实例。 */
type Scope=Omit<Open[2],'signal'>&Readonly<{
 /** 已发布入口的本次操作与原请求键。显式交接必须独立解析，禁止换成本页结果。 */
 entryRequest?:Readonly<{operationId:unknown;requestKey:unknown;handoff:boolean}>
 /** 按已登记动作派发本次请求。 */
 dispatchOperation?:(command:ContentOperationDispatch)=>Promise<SmartBidAgentDispatchResult>
 /** 提供本次业务操作的模块登记。 */
 operationModule?:SmartBidOperationModule
 /** 定位原始业务登记的标识。 */
 registrationId?:string
 /** 将处理结果限定在发起任务的运行实例。 */
 runtimeInstanceId?:string
}>

export function createContentOperationScriptHost<Runtime extends Open[0]>(runtime:Runtime,classModel:Open[1],
 scope:Scope){
 // 仅持有本实例已核验的不可变交接，沿用原摘要证明，不把结果写入路由。
 const issued=shallowReactive(new Map<string,SmartBidAgentDispatchResult>())
 // 运行池可在首次 load 前创建宿主，首个派发须让早先挂载的按钮重新判断就绪。
 const issuedGeneration=ref(runtime.generation)
 const original=(operationId:unknown,requestKey:unknown)=>{
  if(issuedGeneration.value!==runtime.generation||!identity(operationId)||!identity(requestKey))return undefined
  const matches=[...issued.values()].filter(item=>item.operationId===operationId&&item.requestKey===requestKey)
  return matches.length===1?matches[0]:undefined
 }
 const pageRequest=scope.entryRequest
 return {runtime,assertCurrent:scope.assertCurrent,
  supportsCommand(name:string){
   if(!pageRequest)return true
   if(name==='content.operation.dispatch')return !!(scope.dispatchOperation??scope.operationModule)&&
    identity(pageRequest.operationId)&&identity(pageRequest.requestKey)&&!original(pageRequest.operationId,pageRequest.requestKey)
   if(name==='content.operation.prepareRework'||name==='content.operation.readDispatch')
    return pageRequest.handoff||!!original(pageRequest.operationId,pageRequest.requestKey)
   return name==='content.operation.discover'
  },
  async invoke(name:string,input:unknown,signal:AbortSignal){
   if(!isRecord(input))throw Error('OPERATION_PAGE_COMMAND_REQUIRED')
   const workspace=openContentOperationWorkspace(runtime,classModel,{...scope,signal})
   const generation=runtime.generation
   const current=capturePageRuntimeCall(runtime,signal)
   if(issuedGeneration.value!==generation){issued.clear();issuedGeneration.value=generation}
   const assertCurrent=()=>{
    scope.assertCurrent()
    if(!current())
     throw Error('OPERATION_WORKSPACE_STALE')
   }
   const parameterScope={projectId:scope.projectId,assertCurrent,
    verifyOriginal:async(dispatch:SmartBidAgentDispatchResult)=>
     issued.has(await hashCanonicalSnapshotText(canonicalSnapshotValue(dispatch))),
   }
   if(name==='content.operation.dispatch'){
    const withCurrent=<T extends object>(result:T)=>Object.freeze({...result,assertCurrent})
    const command=createSmartBidCommand(input,{
     businessInstanceId:scope.projectId,
     ...(scope.registrationId===undefined?{}:{registrationId:scope.registrationId}),
     ...(scope.runtimeInstanceId===undefined?{}:{runtimeInstanceId:scope.runtimeInstanceId}),
     inputError:'OPERATION_PAGE_DISPATCH_INPUT_REQUIRED',
     scopeError:'OPERATION_PAGE_DISPATCH_SCOPE_REQUIRED',
    })
    if(scope.dispatchOperation){
     if(original(command.operationId,command.requestKey))throw Error('SMART_BID_AGENT_ORIGINAL_REQUEST_ENTERED')
     const commandText=canonicalSnapshotValue(command)
     const inputsText=canonicalSnapshotValue(command.inputs)
     const result=structuredClone(await scope.dispatchOperation({workspace,input:command,signal}))
     assertCurrent()
     if(result.operationId!==command.operationId||result.requestKey!==command.requestKey||
      canonicalSnapshotValue(result.parameters)!==commandText||result.inputDigest!==await hashCanonicalSnapshotText(inputsText))
      throw Error('OPERATION_PAGE_DISPATCH_MISMATCH')
     const checked=readDispatch(result,parameterScope,command.registrationId)
     const digest=await hashCanonicalSnapshotText(canonicalSnapshotValue(checked))
     assertCurrent()
     issued.set(digest,checked)
     return withCurrent(checked)
    }else if(scope.operationModule){
     return withCurrent(await scope.operationModule.dispatchOperation(command))
    }else throw Error('OPERATION_PAGE_AGENT_DISPATCH_UNAVAILABLE')
   }
   if(name==='content.operation.prepareRework'||name==='content.operation.readDispatch'){
    const {operationId,requestKey,dispatch}=input
    const supplied=dispatch!==undefined
    if(!supplied&&pageRequest&&(pageRequest.handoff||pageRequest.operationId!==operationId||pageRequest.requestKey!==requestKey))
     throw Error('OPERATION_PARAMETER_SCOPE')
    const selection=supplied?dispatch:original(operationId,requestKey)
    if(!isRecord(selection))throw Error('OPERATION_PARAMETER_REQUIRED')
    if(operationId!==undefined&&operationId!==selection['operationId']||
     requestKey!==undefined&&requestKey!==selection['requestKey'])throw Error('OPERATION_PARAMETER_SCOPE')
    if(name==='content.operation.readDispatch'){
     const readback=await readOperationDispatchParameter(parameterScope,selection)
     readback.assertCurrent()
     return readback
    }
    if(typeof input['reason']!=='string'||!input['reason'].trim())throw Error('OPERATION_PAGE_REWORK_REQUIRED')
    const prepared=await prepareOperationReworkParameter(parameterScope,selection,input['reason'])
    prepared.assertCurrent()
    return prepared
   }
   if(name!=='content.operation.discover'||!identity(input['directoryRef']))throw Error('OPERATION_PAGE_COMMAND_REQUIRED')
   const discovery=await workspace.discover(input['directoryRef'])
   discovery.assertCurrent()
   return Object.freeze({
    origin:Object.freeze({source:'CLASSMODEL'}),count:discovery.items.length,reachable:discovery.items.filter(item=>item.state==='REACHABLE').length,
    assertCurrent:discovery.assertCurrent,
    async readGuide(selection:unknown){
     discovery.assertCurrent()
     const entry=discovery.items.find(item=>isRecord(selection)&&selection['guideRef']===item.guideRef&&
      selection['versionRef']===item.versionRef&&selection['kind']===item.kind&&selection['actionName']===item.actionName)
     if(!entry||!isRecord(selection)||selection['guideDigest']!==entry.guideDigest)
      throw Error('OPERATION_PAGE_GUIDE_ROW_REQUIRED')
     const guide=await workspace.readGuide(discovery,entry)
     guide.assertCurrent()
     return Object.freeze({...guide,origin:Object.freeze({source:'CLASSMODEL'})})
    },
   })
  },
 }
}
