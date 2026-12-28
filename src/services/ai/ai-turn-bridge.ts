/**
 * @module app:services/ai-turn-bridge
 * 职责：把 spark-ai 的本地工具循环语义映射到 lowcode-jdk17 Agent turn 与 SSE 合同。
 * 边界：Agent、会话和模型配置由 lowcode 后端持有；前端只执行已注册的前端工具并回传结果。
 * AI用途：追踪请求受理、实时事件与前端工具回执分别对应哪一轮对话。
 */

import {beginToolRecovery, recoverToolChecks} from '@/platform-adapters/resources/shared/ai-tool-recovery'
import {requireCurrentEnterpriseId} from '@/platform-adapters/tenant/enterprise-identity'
import { agentToolBindingKey, prepareAiToolReceipt, type AiToolReceiptReview } from '@spark-appworks/spark-ai/agent'
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import type {
  AiAgentAppSseEvent,
  AiAgentStreamTurnInput,
  AiAgentStreamTurnResult,
  AiAgentTransportToolCall,
  AiAgentTurnCallbacks,
} from '@spark-appworks/spark-ai/agent'
import { isRecord } from '@spark-appworks/spark-utils'
import { lowcodeApi, lowcodeHttp, lowcodeRealtime, readLowcodePrincipal } from '@/platform-adapters/lowcode-http'
import {
  onAnyServerEnvelopeEvent,
  waitForAppSseConnectionLease,
  type AppSseConnectionLease,
} from '@/services/sse-events'

const AI_TURN_EVENT_TIMEOUT_MS = 300_000
const AI_TURN_IDLE_TIMEOUT_MS = 90_000
const TOOL_CALL_SETTLE_MS = 40
const MAX_UNBOUND_EVENTS = 100

type AiTurnTimeouts = Readonly<{
  timeoutMs: number
  idleTimeoutMs: number
}>

type LowcodeTurnIdentity = Readonly<{
  sessionId: string
  turnId: string
}>

type LowcodeTurnOutcome = Readonly<{
  result: AiAgentStreamTurnResult
  toolNames: ReadonlyMap<string, string>
}>

type LowcodeTurnCollector = Readonly<{
  result: Promise<LowcodeTurnOutcome>
  bind(identity: LowcodeTurnIdentity, previous?: LowcodeToolBinding): void
  close(): void
}>

type LowcodeToolBinding = Readonly<{
  /** 本服务会话首次实际派发的消息，续接不替换。 */
  prompt:string
  input: AiAgentStreamTurnInput
  serviceTurn: NonNullable<AiAgentStreamTurnResult['serviceTurn']>
  toolNames: ReadonlyMap<string, string>
}>

/** 原会话与工具子轮次来自 ACK 和 SSE，回查只能核消息，不能据此续发轮次。 */
type ReceiptBinding = Readonly<{
  /** 当前正式场景，由重新装配的蓝图 owner 提供。 */
  scenarioId:string
  /** 每次查询都重新核对接收方。 */
  guard():void
}>
/** 服务受理后的原调用身份及独立核对入口。已释放工作区的读取能力不可复用。 */
export type AgentToolReceipt = Pick<AiToolReceiptReview,'sessionId'> & Pick<NonNullable<AiAgentStreamTurnResult['serviceTurn']>, 'acceptedTurnId' | 'pendingTurnId'> & Readonly<{
  /** 存储不可用时提示刷新会丢失本次只读入口。 */
  refreshable:boolean
  /** 仅用于拒绝过期入口，不代替本人查询。 */
  available():boolean
  /** 使用当前工作区读取，不依赖已释放的旧工作区。 */
  inspect(binding:ReceiptBinding):ReturnType<AiToolReceiptReview['inspect']>
}>

/** 绑定本次工作区与只读回传核验的接收方。 */
type ReceiptReceiver = Readonly<{
  /** 与执行应用分开的目标项目键。 */
  projectId:string
  /** 本次策划命令号。 */
  requestId:string
  /** 只在当前工作区的数据空间身份下核对。 */
  scenarioId: string
  /** 已切换或释放原工作区时拒绝读回。 */
  guard: () => void
  /** 仅在派发后未获明确回执或接续流中断时移交。 */
  receive: (review: AgentToolReceipt) => void
}>

