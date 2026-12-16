import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {DOMWrapper, flushPromises} from '@vue/test-utils'
import {ElTree} from 'element-plus'
import {getVuePageEntry} from '@/registries/vue-page-registry'
import {installDesignPageHooks, fixture, sourceButton, editParameter, parameterCell, parameterEditor, page, treePath, select, writes, afterMetadataSave, writeBound, boundNumber} from './data-space-design-page.fixtures'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {openLowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/design'
import {FieldValueFunction, RendererButton, RendererForm, RendererDialog} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceModelEditor from '@/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue'
import {VueFlow, useVueFlow} from '@vue-flow/core'
import {RendererGraph} from '@spark-appworks/spark-component'
import {DataSpaceLayoutEdit} from '@/views/features/data-platform/data-set-management/design/graph/data-space-layout-edit'

vi.mock('@/platform-adapters/data-space/design', () => ({openLowcodeDataSpaceDesignSession: vi.fn()}))
const assertProject = vi.hoisted(() => vi.fn())
vi.mock('@/platform-adapters/data-space/runtime', () => ({
  loadLowcodeRuntimeScenario: vi.fn(),
  readLowcodeExecutionProject: () => ({projectId: 'APP', assertCurrent: assertProject}),
}))
vi.mock('@/platform-adapters/lowcode-http', async importOriginal => {
  const actual = await importOriginal<typeof import('@/platform-adapters/lowcode-http')>()
  return {...actual, lowcodeApi: Object.assign(Object.create(actual.lowcodeApi), {
    readRequestScope: () => ({token:'PAGE-TEST',headers:{'X-AppId':'APP'}}),
  })}
})
vi.mock('@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview', () => ({BlueprintWorkspaceDataView: class {
  dataSet: DataSet
  view: DataView
  constructor(dataSet: DataSet) {this.dataSet=dataSet;this.view = dataSet.getView('Base_NavigationInfo', 'default')!}
  async loadProjectTree() {return {nodeId:'ROOT',parentNodeId:'',projectId:'APP',kind:'module',capability:{name:'App'},source:{},children:[]}}
  treeProjection() {return {nodeId:'ROOT',parentNodeId:'',projectId:'APP',kind:'module',capability:{name:'App'},source:{},children:[]}}
  dispose() {}
},isBlueprintViewAttachedToRuntime:(runtime:PageRuntime,scenarioId:string,workspace:{dataSet:DataSet;view:DataView})=>{
  const dataSet=runtime.getDataSet(scenarioId),view=workspace.view
  return dataSet===workspace.dataSet&&dataSet?.getView(view.tableName,view.viewId)===view
}}))

installDesignPageHooks()

describe('native data-space design entry', () => {
  it('keeps only the blueprint path registration and no self-built design short path', () => {
    const entry = getVuePageEntry('/features/data-platform/data-set-management/design/ui/data-set-design-page')
    expect(entry?.source).toBe('src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue')
    expect(entry?.scope).toBe('app')
    expect(getVuePageEntry('/data-space-design')).toBeUndefined()
  })

  it.each(['', '?scenarioId=A&scenarioId=B', '?scenarioId=..', '?scenarioId=a%2Fb'])('rejects missing or invalid target IDs without opening metadata: %s', async query => {
    fixture()
    const {wrapper} = await page(query)
    expect(wrapper.get('[role="alert"]').text()).toContain('目标数据空间 ID 无效')
    expect(openLowcodeDataSpaceDesignSession).not.toHaveBeenCalled()
  })

  it('groups fields and multiple named views under formal models and separates relations from cascades', async () => {
    const f = fixture()
    const {wrapper} = await page()
    expect(openLowcodeDataSpaceDesignSession).toHaveBeenCalledTimes(1)
    expect(openLowcodeDataSpaceDesignSession).toHaveBeenCalledWith('A',
      expect.objectContaining({blueprintTreeProjection: expect.any(Function)}))
    expect(f.sessions[0]?.metadataDataSet.scenarioId).toBe('META')
    expect(wrapper.text()).toContain('空间 A')
    const tree = wrapper.getComponent(ElTree)
    for (const label of ['Orders', 'Customers']) {
      for (const id of treePath(tree.props('data') ?? [], label) ?? []) {
        if (tree.vm.getNode(id).expanded) continue
        const button = wrapper.findAll('[data-design-node]').find(item => item.attributes('data-design-node') === id)!
        const arrow = button.element.closest('.el-tree-node__content')!.querySelector('.el-tree-node__expand-icon')!
        await new DOMWrapper(arrow).trigger('click'); await flushPromises()
      }
    }
    for (const group of wrapper.findAll('[data-design-node]').filter(item => item.text() === '数据视图（2）')) {
      const arrow = group.element.closest('.el-tree-node__content')!.querySelector('.el-tree-node__expand-icon')!
      await new DOMWrapper(arrow).trigger('click'); await flushPromises()
    }
    expect(wrapper.findComponent(DataSpaceViewEditor).exists()).toBe(false)
    const nodes = wrapper.findAll('[data-design-node]')
    expect(nodes.map(item => item.text())).toEqual(expect.arrayContaining(['Orders', 'Customers', '字段（1）', '数据视图（2）', '模型关系', '数据级联']))
    const shared = nodes.filter(item => item.text() === 'shared')
    expect(shared).toHaveLength(2)
    await shared[0]!.trigger('click'); await flushPromises()
    expect(wrapper.get('[data-definition-detail]').text()).toContain('12')
    expect(wrapper.get('[data-definition-detail]').text()).toContain('treeConfig')
    await shared[1]!.trigger('click'); await flushPromises()
    expect(wrapper.get('[data-definition-detail]').text()).toContain('24')
    expect(writes(f)).toHaveLength(0)
  })

  it('opens input parameters in the standard dialog and cancels the original overlay without submitting', async () => {
    const f = fixture({missing: true})
    const {wrapper, instance} = await page('?scenarioId=A', true)
    await select(wrapper, '输入参数')
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '输入参数设置')
    expect(dialog?.props('modelValue')).toBe(true)
    expect(dialog?.props('dataViewKey')).toContain('@Base_DataSet@default')
    expect(dialog?.props('width')).toBe('min(860px, calc(100vw - 32px))')
    expect(sourceButton(wrapper, 'close-parameters').text()).toBe('取消')
    expect(sourceButton(wrapper, 'save-parameters').text()).toBe('确定')
    await editParameter(wrapper, '描述 1', '取消的草稿')
    await sourceButton(wrapper, 'close-parameters').trigger('click'); await flushPromises()
    expect(dialog?.props('modelValue')).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataSet', 'default')?.hasEditingChanges()).toBe(false)
    expect(writes(f)).toHaveLength(0)
    await select(wrapper, '输入参数')
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(dialog?.props('modelValue')).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0)
  })

  it('edits parameter cells directly and cancels all changes through the original field', async () => {
    const f=fixture({missing:true}),{wrapper,instance}=await page('?scenarioId=A',true)
    await select(wrapper,'输入参数')
    await editParameter(wrapper,'描述 1','已确认行')
    await editParameter(wrapper,'描述 1','后续修改')
    expect(instance.isDirty).toBe(true)
    expect(parameterEditor(wrapper).find('[data-json-save-row]').exists()).toBe(false)
    expect(writes(f)).toHaveLength(0)
    await sourceButton(wrapper,'close-parameters').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false)
    const view=f.sessions[0]!.metadataDataSet.getView('Base_DataSet')!
    expect(view.hasEditingChanges()).toBe(false)
    await select(wrapper,'输入参数')
    expect(parameterCell(wrapper,0,1).get('input').element).not.toHaveProperty('value','后续修改')
  })

  it('opens a space without pagedata, edits in the original DataView and confirms persistence by reopening', async () => {
    const f = fixture({missing: true})
    const {wrapper, instance} = await page('?scenarioId=A', true)
    expect(wrapper.text()).toContain('尚无视图配置')
    await select(wrapper, '输入参数')
    await editParameter(wrapper, '描述 1', '新的描述')
    expect(instance.isDirty).toBe(true)
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataSet', 'default')!
    expect(view.getEditingRow('A')?.['inputParams']).toContain('新的描述')
    expect(writes(f)).toHaveLength(0)
    await sourceButton(wrapper, 'save-parameters').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('保存并回读确认')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(1)
    expect(f.parameters).toContain('"extra":7')
    const reopened = await page('?scenarioId=A', true)
    await select(reopened.wrapper, '输入参数')
    expect(parameterCell(reopened.wrapper, 0, 1).get('input').element).toHaveProperty('value','新的描述')
    expect(f.stored.size).toBe(0)
  })

  it.each([{hiddenFieldOwner: true}, {unmatchedFieldOwner: true}])('reports records that cannot be placed under a readable model: %j', async options => {
    const f = fixture(options)
    const {wrapper, instance} = await page()
    expect(wrapper.get('[data-tree-warning]').text()).toContain('字段有 1 条记录无法定位到可读的模型或身份')
    await select(wrapper, '未归类定义（1）')
    await select(wrapper, '记录 1 · 订单编号 · F1')
    expect(wrapper.get('[data-definition-detail]').text()).toContain('订单编号')
    expect(wrapper.get('[data-unplaced-reason]').text()).toContain(options.hiddenFieldOwner ? '所属模型身份不可读' : '所属模型未出现在当前可读模型列表')
    if (options.hiddenFieldOwner) expect(wrapper.get('[data-definition-detail]').text()).not.toContain('M1')
    else expect(wrapper.get('[data-definition-detail]').text()).toContain('MISSING')
    expect(wrapper.get('[data-unplaced-reason]').text()).toContain('保留原记录')
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!.rows).toHaveLength(1)
  })

  it('keeps unreadable orphan names and ownership out of labels, titles and detail', async () => {
    const f = fixture({unmatchedFieldOwner: true, hiddenFieldProperties: ['Name', 'dataModelId']})
    const {wrapper} = await page()
    await select(wrapper, '记录 1 · 不可读 · F1')
    expect(wrapper.get('[data-unplaced-reason]').text()).toContain('所属模型身份不可读')
    expect(wrapper.html()).not.toContain('订单编号')
    expect(wrapper.html()).not.toContain('MISSING')
    expect(writes(f)).toHaveLength(0)
  })

  it('keeps unplaced input definitions read-only across reopening and target spaces', async () => {
    const f = fixture({sourceFields: [{rowid: 'ORPHAN_INPUT', dataModelId: '', Name: '未归属入参', type: 'inputParams', ValueFun: '{"Type":"GetInputParam","ParamName":"customer"}'}]})
    const a = await page(), b = await page('?scenarioId=B')
    for (const [target, mounted] of [['A', a], ['B', b]] as const) {
      await select(mounted.wrapper, '记录 1 · 未归属入参 · ORPHAN_INPUT')
      expect(mounted.wrapper.get('[data-unplaced-reason]').text()).toContain('所属模型身份为空或无效')
      const detail = mounted.wrapper.get('[data-definition-detail]')
      expect(detail.findAll('dt').map(field => field.text())).toContain('dataSetId')
      expect(detail.findAll('dd').map(field => field.text())).toContain(target)
      expect(mounted.wrapper.findComponent(FieldValueFunction).exists()).toBe(false)
      expect(mounted.instance.isDirty).toBe(false)
    }
    await a.wrapper.findAll('button').find(button => button.text() === '重新打开')!.trigger('click'); await flushPromises()
    await select(a.wrapper, '记录 1 · 未归属入参 · ORPHAN_INPUT')
    expect(a.wrapper.get('[data-unplaced-reason]').text()).toContain('所属模型身份为空或无效')
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('does not expose an unreadable record identity in diagnostic navigation', async () => {
    const f = fixture({hiddenFieldProperties: ['rowid']})
    const {wrapper} = await page()
    await select(wrapper, '记录 1 · 订单编号 · 不可读')
    expect(wrapper.get('[data-unplaced-reason]').text()).toContain('记录身份不可读')
    expect(wrapper.html()).not.toContain('F1')
    expect(writes(f)).toHaveLength(0)
  })

  it('protects an active view draft when opening unplaced definitions', async () => {
    const f = fixture({unmatchedFieldOwner: true})
    const {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('31')
    await wrapper.get('[data-action="show-unplaced"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('请先保存或明确处理当前视图草稿')
    expect((await boundNumber(wrapper, 'pageSize')).element).toHaveProperty('value', '31')
    expect(instance.isDirty).toBe(true)
    await wrapper.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    await wrapper.get('[data-action="show-unplaced"]').trigger('click'); await flushPromises()
    expect(wrapper.get('.design-detail h2').text()).toBe('未归类定义（1）')
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(0)
  })

  it.each([{readOnly: true}, {hidden: true}])('keeps denied fields unreadable or unwritable: %j', async options => {
    const f = fixture(options)
    const {wrapper} = await page('?scenarioId=A', true)
    await select(wrapper, '输入参数')
    expect(sourceButton(wrapper, 'save-parameters').attributes('disabled')).toBeDefined()
    if (options.hidden) expect(parameterEditor(wrapper)).toBeUndefined()
    else {
      expect(parameterCell(wrapper, 0, 0).get('input').element).toHaveProperty('value','customer')
      expect(parameterEditor(wrapper).get('[data-json-add]').attributes('disabled')).toBeDefined()
      await parameterCell(wrapper, 0, 0).trigger('click'); await flushPromises()
      expect(parameterCell(wrapper, 0, 0).get('input').attributes('disabled')).toBeDefined()
    }
    expect(writes(f)).toHaveLength(0)
  })

  it('can cancel incomplete parameter edits and does not save a newly added empty name', async () => {
    const f = fixture({missing: true})
    const {wrapper, instance} = await page('?scenarioId=A', true)
    await select(wrapper, '输入参数')
    await parameterEditor(wrapper).get('[data-json-add]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(sourceButton(wrapper, 'save-parameters').attributes('disabled')).toBeUndefined()
    expect(writes(f)).toHaveLength(0)
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('名称不能为空')
    expect(writes(f)).toHaveLength(0)
    await sourceButton(wrapper, 'close-parameters').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(parameterEditor(wrapper)).toBeUndefined()
  })

  it.each(['save', 'verify'] as const)('preserves the shared space row and workbench after parameter %s readback', async action => {
    const f = fixture({missing: true}), {wrapper, instance} = await page('?scenarioId=A', true)
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataSet')!
    expect(wrapper.get('.design-workbench__hero h2').text()).toBe('空间 A')
    expect(wrapper.get('.design-workbench__title-block p').text()).toBe('空间说明 A')
    await select(wrapper, '输入参数'); await editParameter(wrapper, '描述 1', '来源引用声明')
    if (action === 'verify') afterMetadataSave(f, () => f.failNextQuery())
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    if (action === 'verify') {
      expect(f.sessions[0]!.getInputParameterState().status).toBe('readback')
      await sourceButton(wrapper, 'verify-parameters').trigger('click'); await flushPromises()
    }
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataSet')).toBe(view)
    expect(view.requestState).toBe(RequestState.Loaded)
    expect(view.rows[0]).toMatchObject({rowid: 'A', Name: '空间 A', description: '空间说明 A'})
    expect(view.rows[0]?.['inputParams']).toContain('来源引用声明')
    expect(view.fieldAccess(view.rows[0]!, 'Name').read).toBe('visible')
    expect(wrapper.get('.design-workbench__hero h2').text()).toBe('空间 A')
    expect(wrapper.get('.design-workbench__title-block p').text()).toBe('空间说明 A')
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toEqual([]); expect(f.assemblyScopes).toEqual([])
    const fresh = await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataSet')!.rows[0]).toMatchObject({rowid: 'A', Name: '空间 A', description: '空间说明 A', inputParams: f.parameters})
  })

  it.each(['save', 'verify'] as const)('keeps later space parameter edits visible after %s readback', async action => {
    const f = fixture({missing: true}), {wrapper, instance} = await page('?scenarioId=A', true)
    await select(wrapper, '输入参数'); await editParameter(wrapper, '描述 1', '原提交')
    if (action === 'verify') {
      afterMetadataSave(f, () => f.failNextQuery())
      await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    }
    if (action === 'verify') expect(f.sessions[0]!.getInputParameterState().status).toBe('readback')
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataSet')!
    const createQueryView = view.createQueryView.bind(view)
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const held = vi.fn()
    const hold = (target: typeof view) => {
      const load = target.loadFromServer.bind(target)
      vi.spyOn(target, 'loadFromServer').mockImplementationOnce(async options => {
        held(); const result = await load(options); await gate; return result
      })
    }
    if (action === 'save') vi.spyOn(view, 'createQueryView').mockImplementationOnce(id => {
      const verification = createQueryView(id); hold(verification); return verification
    })
    else hold(view)
    await sourceButton(wrapper, `${action}-parameters`).trigger('click'); await flushPromises()
    expect(held).toHaveBeenCalledTimes(1)
    const later = JSON.parse(String(view.getEditingRow('A')?.['inputParams']))
    later[0].Description = '回读期间新修改'
    view.updateEditingValue('A', 'inputParams', JSON.stringify(later))
    release(); await flushPromises()
    expect(view.getEditingRow('A')?.['inputParams']).toContain('回读期间新修改')
    expect(instance.isDirty).toBe(true); expect(writes(f)).toHaveLength(1)
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '输入参数设置')!
    expect(dialog.props('modelValue')).toBe(true)
    expect(wrapper.text()).toContain('仍有未保存修改')
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(2); expect(instance.isDirty).toBe(false)
    const fresh = await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataSet')!.rows[0]?.['inputParams']).toContain('回读期间新修改')
  })

  it('releases the parameter readback registration when the design session is disposed', async () => {
    const f = fixture({missing: true}), {wrapper} = await page('?scenarioId=A', true)
    const session = f.sessions[0]!
    const view = session.metadataDataSet.getView('Base_DataSet')!
    const table = view.dataTable!
    const createQueryView = vi.spyOn(view, 'createQueryView')
    await select(wrapper, '输入参数')
    await editParameter(wrapper, '描述 1', '释放前已确认')
    const queryCount = f.requests.filter(request => request.url === '/api/DataOperation/GetData').length
    const release = f.holdNextQuery()
    try {
      await sourceButton(wrapper, 'save-parameters').trigger('click')
      await vi.waitFor(() => expect(f.requests.filter(request => request.url === '/api/DataOperation/GetData')).toHaveLength(queryCount + 1))
      const [viewId] = createQueryView.mock.calls[0]!
      const verification = table.getView(viewId)
      expect(verification).toBeDefined()
      expect(f.parameters).toContain('释放前已确认')
      session.dispose()
      expect(verification?.destroyed).toBe(true)
      release()
      await flushPromises()
      expect(table.getView(viewId)).toBeUndefined()
      expect(writes(f)).toHaveLength(1)
    } finally {release()}
  })

  it('explicitly discards a later parameter patch to recover a confirmed write after readback failure', async () => {
    const f = fixture({missing: true}), {wrapper, instance} = await page('?scenarioId=A', true)
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataSet')!
    await select(wrapper, '输入参数')
    await editParameter(wrapper, '描述 1', '确认写入值')
    const queryCount = f.requests.filter(request => request.url === '/api/DataOperation/GetData').length
    const release = f.holdNextQuery(true)

    await sourceButton(wrapper, 'save-parameters').trigger('click')
    await vi.waitFor(() => expect(f.requests.filter(request => request.url === '/api/DataOperation/GetData')).toHaveLength(queryCount + 1))
    expect(f.parameters).toContain('确认写入值')
    const later = JSON.parse(String(view.rows[0]?.['inputParams']))
    later[0].Description = '明确放弃的新修改'
    view.updateEditingValue('A', 'inputParams', JSON.stringify(later))
    release()
    await flushPromises()

    expect(writes(f)).toHaveLength(1)
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(f.sessions[0]!.getInputParameterState()).toEqual({status: 'readback', pending: true})
    const verify = sourceButton(wrapper, 'verify-parameters')
    expect(verify.text()).toBe('放弃本地新修改并核验')
    await verify.trigger('click'); await flushPromises()

    expect(writes(f)).toHaveLength(1)
    expect(view.rows[0]?.['inputParams']).toContain('确认写入值')
    expect(view.rows[0]?.['inputParams']).not.toContain('明确放弃的新修改')
    expect(view.hasEditingChanges('A')).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect(f.sessions[0]!.getInputParameterState()).toEqual({status: 'idle', pending: false})
  })

  it.each(['cancel', 'save'] as const)('retains parameter edits made before confirmation and can %s them without replaying the first write', async next => {
    const f = fixture({overviewOnly: true}), {wrapper, instance} = await page('?scenarioId=A', true)
    const dataSet = f.sessions[0]!.metadataDataSet, view = dataSet.getView('Base_DataSet')!
    const save = dataSet.saveChanges.bind(dataSet)
    await select(wrapper, '输入参数'); await editParameter(wrapper, '描述 1', '已确认声明')
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      const later = JSON.parse(String(view.rows[0]?.['inputParams']))
      later[0].Description = '后续编辑'
      view.updateEditingValue('A', 'inputParams', JSON.stringify(later))
      return result
    })
    const initialViews = [...view.dataTable!.viewList]
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(f.sessions).toHaveLength(1)
    expect(f.sessions[0]!.getInputParameterState()).toEqual({status: 'idle', pending: true})
    expect(writes(f)).toHaveLength(1); expect(f.parameters).toContain('已确认声明')
    expect(view.getEditingRow('A')?.['inputParams']).toContain('后续编辑')
    expect(instance.isDirty).toBe(true); expect(wrapper.text()).toContain('仍有未保存修改')
    expect(parameterEditor(wrapper).exists()).toBe(true)
    expect(view.dataTable!.viewList).toEqual(initialViews)
    await sourceButton(wrapper, next === 'save' ? 'save-parameters' : 'close-parameters').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(next === 'save' ? 2 : 1)
    expect(f.fileWrites).toEqual([])
    expect(dataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    expect(wrapper.get('.design-workbench__hero h2').text()).toBe('空间 A')
    const fresh = await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataSet')!.rows[0]?.['inputParams']).toContain(next === 'save' ? '后续编辑' : '已确认声明')
  })

  it('keeps an unknown parameter write pending after verification without replaying it', async () => {
    const f = fixture({missing: true}); f.loseNextResponse()
    const {wrapper, instance} = await page('?scenarioId=A', true)
    await select(wrapper, '输入参数')
    await editParameter(wrapper, '描述 1', '已写但丢回执')
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(sourceButton(wrapper, 'save-parameters').attributes('disabled')).toBeDefined()
    expect(sourceButton(wrapper, 'close-parameters').attributes('disabled')).toBeDefined()
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '输入参数设置')!
    dialog.vm.$emit('update:modelValue', false); await flushPromises()
    expect(dialog.props('modelValue')).toBe(true)
    expect(writes(f)).toHaveLength(1)
    await sourceButton(wrapper, 'verify-parameters').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(instance.isDirty).toBe(false)
    expect(wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(dialog.props('modelValue')).toBe(true)
    expect(f.sessions[0]!.getInputParameterState()).toEqual({status: 'idle', pending: false})
    const fresh = await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataSet')!.rows[0]?.['inputParams']).toContain('已写但丢回执')
  })

  it('keeps an unknown save in another Base_DataSet view isolated from parameter reload', async () => {
    const f = fixture({missing: true}), {wrapper} = await page('?scenarioId=A', true)
    const session = f.sessions[0]!, dataSet = session.metadataDataSet
    const parameters = dataSet.getView('Base_DataSet', 'default')!
    const unrelated = parameters.createQueryView('unrelatedParameterView')
    await unrelated.loadFromServer({allPages: true})
    unrelated.updateEditingValue('A', 'inputParams', '[{"rowid":"OTHER","Name":"isolated"}]')
    f.loseNextResponse()
    await expect(dataSet.saveChanges({views: [{tableName: 'Base_DataSet', viewId: unrelated.viewId, ids: ['A']}]}))
      .rejects.toThrow(/response lost/)
    expect(unrelated.hasUnconfirmedSave).toBe(true)

    await session.reloadInputParameters({discardPending: false})

    expect(unrelated.hasUnconfirmedSave).toBe(true)
    expect(unrelated.getEditingRow('A')?.['inputParams']).toContain('isolated')
    expect(writes(f)).toHaveLength(1)
    wrapper.unmount()
  })

  it.each(['unchanged', 'third-value'] as const)('retains the original parameter capture when persisted data is %s', async outcome => {
    const f = fixture({missing: true}), {wrapper} = await page('?scenarioId=A', true)
    const session = f.sessions[0]!, view = session.metadataDataSet.getView('Base_DataSet', 'default')!
    const original = f.parameters
    await select(wrapper, '输入参数'); await editParameter(wrapper, '描述 1', '待核验值')
    f.loseNextResponse()
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(writes(f)).toHaveLength(1)
    if (outcome === 'unchanged') f.setParameters(original)
    else f.setParameters('[{"rowid":"P9","Name":"独立修改"}]')

    for (let attempt = 0; attempt < 2; attempt++) {
      await sourceButton(wrapper, 'verify-parameters').trigger('click'); await flushPromises()
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(session.getInputParameterState()).toEqual({status: 'unknown', pending: true})
      expect(view.getEditingRow('A')?.['inputParams']).toContain('待核验值')
      expect(wrapper.text()).toContain('SPARK_SAVE_UNVERIFIABLE')
      expect(writes(f)).toHaveLength(1)
    }
    const fresh = await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataSet')!.rows[0]?.['inputParams']).toBe(f.parameters)
    wrapper.unmount()
  })

  it.each(['other','presence'])('rejects parameter commands after the session owner query context changes (%s)', async mode => {
    const f = fixture({missing: true}), {wrapper} = await page('?scenarioId=A', true)
    const session = f.sessions[0]!, view = session.metadataDataSet.getView('Base_DataSet', 'default')!
    view.queryContext = mode === 'other' ? {dataSpaceId: 'OTHER'} : {...view.queryContext, source:undefined}

    expect(() => session.stageInputParameters({expectedValue: view.rows[0]?.['inputParams'], value: []}))
      .toThrow(/DATA_SPACE_INPUT_PARAMETERS_CONTEXT/)
    expect(writes(f)).toHaveLength(0)
    wrapper.unmount()
  })

  it('preserves a newer parameter patch when discard waits for capture verification', async () => {
    const f = fixture({missing: true}), {wrapper} = await page('?scenarioId=A', true)
    const session = f.sessions[0]!, view = session.metadataDataSet.getView('Base_DataSet', 'default')!
    const original = f.parameters
    await select(wrapper, '输入参数'); await editParameter(wrapper, '描述 1', '待核验值')
    f.loseNextResponse()
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    f.setParameters(original)
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const save = session.metadataDataSet.saveChanges.bind(session.metadataDataSet)
    const held = vi.spyOn(session.metadataDataSet, 'saveChanges').mockImplementationOnce(async options => {
      await gate
      return save(options)
    })
    const reload = session.reloadInputParameters({discardPending: true})
    await vi.waitFor(() => expect(held).toHaveBeenCalledTimes(1))
    view.updateEditingValue('A', 'inputParams', '[{"rowid":"P1","Name":"稍后编辑"}]')
    release()
    await expect(reload).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(writes(f)).toHaveLength(1)
    expect(view.getEditingRow('A')?.['inputParams']).toContain('稍后编辑')
    expect(session.getInputParameterState().pending).toBe(true)
    wrapper.unmount()
  })

  it('keeps a native save with an invalid receipt in verification state', async () => {
    const f = fixture({missing: true}), {wrapper} = await page('?scenarioId=A', true)
    const session = f.sessions[0]!, dataSet = session.metadataDataSet
    const view = dataSet.getView('Base_DataSet', 'default')!
    await select(wrapper, '输入参数'); await editParameter(wrapper, '描述 1', '回执待核验')
    const nativeSave = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementation(async (...args) => {
      const result = await nativeSave(...args)
      if (!result.data || !args[0]?.views?.some(item => item.tableName === 'Base_DataSet')) return result
      return {...result, data: {...result.data, viewResults: []}}
    })

    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()

    expect(view.hasUnconfirmedSave).toBe(false)
    expect(session.getInputParameterState().status).toBe('readback')
    expect(writes(f)).toHaveLength(1)
    await sourceButton(wrapper, 'verify-parameters').trigger('click'); await flushPromises()
    expect(session.getInputParameterState().status).toBe('idle')
    expect(view.rows[0]?.['inputParams']).toContain('回执待核验')
    expect(writes(f)).toHaveLength(1)
    wrapper.unmount()
  })

  it('retains the original parameter capture when verification returns an incomplete receipt in verification state', async () => {
    const f = fixture({missing: true}), {wrapper} = await page('?scenarioId=A', true)
    const session = f.sessions[0]!, dataSet = session.metadataDataSet
    const view = dataSet.getView('Base_DataSet', 'default')!
    const emptyReceipt = await dataSet.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: ['A']}]})
    expect(emptyReceipt.data?.savedCount).toBe(0)
    await select(wrapper, '输入参数'); await editParameter(wrapper, '描述 1', '恢复回执待核验')
    f.loseNextResponse()
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(view.hasUnconfirmedSave).toBe(true)
    const nativeSave = vi.spyOn(dataSet, 'saveChanges').mockResolvedValueOnce({
      ...emptyReceipt, data: {...emptyReceipt.data!, viewResults: []},
    })
    await sourceButton(wrapper, 'verify-parameters').trigger('click'); await flushPromises()
    expect(nativeSave).toHaveBeenCalledWith({applyEditingRows: false,
      views: [{tableName: 'Base_DataSet', viewId: 'default', ids: ['A']}]})
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(session.getInputParameterState().status).toBe('unknown')
    expect(wrapper.text()).toContain('原提交仍未核验')
    await sourceButton(wrapper, 'verify-parameters').trigger('click'); await flushPromises()
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(view.getEditingRow('A')?.['inputParams']).toContain('恢复回执待核验')
    expect(writes(f)).toHaveLength(1)
    wrapper.unmount()
  })

  it('keeps metadata and relation editing available without invoking unrelated target assembly', async () => {
    const f = fixture({broken: true})
    const {wrapper} = await page('?scenarioId=A', true)
    expect(wrapper.text()).not.toContain('模型关系无法装配')
    await select(wrapper, '原生关系定义')
    expect(wrapper.text()).not.toContain('模型关系无法装配')
    expect(f.assemblyScopes).toEqual([])
    expect(sourceButton(wrapper, 'add-relation').text()).toBe('新增关系草稿')
    expect(wrapper.text()).toContain('Orders')
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    await select(wrapper, '输入参数')
    expect(parameterCell(wrapper, 0, 0).get('input').element).toHaveProperty('value','customer')
  })

  it('disposes late sessions after unmount and isolates separate target calls', async () => {
    const f = fixture({missing: true})
    const firstSession = await f.open('A')
    let release: (() => void) | undefined
    vi.mocked(openLowcodeDataSpaceDesignSession).mockImplementationOnce(() => new Promise(resolve => {release = () => resolve(firstSession)}))
    const first = await page('?scenarioId=A', true)
    first.wrapper.unmount()
    release?.(); await flushPromises()
    expect(firstSession.metadataDataSet.destroyed).toBe(true)
    const a = await page('?scenarioId=A', true)
    const b = await page('?scenarioId=B', true)
    await select(a.wrapper, '输入参数')
    await editParameter(a.wrapper, '描述 1', 'A 的草稿')
    expect(a.instance.isDirty).toBe(true)
    expect(b.instance.isDirty).toBe(false)
    expect(b.wrapper.text()).toContain('空间 B')
    f.invalidate()
    await sourceButton(a.wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(0)
    expect(a.wrapper.text()).toMatch(/SPARK_(EXECUTION_SCOPE|QUERY_CONTEXT)_STALE/)
    expect(a.wrapper.findComponent(RendererGraph).exists()).toBe(false)
    expect(a.wrapper.text()).not.toContain('输入参数已保存并回读确认')
  })
})

