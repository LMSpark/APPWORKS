import type { AgentWorkflowDefinitionValidationIssue } from './agent-workflow-definition'

export type AgentWorkflowValidationIssueSink = AgentWorkflowDefinitionValidationIssue[]

export type AgentWorkflowExpectedFieldCommand<TExpected extends string | number> = Readonly<{
  record: Readonly<Record<string, unknown>>
  field: string
  expected: TExpected
  path: string
  issues: AgentWorkflowValidationIssueSink
}>

export type AgentWorkflowRequiredFieldCommand = Readonly<{
  record: Readonly<Record<string, unknown>>
  field: string
  path: string
  issues: AgentWorkflowValidationIssueSink
}>

export type AgentWorkflowValidationPathContext = Readonly<{
  path: string
  nodeId: string | undefined
  issues: AgentWorkflowValidationIssueSink
}>

export type AgentWorkflowNodeDataValidationCommand = Readonly<{
  type: string
  data: Readonly<Record<string, unknown>>
  context: AgentWorkflowValidationPathContext
  options: ValidateAgentWorkflowDefinitionOptions
}>

export type AgentWorkflowNodeFieldValidationCommand = Readonly<{
  data: Readonly<Record<string, unknown>>
  context: AgentWorkflowValidationPathContext
}>

export type AgentWorkflowCapabilitiesValidationCommand = Readonly<{
  value: unknown
  context: AgentWorkflowValidationPathContext
}>

export type AgentWorkflowOptionalObjectValidationCommand = Readonly<{
  record: Readonly<Record<string, unknown>>
  field: string
  context: AgentWorkflowValidationPathContext
}>

export type AgentWorkflowArrayFieldValidationCommand = Readonly<{
  record: Readonly<Record<string, unknown>>
  field: string
  path: string
  issues: AgentWorkflowValidationIssueSink
  nodeId?: string
}>

export type AgentWorkflowModelValidationCommand = Readonly<{
  value: unknown
  path: string
  nodeId: string | undefined
  issues: AgentWorkflowValidationIssueSink
}>

export type AgentWorkflowLineEndpointValidationCommand = Readonly<{
  value: unknown
  path: string
  nodeIds: ReadonlySet<string>
  issues: AgentWorkflowValidationIssueSink
}>

export type AgentWorkflowErrorIssueDetail = Readonly<{
  code: string
  message: string
}>

export type ValidateAgentWorkflowDefinitionOptions = Readonly<{
  strict?: boolean
}>