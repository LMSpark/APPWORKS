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
  record: Readonly<Record<string, unknown>>
  field: string
  expected: TExpected
  path: string
  issues: AgentWorkflowValidationIssueSink
}>

/** 检查对象中必需字段的记录、字段名和问题定位信息。 */
export type AgentWorkflowRequiredFieldCommand = Readonly<{
  record: Readonly<Record<string, unknown>>
  field: string
  path: string
  issues: AgentWorkflowValidationIssueSink
}>

/** 在嵌套校验中保留字段路径、节点身份与问题收集位置。 */
export type AgentWorkflowValidationPathContext = Readonly<{
  path: string
  nodeId: string | undefined
  issues: AgentWorkflowValidationIssueSink
}>

/** 根据节点类型和校验选项检查节点数据的输入。 */
export type AgentWorkflowNodeDataValidationCommand = Readonly<{
  type: string
  data: Readonly<Record<string, unknown>>
  context: AgentWorkflowValidationPathContext
  options: ValidateAgentWorkflowDefinitionOptions
}>

/** 校验节点专用字段时使用的数据和定位上下文。 */
export type AgentWorkflowNodeFieldValidationCommand = Readonly<{
  data: Readonly<Record<string, unknown>>
  context: AgentWorkflowValidationPathContext
}>

/** 待校验的能力声明与对应问题路径。 */
export type AgentWorkflowCapabilitiesValidationCommand = Readonly<{
  value: unknown
  context: AgentWorkflowValidationPathContext
}>

/** 核对可选对象字段是否符合结构约定的输入。 */
export type AgentWorkflowOptionalObjectValidationCommand = Readonly<{
  record: Readonly<Record<string, unknown>>
  field: string
  context: AgentWorkflowValidationPathContext
}>

/** 检查数组字段并将错误定位到原节点和字段路径的参数。 */
export type AgentWorkflowArrayFieldValidationCommand = Readonly<{
  record: Readonly<Record<string, unknown>>
  field: string
  path: string
  issues: AgentWorkflowValidationIssueSink
  nodeId?: string
}>

/** 检查节点模型上下文及其访问路径的输入。 */
export type AgentWorkflowModelValidationCommand = Readonly<{
  value: unknown
  path: string
  nodeId: string | undefined
  issues: AgentWorkflowValidationIssueSink
}>

/** 使用已登记节点标识集合核对步骤线端点的参数。 */
export type AgentWorkflowLineEndpointValidationCommand = Readonly<{
  value: unknown
  path: string
  nodeIds: ReadonlySet<string>
  issues: AgentWorkflowValidationIssueSink
}>

/** 构造定义错误时使用的稳定错误码和可读说明。 */
export type AgentWorkflowErrorIssueDetail = Readonly<{
  code: string
  message: string
}>

/** 控制工作流定义是否执行严格校验的选项。 */
export type ValidateAgentWorkflowDefinitionOptions = Readonly<{
  strict?: boolean
}>