describe('native design graph migration', () => {
  it.each(['addApi', 'updateApi', 'deleteApi'])('keeps formal models referenced by legacy %s visible, selectable and in saved layout', async operation => {
    const f = fixture(); f.setModelValues({[operation]: 'Customers'})
    const {wrapper, instance} = await page()
    const flow = wrapper.getComponent(VueFlow)
    expect(flow.props('nodes')!.map(node => node.data.title)).toEqual(['Orders', 'Customers'])
    expect(flow.props('edges')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('端点未唯一绑定')
    const session = f.sessions[0]!, editor = new DataSpaceLayoutEdit(session)
    await editor.initialize()
    expect(session.metadataDataSet.getView('Base_DataModel')!.rows).toHaveLength(2)
    const before = session.viewState!.config
    editor.move({id: 'M2', x: 333, y: 444}); await editor.save()
    const reopened = await f.open('A'), layout = new DataSpaceLayoutEdit(reopened)
    await layout.initialize()
    expect(layout.state().positions['M2']).toEqual({x: 333, y: 444})
    expect(reopened.viewState!.config['tables']).toEqual(before['tables'])
    expect(reopened.viewState!.config['resourceRelations']).toEqual(before['resourceRelations'])
    expect(reopened.metadataDataSet.getView('Base_DataModel')!.rows.find(row => row['rowid'] === 'M1')?.[operation]).toBe('Customers')
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('Customers')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0)
  })

  it('keeps mutually referenced legacy operation models visible and opens the selected formal model', async () => {
    const f = fixture()
    f.setModelValues({addApi: 'Customers', IsBusinessMain: 1})
    f.setModelValues({updateApi: 'Orders'}, 'A', 'M2')
    const {wrapper, instance} = await page()
    const flow = wrapper.getComponent(VueFlow)
    expect(flow.props('nodes')!.map(node => node.data.title)).toEqual(['Orders', 'Customers'])
    const customer = flow.props('nodes')!.find(node => node.data.title === 'Customers')!
    flow.vm.$emit('nodeDoubleClick', {node: customer}); await flushPromises()
    expect(wrapper.get('.design-detail h2').text()).toBe('Customers')
    const models = f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!
    expect(models.currentRow?.['rowid']).toBe('M2')
    expect(models.rows.find(row => row['rowid'] === 'M1')?.['addApi']).toBe('Customers')
    expect(models.rows.find(row => row['rowid'] === 'M2')?.['updateApi']).toBe('Orders')
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })

  it('keeps reference canvas commands in the main toolbar and native recovery commands in its tail', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    const toolbar = wrapper.get('.renderer-graph-toolbar')
    expect(toolbar.get('.renderer-toolbar-lane--start').findAll('button').map(button => button.text())).toEqual([
      '选择', '新增模型', '居中', '全图', '对齐', '放大', '缩小', '输入参数', '复制API', '删除', '保存布局',
    ])
    expect(toolbar.get('.renderer-toolbar-lane--end').findAll('button').map(button => button.text())).toEqual([
      '模型目录', '重新打开', '模型关系', '数据级联', '取消布局修改',
    ])
    const flow = wrapper.getComponent(VueFlow), store = useVueFlow(flow.props('id'))
    const node = flow.props('nodes')!.find(item => item.data.title === 'Orders')!
    flow.vm.$emit('nodeClick', {node: {id: node.id}}); await flushPromises()
    const pointer = f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!.currentRow
    store.setNodes(store.nodes.value.map(item => ({...item, selected: false})))
    await sourceButton(wrapper, 'select-graph-current').trigger('click'); await flushPromises()
    expect(store.nodes.value.filter(item => item.selected).map(item => item.id)).toEqual([node.id])
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!.currentRow).toBe(pointer)
    expect(wrapper.find('.design-detail').exists()).toBe(false)
    await sourceButton(wrapper, 'toggle-directory').trigger('click'); await flushPromises()
    expect(wrapper.get('[aria-label="数据空间层次"]').isVisible()).toBe(true)
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('restores the overview and full-width canvas with an optional DataView-bound model directory', async () => {
    const f = fixture(); f.setModelValues({IsBusinessMain: 1})
    const {wrapper, instance} = await page()
    const overview = wrapper.get('[aria-label="空间工作台概览"]')
    expect(overview.get('.design-workbench__primary-value').text()).toBe('Orders')
    expect(overview.findAll('.design-workbench__metric-value').map(value => value.text())).toContain('2')
    expect(overview.find('input').exists()).toBe(false)
    expect(wrapper.get('[aria-label="数据空间层次"]').isVisible()).toBe(false)
    expect(wrapper.get('.design-layout').classes()).not.toContain('design-layout--directory')
    expect(wrapper.get('.graph-node--danger').text()).toContain('主业务')
    await sourceButton(wrapper, 'toggle-directory').trigger('click'); await flushPromises()
    expect(wrapper.get('[aria-label="数据空间层次"]').isVisible()).toBe(true)
    await select(wrapper, 'Orders')
    expect(wrapper.getComponent(DataSpaceModelEditor).props('modelId')).toBe('M1')
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    await sourceButton(wrapper, 'toggle-directory').trigger('click'); await flushPromises()
    expect(wrapper.get('[aria-label="数据空间层次"]').isVisible()).toBe(false)
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
  })

  it('restores reference source captions and model badges while retaining native graph interactions', async () => {
    const f = fixture()
    f.setModelValues({Type: 'table', IsBusinessMain: 1, IsBusiness: 1, description: '订单业务说明'})
    f.setModelValues({Type: 'table', IsBusinessMain: 0, IsBusiness: 0}, 'A', 'M2')
    const {wrapper, instance} = await page()
    const flow = wrapper.getComponent(VueFlow)
    const orders = flow.props('nodes')!.find(node => node.data.title === 'Orders')!
    const customers = flow.props('nodes')!.find(node => node.data.title === 'Customers')!
    expect(orders.data).toMatchObject({caption: '数据库表', description: '订单业务说明', badge: {label: '主业务', tone: 'danger'}})
    expect(customers.data).toMatchObject({caption: '数据库表', badge: {label: '普通模型', tone: 'primary'}})
    expect(wrapper.get('.design-canvas-panel__type-list').text()).toContain('数据库表')
    const models = f.sessions[0]!.metadataDataSet.getView('Base_DataModel', 'default')!
    expect(models.rows.map(row => row['Type'])).toEqual(['table', 'table'])
    flow.vm.$emit('nodeClick', {node: customers}); await flushPromises()
    expect(models.currentRow?.['rowid']).toBe('M2'); expect(wrapper.find('.design-detail').exists()).toBe(false)
    flow.vm.$emit('nodeDoubleClick', {node: customers}); await flushPromises()
    expect(wrapper.getComponent(DataSpaceModelEditor).props('modelId')).toBe('M2')
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    f.setModelValues({IsBusinessMain: 0, IsBusiness: 1})
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '重新打开')!.trigger('click')
    await flushPromises()
    expect(wrapper.getComponent(VueFlow).props('nodes')!.find(node => node.data.title === 'Orders')!.data.badge)
      .toEqual({label: '业务模型', tone: 'primary'})
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
  })

  it('keeps the canvas primary, selects on click and opens model details only on double click', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    expect(wrapper.find('.design-detail').exists()).toBe(false)
    const flow = wrapper.getComponent(VueFlow)
    const node = flow.props('nodes')!.find(item => item.data?.['title'] === 'Orders')!
    flow.vm.$emit('nodeClick', {node: {id: node.id}}); await flushPromises()
    expect(wrapper.find('.design-detail').exists()).toBe(false)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel', 'default')?.currentRow?.['rowid']).toBe('M1')
    flow.vm.$emit('nodeDoubleClick', {node: {id: node.id}}); await flushPromises()
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === 'Orders')!
    expect(dialog?.props('modelValue')).toBe(true)
    // The workspace retains the space context; its nested editor binds the model.
    expect(dialog.props('dataViewKey')).toBe(`${f.sessions[0]!.metadataDataSet.scenarioId}@Base_DataSet@default`)
    expect(wrapper.getComponent(DataSpaceModelEditor).findAllComponents(RendererForm).some(form =>
      form.props('dataViewKey') === `${f.sessions[0]!.metadataDataSet.scenarioId}@Base_DataModel@default`)).toBe(true)
    expect(wrapper.getComponent(DataSpaceModelEditor).props('modelId')).toBe('M1')
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    expect(wrapper.find('.design-detail').exists()).toBe(false)
    expect(wrapper.findComponent(VueFlow).exists()).toBe(true)
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('prevents closing the definition dialog while its DataView has a draft and releases after cancellation', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelEditor)
    await writeBound(editor, 'description', 'dialog draft')
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === 'Orders')!
    expect(dialog?.props('closeDisabled')).toBe(true)
    dialog.vm.$emit('update:modelValue', false); await flushPromises()
    expect(wrapper.findComponent(DataSpaceModelEditor).exists()).toBe(true)
    expect(instance.isDirty).toBe(true)
    await sourceButton(editor, 'cancel-model').trigger('click'); await flushPromises()
    expect(dialog.props('closeDisabled')).toBe(false)
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    expect(wrapper.find('.design-detail').exists()).toBe(false)
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
  })

  it('opens input parameters directly from the canvas toolbar without another definition dialog', async () => {
    const f = fixture(), {wrapper} = await page('?scenarioId=A', true)
    const button = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === '输入参数')!
    await button.get('button').trigger('click'); await flushPromises()
    expect(wrapper.find('.design-detail').exists()).toBe(false)
    expect(wrapper.findAllComponents(RendererDialog).filter(item => item.props('modelValue'))).toHaveLength(1)
    expect(parameterCell(wrapper, 0, 1).exists()).toBe(true)
    await sourceButton(wrapper, 'close-parameters').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(0)
  })

  it('opens the existing relation editor from its bound edge without staging writes', async () => {
    const f = fixture()
    const initial = await f.open('A'); initial.dispose()
    const config = JSON.parse(f.stored.get('A')!)
    config.resourceRelations = [{relationId: 'ORDERS', parentTable: 'CustomersAlias', childTable: 'OrdersAlias',
      filterExpression: {field: 'parentId', operator: 'eq', value: {Type: 'GetTableField', Field: 'CustomersAlias.rowid'}}}]
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page()
    const flow = wrapper.getComponent(VueFlow)
    expect(flow.props('edges')).toHaveLength(1)
    flow.vm.$emit('edgeDoubleClick', {edge: {id: flow.props('edges')![0]!.id}}); await flushPromises()
    expect(wrapper.get('.design-detail h2').text()).toBe('ORDERS')
    expect(wrapper.find('[data-action="save-relations"]').exists()).toBe(true)
    expect(f.sessions.at(-1)!.metadataDataSet.getView('DataResourceRelationDefinition', 'default')?.currentRow?.['relationId']).toBe('ORDERS')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('opens the existing model editor from the standard graph and keeps dirty selection guarded', async () => {
    const f = fixture()
    const {wrapper} = await page()
    const session = f.sessions[0]!
    const flow = wrapper.getComponent(VueFlow)
    const orders = flow.props('nodes')!.find(node => node.data?.['title'] === 'Orders')!
    const customers = flow.props('nodes')!.find(node => node.data?.['title'] === 'Customers')!
    expect(orders).toBeDefined(); expect(customers).toBeDefined()
    flow.vm.$emit('nodeDoubleClick', {node: {id: orders.id}}); await flushPromises()
    const editor = wrapper.getComponent(DataSpaceModelEditor)
    expect(editor.props('modelId')).toBe('M1')
    await writeBound(editor, 'description', 'unsaved graph edit')
    flow.vm.$emit('nodeClick', {node: {id: customers.id}}); await flushPromises()
    expect(wrapper.getComponent(DataSpaceModelEditor).props('modelId')).toBe('M1')
    expect(wrapper.text()).toContain('请先保存、取消或核验当前模型配置')
    expect(session.metadataDataSet.getView('Base_DataModel', 'default')?.currentRow?.['rowid']).toBe('M1')
    expect(writes(f)).toHaveLength(0)
  })
})


