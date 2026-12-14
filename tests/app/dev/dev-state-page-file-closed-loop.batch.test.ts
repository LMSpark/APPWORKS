import { beforeEach, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import { getAppProjectBlueprintWorkspace } from '@/platform-adapters/project/project-shell'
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

it.each(['rebind', 'undo', 'unused', 'stable', 'unavailable'])('生成期间按原场景复核工单规则 %s', async mode => {
  const entry = node('demo-node', 'Demo', 'cfg:demo?additionalScenarioIds=OTHER', 'APP-A', '工单页面')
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
    const source = (modelId: string) => JSON.stringify({scenarioId:'OTHER', tables:{
      Internal:{modelBinding:{modelId, modelName:'Orders'}, views:{default:{}}},
    }})
    const file = new ScenarioViewFile('OTHER', source('original'))
    const read = vi.spyOn(getAppProjectBlueprintWorkspace({projectId:'APP-A'}), 'getScenarioViews').mockReturnValue(file)
    if (mode === 'unavailable') read.mockImplementationOnce(() => {throw Error('场景读取失败')})
    const text = JSON.stringify([mode === 'unused' ? {type:'r-text', id:'label', props:{label:'工单'}}
      : {type:'r-table', id:'list', props:{dataViewKey:'OTHER@Orders@default'}}])
    try {
      pageDesignAiRun.run.mockImplementationOnce(async () => {
        const context = readPageDesignRunContext('orders')
        if (!context) throw Error('缺少本次工作流上下文')
        guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({fileName:'rule.json', text})
        if (mode !== 'stable') file.setText(source('replacement'))
        if (mode === 'undo') expect(file.undo()).toBe(true)
        return 'completed'
      })
      await state.runPageDesignAi({requestId:'orders', description:'工单查询'})
      expect(page.getFileText('rule.json')).toBe('[]')
      if (mode === 'unused' || mode === 'stable') {
        expect(state.pageAiReview.value[0]!.planningText).toContain('demo-node')
        expect(state.pageAiReview.value[0]!.planningText).toContain('工单页面')
        state.pageAiReview.value[0]!.decide('accept')
        expect(page.getFileText('rule.json')).toBe(text)
      } else {
        const reason = mode === 'unavailable' ? '场景读取失败' : '场景配置已变化'
        expect(state.statusMessages.value.some(message => message.text.includes(reason))).toBe(true)
        await state.saveAll()
        expect(pageFiles.files.get('demo/rule.json')).toBe('[]')
      }
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(pageFiles.upload).not.toHaveBeenCalled()
    } finally { read.mockRestore() }
  } finally { scope.stop() }
})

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
