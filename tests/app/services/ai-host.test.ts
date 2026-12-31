import {createBlueprintRuntimeDataSet} from '../dev/dev-state-page-file-closed-loop.fixtures'
import {BlueprintWorkspaceDataView} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import {blueprintObservation} from '@spark-appworks/spark-project-model'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AiAgentRuntimeContext, AiAgentScope, AiAgentToolLoopRunner, ClassModelAgentAdapter, DefaultAiAgentSessionStore,
} from '@spark-appworks/spark-ai/agent'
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
  read: vi.fn(), identity:'original',tenant:'tenant',app:'APP',rowId:'current',serviceId:'conversation-owner',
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

vi.mock('@/platform-adapters/lowcode-http', () => ({
  lowcodeApi: {readAuthenticatedRequestScope:()=>({token:bridge.identity}),application:{revision:1},
    session:{get:()=>({enterprise:{id:bridge.tenant},identity:{enterpriseId:bridge.tenant,userId:bridge.rowId,raw:{ROWID:bridge.rowId,ID:bridge.serviceId}}})}},
  readLowcodePrincipal:()=>({userId:bridge.rowId,applicationId:bridge.app}),
  lowcodeHttp:{request:(config:unknown)=>bridge.read(config)},
  lowcodeRealtime: {
    startAgentTurn: (...args: unknown[]) => bridge.start(...args),
    appendAgentToolResults: (...args: unknown[]) => bridge.append(...args),
  },
}))

import {clearToolRecovery} from '@/platform-adapters/resources/shared/ai-tool-recovery'
import { createAiAgentTurnCallbacks, restorePlanningToolChecks, type AgentToolReceipt } from '@/services/ai/ai-turn-bridge'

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

function serverTool(turnId: string, id = 'CALL', script = 'return 1'): AiAgentAppSseEvent {
  const toolName = 'model_script'
  return {
    ...toolEvent(),
    data: {
      toolCallId: id, toolName,
      toolCallJson: JSON.stringify({id, type: 'function', function: {name: toolName, arguments: {script}}}),
    },
    context: {session: {sessionId: 'SSE-SESSION'}, turn: {turnId}},
  }
}

async function collectTools(events: AiAgentAppSseEvent[]) {
  const callbacks = createAiAgentTurnCallbacks()
  const connection = lease(1)
  bridge.wait.mockResolvedValue(connection.value)
  const result = callbacks.executeTurn(input())
  await vi.waitFor(() => expect(bridge.start).toHaveBeenCalledOnce())
  for (const event of events) emit(1, event)
  return {callbacks, result, connection}
}

