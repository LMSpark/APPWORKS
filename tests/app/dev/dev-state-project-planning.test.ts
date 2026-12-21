import {beforeEach, describe, expect, it, vi} from 'vitest'
import {effectScope} from 'vue'
import * as pageFiles from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import {createAiDeliveryFailureError} from '@/services/ai/ai-delivery-port'
import * as planningRunner from '@/services/project-planning/project-planning-ai-runner'
import {buildProjectPlanningAgentInput, resolveProjectPlanningDomainRoot} from '@/services/project-planning/project-planning-agent-workflow-binding'
import {useDevState} from '@/views/features/application/application-function-management/ui/blueprint-state/useDevState'
import {getAppProjectBlueprintWorkspace} from '@/platform-adapters/project/project-shell'
import {
  mockBlueprintScenarioFixture, node, blueprintRoot, createBlueprintRuntimeDataSet, resetDevStatePageFileFixture,
} from './dev-state-page-file-closed-loop.fixtures'

vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createDataSpaceRuntimeMock(importOriginal))
vi.mock('@/services/ai/agent-workflow-bindings', async importOriginal => (await import('./dev-state-page-file-closed-loop.fixtures')).createPageDesignWorkflowMock(importOriginal))
vi.mock('@spark-appworks/spark-app', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createSparkAppMock())
vi.mock('@/platform-adapters/lowcode-http', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createLowcodeHttpMock())
vi.mock('@/platform-adapters/project/project-gateways', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createProjectGatewaysMock())
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => (await import('./dev-state-page-file-closed-loop.fixtures')).createFileTransportMock())