/** 一轮代理请求的总时限、空闲时限及请求被接受后的通知。 */
export type AiAgentTurnBridgeOptions = Readonly<{
  /** 单次任务允许等待的总毫秒数。 */
  timeoutMs?: number
  /** 需要在原工作区继续核验未确认回传时，成组提供场景、范围和接收方。 */
  receipt?: ReceiptReceiver
  /** 未收到新事件时允许持续等待的毫秒数。 */
  idleTimeoutMs?: number
  /** /api/ai/turns 正式 ACK；只有 bridge 已配对 session/turn 后交付。 */
  onAccepted?: (identity: Readonly<{sessionId:string;turnId:string;localTurnId:string}>) => void
}>

export function createAiAgentTurnCallbacks(options: AiAgentTurnBridgeOptions = {}): AiAgentTurnCallbacks {
  const timeouts = readTimeouts(options)
  const receipt = options.receipt && bindReceiptScope(options.receipt)
  const toolBindings = new Map<string, LowcodeToolBinding>()
  // 仅保留本回调内的身份摘要。回执丢失时即使再次请求续接，也不能把它变成新一轮。
  const unresolved = new Map<string, string>()
  // 在首个异步等待前占用原轮。仅连接阶段未派发才能释放，续接不能再作为新请求。
  const started = new Map<string, string>()
  const continuations = new Map<string, {collector:LowcodeTurnCollector;prompt:string}>()

  return {
    prepareSession: () => Promise.resolve(),
    executeTurn: async (input) => {
      const localKey = agentToolBindingKey(input, input.turn.turnId)
      if (input.continuationOf !== undefined) {
        const key = agentToolBindingKey(input, input.continuationOf)
        if (unresolved.has(key)) throw new Error(unresolved.get(key))
        const continuation = continuations.get(key)
        if (!continuation) throw new Error('lowcode Agent 续接缺少原轮次回传，禁止重新派发')
        if (started.has(localKey)) throw new Error('续接轮次已使用，禁止重复派发')
        continuations.delete(key)
        started.set(localKey, '已接续原轮次，禁止另开首轮')
        const outcome = await continuation.collector.result
        retainToolBinding(toolBindings, input, {...outcome,prompt:continuation.prompt})
        return outcome.result
      }

      if (unresolved.has(localKey)) throw new Error(unresolved.get(localKey))
      if (started.has(localKey)) throw new Error(started.get(localKey))
      const agentId = input.scope.businessRegistrationId.trim()
      const message = readCurrentUserMessage(input)
      if (agentId === '') throw new Error('lowcode Agent 缺少业务注册 ID，无法解析后端 agentId')
      if (message === undefined) throw new Error('lowcode Agent turn 缺少当前用户消息')

      started.set(localKey, '首轮正在等待连接，禁止重复派发')
      let dispatched = false
      let collector: LowcodeTurnCollector | undefined
      try {
        const connection = await waitForAppSseConnectionLease()
        if (input.signal?.aborted) throw new Error('lowcode Agent turn 已取消')
        collector = createLowcodeTurnCollector(input, timeouts, connection)
        connection.assertCurrent()
        // lowcode /api/ai/turns 每次创建一段新的持久会话；不复用 spark-ai
        // 的本地业务 sessionId，避免覆盖或重复创建已有后端会话。
        receipt?.guard()
        dispatched = true
        started.set(localKey, '首轮派发结果未确认，禁止重发')
        const ack = await lowcodeRealtime.startAgentTurn({ agentId, message })
        started.set(localKey, `首轮已受理，禁止重发 · 服务会话 ${ack.sessionId} · 受理轮次 ${ack.turnId}`)
        options.onAccepted?.({sessionId:ack.sessionId,turnId:ack.turnId,localTurnId:input.turn.turnId})
        collector.bind(ack)
        const outcome = await collector.result
        retainToolBinding(toolBindings, input, {...outcome,prompt:message})
        return outcome.result
      } catch (error) {
        if (!dispatched) started.delete(localKey)
        collector?.close()
        throw error
      }
    },
    appendMessages: async (input) => {
      const bindingKey = agentToolBindingKey(input, input.turn.turnId)
      if (unresolved.has(bindingKey)) throw new Error(unresolved.get(bindingKey))
      const binding = toolBindings.get(bindingKey)
      if (binding === undefined) {
        throw new Error(`lowcode Agent 工具回传缺少真实 turn 绑定：${input.turn.turnId}`)
      }
      const remaining = new Map(binding.toolNames)
      const toolResults = input.messages
        .filter(message => message.role === 'tool')
        .map((message) => {
          const toolCallId = message.tool_call_id?.trim() ?? ''
          const toolName = remaining.get(toolCallId)
          if (toolCallId === '' || toolName === undefined) {
            throw new Error(`lowcode Agent 工具结果无法匹配真实工具调用：${toolCallId || '(empty)'}`)
          }
          remaining.delete(toolCallId)
          return { toolCallId, toolName, result: message.content }
        })
      if (toolResults.length === 0 || remaining.size > 0) {
        throw new Error('lowcode Agent 工具结果未覆盖原调用，未回传')
      }

      toolBindings.delete(bindingKey)
      const {sessionId, pendingTurnId, acceptedTurnId} = binding.serviceTurn
      const identity = `服务会话 ${sessionId} · 受理轮次 ${acceptedTurnId} · 工具轮次 ${pendingTurnId} · 调用号 ${[...binding.toolNames.keys()].join('、')}`
      let collector: LowcodeTurnCollector | undefined
      let sent = false
      let review: AgentToolReceipt | undefined
      let attempt: ReturnType<typeof beginToolRecovery> | undefined
      try {
        const connection = await waitForAppSseConnectionLease()
        if (binding.input.signal?.aborted) throw new Error('lowcode Agent 工具回传已取消')
        connection.assertCurrent()
        if (agentToolBindingKey(input,input.turn.turnId)!==bindingKey ||
          agentToolBindingKey(binding.input,binding.input.turn.turnId)!==bindingKey) throw Error('工具回传的原调用已变化')
        if (receipt) {
          const captured = await prepareAiToolReceipt({
            sessionId, toolResults, prompt:binding.prompt, agentId: binding.input.scope.businessRegistrationId.trim(),
            scenarioId: receipt.scenarioId, userId: receipt.userId,
          })
          connection.assertCurrent()
          if (binding.input.signal?.aborted || agentToolBindingKey(input,input.turn.turnId)!==bindingKey ||
            agentToolBindingKey(binding.input,binding.input.turn.turnId)!==bindingKey) throw Error('原工具回传已失效')
          receipt.guard()
          attempt=beginToolRecovery({...receipt.identity.location,projectId:receipt.projectId,requestId:receipt.requestId,
            acceptedTurnId,pendingTurnId,review:captured})
          review = bindToolReview(captured, receipt.identity, {acceptedTurnId,pendingTurnId,finish:attempt.finish,refreshable:attempt.stored})
        }
        if (!input.final) {
          collector = createLowcodeTurnCollector(binding.input, timeouts, connection)
          collector.bind({sessionId, turnId: pendingTurnId}, binding)
        }
        receipt?.guard()
        unresolved.set(bindingKey, `工具回传待核，勿重复提交 · ${identity}`)
        sent = true
        await lowcodeRealtime.appendAgentToolResults({
          sessionId,
          turnId: pendingTurnId,
          toolResults,
        })
        unresolved.delete(bindingKey)
        if (collector) {
          continuations.set(bindingKey, {collector,prompt:binding.prompt})
          // 追加已确认，但接续流可能在下一轮消费之前断开。原 promise 仍将错误交给消费方。
          const retained = review
          if (receipt && retained) void collector.result.then(()=>attempt?.finish(),() => {
            attempt?.release()
            unresolved.set(bindingKey, `工具结果已追加，接续中断，禁止重发 · ${identity}`)
            if (retained.available()) receipt.receive(retained)
          })
        } else attempt?.finish()
      } catch (error) {
        collector?.close()
        if (sent) attempt?.release()
        else attempt?.finish()
        const status = sent ? '工具回传结果未确认，请核原操作，勿重复提交' : '未回传工具结果'
        const reason = error instanceof Error ? error.message : String(error)
        if (sent) {
          unresolved.set(bindingKey, `${status} · ${identity}`)
          if (receipt && review?.available()) receipt.receive(review)
        }
        // 原绑定只在确定未交给传输层时可供原调用方再次提交。未知回执继续锁住。
        else if (!binding.input.signal?.aborted && agentToolBindingKey(binding.input,binding.input.turn.turnId)===bindingKey) {
          toolBindings.set(bindingKey,binding)
        }
        throw new Error(`${status} · ${identity} · ${reason}`, {cause: error})
      }
    },
  }
}

