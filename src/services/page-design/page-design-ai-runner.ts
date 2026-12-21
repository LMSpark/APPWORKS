/**
 * @module app:services/page-design-ai-runner
 * 职责：提供应用层 pageDesign 的 page-design-ai-runner 能力，围绕 PageDesignAiRunOptions、PageDesignAiRunEvents、PageDesignAiRunCommand 等 4 个公开契约 接线 AI runner、业务门禁、知识服务或编辑器状态。
 * 边界：只编排 app 层页面设计流程，不替代 spark-ai Host，也不直接实现底层组件渲染器。
 * AI用途：排查 pageDesign 会话、工具门禁或页面三文件生成链路时，用本模块定位 services/page-design-ai-runner。
 */
/**
 * 蓝图 面板内 pageDesign AI — 使用 蓝图 当前 ProjectWorkspace。
 *
 * `command.editor` 必须与手动编辑同一 `editor.project`，保存/撤销语义一致。
 * 工具编辑直接进入 蓝图 当前正式文件 DataView。
 */
import type { WorkflowDefinitionSource } from '@/services/workflow-designs'
import { createAiRunAdapter, noopTraceSink } from '@spark-appworks/spark-app'
import type {
  AiRunAbortHandler,
  AiRunAdapterState,
  AiRunBeforeFunctionCall,
  AiRunTraceSink,
} from '@spark-appworks/spark-app'
import type { AiAgentToolCallOrigin, AiAgentToolCallRecord } from '@spark-appworks/spark-ai/agent'
import { PAGE_TOOL_REFERENCE_CHECK_VERSION, PageBindingConflictError, resolvePageCandidateCall, type PageCandidateRegistry, type ScenarioConfigReader } from './page-tool-call'
import { readConfigPageScenarioCall } from '@/platform-adapters/application-access/application-scope'
import { createAiAgentHost } from '@spark-appworks/spark-ai/agent'
import {
  PAGE_TOOL_FILE_NAMES,
  PageTool,
  type PageToolFileName,
  type ProjectActivePageProjection,
  type ProjectWorkspace,
} from '@spark-appworks/spark-project-model'
import {
  PAGE_DESIGN_MODULE_ID,
  assertPageDesignRunGateAllowed,
  capturePagePlanningSource,
  resolvePageDesignPlanningContext,
  type PageDesignAllowedOperations,
  type PageDesignRunInput,
  type PageDesignRunMode,
} from '@/services/page-design/page-design-agent-workflow-binding'
import { activatePageDesignAgentWorkflow } from '@/services/ai/agent-workflow-bindings'
import { createAiAgentTurnCallbacks } from '@/services/ai/ai-turn-bridge'
import { createAiDeliveryFailureError, type AiDeliveryResult } from '@/services/ai/ai-delivery-port'
import { createDefinitionDrafts } from './page-design-definition-drafts'
import { createPageDesignInlineDeliveryPort, type SavePageDesignFile } from '@/services/page-design/page-design-inline-delivery'
import {
  bindPageDesignRunContext,
  capturePageDesignOperations,
  clearPageDesignRunContext,
  readPageDesignRunContext,
} from '@/services/page-design/page-design-gates'

/** 指定页面设计需求和运行方式，可限定允许的修改并要求保留已有交互。 */
export type PageDesignAiRunOptions = {
    /** 本次提交给页面设计任务的需求描述。 */
description: string
  /** 配对本次智能任务、候选成果与交付回执。 */
  requestId?: string
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId?: string
    /** 本轮页面设计采用的执行模式。 */
mode?: PageDesignRunMode
    /** 限制当前任务可执行的页面操作范围。 */
allowedOperations?: PageDesignAllowedOperations
    /** 是否要求本次生成保留已有交互。 */
preserveExistingInteractions?: boolean
}

/**
 * 蓝图 侧 channel：仅转发 tool call 状态，不承载 stream/delta/reasoning（见 trace / spark-ai）。
 */
