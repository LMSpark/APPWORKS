/**
 * @module @spark-appworks/spark-component:ai/components/session/SessionStreamView/SessionStreamView.props
 * 职责：声明会话条目序列、流式接收状态、推理状态和空列表提示。
 * 边界：条目顺序由提供方确定。
 * AI用途：给消息流配置进行中标识和无内容提示。
 */
import type { StreamDisplayEntry } from '../../../types'

/** 按顺序展示会话条目，同时标明当前是否仍在接收内容或推理。 */
export type SessionStreamViewProps = Readonly<{
  /** 流式显示条目数组：每条包含文本增量、推理过程或工具调用结果。 */
  entries: readonly StreamDisplayEntry[]
  /** AI 是否正在流式输出文本增量。 */
  isStreaming: boolean
  /** AI 是否正在输出推理过程（如 chain-of-thought）。 */
  isReasoning: boolean
  /** 无条目时的占位提示文本。 */
  emptyText?: string
}>
