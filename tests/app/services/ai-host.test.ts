import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AiAgentAppSseEvent,
  AiAgentAppendMessagesInput,
  AiAgentStreamTurnInput,
} from '@spark-appworks/spark-ai/agent'

type TestLease = Readonly<{
  generation: number
  closed: Promise<void>
  assertCurrent(): void
}>

const bridge = vi.hoisted(() => ({
  wait: vi.fn(),
  start: vi.fn(),
  append: vi.fn(),
  listeners: [] as Array<{
    active: boolean
    lease: TestLease
    callback: (event: AiAgentAppSseEvent) => void
  }>,
}))

vi.mock('@/services/sse-events', () => ({
  waitForAppSseConnectionLease: (...args: unknown[]) => bridge.wait(...args),
  onAnyServerEnvelopeEvent: (
    callback: (event: AiAgentAppSseEvent) => void,
    lease: TestLease,
  ) => {
    const listener = { active: true, lease, callback }
    bridge.listeners.push(listener)
    return () => { listener.active = false }
  },
}))

vi.mock('@/platform-adapters/lowcode-runtime', () => ({
  lowcodeRealtime: {
    startAgentTurn: (...args: unknown[]) => bridge.start(...args),
    appendAgentToolResults: (...args: unknown[]) => bridge.append(...args),
  },
}))

import { createAiAgentTurnCallbacks } from '@/services/ai/ai-turn-bridge'

const scope = {
  businessRegistrationId: 'SmartBidOperationModule',
  businessInstanceId: 'PROJECT',
  instanceId: 'PROJECT',
  runtimeInstanceId: 'RUNTIME',
}
const turn = {
  turnId: 'LOCAL-TURN',
  seq: 1,
  baseRevision: -1,
  queuedAt: '2026-11-30T00:00:00.000Z',
  startedAt: '2026-11-30T00:00:00.000Z',
  maxParallelTurns: 1,
}

function input(): AiAgentStreamTurnInput {
  return {
    sessionId: 'LOCAL-SESSION',
    scope,
    turn,
    systemPrompt: 'system',
    tools: [],
    messages: [{ role: 'user', content: 'dispatch' }],
  }
}

function appendInput(): AiAgentAppendMessagesInput {
  return {
    sessionId: 'LOCAL-SESSION',
    scope,
    turn,
    messages: [{ role: 'tool', tool_call_id: 'CALL', content: '{"ok":true}' }],
  }
}

function lease(generation: number): {
  value: TestLease
  close: () => void
} {
  let resolveClosed!: () => void
  const closed = new Promise<void>(resolve => { resolveClosed = resolve })
  return {
    value: { generation, closed, assertCurrent: () => undefined },
    close: resolveClosed,
  }
}

function emit(generation: number, event: AiAgentAppSseEvent): void {
  for (const listener of bridge.listeners) {
    if (listener.active && listener.lease.generation === generation) listener.callback(event)
  }
}

function toolEvent(): AiAgentAppSseEvent {
  return {
    name: 'tool_call',
    ok: true,
    data: {
      toolCallId: 'CALL',
      toolName: 'model_script',
      toolCallJson: JSON.stringify({ function: { arguments: '{"script":"return 1"}' } }),
    },
    rawData: '',
    rawPayload: undefined,
    context: { session: { sessionId: 'SSE-SESSION' }, turn: { turnId: 'SSE-TURN' } },
    event: { name: 'tool_call', terminal: false },
  }
}

