/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows
 * 职责：在蓝图工作区调度项目策划和配置页面 AI，管理本次工具审批与逐文件候选审查。
 * 边界：只在原工作区和文件视图有效时处理草稿。采纳不发布，取消不撤销已经提交的业务结果。
 * AI用途：排查页面候选、并发人工改写和中断恢复时，先核对原节点、租约与文件行。
 */
import type { AiAgentToolCallOrigin } from '@spark-appworks/spark-ai/agent'
import { SPARK_REGISTRY_KEY } from '@spark-appworks/spark-component'
import { computed, shallowRef, getCurrentScope, hasInjectionContext, inject, nextTick, onScopeDispose, ref, watch } from 'vue'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import {createPageFileResourceTarget} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {digestPageAiDecision} from './page-ai-publication-comparison'
import { BLUEPRINT_REVIEW, describePlanningOrigin } from './dev-state-ai-tool-display'
import { createPlanningToolChecks, retainPlanningToolCheck } from './dev-state-ai-run-state'
import { readAiDeliveryFailure } from '@/services/ai/ai-delivery-port'
import type { AiRunBeforeFunctionCall, createAiRunAdapter, createAiToolApprovalBridge } from '@spark-appworks/spark-app'
import type { PageToolSaveOutcome } from './dev-state-workspace-runtime'
import type { PageDesignAiRunOptions, PageDesignAiRunResult } from '@/services/page-design/page-design-ai-runner'
import { readConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'
import { capturePagePlanningSource, resolvePageDesignPlanningContext } from '@/services/page-design/page-design-agent-workflow-binding'
import { resolvePageCandidateCall } from '@/services/page-design/page-tool-call'
import { runPageDesignAiSession } from '@/services/page-design/page-design-ai-runner'
import { capturePlanningReview, runProjectPlanningAiSession } from '@/services/project-planning/project-planning-ai-runner'
import {preparePlanningDocument} from '@/services/project-planning/project-planning-attachments'
import type { BlueprintOwnerSession } from '@/services/project/blueprint-owner-session'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import type { DataView } from '@spark-appworks/spark-data'
import * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import type { StatusMessage } from './dev-state-shared'
import {sha256} from '@spark-appworks/spark-utils'
/**
 * 蓝图宿主为策划与页面编辑注入的工作区、运行状态、审批桥和正式文件操作。
 * 当前编辑器和节点代次共同限定一次调用，异步结果不能借用后续会话的租约。
 */
export type DevStateAiWorkflowOptions = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: ComputedRef<string>
  /** 当前设计所定位的页面工具标识。 */
  activePageId: ComputedRef<string>
  /** 持有当前蓝图稿件及选择状态的编辑器。 */
  currentEditor: ShallowRef<ProjectBlueprintDomain.ProjectWorkspace>
  /** 负责本次节点与页面编辑的实例。 */
  editor: ProjectBlueprintDomain.ProjectWorkspace
  /** 承载本次设计的项目蓝图。 */
  project: ProjectBlueprintDomain.ProjectBlueprint
  /** 页面工具需要逐项处理的文件名称。 */
  pageFileNames: readonly ProjectBlueprintDomain.PageToolFileName[]
  /** 持有原蓝图查询与操作权限的会话。 */
  ownerSession: BlueprintOwnerSession
  /** 节点切换时递增的修订号，防止迟到结果覆盖当前选择。 */
  nodeSelectionRevision: Ref<number>
  /** 将页面设计任务绑定到当前工具的适配器。 */
  pageDesignAiAdapter: ReturnType<typeof createAiRunAdapter>
  /** 标记页面设计任务是否仍在执行。 */
  pageDesignAiRunning: Ref<boolean>
  /** 检查蓝图保存是否仍在进行。 */
  isBlueprintSaving: () => boolean
  /** 检查蓝图是否存在结果待核验的原提交。 */
  hasUnconfirmedBlueprintWrite: () => boolean
  /** 通知工作区外接视图的编辑状态已变化。 */
  notifyExternalDataViewChanged: () => void
  /** 文件 DataView 编辑或权限刷新时，重新核验原候选是否仍可审查。 */
  externalDataViewRevision: Ref<number>
  /** 向智能策划任务提供当前项目上下文。 */
  projectPlanningAdapter: ReturnType<typeof createAiRunAdapter>
  /** 指示项目策划任务是否尚未结束。 */
  projectPlanningAiRunning: Ref<boolean>
  /** 区分不同轮次的智能策划任务。 */
  projectPlanningAiRunRevision: Ref<number>
  /** 控制策划文档导入对话框的显示。 */
  projectPlanningDocumentImportDialogVisible: Ref<boolean>
  /** 标记策划附件是否正在上传。 */
  projectPlanningDocumentUploading: Ref<boolean>
  /** 本次选定的策划文件名。 */
  projectPlanningDocumentFileName: Ref<string>
  /** 上传后供策划任务引用的附件身份。 */
  projectPlanningAttachmentRef: Ref<string>
  /** 记录本次智能工具调用的审批情况。 */
  aiToolApprovals: ReturnType<typeof createAiToolApprovalBridge>
  /** 向当前工作区追加有类别的进度消息。 */
  addStatus: (text: string, type?: StatusMessage['type']) => void
  /** 区分当前项目工作区的执行范围。 */
  currentScopeKey: () => string
  /** 按当前应用与会话装载蓝图工作视图。 */
  loadBlueprintWorkspaceDataView: () => Promise<BlueprintWorkspaceDataView>
  /** 按目标页面及文件名装载文件视图。 */
  loadPageToolFileDataView: (input: { pageId: string; fileName: ProjectBlueprintDomain.PageToolFileName }) => Promise<DataView>
  /** 经原文件视图提交选定工具文件。 */
  savePageToolFile: (input: { pageId: string; fileName: ProjectBlueprintDomain.PageToolFileName; submittedText?: string }) => Promise<PageToolSaveOutcome | undefined>
}>

function describeToolCall(call?: AiAgentToolCallOrigin): string {
  if (!call) return ''
  const source = call.serviceTurn
  const service = source ? ` · 服务会话 ${source.sessionId} · 受理轮次 ${source.acceptedTurnId} · 工具轮次 ${source.pendingTurnId}` : ''
  return ` · ${call.toolName} · 会话轮次 ${call.turnId} · 第 ${call.round} 轮 · 调用 ${call.callId?.trim() ? call.callId : '未提供'}${service}`
}

function describeWorkflowSource(source: PageDesignAiRunResult['definitionSource']): string {
  return `目录 ${source.directoryKey} · 工作流 ${source.workflowId} · 设计 ${source.designId} · 设计格式 ${source.designSchema} · 原文 SHA-256 ${source.sha256}`
}

