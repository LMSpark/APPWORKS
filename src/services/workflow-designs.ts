/**
 * @module app:services/workflow-designs
 * 职责：解析 workflow design.json、声明设计稿类型与占位常量、检查设计稿的发布就绪问题、生成新节点/连线的默认数据，并只读 definition.json。
 * 边界：由设计稿派生 AgentWorkflowDefinition 在 `workflow-design-definition.ts`；设计稿与 definition 的编辑和保存走 AgentWorkflowFiles 投影 DataView，本模块不写文件、不执行 Agent workflow 运行时。
 * AI用途：排查 workflow design、业务节点、ClassModel model context 或边投影时，用本模块确认前端接线；definition 派生问题转到 `workflow-design-definition.ts`。
 */
import {sha256} from '@/platform-adapters/sha256-shared'
import { isRecord } from '@spark-appworks/spark-utils'
import {assertAgentWorkflowDefinition} from '@spark-appworks/spark-ai/agent'
import type * as SparkAgent from '@spark-appworks/spark-ai/agent'
import {createAgentWorkflowFileDataViewOwner} from '@/platform-adapters/resources/repository/agent-workflow/agent-workflow-file-owner'

/** 设计文档中由所属节点或步骤线解释的具名字段集合。 */
export type JsonRecord = Record<string, unknown>

/** 实际读取的 UTF-8 原文身份。摘要不代表服务端文件修订或应用采纳。 */
export type WorkflowDefinitionSource = Readonly<{
  /** 文件目录键，仅用于定位本次读取的 definition.json。 */
  directoryKey: string
  /** 运行定义内声明的工作流标识。 */
  workflowId: string
  /** 发布来源设计稿的内部标识。 */
  designId: string
  /** 来源设计格式版本，不表示文件修订。 */
  designSchema: number
  /** 读取原文按 UTF-8 编码计算的小写十六进制 SHA-256。 */
  sha256: string
}>

/** 同次读取的定义和原文来源。 */
export type WorkflowDefinitionReadResult = Readonly<{
  /** 通过宿主运行结构校验的定义对象。 */
  definition: SparkAgent.AgentWorkflowDefinition
  /** 同次读取的目录、内部身份与原文摘要。 */
  source: WorkflowDefinitionSource
}>

/** 带设计身份、版本、流程内容与扩展信息的可编辑文档。 */
export type WorkflowDesignDocument = {
  /** 标识智能工作流设计文档的固定类型。 */
  kind: 'agent.workflow.design'
  /** 用于识别候选或设计文档的版本。 */
  version: number
  /** 在所属工作流内定位该声明的唯一标识。 */
  id: string
  /** 设计文档所承载的工作流主体。 */
  workflow: {
    id: string
    version: number
    variables?: WorkflowDesignVariable[]
    capabilities?: WorkflowDesignCapability[]
    runtimeBinding?: SparkAgent.AgentWorkflowNodeRuntimeBinding
    graph: WorkflowDesignGraph
    [key: string]: unknown
  }
  /** 保留工作流设计使用的扩展元数据。 */
  x_spark: {
    schema?: string
    designer?: JsonRecord
    draft?: JsonRecord
    validation?: JsonRecord
    history?: JsonRecord
    [key: string]: unknown
  }
  [key: string]: unknown
}

/** 设计阶段声明的流程变量、值约束与默认值。 */
export type WorkflowDesignVariable = {
  /** 输入输出引用使用的变量名。 */
  name: string
  /** 设计画布中展示的名称。 */
  title?: string
  /** 标明运行时是否必须提供变量。 */
  required?: boolean
  /** 变量值必须满足的结构约束。 */
  schema?: JsonRecord
  /** 缺少输入时采用的变量初始值。 */
  defaultValue?: unknown
  [key: string]: unknown
}

/** 描述能力适用范围、输入输出和限制的设计信息，不授予执行权。 */
export type WorkflowDesignCapability = {
  /** 在所属工作流内定位该声明的唯一标识。 */
  id: string
  /** 设计画布中展示的名称。 */
  title: string
  /** 限制当前能力可用的范围。 */
  scope: string
  /** 说明能力适用的业务用途。 */
  description: string
  /** 节点或能力接收的输入声明。 */
  inputs?: JsonRecord
  /** 提供给下游节点的结果声明。 */
  outputs?: JsonRecord
  /** 调用本能力前需要满足的限制。 */
  constraints?: string[]
  [key: string]: unknown
}

