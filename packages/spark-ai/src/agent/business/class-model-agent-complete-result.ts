/**
 * @module @spark-appworks/spark-ai:agent/business/class-model-agent-complete-result
 * 职责：解析 agent_complete 参数、定位并调用领域完成方法，把领域返回值归一化为通过/拒绝的 AiAgentToolResult，并生成知识恢复提示。
 * 边界：只处理 agent_complete 一个工具的结果协议，不注册 Agent、不执行 model_script，也不决定业务是否真正完成。
 * AI用途：agent_complete 被拒绝或返回值无法识别时，用本模块确认 ok/completed/checks/requiredCapabilities 的归一化规则。
 */
import { coerceJsonValue, type JsonValue } from '@spark-appworks/spark-json-document'
import { isRecord } from '@spark-appworks/spark-utils'
import { CLASS_MODEL_TOOL_NAMES, type AiRuntimeApiMetadataJson } from '../../class-model'
import { AiAgentToolCheck, AiAgentToolResult } from '../tool-runtime'
import type { AiAgentRuntimeContext } from './scope-types'

/** 从完成工具参数解析出的成功标记及工作摘要。 */
type ParsedAgentCompleteArgs = Readonly<{
  /** 标记本次解析、检查或请求是否成功。 */
  ok: true
  summary: string
}> | Readonly<{
  /** 标记本次解析、检查或请求是否成功。 */
  ok: false
  result: AiAgentToolResult<JsonValue>
}>

/** 由业务实例提供的完成方法，返回值交给完成结果解析器。 */
type AgentCompleteMethod = (...args: readonly unknown[]) => unknown

/** 绑定原业务实例、完成方法、调用上下文与本次摘要的调用参数。 */
type CallAgentCompleteMethodCommand<T> = Readonly<{
  /** 实际接收完成方法调用的运行实例。 */
  instance: T
  /** 任务完成时调用的目标方法。 */
  method: AgentCompleteMethod
  /** 执行完成方法所需的智能体运行上下文。 */
  context: AiAgentRuntimeContext
  /** 按方法签名排列的调用参数。 */
  args: Readonly<Record<string, JsonValue>>
  /** 本次任务的完成摘要。 */
  summary: string
}>

/** 完成校验需要重新定位模型知识时使用的根类型和元数据。 */
export type AgentCompleteKnowledgeRecoveryContext = Readonly<{
  /** 恢复知识时定位根模型所属类别。 */
  rootKind: string
  /** 恢复任务知识所需的原始元数据。 */
  metadata?: AiRuntimeApiMetadataJson
}>

export function parseAgentCompleteArgs(
  args: Readonly<Record<string, JsonValue>>,
): ParsedAgentCompleteArgs {
  const extra = Object.keys(args).filter(key => key !== 'summary').sort()
  if (extra.length > 0) {
    return {
      ok: false,
      result: AiAgentToolResult.failCode(
        'INVALID_CLASS_MODEL_TOOL_ARGS',
        `工具 "${CLASS_MODEL_TOOL_NAMES.agentComplete}" 不接受参数: ${extra.join(', ')}。允许参数: summary。`,
        '按 agent_complete schema 重发：agent_complete({ summary: "..." })。',
      ),
    }
  }
  const summary = args['summary']
  if (typeof summary !== 'string' || summary.trim().length === 0) {
    return {
      ok: false,
      result: AiAgentToolResult.failCode(
        'INVALID_CLASS_MODEL_TOOL_ARGS',
        '参数 "summary" 缺失或非字符串。',
        '按 agent_complete schema 重发：agent_complete({ summary: "..." })。',
      ),
    }
  }
  return { ok: true, summary: summary.trim() }
}

export function findDefaultAgentCompleteMethodName(instance: unknown): string | undefined {
  for (const methodName of ['agentComplete', 'completeAgent', 'completeAiAgent']) {
    if (readAgentCompleteMethod(instance, methodName) !== undefined) return methodName
  }
  return undefined
}

