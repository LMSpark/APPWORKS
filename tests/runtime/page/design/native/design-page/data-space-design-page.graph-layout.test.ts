import {describe, expect, it, vi} from 'vitest'
import {DOMWrapper, flushPromises} from '@vue/test-utils'
import {installDesignPageHooks, SourceTable, fixture, sourceEditor, openSourcePicker, sourceButton, parameterField, parameterInput, previewSource, sourcePreviewDom, page, select, openModelFieldsTab, writes, dragLayout, writeBound, fieldContractDom, boundNumber} from './data-space-design-page.fixtures'
import {FilterValueFunctionDialog, FieldCheckbox, FieldText, RendererButton, RendererTable, RendererTree} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {RendererFilterExpression} from '@spark-appworks/spark-component'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceQueryPreview from '@/views/features/data-platform/data-set-management/design/views/preview/DataSpaceQueryPreview.vue'
import DataSpaceModelEditor from '@/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue'
import DataSpaceModelRename from '@/views/features/data-platform/data-set-management/design/model/rename/DataSpaceModelRename.vue'
import DataSpaceModelSource from '@/views/features/data-platform/data-set-management/design/model/source/DataSpaceModelSource.vue'
import {VueFlow} from '@vue-flow/core'
import {DataSpaceLayoutEdit} from '@/views/features/data-platform/data-set-management/design/graph/data-space-layout-edit'