describe('metadata invalidation ownership', () => {
  it('updates the bound array header draft without rebuilding the space overview', async () => {
    const {DataSpaceWorkbench} = await import('@/views/features/data-platform/data-set-management/design/workbench/data-space-workbench')
    const f = fixture({overviewOnly: true, allowArrayEdit: true, allowFieldEdit: true,
      editableFieldProperties: ['description', 'Order'], sourceFields: [
        {rowid: 'F1', dataModelId: 'M1', Name: 'name', description: '名称', type: 'dataModel', FieldType: 'string', IsOutput: 1, IsPKey: 1, Order: 0},
      ]})
    f.setModelValues({Type: '数组', PrimaryKeyFields: 'name', items: '[{"name":"before"}]'})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click'); await flushPromises()
    const body = new DOMWrapper(document.body)
    await body.get('[data-action="array-headers"]').trigger('click'); await flushPromises()
    const headers = wrapper.getComponent({name: 'DataSpaceArrayHeaders'})
    const draft = resolveDataViewKey(headers.getComponent(RendererForm).props('dataViewKey'), f.sessions[0]!.metadataDataSet)!
    const refresh = vi.spyOn(DataSpaceWorkbench.prototype, 'refresh')
    try {
      draft.updateEditingValue('array', 'headerDraft', JSON.stringify([{id: 'F1', name: 'name', label: '局部表头草稿', order: 0, primary: true}]))
      await flushPromises()
      expect(body.text()).toContain('局部表头草稿')
      expect(body.get('[data-action="save-array"]').attributes('disabled')).toBeDefined()
      expect(refresh).not.toHaveBeenCalled()
      expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!.getEditingRow('M1')?.['items']).toBe('[{"name":"before"}]')
      expect(writes(f)).toEqual([]); expect(f.fileWrites).toEqual([])
      await body.get('[data-action="cancel-array-headers"]').trigger('click'); await flushPromises()
      await body.get('[data-action="cancel-array"]').trigger('click'); await flushPromises()
      expect(instance.isDirty).toBe(false)
      expect(f.sessions[0]!.metadataDataSet.getTable(draft.tableName)).toBeUndefined()
    } finally {refresh.mockRestore()}
  })

  it('refreshes bound space projections after formal query results change', async () => {
    const f = fixture({overviewOnly: true})
    const {wrapper} = await page()
    const models = f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!
    expect(wrapper.text()).toContain('未设置')
    f.setModelValues({IsBusinessMain: 1})
    await models.refresh()
    expect(models.requestState).toBe(RequestState.Loaded)
    await flushPromises()
    expect(wrapper.get('.design-workbench__primary-value').text()).toBe('Orders')
    expect(writes(f)).toEqual([]); expect(f.fileWrites).toEqual([])
  })
})
  it('registers the Agent Workflow file resource through the definition DataViews and DataSet save', async () => {
    const f = fixture()
    const {wrapper} = await page()
    await wrapper.get('[data-design-node="models"]').trigger('click'); await flushPromises()
    expect(sourceButton(wrapper, 'add-file-resource-agent-workflow-files').attributes('disabled')).toBeUndefined()
    await sourceButton(wrapper, 'add-file-resource-agent-workflow-files').trigger('click'); await flushPromises()

    expect(f.fileWrites, wrapper.text()).toHaveLength(1)
    const saved = JSON.parse(f.stored.get('A')!) as {tables: Record<string, {resourceType?: string; resourceId?: string; columns?: unknown[]; views?: Record<string, unknown>}>}
    expect(saved.tables['AgentWorkflowFiles']).toMatchObject({resourceType: 'file', resourceId: 'agent-workflow-files',
      columns: [{name: 'workflowId', type: 'string', isPrimaryKey: true}, {name: 'fileName', type: 'string'},
        {name: 'timestamp', type: 'string'}, {name: 'content', type: 'string'}],
      views: {default: {}, directory: {}, design: {}, definition: {}},
    })
    expect(saved.tables['AgentWorkflowFiles']).not.toHaveProperty('modelBinding')
  })

  it.each(['DataTableBindingDefinition', 'DataViewDefinition'])('keeps a confirmed resource receipt when %s readback fails', async tableName => {
    const f = fixture(), {wrapper} = await page()
    await wrapper.get('[data-design-node="models"]').trigger('click'); await flushPromises()
    const view = f.sessions[0]!.metadataDataSet.getView(tableName, 'default')!
    const refresh = vi.spyOn(view, 'requestRefresh').mockRejectedValueOnce(new Error('隔离资源回读失败'))
    try {
      await sourceButton(wrapper, 'add-file-resource-agent-workflow-files').trigger('click'); await flushPromises()
      expect(refresh).toHaveBeenCalledOnce()
      expect(f.fileWrites).toHaveLength(1)
      const reopened = await f.open('A')
      expect(reopened.definitionDataSet?.getView('AgentWorkflowFiles', 'definition')).toBeDefined()
      expect(wrapper.text()).toContain('隔离资源回读失败')
      expect(wrapper.text()).toContain('文件资源绑定已确认')
    } finally {refresh.mockRestore()}
  })

  it.each(['missing', 'partial'])('requires the original resource registration receipt (%s)', async coverage => {
    const f = fixture(), {wrapper} = await page()
    await wrapper.get('[data-design-node="models"]').trigger('click'); await flushPromises()
    const dataSet = f.sessions[0]!.metadataDataSet
    const originalSave = dataSet.saveChanges.bind(dataSet)
    const readback = vi.spyOn(dataSet.getView('DataTableBindingDefinition', 'default')!, 'requestRefresh')
    const save = vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      if (coverage === 'missing') return {success: true}
      const result = await originalSave(options)
      if (!result.data) throw Error('Expected the original resource save receipt')
      return {...result, data: {...result.data, viewResults: result.data.viewResults.filter(item => item.tableName === 'DataTableBindingDefinition')}}
    })
    try {
      await sourceButton(wrapper, 'add-file-resource-agent-workflow-files').trigger('click'); await flushPromises()
      expect(save).toHaveBeenCalledOnce()
      expect(f.fileWrites).toHaveLength(coverage === 'partial' ? 1 : 0)
      expect(readback).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain(coverage === 'partial' ? '文件资源绑定仅部分确认' : '缺少文件资源绑定保存回执')
      expect(wrapper.text()).not.toContain('文件资源绑定已确认')
    } finally {save.mockRestore(); readback.mockRestore()}
  })

  it('keeps later named-view edits outside the original file resource registration', async () => {
    const f = fixture(), {wrapper} = await page()
    await wrapper.get('[data-design-node="models"]').trigger('click'); await flushPromises()
    const view = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition', 'default')!
    const add = view.addRow.bind(view)
    const stage = vi.spyOn(view, 'addRow').mockImplementationOnce(async values => {
      const originalRow = await add(values)
      await add({dataSetId: 'A', tableName: 'OrdersAlias', viewId: 'laterNamed'})
      return originalRow
    })
    try {
      await sourceButton(wrapper, 'add-file-resource-agent-workflow-files').trigger('click'); await flushPromises()
      expect(f.fileWrites).toHaveLength(1)
      const reopened = await f.open('A')
      expect(reopened.definitionDataSet?.getView('AgentWorkflowFiles', 'definition')).toBeDefined()
      expect(reopened.definitionDataSet?.getView('OrdersAlias', 'laterNamed')).toBeUndefined()
      expect([...view.dirtyTracking.pendingCreateIds]).toHaveLength(1)
      expect(view.rows.find(row => row['viewId'] === 'laterNamed')?.['tableName']).toBe('OrdersAlias')
    } finally {stage.mockRestore()}
  })

  it('registers ProjectToolVersion into the explicit 7AB target through formal definition DataViews', async () => {
    const f = fixture(), {wrapper} = await page(`?scenarioId=${LOWCODE_APPLICATION_CATALOG_FORM_KEY}`)
    await wrapper.get('[data-design-node="models"]').trigger('click'); await flushPromises()
    const action = 'add-file-resource-project:tool-version'
    expect(sourceButton(wrapper, action).attributes('disabled')).toBeUndefined()
    await sourceButton(wrapper, action).trigger('click'); await flushPromises()

    expect(f.fileWrites, wrapper.text()).toHaveLength(1)
    const saved = JSON.parse(f.stored.get(LOWCODE_APPLICATION_CATALOG_FORM_KEY)!) as {scenarioId: string; tables: Record<string, {
      resourceType?: string; resourceId?: string; columns?: Array<{name: string}>; views?: Record<string, unknown>}>}
    expect(saved.scenarioId).toBe(LOWCODE_APPLICATION_CATALOG_FORM_KEY)
    expect(saved.tables['ProjectToolVersion']).toMatchObject({resourceType: 'file', resourceId: 'project:tool-version',
      columns: [{name: 'versionKey'}, {name: 'pageId'}, {name: 'fileName'}, {name: 'version'}, {name: 'snapshotFileName'}, {name: 'lastModified'}],
      views: {default: {queryContext: {pageId: '', fileName: 'rule.json'}}},
    })
    expect(saved.tables['ProjectToolVersion']).not.toHaveProperty('modelBinding')
  })

  it('rolls back the binding draft when adding a registered resource view fails', async () => {
    const f = fixture(), {wrapper} = await page()
    await wrapper.get('[data-design-node="models"]').trigger('click'); await flushPromises()
    const dataSet = f.sessions[0]!.metadataDataSet
    const bindings = dataSet.getView('DataTableBindingDefinition', 'default')!
    const definitions = dataSet.getView('DataViewDefinition', 'default')!
    const add = vi.spyOn(definitions, 'addRow')
    const originalAdd = definitions.addRow.bind(definitions)
    add.mockImplementationOnce((...args: Parameters<typeof definitions.addRow>) => originalAdd(...args))
      .mockImplementationOnce(async () => {throw new Error('view permission denied')})
    await sourceButton(wrapper, 'add-file-resource-agent-workflow-files').trigger('click'); await flushPromises()
    expect(bindings.hasEditingChanges()).toBe(false)
    expect(definitions.hasEditingChanges()).toBe(false)
    expect(f.fileWrites).toHaveLength(0)
    expect(wrapper.text()).toContain('view permission denied')
  })

  it('does not replay a file-resource save whose result was not confirmed', async () => {
    const f = fixture(), {wrapper} = await page()
    await wrapper.get('[data-design-node="models"]').trigger('click'); await flushPromises()
    const dataSet = f.sessions[0]!.metadataDataSet
    const save = vi.spyOn(dataSet, 'saveChanges').mockResolvedValue({success: false, message: 'receipt missing'} as never)
    const action = () => sourceButton(wrapper, 'add-file-resource-agent-workflow-files')
    await action().trigger('click'); await flushPromises()
    expect(action().attributes('disabled')).toBeDefined()
    await action().trigger('click'); await flushPromises()
    expect(save).toHaveBeenCalledOnce()
    expect(f.fileWrites).toHaveLength(0)
    expect(wrapper.text()).toContain('receipt missing')
  })

  it('keeps a lost file-resource receipt as the definition views own unknown state and never resubmits', async () => {
    const f = fixture(), {wrapper} = await page()
    await wrapper.get('[data-design-node="models"]').trigger('click'); await flushPromises()
    const dataSet = f.sessions[0]!.metadataDataSet
    const views = ['DataTableBindingDefinition', 'DataViewDefinition'].map(name => dataSet.getView(name, 'default')!)
    const save = vi.spyOn(dataSet, 'saveChanges')
    f.loseNextFileResponse()
    const action = () => sourceButton(wrapper, 'add-file-resource-agent-workflow-files')
    await action().trigger('click'); await flushPromises()
    expect(save).toHaveBeenCalledOnce()
    expect(views.some(view => view.hasUnconfirmedSave), wrapper.text()).toBe(true)
    expect(action().attributes('disabled')).toBeDefined()
    await action().trigger('click'); await flushPromises()
    expect(save).toHaveBeenCalledOnce()
  })

  it('rejects a parameter save when the confirmed declaration changed underneath the draft', async () => {
    const f = fixture({missing: true}), {wrapper} = await page('?scenarioId=A', true)
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataSet')!
    await select(wrapper, '输入参数')
    await editParameter(wrapper, '描述 1', '基于旧原文的修改')
    Object.assign(view.rows[0]!, {inputParams: '[]'})
    await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('参数声明原文已变化')
    expect(writes(f)).toHaveLength(0)
  })

  it('rejects a history restore when a definition view changes while the version preview is pending', async () => {
    const f = fixture({overviewOnly: true})
    const {wrapper} = await page('?scenarioId=A')
    const historical = JSON.parse(f.stored.get('A')!) as {tables: Record<string, {views: Record<string, Record<string, unknown>>}>}
    historical.tables['OrdersAlias']!.views['default']!['pageSize'] = 37
    const snapshot = JSON.stringify(historical)
    const source = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!
    vi.spyOn(source, 'getSourceHistoryStatus').mockReturnValue({state: 'idle', version: null, fileName: null, message: null})
    vi.spyOn(source, 'listSourceVersions').mockResolvedValue([{version: 4, label: '4__pagedata.json', lastModified: null}])
    const preview = vi.spyOn(source, 'previewSourceVersion').mockResolvedValue(snapshot)
    const entry = wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '场景历史')!
    await entry.get('button').trigger('click'); await flushPromises()
    await wrapper.get('[data-test="scene-preview"]').trigger('click'); await flushPromises()
    preview.mockImplementation(async () => {source.applyViewConfig({pageSize: 99}); return snapshot})
    await wrapper.get('[data-test="scene-restore"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('预览期间定义已变化')
    expect(source.hasEditingChanges()).toBe(false)
    expect(f.fileWrites).toEqual([])
  })

  it('reads unconfirmed save, parameter baseline and history change state from DataView owners instead of page snapshots', () => {
    const source = readFileSync(resolve(__dirname, '../../../../../../src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue'), 'utf8')
    expect(source).not.toMatch(/fileBindingSubmissionUnconfirmed|parameterBaseline|historyDefinitionSnapshot/)
  })

