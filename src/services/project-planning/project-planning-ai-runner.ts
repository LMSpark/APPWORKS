/**
 * @module app:services/project-planning-ai-runner
 * 职责：提供应用层 projectPlanning 的 project-planning-ai-runner 能力，围绕 ProjectPlanningAiRunOptions、ProjectPlanningAiRunEvents、ProjectPlanningAiRunCommand 等 4 个公开契约编排项目需求、蓝图规划和 AI 业务注册。
 * 边界：只停留在项目规划阶段，不生成页面 rule/pagedata/script/template，也不越界进入 pageDesign。
 * AI用途：规划模块/页面概要或排查项目策划 Agent 时，用本模块理解 services/project-planning-ai-runner。
 */
/**
 * projectPlanning inline AI runner — 与 蓝图 共享正式 DataView owner。
 *
 * 统一入口：`runProjectPlanningAiSession` → `AiAgentHost.run('projectPlanning', input)`。
 * 调用方注入 `ProjectWorkspace` 与 Base_NavigationInfo DataView owner。
 */
import type { WorkflowDefinitionSource } from '@/services/workflow-designs'
import { createAiRunAdapter, noopTraceSink } from '@spark-appworks/spark-app'
import type {
  AiRunAbortHandler,
  AiRunAdapterState,
  AiRunBeforeFunctionCall,
  AiRunTraceSink,
} from '@spark-appworks/spark-app'
import type { AiAgentHost, AiAgentToolCallOrigin, AiAgentToolCallRecord } from '@spark-appworks/spark-ai/agent'
import { createAiAgentHost } from '@spark-appworks/spark-ai/agent'
import { blueprintObservation } from '@spark-appworks/spark-project-model'
import type { BlueprintSaveReceipt, ProjectBlueprint, ProjectBlueprintTreeNodeData, ProjectWorkspace } from '@spark-appworks/spark-project-model'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import {
  buildProjectPlanningAgentInput, filterBlueprintPlanningRunNodes,
  cloneFrozenPlanningValue, createScopedPlanningFacade,
  PROJECT_PLANNING_MODULE_ID,
  synchronizeProjectPlanningTreeFromDataView, validPlanningAttachment, requirePlanningAttachments,
  type PlanningReadback, type ProjectPlanningAgentWorkflowBindingOptions,
  type ReviewBlueprintChanges, type BlueprintReviewResult, type BlueprintPlanningAgentInput,
  type ProjectPlanningAgentInput,
  type ResolveScopedProjectPlanningRunInputOptions,
} from '@/services/project-planning/project-planning-agent-workflow-binding'
import { activateProjectPlanningAgentWorkflow } from '@/services/ai/agent-workflow-bindings'
import { attachAiDeliveryResult, createAiDeliveryFailureError } from '@/services/ai/ai-delivery-port'
import { createAiAgentTurnCallbacks, type AgentToolReceipt } from '@/services/ai/ai-turn-bridge'
import { createProjectPlanningInlineDeliveryPort } from '@/services/project-planning/project-planning-inline-delivery'

/** 工作台按已展示的材料运行，禁止覆盖指令、需求、附件及入选范围。 */
type ReviewedPlanningOptions = Readonly<{
  /** 工作台必须同时交付原窗口寿命与已展示的材料。无窗口的任务直接采用本次正式查询。 */
  dialog: Readonly<{
    /** 窗口关闭、切域或项目输入变化时失效。 */
    isCurrent: () => boolean
    /** 原窗口所依据的节点、引用和调用范围。 */
    review: ReturnType<typeof capturePlanningReview>
  }>
  /** 重读正式树的原工作区视图。 */
  blueprintDataView: BlueprintWorkspaceDataView
  /** 窗口只发送已展示的项目需求。 */
  userMessage?: never
}> & {readonly [K in keyof ResolveScopedProjectPlanningRunInputOptions]?:never}

/** 直接调用可限定范围，由本次查询确定输入。 */
type DirectPlanningOptions = ResolveScopedProjectPlanningRunInputOptions & Readonly<{
  /** 有人工窗口的调用必须交付已确认材料。 */
  dialog?: never
  /** 默认使用项目需求作为指令。 */
  userMessage?: string
  /** 可单独生成候选，涉及写入时须绑定原工作区视图。 */
  blueprintDataView?: BlueprintWorkspaceDataView
}>

/** 指定本轮策划的范围、蓝图视图及运行结束后是否保存蓝图。 */
export type ProjectPlanningAiRunOptions = (ReviewedPlanningOptions | DirectPlanningOptions) & Readonly<{
  /** 宿主显式启用后才在本轮结束时保存蓝图。 */
  saveBlueprintAfterRun?: boolean
}>

