/**
 * @module @spark-appworks/spark-ai:agent/workflow/agent-workflow-validation-runtime-binding
 * 职责：校验注册、模型清单引用、执行引用和调用前规则。
 * 边界：检查引用格式和禁用字段，实际解析与执行仍由宿主提供。
 * AI用途：定位运行绑定缺项及误写入定义的宿主专属配置。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import {
  errorIssue,
  expectArray,
  expectNonBlankString,
  expectObject,
  expectOptionalArray,
  expectString,
  validateOptionalStringArray,
  validateOptionalText,
} from './agent-workflow-validation-helpers'
import type { AgentWorkflowValidationPathContext } from './agent-workflow-validation-types'

export function validateRuntimeBinding(
  runtimeBinding: Readonly<Record<string, unknown>>,
  context: AgentWorkflowValidationPathContext,
): void {
  const { path, nodeId, issues } = context
  const registration = expectObject({
    record: runtimeBinding,
    field: 'registration',
    path: `${path}.registration`,
    issues,
  })
  if (registration !== undefined) {
    expectNonBlankString({ record: registration, field: 'alias', path: `${path}.registration.alias`, issues })
    expectNonBlankString({ record: registration, field: 'moduleId', path: `${path}.registration.moduleId`, issues })
    expectNonBlankString({ record: registration, field: 'businessId', path: `${path}.registration.businessId`, issues })
  }

  const inputContract = expectObject({
    record: runtimeBinding,
    field: 'inputContract',
    path: `${path}.inputContract`,
    issues,
  })
  if (inputContract !== undefined) {
    expectNonBlankString({
      record: inputContract,
      field: 'identityField',
      path: `${path}.inputContract.identityField`,
      issues,
    })
    expectNonBlankString({
      record: inputContract,
      field: 'messageField',
      path: `${path}.inputContract.messageField`,
      issues,
    })
    expectObject({
      record: inputContract,
      field: 'paramsSchema',
      path: `${path}.inputContract.paramsSchema`,
      issues,
    })
    validateOptionalStringArray({
      value: inputContract['readonlySteps'],
      context: { path: `${path}.inputContract.readonlySteps`, nodeId, issues },
    })
  }

  const systemPrompt = expectObject({
    record: runtimeBinding,
    field: 'systemPrompt',
    path: `${path}.systemPrompt`,
    issues,
  })
  if (systemPrompt !== undefined) {
    expectNonBlankString({ record: systemPrompt, field: 'template', path: `${path}.systemPrompt.template`, issues })
    validateOptionalConditionalHints(systemPrompt['conditionalHints'], {
      path: `${path}.systemPrompt.conditionalHints`,
      nodeId,
      issues,
    })
  }

  const modelProjectionRef = expectObject({
    record: runtimeBinding,
    field: 'modelProjectionRef',
    path: `${path}.modelProjectionRef`,
    issues,
  })
  if (modelProjectionRef !== undefined) {
    expectString({
      record: modelProjectionRef,
      field: 'kind',
      expected: 'dts-class-model',
      path: `${path}.modelProjectionRef.kind`,
      issues,
    })
    expectNonBlankString({
      record: modelProjectionRef,
      field: 'rootClassName',
      path: `${path}.modelProjectionRef.rootClassName`,
      issues,
    })
    expectNonBlankString({
      record: modelProjectionRef,
      field: 'manifestUrlRef',
      path: `${path}.modelProjectionRef.manifestUrlRef`,
      issues,
    })
  }

  const resolveInstance = expectObject({
    record: runtimeBinding,
    field: 'resolveInstance',
    path: `${path}.resolveInstance`,
    issues,
  })
  if (resolveInstance !== undefined) {
    expectNonBlankString({
      record: resolveInstance,
      field: 'editorSource',
      path: `${path}.resolveInstance.editorSource`,
      issues,
    })
    expectNonBlankString({
      record: resolveInstance,
      field: 'identityField',
      path: `${path}.resolveInstance.identityField`,
      issues,
    })
  }

  const executableRef = expectObject({
    record: runtimeBinding,
    field: 'executableRef',
    path: `${path}.executableRef`,
    issues,
  })
  if (executableRef !== undefined) {
    expectString({
      record: executableRef,
      field: 'kind',
      expected: 'js-module',
      path: `${path}.executableRef.kind`,
      issues,
    })
    expectNonBlankString({
      record: executableRef,
      field: 'moduleSpecifier',
      path: `${path}.executableRef.moduleSpecifier`,
      issues,
    })
    expectNonBlankString({
      record: executableRef,
      field: 'exportName',
      path: `${path}.executableRef.exportName`,
      issues,
    })
  }

  validateForbiddenRuntimeBindingFields(runtimeBinding, context)

  validateOptionalToolLoopNudge(runtimeBinding['toolLoopNudge'], {
    path: `${path}.toolLoopNudge`,
    nodeId,
    issues,
  })
  validateOptionalBeforeFunctionCall(runtimeBinding['beforeFunctionCall'], {
    path: `${path}.beforeFunctionCall`,
    nodeId,
    issues,
  })
  validateOptionalStringArray({
    value: runtimeBinding['executionToolNames'],
    context: { path: `${path}.executionToolNames`, nodeId, issues },
  })
  validateOptionalStringArray({
    value: runtimeBinding['planWithoutToolMarkers'],
    context: { path: `${path}.planWithoutToolMarkers`, nodeId, issues },
  })
  validateOptionalText({
    record: runtimeBinding,
    field: 'agentCompleteMethodName',
    path: `${path}.agentCompleteMethodName`,
    nodeId,
    issues,
  })
}

function validateForbiddenRuntimeBindingFields(
  runtimeBinding: Readonly<Record<string, unknown>>,
  context: AgentWorkflowValidationPathContext,
): void {
  const { path, nodeId, issues } = context
  for (const field of ['knowledge', 'moduleClassRef'] as const) {
    if (Object.prototype.hasOwnProperty.call(runtimeBinding, field)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_LEGACY_RUNTIME_FIELD',
          message: `${path}.${field} is not allowed in workflow runtimeBinding.`,
        },
        `${path}.${field}`,
        nodeId,
      ))
    }
  }
}

function validateOptionalConditionalHints(
  value: unknown,
  context: AgentWorkflowValidationPathContext,
): void {
  const hints = expectOptionalArray(value, context)
  if (hints === undefined) return
  const { path, nodeId, issues } = context
  hints.forEach((hint, index) => {
    const hintPath = `${path}[${index}]`
    if (!isRecord(hint)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_RUNTIME_HINT_INVALID',
          message: `${hintPath} must be an object.`,
        },
        hintPath,
        nodeId,
      ))
      return
    }
    expectObject({ record: hint, field: 'when', path: `${hintPath}.when`, issues })
    expectNonBlankString({ record: hint, field: 'template', path: `${hintPath}.template`, issues })
  })
}

function validateOptionalToolLoopNudge(
  value: unknown,
  context: AgentWorkflowValidationPathContext,
): void {
  if (value === undefined) return
  const { path, nodeId, issues } = context
  if (!isRecord(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_RUNTIME_NUDGE_INVALID', message: `${path} must be an object when provided.` },
      path,
      nodeId,
    ))
    return
  }
  const templates = expectObject({ record: value, field: 'templates', path: `${path}.templates`, issues })
  if (templates !== undefined) {
    for (const [key, template] of Object.entries(templates)) {
      if (typeof template !== 'string' || template.trim().length === 0) {
        issues.push(errorIssue(
          {
            code: 'AGENT_WORKFLOW_RUNTIME_NUDGE_TEMPLATE_INVALID',
            message: `${path}.templates.${key} must be a non-empty string.`,
          },
          `${path}.templates.${key}`,
          nodeId,
        ))
      }
    }
  }
  validateOptionalStringArray({
    value: value['contextFields'],
    context: { path: `${path}.contextFields`, nodeId, issues },
  })
}

function validateOptionalBeforeFunctionCall(
  value: unknown,
  context: AgentWorkflowValidationPathContext,
): void {
  if (value === undefined) return
  const { path, nodeId, issues } = context
  if (!isRecord(value)) {
    issues.push(errorIssue(
      { code: 'AGENT_WORKFLOW_RUNTIME_GATE_INVALID', message: `${path} must be an object when provided.` },
      path,
      nodeId,
    ))
    return
  }
  const rules = expectArray({
    record: value,
    field: 'gateRules',
    path: `${path}.gateRules`,
    issues,
    ...(nodeId === undefined ? {} : { nodeId }),
  })
  if (rules === undefined) return
  rules.forEach((rule, index) => {
    const rulePath = `${path}.gateRules[${index}]`
    if (!isRecord(rule)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_RUNTIME_GATE_RULE_INVALID',
          message: `${rulePath} must be an object.`,
        },
        rulePath,
        nodeId,
      ))
      return
    }
    expectNonBlankString({ record: rule, field: 'kind', path: `${rulePath}.kind`, issues })
  })
}
