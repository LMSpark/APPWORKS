/**
 * @module @spark-appworks/spark-component:ai/components/diagnostics/AiSessionTracePanel/AiSessionTracePanel.props
 * 职责：声明会话轨迹面板的流式条目、生成状态、诊断摘要及展示尺寸。
 * 边界：即使没有消息也须提供诊断数据。
 * AI用途：区分只有诊断结果与完全无内容的输入。
 */
import type { StreamDisplayEntry, SessionDiagnosticsData } from '../../../types'

/**
 * 将会话流条目与诊断结果传入轨迹面板，可同时标记流式接收和推理状态。
 */
export type AiSessionTracePanelProps = Readonly<{
  /** 外部 AI runtime 传入的 live 流展示条目。 */
  entries: readonly StreamDisplayEntry[]
  /** 是否正在接收流式增量。 */
  isStreaming: boolean
  /** 是否正在接收推理文本。 */
  isReasoning: boolean
  /** 外部诊断投影（永远有值，含空摘要）。 */
  diagnostics: SessionDiagnosticsData
  /** 面板高度 CSS 值，默认 '100%'。 */
  height?: string
  /** 无 live entries 且诊断投影为空时的占位文本。 */
  emptyText?: string
}>
