/**
 * @module @spark-appworks/spark-ai:agent/workflow/agent-workflow-definition
 * 职责：定义可序列化 Agent Workflow Definition 契约，发布态表达 workflow graph 与运行时 binding 声明。
 * 边界：只描述 workflow 定义，不持有函数、class 实例、APP、注册对象、delivery port 或 UI 状态。
 * AI用途：需要判断 workflow definition 字段、业务节点、边投影或验证 action 格式时，用本模块确认契约。
 */

import type { JsonSchemaObject } from '@spark-appworks/spark-json-document'

/** 工作流定义中按名称组织的只读对象，具体字段由所属节点校验。 */
export type AgentWorkflowJsonRecord = Readonly<Record<string, unknown>>

/** 标识正式工作流定义的文档类别，区别于设计稿类别。 */
export type AgentWorkflowDefinitionKind = 'agent.workflow'

/** 工作流定义格式版本，独立于业务设计修订号。 */
export type AgentWorkflowDefinitionVersion = 1

/** 标识第一版工作流定义结构的固定协议名称。 */
export type AgentWorkflowDefinitionSchema = 'spark.agent.workflow.definition.v1'

/** 单条定义问题的严重程度，区分错误与警告。 */
export type AgentWorkflowDefinitionValidationSeverity = 'error' | 'warning'

/** 根据本次问题集合汇总的定义有效性状态。 */
export type AgentWorkflowDefinitionValidationStatus = 'valid' | 'warning' | 'invalid'

/** 带严重程度、错误码及可选节点、步骤线和字段路径的问题。 */
export type AgentWorkflowDefinitionValidationIssue = Readonly<{
  severity: AgentWorkflowDefinitionValidationSeverity
  code: string
  message: string
  nodeId?: string
  lineId?: string
  path?: string
}>

/** 一次定义校验的整体状态和可逐条定位的问题清单。 */
export type AgentWorkflowDefinitionValidation = Readonly<{
  status: AgentWorkflowDefinitionValidationStatus
  issues: readonly AgentWorkflowDefinitionValidationIssue[]
}>

/** 发布定义对应的设计稿标识、类别及原始版本。 */
export type AgentWorkflowDefinitionSource = Readonly<{
  designKind: 'agent.workflow.design'
  designId: string
  designVersion: number
}>

/** 流程变量的名称、类型约束、必填要求和默认值。 */
export type AgentWorkflowVariable = Readonly<{
  name: string
  title?: string
  required?: boolean
  schema?: AgentWorkflowJsonRecord
  defaultValue?: unknown
}>

/** 向工作流声明的能力范围、输入输出和限制，仍需宿主提供执行能力。 */
export type AgentWorkflowCapability = Readonly<{
  id: string
  title: string
  scope: string
  description: string
  inputs?: AgentWorkflowJsonRecord
  outputs?: AgentWorkflowJsonRecord
  constraints?: readonly string[]
}>

/** 节点在设计画布中的坐标，执行顺序由步骤线决定。 */
export type AgentWorkflowNodePosition = Readonly<{
  x: number
  y: number
}>

/** 入口节点的流程输入、向下游的投影和校验配置。 */
export type AgentWorkflowStartNodeData = Readonly<{
  type?: 'start'
  title?: string
  inputs?: AgentWorkflowJsonRecord
  projection?: AgentWorkflowJsonRecord
  validation?: AgentWorkflowJsonRecord
  state?: AgentWorkflowJsonRecord
  capabilities?: readonly AgentWorkflowCapability[]
}>

/** 结束节点的输出映射、上游检查和最终结果记录。 */
export type AgentWorkflowOutputNodeData = Readonly<{
  type?: 'output'
  title?: string
  outputs: AgentWorkflowJsonRecord
  upstreamValidation?: AgentWorkflowJsonRecord
  validation?: AgentWorkflowJsonRecord
  state?: AgentWorkflowJsonRecord
  result?: AgentWorkflowJsonRecord
  capabilities?: readonly AgentWorkflowCapability[]
}>

/** 完成成员返回布尔判断或原因说明的约定。 */
export type AgentWorkflowModelCompletionReturnContract = 'boolean-or-reason'

/** 用于判断业务模型是否完成的成员名称和返回约定。 */
export type AgentWorkflowModelCompletion = Readonly<{
  memberName: string
  returnContract?: AgentWorkflowModelCompletionReturnContract
}>

/** 从当前模型沿属性或方法定位下一层模型的路径步骤。 */
export type AgentWorkflowModelVia = Readonly<{
  memberName: string
  kind?: 'attribute' | 'method'
  sourceRef?: string
}>

