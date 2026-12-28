/**
 * @module @spark-appworks/spark-ai:agent/conversation/transport/lowcode-realtime-api
 * 职责：处理 lowcode SSE 帧、Agent chat/turn 与工具回执，以及同一通道的通知和下载消息。
 * 边界：只执行传输协议；宿主提供 HTTP、fetch 和当前会话，不负责身份存储、业务数据读写或订阅分发。
 * AI用途：查找 Agent 事件、启动回执及 SSE 消息的 wire 合同；Agent 响应须为 SparkEnvelope v4。
 */
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import { AjaxResultError, isRecord, requestAjaxResult, type HttpClientBase } from '@spark-appworks/spark-utils'

/** SSE 原始事件；data 经 JSON 解析失败时保留字符串。 */
export type LowcodeRealtimeEvent = Readonly<{
  /** 实时通道用来分发消息的事件标记。 */
  event: string
  /** 随实时事件传输的内容。 */
  data: unknown
}>

/** SparkEnvelope v4 协议壳；ok=false 或 protocolVersion≠4 时解码 fail-fast。 */
export type LowcodeSparkEnvelope<TData = unknown> = Readonly<{
  /** 确定实时消息解码所遵循的协议版本。 */
  protocolVersion: number
  /** 标记本次解析、检查或请求是否成功。 */
  ok: boolean
  /** 请求成功后交给业务方的响应内容。 */
  data?: TData
  /** 失败时由服务返回的异常信息。 */
  error?: Readonly<{ code?: string; message?: string }>
  /** 服务随响应提供的调用上下文。 */
  context?: Readonly<Record<string, unknown>>
  /** 实时通道用来分发消息的事件标记。 */
  event?: Readonly<{ channel?: string; name?: string; terminal?: boolean }>
}>

/** Agent turn 启动输入；sessionId 可空表示由服务端分配新会话。 */
export type LowcodeAgentTurnInput = Readonly<{
  /** 指定本次对话使用的智能体。 */
  agentId: string
  /** 定位本轮对话所属的服务会话。 */
  sessionId?: string
  /** 发起本轮对话的用户消息。 */
  message: string
}>

/** Agent turn 启动回执；后续 SSE 与 append 须使用同一 sessionId/turnId。 */
export type LowcodeAgentTurnAck = Readonly<{
  /** 定位本轮对话所属的服务会话。 */
  sessionId: string
  /** 将后续事件与工具结果关联到原轮次。 */
  turnId: string
}>

/** 单条 Agent 工具执行结果；toolCallId/toolName 提交前 trim 并校验非空。 */
export type LowcodeAgentToolResult = Readonly<{
  /** 将工具返回值配对到具体调用。 */
  toolCallId: string
  /** 被调用工具的登记名称。 */
  toolName: string
  /** 该次工具调用实际返回的内容。 */
  result: string
}>

/** Agent 工具结果追加输入；走 /api/ai/sessions/{sessionId}/turn/append，toolResults 不可空。 */
export type LowcodeAgentToolAppendInput = Readonly<{
  /** 定位本轮对话所属的服务会话。 */
  sessionId: string
  /** 将后续事件与工具结果关联到原轮次。 */
  turnId: string
  /** 本轮需要追加到原调用链的工具结果。 */
  toolResults: readonly LowcodeAgentToolResult[]
}>

/** 从 AI SSE 解码的结构化 Agent 事件；非 AI messageType 时 decodeAgentEvent 返回 null。 */
export type LowcodeAgentEvent = Readonly<{
  /** 用于分派本轮智能体事件的名称。 */
  name: string
  /** 定位本轮对话所属的服务会话。 */
  sessionId: string
  /** 将后续事件与工具结果关联到原轮次。 */
  turnId: string
  /** 标记收到该事件后本轮是否结束。 */
  terminal: boolean
  /** 用于还原同一轮内的事件次序。 */
  sequence?: number
  /** 已从本次通知解析的业务载荷。 */
  data: unknown
  /** 保留收到的事件原文供协议核对。 */
  raw: LowcodeSparkEnvelope
}>

