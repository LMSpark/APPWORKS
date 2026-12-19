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
  /** 决定该问题是否影响定义生效。 */
  severity: AgentWorkflowDefinitionValidationSeverity
  /** 供调用方识别具体问题的分类码。 */
  code: string
  /** 说明校验失败原因或待处理事项。 */
  message: string
  /** 在当前工作流图中定位有关节点。 */
  nodeId?: string
  /** 定位问题所属的工作流连线。 */
  lineId?: string
  /** 在输入或定义文档中定位待检查的成员。 */
  path?: string
}>

/** 一次定义校验的整体状态和可逐条定位的问题清单。 */
export type AgentWorkflowDefinitionValidation = Readonly<{
  /** 当前校验阶段的结论。 */
  status: AgentWorkflowDefinitionValidationStatus
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues: readonly AgentWorkflowDefinitionValidationIssue[]
}>

/** 发布定义对应的设计稿标识、类别及原始版本。 */
export type AgentWorkflowDefinitionSource = Readonly<{
  /** 标记生成工作流所用的设计类别。 */
  designKind: 'agent.workflow.design'
  /** 追溯原始工作流设计的标识。 */
  designId: string
  /** 发布时依据的设计版本。 */
  designVersion: number
}>

/** 流程变量的名称、类型约束、必填要求和默认值。 */
export type AgentWorkflowVariable = Readonly<{
  /** 在工作流输入输出中引用变量的名称。 */
  name: string
  /** 面向使用者展示的标题。 */
  title?: string
  /** 是否必须提供该变量的值。 */
  required?: boolean
  /** 约束变量值形状的结构声明。 */
  schema?: AgentWorkflowJsonRecord
  /** 未提供变量时采用的声明值。 */
  defaultValue?: unknown
}>

/** 向工作流声明的能力范围、输入输出和限制，仍需宿主提供执行能力。 */
export type AgentWorkflowCapability = Readonly<{
  /** 在所属工作流内标识该对象的键。 */
  id: string
  /** 面向使用者展示的标题。 */
  title: string
  /** 限定本次任务或能力可用的运行范围。 */
  scope: string
  /** 向调用方说明该能力的职责。 */
  description: string
  /** 节点或能力声明接收的输入。 */
  inputs?: AgentWorkflowJsonRecord
  /** 可交给后续节点的输出。 */
  outputs?: AgentWorkflowJsonRecord
  /** 使用该能力必须遵守的限制。 */
  constraints?: readonly string[]
}>

/** 节点在设计画布中的坐标，执行顺序由步骤线决定。 */
export type AgentWorkflowNodePosition = Readonly<{
  /** 节点在画布中的水平坐标。 */
  x: number
  /** 节点在画布中的垂直坐标。 */
  y: number
}>

/** 入口节点的流程输入、向下游的投影和校验配置。 */
export type AgentWorkflowStartNodeData = Readonly<{
  /** 决定当前图元素遵循的数据合同。 */
  type?: 'start'
  /** 面向使用者展示的标题。 */
  title?: string
  /** 节点或能力声明接收的输入。 */
  inputs?: AgentWorkflowJsonRecord
  /** 将入口参数投影为工作流输入的声明。 */
  projection?: AgentWorkflowJsonRecord
  /** 当前定义或图元素的校验信息。 */
  validation?: AgentWorkflowJsonRecord
  /** 节点声明使用的状态数据。 */
  state?: AgentWorkflowJsonRecord
  /** 声明可供编排使用的能力范围。 */
  capabilities?: readonly AgentWorkflowCapability[]
}>

/** 结束节点的输出映射、上游检查和最终结果记录。 */
export type AgentWorkflowOutputNodeData = Readonly<{
  /** 决定当前图元素遵循的数据合同。 */
  type?: 'output'
  /** 面向使用者展示的标题。 */
  title?: string
  /** 可交给后续节点的输出。 */
  outputs: AgentWorkflowJsonRecord
  /** 汇集输出节点所依赖的上游校验结果。 */
  upstreamValidation?: AgentWorkflowJsonRecord
  /** 当前定义或图元素的校验信息。 */
  validation?: AgentWorkflowJsonRecord
  /** 节点声明使用的状态数据。 */
  state?: AgentWorkflowJsonRecord
  /** 节点完成后提供给下游的结果声明。 */
  result?: AgentWorkflowJsonRecord
  /** 声明可供编排使用的能力范围。 */
  capabilities?: readonly AgentWorkflowCapability[]
}>