it('Runtime Dataset Plan follow-up stays actionable after a successful parameter save closes the modal', async () => {
  const f = fixture({overviewOnly: true})
  const {wrapper, instance} = await page('?scenarioId=A', true)
  const session = f.sessions[0]!
  const originalSave = session.saveInputParameters.bind(session)
  let status: ReturnType<typeof session.getRuntimeDataSetPlanState>['status'] = 'idle'
  vi.spyOn(session, 'getRuntimeDataSetPlanState').mockImplementation(() => ({status}))
  vi.spyOn(session, 'saveInputParameters').mockImplementation(async input => {
    const result = await originalSave(input)
    status = 'unknown'
    return result
  })
  const resume = vi.spyOn(session, 'resumeRuntimeDataSetPlan').mockImplementation(async () => {
    status = status === 'unknown' ? 'deferred' : 'idle'
  })
  await select(wrapper, '输入参数')
  await editParameter(wrapper, '描述 1', '参数已确认')
  await sourceButton(wrapper, 'save-parameters').trigger('click'); await flushPromises()
  expect(parameterEditor(wrapper)).toBeUndefined()
  expect(instance.isDirty).toBe(true)
  expect(writes(f)).toHaveLength(1)
  expect(wrapper.get('[data-runtime-plan-status]').text()).toContain('提交结果未知')
  expect(sourceButton(wrapper, 'resume-runtime-dataset-plan').text()).toBe('核验原 Plan 提交')
  await sourceButton(wrapper, 'resume-runtime-dataset-plan').trigger('click'); await flushPromises()
  expect(resume).toHaveBeenCalledTimes(1)
  expect(wrapper.get('[data-runtime-plan-status]').text()).toContain('待发布')
  expect(sourceButton(wrapper, 'resume-runtime-dataset-plan').text()).toBe('继续发布 Plan')
  await sourceButton(wrapper, 'resume-runtime-dataset-plan').trigger('click'); await flushPromises()
  expect(resume).toHaveBeenCalledTimes(2)
  expect(wrapper.find('[data-runtime-plan-status]').exists()).toBe(false)
  expect(writes(f)).toHaveLength(1)
  expect(instance.isDirty).toBe(false)
})