/** SYSTEM_DOWNLOAD SSE 解码结果；filePath/fileName/appType 缺失时抛错。 */
export type LowcodeSystemDownload = Readonly<{
  /** 面向使用者展示的标题。 */
  title: string
  /** 系统下载通知中定位目标文件的路径。 */
  filePath: string
  /** 下载内容使用的文件名称。 */
  fileName: string
  /** 区分下载通知所针对的应用类别。 */
  appType: string
}>

/** 进入通知面板的后端消息类型；SYSTEM_DOWNLOAD、SYSTEM_KICKOUT、AI 由各自消费方处理。 */
export const LOWCODE_NOTIFICATION_MESSAGE_TYPES = ['SYSTEM_NOTIFICATION', 'TIP', 'SYSTEM_ERROR', 'USER_MESSAGE'] as const

/** 实时通知协议登记的消息类别，用于区分收到的事件。 */
export type LowcodeNotificationMessageType = (typeof LOWCODE_NOTIFICATION_MESSAGE_TYPES)[number]

/**
 * 后端 JsonSseMessage 的通知投影。messageId 是消息 rowId（实时帧键名 rowId，离线联表结果键名 rowid），仅持久化类型在发送前补齐；
 * messageLogId 只出现在离线查询结果中，confirmMessages 只接受它。
 */
export type LowcodeNotificationMessage = Readonly<{
  /** 用于区分通知的业务种类。 */
  messageType: LowcodeNotificationMessageType
  /** 面向使用者展示的标题。 */
  title: string
  /** 接收方读取的消息正文。 */
  content: string
  /** 通知产生的时间。 */
  createdAt?: number
  /** 关联原始通知内容的标识。 */
  messageId?: string
  /** 定位该次消息投递记录的标识。 */
  messageLogId?: string
}>

/** SSE 订阅句柄；close 触发 AbortController，closed 在流结束或中断后 resolve。 */
export type LowcodeRealtimeSubscription = Readonly<{
  /** 标记订阅是否已结束。 */
  closed: Promise<void>
  /** 停止当前订阅的事件接收。 */
  close(): void
}>

/** SSE 连接选项；scope 可选，映射 /api/sse/connect?scope= 查询参数。 */
export type LowcodeRealtimeConnectOptions = Readonly<{
  /** 限定本次任务或能力可用的运行范围。 */
  scope?: string
  /** 接收并处理当前连接的实时事件。 */
  onEvent(event: LowcodeRealtimeEvent): void
}>

/** AI chat 输入；POST /api/ai/chat，taskId 与 query 均须非空。 */
export type LowcodeAiChatInput = Readonly<{
  /** 关联本次智能对话请求的任务。 */
  taskId: string
  /** 将后续消息关联至同一段对话。 */
  conversationId?: string
  /** 交给智能对话处理的用户输入。 */
  query: string
}>

/** 浏览器 fetch 注入类型；SSE 连接必须使用支持 ReadableStream 的 fetch 实现。 */
export type LowcodeFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>

/** Current identity and token projected from the host's session; never stored by the transport. */
type LowcodeRealtimeSession = Readonly<{
  /** 本次实时连接使用的认证信息，禁止写入日志。 */
  accessToken: string
  /** 服务会话使用的企业简称，不作权限判据。 */
  entShortName: string
  /** 当前认证用户的正式标识。 */
  userId: string
}>

/** Host dependencies for Agent HTTP and SSE; readSession is called for each connection or notification request. */
type LowcodeRealtimeDependencies = Readonly<{
  /** 实时服务调用复用的传输客户端。 */
  http: HttpClientBase
  /** 在连接时获取当前认证会话。 */
  readSession: () => LowcodeRealtimeSession | null
  /** 建立流式请求时使用的传输实现。 */
  fetcher?: LowcodeFetch
}>

type LowcodeRealtimeStreamInput = Readonly<{
  fetcher: LowcodeFetch
  url: string
  accessToken: string
  signal: AbortSignal
  onEvent(event: LowcodeRealtimeEvent): void
}>

function decodeEventData(value: string): unknown {
  const normalized = value.trim()
  if (!normalized) return ''
  try {
    return parseJsonValue(normalized)
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause
    return normalized
  }
}

