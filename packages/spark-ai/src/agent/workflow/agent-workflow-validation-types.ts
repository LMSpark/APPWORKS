/**
 * @module @spark-appworks/spark-ai:agent/workflow/agent-workflow-validation-types
 * 职责：声明工作流校验函数的输入和问题定位上下文。
 * 边界：校验参数只传递本次定义及诊断信息，不保留执行状态。
 * AI用途：为节点、模型和步骤线选择相应的校验参数。
 */
import type { AgentWorkflowDefinitionValidationIssue } from './agent-workflow-definition'

/** 汇集本轮校验发现的问题，供不同检查函数共同追加。 */
export type AgentWorkflowValidationIssueSink = AgentWorkflowDefinitionValidationIssue[]

/** 按字段路径核对实际值与预期常量并报告问题的参数。 */
export type AgentWorkflowExpectedFieldCommand<TExpected extends string | number> = Readonly<{
  /** 包含待解析字段的原始对象。 */
  record: Readonly<Record<string, unknown>>
  /** 本次读取或校验的成员名称。 */
  field: string
  /** 声明该成员必须匹配的值。 */
  expected: TExpected
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues: AgentWorkflowValidationIssueSink
}>

/** 检查对象中必需字段的记录、字段名和问题定位信息。 */
export type AgentWorkflowRequiredFieldCommand = Readonly<{
  /** 包含待解析字段的原始对象。 */
  record: Readonly<Record<string, unknown>>
  /** 本次读取或校验的成员名称。 */
  field: string
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues: AgentWorkflowValidationIssueSink
}>

/** 在嵌套校验中保留字段路径、节点身份与问题收集位置。 */
export type AgentWorkflowValidationPathContext = Readonly<{
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 在当前工作流图中定位有关节点。 */
  nodeId: string | undefined
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues: AgentWorkflowValidationIssueSink
}>

/** 根据节点类型和校验选项检查节点数据的输入。 */
export type AgentWorkflowNodeDataValidationCommand = Readonly<{
  /** 决定当前图元素遵循的数据合同。 */
  type: string
  /** 按节点类型解释的业务声明内容。 */
  data: Readonly<Record<string, unknown>>
  /** 记录校验路径、所属节点与问题收集位置。 */
  context: AgentWorkflowValidationPathContext
  /** 控制本次校验范围与严格程度的选项。 */
  options: ValidateAgentWorkflowDefinitionOptions
}>

/** 校验节点专用字段时使用的数据和定位上下文。 */
export type AgentWorkflowNodeFieldValidationCommand = Readonly<{
  /** 按节点类型解释的业务声明内容。 */
  data: Readonly<Record<string, unknown>>
  /** 记录校验路径、所属节点与问题收集位置。 */
  context: AgentWorkflowValidationPathContext
}>

/** 待校验的能力声明与对应问题路径。 */
export type AgentWorkflowCapabilitiesValidationCommand = Readonly<{
  /** 尚未通过结构校验的原始输入。 */
  value: unknown
  /** 记录校验路径、所属节点与问题收集位置。 */
  context: AgentWorkflowValidationPathContext
}>

/** 核对可选对象字段是否符合结构约定的输入。 */
export type AgentWorkflowOptionalObjectValidationCommand = Readonly<{
  /** 包含待解析字段的原始对象。 */
  record: Readonly<Record<string, unknown>>
  /** 本次读取或校验的成员名称。 */
  field: string
  /** 记录校验路径、所属节点与问题收集位置。 */
  context: AgentWorkflowValidationPathContext
}>

/** 检查数组字段并将错误定位到原节点和字段路径的参数。 */
export type AgentWorkflowArrayFieldValidationCommand = Readonly<{
  /** 包含待解析字段的原始对象。 */
  record: Readonly<Record<string, unknown>>
  /** 本次读取或校验的成员名称。 */
  field: string
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues: AgentWorkflowValidationIssueSink
  /** 在当前工作流图中定位有关节点。 */
  nodeId?: string
}>

/** 检查节点模型上下文及其访问路径的输入。 */
export type AgentWorkflowModelValidationCommand = Readonly<{
  /** 尚未通过结构校验的原始输入。 */
  value: unknown
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 在当前工作流图中定位有关节点。 */
  nodeId: string | undefined
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues: AgentWorkflowValidationIssueSink
}>

/** 使用已登记节点标识集合核对步骤线端点的参数。 */
export type AgentWorkflowLineEndpointValidationCommand = Readonly<{
  /** 尚未通过结构校验的原始输入。 */
  value: unknown
  /** 在输入或定义文档中定位待检查的成员。 */
  path: string
  /** 用于检查连线是否指向已有节点的标识集合。 */
  nodeIds: ReadonlySet<string>
  /** 收集本次校验发现的问题，保留对应位置。 */
  issues: AgentWorkflowValidationIssueSink
}>

/** 构造定义错误时使用的稳定错误码和可读说明。 */
export type AgentWorkflowErrorIssueDetail = Readonly<{
  /** 供调用方识别具体问题的分类码。 */
  code: string
  /** 说明校验失败原因或待处理事项。 */
  message: string
}>

/** 控制工作流定义是否执行严格校验的选项。 */
export type ValidateAgentWorkflowDefinitionOptions = Readonly<{
  /** 是否启用严格的发布定义校验。 */
  strict?: boolean
}>