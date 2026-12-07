import {flushPromises} from '@vue/test-utils'
import {describe, expect, it, vi} from 'vitest'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {LowcodeDesignFileUpload} from '@/platform-adapters/api'
import {sanitizeRichTextHtml} from '@spark-appworks/spark-component'
import {BLUEPRINT_AI_REJECTED} from '@/views/features/application/application-function-management/ui/application-function-page-contract'
import {BlueprintWorkspaceDataView} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {installFunctionPageLifecycle, TARGET, catalogDataSet, bindRows, setup} from './application-function-page-entry.fixtures'
import {fixtureState, aiRunner} from './application-function-page-entry.mock-state'

vi.mock('@/services/sse-events', async importOriginal => ({
  ...await importOriginal<typeof import('@/services/sse-events')>(),
  onPageConfigChange: () => () => {},
}))
vi.mock('@/views/features/application/application-function-management/ui/use-application-function-page', async importOriginal => {
  const actual = await importOriginal<typeof import('@/views/features/application/application-function-management/ui/use-application-function-page')>()
  const {pageCapture} = await import('./application-function-page-entry.mock-state')
  return {...actual, useApplicationFunctionPage: () => {
    pageCapture.page = actual.useApplicationFunctionPage()
    return pageCapture.page
  }}
})
vi.mock('@/platform-adapters/resources/shared/ai-data-entry-host', async () => {
  const {aiRunner} = await import('./application-function-page-entry.mock-state')
  return {AiDataEntryHost: class {
    createDraftRunner() {return aiRunner}
  }}
})
vi.mock('@/views/features/application/application-function-management/ui/blueprint-state/useDevState', async () => {
  const {fixtureState} = await import('./application-function-page-entry.mock-state')
  return {useDevState: () => fixtureState.current,
    BLUEPRINT_NODE_STATUS_SCENARIO_ID: 'FB291E325272007AEED8921C28B93CFD',
    BLUEPRINT_APPLICATION_MEMBER_SCENARIO_ID: '0C70F74793F9E858B71E0DBDEC784D57',
    BLUEPRINT_DIMENSION_DESIGN_SCENARIO_ID: '88A4D51B01702C3856F4632E234BF34B',
    BLUEPRINT_DIMENSION_LEDGER_SCENARIO_ID: '07D264520034366B1DA25CEE5358E502'}
})
vi.mock('@spark-appworks/spark-app', async importOriginal => {
  const actual = await importOriginal<typeof import('@spark-appworks/spark-app')>()
  return {...actual, useSystemPageDirtySource: vi.fn()}
})
// 共享的 dev-system 数据空间选择器与内容设计器另有专测；此处以替身复现其合同：暂存 conid 覆盖后发出 sceneChosen。
vi.mock('@/views/features/application/application-function-management/ui/blueprint-data-space/NodeDataSpaceBinding.vue', async () => {
  const {defineComponent: define, h: render} = await import('vue')
  const {sceneChoice} = await import('./application-function-page-entry.mock-state')
  return {default: define({
    name: 'NodeDataSpaceBinding',
    props: {state: {type: Object, required: true}},
    emits: ['sceneChosen'],
    setup(props, {emit}) {
      return () => render('button', {class: 'node-basic-info-stub', onClick: () => {
        const state = props.state
        const owner = state['blueprintWorkspaceDataView'].value
        owner.view.updateEditingValue(owner.nodeId, 'conid', sceneChoice.next)
        emit('sceneChosen', sceneChoice.next)
      }}, 'choose')
    },
  })}
})
vi.mock('@/views/features/application/application-function-management/ui/blueprint-data-space/DataPlanningPane.vue', async () => {
  const {defineComponent: define, h: render} = await import('vue')
  return {default: define({name: 'DataPlanningPane', props: {state: {type: Object, required: true}, fieldAccess: {type: Object, required: true}},
    setup: () => () => render('div', {class: 'data-planning-pane-stub'})})}
})
vi.mock('@/platform-adapters/data-space/runtime', async () => {
  const {fixtureState} = await import('./application-function-page-entry.mock-state')
  return {
    loadLowcodeRuntimeScenario: vi.fn(),
    readLowcodeExecutionProject: () => {
      const projectId = fixtureState.execution
      return {projectId, assertCurrent: () => {
        if (projectId !== fixtureState.execution) throw new Error('执行应用已切换')
      }}
    },
  }
})
installFunctionPageLifecycle()