/** 设计画布中的节点、步骤线与视口信息。 */
export type WorkflowDesignGraph = {
  /** 在所属工作流内定位该声明的唯一标识。 */
  id?: string
  /** 按图组织的工作流节点。 */
  nodes: WorkflowDesignGraphNode[]
  /** 连接图中不同端点的连线。 */
  lines: WorkflowDesignGraphLine[]
  /** 画布保存的可见区域与缩放状态。 */
  viewport?: {
    x?: number
    y?: number
    zoom?: number
    [key: string]: unknown
  }
  [key: string]: unknown
}

/** 以节点标识关联类别、画布位置和业务配置的图元素。 */
export type WorkflowDesignGraphNode = {
  /** 在所属工作流内定位该声明的唯一标识。 */
  id: string
  /** 选择图元素对应的配置合同。 */
  type: string
  /** 节点在画布上的坐标。 */
  position?: {
    x?: number
    y?: number
    [key: string]: unknown
  }
  /** 当前图元素所携带的设计属性。 */
  data?: WorkflowDesignNodeData
  [key: string]: unknown
}

/** 用节点、模型和成员定位的步骤线连接端点。 */
export type WorkflowDesignLineEndpoint = {
  /** 在当前蓝图或工作流图中定位目标节点。 */
  nodeId: string
  /** 定位正式模型，独立于显示名和场景内表键。 */
  modelId: string
  /** 连线端点指向的模型成员名。 */
  memberName: string
  /** 指定连线依附的连接位置。 */
  dock?: number
  [key: string]: unknown
}

/** 画布步骤线的折线、直线或贝塞尔曲线显示形式。 */
export type WorkflowDesignLineType = 'orthogonal' | 'straight' | 'bezier'

/** 调整步骤线绘制路径的二维控制点。 */
export type WorkflowDesignLineControlPoint = Readonly<{
  /** 控制点在画布中的横坐标。 */
  x: number
  /** 控制点在画布中的纵坐标。 */
  y: number
}>

/** 步骤线的显示形式和控制点，不影响业务分支判断。 */
export type WorkflowDesignLineVisual = {
  /** 决定绘制连线的方式。 */
  lineType?: WorkflowDesignLineType
  /** 按路径顺序存放连线控制点。 */
  controlPoints?: WorkflowDesignLineControlPoint[]
  [key: string]: unknown
}

/** 步骤线附加的设计信息及可选视觉配置。 */
export type WorkflowDesignLineData = {
  /** 独立于业务连接关系的连线样式。 */
  visual?: WorkflowDesignLineVisual
  [key: string]: unknown
}

/** 将两个成员端点关联起来的有向步骤线及其设计属性。 */
export type WorkflowDesignGraphLine = {
  /** 在所属工作流内定位该声明的唯一标识。 */
  id?: string
  /** 连线的起始端点。 */
  from: WorkflowDesignLineEndpoint
  /** 连线的接收端点。 */
  to: WorkflowDesignLineEndpoint
  /** 选择图元素对应的配置合同。 */
  type?: string
  /** 当前图元素所携带的设计属性。 */
  data?: WorkflowDesignLineData
  [key: string]: unknown
}

/** 节点角色、输入输出、模型和任务配置构成的设计数据。 */
export type WorkflowDesignNodeData = {
  /** 选择图元素对应的配置合同。 */
  type?: string
  /** 设计画布中展示的名称。 */
  title?: string
  /** 设计人员填写的节点用途说明。 */
  desc?: string
  /** 节点或能力接收的输入声明。 */
  inputs?: JsonRecord
  /** 提供给下游节点的结果声明。 */
  outputs?: JsonRecord
  /** 当前节点能引用的能力声明。 */
  capabilities?: WorkflowDesignCapability[]
  /** 参与节点业务处理的模型集合。 */
  models?: JsonRecord[]
  /** 该节点交给语言模型的任务配置。 */
  llm?: JsonRecord
  /** 节点校验动作及其结果。 */
  validation?: JsonRecord
  /** 节点记录的运行状态定义。 */
  state?: JsonRecord
  /** 节点处理完毕后的结果声明。 */
  result?: JsonRecord
  /** 控制子图循环执行的配置。 */
  loop?: WorkflowDesignNestedGraphCarrier
  /** 控制子图按输入项迭代的配置。 */
  iteration?: WorkflowDesignNestedGraphCarrier
  /** 保留工作流设计使用的扩展元数据。 */
  x_spark?: WorkflowDesignSparkNodeMeta
  [key: string]: unknown
}