/** 仅捕获登录身份代次和应用代次，不持有旧 editor、传输凭据或消息。 */
function captureReceiptIdentity() {
  const principal = readLowcodePrincipal()
  if (!principal?.userId || !principal.applicationId) throw Error('原会话缺少当前用户或执行应用')
  const {userId,applicationId}=principal
  const enterpriseId=requireCurrentEnterpriseId(lowcodeApi.session.get())
  const token = lowcodeApi.readAuthenticatedRequestScope().token
  const revision = lowcodeApi.application.revision
  const available = () => {
    try {
      return userId === readLowcodePrincipal()?.userId && token === lowcodeApi.readAuthenticatedRequestScope().token &&
        revision === lowcodeApi.application.revision
    } catch { return false }
  }
  return {userId,location:{userId,applicationId,enterpriseId},available}
}

function bindReceiptScope(receiver: ReceiptReceiver) {
  const identity = captureReceiptIdentity()
  const guard = () => {
    receiver.guard()
    if (!identity.available()) throw Error('原会话登录或应用范围已失效')
  }
  return {...receiver, userId:identity.userId, identity, guard}
}

/** 原次归属与新页生命周期同时有效，才可查询已派发的消息。 */
type ReceiptRecovery=Pick<AgentToolReceipt,'acceptedTurnId'|'pendingTurnId'|'refreshable'> & Readonly<{
  /** 只在本人原批完整复核且已有后续记录后清除此项。 */
  finish():void
}>

