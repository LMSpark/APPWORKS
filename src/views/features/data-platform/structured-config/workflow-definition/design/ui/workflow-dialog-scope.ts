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
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet:DataSet
  /** 定位当前执行或设计所依据的工作流定义。 */
  workflowId:string
  /** 在当前规则或工作流图中定位目标节点。 */
  nodeId:string
  /** 取得本次工作流编辑使用的空间实例。 */
  getDataSet:()=>DataSet
  /** 读取当前对话框关联的工作流标识。 */
  getWorkflowId:()=>string
  /** 取得当前工作流节点的原始标识。 */
  getNodeId:()=>string
  /** 核对页面调用是否仍然有效。 */
  isActive:()=>boolean
  /** 检查目标对话框是否仍然打开。 */
  isOpen?:()=>boolean
  /** 检查当前选择是否满足操作条件。 */
  isEligible?:()=>boolean
  /** 核对调用方为本次操作声明的额外条件。 */
  assertExtra?:()=>void
  /** 向调用方说明当前处理结果或阻断原因。 */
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
