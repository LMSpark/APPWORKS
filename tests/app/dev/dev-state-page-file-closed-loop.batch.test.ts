import type { DataViewKey } from '@spark-appworks/spark-data'
import {sha256} from '@spark-appworks/spark-utils'
import { beforeEach, expect, expectTypeOf, it, vi } from 'vitest'
import { createApp, effectScope } from 'vue'
import { ScenarioViewFile } from '@spark-appworks/spark-project-model'
import { getAppProjectBlueprintWorkspace } from '@/platform-adapters/project/project-shell'
import { useDevState } from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import { ensureDevStateActivePageLoaded } from './dev-state-test-fixture'
import { guardPageDesignEditor } from '@/services/page-design/page-design-operation-guard'
import { readPageDesignRunContext } from '@/services/page-design/page-design-gates'
import { blueprintRuntimeTrees, pageDesignAiRun, blueprintRoot, node, createBlueprintRuntimeDataSet, mockBlueprintScenarioFixture, pageFiles, resetDevStatePageFileFixture } from './dev-state-page-file-closed-loop.fixtures'

it('页面审查确认人工稿必须传入核对过的正文，空文本不等于缺失', () => {
  type Review = ReturnType<typeof useDevState>['pageAiReview']['value'][number]
  type Inputs = Parameters<Review['decide']>
  expectTypeOf<['approve', string]>().not.toExtend<Inputs>()
  expectTypeOf<['modified']>().not.toExtend<Inputs>()
  expectTypeOf<['modified', undefined]>().not.toExtend<Inputs>()
  expectTypeOf<['modified', '']>().toExtend<Inputs>()
  expectTypeOf<['accept'] | ['reject', string]>().toExtend<Inputs>()
})

vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createDataSpaceRuntimeMock(importOriginal))
vi.mock('@/services/ai/agent-workflow-bindings', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createPageDesignWorkflowMock(importOriginal))
vi.mock('@/services/sse-events', () => ({onPageConfigChange: () => () => {}}))
vi.mock('@spark-appworks/spark-app', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createSparkAppMock())
vi.mock('@/platform-adapters/lowcode-http', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createLowcodeHttpMock())
vi.mock('@/platform-adapters/project/project-gateways', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createProjectGatewaysMock())
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createFileTransportMock())

beforeEach(resetDevStatePageFileFixture)

