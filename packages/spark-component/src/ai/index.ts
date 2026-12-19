/**
 * @module @spark-appworks/spark-component:ai/index
 * 职责：汇总工具审批、会话轨迹、智能助手面板和数据录入组件的导出。
 * 边界：提供界面入口，任务编排与工具执行交给宿主。
 * AI用途：选择展示会话或收集审批决定的组件和配套类型。
 */
// ── 组件 ──
export { default as AiSessionTracePanel } from './components/diagnostics/AiSessionTracePanel/AiSessionTracePanel.vue'
export { default as AiToolApprovalCard } from './components/approval/AiToolApprovalCard/AiToolApprovalCard.vue'
export { default as AiToolApprovalPanel } from './components/approval/AiToolApprovalPanel/AiToolApprovalPanel.vue'
export { default as SparkAgentPanel } from './components/SparkAgentPanel/SparkAgentPanel.vue'
export { default as SparkAiDataEntry } from './components/SparkAiDataEntry/SparkAiDataEntry.vue'
export { AI_DATA_ENTRY_HOST } from './data-entry-host-capability'

// ── composables ──

// ── 组件 Props 类型 ──
export type { AiSessionTracePanelProps } from './components/diagnostics/AiSessionTracePanel/AiSessionTracePanel.props'
export type { SessionStreamViewProps } from './components/session/SessionStreamView/SessionStreamView.props'
export type { SessionChatBubbleProps } from './components/session/SessionChatBubble/SessionChatBubble.props'
export type { SessionReasoningBlockProps } from './components/session/SessionReasoningBlock/SessionReasoningBlock.props'
export type { SessionToolCallCardProps } from './components/session/SessionToolCallCard/SessionToolCallCard.props'
export type { SessionDiagnosticsPanelProps } from './components/diagnostics/SessionDiagnosticsPanel/SessionDiagnosticsPanel.props'
export type { AiToolApprovalCardProps, AiToolApprovalCardEmits } from './components/approval/AiToolApprovalCard/AiToolApprovalCard.props'
export type { AiToolApprovalPanelProps } from './components/approval/AiToolApprovalPanel/AiToolApprovalPanel.props'
export type { SparkAgentPanelProps } from './components/SparkAgentPanel/SparkAgentPanel.props'
export type { SparkAiDataEntryProps } from './components/SparkAiDataEntry/SparkAiDataEntry.props'
export type {
  AiDataEntryAttachment,
  AiDataEntryHostCapability,
  AiDataEntrySessionSurface,
} from './data-entry-host-capability'

// ── composable 类型 ──

// ── 领域类型（SSOT） ──
export type {
  StreamDisplayEntry,
  ToolCallDisplayItem,
  ReasoningDisplayItem,
  SessionDiagnosticsData,
  SessionDiagnosticIssue,
  SparkAgentTimelineEvent,
  ToolApprovalDisplayItem,
} from './types'
