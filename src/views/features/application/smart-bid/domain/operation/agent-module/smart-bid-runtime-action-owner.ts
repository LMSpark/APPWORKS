/**
 * @module app:views/features/application/smart-bid/domain/operation/agent-module/smart-bid-runtime-action-owner
 * 职责：把已生成的 SmartBid 动作提交到当前 PageRuntime 中显式声明的单一命令视图。
 * 边界：只接受完整动作输入；不推断模型视图、不把普通 CRUD 当业务命令、不创建后端协议。
 * AI用途：确认唯一命令视图可提交并追踪原视图的办理结果。
 */
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {RequestState,submitDataSetCommand} from '@spark-appworks/spark-data'
import {coerceStrictJsonValue} from '@spark-appworks/spark-json-document'
import {commandFields,conflictingReceiptField} from './smart-bid-command'
import type {SmartBidActionExecutor} from './smart-bid-action-module'

/** 当前运行实例用于定位场景命令视图的执行上下文。 */
type RuntimeOwner=Readonly<{
  /** 在当前页面调用内解析场景和视图的运行实例。 */
  runtime:Pick<PageRuntime,'getDataSet'|'destroyed'|'isLoaded'>;
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId:string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

function resolveActionView(source:RuntimeOwner){
  source.assertCurrent()
  const runtime=source.runtime
  if(runtime.destroyed||!runtime.isLoaded)throw Error('SMART_BID_ACTION_OWNER_STALE')
  const dataSet=runtime.getDataSet(source.scenarioId)
  if(dataSet?.scenarioId!==source.scenarioId)throw Error('SMART_BID_ACTION_OWNER_SCENARIO')
  const candidates=Object.values(dataSet.tables).flatMap(table=>{
   if(table.resourceType!=='command')return []
   return Object.values(table.views).filter(view=>commandFields.every(field=>view.columns.some(column=>column.name===field))&&
    !view.columns.some(column=>column.name==='turnId'||column.name==='state'))
  })
  if(candidates.length!==1)throw Error(`SMART_BID_ACTION_COMMAND_REQUIRED: ${candidates.length}`)
  const view=candidates[0]
  if(!view||view.destroyed||view.dataSet!==dataSet)throw Error('SMART_BID_ACTION_OWNER_STALE')
  if(view.hasUnconfirmedSave)throw Error('SMART_BID_ACTION_OWNER_UNCONFIRMED')
  if(!view.hasQueryExecutorBinding()||view.requestState!==RequestState.Loaded||view.addActionState()!=='enabled')
   throw Error('SMART_BID_ACTION_OWNER_NOT_READY')
  return {dataSet,view}
}

/** 开轮前固定唯一可提交的原命令视图。取消只阻止尚未进入保存的命令，已开始的保存沿原 owner 结算。 */
export function prepareSmartBidRuntimeAction(
 source:RuntimeOwner,
 signal?:AbortSignal,
 onOwnerAdmitted?:()=>void,
){
 const {dataSet,view}=resolveActionView(source)
 const assertCurrent=()=>{
  if(view.destroyed||view.dataSet!==dataSet||resolveActionView(source).view!==view)
   throw Error('SMART_BID_ACTION_OWNER_STALE')
 }
 const execute:SmartBidActionExecutor=async input=>{
  const submitted=structuredClone(input)
  try{
   const receipt=await submitDataSetCommand(view,{...submitted},{
    assertCurrent,
    ...(signal===undefined?{}:{signal}),
    ...(onOwnerAdmitted===undefined?{}:{onOwnerAdmitted}),
   })
   source.assertCurrent()
   const mismatch=conflictingReceiptField(receipt,submitted)
   if(mismatch)throw Error(`SMART_BID_ACTION_RECEIPT_CONFLICT: ${mismatch}`)
   const outcome=coerceStrictJsonValue(Object.fromEntries(Object.entries(receipt).filter(([field])=>field!=='_pk')))
   if(outcome===undefined)throw Error('SMART_BID_ACTION_RECEIPT_INVALID')
   return outcome
  }catch(error){
   source.assertCurrent()
   throw error
  }
 }
 return Object.freeze({assertCurrent,execute})
}
