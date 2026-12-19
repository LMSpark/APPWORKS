/**
 * @module @spark-appworks/spark-component:ai/components/approval/AiToolApprovalPanel/AiToolApprovalPanel.props
 * 职责：约定待审批请求列表及无待办时的提示文字。
 * 边界：列表由调用方提供，面板不维护审批队列。
 * AI用途：向面板传入当前仍待处理的工具调用。
 */
import type { ToolApprovalDisplayItem } from '../../../types'

/** 展示待审批的工具调用列表，并指定无待办时的提示。 */
export type AiToolApprovalPanelProps = Readonly<{
  /** 当前等待用户审批的工具调用列表；用户 allow/reject/abort 后由消费方从数组中移除对应项 */
  pending: readonly ToolApprovalDisplayItem[]
  /** 无待审批项时的占位文案，未设置时使用组件默认文案 */
  emptyText?: string
}>
