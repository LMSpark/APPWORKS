/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/smart-bid-operation-module
 * 职责：SmartBid 前端 Agent 的 ClassModel 根模块，将正式 action guide 编排为当前 PageRuntime owner 的一次工具执行。
 * 边界：不持久化业务状态、不解析低层 CRUD、不读取凭据；执行回调由可信宿主按当前 DataView/file/command owner 提供。
 * AI用途：区分直接命令和按模型方法办理，核对同次请求结果。
 */
import {coerceStrictJsonValue,type JsonParams,type JsonValue} from '@spark-appworks/spark-json-document'
import {isRecord} from '@spark-appworks/spark-utils'
import {executeSmartBidAction,type SmartBidActionRequest,type SmartBidActionResult} from './smart-bid-action-module'
import {resolveSmartBidModel} from './smart-bid-model-resolver'

/** 同次 Agent turn 固定的业务动作输入。 */
export type SmartBidOperationCommand=Readonly<{
 /** 关联本轮操作及返回结果的标识。 */
 operationId:string
 /** 定位原始业务登记的标识。 */
 registrationId:string
 /** 区分同一业务模块中并行办理的实例。 */
 businessInstanceId:string
 /** 将处理结果限定在发起任务的运行实例。 */
 runtimeInstanceId:string
 /** 用于关联本次请求、回执和独立复核的正式键。 */
 requestKey:string
 /** 本次任务提供给智能助手的业务指令。 */
 prompt:string
 /** 任务声明接收的实际输入。 */
 inputs:JsonParams
}>

/** 当前 PageRuntime owner 的一次权威执行结果；具体 owner 再补行、文件或命令回执。 */
export type SmartBidOperationResult=Readonly<{
 /** 关联本轮操作及返回结果的标识。 */
 operationId:string
 /** 用于关联本次请求、回执和独立复核的正式键。 */
 requestKey:string
 /** 记录该项核验或处理的实际结论。 */
 outcome:JsonValue
}>

/** 当前宿主根据已固定的命令返回原办理结果的回调。 */
type ExecuteOperation=(command:SmartBidOperationCommand)=>Promise<JsonValue>

/**
 * SmartBid 前端 Agent 根模块。
 * 公开方法由 ClassModel 编译器自动生成 tool schema；运行时 registration 仅绑定本次实例。
 */
export class SmartBidOperationModule {
 /** 绑定本次页面调用的可信执行器，根命令与模型方法共用该入口。 */
 constructor(private readonly executeOperation:ExecuteOperation){}

 /** 按正式 action guide 输入执行当前 PageRuntime 的原 owner，并返回原结果。 */
 public async dispatchOperation(command:SmartBidOperationCommand):Promise<SmartBidOperationResult>{
  const required=[command.operationId,command.registrationId,command.businessInstanceId,
   command.runtimeInstanceId,command.requestKey,command.prompt]
  if(required.some(value=>!value.trim())||Object.keys(command.inputs).some(key=>!key.trim()))
   throw Error('SMART_BID_OPERATION_SCOPE')
  return executeSmartBidAction(this.executeOperation,command.operationId,command)
 }

 /** 按生成 ClassModel 的 exact kind/actionName 解析到已编译模型方法，不建立第二套动作注册表。 */
 public async dispatchAction(command:Readonly<{
  kind:string;actionName:string;input:SmartBidActionRequest
 }>):Promise<SmartBidActionResult>{
  if(!command.kind.trim()||command.kind!==command.kind.trim()||!command.actionName.trim()||
   command.actionName!==command.actionName.trim())throw Error('SMART_BID_MODEL_ACTION_REQUIRED')
  const model=resolveSmartBidModel(command.kind,async input=>this.executeOperation(input))
  const descriptor=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(model),command.actionName)
  const method:unknown=descriptor?.value
  if(typeof method!=='function')throw Error('SMART_BID_MODEL_ACTION_UNAVAILABLE')
  const result:unknown=await Reflect.apply(method,model,[command.input])
  if(!isRecord(result)||typeof result['operationId']!=='string'||typeof result['requestKey']!=='string'||
   !Object.hasOwn(result,'outcome'))throw Error('SMART_BID_MODEL_ACTION_RESULT_INVALID')
  const outcome=coerceStrictJsonValue(result['outcome'])
  if(outcome===undefined)throw Error('SMART_BID_MODEL_ACTION_RESULT_INVALID')
  return Object.freeze({
   operationId:result['operationId'],requestKey:result['requestKey'],
   outcome,
  })
 }
}