/** 完成成员返回布尔判断或原因说明的约定。 */
export type AgentWorkflowModelCompletionReturnContract = 'boolean-or-reason'

/** 用于判断业务模型是否完成的成员名称和返回约定。 */
export type AgentWorkflowModelCompletion = Readonly<{
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 规定完成方法应返回的结果形状。 */
  returnContract?: AgentWorkflowModelCompletionReturnContract
}>

/** 从当前模型沿属性或方法定位下一层模型的路径步骤。 */
export type AgentWorkflowModelVia = Readonly<{
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 用于选择本项声明所遵循的解释规则。 */
  kind?: 'attribute' | 'method'
  /** 定位模型或成员的原始声明。 */
  sourceRef?: string
}>

/** 节点所用模型的根类、当前类、访问路径、业务角色及完成条件。 */
export type AgentWorkflowModelContext = Readonly<{
  /** 在所属工作流内标识该对象的键。 */
  id: string
  /** 本次模型投影使用的根类名。 */
  rootClassName: string
  /** 在指定声明来源中查找的模型名称。 */
  className: string
  /** 定位模型或成员的原始声明。 */
  sourceRef?: string
  /** 记录从上游模型进入当前模型的成员路径。 */
  via?: readonly AgentWorkflowModelVia[]
  /** 模型在当前业务节点中承担的职责。 */
  role?: string
  /** 用于判定模型工作完成的成员及返回约束。 */
  completion?: AgentWorkflowModelCompletion
}>

/** 业务节点交给模型的任务、知识、工具调用与输出要求。 */
export type AgentWorkflowLlmWork = Readonly<{
  /** 交给模型执行的具体任务声明。 */
  task: AgentWorkflowJsonRecord
  /** 为本次任务提供的知识范围。 */
  knowledge: AgentWorkflowJsonRecord
  /** 限制本次任务调用工具的策略。 */
  functionCalling: AgentWorkflowJsonRecord
  /** 规定模型输出的格式与内容。 */
  output: AgentWorkflowJsonRecord
}>

/** 节点校验调用的模型动作、输入投影和预期结果。 */
export type AgentWorkflowNodeValidationAction = Readonly<{
  /** 在指定声明来源中查找的模型名称。 */
  className: string
  /** 在所属模型中定位声明的动作。 */
  actionName: string
  /** 将节点数据映射为校验动作的输入。 */
  inputProjection: AgentWorkflowJsonRecord
  /** 用于判断校验动作是否通过的预期结果。 */
  expectedResult: AgentWorkflowJsonRecord
}>

/** 校验动作定义及其状态和问题记录。 */
export type AgentWorkflowNodeValidation = Readonly<{
  /** 用于核验节点结果的正式模型动作。 */
  action: AgentWorkflowNodeValidationAction
  /** 当前校验阶段的结论。 */
  status?: string
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues?: readonly AgentWorkflowJsonRecord[]
}>

/** 宿主登记节点所需的调用别名、模块标识和业务标识。 */
export type AgentWorkflowNodeRuntimeRegistration = Readonly<{
  /** 宿主注册并解析运行能力时使用的别名。 */
  alias: string
  /** 标识宿主中登记的执行模块。 */
  moduleId: string
  /** 在当前执行模块内定位登记的业务。 */
  businessId: string
}>

/** 执行入口的身份字段、消息字段、参数结构和只读步骤。 */
export type AgentWorkflowNodeInputContract = Readonly<{
  /** 从输入中定位目标实例的字段名。 */
  identityField: string
  /** 从业务输入中读取消息的字段名。 */
  messageField: string
  /** 调用前用于校验参数的结构约束。 */
  paramsSchema: JsonSchemaObject
  /** 声明只允许读取的执行步骤。 */
  readonlySteps?: readonly string[]
}>

/** 在输入条件匹配时追加到提示词的模板。 */
export type AgentWorkflowNodeConditionalHint = Readonly<{
  /** 决定何时附加提示的条件。 */
  when: AgentWorkflowJsonRecord
  /** 生成系统提示所用的文本模板。 */
  template: string
}>

/** 节点系统提示词模板及按条件追加的说明。 */
export type AgentWorkflowNodeSystemPrompt = Readonly<{
  /** 生成系统提示所用的文本模板。 */
  template: string
  /** 仅当指定条件满足时拼接的补充提示。 */
  conditionalHints?: readonly AgentWorkflowNodeConditionalHint[]
}>