export type PageDesignAiRunEvents = {
  /** 交付前中断时仅交回本轮受限脚本改过的文件，由宿主核原行后恢复。 */
  onInterruptedFiles?: (files: PageDesignAiRunResult['fileCandidates']) => void
    /** 收到工具调用记录时通知工作台展示本次执行情况。 */
onToolCall?: (record: AiAgentToolCallRecord) => void
}

/** 为指定页面的 AI 设计任务提供工作区、候选管理、场景读取及运行事件处理。 */
export type PageDesignAiRunCommand = PageDesignAiRunOptions & PageCandidateRegistry & {
  /** 宿主用于交付前核对已装载的工作配置。 */
  readScenarioConfig?: ScenarioConfigReader
    /** 本次候选必须归属的页面工具标识。 */
pageId: string
    /** 提供当前项目蓝图和页面工具的工作区实例。 */
editor: ProjectWorkspace
  /** 宿主固定本次工作区与owner lease；不暴露为用户需求输入。 */
  assertCurrent?:()=>void

    /** 供工作台订阅本轮执行进展的回调集合。 */
events?: PageDesignAiRunEvents
    /** 接收本次运行的跟踪信息，供回看工具调用过程。 */
trace?: AiRunTraceSink
    /** 承接本轮模型执行、取消和状态查询的宿主适配器。 */
adapter?: AiRunAdapterState
    /** 工具执行前由宿主核对本次调用并返回审批决定。 */
beforeFunctionCall?: AiRunBeforeFunctionCall
    /** 本轮运行中止时接收中止原因。 */
onAbort?: AiRunAbortHandler
    /** 发给模型的本轮用户消息，缺省时使用页面设计需求。 */
userMessage?: string
  /** 只有宿主显式启用后才在 inline run 结束时交付；蓝图 默认手动保存。 */
  saveDirtyFilesAfterRun?: boolean
  /** 仅提交本次变更且允许交付的页面文件，可进一步指定文件范围。 */
  deliverySaveFileNames?: readonly PageToolFileName[]
  /** 蓝图当前 PageTool 文件 DataView 保存入口；autoSave时必需。 */
  savePageFile?: SavePageDesignFile
}

/** 返回页面设计候选及规则检查和交付结果，并提供审阅目标核对方法。 */
export type PageDesignAiRunResult = {
  /** 本轮宿主实际注册的定义，与应用候选版本分开。 */
  definitionSource: WorkflowDefinitionSource
  /** 采纳时复核原蓝图与场景。人工稿另验实际正文，仅直接采纳沿用原候选校验。 */
  assertReviewTarget: (name: PageToolFileName, decision: 'accept' | 'modified') => void
  /** 原请求候选的静态引用检查记录，不代表预览或发布结果。 */
  ruleValidation: string
  /** 配对本次智能任务、候选成果与交付回执。 */
  requestId: string
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId?: string
  /** 本次页面设计任务的实际交付结果。 */
  delivery: AiDeliveryResult
  /** 检查组件规则和场景绑定所得的结论。 */
  ruleCheck: CandidateRuleCheck
  /** 仅标记是否观察到工具调用，独立于交付确认。 */
  sawToolCall: boolean
    /** 本次运行完成时读取的页面文件内容。 */
files: ProjectActivePageProjection
    /** 返回结果时工作区仍有本地修改的文件名。 */
  dirtyFileNames: PageToolFileName[]
  /** 相对于进入本轮时内容有变化的文件，区别于历史草稿和只读工具调用。 */
  changedFileNames: PageToolFileName[]
  /** 同一请求中由受限脚本写入、交付前仍匹配的文件，未必已获准保存。 */
  candidateFileNames: PageToolFileName[]
  /** 本轮脚本最终候选与启动时原稿，仅用于本地人工复核。 */
  fileCandidates: ReadonlyArray<Readonly<{
    /** 原页面工具内的文件名。 */
    name: PageToolFileName
    /** 启动时的原稿。 */
    before: string
    /** 受限脚本最终交出的候选。 */
    proposed: string
    /** 实际改动该稿的派发记录，缺少来源的编辑不能借用另一文件的调用。 */
    toolCalls?: readonly AiAgentToolCallOrigin[]
  }>>
    /** 本次交付流程已确认保存的文件名，不含仅生成的候选。 */
savedDirtyFileNames: PageToolFileName[]
}