/** 一次派发绑定本次策划请求和项目，重开时不能按最新一条配对。 */
export type PlanningToolReceipt = AgentToolReceipt & Readonly<{
  /** 原策划工作区的正式项目键。 */
  projectId:string
  /** 本次策划命令号，不代表服务生成终态。 */
  requestId:string
}>

/** 项目策划会话向调用方报告工具调用记录的可选回调集合。 */
export type ProjectPlanningAiRunEvents = Readonly<{
  /** tool call 发生时的回调。 */
  onToolCall?: (record: AiAgentToolCallRecord) => void
  /** 回执丢失时交付原服务会话的只读核验入口。 */
  onToolReceiptMissing?: (review: PlanningToolReceipt) => void
}>

/** 原轮次的生成材料与待采纳差异一并交给审核人，引用不代表附件正文版本。 */
type PlanningReview = Parameters<ReviewBlueprintChanges>[0] & Readonly<{
  /** 配对本次智能任务、候选成果与交付回执。 */
  requestId: string
  /** 定位本轮待复核的策划候选。 */
  candidateId: string
  /** 追溯本次任务所采用的定义来源。 */
  definitionSource: WorkflowDefinitionSource
  /** 提交给策划工作流的项目及节点输入。 */
  planningInput: ProjectPlanningAgentInput
  /** 本次策划审查所依据的用户输入。 */
  userMessage: string
}>

/** 在指定工作区运行策划任务，可检查任务是否仍有效并交由调用方审阅蓝图变更。 */
export type ProjectPlanningAiRunCommand = ProjectPlanningAiRunOptions & Readonly<{
  /** 项目工作区编辑器实例。 */
  editor: ProjectWorkspace
  /** 测试或编排层可注入 Host；省略时每次运行新建独立 Host。 */
  host?: AiAgentHost
  /** 人工核对实际差异，未提供时不能写入蓝图。 */
  reviewBlueprintChanges?: (change: PlanningReview) => Promise<BlueprintReviewResult>
  /** 运行期事件回调集合。 */
  events?: ProjectPlanningAiRunEvents
  /** trace 输出 sink。 */
  trace?: AiRunTraceSink
  /** AI run 适配器状态（跨轮次复用）。 */
  adapter?: AiRunAdapterState
  /** tool call 前置拦截钩子。 */
  beforeFunctionCall?: AiRunBeforeFunctionCall
  /** 运行被中止时的回调。 */
  onAbort?: AiRunAbortHandler
}>

/** 关联本轮请求、策划输入和候选标识，分别报告工具调用、蓝图修改和保存状态。 */
export type ProjectPlanningAiRunResult = Readonly<{
  /** 本地运行和实际进入写入阶段的候选标识，独立于正式应用版本。 */
  requestId: string
  /** 定位本轮待复核的策划候选。 */
  candidateId?: string
  /** 仅回传与实际提交命令对应的工具来源，拒绝的提案不进入结果。 */
  toolCall?: AiAgentToolCallOrigin
  /** 本轮宿主实际注册的定义，与应用候选版本分开。 */
  definitionSource: WorkflowDefinitionSource
  /** 本次运行是否观察到至少一次 tool call。 */
  sawToolCall: boolean
  /** 注入 Agent 的完整输入契约。 */
  input: ProjectPlanningAgentInput
  /** 运行结束后项目蓝图是否有未保存变更。 */
  blueprintDirty: boolean
  /** 是否已成功保存项目蓝图变更。 */
  savedBlueprint: boolean
  /** 已通过原命令逐对象回读的正式节点及字段名。失败或整批待核时不给出成功分项。 */
  confirmedObjects?: ReadonlyArray<Readonly<{
    /** 正式节点键。 */
    nodeId: string
    /** 获准执行的动作。 */
    kind: PlanningReview['commands'][number]['kind']
    /** 本次比对的字段名，不保留业务值。 */
    fields: readonly string[]
  }>>
  /** 仅核对本次已回读蓝图的工作区来源，不授予页面发布或数据权限。 */
  matchesConfirmedPlan?: (project: ProjectBlueprint, nodeId: string) => boolean
}>

export async function runProjectPlanningAiSession(
  command: ProjectPlanningAiRunCommand,
): Promise<ProjectPlanningAiRunResult> {
  const knowledge = new AbortController()
  try {
    return await runBoundPlanningSession(command, knowledge)
  } finally {
    knowledge.abort()
  }
}