function aiDraft(name: string, kind = 'page') {
  return {navigationTitle: `Title ${name}`, capabilityName: name, description: `About ${name}`, kind, deliveryStatus: 'plan'}
}

/** 按标准字段路径写入页面输入 DataView（static-data，不参与正式保存）。 */
function typeInput(setupResult: Awaited<ReturnType<typeof setup>>, field: string, value: string): void {
  const {page, state} = setupResult
  const input = state.blueprintPageRuntime.value.resolveView(page.inputViewKey.value)
  expect(input?.dataTable?.resourceType).toBe('static-data')
  input?.updateEditingValue(page.inputRowId, field, value)
  page.touchInput()
}

function originalVersion(view: DataView | undefined, id: string): DataRow {
  const row = view?.rows.find(item => item['rowid'] === id)
  if (!row) throw new Error(`Missing fixture version ${id}`)
  return row
}

describe('application function page AI and prototype', () => {
  it('opens the tool workbench tab from a formal blueprint route', async () => {
    const {page, wrapper} = await setup({nodeId: 'NODE-1', blueprintTab: 'pageDesign'})
    expect(page.activeTab.value).toBe('pageDesign')
    expect(wrapper.find('.page-design-pane').exists()).toBe(true)
  })

  it('rejects a formally output grouping field whose write access is denied', async () => {
    const ds = catalogDataSet(), view = ds.getView('Base_NavigationInfo')!
    const rows: DataRow[] = [{rowid: 'ROOT', SysId: TARGET, prowid: '000000', FunOrderValue: 0, name: 'Root', FunName: 'Root', conType: 'Model', NavigationUrl: ''}]
    const save = bindRows(view, rows, {crud: true, hidden: ['BeginGroup']})
    const owner = new BlueprintWorkspaceDataView(ds, TARGET, () => undefined)
    await owner.loadProjectRecords()
    const access = view.newRowFieldAccess.bind(view)
    vi.spyOn(view, 'newRowFieldAccess').mockImplementation(field => field === 'BeginGroup'
      ? {...access(field), write: 'denied'} : access(field))
    await expect(owner.addRootModule()).rejects.toThrow('不允许新增字段 BeginGroup')
    expect(save).not.toHaveBeenCalled()
    expect(rows).toHaveLength(1)
  })

  it.each([
    {position: 'root', groupingOutput: false}, {position: 'child', groupingOutput: false},
    {position: 'root', groupingOutput: true}, {position: 'child', groupingOutput: true},
  ])('creates a $position module with numeric flags and grouping output=$groupingOutput', async ({position, groupingOutput}) => {
    fixtureState.createChild = 'enabled'
    const ds = catalogDataSet(true), view = ds.getView('Base_NavigationInfo')!
    const rows: DataRow[] = [{rowid: 'ROOT', SysId: TARGET, prowid: '000000', FunOrderValue: 0, name: 'Root', FunName: 'Root', conType: 'Model', NavigationUrl: ''}]
    const save = bindRows(view, rows, {crud: true, omitOutput: groupingOutput ? [] : ['BeginGroup']})
    const owner = new BlueprintWorkspaceDataView(ds, TARGET, () => undefined)
    await owner.loadProjectRecords()
    if (position === 'root') await owner.addRootModule({name: 'New', FunName: 'New'})
    else await owner.addModuleNode('ROOT', {name: 'New', FunName: 'New'})
    expect(save).toHaveBeenCalledTimes(1)
    if (groupingOutput) expect(rows.find(row => row['name'] === 'New')).toHaveProperty('BeginGroup', 0)
    else expect(rows.find(row => row['name'] === 'New')).not.toHaveProperty('BeginGroup')
    expect(rows.find(row => row['name'] === 'New')).not.toHaveProperty('NavigationType')
    expect(rows.find(row => row['name'] === 'New')).not.toHaveProperty('NavigationShowType')
    expect(rows.find(row => row['name'] === 'New')).toMatchObject({IsShowChildItem: 1, IsShowAtNav: position === 'root' ? 1 : 0})
  })

  it('merges only whitelisted AI fields into owner module creation', async () => {
    fixtureState.createChild = 'enabled'
    const {owner, rows} = await setup()
    await expect(owner.addModuleNode('NODE-1', {funCode: 'X'})).rejects.toThrow('不允许覆盖字段 funCode')
    await owner.addModuleNode('NODE-1', {FunName: 'AI Page', name: 'AiPage', memo: 'desc', status: 'plan', conType: 'Navitem'})
    expect(rows.find(row => row['name'] === 'AiPage')).toMatchObject({prowid: 'NODE-1', FunName: 'AI Page', memo: 'desc', status: 'plan', conType: 'Navitem'})
  })

  it('rejects invalid tree output and writes nothing on reject or cancel', async () => {
    const ctx = await setup({nodeId: 'NODE-1'})
    const {page, state} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'build pages')
    expect(page.ai.treeAiRequirement.value).toBe('build pages')
    aiRunner.run.mockResolvedValueOnce('```json\n{"rows":[]}\n```')
    await page.ai.generateTreeAi()
    expect(page.error.value).toContain(BLUEPRINT_AI_REJECTED)
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(page.ai.treeAiOpen.value).toBe(true)
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows: [{...aiDraft('PageA'), extra: 1}]}))
    await page.ai.generateTreeAi()
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows: [aiDraft('PageA')]}))
    await page.ai.generateTreeAi()
    expect(page.error.value).toBe('')
    expect(page.ai.treeAiCandidateRows.value).toHaveLength(1)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)?.rows).toHaveLength(1)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows).toHaveLength(1)
    expect(aiRunner.run.mock.calls[0]?.[0]).toContain('写入位置：Root')
    page.ai.cancelAi()
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)?.rows).toHaveLength(0)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows).toHaveLength(0)
    expect(state.addBlueprintModuleNode).not.toHaveBeenCalled()
    await flushPromises()
  })

  it('writes confirmed tree drafts under the selected parent and resumes after a partial failure', async () => {
    fixtureState.createChild = 'enabled'
    const ctx = await setup({nodeId: 'NODE-1'})
    const {page, state, rows} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'two pages')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows: [aiDraft('PageA'), aiDraft('ModB', 'module')]}))
    await page.ai.generateTreeAi()
    const candidateIds=page.ai.treeAiCandidateRows.value.map(row=>String(row['candidateId']))
    const saveCandidate=state.saveBlueprintModuleCandidate
    const original=saveCandidate.getMockImplementation()
    if(!original)throw new Error('candidate saver missing')
    saveCandidate.mockImplementationOnce(original).mockRejectedValueOnce(new Error('denied'))
    await page.ai.confirmTreeAi()
    expect(page.error.value).toContain('1/2')
    expect(page.ai.treeAiCreated.value).toBe(1)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows.map(row=>row['status']))
      .toEqual(['已写入', '失败'])
    expect(rows.some(row=>row['name']==='PageA')).toBe(true)
    expect(rows.some(row=>row['name']==='ModB')).toBe(false)
    await page.ai.confirmTreeAi()
    expect(saveCandidate.mock.calls.map(([candidate])=>candidate.candidateId)).toEqual([candidateIds[0],candidateIds[1],candidateIds[1]])
    expect(rows.filter(row=>row['name']==='ModB')).toHaveLength(1)
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(page.notice.value).toContain('2')
    expect(page.expandedKeys.value).toContain('NODE-1')
    await flushPromises()
  })

  it('submits the exact candidate DataView tree row as the node payload', async () => {
    fixtureState.createChild='enabled'
    const ctx=await setup({nodeId:'NODE-1'})
    const {page,state,rows}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','exact row')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('Original')]}))
    await page.ai.generateTreeAi()
    const candidate=page.ai.treeAiCandidateRows.value[0]!
    const candidateId=String(candidate['candidateId'])
    const candidateView=state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)!
    expect(candidateView.updateRowById(candidateId,{navigationTitle:'From DataView',capabilityName:'FromView',description:'Exact candidate payload'})).toBe(true)
    await page.ai.confirmTreeAi()
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)
    expect(rows.find(row=>row['rowid']===candidateId)).toMatchObject({FunName:'From DataView',name:'FromView',memo:'Exact candidate payload'})
    expect(state.saveBlueprintModuleCandidate.mock.calls[0]?.[0]).toMatchObject({candidateId,
      fields:{FunName:'From DataView',name:'FromView',memo:'Exact candidate payload'}})
  })

  it('retries a lost AI candidate acknowledgement with the original identity and no duplicate', async () => {
    fixtureState.createChild='enabled'
    const ctx=await setup({nodeId:'NODE-1'})
    const {page,state,view,rows,save}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','one page')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('AckLost')]}))
    await page.ai.generateTreeAi()
    const candidateId=String(page.ai.treeAiCandidateRows.value[0]?.['candidateId']??'')
    expect(candidateId).not.toBe('')
    const originalSave=save.getMockImplementation()
    if(!originalSave)throw new Error('fixture save missing')
    let unknown=false
    const unconfirmed=vi.spyOn(view,'hasUnconfirmedSave','get').mockImplementation(()=>unknown)
    save.mockImplementationOnce(async command=>{
      await originalSave(command)
      unknown=true
      throw Object.assign(new Error('ack lost'),{name:'RequestError'})
    })

    await page.ai.confirmTreeAi()
    expect(page.ai.treeAiPreview.value).toBeDefined()
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows[0]?.['status']).toBe('结果未知')
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)

    const candidates=state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)!
    expect(candidates.updateRowById(candidateId,{capabilityName:'Tampered'})).toBe(true)
    await page.ai.confirmTreeAi()
    expect(page.error.value).toContain('原提交身份或字段不一致')
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)
    expect(candidates.updateRowById(candidateId,{capabilityName:'AckLost'})).toBe(true)

    unknown=false
    await page.ai.confirmTreeAi()
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(state.saveBlueprintModuleCandidate.mock.calls.map(([candidate])=>candidate.candidateId)).toEqual([candidateId,candidateId,candidateId])
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)
    expect(rows.find(row=>row['rowid']===candidateId)?.['name']).toBe('AckLost')
    unconfirmed.mockRestore()
    await flushPromises()
  })

  it('clears AI candidates and progress on scope change without writing another node', async () => {
    fixtureState.createChild='enabled'
    const ctx=await setup({nodeId:'NODE-1'})
    const {page,state}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','scope page')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('Scoped')]}))
    await page.ai.generateTreeAi()
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)?.rows).toHaveLength(1)
    page.onNodeClick({rowid:'NODE-2'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-2')
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)?.rows).toHaveLength(0)
    expect(state.blueprintPageRuntime.value.resolveView(page.ai.aiResultViewKey.value)?.rows).toHaveLength(0)
    expect(state.saveBlueprintModuleCandidate).not.toHaveBeenCalled()
    await flushPromises()
  })

  it('backfills a confirmed form draft into the editing overlay without saving', async () => {
    const {page, state, view, save} = await setup({nodeId: 'NODE-1'})
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Filled', 'module')))
    await page.ai.generateFormAi()
    expect(page.ai.formAiPreviewItems.value.map(item => item['value'])).toContain('Filled')
    expect(view.getEditingRow('NODE-1')?.['name']).toBe('Root')
    const candidate=state.blueprintPageRuntime.value.resolveView(page.ai.aiCandidateViewKey.value)!
    expect(candidate.updateRowById('FORM:NODE-1:capabilityName',{value:'FilledFromView'})).toBe(true)
    page.ai.confirmFormAi()
    expect(page.error.value).toBe('')
    expect(view.getEditingRow('NODE-1')).toMatchObject({name: 'FilledFromView', FunName: 'Title Filled', conType: 'Model', status: 'plan'})
    expect(save).not.toHaveBeenCalled()
    expect(page.notice.value).toBe('AI内容已回填到表单')
  })

  it('writes no backfill field when any draft field is not writable', async () => {
    const {page, owner, view} = await setup({nodeId: 'NODE-1'})
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Denied')))
    await page.ai.generateFormAi()
    vi.spyOn(owner, 'canWrite').mockImplementation(field => field !== 'status')
    page.ai.confirmFormAi()
    expect(page.error.value).toContain('status')
    expect(view.hasEditingChanges('NODE-1')).toBe(false)
  })

  it('drops a late form result after the selected node changes', async () => {
    const {page, view} = await setup({nodeId: 'NODE-1'})
    let resolve!: (text: string) => void
    aiRunner.run.mockImplementationOnce(() => new Promise<string>(done => {resolve = done}))
    const pending = page.ai.generateFormAi()
    await flushPromises()
    page.onNodeClick({rowid: 'NODE-2'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-2')
    resolve(JSON.stringify(aiDraft('Late')))
    await pending
    expect(page.ai.formAiPreview.value).toBeUndefined()
    expect(page.ai.aiGenerating.value).toBe(false)
    expect(view.getEditingRow('NODE-2')?.['name']).toBe('Child')
  })

  it('saves sanitized prototype html and blocks saving or switching while uploads are unsettled', async () => {
    const {page, view, rows, save, state} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    expect(page.activeTab.value).toBe('prototype')
    const raw = '<p onclick="x()">hi</p><script>bad()</script>'
    view.updateEditingValue('NODE-1', 'htmlDesc', raw)
    state.notifyExternalDataViewChanged()
    page.prototype.onImageUploadState({pending: 1, error: ''})
    expect(await page.prototype.savePrototype()).toBe(false)
    page.selectTab('basic')
    expect(page.activeTab.value).toBe('prototype')
    expect(page.error.value).toContain('图片正在上传')
    page.prototype.onImageUploadState({pending: 0, error: 'boom'})
    expect(await page.prototype.savePrototype()).toBe(false)
    expect(save).not.toHaveBeenCalled()
    page.prototype.onImageUploadState({pending: 0, error: ''})
    const saved = await page.prototype.savePrototype()
    expect(page.error.value).toBe('')
    expect(saved).toBe(true)
    expect(rows[0]?.['htmlDesc']).toBe(sanitizeRichTextHtml(raw))
    expect(rows[0]?.['htmlDesc']).not.toMatch(/script|onclick/)
    expect(page.notice.value).toBe('需求原型已保存')
  })

  it('recovers the original image through the prototype field and saves its original path', async () => {
    const {page, wrapper, rows} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const path = '/tenant/ApplicationFunMan/Prototype/original.png'
    vi.spyOn(lowcodeApi, 'readRequestScope').mockReturnValue({token: 'scope', headers: {'X-AppId': TARGET, 'tenant-id': 'fixture'}})
    const upload = vi.spyOn(LowcodeDesignFileUpload.prototype, 'uploadBinaryVersion').mockResolvedValue({
      templatePath: path, locator: {appType: 'wwwroot', customPath: 'ApplicationFunMan/Prototype', fileName: 'original.png'},
    })
    const verify = vi.spyOn(LowcodeDesignFileUpload.prototype, 'verifyBinaryVersion')
      .mockRejectedValueOnce(Error('原字节回读暂时中断')).mockResolvedValue(undefined)
    const file = new File(['fixture'], 'original.png', {type: 'image/png'})
    const input = wrapper.get('input.html-editor-image-input')
    Object.defineProperty(input.element, 'files', {value: [file], configurable: true})
    await input.trigger('change')
    await vi.waitFor(() => expect(page.prototype.uploadState.value.error).toContain('未确认'))
    page.selectTab('basic')
    expect(page.activeTab.value).toBe('prototype')
    expect(page.error.value).toContain('待核验')
    const retry = wrapper.findAll('button').find(button => button.text() === '重试原图片')
    if (!retry) throw Error('原图片核验按钮缺失')
    await retry.trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.html-editor-surface img').attributes('src')).toBe(path))
    expect(upload).toHaveBeenCalledOnce()
    expect(verify).toHaveBeenCalledTimes(2)
    expect(verify.mock.calls[1]?.[0].file).toBe(file)
    expect(await page.prototype.savePrototype()).toBe(true)
    expect(rows[0]?.['htmlDesc']).toContain(path)
  })

  it('hides the previous history and keeps the receiving node unchanged when its query fails', async () => {
    fixtureState.patchRows = rows => {rows[1]!['htmlDesc'] = '<p>Receiving node</p>'}
    const {page, wrapper, rows, save, versionSave, state} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const previous = wrapper.get('.renderer-list-item-shell')
    await previous.trigger('click')
    expect(page.prototype.selectedVersion.value?.['prowid']).toBe('NODE-1')
    const oldView = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    const oldRow = oldView?.rows[0]
    fixtureState.failVersionRead = true
    page.onNodeClick({rowid:'NODE-2'})
    await vi.waitFor(() => expect(oldView?.loadingError?.message).toBe('隔离版本列表回读故障'))
    expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('暂无历史版本')
    page.prototype.selectVersion(oldRow)
    expect(page.prototype.selectedVersion.value).toBeUndefined()
    await page.prototype.applySelectedVersion()
    page.prototype.beginDeleteVersion()
    await page.prototype.confirmDeleteVersion()
    page.prototype.openPreview()
    expect(page.prototype.previewHtml.value).toBe('<p>Receiving node</p>')
    expect(rows[1]?.['htmlDesc']).toBe('<p>Receiving node</p>')
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
    fixtureState.failVersionRead = false
    await wrapper.findAll('button').find(button => button.text() === '重读历史版本')?.trigger('click')
    await vi.waitFor(() => expect(wrapper.get('.renderer-list-item-shell').text()).toBe('other'))
    expect(page.error.value).toBe('')
    await wrapper.get('.renderer-list-item-shell').trigger('click')
    await page.prototype.applySelectedVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(rows[1]?.['htmlDesc']).toBe('<p>other</p>')
  })

  it('keeps the new node history when an earlier read returns late', async () => {
    const {page, wrapper} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    let release = () => {}
    const held = new Promise<void>(resolve => {release = resolve})
    const started = vi.fn()
    fixtureState.beforeReadVersions = async () => {
      fixtureState.beforeReadVersions = undefined
      started()
      await held
    }
    page.onNodeClick({rowid:'NODE-2'})
    try {
      await vi.waitFor(() => expect(started).toHaveBeenCalledOnce())
      expect(wrapper.text()).toContain('正在读取当前节点的历史版本')
      expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
      page.onNodeClick({rowid:'NODE-1'})
      await vi.waitFor(() => expect(page.selectedNodeId.value).toBe('NODE-1'))
      expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
    } finally {release()}
    await vi.waitFor(() => expect(wrapper.find('.renderer-list-item-shell').text()).toContain('first'))
    expect(page.selectedNodeId.value).toBe('NODE-1')
    expect(wrapper.get('.renderer-list-item-shell').text()).toContain('first')
    expect(wrapper.text()).not.toContain('历史版本读取失败')
  })

  it('cannot replay a delete dialog after another query returns the same version key', async () => {
    const {page, state, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    const initial = originalVersion(view, 'VER-1')
    page.prototype.selectVersion(initial)
    page.prototype.beginDeleteVersion()
    expect(page.prototype.deletingVersion.value).toBeDefined()
    await view?.requestRefresh({defer:false})
    expect(originalVersion(view, 'VER-1')).not.toBe(initial)
    await page.prototype.confirmDeleteVersion()
    expect(versionSave).not.toHaveBeenCalled()
    await expect(page.prototype.loadVersions()).resolves.toBe(true)
    page.prototype.selectVersion(initial)
    expect(page.prototype.selectedVersion.value).toBeUndefined()
  })

  it('makes a selected version unusable after switching the execution scope', async () => {
    const {page, wrapper, save, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    await wrapper.get('.renderer-list-item-shell').trigger('click')
    page.prototype.beginDeleteVersion()
    expect(page.prototype.deletingVersion.value).toBeDefined()
    fixtureState.execution = 'OTHER'
    page.prototype.openVersionPreview()
    expect(page.prototype.previewHtml.value).toBeUndefined()
    await page.prototype.applySelectedVersion()
    await page.prototype.confirmDeleteVersion()
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('keeps history unavailable when the version node field is hidden', async () => {
    fixtureState.versionHidden = ['prowid']
    const {page, wrapper, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    expect(page.prototype.historyStatus.value).toBe('failed')
    expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
    page.prototype.beginCreateVersion()
    expect(page.prototype.versionDialogOpen.value).toBe(false)
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('does not present a partial read as available history', async () => {
    const {page, wrapper, state} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    if (!view) throw new Error('missing version view')
    vi.spyOn(view, 'countReported', 'get').mockReturnValue(false)
    await expect(page.prototype.loadVersions()).resolves.toBe(false)
    expect(wrapper.text()).toContain('需求原型版本读取不完整')
    expect(wrapper.findAll('.renderer-list-item-shell')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('暂无历史版本')
  })

  it('does not disclose hidden history names or bodies in the preview or actions', async () => {
    fixtureState.versionHidden = ['VersionName', 'desc']
    const {page, wrapper, save, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const item = wrapper.get('.renderer-list-item-shell')
    expect(item.text()).toBe('版本名称不可读')
    await item.trigger('click')
    page.prototype.openVersionPreview()
    expect(page.prototype.previewHtml.value).toBeUndefined()
    expect(page.prototype.canApplyVersion.value).toBe(false)
    await page.prototype.applySelectedVersion()
    page.prototype.beginDeleteVersion()
    expect(page.prototype.deletingVersion.value).toBeUndefined()
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('opens the current node prototype after a complete empty history read', async () => {
    fixtureState.patchRows = rows => {rows[3]!['htmlDesc'] = '<p>Current prototype</p>'}
    const {page, wrapper, save, versionSave} = await setup({nodeId:'NODE-4', blueprintTab:'prototype'})
    await flushPromises()
    expect(page.prototype.historyStatus.value).toBe('ready')
    expect(wrapper.text()).toContain('暂无历史版本')
    page.prototype.openPreview()
    expect(page.prototype.previewHtml.value).toBe('<p>Current prototype</p>')
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('retains version deletion confirmation separately when the subsequent read fails', async () => {
    const {page, state, versionRows, versionSave} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    expect(view?.rows.map(row => row['rowid'])).toEqual(['VER-1'])
    page.prototype.selectVersion(originalVersion(view, 'VER-1'))
    page.prototype.beginDeleteVersion()
    fixtureState.failVersionRead = true
    await page.prototype.confirmDeleteVersion()
    expect(versionSave).toHaveBeenCalledOnce()
    expect(versionRows.map(row => row['rowid'])).toEqual(['VER-OTHER'])
    expect(view?.loadingError?.message).toContain('隔离版本列表回读故障')
    expect(page.notice.value).not.toBe('删除成功')
    expect(page.error.value).toContain('隔离版本列表回读故障')
  })

  it('verifies the captured version delete without a new save or input', async () => {
    fixtureState.loseVersionReply = true
    const {page, state, versionRows, versionSave, router, wrapper} = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    const dataSet = view?.dataSet
    if (!view || !dataSet) throw new Error('missing version view or DataSet')
    const save = vi.spyOn(dataSet, 'saveChanges')
    const verify = vi.spyOn(dataSet, 'verifySaveJournalAndRead')
    page.prototype.selectVersion(originalVersion(view, 'VER-1'))
    page.prototype.beginDeleteVersion()
    await page.prototype.confirmDeleteVersion()
    expect(versionSave).toHaveBeenCalledOnce()
    expect(versionRows.map(row => row['rowid'])).toEqual(['VER-OTHER'])
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(true)
    await vi.waitFor(() => expect(wrapper.text()).toContain('核验原版本提交'))
    const originalRoute = router.currentRoute.value.fullPath
    await router.push(originalRoute.replace('/apps/EXECUTION/', '/apps/OTHER/'))
    expect(router.currentRoute.value.fullPath).toBe(originalRoute)
    const batchId = dataSet.saveJournal.batchId
    const originalFilter = structuredClone(view.filterExpression)
    page.onNodeClick({rowid: 'NODE-2'})
    await vi.waitFor(() => expect(page.selectedNodeId.value).toBe('NODE-2'))
    expect(page.prototype.versionViewKey.value).toBe('')
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(false)
    expect(wrapper.text()).not.toContain('核验原版本提交')
    expect(view.filterExpression).toEqual(originalFilter)
    await page.prototype.verifyOriginalVersion()
    expect(verify).not.toHaveBeenCalled()
    expect(save).toHaveBeenCalledOnce()
    page.onNodeClick({rowid: 'NODE-1'})
    await vi.waitFor(() => expect(page.prototype.canVerifyOriginalVersion.value).toBe(true))
    await page.prototype.verifyOriginalVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({batchId, receiptViews: [view]}))
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(false)
    expect(page.notice.value).toBe('原需求原型版本提交已确认')
    expect(versionRows.map(row => row['rowid'])).toEqual(['VER-OTHER'])
  })

  it('reads the formal version key when the create receipt remaps it', async () => {
    fixtureState.remapVersionKey = true
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    await flushPromises()
    const {page, state, versionRows, versionSave} = ctx
    page.prototype.beginCreateVersion()
    typeInput(ctx, 'versionDescription', 'remapped')
    await page.prototype.confirmCreateVersion()
    expect(versionSave).toHaveBeenCalledOnce()
    expect(versionRows.find(row => row['rowid'] === 'FORMAL-VERSION')).toMatchObject({
      prowid: 'NODE-1', VersionName: expect.stringContaining('remapped'), desc: '',
    })
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    expect(view?.rows.map(row => row['rowid'])).toContain('FORMAL-VERSION')
    expect(page.notice.value).toBe('历史版本保存成功')
    expect(page.error.value).toBe('')
  })

  it.each([true, false])('verifies a lost create receipt without saving again (formal key readable: %s)', async readable => {
    fixtureState.loseVersionReply = true
    fixtureState.remapVersionKey = true
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const {page, state, versionRows} = ctx
    await flushPromises()
    const view = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    const dataSet = view?.dataSet
    if (!view || !dataSet) throw new Error('missing version view or DataSet')
    const save = vi.spyOn(dataSet, 'saveChanges')
    page.prototype.beginCreateVersion()
    typeInput(ctx, 'versionDescription', 'lost remapped version')
    await page.prototype.confirmCreateVersion()
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(true)
    const formal = versionRows.find(row => row['rowid'] === 'FORMAL-VERSION')
    if (!formal) throw new Error('missing formal version')
    if (!readable) versionRows.splice(versionRows.indexOf(formal), 1)
    versionRows.push({...formal, rowid: 'DISTRACTOR-VERSION'})

    await page.prototype.verifyOriginalVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(page.prototype.canVerifyOriginalVersion.value).toBe(false)
    expect(view.rows.map(row => row['rowid'])).toEqual(readable
      ? ['VER-1', 'FORMAL-VERSION', 'DISTRACTOR-VERSION'] : ['VER-1', 'DISTRACTOR-VERSION'])
    expect(page.notice.value).toBe('原需求原型版本提交已确认')
    expect(page.error.value).toBe(readable ? '' : '需求原型版本新增后按正式键回读未确认')
  })

  it('does not create an empty version from current prototype text missing from the original query', async () => {
    fixtureState.patchRows = rows => {delete rows[0]!['htmlDesc']}
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const {page, wrapper, save, versionSave} = ctx
    await flushPromises()
    const create = wrapper.findAll('button').find(button => button.text() === '保存为历史版本')
    expect(create?.attributes('disabled')).toBeDefined()
    page.prototype.beginCreateVersion()
    expect(page.prototype.versionDialogOpen.value).toBe(false)
    typeInput(ctx, 'versionDescription', 'unread prototype')
    await page.prototype.confirmCreateVersion()
    expect(save).not.toHaveBeenCalled()
    expect(versionSave).not.toHaveBeenCalled()
  })

  it('lists, previews, applies, creates and deletes versions of the selected node only', async () => {
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const {page, state, rows, versionRows} = ctx
    await flushPromises()
    const versions = state.blueprintPageRuntime.value.resolveView(page.prototype.versionViewKey.value)
    expect(versions?.rows.map(row => row['rowid'])).toEqual(['VER-1'])
    page.prototype.selectVersion(originalVersion(versions, 'VER-1'))
    page.prototype.openVersionPreview()
    expect(page.prototype.previewHtml.value).toContain('v1')
    expect(page.prototype.previewHtml.value).not.toContain('script')
    await page.prototype.applySelectedVersion()
    expect(page.error.value).toBe('')
    expect(rows[0]?.['htmlDesc']).toBe(sanitizeRichTextHtml('<p>v1<script>x()</script></p>'))
    page.prototype.beginCreateVersion()
    await flushPromises()
    expect(page.prototype.versionDialogOpen.value).toBe(true)
    typeInput(ctx, 'versionDescription', 'second')
    await page.prototype.confirmCreateVersion()
    expect(page.error.value).toBe('')
    expect(page.prototype.versionDialogOpen.value).toBe(false)
    const created = versionRows.find(row => String(row['VersionName']).endsWith('] second'))
    expect(created).toMatchObject({prowid: 'NODE-1', desc: rows[0]?.['htmlDesc']})
    page.prototype.selectVersion(originalVersion(versions, 'VER-1'))
    page.prototype.beginDeleteVersion()
    expect(page.prototype.deletingVersion.value?.versionName).toContain('first')
    await page.prototype.confirmDeleteVersion()
    expect(page.error.value).toBe('')
    expect(versionRows.map(row => row['rowid'])).not.toContain('VER-1')
    expect(versionRows.map(row => row['rowid'])).toContain('VER-OTHER')
    expect(page.notice.value).toBe('删除成功')
  })
})