function dispatchFrame(frame: string, onEvent: (event: LowcodeRealtimeEvent) => void): void {
  let event = 'message'
  const data: string[] = []
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith('event:')) event = line.slice(6).trim() || 'message'
    if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
  }
  if (data.length > 0) onEvent({ event, data: decodeEventData(data.join('\n')) })
}

/** Lowcode SSE and Agent wire transport, using authenticated HTTP and the host's current session. */
export class LowcodeRealtimeApi {
  /** 接入宿主提供的实时通信依赖，聊天请求与事件回执分别处理。 */
  public constructor(private readonly dependencies: LowcodeRealtimeDependencies) {}

  /** 发起 AI chat；POST /api/ai/chat，fire-and-forget，不等待 SSE 回执。 */
  public async chat(input: LowcodeAiChatInput): Promise<void> {
    const taskId = input.taskId.trim()
    const query = input.query.trim()
    if (!taskId || !query) throw new AjaxResultError(0, 'AI chat 的 taskId 和 query 不能为空')
    await requestAjaxResult(this.dependencies.http, {
      url: '/api/ai/chat',
      method: 'POST',
      data: {
        taskId,
        conversationId: input.conversationId?.trim() ?? '',
        query,
      },
    })
  }

  /** 启动 Agent turn；POST /api/ai/turns，响应须含 sessionId 与 turnId。 */
  public async startAgentTurn(input: LowcodeAgentTurnInput): Promise<LowcodeAgentTurnAck> {
    const agentId = input.agentId.trim()
    const message = input.message.trim()
    if (!agentId || !message) throw new AjaxResultError(0, 'Agent turn 的 agentId 和 message 不能为空')
    const result = await requestAjaxResult(this.dependencies.http, {
      url: '/api/ai/turns',
      method: 'POST', retry: 0,
      data: {
        agentId,
        sessionId: input.sessionId?.trim() ?? '',
        message,
      },
    })
    const envelope = readSparkEnvelope(result)
    const data = readRecord(envelope.data)
    const sessionId = readText(data?.['sessionId'])
    const turnId = readText(data?.['turnId'])
    if (sessionId === undefined || turnId === undefined) {
      throw new AjaxResultError(0, 'lowcode Agent turn 响应缺少 sessionId 或 turnId')
    }
    return { sessionId, turnId }
  }

  /** 追加 Agent 工具结果；POST /api/ai/sessions/{sessionId}/turn/append，响应须为 ok 的 SparkEnvelope v4。 */
  public async appendAgentToolResults(input: LowcodeAgentToolAppendInput): Promise<void> {
    const sessionId = input.sessionId.trim()
    const turnId = input.turnId.trim()
    if (!sessionId || !turnId || input.toolResults.length === 0) {
      throw new AjaxResultError(0, 'Agent 工具结果缺少 sessionId、turnId 或 toolResults')
    }
    const response = await this.dependencies.http.request<unknown>({
      url: `/api/ai/sessions/${encodeURIComponent(sessionId)}/turn/append`,
      method: 'POST', retry: 0,
      data: {
        turnId,
        toolResults: input.toolResults.map(normalizeToolResult),
      },
    })
    readSparkEnvelope(response)
  }

  /** 解码 AI SSE 事件；messageType≠AI 或 content 非 JSON 时返回 null 或抛错。 */
  public decodeAgentEvent(event: LowcodeRealtimeEvent): LowcodeAgentEvent | null {
    const message = readRecord(event.data)
    if (message === null || readText(message['messageType']) !== 'AI') return null
    const content = readText(message['content'])
    if (content === undefined) return null
    let parsed: unknown
    try {
      parsed = parseJsonValue(content)
    } catch {
      throw new AjaxResultError(0, 'lowcode AI SSE content 不是有效 JSON')
    }
    const envelope = readSparkEnvelope(parsed)
    const context = readRecord(envelope.context)
    const session = readRecord(context?.['session'])
    const turn = readRecord(context?.['turn'])
    const sessionId = readText(session?.['sessionId'])
    const turnId = readText(turn?.['turnId'])
    const name = readText(envelope.event?.['name'])
    if (sessionId === undefined || turnId === undefined || name === undefined) {
      throw new AjaxResultError(0, 'lowcode AI SSE envelope 缺少事件上下文')
    }
    const sequence = typeof turn?.['seq'] === 'number' ? turn['seq'] : undefined
    return {
      name,
      sessionId,
      turnId,
      terminal: envelope.event?.['terminal'] === true,
      ...(sequence === undefined ? {} : { sequence }),
      data: envelope.data,
      raw: envelope,
    }
  }

