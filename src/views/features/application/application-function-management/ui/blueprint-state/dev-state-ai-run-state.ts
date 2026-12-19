/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state
 * 职责：项目蓝图页的 AI 运行状态：页面设计 AI 适配器与运行代次、工具审批桥及待审批展示项、项目策划文档导入的 UI 状态与时间线，以及审批的允许/拒绝/中止决定。
 * 边界：只持有 Vue ref 与 AI 运行适配器；不发起 AI 运行（见 dev-state-ai-workflows.ts）、不读写蓝图或工具文件。
 * AI用途：排查工具审批弹窗、页面设计 AI 运行中状态或项目策划导入时间线时，用本模块定位。
 */
import { computed, ref } from 'vue'
import { createAiRunAdapter, createAiToolApprovalBridge } from '@spark-appworks/spark-app'
import type { AiRunTimelineEvent } from '@spark-appworks/spark-app'
import type { ToolApprovalDisplayItem } from '@spark-appworks/spark-component'
import type { StatusMessage } from './dev-state-shared'
import { toToolApprovalDisplayItem } from './dev-state-ai-tool-display'

/** 向页面设计和策划导入的审批流程提供工作区状态提示入口。 */
export type DevStateAiRunStateOptions = Readonly<{
  /** 向当前工作区追加有类别的进度消息。 */
  addStatus: (text: string, type?: StatusMessage['type']) => void
}>

export function createDevStateAiRunState(options: DevStateAiRunStateOptions) {
  const { addStatus } = options
  // ── SPARK AI tool approval bridge + pageDesign entry ──
  const pageDesignAiAdapter = createAiRunAdapter()
  const pageDesignAiRunning = ref(false)
  // 同一应用可同时打开多个工作台，桥内序号只在当前工作台唯一。
  const aiToolApprovals = createAiToolApprovalBridge({
    idFactory: { createId: (_, sequence) => `tool-approval:${crypto.randomUUID()}:${sequence}` },
  })
  const aiToolApprovalRevision = ref(0)
  const aiToolApprovalPending = computed<readonly ToolApprovalDisplayItem[]>(() => {
    void aiToolApprovalRevision.value
    return aiToolApprovals.listPending().map(toToolApprovalDisplayItem)
  })

  aiToolApprovals.subscribe(() => {
    aiToolApprovalRevision.value += 1
  })

  // ── SPARK AI project planning document import ──
  const projectPlanningDocumentImportDialogVisible = ref(false)
  const projectPlanningDocumentUploading = ref(false)
  const projectPlanningAiRunning = ref(false)
  const projectPlanningDocumentFileName = ref('')
  const projectPlanningAttachmentRef = ref('')
  const projectPlanningAdapter = createAiRunAdapter()
  const projectPlanningAiRunRevision = ref(0)
  const projectPlanningAiTimeline = computed<readonly AiRunTimelineEvent[]>(() => {
    void projectPlanningAiRunRevision.value
    return projectPlanningAdapter.snapshot().timeline.slice(-8).reverse()
  })

  projectPlanningAdapter.subscribe(() => {
    projectPlanningAiRunRevision.value += 1
  })

  function approveAiTool(requestId: string): void {
    if (!aiToolApprovals.decide(requestId, { status: 'allow' })) return
    addStatus('AI 工具调用已允许', 'info')
  }

  function rejectAiTool(requestId: string, reason: string): void {
    const normalizedReason = reason.trim()
    if (!aiToolApprovals.decide(requestId, {
      status: 'reject',
      reason: normalizedReason || '用户拒绝工具调用',
      fix: '请根据用户拒绝原因调整方案；必要时先询问用户。',
    })) return
    addStatus('AI 工具调用已拒绝', 'warning')
  }

  function abortAiTool(requestId: string, reason: string): void {
    const normalizedReason = reason.trim()
    if (!aiToolApprovals.decide(requestId, {
      status: 'abort',
      reason: normalizedReason || '用户中止工具调用',
    })) return
    addStatus('AI 工具调用已中止', 'warning')
  }

  return {
    pageDesignAiAdapter,
    aiToolApprovals,
    pageDesignAiRunning,
    aiToolApprovalPending,
    projectPlanningDocumentImportDialogVisible,
    projectPlanningDocumentUploading,
    projectPlanningAiRunning,
    projectPlanningDocumentFileName,
    projectPlanningAttachmentRef,
    projectPlanningAdapter,
    projectPlanningAiRunRevision,
    projectPlanningAiTimeline,
    approveAiTool,
    rejectAiTool,
    abortAiTool,
  }
}
