/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state
 * 职责：项目蓝图页的 AI 运行状态：页面设计 AI 适配器与运行代次、工具审批桥及待审批展示项、项目策划文档导入的 UI 状态与时间线，以及审批的允许/拒绝/中止决定。
 * 边界：只持有 Vue ref 与 AI 运行适配器；不发起 AI 运行（见 dev-state-ai-workflows.ts）、不读写蓝图或工具文件。
 * AI用途：排查工具审批弹窗、页面设计 AI 运行中状态或项目策划导入时间线时，用本模块定位。
 */
import { computed, ref, shallowRef, watch, type ShallowRef } from 'vue'
import {canReleaseToolCheck,restorePlanningToolChecks} from '@/services/ai/ai-turn-bridge'
import type { PlanningToolReceipt } from '@/services/project-planning/project-planning-ai-runner'
import type { BlueprintOwnerSession } from '@/services/project/blueprint-owner-session'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { ProjectWorkspace } from '@spark-appworks/spark-project-model'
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

/** 仅项目实例持有未决的原次摘要，页面、登录客户端和业务正文不进入待核清单。 */
const pending = new WeakMap<ProjectWorkspace,ShallowRef<readonly PlanningToolReceipt[]>>()

function receipts(workspace:ProjectWorkspace) {
  const stored = pending.get(workspace)
  if (stored) return stored
  const entries = shallowRef<readonly PlanningToolReceipt[]>([])
  pending.set(workspace,entries)
  return entries
}

/** 回执可以迟于原页面释放。仅交接给发起项目，不借当前页改变归属。 */
export function retainPlanningToolCheck(workspace:ProjectWorkspace, review:PlanningToolReceipt):void {
  if (!review.available() || workspace.project.projectId!==review.projectId) return
  const entries = receipts(workspace)
  if (entries.value.some(item=>item.available() && item.requestId===review.requestId && item.sessionId===review.sessionId &&
    item.acceptedTurnId===review.acceptedTurnId && item.pendingTurnId===review.pendingTurnId)) return
  entries.value = [...entries.value.filter(item=>item.available()),review]
}

/** 新页面只提供当前窗口、项目和蓝图租约，不能从旧页面接收权限或草稿。 */
type PlanningCheckHost = Readonly<{
  /** 当前窗口关闭后不再接收查询结果。 */
  currentDialog:()=>number|undefined
  /** 只在本人登录下已取得的项目实例间交接。 */
  currentEditor:()=>ProjectWorkspace
  /** 点击时再取得本次场景和工作区有效性检查。 */
  load:()=>Promise<BlueprintWorkspaceDataView>
  /** 重开或释放后以新工作区的原租约和代次核验。 */
  ownerSession:BlueprintOwnerSession
}>