/** 知识查询只服务本轮策划，取消不撤销已发出的蓝图命令。 */
async function runBoundPlanningSession(
  command: ProjectPlanningAiRunCommand,
  knowledge: AbortController,
): Promise<ProjectPlanningAiRunResult> {
  const editor = command.editor
  const dataViewOwner = command.blueprintDataView
  const projectId = editor.project.projectId.trim()
  if (projectId.length === 0) {
    throw new Error('projectPlanning AI requires a projectId on editor.project.')
  }

  // 每次运行独立 Host：全局 Host 的 ensure 幂等会保留首次 editor 闭包，切换项目后失配。
  const requestId = crypto.randomUUID()
  // 脚本调用同样不能在人工窗口确认后追加一次性覆盖参数。
  if (command.dialog && (!dataViewOwner || 'userMessage' in command || 'planningAttachmentRef' in command ||
    'requirementOverride' in command || 'scopeNodeIds' in command || 'includeEmptyRequirement' in command)) {
    throw new Error('策划窗口必须使用原蓝图视图和已确认材料')
  }
  // 原批保存已证与整次策划完成各自记录。每次运行仅可接受一个蓝图写命令。
  const originalReceipt:{state:BlueprintSaveReceipt['state']|'unconfirmed'}={state:'unconfirmed'}
  let dataViewBlueprintSaved: boolean | undefined
  const receive = command.events?.onToolReceiptMissing
  const receiptData = dataViewOwner?.dataSet
  const scenarioId = receiptData?.scenarioId
  const receipt = receive && receiptData && scenarioId ? {
    projectId,requestId,
    blueprintStatus:()=>originalReceipt.state==='confirmed'&&dataViewBlueprintSaved?'complete' as const:originalReceipt.state,
    receive:(review:AgentToolReceipt) => receive({...review,projectId,requestId}), scenarioId, guard: () => {
      if (receiptData.destroyed || dataViewOwner.dataSet !== receiptData || receiptData.scenarioId !== scenarioId ||
        editor.project.projectId !== projectId) throw Error('原策划工作区已失效')
    },
  } : undefined
  const callbacks=receipt&&!command.host?createAiAgentTurnCallbacks({receipt}):undefined
  const aiAgentHost = command.host ?? createAiAgentHost({
    turnCallbacks: callbacks??createAiAgentTurnCallbacks(), maxToolRounds: 16,
  })

  // 关闭的窗口不能再同步工作区。正式树也可能带回不同的根需求或附件。
  const checkReview = () => {
    if (command.dialog?.isCurrent() === false) throw new Error('策划材料或会话已变化，请重新确认需求和附件')
  }
  checkReview()
  const review = command.dialog?.review
  if (review && !review.matchesOpened(editor.project)) throw new Error('原策划窗口的节点已变化，请重新确认')
  if (dataViewOwner) {
    synchronizeProjectPlanningTreeFromDataView(editor.project, dataViewOwner)
    checkReview()
  } else requirePlanningAttachments(editor.project.blueprintTree)
  const scopeNodeIds = review?.scopeNodeIds ?? command.scopeNodeIds
  const input = buildProjectPlanningAgentInput(editor.project, review?.scopeNodeIds ? {scopeNodeIds:review.scopeNodeIds} : command)
  if (review && !review.matchesRefreshed(editor.project,input)) {
    throw new Error('正式蓝图的节点材料或调用范围已变化，请重新确认需求和附件')
  }
  const planningInput = cloneFrozenPlanningValue(input)
  const userMessage = command.userMessage ?? input.requirement
  const project = editor.project
  const projectRevision = project.revision
  const matchesOriginalNodes = capturePlanningNodes(project)
  const originalMaterial = project.readProjectPlanningInput()
  const queryRevision = dataViewOwner?.queryRevision
  const originalNodes = planningNodeSnapshot(project,input.blueprintNodes,
    scopeNodeIds !== undefined ? 'explicit' : command.includeEmptyRequirement ? 'all' : 'material')
  const session = new PlanningToolSession()
  type AcceptedCandidate = Pick<PlanningReview, 'candidateId'> & Pick<ProjectPlanningAiRunResult, 'toolCall'>
  type Decision=Readonly<{origin:AcceptedCandidate;begin:(()=>void)|undefined}>
  const accepted = new WeakMap<PlanningReview['commands'], Decision>()
  // 占用一次写入机会只防止脚本再次提交。独立复核和暂存完成后才允许记录待核蓝图。
  let beginRecovery: Decision['begin']
  const commandState: { started?: AcceptedCandidate } = {}
  const origin = () => ({requestId, ...commandState.started})
  let confirmedObjects: ProjectPlanningAiRunResult['confirmedObjects']
  let deliveryConflict: Error | undefined
  const assertPlanningInput: PlanningInputCheck = (...[phase, readback]) => {
    if (deliveryConflict) throw deliveryConflict
    if (session.aborted && phase !== 'confirmed') throw new Error('项目策划已取消，禁止发起新的蓝图变更')
    // 原命令确认后查询及蓝图修订已更新，后续状态工具仍须核对原会话。
    if (phase === 'tool' && dataViewBlueprintSaved) {
      checkReview()
      if (editor.project !== project) throw new Error('策划工作区已变化')
      return
    }
    const material = project.readProjectPlanningInput()
    if ((phase === 'confirmed' && readback.conflictNodeId !== null) || editor.project !== project || project.revision !== projectRevision || !matchesOriginalNodes() ||
      command.dialog?.isCurrent() === false ||
      originalMaterial.requirement !== material.requirement || originalMaterial.planningAttachmentRef !== material.planningAttachmentRef ||
      ((phase === 'start' || phase === 'tool') && dataViewOwner?.queryRevision !== queryRevision) ||
      (phase !== 'stage' && dataViewOwner && !matchesPlanningNodes(readback?.tree ?? dataViewOwner.treeProjection(), originalNodes, readback))) {
      if (phase === 'confirmed') {
        const message = '原蓝图命令已确认保存并回读，但工作区已变化。已保留当前编辑，请核对原命令结果，勿重复提交。'
        deliveryConflict = createAiDeliveryFailureError(message, {
          ...origin(), mode: 'manual', status: 'failed', message,
          artifacts: [{ kind: 'project-blueprint', name: 'project-blueprint', status: 'saved' }],
        })
        throw deliveryConflict
      }
      deliveryConflict = new Error('策划输入已过期，请按当前项目需求和蓝图重新生成候选')
      throw deliveryConflict
    }
    if (phase === 'confirmed' && commandState.started) {
      confirmedObjects = Object.freeze(readback.commands.map(item => Object.freeze({
        nodeId: item.nodeId, kind: item.kind, fields: Object.freeze(Object.keys(item.fields)),
      })))
    }
  }
  let confirmedPlan: ProjectPlanningAiRunResult['matchesConfirmedPlan']
  let dataViewCompletionSnapshot: Readonly<{
    projectId: string
    result: ReturnType<ProjectBlueprint['completeProjectPlanning']>
  }> | undefined

  let dataViewRepeatedWriteRejected = false
  const {host: projectPlanningHost, source} = await activateProjectPlanningAgentWorkflow({
    host: aiAgentHost, planningInput, knowledgeSignal: knowledge.signal,
    assertPlanningInput: session.guard(assertPlanningInput),
    reviewBlueprintChanges: session.review(async change => {
      const candidateId = crypto.randomUUID()
      const decision = await command.reviewBlueprintChanges?.(Object.freeze({
        ...change, requestId, candidateId, definitionSource, planningInput, userMessage,
      }))
      const active = () => session.active
      if (decision === undefined || decision === 'cancel' || !active()) return 'cancel'
      // 只有重算后的命令能占用本次写入机会。复查摘要、回执和保存使用相同的命令实例。
      if (!decision.confirm && decision.decisions.some(item => item.decision === 'revise')) throw Error('人工修订必须确认最终差异')
      const toolCall = change.toolCall
      return {
        decisions: decision.decisions,
        confirm: async selected => {
          if (!active() || (decision.confirm && await decision.confirm(selected) !== 'submit')) return 'cancel'
          if (!active()) return 'cancel'
          let begin: (() => void) | undefined
          if (callbacks) {
            if (!toolCall?.callId || !toolCall.serviceTurn) throw Error('原蓝图命令缺少服务轮次或工具调用号')
            if (!dataViewOwner) throw Error('原蓝图工作区已失效')
            const commands = selected.map(item => item.kind !== 'create' ? item : {
              ...item, fields: Object.fromEntries(Object.entries(item.fields).filter(([key]) => dataViewOwner.hasOutput(key))),
            })
            const target = await blueprintObservation.prepare({projectId,candidateId,callId:toolCall.callId,commands})
            if (!active()) return 'cancel'
            begin = await callbacks.prepareBlueprintCheck(toolCall,target)
            if (!active()) return 'cancel'
          }
          accepted.set(selected,{origin:{candidateId,...(toolCall ? {toolCall} : {})},begin})
          return 'submit'
        },
      }
    }),
    ...(scopeNodeIds === undefined ? {} : {
      scopedPlanning: createScopedPlanningFacade(editor.project, input, review?.scopeNodeIds ? 'revise' : 'read'),
    }),
    getProjectPlanningEditor: (context) => {
      if (context.moduleInstanceId !== projectId) {
        throw new Error(
          `projectPlanning editor mismatch: expected "${projectId}", got "${context.moduleInstanceId}".`,
        )
      }
      return editor
    },
    ...(dataViewOwner === undefined ? {} : { blueprintDataView: dataViewOwner }),
    getDataViewCompletionResult: (completionProjectId) => dataViewCompletionSnapshot?.projectId === completionProjectId
      ? dataViewCompletionSnapshot.result
      : undefined,
    onBlueprintDispatch:()=>{
      if (!commandState.started) throw Error('蓝图保存没有对应的原采纳决定')
      session.guard(assertPlanningInput)('stage')
      const register=beginRecovery
      beginRecovery=undefined
      register?.()
    },
    onBlueprintReceipt:proof=>{
      if(proof.projectId===projectId&&commandState.started&&originalReceipt.state==='unconfirmed')originalReceipt.state=proof.state
    },
    onDataViewCompletionConfirmed: (completionProjectId, result) => {
      if (completionProjectId !== projectId) throw new Error('项目策划 DataView completion snapshot 项目身份不匹配')
      dataViewCompletionSnapshot = { projectId: completionProjectId, result }
      dataViewBlueprintSaved = true
      if (result.ok && commandState.started && confirmedObjects) {
        confirmedPlan = untilBlueprintChange(project, captureConfirmedPlan(project, confirmedObjects))
      }
    },
    tryBeginDataViewBlueprintWrite: (writeProjectId, commands) => {
      if (writeProjectId !== projectId) throw new Error('项目策划 DataView 写入命令项目身份不匹配')
      if (commandState.started) return false
      session.guard(assertPlanningInput)('stage')
      const candidate = accepted.get(commands)
      if (!candidate) throw new Error('本次蓝图命令缺少对应的人工采纳决定')
      accepted.delete(commands)
      beginRecovery = candidate.begin
      commandState.started = candidate.origin
      return true
    },
    onRepeatedDataViewBlueprintWrite: (writeProjectId) => {
      if (writeProjectId !== projectId) throw new Error('项目策划重复 DataView 命令项目身份不匹配')
      dataViewRepeatedWriteRejected = true
      dataViewCompletionSnapshot = {
        projectId,
        result: {
          ok: false,
          code: 'PROJECT_PLANNING_BLUEPRINT_PARTIAL',
          msg: '本次 AI 运行已确认一个蓝图 DataView 命令；后续计划变更遭拒，不能将整个策划报告为完成。',
          fix: '保留未提交计划；待支持多命令的可恢复提交合同后继续。',
          requiredCapabilities: ['replaceBlueprintChildren'],
          missingFacts: ['后续计划变更未提交'],
          nextStep: '停止本次策划完成报告，保留已保存节点及剩余计划。',
        },
      }
    },
  })
  const definitionSource = Object.freeze({...source})
  assertPlanningInput('start')
  let sawToolCall = false
  const adapter = command.adapter ?? createAiRunAdapter()
  const outcome = await session.run(() => adapter.run({
    host: projectPlanningHost,
    alias: PROJECT_PLANNING_MODULE_ID,
    runId: requestId,
    input: planningInput,
    ...(command.beforeFunctionCall === undefined ? {} : { beforeFunctionCall: session.approval(projectId, command.beforeFunctionCall) }),
    onAbort: reason => {
      if (!session.cancel()) return
      knowledge.abort()
      command.onAbort?.(reason)
    },
    trace: createProjectPlanningTraceSink({
      trace: command.trace,
      session,
      onToolCall: (record) => {
        sawToolCall = true
        command.events?.onToolCall?.(record)
      },
    }),
    userMessage,
  })).catch((cause: unknown) => ({cause})).finally(()=>callbacks?.releaseBlueprintCheck())

  // 即使脚本捕获异常，宿主仍须报告原命令已保存、工作区未同步。
  if (deliveryConflict) throw deliveryConflict
  if(originalReceipt.state==='not-applied'){
    const message='原蓝图命令明确未应用，请核对当前草稿并重新审查，勿重发原操作。'
    throw createAiDeliveryFailureError(message,{...origin(),mode:'manual',status:'failed',message,artifacts:[]})
  }
  // 仅原命令的待核验状态能证明有未结结果，人工编辑同样会令视图变脏。
  const owner = commandState.started && !dataViewBlueprintSaved ? dataViewOwner : undefined
  const receiptUnknown = owner?.hasUnconfirmedSave === true
  const pending = receiptUnknown || owner?.hasPendingBlueprintCommand === true || owner?.hasPendingChildCreate === true
  if (typeof outcome === 'object' && !dataViewBlueprintSaved && !pending) {
    if (!commandState.started) throw outcome.cause
    const message = outcome.cause instanceof Error ? outcome.cause.message : String(outcome.cause)
    throw attachAiDeliveryResult(new Error(message, { cause: outcome.cause }), {
      ...origin(), mode: 'manual', status: 'failed', message, artifacts: [],
    })
  }
  if (!commandState.started && outcome !== 'aborted') assertPlanningInput('start')
  const blueprintDirty = editor.project.blueprintDirty
  const delivery = createProjectPlanningInlineDeliveryPort()
  const deliveryContext = {
    editor,
    saveBlueprintAfterRun: command.saveBlueprintAfterRun === true,
    ...(dataViewBlueprintSaved === undefined ? {} : { dataViewBlueprintSaved }),
    dataViewBlueprintPending: pending,
    receiptUnknown,
    dataViewBlueprintRepeatRejected: dataViewRepeatedWriteRejected,
  }
  const deliveryResult = {...await delivery.save(deliveryContext), ...origin()}
  await delivery.trace(deliveryContext, deliveryResult)
  if (typeof outcome === 'object') {
    const message = deliveryResult.status === 'saved'
      ? '原蓝图命令已确认保存，后续策划失败，请勿重复提交。'
      : deliveryResult.message ?? '原蓝图命令仍待核验，请勿重复提交。'
    throw attachAiDeliveryResult(new Error(message, {cause: outcome.cause}), {...deliveryResult, status: 'failed', message})
  }
  if ((outcome === 'aborted' || session.aborted) && deliveryResult.status !== 'failed') {
    const message = deliveryResult.status === 'saved'
      ? '项目策划已取消，原蓝图命令已确认保存，请勿重复提交。'
      : '项目策划已取消，本次没有已确认的蓝图保存结果。'
    throw createAiDeliveryFailureError(message, { ...deliveryResult, status: 'failed', message })
  }
  if (deliveryResult.status === 'failed') {
    throw createAiDeliveryFailureError(
      deliveryResult.message ?? 'projectPlanning delivery failed.',
      deliveryResult,
    )
  }

  return {
    ...origin(),
    definitionSource,
    sawToolCall,
    input: planningInput,
    blueprintDirty,
    savedBlueprint: deliveryResult.status === 'saved',
    ...(deliveryResult.status === 'saved' && confirmedObjects ? {confirmedObjects} : {}),
    ...(deliveryResult.status === 'saved' && confirmedPlan ? { matchesConfirmedPlan: confirmedPlan } : {}),
  }
}