function bindToolReview(review:AiToolReceiptReview, identity:ReturnType<typeof captureReceiptIdentity>,
  turns:ReceiptRecovery):AgentToolReceipt {
  const {acceptedTurnId,pendingTurnId,refreshable,finish}=turns
  return Object.freeze({
    sessionId:review.sessionId,acceptedTurnId,pendingTurnId,refreshable,available:identity.available,
    async inspect(binding:ReceiptBinding) {
      const guard=()=>{
        binding.guard()
        if (!identity.available()) throw Error('原会话登录或应用范围已失效')
      }
      const result=await review.inspect({userId:identity.userId,scenarioId:binding.scenarioId,http:lowcodeHttp,guard})
      guard()
      if (result.next!=='unknown' && result.items.length && result.items.every(item=>item.status==='recorded')) finish()
      return result
    },
  })
}

/** 新工作区只在原登录和原应用恢复待核定位。未点击核查时不读消息，不重放工具。 */
export function restorePlanningToolChecks(projectId:string) {
  try {
    const identity=captureReceiptIdentity()
    return recoverToolChecks({...identity.location,projectId}).map(item=>({
      ...bindToolReview(item.review,identity,{...item,refreshable:true}),projectId,requestId:item.requestId,
    }))
  } catch {
    // 尚未进入已登录应用时，不能接受上次的工具定位。
    return []
  }
}