export function readAgentCompleteMethod(instance: unknown, methodName: string): AgentCompleteMethod | undefined {
  if (!isMethodContainer(instance)) return undefined
  const method = instance[methodName]
  return isAgentCompleteMethod(method) ? method : undefined
}

export function callAgentCompleteMethod<T>(
  command: CallAgentCompleteMethodCommand<T>,
): unknown {
  if (command.method.length >= 2) {
    return Reflect.apply(command.method, command.instance, [command.context, command.args])
  }
  return Reflect.apply(command.method, command.instance, [{
    summary: command.summary,
    moduleId: command.context.moduleId,
    moduleInstanceId: command.context.moduleInstanceId,
    instanceId: command.context.instanceId,
  }])
}

export function normalizeAgentCompleteActionResult(
  raw: unknown,
  fallbackSummary: string,
  knowledgeContext: AgentCompleteKnowledgeRecoveryContext,
): AiAgentToolResult<JsonValue> {
  if (raw instanceof AiAgentToolResult) {
    if (!raw.ok) return AiAgentToolResult.passthroughFailure(raw)
    const data: unknown = raw.data
    const result = normalizeAgentCompleteActionResult(
      { ok: true, data, checks: raw.checks },
      fallbackSummary,
      knowledgeContext,
    )
    if (result.ok) {
      const summary = isRecord(data)
        ? readStringRecordField(data, 'summary') ?? fallbackSummary
        : fallbackSummary
      return AiAgentToolResult.ok(normalizeAgentCompleteSuccessData(data, summary), result.checks, raw.state)
    }
    if (raw.state === undefined) return result
    return new AiAgentToolResult({
      ok: result.ok,
      ...(result.data === undefined ? {} : { data: result.data }),
      ...(result.checks === undefined ? {} : { checks: result.checks }),
      state: { ...raw.state, ...result.state },
    })
  }

  if (raw === true) {
    return AiAgentToolResult.ok(normalizeAgentCompleteSuccessData(undefined, fallbackSummary))
  }

  if (raw === false || (typeof raw === 'string' && raw.trim().length > 0)) {
    return rejectAgentComplete({
      code: 'AGENT_COMPLETE_REJECTED',
      message: typeof raw === 'string' ? raw.trim() : '领域模型拒绝完成。',
      fix: '读取 agent_complete tool result，补查缺失知识或补执行 model_script 后再次 agent_complete。',
    })
  }

  if (isRecord(raw)) {
    const data = isRecord(raw['data']) ? raw['data'] : undefined
    const checks = [
      ...(readAgentCompleteChecks(raw['checks']) ?? []),
      ...(readAgentCompleteChecks(data?.['checks']) ?? []),
    ]
    const blockingCheck = checks.find(check => check.level === 'error')
    if (raw['ok'] === false || raw['completed'] === false
      || data?.['ok'] === false || data?.['completed'] === false || blockingCheck !== undefined) {
      const feedback = { ...data, ...raw }
      const requiredCapabilities = readStringArrayRecordField(feedback, 'requiredCapabilities')
      const missingFacts = readStringArrayRecordField(feedback, 'missingFacts')
      const nextStep = readStringRecordField(feedback, 'nextStep')
      const knowledgeLookups = collectAgentCompleteKnowledgeLookups({
        context: knowledgeContext,
        ...(requiredCapabilities === undefined ? {} : { requiredCapabilities }),
      })
      return rejectAgentComplete({
        code: blockingCheck?.code ?? readStringRecordField(feedback, 'code') ?? 'AGENT_COMPLETE_REJECTED',
        message: blockingCheck?.message
          ?? readStringRecordField(feedback, 'msg')
          ?? readStringRecordField(feedback, 'message')
          ?? '领域模型拒绝完成。',
        fix: blockingCheck?.hint
          ?? readStringRecordField(feedback, 'fix')
          ?? nextStep
          ?? '读取 agent_complete tool result，补查缺失知识或补执行 model_script 后再次 agent_complete。',
        checks,
        ...(requiredCapabilities === undefined ? {} : { requiredCapabilities }),
        ...(missingFacts === undefined ? {} : { missingFacts }),
        ...(nextStep === undefined ? {} : { nextStep }),
        ...(knowledgeLookups.length === 0 ? {} : { knowledgeLookups }),
      })
    }
    if (raw['ok'] === true || raw['completed'] === true) {
      const summary = readStringRecordField(raw, 'summary')
        ?? readStringRecordField(raw, 'finalAssistantMessage')
        ?? (data === undefined ? undefined : readStringRecordField(data, 'summary'))
        ?? fallbackSummary
      return AiAgentToolResult.ok(
        normalizeAgentCompleteSuccessData(raw['data'] ?? raw, summary),
        checks,
      )
    }
  }

  return rejectAgentComplete({
    code: 'AGENT_COMPLETE_INVALID_RESULT',
    message: '领域验收未返回明确的通过或拒绝结果，不能确认任务完成。',
    fix: '修正领域验收方法：通过返回 true、ok: true 或 completed: true；拒绝返回 false、非空原因或结构化失败结果。',
  })
}