type CreateProjectPlanningTraceSinkOptions = Readonly<{
  trace: AiRunTraceSink | undefined
  session: PlanningToolSession
  onToolCall(record: AiAgentToolCallRecord): void
}>

function createProjectPlanningTraceSink(
  options: CreateProjectPlanningTraceSinkOptions,
): AiRunTraceSink {
  const trace = () => options.session.active ? options.trace ?? noopTraceSink : noopTraceSink
  return {
    appendUserMessage: (content) => trace().appendUserMessage(content),
    appendEvent: (event) => trace().appendEvent(event),
    appendDelta: (delta) => trace().appendDelta(delta),
    appendReasoning: (reasoning) => trace().appendReasoning(reasoning),
    appendToolCall: (record) => {
      if (options.session.active) trace().appendToolCall(record)
      if (options.session.active) options.onToolCall(record)
    },
    appendError: (message) => trace().appendError(message),
    markAborted: (message) => { if (options.session.running) options.trace?.markAborted(message) },
    finish: () => { if (options.session.running) options.trace?.finish() },
    reset: () => trace().reset(),
  }
}

/** 策划命令与回读投影必须属于输入时的应用。 */
type PlanningNodeSnapshot = Readonly<{
  scope: 'explicit' | 'all' | 'material'
  root: ReturnType<ProjectBlueprint['readBlueprintNodePlanningInput']>
  /** 正式回读替换整树，未进入提示词的原节点也不可借本次保存更换页面或数据引用。 */
  invocations: ReadonlyMap<string, (node: ProjectBlueprintTreeNodeData) => boolean>
  projectId: string
  nodes: ReadonlyMap<string, BlueprintPlanningAgentInput & Readonly<{parentNodeId: string | undefined; capabilityName: string | undefined; menuTitle: string | undefined}>>
}>

