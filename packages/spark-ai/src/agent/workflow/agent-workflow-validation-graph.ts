/**
 * @module @spark-appworks/spark-ai:agent/workflow/agent-workflow-validation-graph
 * 职责：检查节点集合、步骤线端点和分支配置。
 * 边界：结构检查不执行流程，也不产生业务节点的正式结果。
 * AI用途：沿节点标识排查重复声明和悬空连线。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import type { AgentWorkflowDefinitionValidationIssue } from './agent-workflow-definition'
import {
  canReachOutput,
  errorIssue,
  expectNonBlankString,
  expectObject,
  isAllowedNodeType,
  validateOptionalIssueArray,
  validateOptionalText,
} from './agent-workflow-validation-helpers'
import { validateNodeData } from './agent-workflow-validation-node-data'
import type {
  AgentWorkflowLineEndpointValidationCommand,
  ValidateAgentWorkflowDefinitionOptions,
} from './agent-workflow-validation-types'

export function validateGraph(
  graph: Readonly<Record<string, unknown>>,
  issues: AgentWorkflowDefinitionValidationIssue[],
  options: ValidateAgentWorkflowDefinitionOptions,
): void {
  const nodesValue = graph['nodes']
  const linesValue = graph['lines']
  if (!Array.isArray(nodesValue)) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_NODES_NOT_ARRAY',
        message: 'definition.workflow.graph.nodes must be an array.',
      },
      'definition.workflow.graph.nodes',
    ))
    return
  }
  if (!Array.isArray(linesValue)) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_LINES_NOT_ARRAY',
        message: 'definition.workflow.graph.lines must be an array.',
      },
      'definition.workflow.graph.lines',
    ))
    return
  }

  const nodeIds = new Set<string>()
  const startIds: string[] = []
  const outputIds = new Set<string>()
  nodesValue.forEach((node, index) => {
    const path = `definition.workflow.graph.nodes[${index}]`
    if (!isRecord(node)) {
      issues.push(errorIssue({ code: 'AGENT_WORKFLOW_NODE_NOT_OBJECT', message: `${path} must be an object.` }, path))
      return
    }
    const nodeId = expectNonBlankString({ record: node, field: 'id', path: `${path}.id`, issues })
    const type = expectNonBlankString({ record: node, field: 'type', path: `${path}.type`, issues })
    if (nodeId !== undefined) {
      if (nodeIds.has(nodeId)) {
        issues.push(errorIssue(
          { code: 'AGENT_WORKFLOW_DUPLICATE_NODE_ID', message: `Duplicate node id "${nodeId}".` },
          `${path}.id`,
          nodeId,
        ))
      }
      nodeIds.add(nodeId)
    }
    if (type !== undefined && !isAllowedNodeType(type)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_UNKNOWN_NODE_TYPE',
          message: `Node type "${type}" is not supported by workflow definition.`,
        },
        `${path}.type`,
        nodeId,
      ))
      return
    }
    const data = expectObject({ record: node, field: 'data', path: `${path}.data`, issues })
    if (type === 'start' && nodeId !== undefined) startIds.push(nodeId)
    if (type === 'output' && nodeId !== undefined) outputIds.add(nodeId)
    if (data === undefined || type === undefined) return
    validateNodeData({
      type,
      data,
      context: { path: `${path}.data`, nodeId, issues },
      options,
    })
  })

  if (startIds.length === 0) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_START_NODE_MISSING',
        message: 'Workflow graph must contain at least one start node.',
      },
      'definition.workflow.graph.nodes',
    ))
  }
  if (outputIds.size === 0) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_OUTPUT_NODE_MISSING',
        message: 'Workflow graph must contain at least one output node.',
      },
      'definition.workflow.graph.nodes',
    ))
  }

  const adjacency = new Map<string, string[]>()
  linesValue.forEach((line, index) => {
    const path = `definition.workflow.graph.lines[${index}]`
    if (!isRecord(line)) {
      issues.push(errorIssue({ code: 'AGENT_WORKFLOW_LINE_NOT_OBJECT', message: `${path} must be an object.` }, path))
      return
    }
    expectNonBlankString({ record: line, field: 'id', path: `${path}.id`, issues })
    const from = validateLineEndpoint({ value: line['from'], path: `${path}.from`, nodeIds, issues })
    const to = validateLineEndpoint({ value: line['to'], path: `${path}.to`, nodeIds, issues })
    validateOptionalText({ record: line, field: 'type', path: `${path}.type`, nodeId: undefined, issues })
    validateLineData(line['data'], `${path}.data`, issues)
    if (from === undefined || to === undefined) return
    const targets = adjacency.get(from.nodeId) ?? []
    targets.push(to.nodeId)
    adjacency.set(from.nodeId, targets)
  })

  if (startIds.length > 0 && outputIds.size > 0 && !canReachOutput(startIds, outputIds, adjacency)) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_OUTPUT_NOT_REACHABLE',
        message: 'Workflow graph must contain a path from start to output.',
      },
      'definition.workflow.graph.lines',
    ))
  }
}

function validateLineEndpoint(
  command: AgentWorkflowLineEndpointValidationCommand,
): Readonly<{ nodeId: string }> | undefined {
  const { value, path, nodeIds, issues } = command
  if (!isRecord(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_LINE_ENDPOINT_INVALID', message: `${path} must be an object.` },
      path,
    ))
    return undefined
  }
  const nodeId = expectNonBlankString({ record: value, field: 'nodeId', path: `${path}.nodeId`, issues })
  expectNonBlankString({ record: value, field: 'modelId', path: `${path}.modelId`, issues })
  expectNonBlankString({ record: value, field: 'memberName', path: `${path}.memberName`, issues })
  const dock = value['dock']
  if (dock !== undefined && (typeof dock !== 'number' || !Number.isInteger(dock) || dock < 0)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_LINE_DOCK_INVALID', message: `${path}.dock must be a non-negative integer when provided.` },
      `${path}.dock`,
    ))
  }
  if (nodeId === undefined) return undefined
  if (!nodeIds.has(nodeId)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_LINE_NODE_MISSING', message: `Line endpoint node "${nodeId}" does not exist.` },
      `${path}.nodeId`,
    ))
    return undefined
  }
  return { nodeId }
}

function validateLineData(
  value: unknown,
  path: string,
  issues: AgentWorkflowDefinitionValidationIssue[],
): void {
  if (value === undefined) return
  if (!isRecord(value)) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_LINE_DATA_INVALID',
        message: `${path} must be an object when provided.`,
      },
      path,
    ))
    return
  }
  const branch = value['branch']
  if (branch !== undefined) {
    if (!isRecord(branch)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_LINE_BRANCH_INVALID',
          message: `${path}.branch must be an object when provided.`,
        },
        `${path}.branch`,
      ))
    } else {
      validateOptionalText({ record: branch, field: 'condition', path: `${path}.branch.condition`, nodeId: undefined, issues })
      validateOptionalText({ record: branch, field: 'label', path: `${path}.branch.label`, nodeId: undefined, issues })
      const priority = branch['priority']
      if (priority !== undefined && typeof priority !== 'number') {
        issues.push(errorIssue(
          {
            code: 'AGENT_WORKFLOW_LINE_BRANCH_PRIORITY_INVALID',
            message: `${path}.branch.priority must be a number when provided.`,
          },
          `${path}.branch.priority`,
        ))
      }
      const defaultValue = branch['default']
      if (defaultValue !== undefined && typeof defaultValue !== 'boolean') {
        issues.push(errorIssue(
          {
            code: 'AGENT_WORKFLOW_LINE_BRANCH_DEFAULT_INVALID',
            message: `${path}.branch.default must be a boolean when provided.`,
          },
          `${path}.branch.default`,
        ))
      }
    }
  }
  const validation = value['validation']
  if (validation !== undefined) {
    if (!isRecord(validation)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_LINE_VALIDATION_INVALID',
          message: `${path}.validation must be an object when provided.`,
        },
        `${path}.validation`,
      ))
    } else {
      validateOptionalText({ record: validation, field: 'status', path: `${path}.validation.status`, nodeId: undefined, issues })
      validateOptionalIssueArray({ value: validation['issues'], context: { path: `${path}.validation.issues`, nodeId: undefined, issues } })
    }
  }
}