type PageFileReview = Readonly<{
  /** 本次运行装配的定义信息，独立于本地审查决定。 */
  sourceText: string
  planningText: string
  description: string
  requestId: string
  nodeId: string
  name: ProjectBlueprintDomain.PageToolFileName
  before: string
  proposed: string
  validation: string
  available: () => boolean
  readDraft: () => string | undefined
  /** 交还审查时工作稿已由本轮以外的编辑替换，拒绝不能撤回该稿。 */
  independentDraft?: boolean
  decide: (decision: 'accept' | 'modified' | 'reject', reviewedText?: string) => void
}>

export function createDevStateAiWorkflows(options: DevStateAiWorkflowOptions) {
  const componentRegistry = hasInjectionContext() ? (inject(SPARK_REGISTRY_KEY, undefined) ?? null) : undefined
  let disposed = false
  let readPlanSource: ((nodeId: string) => ReturnType<typeof describePlanningOrigin>) | undefined
  watch([options.currentEditor, options.currentScopeKey, () => options.ownerSession.generation], () => {
    readPlanSource = undefined
  }, { flush: 'sync' })
  type Digest = Awaited<ReturnType<typeof digestPageAiDecision>>
  type DecisionNode = NonNullable<ReturnType<ProjectBlueprintDomain.ProjectBlueprint['findNodeById']>>
  type Entry = {read: () => Promise<Digest | undefined> | undefined; matchesDraft: () => boolean}
  type Entries = Map<string, Entry>
  const decisions = new WeakMap<ProjectBlueprintDomain.ProjectWorkspace, WeakMap<DecisionNode, Entries>>()
  // 正常刷新会复用节点，删除后重建的同名同 ID 节点不能继承原审查。
  function decisionEntries(workspace: ProjectBlueprintDomain.ProjectWorkspace, nodeId: string) {
    const node = workspace.project.findNodeById(nodeId)
    if (!node) return
    const nodes = decisions.get(workspace) ?? new WeakMap<DecisionNode, Entries>()
    const entries = nodes.get(node) ?? new Map<string, Entry>()
    nodes.set(node, entries)
    decisions.set(workspace, nodes)
    return entries
  }
  function decisionKey(nodeId: string, pageId: string, name: ProjectBlueprintDomain.PageToolFileName) {
    return JSON.stringify([options.currentScopeKey(), options.ownerSession.generation, nodeId, pageId, name])
  }
  /** 发起发布时固定本页逐文件决定。即使原先没有决定或新旧正文相同，也要识别新一轮审查。 */
  function capturePageAiDecisions(nodeId: string, pageId: string) {
    const workspace = options.currentEditor.value
    const entries = decisionEntries(workspace, nodeId)
    const files = options.pageFileNames.map(name => {
      const key = decisionKey(nodeId, pageId, name)
      return {name, key, digest:entries?.get(key)?.read()}
    })
    function assertCurrent() {
      if (disposed || options.currentEditor.value !== workspace || decisionEntries(workspace, nodeId) !== entries || files.some(({name,key,digest}) =>
        key !== decisionKey(nodeId, pageId, name) || entries?.get(key)?.read() !== digest)) {
        throw new Error('页面人工决定已变化，请重新核对后发起发布')
      }
    }
    async function read() {
      assertCurrent()
      const values = await Promise.all(files.flatMap(file => file.digest ? [file.digest] : []))
      assertCurrent()
      return values.filter((item): item is Digest => item !== undefined)
    }
    return {read, assertCurrent}
  }
  const reviews = shallowRef<readonly PageFileReview[]>([])
  const pageAiReview = computed(() => {
    void options.externalDataViewRevision.value
    return reviews.value.filter(item => item.available())
  })
  // 审查关闭后，原文件仍可能留有未撤回正文。只在原工作区重试，不覆盖人工修改。
  type Recovery = { pageId: string; name: ProjectBlueprintDomain.PageToolFileName; retry: () => boolean }
  const recoveries = new WeakMap<ProjectBlueprintDomain.ProjectWorkspace, Map<DataView, Recovery>>()
  function assertCandidateRecovery(input?: { pageId: string; fileName: ProjectBlueprintDomain.PageToolFileName }) {
    const pending = recoveries.get(options.currentEditor.value)
    if (!pending) return
    for (const [view, item] of pending) {
      if (view.destroyed) { pending.delete(view); continue }
      if (input && (input.pageId !== item.pageId || input.fileName !== item.name)) continue
      let restored: boolean
      try { restored = item.retry() } catch {
        throw new Error(`PAGE_AI_REVIEW_PENDING: ${item.name} 未撤回，请核对原文件及权限`)
      }
      pending.delete(view)
      options.notifyExternalDataViewChanged()
      if (restored) throw new Error(`PAGE_AI_REVIEW_PENDING: ${item.name} 已恢复原稿，请核对后再操作`)
    }
  }
  // 字段可见性只决定能否展示和决定，暂时不可读不代表已经审查。
  type ReviewTarget = { pageId: string; fileName: ProjectBlueprintDomain.PageToolFileName }
  let reviewMatches: ((target?: ReviewTarget) => boolean) | undefined
  function hasPendingPageReview(target?: ReviewTarget) {
    return reviewMatches?.(target) ?? false
  }
  /** 发布只检查本页，不在发布操作中修改工作稿或代替人工决定。 */
  function hasUnresolvedPageAiFiles(pageId: string): boolean {
    if (reviews.value.length && options.pageFileNames.some(fileName => hasPendingPageReview({pageId, fileName}))) return true
    const pending = recoveries.get(options.currentEditor.value)
    if (!pending) return false
    for (const [view, item] of pending) {
      if (item.pageId === pageId && !view.destroyed) return true
    }
    return false
  }
  let releaseReview: (() => void) | undefined
  function clearReviews() {
    releaseReview?.()
    releaseReview = undefined
    reviewMatches = undefined
    reviews.value = []
  }
  let cancelActive: (() => void) | undefined

  // 决定返回前后均核对原调用。旧回调不能取消下一轮共用审批桥上的请求。
  function bindApprovals(isCurrent: () => boolean) {
    const reason = '原 AI 会话已失效'
    const cancel = () => {
      if (cancelActive !== cancel) return
      cancelActive = undefined
      options.aiToolApprovals.cancelPending(reason)
    }
    cancelActive = cancel
    const stop = watch(isCurrent, current => { if (!current) cancel() }, { flush: 'sync' })
    const valid = () => cancelActive === cancel && isCurrent()
    const beforeFunctionCall: AiRunBeforeFunctionCall = async input => {
      if (!valid()) return { status: 'abort', reason }
      const decision = await options.aiToolApprovals.beforeFunctionCall(input)
      return valid() ? decision : { status: 'abort', reason }
    }
    return { beforeFunctionCall, cancel, valid, release: () => { stop(); cancel() } }
  }

  // 两类运行共用工具审批窗口，准备和交付期间也须保留本次占用。
  function hasActiveWorkflow(): boolean {
    return disposed || options.pageDesignAiRunning.value || options.projectPlanningAiRunning.value
      || options.pageDesignAiAdapter.isRunning() || options.projectPlanningAdapter.isRunning()
  }

  async function hydrateActivePageToolFromDataViews(pageId: string, assertCurrent: () => void) {
    const workspace = options.currentEditor.value, scope = options.currentScopeKey(), page = workspace.project.getActivePage()
    if (page?.pageId !== pageId || options.activePageId.value !== pageId) throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: AI 编辑页面已切换')
    const files = new Map<ProjectBlueprintDomain.PageToolFileName, Readonly<{
      view: DataView
      matches: () => boolean
      assertRead: () => void
    }>>()
    const appId = workspace.project.projectId
    for (const fileName of options.pageFileNames) {
      assertCurrent()
      const view = await options.loadPageToolFileDataView({ pageId, fileName })
      assertCurrent()
      if (options.currentEditor.value !== workspace || options.currentScopeKey() !== scope || options.activePageId.value !== pageId || workspace.project.getActivePage() !== page)
        throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑期间页面或项目已切换')
      const matches = page.captureFileReviewSource(fileName, view)
      const assertRead = view.captureReadResult()
      const target = createPageFileResourceTarget({appId, pageId, fileName})
      const original = view.currentRow
      const check = () => {
        assertRead()
        if (!matches() || view.currentRow !== original || !canReadPageInput(view, target))
          throw new Error(`PAGE_TOOL_FILE_VIEW_ROW: ${fileName} 的 DataView 身份或文本无效`)
      }
      check()
      files.set(fileName, {view, matches, assertRead:check})
    }
    // 读取后续文件时，先前的文件行及其许可可能已经变化。
    for (const file of files.values()) file.assertRead()
    page.markLoaded()
    return files
  }

  async function runPageDesignAi(runOptions: PageDesignAiRunOptions, isRequestCurrent?: () => boolean): Promise<void> {
    const pageId = options.activePageId.value.trim()
    const description = runOptions.description.trim()
    if (!pageId) {
      options.addStatus('请先选择一个配置页面', 'warning')
      return
    }
    if (!description) {
      options.addStatus('请先输入 AI 编辑需求', 'warning')
      return
    }
    if (hasActiveWorkflow()) return
    if (options.isBlueprintSaving()) {
      options.addStatus('请等待蓝图保存完成后再启动页面 AI 编辑', 'warning')
      return
    }

    const workspace = options.currentEditor.value, scope = options.currentScopeKey(), page = workspace.project.findPageTool(pageId), selectionRevision = options.nodeSelectionRevision.value
    if (!page || workspace.project.getActivePage() !== page) { options.addStatus('AI 编辑页面身份不可用', 'warning'); return }
    const runOwner = options.ownerSession.lease
    const runLeaseGeneration = options.ownerSession.generation
    let runEnded = false
    const assertFileOwner = () => {
      if (options.currentEditor.value !== workspace || options.currentScopeKey() !== scope || workspace.project.findPageTool(pageId) !== page
        || disposed || options.ownerSession.lease !== runOwner || options.ownerSession.generation !== runLeaseGeneration) throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑目标或工作区已切换')
      if (!runOwner) throw new Error('PAGE_TOOL_FILE_VIEW_SCOPE: AI 编辑缺少正式 DataView owner租约')
      options.ownerSession.assertCurrent(runOwner)
    }
    const assertWorkspace = () => {
      assertFileOwner()
      if (options.activePageId.value !== pageId || options.nodeSelectionRevision.value !== selectionRevision
        || workspace.project.getActivePage() !== page) throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑目标或工作区已切换')
    }
    const assertAiTarget = () => {
      if (runEnded) throw new Error('PAGE_TOOL_FILE_VIEW_STALE: 本轮编辑已结束')
      assertWorkspace()
      if (isRequestCurrent && !isRequestCurrent()) throw new Error('需求已变化，请按当前需求重新生成')
    }
    if (hasPendingPageReview()) {
      options.addStatus('请先审查上一轮页面候选', 'warning')
      return
    }
    clearReviews()
    try { assertCandidateRecovery() } catch (error) { options.addStatus(String(error), 'warning'); return }
    options.pageDesignAiRunning.value = true
    const approvals = bindApprovals(() => {
      try { assertAiTarget(); return true } catch { return false }
    })
    const unsubscribe = workspace.project.subscribe(event => {
      if (event.type === 'selection.changed' || event.type === 'blueprint.changed') approvals.cancel()
    })
    try {
      assertAiTarget()
      const {summary, effectiveDescription} = resolvePageDesignPlanningContext(workspace.project, pageId)
      const origin = capturePagePlanningSource(workspace.project, summary.nodeId)
      const planningReader = readPlanSource
      const planSource = planningReader?.(summary.nodeId)
      const assertPlanningSource = () => {
        origin.assertCurrent()
        if (planSource && (planningReader !== readPlanSource || readPlanSource?.(summary.nodeId)?.text !== planSource.text)) {
          throw new Error('原蓝图候选来源已失效，请重新生成页面')
        }
      }
      const nodeData = workspace.project.findNodeById(summary.nodeId)?.toNodeData()
      const scenarioCall = readConfigPageScenarioCall(summary.path, nodeData?.dataSpace?.scenarioId)
      const evidence = {projectId: workspace.project.projectId, pageId, nodeData, call: scenarioCall}
      const scenes = new Map<string, {file: ProjectBlueprintDomain.ScenarioViewFile; revision: number}>()
      const unavailable = new Map<string, unknown>()
      const captureScene = (id: string) => {
        if (unavailable.has(id)) throw unavailable.get(id)
        const file = workspace.getScenarioViews(id)
        const original = scenes.get(id)
        if (original && (original.file !== file || file.revision !== original.revision)) {
          throw new Error('场景配置已变化，请拒绝旧候选后重新生成')
        }
        if (file && !original) scenes.set(id, {file, revision: file.revision})
        return file
      }
      for (const id of scenarioCall.scenarioIds) {
        // 声明但未使用的附加场景不阻塞静态规则。实际引用时保留读取失败的原因。
        try { captureScene(id) } catch (cause) { unavailable.set(id, cause) }
      }
      const [address] = await Promise.all([sha256(summary.path), nextTick()])
      const planningText = [describePageScope(evidence, address), planSource?.text, origin.reviewSource, effectiveDescription].filter(Boolean).join('\n\n')
      assertAiTarget()
      options.addStatus(`AI 开始编辑页面 ${pageId}`, 'info')
      const files = await hydrateActivePageToolFromDataViews(pageId, assertAiTarget)
      assertAiTarget()

      const restoreCandidate = (candidate: PageDesignAiRunResult['fileCandidates'][number]) => {
        // 旧需求不得继续写入，但仍要按原工作区和原行撤回未采纳的候选。
        assertFileOwner()
        const { name, before, proposed } = candidate
        const file = files.get(name)
        if (!file?.matches()) return false
        file.assertRead()
        if (page.getFileText(name) !== proposed) return false
        page.setFileText(name, before)
        return true
      }
      const restoreInterrupted = (candidates: PageDesignAiRunResult['fileCandidates']) => {
        let complete = true
        for (const candidate of candidates) {
          try { restoreCandidate(candidate) } catch (error) {
            complete = false
            if (!disposed && options.currentEditor.value === workspace && options.currentScopeKey() === scope) {
              const view = files.get(candidate.name)?.view
              if (view && !view.destroyed) {
                const pending = recoveries.get(workspace) ?? new Map<DataView, Recovery>()
                // 权限恢复时只重试当时未撤回的那份草稿，不按相同正文认领人工重写。
                let matches: (() => boolean) | undefined
                try { matches = page.captureFileDelivery(candidate.name) } catch { /* 原绑定已失效，保留待核状态。 */ }
                pending.set(view, { pageId, name: candidate.name, retry: () => {
                  if (!matches || view.hasUnconfirmedSave) throw error
                  return matches() && restoreCandidate(candidate)
                } })
                recoveries.set(workspace, pending)
              }
              options.addStatus(`未恢复 ${candidate.name}，请核对原稿：${String(error)}`, 'warning')
            }
          }
        }
        return complete
      }
      // 仅对实际引用的场景核原版本。首次加载的配置从本次检查起固定到审查结束。
      const readScenarioConfig = (id: string) => captureScene(id)?.value
      assertPlanningSource()
      // 本轮候选会暂时覆盖再撤回工作稿，须在第一次写入前核对上轮决定所留的原稿。
      const priorDrafts = new Map<ProjectBlueprintDomain.PageToolFileName, Entry>()
      const previous = decisionEntries(workspace, summary.nodeId)
      for (const name of files.keys()) {
        const entry = previous?.get(decisionKey(summary.nodeId, pageId, name))
        if (entry?.matchesDraft()) priorDrafts.set(name, entry)
      }
      const result = await runPageDesignAiSession({
        ...runOptions,
        description,
        pageId,
        editor: workspace,
        assertCurrent: () => {
          assertAiTarget()
          assertPlanningSource()
          for (const file of files.values()) file.assertRead()
        },
        componentRegistry,
        readScenarioConfig,
        savePageFile: async call => {
          const {pageId:targetPageId, name, text} = call
          assertAiTarget()
          if (targetPageId !== pageId) throw new Error('PAGE_TOOL_FILE_VIEW_STALE: AI 编辑不能改写其他页面')
          const outcome = await options.savePageToolFile({ pageId: targetPageId, fileName: name, submittedText: text })
          if (outcome?.state !== 'confirmed' || !('receipt' in outcome) || outcome.text !== text) {
            throw new Error(`PAGE_DESIGN_FILE_RECEIPT: ${name} 未取得本次正文回执`)
          }
          return {call, receipt:outcome.receipt}
        },
        adapter: options.pageDesignAiAdapter,
        beforeFunctionCall: approvals.beforeFunctionCall,
        onAbort: approvals.cancel,
        events: {
          onInterruptedFiles: restoreInterrupted,
          onToolCall: (record) => {
            if (!approvals.valid()) return
            const type: StatusMessage['type'] = record.status === 'success' ? 'info' : 'warning'
            options.addStatus(`AI 工具 ${record.toolName} ${record.status === 'success' ? '完成' : '失败'}`, type)
          },
        },
      })
      // 先逐文件撤回，再检查选择和审查入口，避免某个文件失败时遗漏其他候选。
      const restored = restoreInterrupted(result.fileCandidates.filter(({name}) =>
        result.candidateFileNames.includes(name) && !result.savedDirtyFileNames.includes(name)))
      assertWorkspace()
      if (!restored) throw new Error('PAGE_AI_REVIEW_PENDING: 页面候选未全部撤回')
      if (isRequestCurrent && !isRequestCurrent()) {
        throw new Error('需求已变化，请按当前需求重新生成')
      }
      const nodeId = result.delivery.nodeId
      if (nodeId && result.fileCandidates.length) {
        const items: PageFileReview[] = []
        const workflow = describeWorkflowSource(result.definitionSource)
        for (const candidate of result.fileCandidates) {
          const calls = candidate.toolCalls?.map(call => `文件变更${describeToolCall(call)}`) ?? []
          const sourceText = [workflow, ...calls, ...(planSource ? [planSource.trace] : [])].join('\n')
          const { name, before, proposed } = candidate
          const file = files.get(name)
          if (!file?.matches()) {
            options.addStatus(`${name} 原文件查询或绑定已更换，请重新生成候选`, 'warning')
            continue
          }

          if (result.savedDirtyFileNames.includes(name)) continue
          const available = () => {
            try {
              assertWorkspace()
              file.assertRead()
              return true
            } catch { return false }
          }
          const independentDraft = !result.candidateFileNames.includes(name)
          const prior = priorDrafts.get(name)
          const unchanged = file.view.captureDiscardTarget()
          const item: PageFileReview = { ...candidate, independentDraft, description, sourceText, planningText, nodeId, requestId: result.requestId, available,
            validation: name === 'rule.json' ? `${result.ruleValidation}。运行验证未执行` : '本轮未执行脚本或样式运行验证',
            readDraft: () => reviews.value.includes(item) && available() ? page.getFileText(name) : undefined,
            decide(decision, reviewedText) {
            if (!reviews.value.includes(item) || !available()) return
            try {
              if (decision !== 'reject' && isRequestCurrent && !isRequestCurrent()) {
                options.addStatus('需求已变化，请核对本次需求原文，拒绝旧候选后重新生成', 'warning')
                return
              }
              if (decision !== 'reject') assertPlanningSource()
              if (decision !== 'reject') result.assertReviewTarget(name, decision)
              const current = page.getFileText(name)
              const copied = current !== before && current === proposed
              const keepDraft = decision === 'reject' && current !== before && (!copied || independentDraft)
              if ((current !== before || reviewedText !== undefined) && reviewedText !== current) {
                options.addStatus('当前工作稿已变化，请重新核对正文后再确认', 'warning')
                return
              }
              if (decision !== 'reject' && (decision === 'modified') !== (current !== before && !copied)) {
                options.addStatus('请核对当前稿与 AI 候选的差异后再决定', 'warning')
                return
              }
              const checkRule = (decision !== 'reject' || keepDraft) && name === 'rule.json'
              const basis = ruleDecisionBasis(workspace, assertPlanningSource)
              if (checkRule) {
                const node = workspace.project.findNodeById(nodeId)?.toNodeData()
                const projection = new ProjectBlueprintDomain.PageTool({pageId})
                projection.hydrateFileText(name, decision === 'accept' ? proposed : current)
                basis.checkComponents = resolvePageCandidateCall(projection, node?.navigation?.target ?? '', {
                  componentRegistry,
                  mainScenarioId: node?.dataSpace?.scenarioId,
                  readScenarioConfig: id => {
                    const sceneFile = decision === 'accept' ? captureScene(id) : workspace.getScenarioViews(id)
                    if (!sceneFile) throw new Error(`待核场景：${id}，请加载场景后重新审查`)
                    return basis.capture(id, sceneFile)
                  },
                }).assertComponents
              }
              const entries = decisionEntries(workspace, nodeId)
              if (!entries) throw new Error('原审查节点已移除')
              const key = decisionKey(nodeId, pageId, name)
              if (decision === 'accept' && !copied) page.setFileText(name, proposed)
              if (decision === 'reject' && copied && !keepDraft) restoreCandidate(candidate)
              const decided = decision === 'accept' ? proposed : decision === 'modified' || keepDraft ? current : before
              if (page.getFileText(name) !== decided) throw new Error('工作稿已变化，请重新核对后再确认')
              const retained = decision === 'reject' && !independentDraft && prior && entries.get(key) === prior && unchanged()
                ? prior.read() : undefined
              const draft = file.view.captureDiscardTarget()
              const digest = digestPageAiDecision({projectId: workspace.project.projectId, nodeId, pageId, requestId:result.requestId, fileName:name, decision,
                navigationSha256:address, mainScenarioId:nodeData?.dataSpace?.scenarioId ?? null,
                ...(name === 'rule.json' ? {validation: Object.freeze({...result.ruleCheck, decided: checkRule ? '通过' : '未执行'})} : {}),
                description, planningText, sourceText, before, proposed, decided, independentDraft}, retained).catch(() => {
                if (!disposed && options.currentEditor.value === workspace && options.currentScopeKey() === scope) {
                  options.addStatus('本地决定摘要不可用，无法对照发布正文', 'warning')
                }
                return undefined
              })
              entries.set(key, {read:bindDecisionSource(digest, basis.assertCurrent), matchesDraft:() => file.matches() && draft()})
              reviews.value = reviews.value.filter(entry => entry !== item)
              if (!reviews.value.length) clearReviews()
              const label = {accept:'采纳候选', modified:'保留人工修改', reject:keepDraft ? '拒绝候选，保留人工稿' : '拒绝候选，保留原稿'}[decision]
              options.addStatus(`${nodeId} / ${name} 本地${label}（请求 ${result.requestId}），未发布 · ${sourceText}`, 'info')
            } catch (error) { options.addStatus(String(error), 'error') }
          } }
          items.push(item)
        }
        if (items.length) {
          const unsubscribeReview = workspace.project.subscribe(event => {
            if (event.type === 'selection.changed' || event.type === 'blueprint.changed') clearReviews()
          })
          reviewMatches = target => {
            if (options.currentEditor.value !== workspace || options.currentScopeKey() !== scope) return false
            if (target && target.pageId !== pageId) return false
            return reviews.value.some(item => (!target || item.name === target.fileName) && files.get(item.name)?.matches())
          }
          releaseReview = () => {
            unsubscribeReview()
            // 只撤回尚未决定且正文仍等于候选的原文件，保留已采纳项及人工修改。
            // 进入审查前已被人工重建的同文稿不属于本轮，切换页面也不自动撤回。
            restoreInterrupted(reviews.value.filter(item => result.candidateFileNames.includes(item.name)))
          }
          reviews.value = items
        }
      }
      const pending = result.candidateFileNames.filter(name => result.dirtyFileNames.includes(name))
      const otherDrafts = result.changedFileNames.filter(name =>
        !result.candidateFileNames.includes(name) && result.dirtyFileNames.includes(name))
      const saved = result.savedDirtyFileNames
      if (saved.length) options.addStatus(`页面 ${pageId} 已保存：${saved.join('、')}`, 'success')
      if (pending.length) options.addStatus(`页面 ${pageId} 本轮候选待审查：${pending.join('、')}`, 'warning')
      if (otherDrafts.length) options.addStatus(`页面 ${pageId} 存在本轮脚本以外的修改，请单独核对：${otherDrafts.join('、')}`, 'warning')
      if (!saved.length && !pending.length && !otherDrafts.length) options.addStatus(`页面 ${pageId} 本轮没有新增待保存文件`, 'info')
    } catch (error) {
      if (!disposed && options.nodeSelectionRevision.value === selectionRevision && options.currentEditor.value === workspace && options.currentScopeKey() === scope) options.addStatus(`AI 编辑失败: ${String(error)}`, 'error')
    } finally {
      runEnded = true
      unsubscribe()
      approvals.release()
      options.pageDesignAiRunning.value = false
    }
  }

  // 同一项目、同一附件重开后仍是不同的会话。
  let matchesOpenedPlan: (() => boolean) | undefined
  const planningDialogRevision = ref(0)
  const planningRequirement = ref('')
  const planningReview = shallowRef<ReturnType<typeof capturePlanningReview>>()
  const planningNodes = computed(() => planningReview.value?.nodes ?? [])
  const {planningToolChecks,releaseToolChecks} = createPlanningToolChecks({
    currentDialog:()=> !disposed && options.projectPlanningDocumentImportDialogVisible.value ? planningDialogRevision.value : undefined,
    currentEditor:()=>options.currentEditor.value,
    ownerSession:options.ownerSession,
    load:options.loadBlueprintWorkspaceDataView,
  })
  if (getCurrentScope()) onScopeDispose(releaseToolChecks)
  const planningFeedback = shallowRef<Pick<StatusMessage, 'type' | 'text'> & {requiresReopen?: boolean}>()
  function reportPlanning(text: string, type: StatusMessage['type'], invalidate = false): void {
    if (invalidate) matchesOpenedPlan = undefined
    if (!matchesOpenedPlan) {
      planningReview.value = undefined
      if (!registration?.pendingRegistration) releasePlanningFile()
    }
    const reopen = !matchesOpenedPlan && (type === 'warning' || type === 'error')
    planningFeedback.value = { text, type, ...(reopen ? {requiresReopen:true} : {}) }
    options.addStatus(text, type)
  }
  watch([options.currentEditor, options.currentScopeKey, options.nodeSelectionRevision], () => {
    closeProjectPlanningDocumentImportDialog()
    options.projectPlanningAttachmentRef.value = ''
    planningFeedback.value = undefined
    planningRequirement.value = ''
  }, { flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(() => { disposed = true; clearReviews(); cancelActive?.(); planningDialogRevision.value++ })
  function openProjectPlanningDocumentImportDialog(): void {
    planningDialogRevision.value++
    const workspace = options.currentEditor.value
    const project = workspace.project
    const revision = project.revision
    const scope = options.currentScopeKey()
    const ownerGeneration = options.ownerSession.generation
    const review = capturePlanningReview(project)
    planningReview.value = review
    matchesOpenedPlan = () => options.currentEditor.value === workspace && workspace.project === project &&
      project.revision === revision && options.currentScopeKey() === scope && options.ownerSession.generation === ownerGeneration &&
      review.matchesOpened(project)
    const material = project.readProjectPlanningInput()
    planningFeedback.value = undefined
    planningRequirement.value = material.requirement
    options.projectPlanningAttachmentRef.value = material.planningAttachmentRef ?? ''
    options.projectPlanningDocumentImportDialogVisible.value = true
  }
  function closeProjectPlanningDocumentImportDialog(): void {
    planningDialogRevision.value++
    matchesOpenedPlan = undefined
    planningReview.value = undefined
    options.projectPlanningDocumentImportDialogVisible.value = false
    if (planningFeedback.value?.type !== 'success') planningFeedback.value = undefined
    retainPendingFile()
    options.projectPlanningDocumentFileName.value = ''
  }

  /** 重开只提供原命令的复查入口。没有新窗口的独立读取，不能显示原件键或沿用已核结论。 */
  function retainPendingFile():void {
    if (!registration?.pendingRegistration) { releasePlanningFile(); return }
    const canCheck=!!registration.fileId
    planningFileReview.value={pending:true,verified:false,canCheck,
      text:canCheck?'文件已登记，请只核对原件。':'原文件登记结果待核，尚无可靠回执，请核实原操作，禁止重传。'}
  }

  /** 只给本次已确认结果提供可复制键。登记未知只能核原件，不能替换成新上传。 */
  type PlanningFileReview = Readonly<{text:string} & (
    | {verified:true;pending:false;canCheck:true;fileId:string}
    | {verified:false;pending:boolean;canCheck:boolean;fileId?:never}
  )>
  const planningFileReview = shallowRef<PlanningFileReview>()
  let registration: ReturnType<typeof preparePlanningDocument> | undefined
  let materialDialog = 0
  function releasePlanningFile(): void {
    registration?.dispose()
    registration = undefined
    planningFileReview.value = undefined
    options.projectPlanningDocumentFileName.value = ''
  }
  watch([options.currentEditor,options.currentScopeKey,()=>options.ownerSession.generation],releasePlanningFile,{flush:'sync'})
  if (getCurrentScope()) onScopeDispose(releasePlanningFile)

  async function handleProjectPlanningDocumentFileSelected(file: File, existingId?: string): Promise<void> {
    await inspectPlanningFile(file,existingId)
  }
  async function recheckPlanningFile(): Promise<void> {
    if (planningFileReview.value?.canCheck && registration?.fileId) await inspectPlanningFile()
  }
  async function inspectPlanningFile(file?: File, existingId?: string): Promise<void> {
    if (options.projectPlanningDocumentUploading.value || hasActiveWorkflow() ||
      !options.projectPlanningDocumentImportDialogVisible.value || !canStartPlanning() || (file && planningFileReview.value?.pending)) return
    if (!matchesOpenedPlan?.()) {
      reportPlanning('工作区或蓝图版本已变化，请重新打开策划窗口并重新确认', 'warning', true)
      return
    }
    const dialog = planningDialogRevision.value
    const workspace = options.currentEditor.value
    const current = () => !disposed && dialog === planningDialogRevision.value &&
      workspace === options.currentEditor.value && options.projectPlanningDocumentImportDialogVisible.value
    const project = workspace.project, revision = project.revision
    materialDialog = dialog
    let operation:typeof registration
    options.projectPlanningDocumentUploading.value = true
    try {
      if (file) {
        releasePlanningFile()
        // 让本次选择先结束。关闭或换域后不再建立任何新命令。
        await nextTick()
        if (!current()) return
        registration = preparePlanningDocument({
          file, projectId:options.projectId.value, session:options.ownerSession,
          ...(existingId === undefined ? {} : {existingId}),
          current:phase=> !disposed && workspace === options.currentEditor.value && workspace.project === project &&
            project.revision === revision && !options.hasUnconfirmedBlueprintWrite() && !options.isBlueprintSaving() &&
            (phase==='receipt'||(materialDialog===planningDialogRevision.value && !!matchesOpenedPlan?.() &&
              options.projectPlanningDocumentImportDialogVisible.value)),
        })
        options.projectPlanningDocumentFileName.value = file.name
      }
      operation = registration
      if (!operation) return
      if (!file) planningFileReview.value = {
        pending:operation.pendingRegistration,verified:false,canCheck:true,text:'正在按原文件 ID 重新核对原件…',
      }
      const result = await operation.check()
      if (!current() || registration !== operation) return
      planningFileReview.value = {pending:false,verified:true,canCheck:true,fileId:result.fileId,
        text:`原件已核对：${result.originalName}（${result.sizeBytes} 字节），文件 ID ${result.fileId}，处理状态 ${result.status}，处理版本 ${result.statusVersion}。仅确认本次原件一致，未更改项目绑定。`}
    } catch (error) {
      if (!current()) return
      const pending = !!registration?.pendingRegistration
      const id = registration?.fileId
      const reason = error instanceof Error ? error.message : String(error)
      const action = pending ? (id ? `已取得文件 ID ${id}，请只核对原件` : '文件登记待核，禁止重传') :
        existingId === undefined && file ? '项目策划文档上传失败' : '策划原件核对失败'
      const text = `${action}。 ${reason}`
      const canCheck = !!id && (pending || !file)
      if (!pending && !canCheck) releasePlanningFile()
      planningFileReview.value = {text,pending,verified:false,canCheck}
      options.addStatus(text,'error')
    } finally {
      if (!current() && operation && registration===operation) retainPendingFile()
      options.projectPlanningDocumentUploading.value = false
    }
  }

  function canStartPlanning(): boolean {
    if (options.isBlueprintSaving()) {
      reportPlanning('工作区正在保存或处理文件，请等待操作结束。', 'warning')
      return false
    }
    if (options.hasUnconfirmedBlueprintWrite()) {
      reportPlanning('请关闭策划窗口，在工作台核验原提交后再开始策划。', 'warning')
      return false
    }
    return true
  }

  async function runProjectPlanningDocumentImportAi(): Promise<void> {
    if (hasActiveWorkflow() ||
      options.projectPlanningDocumentUploading.value || !options.projectPlanningDocumentImportDialogVisible.value) return
    if (!canStartPlanning()) return
    const review = planningReview.value
    if (!matchesOpenedPlan || !review) return
    if (!matchesOpenedPlan()) {
      reportPlanning('工作区或蓝图版本已变化，请重新打开策划窗口并重新确认', 'warning', true)
      return
    }
    const workspace = options.currentEditor.value
    const scope = options.currentScopeKey()
    const dialog = planningDialogRevision.value
    const project = workspace.project
    const revision = project.revision
    const material = project.readProjectPlanningInput()
    const attachmentRef = material.planningAttachmentRef?.trim()
    const ownerGeneration = options.ownerSession.generation
    if ((!attachmentRef && !material.requirement.trim()) || (attachmentRef ?? '') !== options.projectPlanningAttachmentRef.value.trim() ||
      planningRequirement.value !== material.requirement) {
      reportPlanning('请重新打开策划窗口，核对当前项目需求和附件', 'warning', true)
      return
    }
    const isPlanningCurrent = (): boolean => dialog === planningDialogRevision.value &&
      options.projectPlanningDocumentImportDialogVisible.value && options.currentEditor.value === workspace &&
      workspace.project === project && options.ownerSession.generation === ownerGeneration &&
      options.currentScopeKey() === scope
    const matchesRequest = (): boolean => {
      if (!isPlanningCurrent()) return false
      const current = project.readProjectPlanningInput()
      return options.projectPlanningAttachmentRef.value.trim() === (attachmentRef ?? '') &&
        current.planningAttachmentRef?.trim() === attachmentRef && current.requirement === material.requirement
    }

    // 运行器同步正式树后接管版本核对，准备阶段不能把后改的需求交给原请求。
    const canPrepare = (): boolean => {
      if (!isPlanningCurrent() || !canStartPlanning()) return false
      if (project.revision === revision && matchesRequest()) return true
      reportPlanning('需求、附件或蓝图已变化，请重新打开策划窗口并重新确认', 'warning', true)
      return false
    }

    options.projectPlanningAiRunning.value = true
    const approvals = bindApprovals(matchesRequest)
    options.projectPlanningAiRunRevision.value += 1
    const runRevision = options.projectPlanningAiRunRevision.value
    try {
      await nextTick()
      if (!canPrepare()) return
      reportPlanning('正在准备项目需求和蓝图…', 'info')
      const planningDataView = await options.loadBlueprintWorkspaceDataView()
      if (!canPrepare()) return
      await planningDataView.loadProjectTree()
      if (!canPrepare()) return
      const result = await runProjectPlanningAiSession({
        editor: workspace,
        dialog: {review, isCurrent:matchesRequest},
        blueprintDataView: planningDataView,
        reviewBlueprintChanges: async ({ projectId, rootNodeId, commands, planningInput, userMessage, requestId, candidateId, definitionSource, toolCall }) => {
          const hasAttachment = planningInput.planningAttachmentRef !== undefined || planningInput.blueprintNodes.some(node => node.planningAttachmentRef !== undefined)
          const decision = await approvals.beforeFunctionCall({
            moduleId: 'projectPlanning', moduleInstanceId: projectId,
            instanceId: candidateId, toolName: BLUEPRINT_REVIEW,
            args: { projectId, rootNodeId, requestId, candidateId, definitionSource: {...definitionSource}, userMessage, planningInput,
              ...(toolCall ? {toolCall: {...toolCall}} : {}),
              personalFileEvidence: '个人文件登记和核对不作为项目材料或本次采纳依据',
              planningEvidence: `送审输入为以下需求、引用与指令，工作区修订 ${revision} 不代表正式需求版本`,
              ...(hasAttachment ? { attachmentEvidence: '附件正文版本未核验，请核对原材料后决定是否采纳' } : {}),
              commands: commands.map(item => ({ ...item, fields: { ...item.fields } })) },
          })
          if (approvals.valid()) {
            const action = decision.status === 'allow' ? '接受' : decision.status === 'abort' ? '中止' : '拒绝'
            options.addStatus(`应用 ${projectId} · 本地请求 ${requestId} · ${action}候选 ${candidateId}${describeToolCall(toolCall)}，尚未确认保存`, 'info')
          }
          return approvals.valid() && decision.status === 'allow'
        },
        adapter: options.projectPlanningAdapter,
        beforeFunctionCall: approvals.beforeFunctionCall,
        onAbort: approvals.cancel,
        saveBlueprintAfterRun: true,
        events: {
          onToolReceiptMissing: receipt => {
            retainPlanningToolCheck(workspace,receipt)
            if (!disposed && options.currentEditor.value === workspace && workspace.project === project &&
              options.currentScopeKey() === scope && options.ownerSession.generation === ownerGeneration) {
              if (isPlanningCurrent()) matchesOpenedPlan = undefined
            }
          },
          onToolCall: (record) => {
            if (!approvals.valid()) return
            const type: StatusMessage['type'] = record.status === 'success' ? 'info' : 'warning'
            reportPlanning(`AI 工具 ${record.toolName} ${record.status === 'success' ? '完成' : '失败'}`, type)
          },
        },
      })
      if (!isPlanningCurrent()) return
      const planSource = describeWorkflowSource(result.definitionSource) + describeToolCall(result.toolCall)
      const reportResult = (message: string, type: 'success' | 'warning') => {
        const candidate = result.candidateId ? ` · 候选 ${result.candidateId}` : ''
        reportPlanning(`${message} · 应用 ${project.projectId} · 本地策划轮次 ${runRevision} · 请求 ${result.requestId}${candidate} · ${planSource}`, type)
      }
      // 保存已确认后本窗口只保留结论，须重新打开才能启动另一轮。
      if (result.savedBlueprint) {
        matchesOpenedPlan = undefined
        readPlanSource = undefined
        if (result.input.projectId !== project.projectId || result.input.projectScopeKey !== project.projectId) {
          reportResult('回执应用归属不一致，请核对原请求，勿重复提交。', 'warning')
          return
        }
      }
      if (!matchesRequest()) {
        matchesOpenedPlan = undefined
        const change = project.readProjectPlanningInput().requirement !== material.requirement
          ? '当前需求已变化' : '当前附件已变化'
        reportResult(result.savedBlueprint
          ? `原需求的蓝图已确认保存，${change}。请核对已保存内容和当前材料，勿重复提交。`
          : `原需求的蓝图未确认保存，${change}。请先核对原提交状态，再确认新材料。`, 'warning')
        return
      }
      if (!result.savedBlueprint) {
        reportResult('本轮未确认保存项目蓝图，请核对策划结果和提交状态。', 'warning')
        return
      }
      const { matchesConfirmedPlan: matches, input } = result
      const root = project.rootNode
      if (result.candidateId && (!root || !matches?.(project, root.id))) {
        reportResult('原蓝图已确认保存，当前工作区与原回读版本无法对应。请核对当前蓝图，勿重复提交。', 'warning')
        return
      }
      const source = result.candidateId && matches
        ? `本工作区已回读蓝图 · 应用 ${project.projectId} · 请求 ${result.requestId} · 候选 ${result.candidateId} · ${planSource}`
        : undefined
      readPlanSource = source && matches ? nodeId =>
        options.currentEditor.value === workspace && options.currentScopeKey() === scope &&
        options.ownerSession.generation === ownerGeneration && matches(workspace.project, nodeId) ? describePlanningOrigin(source, input, nodeId) : undefined
        : undefined
      const details = result.confirmedObjects?.map(item =>
        `${item.kind} ${item.nodeId}（${item.fields.join('、')}）`).join('，')
      reportResult(`项目策划完成，项目蓝图已保存${details
        ? ` · 工作区修订 ${revision} · 原命令逐项已回读 ${details} · 服务版本未核` : ''}`, 'success')
      closeProjectPlanningDocumentImportDialog()
    } catch (error) {
      if (!isPlanningCurrent()) return
      const failure = readAiDeliveryFailure(error, 'project-blueprint')
      const request = failure?.requestId ? ` · 请求 ${failure.requestId}` : ''
      const candidate = request && failure?.candidateId ? ` · 候选 ${failure.candidateId}` : ''
      const origin = `应用 ${project.projectId} · 本地策划轮次 ${runRevision}${request}${candidate}${describeToolCall(failure?.toolCall)}`
      if (failure?.saved || failure?.blueprintPending || !matchesRequest() || !matchesOpenedPlan?.()) matchesOpenedPlan = undefined
      if (failure?.saved) {
        reportPlanning(`蓝图已确认保存，本轮策划未完整结束。请核对已保存内容，勿重复提交。· ${origin} · ${String(error)}`, 'warning')
      } else if (failure?.blueprintPending) {
        reportPlanning(`原提交仍待核验，请按原请求核对工作台回执，勿重复提交。· ${origin} · ${String(error)}`, 'warning')
      } else if (options.hasUnconfirmedBlueprintWrite()) {
        reportPlanning(`工作区另有待核验状态，尚未确认与本轮的关联。请先核对，勿重复提交。· ${origin} · ${String(error)}`, 'warning')
      } else reportPlanning(`项目策划失败 · ${origin} · ${String(error)}`, 'error')
    } finally {
      approvals.release()
      options.projectPlanningAiRunning.value = false
      if (!disposed && options.currentEditor.value === workspace && options.ownerSession.generation === ownerGeneration &&
        options.currentScopeKey() === scope) options.notifyExternalDataViewChanged()
      options.projectPlanningAiRunRevision.value += 1
    }
  }

  return {
    runPageDesignAi,
    capturePageAiDecisions,
    hasUnresolvedPageAiFiles,
    hasPendingPageReview,
    assertCandidateRecovery,
    pageAiReview,
    planningRequirement,
    planningNodes,
    planningFeedback,
    planningToolChecks,
    openProjectPlanningDocumentImportDialog,
    closeProjectPlanningDocumentImportDialog,
    planningFileReview,
    recheckPlanningFile,
    handleProjectPlanningDocumentFileSelected,
    runProjectPlanningDocumentImportAi,
  }
}
/** 发布只对照原策划材料下的决定。发现换版后即使恢复同名引用，也不能重新认领原决定。 */
function bindDecisionSource<T>(digest: Promise<T>, assertSource: () => void) {
  let expired = false
  return () => {
    if (expired) return undefined
    try {
      assertSource()
      return digest
    } catch {
      expired = true
      return undefined
    }
  }
}

/** 留下生成时声明的范围，审查时不读取当前选中节点或业务行。 */
type PageScopeEvidence = {
  projectId: string
  pageId: string
  nodeData: ProjectBlueprintDomain.ProjectBlueprintTreeNodeData | undefined
  call: ReturnType<typeof readConfigPageScenarioCall>
}

function describePageScope({projectId, pageId, nodeData, call}: PageScopeEvidence, address: string) {
  const main = nodeData?.dataSpace?.scenarioId
  const navigation = nodeData?.navigation
  const task = navigation?.publishInMenu ? '菜单候选' : '隐藏任务'
  const scope = call.scenarioIds.length
    ? `主场景 ${main ?? '未声明'} · 附加场景 ${call.additionalIds.join('、') || '无'}（声明范围不代表数据授权）`
    : '静态页面，未声明数据场景'
  const inputs = Object.entries(call.scenarioInputs ?? {}).map(([id, values]) => {
    const fields = Object.entries(values).map(([key, value]) => `${key}=${describeInput(value)}`)
    return `${id} · ${fields.join('，') || '空参数对象'}`
  })
  return [`应用 ${projectId} · 页面工具 ${pageId}`, `${task} · 打开方式 ${navigation?.openMode ?? '未声明'}`, scope,
    call.scenarioInputs === undefined ? '未声明场景参数' : `场景参数概况（隐藏正文） ${inputs.join('；') || '空对象'}`,
    `节点调用 SHA-256 ${address}`].join('\n')
}

/** 区分显式空值和缺参，不复制文本、非零数值或嵌套业务数据。 */
function describeInput(value: unknown): string {
  if (value === null || typeof value === 'boolean' || value === 0) return String(value)
  if (typeof value === 'string') return value ? '文本' : '空字符串'
  if (typeof value === 'number') return '数值'
  return Array.isArray(value) ? '数组' : '对象'
}

/** 生成和审查共用原文件的身份与正文读取条件，不从仍在内存中的字段值推断许可。 */
function canReadPageInput(view: DataView, target: ReturnType<typeof createPageFileResourceTarget>): boolean {
  if (view.destroyed || view.loadingError || view.hasUnconfirmedSave) return false
  const row = view.currentRow
  return !!row && ['fileKey', 'pageId', 'fileName', 'versionId', 'text'].every(field => view.fieldAccess(row, field).read === 'visible')
    && row['fileKey'] === target.key && row['versionId'] === ''
    && row['pageId'] === target.fields['pageId'] && row['fileName'] === target.fields['fileName'] && typeof row['text'] === 'string'
}

/** 只固定决定正文实际消费的场景。发布读取决定时，不能把原校验结果沿用到另一版视图或已撤下的组件。 */
function ruleDecisionBasis(workspace: ProjectBlueprintDomain.ProjectWorkspace, assertOrigin: () => void) {
  const used = new Map<string, {file: ProjectBlueprintDomain.ScenarioViewFile; revision: number}>()
  let checkComponents: (() => void) | undefined
  return {
    set checkComponents(check: () => void) { checkComponents = check },
    capture(id: string, file: ProjectBlueprintDomain.ScenarioViewFile) {
      used.set(id, {file, revision: file.revision})
      return file.value
    },
    assertCurrent() {
      assertOrigin()
      checkComponents?.()
      for (const [id, {file, revision}] of used) {
        if (workspace.getScenarioViews(id) !== file || file.revision !== revision) {
          throw new Error('规则引用的场景已变化，请重新核对页面决定')
        }
      }
    },
  }
}