/** 窗口和运行器使用同一份范围与字段规则，正式查询更新实例后按内容重新核对。 */
function planningNodeSnapshot(project: ProjectBlueprint, selected: readonly BlueprintPlanningAgentInput[],
  scope: PlanningNodeSnapshot['scope']): PlanningNodeSnapshot {
  return {
    scope,
    root: project.readBlueprintNodePlanningInput(project.blueprintTree.nodeId),
    projectId: project.projectId,
    invocations: new Map(project.flatRows.map(node => [node.id, node.captureInvocation()])),
    nodes: new Map(selected.map(node => {
      const original = project.findNodeById(node.nodeId)?.toNodeData()
      return [node.nodeId, {...node, parentNodeId: original?.parentNodeId, capabilityName: original?.capability.name, menuTitle: original?.navigation?.title}]
    })),
  }
}

/** 工作台按原键圈定范围。默认材料只列有需求或附件的节点，显式选择可包含空说明。 */
export function capturePlanningReview(project: ProjectBlueprint, scopeNodeIds?: readonly string[]) {
  const root = project.blueprintTree.nodeId
  const all = project.readBlueprintPlanningInputs().map(node => Object.freeze(node))
  const targets = Object.freeze(all.filter(node => node.nodeId !== root))
  const nodes = Object.freeze(filterBlueprintPlanningRunNodes(all, scopeNodeIds === undefined ? {} : {scopeNodeIds}))
  const scope = scopeNodeIds === undefined ? undefined : Object.freeze(nodes.map(node => node.nodeId))
  if (scope && (!scope.length || scope.includes(root))) throw Error('局部策划选区须包含非根节点且不能包含根节点')
  const snapshot = planningNodeSnapshot(project,nodes,scope ? 'explicit' : 'material')
  const matches = capturePlanningNodes(project)
  return Object.freeze({
    nodes, targets, scopeNodeIds: scope,
    matchesOpened:(current:ProjectBlueprint) => current === project && matches(),
    matchesRefreshed:(current:ProjectBlueprint,input:ProjectPlanningAgentInput) =>
      current === project && input.projectId === snapshot.projectId && input.blueprintNodes.length === nodes.length &&
      input.blueprintNodes.every((node,index)=>node.nodeId === nodes[index]?.nodeId) &&
      matchesPlanningNodes(current.blueprintTree,snapshot),
  })
}

