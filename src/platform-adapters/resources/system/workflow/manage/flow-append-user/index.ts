/**
 * @module app:platform-adapters/resources/system/workflow/manage/flow-append-user/index
 * 职责：提供追加办理人所需的原步骤上下文和规范化入口。
 * 边界：此入口仅导出上下文与规范化函数，不发起候选查询或追加。
 * AI用途：跨模块传递加签上下文时复用正式字段约定。
 */
export {
  normalizeFlowAppendUserContext,
  type FlowAppendUserContext,
} from './flow-append-user-records'
