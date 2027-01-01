/**
 * @module app:services/ai/agent-workflow-bindings
 * 职责：组合 app 领域 binding 并把落盘 Agent Workflow Definition 激活到 spark-ai Host。
 * 边界：只做薄组合和解释器调用，不承载 pageDesign/projectPlanning 领域实现。
 * AI用途：排查 app 层如何从 workflow definition 注册 AI Host 时，用本模块确认统一入口。
 */

import {
  activateAgentWorkflowFromDefinition,
  type AgentWorkflowRuntimeBindings,
  type AgentWorkflowRuntimeGateCommand,
  type AgentWorkflowRuntimeGateResult,
} from '@spark-appworks/spark-ai/agent'
import type { JsonParams, JsonValue } from '@spark-appworks/spark-json-document'
import {
  createWorkerDtsClassModelKnowledgeProvider,
  type ClassModelKnowledgeProvider,
} from '@spark-appworks/spark-ai/class-model'
import { ProjectBlueprint, ProjectWorkspace } from '@spark-appworks/spark-project-model'
import type { AiAgentHost } from '@spark-appworks/spark-ai/agent'
import { classModelKnowledgeWorkerUrl, getDtsClassModelManifestUrl } from '@/services/class-model-artifacts/artifact-urls'
import { readWorkflowDefinition, type WorkflowDefinitionSource } from '@/services/workflow-designs'
import {
  evaluatePageDesignBeforeFunctionCall,
  formatPageDesignSystemPrompt,
  PAGE_DESIGN_MODULE_ID,
  resolvePageDesignProject,
  type PageDesignAgentWorkflowBindingOptions,
  type PageDesignRunInput,
} from '@/services/page-design/page-design-agent-workflow-binding'
import { guardPageDesignEditor } from '@/services/page-design/page-design-operation-guard'
import { capturePageDesignOperations, readPageDesignRunContext } from '@/services/page-design/page-design-gates'
import {
  createProjectPlanningSystemPrompt,
  readPlanningScenarioId,
  evaluateProjectPlanningBeforeFunctionCall,
  PROJECT_PLANNING_MODULE_ID,
  resolveProjectPlanningDomainRoot,
  type ProjectPlanningAgentInput,
  type ProjectPlanningAgentWorkflowBindingOptions,
  type ProjectPlanningBlueprintFacade,
} from '@/services/project-planning/project-planning-agent-workflow-binding'

import {agentWorkflowId} from '@/platform-adapters/resources/repository/agent-workflow/agent-workflow-file-resource'

const PAGE_DESIGN_EDITOR_SOURCE = 'pageDesign'
const PROJECT_PLANNING_EDITOR_SOURCE = 'projectPlanning'
const DTS_CLASS_MODEL_MANIFEST_REF = 'dts-class-model'
const PROJECT_MODEL_MODULE_SPECIFIER = '@spark-appworks/spark-project-model'

const PAGE_DESIGN_GATE_RULE_KINDS = new Set([
  'pageDesignMutationGate',
  'allowedOperations',
  'forbiddenScriptMarkers',
])

const PROJECT_PLANNING_GATE_RULE_KINDS = new Set([
  'projectPlanningToolGate',
  'projectActionLookup',
  'forbiddenScriptMarkers',
])

/** 仅控制本次运行创建的知识线程，外部注入仍由原持有方管理。 */
type WorkflowKnowledgeLifetime = Readonly<{
  /** 本轮取消、异常或结束时触发。 */
  knowledgeSignal?: AbortSignal
}>

/** 激活页面设计工作流所需的宿主输入和页面设计绑定。 */
export type ActivatePageDesignAgentWorkflowOptions =
  PageTaskBinding & WorkflowKnowledgeLifetime & Readonly<{
    /** 提供当前工作流登记与执行能力的宿主。 */
    host: AiAgentHost
  }>

/** 激活项目策划工作流时使用的宿主输入与策划绑定。 */
export type ActivateProjectPlanningAgentWorkflowOptions =
  PlanningTaskBinding & WorkflowKnowledgeLifetime & Readonly<{
    /** 提供当前工作流登记与执行能力的宿主。 */
    host: AiAgentHost
  }>

