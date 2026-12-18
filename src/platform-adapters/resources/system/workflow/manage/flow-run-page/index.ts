/**
 * @module app:platform-adapters/resources/system/workflow/manage/flow-run-page/index
 * 职责：导出流程办理客户端、页面准备与后继判断函数。
 * 边界：提供现有办理能力，不新建命令或查询状态。
 * AI用途：从正式办理入口准备运行页，分别使用表单与步骤检查。
 */
export {
  createFlowRunPageClient,
  FlowRunPageClient,
  type FlowRunBackParams,
  type FlowRunHandleOptionParams,
  type FlowRunPageClientOptions,
  type FlowRunSubmitNode,
  type FlowRunSubmitParams,
} from './flow-run-page-client'
export {
  buildAppendUserContext,
  captureFlowWorkbenchInstance,
  prepareFlowRunPage,
  type FlowRunFormRecord,
  type FlowRunPreparedPage,
  type PrepareFlowRunPageCommand,
} from './flow-run-page-runtime'
export {readCanAutoSubmitAfter} from './flow-run-auto-submit'