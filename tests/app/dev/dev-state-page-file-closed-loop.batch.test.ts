import { beforeEach, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { useDevState } from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import { ensureDevStateActivePageLoaded } from './dev-state-test-fixture'
import { guardPageDesignEditor } from '@/services/page-design/page-design-operation-guard'
import { readPageDesignRunContext } from '@/services/page-design/page-design-gates'
import { pageDesignAiRun, blueprintRoot, node, createBlueprintRuntimeDataSet, mockBlueprintScenarioFixture, pageFiles, resetDevStatePageFileFixture } from './dev-state-page-file-closed-loop.fixtures'

vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createDataSpaceRuntimeMock(importOriginal))
vi.mock('@/services/ai/agent-workflow-bindings', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createPageDesignWorkflowMock(importOriginal))
vi.mock('@/services/sse-events', () => ({onPageConfigChange: () => () => {}}))
vi.mock('@spark-appworks/spark-app', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createSparkAppMock())
vi.mock('@/platform-adapters/lowcode-http', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createLowcodeHttpMock())
vi.mock('@/platform-adapters/project/project-gateways', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createProjectGatewaysMock())
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createFileTransportMock())

beforeEach(resetDevStatePageFileFixture)

it.each(['changed', 'added', 'unchanged'])('全部保存只提交启动时确认的文件正文 %s', async mode => {
  const entry = node('demo-node', 'Demo', 'cfg:demo', 'APP-A', '工单页面')
  entry.source = { implGate: 'open', upstreamContractsSatisfied: true }
  const root = blueprintRoot([entry], 'APP-A')
  mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('APP-A', root).dataSet)
  const scope = effectScope(), state = scope.run(() => useDevState())!
  try {
    await state.openEditingProject({ projectId: 'APP-A' }, { force: true })
    await state.selectNode(state.treeData.value[0]!)
    state.project.replaceBlueprintTree(root, { selectedNodeId: 'demo-node' })
    pageFiles.files.set('demo/rule.json', '[]')
    pageFiles.files.set('demo/script.js', 'original')
    pageFiles.files.set('demo/style.css', 'baseline')
    await ensureDevStateActivePageLoaded(state)
    const page = state.project.getActivePage()!
    pageDesignAiRun.run.mockImplementationOnce(async () => {
      const context = readPageDesignRunContext('work-order')
      if (!context) throw new Error('缺少本次工作流上下文')
      const project = guardPageDesignEditor(state.editor, context.allowedOperations, context).project
      project.writePageFile({ fileName: 'script.js', text: 'accepted' })
      if (mode !== 'added') project.writePageFile({ fileName: 'style.css', text: 'reviewed' })
      return 'completed'
    })
    await state.runPageDesignAi({ requestId: 'work-order', description: '工单分派' })
    expect(state.pageAiReview.value).toHaveLength(mode === 'added' ? 1 : 2)
    for (const item of state.pageAiReview.value) item.decide('accept')
    expect(state.pageAiReview.value).toHaveLength(0)
    expect(pageFiles.upload).not.toHaveBeenCalled()
    pageFiles.upload.mockImplementationOnce(async command => {
      pageFiles.files.set(`${command.pageId}/${command.fileName}`, command.text)
      if (mode !== 'unchanged') page.setFileText('style.css', 'later')
    })
    await state.saveAll()
    expect(pageFiles.files.get('demo/script.js')).toBe('accepted')
    expect(pageFiles.files.get('demo/style.css')).toBe(mode === 'unchanged' ? 'reviewed' : 'baseline')
    expect(pageFiles.upload).toHaveBeenCalledTimes(mode === 'unchanged' ? 2 : 1)
    if (mode === 'unchanged') return
    expect(page.getFileText('style.css')).toBe('later')
    expect(state.hasAnyDirty.value).toBe(true)
    await state.saveAll()
    expect(pageFiles.files.get('demo/style.css')).toBe('later')
    expect(pageFiles.upload).toHaveBeenCalledTimes(2)
  } finally { scope.stop() }
})