describe('项目策划附件与人工采纳', () => {
  beforeEach(resetDevStatePageFileFixture)

  it.each([false, true])('keeps a failed attachment upload in its original dialog (reopened %s)', async reopen => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    try {
      await state.openEditingProject({ projectId: 'APP-A' })
      const project = getAppProjectBlueprintWorkspace({ projectId: 'APP-A' }).project
      project.replaceProjectInfo({ planningAttachmentRef: 'original.docx' })
      state.openProjectPlanningDocumentImportDialog()
      const upload = state.handleProjectPlanningDocumentFileSelected(new File([], 'failed.docx'))
      if (reopen) {
        state.closeProjectPlanningDocumentImportDialog()
        project.replaceProjectInfo({ planningAttachmentRef: 'new.docx' })
        state.openProjectPlanningDocumentImportDialog()
      }
      await upload
      expect(state.projectPlanningDocumentFileName.value).toBe('')
      expect(state.projectPlanningAttachmentRef.value).toBe(reopen ? 'new.docx' : 'original.docx')
      expect(state.statusMessages.value.some(message => message.text.includes('项目策划文档上传失败'))).toBe(!reopen)
      expect(fixture.save).not.toHaveBeenCalled()
    } finally { scope.stop() }
  })

  it.each([true, false])('reopens the approved node by original identity after recovery (accepted %s)', async accepted => {
    const projectId = 'APP-A'
    const manual = node('manual', '工单', 'cfg:manual', projectId, '人工版本')
    const fixture = createBlueprintRuntimeDataSet(projectId, blueprintRoot([manual], projectId), {childAllowed:true, addAllowed:true}, true)
    mockBlueprintScenarioFixture(fixture.dataSet)
    const first = effectScope(), state = first.run(() => useDevState())!
    const candidate = {...node('generated', '工单', 'cfg:generated', projectId, '候选版本'), navigation: {
      title:'工单', target:'cfg:generated', order:1, publishInMenu:false, showChildren:false, beginGroup:false,
    }}
    try {
      await state.openEditingProject({projectId}, {force:true})
      const owner = await state.loadBlueprintWorkspaceDataView()
      await owner.loadProjectTree()
      const review = vi.fn(async () => accepted)
      const editor = getAppProjectBlueprintWorkspace({projectId})
      const facade = resolveProjectPlanningDomainRoot({
        getProjectPlanningEditor: () => editor, blueprintDataView: owner, reviewBlueprintChanges: review,
      }, {moduleInstanceId:projectId})
      const request = facade.replaceBlueprintChildren({children:[...owner.treeProjection().children, candidate]})
      await expect(request).rejects.toThrow(accepted ? '回执未知' : '未采纳')
      expect(review).toHaveBeenCalledWith(expect.objectContaining({projectId, commands:[
        expect.objectContaining({kind:'create', nodeId:'generated', parentNodeId:'APP-A_root', fields:expect.objectContaining({memo:'候选版本'})}),
      ]}))
      expect(state.hasUnconfirmedBlueprintWrite()).toBe(accepted)
      await state.verifyUnconfirmedBlueprintWrites()
      expect(state.hasUnconfirmedBlueprintWrite()).toBe(false)
      expect(fixture.save).toHaveBeenCalledTimes(accepted ? 2 : 0)
      expect(fixture.readWriteCount()).toBe(accepted ? 1 : 0)
      if (accepted) {
        const original = fixture.save.mock.calls[0]?.[0].changes[0]?.changes.added
        expect(original).toMatchObject([{rowid:'generated', FunOrderValue:'1', IsShowAtNav:'0', BeginGroup:'0'}])
        expect(fixture.save.mock.calls[1]?.[0].changes[0]?.changes.added).toEqual(original)
      }
    } finally { first.stop() }

    const reopened = createBlueprintRuntimeDataSet(projectId, undefined, {initialRows:fixture.snapshotRows()})
    mockBlueprintScenarioFixture(reopened.dataSet)
    const second = effectScope(), next = second.run(() => useDevState())!
    try {
      await next.openEditingProject({projectId}, {force:true})
      const owner = await next.loadBlueprintWorkspaceDataView()
      expect(owner.dataSet).toBe(reopened.dataSet)
      expect(reopened.readQueryCount()).toBeGreaterThan(0)
      const children = owner.treeProjection().children
      expect(children.find(item => item.nodeId === 'manual')?.capability.description).toBe('人工版本')
      const adopted = children.filter(item => item.nodeId === 'generated')
      expect(adopted).toHaveLength(accepted ? 1 : 0)
      if (accepted) expect(adopted[0]).toMatchObject({
        projectId, parentNodeId:'APP-A_root', capability:{description:'候选版本'}, navigation:{target:'cfg:generated'},
      })
      expect(next.planningFeedback.value).toBeUndefined()
      expect(reopened.save).not.toHaveBeenCalled()
    } finally { second.stop() }
  })

  it.each(['confirmed', 'remaining', 'files', 'failed', 'refresh', 'released', 'releasedFailure'])('reports only the original workspace recovery result (%s)', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    const files = vi.spyOn(pageFiles, 'hasUnconfirmedPageFileViews')
    try {
      await state.openEditingProject({projectId:'APP-A'})
      const owner = await state.loadBlueprintWorkspaceDataView()
      const pending = vi.spyOn(owner, 'hasPendingBlueprintCommand', 'get').mockReturnValue(true)
      if (mode === 'files') files.mockReturnValue(true)
      const save = vi.spyOn(owner, 'save').mockImplementation(async () => {
        await Promise.resolve()
        if (mode === 'released' || mode === 'releasedFailure') scope.stop()
        if (mode === 'failed' || mode === 'releasedFailure') throw Error('回读未确认')
        pending.mockReturnValue(mode === 'remaining')
        if (mode === 'refresh') vi.spyOn(owner, 'treeProjection').mockImplementationOnce(() => { throw Error('投影失败') })
      })
      const verify = state.verifyUnconfirmedBlueprintWrites()
      await state.verifyUnconfirmedBlueprintWrites()
      await verify
      expect(save).toHaveBeenCalledOnce()
      expect(state.allSaving.value).toBe(false)
      expect(fixture.save).not.toHaveBeenCalled()
      const status = state.statusMessages.value[0]
      if (mode.startsWith('released')) {
        expect(state.statusMessages.value.some(item => item.text.includes('原提交'))).toBe(false)
      } else if (mode === 'remaining' || mode === 'files') {
        expect(status?.type).toBe('warning')
        expect(status?.text).toContain('仍有待核验')
        expect(state.hasUnconfirmedBlueprintWrite()).toBe(true)
      } else if (mode === 'refresh') {
        expect(status?.type).toBe('warning')
        expect(status?.text).toContain('原提交已确认')
        expect(status?.text).toContain('刷新')
      } else if (mode === 'failed') {
        expect(status?.text).toContain('原提交仍待核验')
      } else expect(status?.text).toContain('原提交已确认')
    } finally { files.mockRestore(); scope.stop() }
  })

  it.each(['otherPending', 'originalPending', 'lostReceipt', 'pending', 'saving', 'savedError', 'plainError'])('guards planning recovery on %s', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    const runner = vi.spyOn(planningRunner, 'runProjectPlanningAiSession').mockImplementation(async () => {
      if (mode === 'plainError') throw new Error('已确认保存')
      throw createAiDeliveryFailureError('后续处理失败', {
        toolCall: {turnId:'planning-turn', round:1, toolName:'model_script', callId:'apply-plan'},
        requestId: 'run-A', candidateId: 'plan-A', mode:'manual', status:'failed', artifacts:[{kind:'project-blueprint', name:'project-blueprint', status:'saved'}],
      })
    })
    try {
      await state.openEditingProject({projectId:'APP-A'})
      const owner = await state.loadBlueprintWorkspaceDataView()
      getAppProjectBlueprintWorkspace({projectId:'APP-A'}).project.replaceProjectInfo({description:'工单要求'})
      const load = vi.spyOn(owner, 'loadProjectTree')
      const pending = vi.spyOn(owner, 'hasPendingBlueprintCommand', 'get').mockReturnValue(mode === 'pending')
      if (mode === 'otherPending' || mode === 'originalPending') runner.mockImplementationOnce(async () => {
        pending.mockReturnValue(mode === 'otherPending')
        throw createAiDeliveryFailureError('中断', {
          requestId: 'run-C', candidateId: 'plan-C', mode: 'manual', status: 'failed',
          blueprintPending: mode === 'originalPending', artifacts: [{kind:'project-blueprint', name:'project-blueprint', status:'dirty'}],
        })
      })
      if (mode === 'lostReceipt') runner.mockImplementationOnce(async () => {
        pending.mockReturnValue(true)
        throw createAiDeliveryFailureError('回执未知', { requestId: 'run-B', candidateId: 'plan-B', mode: 'manual', status: 'failed', artifacts: [] })
      })
      state.allSaving.value = mode === 'saving'
      state.openProjectPlanningDocumentImportDialog()
      await state.runProjectPlanningDocumentImportAi()
      if (mode === 'otherPending' || mode === 'originalPending') {
        const message = state.planningFeedback.value?.text
        expect(message).toContain('请求 run-C · 候选 plan-C')
        expect(message).toContain(mode === 'originalPending' ? '原提交仍待核验' : '工作区另有待核验')
        expect(message).toContain('勿重复提交')
        expect(runner).toHaveBeenCalledOnce()
        expect(fixture.save).not.toHaveBeenCalled()
        return
      }
      if (mode === 'lostReceipt') {
        expect(state.planningFeedback.value?.text).toContain('回执未知')
        expect(state.planningFeedback.value?.text).toContain('请求 run-B · 候选 plan-B')
        expect(state.planningFeedback.value?.text).toContain('勿重复提交')
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
        await state.runProjectPlanningDocumentImportAi()
        expect(state.planningFeedback.value?.text).toContain('核验')
        expect(runner).toHaveBeenCalledOnce()
        expect(load).toHaveBeenCalledOnce()
        expect(fixture.save).not.toHaveBeenCalled()
        return
      }
      if (mode === 'pending' || mode === 'saving') {
        expect(load).not.toHaveBeenCalled()
        expect(runner).not.toHaveBeenCalled()
        expect(state.planningFeedback.value?.text).toContain(mode === 'pending' ? '核验' : '保存')
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
        pending.mockReturnValue(false)
        state.allSaving.value = false
        await state.runProjectPlanningDocumentImportAi()
      }
      expect(runner).toHaveBeenCalledOnce()
      expect(state.planningFeedback.value?.type).toBe(mode === 'plainError' ? 'error' : 'warning')
      if (mode !== 'plainError') {
        expect(state.planningFeedback.value?.text).toContain('蓝图已确认保存')
        expect(state.planningFeedback.value?.text).toContain('apply-plan')
        expect(state.planningFeedback.value?.text).toContain('请求 run-A · 候选 plan-A')
        expect(state.planningFeedback.value?.text).toContain('APP-A')
        expect(state.planningFeedback.value?.text).toContain('勿重复提交')
      }
      expect(state.projectPlanningDocumentImportDialogVisible.value).toBe(true)
      expect(fixture.save).not.toHaveBeenCalled()
    } finally { runner.mockRestore(); scope.stop() }
  })

  it.each(['attachmentBefore', 'attachmentSaved', 'attachmentPending', 'textOnly', 'acceptPlan', 'rejectPlan', 'requirementChanged', 'savedAfterChange', 'unsavedAfterChange', 'treeChanged', 'beforeStart', 'unbound', 'pageBusy', 'doubleClick', 'reopen', 'disposed', 'saved'])('keeps attachment planning tied to one dialog and receipt (%s)', async mode => {
    const fixture = createBlueprintRuntimeDataSet('APP-A', blueprintRoot([], 'APP-A'))
    mockBlueprintScenarioFixture(fixture.dataSet)
    const scope = effectScope(), state = scope.run(() => useDevState())!
    let approvalStatus = ''
    let reviewPreview = ''
    const runner = vi.spyOn(planningRunner, 'runProjectPlanningAiSession').mockImplementation(async command => {
      if (mode === 'treeChanged') {
        command.editor.project.replaceProjectInfo({description: '同步后需求'})
        if (command.isPlanningCurrent?.() !== false) throw new Error('未阻止过期请求')
        throw new Error('需求已变化，请重新确认')
      }
      if (mode === 'acceptPlan' || mode === 'rejectPlan') {
        const review = command.reviewBlueprintChanges?.({
          projectId: 'APP-A', rootNodeId: 'root',
          userMessage: '本次生成指令',
          toolCall: {turnId:'planning-turn', round:1, toolName:'model_script', callId:'replace-orders'},
          requestId: 'planning-request', candidateId: 'candidate-one',
          definitionSource: {directoryKey:'planning', workflowId:'plan', designId:'plan', designSchema:1, sha256:'planning-original'},
          planningInput: {projectScopeKey: 'APP-A', projectId: 'APP-A', requirement: '原始工单要求', planningAttachmentRef: 'original.docx',
            blueprintNodes: [{nodeId: 'orders', title: '工单', kind: 'page', requirement: '原节点需求', planningAttachmentRef: 'node.docx'}]},
          commands: [{ kind: 'update', nodeId: 'orders', parentNodeId: 'root', depth: 1, siblingIndex: 0,
            fields: { memo: `${'工单'.repeat(400)}最后一项要求` } }],
        })
        const request = state.aiToolApprovalPending.value[0]
        if (!request) throw new Error('未生成蓝图差异审批')
        reviewPreview = request.argsPreview
        if (mode === 'acceptPlan') state.approveAiTool(request.id)
        else state.rejectAiTool(request.id, '需求需要修改')
        approvalStatus = String(await review)
      }
      const pending = mode === 'reopen' || mode === 'disposed' ? command.beforeFunctionCall?.({
        moduleId:'projectPlanning', moduleInstanceId:'original', instanceId:'original', toolName:'model_script', args:{},
      }) : undefined
      if (mode === 'disposed') scope.stop()
      if (mode === 'reopen') {
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
      }
      if (pending) {
        for (const request of state.aiToolApprovalPending.value) state.approveAiTool(request.id)
        approvalStatus = (await pending).status
      }
      const input = buildProjectPlanningAgentInput(command.editor.project, command)
      if (mode === 'attachmentSaved' || mode === 'attachmentPending') {
        command.editor.project.replaceProjectInfo({ planningAttachmentRef: 'replacement.docx' })
      }
      if (mode === 'savedAfterChange' || mode === 'unsavedAfterChange') {
        command.editor.project.replaceProjectInfo({description: '保留最新分派规则'})
      }
      return {
        input, requestId: 'planning-request',
        definitionSource: {directoryKey:'planning', workflowId:'plan', designId:'plan', designSchema:1, sha256:'planning-original'},
        savedBlueprint: mode === 'attachmentSaved' || mode === 'saved' || mode === 'savedAfterChange' || mode === 'reopen' || mode === 'disposed', sawToolCall: false, blueprintDirty: false,
      }
    })
    try {
      await state.openEditingProject({ projectId: 'APP-A' })
      const project = getAppProjectBlueprintWorkspace({ projectId: 'APP-A' }).project
      project.replaceProjectInfo(mode === 'textOnly' ? { description: '仅按工单需求策划' } : { planningAttachmentRef: 'original.docx' })
      state.openProjectPlanningDocumentImportDialog()
      if (mode === 'beforeStart') {
        project.addRootModule(() => 'manual-module')
        await state.runProjectPlanningDocumentImportAi()
        expect(state.planningFeedback.value?.text).toContain('蓝图版本已变化')
        expect(state.planningFeedback.value?.requiresReopen).toBe(true)
        expect(runner).not.toHaveBeenCalled()
        expect(project.findNodeById('manual-module')).toBeTruthy()
        state.closeProjectPlanningDocumentImportDialog()
        state.openProjectPlanningDocumentImportDialog()
      }
      if (mode === 'pageBusy') state.pageDesignAiRunning.value = true
      if (mode === 'unbound') state.projectPlanningAttachmentRef.value = 'other.docx'
      const run = state.runProjectPlanningDocumentImportAi()
      if (mode === 'attachmentBefore') project.replaceProjectInfo({ planningAttachmentRef: 'replacement.docx' })
      if (mode === 'requirementChanged') project.replaceProjectInfo({description: '改为派单后复核'})
      if (mode === 'doubleClick') await state.runProjectPlanningDocumentImportAi()
      await run
      if (mode === 'reopen' || mode === 'disposed') expect(approvalStatus).toBe('abort')
      if (mode === 'textOnly') {
        const command = runner.mock.calls[0]![0]
        command.events?.onToolCall?.({
          toolName: 'late-planning', args: {}, turnId: 'original', round: 1,
          durationMs: 1, status: 'success', result: {ok: true},
        })
        expect(state.statusMessages.value.some(item => item.text.includes('late-planning'))).toBe(false)
        expect(runner).toHaveBeenCalledOnce()
        expect(runner.mock.calls[0]?.[0].planningAttachmentRef).toBeUndefined()
        expect(state.planningRequirement.value).toBe('仅按工单需求策划')
        expect(state.planningFeedback.value?.text).toContain('未确认保存')
      }
      if (mode === 'saved') expect(state.planningFeedback.value?.type).toBe('success')
      if (['saved', 'textOnly', 'savedAfterChange'].includes(mode)) expect(state.planningFeedback.value?.text).toContain('planning-original')
      if (mode.startsWith('attachment')) {
        expect(state.planningFeedback.value?.type).toBe('warning')
        expect(state.planningFeedback.value?.text).toContain('附件')
        if (mode !== 'attachmentBefore') expect(state.planningFeedback.value?.text).toContain(
          mode === 'attachmentSaved' ? '已确认保存' : '未确认保存',
        )
      }
      if (mode === 'treeChanged') expect(state.planningFeedback.value?.type).toBe('error')
      if (mode === 'reopen') expect(state.planningFeedback.value).toBeUndefined()
      if (mode === 'acceptPlan' || mode === 'rejectPlan') {
        expect(reviewPreview).toContain('最后一项要求')
        expect(reviewPreview).toContain('original.docx')
        expect(reviewPreview).toContain('本次生成指令')
        expect(reviewPreview).toContain('planning-request')
        expect(reviewPreview).toContain('replace-orders')
        expect(reviewPreview).toContain('candidate-one')
        expect(reviewPreview).toContain('planning-original')
        expect(state.statusMessages.value.some(item => item.text.includes('candidate-one') &&
          item.text.includes(mode === 'acceptPlan' ? '接受' : '拒绝'))).toBe(true)
        expect(reviewPreview).toContain('原始工单要求')
        expect(reviewPreview).toContain('原节点需求')
        expect(reviewPreview).toContain('node.docx')
        expect(reviewPreview).toContain('附件正文版本未核验')
        expect(approvalStatus).toBe(String(mode === 'acceptPlan'))
        expect(state.aiToolApprovalPending.value).toHaveLength(0)
      }
      expect(runner).toHaveBeenCalledTimes(mode === 'attachmentBefore' || mode === 'unbound' || mode === 'pageBusy' || mode === 'requirementChanged' ? 0 : 1)
      if (['unbound','requirementChanged','attachmentBefore','attachmentPending','treeChanged','unsavedAfterChange'].includes(mode)) {
        expect(state.planningFeedback.value?.requiresReopen).toBe(true)
        const attempts = runner.mock.calls.length
        state.projectPlanningAttachmentRef.value = 'original.docx'
        await state.runProjectPlanningDocumentImportAi()
        expect(runner).toHaveBeenCalledTimes(attempts)
      }
      if (mode === 'requirementChanged') {
        expect(project.readProjectPlanningInput().requirement).toBe('改为派单后复核')
        expect(state.statusMessages.value.some(message => message.text.includes('重新确认'))).toBe(true)
      }
      if (mode === 'treeChanged') expect(state.statusMessages.value.some(message => message.text.includes('重新确认'))).toBe(true)
      if (mode === 'savedAfterChange' || mode === 'unsavedAfterChange') {
        expect(project.readProjectPlanningInput().requirement).toBe('保留最新分派规则')
        const messages = state.statusMessages.value.map(message => message.text).join(' ')
        expect(messages).toContain('当前需求已变化')
        expect(messages.includes('原需求的蓝图已确认保存')).toBe(mode === 'savedAfterChange')
        expect(messages.includes('未确认保存')).toBe(mode === 'unsavedAfterChange')
      }
      expect(state.projectPlanningDocumentImportDialogVisible.value).toBe(mode !== 'saved')
      expect(state.projectPlanningAiRunning.value).toBe(false)
      expect(state.statusMessages.value.some(message => message.text.includes('项目策划完成'))).toBe(mode === 'saved')
      expect(fixture.save).not.toHaveBeenCalled()
    } finally {
      runner.mockRestore()
      scope.stop()
    }
  })
})

