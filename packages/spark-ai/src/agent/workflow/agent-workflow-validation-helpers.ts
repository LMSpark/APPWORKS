import { AGENT_WORKFLOW_GRAPH_NODE_TYPES } from './agent-workflow-definition'
import type { AgentWorkflowDefinitionValidationIssue } from './agent-workflow-definition'
import type {
  AgentWorkflowArrayFieldValidationCommand,
  AgentWorkflowCapabilitiesValidationCommand,
  AgentWorkflowErrorIssueDetail,
  AgentWorkflowExpectedFieldCommand,
  AgentWorkflowOptionalObjectValidationCommand,
  AgentWorkflowRequiredFieldCommand,
  AgentWorkflowValidationPathContext,
} from './agent-workflow-validation-types'

export function isJsonRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isAllowedNodeType(value: string): boolean {
  return AGENT_WORKFLOW_GRAPH_NODE_TYPES.some(type => type === value)
}

export function errorIssue(
  detail: AgentWorkflowErrorIssueDetail,
  path: string,
  nodeId?: string,
): AgentWorkflowDefinitionValidationIssue {
  return {
    severity: 'error',
    code: detail.code,
    message: detail.message,
    ...(nodeId === undefined ? {} : { nodeId }),
    path,
  }
}

export function expectObject(command: AgentWorkflowRequiredFieldCommand): Readonly<Record<string, unknown>> | undefined {
  const { record, field, path, issues } = command
  const value = record[field]
  if (!isJsonRecord(value)) {
    issues.push(errorIssue({ code: 'AGENT_WORKFLOW_REQUIRED_OBJECT_MISSING', message: `${path} must be an object.` }, path))
    return undefined
  }
  return value
}

export function expectString(command: AgentWorkflowExpectedFieldCommand<string>): void {
  const { record, field, expected, path, issues } = command
  const value = record[field]
  if (value !== expected) {
    issues.push(errorIssue({ code: 'AGENT_WORKFLOW_FIELD_MISMATCH', message: `${path} must be "${expected}".` }, path))
  }
}

export function expectNumber(command: AgentWorkflowExpectedFieldCommand<number>): void {
  const { record, field, expected, path, issues } = command
  const value = record[field]
  if (value !== expected) {
    issues.push(errorIssue({ code: 'AGENT_WORKFLOW_FIELD_MISMATCH', message: `${path} must be ${expected}.` }, path))
  }
}

export function expectNonBlankString(command: AgentWorkflowRequiredFieldCommand): string | undefined {
  const { record, field, path, issues } = command
  const value = record[field]
  if (typeof value !== 'string' || value.trim().length === 0) {
    issues.push(errorIssue({ code: 'AGENT_WORKFLOW_REQUIRED_TEXT_MISSING', message: `${path} must be a non-empty string.` }, path))
    return undefined
  }
  return value
}

export function expectArray(command: AgentWorkflowArrayFieldValidationCommand): readonly unknown[] | undefined {
  const { record, field, path, issues, nodeId } = command
  const value = record[field]
  if (!Array.isArray(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_REQUIRED_ARRAY_MISSING', message: `${path} must be an array.` },
      path,
      nodeId,
    ))
    return undefined
  }
  return copyUnknownArray(value)
}

export function expectOptionalArray(
  value: unknown,
  context: AgentWorkflowValidationPathContext,
): readonly unknown[] | undefined {
  const { path, nodeId, issues } = context
  if (value === undefined) return undefined
  if (!Array.isArray(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_OPTIONAL_ARRAY_INVALID', message: `${path} must be an array when provided.` },
      path,
      nodeId,
    ))
    return undefined
  }
  return copyUnknownArray(value)
}

function copyUnknownArray(value: readonly unknown[]): readonly unknown[] {
  const items: unknown[] = []
  for (const item of value) items.push(item)
  return items
}

export function canReachOutput(
  startIds: readonly string[],
  outputIds: ReadonlySet<string>,
  adjacency: ReadonlyMap<string, readonly string[]>,
): boolean {
  const visited = new Set<string>()
  const queue = [...startIds]
  while (queue.length > 0) {
    const nodeId = queue.shift()
    if (nodeId === undefined || visited.has(nodeId)) continue
    if (outputIds.has(nodeId)) return true
    visited.add(nodeId)
    for (const next of adjacency.get(nodeId) ?? []) {
      if (!visited.has(next)) queue.push(next)
    }
  }
  return false
}

export function validateOptionalObject(command: AgentWorkflowOptionalObjectValidationCommand): void {
  const { record, field, context } = command
  const { path, nodeId, issues } = context
  const value = record[field]
  if (value === undefined) return
  if (!isJsonRecord(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_OPTIONAL_OBJECT_INVALID', message: `${path} must be an object when provided.` },
      path,
      nodeId,
    ))
  }
}

export function validateOptionalText(
  command: AgentWorkflowRequiredFieldCommand & Readonly<{ nodeId: string | undefined }>,
): void {
  const { record, field, path, issues, nodeId } = command
  const value = record[field]
  if (value === undefined) return
  if (typeof value !== 'string' || value.trim().length === 0) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_OPTIONAL_TEXT_INVALID', message: `${path} must be a non-empty string when provided.` },
      path,
      nodeId,
    ))
  }
}

export function validateOptionalIssueArray(command: AgentWorkflowCapabilitiesValidationCommand): void {
  const { value, context } = command
  const { path, nodeId, issues } = context
  if (value === undefined) return
  if (!Array.isArray(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_ISSUES_NOT_ARRAY', message: `${path} must be an array when provided.` },
      path,
      nodeId,
    ))
    return
  }
  value.forEach((item, index) => {
    if (!isJsonRecord(item)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_ISSUE_INVALID',
          message: `${path}[${index}] must be an object.`,
        },
        `${path}[${index}]`,
        nodeId,
      ))
    }
  })
}

export function validateOptionalStringArray(command: AgentWorkflowCapabilitiesValidationCommand): void {
  const { value, context } = command
  const { path, nodeId, issues } = context
  if (value === undefined) return
  if (!Array.isArray(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_CONSTRAINTS_NOT_ARRAY', message: `${path} must be an array when provided.` },
      path,
      nodeId,
    ))
    return
  }
  value.forEach((item, index) => {
    if (typeof item !== 'string' || item.trim().length === 0) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_CONSTRAINT_INVALID',
          message: `${path}[${index}] must be a non-empty string.`,
        },
        `${path}[${index}]`,
        nodeId,
      ))
    }
  })
}