  /** 解码 SYSTEM_DOWNLOAD SSE 事件；非匹配 messageType 时返回 null。 */
  public decodeSystemDownload(event: LowcodeRealtimeEvent): LowcodeSystemDownload | null {
    const message = readRecord(event.data)
    if (message === null || readText(message['messageType']) !== 'SYSTEM_DOWNLOAD') return null
    const content = readText(message['content'])
    if (content === undefined) throw new AjaxResultError(0, 'SYSTEM_DOWNLOAD 缺少 content')
    let parsed: unknown
    try {
      parsed = parseJsonValue(content)
    } catch {
      throw new AjaxResultError(0, 'SYSTEM_DOWNLOAD content 不是有效 JSON')
    }
    const download = readRecord(parsed)
    const filePath = readText(download?.['filePath'])
    const fileName = readText(download?.['fileName'])
    const appType = readText(download?.['appType'])
    if (filePath === undefined || fileName === undefined || appType === undefined) {
      throw new AjaxResultError(0, 'SYSTEM_DOWNLOAD 缺少 filePath、fileName 或 appType')
    }
    return {
      title: readText(message['title']) ?? '文档下载',
      filePath,
      fileName,
      appType,
    }
  }

  /** 解码通知类 SSE 帧；后端不设 SSE 事件名，按 data.messageType 识别，非通知类型返回 null。 */
  public decodeNotification(event: LowcodeRealtimeEvent): LowcodeNotificationMessage | null {
    return readNotificationRecord(readRecord(event.data))
  }

  /** 拉取当前会话用户未确认的离线消息；POST /api/message/offlineMessages。只含后端持久化的消息类型。 */
  public async fetchOfflineMessages(): Promise<readonly LowcodeNotificationMessage[]> {
    const identity = this.requireIdentity()
    const result = await requestAjaxResult(this.dependencies.http, {
      url: '/api/message/offlineMessages',
      method: 'POST',
      data: [identity],
    })
    if (!Array.isArray(result)) throw new AjaxResultError(0, 'offlineMessages 响应不是数组')
    const own = result.map(readRecord).find(item => item !== null && item['userId'] === identity.userId)
    const list = own?.['messageList']
    if (list === undefined || list === null) return []
    if (!Array.isArray(list)) throw new AjaxResultError(0, 'offlineMessages.messageList 不是数组')
    return list.flatMap((item) => {
      const message = readNotificationRecord(readRecord(item))
      return message === null ? [] : [message]
    })
  }

  /** 确认离线消息已读；POST /api/message/confirmMessages，参数是发送日志 ID 而非消息 rowId，返回后端确认数量文案。 */
  public async confirmMessages(messageLogIds: readonly string[]): Promise<string> {
    const ids = messageLogIds.map(id => id.trim()).filter(id => id.length > 0)
    if (ids.length === 0) throw new AjaxResultError(0, 'confirmMessages 需要至少一个 messageLogId')
    const identity = this.requireIdentity()
    const result = await requestAjaxResult(this.dependencies.http, {
      url: '/api/message/confirmMessages',
      method: 'POST',
      params: { entShortName: identity.entShortName },
      data: ids,
    })
    return typeof result === 'string' ? result : JSON.stringify(result)
  }

  private requireIdentity(): Readonly<{ entShortName: string; userId: string }> {
    const session = this.dependencies.readSession()
    if (session === null) throw new AjaxResultError(401, '没有 lowcode 会话，无法读取消息')
    return { entShortName: session.entShortName, userId: session.userId }
  }

