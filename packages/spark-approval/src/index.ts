/**
 * @module @spark-appworks/spark-approval:index
 * 职责：审批办理的分支、候选人、人数及后继条件。
 * 边界：桌面、移动端和命令共同核对同一原查询，禁止从候选范围推断任务审批权。
 * AI用途：先核候选和人数，派发前复核原查询。
 */
export {readStepHandover,readApprovalStepCode,readStepDecision,type ApprovalHandoverRow,type ApprovalHandoverScope,type ApprovalHandover} from './step-handover'
export {readCanAutoSubmitAfter} from './flow-run-auto-submit'
export {parseFlowRunExecUsers} from './flow-run-exec-users'
export {parseFlowRunHandleNodeOptions, readFlowRunAllowForceBack, assertFlowRunCurrentNode, readFlowRunAllowCreator, readFlowRunBackTargets, readFlowRunForceTargets, assertFlowRunReturn, readFlowRunNextTargets, assertFlowRunBranches} from './flow-run-handle-options'
export {captureFlowRunBranches, compareFlowRunSuccessors, type ApprovalSuccessor, type ApprovalSuccessorOutcome} from './input/branches'
export {captureHandlingPeople} from './input/handling-people'
export {captureWorkflowUserSelection} from './input/user-selection'