/** 以原入选节点为准，命令中间态可能只装载单行，完整树仅在派发前和正式回读后核对。 */
function matchesPlanningNodes(
  tree: ProjectBlueprint['blueprintTree'],
  original: PlanningNodeSnapshot,
  readback?: PlanningReadback,
): boolean {
  if (tree.nodeId !== original.root.nodeId) return false
  if (!original.nodes.has(tree.nodeId)) {
    const attachment = tree.source['planningAttachmentRef']
    if (original.root.requirement !== (tree.capability.description?.trim() ?? '') ||
      original.root.planningAttachmentRef !== (typeof attachment === 'string' ? attachment.trim() || undefined : undefined)) return false
  }
  // 正式记录已核验，工作区投影也必须反映本次更新，其余输入仍按原值核对。
  const updates = new Map<string, Readonly<Record<string, unknown>>>()
  const moves = new Map<string, string>(), created = new Set<string>()
  for (const command of readback?.commands ?? []) {
    if (command.kind === 'create') created.add(command.nodeId)
    if (command.kind === 'move') moves.set(command.nodeId, command.parentNodeId)
    if (command.kind === 'update') updates.set(command.nodeId, command.fields)
  }
  const remaining = new Map(original.invocations)
  const pending = new Map(original.nodes)
  const nodes: ProjectBlueprintTreeNodeData[] = [tree]
  for (const node of nodes) {
    const isCreated = created.delete(node.nodeId)
    if (node.projectId !== original.projectId || !validPlanningAttachment(node, isCreated)) return false
    if (!isCreated) {
      if (!remaining.get(node.nodeId)?.(node)) return false
      remaining.delete(node.nodeId)
    }
    const input = original.nodes.get(node.nodeId)
    // 自动范围还要发现新入选的材料。本轮已核验的新增和需求更新属于输出。
    if (!input && original.scope !== 'explicit' && !isCreated) {
      const ref = node.source['planningAttachmentRef']
      const attachment = typeof ref === 'string' ? ref.trim() : ''
      const selected = filterBlueprintPlanningRunNodes([{
        nodeId: node.nodeId, kind: node.kind, title: node.navigation?.title ?? node.capability.name,
        requirement: typeof updates.get(node.nodeId)?.['memo'] === 'string' ? '' : node.capability.description?.trim() ?? '',
        ...(attachment ? {planningAttachmentRef: attachment} : {}),
      }], {includeEmptyRequirement: original.scope === 'all'})
      if (selected.length) return false
    }
    if (input) {
      if (!pending.delete(node.nodeId) || input.scenarioId !== node.dataSpace?.scenarioId) return false
      if (input.parentNodeId === undefined || node.parentNodeId !== (moves.get(node.nodeId) ?? input.parentNodeId)) return false
      const fields = updates.get(node.nodeId)
      const attachment = node.source['planningAttachmentRef']
      const expectedName = fields?.['name']
      const expectedMemo = fields?.['memo']
      // 采纳能力改名只影响未另设标题的展示名，不授权替换独立菜单标题。
      const titleChanged = (expectedName ?? input.capabilityName) !== node.capability.name ||
        input.menuTitle !== node.navigation?.title
      const requirement = typeof expectedMemo === 'string' ? expectedMemo.trim() : input.requirement
      if (input.kind !== node.kind || titleChanged ||
        requirement !== (node.capability.description?.trim() ?? '') ||
        input.planningAttachmentRef !== (typeof attachment === 'string' ? attachment.trim() || undefined : undefined)) return false
    }
    for (const child of node.children ?? []) nodes.push(child)
  }
  return pending.size === 0 && remaining.size === 0 && created.size === 0
}