/** 通过根类名和清单地址引用定位声明模型，实际 URL 由宿主解析。 */
export type AgentWorkflowNodeModelProjectionRef = Readonly<{
  /** 用于选择本项声明所遵循的解释规则。 */
  kind: 'dts-class-model'
  /** 本次模型投影使用的根类名。 */
  rootClassName: string
  /** 指向正式模型清单位置的引用。 */
  manifestUrlRef: string
}>

/** 指向宿主登记模块及其导出成员的引用，定义中不携带执行代码。 */
export type AgentWorkflowNodeExecutableRef = Readonly<{
  /** 用于选择本项声明所遵循的解释规则。 */
  kind: 'js-module'
  /** 载入执行实现时使用的模块路径。 */
  moduleSpecifier: string
  /** 从目标模块选取的具名导出。 */
  exportName: string
}>

/** 工具调用循环使用的提醒模板及可取用的上下文字段。 */
export type AgentWorkflowNodeToolLoopNudge = Readonly<{
  /** 引导后续工具调用的提示模板集合。 */
  templates: Readonly<Record<string, string>>
  /** 为工具循环提示选取的上下文字段。 */
  contextFields?: readonly string[]
}>

/** 交给宿主按类别解释的调用前检查规则。 */
export type AgentWorkflowNodeGateRule = Readonly<{
  /** 用于选择本项声明所遵循的解释规则。 */
  kind: string
  [key: string]: unknown
}>

/** 在工具执行前交给运行宿主判断的规则清单。 */
export type AgentWorkflowNodeBeforeFunctionCall = Readonly<{
  /** 发起函数调用前必须逐项核验的规则。 */
  gateRules: readonly AgentWorkflowNodeGateRule[]
}>

/** 通过编辑器来源和输入身份字段定位本次业务实例的配置。 */
export type AgentWorkflowNodeResolveInstance = Readonly<{
  /** 从宿主定位编辑器实例的来源标识。 */
  editorSource: string
  /** 从输入中定位目标实例的字段名。 */
  identityField: string
}>

/** 将注册信息、输入、提示词、模型投影及执行引用交给宿主解析的合同。 */
export type AgentWorkflowNodeRuntimeBinding = Readonly<{
  /** 把节点绑定到宿主模块与业务登记的声明。 */
  registration: AgentWorkflowNodeRuntimeRegistration
  /** 约束节点运行时可接收的参数。 */
  inputContract: AgentWorkflowNodeInputContract
  /** 本次执行所用的系统提示声明。 */
  systemPrompt: AgentWorkflowNodeSystemPrompt
  /** 定位根模型和正式清单的引用。 */
  modelProjectionRef: AgentWorkflowNodeModelProjectionRef
  /** 定位可执行模块与导出的引用。 */
  executableRef: AgentWorkflowNodeExecutableRef
  /** 根据编辑器来源和身份字段查找实例。 */
  resolveInstance: AgentWorkflowNodeResolveInstance
  /** 工具执行循环中的继续提示规则。 */
  toolLoopNudge?: AgentWorkflowNodeToolLoopNudge
  /** 调用模型方法前应用的限制。 */
  beforeFunctionCall?: AgentWorkflowNodeBeforeFunctionCall
  /** 允许本次执行选用的工具名称。 */
  executionToolNames?: readonly string[]
  /** 用于识别仅给出计划而未调用工具的文本标记。 */
  planWithoutToolMarkers?: readonly string[]
  /** 标识结束本轮执行所调用的方法。 */
  agentCompleteMethodName?: string
}>

/** 业务节点的模型上下文、输入输出、模型任务和校验结果。 */
export type AgentWorkflowBusinessNodeData = Readonly<{
  /** 决定当前图元素遵循的数据合同。 */
  type?: 'node'
  /** 面向使用者展示的标题。 */
  title?: string
  /** 业务节点引用的各个模型上下文。 */
  models: readonly AgentWorkflowModelContext[]
  /** 节点或能力声明接收的输入。 */
  inputs: AgentWorkflowJsonRecord
  /** 可交给后续节点的输出。 */
  outputs: AgentWorkflowJsonRecord
  /** 节点交给语言模型处理的任务与输出约束。 */
  llm: AgentWorkflowLlmWork
  /** 当前定义或图元素的校验信息。 */
  validation?: AgentWorkflowNodeValidation
  /** 节点声明使用的状态数据。 */
  state?: AgentWorkflowJsonRecord
  /** 节点完成后提供给下游的结果声明。 */
  result?: AgentWorkflowJsonRecord
  /** 声明可供编排使用的能力范围。 */
  capabilities?: readonly AgentWorkflowCapability[]
}>