/** 携带子图、运行模式、循环次数上限和退出节点的设计配置。 */
export type WorkflowDesignNestedGraphCarrier = {
  /** 子图采用的循环执行方式。 */
  mode?: string
  /** 约束子图最多重复执行的次数。 */
  maxLoopCount?: number
  /** 用来判断子图退出位置的节点标识。 */
  exitNodeId?: string
  /** 由当前节点承载的嵌套执行图。 */
  subGraph?: WorkflowDesignGraph
  [key: string]: unknown
}

/** 节点在工作流设计中承担的角色标记。 */
export type WorkflowDesignSparkNodeMeta = {
  /** 声明当前节点在子图中承担的职责。 */
  nodeRole?: string
  [key: string]: unknown
}

/** 设计器新增节点时可选择的起始、业务或输出类别。 */
export type WorkflowDesignNodeCreateKind = 'node' | 'start' | 'output'

/** 新节点的类别、身份、标题、说明与画布位置。 */
export type WorkflowDesignNodeCreateInput = {
  /** 指定要创建的节点类别。 */
  nodeKind: WorkflowDesignNodeCreateKind
  /** 在所属工作流内定位该声明的唯一标识。 */
  id?: string
  /** 设计画布中展示的名称。 */
  title?: string
  /** 设计人员填写的节点用途说明。 */
  desc?: string
  /** 节点在画布上的坐标。 */
  position?: {
    x?: number
    y?: number
  }
}

type PublishNodeView = Readonly<{id: string; scopePath: string; node: WorkflowDesignGraphNode}>

export const PLACEHOLDER_MODEL_ROOT_CLASS_NAME = 'spark.placeholder.RootModel'
export const PLACEHOLDER_MODEL_CLASS_NAME = 'spark.placeholder.Model'
export const PLACEHOLDER_MODEL_ID = 'spark.placeholder.model'
export const PLACEHOLDER_VALIDATION_ACTION_NAME = 'spark.placeholder.validate'
export const PLACEHOLDER_RUNTIME_ID = 'spark.placeholder.workflow'

export async function readWorkflowDefinition(workflowId: string): Promise<WorkflowDefinitionReadResult> {
  const owner = await createAgentWorkflowFileDataViewOwner()
  try {
    const content = await owner.readDocument(workflowId, 'definition.json')
    const definition: unknown = JSON.parse(content)
    assertAgentWorkflowDefinition(definition)
    const source = Object.freeze({
      directoryKey: workflowId, workflowId: definition.workflowId,
      designId: definition.source.designId, designSchema: definition.source.designVersion,
      sha256: await sha256(content),
    })
    return {definition, source}
  } finally {owner.dispose()}
}

export function parseWorkflowDesignJson(text: string): WorkflowDesignDocument {
  const parsed: unknown = JSON.parse(text)
  assertWorkflowDesignDocument(parsed)
  return parsed
}

export function addWorkflowDesignLine(
  graph: WorkflowDesignGraph,
  fromNodeId: string,
  toNodeId: string,
): WorkflowDesignGraphLine {
  const line: WorkflowDesignGraphLine = {
    id: nextLineId(graph, fromNodeId, toNodeId),
    from: createDefaultLineEndpoint(fromNodeId, 'out'),
    to: createDefaultLineEndpoint(toNodeId, 'in'),
    type: 'custom',
    data: {
      branch: {
        label: 'default',
        default: true,
      },
      validation: {},
      visual: {
        lineType: 'orthogonal',
        controlPoints: [],
      },
    },
  }
  graph.lines.push(line)
  return line
}

export function createWorkflowDesignNode(
  graph: WorkflowDesignGraph,
  input: WorkflowDesignNodeCreateInput,
): WorkflowDesignGraphNode {
  const nodeId = nextNodeId(graph, input.id ?? defaultNodeId(input.nodeKind))
  const position = normalizePosition(input.position, graph.nodes.length)
  const node: WorkflowDesignGraphNode = {
    id: nodeId,
    type: resolveCreatedGraphNodeType(input.nodeKind),
    position,
    data: createNodeData(input),
  }
  graph.nodes.push(node)
  return node
}

export function formatJson(value: unknown): string {
  return JSON.stringify(value ?? {}, null, 2)
}

