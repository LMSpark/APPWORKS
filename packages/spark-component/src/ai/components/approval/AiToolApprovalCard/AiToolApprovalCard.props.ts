/**
 * @module @spark-appworks/spark-component:ai/components/approval/AiToolApprovalCard/AiToolApprovalCard.props
 * 职责：声明单项工具审批所需的请求信息以及允许、拒绝和中止事件。
 * 边界：事件携带原请求标识，由宿主处理决定。
 * AI用途：核对哪些操作需要连同原因一起回传。
 */
import type { ToolApprovalDisplayItem } from '../../../types'

/** 向单张审批卡片提供待用户核对的工具调用请求。 */
export type AiToolApprovalCardProps = Readonly<{
  /** 待审批的工具调用请求，包含工具名、参数摘要和风险描述。 */
  request: ToolApprovalDisplayItem
}>

/** 审批卡向宿主报告允许、拒绝或中止的事件参数，按请求 ID 关联本次操作，拒绝时附原因。 */
export type AiToolApprovalCardEmits = Readonly<{
  /** 用户批准执行该工具调用；参数为工具调用的唯一标识。 */
  allow: [id: string]
  /** 用户拒绝执行该工具调用；参数为工具调用 ID 和拒绝原因。 */
  reject: [id: string, reason: string]
  /** 用户中止该工具调用（如超时自动中止）；参数为工具调用 ID 和中止原因。 */
  abort: [id: string, reason: string]
}>
