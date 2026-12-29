/**
 * @module @spark-appworks/spark-process:index
 * 职责：技术工作流连线与输入路径校验、图文件排版及审批布局投影。
 * 边界：不持有正式定义、授权、流程实例和审批结果。
 * AI用途：按来源选择技术工作流严格编辑或审批图历史兼容入口。
 */
export {ApprovalLayout, type FlowDesignGraphLayout, type FlowDesignLayoutOverride} from './approval-layout'
export {assertWorkflowConnection, workflowInputAncestors, workflowExecutionOrder, type WorkflowLink} from './workflow-graph'
export {reconcileWorkflowReceipts} from './workflow-receipts'
export {WorkflowLayoutDocument} from './workflow-layout-document'

export {readWorkflowHistoryPage, selectWorkflowHandoff, readWorkflowEvent, readRecordedWorkflowEvent, selectWorkflowEventExecution, readWorkflowStart, readWorkflowInstance, selectWorkflowRun} from './instance'

export {createWorkflowRunSequence,type WorkflowTrigger} from './run-sequence'
export {prepareWorkflowRun,readWorkflowOutput,type WorkflowBusinessRow,type WorkflowRunTarget} from './run'

export {prepareWorkflowDraft,readWorkflowDisabled,readWorkflowDraft} from './definition'