export function collectDefinitionPublishIssues(document: WorkflowDesignDocument): SparkAgent.AgentWorkflowDefinitionValidationIssue[] {
  const issues: SparkAgent.AgentWorkflowDefinitionValidationIssue[] = []
  const record: JsonRecord = document
  for (const field of ['app', 'factory', 'process'] as const) {
    if (Object.prototype.hasOwnProperty.call(record, field)) {
      issues.push({
        severity: 'error',
        code: 'AGENT_WORKFLOW_LEGACY_DESIGN_FIELD',
        message: `design.${field} is not allowed in workflow design.`,
        path: `design.${field}`,
      })
    }
  }
  validateWorkflowRuntimeBindingPublishReadiness(document, issues)
  for (const view of publishNodeViews(document.workflow.graph, 'workflow.graph')) {
    const data = view.node.data
    if (data === undefined) continue
    const nodeType = typeof data.type === 'string' ? data.type : view.node.type
    if (!isDefinitionNodeType(nodeType)) {
      issues.push({
        severity: 'error',
        code: 'AGENT_WORKFLOW_LEGACY_NODE_TYPE',
        message: `Structural node type "${nodeType}" is not allowed on "${view.id}".`,
        nodeId: view.id,
        path: `${view.scopePath}.${view.id}.type`,
      })
    }
    if (Object.prototype.hasOwnProperty.call(data, 'tool_name') || data['toolName'] === 'single_model_edit') {
      issues.push({
        severity: 'error',
        code: 'AGENT_WORKFLOW_LEGACY_NODE',
        message: `Legacy single_model_edit node "${view.id}" is not allowed.`,
        nodeId: view.id,
        path: `${view.scopePath}.${view.id}.data`,
      })
    }
    for (const field of ['provider', 'toolName', 'workflowRef', 'toolParameters', 'inputMapping', 'outputMapping'] as const) {
      if (Object.prototype.hasOwnProperty.call(data, field)) {
        issues.push({
          severity: 'error',
          code: 'AGENT_WORKFLOW_LEGACY_NODE_FIELD',
          message: `Legacy node field "${field}" is not allowed on "${view.id}".`,
          nodeId: view.id,
          path: `${view.scopePath}.${view.id}.data.${field}`,
        })
      }
    }
    if (isRecord(data.x_spark) && Object.prototype.hasOwnProperty.call(data.x_spark, 'classModel')) {
      issues.push({
        severity: 'error',
        code: 'AGENT_WORKFLOW_LEGACY_CLASS_MODEL_META',
        message: `Legacy ClassModel node metadata is not allowed on "${view.id}".`,
        nodeId: view.id,
        path: `${view.scopePath}.${view.id}.data.x_spark.classModel`,
      })
    }
    if (data.type === 'process-step' || data.x_spark?.nodeRole === 'process-stage') {
      issues.push({
        severity: 'error',
        code: 'AGENT_WORKFLOW_LEGACY_NODE',
        message: `Legacy process-stage node "${view.id}" is not allowed.`,
        nodeId: view.id,
        path: `${view.scopePath}.${view.id}.data`,
      })
    }
    if (nodeType === 'node') {
      validateBusinessNodePublishReadiness(view, data, issues)
    }
  }
  return issues
}

function validateWorkflowRuntimeBindingPublishReadiness(
  document: WorkflowDesignDocument,
  issues: SparkAgent.AgentWorkflowDefinitionValidationIssue[],
): void {
  const binding = document.workflow.runtimeBinding
  if (!isRecord(binding)) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_RUNTIME_BINDING_MISSING',
      message: 'Workflow must bind workflow.runtimeBinding before publishing.',
      path: 'workflow.runtimeBinding',
    })
    return
  }
  const registration = isRecord(binding['registration']) ? binding['registration'] : undefined
  const projectionRef = isRecord(binding['modelProjectionRef']) ? binding['modelProjectionRef'] : undefined
  const alias = readNonBlankText(registration?.['alias'])
  const moduleId = readNonBlankText(registration?.['moduleId'])
  const rootClassName = readNonBlankText(projectionRef?.['rootClassName'])
  if (alias === undefined || alias === PLACEHOLDER_RUNTIME_ID) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_RUNTIME_ALIAS_MISSING',
      message: 'Workflow runtimeBinding.registration.alias must be a real workflow alias before publishing.',
      path: 'workflow.runtimeBinding.registration.alias',
    })
  }
  if (moduleId === undefined || moduleId === PLACEHOLDER_RUNTIME_ID) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_RUNTIME_MODULE_MISSING',
      message: 'Workflow runtimeBinding.registration.moduleId must be a real module id before publishing.',
      path: 'workflow.runtimeBinding.registration.moduleId',
    })
  }
  if (rootClassName === undefined || rootClassName === PLACEHOLDER_MODEL_ROOT_CLASS_NAME) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_RUNTIME_ROOT_MISSING',
      message: 'Workflow runtimeBinding.modelProjectionRef.rootClassName must be a real ClassModel root before publishing.',
      path: 'workflow.runtimeBinding.modelProjectionRef.rootClassName',
    })
  }
}

