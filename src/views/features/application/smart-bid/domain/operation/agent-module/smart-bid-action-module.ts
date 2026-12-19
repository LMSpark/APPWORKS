/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/smart-bid-action-module
 * 职责：为 47 个 SmartBid 业务模型公开同一套当前 PageRuntime 动作执行合同。
 * 边界：不建立动作注册表；模型类的方法名和源码声明由 ClassModel 编译器自动投影。
 * AI用途：使用方法绑定的动作号和原请求键匹配执行结果。
 */
import {createSmartBidCommand} from './smart-bid-command'
import type {JsonParams,JsonValue} from '@spark-appworks/spark-json-document'

/** 一个正式业务动作的固定调用输入；operationId 由公开方法绑定，调用方不能替换。 */
export type SmartBidActionRequest=Readonly<{
 /** 定位原始业务登记的标识。 */
 registrationId:string;
   /** 区分同一业务模块中并行办理的实例。 */
   businessInstanceId:string;
   /** 将处理结果限定在发起任务的运行实例。 */
   runtimeInstanceId:string;
   /** 用于关联本次请求、回执和独立复核的正式键。 */
   requestKey:string;
     /** 本次任务提供给智能助手的业务指令。 */
     prompt:string;
     /** 任务声明接收的实际输入。 */
     inputs:JsonParams
}>

/** 模型公开方法的统一结果；outcome 由当前原 owner 提供，不解释业务成功。 */
export type SmartBidActionResult=Readonly<{
 /** 关联本轮操作及返回结果的标识。 */
 operationId:string;
   /** 用于关联本次请求、回执和独立复核的正式键。 */
   requestKey:string;
     /** 记录该项核验或处理的实际结论。 */
     outcome:JsonValue
}>

/** 当前 PageRuntime 可信 owner；每次调用核本次场景、业务对象、权限、版本与原请求。 */
export type SmartBidActionExecutor=(input:SmartBidActionRequest&Readonly<{operationId:string}>)=>Promise<JsonValue>

export async function executeSmartBidAction(execute:SmartBidActionExecutor,operationId:string,input:SmartBidActionRequest)
:Promise<SmartBidActionResult>{
 const required=[operationId,input.registrationId,input.businessInstanceId,input.runtimeInstanceId,input.requestKey,input.prompt]
 if(required.some(value=>!value.trim()))throw Error('SMART_BID_ACTION_SCOPE')
 const command=createSmartBidCommand({...input,operationId},{
  businessInstanceId:input.businessInstanceId,requireIdentity:true,inputError:'SMART_BID_ACTION_SCOPE',
 })
 const outcome=await execute(command)
 return Object.freeze({operationId,requestKey:command.requestKey,outcome})
}