vi.mock('@/platform-adapters/data-space/design', () => ({openLowcodeDataSpaceDesignSession: vi.fn()}))
vi.mock('@/platform-adapters/data-space/runtime', () => ({
  loadLowcodeRuntimeScenario: vi.fn(),
  readLowcodeExecutionProject: () => ({projectId: 'APP', assertCurrent() {}}),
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

describe('native graph layout persistence', () => {
  it('aligns visible model coordinates as one draft, cancels, saves and independently reopens', async () => {
    const f = fixture({overviewOnly: true})
    const {wrapper, instance} = await page()
    const before = JSON.parse(f.stored.get('A')!)
    const initial = wrapper.getComponent(VueFlow).props('nodes')!.map(node => node.position)
    vi.spyOn(wrapper.get('.graph-canvas').element, 'getBoundingClientRect').mockReturnValue({width: 700, height: 500} as DOMRect)
    await sourceButton(wrapper, 'arrange-graph').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
    expect(wrapper.getComponent(VueFlow).props('nodes')!.map(node => node.position)).toEqual([{x: 54, y: 50}, {x: 330, y: 50}])
    await sourceButton(wrapper, 'cancel-layout').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(wrapper.getComponent(VueFlow).props('nodes')!.map(node => node.position)).toEqual(initial)
    await sourceButton(wrapper, 'arrange-graph').trigger('click'); await flushPromises()
    await sourceButton(wrapper, 'save-layout').trigger('click'); await flushPromises()
    const layout = {modelPositions: {M1: {x: 170, y: 110}, M2: {x: 446, y: 110}}}
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0)
    expect(JSON.parse(f.stored.get('A')!)).toEqual({...before, layout})
    expect(instance.isDirty).toBe(false)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.layout).toEqual(layout)
  })

  it.each([false, true])('creates a database source through bound standard components from overview-only loading and reopens its named view (browse=%s)', async browse => {
    const source = {type: 'table' as const, id: 'PURCHASE_SOURCE', name: 'PurchaseOrders', description: '采购单', dbid: 'DB', databaseName: 'database', providerId: ''}
    const f = fixture({overviewOnly: true, allowModelAdd: true, allowFieldAdd: true,
      businessRows: {PurchaseOrders: [{rowid: 'PO1', id: 'PO1'}]}, modelSources: {
        query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
          Type: '数据库', MetaName: source.name, description: source.description, DbId: source.dbid, DbName: source.databaseName,
          JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: [
          {type: 'dataModel', Name: 'id', description: '采购单ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
            AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0},
        ]}),
      }})
    const {wrapper, instance} = await page()
    const directory = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!
    expect(directory.requestState).toBe(RequestState.Idle)
    if (browse) {
      await select(wrapper, '模型（2）')
      await sourceButton(wrapper, 'add-directory-model').trigger('click'); await flushPromises()
      await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
      await sourceButton(wrapper, 'cancel-layout').trigger('click'); await flushPromises()
      await select(wrapper, 'Orders')
      await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
      expect(directory.requestState).toBe(RequestState.Idle)
    }
    await select(wrapper, '模型（2）')
    await sourceButton(wrapper, 'add-directory-model').trigger('click'); await flushPromises()
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    const candidates = editor.getComponent(RendererTable)
    const view = resolveDataViewKey(candidates.props('dataViewKey'), f.sessions[0]!.metadataDataSet)!
    candidates.getComponent(SourceTable).vm.$emit('current-change', view.rows[0]); await flushPromises()
    await sourceButton(editor, 'preview-source').trigger('click'); await flushPromises()
    expect(writes(f), wrapper.text()).toHaveLength(1)
    const modelId = String(f.created.get('Base_DataModel')?.[0]?.['rowid'])
    expect(f.created.get('Base_DataModel_Field')).toMatchObject([{dataSetId: 'A', dataModelId: modelId, Name: 'id'}])
    expect(directory.requestState).toBe(RequestState.Idle)
    expect(directory.rows).toHaveLength(0)
    await select(wrapper, 'PurchaseOrders')
    expect(wrapper.findComponent(DataSpaceViewEditor).exists(), wrapper.findAll('[role="alert"]').map(item => item.text()).join('\n')).toBe(true)
    expect(wrapper.findComponent(DataSpaceViewEditor).findAllComponents(FieldText).map(field => field.props('field'))).not.toContain('newTable')
    await writeBound(wrapper, 'newName', 'detail')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, wrapper.text()).toBe(false)
    await (await boundNumber(wrapper, 'pageSize')).setValue('31')
    await wrapper.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    const reopened = await f.open('A'), bound = reopened.definitionDataSet?.getView('PurchaseOrders', 'detail')
    expect(bound?.dataTable?.modelBinding).toMatchObject({modelId, modelName: 'PurchaseOrders'})
    expect(bound?.columns.some(column => column.name === 'id')).toBe(true)
    expect(bound?.pageSize).not.toBe(31)
    expect((await bound!.loadFromServer()).success).toBe(true)
    expect(bound?.rows).toMatchObject([{id: 'PO1'}])
  }, 15_000)

  it('creates a pending node from the model directory through the same canvas workflow without a direct source-create branch', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    await select(wrapper, '模型（2）')
    expect(wrapper.findComponent(DataSpaceModelSource).exists()).toBe(false)
    expect(wrapper.findComponent({name: 'DataSpaceArrayCreate'}).exists()).toBe(false)
    expect(instance.isDirty).toBe(false)
    await sourceButton(wrapper, 'add-directory-model').trigger('click'); await flushPromises()
    const source = wrapper.getComponent(DataSpaceModelSource)
    expect(source.props('workspaceActions')).toBe(true)
    expect(source.props('confirmOnSelection')).toBe(true)
    expect(wrapper.get('.design-detail h2').text()).toBe('待配置模型')
    expect(wrapper.getComponent(VueFlow).props('nodes')!.filter(node => node.data?.title === '待配置模型')).toHaveLength(1)
    expect(instance.isDirty).toBe(true)
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    await sourceButton(wrapper, 'cancel-layout').trigger('click'); await flushPromises()
    expect(wrapper.getComponent(VueFlow).props('nodes')).toHaveLength(2)
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('does not offer UI abandonment when an unknown model create returns no matching rows', async () => {
    const source = {type: 'table' as const, id: 'NO_WRITE', name: 'NoWrite', description: '未写入', dbid: 'DB', databaseName: 'database', providerId: ''}
    const f = fixture({allowModelAdd: true, allowFieldAdd: true, omitModelWrite: true, omitAllFieldChanges: true, modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '数据库', MetaName: source.name, description: source.description, DbId: source.dbid, DbName: source.databaseName,
        JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: []}),
    }})
    const session = await f.open('A'), editor = await sourceEditor(session)
    await openSourcePicker(editor)
    await previewSource(editor, session.metadataDataSet)
    f.loseNextResponse()
    await sourceButton(editor, 'create-model').trigger('click'); await flushPromises()
    expect(session.getModelCreate().getState()).toMatchObject({status: 'unknown', pending: true})
    await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    expect(session.getModelCreate().getState()).toMatchObject({status: 'unknown', pending: true, canAbandonNotApplied: false})
    expect(editor.findAllComponents(RendererButton).some(button => button.attributes('data-action') === 'abandon-not-applied-create')).toBe(false)
    await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    expect(session.getModelCreate().getState()).toMatchObject({status: 'unknown', pending: true})
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it.each([{saved: false, lost: false, lostModel: false}, {saved: true, lost: false, lostModel: false}, {saved: true, lost: true, lostModel: false},
    {saved: false, lost: false, lostModel: true}])('replaces the pending node only after model readback and recovers a lost layout receipt: %j', async ({saved, lost, lostModel}) => {
    const source = {type: 'dict' as const, id: 'DICT', name: 'Choices', description: '候选', dbid: '', databaseName: '', providerId: ''}
    const f = fixture({allowModelAdd: true, allowFieldAdd: true, modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'DICT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: []}),
    }})
    const {wrapper, instance} = await page()
    await sourceButton(wrapper, 'add-model-node').trigger('click'); await flushPromises()
    await dragLayout(wrapper, '待配置模型')
    const pendingFlow = wrapper.getComponent(VueFlow)
    pendingFlow.vm.$emit('connect', {source: pendingFlow.props('nodes')!.find(item => item.data?.title === 'Orders')!.id,
      target: pendingFlow.props('nodes')!.find(item => item.data?.title === '待配置模型')!.id}); await flushPromises()
    expect(pendingFlow.props('edges')).toHaveLength(1)
    if (saved) {await sourceButton(wrapper, 'save-layout').trigger('click'); await flushPromises()}
    const flow = wrapper.getComponent(VueFlow), node = flow.props('nodes')!.find(item => item.data?.title === '待配置模型')!
    flow.vm.$emit('nodeDoubleClick', {node}); await flushPromises()
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    await flushPromises()
    const candidates = editor.getComponent(RendererTable)
    const view = resolveDataViewKey(candidates.props('dataViewKey'), f.sessions[0]!.metadataDataSet)!
    candidates.getComponent(SourceTable).vm.$emit('current-change', view.rows[0]); await flushPromises()
    if (lost) f.loseNextFileResponse()
    if (lostModel) f.loseNextResponse()
    await sourceButton(editor, 'preview-source').trigger('click'); await flushPromises()
    if (lostModel) {
      expect(writes(f)).toHaveLength(1)
      expect(flow.props('nodes')!.some(item => item.data?.title === '待配置模型')).toBe(true)
      expect(sourceButton(editor, 'create-model').attributes('disabled')).toBeDefined()
      await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
      expect(instance.isDirty).toBe(false)
      expect(writes(f)).toHaveLength(1)
      expect(f.fileWrites).toHaveLength(1)
      expect(flow.props('nodes')!.some(item => item.data?.title === 'Choices')).toBe(true)
      expect(flow.props('edges')).toHaveLength(1)
      return
    }
    expect(writes(f), wrapper.text()).toHaveLength(1)
    expect(f.fileWrites, wrapper.text()).toHaveLength(saved ? 2 : 1)
    expect(flow.props('nodes')!.some(item => item.data?.title === '待配置模型')).toBe(false)
    expect(flow.props('nodes')!.find(item => item.data?.title === 'Choices')?.position).toEqual({x: 280, y: 180})
    if (lost) {
      expect(instance.isDirty).toBe(true)
      expect(wrapper.find('.design-detail').exists()).toBe(false)
      await sourceButton(wrapper, 'verify-layout').trigger('click'); await flushPromises()
    }
    expect(instance.isDirty, wrapper.text()).toBe(false)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(saved ? 2 : 1)
    const reopened = await f.open('A'), id = f.created.get('Base_DataModel')?.[0]?.['rowid'] as string
    expect(reopened.definitionDataSet?.layout?.modelPositions?.[id]).toEqual({x: 396, y: 240})
    expect(Object.keys(reopened.definitionDataSet?.layout?.unboundNodes ?? {})).toEqual([])
    expect(Object.values(reopened.definitionDataSet?.layout?.unboundEdges ?? {})).toEqual([{source: 'M1', target: id}])
  })

  it('connects pending nodes through the standard graph, opens endpoint configuration, removes and cancels without writes', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    await sourceButton(wrapper, 'add-model-node').trigger('click'); await flushPromises()
    expect(wrapper.getComponent(RendererTree).props('currentKey')).toBeNull()
    const flow = wrapper.getComponent(VueFlow)
    const source = flow.props('nodes')!.find(item => item.data?.title === 'Orders')!, target = flow.props('nodes')!.find(item => item.data?.title === '待配置模型')!
    expect(target.connectable).toBe(true)
    flow.vm.$emit('connect', {source: source.id, target: target.id}); await flushPromises()
    expect(flow.props('edges')).toHaveLength(1)
    expect(wrapper.getComponent(RendererTree).props('currentKey')).toBeNull()
    flow.vm.$emit('edgeDoubleClick', {edge: flow.props('edges')![0]}); await flushPromises()
    expect(wrapper.get('.design-detail').text()).toContain('当前连线仅保存设计意图')
    await sourceButton(wrapper, 'configure-edge-target').trigger('click'); await flushPromises()
    expect(wrapper.findComponent(DataSpaceModelSource).exists()).toBe(true)
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    flow.vm.$emit('edgeClick', {edge: flow.props('edges')![0]}); await flushPromises()
    await sourceButton(wrapper, 'remove-graph-selection').trigger('click'); await flushPromises()
    expect(flow.props('edges')).toHaveLength(0)
    await sourceButton(wrapper, 'cancel-layout').trigger('click'); await flushPromises()
    expect(flow.props('nodes')).toHaveLength(2)
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it.each([false, true])('opens a saved pending connection in the native relation editor: save=%s', async save => {
    const f = fixture(), session = await f.open('A'), layout = new DataSpaceLayoutEdit(session)
    await layout.initialize()
    const id = layout.connect('M1', 'M2'); await layout.save(); layout.dispose()
    const {wrapper, instance} = await page()
    const flow = wrapper.getComponent(VueFlow)
    flow.vm.$emit('edgeDoubleClick', {edge: flow.props('edges')![0]}); await flushPromises()
    expect(wrapper.findComponent(RendererFilterExpression).exists(), wrapper.text()).toBe(true)
    expect(wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'relationId')!.props('readonly')).toBe(true)
    expect(instance.isDirty).toBe(true)
    if (save) {
      const relations = f.sessions.at(-1)!.metadataDataSet.getView('DataResourceRelationDefinition', 'default')!
      relations.updateEditingValue(relations.getPkKey(relations.rows[0]!)!, 'filterExpression', {field: 'rowid', operator: 'eq', value: 'x'})
      await flushPromises()
      await sourceButton(wrapper, 'save-relations').trigger('click'); await flushPromises()
    } else {await sourceButton(wrapper, 'discard-relations').trigger('click'); await flushPromises()}
    expect(instance.isDirty).toBe(false)
    expect(f.sessions.at(-1)!.viewState?.config['layout']).toMatchObject({unboundEdges: save ? {} : {[id]: {source: 'M1', target: 'M2'}}})
    const layoutView = f.sessions.at(-1)!.metadataDataSet.getView('DataSpaceLayoutDefinition')!
    await vi.waitFor(() => expect(layoutView.rows[0]?.['unboundEdges'], `${layoutView.requestState}: ${String(layoutView.loadingError)}`).toEqual(save ? {} : {[id]: {source: 'M1', target: 'M2'}}))
    await vi.waitFor(() => expect(flow.props('edges')).toHaveLength(1))
    expect(f.fileWrites).toHaveLength(save ? 2 : 1); expect(writes(f)).toHaveLength(0)
  })

  it('adds a pending canvas node before opening its source controls and cancels without writes', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    await sourceButton(wrapper, 'add-model-node').trigger('click'); await flushPromises()
    expect(wrapper.findComponent(DataSpaceModelSource).exists()).toBe(false)
    expect(instance.isDirty).toBe(true)
    await dragLayout(wrapper, '待配置模型')
    const flow = wrapper.getComponent(VueFlow), node = flow.props('nodes')!.find(item => item.data?.title === '待配置模型')!
    flow.vm.$emit('nodeDoubleClick', {node}); await flushPromises()
    expect(wrapper.findComponent(DataSpaceModelSource).exists()).toBe(true)
    expect(sourceButton(wrapper.getComponent(DataSpaceModelSource), 'open-sources').isVisible()).toBe(true)
    expect(sourceButton(wrapper, 'close-definition').attributes('disabled')).toBeUndefined()
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    expect(sourceButton(wrapper, 'remove-graph-selection').attributes('disabled'), wrapper.text()).toBeUndefined()
    await sourceButton(wrapper, 'remove-graph-selection').trigger('click'); await flushPromises()
    const pendingView = Object.values(f.sessions[0]!.metadataDataSet.tables).find(table => table.tableName.startsWith('UnboundNodes_'))!.getView('default')!
    expect(pendingView.rows, wrapper.text()).toHaveLength(0)
    expect(flow.props('nodes')!.some(item => item.data?.title === '待配置模型')).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('saves, reopens and deletes unbound canvas nodes without creating formal models', async () => {
    const f = fixture(), session = await f.open('A'), editor = new DataSpaceLayoutEdit(session)
    await editor.initialize()
    const first = editor.addNode(), second = editor.addNode()
    expect(first).not.toBe(second)
    expect(editor.nodes.rows.map(row => row['Name'])).toEqual(['待配置模型', '待配置模型（1）'])
    editor.move({id: first, x: 90, y: 70})
    expect(editor.pending).toBe(true); expect(writes(f)).toHaveLength(0)
    await editor.save()
    const reopened = new DataSpaceLayoutEdit(await f.open('A'))
    await reopened.initialize()
    expect(reopened.state().positions[first]).toEqual({x: 90, y: 70})
    expect(reopened.nodes.rows.map(row => row['rowid'])).toEqual([first, second])
    reopened.removeNode(first); reopened.cancel(); reopened.state()
    expect(reopened.nodes.rows).toHaveLength(2)
    reopened.removeNode(first); await reopened.save()
    expect((await f.open('A')).definitionDataSet?.layout?.unboundNodes?.[first]).toBeUndefined()
    expect(writes(f)).toHaveLength(0)
    editor.dispose(); reopened.dispose()
  })

  it('restores output and sorting groups with editable value-function cells in the original field view', async () => {
    const f = fixture({overviewOnly: true, allowFieldEdit: true, editableFieldProperties: ['ValueFun'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'title', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 1, ValueFun: ''},
      {rowid: 'F2', dataModelId: 'M1', Name: 'note', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 1, ValueFun: ''},
    ]})
    const {wrapper, instance} = await page('?scenarioId=A', true); await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    const table = wrapper.findComponent({name: 'DataSpaceFieldEditor'})
    expect(parameterField(table, '输出信息')).toBeDefined()
    expect(parameterField(table, '排序')).toBeUndefined()
    const showSort = wrapper.findAllComponents(FieldCheckbox).find(field => field.props('field') === 'showSortGroup')
    if (!showSort) throw new Error('missing sorting display control')
    await showSort.get('input').setValue(true); await flushPromises()
    expect(parameterField(table, '排序')).toBeDefined()
    const cell = table.get('tbody tr:nth-child(2) input[data-function-text]')
    const view = f.sessions[0]?.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')
    if (!view) throw new Error('missing field view')
    const value = JSON.stringify({Type: 'GetConstValue', Value: '标题'})
    await cell.setValue(value); await flushPromises()
    expect(view.getEditingPatch('F2')).toMatchObject({ValueFun: value})
    expect(view.hasEditingChanges('F1')).toBe(false)
    expect(view.currentRow?.['rowid']).toBe('F1')
    expect(instance.isDirty).toBe(true)
    await table.get('[data-action="cancel-field"]').trigger('click'); await flushPromises()
    expect(view.hasEditingChanges()).toBe(false)
    expect(instance.isDirty).toBe(false)
    await table.get('tbody tr:nth-child(2) [data-function-open]').trigger('click'); await flushPromises()
    expect(wrapper.get('[data-action="close-definition"]').attributes('disabled')).toBeDefined()
    const dialog = wrapper.getComponent(FilterValueFunctionDialog)
    dialog.vm.$emit('update:modelValue', false); await flushPromises()
    expect(view.hasEditingChanges()).toBe(false)
    expect(instance.isDirty).toBe(false)
    await cell.setValue(value); await flushPromises()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    const reopened = await f.open('A'); await reopened.loadModelFields('M1')
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')?.rows.find(row => row['rowid'] === 'F2')?.['ValueFun']).toBe(value)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field')?.requestState).toBe(RequestState.Idle)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Relation')?.requestState).toBe(RequestState.Loaded)
  })

  it.each([false, true])('restores the compact meta header and keeps field creation alive (empty=%s)', async empty => {
    const f = fixture({allowModelRename: true, allowFieldAdd: true, sourceFields: empty ? [] : [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    expect(wrapper.get('.meta-source').text()).toContain('绑定源')
    expect(wrapper.get('.meta-source').text()).toContain('OrderSource')
    const name = parameterInput(wrapper.getComponent(DataSpaceModelRename), '节点名称:')
    await openModelFieldsTab(wrapper)
    const header = wrapper.get('[aria-label="模型信息"]')
    expect((name.element as HTMLInputElement).value).toBe('Orders')
    expect(instance.isDirty).toBe(false)
    const table = wrapper.findComponent({name: 'DataSpaceFieldEditor'}).getComponent(RendererTable)
    const toolbar = table.get('.renderer-toolbar')
    expect(toolbar.findAll('button').map(button => button.text())).toEqual(['添加计算字段', '编辑', '删除'])
    expect(wrapper.find('[aria-label="字段操作"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-action="create-field"]')).toHaveLength(1)
    const owner = f.sessions[0]!.getFieldCreate('M1', 'modelFields')
    await toolbar.get('[data-action="create-field"]').trigger('click'); await flushPromises()
    expect(owner.getState().pending).toBe(true)
    expect(instance.isDirty).toBe(true)
    expect(new DOMWrapper(document.body).get('[data-action="cancel-field-create"]').attributes('disabled')).toBeUndefined()
    await new DOMWrapper(document.body).get('[data-action="cancel-field-create"]').trigger('click'); await flushPromises()
    expect(f.sessions[0]!.getFieldCreate('M1', 'modelFields')).toBe(owner)
    expect(owner.getState().pending).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
    await select(wrapper, 'Customers'); await flushPromises()
    expect(f.sessions[0]!.getFieldCreate('M1', 'modelFields')).not.toBe(owner)
  })

  it.each([false, true])('renames a model through standard DataView-bound controls, protects switching and retains the original session (overview=%s)', async overviewOnly => {
    const source = {type: 'table' as const, id: 'CURRENT', name: 'OrderSource', description: '当前来源', dbid: 'DB', databaseName: 'old-database', providerId: ''}
    const f = fixture({overviewOnly, allowModelRename: true, allowSourceEdit: true, allowFieldEdit: true, editableFieldProperties: ['description'],
      businessRows: {SalesOrders: [{rowid: 'O1'}]}, sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
    ], modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
      Type: '数据库表', MetaName: source.name, description: source.description, DbId: 'DB', DbName: source.databaseName,
      JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: [{type: 'dataModel', Name: 'rowid', description: 'ID',
      FieldType: 'string', IsPKey: 1, IsOutput: 1, AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}]})}})
    const {wrapper, instance} = await page()
    const firstSession = f.sessions.at(-1)!
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelRename)
    await parameterInput(editor, '节点名称:').setValue('SalesOrders'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    await sourceButton(editor, 'preview-rename-model').trigger('click'); await flushPromises()
    expect(new DOMWrapper(document.body).findAll('[role="dialog"]').some(dialog => dialog.text().includes('修改模型注册名') && dialog.text().includes('SalesOrders'))).toBe(true)
    expect(writes(f)).toHaveLength(0)
    await sourceButton(editor, 'save-rename-model').trigger('click'); await flushPromises()
    expect(f.sessions).toHaveLength(1)
    expect(f.sessions.at(-1)).toBe(firstSession)
    expect(firstSession.metadataDataSet.destroyed).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect(wrapper.get('.design-detail h2').text()).toBe('SalesOrders')
    await sourceButton(wrapper, 'open-model-preview').trigger('click'); await flushPromises()
    const preview = wrapper.getComponent(DataSpaceQueryPreview)
    expect(preview.find('[role="alert"]').exists(), preview.text()).toBe(false)
    await sourceButton(preview, 'run-query-preview').trigger('click'); await flushPromises()
    expect(preview.find('[role="alert"]').exists(), preview.text()).toBe(false)
    await sourceButton(preview, 'close-query-preview').trigger('click'); await flushPromises()
    const reopened = await f.open('A')
    expect(resolveDataViewKey('A@SalesOrders@shared', reopened.definitionDataSet!)?.pageSize).toBe(12)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    await openModelFieldsTab(wrapper)
    expect(wrapper.get('[aria-label="字段配置编辑"]').text()).not.toContain('字段或所属模型身份已变化')
    await wrapper.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    expect(fieldContractDom().find('[data-field-property="description"]').exists()).toBe(true)
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', '改名后的连续编辑')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, wrapper.text()).toBe(false)
    expect(f.modelRow()).toMatchObject({Name: 'SalesOrders', description: '改名后的连续编辑'})
    expect(writes(f)).toHaveLength(2)
    expect(firstSession.metadataDataSet.destroyed).toBe(false)
    const sourceEditor = wrapper.getComponent(DataSpaceModelSource)
    await sourceButton(sourceEditor, 'sync-source').trigger('click'); await flushPromises()
    expect(sourcePreviewDom().text()).toContain('来源字段同步预览')
    expect(firstSession.hasPendingModelSourceEdits()).toBe(true)
    expect(instance.isDirty).toBe(true)
    await sourceButton(sourceEditor, 'cancel-create').trigger('click'); await flushPromises()
    expect(firstSession.hasPendingModelSourceEdits()).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(2)
    await select(wrapper, 'shared')
    expect(wrapper.getComponent(DataSpaceViewEditor).props('modelName')).toBe('SalesOrders')
    expect(firstSession.metadataDataSet.destroyed).toBe(false)
  }, 15_000)

  it.each(['database', 'definition'] as const)('handles model rename at the real %s failure boundary without replaying confirmed sources', async failure => {
    const f = fixture({overviewOnly: true, allowModelRename: true, sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
    ]})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelRename)
    const firstSession = f.sessions[0]!
    await parameterInput(editor, '节点名称:').setValue('SalesOrders'); await flushPromises()
    await sourceButton(editor, 'preview-rename-model').trigger('click'); await flushPromises()
    if (failure === 'database') f.loseNextResponse(); else f.loseNextFileResponse()
    await sourceButton(editor, 'save-rename-model').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    const dialog = new DOMWrapper(document.body).findAll('[role="dialog"]').find(item=>item.text().includes('修改模型注册名'))!
    expect(dialog.text()).toContain(failure === 'database' ? '模型记录提交待核验；场景定义和工具文件尚未提交' : '模型记录已确认；场景定义提交待核验；工具文件尚未提交')
    expect(editor.findAllComponents(RendererButton).some(button=>button.attributes('data-action')==='save-rename-model')).toBe(false)
    expect(wrapper.get('[data-action="close-definition"]').attributes('disabled')).toBeDefined()
    const selectedTitle = wrapper.get('.design-detail h2').text()
    await select(wrapper, 'Customers'); expect(wrapper.get('.design-detail h2').text()).toBe(selectedTitle)
    await sourceButton(editor, 'verify-rename-model').trigger('click'); await flushPromises()
    expect(f.sessions).toHaveLength(1)
    expect(firstSession.metadataDataSet.destroyed).toBe(false)
    if (failure === 'database') {
      expect(instance.isDirty).toBe(false)
      expect(wrapper.get('.design-detail h2').text()).toBe('SalesOrders')
      expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
      return
    }
    expect(instance.isDirty).toBe(false)
    expect(wrapper.get('.design-detail h2').text()).toBe('SalesOrders')
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    const reopened = await f.open('A')
    expect(resolveDataViewKey('A@SalesOrders@shared', reopened.definitionDataSet!)?.pageSize).toBe(12)
  })

  it('keeps a different model rename readback unresolved and blocks workspace saves', async () => {
    const f = fixture({overviewOnly: true, allowModelRename: true, omitModelProperties: ['Name']})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const original = f.sessions[0]!, editor = wrapper.getComponent(DataSpaceModelRename)
    await parameterInput(editor, '节点名称:').setValue('SalesOrders'); await flushPromises()
    await sourceButton(editor, 'preview-rename-model').trigger('click'); await flushPromises()
    await sourceButton(editor, 'save-rename-model').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await sourceButton(editor, 'verify-rename-model').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(editor.find('[data-action="accept-rename-model"]').exists()).toBe(false)
    expect(f.sessions).toHaveLength(1)
    expect(original.metadataDataSet.destroyed).toBe(false)
    expect(instance.isDirty).toBe(true)
    expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    expect(editor.text()).not.toContain('已采用当前正式结果；未补写引用')
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', '未决状态下的编辑')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(f.modelRow()).toMatchObject({Name: 'Orders'})
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it('offers a clearly labelled target-only discard after verify reports later edits', async () => {
    const f = fixture({overviewOnly: true, allowModelRename: true})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelRename)
    await parameterInput(editor, '节点名称:').setValue('SalesOrders'); await flushPromises()
    await sourceButton(editor, 'preview-rename-model').trigger('click'); await flushPromises()
    f.loseNextFileResponse()
    await sourceButton(editor, 'save-rename-model').trigger('click'); await flushPromises()
    const model = f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!
    model.updateEditingValue('M1', 'Description', 'drop after confirmed rename')
    expect((await model.applyEditingRows(['M1'])).success).toBe(true)
    await sourceButton(editor, 'verify-rename-model').trigger('click'); await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('[role="dialog"]').find(item => item.text().includes('修改模型注册名'))!
    expect(dialog.text()).toContain('原改名已确认，但目标存在后续本地修改')
    const discard = dialog.find('[data-action="discard-local-rename-changes"]')
    expect(discard.exists()).toBe(true)
    expect(discard.text()).toContain('核验并放弃目标本地新修改')
    await discard.trigger('click'); await flushPromises()
    expect(model.rows.find(row => row['rowid'] === 'M1')?.['Description']).not.toBe('drop after confirmed rename')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
  })

  it('keeps a rename pending when unchanged rows cannot prove failure', async () => {
    const f = fixture({overviewOnly: true, allowModelRename: true, omitModelWrite: true})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelRename)
    await parameterInput(editor, '节点名称:').setValue('SalesOrders'); await flushPromises()
    await sourceButton(editor, 'preview-rename-model').trigger('click'); await flushPromises()
    f.loseNextResponse()
    await sourceButton(editor, 'save-rename-model').trigger('click'); await flushPromises()
    await sourceButton(editor, 'verify-rename-model').trigger('click'); await flushPromises()
    const dialog = () => new DOMWrapper(document.body).findAll('[role="dialog"]').find(item => item.text().includes('修改模型注册名'))!
    expect(dialog().find('[data-action="abandon-not-applied-rename-model"]').exists()).toBe(false)
    expect(dialog().text()).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(instance.isDirty).toBe(true)
    expect(f.modelRow().Name).toBe('Orders')
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })


  it('keeps drag local, cancels it, then saves native model coordinates and reopens', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    const before = JSON.parse(f.stored.get('A')!)
    const initial = wrapper.getComponent(VueFlow).props('nodes')![0]!.position
    await dragLayout(wrapper)
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
    expect(instance.isDirty).toBe(true)
    await select(wrapper, 'Customers')
    expect(wrapper.text()).toContain('请先保存、取消或核验当前布局')
    await sourceButton(wrapper, 'cancel-layout').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(wrapper.text()).not.toContain('请先保存、取消或核验当前布局')
    expect(wrapper.getComponent(VueFlow).props('nodes')![0]!.position).toEqual(initial)
    await dragLayout(wrapper)
    await sourceButton(wrapper, 'save-layout').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0)
    expect(JSON.parse(f.stored.get('A')!)).toEqual({...before, layout: {modelPositions: {M1: {x: 396, y: 240}}}})
    expect(instance.isDirty).toBe(false)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.layout?.modelPositions?.['M1']).toEqual({x: 396, y: 240})
  })

  it('preserves other coordinates, named view settings and relation definitions', async () => {
    const f = fixture(), session = await f.open('A')
    const config = JSON.parse(f.stored.get('A')!)
    config.layout = {tablePositions: {CustomersAlias: {x: -90, y: 70}}}
    config.resourceRelations = [{relationId: 'R', parentTable: 'CustomersAlias', childTable: 'OrdersAlias', filterExpression: {field: 'parentId', operator: 'eq', value: 'C'}}]
    f.stored.set('A', JSON.stringify(config))
    session.dispose()
    const {wrapper} = await page()
    await dragLayout(wrapper)
    await sourceButton(wrapper, 'save-layout').trigger('click'); await flushPromises()
    expect(JSON.parse(f.stored.get('A')!)).toEqual({...config, layout: {tablePositions: {
      CustomersAlias: {x: -90, y: 70},
    }, modelPositions: {M1: {x: 396, y: 240}}}})
    expect(writes(f)).toHaveLength(0)
  })

  it('verifies a lost receipt without replaying the layout write', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await dragLayout(wrapper); f.loseNextFileResponse()
    await sourceButton(wrapper, 'save-layout').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toHaveLength(1)
    expect(sourceButton(wrapper, 'save-layout').attributes('disabled')).toBeDefined()
    expect(sourceButton(wrapper, 'cancel-layout').attributes('disabled')).toBeDefined()
    const originalSave = vi.spyOn(f.sessions[0]!.metadataDataSet, 'saveChanges')
    await sourceButton(wrapper, 'verify-layout').trigger('click'); await flushPromises()
    expect(originalSave).not.toHaveBeenCalled()
    expect(f.fileWrites).toHaveLength(1); expect(instance.isDirty).toBe(false)
    expect(wrapper.text()).toContain('未重复提交')
  })

  it.each([{unknown: false, rebuild: false}, {unknown: true, rebuild: false}, {unknown: false, rebuild: true}, {unknown: true, rebuild: true}])('keeps later layout edits visible and saveable after the original receipt %o', async ({unknown, rebuild}) => {
    const f = fixture(), {wrapper, instance} = await page()
    if (rebuild) {await sourceButton(wrapper, 'prepare-layout-rebuild').trigger('click'); await flushPromises()}
    else await dragLayout(wrapper)
    const layout = f.sessions[0]!.metadataDataSet.getView('DataSpaceLayoutDefinition')!
    const key = layout.getPkKey(layout.rows[0]!)!, release = f.holdFileResponse()
    if (unknown) f.loseNextFileResponse()
    try {
      await sourceButton(wrapper, rebuild ? 'confirm-layout-rebuild' : 'save-layout').trigger('click'); await flushPromises()
      expect(f.fileWrites).toHaveLength(1)
      const captured = JSON.parse(f.stored.get('A')!).layout.modelPositions.M1
      layout.updateEditingValue(key, 'modelPositions', {M1: {x: 500, y: 600}})
      release(); await flushPromises()
      if (unknown) {await sourceButton(wrapper, 'verify-layout').trigger('click'); await flushPromises()}
      expect(f.fileWrites).toHaveLength(1)
      expect(layout.getEditingRow(key)?.['modelPositions']).toEqual({M1: {x: 500, y: 600}})
      expect(instance.isDirty).toBe(true)
      expect(wrapper.text()).toContain('仍有修改待保存')
      expect(sourceButton(wrapper, 'save-layout').attributes('disabled')).toBeUndefined()
      expect(sourceButton(wrapper, 'cancel-layout').attributes('disabled')).toBeUndefined()
      expect(wrapper.getComponent(VueFlow).props('nodes')!.find(node => node.data?.title === 'Orders')!.position).toEqual({x: 384, y: 540})
      expect((await f.open('A')).definitionDataSet!.layout?.modelPositions?.['M1']).toEqual(captured)
      await sourceButton(wrapper, 'save-layout').trigger('click'); await flushPromises()
      expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(2)
      expect((await f.open('A')).definitionDataSet!.layout?.modelPositions?.['M1']).toEqual({x: 500, y: 600})
      expect(writes(f)).toHaveLength(0)
    } finally {release()}
  }, 15000)

  it('retains local layout on file conflict and explicitly adopts the previewed remote file', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await dragLayout(wrapper)
    const remote = JSON.parse(f.stored.get('A')!)
    remote.tables.OrdersAlias.views.shared.pageSize = 33
    remote.layout = {tablePositions: {OrdersAlias: {x: 44, y: 55}}}
    f.stored.set('A', JSON.stringify(remote))
    await sourceButton(wrapper, 'save-layout').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(0); expect(instance.isDirty).toBe(true)
    expect(wrapper.getComponent(VueFlow).props('nodes')![0]!.position).toEqual({x: 280, y: 180})
    await sourceButton(wrapper, 'preview-layout').trigger('click'); await flushPromises()
    expect(wrapper.get('pre').text()).toContain('33')
    f.stored.set('A', JSON.stringify({...remote, version: 2}))
    await sourceButton(wrapper, 'adopt-layout').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toHaveLength(0)
    await sourceButton(wrapper, 'preview-layout').trigger('click'); await flushPromises()
    await sourceButton(wrapper, 'adopt-layout').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(wrapper.getComponent(VueFlow).props('nodes')![0]!.position).toEqual({x: -72, y: -5})
    const session = f.sessions.at(-1)!
    expect(session.definitionStatus).toBe('unloaded')
    expect(session.metadataDataSet.getView('DataViewDefinition')!.rows.find(row => row['tableName'] === 'OrdersAlias' && row['viewId'] === 'shared')?.['pageSize']).toBe(33)
  })

  it('saves model positions without inventing bindings for missing files, unbound models or multiple aliases', async () => {
    const missing = fixture({missing: true, readOnly: true})
    const first = await page()
    expect(first.wrapper.getComponent(VueFlow).props('nodes')!.every(node => node.draggable === true)).toBe(true)
    await dragLayout(first.wrapper)
    expect(missing.fileWrites).toHaveLength(0)
    await sourceButton(first.wrapper, 'save-layout').trigger('click'); await flushPromises()
    expect(JSON.parse(missing.stored.get('A')!)).toEqual({scenarioId: 'A', schemaVersion: 2, tables: {}, layout: {modelPositions: {M1: {x: 396, y: 240}}}})
    const reopened = await missing.open('A')
    expect(reopened.definitionDataSet?.layout?.modelPositions?.['M1']).toEqual({x: 396, y: 240})
    expect(Object.keys(reopened.definitionDataSet!.tables)).toEqual([])
    first.wrapper.unmount()
    const f = fixture(); await f.open('A')
    const config = JSON.parse(f.stored.get('A')!)
    config.tables.AlsoOrders = config.tables.OrdersAlias
    delete config.tables.CustomersAlias
    f.stored.set('A', JSON.stringify(config))
    const {wrapper} = await page()
    expect(wrapper.getComponent(VueFlow).props('nodes')!.every(node => node.draggable === true)).toBe(true)
    expect(f.fileWrites).toHaveLength(0)
    await dragLayout(wrapper, 'Customers')
    await sourceButton(wrapper, 'save-layout').trigger('click'); await flushPromises()
    const saved = JSON.parse(f.stored.get('A')!)
    expect(saved.tables).toEqual(config.tables)
    expect(saved.layout.modelPositions.M2).toEqual({x: 396, y: 240})
    expect(writes(f)).toHaveLength(0)
  })

  it('keeps concurrent parameter/model edits and scope changes out of layout commits', async () => {
    const f = fixture(), session = await f.open('A'), editor = new DataSpaceLayoutEdit(session)
    await editor.initialize()
    editor.state(); editor.move({id: 'M1', x: 40, y: 60})
    const parameters = session.metadataDataSet.getView('Base_DataSet', 'default')!
    parameters.updateEditingValue('A', 'inputParams', '[]')
    await expect(editor.save()).rejects.toThrow('其他定义草稿')
    expect(parameters.getEditingRow('A')?.['inputParams']).toBe('[]')
    expect(f.fileWrites).toHaveLength(0)
    parameters.discardEditingRows(); f.invalidate()
    await expect(editor.save()).rejects.toThrow('SCOPE_STALE')
    expect(f.fileWrites).toHaveLength(0)
    editor.dispose()
  })

  it('keeps model positions when a binding is removed and migrates only the explicitly moved legacy position', async () => {
    const f = fixture()
    const session = await f.open('A')
    const config = JSON.parse(f.stored.get('A')!)
    config.layout = {tablePositions: {OrdersAlias: {x: 10, y: 20}, CustomersAlias: {x: 30, y: 40}}}
    f.stored.set('A', JSON.stringify(config)); session.dispose()
    const current = await f.open('A'), editor = new DataSpaceLayoutEdit(current)
    await editor.initialize()
    expect(editor.state().positions).toEqual({M1: {x: 10, y: 20}, M2: {x: 30, y: 40}})
    editor.move({id: 'M1', x: 15, y: 25}); await editor.save()
    const saved = JSON.parse(f.stored.get('A')!)
    expect(saved.layout).toEqual({modelPositions: {M1: {x: 15, y: 25}}, tablePositions: {CustomersAlias: {x: 30, y: 40}}})
    await current.removeModelBinding({expectedText: current.viewState!.text, tableName: 'OrdersAlias', modelId: 'M1', modelName: 'Orders'})
    expect((await current.metadataDataSet.saveChanges({views: [{tableName: 'DataTableBindingDefinition', viewId: 'default'}]})).success).toBe(true)
    expect(editor.state().positions).toEqual({M1: {x: 15, y: 25}, M2: {x: 30, y: 40}})
    expect(editor.state().draggableKeys).toContain('M1')
    editor.dispose()
  })

  it('rejects unknown model positions and non-layout changes without creating a file', async () => {
    const f = fixture({missing: true}), session = await f.open('A')
    const layout = session.metadataDataSet.getView('DataSpaceLayoutDefinition')!
    await layout.refresh()
    const key = layout.getPkKey(layout.rows[0]!)!
    layout.updateEditingValue(key, 'modelPositions', {OTHER: {x: 1, y: 2}})
    await expect(session.metadataDataSet.saveChanges({views: [{tableName: layout.tableName, viewId: layout.viewId}]})).rejects.toThrow('DATA_SPACE_LAYOUT_MODEL')
    layout.discardPendingChanges()
    layout.updateEditingValue(key, 'tables', {})
    await expect(session.metadataDataSet.saveChanges({views: [{tableName: layout.tableName, viewId: layout.viewId}]})).rejects.toThrow()
    layout.discardPendingChanges()
    expect(session.viewState).toBeNull(); expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })

  it('preserves an initial layout draft if another writer creates the file and verifies an unknown first save', async () => {
    const conflict = fixture({missing: true}), a = new DataSpaceLayoutEdit(await conflict.open('A'))
    await a.initialize()
    a.state(); a.move({id: 'M1', x: 15, y: 25})
    const remote = '{"scenarioId":"A","tables":{},"version":7}'
    conflict.stored.set('A', remote)
    await expect(a.save()).rejects.toThrow('EXISTS')
    expect(a.pending).toBe(true); expect(conflict.stored.get('A')).toBe(remote); expect(conflict.fileWrites).toHaveLength(0)
    a.cancel(); a.dispose()
    const lost = fixture({missing: true}), b = new DataSpaceLayoutEdit(await lost.open('A'))
    await b.initialize()
    b.state(); b.move({id: 'M2', x: 50, y: 60}); lost.loseNextFileResponse()
    await expect(b.save()).rejects.toThrow()
    expect(b.staged).toBe(true); expect(lost.fileWrites).toHaveLength(1)
    expect(await b.verify()).toBe('confirmed')
    expect(lost.fileWrites).toHaveLength(1); expect(b.pending).toBe(false)
    expect(JSON.parse(lost.stored.get('A')!).tables).toEqual({})
    b.dispose()
  })

  it('isolates page instances and releases the local layout table', async () => {
    const f = fixture(), first = await f.open('A'), second = await f.open('B')
    const before = Object.keys(first.metadataDataSet.tables)
    const a = new DataSpaceLayoutEdit(first), b = new DataSpaceLayoutEdit(second)
    await a.initialize(); await b.initialize()
    a.state(); b.state(); a.move({id: 'M1', x: 1, y: 2})
    expect(b.pending).toBe(false); expect(b.state().positions).toEqual({})
    await a.save()
    expect(f.fileWrites.map(write => write.targetId)).toEqual(['A'])
    expect(JSON.parse(f.stored.get('B')!).layout).toBeUndefined()
    a.dispose(); b.dispose()
    expect(Object.keys(first.metadataDataSet.tables)).toEqual(before)
  })

  it('keeps an unknown layout submission staged at the baseline without replay until the original text arrives', async () => {
    const f = fixture(), session = await f.open('A'), editor = new DataSpaceLayoutEdit(session)
    await editor.initialize()
    const original = f.stored.get('A')!
    editor.state(); editor.move({id: 'M1', x: 40, y: 60}); f.loseNextFileResponse()
    await expect(editor.save()).rejects.toThrow()
    f.stored.set('A', original)
    await expect(editor.verify()).rejects.toThrow('SCENARIO_VIEW_RECOVERY_UNRESOLVED:')
    expect(editor.pending).toBe(true); expect(f.fileWrites).toHaveLength(1)
    expect(() => editor.cancel()).toThrow('已暂存')
    await expect(editor.save()).rejects.toThrow('布局提交待核验，不会重复提交')
    expect(f.fileWrites).toHaveLength(1); expect(editor.pending).toBe(true)
    const captured = f.workspaces.at(-1)?.getScenarioViews('A')?.submission
    expect(captured).toBeDefined()
    if (!captured) throw Error('Original layout submission missing')
    f.stored.set('A', captured.text)
    expect(await editor.verify()).toBe('confirmed')
    expect(f.fileWrites).toHaveLength(1); expect(editor.pending).toBe(false)
    editor.dispose()
  })

  it('does not dispatch if a model edit appears during asynchronous staging', async () => {
    const f = fixture(), session = await f.open('A'), editor = new DataSpaceLayoutEdit(session)
    await editor.initialize()
    editor.state(); editor.move({id: 'M1', x: 40, y: 60})
    const save = editor.save()
    const models = session.metadataDataSet.getView('Base_DataModel', 'default')!
    models.updateEditingValue('M1', 'description', '并发模型编辑')
    await expect(save).rejects.toThrow('其他定义草稿')
    expect(models.getEditingRow('M1')?.['description']).toBe('并发模型编辑')
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
    editor.dispose()
  })
})