/** 节点所用模型的根类、当前类、访问路径、业务角色及完成条件。 */
export type AgentWorkflowModelContext = Readonly<{
  id: string
  rootClassName: string
  className: string
  sourceRef?: string
  via?: readonly AgentWorkflowModelVia[]
  role?: string
  completion?: AgentWorkflowModelCompletion
}>

/** 业务节点交给模型的任务、知识、工具调用与输出要求。 */
export type AgentWorkflowLlmWork = Readonly<{
  task: AgentWorkflowJsonRecord
  knowledge: AgentWorkflowJsonRecord
  functionCalling: AgentWorkflowJsonRecord
  output: AgentWorkflowJsonRecord
}>

/** 节点校验调用的模型动作、输入投影和预期结果。 */
export type AgentWorkflowNodeValidationAction = Readonly<{
  className: string
  actionName: string
  inputProjection: AgentWorkflowJsonRecord
  expectedResult: AgentWorkflowJsonRecord
}>

/** 校验动作定义及其状态和问题记录。 */
export type AgentWorkflowNodeValidation = Readonly<{
  action: AgentWorkflowNodeValidationAction
  status?: string
  issues?: readonly AgentWorkflowJsonRecord[]
}>

/** 宿主登记节点所需的调用别名、模块标识和业务标识。 */
export type AgentWorkflowNodeRuntimeRegistration = Readonly<{
  alias: string
  moduleId: string
  businessId: string
}>

/** 执行入口的身份字段、消息字段、参数结构和只读步骤。 */
export type AgentWorkflowNodeInputContract = Readonly<{
  identityField: string
  messageField: string
  paramsSchema: JsonSchemaObject
  readonlySteps?: readonly string[]
}>

/** 在输入条件匹配时追加到提示词的模板。 */
export type AgentWorkflowNodeConditionalHint = Readonly<{
  when: AgentWorkflowJsonRecord
  template: string
}>

/** 节点系统提示词模板及按条件追加的说明。 */
export type AgentWorkflowNodeSystemPrompt = Readonly<{
  template: string
  conditionalHints?: readonly AgentWorkflowNodeConditionalHint[]
}>

/** 通过根类名和清单地址引用定位声明模型，实际 URL 由宿主解析。 */
export type AgentWorkflowNodeModelProjectionRef = Readonly<{
  kind: 'dts-class-model'
  rootClassName: string
  manifestUrlRef: string
}>

/** 指向宿主登记模块及其导出成员的引用，定义中不携带执行代码。 */
export type AgentWorkflowNodeExecutableRef = Readonly<{
  kind: 'js-module'
  moduleSpecifier: string
  exportName: string
}>

/** 工具调用循环使用的提醒模板及可取用的上下文字段。 */
export type AgentWorkflowNodeToolLoopNudge = Readonly<{
  templates: Readonly<Record<string, string>>
  contextFields?: readonly string[]
}>

/** 交给宿主按类别解释的调用前检查规则。 */
export type AgentWorkflowNodeGateRule = Readonly<{
  kind: string
  [key: string]: unknown
}>

/** 在工具执行前交给运行宿主判断的规则清单。 */
export type AgentWorkflowNodeBeforeFunctionCall = Readonly<{
  gateRules: readonly AgentWorkflowNodeGateRule[]
}>

/** 通过编辑器来源和输入身份字段定位本次业务实例的配置。 */
export type AgentWorkflowNodeResolveInstance = Readonly<{
  editorSource: string
  identityField: string
}>

/** 将注册信息、输入、提示词、模型投影及执行引用交给宿主解析的合同。 */
export type AgentWorkflowNodeRuntimeBinding = Readonly<{
  registration: AgentWorkflowNodeRuntimeRegistration
  inputContract: AgentWorkflowNodeInputContract
  systemPrompt: AgentWorkflowNodeSystemPrompt
  modelProjectionRef: AgentWorkflowNodeModelProjectionRef
  executableRef: AgentWorkflowNodeExecutableRef
  resolveInstance: AgentWorkflowNodeResolveInstance
  toolLoopNudge?: AgentWorkflowNodeToolLoopNudge
  beforeFunctionCall?: AgentWorkflowNodeBeforeFunctionCall
  executionToolNames?: readonly string[]
  planWithoutToolMarkers?: readonly string[]
  agentCompleteMethodName?: string
}>

/** 业务节点的模型上下文、输入输出、模型任务和校验结果。 */
export type AgentWorkflowBusinessNodeData = Readonly<{
  type?: 'node'
  title?: string
  models: readonly AgentWorkflowModelContext[]
  inputs: AgentWorkflowJsonRecord
  outputs: AgentWorkflowJsonRecord
  llm: AgentWorkflowLlmWork
  validation?: AgentWorkflowNodeValidation
  state?: AgentWorkflowJsonRecord
  result?: AgentWorkflowJsonRecord
  capabilities?: readonly AgentWorkflowCapability[]
}>