function normalizeAgentCompleteSuccessData(raw: unknown, summary: string): JsonValue {
  if (isRecord(raw)) {
    return {
      ...raw,
      completed: true,
      summary,
    }
  }
  if (raw === undefined) {
    return {
      completed: true,
      summary,
    }
  }
  const result = coerceJsonValue(raw)
  if (result === undefined) {
    return {
      completed: true,
      summary,
    }
  }
  return {
    completed: true,
    summary,
    result,
  }
}

export function rejectAgentComplete(input: Readonly<{
  code: string
  message: string
  fix: string
  checks?: readonly AiAgentToolCheck[]
  requiredCapabilities?: readonly string[]
  missingFacts?: readonly string[]
  nextStep?: string
  knowledgeLookups?: readonly string[]
}>): AiAgentToolResult<JsonValue> {
  const checks = [
    AiAgentToolCheck.error(input.code, input.message, input.fix),
    ...agentCompleteInfoChecks(input),
    ...(input.checks ?? []),
  ]
  return AiAgentToolResult.fail(checks, {
    agentComplete: 'rejected',
    ...(input.requiredCapabilities === undefined ? {} : { requiredCapabilities: input.requiredCapabilities }),
    ...(input.missingFacts === undefined ? {} : { missingFacts: input.missingFacts }),
    ...(input.nextStep === undefined ? {} : { nextStep: input.nextStep }),
    ...(input.knowledgeLookups === undefined ? {} : { knowledgeLookups: input.knowledgeLookups }),
  })
}

function agentCompleteInfoChecks(input: Readonly<{
  requiredCapabilities?: readonly string[]
  missingFacts?: readonly string[]
  nextStep?: string
  knowledgeLookups?: readonly string[]
}>): readonly AiAgentToolCheck[] {
  const checks: AiAgentToolCheck[] = []
  if (input.requiredCapabilities !== undefined && input.requiredCapabilities.length > 0) {
    checks.push(AiAgentToolCheck.info(
      'AGENT_COMPLETE_REQUIRED_CAPABILITIES',
      `领域模型要求补齐能力: ${input.requiredCapabilities.join('；')}`,
    ))
  }
  if (input.missingFacts !== undefined && input.missingFacts.length > 0) {
    checks.push(AiAgentToolCheck.info(
      'AGENT_COMPLETE_MISSING_FACTS',
      `当前缺失数据: ${input.missingFacts.join('；')}`,
    ))
  }
  if (input.nextStep !== undefined && input.nextStep.trim().length > 0) {
    checks.push(AiAgentToolCheck.info(
      'AGENT_COMPLETE_NEXT_STEP',
      input.nextStep,
    ))
  }
  if (input.knowledgeLookups !== undefined && input.knowledgeLookups.length > 0) {
    checks.push(AiAgentToolCheck.info(
      'AGENT_COMPLETE_KNOWLEDGE_LOOKUP',
      `知识恢复: ${input.knowledgeLookups.join('；')}`,
      '先按知识恢复查询 ClassModel 契约，再通过 model_script 代理调用领域模型方法。',
    ))
  }
  return checks
}

