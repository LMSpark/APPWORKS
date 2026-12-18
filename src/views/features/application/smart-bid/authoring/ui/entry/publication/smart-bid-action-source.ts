/**
 * @module app:views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-action-source
 * 职责：把已核请求交给本次 PageRuntime 唯一显式的 SmartBid command owner，消费原命令回执。
 * 边界：复用场景绑定，不创建命令视图。流结束只证明轮次完成，动作确认仍须原业务回执。
 * AI用途：用入口指定场景绑定命令，核对实际派发和动作回执，结果不明时回查原请求。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {JsonValue} from '@spark-appworks/spark-json-document'
import {isRecord} from '@spark-appworks/spark-utils'
import {createSmartBidCommand} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-command'
import {createSmartBidAgentDispatcher} from '@/views/features/application/smart-bid/domain/operation/agent-module/smart-bid-agent-dispatch'

/** 指定本次操作、原请求键、提示及交给命令校验的业务输入。 */
export type SmartBidPageAction=Readonly<{
 /** 本次页面允许办理的操作编号。 */
 operationId:string
 /** 固定本次办理的原请求键，用于核验回执。 */
 requestKey:string
 /** 向作业模块说明办理意图，不能替代操作编号和输入。 */
 prompt:string
 /** 交给原命令合同逐项校验的业务参数。 */
 inputs:unknown
}>

/** 在当前项目及蓝图场景中派发动作，返回经核实的业务结果。 */
export type SmartBidPageActionSubmit=(action:SmartBidPageAction,signal?:AbortSignal)=>Promise<JsonValue>

/** 从已核蓝图入口取得业务项目和动作场景，伙伴场景不参与命令选择。 */
type SmartBidActionScope=Readonly<{
 /** 正式入口选定的标书业务项目。 */
 projectId:string
 /** 蓝图绑定的命令场景，须与本次运行实例一致。 */
 scenarioId:string
 /** 派发前和收到结果后复核原会话及绑定。 */
 assertCurrent:()=>void
}>

export function createSmartBidPageActionSubmit(runtime:PageRuntime,scope:SmartBidActionScope)
:SmartBidPageActionSubmit{
 const {projectId,scenarioId,assertCurrent}=scope
 const {scenarioIds,mainScenarioId}=runtime.call
 if(!scenarioIds.includes(scenarioId)||(mainScenarioId===undefined?scenarioIds.length!==1:mainScenarioId!==scenarioId))
  throw Error('SMART_BID_PAGE_ACTION_SCENARIO_CONFLICT')
 const agent=createSmartBidAgentDispatcher({runtime,scenarioId,projectId,assertCurrent})
 return async (action,signal=new AbortController().signal)=>{
  assertCurrent()
  const command=createSmartBidCommand(action,{
   registrationId:'SmartBidOperationModule',businessInstanceId:projectId,runtimeInstanceId:runtime.call.instanceId,
   inputError:'SMART_BID_PAGE_ACTION_INPUT_REQUIRED',
  })
  const outcome=await agent.dispatch(command,signal)
  assertCurrent()
  const result=outcome.outcome
  if(!isRecord(result)||result['state']!=='ACTION_APPLIED'||result['dispatched']!==true||!isRecord(result['actionReceipt'])){
   const interrupted=isRecord(result)&&result['state']==='SSE_UNKNOWN'
   throw Error(interrupted?'工具回传中断，原业务结果待核验':'当前没有原业务回执，请核验原请求')
  }
  return result
 }
}

export function withSmartBidPageActionSubmit<Sources extends object>(
 options:Readonly<{runtime:PageRuntime;scope:SmartBidActionScope;sources:Sources}>,
):Sources&Readonly<{submitAction:SmartBidPageActionSubmit}>{
 const {runtime,scope,sources}=options
 return Object.freeze({...sources,submitAction:createSmartBidPageActionSubmit(runtime,scope)})
}