/** 为页面设计与项目策划分别提供实例和能力来源的组合参数。 */
export type CreateAppAgentWorkflowRuntimeBindingsOptions = WorkflowKnowledgeLifetime & Readonly<{
  /** 装配页面设计任务所需的运行绑定。 */
  pageDesign?: PageTaskBinding
  /** 为策划任务解析项目工作区的绑定。 */
  projectPlanning?: PlanningTaskBinding
}>

/** 已注册宿主和它实际装配的定义来源，共同交给本轮运行器。 */
type ActivatedWorkflow = Readonly<{
  /** 已注册本次工作流的宿主。 */
  host: AiAgentHost
  /** 本次注册所用定义的读取凭据。 */
  source: WorkflowDefinitionSource
}>

export async function activatePageDesignAgentWorkflow(
  options: ActivatePageDesignAgentWorkflowOptions,
): Promise<ActivatedWorkflow> {
  const {definition, source} = await readTaskDefinition(PAGE_DESIGN_EDITOR_SOURCE)
  const host = await activateAgentWorkflowFromDefinition({
    host: options.host,
    definition,
    bindings: createAppAgentWorkflowRuntimeBindings({
      pageDesign: options,
      ...(options.knowledgeSignal ? {knowledgeSignal: options.knowledgeSignal} : {}),
    }),
  })
  return {host, source}
}

export async function activateProjectPlanningAgentWorkflow(
  options: ActivateProjectPlanningAgentWorkflowOptions,
): Promise<ActivatedWorkflow> {
  const {definition, source} = await readTaskDefinition(PROJECT_PLANNING_EDITOR_SOURCE)
  const host = await activateAgentWorkflowFromDefinition({
    host: options.host,
    definition,
    bindings: createAppAgentWorkflowRuntimeBindings({
      projectPlanning: options,
      ...(options.knowledgeSignal ? {knowledgeSignal: options.knowledgeSignal} : {}),
    }),
  })
  return {host, source}
}

export function createAppAgentWorkflowRuntimeBindings(
  options: CreateAppAgentWorkflowRuntimeBindingsOptions,
): AgentWorkflowRuntimeBindings<ProjectBlueprint | ProjectWorkspace | ProjectPlanningBlueprintFacade> {
  return {
    manifestUrlResolver: (ref) => {
      if (ref !== DTS_CLASS_MODEL_MANIFEST_REF) {
        throw new Error(`Agent workflow modelProjectionRef.manifestUrlRef is not supported: ${ref}`)
      }
      return getDtsClassModelManifestUrl()
    },
    executableRegistry: {
      [`${PROJECT_MODEL_MODULE_SPECIFIER}#ProjectWorkspace`]: ProjectWorkspace,
      [`${PROJECT_MODEL_MODULE_SPECIFIER}#ProjectBlueprint`]: ProjectBlueprint,
    },
    editorGetterRegistry: {
      [PAGE_DESIGN_EDITOR_SOURCE]: context => {
        const editor = resolvePageDesignProject(requirePageDesignOptions(options), context)
        const run = readPageDesignRunContext(context.moduleInstanceId.trim())
        return guardPageDesignEditor(editor, run?.allowedOperations,
          run && context.toolCall ? { ...run, toolCall: context.toolCall } : run)
      },
      [PROJECT_PLANNING_EDITOR_SOURCE]: context => resolveProjectPlanningDomainRoot(
        requireProjectPlanningOptions(options),
        context,
      ),
    },
    knowledgeProviderFactory: modelProjectionRef => createAgentWorkflowKnowledgeProvider(
      modelProjectionRef.rootClassName,
      options,
    ),
    gateExecutor: command => executeAgentWorkflowGate(command, options),
    systemPromptInterpolator: command => {
      switch (command.editorSource) {
        case PAGE_DESIGN_EDITOR_SOURCE:
          return pageTaskPrompt(command.input, options.pageDesign?.pageInput)
        case PROJECT_PLANNING_EDITOR_SOURCE:
          return planningTaskPrompt(command.input, options.projectPlanning)
        default:
          throw new Error(`Agent workflow system prompt editorSource is not supported: ${command.editorSource}`)
      }
    },
  }
}