describe('ai-turn-bridge', () => {
  beforeEach(() => {
    bridge.wait.mockReset()
    bridge.start.mockReset().mockResolvedValue({ sessionId: 'SSE-SESSION', turnId: 'SSE-TURN' })
    bridge.append.mockReset().mockResolvedValue(undefined)
    bridge.listeners.length = 0
  })

  it('exports lowcode turn callbacks for per-run hosts', () => {
    const callbacks = createAiAgentTurnCallbacks()
    expect(typeof callbacks.executeTurn).toBe('function')
    expect(typeof callbacks.appendMessages).toBe('function')
  })

  it('waits for the captured connection handshake before starting a turn', async () => {
    let connect!: (value: TestLease) => void
    bridge.wait.mockReturnValueOnce(new Promise<TestLease>(resolve => { connect = resolve }))
    const callbacks = createAiAgentTurnCallbacks()
    const pending = callbacks.executeTurn(input())

    expect(bridge.start).not.toHaveBeenCalled()
    const current = lease(1)
    connect(current.value)
    await vi.waitFor(() => expect(bridge.start).toHaveBeenCalledOnce())
    emit(1, toolEvent())

    await expect(pending).resolves.toMatchObject({
      text: '',
      toolCalls: [{ id: 'CALL', function: { name: 'model_script' } }],
    })
  })

  it('waits for a new connection handshake before appending tool results', async () => {
    const first = lease(1)
    const second = lease(2)
    bridge.wait.mockResolvedValueOnce(first.value)
    const callbacks = createAiAgentTurnCallbacks()
    const initial = callbacks.executeTurn(input())
    await vi.waitFor(() => expect(bridge.start).toHaveBeenCalledOnce())
    emit(1, toolEvent())
    await initial

    let reconnect!: (value: TestLease) => void
    bridge.wait.mockReturnValueOnce(new Promise<TestLease>(resolve => { reconnect = resolve }))
    const append = callbacks.appendMessages(appendInput())
    expect(bridge.append).not.toHaveBeenCalled()
    reconnect(second.value)
    await append

    expect(bridge.append).toHaveBeenCalledExactlyOnceWith({
      sessionId: 'SSE-SESSION',
      turnId: 'SSE-TURN',
      toolResults: [{ toolCallId: 'CALL', toolName: 'model_script', result: '{"ok":true}' }],
    })
  })

  it('refuses to start after the awaited connection has become stale', async () => {
    const current = lease(1)
    bridge.wait.mockResolvedValueOnce({
      ...current.value,
      assertCurrent: () => { throw new Error('stale connection') },
    })
    const callbacks = createAiAgentTurnCallbacks()

    await expect(callbacks.executeTurn(input())).rejects.toThrow('stale connection')
    expect(bridge.start).not.toHaveBeenCalled()
  })

  it('refuses to append after the awaited connection has become stale', async () => {
    const first = lease(1)
    bridge.wait.mockResolvedValueOnce(first.value)
    const callbacks = createAiAgentTurnCallbacks()
    const initial = callbacks.executeTurn(input())
    await vi.waitFor(() => expect(bridge.start).toHaveBeenCalledOnce())
    emit(1, toolEvent())
    await initial

    bridge.wait.mockResolvedValueOnce({
      ...lease(2).value,
      assertCurrent: () => { throw new Error('stale continuation connection') },
    })
    await expect(callbacks.appendMessages(appendInput())).rejects.toThrow('stale continuation connection')
    expect(bridge.append).not.toHaveBeenCalled()
  })

  it('does not accept a same-turn event from a replacement connection', async () => {
    const original = lease(1)
    bridge.wait.mockResolvedValueOnce(original.value)
    const callbacks = createAiAgentTurnCallbacks()
    const pending = callbacks.executeTurn(input())
    let settled = false
    void pending.finally(() => { settled = true })
    await vi.waitFor(() => expect(bridge.start).toHaveBeenCalledOnce())

    emit(2, toolEvent())
    await Promise.resolve()
    expect(settled).toBe(false)

    emit(1, toolEvent())
    await expect(pending).resolves.toMatchObject({ toolCalls: [{ id: 'CALL' }] })
  })

  it('fails the original collector when its SSE connection closes', async () => {
    const current = lease(1)
    bridge.wait.mockResolvedValueOnce(current.value)
    const callbacks = createAiAgentTurnCallbacks()
    const pending = callbacks.executeTurn(input())
    await vi.waitFor(() => expect(bridge.start).toHaveBeenCalledOnce())

    current.close()

    await expect(pending).rejects.toThrow('SSE 连接已终止')
    expect(bridge.append).not.toHaveBeenCalled()
  })
})