function publishNodeViews(graph: WorkflowDesignGraph, scopePath: string): PublishNodeView[] {
  return graph.nodes.flatMap(node => [{id: node.id, scopePath, node}, ...(['loop', 'iteration'] as const).flatMap(carrier => {
    const subGraph = node.data?.[carrier]?.subGraph
    return subGraph === undefined ? [] : publishNodeViews(subGraph, `${scopePath}.${node.id}.${carrier}.subGraph`)
  })])
}

function validateBusinessNodePublishReadiness(
  view: PublishNodeView,
  data: WorkflowDesignNodeData,
  issues: SparkAgent.AgentWorkflowDefinitionValidationIssue[],
): void {
  const models = Array.isArray(data.models) ? data.models.filter(isRecord) : []
  const primaryModel = models[0]
  const rootClassName = readNonBlankText(primaryModel?.['rootClassName'])
  const className = readNonBlankText(primaryModel?.['className'])
  const completion = isRecord(primaryModel?.['completion']) ? primaryModel['completion'] : undefined
  const completionMemberName = readNonBlankText(completion?.['memberName'])
  if (Object.prototype.hasOwnProperty.call(data, 'model')) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_LEGACY_MODEL_FIELD',
      message: `Business node "${view.id}" must use models[] instead of legacy model.`,
      nodeId: view.id,
      path: `${view.scopePath}.${view.id}.data.model`,
    })
  }
  if (models.length === 0) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_MODELS_MISSING',
      message: `Business node "${view.id}" must bind at least one models[] entry before publishing.`,
      nodeId: view.id,
      path: `${view.scopePath}.${view.id}.data.models`,
    })
  }
  if (rootClassName === undefined || rootClassName === PLACEHOLDER_MODEL_ROOT_CLASS_NAME) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_MODEL_ROOT_MISSING',
      message: `Business node "${view.id}" must bind a real models[0].rootClassName before publishing.`,
      nodeId: view.id,
      path: `${view.scopePath}.${view.id}.data.models[0].rootClassName`,
    })
  }
  if (className === undefined || className === PLACEHOLDER_MODEL_CLASS_NAME) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_MODEL_CLASS_MISSING',
      message: `Business node "${view.id}" must bind a real models[0].className before publishing.`,
      nodeId: view.id,
      path: `${view.scopePath}.${view.id}.data.models[0].className`,
    })
  }
  if (completionMemberName === undefined) {
    issues.push({
      severity: 'error',
      code: 'AGENT_WORKFLOW_MODEL_COMPLETION_MISSING',
      message: `Business node "${view.id}" must bind a projected models[0].completion.memberName before publishing.`,
      nodeId: view.id,
      path: `${view.scopePath}.${view.id}.data.models[0].completion.memberName`,
    })
  }
}

export function createPlaceholderBusinessNodeModel(): SparkAgent.AgentWorkflowModelContext {
  return {
    id: PLACEHOLDER_MODEL_ID,
    rootClassName: PLACEHOLDER_MODEL_ROOT_CLASS_NAME,
    className: PLACEHOLDER_MODEL_CLASS_NAME,
    sourceRef: '$',
  }
}

function resolveCreatedGraphNodeType(kind: WorkflowDesignNodeCreateKind): string {
  return kind
}

function createNodeData(input: WorkflowDesignNodeCreateInput): WorkflowDesignNodeData {
  const normalizedTitle = input.title?.trim()
  const title = normalizedTitle === undefined || normalizedTitle.length === 0
    ? defaultNodeTitle(input.nodeKind)
    : normalizedTitle
  const desc = input.desc?.trim()
  if (input.nodeKind === 'node') {
    return createDefaultBusinessNodeData(title, desc)
  }
  if (input.nodeKind === 'output') {
    return {
      type: 'output',
      title,
      ...(desc === undefined || desc.length === 0 ? {} : { desc }),
      outputs: {},
      upstreamValidation: {},
      validation: {},
      state: {},
      result: {},
      capabilities: [],
    }
  }
  return {
    type: 'start',
    title,
    ...(desc === undefined || desc.length === 0 ? {} : { desc }),
    inputs: {},
    projection: {},
    validation: {},
    state: {},
  }
}

