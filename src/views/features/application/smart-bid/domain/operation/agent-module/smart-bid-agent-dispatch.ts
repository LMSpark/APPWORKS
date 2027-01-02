/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/smart-bid-agent-dispatch
 * 职责：统一经 spark-ai Agent Host 和 SSE turn bridge 派发 SmartBid 操作。
 * 边界：Agent 编排走 SSE；前端工具执行仍调用本次 PageRuntime 的正式 DataView owner。
 * AI用途：Page16/18及其他 SmartBid 动作统一复用同一 Agent/SSE 派发、回执和 stale guard。
 */
import {ClassModelAgentAdapter,createAiAgentHost,createSimpleInputContract} from '@spark-appworks/spark-ai/agent'
import {ClassModelRuntime,createDtsBundleClassModelKnowledgeProvider} from '@spark-appworks/spark-ai/class-model'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {JsonValue} from '@spark-appworks/spark-json-document'
import {canonicalSnapshotValue,hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {createAiAgentTurnCallbacks} from '@/services/ai/ai-turn-bridge'
import {getDtsClassModelManifestUrl} from '@/services/class-model-artifacts/artifact-urls'
import {SmartBidOperationModule,type SmartBidOperationCommand} from './smart-bid-operation-module'
import {prepareSmartBidRuntimeAction} from './smart-bid-runtime-action-owner'

const registrationId='SmartBidOperationModule'
// 同一 PageRuntime 内的派发资格。回执与未决请求仍由原 DataView 管理。
const runtimeRequests=new WeakMap<PageRuntime,Set<string>>()

/** 同一请求的参数摘要、派发状态与可用动作回执。 */
export type SmartBidAgentDispatchResult=Readonly<{
 /** 关联本轮操作及返回结果的标识。 */
 operationId:string
 /** 用于关联本次请求、回执和独立复核的正式键。 */
 requestKey:string
 /** 按动作签名组织的参数值。 */
 parameters:SmartBidOperationCommand
 /** 匹配本次执行所依据的输入摘要。 */
 inputDigest:string
 /** 记录该项核验或处理的实际结论。 */
 outcome:Readonly<{
   sessionId:string
   turnId:string
   transport:'SSE'
   state:'NO_ACTION_RECEIPT'|'ACTION_APPLIED'|'SSE_UNKNOWN'
   dispatched:boolean
   actionReceipt?:JsonValue
   error?:string
 }>
}>

/** 当前实例的模型运行时、根模块、命令派发与有效性检查入口。 */
export type SmartBidAgentDispatcher=Readonly<{
 /** 用于解析本次调用约束的正式模型。 */
 classModel:ClassModelRuntime
 /** 决定从哪类根模型进入业务对象。 */
 rootKind:string
 /** 提供本次业务操作的模块登记。 */
 operationModule:SmartBidOperationModule
 /** 按本次目标和输入派发已登记的业务动作。 */
 dispatch(command:SmartBidOperationCommand,signal:AbortSignal):Promise<SmartBidAgentDispatchResult>
 /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
 assertCurrent:()=>void
}>

export function createSmartBidAgentDispatcher(input:Readonly<{
 runtime:PageRuntime;scenarioId:string;projectId:string;assertCurrent:()=>void
}>):SmartBidAgentDispatcher{
 const {runtime,scenarioId,projectId,assertCurrent}=input
 const knowledge=createDtsBundleClassModelKnowledgeProvider({
   dtsClassModelManifestUrl:getDtsClassModelManifestUrl(),rootClassName:registrationId,
 })
 const classModel=new ClassModelRuntime({knowledge,scriptExecutor:()=>{
   throw Error('SMART_BID_OPERATION_SCRIPT_OWNER_REQUIRED')
 }})
 const current=()=>{assertCurrent();if(runtime.destroyed||!runtime.isLoaded||!runtime.call.scenarioIds.includes(scenarioId))
   throw Error('SMART_BID_AGENT_RUNTIME_STALE')}
 const owner={runtime,scenarioId,assertCurrent:current}
 const requests=runtimeRequests.get(runtime)??new Set<string>()
 runtimeRequests.set(runtime,requests)
 const assertScope=(command:SmartBidOperationCommand)=>{
   if(command.registrationId!==registrationId||command.businessInstanceId!==projectId
     ||command.runtimeInstanceId!==runtime.call.instanceId)throw Error('SMART_BID_AGENT_DISPATCH_SCOPE')
 }
 const reserve=(command:SmartBidOperationCommand,signal?:AbortSignal)=>{
   const key=JSON.stringify([scenarioId,projectId,command.operationId,command.requestKey])
   if(requests.has(key))throw Error('SMART_BID_AGENT_ORIGINAL_REQUEST_ENTERED')
   let ownerAdmitted=false
   const action=prepareSmartBidRuntimeAction(owner,signal,()=>{ownerAdmitted=true})
   requests.add(key)
   return {
    key,action,
    releaseIfUnadmitted:()=>{if(!ownerAdmitted)requests.delete(key)},
   }
 }
 type ActiveDispatch=Readonly<{
   command:SmartBidOperationCommand;commandText:string;action:ReturnType<typeof prepareSmartBidRuntimeAction>
   releaseIfUnadmitted:()=>void
 }>
  & {receipt?:JsonValue;execution?:Promise<JsonValue>}
 let active:ActiveDispatch|undefined
 const execute=async(command:SmartBidOperationCommand):Promise<JsonValue>=>{
   const dispatch=active
   if(dispatch&&(['operationId','registrationId','businessInstanceId','runtimeInstanceId','requestKey'] as const)
     .some(field=>dispatch.command[field]!==command[field]))throw Error('SMART_BID_AGENT_DISPATCH_SCOPE')
   if(dispatch&&canonicalSnapshotValue(command)!==dispatch.commandText)throw Error('SMART_BID_AGENT_DISPATCH_INPUT_CHANGED')
   if(!dispatch){
     current();assertScope(command)
     const reservation=reserve(command)
     try{return await reservation.action.execute(command)}
     finally{reservation.releaseIfUnadmitted()}
   }
   if(!dispatch.execution){
     dispatch.action.assertCurrent()
     dispatch.execution=dispatch.action.execute(command)
   }
   const receipt=await dispatch.execution
   dispatch.receipt=receipt
   return receipt
 }
 const operationModule=new SmartBidOperationModule(execute)
 const defaultInputContract=createSimpleInputContract({
  businessId:registrationId,identityField:'businessInstanceId',messageField:'prompt',
  paramsSchema:{type:'object',additionalProperties:false,required:[
   'operationId','registrationId','businessInstanceId','runtimeInstanceId','requestKey','prompt','inputs',
  ],properties:{
    operationId:{type:'string',minLength:1},registrationId:{const:registrationId},
    businessInstanceId:{type:'string',minLength:1},runtimeInstanceId:{type:'string',minLength:1},
    requestKey:{type:'string',minLength:1},prompt:{type:'string',minLength:1},inputs:{type:'object'},
  }},
  systemPrompt:'必须先查询当前动作指南，再通过 model_script 执行 SmartBidOperationModule.dispatchAction；只接受原 DataView owner 回执。',
 })
 let accepted:Readonly<{sessionId:string;turnId:string;localTurnId:string}>|undefined
 const requireAccepted=(localTurnId:string)=>{
   const receipt=accepted
   if(receipt?.localTurnId!==localTurnId)throw Error('SMART_BID_AGENT_SSE_ACK_REQUIRED')
   return receipt
 }
 const acceptedFor=(localTurnId:string)=>{
   const receipt=accepted
   return receipt?.localTurnId===localTurnId?receipt:undefined
 }
 const host=ClassModelAgentAdapter.register({
   host:createAiAgentHost({turnCallbacks:createAiAgentTurnCallbacks({
    onAccepted:identity=>{accepted=identity},
   }),maxToolRounds:16}),
   alias:registrationId,moduleClass:SmartBidOperationModule,options:{
     moduleId:registrationId,instance:operationModule,rootClassName:registrationId,
     dtsClassModelManifestUrl:getDtsClassModelManifestUrl(),
     inputContract:Object.freeze({...defaultInputContract,toOrchestration:(commandInput:SmartBidOperationCommand)=>{
      const plan=defaultInputContract.toOrchestration(commandInput)
      const parameterText=canonicalSnapshotValue(commandInput)
      return Object.freeze({...plan,userMessage:`${plan.userMessage}\n\nSmartBid 参数上下文（只读）：\n${parameterText}`})
     }}),
   },
 })
 return Object.freeze({
   classModel,rootKind:'SmartBidOperationModule',operationModule,assertCurrent:current,
   async dispatch(inputCommand,signal){
     current()
     signal.throwIfAborted()
     assertScope(inputCommand)
     if(active)throw Error('SMART_BID_AGENT_DISPATCH_BUSY')
     const commandText=canonicalSnapshotValue(inputCommand)
     const command=structuredClone(inputCommand)
     const now=new Date().toISOString(),turnId=crypto.randomUUID()
     const reservation=reserve(command,signal)
     accepted=undefined
     const dispatch:ActiveDispatch={command,commandText,action:reservation.action,releaseIfUnadmitted:reservation.releaseIfUnadmitted}
     active=dispatch
     let unknownOutcome=false
     try{
       const inputDigest=await hashCanonicalSnapshotText(canonicalSnapshotValue(command.inputs))
       current()
       signal.throwIfAborted()
       reservation.action.assertCurrent()
       let transportError:string|undefined
       try {
         await host.run(registrationId,command,{turn:{
           turnId,seq:1,baseRevision:-1,queuedAt:now,startedAt:now,maxParallelTurns:1,
         },signal})
       } catch (error) {
         if(acceptedFor(turnId)===undefined)throw error
         transportError=error instanceof Error?error.message:String(error)
       }
       const receipt=dispatch.receipt
       if(transportError===undefined||receipt!==undefined)current()
       const ack=requireAccepted(turnId)
       unknownOutcome=receipt===undefined&&transportError!==undefined
       const action=receipt===undefined
         ? {state:unknownOutcome?'SSE_UNKNOWN' as const:'NO_ACTION_RECEIPT' as const,dispatched:false}
         : {state:'ACTION_APPLIED' as const,dispatched:true,actionReceipt:receipt}
       return Object.freeze({
         operationId:command.operationId,requestKey:command.requestKey,parameters:command,inputDigest,
         outcome:Object.freeze({sessionId:ack.sessionId,turnId:ack.turnId,transport:'SSE' as const,...action,
           ...(transportError===undefined?{}:{error:transportError})}),
       })
     }finally{
       if(!unknownOutcome)dispatch.releaseIfUnadmitted()
       if(active===dispatch)active=undefined
       accepted=undefined
     }
   },
 })
}