/** 每次进入从原项目取待核项，重读之前不展示上一窗口的结果。 */
export function createPlanningToolChecks(host:PlanningCheckHost) {
  type ToolCheck = Readonly<{source:string; detail:string; checking:boolean; check:()=>Promise<void>}>
  const planningToolChecks = shallowRef<readonly ToolCheck[]>([])
  function releaseToolChecks():void {
    planningToolChecks.value = []
  }

  async function bind(workspace:ProjectWorkspace):Promise<Parameters<PlanningToolReceipt['inspect']>[0]> {
    const owner = await host.load()
    const lease = host.ownerSession.lease
    const scenarioId=owner.dataSet.scenarioId
    if (!scenarioId || lease?.blueprint!==owner || lease.workspace!==host.currentEditor()) throw Error('策划项目未装配')
    const generation=host.ownerSession.generation
    return {scenarioId,blueprintView:owner.view,guard:()=>{
      host.ownerSession.assertCurrent(lease)
      if (owner.dataSet.destroyed || owner.dataSet.scenarioId!==scenarioId || generation!==host.ownerSession.generation ||
        owner.projectId!==workspace.project.projectId) throw Error('策划核验工作区已释放')
    }}
  }

  function attach(workspace:ProjectWorkspace,review:PlanningToolReceipt):void {
    const source = `请求 ${review.requestId} · 服务会话 ${review.sessionId} · 受理轮次 ${review.acceptedTurnId} · 工具轮次 ${review.pendingTurnId}`
    if (planningToolChecks.value.some(row=>row.source===source)) return
    const current = () => planningToolChecks.value.find(row=>row.check===check)
    const update = (detail:string,checking:boolean) => {
      planningToolChecks.value = planningToolChecks.value.map(row=>row.check===check ? {...row,detail,checking} : row)
    }
    async function check():Promise<void> {
      const item = current()
      const dialog = host.currentDialog()
      if (!item || item.checking || dialog === undefined) return
      const assertCurrent = () => {
        if (!current() || dialog!==host.currentDialog() || host.currentEditor()!==workspace ||
          workspace.project.projectId!==review.projectId || !review.available()) throw Error('项目或会话已变化')
      }
      update('正在核对原会话…',true)
      let detail = '未能核实原会话，请核对当前身份与读取权限。勿重发。'
      try {
        assertCurrent()
        const binding = await bind(workspace)
        const guard = () => {assertCurrent(); binding.guard()}
        guard()
        const result = await review.inspect({...binding,guard})
        const {items,next,nodes,replyObserved}=result
        guard()
        const labels = {recorded:'消息已记录',conflict:'同号参数、内容或名称冲突',unconfirmed:'未确认'} as const
        const results = items===null?'会话消息未核实':items.map(row=>`${row.toolName}（${row.toolCallId}）${labels[row.status]}`).join('，')
        const follow = {reply:'已查到后续答复',tools:'已查到下一组工具指令',unknown:'后续消息待核'} as const
        const nodeLabels={matched:'现值相符',unreadable:'不可读取',identity:'身份不符',missing:'未查到',duplicate:'不唯一',different:'字段不符'}
        const receipt=result.blueprintReceipt==='confirmed'?'原批保存回执已核实。':'原批保存回执待核。'
        const observed=result.blueprintReceipt==='not-applied'
          ?`原批明确未应用（${result.rejectedNodeIds.join('、')}），请核对当前草稿并重新审查。`
          :nodes===undefined?'':receipt+(nodes===null?'节点独立回读未完成。':
          `节点核对：${nodes.map(node=>`${node.nodeId} ${nodeLabels[node.state]}`).join('，')}。`)
        const chain=next==='tools'?(replyObserved?'，连续工具组后已有答复':'，后续答复待核'):''
        const origin=result.origin==='interrupted'?'与原需求之间的工具记录不连续。':
          result.origin==='missing'?'尚未找到原工具指令。':''
        detail = `${results}。${origin}${follow[next]}${chain}。${observed}生成终态须另核。勿重发。`
        if (canReleaseToolCheck(result)) {
          const list = receipts(workspace)
          list.value = list.value.filter(row=>row!==review)
        }
      } catch {
        // 不回显异常正文。未核实仍保留入口，只有原登录下的项目能继续读取。
      } finally {
        if (current()) update(dialog === host.currentDialog() ? detail : '窗口已变化，请重新核对原工具消息。',false)
      }
    }
    const detail=review.refreshable?'工具回执待核，请勿重发。':'仅当前工作区可核对。刷新将丢失入口，请勿重发。'
    planningToolChecks.value = [...planningToolChecks.value,{source,detail,checking:false,check}]
  }
  watch([host.currentEditor,host.currentDialog],([workspace,dialog])=>{
    releaseToolChecks()
    if(dialog!==undefined) for (const review of restorePlanningToolChecks(workspace.project.projectId)) retainPlanningToolCheck(workspace,review)
  },{flush:'sync',immediate:true})
  watch(()=> {
    const dialog=host.currentDialog()
    if (dialog===undefined) return
    const workspace=host.currentEditor()
    return {workspace,items:receipts(workspace).value}
  },value=>{
    if (value) for (const review of value.items) if (review.available()) attach(value.workspace,review)
  },{flush:'sync',immediate:true})
  return {planningToolChecks, releaseToolChecks}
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
