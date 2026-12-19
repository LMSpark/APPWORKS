/**
 * @module @spark-appworks/spark-ai:agent/workflow/agent-workflow-dry-run
 * 职责：作为运行时承载适配器消费 AgentWorkflowDefinition，按 workflowId 绑定 Host 并执行 dryRun 验收链。
 * 边界：definition 不保存注册信息；本模块只在运行时把 workflowId 解析到 Host 可执行对象。
 * AI用途：需要验证运行时是否能承载 workflow definition 时，用本模块确认链路。
 */

import type { JsonParams } from '@spark-appworks/spark-json-document'
import type {
  AiAgentHost,
  AiAgentHostDryRunResult,
} from '../business/host/ai-host'
import type { AiAgentRegistration } from '../business/registration-types'
import type { AgentWorkflowDefinition } from './agent-workflow-definition'
import { assertAgentWorkflowDefinition } from './agent-workflow-validation'

/** 本次工作流匹配到的别名、模块和根模型身份。 */
export type AgentWorkflowActivation = Readonly<{
  /** 定位已登记工作流的稳定标识。 */
  workflowId: string
  /** 宿主注册并解析运行能力时使用的别名。 */
  alias: string
  /** 标识宿主中登记的执行模块。 */
  moduleId: string
  /** 本次模型投影使用的根类名。 */
  rootClassName?: string
}>

/** 宿主为指定工作流提供的身份约束和注册对象创建函数。 */
export type AgentWorkflowRuntimeBinding<TInput extends JsonParams = JsonParams> = Readonly<{
  /** 宿主注册并解析运行能力时使用的别名。 */
  alias: string
  /** 标识宿主中登记的执行模块。 */
  moduleId: string
  /** 本次模型投影使用的根类名。 */
  rootClassName?: string
  /** 按登记的宿主能力创建运行实现。 */
  create: () => AiAgentRegistration<TInput>
}>

/** 按工作流标识索引的宿主注册工厂集合。 */
export type AgentWorkflowBindings<TInput extends JsonParams = JsonParams> = Readonly<{
  /** 按工作流登记的运行时绑定集合。 */
  workflows: Readonly<Record<string, AgentWorkflowRuntimeBinding<TInput>>>
}>

/** 用于核对发布定义与宿主可用绑定的成对输入。 */
export type ResolveAgentWorkflowActivationCommand<TInput extends JsonParams = JsonParams> = Readonly<{
  /** 本次解释或激活使用的工作流定义。 */
  definition: AgentWorkflowDefinition
  /** 解析节点运行能力时可用的宿主绑定。 */
  bindings: AgentWorkflowBindings<TInput>
}>

/** 将解析后的工作流注册进指定代理宿主所需的参数。 */
export type ActivateAgentWorkflowDefinitionCommand<TInput extends JsonParams = JsonParams> =
  ResolveAgentWorkflowActivationCommand<TInput> & Readonly<{
    /** 承载工作流登记与运行的宿主。 */
    host: AiAgentHost
  }>

/** 指定宿主、定义、绑定及本次试运行输入。 */
export type AgentWorkflowDryRunCommand<TInput extends JsonParams = JsonParams> =
  ActivateAgentWorkflowDefinitionCommand<TInput> & Readonly<{
    /** 本次试运行或提示插值的实际输入。 */
    input: TInput
  }>

/** 试运行使用的宿主、激活身份和试运行输出，不证明业务已交付。 */
export type AgentWorkflowDryRunResult = Readonly<{
  /** 承载工作流登记与运行的宿主。 */
  host: AiAgentHost
  /** 已解析的工作流激活目标。 */
  activation: AgentWorkflowActivation
  /** 宿主试运行所得的检查结果。 */
  dryRun: AiAgentHostDryRunResult
}>

export function resolveAgentWorkflowActivation<TInput extends JsonParams>(
  command: ResolveAgentWorkflowActivationCommand<TInput>,
): AgentWorkflowActivation {
  assertAgentWorkflowDefinition(command.definition)
  const binding = command.bindings.workflows[command.definition.workflowId]
  if (binding === undefined) {
    throw new Error(`Agent workflow runtime binding not found: ${command.definition.workflowId}`)
  }

  return {
    workflowId: command.definition.workflowId,
    alias: binding.alias,
    moduleId: binding.moduleId,
    ...(binding.rootClassName === undefined ? {} : { rootClassName: binding.rootClassName }),
  }
}

export function activateAgentWorkflowDefinition<TInput extends JsonParams>(
  command: ActivateAgentWorkflowDefinitionCommand<TInput>,
): AiAgentHost {
  const activation = resolveAgentWorkflowActivation(command)
  const binding = command.bindings.workflows[activation.workflowId]
  if (binding === undefined) {
    throw new Error(`Agent workflow runtime binding not found: ${activation.workflowId}`)
  }
  if (binding.moduleId !== activation.moduleId) {
    throw new Error(
      `Agent workflow binding moduleId mismatch: expected "${activation.moduleId}", got "${binding.moduleId}".`,
    )
  }

  return command.host.ensure(activation.alias, {
    moduleId: activation.moduleId,
    create: binding.create,
  })
}

export function dryRunAgentWorkflowDefinition<TInput extends JsonParams>(
  command: AgentWorkflowDryRunCommand<TInput>,
): AgentWorkflowDryRunResult {
  const activation = resolveAgentWorkflowActivation(command)
  const host = activateAgentWorkflowDefinition(command)
  return {
    host,
    activation,
    dryRun: host.dryRun(activation.alias, command.input),
  }
}
