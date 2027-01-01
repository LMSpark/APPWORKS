import {expect, it} from 'vitest'
import type {AgentWorkflowRuntimeSystemPromptCommand} from '@spark-appworks/spark-ai/agent'
import {createAppAgentWorkflowRuntimeBindings} from '@/services/ai/agent-workflow-bindings'

it('rejects a non string optional page design input before prompt interpolation', () => {
  const bindings = createAppAgentWorkflowRuntimeBindings({})
  const command = {
    editorSource: 'pageDesign',
    template: '',
    hints: [],
    input: {
      requestId: 'request-1',
      pageId: 'orders',
      description: '生成工单页面',
      effectiveDescription: '工单页面',
      scenarioId: 42,
    },
  } satisfies AgentWorkflowRuntimeSystemPromptCommand

  expect(() => bindings.systemPromptInterpolator(command)).toThrow('scenarioId')
})