function createLowcodeTurnCollector(
  input: AiAgentStreamTurnInput,
  timeouts: AiTurnTimeouts,
  connection: AppSseConnectionLease,
): LowcodeTurnCollector {
  let identity: LowcodeTurnIdentity | null = null
  let previous: LowcodeToolBinding | undefined
  let settled = false
  let text = ''
  const toolCalls: AiAgentTransportToolCall[] = []
  let pendingTurnId: string | undefined
  const unboundEvents: AiAgentAppSseEvent[] = []
  let resolveResult: ((outcome: LowcodeTurnOutcome) => void) | null = null
  let rejectResult: ((error: unknown) => void) | null = null
  let absoluteTimer: ReturnType<typeof setTimeout> | null = null
  let idleTimer: ReturnType<typeof setTimeout> | null = null
  let toolSettleTimer: ReturnType<typeof setTimeout> | null = null

  const clearTimers = (): void => {
    if (absoluteTimer !== null) clearTimeout(absoluteTimer)
    if (idleTimer !== null) clearTimeout(idleTimer)
    if (toolSettleTimer !== null) clearTimeout(toolSettleTimer)
    absoluteTimer = null
    idleTimer = null
    toolSettleTimer = null
  }
  const stop = onAnyServerEnvelopeEvent((event) => {
    if (settled) return
    if (identity === null) {
      unboundEvents.push(event)
      if (unboundEvents.length > MAX_UNBOUND_EVENTS) unboundEvents.shift()
      return
    }
    handleEvent(event)
  }, connection)
  const cleanup = (): void => {
    stop()
    clearTimers()
    input.signal?.removeEventListener('abort', handleAbort)
  }
  const fail = (error: Error): void => {
    if (settled) return
    settled = true
    cleanup()
    const source = identity && `服务会话 ${identity.sessionId} · 受理轮次 ${previous?.serviceTurn.acceptedTurnId ?? identity.turnId}`
    const prior = previous ? ` · 工具轮次 ${previous.serviceTurn.pendingTurnId}` : ''
    rejectResult?.(source ? new Error(`${error.message} · ${source}${prior}`, {cause: error}) : error)
  }
  const complete = (): void => {
    if (settled || identity === null) return
    settled = true
    cleanup()
    const toolNames = new Map(toolCalls.map(call => [call.id, call.function.name]))
    resolveResult?.({
      result: {
        text: toolCalls.length > 0 ? '' : text,
        toolCalls,
        assistantMessagePersisted: true,
        ...(pendingTurnId === undefined ? {} : {serviceTurn: Object.freeze({
          sessionId: identity.sessionId,
          acceptedTurnId: previous?.serviceTurn.acceptedTurnId ?? identity.turnId,
          pendingTurnId,
        })}),
      },
      toolNames,
    })
  }
  const resetIdleTimer = (): void => {
    if (idleTimer !== null) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      fail(new Error(`lowcode Agent turn 空闲超时：${identity?.turnId ?? input.turn.turnId}`))
    }, timeouts.idleTimeoutMs)
  }
  const scheduleToolCompletion = (): void => {
    if (toolSettleTimer !== null) clearTimeout(toolSettleTimer)
    toolSettleTimer = setTimeout(complete, TOOL_CALL_SETTLE_MS)
  }
  const handleEvent = (event: AiAgentAppSseEvent): void => {
    const bound = identity
    if (bound === null) return
    const context = readEventContext(event)
    if (context?.sessionId !== bound.sessionId) return
    const isRootTurn = context.turnId === bound.turnId
    const isChildTurn = context.turnId.startsWith(`${bound.turnId}_`) &&
      /^(0|[1-9][0-9]*)$/.test(context.turnId.slice(bound.turnId.length + 1))
    if (!isRootTurn && !isChildTurn) return
    resetIdleTimer()
    if (!event.ok) {
      emitStreamEvent(input, 'error', event.data)
      fail(new Error(readLowcodeEventError(event.data)))
      return
    }
    if (event.name === 'tool_call') {
      const call = readLowcodeToolCall(event.data)
      if (call === null) {
        fail(new Error('lowcode tool_call 事件缺少有效工具调用'))
        return
      }
      if (isRootTurn && previous?.toolNames.has(call.id)) return
      // 服务按待处理轮次消费结果，且每次回传都会续跑，不能拼入第一笔或逐笔盲发。
      if (pendingTurnId !== undefined && pendingTurnId !== context.turnId) {
        fail(new Error('同批工具来自不同待处理轮次，未派发，请核对原会话'))
        return
      }
      const original = toolCalls.find(item => item.id === call.id)
      if (original) {
        if (original.function.name !== call.function.name || original.function.arguments !== call.function.arguments) {
          fail(new Error('同一轮次工具调用号对应多份内容，未派发'))
        }
        return
      }
      toolCalls.push(call)
      pendingTurnId = context.turnId
      emitStreamEvent(input, 'result', event.data)
      scheduleToolCompletion()
      return
    }
    if (event.name !== 'llm-frame' || !isRootTurn) return
    const delta = readLowcodeDelta(event.data)
    if (delta !== '') {
      text += delta
      input.onDelta?.(delta)
      emitStreamEvent(input, 'delta', event.data)
    }
    if (event.event?.terminal === true) {
      emitStreamEvent(input, 'done', event.data)
      complete()
    }
  }
  const handleAbort = (): void => fail(new Error('lowcode Agent turn 已取消'))
  void connection.closed.then(() => {
    fail(new Error(`lowcode Agent SSE 连接已终止：${identity?.turnId ?? input.turn.turnId}`))
  })
  const result = new Promise<LowcodeTurnOutcome>((resolve, reject) => {
    resolveResult = resolve
    rejectResult = reject
    absoluteTimer = setTimeout(() => {
      fail(new Error(`lowcode Agent turn 总超时：${identity?.turnId ?? input.turn.turnId}`))
    }, timeouts.timeoutMs)
    resetIdleTimer()
    input.signal?.addEventListener('abort', handleAbort, { once: true })
  })
  result.catch(() => undefined)

  return {
    result,
    bind(nextIdentity, prior) {
      if (identity !== null) throw new Error('lowcode Agent collector 已绑定真实 turn')
      identity = nextIdentity
      previous = prior
      for (const event of unboundEvents.splice(0)) {
        if (settled) break
        handleEvent(event)
      }
    },
    close() {
      fail(new Error('lowcode Agent collector 已关闭'))
    },
  }
}

