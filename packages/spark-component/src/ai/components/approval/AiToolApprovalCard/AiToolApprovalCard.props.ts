/**
 * @module @spark-appworks/spark-component:ai/components/approval/AiToolApprovalCard/AiToolApprovalCard.props
 * 职责：维护 @spark-appworks/spark-component 中 ai/components/AiToolApprovalCard.props 的模块能力，围绕 AiToolApprovalCardProps、AiToolApprovalCardEmits 提供稳定的公开契约。
 * 边界：只覆盖当前模块职责，不把相邻包、运行时副作用或业务配置混入同一语义入口。
 * AI用途：需要定位 ai/components/AiToolApprovalCard.props 的声明、导出和使用边界时，从本模块开始。
 */
import type { ToolApprovalDisplayItem } from '../../../types'

/** Ai Tool Approval Card Props 的属性契约。 */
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