function createPageDesignPromptInput(input: JsonParams): PageDesignRunInput {
  const promptInput: PageDesignRunInput = {
    requestId: readRequiredStringInput(input, 'requestId'),
    pageId: readRequiredStringInput(input, 'pageId'),
    description: readRequiredStringInput(input, 'description'),
    effectiveDescription: readRequiredStringInput(input, 'effectiveDescription'),
  }
  const scenarioId = readOptionalStringInput(input, 'scenarioId')
  if (scenarioId !== undefined) promptInput.scenarioId = scenarioId
  const projectId = readOptionalStringInput(input, 'projectId')
  const planningTitle = readOptionalStringInput(input, 'planningTitle')
  const planningPath = readOptionalStringInput(input, 'planningPath')
  const mode = readOptionalPageDesignRunMode(input, 'mode')
  const operations = input['allowedOperations']
  const allowedOperations = operations === undefined ? undefined : capturePageDesignOperations(operations)
  const preserveExistingInteractions = readOptionalBooleanInput(input, 'preserveExistingInteractions')
  if (projectId !== undefined) promptInput.projectId = projectId
  if (planningTitle !== undefined) promptInput.planningTitle = planningTitle
  if (planningPath !== undefined) promptInput.planningPath = planningPath
  if (mode !== undefined) promptInput.mode = mode
  if (allowedOperations !== undefined) promptInput.allowedOperations = allowedOperations
  if (preserveExistingInteractions !== undefined) {
    promptInput.preserveExistingInteractions = preserveExistingInteractions
  }
  return promptInput
}

function createProjectPlanningPromptInput(input: JsonParams, scope?: ProjectPlanningBlueprintFacade): ProjectPlanningAgentInput {
  const blueprintNodesValue = input['blueprintNodes']
  if (!Array.isArray(blueprintNodesValue)) {
    throw new Error('projectPlanning prompt input requires blueprintNodes array.')
  }
  // 此工作流以 projectScopeKey 定位编辑器，提示词必须描述同一个原应用。
  const projectId = readRequiredStringInput(input, 'projectId')
  if (input['projectId'] !== projectId || input['projectScopeKey'] !== projectId
    || (scope !== undefined && scope.projectId !== projectId)) throw Error('策划任务身份与目标应用不一致')
  const blueprintNodes = blueprintNodesValue.map((node, index) => readBlueprintPlanningAgentInput(node, index))
  const ids = new Set(blueprintNodes.map(node => node.nodeId))
  if (ids.size !== blueprintNodes.length) throw Error('策划任务身份包含重复节点')
  if (scope) {
    const selected = scope.readBlueprintPlanningInputs()
    if (selected.length !== ids.size || selected.some(node => !ids.has(node.nodeId))) throw Error('策划任务身份与所选节点范围不一致')
    assertPlanningMaterials(input, {...scope.readProjectPlanningInput(), projectId, blueprintNodes: selected})
  }
  const planningAttachmentRef = readOptionalStringInput(input, 'planningAttachmentRef')
  return {
    projectScopeKey: projectId, projectId,
    requirement: readRequiredStringInput(input, 'requirement'),
    ...(planningAttachmentRef === undefined ? {} : { planningAttachmentRef }),
    blueprintNodes,
  }
}

function readBlueprintPlanningAgentInput(value: JsonValue, index: number): ProjectPlanningAgentInput['blueprintNodes'][number] {
  if (!isJsonRecord(value)) {
    throw new Error(`projectPlanning prompt input blueprintNodes[${index}] must be an object.`)
  }
  const planningAttachmentRef = readOptionalStringInput(value, 'planningAttachmentRef')
  const nodeId = readRequiredStringInput(value, 'nodeId')
  if (nodeId !== value['nodeId']) throw Error('策划任务身份包含不规范的节点键')
  const scenarioId = readPlanningScenarioId(value['scenarioId'])
  const requirement = value['requirement']
  if (typeof requirement !== 'string') throw new Error(`projectPlanning prompt input blueprintNodes[${index}] requires string requirement.`)
  return {
    nodeId,
    ...(scenarioId === undefined ? {} : {scenarioId}),
    title: readRequiredStringInput(value, 'title'),
    kind: readRequiredStringInput(value, 'kind'),
    requirement,
    ...(planningAttachmentRef === undefined ? {} : { planningAttachmentRef }),
  }
}

function readOptionalPageDesignRunMode(
  input: JsonParams,
  field: string,
): PageDesignRunInput['mode'] | undefined {
  const value = input[field]
  if (value === undefined) return undefined
  if (value === 'create' || value === 'update' || value === 'fix') return value
  throw new Error(`pageDesign prompt input ${field} is not supported`)
}