/** 以稳定节点标识关联节点类别、对应数据及可选画布位置。 */
export type AgentWorkflowGraphNodeBase<
  TType extends string,
  TData extends AgentWorkflowJsonRecord,
> = Readonly<{
  id: string
  type: TType
  data: TData
  position?: AgentWorkflowNodePosition
}>

/** 接收流程输入的起始节点及其专用数据。 */
export type AgentWorkflowStartNode = AgentWorkflowGraphNodeBase<'start', AgentWorkflowStartNodeData>

/** 汇集上游结果并形成流程输出的节点。 */
export type AgentWorkflowOutputNode = AgentWorkflowGraphNodeBase<'output', AgentWorkflowOutputNodeData>

/** 在指定模型上下文中处理任务的业务节点。 */
export type AgentWorkflowBusinessNode = AgentWorkflowGraphNodeBase<'node', AgentWorkflowBusinessNodeData>

/** 工作流图允许的入口、业务和输出节点联合类型。 */
export type AgentWorkflowGraphNode =
  | AgentWorkflowStartNode
  | AgentWorkflowBusinessNode
  | AgentWorkflowOutputNode

/** 从节点联合类型提取的三种节点类别。 */
export type AgentWorkflowGraphNodeType = AgentWorkflowGraphNode['type']

/** 步骤线的分支条件、优先级与默认分支标记。 */
export type AgentWorkflowLineBranch = Readonly<{
  condition?: string
  label?: string
  priority?: number
  default?: boolean
}>

/** 步骤线投影校验的状态和问题记录。 */
export type AgentWorkflowLineValidation = Readonly<{
  status?: string
  issues?: readonly AgentWorkflowJsonRecord[]
}>

/** 以节点、模型和成员共同定位的步骤线端点，可附画布停靠位置。 */
export type AgentWorkflowLineEndpoint = Readonly<{
  nodeId: string
  modelId: string
  memberName: string
  dock?: number
}>

/** 一条步骤线附带的分支与校验信息。 */
export type AgentWorkflowGraphLineData = Readonly<{
  branch?: AgentWorkflowLineBranch
  validation?: AgentWorkflowLineValidation
  [key: string]: unknown
}>

/** 将来源成员连接到目标成员的有向步骤线及其稳定标识。 */
export type AgentWorkflowGraphLine = Readonly<{
  id: string
  from: AgentWorkflowLineEndpoint
  to: AgentWorkflowLineEndpoint
  type?: string
  data?: AgentWorkflowGraphLineData
}>

/** 汇总节点及其有向步骤线的流程拓扑。 */
export type AgentWorkflowGraph = Readonly<{
  nodes: readonly AgentWorkflowGraphNode[]
  lines: readonly AgentWorkflowGraphLine[]
}>

/** 工作流的变量、能力、运行绑定与节点图定义。 */
export type AgentWorkflowBody = Readonly<{
  variables: readonly AgentWorkflowVariable[]
  capabilities: readonly AgentWorkflowCapability[]
  runtimeBinding: AgentWorkflowNodeRuntimeBinding
  graph: AgentWorkflowGraph
}>

/** 发布定义的结构标识、发布时间及当次校验记录。 */
export type AgentWorkflowDefinitionSparkMeta = Readonly<{
  schema: AgentWorkflowDefinitionSchema
  publishedAt: string
  validation: AgentWorkflowDefinitionValidation
}>

/** 把工作流标识、设计来源、流程主体和发布元数据组合成正式定义。 */
export type AgentWorkflowDefinition = Readonly<{
  kind: AgentWorkflowDefinitionKind
  version: AgentWorkflowDefinitionVersion
  workflowId: string
  source: AgentWorkflowDefinitionSource
  workflow: AgentWorkflowBody
  x_spark: AgentWorkflowDefinitionSparkMeta
}>

export const AGENT_WORKFLOW_DEFINITION_KIND: AgentWorkflowDefinitionKind = 'agent.workflow'

export const AGENT_WORKFLOW_DEFINITION_VERSION: AgentWorkflowDefinitionVersion = 1

export const AGENT_WORKFLOW_DEFINITION_SCHEMA: AgentWorkflowDefinitionSchema = 'spark.agent.workflow.definition.v1'

export const AGENT_WORKFLOW_GRAPH_NODE_TYPES = Object.freeze([
  'start',
  'node',
  'output',
] satisfies readonly AgentWorkflowGraphNodeType[])