it.each(['APP-A', 'APP-B'])('isolates planning decisions across concurrent workspaces %s', async secondApp => {
  const {createDevStateAiRunState} = await import('@/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state')
  const left = createDevStateAiRunState({addStatus: vi.fn()})
  const rightStatus = vi.fn()
  const right = createDevStateAiRunState({addStatus: rightStatus})
  const request = (moduleInstanceId: string, instanceId: string) => ({
    moduleId: 'projectPlanning', moduleInstanceId, instanceId, toolName: 'model_script', args: {script: instanceId},
  })
  const first = left.aiToolApprovals.beforeFunctionCall(request('APP-A', 'first-run'))
  const second = right.aiToolApprovals.beforeFunctionCall(request(secondApp, 'second-run'))
  const a = left.aiToolApprovalPending.value[0]!
  const b = right.aiToolApprovalPending.value[0]!
  expect(a.argsPreview).toContain('first-run')
  expect(b.argsPreview).toContain('second-run')
  right.approveAiTool(a.id)
  left.rejectAiTool(b.id, '其他工作区')
  expect(rightStatus).not.toHaveBeenCalled()
  expect(right.aiToolApprovalPending.value).toEqual([b])
  expect(left.aiToolApprovals.cancelPending()).toBe(1)
  expect((await first).status).toBe('abort')
  right.approveAiTool(b.id)
  expect((await second).status).toBe('allow')
  expect(rightStatus).toHaveBeenCalledOnce()
  expect(right.aiToolApprovalPending.value).toEqual([])
})
