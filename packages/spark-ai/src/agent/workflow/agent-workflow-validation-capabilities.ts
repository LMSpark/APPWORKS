/**
 * @module @spark-appworks/spark-ai:agent/workflow/agent-workflow-validation-capabilities
 * 职责：校验工作流或节点所声明的能力条目。
 * 边界：仅检查能力说明的结构，实际执行依赖宿主登记。
 * AI用途：定位能力范围、输入输出和约束字段的配置问题。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import {
  errorIssue,
  expectNonBlankString,
  validateOptionalObject,
  validateOptionalStringArray,
} from './agent-workflow-validation-helpers'
import type { AgentWorkflowCapabilitiesValidationCommand } from './agent-workflow-validation-types'

export function validateOptionalCapabilities(command: AgentWorkflowCapabilitiesValidationCommand): void {
  const { value } = command
  if (value === undefined) return
  validateCapabilities(command)
}

export function validateCapabilities(command: AgentWorkflowCapabilitiesValidationCommand): void {
  const { value, context } = command
  const { path, nodeId, issues } = context
  if (!Array.isArray(value)) {
    issues.push(errorIssue(
      {
        code: 'AGENT_WORKFLOW_CAPABILITIES_NOT_ARRAY',
        message: `${path} must be an array.`,
      },
      path,
      nodeId,
    ))
    return
  }

  value.forEach((capability, index) => {
    const capabilityPath = `${path}[${index}]`
    if (!isRecord(capability)) {
      issues.push(errorIssue(
        {
          code: 'AGENT_WORKFLOW_CAPABILITY_NOT_OBJECT',
          message: `${capabilityPath} must be an object.`,
        },
        capabilityPath,
        nodeId,
      ))
      return
    }
    expectNonBlankString({ record: capability, field: 'id', path: `${capabilityPath}.id`, issues })
    expectNonBlankString({ record: capability, field: 'title', path: `${capabilityPath}.title`, issues })
    expectNonBlankString({ record: capability, field: 'scope', path: `${capabilityPath}.scope`, issues })
    expectNonBlankString({ record: capability, field: 'description', path: `${capabilityPath}.description`, issues })
    validateOptionalObject({ record: capability, field: 'inputs', context: { path: `${capabilityPath}.inputs`, nodeId, issues } })
    validateOptionalObject({ record: capability, field: 'outputs', context: { path: `${capabilityPath}.outputs`, nodeId, issues } })
    validateOptionalStringArray({ value: capability['constraints'], context: { path: `${capabilityPath}.constraints`, nodeId, issues } })
  })
}