/** 以稳定节点标识关联节点类别、对应数据及可选画布位置。 */
export type AgentWorkflowGraphNodeBase<
  TType extends string,
  TData extends AgentWorkflowJsonRecord,
> = Readonly<{
  /** 在所属工作流内标识该对象的键。 */
  id: string
  /** 决定当前图元素遵循的数据合同。 */
  type: TType
  /** 按节点类型解释的业务声明内容。 */
  data: TData
  /** 节点在设计画布中的坐标。 */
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
  /** 决定是否走该分支的表达式。 */
  condition?: string
  /** 在连线上展示的分支名称。 */
  label?: string
  /** 多个候选分支之间的判定顺序。 */
  priority?: number
  /** 标记该分支是否作为默认路径。 */
  default?: boolean
}>

/** 步骤线投影校验的状态和问题记录。 */
export type AgentWorkflowLineValidation = Readonly<{
  /** 当前校验阶段的结论。 */
  status?: string
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues?: readonly AgentWorkflowJsonRecord[]
}>

/** 以节点、模型和成员共同定位的步骤线端点，可附画布停靠位置。 */
export type AgentWorkflowLineEndpoint = Readonly<{
  /** 在当前工作流图中定位有关节点。 */
  nodeId: string
  /** 在端点所属节点内定位参与连线的模型。 */
  modelId: string
  /** 在对应模型中定位所引用的属性或方法。 */
  memberName: string
  /** 指定连线在节点上的连接位置。 */
  dock?: number
}>

/** 一条步骤线附带的分支与校验信息。 */
export type AgentWorkflowGraphLineData = Readonly<{
  /** 决定本条连线何时被采用的分支声明。 */
  branch?: AgentWorkflowLineBranch
  /** 当前定义或图元素的校验信息。 */
  validation?: AgentWorkflowLineValidation
  [key: string]: unknown
}>

/** 将来源成员连接到目标成员的有向步骤线及其稳定标识。 */
export type AgentWorkflowGraphLine = Readonly<{
  /** 在所属工作流内标识该对象的键。 */
  id: string
  /** 提供数据或控制流的起始端点。 */
  from: AgentWorkflowLineEndpoint
  /** 接收数据或控制流的目标端点。 */
  to: AgentWorkflowLineEndpoint
  /** 决定当前图元素遵循的数据合同。 */
  type?: string
  /** 记录分支条件与连线校验信息。 */
  data?: AgentWorkflowGraphLineData
}>

/** 汇总节点及其有向步骤线的流程拓扑。 */
export type AgentWorkflowGraph = Readonly<{
  /** 组成工作流的节点集合。 */
  nodes: readonly AgentWorkflowGraphNode[]
  /** 在节点间传递结果与控制流的连线集合。 */
  lines: readonly AgentWorkflowGraphLine[]
}>

/** 工作流的变量、能力、运行绑定与节点图定义。 */
export type AgentWorkflowBody = Readonly<{
  /** 工作流可引用的具名变量。 */
  variables: readonly AgentWorkflowVariable[]
  /** 声明可供编排使用的能力范围。 */
  capabilities: readonly AgentWorkflowCapability[]
  /** 定义与运行宿主之间的绑定声明。 */
  runtimeBinding: AgentWorkflowNodeRuntimeBinding
  /** 由节点和有向连线构成的执行图。 */
  graph: AgentWorkflowGraph
}>

/** 发布定义的结构标识、发布时间及当次校验记录。 */
export type AgentWorkflowDefinitionSparkMeta = Readonly<{
  /** 指定发布定义所遵守的结构版本。 */
  schema: AgentWorkflowDefinitionSchema
  /** 工作流定义的发布时间。 */
  publishedAt: string
  /** 当前定义或图元素的校验信息。 */
  validation: AgentWorkflowDefinitionValidation
}>

/** 把工作流标识、设计来源、流程主体和发布元数据组合成正式定义。 */
export type AgentWorkflowDefinition = Readonly<{
  /** 用于选择本项声明所遵循的解释规则。 */
  kind: AgentWorkflowDefinitionKind
  /** 区分同一工作流的不同定义版本。 */
  version: AgentWorkflowDefinitionVersion
  /** 定位已登记工作流的稳定标识。 */
  workflowId: string
  /** 追溯本定义采用的设计来源。 */
  source: AgentWorkflowDefinitionSource
  /** 供解释器读取的工作流主体。 */
  workflow: AgentWorkflowBody
  /** 保存发布与校验信息的扩展元数据。 */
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
