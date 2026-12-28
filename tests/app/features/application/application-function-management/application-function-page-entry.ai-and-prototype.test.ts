import {flushPromises} from '@vue/test-utils'
import {describe, expect, it, vi} from 'vitest'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {LowcodeDesignFileUpload} from '@/platform-adapters/api'
import * as SparkComponent from '@spark-appworks/spark-component'
import {sanitizeRichTextHtml} from '@spark-appworks/spark-component'
import {BLUEPRINT_AI_REJECTED} from '@/views/features/application/application-function-management/ui/application-function-page-contract'
import {BlueprintWorkspaceDataView} from '@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {installFunctionPageLifecycle, TARGET, catalogDataSet, bindRows, setup, requireDataViewKey} from './application-function-page-entry.fixtures'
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
  const input = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.inputViewKey.value))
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
  it.each(['register','existing','cancel','stale','pending'])('在原策划窗口选择本人 DOCX %s', async mode=>{
    const {state,wrapper,router}=await setup({nodeId:'NODE-1'})
    const service=SparkComponent.buildPageService(router)
    const original=new File(['a'],'plan.docx')
    const selected={file:original,name:original.name,size:original.size,type:original.type,lastModified:original.lastModified}
    const call=vi.spyOn(SparkComponent,'consumeRequiredPageService').mockReturnValue(service)
    const copy=vi.spyOn(service,'copyText').mockResolvedValue(undefined)
    vi.spyOn(service,'showMessage').mockImplementation(()=>undefined)
    const confirm=vi.spyOn(service,'showConfirm').mockResolvedValue(mode!=='cancel')
    const prompt=vi.spyOn(service,'showPrompt').mockResolvedValue('aif_17')
    const browse=vi.spyOn(service,'browseFiles').mockImplementation(async()=>{
      if(mode==='stale')state.closeProjectPlanningDocumentImportDialog()
      return [selected]
    })
    try{
      if(mode==='pending')state.planningFileReview.value={text:'待原键核对',verified:false,pending:true,canCheck:true}
      await wrapper.findAll('button').find(item=>item.text()==='AI 策划')!.trigger('click')
      await flushPromises()
      const area:Element|null=document.querySelector('.project-planning-import__files') ?? wrapper.element.querySelector('.project-planning-import__files')
      const buttons=Array.from(area?.querySelectorAll('button') ?? [])
      const choose=buttons.find(item=>item.textContent?.trim()===(mode==='existing'?'核对已有文件':'登记 DOCX'))
      expect(choose).toBeDefined()
      choose?.click()
      await flushPromises()
      if(mode==='pending'){
        expect(choose?.disabled).toBe(true)
        buttons.find(item=>item.textContent?.trim()==='只核原件')?.click()
        expect(state.recheckPlanningFile).toHaveBeenCalledOnce()
      }
      expect(browse).toHaveBeenCalledTimes(mode==='pending'?0:1)
      expect(prompt).toHaveBeenCalledTimes(mode==='existing'?1:0)
      expect(confirm).toHaveBeenCalledTimes(mode==='cancel'||mode==='register'?1:0)
      if(mode==='register'||mode==='existing'){
        state.planningFileReview.value={text:'已核对',verified:true,fileId:'aif_17',pending:false}
        await flushPromises()
        Array.from(area?.querySelectorAll('button')??[]).find(item=>item.textContent?.trim()==='复制文件 ID')?.click()
        await flushPromises()
        expect(copy).toHaveBeenCalledWith('aif_17')
        expect(state.handleProjectPlanningDocumentFileSelected).toHaveBeenCalledWith(original,mode==='register'?undefined:'aif_17')
      }else expect(state.handleProjectPlanningDocumentFileSelected).not.toHaveBeenCalled()
      expect(state.projectPlanningAttachmentRef.value).toBe('orders.docx')
      expect(state.runProjectPlanningDocumentImportAi).not.toHaveBeenCalled()
    }finally{call.mockRestore()}
  })

  it.each(['pending', 'textOnly', 'missing', 'review', 'switch', 'allow', 'reject'])('opens planning on the current blueprint view (%s)', async mode => {
    const {state, wrapper} = await setup({nodeId: 'NODE-1'})
    const check=vi.fn(async()=>({type:'warning' as const,text:'新增 A 已对上，修改 B 不可读取'}))
    if (mode === 'pending') {
      vi.spyOn(state, 'hasUnconfirmedBlueprintWrite').mockReturnValue(true)
      state.capturePlanningBatchCheck.mockReturnValue(check)
    }
    if (mode === 'missing' || mode === 'textOnly') state.projectPlanningAttachmentRef.value = ''
    if (mode === 'textOnly') state.planningRequirement.value = '仅按工单需求策划'
    const button = wrapper.findAll('button').find(item => item.text() === 'AI 策划')
    expect(button).toBeDefined()
    await button!.trigger('click')
    await flushPromises()
    const dialog: Element | null = document.querySelector('.project-planning-import') ?? wrapper.element.querySelector('.project-planning-import')
    expect(dialog).toBeTruthy()
    const findButton = (label: string) => Array.from(dialog?.closest('[role=dialog]')?.querySelectorAll('button') ?? [])
      .find(item => item.textContent?.trim() === label)
    const start = findButton('开始项目策划')
    expect(start).toBeDefined()
    start?.click()
    await flushPromises()
    expect(state.runProjectPlanningDocumentImportAi).toHaveBeenCalledTimes(mode === 'missing' || mode === 'pending' ? 0 : 1)
    if (mode === 'pending') {
      expect(dialog?.textContent).toContain('核验')
      expect(start?.disabled).toBe(true)
      findButton('只核原批节点')!.click()
      await flushPromises()
      expect(check).toHaveBeenCalledOnce()
      expect(dialog?.textContent).toContain('新增 A 已对上，修改 B 不可读取')
      expect(state.runProjectPlanningDocumentImportAi).not.toHaveBeenCalled()
      return
    }
    if (mode === 'textOnly') {
      expect(dialog?.textContent).toContain('仅按工单需求策划')
      state.planningFeedback.value = { text: '请先核对原提交状态', type: 'warning', requiresReopen:true }
      await flushPromises()
      expect(dialog?.textContent).toContain('请先核对原提交状态')
      expect(dialog?.textContent).toContain('本次确认已失效')
      expect(start?.disabled).toBe(true)
      start?.click()
      expect(state.runProjectPlanningDocumentImportAi).toHaveBeenCalledOnce()
      return
    }
    if (mode === 'missing') {
      expect(dialog?.textContent).toContain('未绑定策划附件')
      expect(dialog?.querySelector('input[type=file]')).toBeNull()
    } else {
      expect(dialog?.textContent).toContain('orders.docx')
      state.aiToolApprovalPending.value = [{id:'A1', moduleId:'projectPlanning', toolName:'采纳并保存蓝图差异', argsPreview:'完整差异末项'}]
      await flushPromises()
      expect(dialog?.querySelector('pre')?.textContent).toContain('完整差异末项')
      if (mode === 'allow' || mode === 'reject') {
        if (mode === 'allow') {
          findButton('允许')?.click()
          expect(state.approveAiTool).toHaveBeenCalledWith('A1')
        } else {
          findButton('拒绝')?.click()
          await flushPromises()
          findButton('确认拒绝')?.click()
          expect(state.rejectAiTool).toHaveBeenCalledWith('A1', '')
        }
        return
      }
      if (mode === 'switch') state.selectedNode.value = {nodeId:'NODE-2'}
      else {
        const cancel = findButton('取消')
        expect(cancel).toBeDefined()
        cancel?.click()
      }
      await flushPromises()
      expect(state.closeProjectPlanningDocumentImportDialog).toHaveBeenCalledOnce()
    }
  })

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

  it.each([true, false])('蓝图生成只采用目录中可读的应用名称，隐藏=%s', async hidden => {
    const ctx = await setup({nodeId: 'NODE-1'}, hidden ? ['AppName'] : [])
    ctx.page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'build pages')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows: [aiDraft('PageA')]}))
    await ctx.page.ai.generateTreeAi()
    expect(aiRunner.run).toHaveBeenCalledOnce()
    expect(aiRunner.run.mock.calls[0]?.[0].includes('Designed application')).toBe(!hidden)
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
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))?.rows).toHaveLength(1)
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))?.rows).toHaveLength(1)
    expect(aiRunner.run.mock.calls[0]?.[0]).toContain('写入位置：Root')
    page.ai.cancelAi()
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))?.rows).toHaveLength(0)
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))?.rows).toHaveLength(0)
    expect(state.addBlueprintModuleNode).not.toHaveBeenCalled()
    await flushPromises()
  })

  it.each(['middle','all','restore','retry'])('reviews individual blueprint candidates by original key (%s)',async mode=>{
    fixtureState.createChild='enabled'
    const ctx=await setup({nodeId:'NODE-1'})
    const {page,state,wrapper,save}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','three modules')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:['First','Middle','Last'].map(name=>aiDraft(name))}))
    await page.ai.generateTreeAi()
    await flushPromises()
    const ids=page.ai.treeAiPreview.value!.candidateIds
    const toggle=async (order:number,label='拒绝此项')=>{
      const panel=wrapper.get(`[data-candidate-order="${order}"]`)
      const button=panel.findAll('button').find(item=>item.text()===label)
      expect(button).toBeDefined()
      await button!.trigger('click')
      await flushPromises()
    }
    const view=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
    if(mode!=='restore')view.updateEditingValue(ids[1]!,'capabilityName','First')
    await toggle(2)
    if(mode==='restore')await toggle(2,'恢复此项')
    if(mode==='all'){await toggle(1);await toggle(3)}
    const submit=state.saveBlueprintModuleCandidate
    if(mode==='retry'){
      const original=submit.getMockImplementation()!
      submit.mockImplementationOnce(original).mockRejectedValueOnce(new Error('未提交'))
    }
    await page.ai.confirmTreeAi()
    if(mode==='retry'){
      expect(page.ai.treeAiCreated.value).toBe(1)
      expect(page.error.value).toContain('1/2')
      page.ai.toggleCandidate(ids[0]!)
      expect(page.ai.rejectedIds.value.has(ids[0]!)).toBe(false)
      await page.ai.confirmTreeAi()
    }
    expect(submit.mock.calls.map(([item])=>item.candidateId)).toEqual(
      mode==='all'?[]:mode==='restore'?ids:mode==='retry'?[ids[0],ids[2],ids[2]]:[ids[0],ids[2]])
    if(mode==='all')expect(save).not.toHaveBeenCalled()
    if(mode!=='restore')expect(page.notice.value).toContain(mode==='all'?'已拒绝 3 项':'已拒绝 1 项')
    expect(page.ai.treeAiPreview.value).toBeUndefined()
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
    const candidates=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
    const progress=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))!
    candidates.updateEditingValue(candidateIds[0]!,'capabilityName','ManualA')
    candidates.updateEditingValue(candidateIds[1]!,'capabilityName','ManualB')
    const attempts:unknown[]=[]
    saveCandidate.mockImplementation(async proof=>{
      attempts.push(progress.rows.find(row=>row['candidateId']===proof.candidateId)?.['submittedLabel'])
      if(attempts.length===2)throw new Error('denied')
      return original(proof)
    })
    await page.ai.confirmTreeAi()
    expect(page.error.value).toContain('1/2')
    await flushPromises()
    expect(ctx.wrapper.get('[data-candidate-order="1"]').findAll('textarea:enabled:not([readonly])')).toHaveLength(0)
    expect(ctx.wrapper.get('[data-candidate-order="2"]').findAll('textarea:enabled:not([readonly])')).toHaveLength(4)
    expect(page.ai.treeAiCreated.value).toBe(1)
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))?.rows.map(row=>row['status']))
      .toEqual(['已写入', '失败'])
    expect(progress.rows).toMatchObject([
      {candidateLabel:'PageA',submittedLabel:'ManualA'},
      {candidateLabel:'ModB',submittedLabel:'ManualB'},
    ])
    expect(rows.some(row=>row['name']==='ManualA')).toBe(true)
    candidates.updateEditingValue(candidateIds[0]!,'capabilityName','Drifted')
    await flushPromises()
    const savedPanel=ctx.wrapper.get('[data-candidate-order="1"]')
    expect(savedPanel.get('[data-change-field="capabilityName"]').text()).toContain('PageA → ManualA')
    expect(savedPanel.text()).toContain('原提交与 AI 建议的差异')
    candidates.updateEditingValue(candidateIds[1]!,'capabilityName','ManualA')
    await page.ai.confirmTreeAi()
    expect(saveCandidate).toHaveBeenCalledTimes(2)
    expect(page.error.value).toContain('重复')
    candidates.updateEditingValue(candidateIds[1]!,'capabilityName','RetryB')
    expect(progress.rows[1]?.['submittedLabel']).toBe('ManualB')
    expect(rows.some(row=>row['name']==='ModB')).toBe(false)
    await page.ai.confirmTreeAi()
    expect(saveCandidate.mock.calls.map(([candidate])=>candidate.candidateId)).toEqual([candidateIds[0],candidateIds[1],candidateIds[1]])
    expect(attempts).toEqual(['ManualA','ManualB','RetryB'])
    expect(rows.filter(row=>row['name']==='RetryB')).toHaveLength(1)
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
    const candidateView=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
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
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))?.rows[0]?.['status']).toBe('结果未知')
    await flushPromises()
    expect(ctx.wrapper.get('[data-candidate-order="1"]').findAll('textarea:enabled:not([readonly])')).toHaveLength(0)
    expect(rows.filter(row=>row['rowid']===candidateId)).toHaveLength(1)
    page.ai.toggleCandidate(candidateId)
    expect(page.ai.rejectedIds.value.size).toBe(0)

    const candidates=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
    expect(candidates.updateRowById(candidateId,{capabilityName:'Tampered'})).toBe(true)
    await page.ai.confirmTreeAi()
    expect(page.error.value).toContain('原提交身份或字段不一致')
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))?.rows[0]?.['submittedLabel']).toBe('AckLost')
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
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))?.rows).toHaveLength(1)
    page.onNodeClick({rowid:'NODE-2'})
    await flushPromises()
    expect(page.selectedNodeId.value).toBe('NODE-2')
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))?.rows).toHaveLength(0)
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))?.rows).toHaveLength(0)
    expect(state.saveBlueprintModuleCandidate).not.toHaveBeenCalled()
    await flushPromises()
  })

  it.each(['partial','restore','all'])('keeps selected original fields during AI form review (%s)',async mode=>{
    const {page,owner,view,save,wrapper}=await setup({nodeId:'NODE-1'})
    owner.update('name','ManualBefore')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Suggested')))
    await page.ai.generateFormAi()
    await flushPromises()
    const toggle=async (field:string,label='保留原值')=>{
      const panel=wrapper.get(`[data-review-field="${field}"]`)
      const button=panel.findAll('button').find(item=>item.text()===label)
      expect(button).toBeDefined()
      await button!.trigger('click')
      await flushPromises()
    }
    const editor=wrapper.get('[data-review-field="capabilityName"]').findAll('textarea')[2]!
    await editor.setValue(mode==='restore'?'Corrected':'invalid name')
    await toggle('capabilityName')
    await toggle('deliveryStatus')
    if(mode==='restore')await toggle('capabilityName','恢复回填')
    if(mode==='all')for(const key of ['navigationTitle','description','kind'])await toggle(key)
    vi.spyOn(owner,'canWrite').mockImplementation(field=>field!=='status')
    const write=vi.spyOn(owner,'update')
    page.ai.confirmFormAi()
    expect(page.error.value).toBe('')
    expect(page.ai.formAiPreview.value).toBeUndefined()
    expect(view.getEditingRow('NODE-1')?.['name']).toBe(mode==='restore'?'Corrected':'ManualBefore')
    const fields=write.mock.calls.map(([field])=>field)
    expect(fields).not.toContain('status')
    if(mode==='all')expect(fields).toEqual([])
    else expect(fields).toContain('FunName')
    if(mode!=='restore')expect(fields).not.toContain('name')
    expect(save).not.toHaveBeenCalled()
  })

  it.each(['throw','earlier','later'])('protects edits when form backfill is interrupted (%s)',async mode=>{
    const {page,owner,view,save}=await setup({nodeId:'NODE-1'})
    owner.update('FunName','ManualTitle')
    owner.update('name','ManualName')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Suggested')))
    await page.ai.generateFormAi()
    const update=owner.update.bind(owner)
    const write=vi.spyOn(owner,'update').mockImplementation((field,value)=>{
      update(field,value)
      if(field==='FunName'&&mode==='later')update('name','LaterName')
      if(field==='name'){
        if(mode==='earlier')update('FunName','LaterTitle')
        if(mode==='throw')throw new Error('第二项更新中断')
      }
    })
    page.ai.confirmFormAi()
    expect(page.error.value).toContain('AI 回填失败')
    expect(view.getEditingPatch('NODE-1')).toEqual({
      FunName:mode==='earlier'?'LaterTitle':'ManualTitle',name:mode==='later'?'LaterName':'ManualName',
    })
    expect(write).toHaveBeenCalledTimes(mode==='later'?1:2)
    expect(save).not.toHaveBeenCalled()
  })

  it('backfills a confirmed form draft into the editing overlay without saving', async () => {
    const {page, state, view, save} = await setup({nodeId: 'NODE-1'})
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Filled', 'module')))
    await page.ai.generateFormAi()
    expect(page.ai.formAiPreviewItems.value.find(item => item['field']==='capabilityName')).toMatchObject({
      originalValue:'Root',value:'Filled',
    })
    expect(view.getEditingRow('NODE-1')?.['name']).toBe('Root')
    const candidate=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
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
    const oldView = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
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
    const view = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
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
    const view = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
    if (!view) throw new Error('missing version view')
    vi.spyOn(view, 'isCompleteResult').mockReturnValue(false)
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
    const view = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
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
    const view = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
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
    expect(page.prototype.versionViewKey.value).toBeUndefined()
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
    const view = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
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
    const view = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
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

  it.each(['otherField','body','upload','source'])('stops version adoption before dispatch on %s change',async mode=>{
    const {page,state,owner,view,save}=await setup({nodeId:'NODE-1',blueprintTab:'prototype'})
    await flushPromises()
    const versions=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))!
    const original=originalVersion(versions,'VER-1')
    page.prototype.selectVersion(original)
    const update=owner.update.bind(owner)
    vi.spyOn(owner,'update').mockImplementationOnce((field,value)=>{
      update(field,value)
      if(mode==='otherField')update('name','Manual')
      if(mode==='body')update('htmlDesc','<p>later</p>')
      if(mode==='upload')page.prototype.onImageUploadState({pending:1,error:''})
      if(mode==='source')versions.updateRowById('VER-1',{desc:'<p>revised</p>'})
    })
    await page.prototype.applySelectedVersion()
    expect(save).not.toHaveBeenCalled()
    expect(page.error.value).not.toBe('')
    expect(view.getEditingPatch('NODE-1')??{}).toEqual(
      mode==='otherField'?{name:'Manual'}:mode==='body'?{htmlDesc:'<p>later</p>'}:{})
  })

  it('lists, previews, applies, creates and deletes versions of the selected node only', async () => {
    const ctx = await setup({nodeId: 'NODE-1', blueprintTab: 'prototype'})
    const {page, state, rows, versionRows} = ctx
    await flushPromises()
    const versions = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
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

  it.each([{pending:1, error:''}, {pending:0, error:'未确认'}])('protects the prototype during unresolved image upload %o', async state => {
    const {page, wrapper, rows, save} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    await wrapper.get('.renderer-list-item-shell').trigger('click')
    const original = rows[0]?.['htmlDesc']
    page.prototype.onImageUploadState(state)
    const allowed = page.prototype.canApplyVersion.value
    await page.prototype.applySelectedVersion()
    expect(save).not.toHaveBeenCalled()
    expect(page.prototype.canSavePrototype.value).toBe(false)
    expect(allowed).toBe(false)
    expect(rows[0]?.['htmlDesc']).toBe(original)
    expect(page.error.value).toContain('图片')
    page.prototype.onImageUploadState({pending:0, error:''})
    expect(page.prototype.canApplyVersion.value).toBe(true)
    await page.prototype.applySelectedVersion()
    expect(save).toHaveBeenCalledOnce()
  })

  it.each([{pending:1, error:''}, {pending:0, error:'未确认'}])('rechecks upload state after prototype save %o', async upload => {
    const ctx = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    const {page, view, state, save, versionSave, rows} = ctx
    await flushPromises()
    view.updateEditingValue('NODE-1', 'htmlDesc', '<p>confirmed</p>')
    state.notifyExternalDataViewChanged()
    page.prototype.beginCreateVersion()
    await flushPromises()
    typeInput(ctx, 'versionDescription', 'confirmed version')
    const original = save.getMockImplementation()
    if (!original) throw Error('缺少原型保存实现')
    save.mockImplementationOnce(async command => {
      const receipt = await original(command)
      page.prototype.onImageUploadState(upload)
      return receipt
    })
    await page.prototype.confirmCreateVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(rows[0]?.['htmlDesc']).toBe('<p>confirmed</p>')
    expect(versionSave).not.toHaveBeenCalled()
    expect(page.error.value).toContain('图片')
    expect(page.prototype.versionDialogOpen.value).toBe(true)
    page.prototype.onImageUploadState({pending:0, error:''})
    await page.prototype.confirmCreateVersion()
    expect(save).toHaveBeenCalledOnce()
    expect(versionSave).toHaveBeenCalledOnce()
  })

  it.each(['cancel', 'edit', 'upload'])('revalidates staged history before dispatch after %s', async action => {
    const ctx = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    const {page, view, state, versionSave} = ctx
    await flushPromises()
    const history = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
    if (!history) throw Error('缺少历史版本视图')
    const add = history.addRow.bind(history)
    vi.spyOn(history, 'addRow').mockImplementationOnce(async (...args) => {
      const created = await add(...args)
      if (action === 'cancel') page.prototype.cancelCreateVersion()
      if (action === 'upload') page.prototype.onImageUploadState({pending:1, error:''})
      if (action === 'edit') view.updateEditingValue('NODE-1', 'htmlDesc', '<p>later</p>')
      return created
    })
    page.prototype.beginCreateVersion()
    await flushPromises()
    typeInput(ctx, 'versionDescription', 'first attempt')
    await page.prototype.confirmCreateVersion()
    expect(versionSave).not.toHaveBeenCalled()
    expect(history.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(history.rows.map(row => row['rowid'])).toEqual(['VER-1'])
    if (action === 'edit') {
      page.prototype.openPreview()
      expect(page.prototype.previewHtml.value).toBe('<p>later</p>')
    }
  })

  it('discards only the unsent prototype deletion when execution changes during staging', async () => {
    const {page, state, versionSave, versionRows} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const history = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
    if (!history) throw Error('缺少历史版本视图')
    page.prototype.selectVersion(originalVersion(history, 'VER-1'))
    page.prototype.beginDeleteVersion()
    const remove = history.removeRow.bind(history)
    vi.spyOn(history, 'removeRow').mockImplementationOnce(async (...args) => {
      const staged = await remove(...args)
      fixtureState.execution = 'OTHER'
      return staged
    })
    await page.prototype.confirmDeleteVersion()
    expect(history.removeRow).toHaveBeenCalledOnce()
    expect(fixtureState.execution).toBe('OTHER')
    expect(versionSave).not.toHaveBeenCalled()
    expect(history.dirtyTracking.hasPendingChanges('VER-1')).toBe(false)
    expect(history.rows.map(row => row['rowid'])).toEqual(['VER-1'])
    expect(versionRows.map(row => row['rowid'])).toContain('VER-1')
  })

  it('preserves a later same-key deletion while rejecting an obsolete staged command', async () => {
    const {page, state, versionSave} = await setup({nodeId:'NODE-1', blueprintTab:'prototype'})
    await flushPromises()
    const history = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.prototype.versionViewKey.value))
    if (!history) throw Error('缺少历史版本视图')
    const initial = originalVersion(history, 'VER-1')
    page.prototype.selectVersion(initial)
    page.prototype.beginDeleteVersion()
    const remove = history.removeRow.bind(history)
    let newer = false
    vi.spyOn(history, 'removeRow').mockImplementationOnce(async (...args) => {
      const staged = await remove(...args)
      history.discardPendingChanges(['VER-1'])
      await history.requestRefresh({defer:false})
      if (originalVersion(history, 'VER-1') !== initial) newer = await remove('VER-1') === true
      return staged
    })
    await page.prototype.confirmDeleteVersion()
    expect(newer).toBe(true)
    expect(versionSave).not.toHaveBeenCalled()
    expect(history.dirtyTracking.hasPendingChanges('VER-1')).toBe(true)
  })

  it.each(['generating', 'preview'])('preserves manual changes on the same AI form node during %s', async phase => {
    const {page, view, save} = await setup({nodeId:'NODE-1'})
    let release!: (value:string) => void
    aiRunner.run.mockImplementationOnce(() => new Promise<string>(resolve => {release = resolve}))
    const pending = page.ai.generateFormAi()
    const edit = () => view.updateEditingValue('NODE-1', 'memo', 'manual text')
    if (phase === 'generating') edit()
    release(JSON.stringify(aiDraft('Old')))
    await pending
    if (phase === 'preview') {
      expect(page.ai.formAiPreview.value).toBeDefined()
      edit()
    } else expect(page.ai.formAiPreview.value).toBeUndefined()
    page.ai.confirmFormAi()
    expect(view.getEditingRow('NODE-1')).toMatchObject({name:'Root', memo:'manual text'})
    expect(page.ai.formAiPreviewItems.value).toHaveLength(0)
    expect(page.error.value).toContain('重新生成')
    expect(save).not.toHaveBeenCalled()
  })

  it.each([true,false])('drops a tree draft after its requirement is rewritten during generation, reverted=%s', async reverted => {
    const ctx = await setup({nodeId:'NODE-1'})
    const {page, save} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'initial request')
    let release!: (value:string) => void
    aiRunner.run.mockImplementationOnce(() => new Promise<string>(resolve => {release = resolve}))
    const pending = page.ai.generateTreeAi()
    typeInput(ctx, 'requirement', 'updated request')
    if (reverted) typeInput(ctx, 'requirement', 'initial request')
    release(JSON.stringify({rows:[aiDraft('Old')]}))
    await pending
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    expect(page.ai.treeAiRequirement.value).toBe(reverted ? 'initial request' : 'updated request')
    expect(page.ai.treeAiOpen.value).toBe(true)
    expect(page.error.value).toContain('重新生成')
    expect(save).not.toHaveBeenCalled()
  })

  it('rejects AI backfill after a fresh query of the same blueprint node', async () => {
    const {page, view, save} = await setup({nodeId:'NODE-1'})
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Old')))
    await page.ai.generateFormAi()
    expect(page.ai.formAiPreview.value).toBeDefined()
    const original = view.currentRow
    await view.requestRefresh({defer:false})
    view.setCurrentRowById('NODE-1')
    expect(view.currentRow).not.toBe(original)
    expect(view.currentRow?.['rowid']).toBe('NODE-1')
    page.ai.confirmFormAi()
    expect(view.hasEditingChanges('NODE-1')).toBe(false)
    expect(page.ai.formAiPreview.value).toBeUndefined()
    expect(save).not.toHaveBeenCalled()
  })

  it.each(['requirement', 'parent', 'refresh', 'partial', 'reverted', 'partialReverted'])('stops stale AI tree dispatch after %s', async change => {
    fixtureState.createChild = 'enabled'
    const ctx = await setup({nodeId:'NODE-1'})
    const {page, state, view, rows} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'initial request')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('First'), aiDraft('Second')]}))
    await page.ai.generateTreeAi()
    expect(page.ai.treeAiCandidateRows.value).toHaveLength(2)
    const submit = state.saveBlueprintModuleCandidate
    const original = submit.getMockImplementation()
    if (!original) throw Error('缺少候选保存实现')
    const partial = change === 'partial' || change === 'partialReverted'
    const rewrite = () => {
      typeInput(ctx, 'requirement', 'new request')
      if (change === 'reverted' || change === 'partialReverted') typeInput(ctx, 'requirement', 'initial request')
    }
    if (partial) {
      submit.mockImplementationOnce(async candidate => {
        const result = await original(candidate)
        rewrite()
        return result
      })
    } else if (change === 'refresh') {
      await view.requestRefresh({defer:false})
      view.setCurrentRowById('NODE-1')
    } else if (change === 'parent') view.updateEditingValue('NODE-1', 'FunName', 'Renamed')
    else rewrite()
    await page.ai.confirmTreeAi()
    expect(submit).toHaveBeenCalledTimes(partial ? 1 : 0)
    expect(rows.some(row => row['name'] === 'Second')).toBe(false)
    expect(page.error.value).toContain('重新生成')
    if (partial) {
      expect(page.ai.treeAiCreated.value).toBe(1)
      await page.ai.confirmTreeAi()
      expect(submit).toHaveBeenCalledOnce()
    }
  })

  it.each(['edit', 'remove', 'missing-result'])('checks confirmed AI batch membership and fields after %s', async change => {
    fixtureState.createChild = 'enabled'
    const ctx = await setup({nodeId:'NODE-1'})
    const {page, state, rows} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'two pages')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('First'), aiDraft('Second')]}))
    await page.ai.generateTreeAi()
    const runtime = state.blueprintPageRuntime.value
    const candidates = runtime.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
    const results = runtime.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))!
    const id = String(candidates.rows[1]?.['candidateId'])
    const submit = state.saveBlueprintModuleCandidate
    const original = submit.getMockImplementation()
    if (!original) throw Error('缺少候选保存实现')
    if (change === 'edit') {
      submit.mockImplementationOnce(async candidate => {
        const saved = await original(candidate)
        candidates.updateRowById(id, {capabilityName:'Updated'})
        return saved
      })
    } else {
      const target = change === 'remove' ? candidates : results
      target.replaceRows(target.rows.slice(0, 1))
    }
    await page.ai.confirmTreeAi()
    expect(submit).toHaveBeenCalledTimes(change === 'edit' ? 1 : 0)
    expect(page.ai.treeAiPreview.value).toBeDefined()
    expect(page.error.value).toContain('候选')
    expect(rows.some(row => row['rowid'] === id)).toBe(false)
    if (change === 'edit') {
      expect(page.ai.treeAiCreated.value).toBe(1)
      await page.ai.confirmTreeAi()
      expect(submit).toHaveBeenCalledTimes(2)
      expect(rows.find(row => row['rowid'] === id)?.['name']).toBe('Updated')
    }
  })

  it.each(['premature', 'reset'])('uses actual AI receipts when displayed progress is %s', async change => {
    fixtureState.createChild = 'enabled'
    const ctx = await setup({nodeId:'NODE-1'})
    const {page, state, rows} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'two nodes')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('First'), aiDraft('Second')]}))
    await page.ai.generateTreeAi()
    const results = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))!
    const ids = results.rows.map(row => String(row['candidateId']))
    const submit = state.saveBlueprintModuleCandidate
    const original = submit.getMockImplementation()
    if (!original) throw Error('缺少候选保存实现')
    if (change === 'reset') {
      submit.mockImplementationOnce(original).mockRejectedValueOnce(Error('未发送'))
      await page.ai.confirmTreeAi()
      expect(page.ai.treeAiCreated.value).toBe(1)
    }
    expect(results.updateRowById(ids[0]!, {status:change === 'reset' ? '待写入' : '已写入'})).toBe(true)
    await page.ai.confirmTreeAi()
    expect(submit.mock.calls.map(([proof]) => proof.candidateId)).toEqual(change === 'reset' ? [...ids, ids[1]] : ids)
    expect(rows.filter(row => ids.includes(String(row['rowid'])))).toHaveLength(2)
    expect(page.ai.treeAiPreview.value).toBeUndefined()
  })

  it.each(['pending', 'unknown', 'edited', 'removed', 'parent-changed', 'field-changed', 'rewritten', 'reverted', 'inFlight', 'lostCandidates', 'lostResults'])('resumes only the original AI receipt during %s', async phase => {
    fixtureState.createChild = 'enabled'
    const ctx = await setup({nodeId:'NODE-1'})
    const {page, state, view, rows, save} = ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx, 'requirement', 'two nodes')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('First'), aiDraft('Second')]}))
    await page.ai.generateTreeAi()
    const id = page.ai.treeAiCandidateRows.value[0]?.['candidateId']
    const original = save.getMockImplementation()
    if (!original) throw Error('缺少保存实现')
    let unknown = false
    const unconfirmed = vi.spyOn(view, 'hasUnconfirmedSave', 'get').mockImplementation(() => unknown)
    const write = vi.fn(original)
    const verify = vi.fn()
    save.mockImplementationOnce(async command => {
      const receipt = await write(command)
      save.mockImplementationOnce(async recovery => {
        verify(recovery.changes)
        unknown = false
        return receipt
      })
      if (phase === 'pending') page.ai.cancelAi()
      if (phase === 'inFlight') typeInput(ctx, 'requirement', 'new request')
      unknown = true
      throw Object.assign(Error('ack lost'), {name:'RequestError'})
    })
    await page.ai.confirmTreeAi()
    if (phase === 'lostCandidates' || phase === 'lostResults') {
      const key = phase === 'lostCandidates' ? page.ai.aiCandidateViewKey : page.ai.aiResultViewKey
      state.blueprintPageRuntime.value.resolveView(requireDataViewKey(key.value))!.replaceRows([])
      await page.ai.confirmTreeAi()
      expect(state.saveBlueprintModuleCandidate.mock.calls[1]?.[0]).toEqual({
        verifyOnly:true,candidateId:id,parentNodeId:'NODE-1',
      })
      expect(write).toHaveBeenCalledOnce()
      expect(verify).toHaveBeenCalledOnce()
      expect(save).toHaveBeenCalledTimes(2)
      expect(rows.some(row => row['name'] === 'Second')).toBe(false)
      expect(page.notice.value).toContain('剩余节点未提交')
      expect(page.ai.treeAiPreview.value).toBeUndefined()
      unconfirmed.mockRestore()
      return
    }
    if (phase === 'rewritten' || phase === 'reverted' || phase === 'inFlight') {
      if (phase !== 'inFlight') typeInput(ctx, 'requirement', 'new request')
      if (phase === 'reverted') typeInput(ctx, 'requirement', 'two nodes')
      const candidates = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
      if (phase === 'rewritten') candidates.replaceRows([])
      expect(page.ai.receiptOnly.value).toBe(true)
      await flushPromises()
      expect(ctx.wrapper.text()).toContain('生成时的需求：two nodes')
      expect(ctx.wrapper.text()).toContain(`原候选：${id}`)
      expect(ctx.wrapper.text()).toContain('父节点：NODE-1')
      await page.ai.confirmTreeAi()
      expect(state.saveBlueprintModuleCandidate.mock.calls[1]?.[0]).toEqual({
        verifyOnly:true,candidateId:id,parentNodeId:'NODE-1',
      })
      expect(page.ai.treeAiRequirement.value).toBe(phase === 'reverted' ? 'two nodes' : 'new request')
      expect(page.ai.treeAiOpen.value).toBe(true)
      expect(page.notice.value).toContain('原候选已确认')
      expect(page.ai.treeAiPreview.value).toBeUndefined()
      expect(write).toHaveBeenCalledOnce()
      expect(verify).toHaveBeenCalledOnce()
      expect(save).toHaveBeenCalledTimes(2)
      expect(rows.filter(row => row['rowid'] === id)).toHaveLength(1)
      expect(rows.some(row => row['name'] === 'Second')).toBe(false)
      unconfirmed.mockRestore()
      return
    }
    if (phase !== 'pending') page.ai.cancelAi()
    const candidates = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
    if (phase === 'edited') candidates.updateRowById(String(id), {capabilityName:'Modified'})
    if (phase === 'removed') candidates.replaceRows([])
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    await page.ai.generateFormAi()
    expect(aiRunner.run).toHaveBeenCalledOnce()
    page.ai.openTreeAi()
    expect(page.ai.treeAiOpen.value).toBe(false)
    expect(page.ai.treeAiPreview.value).toBeDefined()
    if (phase === 'parent-changed' || phase === 'field-changed') {
      await ctx.owner.save()
      const saved = rows.find(row => row['rowid'] === id)
      if (!saved) throw Error('缺少已确认候选')
      const field = phase === 'parent-changed' ? 'prowid' : 'memo'
      const previous = saved[field]
      saved[field] = phase === 'parent-changed' ? 'NODE-2' : 'manual revision'
      await ctx.owner.loadProjectTree()
      await ctx.owner.load('NODE-1')
      expect(view.rows.find(row => row['rowid'] === id)?.[field]).toBe(saved[field])
      const check = {verifyOnly:true, candidateId:String(id), parentNodeId:'NODE-1'} as const
      await expect(ctx.owner.saveModuleCandidate(check)).rejects.toThrow('原候选')
      saved[field] = previous
      await ctx.owner.loadProjectTree()
      await ctx.owner.load('NODE-1')
      expect(view.rows.find(row => row['rowid'] === id)?.[field]).toBe(saved[field])
    }
    await page.ai.confirmTreeAi()
    expect(state.saveBlueprintModuleCandidate.mock.calls.map(([proof]) => proof.candidateId)).toEqual([id, id])
    expect(rows.filter(row => row['rowid'] === id)).toHaveLength(1)
    expect(write).toHaveBeenCalledOnce()
    expect(verify).toHaveBeenCalledOnce()
    expect(verify.mock.calls[0]?.[0]).toEqual(write.mock.calls[0]?.[0].changes)
    expect(save).toHaveBeenCalledTimes(2)
    expect(page.ai.treeAiPreview.value).toBeUndefined()
    unconfirmed.mockRestore()
  })

  it.each(['confirm','cancel'])('keeps the original suggestion while correcting a staged form candidate %s', async action => {
    const {page, state, view, save, wrapper} = await setup({nodeId:'NODE-1'})
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Suggested','module')))
    await page.ai.generateFormAi()
    await flushPromises()
    const candidate = state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
    const id = 'FORM:NODE-1:capabilityName'
    const row = candidate.rows.find(item => item['candidateId'] === id)
    expect(row).toMatchObject({originalValue:'Root', suggestedValue:'Suggested', value:'Suggested'})
    const panel = wrapper.get('[data-review-field="capabilityName"]')
    expect(panel.text()).toContain('AI 原始建议')
    const editors = panel.findAll('textarea')
    expect(editors).toHaveLength(3)
    expect(editors[0]!.element.value).toBe('Root')
    expect(editors[1]!.element.value).toBe('Suggested')
    await editors[2]!.setValue('invalid name')
    page.ai.confirmFormAi()
    expect(page.ai.formAiPreview.value).toBeDefined()
    expect(view.hasEditingChanges('NODE-1')).toBe(false)
    expect(row?.['suggestedValue']).toBe('Suggested')
    await flushPromises()
    expect(editors[2]!.element.value).toBe('invalid name')
    await editors[2]!.setValue('Manual')
    if (action === 'cancel') {
      page.ai.cancelAi()
      expect(candidate.hasEditingChanges()).toBe(false)
      expect(candidate.rows).toHaveLength(0)
      expect(view.hasEditingChanges('NODE-1')).toBe(false)
      expect(save).not.toHaveBeenCalled()
      return
    }
    candidate.setCurrentRowById('FORM:NODE-1:description')
    page.ai.confirmFormAi()
    expect(page.ai.formAiPreview.value).toBeUndefined()
    expect(view.getEditingRow('NODE-1')).toMatchObject({name:'Manual', FunName:'Title Suggested'})
    expect(save).not.toHaveBeenCalled()
  })

  it('edits a pinned blueprint candidate and validates the whole batch before writing', async () => {
    fixtureState.createChild='enabled'
    const ctx=await setup({nodeId:'NODE-1'})
    const {page,wrapper,state,rows,save}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','two modules')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('First'),aiDraft('Second')]}))
    await page.ai.generateTreeAi()
    await flushPromises()
    const [first,second]=page.ai.treeAiPreview.value!.candidateIds
    const view=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
    const panel=wrapper.get('[data-candidate-order="2"]')
    await panel.get('summary').trigger('click')
    const editor=panel.findAll('textarea').find(item=>item.element.value==='Second')!
    await editor.setValue('First')
    await page.ai.confirmTreeAi()
    expect(page.error.value).toContain('重复')
    expect(save).not.toHaveBeenCalled()
    expect(panel.text()).toContain('Second')
    expect(panel.text()).toContain('父节点 NODE-1')
    expect(panel.text()).toContain(String(second))
    expect(panel.get('[data-change-field="capabilityName"]').text()).toContain('Second → First')
    await editor.setValue('Second')
    expect(panel.find('[data-change-field]').exists()).toBe(false)
    await editor.setValue('ManualSecond')
    view.setCurrentRowById(first!)
    await flushPromises()
    expect(panel.get('[data-change-field="capabilityName"]').text()).toContain('Second → ManualSecond')
    expect(wrapper.get('[data-candidate-order="1"]').find('[data-change-field]').exists()).toBe(false)
    expect(save).not.toHaveBeenCalled()
    await page.ai.confirmTreeAi()
    expect(page.error.value).toBe('')
    expect(rows.find(row=>row['rowid']===first)?.['name']).toBe('First')
    expect(rows.find(row=>row['rowid']===second)?.['name']).toBe('ManualSecond')
    expect(view.hasEditingChanges()).toBe(false)
    expect(state.saveBlueprintModuleCandidate).toHaveBeenCalledTimes(2)
  })

  it('refuses a recovery-only AI command without a dispatched candidate', async () => {
    fixtureState.createChild = 'enabled'
    const {owner, save} = await setup({nodeId:'NODE-1'})
    const candidateId = owner.createModuleCandidateId()
    await expect(owner.saveModuleCandidate({verifyOnly:true, candidateId, parentNodeId:'NODE-1'}))
      .rejects.toThrow('未找到原蓝图候选提交')
    expect(save).not.toHaveBeenCalled()
  })

  it('resumes AI root readback by original identity after a requirement edit',async()=>{
    fixtureState.allowRootCreate=true
    const ctx=await setup()
    const {page,view,rows,save,state}=ctx
    page.ai.openTreeAi()
    await flushPromises()
    typeInput(ctx,'requirement','root draft')
    aiRunner.run.mockResolvedValueOnce(JSON.stringify({rows:[aiDraft('First','module'),aiDraft('Second','module')]}))
    await page.ai.generateTreeAi()
    const id=page.ai.treeAiCandidateRows.value[0]?.['candidateId']
    expect(id).toBeTruthy()
    vi.spyOn(view,'refresh').mockRejectedValueOnce(Error('refresh failed'))
    await page.ai.confirmTreeAi()
    expect(page.error.value).toContain('已保存，回读未完成')
    await flushPromises()
    expect(ctx.wrapper.text()).toContain('已回读确认 0 个')
    expect(state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiResultViewKey.value))?.rows[0]?.['status']).toBe('待回读')
    typeInput(ctx,'requirement','replacement')
    await page.ai.confirmTreeAi()
    expect(state.saveBlueprintModuleCandidate.mock.calls[1]?.[0]).toEqual({verifyOnly:true,candidateId:id,parentNodeId:null})
    expect(page.notice.value).toContain('原候选已确认')
    expect(save).toHaveBeenCalledOnce()
    expect(rows.filter(row=>row['rowid']===id)).toHaveLength(1)
    expect(rows.some(row=>row['name']==='Second')).toBe(false)
  })

  it.each(['replace','extra','originalValue','suggestedValue'])('rejects stale form proof %s',async change=>{
    const {page,state,view,save}=await setup({nodeId:'NODE-1'})
    aiRunner.run.mockResolvedValueOnce(JSON.stringify(aiDraft('Suggested','module')))
    await page.ai.generateFormAi()
    const candidate=state.blueprintPageRuntime.value.resolveView(requireDataViewKey(page.ai.aiCandidateViewKey.value))!
    const row=candidate.rows.find(item=>item['field']==='capabilityName')!
    expect(row['value']).toBe('Suggested')
    if(change==='replace')candidate.replaceRows(candidate.rows.map(item=>item===row?{...item,candidateLabel:'Other',value:'Other'}:item))
    else if(change==='extra')candidate.appendRow({...row,candidateId:'extra',field:'extra'})
    else row[change]='Other'
    page.ai.confirmFormAi()
    expect(view.hasEditingChanges('NODE-1')).toBe(false)
    expect(page.error.value).toContain('候选')
    expect(page.ai.formAiPreview.value).toBeUndefined()
    expect(save).not.toHaveBeenCalled()
  })

  it.each([true, false])('shows the rejection effect for an independently replaced draft %s', async independentDraft => {
    const {state, wrapper} = await setup({nodeId:'NODE-1', blueprintTab:'pageDesign'})
    const decide = vi.fn()
    state.pageAiReview.value = [{
      name:'script.js', nodeId:'NODE-1', requestId:'review', description:'工单',
      sourceText:'原定义', planningText:'工单登记', validation:'未执行', independentDraft,
      before:'原稿', proposed:'同文', readDraft:() => '同文', available:() => true, decide,
    }]
    await flushPromises()
    const actions = wrapper.get('.page-design-pane__review').findAll('button')
    const reject = actions.find(button => button.text().includes('拒绝候选'))
    expect(reject?.text()).toBe(independentDraft ? '拒绝候选，保留人工稿' : '拒绝候选，恢复原稿')
    await reject?.trigger('click')
    expect(decide).toHaveBeenCalledWith('reject','同文')
  })
})
