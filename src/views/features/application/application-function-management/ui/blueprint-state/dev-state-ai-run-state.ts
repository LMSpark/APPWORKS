/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state
 * 职责：项目蓝图页的 AI 运行状态：页面设计 AI 适配器与运行代次、工具审批桥及待审批展示项、项目策划文档导入的 UI 状态与时间线，以及审批的允许/拒绝/中止决定。
 * 边界：只持有 Vue ref 与 AI 运行适配器；不发起 AI 运行（见 dev-state-ai-workflows.ts）、不读写蓝图或工具文件。
 * AI用途：排查工具审批弹窗、页面设计 AI 运行中状态或项目策划导入时间线时，用本模块定位。
 */
import { computed, ref, shallowRef } from 'vue'
import type { AgentToolReceipt } from '@/services/ai/ai-turn-bridge'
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

/** 核验跟随原工作区存活，关闭再打开窗口必须重新检查本次会话。 */
export function createPlanningToolChecks(currentDialog: () => number | undefined) {
  type ToolCheck = Readonly<{source:string; detail:string; checking:boolean; check:()=>Promise<void>}>
  const planningToolChecks = shallowRef<readonly ToolCheck[]>([])
  function releaseToolChecks():void {
    planningToolChecks.value = []
  }

  function retainToolCheck(review: AgentToolReceipt):void {
    const source = `服务会话 ${review.sessionId} · 受理轮次 ${review.acceptedTurnId} · 工具轮次 ${review.pendingTurnId}`
    if (planningToolChecks.value.some(row=>row.source===source)) return
    const current = () => planningToolChecks.value.find(row=>row.check===check)
    const update = (detail:string,checking:boolean) => {
      planningToolChecks.value = planningToolChecks.value.map(row=>row.check===check ? {...row,detail,checking} : row)
    }
    async function check():Promise<void> {
      const item = current()
      const dialog = currentDialog()
      if (!item || item.checking || dialog === undefined) return
      update('正在核对原会话…',true)
      let detail = '未能核实原会话，请核对当前身份与读取权限。勿重发。'
      try {
        const items = await review.inspect()
        const labels = {recorded:'消息已记录',conflict:'同号内容或名称冲突',unconfirmed:'未确认'} as const
        const results = items.map(row=>`${row.toolName}（${row.toolCallId}）${labels[row.status]}`).join('，')
        detail = `${results}。仅核工具消息，生成及蓝图保存结果请分别核对。勿重发。`
      } catch {
        // 不能将服务的异常正文带入工作区；保留入口供同一人重查。
      } finally {
        if (current()) update(dialog === currentDialog() ? detail : '窗口已变化，请重新核对原工具消息。',false)
      }
    }
    planningToolChecks.value = [...planningToolChecks.value,{source,detail:'工具回执待核，请勿重发。',checking:false,check}]
  }
  return {planningToolChecks, retainToolCheck, releaseToolChecks}
}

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
