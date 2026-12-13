/**
 * @module @spark-appworks/spark-ai:agent/workflow/agent-workflow-validation-node-data
 * 职责：按节点类型核对输入、输出、模型和任务配置。
 * 边界：通过设计期校验不代表模型实例可用或任务已执行。
 * AI用途：排查入口、业务和输出节点各自缺少的配置。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import {
  errorIssue,
  expectArray,
  expectNonBlankString,
  expectObject,
  expectOptionalArray,
  validateOptionalIssueArray,
  validateOptionalObject,
  validateOptionalText,
} from './agent-workflow-validation-helpers'
import { validateOptionalCapabilities } from './agent-workflow-validation-capabilities'
import type {
  AgentWorkflowModelValidationCommand,
  AgentWorkflowNodeDataValidationCommand,
  AgentWorkflowNodeFieldValidationCommand,
  AgentWorkflowValidationPathContext,
} from './agent-workflow-validation-types'

export function validateNodeData(command: AgentWorkflowNodeDataValidationCommand): void {
  const { type, data, context } = command
  const { path, nodeId, issues } = context
  const dataType = data['type']
  if (dataType !== undefined && dataType !== type) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_NODE_DATA_TYPE_MISMATCH',
        message: `${path}.type must equal node type "${type}" when provided.`,
      },
      `${path}.type`,
      nodeId,
    ))
  }
  validateForbiddenNodeDataFields({ data, context })
  if (Object.prototype.hasOwnProperty.call(data, 'tool_name') || data['toolName'] === 'single_model_edit') {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_LEGACY_TOOL_NODE',
        message: 'single_model_edit and tool_name are not allowed in workflow definition.',
      },
      path,
      nodeId,
    ))
  }
  if (type === 'start') {
    validateStartNodeData({ data, context })
  }
  if (type === 'node') {
    validateBusinessNodeData({ data, context })
  }
  if (type === 'output') {
    validateOutputNodeData({ data, context })
  }
}

function validateStartNodeData(command: AgentWorkflowNodeFieldValidationCommand): void {
  const { data, context } = command
  const { path, nodeId, issues } = context
  validateOptionalObject({ record: data, field: 'inputs', context: { path: `${path}.inputs`, nodeId, issues } })
  validateOptionalObject({ record: data, field: 'projection', context: { path: `${path}.projection`, nodeId, issues } })
  validateOptionalObject({ record: data, field: 'validation', context: { path: `${path}.validation`, nodeId, issues } })
  validateOptionalObject({ record: data, field: 'state', context: { path: `${path}.state`, nodeId, issues } })
  validateOptionalCapabilities({ value: data['capabilities'], context: { path: `${path}.capabilities`, nodeId, issues } })
}

function validateBusinessNodeData(command: AgentWorkflowNodeFieldValidationCommand): void {
  const { data, context } = command
  const { path, nodeId, issues } = context
  const models = expectArray({
    record: data,
    field: 'models',
    path: `${path}.models`,
    issues,
    ...(nodeId === undefined ? {} : { nodeId }),
  })
  expectObject({ record: data, field: 'inputs', path: `${path}.inputs`, issues })
  expectObject({ record: data, field: 'outputs', path: `${path}.outputs`, issues })
  const llm = expectObject({ record: data, field: 'llm', path: `${path}.llm`, issues })
  const validation = data['validation']
  validateOptionalCapabilities({ value: data['capabilities'], context: { path: `${path}.capabilities`, nodeId, issues } })
  validateOptionalObject({ record: data, field: 'state', context: { path: `${path}.state`, nodeId, issues } })
  validateOptionalObject({ record: data, field: 'result', context: { path: `${path}.result`, nodeId, issues } })

  models?.forEach((model, index) => validateBusinessNodeModel({
    value: model,
    path: `${path}.models[${index}]`,
    nodeId,
    issues,
  }))

  if (llm !== undefined) {
    expectObject({ record: llm, field: 'task', path: `${path}.llm.task`, issues })
    expectObject({ record: llm, field: 'knowledge', path: `${path}.llm.knowledge`, issues })
    expectObject({ record: llm, field: 'functionCalling', path: `${path}.llm.functionCalling`, issues })
    expectObject({ record: llm, field: 'output', path: `${path}.llm.output`, issues })
  }

  if (validation !== undefined) {
    if (!isRecord(validation)) {
      issues.push(errorIssue(
        { code: 'AGENT_WORKFLOW_NODE_VALIDATION_INVALID', message: `${path}.validation must be an object when provided.` },
        `${path}.validation`,
        nodeId,
      ))
      return
    }
    const action = validation['action']
    validateOptionalText({ record: validation, field: 'status', path: `${path}.validation.status`, nodeId, issues })
    validateOptionalIssueArray({ value: validation['issues'], context: { path: `${path}.validation.issues`, nodeId, issues } })
    if (action !== undefined) {
      if (!isRecord(action)) {
        issues.push(errorIssue(
          {
            code: 'AGENT_WORKFLOW_NODE_VALIDATION_ACTION_INVALID',
            message: `${path}.validation.action must be an object when provided.`,
          },
          `${path}.validation.action`,
          nodeId,
        ))
        return
      }
      expectNonBlankString({
        record: action,
        field: 'className',
        path: `${path}.validation.action.className`,
        issues,
      })
      expectNonBlankString({
        record: action,
        field: 'actionName',
        path: `${path}.validation.action.actionName`,
        issues,
      })
      expectObject({
        record: action,
        field: 'inputProjection',
        path: `${path}.validation.action.inputProjection`,
        issues,
      })
      expectObject({
        record: action,
        field: 'expectedResult',
        path: `${path}.validation.action.expectedResult`,
        issues,
      })
    }
  }
}

function validateBusinessNodeModel(command: AgentWorkflowModelValidationCommand): void {
  const { value, path, nodeId, issues } = command
  if (!isRecord(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_MODEL_INVALID', message: `${path} must be an object.` },
      path,
      nodeId,
    ))
    return
  }
  expectNonBlankString({ record: value, field: 'id', path: `${path}.id`, issues })
  expectNonBlankString({ record: value, field: 'rootClassName', path: `${path}.rootClassName`, issues })
  expectNonBlankString({ record: value, field: 'className', path: `${path}.className`, issues })
  validateOptionalText({ record: value, field: 'sourceRef', path: `${path}.sourceRef`, nodeId, issues })
  validateOptionalText({ record: value, field: 'role', path: `${path}.role`, nodeId, issues })
  validateOptionalModelVia(value['via'], { path: `${path}.via`, nodeId, issues })
  validateOptionalModelCompletion(value['completion'], { path: `${path}.completion`, nodeId, issues })
}

function validateOptionalModelVia(
  value: unknown,
  context: AgentWorkflowValidationPathContext,
): void {
  if (value === undefined) return
  const items = expectOptionalArray(value, context)
  if (items === undefined) return
  const { path, nodeId, issues } = context
  items.forEach((item, index) => {
    const itemPath = `${path}[${index}]`
    if (!isRecord(item)) {
      issues.push(errorIssue(
        { code: 'AGENT_WORKFLOW_MODEL_VIA_INVALID', message: `${itemPath} must be an object.` },
        itemPath,
        nodeId,
      ))
      return
    }
    expectNonBlankString({ record: item, field: 'memberName', path: `${itemPath}.memberName`, issues })
    validateOptionalText({ record: item, field: 'sourceRef', path: `${itemPath}.sourceRef`, nodeId, issues })
    const kind = item['kind']
    if (kind !== undefined && kind !== 'attribute' && kind !== 'method') {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_MODEL_VIA_KIND_INVALID',
          message: `${itemPath}.kind must be "attribute" or "method" when provided.`,
        },
        `${itemPath}.kind`,
        nodeId,
      ))
    }
  })
}

function validateOptionalModelCompletion(
  value: unknown,
  context: AgentWorkflowValidationPathContext,
): void {
  if (value === undefined) return
  const { path, nodeId, issues } = context
  if (!isRecord(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_MODEL_COMPLETION_INVALID', message: `${path} must be an object when provided.` },
      path,
      nodeId,
    ))
    return
  }
  expectNonBlankString({ record: value, field: 'memberName', path: `${path}.memberName`, issues })
  const returnContract = value['returnContract']
  if (returnContract !== undefined && returnContract !== 'boolean-or-reason') {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_MODEL_COMPLETION_RETURN_CONTRACT_INVALID',
        message: `${path}.returnContract must be "boolean-or-reason" when provided.`,
      },
      `${path}.returnContract`,
      nodeId,
    ))
  }
}

function validateOutputNodeData(command: AgentWorkflowNodeFieldValidationCommand): void {
  const { data, context } = command
  const { path, nodeId, issues } = context
  expectObject({ record: data, field: 'outputs', path: `${path}.outputs`, issues })
  validateOptionalObject({ record: data, field: 'upstreamValidation', context: { path: `${path}.upstreamValidation`, nodeId, issues } })
  validateOptionalObject({ record: data, field: 'validation', context: { path: `${path}.validation`, nodeId, issues } })
  validateOptionalObject({ record: data, field: 'state', context: { path: `${path}.state`, nodeId, issues } })
  validateOptionalObject({ record: data, field: 'result', context: { path: `${path}.result`, nodeId, issues } })
  validateOptionalCapabilities({ value: data['capabilities'], context: { path: `${path}.capabilities`, nodeId, issues } })
}

function validateForbiddenNodeDataFields(command: AgentWorkflowNodeFieldValidationCommand): void {
  const { data, context } = command
  const { path, nodeId, issues } = context
  for (const field of [
    'provider',
    'toolName',
    'workflowRef',
    'inputMapping',
    'outputMapping',
    'toolParameters',
    'model',
    'runtimeBinding',
  ] as const) {
    if (Object.prototype.hasOwnProperty.call(data, field)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_LEGACY_NODE_FIELD',
          message: `${path}.${field} is not allowed in workflow definition.`,
        },
        `${path}.${field}`,
        nodeId,
      ))
    }
  }
  const spark = data['x_spark']
  if (isRecord(spark) && Object.prototype.hasOwnProperty.call(spark, 'classModel')) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_LEGACY_CLASS_MODEL_META',
        message: `${path}.x_spark.classModel is not allowed in workflow definition.`,
      },
      `${path}.x_spark.classModel`,
      nodeId,
    ))
  }
}