function collectAgentCompleteKnowledgeLookups(input: Readonly<{
  context: AgentCompleteKnowledgeRecoveryContext
  requiredCapabilities?: readonly string[]
}>): readonly string[] {
  const capabilities = input.requiredCapabilities ?? []
  const lookups: string[] = []
  for (const capability of capabilities) {
    for (const actionRef of resolveCapabilityActionRefs(input.context, capability)) {
      lookups.push(
        `model_action_guide({ kind: "${actionRef.kind}", actionName: "${actionRef.actionName}" })`,
      )
    }
  }
  return uniqueStrings(lookups)
}

function resolveCapabilityActionRefs(
  context: AgentCompleteKnowledgeRecoveryContext,
  capability: string,
): ReadonlyArray<Readonly<{ kind: string; actionName: string }>> {
  const parsed = parseCapabilityRef(capability)
  if (parsed !== undefined) return [parsed]

  const metadata = context.metadata
  if (metadata !== undefined) {
    const refs: Array<Readonly<{ kind: string; actionName: string }>> = []
    for (const api of collectMetadataApis(metadata)) {
      const action = api.actions.find(candidate =>
        candidate.name === capability || candidate.methodName === capability)
      if (action !== undefined) refs.push({ kind: api.kind, actionName: action.name })
    }
    if (refs.length > 0) return refs
  }

  return [{ kind: context.rootKind, actionName: capability }]
}

function parseCapabilityRef(value: string): Readonly<{ kind: string; actionName: string }> | undefined {
  const normalized = value.trim()
  const separator = normalized.indexOf('.')
  if (separator <= 0 || separator >= normalized.length - 1) return undefined
  return {
    kind: normalized.slice(0, separator),
    actionName: normalized.slice(separator + 1),
  }
}

function collectMetadataApis(
  metadata: AiRuntimeApiMetadataJson,
): ReadonlyArray<AiRuntimeApiMetadataJson['rootApi']> {
  return [metadata.rootApi, ...Object.values(metadata.apiRegistry ?? {})]
}

function readAgentCompleteChecks(value: unknown): readonly AiAgentToolCheck[] | undefined {
  if (!Array.isArray(value)) return undefined
  const checks = value
    .map(readAgentCompleteCheck)
    .filter((check): check is AiAgentToolCheck => check !== undefined)
  return checks.length === 0 ? undefined : checks
}

function readAgentCompleteCheck(value: unknown): AiAgentToolCheck | undefined {
  if (!isRecord(value)) return undefined
  const level = value['level']
  const code = readStringRecordField(value, 'code')
  const message = readStringRecordField(value, 'message')
  if ((level !== 'error' && level !== 'warn' && level !== 'info') || code === undefined || message === undefined) {
    return undefined
  }
  return new AiAgentToolCheck(
    level,
    code,
    message,
    readStringRecordField(value, 'hint'),
  )
}

function isMethodContainer(value: unknown): value is Record<string, unknown> {
  return value !== null && (typeof value === 'object' || typeof value === 'function')
}

function isAgentCompleteMethod(value: unknown): value is AgentCompleteMethod {
  return typeof value === 'function'
}

function readStringRecordField(value: Record<string, unknown>, key: string): string | undefined {
  const field = value[key]
  return typeof field === 'string' && field.trim().length > 0 ? field.trim() : undefined
}

function readStringArrayRecordField(value: Record<string, unknown>, key: string): readonly string[] | undefined {
  const field = value[key]
  if (!Array.isArray(field)) return undefined
  const items = field
    .map(item => typeof item === 'string' ? item.trim() : '')
    .filter(item => item.length > 0)
  return items.length === 0 ? undefined : items
}

function uniqueStrings(values: readonly string[]): readonly string[] {
  return [...new Set(values)]
}