export async function runPageDesignAiSession(input: PageDesignAiRunCommand): Promise<PageDesignAiRunResult> {
  const knowledge = new AbortController()
  let invalidated = false
  const release = input.editor.project.subscribe(event => {
    if (event.type === 'blueprint.changed' || event.type === 'selection.changed') invalidated = true
  })
  try {
    return await runBoundPageDesignSession({ ...input, assertCurrent: () => {
      input.assertCurrent?.()
      if (invalidated) throw new Error('PAGE_DESIGN_NODE_CHANGED: 蓝图或入口已切换')
    } }, knowledge)
  } finally { knowledge.abort(); release() }
}

async function runBoundPageDesignSession(input: PageDesignAiRunCommand, knowledge: AbortController): Promise<PageDesignAiRunResult> {
  const { scenarioId, allowedOperations, ...request } = input
  const limits = allowedOperations === undefined ? undefined : capturePageDesignOperations(allowedOperations)
  const command = {
    ...request,
    ...(scenarioId === undefined || limits?.dataSet === false ? {} : { scenarioId }),
    ...(limits === undefined ? {} : { allowedOperations: limits }),
    ...(input.deliverySaveFileNames === undefined ? {} : { deliverySaveFileNames: Object.freeze([...input.deliverySaveFileNames]) }),
  }
  const requestId = command.requestId?.trim() ?? crypto.randomUUID()
  if (!requestId) throw new Error('pageDesign requires requestId')
  if (readPageDesignRunContext(requestId) !== undefined) throw new Error('PAGE_DESIGN_REQUEST_ACTIVE: requestId 已被占用')
  const pageId = command.pageId.trim()
  const description = command.description.trim()
  if (!pageId) throw new Error('pageDesign AI requires a pageId.')
  if (!description) throw new Error('pageDesign AI requires a description.')

  command.assertCurrent?.()
  const page = assertActivePageToolLoaded(command.editor, pageId)
  const before = new Map(PAGE_TOOL_FILE_NAMES.map(name => [name, page.getFileText(name)] as const))
  const fileCalls = new Map<PageToolFileName, Set<AiAgentToolCallOrigin>>()
  const written = new Map<PageToolFileName, string>()
  // 首次写入沿用需求发起时的正式查询和草稿。后续写入沿用本轮上次编辑。
  const draftsByFile = new Map(PAGE_TOOL_FILE_NAMES.map(name => [name, page.captureFileEditSource(name)] as const))
  const session = { aborted: false, editing: true }
  const assertTarget = (): void => {
    if (session.aborted) throw new Error('页面 AI 编辑已取消，禁止继续修改')
    command.assertCurrent?.()
    assertReviewTarget()
  }
  const assertReviewTarget = (): void => {
    const project = command.editor.project
    origin.assertCurrent()
    const { summary: current } = resolvePageDesignPlanningContext(project, pageId)
    if (!originalNode || project.findNodeById(summary.nodeId) !== originalNode || current.nodeId !== summary.nodeId
      || originalNode.toNodeData().dataSpace?.scenarioId !== originalScenarioId
      || current.title !== summary.title || current.path !== summary.path || current.effectiveDescription !== summary.effectiveDescription) {
      throw new Error('PAGE_DESIGN_NODE_CHANGED: 原页面入口或策划已变化')
    }
    assertPageDesignRunGateAllowed(current, command.mode)
    if (command.scenarioId !== undefined && command.editor.getScenarioDefinitions(command.scenarioId) !== scene) {
      throw new Error('PAGE_DESIGN_SCENARIO_SCOPE: 原场景定义实例已变化')
    }
    if (command.editor.project.getActivePage() !== page || !page.isLoaded) {
      throw new Error('PAGE_DESIGN_REQUEST_MISMATCH: 本轮页面实例已变化')
    }
  }

  const planning = resolvePageDesignPlanningContext(command.editor.project, pageId)
  const { summary } = planning
  const originalNode = command.editor.project.findNodeById(summary.nodeId)
  const originalScenarioId = originalNode?.toNodeData().dataSpace?.scenarioId
  const origin = capturePagePlanningSource(command.editor.project, summary.nodeId)
  assertPageDesignRunGateAllowed(summary, command.mode)
  if (command.scenarioId !== undefined) {
    const call = readConfigPageScenarioCall(summary.path, originalScenarioId)
    if (!originalNode || command.scenarioId === '' || command.scenarioId.trim() !== command.scenarioId || !call.scenarioIds.includes(command.scenarioId)) {
      throw new Error('PAGE_DESIGN_SCENARIO_SCOPE: 当前蓝图入口未声明该场景')
    }
  }

  const scene = command.scenarioId === undefined ? undefined
    : await command.editor.loadScenarioDefinitions({ scenarioId: command.scenarioId })
  assertTarget()
  const drafts = scene ? { definitionDrafts: createDefinitionDrafts(scene) } : {}
  const pageInput = Object.freeze(buildPageDesignRunInput({
    requestId, pageId, projectId: command.editor.project.projectId,
    options: command, planning,
  }))
  const {host: pageDesignHost, source: definitionSource} = await activatePageDesignAgentWorkflow({
    pageInput, knowledgeSignal: knowledge.signal,
    host: createAiAgentHost({ turnCallbacks: createAiAgentTurnCallbacks(), maxToolRounds: 16 }),
    getPageDesignEditor: (context) => {
      if (context.moduleInstanceId !== requestId) {
        throw new Error(`pageDesign editor mismatch: expected "${requestId}", got "${context.moduleInstanceId}".`)
      }
      return command.editor
    },
  })

  if (readPageDesignRunContext(requestId) !== undefined) throw new Error('PAGE_DESIGN_REQUEST_ACTIVE: requestId 已被占用')
  assertTarget()
  bindPageDesignRunContext(requestId, {
    ...drafts,
    pageId,
    nodeId: summary.nodeId,
    assertCurrent: () => {
      if (!session.editing) throw new Error('PAGE_DESIGN_REQUEST_MISSING: 本轮编辑已结束')
      assertTarget()
    },
    beginFileWrite: (name, toolCall) => {
      const previous = page.getFileText(name)
      let current: boolean | undefined
      try { current = draftsByFile.get(name)?.() } catch (cause) {
        throw new Error(`PAGE_DESIGN_FILE_CHANGED: ${name} 原文件查询已失效，请重新核对需求`, {cause})
      }
      if (!current || previous !== (written.get(name) ?? before.get(name))) {
        throw new Error(`PAGE_DESIGN_FILE_CHANGED: ${name} 草稿已变化，请重新核对需求`)
      }
      return () => {
        assertTarget()
        const text = page.getFileText(name)
        if (session.editing && text !== previous) {
          written.set(name, text)
          if (text === before.get(name)) fileCalls.delete(name)
          else if (toolCall) {
            const calls = fileCalls.get(name) ?? new Set<AiAgentToolCallOrigin>()
            calls.add(toolCall)
            fileCalls.set(name, calls)
          }
          draftsByFile.set(name, page.captureFileEditSource(name))
        }
      }
    },
    ...(command.scenarioId === undefined ? {} : { scenarioId: command.scenarioId }),
    ...(command.allowedOperations === undefined ? {} : { allowedOperations: command.allowedOperations }),
    ...(command.deliverySaveFileNames === undefined ? {} : { deliverySaveFileNames: command.deliverySaveFileNames }),
  })
  let candidateCheck: PageDesignAiRunResult['ruleCheck']['candidate'] = '未执行'
  let ruleFailure: Error | undefined
  let ruleValidation = '规则引用检查未执行'
  const missingScenes = new Set<string>()
  let assertComponents: (() => void) | undefined
  const captureCandidates = () => Object.freeze(Array.from(before).flatMap(([name, original]) => {
      const proposed = written.get(name)
      const calls = fileCalls.get(name)
    return proposed === undefined || original === proposed ? [] : [Object.freeze({
      name, before: original, proposed, ...(calls ? {toolCalls: Object.freeze([...calls])} : {}),
    })]
    }))
  const interrupted = () => command.events?.onInterruptedFiles?.(captureCandidates().filter(({name}) => {
    // 原视图不可核对时，交给宿主登记待恢复。已证实替换的草稿不能自动撤回。
    try { return draftsByFile.get(name)?.() !== false } catch { return true }
  }))
  let sawToolCall = false
  const adapter = command.adapter ?? createAiRunAdapter()
  try {
    const outcome = await adapter.run({
    host: pageDesignHost,
    alias: PAGE_DESIGN_MODULE_ID,
    input: pageInput,
    ...(command.beforeFunctionCall === undefined ? {} : { beforeFunctionCall: command.beforeFunctionCall }),
    onAbort: reason => {
      session.aborted = true
      knowledge.abort()
      command.onAbort?.(reason)
    },
    trace: createPageDesignTraceSink({
      trace: command.trace,
      events: command.events,
      onToolCall: (record) => {
        sawToolCall = true
        command.events?.onToolCall?.(record)
      },
    }),
    userMessage: command.userMessage ?? description,
    })
    if (outcome === 'aborted') throw new Error('页面 AI 编辑已取消，未自动提交本轮草稿')
    assertTarget()
    const rule = written.get('rule.json')
    if (rule !== undefined && rule !== before.get('rule.json')) {
      const node = originalNode?.toNodeData()
      const inEditor = page.getFileText('rule.json') === rule
      try {
        // 人工已还原或改写时仍按原候选捕获场景，不能用工作稿替代或覆盖它。
        const candidate = inEditor ? page : new PageTool({pageId})
        if (!inEditor) candidate.hydrateFileText('rule.json', rule)
        const resolved = resolvePageCandidateCall(candidate, node?.navigation?.target ?? '', {
          componentRegistry: command.componentRegistry,
          mainScenarioId: node?.dataSpace?.scenarioId,
          readScenarioConfig: id => {
            const config = command.readScenarioConfig?.(id)
            if (!config) missingScenes.add(id)
            return config
          },
        })
        assertComponents = resolved.assertComponents
        candidateCheck = missingScenes.size ? '待核' : '通过'
        ruleValidation = missingScenes.size ? `规则引用检查未完成，待核场景：${[...missingScenes].join('、')}` : '规则引用检查通过'
      } catch (error) {
        if (inEditor) throw error
        // 脱离工作稿的候选不会自动保存。保留拒绝和人工修正，不放行原规则。
        candidateCheck = '失败'
        ruleFailure = error instanceof Error ? error : new Error(String(error))
        ruleValidation = `规则引用检查失败：${ruleFailure.message}${missingScenes.size ? `，待核场景：${[...missingScenes].join('、')}` : ''}`
      }
    }
  } catch (error) {
    session.editing = false
    interrupted()
    throw error
  } finally {
    session.editing = false
    clearPageDesignRunContext(requestId)
  }

  ruleValidation = `${PAGE_TOOL_REFERENCE_CHECK_VERSION} · ${ruleValidation}`
  const assertRuleReady = () => {
    if (!missingScenes.size) return assertComponents?.()
    interrupted()
    throw new Error(`PAGE_DESIGN_RULE_INCOMPLETE: ${ruleValidation}`)
  }
  const ownsDraft = (name: PageToolFileName) =>
    written.get(name) === page.getFileText(name) && draftsByFile.get(name)?.() === true
  const delivery = createPageDesignInlineDeliveryPort({
    ...(command.allowedOperations === undefined ? {} : { allowedOperations: command.allowedOperations }),
    autoSave: command.saveDirtyFilesAfterRun === true,
    ...(command.deliverySaveFileNames === undefined
      ? {}
      : { saveFileNames: command.deliverySaveFileNames }),
    ...(command.savePageFile===undefined?{}:{savePageFile:command.savePageFile}),
  })
  try {
    const changedFileNames = PAGE_TOOL_FILE_NAMES.filter(name => page.getFileText(name) !== before.get(name))
    const submittedCandidates = changedFileNames.filter(ownsDraft)
    const fileCandidates = captureCandidates()
    const outcome = await delivery.save({
      ...drafts, assertRuleReady, editor: command.editor, pageId, requestId,
      changedFileNames: submittedCandidates, assertCurrent: assertTarget,
      ...(command.scenarioId === undefined ? {} : { scenarioId: command.scenarioId }),
      ...(command.savePageFile === undefined ? {} : { savePageFile: command.savePageFile }),
    })
    const deliveryResult = {
      ...outcome, requestId, pageId, nodeId: summary.nodeId,
      ...(command.scenarioId === undefined ? {} : { scenarioId: command.scenarioId }),
      artifacts: outcome.artifacts.map(artifact => {
        if (artifact.kind !== 'page-file') return artifact
        const candidate = fileCandidates.find(file => file.name === artifact.name && submittedCandidates.includes(file.name))
        return candidate?.toolCalls ? { ...artifact, toolCalls: candidate.toolCalls } : artifact
      }),
    }
    await delivery.trace({ editor: command.editor, pageId, requestId, ...(command.scenarioId === undefined ? {} : { scenarioId: command.scenarioId }) }, deliveryResult)
    if (deliveryResult.status === 'failed') {
      throw createAiDeliveryFailureError(
        deliveryResult.message ?? 'pageDesign delivery failed.',
        deliveryResult,
      )
    }
    try {
      assertTarget()
    } catch (error) {
      throw createAiDeliveryFailureError(String(error), { ...deliveryResult, status: 'failed', message: String(error) })
    }
    const savedDirtyFileNames = deliveryResult.artifacts
      .filter(artifact => artifact.kind === 'page-file' && artifact.status === 'saved')
      .map(artifact => artifact.name)
      .filter(isPageToolFileName)

    return {
      definitionSource,
      ruleValidation,
      ruleCheck: captureRuleCheck(candidateCheck, missingScenes, ruleFailure),
      assertReviewTarget(name, decision) {
        assertReviewTarget()
        if (decision === 'accept' && name === 'rule.json' && ruleFailure) throw ruleFailure
      },
      requestId,
      ...(command.scenarioId === undefined ? {} : { scenarioId: command.scenarioId }),
      delivery: deliveryResult,
      sawToolCall,
      files: command.editor.project.readActivePageProjection(),
      dirtyFileNames: readDirtyFileNames(command.editor),
      changedFileNames,
      // 交付和追踪可能异步等待，交还工作台时再核未提交的原稿。
      candidateFileNames: submittedCandidates.filter(name => savedDirtyFileNames.includes(name) || ownsDraft(name)),
      fileCandidates,
      savedDirtyFileNames,
    }
  } catch (error) {
    // 手动保存模式下，交付或追踪期间失效的草稿仍由原宿主回收。
    if (!command.saveDirtyFilesAfterRun) interrupted()
    throw error
  }
}