/** 原审批与确认回读分别捕获工作区节点。即使直接修改后改回，也不能继续使用旧决定。 */
function capturePlanningNodes(project: ProjectBlueprint) {
  const nodes = project.flatRows.map(node => {
    const id = node.id
    const matches = node.capturePlanningSource('target')
    return () => project.findNodeById(id) === node && matches()
  })
  return () => project.flatRows.length === nodes.length && nodes.every(matches => matches())
}

/** 在正式回读装入编辑器时固定策划依据。之后切换页面可复用，替换同名节点则失效。 */
function captureConfirmedPlan(project: ProjectBlueprint, confirmed: NonNullable<ProjectPlanningAiRunResult['confirmedObjects']>) {
  // 根只用于核工作区版本。页面来源仅交给原批逐项回读成功的节点。
  const eligible = new Set([project.blueprintTree.nodeId, ...confirmed.map(item => item.nodeId)])
  const material = project.readProjectPlanningInput()
  const matchesNodes = capturePlanningNodes(project)
  return (current: ProjectBlueprint, nodeId: string): boolean => {
    if (current !== project || current.blueprintDirty || !eligible.has(nodeId) || !current.findNodeById(nodeId)) return false
    const input = current.readProjectPlanningInput()
    return input.requirement === material.requirement && input.planningAttachmentRef === material.planningAttachmentRef &&
      matchesNodes()
  }
}