function readRequiredStringInput(input: JsonParams, field: string): string {
  const value = readOptionalStringInput(input, field)
  if (value === undefined) {
    throw new Error(`Agent workflow prompt input requires string field "${field}".`)
  }
  return value
}

function readOptionalStringInput(input: JsonParams, field: string): string | undefined {
  const value = input[field]
  if (value === undefined) return undefined
  if (typeof value !== 'string') {
    throw new Error(`Agent workflow prompt input field "${field}" requires a string.`)
  }
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : undefined
}

function readOptionalBooleanInput(input: JsonParams, field: string): boolean | undefined {
  const value = input[field]
  if (value === undefined || typeof value === 'boolean') return value
  throw new Error(`pageDesign prompt input ${field} requires a boolean`)
}

function isJsonRecord(value: JsonValue | undefined): value is JsonParams {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

async function readTaskDefinition(task: typeof PAGE_DESIGN_EDITOR_SOURCE | typeof PROJECT_PLANNING_EDITOR_SOURCE) {
  // 部署目录键定位当前应用的文件，定义内部 ID 独立保留，不能从带点的样本 ID 推算目录。
  const raw: unknown = task === PAGE_DESIGN_EDITOR_SOURCE
    ? import.meta.env['VITE_PAGE_DESIGN_WORKFLOW_DIRECTORY']
    : import.meta.env['VITE_PROJECT_PLANNING_WORKFLOW_DIRECTORY']
  if (typeof raw !== 'string' || raw === '') throw new Error(`AGENT_WORKFLOW_DIRECTORY_MISSING: 未配置 ${task} 的工作流目录键`)
  const directoryKey = agentWorkflowId(raw)
  const result = await readWorkflowDefinition(directoryKey)
  const {beforeFunctionCall} = result.definition.workflow.runtimeBinding
  // 内核允许无门禁的通用工作流。应用设计任务必须在注册前确认原任务的工具检查已挂接。
  const planning = task === PROJECT_PLANNING_EDITOR_SOURCE
  const completion = planning ? 'completeProjectPlanning' : 'completePageDesign'
  if (result.definition.x_spark.validation.status !== 'valid' || result.definition.workflow.runtimeBinding.agentCompleteMethodName !== completion) {
    throw new Error(`AGENT_WORKFLOW_TASK_MISMATCH: ${directoryKey} 未通过发布校验或未绑定 ${completion}`)
  }
  const required = planning ? 'projectPlanningToolGate' : 'pageDesignMutationGate'
  const supported = planning ? PROJECT_PLANNING_GATE_RULE_KINDS : PAGE_DESIGN_GATE_RULE_KINDS
  const rules = beforeFunctionCall?.gateRules
  if (!rules?.some(rule => rule.kind === required) || rules.some(rule => !supported.has(rule.kind))) {
    throw new Error(`AGENT_WORKFLOW_TASK_MISMATCH: ${directoryKey} 缺少 ${required} 或包含不支持的工具检查`)
  }
  if (!matchesTaskHost(task, result.definition.workflow.runtimeBinding)) {
    throw new Error(`AGENT_WORKFLOW_TASK_MISMATCH: ${directoryKey} 与宿主任务 ${task} 不一致`)
  }
  return result
}

function createAgentWorkflowKnowledgeProvider(
  rootClassName: string,
  options: CreateAppAgentWorkflowRuntimeBindingsOptions,
): Readonly<{
  provider: ClassModelKnowledgeProvider
}> {
  // 两个任务可同时注入知识，未注入的一方仍只加载自己的根模型。
  let injectedKnowledge: ClassModelKnowledgeProvider | undefined
  switch (rootClassName) {
    case taskHostContracts[PAGE_DESIGN_EDITOR_SOURCE].root:
      injectedKnowledge = options.pageDesign?.knowledge
      break
    case taskHostContracts[PROJECT_PLANNING_EDITOR_SOURCE].root:
      injectedKnowledge = options.projectPlanning?.knowledge
      break
    default:
      throw new Error(`Agent workflow modelProjectionRef.rootClassName is not supported: ${rootClassName}`)
  }
  options.knowledgeSignal?.throwIfAborted()
  if (injectedKnowledge) return {provider: injectedKnowledge}
  const provider = createWorkerDtsClassModelKnowledgeProvider({
    workerUrl: classModelKnowledgeWorkerUrl,
    dtsClassModelManifestUrl: getDtsClassModelManifestUrl(),
    rootClassName,
  })
  options.knowledgeSignal?.addEventListener('abort', () => provider.dispose(), {once:true})
  return {provider}
}

function executeAgentWorkflowGate(
  command: AgentWorkflowRuntimeGateCommand,
  options: CreateAppAgentWorkflowRuntimeBindingsOptions,
): AgentWorkflowRuntimeGateResult {
  switch (command.editorSource) {
    case PAGE_DESIGN_EDITOR_SOURCE:
      assertKnownGateRules(command, PAGE_DESIGN_GATE_RULE_KINDS)
      return beforeFunctionCallDirectiveToGateResult(evaluatePageDesignBeforeFunctionCall(
        resolvePageDesignProject(requirePageDesignOptions(options), command.options),
        command.options,
      ))
    case PROJECT_PLANNING_EDITOR_SOURCE:
      assertKnownGateRules(command, PROJECT_PLANNING_GATE_RULE_KINDS)
      return checkPlanningTool(command, options.projectPlanning)
    default:
      throw new Error(`Agent workflow gate editorSource is not supported: ${command.editorSource}`)
  }
}

function assertKnownGateRules(
  command: AgentWorkflowRuntimeGateCommand,
  knownKinds: ReadonlySet<string>,
): void {
  for (const rule of command.rules) {
    if (!knownKinds.has(rule.kind)) {
      throw new Error(`Agent workflow gate rule is not supported for ${command.editorSource}: ${rule.kind}`)
    }
  }
}

function beforeFunctionCallDirectiveToGateResult(
  directive: Readonly<{
    status: 'allow' | 'reject' | 'abort'
    reason?: string
    fix?: string
  }>,
): AgentWorkflowRuntimeGateResult {
  if (directive.status === 'allow') return { ok: true }
  return {
    ok: false,
    ...(directive.reason === undefined ? {} : { reason: directive.reason }),
    ...(directive.fix === undefined ? {} : { fix: directive.fix }),
  }
}

function requirePageDesignOptions(
  options: CreateAppAgentWorkflowRuntimeBindingsOptions,
): PageDesignAgentWorkflowBindingOptions {
  if (options.pageDesign === undefined) {
    throw new Error('pageDesign agent workflow binding options are required.')
  }
  return options.pageDesign
}

function requireProjectPlanningOptions(
  options: CreateAppAgentWorkflowRuntimeBindingsOptions,
): ProjectPlanningAgentWorkflowBindingOptions {
  if (options.projectPlanning === undefined) {
    throw new Error('projectPlanning agent workflow binding options are required.')
  }
  return options.projectPlanning
}

export {
  PAGE_DESIGN_MODULE_ID,
  PROJECT_PLANNING_MODULE_ID,
}

/** 工具审批后按本次应用和原工作区复核。只读检查不装配蓝图门面，也不重新装载正式树。 */
function checkPlanningTool(command: AgentWorkflowRuntimeGateCommand, binding?: ProjectPlanningAgentWorkflowBindingOptions): AgentWorkflowRuntimeGateResult {
  const {moduleId, moduleInstanceId, instanceId} = command.options
  if (moduleId !== PROJECT_PLANNING_EDITOR_SOURCE || !moduleInstanceId.trim() || !instanceId.trim() || !binding?.assertPlanningInput) {
    return {ok:false, reason:'缺少项目策划工具调用身份或工作区复核'}
  }
  try {
    const editor = binding.getProjectPlanningEditor({moduleInstanceId})
    if (editor.project.projectId !== moduleInstanceId ||
      (binding.scopedPlanning && binding.scopedPlanning.projectId !== moduleInstanceId) ||
      (binding.blueprintDataView && binding.blueprintDataView.projectId !== moduleInstanceId)) {
      return {ok:false, reason:'项目策划工具与当前应用不一致'}
    }
    binding.assertPlanningInput('tool')
  } catch (error) {
    return {ok:false, reason:String(error)}
  }
  return beforeFunctionCallDirectiveToGateResult(evaluateProjectPlanningBeforeFunctionCall(command.options))
}

/** 正式运行器传入与人工审批共用的冻结材料，定义预览可单独校验输入。 */
type PlanningTaskBinding = ProjectPlanningAgentWorkflowBindingOptions & Readonly<{
  /** 提交给策划工作流的项目及节点输入。 */
  planningInput?: ProjectPlanningAgentInput
}>

/** 局部工具和审批分别固定材料，任务与任一方不一致都不能生成提示词。 */
type PlanningMaterials = Pick<ProjectPlanningAgentInput, 'projectId' | 'requirement' | 'planningAttachmentRef'> & {
  blueprintNodes: ReadonlyArray<ProjectPlanningAgentInput['blueprintNodes'][number]>
}

function assertPlanningMaterials(input: JsonParams, original: PlanningMaterials): void {
  const nodes = input['blueprintNodes']
  const fields = ['nodeId', 'kind', 'title', 'requirement', 'scenarioId', 'planningAttachmentRef'] as const
  if (input['projectId'] !== original.projectId || input['requirement'] !== original.requirement
    || input['planningAttachmentRef'] !== original.planningAttachmentRef
    || !Array.isArray(nodes) || nodes.length !== original.blueprintNodes.length
    || original.blueprintNodes.some((node, index) => {
      const item = nodes[index]
      return !isJsonRecord(item) || fields.some(field => item[field] !== node[field])
    })) throw Error('提示词输入与本轮策划材料不一致，请重新核对需求和节点')
}

function planningTaskPrompt(input: JsonParams, binding?: PlanningTaskBinding): string {
  const parsed = createProjectPlanningPromptInput(input, binding?.scopedPlanning)
  const original = binding?.planningInput
  if (original) assertPlanningMaterials(input, original)
  return createProjectPlanningSystemPrompt(original ?? parsed, binding?.scopedPlanning?.intent === 'revise' ? 'revise' : binding?.scopedPlanning !== undefined)
}

/** 正式运行时使用宿主选定的页面任务，定义预览仍可独立校验输入。 */
type PageTaskBinding = PageDesignAgentWorkflowBindingOptions & Readonly<{
  /** 确定设计目标与场景范围的页面输入。 */
  pageInput?: PageDesignRunInput
}>

function pageTaskPrompt(input: JsonParams, original?: PageDesignRunInput): string {
  const parsed = createPageDesignPromptInput(input)
  if (!original) return formatPageDesignSystemPrompt(parsed)
  const fields = ['requestId', 'projectId', 'pageId', 'scenarioId', 'mode', 'preserveExistingInteractions',
    'description', 'effectiveDescription', 'planningTitle', 'planningPath'] as const
  const expected = original.allowedOperations, actual = parsed.allowedOperations
  const operationsMatch = expected === undefined || actual === undefined ? expected === actual
    : Object.keys(expected).length === Object.keys(actual).length &&
      Object.entries(expected).every(([key, value]) => Object.hasOwn(actual, key) && Reflect.get(actual, key) === value)
  if (!operationsMatch || fields.some(field => input[field] !== original[field])) {
    throw Error('提示词输入与本轮页面设计任务不一致，请核对原需求、目标和操作范围')
  }
  return formatPageDesignSystemPrompt(original)
}

/** 宿主按任务提供编辑器和输入。即使两处声明一起改成另一任务的值，也不能复用其调用合同。 */
const taskHostContracts = {
  [PAGE_DESIGN_EDITOR_SOURCE]: {identity:'requestId', message:'description', root:'ProjectWorkspace'},
  [PROJECT_PLANNING_EDITOR_SOURCE]: {identity:'projectScopeKey', message:'requirement', root:'ProjectBlueprint'},
} as const

type TaskRuntimeBinding = Awaited<ReturnType<typeof readWorkflowDefinition>>['definition']['workflow']['runtimeBinding']

function matchesTaskHost(task: keyof typeof taskHostContracts, binding: TaskRuntimeBinding): boolean {
  const {registration, inputContract, resolveInstance, modelProjectionRef, executableRef} = binding
  const {identity, message, root} = taskHostContracts[task]
  return registration.alias === task && registration.moduleId === task && registration.businessId === task &&
    resolveInstance.editorSource === task && resolveInstance.identityField === identity &&
    inputContract.identityField === identity && inputContract.messageField === message &&
    modelProjectionRef.manifestUrlRef === DTS_CLASS_MODEL_MANIFEST_REF &&
    modelProjectionRef.rootClassName === root && executableRef.exportName === root &&
    executableRef.moduleSpecifier === PROJECT_MODEL_MODULE_SPECIFIER
}