  /** 建立 SSE 长连接；GET /api/sse/connect，无 fetch 或无会话时 fail-fast。 */
  public connect(options: LowcodeRealtimeConnectOptions): LowcodeRealtimeSubscription {
    const fetcher = this.dependencies.fetcher
    if (fetcher === undefined) throw new AjaxResultError(0, '当前环境没有可用的 fetch，无法建立 lowcode SSE')
    const session = this.dependencies.readSession()
    if (session === null) throw new AjaxResultError(401, '没有 lowcode 会话，无法建立 SSE')
    const abort = new AbortController()
    const scope = options.scope?.trim()
    const url = scope ? `/api/sse/connect?scope=${encodeURIComponent(scope)}` : '/api/sse/connect'
    const closed = this.readStream({
      fetcher,
      url,
      accessToken: session.accessToken,
      signal: abort.signal,
      onEvent: options.onEvent,
    })
    return { closed, close: () => abort.abort() }
  }

  private async readStream(input: LowcodeRealtimeStreamInput): Promise<void> {
    const { fetcher, url, accessToken, signal, onEvent } = input
    const response = await fetcher(url, {
      method: 'GET',
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${accessToken}`,
      },
      signal,
    })
    if (!response.ok) throw new AjaxResultError(response.status, `lowcode SSE 连接失败：${response.status}`)
    if (response.body === null) throw new AjaxResultError(0, 'lowcode SSE 响应没有可读流')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let done = false
    while (!done) {
      const chunk = await reader.read()
      done = chunk.done
      if (done) continue
      buffer += decoder.decode(chunk.value, { stream: true }).replace(/\r\n/g, '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        dispatchFrame(buffer.slice(0, boundary), onEvent)
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')
      }
    }
    buffer += decoder.decode()
    if (buffer.trim()) dispatchFrame(buffer, onEvent)
  }
}

function normalizeToolResult(result: LowcodeAgentToolResult): LowcodeAgentToolResult {
  const toolCallId = result.toolCallId.trim()
  const toolName = result.toolName.trim()
  if (!toolCallId || !toolName) throw new AjaxResultError(0, 'Agent 工具结果缺少 toolCallId 或 toolName')
  return { toolCallId, toolName, result: result.result }
}

function readSparkEnvelope(value: unknown): LowcodeSparkEnvelope {
  const record = readRecord(value)
  if (record === null) {
    throw new AjaxResultError(0, 'lowcode 响应不是 SparkEnvelope v4')
  }
  if (record['protocolVersion'] !== 4 || typeof record['ok'] !== 'boolean') {
    throw new AjaxResultError(0, 'lowcode 响应不是 SparkEnvelope v4')
  }
  if (record['ok'] !== true) {
    const error = readRecord(record['error'])
    throw new AjaxResultError(0, readText(error?.['message']) ?? 'lowcode Agent 请求失败')
  }
  const event = readRecord(record['event'])
  const context = readRecord(record['context'])
  const channel = readText(event?.['channel'])
  const name = readText(event?.['name'])
  const terminal = event?.['terminal']
  return {
    protocolVersion: 4,
    ok: true,
    ...(record['data'] === undefined ? {} : { data: record['data'] }),
    ...(context === null ? {} : { context }),
    ...(event === null ? {} : {
      event: {
        ...(channel === undefined ? {} : { channel }),
        ...(name === undefined ? {} : { name }),
        ...(typeof terminal !== 'boolean' ? {} : { terminal }),
      },
    }),
  }
}

function readNotificationRecord(message: Record<string, unknown> | null): LowcodeNotificationMessage | null {
  if (message === null) return null
  const messageType = LOWCODE_NOTIFICATION_MESSAGE_TYPES.find(type => type === readText(message['messageType']))
  if (messageType === undefined) return null
  const content = typeof message['content'] === 'string' ? message['content'] : ''
  const createdAt = readTimestamp(message['createTime'])
  const messageId = readText(message['rowId']) ?? readText(message['rowid'])
  const messageLogId = readText(message['messageLogId'])
  return {
    messageType,
    title: readText(message['title']) ?? '通知',
    content,
    ...(createdAt === undefined ? {} : { createdAt }),
    ...(messageId === undefined ? {} : { messageId }),
    ...(messageLogId === undefined ? {} : { messageLogId }),
  }
}

function readTimestamp(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string') return undefined
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null
}

function readText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.trim()
  return normalized.length === 0 ? undefined : normalized
}
