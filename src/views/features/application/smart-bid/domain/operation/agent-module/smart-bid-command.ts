/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/smart-bid-command
 * 职责：统一 SmartBid 动作命令的 scope、JSON inputs 与稳定身份封装。
 * 边界：不解析 owner、不执行 claim/dispatch、不决定 receipt；只构造同一命令合同。
 * AI用途：核对提交范围及回执回显的命令字段。
 */
import {coerceStrictJsonValue} from '@spark-appworks/spark-json-document'
import {isRecord} from '@spark-appworks/spark-utils'
import {snapshotReferenceIdentity as identity} from '@/views/features/application/smart-bid/domain/content/references/snapshot-reference-values'
import {canonicalSnapshotValue} from '../../content/revision-snapshot-hash'
import type {SmartBidOperationCommand} from './smart-bid-operation-module'

/** 宿主固定的业务对象、可选注册与运行实例及校验选项。 */
type SmartBidCommandScope=Readonly<{
 /** 区分同一业务模块中并行办理的实例。 */
 businessInstanceId:string
 /** 定位原始业务登记的标识。 */
 registrationId?:string
 /** 将处理结果限定在发起任务的运行实例。 */
 runtimeInstanceId?:string
 /** 在执行前报告输入不满足的条件。 */
 inputError?:string
 /** 执行范围与预期目标不一致时的提示。 */
 scopeError?:string
 /** 在继续执行前核对必需的业务身份。 */
 requireIdentity?:boolean
}>

/** 从 route/action input 构造固定 scope 的命令；显式同名 scope 冲突直接拒绝。 */
export function createSmartBidCommand(value:unknown,scope:SmartBidCommandScope):SmartBidOperationCommand{
 if(!isRecord(value)||typeof value['operationId']!=='string'||typeof value['requestKey']!=='string'||
  typeof value['prompt']!=='string'||scope.requireIdentity===true&&
   (!identity(value['operationId'])||!identity(value['requestKey'])))
  throw Error(scope.inputError??'SMART_BID_COMMAND_INPUT_REQUIRED')
 const registrationId=scope.registrationId??value['registrationId']
 const businessInstanceId=scope.businessInstanceId
 const runtimeInstanceId=scope.runtimeInstanceId??value['runtimeInstanceId']
 if(typeof registrationId!=='string'||typeof runtimeInstanceId!=='string'||
  (Object.hasOwn(value,'registrationId')&&value['registrationId']!==registrationId)||
  (Object.hasOwn(value,'businessInstanceId')&&value['businessInstanceId']!==businessInstanceId)||
  (Object.hasOwn(value,'runtimeInstanceId')&&value['runtimeInstanceId']!==runtimeInstanceId))
  throw Error(scope.scopeError??'SMART_BID_COMMAND_SCOPE_REQUIRED')
 const inputs=coerceStrictJsonValue(value['inputs'])
 if(!isRecord(inputs))throw Error(scope.inputError??'SMART_BID_COMMAND_INPUT_REQUIRED')
 return Object.freeze({
  operationId:value['operationId'],registrationId,businessInstanceId,runtimeInstanceId,
  requestKey:value['requestKey'],prompt:value['prompt'],inputs,
 })
}

export const commandFields=[
 'operationId','registrationId','businessInstanceId','runtimeInstanceId','requestKey','prompt','inputs',
] as const

/** 办理方回显的命令字段必须与原提交一致，未回显的字段不补造。 */
export function conflictingReceiptField(receipt:Readonly<Record<string,unknown>>,command:SmartBidOperationCommand){
 return commandFields.find(field=>Object.hasOwn(receipt,field)&&
  canonicalSnapshotValue(receipt[field])!==canonicalSnapshotValue(command[field]))
}
