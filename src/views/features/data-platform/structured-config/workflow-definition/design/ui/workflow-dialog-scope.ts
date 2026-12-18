/**
 * @module app:views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-dialog-scope
 * 职责：捕获工作流弹窗所属的数据集、流程、节点和请求范围。
 * 边界：检查宿主存活、应用及会话一致性，不授予操作资格。
 * AI用途：在异步节点操作前后复核原弹窗和请求范围，拒绝过期操作。
 */
import type {DataSet} from '@spark-appworks/spark-data'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'

/** 固定工作流、节点和数据集，以当前宿主状态和可选资格检查核验弹窗命令。 */
type WorkflowDialogScopeInput=Readonly<{
  dataSet:DataSet
  workflowId:string
  nodeId:string
  getDataSet:()=>DataSet
  getWorkflowId:()=>string
  getNodeId:()=>string
  isActive:()=>boolean
  isOpen?:()=>boolean
  isEligible?:()=>boolean
  assertExtra?:()=>void
  message:string
}>

/** Capture one mounted workflow-dialog target and request scope for its SPARK Data command. */
export function captureWorkflowDialogScope(input:WorkflowDialogScopeInput):()=>void{
  const scope=lowcodeApi.readRequestScope()
  return ()=>{
    const current=lowcodeApi.readRequestScope()
    if(!input.isActive()||input.isOpen?.()===false||input.isEligible?.()===false
      ||input.getDataSet()!==input.dataSet||input.getWorkflowId()!==input.workflowId||input.getNodeId()!==input.nodeId
      ||current.token!==scope.token||current.headers['X-AppId']!==scope.headers['X-AppId']){
      throw Error(input.message)
    }
    input.assertExtra?.()
  }
}