/** 四条正式回读路径均在确认回调后同步标记根节点清洁。只接纳该次通知，重载或嵌套改写都使来源失效。 */
function untilBlueprintChange(project: ProjectBlueprint, matches: NonNullable<ProjectPlanningAiRunResult['matchesConfirmedPlan']>) {
  const cleanRevision = project.revision + 1
  let state: 'pending' | 'confirmed' | 'expired' = 'pending'
  const release = project.subscribe(event => {
    if (event.type !== 'blueprint.changed') return
    if (state === 'pending' && event.scope === 'root' && event.revision === cleanRevision && !project.blueprintDirty) {
      state = 'confirmed'
      return
    }
    state = 'expired'
    release()
  })
  return (current: ProjectBlueprint, nodeId: string) => state === 'confirmed' && matches(current, nodeId)
}

/** 仅适配器运行期间接收新工具和审批。已派发命令的确认仍按原批次独立办理。 */
class PlanningToolSession {
  aborted = false
  running = false
  get active() { return this.running && !this.aborted }

  async run<T>(invoke: () => Promise<T>): Promise<T> {
    this.running = true
    try { return await invoke() } finally { this.running = false }
  }

  guard(check: PlanningInputCheck): PlanningInputCheck {
    return (...args) => {
      if (!this.running && args[0] !== 'confirmed') throw Error('策划工具会话已结束')
      check(...args)
    }
  }

  cancel(): boolean {
    if (!this.active) return false
    this.aborted = true
    return true
  }

  /** 审批者只读本次副本。等待期间换应用、实例、工具或参数均不能沿用原决定。 */
  approval(projectId: string, approve: AiRunBeforeFunctionCall): AiRunBeforeFunctionCall {
    return async call => {
      const current = () => this.active && call.moduleId === PROJECT_PLANNING_MODULE_ID &&
        call.moduleInstanceId === projectId && call.instanceId.trim().length > 0
      if (!current()) return {status:'abort'}
      const original = cloneFrozenPlanningValue(call)
      const decision = await approve(original)
      if (!current() ||
        original.instanceId !== call.instanceId || original.toolName !== call.toolName ||
        JSON.stringify(original.args) !== JSON.stringify(call.args)) return {status:'abort'}
      return decision
    }
  }

  review(invoke: ReviewBlueprintChanges): ReviewBlueprintChanges {
    return async change => this.active ? invoke(change) : 'cancel'
  }
}

type PlanningInputCheck = NonNullable<ProjectPlanningAgentWorkflowBindingOptions['assertPlanningInput']>
