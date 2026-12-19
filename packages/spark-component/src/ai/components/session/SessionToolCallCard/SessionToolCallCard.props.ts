/**
 * @module @spark-appworks/spark-component:ai/components/session/SessionToolCallCard/SessionToolCallCard.props
 * 职责：声明工具调用卡片所需的单次调用展示数据。
 * 边界：展示数据与审批请求分开传递。
 * AI用途：组织工具参数预览和结果摘要的输入。
 */
import type { ToolCallDisplayItem } from '../../../types'

/** 向会话卡片传入单次工具调用的展示信息。 */
export type SessionToolCallCardProps = Readonly<{
  /** 当前要展示的工具调用条目，包含工具名、参数预览、调用状态、耗时等渲染所需的投影数据 */
  toolCall: ToolCallDisplayItem
}>