function createDefaultBusinessNodeData(title: string, desc: string | undefined): WorkflowDesignNodeData {
  return {
    type: 'node',
    title,
    ...(desc === undefined || desc.length === 0 ? {} : { desc }),
    models: [createPlaceholderBusinessNodeModel()],
    inputs: {},
    outputs: {},
    llm: {
      task: {
        goal: '',
        requirements: {},
        contextInputs: {},
      },
      knowledge: {
        rootClassName: PLACEHOLDER_MODEL_ROOT_CLASS_NAME,
        className: PLACEHOLDER_MODEL_CLASS_NAME,
        allowedActions: [],
        readableAttributes: [],
      },
      functionCalling: {
        mode: 'freeWithinModelContext',
        constraints: [],
      },
      output: {
        structuredResult: {},
        handoffToValidation: true,
      },
    },
    validation: {
      action: {
        className: PLACEHOLDER_MODEL_CLASS_NAME,
        actionName: PLACEHOLDER_VALIDATION_ACTION_NAME,
        inputProjection: {},
        expectedResult: {},
      },
      status: 'draft',
      issues: [],
    },
    state: {},
    result: {},
    capabilities: [],
  }
}
function nextNodeId(graph: WorkflowDesignGraph, baseId: string): string {
  const used = new Set(graph.nodes.map(node => node.id))
  if (!used.has(baseId)) return baseId
  let index = 2
  while (used.has(`${baseId}-${index}`)) {
    index += 1
  }
  return `${baseId}-${index}`
}

function nextLineId(graph: WorkflowDesignGraph, fromNodeId: string, toNodeId: string): string {
  const baseId = `line.${fromNodeId}.${toNodeId}`.replace(/[^a-zA-Z0-9_.-]/gu, '-')
  const used = new Set(graph.lines.map(line => line.id).filter((id): id is string => typeof id === 'string'))
  if (!used.has(baseId)) return baseId
  let index = 2
  while (used.has(`${baseId}-${index}`)) {
    index += 1
  }
  return `${baseId}-${index}`
}

function createDefaultLineEndpoint(nodeId: string, memberName: string): WorkflowDesignLineEndpoint {
  return {
    nodeId,
    modelId: nodeId === 'start' || nodeId === 'output' ? '$workflow' : PLACEHOLDER_MODEL_ID,
    memberName,
    dock: 0,
  }
}

function defaultNodeId(kind: WorkflowDesignNodeCreateKind): string {
  switch (kind) {
    case 'node':
      return 'node.model'
    case 'start':
      return 'start'
    case 'output':
      return 'output'
  }
}

function defaultNodeTitle(kind: WorkflowDesignNodeCreateKind): string {
  switch (kind) {
    case 'node':
      return 'Business Node'
    case 'start':
      return 'Start'
    case 'output':
      return 'Output'
  }
}

function normalizePosition(
  input: WorkflowDesignNodeCreateInput['position'],
  index: number,
): NonNullable<WorkflowDesignGraphNode['position']> {
  return {
    x: typeof input?.x === 'number' ? input.x : 120 + index * 220,
    y: typeof input?.y === 'number' ? input.y : 120,
  }
}

export function readNonBlankText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : undefined
}

function assertWorkflowDesignDocument(value: unknown): asserts value is WorkflowDesignDocument {
  if (!isRecord(value)
    || value['kind'] !== 'agent.workflow.design'
    || typeof value['version'] !== 'number'
    || readNonBlankText(value['id']) === undefined
    || !isRecord(value['workflow'])
    || !isRecord(value['x_spark'])) {
    throw new Error('Invalid workflow design document')
  }

  const workflow = value['workflow']
  const graph = workflow['graph']
  if (readNonBlankText(workflow['id']) === undefined
    || typeof workflow['version'] !== 'number'
    || !isRecord(graph)
    || !Array.isArray(graph['nodes'])
    || !Array.isArray(graph['lines'])) {
    throw new Error('Invalid workflow design document')
  }
}

export function isDefinitionNodeType(value: unknown): value is SparkAgent.AgentWorkflowGraphNodeType {
  return value === 'start'
    || value === 'node'
    || value === 'output'
}
