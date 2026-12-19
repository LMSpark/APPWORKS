/**
 * @module @spark-appworks/spark-app:ai/tool-approval-bridge
 * 职责：提供应用壳层 tool-approval-bridge 能力，围绕 AiToolApprovalRequest、AiToolApprovalBridgeSnapshot、AiToolApprovalBridgeListener 等 6 个公开契约 连接导航、认证、插件、主题或 AI 宿主接线。
 * 边界：只负责 spark-app 基础设施和运行时接线，不定义底层 DataSet，也不实现组件渲染细节。
 * AI用途：需要理解应用层如何把路由、服务和组件系统组装起来时，用本模块定位 ai/tool-approval-bridge。
 */
import type {
  AiAgentBeforeFunctionCallDirective,
  AiAgentBeforeFunctionCallOptions,
} from '@spark-appworks/spark-ai/agent'
import type { JsonParams } from '@spark-appworks/spark-json-document'

/** 一笔待人工决定的工具调用，按请求 ID 关联模块、实例、工具名称、原参数与请求时间。 */
export type AiToolApprovalRequest = Readonly<{
  /** 审批请求唯一标识。 */
  id: string
  /** 发起 tool call 的业务模块 id。 */
  moduleId: string
  /** 业务模块实例 id。 */
  moduleInstanceId: string
  /** Agent 实例 id。 */
  instanceId: string
  /** 待审批的工具名称。 */
  toolName: string
  /** 工具调用参数。 */
  args: JsonParams
  /** 请求创建时间戳（毫秒）。 */
  requestedAt: number
}>

/** 提供当前仍待人工处理的请求列表，供订阅方更新审批界面。 */
export type AiToolApprovalBridgeSnapshot = Readonly<{
  /** 当前待审批请求列表。 */
  pending: readonly AiToolApprovalRequest[]
}>

/** 待处理工具请求发生变化时接收最新审批快照的回调。 */
export type AiToolApprovalBridgeListener = (snapshot: AiToolApprovalBridgeSnapshot) => void

/** 根据执行前的调用上下文和序号生成审批请求 ID，供异步决定匹配原调用。 */
export type AiToolApprovalRequestIdFactory = Readonly<{
  /** 为 tool call 审批请求生成唯一 id。 */
  createId(options: AiAgentBeforeFunctionCallOptions, sequence: number): string
}>

/** 为工具审批请求提供时间来源和请求标识生成方式。 */
export type AiToolApprovalBridgeOptions = Readonly<{
  /** 自定义当前时间戳来源（默认 Date.now）。 */
  now?: () => number
  /** 自定义审批请求 id 工厂。 */
  idFactory?: AiToolApprovalRequestIdFactory
}>

type PendingToolApproval = Readonly<{
  request: AiToolApprovalRequest
  resolve: (directive: AiAgentBeforeFunctionCallDirective) => void
}>

const DEFAULT_ABORT_REASON = '审批已取消。'

/** 在工具执行前挂起需要审批的调用，维护待处理列表，并按请求 ID 接收决定或取消等待。 */
export class AiToolApprovalBridge {
  private readonly pending = new Map<string, PendingToolApproval>()
  private readonly listeners = new Set<AiToolApprovalBridgeListener>()
  private readonly now: () => number
  private readonly idFactory: AiToolApprovalRequestIdFactory
  private nextSequence = 1

    /** 为每次工具审批绑定请求编号生成器和计时来源，可注入自定义实现。 */
public constructor(options: AiToolApprovalBridgeOptions = {}) {
    this.now = options.now ?? Date.now
    this.idFactory = options.idFactory ?? defaultApprovalRequestIdFactory
  }

    /** 登记本次工具调用并通知订阅者，等待对应请求的审批指令。 */
public readonly beforeFunctionCall = (
    options: AiAgentBeforeFunctionCallOptions,
  ): Promise<AiAgentBeforeFunctionCallDirective> => {
    const sequence = this.nextSequence
    this.nextSequence += 1
    const request = createApprovalRequest({
      id: this.idFactory.createId(options, sequence),
      options,
      requestedAt: this.now(),
    })

    return new Promise((resolve) => {
      this.pending.set(request.id, { request, resolve })
      this.emit()
    })
  }

    /** 按登记顺序返回当前未决定的请求列表，调用方修改列表不改变待审队列。 */
public listPending(): readonly AiToolApprovalRequest[] {
    return [...this.pending.values()].map((item) => item.request)
  }

    /** 仅对仍在等待的请求交付一次指令，找不到对应编号时返回 false。 */
public decide(requestId: string, directive: AiAgentBeforeFunctionCallDirective): boolean {
    const item = this.pending.get(requestId)
    if (item === undefined) return false
    this.pending.delete(requestId)
    item.resolve(directive)
    this.emit()
    return true
  }

    /** 以指定原因中止所有待审请求并返回实际取消数量。 */
public readonly cancelPending = (reason = DEFAULT_ABORT_REASON): number => {
    const items = [...this.pending.values()]
    for (const item of items) {
      this.pending.delete(item.request.id)
      item.resolve({ status: 'abort', reason })
    }
    if (items.length > 0) this.emit()
    return items.length
  }

    /** 订阅审批队列变化并立即接收当前快照，返回解除本次订阅的函数。 */
public subscribe(listener: AiToolApprovalBridgeListener): () => void {
    this.listeners.add(listener)
    listener(this.createSnapshot())
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    const snapshot = this.createSnapshot()
    for (const listener of this.listeners) {
      listener(snapshot)
    }
  }

  private createSnapshot(): AiToolApprovalBridgeSnapshot {
    return { pending: this.listPending() }
  }
}

export function createAiToolApprovalBridge(
  options: AiToolApprovalBridgeOptions = {},
): AiToolApprovalBridge {
  return new AiToolApprovalBridge(options)
}

const defaultApprovalRequestIdFactory: AiToolApprovalRequestIdFactory = Object.freeze({
  createId: (options, sequence) => [
    'tool-approval',
    options.moduleId,
    options.moduleInstanceId,
    options.toolName,
    String(sequence),
  ].join(':'),
})

type CreateApprovalRequestInput = Readonly<{
  id: string
  options: AiAgentBeforeFunctionCallOptions
  requestedAt: number
}>

function createApprovalRequest(input: CreateApprovalRequestInput): AiToolApprovalRequest {
  return {
    id: input.id,
    moduleId: input.options.moduleId,
    moduleInstanceId: input.options.moduleInstanceId,
    instanceId: input.options.instanceId,
    toolName: input.options.toolName,
    args: input.options.args,
    requestedAt: input.requestedAt,
  }
}