function isPageToolFileName(value: string): value is PageToolFileName {
  return PAGE_TOOL_FILE_NAMES.some(fileName => fileName === value)
}

type CreatePageDesignTraceSinkOptions = Readonly<{
  trace: AiRunTraceSink | undefined
  events: PageDesignAiRunEvents | undefined
  onToolCall(record: AiAgentToolCallRecord): void
}>

function createPageDesignTraceSink(options: CreatePageDesignTraceSinkOptions): AiRunTraceSink {
  const trace = options.trace ?? noopTraceSink

  return {
    appendUserMessage: (content) => trace.appendUserMessage(content),
    appendEvent: (event) => {
      trace.appendEvent(event)
    },
    appendDelta: (delta) => {
      trace.appendDelta(delta)
    },
    appendReasoning: (reasoning) => {
      trace.appendReasoning(reasoning)
    },
    appendToolCall: (record) => {
      trace.appendToolCall(record)
      options.onToolCall(record)
    },
    appendError: (message) => trace.appendError(message),
    markAborted: (message) => trace.markAborted(message),
    finish: () => trace.finish(),
    reset: () => trace.reset(),
  }
}

function assertActivePageToolLoaded(editor: ProjectWorkspace, pageId: string) {
  const activePage = editor.project.getActivePage()
  if (activePage === null) {
    throw new Error('pageDesign AI requires the current PageTool to be opened before editing.')
  }
  if (activePage.pageId !== pageId) {
    throw new Error(`pageDesign AI active PageTool mismatch: expected "${pageId}", got "${activePage.pageId}".`)
  }
  if (!activePage.isLoaded) {
    throw new Error(`pageDesign AI requires PageTool "${pageId}" to be loaded before editing.`)
  }
  return activePage
}

