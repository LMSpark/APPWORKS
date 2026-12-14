import { describe, expect, it, vi } from 'vitest'

import { DefaultAiAgentSessionStore } from '../../agent/conversation/session/default-session-store'
import {
  AiAgentRegistration,
  type AiAgentRegistrationOptions,
} from '../../agent/business/registration-types'
import { AiAgentToolCallExecutor } from '../../agent/tool-loop/tool-call-executor'
import { AiAgentRuntimeContext, AiAgentScope } from '../../agent/business/scope-types'
import {
  resolvePlanWithoutToolNudge,
  resolveToolLoopNudge,
} from '../../agent/tool-loop/tool-loop-runner'
import { AiAgentToolResult } from '../../agent/tool-runtime'

describe('tool-loop nudge hooks', () => {
  const runtimeContext = new AiAgentRuntimeContext('pageDesign', 'leave-page', 'leave-page')

  function createBareRegistrationOptions(): AiAgentRegistrationOptions {
    return {
      moduleId: 'demo',
      name: 'demo',
      description: 'demo',
      runtime: {
        getTools: () => [],
        executeTool: async () => AiAgentToolResult.ok({ ok: true }),
        inspect: () => ({
          status: 'ok',
          rootKinds: [],
          moduleCount: 0,
          findings: [],
        }),
        projectKnowledge: () => ({ promptSnapshot: '' }),
      },
      sessionStore: new DefaultAiAgentSessionStore(),
    }
  }

  function createBareRegistration(): AiAgentRegistration {
    return new AiAgentRegistration(createBareRegistrationOptions())
  }

  it.each(['initial', 'request', 'registration', 'sent'])('preserves dispatch boundary on cancellation at %s', async phase => {
    const controller = new AbortController()
    const options = createBareRegistrationOptions()
    const approve = async (step: string) => {
      await Promise.resolve()
      if (phase === step) controller.abort()
      return { status: 'allow' } as const
    }
    const requestApproval = vi.fn(() => approve('request'))
    const registrationApproval = vi.fn(() => approve('registration'))
    const executeTool = vi.fn(async () => {
      controller.abort()
      return AiAgentToolResult.ok({ saved: true })
    })
    const afterFunctionCall = vi.fn(() => ({ status: 'continue' } as const))
    const registration = new AiAgentRegistration({
      ...options,
      runtime: { ...options.runtime, executeTool },
      beforeFunctionCall: registrationApproval,
      afterFunctionCall,
    })
    options.sessionStore.startSession(new AiAgentRuntimeContext('demo', 'page', 'page'))
    const onToolCall = vi.fn()
    if (phase === 'initial') controller.abort()
    const result = await new AiAgentToolCallExecutor().execute({
      registration,
      scope: new AiAgentScope('demo', 'page', 'page', 'page'),
      turn: { turnId: 'turn', seq: 1, baseRevision: 0, queuedAt: '', startedAt: '', maxParallelTurns: 1 },
      round: 0,
      resolveToolName: name => name,
      call: { id: 'original', type: 'function', function: { name: 'save', arguments: '{}' } },
      request: { historyMsgs: [], signal: controller.signal, beforeFunctionCall: requestApproval, onToolCall },
      sessionStore: options.sessionStore,
    })
    const sent = phase === 'sent'
    expect(executeTool).toHaveBeenCalledTimes(sent ? 1 : 0)
    expect(afterFunctionCall).toHaveBeenCalledTimes(sent ? 1 : 0)
    expect(requestApproval).toHaveBeenCalledTimes(phase === 'initial' ? 0 : 1)
    expect(registrationApproval).toHaveBeenCalledTimes(sent || phase === 'registration' ? 1 : 0)
    expect(result?.directive.status).toBe(sent ? 'continue' : 'abort')
    expect(onToolCall).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      callId: 'original',
      result: expect.objectContaining(sent ? { ok: true } : { code: 'AI_TOOL_ABORTED_BEFORE_EXECUTION' }),
    }))
  })

  it('does not emit business nudges when registration hooks are absent', () => {
    const registration = createBareRegistration()

    expect(resolvePlanWithoutToolNudge(registration, runtimeContext)).toBeUndefined()
    expect(resolveToolLoopNudge(registration, runtimeContext, 'execution_phase')).toBeUndefined()
    expect(resolveToolLoopNudge(registration, runtimeContext, 'model_script_retry')).toBeUndefined()
  })

  it('merges generic and business plan-without-tool nudges when hook is provided', () => {
    const registration = new AiAgentRegistration({
      ...createBareRegistrationOptions(),
      toolLoopNudge: () => '立即 model_script 沿 ProjectModel 字段链执行。',
    })

    const nudge = resolvePlanWithoutToolNudge(registration, runtimeContext)
    expect(nudge).toContain('没有真实 OpenAI tool_calls')
    expect(nudge).toContain('ProjectModel')
  })

  it('returns execution-phase nudge only from registration hook', () => {
    const registration = new AiAgentRegistration({
      ...createBareRegistrationOptions(),
      toolLoopNudge: ({ reason, moduleInstanceId }) => (
        reason === 'execution_phase'
          ? `执行阶段 pageId=${moduleInstanceId}`
          : undefined
      ),
    })

    expect(resolveToolLoopNudge(registration, runtimeContext, 'execution_phase')).toBe('执行阶段 pageId=leave-page')
    expect(resolveToolLoopNudge(registration, runtimeContext, 'model_script_retry')).toBeUndefined()
  })
})