it.each(['rebind', 'undo', 'unused', 'stable', 'freshNode', 'foreignPlan', 'expiredPlan', 'unavailable'])('生成期间按原场景复核工单规则 %s', async mode => {
  const entry = node('demo-node', 'Demo', reviewTarget(mode), 'APP-A', '工单页面')
  if (mode === 'stable' && entry.navigation) entry.navigation = {...entry.navigation, publishInMenu:false, openMode:'modal'}
  entry.source = { implGate: 'open', upstreamContractsSatisfied: true, planningAttachmentRef: 'orders-v1.docx' }
  const root = { ...blueprintRoot([entry], 'APP-A'), source: { planningAttachmentRef: 'project-v2.docx' } }
  mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('APP-A', root).dataSet)
  const scope = effectScope(), state = scope.run(() => useDevState())!
  try {
    await state.openEditingProject({ projectId: 'APP-A' }, { force: true })
    await state.selectNode(state.treeData.value[0]!)
    state.project.replaceBlueprintTree(root, { selectedNodeId: 'demo-node' })
    pageFiles.files.set('demo/rule.json', '[]')
    pageFiles.files.set('demo/script.js', 'original')
    pageFiles.files.set('demo/style.css', 'baseline')
    let currentPlan = true
    await preparePlanningReview(state, mode, () => currentPlan)
    const page = state.project.getActivePage()!
    const source = (modelId: string) => JSON.stringify({scenarioId:'OTHER', tables:{
      Internal:{modelBinding:{modelId, modelName:'Orders'}, views:{default:{}}},
    }})
    const file = new ScenarioViewFile('OTHER', source('original'))
    const read = vi.spyOn(getAppProjectBlueprintWorkspace({projectId:'APP-A'}), 'getScenarioViews').mockReturnValue(file)
    if (mode === 'unavailable') read.mockImplementationOnce(() => {throw Error('场景读取失败')})
    const text = JSON.stringify([mode === 'unused' ? {type:'r-text', id:'label', props:{label:'工单'}}
      : {type:'r-table', id:'list', props:{dataViewKey:'OTHER@Orders@default' as DataViewKey}}])
    try {
      pageDesignAiRun.run.mockImplementationOnce(async () => {
        const context = readPageDesignRunContext('orders')
        if (!context) throw Error('缺少本次工作流上下文')
        guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({fileName:'rule.json', text})
        if (!['stable', 'freshNode', 'foreignPlan', 'expiredPlan'].includes(mode)) file.setText(source('replacement'))
        if (mode === 'undo') expect(file.undo()).toBe(true)
        return 'completed'
      })
      await state.runPageDesignAi({requestId:'orders', description:'工单查询'})
      expect(page.getFileText('rule.json')).toBe('[]')
      if (mode === 'expiredPlan') {
        state.pageAiReview.value[0]!.decide('accept')
        const original = state.capturePageAiDecisions('demo-node','demo')
        expect(await original.read()).toHaveLength(1)
        currentPlan = false
        expect(() => original.assertCurrent()).toThrow('页面人工决定已变化')
        expect(await state.capturePageAiDecisions('demo-node','demo').read()).toEqual([])
      } else if (['unused', 'stable', 'freshNode', 'foreignPlan'].includes(mode)) {
        expect(state.pageAiReview.value[0]!.planningText).toContain('demo-node')
        await expectPlanningEvidence(state.pageAiReview.value[0]!.planningText, mode)
        await checkRuleDecision(state, file, {mode, replacement:source('changed-after-review')})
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

it.each(['hiddenSingle','hiddenAll','hiddenRun','hiddenPage','hiddenName','hiddenKey','hiddenVersion','failedKey','revokeDuring','failedHuman','failedRetyped','failedSingle','failedAll','multiSwitch','switchCopy','switchHuman','treeCopy','treeHuman','copyAccept', 'copyReject', 'emptyDraft', 'unexpectedDecision', 'accept', 'reject', 'modified', 'stale', 'deniedDuringRun', 'deniedDuringReview', 'failed', 'aborted', 'humanAfterFailure', 'multi', 'changedPrompt', 'modifiedPrompt', 'modifiedNode', 'rebound', 'newVersion', 'newAttachment', 'duringPrompt', 'duringHuman', 'latePrompt', 'deliveryPrompt', 'retyped', 'retypedFailure','reloadDuring','reloadReview','detachReview','reattachReview','sameReview',
  'projectRestored','ancestorRestored','attachmentRestored','invocationRestored'])('按原请求审查页面文件草稿 %s', async mode => {
  const pageNode=node('demo-node','Demo','cfg:demo','APP-A','AI planning')
  pageNode.source={implGate:'open',upstreamContractsSatisfied:true}
  const root=blueprintRoot([pageNode,node('other-node','Other','cfg:other','APP-A','Other planning')],'APP-A')
  blueprintRuntimeTrees.set('APP-A',root)
  const fixture=createBlueprintRuntimeDataSet('APP-A',root)
  mockBlueprintScenarioFixture(fixture.dataSet,()=>createBlueprintRuntimeDataSet('APP-A',root).dataSet)
  const scope=effectScope(),state=scope.run(()=>useDevState())!
  try{
    await state.openEditingProject({projectId:'APP-A'},{force:true})
    await state.selectNode(state.treeData.value[0]!)
    state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
    pageFiles.files.set('demo/rule.json','[]');pageFiles.files.set('demo/pagedata.json','{"dataSetName":"TestDS","tables":{}}')
    pageFiles.files.set('demo/script.js','baseline');pageFiles.files.set('demo/style.css','')
    await ensureDevStateActivePageLoaded(state)
    const tool = state.project.openPageDesign('demo')
    tool.setFileText('script.js','original draft')
    let current = true
    let wroteCandidate = false
    const lateWrite = vi.fn()
    pageDesignAiRun.run.mockImplementationOnce(async () => {
      const context = readPageDesignRunContext('review')
      if (!context) throw new Error('缺少运行上下文')
      if (mode === 'revokeDuring') {
        const view = await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js'})
        const read = view.fieldAccess.bind(view)
        vi.spyOn(view,'fieldAccess').mockImplementation((row,field) =>
          field === 'versionId' ? {...read(row,field),read:'masked'} : read(row,field))
      }
      const toolCall = {toolName:'model_script',turnId:'turn-demo',round:2,callId:'edit-script'}
      guardPageDesignEditor(state.editor, context.allowedOperations, {...context, toolCall})
        .project.writePageFile({fileName:'script.js',text:'proposal'})
      wroteCandidate = true
      if (mode === 'reloadDuring') {
        await state.loadPageToolFileDataView({pageId:'demo',fileName:'script.js',discardPending:true,forceReload:true})
        tool.setFileText('script.js','original draft')
      }
      if (mode === 'retyped' || mode === 'retypedFailure') {
        tool.setFileText('script.js','baseline')
        tool.setFileText('script.js','proposal')
        if (mode === 'retypedFailure') throw Error('模型中断')
      }
      if (mode === 'duringPrompt' || mode === 'duringHuman' || mode === 'latePrompt') {
        if (mode === 'duringHuman') tool.setFileText('script.js','human')
        if (mode === 'latePrompt') queueMicrotask(() => { current = false })
        else {
          current = false
          guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({
            fileName:'style.css',text:'.stale {}',
          })
          lateWrite()
        }
      }
      if (mode === 'multi' || mode === 'multiSwitch') {
        guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({
          fileName:'style.css',text:'.candidate { color: red }',
        })
      }
      if (mode === 'deniedDuringRun') await state.selectNode(state.treeData.value[1]!)
      if (mode === 'humanAfterFailure') tool.setFileText('script.js','human')
      if (mode === 'failed' || mode === 'humanAfterFailure') throw new Error('模型中断')
      if (mode === 'aborted') return 'aborted'
      return 'completed'
    })
    await state.runPageDesignAi({requestId:'review',description:'派工'}, () =>
      current && !(mode === 'deliveryPrompt' && wroteCandidate && !readPageDesignRunContext('review')))
    if (mode === 'duringPrompt' || mode === 'duringHuman' || mode === 'latePrompt' || mode === 'deliveryPrompt') {
      expect(lateWrite).not.toHaveBeenCalled()
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(state.statusMessages.value.some(item=>item.text.includes('需求已变化'))).toBe(true)
      const expected = mode === 'duringHuman' ? 'human' : 'original draft'
      expect(tool.getFileText('script.js')).toBe(expected)
      expect(tool.getFileText('style.css')).toBe('')
      await state.saveAll()
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      expect(pageFiles.files.get('demo/script.js')).toBe(expected)
      return
    }
    if (mode === 'retyped' || mode === 'retypedFailure') {
      expect(tool.getFileText('script.js')).toBe('proposal')
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(state.pageAiReview.value).toHaveLength(mode === 'retyped' ? 1 : 0)
      if (mode === 'retyped') {
        state.project.selectNode(null)
        expect(state.pageAiReview.value).toHaveLength(0)
        expect(tool.getFileText('script.js')).toBe('proposal')
      }
      return
    }
    if (mode === 'reloadDuring' || mode === 'revokeDuring') {
      expect(wroteCandidate).toBe(mode === 'reloadDuring')
      if (mode === 'revokeDuring') expect(state.statusMessages.value.map(item => item.text).join(' ')).toContain('PAGE_TOOL_FILE_VIEW_ROW')
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(state.hasUnresolvedPageAiFiles('demo')).toBe(false)
      expect(tool.getFileText('script.js')).toBe('original draft')
      expect(pageFiles.upload).not.toHaveBeenCalled()
      return
    }
    const promptChanged = mode === 'changedPrompt' || mode === 'modifiedPrompt'
    if (promptChanged || ['modifiedNode', 'rebound', 'newVersion', 'newAttachment'].includes(mode)) {
      const item = state.pageAiReview.value[0]!
      const modified = mode === 'modifiedPrompt' || mode === 'modifiedNode'
      if (modified) tool.setFileText('script.js', 'human')
      if (promptChanged) current = false
      else {
        const entry = state.project.findNodeById('demo-node')!
        const data = entry.toNodeData()
        const key = mode === 'newAttachment' ? 'planningAttachmentRef' : 'VersionId'
        entry.applyBlueprintPatch(mode === 'rebound'
          ? { ...data, dataSpace: { scenarioId: 'other', models: [] } }
          : { ...data, source: { ...data.source, [key]: 'changed' } })
      }
      if (modified) item.decide('modified', 'human')
      else item.decide('accept')
      expect(tool.getFileText('script.js')).toBe(modified ? 'human' : 'original draft')
      expect(item.description).toBe('派工')
      expect(item.validation).toContain('未执行')
      expect(state.pageAiReview.value).toEqual([item])
      const reason = promptChanged ? '需求已变化' : 'PAGE_DESIGN_NODE_CHANGED'
      expect(state.statusMessages.value.some(message => message.text.includes(reason))).toBe(true)
      if (modified) {
        await expect(state.savePageToolFile({pageId:'demo', fileName:'script.js'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
        tool.setFileText('script.js', 'later draft')
        item.decide('reject', 'human')
        expect(state.pageAiReview.value).toEqual([item])
        item.decide('reject', 'later draft')
        expect(tool.getFileText('script.js')).toBe('later draft')
        expect(state.statusMessages.value.some(message => message.text.includes('拒绝候选，保留人工稿'))).toBe(true)
      } else item.decide('reject')
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      return
    }
    if (mode === 'failed' || mode === 'aborted' || mode === 'humanAfterFailure') {
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      await state.saveAll()
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      expect(pageFiles.files.get('demo/script.js')).toBe(mode === 'humanAfterFailure' ? 'human' : 'original draft')
      return
    }
    if (mode === 'multi' || mode === 'multiSwitch') {
      const script = state.pageAiReview.value.find(item => item.name === 'script.js')!
      const style = state.pageAiReview.value.find(item => item.name === 'style.css')!
      expect(state.pageAiReview.value).toHaveLength(2)
      expect(script.sourceText).toContain('edit-script')
      expect(style.sourceText).not.toContain('edit-script')
      script.decide('accept')
      expect(state.pageAiReview.value).toEqual([style])
      if (mode === 'multiSwitch') {
        tool.setFileText('style.css',style.proposed)
        state.project.selectNode(null)
        expect(state.pageAiReview.value).toHaveLength(0)
        expect(tool.getFileText('style.css')).toBe(style.before)
        await state.saveAll()
        expect(pageFiles.files.get('demo/script.js')).toBe(script.proposed)
        expect(pageFiles.files.get('demo/style.css')).toBe(style.before)
        return
      }
      await state.savePageToolFile({pageId:'demo',fileName:'script.js'})
      expect(pageFiles.files.get('demo/script.js')).toBe('proposal')
      expect(pageFiles.files.get('demo/style.css')).toBe('')
      await state.saveAll()
      expect(state.pageAiReview.value).toEqual([style])
      expect(await state.saveNodeChanges()).toBe(false)
      expect(state.pageAiReview.value).toEqual([style])
      await expect(state.savePageToolFile({pageId:'demo',fileName:'style.css'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      style.decide('reject')
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(tool.getFileText('style.css')).toBe('')
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      return
    }
    if (mode === 'deniedDuringReview') await state.selectNode(state.treeData.value[1]!)
    expect(state.project.readBlueprintProjection().selectedNodeId).toBe('demo-node')
    expect(state.pageAiReview.value).toHaveLength(1)
    const review = state.pageAiReview.value[0]!
    expect(review).toMatchObject({requestId:'review',nodeId:'demo-node',name:'script.js',before:'original draft',proposed:'proposal'})
    expect(review.sourceText).toContain('page-original')
    expect(review.sourceText).toContain('pages')
    expect(review.sourceText).toContain('turn-demo')
    expect(review.sourceText).toContain('edit-script')
    expect(tool.getFileText('script.js')).toBe('original draft')
    await expect(state.savePageToolFile({pageId:'demo',fileName:'script.js'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
    if (mode === 'reloadReview' || mode === 'detachReview' || mode === 'reattachReview' || mode === 'sameReview') {
      const target = {pageId:'demo',fileName:'script.js' as const}
      const view = await state.loadPageToolFileDataView(target)
      if (mode === 'sameReview') {
        expect(review.readDraft()).toBe('original draft')
        review.decide('accept')
        expect(tool.getFileText('script.js')).toBe('proposal')
      } else {
        if (mode === 'reloadReview') await state.loadPageToolFileDataView({...target,discardPending:true,forceReload:true})
        else {
          view.discardPendingChanges()
          tool.unbindCleanFileDataViews()
          if (mode === 'reattachReview') {
            expect(await state.loadPageToolFileDataView(target)).toBe(view)
            tool.setFileText('script.js',review.proposed)
          }
        }
        state.notifyExternalDataViewChanged()
        expect(review.readDraft()).toBeUndefined()
        expect(state.pageAiReview.value).toHaveLength(0)
        expect(state.hasUnresolvedPageAiFiles('demo')).toBe(false)
        if (mode === 'reattachReview') {
          review.decide('reject',review.proposed)
          state.project.selectNode(null)
          expect(tool.getFileText('script.js')).toBe(review.proposed)
          expect(pageFiles.upload).not.toHaveBeenCalled()
          return
        }
        review.decide('accept','baseline')
        expect(tool.getFileText('script.js')).toBe('baseline')
      }
      expect(pageFiles.upload).not.toHaveBeenCalled()
      return
    }
    if (mode.startsWith('hidden')) {
      const target = {pageId:'demo',fileName:'script.js' as const}
      const view = await state.loadPageToolFileDataView(target)
      tool.setFileText('script.js',review.proposed)
      const read = view.fieldAccess.bind(view)
      const fields: Record<string,string> = {hiddenKey:'fileKey',hiddenVersion:'versionId',hiddenPage:'pageId',hiddenName:'fileName'}
      const hiddenField = fields[mode] ?? 'text'
      const hide = vi.spyOn(view,'fieldAccess').mockImplementation((row,field) =>
        field === hiddenField ? {...read(row,field),read:mode === 'hiddenAll' ? 'masked' : 'invisible'} : read(row,field))
      state.notifyExternalDataViewChanged()
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(review.readDraft()).toBeUndefined()
      expect(state.hasUnresolvedPageAiFiles('demo')).toBe(true)
      expect(state.hasUnresolvedPageAiFiles('other')).toBe(false)
      review.decide('accept',review.proposed)
      hide.mockRestore()
      // 权限恢复和界面刷新之间仍是原次待审稿。
      if (mode === 'hiddenSingle') await expect(state.savePageToolFile(target)).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      else if (mode === 'hiddenAll') await state.saveAll()
      else await state.runPageDesignAi({requestId:'next',description:'重新派工'})
      expect(pageFiles.upload).not.toHaveBeenCalled()
      state.notifyExternalDataViewChanged()
      expect(state.pageAiReview.value[0]).toBe(review)
      review.decide('reject',review.proposed)
      expect(state.hasUnresolvedPageAiFiles('demo')).toBe(false)
      expect(tool.getFileText('script.js')).toBe('original draft')
      await state.savePageToolFile(target)
      expect(pageFiles.files.get('demo/script.js')).toBe('original draft')
      return
    }
    if (mode === 'failedKey' || mode === 'failedSingle' || mode === 'failedAll' || mode === 'failedHuman' || mode === 'failedRetyped') {
      const target = {pageId:'demo',fileName:'script.js' as const}
      const view = await state.loadPageToolFileDataView(target)
      tool.setFileText('script.js',review.proposed)
      const read = view.fieldAccess.bind(view)
      const deny = vi.spyOn(view,'fieldAccess').mockImplementation((row,field) => {
        const access = read(row,field)
        if (mode === 'failedKey') return field === 'fileKey' ? {...access,read:'masked'} : access
        return field === 'text' ? {...access,write:'denied'} : access
      })
      state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      await expect(state.savePageToolFile(target)).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      deny.mockRestore()
      expect(tool.getFileText('script.js')).toBe(review.proposed)
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(state.hasUnresolvedPageAiFiles('demo')).toBe(true)
      if (mode === 'failedRetyped') {
        tool.setFileText('script.js','baseline')
        tool.setFileText('script.js',review.proposed)
        await state.savePageToolFile(target)
        expect(pageFiles.files.get('demo/script.js')).toBe(review.proposed)
        expect(pageFiles.upload).toHaveBeenCalledOnce()
        return
      }
      if (mode === 'failedSingle' || mode === 'failedKey') await expect(state.savePageToolFile(target)).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      else if (mode === 'failedAll') await state.saveAll()
      expect(pageFiles.upload).not.toHaveBeenCalled()
      if (mode !== 'failedHuman') expect(tool.getFileText('script.js')).toBe('original draft')
      tool.setFileText('script.js','new human draft')
      await state.saveAll()
      expect(state.hasUnresolvedPageAiFiles('demo')).toBe(false)
      expect(pageFiles.files.get('demo/script.js')).toBe('new human draft')
      return
    }
    if (mode.startsWith('switch') || mode.startsWith('tree')) {
      const human = mode.endsWith('Human')
      tool.setFileText('script.js', human ? 'human' : review.proposed)
      if (mode.startsWith('switch')) state.project.selectNode(null)
      else state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
      expect(state.pageAiReview.value).toHaveLength(0)
      review.decide('accept', review.proposed)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      await state.saveAll()
      expect(pageFiles.files.get('demo/script.js')).toBe(human ? 'human' : 'original draft')
      return
    }
    if (mode === 'unexpectedDecision') {
      for (const invalid of ['approve', 'toString', ['accept'], null]) {
        Reflect.apply(review.decide, review, [invalid, review.before])
      }
      expect(state.pageAiReview.value).toEqual([review])
      await expect(state.savePageToolFile({pageId:'demo',fileName:'script.js'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(tool.getFileText('script.js')).toBe(review.before)
      review.decide('reject', review.before)
      expect(state.pageAiReview.value).toHaveLength(0)
      return
    }
    if (mode === 'emptyDraft') {
      tool.setFileText('script.js', '')
      Reflect.apply(review.decide, review, ['modified'])
      expect(state.pageAiReview.value).toEqual([review])
      expect(review.readDraft()).toBe('')
      await expect(state.savePageToolFile({pageId:'demo',fileName:'script.js'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      expect(pageFiles.upload).not.toHaveBeenCalled()
      review.decide('modified', '')
      expect(state.pageAiReview.value).toHaveLength(0)
      const basis = await state.capturePageAiDecisions('demo-node', 'demo').read()
      expect(basis).toMatchObject([{requestId:'review',fileName:'script.js',decision:'modified',decidedHash:await sha256('')}])
      await state.saveAll()
      expect(pageFiles.upload).toHaveBeenCalledOnce()
      expect(pageFiles.files.get('demo/script.js')).toBe('')
      return
    }
    if (mode === 'copyAccept' || mode === 'copyReject') {
      tool.setFileText('script.js', review.proposed)
      review.decide('modified', review.proposed)
      expect(state.pageAiReview.value).toEqual([review])
      review.decide('reject', review.before)
      expect(state.pageAiReview.value).toEqual([review])
      await expect(state.savePageToolFile({pageId:'demo',fileName:'script.js'})).rejects.toThrow('PAGE_AI_REVIEW_PENDING')
      review.decide(mode === 'copyAccept' ? 'accept' : 'reject', review.proposed)
      expect(state.pageAiReview.value).toHaveLength(0)
      expect(pageFiles.upload).not.toHaveBeenCalled()
      await state.saveAll()
      expect(pageFiles.files.get('demo/script.js')).toBe(mode === 'copyAccept' ? 'proposal' : 'original draft')
      return
    }
    if (['projectRestored','ancestorRestored','attachmentRestored','invocationRestored'].includes(mode)) {
      review.decide('accept')
      const project = state.project
      const publication = state.capturePageAiDecisions('demo-node','demo')
      const original = await publication.read()
      expect(original).toMatchObject([{requestId:'review',decision:'accept'}])
      const other = project.findNodeById('other-node')!
      const sibling = other.toNodeData()
      other.applyBlueprintPatch({...sibling, capability:{...sibling.capability,description:'独立任务'}})
      project.replaceBlueprintTree(root, {selectedNodeId:'demo-node'})
      expect(await publication.read()).toEqual(original)
      if (mode === 'projectRestored') {
        const ref = project.projectInfo.planningAttachmentRef
        project.replaceProjectInfo({planningAttachmentRef:'new.docx'})
        project.replaceProjectInfo({planningAttachmentRef:ref})
      } else {
        const entry = mode === 'ancestorRestored' ? project.rootNode! : project.findNodeById('demo-node')!
        const data = entry.toNodeData()
        if (mode === 'invocationRestored') entry.applyBlueprintPatch({...data,dataSpace:{scenarioId:'OTHER',models:[]}})
        else entry.applyBlueprintPatch({...data,source:{...data.source,planningAttachmentRef:'new.docx'}})
        entry.applyBlueprintPatch(data)
      }
      // 期间没有读取决定。发布准备与新读取都不能复用旧修订。
      await expect(publication.read()).rejects.toThrow('页面人工决定已变化')
      expect(await state.capturePageAiDecisions('demo-node','demo').read()).toEqual([])
      expect(tool.getFileText('script.js')).toBe('proposal')
      expect(pageFiles.upload).not.toHaveBeenCalled()
      return
    }
    const beforeDecision = state.capturePageAiDecisions('demo-node','demo')
    const other = state.capturePageAiDecisions('other-node','demo')
    if (mode === 'modified') tool.setFileText('script.js','human')
    if (mode === 'stale') state.project.selectNode(null)
    review.decide(mode === 'accept' ? 'accept' : 'reject')
    if (mode === 'modified') {
      expect(state.pageAiReview.value).toHaveLength(1)
      tool.setFileText('script.js','new draft')
      review.decide('modified', 'human')
      expect(state.pageAiReview.value).toEqual([review])
      expect(pageFiles.upload).not.toHaveBeenCalled()
      expect(review.readDraft()).toBe('new draft')
      review.decide('modified', 'new draft')
    }
    expect(state.pageAiReview.value).toHaveLength(0)
    review.decide('reject')
    const decisions = state.statusMessages.value.filter(item => item.text.includes('请求 review') && item.text.includes('page-original'))
    expect(decisions).toHaveLength(mode === 'stale' ? 0 : 1)
    const expected = mode === 'accept' ? 'proposal' : mode === 'modified' ? 'new draft' : 'original draft'
    expect(tool.getFileText('script.js')).toBe(expected)
    expect(pageFiles.upload).not.toHaveBeenCalled()
    if (mode !== 'stale') {
      expect(beforeDecision.assertCurrent).toThrow('人工决定已变化')
      await expect(beforeDecision.read()).rejects.toThrow('人工决定已变化')
      expect(other.assertCurrent).not.toThrow()
    }
    const basis = await state.capturePageAiDecisions('demo-node','demo').read()
    expect(await state.capturePageAiDecisions('other-node','demo').read()).toEqual([])
    expect(await state.capturePageAiDecisions('demo-node','other').read()).toEqual([])
    if (mode === 'stale') expect(basis).toEqual([])
    else expect(basis).toMatchObject([{requestId:'review',fileName:'script.js',decision:mode === 'accept' || mode === 'modified' ? mode : 'reject',
      beforeHash:await sha256('original draft'), candidateHash:await sha256('proposal'), decidedHash:await sha256(expected),
      sourceText:review.sourceText, requestHash:await sha256(JSON.stringify([review.description,review.planningText,review.sourceText]))}])
    if (mode === 'modified') {
      pageDesignAiRun.run.mockImplementationOnce(async () => {
        const context = readPageDesignRunContext('style-only')
        if (!context) throw new Error('缺少样式运行上下文')
        guardPageDesignEditor(state.editor, context.allowedOperations, context).project.writePageFile({fileName:'style.css',text:'.orders {}'})
        return 'completed'
      })
      await state.runPageDesignAi({requestId:'style-only',description:'仅调整工单样式'})
      const [style] = state.pageAiReview.value
      expect(style?.name).toBe('style.css')
      style?.decide('accept')
      review.decide('accept', 'new draft')
      expect(tool.getFileText('script.js')).toBe('new draft')
      const actual = await state.capturePageAiDecisions('demo-node','demo').read()
      expect(actual).toHaveLength(2)
      expect(actual).toContainEqual(basis[0])
      expect(actual).toContainEqual(expect.objectContaining({
        requestId:'style-only',fileName:'style.css',beforeHash:await sha256(''),decidedHash:await sha256('.orders {}'),
      }))
    }
    if (mode !== 'stale') {
      await state.saveAll()
      expect(pageFiles.upload).toHaveBeenCalledTimes(mode === 'modified' ? 2 : 1)
      if (mode === 'modified') expect(pageFiles.files.get('demo/style.css')).toBe('.orders {}')
      expect(pageFiles.files.get('demo/script.js')).toBe(expected)
      if (mode === 'accept' || mode === 'reject' || mode === 'modified') {
        const prior = state.capturePageAiDecisions('demo-node','demo')
        const records = await prior.read()
        expect(records.length).toBe(mode === 'modified' ? 2 : 1)
        state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
        expect(await prior.read()).toEqual(records)
        const entry = state.project.findNodeById('demo-node')!
        const data = entry.toNodeData()
        const field = mode === 'accept' ? 'planningAttachmentRef' : 'VersionId'
        entry.applyBlueprintPatch({...data, source: {...data.source, [field]: 'changed-after-review'}})
        expect(prior.assertCurrent).toThrow('页面人工决定已变化')
        await expect(prior.read()).rejects.toThrow('页面人工决定已变化')
        expect(await state.capturePageAiDecisions('demo-node','demo').read()).toEqual([])
        entry.applyBlueprintPatch(data)
        expect(await state.capturePageAiDecisions('demo-node','demo').read()).toEqual([])
        state.project.replaceBlueprintTree(blueprintRoot([], 'APP-A'))
        state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
        expect(prior.assertCurrent).toThrow('页面人工决定已变化')
        await expect(prior.read()).rejects.toThrow('页面人工决定已变化')
        expect(await state.capturePageAiDecisions('demo-node','demo').read()).toEqual([])
      }
    }
  } finally { scope.stop() }
})

async function expectPlanningEvidence(text: string, mode: string) {
  for (const id of ['plan-request', 'plan-candidate', 'plan-definition', '原工单需求', 'initial-project.docx']) {
    expect(text.includes(id)).toBe(mode === 'stable' || mode === 'freshNode')
  }
  expect(text).not.toContain('其他材料')
  expect(text.includes('本轮策划输入未包含该节点')).toBe(mode === 'freshNode')
  for (const item of ['原工单查询', 'initial-orders.docx', '原节点标题', '原场景 desk']) {
    expect(text.includes(item)).toBe(mode === 'stable')
  }
  expect(text).toContain('应用 APP-A · 页面工具 demo')
  expect(text).toContain('主场景 未声明 · 附加场景 OTHER')
  expect(text).toContain('工单页面')
  expect(text).toContain('项目需求')
  expect(text).toContain(`节点调用 SHA-256 ${await sha256(reviewTarget(mode))}`)
  expect(text).toContain(mode === 'stable' ? '隐藏任务 · 打开方式 modal' : '菜单候选')
  expect(text).toContain(mode === 'stable' ? 'OTHER · limit=0，editable=false，title=空字符串，owner=null，note=文本' : '未声明场景参数')
  expect(text).not.toContain('内部工单内容')
  expect(text).toContain('project-v2.docx')
  expect(text).toContain('orders-v1.docx')
  expect(text).toContain('附件正文版本未核验')
}

async function preparePlanningReview(state: ReturnType<typeof useDevState>, mode: string, matches: () => boolean) {
  await ensureDevStateActivePageLoaded(state)
  if (!['unused', 'stable', 'freshNode', 'foreignPlan', 'expiredPlan'].includes(mode)) return
  const runner = await import('@/services/project-planning/project-planning-ai-runner')
  const { buildProjectPlanningAgentInput } = await import('@/services/project-planning/project-planning-agent-workflow-binding')
  const run = vi.spyOn(runner, 'runProjectPlanningAiSession').mockImplementation(async command => ({
    input: {
      ...buildProjectPlanningAgentInput(command.editor.project, command),
      ...(mode === 'foreignPlan' ? { projectScopeKey: 'other' } : {}),
      requirement: '原工单需求', planningAttachmentRef: 'initial-project.docx',
      blueprintNodes: [
        { nodeId: mode === 'freshNode' ? 'prior' : 'demo-node', title: '原节点标题', kind: 'page',
          requirement: '原工单查询', scenarioId: 'desk', planningAttachmentRef: 'initial-orders.docx' },
        { nodeId: 'other', title: 'other', kind: 'page', requirement: '其他材料' },
      ],
    },
    requestId: 'plan-request', candidateId: 'plan-candidate',
    definitionSource: { directoryKey: 'planning', workflowId: 'plan', designId: 'plan', designSchema: 1, sha256: 'plan-definition' },
    savedBlueprint: true, sawToolCall: true, blueprintDirty: false,
    matchesConfirmedPlan: (project, id) => matches() && mode !== 'unused' && project === command.editor.project && (id === 'demo-node' || id === project.rootNode?.id),
  }))
  try {
    state.openProjectPlanningDocumentImportDialog()
    await state.runProjectPlanningDocumentImportAi()
    expect(run).toHaveBeenCalledOnce()
    const feedback = state.planningFeedback.value
    if (mode === 'unused' || mode === 'foreignPlan') {
      expect(feedback).toMatchObject({type:'warning',requiresReopen:true})
      expect(feedback?.text).toContain('请求 plan-request · 候选 plan-candidate')
      expect(feedback?.text).toContain(mode === 'unused' ? '原蓝图已确认保存' : '应用归属不一致')
      expect(feedback?.text).toContain('勿重复提交')
      expect(state.projectPlanningDocumentImportDialogVisible.value).toBe(true)
      await state.runProjectPlanningDocumentImportAi()
      expect(run).toHaveBeenCalledOnce()
      expect(state.planningFeedback.value).toBe(feedback)
      state.closeProjectPlanningDocumentImportDialog()
    } else expect(feedback?.type, feedback?.text).toBe('success')
  } finally { run.mockRestore() }
}

function reviewTarget(mode: string) {
  const base = 'cfg:demo?additionalScenarioIds=OTHER'
  const inputs = {OTHER:{limit:0,editable:false,title:'',owner:null,note:'内部工单内容'}}
  return mode === 'stable' ? `${base}&scenarioInputs=${encodeURIComponent(JSON.stringify(inputs))}` : base
}

it('保留待识别节点但只向隐藏工单任务交付同一工具',async()=>{
  const draft = {...node('draft','未识别','cfg:demo','APP-A'),kind:'unknown' as const}
  const hidden = node('real','隐藏工单','cfg:demo','APP-A')
  hidden.navigation = {...hidden.navigation!,publishInMenu:false}
  const root = blueprintRoot([draft,hidden],'APP-A')
  mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('APP-A',root).dataSet)
  const scope = effectScope(), state = scope.run(()=>useDevState())!
  try {
    await state.openEditingProject({projectId:'APP-A'},{force:true})
    state.project.replaceBlueprintTree(root,{selectedNodeId:'draft'})
    expect(state.selectedNode.value?.kind).toBe('unknown')
    expect(state.pageList.value.map(item=>item.nodeId)).toEqual(['real'])
    expect(state.project.getActivePage()).toBeFalsy()
  } finally {scope.stop()}
})

it.each(['pageId', 'fileName', 'fileKey', 'versionId', 'wrongVersion', 'wrongKey', 'duringStyle'])('AI 生成前原文件 %s 不可读或身份错误时不启动模型', async hidden => {
  const entry = node('demo-node', 'Demo', 'cfg:demo', 'APP-A', '工单页面')
  entry.source = {implGate: 'open', upstreamContractsSatisfied: true}
  const root = blueprintRoot([entry], 'APP-A')
  mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('APP-A', root).dataSet)
  const scope = effectScope(), state = scope.run(() => useDevState())!
  try {
    await state.openEditingProject({projectId: 'APP-A'}, {force: true})
    await state.selectNode(state.treeData.value[0]!)
    state.project.replaceBlueprintTree(root, {selectedNodeId: 'demo-node'})
    pageFiles.files.set('demo/rule.json', '[]')
    pageFiles.files.set('demo/script.js', 'baseline')
    pageFiles.files.set('demo/style.css', '')
    await ensureDevStateActivePageLoaded(state)
    let revoked = false
    if (hidden === 'duringStyle') {
      const style = await state.loadPageToolFileDataView({pageId: 'demo', fileName: 'style.css'})
      const access = style.fieldAccess.bind(style)
      vi.spyOn(style, 'fieldAccess').mockImplementation((row, field) => {
        if (field === 'pageId') revoked = true
        return access(row, field)
      })
    }
    const view = await state.loadPageToolFileDataView({pageId: 'demo', fileName: 'script.js'})
    const page = state.project.getActivePage()!
    if (hidden === 'wrongVersion') view.currentRow!['versionId'] = 'published'
    if (hidden === 'wrongKey') view.currentRow!['fileKey'] = 'foreign'
    const read = view.fieldAccess.bind(view)
    vi.spyOn(view, 'fieldAccess').mockImplementation((row, field) =>
      field === hidden || (revoked && field === 'pageId') ? {...read(row, field), read: 'masked'} : read(row, field))
    await state.runPageDesignAi({requestId: 'masked-input', description: '生成工单页面'})
    expect(pageDesignAiRun.run).not.toHaveBeenCalled()
    expect(state.pageAiReview.value).toHaveLength(0)
    expect(pageFiles.upload).not.toHaveBeenCalled()
    const error = hidden === 'wrongKey' ? 'PAGE_TOOL_FILE_FIELD_HIDDEN'
      : hidden === 'wrongVersion' ? 'PAGE_TOOL_FILE_VIEW_IDENTITY' : 'PAGE_TOOL_FILE_VIEW_ROW'
    expect(state.statusMessages.value.map(item => item.text).join(' ')).toContain(error)
    if (hidden !== 'wrongVersion') {
      page.unbindCleanFileDataViews()
      expect(() => page.getFileText('script.js')).toThrow('PAGE_TOOL_FILE_FIELD_HIDDEN')
    }
    scope.stop()
    expect(view.destroyed).toBe(true)
    expect(state.blueprintWorkspaceDataView.value).toBeUndefined()
    expect(() => page.getFileText('script.js')).toThrow('PAGE_TOOL_FILE_FIELD_HIDDEN')
    expect(pageFiles.upload).not.toHaveBeenCalled()
  } finally {scope.stop()}
})

it.each(['local','foreign','absent','withdrawn','modified','replaced','pinned','retired'])('checks the original host registry for AI page rules %s',async mode=>{
  const {Spark}=await import('@spark-appworks/spark-component')
  const app=createApp({})
  const registry=Spark.createRegistry()
  const type='r-text'
  const builtin=Spark.getRegistry().get(type)!
  const globalVersion=builtin.meta?.['componentVersion']
  expect(typeof globalVersion).toBe('string')
  const pinned=mode==='pinned'||mode==='retired'
  if(pinned)registry.register(type,builtin.component,{componentVersion:globalVersion})
  registry.register(type,builtin.component,{componentVersion:'host-selected'},{pinnedOnly:pinned})
  if(mode!=='absent')app.use(Spark.createPlugin({registry}))
  const entry=node('demo-node','Demo','cfg:demo','APP-A','工单页面')
  entry.source={implGate:'open',upstreamContractsSatisfied:true}
  const root=blueprintRoot([entry],'APP-A')
  mockBlueprintScenarioFixture(createBlueprintRuntimeDataSet('APP-A',root).dataSet)
  const scope=effectScope(),state=app.runWithContext(()=>scope.run(()=>useDevState())!)
  try{
    await state.openEditingProject({projectId:'APP-A'},{force:true})
    await state.selectNode(state.treeData.value[0]!)
    state.project.replaceBlueprintTree(root,{selectedNodeId:'demo-node'})
    pageFiles.files.set('demo/rule.json','[]')
    pageFiles.files.set('demo/script.js','')
    pageFiles.files.set('demo/style.css','')
    await ensureDevStateActivePageLoaded(state)
    const page=state.project.getActivePage()!
    const rule=(version:unknown)=>JSON.stringify([{type,id:'label',props:{label:'工单',requiredComponentVersion:version}}])
    const denied=mode==='foreign'||mode==='absent'
    const text=rule(denied?globalVersion:'host-selected')
    pageDesignAiRun.run.mockImplementationOnce(async()=>{
      const context=readPageDesignRunContext('host-choice')
      if(!context)throw Error('缺少本次工作流上下文')
      guardPageDesignEditor(state.editor,context.allowedOperations,context).project.writePageFile({fileName:'rule.json',text})
      return 'completed'
    })
    await state.runPageDesignAi({requestId:'host-choice',description:'工单标签'})
    const messages=()=>state.statusMessages.value.map(item=>item.text).join(' ')
    expect(page.getFileText('rule.json')).toBe('[]')
    expect(state.pageAiReview.value.length,messages()).toBe(denied?0:1)
    if(denied){
      expect(messages()).toContain(mode==='absent'?'未登记的标准组件':'组件版本不匹配')
    }else{
      const review=state.pageAiReview.value[0]!
      if(mode==='withdrawn'||mode==='replaced')registry.unregister(type)
      if(mode==='retired')registry.unregister(type,'host-selected')
      if(mode==='replaced')registry.register(type,builtin.component,{componentVersion:globalVersion})
      if(mode==='modified')page.setFileText('rule.json',rule(globalVersion))
      if(mode==='modified')review.decide('modified',rule(globalVersion))
      else review.decide('accept')
      if(mode==='local'||mode==='pinned'){
        const reviewBasis = state.capturePageAiDecisions('demo-node','demo')
        expect(await reviewBasis.read()).toHaveLength(1)
        if (pinned) registry.unregister(type,'host-selected')
        else registry.unregister(type)
        expect(() => reviewBasis.assertCurrent()).toThrow('页面人工决定已变化')
        expect(await state.capturePageAiDecisions('demo-node','demo').read()).toEqual([])
        expect(page.getFileText('rule.json')).toBe(text)
        expect(state.pageAiReview.value).toHaveLength(0)
      }else{
        expect(state.pageAiReview.value[0]).toBe(review)
        expect(messages()).toContain(mode==='withdrawn'?'未登记的标准组件':'组件版本不匹配')
        expect(page.getFileText('rule.json')).toBe(mode==='modified'?rule(globalVersion):'[]')
        if(mode==='withdrawn'){
          registry.register(type,builtin.component,{componentVersion:'host-selected'})
          review.decide('accept')
          expect(page.getFileText('rule.json')).toBe(text)
          expect(state.pageAiReview.value).toHaveLength(0)
        }
      }
    }
    expect(pageFiles.upload).not.toHaveBeenCalled()
    expect(Spark.getRegistry().get(type)).toBe(builtin)
  }finally{scope.stop()}
})

async function checkRuleDecision(state: ReturnType<typeof useDevState>, file: ScenarioViewFile, input: {mode:string; replacement:string}) {
  state.pageAiReview.value[0]!.decide('accept')
  const capture = () => state.capturePageAiDecisions('demo-node','demo')
  const pending = capture()
  const decisions = await pending.read()
  expect(decisions).toHaveLength(1)
  const source = decisions[0]?.sourceText ?? ''
  expect(source.includes('请求 plan-request · 候选 plan-candidate')).toBe(['stable','freshNode'].includes(input.mode))
  expect(source).not.toContain('initial-project.docx')
  expect(source).not.toContain('原工单需求')
  file.setText(input.replacement)
  if (input.mode === 'unused') {
    expect(await pending.read()).toEqual(decisions)
    return
  }
  if (input.mode === 'stable') expect(file.undo()).toBe(true)
  expect(() => pending.assertCurrent()).toThrow('页面人工决定已变化')
  expect(await capture().read()).toEqual([])
}

it.each(['added', 'changed', 'unchanged'])('全部保存只提交启动时确认的蓝图编辑 %s', async mode => {
  const root = blueprintRoot([node('demo-node', 'Demo', 'cfg:demo', 'APP-A')], 'APP-A')
  const fixture = createBlueprintRuntimeDataSet('APP-A', root)
  mockBlueprintScenarioFixture(fixture.dataSet)
  const scope = effectScope(), state = scope.run(() => useDevState())!
  try {
    await state.openEditingProject({ projectId: 'APP-A' }, { force: true })
    await state.selectNode(state.treeData.value[0]!)
    pageFiles.files.set('demo/rule.json', '[]')
    pageFiles.files.set('demo/script.js', 'original')
    pageFiles.files.set('demo/style.css', 'baseline')
    await ensureDevStateActivePageLoaded(state)
    const owner = await state.loadBlueprintWorkspaceDataView()
    if (mode !== 'added') {
      owner.update('memo', 'reviewed')
      state.markBlueprintDirty()
    }
    state.project.getActivePage()!.setFileText('script.js', 'accepted')
    pageFiles.upload.mockImplementationOnce(async command => {
      pageFiles.files.set(`${command.pageId}/${command.fileName}`, command.text)
      if (mode !== 'unchanged') {
        owner.update('memo', 'later')
        state.markBlueprintDirty()
      }
    })
    await state.saveAll()
    expect(pageFiles.files.get('demo/script.js')).toBe('accepted')
    expect(fixture.readWriteCount()).toBe(mode === 'unchanged' ? 1 : 0)
    if (mode !== 'unchanged') {
      expect(owner.dirty).toBe(true)
      expect(state.hasAnyDirty.value).toBe(true)
      await state.saveAll()
    }
    expect(fixture.snapshotRows().find(row => row['rowid'] === 'demo-node')?.['memo']).toBe(mode === 'unchanged' ? 'reviewed' : 'later')
    expect(fixture.readWriteCount()).toBe(1)
    expect(pageFiles.upload).toHaveBeenCalledTimes(1)
  } finally { scope.stop() }
})
