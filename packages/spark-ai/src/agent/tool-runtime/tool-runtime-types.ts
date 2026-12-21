/**
 * @module @spark-appworks/spark-ai:agent/tool-runtime/tool-runtime-types
 * 职责：定义 AI 工具运行时的工具规格、校验等级、执行结果、知识投影和 inspect 报告等核心类型。
 * 边界：只声明工具运行协议，不实现具体工具、不控制 LLM 循环，也不处理传输层 SSE。
 * AI用途：新增或诊断工具时，用本模块确认 tool spec、tool result 和 runtime host context 的语义。
 */
import type { AiAgentToolCallOrigin } from '../conversation/chat/chat-types'
import type { JsonParams, JsonSchemaObject, JsonValue } from '@spark-appworks/spark-json-document'

/** 工具检查结果的严重程度，区分错误、警告和提示。 */
export type AiAgentToolCheckLevel = 'error' | 'warn' | 'info'

/**
 * 携带级别、分类码、消息和可选修正建议的工具检查结果。
 * @property level 区分工具检查结果的严重程度。
 * @property code 供调用方识别具体问题的分类码。
 * @property message 说明校验失败原因或待处理事项。
 * @property hint 用于纠正工具输入的提示。
 */
export class AiAgentToolCheck {
    /** 按级别和代码记录本次检查消息，可附供下一轮修正的提示。 */
public constructor(
    public readonly level: AiAgentToolCheckLevel,
    public readonly code: string,
    public readonly message: string,
    public readonly hint?: string,
  ) {}

    /** 错误对象或错误信息。 */
public static error(code: string, message: string, hint?: string): AiAgentToolCheck {
    return new AiAgentToolCheck('error', code, message, hint)
  }

    /** 生成警告级检查项，供工具结果提示需复核的条件。 */
public static warn(code: string, message: string, hint?: string): AiAgentToolCheck {
    return new AiAgentToolCheck('warn', code, message, hint)
  }

    /** 生成信息级检查项，可附后续操作提示。 */
public static info(code: string, message: string, hint?: string): AiAgentToolCheck {
    return new AiAgentToolCheck('info', code, message, hint)
  }
}

/** 构造工具返回值时指定执行状态，可附带业务数据、检查项和状态变化。 */
export type AiAgentToolResultOptions<TData> = Readonly<{
  /** 工具是否执行成功。 */
  ok: boolean
  /** 成功时的业务数据载荷。 */
  data?: TData
  /** 结构化检查项（error/warn/info）。 */
  checks?: readonly AiAgentToolCheck[]
  /** 可选运行状态快照。 */
  state?: Record<string, unknown>
}>

/** 向调用方返回工具执行状态，并保留显式提供的数据、检查结果和状态。 */
export class AiAgentToolResult<TData = unknown> {
    /** 工具是否执行成功。 */
public readonly ok: boolean
    /** 成功时的业务数据载荷。 */
public readonly data?: TData
    /** 结构化检查项（error/warn/info）。 */
public readonly checks?: readonly AiAgentToolCheck[]
    /** 当前运行状态。 */
public readonly state?: Record<string, unknown>

    /** 按执行状态封装工具结果，保留已提供的数据、检查项与执行状态信息。 */
public constructor(options: AiAgentToolResultOptions<TData>) {
    this.ok = options.ok
    if ('data' in options) this.data = options.data
    const checks = nonEmptyChecks(options.checks)
    if (checks !== undefined) this.checks = checks
    if (options.state !== undefined) this.state = options.state
  }

  /** 构造成功的工具执行结果。 */
  public static ok<TData>(
    data?: TData,
    checks?: readonly AiAgentToolCheck[],
    state?: Record<string, unknown>,
  ): AiAgentToolResult<TData> {
    return new AiAgentToolResult({
      ok: true,
      ...(data === undefined ? {} : { data }),
      ...(checks === undefined ? {} : { checks }),
      ...(state === undefined ? {} : { state }),
    })
  }