function readDirtyFileNames(editor: ProjectWorkspace): PageToolFileName[] {
  return Array.from(editor.project.readDirtyProjection().dirtyFiles)
}

type BuildPageDesignRunInputCommand = Readonly<{
  requestId: string
  pageId: string
  projectId: string
  options: PageDesignAiRunOptions
  planning: Pick<PageDesignRunInput, 'effectiveDescription' | 'planningTitle' | 'planningPath'>
}>

function buildPageDesignRunInput(command: BuildPageDesignRunInputCommand): PageDesignRunInput {
  const { requestId, pageId, projectId, options, planning } = command
  const input: PageDesignRunInput = {
    requestId, pageId,
    ...(options.scenarioId === undefined ? {} : { scenarioId: options.scenarioId }),
    description: options.description.trim(),
    effectiveDescription: planning.effectiveDescription,
    projectId,
  }
  if (planning.planningTitle !== undefined) input.planningTitle = planning.planningTitle
  if (planning.planningPath !== undefined) input.planningPath = planning.planningPath
  if (options.mode !== undefined) input.mode = options.mode
  if (options.allowedOperations !== undefined) input.allowedOperations = options.allowedOperations
  if (options.preserveExistingInteractions !== undefined) {
    input.preserveExistingInteractions = options.preserveExistingInteractions
  }
  return input
}

/** 记录原候选的引用规则版本、检查结论、待核场景及本地绑定冲突，人工修改后的工作稿须另行检查。 */
type CandidateRuleCheck = Readonly<{
  /** 用于识别候选或设计文档的版本。 */
  version: string
  /** 本轮尚待审查的规则或策划候选。 */
  candidate: '未执行' | '通过' | '待核' | '失败'
  /** 核对规则前仍需解析的场景。 */
  pendingScenes?: readonly string[]
  /** 按绑定位置列出的不一致项。 */
  conflicts?: readonly string[]
}>

/** 固定原候选的检查范围。后续加载场景或修改决定稿不得重写本次结论。 */
function captureRuleCheck(candidate: CandidateRuleCheck['candidate'], scenes: ReadonlySet<string>, failure: Error | undefined): CandidateRuleCheck {
  return Object.freeze({
    version: PAGE_TOOL_REFERENCE_CHECK_VERSION, candidate,
    pendingScenes: Object.freeze([...scenes]),
    ...(failure instanceof PageBindingConflictError ? {conflicts: failure.conflicts} : {}),
  })
}
