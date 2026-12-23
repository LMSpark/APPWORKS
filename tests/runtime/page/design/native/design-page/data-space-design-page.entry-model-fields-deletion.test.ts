import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {ElTable} from 'element-plus'
import {installDesignPageHooks, SourceTable, fixture, modelEditor, sourceButton, previewGraphModelRemoval, parameterInput, page, select, openModelFieldsTab, writes, afterMetadataSave, writeBound, fieldContractDom, openViewProperties} from './data-space-design-page.fixtures'
import {FieldValueFunction, FieldText, RendererForm, RendererTable, RendererTree, RendererTabs} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {FilterExpressionEditor} from '@spark-appworks/spark-component'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import { DataSpaceDesignApi } from '@/platform-adapters/api'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceModelEditor from '@/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue'
import DataSpaceModelRequest from '@/views/features/data-platform/data-set-management/design/ui/node-panel/DataSpaceModelRequest.vue'
import DataSpaceModelRename from '@/views/features/data-platform/data-set-management/design/model/rename/DataSpaceModelRename.vue'
import DataSpaceTableConfiguration from '@/views/features/data-platform/data-set-management/design/ui/node-panel/configuration/DataSpaceTableConfiguration.vue'
import {isRecord} from '@spark-appworks/spark-utils'
import {VueFlow} from '@vue-flow/core'
import {RendererGraph} from '@spark-appworks/spark-component'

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
  it('binds the model field table and editor to one scoped view and saves back into the full directory', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['description', 'IsOutput'], sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1, description: '金额'},
      {rowid: 'OTHER', dataModelId: 'M2', Name: 'customer', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 1},
      {rowid: 'ARG', dataModelId: 'M1', Name: 'input', type: 'inputParams', FieldType: 'string', IsPKey: 0, IsOutput: 0},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    const table = wrapper.get('[aria-label="字段配置编辑"]').getComponent(RendererTable)
    const dataSet = f.sessions[0]!.metadataDataSet
    expect(table.props('dataViewKey')).toBe('META@Base_DataModel_Field@modelFields')
    expect(table.props('dataSource')).toBeUndefined()
    const view = resolveDataViewKey(table.props('dataViewKey'), dataSet)!
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['F1', 'PK'])
    expect(dataSet.getView('Base_DataModel_Field', 'default')!.rows).toHaveLength(4)
    table.getComponent(SourceTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] === 'F1')); await flushPromises()
    const editor = wrapper.get('[aria-label="字段配置编辑"]')
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    expect(fieldContractDom().getComponent(RendererForm).props('dataViewKey')).toBe(table.props('dataViewKey'))
    await writeBound(fieldContractDom(), 'description', '表格字段修改'); await flushPromises()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(view.getEditingRow('F1')?.['description']).toBe('表格字段修改')
    expect(dataSet.getView('Base_DataModel_Field', 'default')!.getEditingRow('F1')?.['description']).toBe('金额')
    expect(instance.isDirty).toBe(true)
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(view.rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('表格字段修改')
    expect(dataSet.getView('Base_DataModel_Field', 'default')!.rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('表格字段修改')
    expect(dataSet.getView('Base_DataModel_Field', 'default')!.rows).toHaveLength(4)
    expect(instance.isDirty).toBe(false)
    await select(wrapper, 'Customers')
    await openModelFieldsTab(wrapper)
    expect(view.rows.map(row => row['rowid'])).toEqual(['OTHER'])
  })

  it('keeps field selection aligned with its editor while another definition operation locks it', async () => {
    const f = fixture({allowModelRename: true, sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1},
    ]})
    const {wrapper} = await page(); await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const currentId = view.currentRow?.['rowid']
    await parameterInput(wrapper.getComponent(DataSpaceModelRename), '节点名称:').setValue('PendingRename'); await flushPromises()
    const table = wrapper.get('[aria-label="字段配置编辑"]').getComponent(RendererTable)
    table.getComponent(SourceTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] !== currentId)); await flushPromises()
    expect(view.currentRow?.['rowid']).toBe(currentId)
    await sourceButton(wrapper.getComponent(DataSpaceModelRename), 'cancel-rename-model').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(0)
  })

  it('saves unified model fields, request settings and data processing then independently assembles the definition', async () => {
    const f = fixture({allowSourceEdit: true, formalProjection: {kind:'source',name:'rowid'}, allowFieldEdit: true,
      editableFieldProperties: ['description', 'Expression', 'allowAIAdd'],
      desensitizationRules: [{rowid: 'RULE', name: '金额脱敏'}],
      sourceFields: [
        {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
        {rowid: 'PARENT', dataModelId: 'M1', Name: 'parentId', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 1},
        {rowid: 'F1', dataModelId: 'M1', Name: 'amount', description: '金额', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1, Expression: '', allowAIAdd: 0},
      ], businessRows: {Orders: [{rowid: 'O0', parentId: null, amount: 2}, {rowid: 'O1', parentId: null, amount: 12}]}})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const session = f.sessions[0]!, tabs = wrapper.find('.node-panel-tabs').getComponent(RendererTabs)
    const previousAddApi = session.metadataDataSet.getView('Base_DataModel')!.getEditingRow('M1')?.['addApi']
    const saveCurrent = async () => {
      await flushPromises()
      expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled'), wrapper.text()).toBeUndefined()
      await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
      expect(instance.isDirty, wrapper.text()).toBe(false)
    }
    await openModelFieldsTab(wrapper)
    const fields = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    fields.updateEditingValue('F1', 'description', '成交金额')
    fields.updateEditingValue('F1', 'Expression', 'RULE'); fields.updateEditingValue('F1', 'allowAIAdd', 1)
    expect(session.metadataDataSet.getView('Base_DataModel_Field', 'default')!.hasEditingChanges()).toBe(false)
    await saveCurrent()
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    session.getModelEdit('M1').stage('description', '模型与视图连续保存')
    await saveCurrent()
    await tabs.get('#tab-views').trigger('click'); await flushPromises()
    const viewEditor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(viewEditor)
    await viewEditor.get('[data-edit-property="filterExpression"]').trigger('click'); await flushPromises()
    viewEditor.getComponent(FilterExpressionEditor).vm.$emit('update:modelValue', {field: 'amount', operator: 'gt', value: 5}); await flushPromises()
    await viewEditor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await viewEditor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    await tabs.get('#tab-dataProcess').trigger('click'); await flushPromises()
    const processEditor = wrapper.getComponent(DataSpaceTableConfiguration)
    const json = processEditor.get('[data-json-member="url"] input')
    await json.setValue('/api/DataOperation/GetData'); await json.trigger('change'); await flushPromises()
    await saveCurrent()
    expect(writes(f)).toHaveLength(2)
    await wrapper.get('[data-action="close-definition"]').trigger('click'); await flushPromises()
    const reopened = await f.open('A')
    expect(reopened).not.toBe(session)
    const model = reopened.metadataDataSet.getView('Base_DataModel')!.rows.find(row => row['rowid'] === 'M1')!
    expect(model).toMatchObject({description: '模型与视图连续保存'})
    expect(model['addApi']).toBe(previousAddApi)
    expect(DataSpaceDesignApi.parseFilter(String(model['Filter']))).toBeUndefined()
    const field = (await reopened.loadModelFields('M1')).rows.find(row => row['rowid'] === 'F1')!
    expect(field).toMatchObject({description: '成交金额', Expression: 'RULE', allowAIAdd: 1})
    const dataSet = reopened.definitionDataSet!
    expect(dataSet.scenarioId).toBe('A')
    expect(dataSet.getTable('OrdersAlias')?.api?.list?.url).toBe('/api/DataOperation/GetData')
    expect(dataSet.getTable('OrdersAlias')?.columns.find(column => column.name === 'amount')?.label).toBe('成交金额')
    const view = dataSet.getView('OrdersAlias', 'default')!
    expect((await view.loadFromServer()).success).toBe(true)
    expect(view.rows.map(row => row['rowid'])).toEqual(['O1'])
    const query = f.requests.filter(request => request.url === '/api/DataOperation/GetData').at(-1)!
    expect(Object.entries(query.headers ?? {}).filter(([key]) => key.toLowerCase() === 'x-formkey').map(([, value]) => value)).toEqual(['A'])
    expect(query.data).toMatchObject({Table: [{Name: 'Orders'}]})
    const preview = await reopened.openPreview({modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'default'})
    try {
      expect((await preview.view.loadFromServer()).success).toBe(true)
      expect(preview.view.rows).toEqual([expect.objectContaining({rowid: 'O1', amount: 12})])
      expect((await preview.view.loadFromServer({page: 1, pageSize: 1, sort: 'amount:desc'})).success).toBe(true)
      expect(preview.view.rows.map(row => row['rowid'])).toEqual(['O1'])
      expect(preview.view.filterExpression).toEqual({field: 'amount', operator: 'gt', value: 5})
    } finally {preview.dispose()}
    expect(writes(f)).toHaveLength(2)
    expect(f.fileWrites).toHaveLength(2)
  }, 30000)

  it('keeps former frontend field drafts in the unified model view protected across tabs', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['Expression', 'allowAIAdd'],
      desensitizationRules: [{rowid: 'RULE', name: '脱敏'}], sourceFields: [
        {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1, Expression: '', allowAIAdd: 0},
        {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1, Expression: '', allowAIAdd: 0},
      ]}), {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs)
    await openModelFieldsTab(wrapper)
    expect(tabs.find('#tab-frontModel').exists()).toBe(false)
    expect(wrapper.get('[aria-label="模型字段工作区"]').isVisible()).toBe(true)
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['F1', 'PK'])
    view.updateEditingValue('F1', 'allowAIAdd', 1); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    await openModelFieldsTab(wrapper)
    const panel = wrapper.get('[aria-label="模型字段工作区"]')
    await panel.findAll('button').find(button => button.text() === '放弃本地修改')!.trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
    expect(view.getEditingRow('F1')?.['allowAIAdd']).toBe(0)
  })

  it('keeps one model draft across standard workspace tabs and opens a selected named view', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs), editor = wrapper.getComponent(DataSpaceModelEditor)
    expect(tabs.props('dataViewKey')).toBe(`${f.sessions[0]!.metadataDataSet.scenarioId}@Base_DataModel@default`)
    expect(tabs.props('dataMember')).toBe('currentRow')
    expect(tabs.findAll('[role="tab"]').filter(tab => tab.element.closest('.el-tabs') === tabs.get('.el-tabs').element).map(tab => tab.text())).toEqual(['1 模型结构', '2 请求方案', '3 字段呈现', '4 数据处理', '5 数据视图'])
    expect(tabs.props('modelValue')).toBe('source')
    expect(wrapper.getComponent(DataSpaceModelRename).isVisible()).toBe(true)
    await writeBound(editor, 'description', '跨分区模型草稿')
    expect(instance.isDirty).toBe(true)
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect((await f.open('A')).metadataDataSet.getView('Base_DataModel', 'default')!.getEditingRow('M1')?.['description']).toBe('跨分区模型草稿')
    await tabs.get('#tab-request').trigger('click'); await flushPromises()
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    expect(wrapper.getComponent(DataSpaceModelEditor).element).toBe(editor.element)
    await select(wrapper, 'shared')
    expect(wrapper.getComponent(RendererTabs).props('modelValue')).toBe('views')
    expect(wrapper.getComponent(DataSpaceViewEditor).isVisible()).toBe(true)
  })

  it('saves meta fields and request settings from the reference shared header without locking the other tab', async () => {
    const f = fixture({allowSourceEdit: true, allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1, description: '金额'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs), session = f.sessions[0]!
    expect(tabs.props('toolbarPlacement')).toBe('header')
    const fields = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const models = session.metadataDataSet.getView('Base_DataModel', 'default')!
    await openModelFieldsTab(wrapper)
    fields.updateEditingValue('F1', 'description', '字段统一保存')
    models.updateEditingValue('M1', 'description', '模型统一保存'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    const fieldPanel = wrapper.get('[aria-label="字段配置编辑"]')
    fieldPanel.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', fields.rows.find(row => row['rowid'] === 'F1'))
    await flushPromises()
    await fieldPanel.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(instance.isDirty, JSON.stringify({model: session.getModelEdit('M1').getState(), field: session.getFieldEdit('F1', 'modelFields').getState(), alerts: wrapper.findAll('[role="alert"]').map(item => item.text()), status: wrapper.findAll('[role="status"]').map(item => item.text())})).toBe(false)
    const fresh = await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataModel_Field')?.rows[0]?.['description']).toBe('字段统一保存')
    expect(fresh.getModelEdit('M1').read().fields.find(item => item.name === 'description')?.value).toBe('模型统一保存')
  })

  it('saves model and field drafts from the source tab in one unified workspace batch', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'ordIdx', type: 'dataModel', FieldType: 'int', IsOutput: 1, description: '排序字段'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs), session = f.sessions[0]!
    await openModelFieldsTab(wrapper)
    const fieldView = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const fieldTable = wrapper.get('[aria-label="字段配置编辑"]')
    fieldTable.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', fieldView.rows[0]); await flushPromises()
    await fieldTable.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await writeBound(fieldContractDom(), 'description', 'ordIdx描述')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(fieldView.getEditingPatch('F1'), 'field editor must stage its contract into the native field view').toMatchObject({description: 'ordIdx描述'})
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    const modelEditor = wrapper.getComponent(DataSpaceModelEditor), modelView = session.metadataDataSet.getView('Base_DataModel', 'default')!
    await writeBound(modelEditor, 'description', 'SourceScope模型说明')
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()

    expect(writes(f), wrapper.findAll('[role="alert"]').map(item => item.text()).join(';')).toHaveLength(1)
    expect(writes(f)[0]?.data).toEqual(expect.arrayContaining([
      expect.objectContaining({TableName: 'Base_DataModel', CrudModel: expect.objectContaining({Changed: [expect.objectContaining({rowid: 'M1', description: 'SourceScope模型说明'})]})}),
      expect.objectContaining({TableName: 'Base_DataModel_Field', CrudModel: expect.objectContaining({Changed: [expect.objectContaining({rowid: 'F1', description: 'ordIdx描述'})]})}),
    ]))
    expect(modelView.hasEditingChanges() || modelView.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(fieldView.hasEditingChanges() || fieldView.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(instance.isDirty).toBe(false)
    const reopened = await f.open('A')
    expect(reopened.metadataDataSet.getView('Base_DataModel')?.rows.find(row => row['rowid'] === 'M1')?.['description']).toBe('SourceScope模型说明')
    expect((await reopened.loadModelFields('M1')).rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('ordIdx描述')
    expect(writes(f)).toHaveLength(1)
  })

  it('saves a field-only draft from the source tab without loading sibling field views', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'ordIdx', type: 'dataModel', FieldType: 'int', IsOutput: 1, description: '排序字段'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs), session = f.sessions[0]!
    await openModelFieldsTab(wrapper)
    const fieldView = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const fieldTable = wrapper.get('[aria-label="字段配置编辑"]')
    fieldTable.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', fieldView.rows[0]); await flushPromises()
    await fieldTable.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await writeBound(fieldContractDom(), 'description', 'ordIdx独立修改')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    const dataSet = session.metadataDataSet, inputFields = dataSet.getView('Base_DataModel_Field', 'modelInputFields')
    expect(inputFields?.requestState ?? RequestState.Idle).toBe(RequestState.Idle)
    const fieldReadsBeforeSave = f.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && isRecord(request.data) && JSON.stringify(request.data).includes('modelInputFields')).length

    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()

    expect(writes(f), wrapper.findAll('[role="alert"]').map(item => item.text()).join(';')).toHaveLength(1)
    expect(writes(f)[0]?.data).toEqual([expect.objectContaining({TableName: 'Base_DataModel_Field', CrudModel: expect.objectContaining({
      Added: [], Deleted: [], Changed: [expect.objectContaining({rowid: 'F1', description: 'ordIdx独立修改'})],
    })})])
    expect(inputFields?.requestState ?? RequestState.Idle).toBe(RequestState.Idle)
    expect(f.requests.filter(request => request.url === '/api/DataOperation/GetData'
      && isRecord(request.data) && JSON.stringify(request.data).includes('modelInputFields'))).toHaveLength(fieldReadsBeforeSave)
    expect(fieldView.hasEditingChanges() || fieldView.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect((await f.open('A').then(reopened => reopened.loadModelFields('M1'))).rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('ordIdx独立修改')
    expect(writes(f)).toHaveLength(1)
  })

  it('keeps the combined source-tab submission unknown after verification from fields', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'ordIdx', type: 'dataModel', FieldType: 'int', IsOutput: 1, description: '排序字段'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs), session = f.sessions[0]!
    await openModelFieldsTab(wrapper)
    const fieldView = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const fieldTable = wrapper.get('[aria-label="字段配置编辑"]')
    fieldTable.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', fieldView.rows[0]); await flushPromises()
    await fieldTable.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await writeBound(fieldContractDom(), 'description', 'unknown联合字段')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', 'unknown联合模型')
    f.loseNextResponse()

    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()

    const modelView = session.metadataDataSet.getView('Base_DataModel', 'default')!
    expect(writes(f)).toHaveLength(1)
    expect(writes(f)[0]?.data).toEqual(expect.arrayContaining([
      expect.objectContaining({TableName: 'Base_DataModel'}),
      expect.objectContaining({TableName: 'Base_DataModel_Field'}),
    ]))
    expect(modelView.hasUnconfirmedSave).toBe(true)
    expect(fieldView.hasUnconfirmedSave).toBe(true)
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
    await tabs.get('#tab-fields').trigger('click'); await flushPromises()
    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(modelView.hasUnconfirmedSave).toBe(false)
    expect(fieldView.hasUnconfirmedSave).toBe(false)
    expect(instance.isDirty).toBe(false)
    const fresh = await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.find(row => row['rowid'] === 'M1')?.['description']).toBe('unknown联合模型')
    expect((await fresh.loadModelFields('M1')).rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('unknown联合字段')
    expect(writes(f)).toHaveLength(1)
  }, 30_000)

  it('retains mixed-capture recovery guidance when the captured model identity becomes unreadable', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'ordIdx', type: 'dataModel', FieldType: 'int', IsOutput: 1, description: '排序字段'},
    ]})
    const {wrapper} = await page(); await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs), session = f.sessions[0]!
    await openModelFieldsTab(wrapper)
    const fieldView = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const fieldEditor = wrapper.get('[aria-label="字段配置编辑"]')
    fieldEditor.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', fieldView.rows[0]); await flushPromises()
    await fieldEditor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await writeBound(fieldContractDom(), 'description', 'unknown联合字段')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', 'unknown联合模型')
    f.loseNextResponse()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()

    const modelView = session.metadataDataSet.getView('Base_DataModel', 'default')!
    const modelOwner = session.getModelEdit('M1')
    expect(writes(f)).toHaveLength(1)
    expect(modelOwner.requiresWorkspaceRecovery()).toBe(true)
    expect(fieldView.hasUnconfirmedSave).toBe(true)
    expect(modelView.hasUnconfirmedSave).toBe(true)

    const modelEditor = wrapper.getComponent(DataSpaceModelEditor)
    const model = modelView.rows.find(row => row['rowid'] === 'M1')!
    const originalName = model['Name']
    model['Name'] = 'ChangedWhileCaptureUnknown'
    modelEditor.vm.$emit('changed'); await flushPromises()
    await flushPromises()
    expect(modelEditor.get('[role="alert"]').text()).toContain('DATA_SPACE_MODEL_CONTEXT')
    expect(modelEditor.text()).toContain('原批次还包含字段或来源参数')
    expect(modelEditor.get('[data-action="verify-model"]').text()).toContain('查看联合批次核验入口')
    expect(writes(f)).toHaveLength(1)

    model['Name'] = originalName
    await tabs.get('#tab-fields').trigger('click'); await flushPromises()
    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(fieldView.hasUnconfirmedSave).toBe(false)
    expect(modelView.hasUnconfirmedSave).toBe(false)
    expect(modelOwner.requiresWorkspaceRecovery()).toBe(false)
    expect(writes(f)).toHaveLength(1)
  }, 30_000)

  it('closes a view configuration without measuring hidden request labels or creating edits',async()=>{
    fixture()
    const warnings=vi.spyOn(console,'warn').mockImplementation(()=>{})
    try {
      const {wrapper,instance}=await page();await select(wrapper,'default')
      expect(wrapper.findComponent(DataSpaceModelEditor).exists()).toBe(false)
      expect(instance.isDirty).toBe(false)
      await wrapper.get('[data-action="close-definition"]').trigger('click');await flushPromises()
      expect(wrapper.findComponent(DataSpaceModelEditor).exists()).toBe(false)
      expect(warnings.mock.calls.filter(call=>String(call[0]).includes('unexpected width'))).toEqual([])
      expect(instance.isDirty).toBe(false)
    } finally {warnings.mockRestore()}
  })

  it.each(['non-text-value', 'missing-name'])('keeps malformed source input definitions visible without inventing unsaved edits: %s', async mode => {
    fixture({sourceInput: true, sourceFields: [{rowid: 'BAD', dataModelId: 'M1', Name: mode === 'missing-name' ? '' : 'badInput', type: 'inputParams', ValueFun: mode === 'missing-name' ? '' : {invalid: true}}]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelEditor)
    expect(editor.text()).toContain(mode === 'missing-name' ? '来源入参身份' : 'ValueFun不是文本')
    expect(instance.isDirty).toBe(false)
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
  })

  it.each(['save', 'cancel', 'unknown'] as const)('restores source input fields with shared model workspace %s', async action => {
    const f = fixture({allowSourceEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsOutput: 1, description: '金额'},
      {rowid: 'I1', dataModelId: 'M1', Name: 'customerArg', type: 'inputParams', FieldType: 'string', ValueFun: 'legacy'},
      {rowid: 'I2', dataModelId: 'M1', Name: 'otherArg', type: 'inputParams', FieldType: 'string', ValueFun: ''},
    ]})
    f.setModelValues({Type: '接口'})
    const {wrapper, instance} = await page('?scenarioId=A', true); await select(wrapper, 'Orders')
    const session = f.sessions[0]!, tabs = wrapper.getComponent(RendererTabs), editor = wrapper.getComponent(DataSpaceModelEditor)
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    const table = editor.findAllComponents(RendererTable).find(item => item.props('dataViewKey')?.endsWith('@sourceInputFields'))!
    expect(table).toBeDefined(); expect(table.props('dataSource')).toBeUndefined()
    expect(table.getComponent(ElTable).props()).toMatchObject({maxHeight:240})
    expect(table.findAllComponents(FieldText).map(field => field.props('field'))).toEqual(['Name', 'description', 'FieldType'])
    const functionField = table.getComponent(FieldValueFunction)
    expect(functionField.props('field')).toBe('ValueFun')
    functionField.props('onDialogVisibleChange')?.(true); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
    functionField.props('onDialogVisibleChange')?.(false); await flushPromises()
    const view = session.metadataDataSet.getView('Base_DataModel_Field', 'sourceInputFields')!
    view.updateEditingValue('I1', 'ValueFun', '{"Type":"GetInputParam","ParamName":"customer"}')
    view.updateEditingValue('I2', 'ValueFun', '{"Type":"GetConstValue","Value":false}')
    await openModelFieldsTab(wrapper)
    session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!.updateEditingValue('F1', 'description', '修改字段')
    await flushPromises()
    if (action === 'cancel') {
      await wrapper.get('[data-action="cancel-field"]').trigger('click'); await flushPromises()
      expect(view.getEditingRow('I1')?.['ValueFun']).toBe('legacy')
      expect(view.getEditingRow('I2')?.['ValueFun']).toBe('')
      expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
      return
    }
    session.metadataDataSet.getView('Base_DataModel', 'default')!.updateEditingValue('M1', 'description', '来源参数与模型说明')
    await flushPromises()
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeUndefined()
    if (action === 'unknown') f.loseNextResponse()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    if (action === 'unknown') {
      expect(instance.isDirty).toBe(true)
      expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
      await openModelFieldsTab(wrapper)
      await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
      expect(writes(f)).toHaveLength(1)
    }
    expect(instance.isDirty).toBe(false)
    if (action === 'unknown') {
      expect(wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
      expect(view.hasUnconfirmedSave).toBe(false)
      expect(session.metadataDataSet.getView('Base_DataModel')!.hasUnconfirmedSave).toBe(false)
      expect(session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!.hasUnconfirmedSave).toBe(false)
    }
    const fresh = await f.open('A'), reopened = await fresh.loadSourceInputFields('M1')
    expect(reopened.rows.map(row => row['ValueFun'])).toEqual(['{"Type":"GetInputParam","ParamName":"customer"}', '{"Type":"GetConstValue","Value":false}'])
  }, 30_000)

  it.each([
    {button: 'verify-model', staged: false}, {button: 'verify-model', staged: true},
    {button: 'verify-field', staged: false}, {button: 'verify-field', staged: true},
  ])('preserves later workspace edits during sequential recovery: $button staged=$staged', async ({button, staged}) => {
    const f = fixture({allowSourceEdit: true, allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsOutput: 1, description: '金额'},
      {rowid: 'I1', dataModelId: 'M1', Name: 'customerArg', type: 'inputParams', FieldType: 'string', ValueFun: ''},
    ]})
    f.setModelValues({Type: '接口'})
    const {wrapper, instance} = await page('?scenarioId=A', true); await select(wrapper, 'Orders')
    await wrapper.find('.node-panel-tabs').getComponent(RendererTabs).get('#tab-source').trigger('click'); await flushPromises()
    const session = f.sessions[0]!, models = session.metadataDataSet.getView('Base_DataModel')!
    const inputs = session.metadataDataSet.getView('Base_DataModel_Field', 'sourceInputFields')!
    const fields = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const original = '{"Type":"GetInputParam","ParamName":"customer"}', later = '{"Type":"GetConstValue","Value":"later"}'
    inputs.updateEditingValue('I1', 'ValueFun', original)
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', '已提交模型')
    const directory = session.metadataDataSet.getView('Base_DataModel_Field')!
    afterMetadataSave(f, () => {
      vi.spyOn(directory, 'loadFromServer').mockRejectedValueOnce(new Error('来源参数确认后目录回读中断'))
    })
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(session.getModelEdit('M1').getState().status).toBe('readback')
    expect(session.getModelSourceInputs('M1')[0]!.getState().status).toBe('readback')
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve}), load = models.loadFromServer.bind(models)
    const held = vi.spyOn(models, 'loadFromServer').mockImplementationOnce(async options => {
      const result = await load(options); await gate; return result
    })
    if (button === 'verify-model') {
      const capture = session.getModelEdit('M1').getRecoveryCapture()
      expect(capture?.resolution).toBe('confirmed')
      await wrapper.get('[data-action="verify-model"]').trigger('click'); await flushPromises()
      expect(wrapper.findAll('[role="alert"]').map(alert => alert.text()).join(';')).toContain('3 字段呈现')
      expect(held).not.toHaveBeenCalled()
      expect(session.getModelEdit('M1').getRecoveryCapture()).toBe(capture)
      await openModelFieldsTab(wrapper)
    } else await openModelFieldsTab(wrapper)
    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(held, wrapper.findAll('[role="alert"]').map(alert => alert.text()).join(';')).toHaveBeenCalledTimes(1)
    inputs.updateEditingValue('I1', 'ValueFun', later)
    fields.updateEditingValue('F1', 'description', '等待期间新字段')
    if (staged) {
      expect((await inputs.applyEditingRows(['I1'])).success).toBe(true)
      expect((await fields.applyEditingRows(['F1'])).success).toBe(true)
    }
    release(); await flushPromises()
    expect(inputs.getEditingRow('I1')?.['ValueFun']).toBe(later)
    expect(fields.getEditingRow('F1')?.['description']).toBe('等待期间新字段')
    expect(instance.isDirty).toBe(true)
    expect(wrapper.findAll('[role="alert"]').some(alert => /草稿|修改/.test(alert.text()))).toBe(true)
    expect(writes(f)).toHaveLength(1)
    // Only a new explicit choice may discard these later changes and verify the original write.
    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(inputs.getEditingRow('I1')?.['ValueFun']).toBe(original)
    expect(instance.isDirty, wrapper.findAll('[role="alert"]').map(alert => alert.text()).join(';')).toBe(false)
    inputs.updateEditingValue('I1', 'ValueFun', later); await flushPromises()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(2)
    const fresh = await f.open('A'), reopened = await fresh.loadSourceInputFields('M1')
    expect(reopened.getEditingRow('I1')?.['ValueFun']).toBe(later)
    expect(fresh.getModelEdit('M1').read().fields.find(field => field.name === 'description')?.value).toBe('已提交模型')
  }, 15_000)

  it.each(['field-only', 'source-input-only'] as const)('retains the original %s capture when the model has no capture and the receipt is lost', async participant => {
    const f = fixture({allowFieldEdit: true, allowSourceEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1, description: ''},
      {rowid: 'I1', dataModelId: 'M1', Name: 'customerArg', type: 'inputParams', FieldType: 'string', ValueFun: ''},
    ]})
    if (participant === 'source-input-only') f.setModelValues({Type: '接口'})
    const {wrapper, instance} = await page('?scenarioId=A', true); await select(wrapper, 'Orders'); await openModelFieldsTab(wrapper)
    const session = f.sessions[0]!, dataSet = session.metadataDataSet, model = session.getModelEdit('M1')
    if (participant === 'field-only') {
      await wrapper.get('[aria-label="字段配置编辑"]').get('[data-action="edit-field"]').trigger('click'); await flushPromises()
      await writeBound(fieldContractDom(), 'description', '字段单独保存')
      await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    }
    else {
      await session.loadSourceInputFields('M1')
      session.getModelSourceInputs('M1')[0]!.stage('{"Type":"GetConstValue","Value":"参数单独保存"}')
    }
    f.loseNextResponse()
    if (participant === 'field-only') {
      expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeUndefined()
      await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    } else await expect(session.getModelSourceInputs('M1')[0]!.save()).rejects.toThrow()
    expect(model.getRecoveryCapture()).toBeUndefined()
    const capture = participant === 'field-only' ? session.getFieldEdit('F1', 'modelFields').getRecoveryCapture() : session.getModelSourceInputs('M1')[0]!.getRecoveryCapture()
    expect(capture).toBeDefined(); expect(capture!.targets.some(target => target.tableName === 'Base_DataModel')).toBe(false)
    expect(writes(f)).toHaveLength(1)
    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(capture!.targets.every(target => target.view.hasUnconfirmedSave)).toBe(false)
    expect(wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(wrapper.find('[data-action="verify-field"]').exists()).toBe(false)
    expect(writes(f)).toHaveLength(1)
    const reopened = await f.open('A')
    expect(reopened.metadataDataSet).not.toBe(dataSet)
    if (participant === 'field-only') expect((await reopened.loadModelFields('M1')).rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('字段单独保存')
    else expect((await reopened.loadSourceInputFields('M1')).rows.find(row => row['rowid'] === 'I1')?.['ValueFun']).toContain('参数单独保存')
  })

  it('keeps a lost combined receipt locked and verifies both parts without another write', async () => {
    const f = fixture({allowSourceEdit: true, allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1, description: '金额'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const tabs = wrapper.find('.node-panel-tabs').getComponent(RendererTabs), session = f.sessions[0]!
    await openModelFieldsTab(wrapper)
    session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!.updateEditingValue('F1', 'description', '已写字段')
    await tabs.get('#tab-source').trigger('click'); await flushPromises()
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', '已写模型')
    f.loseNextResponse()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
    await openModelFieldsTab(wrapper)
    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(1)
    expect(session.getModelEdit('M1').getState()).toEqual({pending: false, status: 'idle'})
    expect(session.getFieldEdit('F1', 'modelFields').getState()).toEqual({pending: false, status: 'idle'})
  })

  it('edits fields within their model workspace while request settings remain available', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1, description: '金额'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs)
    await openModelFieldsTab(wrapper)
    const fieldView = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    wrapper.get('[aria-label="字段配置编辑"]').getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', fieldView.rows.find(row => row['rowid'] === 'F1'))
    await flushPromises()
    const editor = wrapper.get('[aria-label="字段配置编辑"]')
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await writeBound(fieldContractDom(), 'description', '字段分区草稿'); await flushPromises()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(fieldView.getEditingRow('F1')?.['description']).toBe('字段分区草稿')
    await tabs.get('#tab-request').trigger('click'); await flushPromises()
    expect(wrapper.getComponent(DataSpaceModelRequest).props('disabled')).toBe(false)
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    await openModelFieldsTab(wrapper)
    await wrapper.get('[data-action="cancel-field"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('Customers')
  })

  it.each(['cancel', 'save', 'unknown'])('deletes the selected formal graph model through the original owner: %s', async outcome => {
    const f=fixture({overviewOnly:true,missing:true,allowDelete:true,sourceFields:[{rowid:'F1',dataModelId:'M1',Name:'rowid',type:'dataModel'}]})
    const {wrapper,instance}=await page(),flow=wrapper.getComponent(VueFlow)
    expect(sourceButton(wrapper,'remove-graph-selection').attributes('disabled')).toBeDefined()
    flow.vm.$emit('nodeClick',{node:flow.props('nodes')!.find(node=>node.data?.title==='Orders')});await flushPromises()
    expect(wrapper.find('.design-detail').exists()).toBe(false)
    await sourceButton(wrapper,'remove-graph-selection').trigger('click');await flushPromises()
    expect(wrapper.text()).toContain('待删除：Orders')
    expect(wrapper.text()).toContain('Base_DataModel_Field：1 条')
    expect(wrapper.findComponent(DataSpaceModelEditor).exists()).toBe(false)
    expect(writes(f)).toHaveLength(0);expect(f.fileWrites).toHaveLength(0)
    if(outcome==='cancel') {
      await sourceButton(wrapper,'cancel-remove-model').trigger('click');await flushPromises()
      expect(instance.isDirty).toBe(false);expect(wrapper.find('.design-detail').exists()).toBe(false)
      expect(flow.props('nodes')).toHaveLength(2);expect(writes(f)).toHaveLength(0)
    } else {
      if(outcome==='unknown')f.loseNextResponse()
      await sourceButton(wrapper,'confirm-remove-model').trigger('click');await flushPromises()
      expect(writes(f)).toHaveLength(1)
      if(outcome==='unknown') {
        expect(wrapper.find('[data-action="verify-remove-model"]').exists()).toBe(true)
        await sourceButton(wrapper,'verify-remove-model').trigger('click');await flushPromises()
        expect(writes(f)).toHaveLength(1)
        expect(f.fileWrites).toHaveLength(0)
        expect(instance.isDirty).toBe(false)
        expect(wrapper.find('[data-action="verify-remove-model"]').exists()).toBe(false)
        return
      }
      expect(instance.isDirty).toBe(false);expect(wrapper.find('.design-detail').exists()).toBe(false)
      expect((await f.open('A')).metadataDataSet.getView('Base_DataModel')!.rows.map(row=>row['rowid'])).toEqual(['M2'])
    }
  })

  it('does not delete a graph model without current row permission or through a stale selection command',async()=>{
    const f=fixture({missing:true,allowDelete:true,denyDeleteIds:['M1']}),{wrapper}=await page(),flow=wrapper.getComponent(VueFlow)
    flow.vm.$emit('nodeClick',{node:flow.props('nodes')!.find(node=>node.data?.title==='Customers')});await flushPromises()
    const command=wrapper.getComponent(RendererGraph).props('toolbar')!.children!.find(item=>typeof item==='object' && item.props?.['data-action']==='remove-graph-selection')
    if(typeof command!=='object')throw new Error('删除动作未进入标准工具栏')
    const old=command.props?.['onClick']
    if(typeof old!=='function')throw new Error('删除动作缺少事件')
    flow.vm.$emit('nodeClick',{node:flow.props('nodes')!.find(node=>node.data?.title==='Orders')});await flushPromises()
    expect(sourceButton(wrapper,'remove-graph-selection').attributes('disabled')).toBeDefined()
    await old();await flushPromises()
    expect(wrapper.find('.design-detail').exists()).toBe(false);expect(writes(f)).toHaveLength(0)
  })

  it.each([false,true])('removes the selected native graph relation only through its original draft and file owner: save=%s',async save=>{
    const f=fixture();await f.open('A')
    const config=JSON.parse(f.stored.get('A')!)
    config.resourceRelations=[{relationId:'R',parentTable:'CustomersAlias',childTable:'OrdersAlias',filterExpression:{field:'parentId',operator:'eq',value:'C'}}]
    f.stored.set('A',JSON.stringify(config))
    const {wrapper,instance}=await page(),flow=wrapper.getComponent(VueFlow)
    flow.vm.$emit('edgeClick',{edge:flow.props('edges')![0]});await flushPromises()
    expect(sourceButton(wrapper,'remove-graph-selection').attributes('disabled'),wrapper.text()).toBeUndefined()
    await sourceButton(wrapper,'remove-graph-selection').trigger('click');await flushPromises()
    expect(instance.isDirty,wrapper.text()).toBe(true);expect(writes(f)).toHaveLength(0);expect(f.fileWrites).toHaveLength(0)
    await sourceButton(wrapper,save?'save-relations':'discard-relations').trigger('click');await flushPromises()
    expect(instance.isDirty,wrapper.text()).toBe(false)
    expect(flow.props('edges')).toHaveLength(save?0:1)
    const reopened=await f.open('A')
    expect(reopened.definitionDataSet!.resourceRelations).toHaveLength(save?0:1)
    expect(f.fileWrites).toHaveLength(save?1:0);expect(writes(f)).toHaveLength(0)
  })

  it('does not confirm a native relation save when no change reached the file owner', async () => {
    const f = fixture()
    await f.open('A')
    const config = JSON.parse(f.stored.get('A')!)
    config.resourceRelations = [{relationId: 'R', parentTable: 'CustomersAlias', childTable: 'OrdersAlias', filterExpression: {field: 'parentId', operator: 'eq', value: 'C'}}]
    f.stored.set('A', JSON.stringify(config))
    const {wrapper} = await page()
    const flow = wrapper.getComponent(VueFlow)
    flow.vm.$emit('edgeDoubleClick', {edge: flow.props('edges')![0]})
    await flushPromises()
    await writeBound(wrapper, 'relationId', 'not-submitted')
    const session = f.sessions.at(-1)!
    const dataSet = session.metadataDataSet
    const definitions = dataSet.getView('DataResourceRelationDefinition')!
    const save = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      definitions.discardPendingChanges()
      return save(options)
    })

    await sourceButton(wrapper, 'save-relations').trigger('click')
    await flushPromises()

    expect(f.fileWrites).toHaveLength(0)
    expect(writes(f)).toHaveLength(0)
    expect((await f.open('A')).definitionDataSet!.resourceRelations?.map(item => item.relationId)).toEqual(['R'])
    const editor = wrapper.get('[aria-label="模型关系编辑"]')
    expect(editor.text()).not.toContain('关系配置已保存并回读确认')
    expect(editor.get('[role="alert"]').text()).toContain('本次未提交关系修改')
  })

  it.each([[false, false], [false, true], [true, false], [true, true]])('shows remaining native relation edits after a stored receipt (unknown=%s, graph failure=%s)', async (unknown, graphFailure) => {
    const f = fixture(); await f.open('A')
    const config = JSON.parse(f.stored.get('A')!)
    config.resourceRelations = [{relationId: 'R', parentTable: 'CustomersAlias', childTable: 'OrdersAlias', filterExpression: {field: 'parentId', operator: 'eq', value: 'C'}}]
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page(), flow = wrapper.getComponent(VueFlow)
    flow.vm.$emit('edgeDoubleClick', {edge: flow.props('edges')![0]}); await flushPromises()
    await writeBound(wrapper, 'relationId', 'captured-edge')
    const definitions = f.sessions.at(-1)!.metadataDataSet.getView('DataResourceRelationDefinition')!
    const key = definitions.getPkKey(definitions.currentRow!)!, release = f.holdFileResponse()
    if (unknown) f.loseNextFileResponse()
    try {
      await sourceButton(wrapper, 'save-relations').trigger('click'); await flushPromises()
      expect(f.fileWrites).toHaveLength(1)
      definitions.updateEditingValue(key, 'relationId', 'next-edge')
      const graphRead = graphFailure
        ? vi.spyOn(f.sessions.at(-1)!, 'loadGraphRelations').mockRejectedValueOnce(new Error('画布隔离读取失败'))
        : undefined
      try {release(); await flushPromises()} finally {if (!unknown) graphRead?.mockRestore()}
      if (unknown) {
        const ordinarySave = vi.spyOn(definitions.dataSet!, 'saveChanges')
        try {
          await sourceButton(wrapper, 'verify-relations').trigger('click'); await flushPromises()
          expect(ordinarySave).not.toHaveBeenCalled()
          if (graphFailure) expect(wrapper.text()).toContain('已核验并确认保存结果，画布回读失败：画布隔离读取失败')
        } finally {ordinarySave.mockRestore(); graphRead?.mockRestore()}
      }
      expect(f.fileWrites).toHaveLength(1)
      expect(definitions.getEditingRow(key)?.['relationId']).toBe('next-edge')
      expect(instance.isDirty).toBe(true)
      if (!graphFailure) expect(wrapper.get('[aria-label="模型关系编辑"]').text()).toContain('仍有修改待保存')
      expect(sourceButton(wrapper, 'save-relations').attributes('disabled')).toBeUndefined()
      expect((await f.open('A')).definitionDataSet!.resourceRelations?.map(item => item.relationId)).toEqual(['captured-edge'])
      if (!unknown && graphFailure) {
        expect(wrapper.get('[aria-label="模型关系编辑"]').text()).toContain('本轮保存已确认，画布回读失败：画布隔离读取失败')
      }
      await sourceButton(wrapper, 'save-relations').trigger('click'); await flushPromises()
      expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(2)
      expect(wrapper.get('[aria-label="模型关系编辑"]').text()).toContain('关系配置已保存并回读确认')
      expect((await f.open('A')).definitionDataSet!.resourceRelations?.map(item => item.relationId)).toEqual(['next-edge'])
      expect(writes(f)).toHaveLength(0)
    } finally {release()}
  }, 15000)

  it('keeps a rejected graph deletion preview visible and permits closing without writes',async()=>{
    const f=fixture({allowDelete:true}),{wrapper,instance}=await page(),flow=wrapper.getComponent(VueFlow)
    flow.vm.$emit('nodeClick',{node:flow.props('nodes')!.find(node=>node.data?.title==='Orders')});await flushPromises()
    await sourceButton(wrapper,'remove-graph-selection').trigger('click');await flushPromises()
    expect(wrapper.get('[aria-label="正式模型删除"] [role="alert"]').text()).toContain('模型仍有视图绑定')
    expect(sourceButton(wrapper,'close-definition').attributes('disabled'),wrapper.text()).toBeUndefined()
    expect(instance.isDirty).toBe(false);expect(writes(f)).toHaveLength(0)
    await sourceButton(wrapper,'close-definition').trigger('click');await flushPromises()
    flow.vm.$emit('nodeDoubleClick',{node:flow.props('nodes')!.find(node=>node.data?.title==='Customers')});await flushPromises()
    expect(wrapper.findComponent(DataSpaceModelEditor).exists()).toBe(true)
  })

  it('deletes converted native graph relations without deleting or reimporting the old database record',async()=>{
    const f=fixture({allowDelete:true,sourceFields:[
      {rowid:'F1',dataModelId:'M1',Name:'rowid',type:'dataModel',IsPKey:1,IsOutput:1},
      {rowid:'F2',dataModelId:'M1',Name:'parentId',type:'dataModel',IsOutput:1},
      {rowid:'F3',dataModelId:'M2',Name:'rowid',type:'dataModel',IsPKey:1,IsOutput:1},
    ],relationRows:[{rowid:'R',parentModId:'M2',childModId:'M1',parentTable:'Customers',childTable:'Orders',depType:'',cascadeDel:0,
      filter:'{"Type":"cond","Field":"parentId","Operator":"equal","ValueFun":{"Type":"GetTableField","Field":"rowid"}}'}]})
    const {wrapper,instance}=await page(),flow=wrapper.getComponent(VueFlow)
    expect(flow.props('edges'),wrapper.text()).toHaveLength(1)
    flow.vm.$emit('edgeClick',{edge:flow.props('edges')![0]});await flushPromises()
    await sourceButton(wrapper,'remove-graph-selection').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(true);expect(writes(f)).toHaveLength(0);expect(f.fileWrites).toHaveLength(0)
    await wrapper.get('[data-action="save-relations"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false);expect(flow.props('edges')).toHaveLength(0)
    expect(writes(f)).toHaveLength(0);expect(f.fileWrites).toHaveLength(1)
    const reopened=await f.open('A')
    expect(reopened.definitionDataSet?.resourceRelations).toEqual([])
    expect(reopened.metadataDataSet.getView('Base_DataModel_Relation','default')?.rows).toHaveLength(1)
  })

  it('previews formal deletion without writes and cancellation releases page navigation', async () => {
    const f = fixture({missing: true, allowDelete: true, sourceFields: [{rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel'}]})
    const {wrapper, instance} = await page()
    const navigation = wrapper.getComponent(RendererTree)
    const navigationView = resolveDataViewKey(navigation.props('dataViewKey'), f.sessions[0]!.metadataDataSet)
    expect(navigation.props('dataSource')).toBeUndefined()
    expect(navigationView).toBeDefined()
    await select(wrapper, 'Orders')
    await previewGraphModelRemoval(wrapper)
    expect(wrapper.text()).toContain('Base_DataModel_Field：1 条')
    expect(instance.isDirty).toBe(true)
    await select(wrapper, 'Customers'); expect(wrapper.text()).toContain('请先取消或核验当前模型删除')
    expect(navigationView?.currentRow?.['id']).toBe(JSON.stringify(['Base_DataModel', 'M1']))
    expect(writes(f)).toHaveLength(0)
    await wrapper.get('[data-action="cancel-remove-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    await select(wrapper, 'Customers')
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    expect(sourceButton(wrapper, 'remove-graph-selection').attributes('disabled')).toBeUndefined()
  })

  it('uses the original SPARK capture to verify a lost model deletion response', async () => {
    const f = fixture({missing: true, allowDelete: true, sourceFields: [{rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel'}]})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    await previewGraphModelRemoval(wrapper)
    f.loseNextResponse()
    await wrapper.get('[data-action="confirm-remove-model"]').trigger('click'); await flushPromises()
    expect(wrapper.find('[data-action="verify-remove-model"]').exists(), wrapper.text()).toBe(true)
    expect(instance.isDirty).toBe(true)
    const count = writes(f).length
    await wrapper.get('[data-action="verify-remove-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(count)
    expect(f.fileWrites).toHaveLength(0)
    expect(wrapper.find('[data-action="verify-remove-model"]').exists()).toBe(false)
  })

  it('does not offer discard when unchanged rows cannot prove the original deletion failed', async () => {
    const f = fixture({missing: true, allowDelete: true, omitDeleteWrite: '*', sourceFields: [{rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel'}]})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    await previewGraphModelRemoval(wrapper)
    f.loseNextResponse()
    await wrapper.get('[data-action="confirm-remove-model"]').trigger('click'); await flushPromises()
    await wrapper.get('[data-action="verify-remove-model"]').trigger('click'); await flushPromises()
    expect(wrapper.find('[data-action="discard-not-applied-remove-model"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(instance.isDirty).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect((await f.open('A')).metadataDataSet.getView('Base_DataModel')!.rows.map(row => row['rowid'])).toEqual(['M1', 'M2'])
  })

  it('keeps layout recovery reachable after confirmed deletion and does not replay the database write', async () => {
    const f = fixture({missing: true, allowDelete: true, sourceFields: [{rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel'}]})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {}, layout: {modelPositions: {M1: {x: 1, y: 2}, M2: {x: 3, y: 4}}}}))
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    await previewGraphModelRemoval(wrapper)
    expect(wrapper.text()).toContain('布局坐标将在数据库删除确认后单独清理')
    f.loseNextFileResponse()
    await wrapper.get('[data-action="confirm-remove-model"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('数据库记录已删除并回读确认')
    expect(instance.isDirty).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    await wrapper.get('[data-action="resume-remove-model-layout"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, wrapper.text()).toBe(false)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    expect(wrapper.findAll('[data-design-node]').some(node => node.text() === 'Orders')).toBe(false)
    expect((await f.open('A')).viewState?.config['layout']).toEqual({modelPositions: {M2: {x: 3, y: 4}}})
  })

  it('keeps newly discovered dependent records pending without an adopt-current bypass', async () => {
    const f = fixture({missing: true, allowDelete: true, sourceFields: [{rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel'}]})
    const originalFile = JSON.stringify({scenarioId: 'A', tables: {}, layout: {modelPositions: {M1: {x: 1, y: 2}}}})
    f.stored.set('A', originalFile)
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    await previewGraphModelRemoval(wrapper)
    const dataSet = f.sessions.at(-1)!.metadataDataSet, save = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementation(async args => {
      const result = await save(args)
      f.created.set('Base_DataModel_Field', [{rowid: 'LATE-FIELD', dataSetId: 'A', dataModelId: 'M1', Name: 'late', type: 'dataModel'}])
      return result
    })
    await wrapper.get('[data-action="confirm-remove-model"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('LATE-FIELD：新增从属记录仍存在；不在原删除清单')
    expect(wrapper.find('[data-action="resume-remove-model-layout"]').exists()).toBe(false)
    expect(instance.isDirty).toBe(true)
    expect(wrapper.find('[data-action="accept-remove-model"]').exists()).toBe(false)
    await wrapper.get('[data-action="verify-remove-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(wrapper.find('[data-action="accept-remove-model"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('新增从属记录仍存在')
    expect(dataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect(f.stored.get('A')).toBe(originalFile)
    expect((await f.open('A')).metadataDataSet.getView('Base_DataModel_Field')?.rows.some(row => row['rowid'] === 'LATE-FIELD')).toBe(true)
  })

  it('confirms deletion and an independent reopen keeps the other model', async () => {
    const raw = ' {"Type":"GetRefData","RefTableName":"Orders","RefFieldName":"rowid","FkFieldName":"rowid","Extra":false} '
    const f = fixture({missing: true, allowDelete: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel'},
      {rowid: 'F3', dataModelId: 'M2', Name: 'rowid', type: 'dataModel', ValueFun: raw},
    ]})
    f.setModelValues({Type: '数据库表', MetaName: 'Orders'}, 'A', 'M1')
    f.setModelValues({Type: '数据库表'}, 'A', 'M2')
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    await previewGraphModelRemoval(wrapper)
    await wrapper.get('[data-action="confirm-remove-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, wrapper.text()).toBe(false)
    const reopened = await page()
    expect(reopened.wrapper.findAll('[data-design-node]').some(node => node.text() === 'Orders')).toBe(false)
    await select(reopened.wrapper, 'Customers')
    expect(reopened.wrapper.getComponent(DataSpaceModelEditor).props('modelId')).toBe('M2')
    expect(f.sessions.at(-1)?.metadataDataSet.getView('Base_DataModel_Field')?.rows.find(row => row['rowid'] === 'F3')?.['ValueFun']).toBe(raw)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })
})