    /** 用至少一条检查项构造失败结果，可保留本次状态。空检查列表会抛错。 */
public static fail(
    checks: readonly AiAgentToolCheck[],
    state?: Record<string, unknown>,
  ): AiAgentToolResult<never> {
    if (checks.length === 0) {
      throw new Error('AiAgentToolResult.fail requires at least one AiAgentToolCheck')
    }
    return new AiAgentToolResult({
      ok: false,
      checks,
      ...(state === undefined ? {} : { state }),
    })
  }

    /** 以一个错误代码及消息生成失败结果，可附恢复建议。 */
public static failCode(code: string, message: string, hint?: string): AiAgentToolResult<never> {
    return AiAgentToolResult.fail([AiAgentToolCheck.error(code, message, hint)])
  }

    /** 把原检查项与状态转交给调用方，结果标为失败且不携带原数据。 */
public static passthroughFailure(result: AiAgentToolResult<unknown>): AiAgentToolResult<never> {
    return new AiAgentToolResult({
      ok: false,
      ...(result.checks === undefined ? {} : { checks: result.checks }),
      ...(result.state === undefined ? {} : { state: result.state }),
    })
  }
}

/** 提交给模型的函数工具定义，包括调用名称、用途、参数 Schema 和可选严格模式。 */
export type AiAgentToolSpec = Readonly<{
  /** OpenAI function tool 类型标识，固定为 'function'。 */
  type: 'function'
  /** function 工具的名称、描述与 JSON Schema 参数。 */
  function: {
    readonly name: string
    readonly description: string
    readonly parameters: JsonSchemaObject
    readonly strict?: boolean
  }
}>

/** 分别标识模块、模块实例与本次运行实例，供工具关联宿主。 */
export type AiAgentRuntimeHostContext = Readonly<{
  /** 业务模块 ID。 */
  moduleId: string
  /** 模块实例 ID，区分同模块多实例。 */
  moduleInstanceId: string
  /** 全局实例 ID，跨模块唯一。 */
  instanceId: string
  /** 来自工具循环的原次派发，独立于脚本入参。 */
  toolCall?: AiAgentToolCallOrigin
}>

/** 供提示词组装使用的工具知识快照。 */
export type AiAgentToolRuntimeKnowledgeProjection = Readonly<{
  /** 注入 LLM system prompt 的知识快照文本。 */
  promptSnapshot: string
}>

/** 运行时自检发现的一项问题，附级别、分类码、说明及可选修正方法。 */
export type AiAgentToolRuntimeInspectFinding = Readonly<{
  /** 发现项等级：error / warn / info。 */
  level: 'error' | 'warn' | 'info'
  /** 稳定发现码。 */
  code: string
  /** 面向用户或日志的说明。 */
  message: string
  /** 可选修复建议。 */
  fix?: string
}>

/** 汇总工具运行时的根类型、模块数和检查结果，给出整体可用状态。 */
export type AiAgentToolRuntimeInspectReport = Readonly<{
  /** 自检总体状态：ok / warning / error。 */
  status: 'ok' | 'warning' | 'error'
  /** 已注册 root API kind 列表。 */
  rootKinds: readonly string[]
  /** 已加载业务模块数量。 */
  moduleCount: number
  /** 结构化发现项列表。 */
  findings: readonly AiAgentToolRuntimeInspectFinding[]
}>

/** 宿主接入工具的运行合同，负责提供工具清单、执行调用、投影提示知识及报告自检结果。 */
export type AiAgentToolRuntime = Readonly<{
  /** 返回当前可用的 OpenAI function tool 规格列表。 */
  getTools(): readonly AiAgentToolSpec[]
  /** 按名称执行工具，传入参数与 Host 上下文。 */
  executeTool(
    toolName: string,
    args: JsonParams,
    host: AiAgentRuntimeHostContext,
  ): Promise<AiAgentToolResult<JsonValue>>
  /** 投影当前知识快照，供 LLM prompt 注入。 */
  projectKnowledge(): AiAgentToolRuntimeKnowledgeProjection
  /** 自检工具运行时配置与注册完整性。 */
  inspect(): AiAgentToolRuntimeInspectReport
}>

function nonEmptyChecks(
  checks: readonly AiAgentToolCheck[] | undefined,
): readonly AiAgentToolCheck[] | undefined {
  return checks === undefined || checks.length === 0 ? undefined : checks
}
