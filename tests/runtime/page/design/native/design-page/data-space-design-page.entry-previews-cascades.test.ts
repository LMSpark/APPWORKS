import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {ElOption, ElRadioGroup} from 'element-plus'
import {installDesignPageHooks, SourceTable, fixture, sourceButton, page, select, openModelFieldsTab, writes, bindingPicker, boundSelect, openBoundSelect, chooseBound, writeBound, writeJsonBound, boundNumber} from './data-space-design-page.fixtures'
import {JsonTreeEditor, FieldRadio, FieldText, FieldNumber, RendererButton, RendererForm, RendererTable} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceQueryPreview from '@/views/features/data-platform/data-set-management/design/views/preview/DataSpaceQueryPreview.vue'
import DataSpaceCascadeEditor from '@/views/features/data-platform/data-set-management/design/ui/cascades/DataSpaceCascadeEditor.vue'
import {isRecord} from '@spark-appworks/spark-utils'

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

describe('native data-space design entry', () => {
  it.each(['missing', 'unbound', 'unresolved-binding'])('previews an unbound formal model without changing a %s shared view file', async state => {
    const f = fixture({missing: true, readOnly: true, businessRows: {Orders: [{rowid: 'O1', parentId: 'C1'}]}})
    if (state !== 'missing') f.stored.set('A', state === 'unbound' ? '{"scenarioId":"A","tables":{}}'
      : '{"scenarioId":"A","tables":{"Missing":{"modelBinding":{"modelId":"UNKNOWN","modelName":"Unknown"},"views":{"default":{}}}}}')
    const before = f.stored.get('A'), {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    await sourceButton(wrapper, 'open-model-preview').trigger('click'); await flushPromises()
    const preview = wrapper.getComponent(DataSpaceQueryPreview)
    expect(preview.text()).toContain('模型查询预览')
    const field = preview.findAllComponents(FieldText).find(item => item.props('field') === 'context')!
    await field.get('input').setValue('{"customer":["C1"],"enabled":false}'); await flushPromises()
    expect(f.requests.filter(request => JSON.stringify(request.data).includes('"Name":"Orders"'))).toHaveLength(1)
    const pageSize = preview.getComponent(FieldNumber).get('input')
    await pageSize.setValue('3'); await flushPromises() // Inputs now query through the native multi-input cascade.
    expect(field.get('input').element.value).toBe('{"customer":["C1"],"enabled":false}')
    expect(pageSize.element.value).toBe('3')
    const table = preview.getComponent(RendererTable)
    expect(table.props('dataViewKey')).toBe('A@Orders@default')
    expect(table.getComponent(SourceTable).props('data')).toMatchObject([{rowid: 'O1', parentId: 'C1'}])
    const requests = f.requests.filter(request => JSON.stringify(request.data).includes('"Name":"Orders"'))
    expect(requests).toHaveLength(2) // Each changed parent value refreshes the same result DataView.
    expect(JSON.stringify(requests[1]!.data)).toContain('C1')
    expect(JSON.stringify(requests[0]!.data)).toContain('false')
    expect(f.stored.get('A')).toBe(before); expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
    await sourceButton(preview, 'close-query-preview').trigger('click'); await flushPromises()
    expect(wrapper.findComponent(DataSpaceQueryPreview).exists()).toBe(false)
    expect(instance.isDirty).toBe(false)
  })

  it.each(['source', 'dataProcess'])('opens model preview after a named view switches to %s and releases the workspace on close', async section => {
    const f = fixture({businessRows: {Orders: [{rowid: 'O1', parentId: 'C1'}]}}), {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    await wrapper.get('.node-panel-tabs').get(`#tab-${section}`).trigger('click'); await flushPromises()
    await sourceButton(wrapper, 'open-model-preview').trigger('click'); await flushPromises()
    const preview = wrapper.getComponent(DataSpaceQueryPreview)
    expect(preview.text()).toContain('模型查询预览')
    expect(preview.find('[role="alert"]').exists(), preview.text()).toBe(false)
    await sourceButton(preview, 'run-query-preview').trigger('click'); await flushPromises()
    expect(preview.getComponent(RendererTable).props('dataViewKey')).toBe('A@Orders@default')
    expect(f.requests.some(request => JSON.stringify(request.data).includes('"Name":"Orders"'))).toBe(true)
    await sourceButton(preview, 'close-query-preview').trigger('click'); await flushPromises()
    expect(wrapper.findComponent(DataSpaceQueryPreview).exists()).toBe(false)
    expect(sourceButton(wrapper, 'close-definition').attributes('disabled')).toBeUndefined()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toEqual([]); expect(writes(f)).toEqual([])
  })

  it('previews saved formal sorting from the clean default field view without loading a model workspace', async () => {
    const f = fixture({sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'F2', dataModelId: 'M1', Name: 'rank', AsName: 'priority', type: 'dataModel', FieldType: 'number', IsOutput: 1, Order: 4, OrderType: 'descending'},
      {rowid: 'F3', dataModelId: 'M1', Name: 'inactive', type: 'dataModel', FieldType: 'string', IsOutput: 1, Order: 0, OrderType: 'ascending'},
    ], businessRows: {Orders: [{rowid: 'O1', priority: 3, inactive: 'I'}]}})
    const session = await f.open('A'), preview = await session.openModelPreview({modelId: 'M1', modelName: 'Orders'})
    try {
      await preview.query({context: {}})
      const request = [...f.requests].reverse().find(item => JSON.stringify(item.data).includes('"Name":"Orders"'))!
      expect(request.data).toMatchObject({Table: [{Fields: expect.arrayContaining([
        expect.objectContaining({Name: 'rank', OrderType: 'descending', Order: 1}),
        expect.objectContaining({Name: 'inactive', OrderType: null, Order: 0}),
      ])}]})
      expect(session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')?.rows ?? []).toEqual([])
      expect(preview.view.rows[0]?.['priority']).toBe(3)
    } finally {preview.dispose()}
    expect(f.fileWrites).toEqual([]); expect(writes(f)).toEqual([])
  })

  it('uses descending formal sort priority in model preview and excludes zero priority before and after cancellation', async () => {
    const f = fixture({overviewOnly: true, allowFieldEdit: true, editableFieldProperties: ['Order'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'F2', dataModelId: 'M1', Name: 'low', type: 'dataModel', FieldType: 'string', IsOutput: 1, Order: 8, OrderType: 'ascending'},
      {rowid: 'F3', dataModelId: 'M1', Name: 'high', type: 'dataModel', FieldType: 'string', IsOutput: 1, Order: 2, OrderType: 'descending'},
      {rowid: 'F4', dataModelId: 'M1', Name: 'inactive', type: 'dataModel', FieldType: 'string', IsOutput: 1, Order: 0, OrderType: 'ascending'},
    ], businessRows: {Orders: [{rowid: 'O1', low: 'A', high: 'A', inactive: 'Z'}, {rowid: 'O2', low: 'B', high: 'B', inactive: 'A'}]}})
    const session = await f.open('A'), fields = await session.loadModelFields('M1')
    fields.updateEditingValue('F2', 'Order', 1); fields.updateEditingValue('F3', 'Order', 9)
    const preview = await session.openModelPreview({modelId: 'M1', modelName: 'Orders'})
    try {
      await preview.query({context: {}})
      const request = [...f.requests].reverse().find(item => JSON.stringify(item.data).includes('"Name":"Orders"'))!
      expect(request.data).toMatchObject({Table: [{Fields: expect.arrayContaining([
        expect.objectContaining({Name: 'high', OrderType: 'descending', Order: 2}),
        expect.objectContaining({Name: 'low', OrderType: 'ascending', Order: 1}),
        expect.objectContaining({Name: 'inactive', OrderType: null, Order: 0}),
      ])}]})
      expect(preview.view.rows.map(row => row['rowid'])).toEqual(['O2', 'O1'])
    } finally {preview.dispose()}
    fields.discardEditingRows()
    const restored = await session.openModelPreview({modelId: 'M1', modelName: 'Orders'})
    try {
      await restored.query({context: {}})
      const request = [...f.requests].reverse().find(item => JSON.stringify(item.data).includes('"Name":"Orders"'))!
      expect(request.data).toMatchObject({Table: [{Fields: expect.arrayContaining([
        expect.objectContaining({Name: 'low', OrderType: 'ascending', Order: 2}),
        expect.objectContaining({Name: 'high', OrderType: 'descending', Order: 1}),
        expect.objectContaining({Name: 'inactive', OrderType: null, Order: 0}),
      ])}]})
      expect(restored.view.rows.map(row => row['rowid'])).toEqual(['O1', 'O2'])
    } finally {restored.dispose()}
    expect(f.fileWrites).toEqual([]); expect(writes(f)).toEqual([])
  })

  it('previews current field workspace without saving and restores saved columns after cancellation',async()=>{
    const f=fixture({allowFieldEdit:true,editableFieldProperties:['description','IsOutput'],sourceFields:[
      {rowid:'F1',dataModelId:'M1',Name:'rowid',type:'dataModel',FieldType:'string',IsPKey:1,IsOutput:1},
      {rowid:'F2',dataModelId:'M1',Name:'note',type:'dataModel',FieldType:'string',IsPKey:0,IsOutput:1},
    ],businessRows:{Orders:[{rowid:'O1',note:'saved'}]}}),{wrapper,instance}=await page('?scenarioId=A',true)
    await select(wrapper,'Orders')
    await openModelFieldsTab(wrapper)
    const session=f.sessions.at(-1)!,fields=session.metadataDataSet.getView('Base_DataModel_Field','modelFields')!
    fields.updateEditingValue('F1','description','预览标题');fields.updateEditingValue('F2','IsOutput',0);await flushPromises()
    expect(instance.isDirty).toBe(true)
    await sourceButton(wrapper,'open-model-preview').trigger('click');await flushPromises()
    const preview=wrapper.getComponent(DataSpaceQueryPreview)
    expect(preview.find('[role="alert"]').exists(),preview.text()).toBe(false)
    await sourceButton(preview,'run-query-preview').trigger('click');await flushPromises()
    expect(preview.text()).toContain('预览标题')
    const request=[...f.requests].reverse().find(item=>JSON.stringify(item.data).includes('"Name":"Orders"'))!
    expect(JSON.stringify(request.data)).not.toContain('note')
    await sourceButton(preview,'close-query-preview').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(true);expect(fields.getEditingPatch('F2')).toEqual({IsOutput:0})
    fields.discardEditingRows();await flushPromises()
    const restored=await session.openModelPreview({modelId:'M1',modelName:'Orders'})
    expect(restored.view.columns.map(column=>column.name)).toContain('note');restored.dispose()
    expect(instance.isDirty).toBe(false);expect(f.fileWrites).toEqual([]);expect(writes(f)).toEqual([])
  })

  it('edits model preview request inputs without changing model metadata on close',async()=>{
    const f=fixture({businessRows:{Orders:[{rowid:'O1',parentId:''}]}}),{wrapper,instance}=await page()
    await select(wrapper,'Orders')
    const session=f.sessions.at(-1)!,models=session.metadataDataSet.getView('Base_DataModel')!
    expect(instance.isDirty).toBe(false)
    const button=sourceButton(wrapper,'open-model-preview')
    expect(button.attributes('disabled')).toBeUndefined()
    await button.trigger('click');await flushPromises()
    const preview=wrapper.getComponent(DataSpaceQueryPreview)
    expect(preview.find('[role="alert"]').exists(),preview.text()).toBe(false)
    preview.findAllComponents(FieldRadio).find(c => c.props('field') === 'outputType')!.getComponent(ElRadioGroup).vm.$emit('update:modelValue', 'Join')
    await flushPromises()
    await sourceButton(preview,'run-query-preview').trigger('click');await flushPromises()
    const request=f.requests.filter(item=>JSON.stringify(item.data).includes('"Name":"Orders"')).at(-1)!
    expect(request.data).toMatchObject({Table:[{OutputType:'Join'}]})
    await sourceButton(preview,'close-query-preview').trigger('click');await flushPromises()
    expect(wrapper.findComponent(DataSpaceQueryPreview).exists()).toBe(false)
    expect(models.hasEditingChanges('M1')).toBe(false);expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toEqual([]);expect(writes(f)).toEqual([])
  })

  it('rejects mismatched model identity and pending metadata before model preview assembly', async () => {
    const f = fixture({missing: true}), session = await f.open('A')
    await expect(session.openModelPreview({modelId: 'M1', modelName: 'Customers'})).rejects.toThrow('MODEL_IDENTITY')
    const models = session.metadataDataSet.getView('Base_DataModel', 'default')!
    models.updateEditingValue('M1', 'description', 'unsaved')
    await expect(session.openModelPreview({modelId: 'M1', modelName: 'Orders'})).rejects.toThrow(/未提交|修改/)
    expect(models.getEditingRow('M1')?.['description']).toBe('unsaved')
    expect(f.requests.filter(request => JSON.stringify(request.data).includes('"Name":"Orders"'))).toHaveLength(0)
    expect(f.stored.size).toBe(0); expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })

  it('keeps model preview separate from saved named-view filters and disposes it on session change', async () => {
    const f = fixture({businessRows: {Orders: [{rowid: 'O1', parentId: 'C1'}]}})
    const text = JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'},
      views: {default: {pageSize: 5, filterExpression: {field: 'parentId', operator: 'eq', value: 'VIEW_ONLY'}}}}}})
    f.stored.set('A', text)
    const session = await f.open('A')
    const preview = await session.openModelPreview({modelId: 'M1', modelName: 'Orders'})
    try {
      await preview.query({context: {}})
      const request = f.requests.find(item => JSON.stringify(item.data).includes('"Name":"Orders"'))!
      expect(request).toBeDefined()
      expect(JSON.stringify(request.data)).not.toContain('VIEW_ONLY')
      expect(preview.view.rows).toMatchObject([{rowid: 'O1'}])
      expect(preview.view.fieldAccess(preview.view.rows[0]!, 'parentId').write).toBe('denied')
      expect(f.stored.get('A')).toBe(text)
      session.dispose()
      await expect(preview.query({context: {}})).rejects.toThrow(/PREVIEW_STALE|DISPOSED|destroyed/i)
      expect(preview.disposed).toBe(true)
      expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
    } finally {preview.dispose()}
  })

  it.each(['legacy', 'native'])('previews and cancels a %s binding removal, then saves and reopens without deleting formal metadata', async format => {
    const f = fixture({overviewOnly: format === 'native'})
    if (format === 'native') f.stored.set('A', JSON.stringify({scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {pageSize: 12}}},
      CustomersAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}, shared: {pageSize: 24}}},
      Unavailable: {modelBinding: {modelId: 'UNAVAILABLE', modelName: 'Unavailable'}, views: {default: {}}},
    }}))
    const {wrapper, instance} = await page()
    const before = f.stored.get('A'), metadata = f.sessions[0]!.metadataDataSet
    const modelRows = structuredClone(metadata.getView('Base_DataModel', 'default')!.rows)
    const fieldRows = structuredClone(metadata.getView('Base_DataModel_Field', 'default')!.rows)
    await select(wrapper, 'Orders')
    await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()
    expect(editor.get('[data-binding-removal]').text()).toContain('OrdersAlias')
    expect(editor.get('[data-binding-removal]').text()).toContain('default、shared')
    expect(instance.isDirty).toBe(true)
    await editor.get('[data-action="cancel-remove-binding"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.stored.get('A')).toBe(before)
    await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="confirm-remove-binding"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('已记录解除绑定')
    expect(editor.find('[data-binding-removal]').exists()).toBe(false)
    expect(f.sessions[0]!.metadataDataSet.getView('DataTableBindingDefinition')!.rows.some(row => row['tableName'] === 'OrdersAlias')).toBe(false)
    expect(f.stored.get('A')).toBe(before); expect(f.fileWrites).toHaveLength(0)
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0)
    if (format === 'native') expect(f.assemblyScopes).toEqual([])
    const reopened = await f.open('A', {deferDefinition: format === 'native'})
    if (format === 'native') {
      expect(reopened.metadataDataSet.getView('DataTableBindingDefinition')!.rows.map(row => row['tableName'])).toEqual(['CustomersAlias', 'Unavailable'])
      const preview = await reopened.openPreview({tableName: 'CustomersAlias', viewId: 'shared', modelId: 'M2', modelName: 'Customers'})
      try {expect(preview.view.pageSize).toBe(24)} finally {preview.dispose()}
    } else {
      expect(reopened.definitionDataSet?.getTable('OrdersAlias')).toBeUndefined()
      expect(reopened.definitionDataSet?.getView('CustomersAlias', 'shared')).toBeDefined()
    }
    expect(metadata.getView('Base_DataModel', 'default')!.rows).toEqual(modelRows)
    expect(metadata.getView('Base_DataModel_Field', 'default')!.rows).toEqual(fieldRows)
    expect(editor.findAllComponents(FieldText).map(field => field.props('field'))).not.toContain('newTable')
  })

  it('keeps a binding removal draft recoverable and verifies an unknown save without replay', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="confirm-remove-binding"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="preview-remote-views"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="adopt-remote-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    await chooseBound(editor, '已有模型绑定', 'OrdersAlias')
    await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="confirm-remove-binding"]').trigger('click'); await flushPromises()
    f.loseNextFileResponse()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('文件提交结果未知'); expect(f.fileWrites).toHaveLength(1)
    await editor.get('[data-action="verify-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(1)
    expect((await f.open('A')).definitionDataSet?.getTable('OrdersAlias')).toBeUndefined()
  })

  it('refreshes binding choices after removing one of two bindings for the same model', async () => {
    const f = fixture()
    await f.open('A')
    const config: unknown = JSON.parse(f.stored.get('A')!)
    if (!isRecord(config) || !isRecord(config['tables'])) throw new Error('missing fixture tables')
    config['tables']['OtherOrders'] = structuredClone(config['tables']['OrdersAlias'])
    f.stored.set('A', JSON.stringify(config))
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await chooseBound(editor, '已有模型绑定', 'OrdersAlias')
    await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="confirm-remove-binding"]').trigger('click'); await flushPromises()
    const choices = (await openBoundSelect(editor, '已有模型绑定')).findAllComponents(ElOption).map(option => option.props('value'))
    expect(choices).toEqual(['OtherOrders'])
    await chooseBound(editor, '已有模型绑定', 'OtherOrders')
    expect(editor.get('[data-action="preview-remove-binding"]').attributes('disabled')).toBeUndefined()
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })

  it('leaves referenced bindings intact and cancels the rejected removal preview', async () => {
    const f = fixture()
    await f.open('A')
    const config: unknown = JSON.parse(f.stored.get('A')!)
    if (!isRecord(config)) throw new Error('missing fixture config')
    config['viewCascades'] = [{parentTable: 'OrdersAlias', parentViewId: 'shared', childTable: 'CustomersAlias', childViewId: 'default', filterBindings: [{sourceField: 'rowid', targetField: 'rowid'}]}]
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="confirm-remove-binding"]').trigger('click'); await flushPromises()
    expect(editor.get('[role="alert"]').text()).toContain('viewCascades')
    expect(f.sessions.at(-1)!.viewState!.text).toBe(f.stored.get('A'))
    expect(editor.find('[data-binding-removal]').exists()).toBe(true)
    await editor.get('[data-action="cancel-remove-binding"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(0)
  })

  it('rejects an outdated binding confirmation and protects unsaved view input', async () => {
    const f = fixture(), {wrapper} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceViewEditor), session = f.sessions[0]!
    await writeBound(editor, 'newName', 'unsaved')
    expect(editor.get('[data-action="preview-remove-binding"]').attributes('disabled')).toBeDefined()
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()
    const definitions = session.metadataDataSet.getView('DataViewDefinition')!
    const definition = definitions.rows.find(row => row['tableName'] === 'OrdersAlias' && row['viewId'] === 'shared')!
    definitions.updateEditingValue(definitions.getPkKey(definition)!, 'pageSize', 67)
    expect((await session.metadataDataSet.saveChanges({views: [{tableName: 'DataViewDefinition', viewId: 'default'}]})).success).toBe(true)
    await editor.get('[data-action="confirm-remove-binding"]').trigger('click'); await flushPromises()
    expect(editor.get('[role="alert"]').text()).toContain('配置已改变')
    expect(session.metadataDataSet.getView('DataViewDefinition')!.rows.find(row => row['tableName'] === 'OrdersAlias' && row['viewId'] === 'shared')?.['pageSize']).toBe(67)
    expect(JSON.parse(session.viewState!.text).tables.OrdersAlias.views.shared.pageSize).toBe(67)
    expect(f.fileWrites).toHaveLength(1)
    await editor.get('[data-action="cancel-remove-binding"]').trigger('click'); await flushPromises()
    expect(session.viewState?.dirty).toBe(false)
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('38')
    expect(wrapper.getComponent(DataSpaceViewEditor).get('[data-action="preview-remove-binding"]').attributes('disabled')).toBeDefined()
  })

  it('renders only the space and model directory until a definition branch is opened', async () => {
    const f = fixture({unmatchedFieldOwner: true})
    const {wrapper, instance} = await page()
    await sourceButton(wrapper, 'toggle-directory').trigger('click'); await flushPromises()
    const labels = () => wrapper.findAll('[data-design-node]').map(node => node.text())
    expect(labels()).toEqual(['空间 A', '输入参数', '模型（2）', 'Orders', 'Customers', '模型关系', '数据级联', '未归类定义（1）'])
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!.rows).toHaveLength(1)
    expect(wrapper.get('[data-tree-warning]').text()).toContain('字段有 1 条记录')
    await select(wrapper, 'Orders')
    expect(labels()).toContain('数据视图（2）')
    expect(wrapper.findAll('[data-design-node]').find(node => node.text() === '数据视图（2）')!.isVisible()).toBe(true)
    expect(labels()).not.toContain('shared')
    await select(wrapper, '数据视图（2）')
    expect(labels()).toContain('shared')
    await select(wrapper, 'shared')
    expect(wrapper.get('[data-definition-detail]').text()).toContain('12')
    expect(wrapper.findAll('[data-design-node]').find(node => node.text() === 'shared')!.isVisible()).toBe(true)
    await wrapper.get('[data-action="show-unplaced"]').trigger('click'); await flushPromises()
    expect(wrapper.get('.design-detail h2').text()).toBe('未归类定义（1）')
    expect(labels()).toContain('字段（1）')
    expect(labels()).not.toContain('记录 1 · 订单编号 · F1')
    await select(wrapper, '记录 1 · 订单编号 · F1')
    expect(wrapper.get('[data-unplaced-reason]').text()).toContain('保留原记录')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('creates a query cascade with field and selected-key filters through the page controls', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await select(wrapper, '数据级联')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    await chooseBound(editor, '新级联类型', 'query')
    expect(boundSelect(editor,'新级联类型').props('modelValue')).toBe('query')
    await writeBound(editor, 'newId', 'query-selection')
    await editor.get('[data-action="add-cascade"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('父视图的字段值或选中主键数组形成子视图的过滤条件')
    for (const [label, table, viewId] of [['父查询视图', 'OrdersAlias', 'shared'], ['子查询视图', 'CustomersAlias', 'default']] as const) {
      const picker = bindingPicker(wrapper, label)
      await chooseBound(picker, '模型绑定', table); await flushPromises()
      await chooseBound(picker, '数据视图', viewId); await flushPromises()
    }
    await editor.get('[data-action="add-filter"]').trigger('click'); await flushPromises()
    expect(bindingPicker(wrapper, '查询输入 1').findAll('[role="alert"]').map(item => item.text())).toEqual([])
    expect((await openBoundSelect(bindingPicker(wrapper, '查询输入 1'), '字段')).findAllComponents(ElOption).map(option => option.props('value'))).toContain('parentId')
    await chooseBound(bindingPicker(wrapper, '查询输入 1'), '字段', 'parentId')
    expect(boundSelect(bindingPicker(wrapper, '查询输入 1'), '字段').props('modelValue')).toBe('parentId')
    await chooseBound(bindingPicker(wrapper, '查询目标 1'), '字段', 'parentId')
    await editor.get('[data-action="add-filter"]').trigger('click'); await flushPromises()
    await chooseBound(bindingPicker(wrapper, '查询目标 2'), '字段', 'rowid')
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect((await f.open('A')).definitionDataSet?.viewCascades).toEqual([{kind: 'query', cascadeId: 'query-selection',
      parentTable: 'OrdersAlias', parentViewId: 'shared', childTable: 'CustomersAlias', childViewId: 'default',
      filterBindings: [{sourceField: 'parentId', targetField: 'parentId'}, {targetField: 'rowid'}]}])
    expect(f.fileWrites).toHaveLength(1)
  }, 15_000)

  it('edits and saves a scoped cascade from overview with an unrelated invalid view still preserved', async () => {
    const f = fixture({overviewOnly: true, businessRows: {Orders: [{rowid: 'O1', parentId: 'ROOT'}, {rowid: 'O2', parentId: 'O1'}]}}), original = {scenarioId: 'A', tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {}}},
      CustomersAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {sortExpression: [{field: 'missing', direction: 'asc'}]}}},
    }}
    f.stored.set('A', JSON.stringify(original))
    const {wrapper} = await page(), session = f.sessions.at(-1)!
    await select(wrapper, '数据级联')
    expect(session.definitionStatus).toBe('unloaded')
    expect(session.metadataDataSet.getView('Base_DataModel_Field')!.requestState).not.toBe(RequestState.Loaded)
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    await chooseBound(editor, '新级联类型', 'query'); await writeBound(editor, 'newId', 'scoped')
    await editor.get('[data-action="add-cascade"]').trigger('click'); await flushPromises()
    for (const [label, viewId] of [['父查询视图', 'shared'], ['子查询视图', 'default']] as const) {
      const picker = bindingPicker(wrapper, label)
      await chooseBound(picker, '模型绑定', 'OrdersAlias'); await chooseBound(picker, '数据视图', viewId)
    }
    await editor.get('[data-action="add-filter"]').trigger('click'); await flushPromises()
    await chooseBound(bindingPicker(wrapper, '查询输入 1'), '字段', 'rowid')
    await chooseBound(bindingPicker(wrapper, '查询目标 1'), '字段', 'parentId')
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('级联配置已保存并回读确认')
    expect(JSON.parse(f.stored.get('A')!).tables).toEqual(original.tables)
    expect(f.assemblyScopes).toEqual([['OrdersAlias']])
    expect(session.metadataDataSet.getView('Base_DataModel_Field')!.requestState).not.toBe(RequestState.Loaded)
    expect(f.fileWrites).toHaveLength(1)
    expect((session.metadataDataSet.viewCascades ?? []).some(cascade => cascade.kind === 'field' && cascade.optionsView.tableName === 'DataViewFieldOption'
      && cascade.optionsView.viewId.startsWith('CascadeBinding_'))).toBe(true)
    const reopened = await f.open('A', {deferDefinition: true})
    const preview = await reopened.openPreview({modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'shared'})
    try {
      await preview.query({context: {}})
      await vi.waitFor(() => expect(preview.view.dataSet!.getView('OrdersAlias', 'default')!.rows).toMatchObject([{rowid: 'O2'}]))
      expect(f.fileWrites).toHaveLength(1)
    } finally {preview.dispose(); reopened.dispose()}
  })

  it('edits query parameter inputs and typed enable conditions then reopens and executes the same configuration', async () => {
    const f = fixture({businessRows: {Orders: [{rowid: 'O1', parentId: 2}, {rowid: 'O2', parentId: 3}],
      Customers: [{rowid: 'C1'}, {rowid: 'C2'}, {rowid: 'C3'}]}})
    const {wrapper, instance} = await page()
    await select(wrapper, '数据级联')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    await chooseBound(editor, '新级联类型', 'query'); await writeBound(editor, 'newId', 'query-inputs')
    await editor.get('[data-action="add-cascade"]').trigger('click'); await flushPromises()
    for (const [label, table, viewId] of [['父查询视图', 'OrdersAlias', 'shared'], ['子查询视图', 'CustomersAlias', 'default']] as const) {
      const picker = bindingPicker(wrapper, label)
      await chooseBound(picker, '模型绑定', table); await chooseBound(picker, '数据视图', viewId)
    }
    await editor.get('[data-action="add-query-input"]').trigger('click'); await flushPromises()
    const input = bindingPicker(wrapper, '查询参数 1')
    await chooseBound(input, '字段', 'parentId'); await chooseBound(input, '查询配置目标', 'pageSize')
    await chooseBound(input, '空值处理', 'false')
    await chooseBound(input, '输入参与条件', 'enabled')
    await chooseBound(input, '条件字段', 'rowid'); await writeJsonBound(input, 'equalsValue', 'O1')
    await editor.get('[data-action="add-query-when"]').trigger('click'); await flushPromises()
    const when = bindingPicker(wrapper, '查询启用条件 1')
    await chooseBound(when, '字段', 'parentId'); await writeJsonBound(when, 'equalsValue', 2)
    await chooseBound(editor, '自动加载子查询', 0)
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('级联配置已保存并回读确认')
    expect(instance.isDirty).toBe(false)
    const reopened = await f.open('A'), runtime = reopened.definitionDataSet!
    expect(runtime.viewCascades).toEqual([{kind: 'query', cascadeId: 'query-inputs', parentTable: 'OrdersAlias', parentViewId: 'shared',
      childTable: 'CustomersAlias', childViewId: 'default', filterBindings: [], inputBindings: [{sourceField: 'parentId', target: 'pageSize',
        omitEmpty: false, when: {field: 'rowid', equals: 'O1'}}], when: [{field: 'parentId', equals: 2}], autoLoad: false}])
    const parent = runtime.getView('OrdersAlias', 'shared')!, child = runtime.getView('CustomersAlias', 'default')!
    expect((await parent.loadFromServer()).success).toBe(true)
    await child.refresh()
    expect(child.loadingError).toBeNull()
    expect(child.pageSize).toBe(2); expect(child.rows).toHaveLength(2); expect(child.total).toBe(3)
    parent.setCurrentRowById('O2')
    await vi.waitFor(() => expect(child.rows).toEqual([]))
    expect(writes(f)).toHaveLength(0)
    expect(f.stored.get('A')).not.toContain('CascadeBinding_')
  }, 15_000)

  it('edits filter operators and preserves an invalid typed condition draft until explicit cancel', async () => {
    const f = fixture()
    await f.open('A')
    const config = JSON.parse(f.stored.get('A')!)
    f.stored.set('A', JSON.stringify({...config, viewCascades: [{parentTable: 'OrdersAlias', parentViewId: 'shared',
      childTable: 'CustomersAlias', childViewId: 'default', filterBindings: [{sourceField: 'parentId', targetField: 'parentId'}]}]}))
    const {wrapper, instance} = await page()
    await select(wrapper, 'OrdersAlias@shared → CustomersAlias@default')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    const filter = bindingPicker(wrapper, '查询输入 1')
    await chooseBound(filter, '过滤方式', 'contains'); await chooseBound(filter, '空值处理', 'true')
    await editor.get('[data-action="add-query-when"]').trigger('click'); await flushPromises()
    const when = bindingPicker(wrapper, '查询启用条件 1')
    await chooseBound(when, '字段', 'rowid'); await writeJsonBound(when, 'equalsValue', false)
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    const saved = f.stored.get('A')!
    expect(JSON.parse(saved).viewCascades).toEqual([{parentTable: 'OrdersAlias', parentViewId: 'shared', childTable: 'CustomersAlias', childViewId: 'default',
      filterBindings: [{sourceField: 'parentId', targetField: 'parentId', operator: 'contains', omitEmpty: true}], when: [{field: 'rowid', equals: false}]}])
    const active = bindingPicker(wrapper, '查询启用条件 1')
    await writeJsonBound(active, 'equalsValue', {})
    expect(editor.get('[data-action="save-cascades"]').attributes('disabled')).toBeDefined()
    expect(editor.text()).toContain('条件值')
    expect(instance.isDirty).toBe(true)
    await select(wrapper, '输入参数')
    expect(wrapper.text()).toContain('请先保存或明确处理当前级联草稿')
    expect(f.fileWrites).toHaveLength(1)
    await editor.get('[data-action="discard-cascades"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.stored.get('A')).toBe(saved)
    await select(wrapper, '输入参数')
    expect(Object.keys(f.sessions[1]!.metadataDataSet.tables).some(name => name.startsWith('CascadeBinding_'))).toBe(false)
  })

  it('preserves JSON mappings and prevents removing a sibling from replacing an invalid condition draft', async () => {
    const f = fixture()
    await f.open('A')
    const config = JSON.parse(f.stored.get('A')!), query = {parentTable: 'OrdersAlias', parentViewId: 'shared', childTable: 'CustomersAlias', childViewId: 'default', filterBindings: [],
      inputBindings: [{sourceField: 'parentId', target: 'queryContext', format: 'json', omitEmpty: true}],
      when: [{field: 'rowid', equals: 0}, {field: 'parentId', equals: null}]}
    f.stored.set('A', JSON.stringify({...config, viewCascades: [query]}))
    const {wrapper, instance} = await page()
    await select(wrapper, 'OrdersAlias@shared → CustomersAlias@default')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor), input = bindingPicker(wrapper, '查询参数 1')
    expect(instance.isDirty).toBe(false)
    expect(boundSelect(input, '输入格式').props('modelValue')).toBe('json')
    await chooseBound(input, '字段', 'rowid')
    await writeJsonBound(bindingPicker(wrapper, '查询启用条件 2'), 'equalsValue', [])
    expect(editor.get('[data-action="remove-query-when-0"]').attributes('disabled')).toBeDefined()
    await bindingPicker(wrapper, '查询启用条件 2').get('[data-action="discard-invalid-binding"]').trigger('click'); await flushPromises()
    expect(JSON.parse(bindingPicker(wrapper, '查询启用条件 2').getComponent(JsonTreeEditor).props('modelValue')!)).toEqual({value:null})
    await editor.get('[data-action="remove-query-when-0"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="remove-query-when-0"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    const {when: _when, ...withoutConditions} = query
    expect(JSON.parse(f.stored.get('A')!).viewCascades).toEqual([{...withoutConditions, inputBindings: [{...query.inputBindings[0], sourceField: 'rowid'}]}])
  })

  it('preserves a query cascade without an invented identity and verifies an unknown file write without replay', async () => {
    const f = fixture()
    await f.open('A')
    const config: unknown = JSON.parse(f.stored.get('A')!)
    if (!isRecord(config)) throw new Error('fixture config missing')
    const query = {parentTable: 'OrdersAlias', parentViewId: 'shared', childTable: 'CustomersAlias', childViewId: 'default', filterBindings: [{targetField: 'parentId'}]}
    f.stored.set('A', JSON.stringify({...config, viewCascades: [query]}))
    const {wrapper, instance} = await page()
    await select(wrapper, 'OrdersAlias@shared → CustomersAlias@default')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    const definitions = f.sessions.at(-1)!.metadataDataSet.getView('DataViewCascadeDefinition')!
    const form = editor.get('[data-cascade-auto-load]').getComponent(RendererForm)
    expect(resolveDataViewKey(form.props('dataViewKey')!, f.sessions.at(-1)!.metadataDataSet)).toBe(definitions)
    expect(definitions.hasEditingChanges()).toBe(false)
    expect(editor.get('[data-cascade-auto-load]').text()).toContain('未配置（默认加载）')
    await writeBound(editor, 'cascadeId', 'optional-name')
    await writeBound(editor, 'cascadeId', '')
    await chooseBound(editor, '自动加载子查询', 1)
    await editor.get('[data-action="clear-cascade-auto-load"]').trigger('click'); await flushPromises()
    expect(definitions.getEditingRow(definitions.getPkKey(definitions.currentRow!)!)?.['autoLoad']).toBeUndefined()
    await chooseBound(editor, '自动加载子查询', 0)
    f.loseNextFileResponse()
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('文件提交结果未知')
    expect(instance.isDirty).toBe(true)
    expect(f.fileWrites).toHaveLength(1)
    const ordinarySave = vi.spyOn(definitions.dataSet!, 'saveChanges')
    try {
      await editor.get('[data-action="verify-cascades"]').trigger('click'); await flushPromises()
      expect(ordinarySave).not.toHaveBeenCalled()
    } finally {ordinarySave.mockRestore()}
    expect(editor.text()).toContain('已核验并确认保存结果')
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(1)
    expect((await f.open('A')).definitionDataSet?.viewCascades).toEqual([{...query, autoLoad: false}])
    await select(wrapper, 'OrdersAlias@shared → CustomersAlias@default')
    const reopenedEditor = wrapper.getComponent(DataSpaceCascadeEditor)
    await reopenedEditor.get('[data-action="remove-cascade"]').trigger('click'); await flushPromises()
    await reopenedEditor.get('[data-action="discard-cascades"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    await select(wrapper, 'OrdersAlias@shared → CustomersAlias@default')
    const finalEditor = wrapper.getComponent(DataSpaceCascadeEditor)
    await finalEditor.get('[data-action="remove-cascade"]').trigger('click'); await flushPromises()
    await finalEditor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(finalEditor.text()).toContain('级联配置已保存并回读确认')
    expect((await f.open('A')).definitionDataSet?.viewCascades ?? []).toEqual([])
    expect(writes(f)).toHaveLength(0)
  })

  it('does not confirm a native cascade save when no change reached the file owner', async () => {
    const f = fixture()
    await f.open('A')
    const config = JSON.parse(f.stored.get('A')!)
    const query = {parentTable: 'OrdersAlias', parentViewId: 'shared', childTable: 'CustomersAlias', childViewId: 'default', filterBindings: [{targetField: 'parentId'}]}
    f.stored.set('A', JSON.stringify({...config, viewCascades: [query]}))
    const {wrapper} = await page()
    await select(wrapper, 'OrdersAlias@shared → CustomersAlias@default')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    await chooseBound(editor, '自动加载子查询', 0)
    const dataSet = f.sessions.at(-1)!.metadataDataSet
    const definitions = dataSet.getView('DataViewCascadeDefinition')!
    const save = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      definitions.discardPendingChanges()
      return save(options)
    })

    await editor.get('[data-action="save-cascades"]').trigger('click')
    await flushPromises()

    expect(f.fileWrites).toHaveLength(0)
    expect(writes(f)).toHaveLength(0)
    expect((await f.open('A')).definitionDataSet!.viewCascades).toEqual([query])
    expect(editor.text()).not.toContain('级联配置已保存并回读确认')
    expect(editor.get('[role="alert"]').text()).toContain('本次未提交级联修改')
  })

  it.each([false, true])('shows remaining native cascade edits after a stored receipt (unknown=%s)', async unknown => {
    const f = fixture(); await f.open('A')
    const config = JSON.parse(f.stored.get('A')!)
    const query = {parentTable: 'OrdersAlias', parentViewId: 'shared', childTable: 'CustomersAlias', childViewId: 'default', filterBindings: [{targetField: 'parentId'}]}
    f.stored.set('A', JSON.stringify({...config, viewCascades: [query]}))
    const {wrapper, instance} = await page()
    await select(wrapper, 'OrdersAlias@shared → CustomersAlias@default')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    await chooseBound(editor, '自动加载子查询', 0)
    const definitions = f.sessions.at(-1)!.metadataDataSet.getView('DataViewCascadeDefinition')!
    const key = definitions.getPkKey(definitions.currentRow!)!, release = f.holdFileResponse()
    if (unknown) f.loseNextFileResponse()
    try {
      await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
      expect(f.fileWrites).toHaveLength(1)
      definitions.updateEditingValue(key, 'autoLoad', true)
      release(); await flushPromises()
      if (unknown) {
        await editor.get('[data-action="verify-cascades"]').trigger('click'); await flushPromises()
      }
      expect(f.fileWrites).toHaveLength(1)
      expect(definitions.getEditingRow(key)?.['autoLoad']).toBe(true)
      expect(instance.isDirty).toBe(true)
      expect(editor.text()).toContain('仍有修改待保存')
      expect(editor.get('[data-action="save-cascades"]').attributes('disabled')).toBeUndefined()
      expect((await f.open('A')).definitionDataSet!.viewCascades).toEqual([{...query, autoLoad: false}])
      await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
      expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(2)
      expect(editor.text()).toContain('级联配置已保存并回读确认')
      expect((await f.open('A')).definitionDataSet!.viewCascades).toEqual([{...query, autoLoad: true}])
      expect(writes(f)).toHaveLength(0)
    } finally {release()}
  }, 15000)

  it('retains invalid downstream references on model changes and cancels all temporary binding state', async () => {
    const f = fixture()
    await f.open('A')
    const config: unknown = JSON.parse(f.stored.get('A')!)
    if (!isRecord(config) || !isRecord(config['tables']) || !isRecord(config['tables']['OrdersAlias'])
      || !isRecord(config['tables']['OrdersAlias']['views'])) throw new Error('fixture config missing')
    config['tables']['OrdersAlias']['views']['private'] = {}
    const cascade = {kind: 'field', cascadeId: 'retain-reference', tableName: 'OrdersAlias', viewId: 'private', targetField: 'parentId',
      valueFormat: 'native', valuePolicy: {mode: 'retain'}, optionsView: {tableName: 'CustomersAlias', viewId: 'default'},
      parents: [{tableName: 'CustomersAlias', viewId: 'shared', parameter: 'ids'}]}
    f.stored.set('A', JSON.stringify({...config, viewCascades: [cascade]}))
    const before = f.stored.get('A')
    const {wrapper, instance} = await page()
    await select(wrapper, 'retain-reference')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    const picker = bindingPicker(wrapper, '子字段')
    expect((await openBoundSelect(picker, '字段')).findAllComponents(ElOption).map(option => option.props('value'))).not.toContain('rowid')
    await chooseBound(picker, '模型绑定', 'CustomersAlias'); await flushPromises()
    expect(boundSelect(picker, '数据视图').props('modelValue')).toBe('private')
    expect(boundSelect(picker, '字段').props('modelValue')).toBe('parentId')
    expect(picker.text()).toContain('private（失效引用）')
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(0)
    expect(instance.isDirty).toBe(true)
    expect(editor.find('[role="alert"]').exists()).toBe(true)
    await editor.get('[data-action="discard-cascades"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(f.stored.get('A')).toBe(before)
    await select(wrapper, '输入参数')
    expect(Object.keys(f.sessions[1]!.metadataDataSet.tables).some(name => name.startsWith('CascadeBinding_'))).toBe(false)
  })

  it('discards a new cascade without selecting its removed definition row',async()=>{
    const f=fixture(),{wrapper,instance}=await page();await select(wrapper,'数据级联')
    const editor=wrapper.getComponent(DataSpaceCascadeEditor)
    await writeBound(editor,'newId','cancel-new');await editor.get('[data-action="add-cascade"]').trigger('click');await flushPromises()
    const view=f.sessions[0]!.metadataDataSet.getView('DataViewCascadeDefinition')!,selectRow=vi.spyOn(view,'setCurrentRowById')
    try {
      await editor.get('[data-action="discard-cascades"]').trigger('click');await flushPromises()
      expect(selectRow.mock.results.some(result=>result.type==='return'&&result.value===false)).toBe(false)
      expect(view.rows.some(row=>row['cascadeId']==='cancel-new')).toBe(false)
      expect(instance.isDirty).toBe(false);expect(f.fileWrites).toHaveLength(0);expect(writes(f)).toHaveLength(0)
    }finally{selectRow.mockRestore()}
  })

  it.each(['native', 'selection-string'])('saves explicit clear-value types for %s and isolates a second target', async valueFormat => {
    const f = fixture()
    await f.open('A')
    const config: unknown = JSON.parse(f.stored.get('A')!)
    if (!isRecord(config)) throw new Error('fixture config missing')
    f.stored.set('A', JSON.stringify({...config, viewCascades: [{kind: 'field', cascadeId: 'clear-explicit', tableName: 'OrdersAlias', viewId: 'default', targetField: 'parentId',
      valueFormat, valuePolicy: {mode: 'retain'}, optionsView: {tableName: 'CustomersAlias', viewId: 'default'},
      parents: [{tableName: 'CustomersAlias', viewId: 'shared', parameter: 'ids'}]}]}))
    const {wrapper, instance} = await page()
    await select(wrapper, 'clear-explicit')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    await chooseBound(editor, '子值更新策略', 'retain-valid')
    await editor.get('[data-action="edit-clear-value"]').trigger('click')
    await writeJsonBound(editor, 'clearValue', {})
    await editor.get('[data-action="apply-clear-value"]').trigger('click')
    expect(editor.get('[data-action="save-cascades"]').attributes('disabled')).toBeDefined()
    expect(editor.text()).toContain('清空值须为')
    await writeJsonBound(editor, 'clearValue', false)
    await editor.get('[data-action="cancel-clear-value"]').trigger('click')
    await editor.get('[data-action="edit-clear-value"]').trigger('click')
    expect(JSON.parse(editor.getComponent(JsonTreeEditor).props('modelValue')!)).toEqual({value:null})
    if(valueFormat==='selection-string'){
      await writeJsonBound(editor, 'clearValue', [0,false,'a,b'])
      await editor.get('[data-action="apply-clear-value"]').trigger('click')
      expect(editor.text()).toContain('选中值字符串格式只接受')
    }
    await writeJsonBound(editor, 'clearValue', valueFormat === 'native' ? [0,false,'a,b'] : 'a,b')
    await editor.get('[data-action="apply-clear-value"]').trigger('click')
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect((await f.open('A')).definitionDataSet?.viewCascades?.[0]).toMatchObject({valueFormat, valuePolicy: {mode: 'retain-valid', clearValue: valueFormat === 'native' ? [0, false, 'a,b'] : 'a,b'}})
    expect((await f.open('B')).definitionDataSet?.viewCascades ?? []).toEqual([])
    expect(f.fileWrites.map(write => write.targetId)).toEqual(['A'])
  })

  it('edits a multi-input field cascade through the metadata space and reopens the saved native definition', async () => {
    const f = fixture({businessRows: {Orders: [{rowid: 'O1', parentId: 'C1'}], Customers: [{rowid: 'C1', parentId: 'group'}]}})
    const {wrapper, instance} = await page()
    await select(wrapper, '数据级联')
    const editor = wrapper.getComponent(DataSpaceCascadeEditor)
    await writeBound(editor, 'newId', 'customer-options')
    await editor.get('[data-action="add-cascade"]').trigger('click'); await flushPromises()
    async function binding(label: string, table: string, view: string, field?: string) {
      const picker = bindingPicker(wrapper, label)
      await chooseBound(picker, '模型绑定', table); await flushPromises()
      await chooseBound(picker, '数据视图', view); await flushPromises()
      if (field !== undefined) await chooseBound(picker, '字段', field)
      await flushPromises()
    }
    await binding('子字段', 'OrdersAlias', 'default', 'parentId')
    await binding('子选项来源', 'CustomersAlias', 'default')
    await editor.get('[data-action="add-parent"]').trigger('click'); await flushPromises()
    await binding('父输入 1', 'OrdersAlias', 'shared', 'parentId')
    await writeBound(bindingPicker(wrapper, '父输入 1'), 'parameter', 'customer')
    await editor.get('[data-action="add-parent"]').trigger('click'); await flushPromises()
    await binding('父输入 2', 'CustomersAlias', 'shared')
    await writeBound(bindingPicker(wrapper, '父输入 2'), 'parameter', 'selectedIds')
    const metadata = f.sessions[0]!.metadataDataSet
    const definitionView = metadata.getView('DataViewCascadeDefinition', 'default')!
    for (const form of editor.findAllComponents(RendererForm)) {
      expect(form.props('dataSource')).toBeUndefined()
      expect(form.props('contextDataMember')).toBe('currentRow')
      expect(resolveDataViewKey(form.props('dataViewKey'), metadata)).toBeDefined()
    }
    expect(editor.findAllComponents(RendererForm).some(form => resolveDataViewKey(form.props('dataViewKey'), metadata) === definitionView)).toBe(true)
    const endpointForm = bindingPicker(wrapper, '子字段').getComponent(RendererForm)
    expect(resolveDataViewKey(endpointForm.props('dataViewKey'), metadata)?.dataSet).toBe(metadata)
    expect(editor.findAllComponents(RendererButton).some(button => button.attributes('data-action') === 'save-cascades')).toBe(true)
    expect(definitionView.getEditingRow(definitionView.getPkKey(definitionView.rows[0]!)!)?.['tableName']).toBe('OrdersAlias')
    expect(instance.isDirty).toBe(true)
    await select(wrapper, '输入参数')
    expect(wrapper.text()).toContain('请先保存或明确处理当前级联草稿')
    await editor.get('[data-action="save-cascades"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('级联配置已保存并回读确认')
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(1)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.viewCascades).toEqual([{kind: 'field', cascadeId: 'customer-options',
      tableName: 'OrdersAlias', viewId: 'default', targetField: 'parentId', valueFormat: 'native', valuePolicy: {mode: 'retain'},
      parents: [{tableName: 'OrdersAlias', viewId: 'shared', field: 'parentId', parameter: 'customer'},
        {tableName: 'CustomersAlias', viewId: 'shared', parameter: 'selectedIds'}], optionsView: {tableName: 'CustomersAlias', viewId: 'default'}}])
    expect(f.stored.get('A')).not.toContain('CascadeBinding')
    const runtime = reopened.definitionDataSet!
    for (const [table, viewId] of [['OrdersAlias', 'shared'], ['CustomersAlias', 'shared'], ['OrdersAlias', 'default']]) {
      expect((await runtime.getView(table!, viewId!)!.loadFromServer()).success).toBe(true)
    }
    const customers = runtime.getView('CustomersAlias', 'shared')!
    expect(customers.selectionExplicit).toBe(false)
    await runtime.refreshFieldCascade({tableName: 'OrdersAlias', viewId: 'default', field: 'parentId'})
    expect(f.requests.some(request => isRecord(request.data) && JSON.stringify(request.data).includes('"Name":"selectedIds","Value":[]'))).toBe(true)
    expect(f.requests.some(request => isRecord(request.data) && JSON.stringify(request.data).includes('"Name":"selectedIds","Value":["C1"]'))).toBe(false)
    customers.setSelectedRows(customers.rows.filter(row => row['rowid'] === 'C1'))
    expect(await runtime.refreshFieldCascade({tableName: 'OrdersAlias', viewId: 'default', field: 'parentId'}))
      .toMatchObject({status: 'ready', valueStatus: 'valid', options: [{rowid: 'C1'}]})
    expect(runtime.getView('OrdersAlias', 'default')!.getEditingRow('O1')?.['parentId']).toBe('C1')
    expect(f.requests.some(request => isRecord(request.data) && JSON.stringify(request.data).includes('"inputParams":[{"Name":"customer","Value":"C1"},{"Name":"selectedIds","Value":["C1"]}]'))).toBe(true)
    expect(writes(f)).toHaveLength(0)
  }, 15_000)
})