describe('ai-turn-bridge', () => {
  beforeEach(() => {
    clearToolRecovery()
    bridge.rowId='current'
    bridge.serviceId='conversation-owner'
    bridge.identity='original'
    bridge.wait.mockReset()
    bridge.read.mockReset()
    bridge.start.mockReset().mockResolvedValue({ sessionId: 'SSE-SESSION', turnId: 'SSE-TURN' })
    bridge.append.mockReset().mockResolvedValue(undefined)
    bridge.listeners.length = 0
  })

  it('finishes the approved domain action once, keeping the final summary local and releasing the stream', async () => {
    class PlanningDomain {
      public finish(input: {summary: string}) {
        return {ok: true, completed: true, summary: input.summary}
      }
    }
    const sessionStore = new DefaultAiAgentSessionStore()
    const instance = new PlanningDomain()
    const finish = vi.spyOn(instance, 'finish')
    const registration = ClassModelAgentAdapter.createRegistration({
      moduleClass: PlanningDomain, metadata: {
        schemaVersion: 1,
        rootApi: {kind: 'planningdomain', name: 'PlanningDomain', description: 'Plan', actions: [{
          name: 'finish', methodName: 'finish', description: 'Approve this plan',
          paramsSchema: {type: 'object', properties: {summary: {type: 'string'}}},
        }]},
      },
      options: {instance, sessionStore, agentCompleteMethodName: 'finish'},
    })
    const context = new AiAgentRuntimeContext('planningdomain', 'demo', 'demo')
    sessionStore.startSession(context)
    const connection = lease(1)
    bridge.wait.mockResolvedValue(connection.value)
    const onDelta = vi.fn()
    const runner = new AiAgentToolLoopRunner(createAiAgentTurnCallbacks(), 3)
    const run = runner.runToolLoop({
      registration, scope: new AiAgentScope('planningdomain', 'demo', 'demo', 'demo'), turn,
      request: {historyMsgs: [{role: 'user', content: 'confirm'}], onDelta},
      clearSelected: () => {},
    })
    await vi.waitFor(() => expect(bridge.start).toHaveBeenCalledOnce())
    const name = 'agent_complete', id = 'DONE'
    emit(1, {...serverTool('SSE-TURN_5'), data: {toolCallId: id, toolName: name,
      toolCallJson: JSON.stringify({id, function: {name, arguments: {summary: 'Plan confirmed'}}})}})
    await run
    expect(finish).toHaveBeenCalledOnce()
    expect(bridge.append).toHaveBeenCalledExactlyOnceWith({sessionId: 'SSE-SESSION', turnId: 'SSE-TURN_5',
      toolResults: [expect.objectContaining({toolName: name, toolCallId: id})]})
    expect(onDelta).toHaveBeenCalledWith('Plan confirmed')
    expect(sessionStore.getSession(context)?.status).toBe('Stopped')
    expect(bridge.listeners.every(listener => !listener.active)).toBe(true)
    connection.close()
  })

  it('rejects an operation cancelled during the handshake before dispatch', async () => {
    const abort = new AbortController()
    bridge.wait.mockImplementationOnce(async () => {
      abort.abort()
      return lease(1).value
    })
    await expect(createAiAgentTurnCallbacks().executeTurn({...input(), signal: abort.signal})).rejects.toThrow('取消')
    expect(bridge.start).not.toHaveBeenCalled()
  })

  it('exports lowcode turn callbacks for per-run hosts', () => {
    const callbacks = createAiAgentTurnCallbacks()
    expect(typeof callbacks.executeTurn).toBe('function')
    expect(typeof callbacks.appendMessages).toBe('function')
  })

  it('never reopens a dispatched local turn after the initial acknowledgement was lost', async () => {
    const first = lease(1)
    bridge.wait.mockResolvedValue(first.value)
    bridge.start.mockRejectedValueOnce(new Error('ack lost'))
    const callbacks = createAiAgentTurnCallbacks()
    await expect(callbacks.executeTurn(input())).rejects.toThrow(/ack lost/)
    await expect(callbacks.executeTurn(input())).rejects.toThrow(/首轮.*未确认/)
    expect(bridge.start).toHaveBeenCalledOnce()
    expect(bridge.listeners.every(listener => !listener.active)).toBe(true)
  })

  it('waits for the captured connection handshake before starting a turn', async () => {
    let connect!: (value: TestLease) => void
    bridge.wait.mockReturnValueOnce(new Promise<TestLease>(resolve => { connect = resolve }))
    const callbacks = createAiAgentTurnCallbacks()
    const pending = callbacks.executeTurn(input())

    await expect(callbacks.executeTurn(input())).rejects.toThrow(/首轮.*等待/)
    expect(bridge.wait).toHaveBeenCalledOnce()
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
    const next = lease(3)
    bridge.wait.mockResolvedValueOnce(next.value)
    await callbacks.appendMessages(appendInput())
    expect(bridge.start).toHaveBeenCalledOnce()
    expect(bridge.append).toHaveBeenCalledOnce()
    await expect(callbacks.appendMessages(appendInput())).rejects.toThrow('缺少真实 turn 绑定')
    next.close()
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

    await expect(pending).rejects.toThrow(/SSE 连接已终止.*服务会话 SSE-SESSION · 受理轮次 SSE-TURN/)
    expect(bridge.append).not.toHaveBeenCalled()
  })

  it.each(['child', 'content', 'name', 'id', 'invalid'] as const)(
    'stops before dispatch on conflicting service tool events (%s)', async mode => {
      const original = serverTool('SSE-TURN_0')
      const wrong = {
        ...original, data: {toolCallId: 'CALL', toolName: 'model_script',
          toolCallJson: JSON.stringify(mode === 'invalid' ? [] : {
            id: mode === 'id' ? 'OTHER' : 'CALL', function: {name: mode === 'id' ? 'model_script' : 'different', arguments: {}},
          })},
      }
      const events = mode === 'child' ? [original, serverTool('SSE-TURN_1', 'SECOND')]
        : mode === 'content' ? [original, serverTool('SSE-TURN_0', 'CALL', 'return 2')] : [wrong]
      const {result} = await collectTools(events)
      await expect(result).rejects.toThrow(/工具|轮次/)
      expect(bridge.append).not.toHaveBeenCalled()
      expect(bridge.listeners.every(listener => !listener.active)).toBe(true)
    },
  )

  it('returns each call once to its pending turn and retains the accepted turn across nested tools', async () => {
    const first = serverTool('SSE-TURN_3')
    const {callbacks, result, connection} = await collectTools([first, first])
    const initial = await result
    expect(initial.toolCalls.map(call => call.id)).toEqual(['CALL'])
    const root = {sessionId: 'SSE-SESSION', acceptedTurnId: 'SSE-TURN'}
    expect(initial.serviceTurn).toEqual({...root, pendingTurnId: 'SSE-TURN_3'})
    await callbacks.appendMessages(appendInput())
    expect(bridge.append).toHaveBeenCalledExactlyOnceWith({
      sessionId: root.sessionId, turnId: 'SSE-TURN_3',
      toolResults: [{toolCallId: 'CALL', toolName: 'model_script', result: '{"ok":true}'}],
    })
    const second = {...input(), turn: {...turn, turnId: 'LOCAL-NEXT'}, continuationOf: turn.turnId, messages: []}
    emit(1, serverTool('SSE-TURN_4', 'STALE'))
    emit(1, serverTool('SSE-TURN_3_1_1', 'NOT-DIRECT'))
    emit(1, serverTool('SSE-TURN_3_0', 'NEXT'))
    emit(1, first)
    const next = await callbacks.executeTurn(second)
    expect(next.serviceTurn).toEqual({...root, pendingTurnId: 'SSE-TURN_3_0'})
    expect(next.toolCalls.map(call => call.id)).toEqual(['NEXT'])
    expect(bridge.start).toHaveBeenCalledOnce()
    connection.close()
  })

  it.each(['duplicate', 'missing'] as const)('never settles a partial or repeated result set (%s)', async mode => {
    const {callbacks, result, connection} = await collectTools([
      serverTool('SSE-TURN_0'), serverTool('SSE-TURN_0', 'OTHER'),
    ])
    await result
    const input = appendInput()
    const messages = mode === 'missing' ? input.messages : [...input.messages, ...input.messages]
    await expect(callbacks.appendMessages({...input, messages})).rejects.toThrow(/工具/)
    expect(bridge.append).not.toHaveBeenCalled()
    connection.close()
  })

  it('keeps a lost append tied to the original service turn without sending the result again', async () => {
    const {callbacks, result} = await collectTools([serverTool('SSE-TURN_6')])
    await result
    bridge.append.mockRejectedValueOnce(new Error('connection closed'))
    await expect(callbacks.appendMessages(appendInput())).rejects.toThrow(
      /工具回传结果未确认.*服务会话 SSE-SESSION · 受理轮次 SSE-TURN · 工具轮次 SSE-TURN_6/,
    )
    await expect(callbacks.appendMessages(appendInput())).rejects.toThrow(/未确认.*调用号 CALL/)
    await expect(callbacks.executeTurn(input())).rejects.toThrow(/未确认.*调用号 CALL/)
    await expect(callbacks.executeTurn({...input(), continuationOf: turn.turnId})).rejects.toThrow(/未确认.*调用号 CALL/)
    expect(bridge.start).toHaveBeenCalledOnce()
    expect(bridge.append).toHaveBeenCalledOnce()
    expect(bridge.listeners.every(listener => !listener.active)).toBe(true)
  })

  it.each(['lost','stream','reply','final','blocked','interrupted'])('策划工具在网络派发前可定位，刷新后只核原次 %s',async mode=>{
    const connection=lease(1)
    bridge.wait.mockResolvedValue(connection.value)
    const receive=vi.fn()
    const callbacks=createAiAgentTurnCallbacks({receipt:{scenarioId:'workspace',projectId:'PROJECT',requestId:'req',
      guard:()=>undefined,receive}})
    const first=callbacks.executeTurn(input())
    await vi.waitFor(()=>expect(bridge.start).toHaveBeenCalledOnce())
    emit(1,serverTool('SSE-TURN_0'))
    await first
    const blocked=mode==='blocked'?vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('no storage')}):undefined
    let stored:string|null=null
    bridge.append.mockImplementationOnce(async()=>{
      stored=window.sessionStorage.getItem('spark_planning_tool_checks')
      expect(restorePlanningToolChecks('PROJECT')).toEqual([])
      if(mode==='lost'||mode==='blocked'||mode==='interrupted')throw Error('lost')
    })
    try {
      const send=callbacks.appendMessages({...appendInput(),final:mode==='final'})
      if(mode==='lost'||mode==='blocked'||mode==='interrupted')await expect(send).rejects.toThrow('未确认')
      else await send
      if(mode==='blocked'){
        expect(receive).toHaveBeenCalledWith(expect.objectContaining({refreshable:false}))
        expect(stored).toBeNull()
        return
      }
      expect(stored).toContain('SSE-TURN_0')
      expect(stored).not.toMatch(/original|dispatch|return 1|ok|token|permission/)
      if(mode==='reply'){
        emit(1,{...serverTool('SSE-TURN_0'),name:'llm-frame',data:{content:'reply'},event:{name:'llm-frame',terminal:true}})
        await callbacks.executeTurn({...input(),turn:{...turn,turnId:'NEXT'},continuationOf:turn.turnId})
      }
      if(mode==='stream'){
        connection.close()
        await vi.waitFor(()=>expect(receive).toHaveBeenCalledOnce())
      }
      if(mode==='reply'){
        expect(window.sessionStorage.getItem('spark_planning_tool_checks')).toBeNull()
        expect(receive).not.toHaveBeenCalled()
        return
      }
      expect(restorePlanningToolChecks('different')).toEqual([])
      for(const field of ['rowId','serviceId'] as const){
        const before=bridge[field]
        bridge[field]='different'
        try{expect(restorePlanningToolChecks('PROJECT')).toHaveLength(0)}finally{bridge[field]=before}
      }
      const restored=restorePlanningToolChecks('PROJECT')
      expect(restored).toHaveLength(1)
      expect(bridge.read).not.toHaveBeenCalled()
      const history=[
        {role:'user',content:'dispatch'},
        {role:'assistant',toolCalls:JSON.stringify([{type:'function',id:'CALL',function:{name:'model_script',arguments:JSON.stringify({script:'return 1'})}}])},
        {role:'tool',toolCallId:'CALL',content:'{"ok":true}'},
        ...(mode==='interrupted'?[{role:'user',content:'later'}]:[]),{role:'assistant',content:'private reply'},
      ]
      const head={id:'SSE-SESSION',agent_id:scope.businessRegistrationId,user_id:'conversation-owner',status:1,message_count:history.length}
      bridge.read.mockResolvedValueOnce({Code:200,Result:head})
        .mockResolvedValueOnce(JSON.stringify({Code:200,Result:history.map((row,i)=>({...row,seq:i+1,id:i+1,conversationId:head.id}))}))
        .mockResolvedValueOnce({Code:200,Result:head})
      const result=await restored[0]!.inspect({scenarioId:'workspace',guard:()=>undefined})
      expect(result.next).toBe(mode==='interrupted'?'unknown':'reply')
      expect(restorePlanningToolChecks('PROJECT')).toHaveLength(mode==='interrupted'?1:0)
      expect(bridge.read.mock.calls.map(([config])=>config.method)).toEqual(['GET','GET','GET'])
    }finally{
      blocked?.mockRestore()
      connection.close()
      clearToolRecovery()
      expect(bridge.start).toHaveBeenCalledOnce()
      expect(bridge.append).toHaveBeenCalledOnce()
    }
  })

  it.each(['lost','closed','stream'])('派发后离开仍核本人原消息，不重发，换登录后失效 %s',async mode=>{
    if(mode==='closed')bridge.serviceId=''
    let active=true
    let review: AgentToolReceipt | undefined
    let source=''
    const connection=lease(1)
    bridge.wait.mockResolvedValue(connection.value)
    bridge.identity='original'
    const callbacks=createAiAgentTurnCallbacks({receipt:{
      projectId:'PROJECT',requestId:'original-request',scenarioId:'workspace',guard:()=>{if(!active)throw Error('已离开')},
      receive:item=>{review=item;source=`${item.acceptedTurnId}/${item.pendingTurnId}`},
    }})
    const pending=callbacks.executeTurn(input())
    await vi.waitFor(()=>expect(bridge.start).toHaveBeenCalledOnce())
    emit(1,serverTool('SSE-TURN_0'))
    await pending
    if(mode==='stream'){
      await callbacks.appendMessages(appendInput())
      active=false
      connection.close()
      await expect(callbacks.executeTurn({...input(),turn:{...turn,turnId:'NEXT'},continuationOf:turn.turnId})).rejects.toThrow()
      await vi.waitFor(()=>expect(review).toBeDefined())
    }else{
      bridge.append.mockImplementationOnce(async()=>{if(mode==='closed')active=false;throw Error('lost')})
      await expect(callbacks.appendMessages(appendInput())).rejects.toThrow(/未确认/)
    }
    expect(source).toBe('SSE-TURN/SSE-TURN_0')
    if(!review)throw Error('缺少原次只读入口')
    const head={id:'SSE-SESSION',agent_id:scope.businessRegistrationId,user_id:mode==='closed'?'current':'conversation-owner',status:1,message_count:3}
    const messages=[
      {role:'user',content:'dispatch'},
      {role:'assistant',toolCalls:JSON.stringify([{type:'function',id:'CALL',function:{name:'model_script',arguments:JSON.stringify({script:'return 1'})}}])},
      {role:'tool',toolCallId:'CALL',content:'{"ok":true}'},
    ].map((row,i)=>({...row,seq:i+1,id:i+1,conversationId:head.id}))
    bridge.read.mockResolvedValueOnce({Code:200,Result:head}).mockResolvedValueOnce(JSON.stringify({Code:200,Result:messages}))
      .mockResolvedValueOnce({Code:200,Result:head})
    const reader={scenarioId:'workspace',guard:()=>undefined}
    await expect(review.inspect({...reader,scenarioId:'other'})).rejects.toThrow()
    await expect(review.inspect(reader)).resolves.toEqual({items:[{toolCallId:'CALL',toolName:'model_script',status:'recorded'}],origin:'initial',next:'unknown',replyObserved:false})
    expect(bridge.read.mock.calls.map(([config])=>config.url)).toEqual([
      '/api/ai/v1/conversations/SSE-SESSION','/api/ai/v1/conversations/SSE-SESSION/messages','/api/ai/v1/conversations/SSE-SESSION',
    ])
    for(const field of ['tenant','app','rowId','serviceId'] as const){
      const original=bridge[field]
      bridge[field]='other'
      try{
        expect(review.available()).toBe(false)
        await expect(review.inspect(reader)).rejects.toThrow()
      }finally{bridge[field]=original}
    }
    bridge.identity='other'
    expect(review.available()).toBe(false)
    await expect(review.inspect(reader)).rejects.toThrow()
    expect(bridge.read).toHaveBeenCalledTimes(3)
    await expect(callbacks.appendMessages(appendInput())).rejects.toThrow(mode==='stream'?/接续中断/:/未确认/)
    expect(bridge.append).toHaveBeenCalledOnce()
    expect(bridge.start).toHaveBeenCalledOnce()
  })

  it('accepts only the matching local continuation and never starts a turn for a missing one', async () => {
    const {callbacks, result} = await collectTools([serverTool('SSE-TURN_2')])
    await result
    await callbacks.appendMessages(appendInput())
    const next = {...input(), turn: {...turn, turnId: 'NEXT'}, continuationOf: 'OTHER'}
    emit(1, serverTool('SSE-TURN_2_1'))
    await expect(callbacks.executeTurn(next)).rejects.toThrow(/续接/)
    await expect(callbacks.executeTurn({...next, continuationOf:turn.turnId, scope:{...scope, runtimeInstanceId:'OTHER'}})).rejects.toThrow(/续接/)
    await expect(callbacks.executeTurn({...next, continuationOf: turn.turnId})).resolves.toMatchObject({
      serviceTurn: {pendingTurnId: 'SSE-TURN_2_1'},
    })
    await expect(callbacks.executeTurn({...next, continuationOf: turn.turnId})).rejects.toThrow(/续接/)
    expect(bridge.start).toHaveBeenCalledOnce()
  })

  it.each(['before','posted','lost','confirmed','pending','accepted','empty','rejected'])('第二轮采纳后按服务原次接手蓝图，替换定位不留下两份 %s',async mode=>{
    const connection=lease(1),receive=vi.fn()
    bridge.wait.mockResolvedValue(connection.value)
    let confirmed=mode==='confirmed'
    const callbacks=createAiAgentTurnCallbacks({receipt:{projectId:'P',requestId:'req',scenarioId:'space',receive,
      blueprintStatus:()=>confirmed?'complete':mode==='accepted'?'confirmed':mode==='rejected'?'not-applied':'unconfirmed',guard:()=>undefined}})
    try{
      const initial=callbacks.executeTurn(input())
      await vi.waitFor(()=>expect(bridge.start).toHaveBeenCalledOnce())
      emit(1,serverTool('SSE-TURN_1'))
      await initial
      await callbacks.appendMessages(appendInput())
      emit(1,serverTool('SSE-TURN_1_0','SECOND','return 2'))
      const sub={...turn,turnId:'LOCAL-TURN-llm-round-2',seq:2}
      const second=await callbacks.executeTurn({...input(),turn:sub,continuationOf:turn.turnId})
      if(!second.serviceTurn)throw Error('工具未配对')
      const origin={toolName:'model_script',turnId:turn.turnId,callId:'SECOND',round:2,serviceTurn:second.serviceTurn}
      const target=await blueprintObservation.prepare({projectId:'P',callId:'SECOND',candidateId:'choice',
        commands:[{nodeId:'CHILD-A',parentNodeId:'ROOT-A',kind:'update',fields:{memo:'未公开的候选正文'}}]})
      await expect(callbacks.prepareBlueprintCheck({...origin,callId:'CALL'},target)).rejects.toThrow()
      const begin=await callbacks.prepareBlueprintCheck(origin,target)
      begin()
      expect(()=>begin()).toThrow()
      const key='spark_planning_tool_checks'
      const staged=window.sessionStorage.getItem(key)!
      expect(staged).toContain('choice')
      expect(staged).not.toMatch(/未公开|return 2|dispatch|token/)
      if(['confirmed','pending','accepted','empty','rejected'].includes(mode)){
        await callbacks.appendMessages({...appendInput(),turn:sub,messages:[{role:'tool',tool_call_id:'SECOND',content:'实际回包'}]})
        emit(1,{...serverTool('SSE-TURN_1_0'),name:'llm-frame',data:{content:mode==='empty'?'':'reply'},event:{name:'llm-frame',terminal:true}})
        await callbacks.executeTurn({...input(),turn:{...turn,turnId:'THIRD'},continuationOf:sub.turnId})
        callbacks.releaseBlueprintCheck()
        const expected=mode==='confirmed'?[]:mode!=='empty'?['SSE-TURN_1_0']:['SSE-TURN_1','SSE-TURN_1_0']
        expect(restorePlanningToolChecks('P').map(item=>item.pendingTurnId).sort()).toEqual(expected)
        expect(receive).toHaveBeenCalledTimes(expected.length)
        if(mode==='pending'||mode==='accepted'||mode==='rejected'){
          const rows=createBlueprintRuntimeDataSet('P').snapshotRows()
          rows.find(row=>row['rowid']==='CHILD-A')!['memo']='未公开的候选正文'
          const fixture=createBlueprintRuntimeDataSet('P',undefined,{sharedRows:rows})
          const owner=new BlueprintWorkspaceDataView(fixture.dataSet,'P',()=>undefined)
          const original:AgentToolReceipt=receive.mock.calls[0]![0]
          const restored=restorePlanningToolChecks('P')[0]!
          const history=[
            {role:'user',content:'dispatch'},
            {role:'assistant',toolCalls:JSON.stringify([{type:'function',id:'CALL',function:{name:'model_script',arguments:JSON.stringify({script:'return 1'})}}])},
            {role:'tool',toolCallId:'CALL',content:'{"ok":true}'},
            {role:'assistant',toolCalls:JSON.stringify([{type:'function',id:'SECOND',function:{name:'model_script',arguments:JSON.stringify({script:'return 2'})}}])},
            {role:'tool',toolCallId:'SECOND',content:'实际回包'},
            {role:'assistant',content:'reply'},
          ]
          const head={id:'SSE-SESSION',agent_id:scope.businessRegistrationId,user_id:'conversation-owner',status:1,message_count:history.length}
          const check=async(entry:AgentToolReceipt)=>{
            bridge.read.mockResolvedValueOnce({Code:200,Result:head})
              .mockResolvedValueOnce(JSON.stringify({Code:200,Result:history.map((row,i)=>({...row,seq:i+1,id:i+1,conversationId:head.id}))}))
              .mockResolvedValueOnce({Code:200,Result:head})
            return entry.inspect({scenarioId:'space',guard:()=>undefined,blueprintView:owner.view})
          }
          if(mode==='rejected'){
            expect((await check(restored)).blueprintReceipt).toBe('unconfirmed')
            bridge.read.mockRejectedValueOnce(Error('offline'))
            const failed=await original.inspect({scenarioId:'space',guard:()=>undefined,blueprintView:owner.view})
            expect(failed).toMatchObject({origin:'unavailable',blueprintReceipt:'not-applied',rejectedNodeIds:['CHILD-A']})
            expect(failed).not.toHaveProperty('nodes')
            expect(restorePlanningToolChecks('P')).toHaveLength(1)
            const result=await check(original)
            expect(result).toMatchObject({replyObserved:true,blueprintReceipt:'not-applied',rejectedNodeIds:['CHILD-A']})
            expect(result).not.toHaveProperty('nodes')
            expect(restorePlanningToolChecks('P')).toEqual([])
            expect(fixture.readWriteCount()).toBe(0)
            expect(bridge.append).toHaveBeenCalledTimes(2)
            return
          }
          if(mode==='accepted'){
            const child=rows.find(row=>row['rowid']==='CHILD-A')!
            child['memo']='已被再次修改'
            expect(await check(original)).toMatchObject({nodes:[{nodeId:'CHILD-A',state:'different'}],blueprintReceipt:'confirmed'})
            expect(restorePlanningToolChecks('P')).toHaveLength(1)
            child['memo']='未公开的候选正文'
            expect(await check(original)).toMatchObject({nodes:[{nodeId:'CHILD-A',state:'matched'}],blueprintReceipt:'confirmed'})
            expect(restorePlanningToolChecks('P')).toHaveLength(0)
            expect(fixture.readWriteCount()).toBe(0)
            return
          }
          expect(await check(original)).toMatchObject({origin:'continued',replyObserved:true,nodes:[{nodeId:'CHILD-A',state:'matched'}],blueprintReceipt:'unconfirmed'})
          confirmed=true
          const binding={scenarioId:'space',guard:()=>undefined,blueprintView:owner.view}
          await expect(original.inspect({...binding,scenarioId:'wrong'})).rejects.toThrow('场景')
          bridge.read.mockRejectedValueOnce(Error('断网'))
          expect(await original.inspect(binding)).toMatchObject({origin:'unavailable',items:null,replyObserved:false,
            nodes:[{nodeId:'CHILD-A',state:'matched'}],blueprintReceipt:'confirmed'})
          expect(restorePlanningToolChecks('P')).toHaveLength(1)
          expect((await check(restored)).blueprintReceipt).toBe('unconfirmed')
          expect(restorePlanningToolChecks('P')).toHaveLength(1)
          expect((await check(original)).blueprintReceipt).toBe('confirmed')
          expect(restorePlanningToolChecks('P')).toHaveLength(0)
          expect(fixture.readWriteCount()).toBe(0)
          expect(bridge.append).toHaveBeenCalledTimes(2)
        }
        return
      }
      if(mode!=='before'){
        if(mode==='lost')bridge.append.mockRejectedValueOnce(Error('lost'))
        const send=callbacks.appendMessages({...appendInput(),turn:sub,final:true,
          messages:[{role:'tool',tool_call_id:'SECOND',content:'实际回包'}]})
        if(mode==='lost')await expect(send).rejects.toThrow('未确认')
        else await send
      }
      callbacks.releaseBlueprintCheck()
      const reviews=restorePlanningToolChecks('P')
      expect(reviews.map(item=>item.pendingTurnId).sort()).toEqual(['SSE-TURN_1','SSE-TURN_1_0'])
      expect(receive).toHaveBeenCalledTimes(2)
      const after=window.sessionStorage.getItem(key)!
      expect(after).not.toMatch(/未公开|实际回包|return 2/)
      expect(after===staged).toBe(mode==='before')
      expect(bridge.append).toHaveBeenCalledTimes(mode==='before'?1:2)
      expect(bridge.read).not.toHaveBeenCalled()
    }finally{connection.close();clearToolRecovery()}
  })

  it.each(['mixed-null','mixed-duplicate','mixed-both','mixed-bad'])('混合待核记录不能让相同工具回传再次派发 %s',async mode=>{
    const connection=lease(1)
    bridge.wait.mockResolvedValue(connection.value)
    const replay=async(count:number)=>{
      const callbacks=createAiAgentTurnCallbacks({receipt:{projectId:'PROJECT',requestId:'req',scenarioId:'workspace',receive:vi.fn(),guard:()=>undefined}})
      const turnResult=callbacks.executeTurn(input())
      await vi.waitFor(()=>expect(bridge.start).toHaveBeenCalledTimes(count))
      emit(1,serverTool('SSE-TURN_0'))
      await turnResult
      return callbacks
    }
    try{
      const first=await replay(1)
      bridge.append.mockRejectedValueOnce(Error('lost'))
      const payload={...appendInput(),final:true}
      await expect(first.appendMessages(payload)).rejects.toThrow('未确认')
      await expect(first.appendMessages(payload)).rejects.toThrow('未确认')
      const key='spark_planning_tool_checks'
      const rows:unknown=JSON.parse(window.sessionStorage.getItem(key)??'[]')
      if(!Array.isArray(rows)||rows.length!==1||typeof rows[0]!=='string')throw Error('原回传缺少待核记录')
      const raw=rows[0]
      const extra:Array<string|null>=[]
      if(mode==='mixed-null'||mode==='mixed-both')extra.push(null)
      if(mode==='mixed-duplicate'||mode==='mixed-both')extra.push(raw)
      if(mode==='mixed-bad'||mode==='mixed-both')extra.push('bad')
      const mixed=JSON.stringify([raw,...extra])
      window.sessionStorage.setItem(key,mixed)
      // 模拟新回调收到相同的服务受理和工具通知，只允许核对原次。
      const fresh=await replay(2)
      const failure=await fresh.appendMessages(payload).then(()=>null,(error:unknown)=>error)
      expect(bridge.append).toHaveBeenCalledOnce()
      expect(failure).toMatchObject({message:expect.stringContaining('禁止重发')})
      expect(restorePlanningToolChecks('PROJECT')).toHaveLength(1)
      expect(restorePlanningToolChecks('OTHER')).toHaveLength(0)
      expect(window.sessionStorage.getItem(key)).toBe(mixed)
      expect(bridge.read).not.toHaveBeenCalled()
    }finally{connection.close();clearToolRecovery()}
  })

  it('待核列表整体不可读时保留本页核验且不覆盖原值',async()=>{
    const key='spark_planning_tool_checks',connection=lease(1),receive=vi.fn()
    window.sessionStorage.setItem(key,'{')
    bridge.wait.mockResolvedValue(connection.value)
    const callbacks=createAiAgentTurnCallbacks({receipt:{projectId:'PROJECT',requestId:'req',scenarioId:'workspace',receive,guard:()=>undefined}})
    try{
      const initial=callbacks.executeTurn(input())
      await vi.waitFor(()=>expect(bridge.start).toHaveBeenCalledOnce())
      emit(1,serverTool('SSE-TURN_0'))
      await initial
      bridge.append.mockRejectedValueOnce(Error('lost'))
      await expect(callbacks.appendMessages(appendInput())).rejects.toThrow('未确认')
      expect(receive).toHaveBeenCalledWith(expect.objectContaining({refreshable:false}))
      expect(restorePlanningToolChecks('PROJECT')).toHaveLength(0)
      expect(window.sessionStorage.getItem(key)).toBe('{')
      expect(bridge.append).toHaveBeenCalledOnce()
    }finally{connection.close();clearToolRecovery()}
  })

  it('工具已执行但等待回传连接时断开，保留原组只读入口',async()=>{
    const connection=lease(1),receive=vi.fn()
    bridge.wait.mockResolvedValueOnce(connection.value).mockRejectedValueOnce(Error('offline'))
    const callbacks=createAiAgentTurnCallbacks({receipt:{projectId:'P',requestId:'req',scenarioId:'space',receive,guard:()=>undefined}})
    try{
      const initial=callbacks.executeTurn(input())
      await vi.waitFor(()=>expect(bridge.start).toHaveBeenCalledOnce())
      emit(1,serverTool('SSE-TURN_0'))
      await initial
      await expect(callbacks.appendMessages(appendInput())).rejects.toThrow('未回传')
      expect(receive).toHaveBeenCalledOnce()
      expect(restorePlanningToolChecks('P')).toHaveLength(1)
      await expect(callbacks.appendMessages(appendInput())).rejects.toThrow('未回传')
      expect(bridge.append).not.toHaveBeenCalled()
    }finally{connection.close();clearToolRecovery()}
  })

  it('工具送出尚无网络回执时刷新模块，只有新运行实例能恢复只读定位',async()=>{
    const connection=lease(1)
    bridge.wait.mockResolvedValue(connection.value)
    const callbacks=createAiAgentTurnCallbacks({receipt:{projectId:'P',requestId:'req',scenarioId:'space',receive:vi.fn(),guard:()=>undefined}})
    const initial=callbacks.executeTurn(input())
    await vi.waitFor(()=>expect(bridge.start).toHaveBeenCalledOnce())
    emit(1,serverTool('SSE-TURN_0'))
    await initial
    let release=()=>{}
    bridge.append.mockImplementationOnce(()=>new Promise<void>(resolve=>{release=resolve}))
    const posted=callbacks.appendMessages({...appendInput(),final:true})
    try{
      await vi.waitFor(()=>expect(bridge.append).toHaveBeenCalledOnce())
      expect(restorePlanningToolChecks('P')).toEqual([])
      vi.resetModules()
      const fresh=await import('@/services/ai/ai-turn-bridge')
      const items=fresh.restorePlanningToolChecks('P')
      expect(items).toHaveLength(1)
      expect(items[0]).toMatchObject({projectId:'P',sessionId:'SSE-SESSION',pendingTurnId:'SSE-TURN_0',requestId:'req'})
      expect(bridge.read).not.toHaveBeenCalled()
      expect(bridge.append).toHaveBeenCalledOnce()
    }finally {
      release()
      await posted
      connection.close()
      clearToolRecovery()
    }
  },20000)
})