it('releases a late blueprint after closing the designer without opening target metadata', async () => {
  const catalog = DataSet.fromJson({scenarioId:LOWCODE_APPLICATION_CATALOG_FORM_KEY,tables:{}})
  let release!: () => void
  vi.mocked(loadLowcodeRuntimeScenario).mockImplementationOnce(() => new Promise(resolve => {
    release = () => resolve(catalog)
  }))
  const first = await page('?scenarioId=A')
  first.wrapper.unmount()
  release()
  await flushPromises()
  expect(openLowcodeDataSpaceDesignSession).not.toHaveBeenCalled()
  expect(catalog.destroyed).toBe(true)
})

it('rejects metadata returned after the original project scope expires', async () => {
  const f = fixture({missing:true})
  const session = await f.open('A', {deferDefinition:true})
  vi.mocked(openLowcodeDataSpaceDesignSession).mockImplementationOnce(async () => {
    assertProject.mockImplementationOnce(() => {throw Error('设计项目已失效')})
    return session
  })
  try {
    const first = await page('?scenarioId=A')
    expect(first.wrapper.text()).toContain('设计项目已失效')
    expect(session.metadataDataSet.destroyed).toBe(true)
    expect(writes(f)).toHaveLength(0)
  } finally {assertProject.mockReset()}
})

