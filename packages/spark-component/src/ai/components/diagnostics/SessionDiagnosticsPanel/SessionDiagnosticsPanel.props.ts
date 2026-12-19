/**
 * @module @spark-appworks/spark-component:ai/components/diagnostics/SessionDiagnosticsPanel/SessionDiagnosticsPanel.props
 * 职责：指定会话诊断面板接收的统计摘要、问题明细和加载状态。
 * 边界：加载标志独立于诊断结果。
 * AI用途：准备诊断面板数据时核对空摘要和加载中的区别。
 */
import type { SessionDiagnosticsData } from '../../../types'

/** 给会话诊断面板提供本次诊断数据和加载状态。 */
export type SessionDiagnosticsPanelProps = Readonly<{
  /** 诊断数据投影（永远非 null，由外部 runtime 生成）；loading 期间内容可能不完整 */
  data: SessionDiagnosticsData
  /** 诊断数据仍在加载或刷新中；true 时 UI 应显示加载指示器，data 仍可用但不完整 */
  loading?: boolean
}>