function retainToolBinding(
  bindings: Map<string, LowcodeToolBinding>,
  input: AiAgentStreamTurnInput,
  outcome: LowcodeTurnOutcome & Pick<LowcodeToolBinding,'prompt'>,
): void {
  if (outcome.result.toolCalls.length === 0) return
  if (outcome.result.serviceTurn === undefined) {
    throw new Error('lowcode Agent 工具调用缺少后端 pending turnId')
  }
  bindings.set(agentToolBindingKey(input, input.turn.turnId), {
    input, prompt:outcome.prompt,
    serviceTurn: outcome.result.serviceTurn,
    toolNames: outcome.toolNames,
  })
}

function readTimeouts(options: AiAgentTurnBridgeOptions): AiTurnTimeouts {
  return {
    timeoutMs: readPositiveTimeout(options.timeoutMs, AI_TURN_EVENT_TIMEOUT_MS, 'timeoutMs'),
    idleTimeoutMs: readPositiveTimeout(options.idleTimeoutMs, AI_TURN_IDLE_TIMEOUT_MS, 'idleTimeoutMs'),
  }
}

function readPositiveTimeout(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`createAiAgentTurnCallbacks.${name} 必须是正数`)
  }
  return Math.floor(value)
}

function readCurrentUserMessage(input: AiAgentStreamTurnInput): string | undefined {
  for (let index = input.messages.length - 1; index >= 0; index -= 1) {
    const message = input.messages[index]
    if (message?.role !== 'user') continue
    const content = message.content.trim()
    if (content !== '') return content
  }
  return undefined
}

function readEventContext(event: AiAgentAppSseEvent): LowcodeTurnIdentity | null {
  if (!isRecord(event.context)) return null
  const session = event.context['session']
  const turn = event.context['turn']
  if (!isRecord(session) || !isRecord(turn)) return null
  const sessionId = readText(session['sessionId'])
  const turnId = readText(turn['turnId'])
  return sessionId === undefined || turnId === undefined ? null : { sessionId, turnId }
}

function readLowcodeDelta(data: unknown): string {
  return isRecord(data) && typeof data['content'] === 'string' ? data['content'] : ''
}

function readLowcodeToolCall(data: unknown): AiAgentTransportToolCall | null {
  if (!isRecord(data)) return null
  const toolCallId = readText(data['toolCallId'])
  const toolName = readText(data['toolName'])
  const toolCallJson = readText(data['toolCallJson'])
  if (toolCallId === undefined || toolName === undefined || toolCallJson === undefined) return null
  let parsed: unknown
  try {
    parsed = parseJsonValue(toolCallJson)
  } catch {
    return null
  }
  const fn = isRecord(parsed) && isRecord(parsed['function']) ? parsed['function'] : null
  if (fn === null || !isRecord(parsed) ||
    (Object.hasOwn(parsed, 'id') && readText(parsed['id']) !== toolCallId) ||
    (Object.hasOwn(fn, 'name') && readText(fn['name']) !== toolName)) return null
  const rawArguments = fn['arguments']
  return {
    id: toolCallId,
    type: 'function',
    function: {
      name: toolName,
      arguments: typeof rawArguments === 'string' ? rawArguments : JSON.stringify(rawArguments ?? {}),
    },
  }
}

function readLowcodeEventError(data: unknown): string {
  if (!isRecord(data)) return 'lowcode Agent turn 失败'
  const message = readText(data['message']) ?? 'lowcode Agent turn 失败'
  const code = readText(data['code'])
  return code === undefined ? message : `${message}（${code}）`
}

function emitStreamEvent(input: AiAgentStreamTurnInput, type: 'delta' | 'result' | 'error' | 'done', data: unknown): void {
  input.onStreamEvent?.({
    type,
    data,
    turnKey: '',
    streamKey: '',
    scope: {
      businessRegistrationId: input.scope.businessRegistrationId,
      businessInstanceId: input.scope.businessInstanceId,
      eventModuleId: 'llm',
      turnId: input.turn.turnId,
    },
  })
}

function readText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.trim()
  return normalized === '' ? undefined : normalized
}