it.each(['wrong-target','graph','layout','pending'])('rejects a mismatched design session before accepting %s',async phase=>{
  const f=fixture({missing:true})
  const session=await f.open('A',{deferDefinition:true})
  vi.mocked(openLowcodeDataSpaceDesignSession).mockResolvedValueOnce(session)
  const expire=()=>assertProject.mockImplementation(()=>{throw Error('原设计项目已失效')})
  const graph=vi.spyOn(session,'loadGraphRelations')
  const layout=vi.spyOn(DataSpaceLayoutEdit.prototype,'initialize')
  if(phase==='graph'||phase==='pending')graph.mockImplementationOnce(async()=>{
    if(phase==='pending')vi.spyOn(session,'hasPendingFieldEdits').mockReturnValue(true)
    expire()
  })
  if(phase==='layout')layout.mockImplementationOnce(async()=>{expire()})
  try{
    const {wrapper}=await page(phase==='wrong-target'?'?scenarioId=B':'?scenarioId=A')
    await flushPromises()
    expect(wrapper.text()).toContain(phase==='wrong-target'?'设计会话目标与目录选择不符':'原设计项目已失效')
    expect(graph).toHaveBeenCalledTimes(phase==='wrong-target'?0:1)
    expect(layout).toHaveBeenCalledTimes(phase==='layout'?1:0)
    expect(session.metadataDataSet.destroyed).toBe(phase!=='pending')
    expect(writes(f)).toHaveLength(0)
  }finally{assertProject.mockReset()}
})
