import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {DOMWrapper, flushPromises} from '@vue/test-utils'
import {ElInputNumber, ElSelect, ElOption, ElTabs, ElRadioGroup, ElTable} from 'element-plus'
import {installDesignPageHooks, fixture, sourceButton, page, select, openModelFieldsTab, writes, writeBound, writeJsonBound, openViewProperties, boundNumber} from './data-space-design-page.fixtures'
import {FilterValueFunctionDialog, JsonTreeEditor, FieldText, RendererButton, RendererTable, RendererTree, RendererTabs, RendererSection} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {FilterExpressionEditor, RendererFilterExpression} from '@spark-appworks/spark-component'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceModelEditor from '@/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue'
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

describe('layout rebuild entry', () => {
  it.each(['legacy', 'native'] as const)('adopts a %s remote file while a target resource is unavailable and restores its graph and view editor', async format => {
    const f = fixture({overviewOnly: true, broken: true, relationRows: [{rowid: 'OLD', parentModId: 'M2', childModId: 'M1',
      parentTable: 'CustomerSource', childTable: 'OrderSource', filter: JSON.stringify({Type: 'cond', Field: 'rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'x'}})}]})
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    await select(wrapper, 'shared')
    const owner = f.workspaces[0]!.getScenarioViews('A')!, original = owner.getText()
    const remote = JSON.parse(original)
    remote.tables.OrdersAlias.views.shared.pageSize = 44
    if (format === 'native') {
      remote.schemaVersion = 2
      remote.resourceRelations = [{relationId: 'native-edge', parentTable: 'CustomersAlias', childTable: 'OrdersAlias', filterExpression: {field: 'rowid', operator: 'eq', value: 'x'}}]
    }
    const remoteText = JSON.stringify(remote)
    f.stored.set('A', remoteText)
    owner.setText(original.replace('"pageSize":12', '"pageSize":33'))
    await flushPromises()
    await wrapper.get('[data-action="preview-remote-views"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('"pageSize":44')
    await wrapper.get('[data-action="adopt-remote-views"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).not.toContain('SCENARIO_ASSEMBLY')
    expect(instance.isDirty).toBe(false); expect(session.definitionStatus).toBe('unloaded')
    expect(wrapper.getComponent(VueFlow).props('edges')).toHaveLength(1)
    await select(wrapper, 'shared')
    expect((await boundNumber(wrapper, 'pageSize')).element).toHaveProperty('value', '44')
    expect(session.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })

  it('creates an unbound model view from the lazy directory and reopens it without loading the complete target first', async () => {
    const f = fixture({overviewOnly: true})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {
      CustomersAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}, shared: {pageSize: 24}}},
    }}))
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    await select(wrapper, 'Orders')
    expect(wrapper.getComponent(DataSpaceViewEditor).findAllComponents(FieldText).map(field => field.props('field'))).not.toContain('newTable')
    await writeBound(wrapper, 'newName', 'detail')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    expect(wrapper.getComponent(DataSpaceViewEditor).text()).not.toContain('定义投影已失效')
    expect(session.definitionStatus).toBe('unloaded')
    expect(session.metadataDataSet.getView('DataViewDefinition')!.rows.some(row => row['tableName'] === 'Orders' && row['viewId'] === 'detail')).toBe(true)
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet!.getView('Orders', 'detail')).toBeDefined()
    expect(reopened.definitionDataSet!.getView('CustomersAlias', 'shared')!.pageSize).toBe(24)
  })
  it('saves only the selected view without losing the unchanged legacy graph or assembling the whole target', async () => {
    const f = fixture({overviewOnly: true, relationRows: [{rowid: 'OLD', parentModId: 'M2', childModId: 'M1',
      parentTable: 'CustomerSource', childTable: 'OrderSource', filter: JSON.stringify({Type: 'cond', Field: 'rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'x'}})}]})
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    expect(wrapper.getComponent(VueFlow).props('edges')).toHaveLength(1)
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('31')
    const releaseFields = f.holdDefinitionRead()
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    releaseFields(); await flushPromises()
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    expect(editor.text()).not.toContain('字段目录读取已过期')
    expect(editor.getComponent(RendererFilterExpression).props('columns')?.map(column => column.name)).toContain('rowid')
    expect(instance.isDirty, wrapper.text()).toBe(false)
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0)
    expect(session.definitionStatus).toBe('unloaded')
    expect(wrapper.getComponent(VueFlow).props('edges')).toHaveLength(1)
    expect(session.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!.pageSize).toBe(31)
    expect(reopened.definitionDataSet!.resourceRelations).toHaveLength(1)
  })
  it('opens a named-view filter independently of an unavailable unrelated target model', async () => {
    const f = fixture({overviewOnly: true, broken: true})
    const {wrapper, instance} = await page(), session = f.sessions[0]!, load = vi.spyOn(session, 'loadDefinition')
    await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor), filter = editor.getComponent(RendererFilterExpression)
    expect(filter.props('columns')?.map(column => column.name)).toContain('rowid')
    expect(filter.props('dataViewKey')).toBe('META@DataViewDefinition@default')
    expect(load).not.toHaveBeenCalled(); expect(session.definitionStatus).toBe('unloaded')
    await filter.get('[data-action="open"]').trigger('click'); await flushPromises()
    await new DOMWrapper(document.body).get('[data-action="cancel"]').trigger('click'); await flushPromises()
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toEqual([]); expect(f.fileWrites).toEqual([])
  })
  it('opens legacy graph relations through source conversion without assembling target business views', async () => {
    const f = fixture({overviewOnly: true, relationRows: [{rowid: 'OLD', parentModId: 'M2', childModId: 'M1',
      parentTable: 'CustomerSource', childTable: 'OrderSource', filter: JSON.stringify({Type: 'cond', Field: 'rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'x'}})}]})
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    const graph = wrapper.getComponent(RendererGraph)
    expect(graph.props('edgeDataViewKey')).toBe('META@DataResourceRelationDefinition@graph')
    expect(session.definitionStatus).toBe('unloaded')
    expect(session.metadataDataSet.getView('DataResourceRelationDefinition', 'graph')!.rows).toHaveLength(1)
    expect(session.metadataDataSet.getView('Base_DataModel_Field')?.requestState).toBe(RequestState.Idle)
    const load = vi.spyOn(session, 'loadDefinition')
    const flow = graph.getComponent(VueFlow), edge = flow.props('edges')![0]!
    flow.vm.$emit('edgeDoubleClick', {edge}); await flushPromises()
    expect(load).not.toHaveBeenCalled()
    expect(session.definitionStatus).toBe('unloaded')
    expect(f.assemblyScopes).toEqual([])
    expect(session.metadataDataSet.getView('Base_DataModel_Field')?.requestState).toBe(RequestState.Idle)
    const full = session.metadataDataSet.getView('DataResourceRelationDefinition')!.currentRow!
    expect(full['definitionKey']).toBe(session.metadataDataSet.getView('DataResourceRelationDefinition', 'graph')!.rows[0]!['definitionKey'])
    expect(full['filterExpression']).toEqual({field: 'rowid', operator: 'eq', value: 'x'})
    expect(wrapper.text()).not.toContain('定义投影已失效')
    const nameField = () => wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'relationName')!
    expect(nameField().props('modelValue')).toBeUndefined()
    await nameField().get('input').setValue('原生关系'); await flushPromises()
    await sourceButton(wrapper, 'discard-relations').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toEqual([])
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    flow.vm.$emit('edgeDoubleClick', {edge: flow.props('edges')![0]!}); await flushPromises()
    await nameField().get('input').setValue('原生关系'); await flushPromises()
    await sourceButton(wrapper, 'save-relations').trigger('click'); await flushPromises()
    expect(instance.isDirty, wrapper.text()).toBe(false)
    expect(JSON.parse(f.stored.get('A')!)).toMatchObject({schemaVersion: 2, resourceRelations: [{sourceRelationId: 'OLD', relationName: '原生关系'}]})
    const reopened = await f.open('A', {deferDefinition: true})
    await reopened.loadRelationDefinitions()
    expect(reopened.metadataDataSet.getView('DataResourceRelationDefinition')!.rows).toMatchObject([{relationName: '原生关系'}])
    await sourceButton(wrapper, 'close-definition').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toEqual([]); expect(f.fileWrites).toHaveLength(1)
  })
  it('keeps the first canvas usable when an unrelated target resource cannot assemble', async () => {
    const f = fixture({overviewOnly: true, broken: true})
    const {wrapper} = await page()
    expect(f.sessions[0]!.definitionStatus).toBe('unloaded')
    expect(wrapper.findComponent(RendererGraph).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('SCENARIO_ASSEMBLY')
    expect(sourceButton(wrapper, 'add-model-node').isVisible()).toBe(true)
    expect(f.fileWrites).toEqual([]); expect(writes(f)).toEqual([])
  })
  it('loads named-view fields on entering their workspace after a metadata save without reporting an assembly failure', async () => {
    const f = fixture({overviewOnly: true, allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1, description: ''},
    ]})
    const {wrapper} = await page(), session = f.sessions[0]!
    const fields = await session.loadModelFields('M1'), owner = session.getFieldEdit('F1', 'modelFields')
    fields.updateEditingValue('F1', 'description', '已保存'); await owner.save()
    const load = vi.spyOn(session, 'loadDefinition')
    await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    expect(editor.text()).not.toContain('DATA_SPACE_DESIGN_SESSION_STALE')
    expect(editor.text()).not.toContain('当前模型字段尚未读取')
    expect(load).not.toHaveBeenCalled()
    expect(session.definitionStatus).toBe('unloaded')
    expect(editor.findComponent(RendererFilterExpression).exists()).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it('keeps saved graph bindings while the invalidated definition waits for an explicit workspace read', async () => {
    const f = fixture({overviewOnly: true, allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1, description: ''},
      {rowid: 'PARENT', dataModelId: 'M2', Name: 'customer', type: 'dataModel', FieldType: 'string', IsOutput: 1},
    ]})
    f.stored.set('A', JSON.stringify({schemaVersion: 2, scenarioId: 'A', tables: {
      Child: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}},
      Parent: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}}},
    }, layout: {modelPositions: {M1: {x: 10, y: 20}, M2: {x: 50, y: 20}}},
    resourceRelations: [{relationId: 'native', parentTable: 'Parent', childTable: 'Child', filterExpression: {field: 'rowid', operator: 'ne', value: ''}}]}))
    const {wrapper, instance} = await page('?scenarioId=A', true), session = f.sessions[0]!
    await session.loadDefinition()
    await select(wrapper, 'Orders')
    const old = session.definitionDataSet!, load = vi.spyOn(session, 'loadDefinition')
    await openModelFieldsTab(wrapper)
    const fields = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    fields.updateEditingValue('F1', 'description', '已保存字段')
    await flushPromises()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect(old.destroyed).toBe(true); expect(() => session.definitionDataSet).toThrow('定义投影已失效')
    expect(load).not.toHaveBeenCalled()
    expect(instance.isDirty).toBe(false)
    expect(wrapper.text()).not.toContain('DATA_SPACE_DESIGN_SESSION_STALE')
    expect(wrapper.text()).not.toContain('存在端点未唯一绑定')
    expect(wrapper.text()).toContain('模型关系配置尚未读取')
    expect(wrapper.getComponent(RendererGraph).props('edgeNodeKeys')).toEqual({Child: 'M1', Parent: 'M2'})
    const panel = wrapper.getComponent(DataSpaceModelEditor)
    expect(panel.find('.request-input-fields').exists()).toBe(false)
    await panel.get('[data-action="load-input-definition"]').trigger('click'); await flushPromises()
    expect(load).not.toHaveBeenCalled()
    expect(() => session.definitionDataSet).toThrow('定义投影已失效')
    expect(panel.get('.request-input-fields').text()).toContain('customer')
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect(session.metadataDataSet.getView('Base_DataModel_Field')?.requestState).toBe(RequestState.Idle)
    expect(session.metadataDataSet.getView('Base_DataModel_Relation')?.requestState).toBe(RequestState.Idle)
  })

  it('fills native ancestor options in the open independent field dialog without loading full directories', async () => {
    const f = fixture({overviewOnly: true, allowFieldEdit: true, editableFieldProperties: ['ValueFun'], sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'TARGET', dataModelId: 'M1', Name: 'parentId', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 1, ValueFun: ''},
      {rowid: 'UPSTREAM', dataModelId: 'M2', Name: 'customer', type: 'dataModel', FieldType: 'string', IsOutput: 1},
    ]})
    f.setModelValues({Type: '数据库表'}, 'A', 'M1'); f.setModelValues({Type: '数据库表'}, 'A', 'M2')
    f.stored.set('A', JSON.stringify({schemaVersion: 2, scenarioId: 'A', tables: {
      Child: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}},
      Parent: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}}},
    }, resourceRelations: [{relationId: 'native', parentTable: 'Parent', childTable: 'Child', filterExpression: {field: 'rowid', operator: 'ne', value: ''}}]}))
    const {wrapper, instance} = await page('?scenarioId=A', true), session = f.sessions[0]!
    const upstream = session.metadataDataSet.getView('Base_DataModel_Field', 'modelInputFields')!, load = upstream.loadFromServer.bind(upstream)
    let release!: () => void
    const pending = new Promise<void>(resolve => {release = resolve})
    vi.spyOn(upstream, 'loadFromServer').mockImplementation(async (...args) => {await pending; return load(...args)})
    await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    const table = wrapper.findComponent({name: 'DataSpaceFieldEditor'})
    await table.get('tbody tr:nth-child(2) [data-function-open]').trigger('click'); await flushPromises()
    const dialog = wrapper.getComponent(FilterValueFunctionDialog), identity = dialog.vm.$
    expect(dialog.props('context')?.tables).toContainEqual({name: 'Customers', fields: []})
    dialog.getComponent(ElTabs).vm.$emit('update:modelValue', 'GetRefData'); await flushPromises()
    const choice = (label: string) => dialog.findAllComponents(ElSelect).find(item => item.props('ariaLabel') === label)!
    choice('引用表').vm.$emit('update:modelValue', 'CustomerSource'); await flushPromises()
    expect(choice('引用字段').findAllComponents(ElOption)).toHaveLength(0)
    await new DOMWrapper(document.body).get('[data-function-confirm]').trigger('click'); await flushPromises()
    expect(dialog.emitted('confirm')).toBeUndefined()
    release(); await flushPromises()
    expect(wrapper.getComponent(FilterValueFunctionDialog).vm.$).toBe(identity)
    expect(dialog.props('context')?.tables?.map(item => item.name)).toEqual(['Orders', 'Customers'])
    expect(choice('引用表').props('modelValue')).toBe('CustomerSource')
    expect(choice('引用字段').findAllComponents(ElOption).map(option => option.props('value'))).toEqual(['customer'])
    expect(upstream.loadFromServer).toHaveBeenCalledTimes(1)
    expect(session.metadataDataSet.getView('Base_DataModel_Field')?.requestState).toBe(RequestState.Idle)
    expect(session.metadataDataSet.getView('Base_DataModel_Relation')?.requestState).toBe(RequestState.Idle)
    dialog.vm.$emit('update:modelValue', false); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('consumes the standalone reference filter component from the selected view and cancels its dialog', async () => {
    const f = fixture()
    const {wrapper, instance} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    const filter = editor.get('[data-request-workspace]').getComponent(RendererFilterExpression)
    expect(filter.props('display')).toBe('dialog')
    expect(filter.props('displayMode')).toBe('inline')
    expect(filter.get('[data-action="open"]').text()).toBe('空')
    await filter.get('[data-action="open"]').trigger('click'); await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('[role="dialog"]').find(item => item.attributes('aria-label') === '过滤设置')!
    expect(dialog.exists()).toBe(true)
    await dialog.findAll('button').find(button => button.text() === '添加条件')!.trigger('click')
    expect(editor.get('[data-action="save-views"]').attributes('disabled')).toBeDefined()
    await dialog.get('[data-action="cancel"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })

  it('saves and reopens a named view scope through the standard condition editor', async () => {
    const f = fixture()
    const {wrapper} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor, '其他请求配置与完整编辑')
    await editor.get('[data-edit-property="scopeFilter"]').trigger('click'); await flushPromises()
    const scope = editor.get('[data-complex-property="scopeFilter"]').getComponent(RendererFilterExpression)
    expect(scope.props('field')).toBe('scopeFilter')
    expect(scope.props('dataViewKey')).toBe('META@DataViewDefinition@default')
    expect(scope.props('columns')?.map(column => column.name)).toContain('rowid')
    const tree = {logic: 'and', filters: [{field: 'rowid', operator: 'eq', value: 'scope-a'}]}
    scope.getComponent(FilterExpressionEditor).vm.$emit('update:modelValue', tree); await flushPromises()
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(1)
    expect(writes(f)).toHaveLength(0)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.getView('OrdersAlias', 'shared')?.scopeFilter).toEqual(tree)
    expect(reopened.definitionDataSet?.getView('OrdersAlias', 'shared')?.filterExpression).toBeUndefined()
    expect(reopened.definitionDataSet?.getView('OrdersAlias', 'default')?.scopeFilter).toBeUndefined()
  })

  it('selects a direct source parameter in the view filter and executes it after save and reopen', async () => {
    const f = fixture({sourceInput: true, businessRows: {Orders: [{rowid: 'C1'}, {rowid: 'C2'}]}})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {
      default: {}, shared: {queryConfig: {sourceInputMode: 'direct'}, queryContext: {customerArg: 'C1'}, filterExpression: {field: 'rowid', operator: 'eq', value: 'old'}},
    }}}}))
    const mapping = f.sourceValue(), {wrapper} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await editor.get('[data-action="load-query-parameters"]').trigger('click'); await flushPromises()
    const filter = editor.get('[data-request-workspace]').getComponent(RendererFilterExpression)
    expect(filter.props('functionContext')?.inputParams).toEqual([{label: 'customerArg', value: 'customerArg'}])
    await filter.get('[data-action="open"]').trigger('click'); await flushPromises()
    await new DOMWrapper(document.body).get('[aria-label="使用服务端值函数"]').trigger('click'); await flushPromises()
    const dialog = filter.getComponent(FilterValueFunctionDialog)
    dialog.getComponent(ElTabs).vm.$emit('update:modelValue', 'GetInputParam'); await flushPromises()
    const choice = dialog.getComponent(ElSelect)
    expect(choice.findAllComponents(ElOption).map(option => option.props('value'))).toEqual(['customerArg'])
    choice.vm.$emit('update:modelValue', 'customerArg'); await flushPromises()
    await new DOMWrapper(document.body).get('[data-function-confirm]').trigger('click'); await flushPromises()
    await new DOMWrapper(document.body).get('[data-action="apply"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0); expect(f.sourceValue()).toBe(mapping)
    const fresh = await f.open('A'), preview = await fresh.openPreview({tableName: 'OrdersAlias', viewId: 'shared', modelId: 'M1', modelName: 'Orders'})
    try {
      expect(preview.view.filterExpression).toEqual({field: 'rowid', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'customerArg'}})
      expect(fresh.definitionDataSet!.getView('OrdersAlias', 'default')!.filterExpression).toBeUndefined()
      await preview.query({context: {}})
      expect(preview.view.rows.map(row => row['rowid'])).toEqual(['C1'])
      expect(f.requests.filter(request => request.url === '/api/DataOperation/GetData').at(-1)?.data).toMatchObject({Table: [{
        Filter: {Field: 'rowid', ValueFun: {Type: 'GetConstValue', Value: 'C1'}}, inputParams: [{Name: 'customerArg', Value: 'C1'}],
      }]})
    } finally {preview.dispose()}
  })
  it('changes the filter parameter catalogue with the input mode without rewriting an existing filter', async () => {
    const f = fixture({sourceInput: true})
    const existing = {field: 'rowid', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'customer'}}
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {
      default: {}, shared: {filterExpression: existing},
    }}}}))
    const {wrapper} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor), filter = editor.get('[data-request-workspace]').getComponent(RendererFilterExpression)
    const mode = editor.get('[data-request-parameters] [data-json-member="sourceInputMode"]').getComponent(ElRadioGroup)
    expect(filter.props('functionContext')?.inputParams).toEqual([{label: '客户', value: 'customer'}])
    mode.vm.$emit('update:modelValue', 'direct'); await flushPromises()
    expect(filter.props('functionContext')?.inputParams).toEqual([])
    expect(editor.text()).toContain('来源参数未完整读取或范围已变化')
    const definitions = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!
    expect(definitions.getEditingRow(editor.props('rowKey')!)?.['filterExpression']).toEqual(existing)
    await editor.get('[data-action="load-query-parameters"]').trigger('click'); await flushPromises()
    expect(filter.props('functionContext')?.inputParams).toEqual([{label: 'customerArg', value: 'customerArg'}])
    expect(definitions.getEditingRow(editor.props('rowKey')!)?.['filterExpression']).toEqual(existing)
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(editor.get('[data-request-workspace]').getComponent(RendererFilterExpression).props('functionContext')?.inputParams).toEqual([{label: '客户', value: 'customer'}])
    expect(definitions.hasEditingChanges()).toBe(false)
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })
  it('keeps filter parameter catalogues independent when switching between views of one model', async () => {
    const f = fixture({sourceInput: true})
    const views = {
      default: {queryContext: {customer: 'space-value'}, filterExpression: {field: 'rowid', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'customer'}}},
      shared: {queryConfig: {sourceInputMode: 'direct'}, queryContext: {customerArg: 'source-value'}, filterExpression: {field: 'rowid', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'customerArg'}}},
    }
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views}}}))
    const {wrapper, instance} = await page(); await select(wrapper, 'shared')
    await wrapper.getComponent(DataSpaceViewEditor).get('[data-action="load-query-parameters"]').trigger('click'); await flushPromises()
    for (const [viewId, parameter] of [['default', 'customer'], ['shared', 'customerArg']]) {
      await select(wrapper, viewId!)
      const editor = wrapper.getComponent(DataSpaceViewEditor)
      const filter = editor.get('[data-request-workspace]').getComponent(RendererFilterExpression)
      expect(filter.props('functionContext')?.inputParams?.map(option => option.value)).toEqual([parameter])
      const definitions = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!
      expect(definitions.getEditingRow(editor.props('rowKey')!)).toMatchObject({dataModelId: 'M1', viewId,
        queryContext: viewId === 'default' ? views.default.queryContext : views.shared.queryContext,
        filterExpression: {value: {Type: 'GetInputParam', ParamName: parameter}}})
    }
    expect(instance.isDirty).toBe(false)
    expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias.views).toEqual(views)
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })
  it('edits inline call parameters and cancels without changing the parameter declaration', async () => {
    const f = fixture(), {wrapper, instance} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    const parameters = editor.get('[data-request-parameters]')
    expect(instance.isDirty).toBe(false)
    expect(parameters.get('[data-json-property="customer"]').element).toHaveProperty('value', '')
    await parameters.get('[data-json-property="customer"]').setValue('false'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.getEditingRow(editor.props('rowKey')!)?.['queryContext']).toEqual({customer: false})
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(parameters.get('[data-json-property="customer"]').element).toHaveProperty('value', '')
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })
  it('switches inline call parameters to a lazy source catalogue and persists only the selected view', async () => {
    const f = fixture({sourceInput: true, businessRows: {Orders: [{rowid: 'O1'}]}})
    f.stored.set('A', JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{queryContext:{customer:'keep',retained:{flag:false}}}}}}}))
    const mapping = f.sourceValue(), {wrapper} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor), parameters = editor.get('[data-request-parameters]')
    parameters.get('[data-json-member="sourceInputMode"]').getComponent(ElRadioGroup).vm.$emit('update:modelValue','direct'); await flushPromises()
    expect(parameters.find('[data-json-property="customer"]').exists()).toBe(false)
    await parameters.get('[data-action="load-query-parameters"]').trigger('click'); await flushPromises()
    await parameters.get('[data-json-property="customerArg"]').setValue('0'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0); expect(f.sourceValue()).toBe(mapping)
    const fresh = await f.open('A'), preview = await fresh.openPreview({tableName:'OrdersAlias',viewId:'shared',modelId:'M1',modelName:'Orders'})
    try {
      expect(preview.view.queryContext).toEqual({customer:'keep',retained:{flag:false},customerArg:0})
      expect(preview.view.queryConfig.sourceInputMode).toBe('direct')
      expect(fresh.definitionDataSet!.getView('OrdersAlias','default')!.queryContext).toEqual({})
      await preview.query({context:{}})
      expect(f.requests.filter(request => request.url === '/api/DataOperation/GetData').at(-1)?.data)
        .toMatchObject({Table:[{inputParams:expect.arrayContaining([{Name:'customerArg',Value:0}])}]})
    } finally {preview.dispose()}
  })
  it('keeps inline call parameters intact when a direct catalogue cannot be loaded', async () => {
    const f = fixture()
    f.stored.set('A', JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{queryContext:{customer:'preserve',extra:false}}}}}}))
    const {wrapper} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor), parameters = editor.get('[data-request-parameters]')
    parameters.get('[data-json-member="sourceInputMode"]').getComponent(ElRadioGroup).vm.$emit('update:modelValue','direct'); await flushPromises()
    await parameters.get('[data-action="load-query-parameters"]').trigger('click'); await flushPromises()
    expect(editor.find('[role="alert"]').exists()).toBe(true)
    expect(parameters.find('[data-json-property="customer"]').exists()).toBe(false)
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.getEditingRow(editor.props('rowKey')!)?.['queryContext']).toEqual({customer:'preserve',extra:false})
    await parameters.get('[data-action="toggle-inline-context-json"]').trigger('click'); await flushPromises()
    expect(parameters.findComponent(JsonTreeEditor).exists()).toBe(true)
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.hasEditingChanges()).toBe(false)
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })
  it('removes only inline call defaults while preserving the other request draft', async () => {
    const f = fixture(), {wrapper} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor), parameters = editor.get('[data-request-parameters]')
    editor.get('[data-request-workspace] [data-json-member="outputType"]').getComponent(ElRadioGroup).vm.$emit('update:modelValue','Table'); await flushPromises()
    await parameters.get('[data-json-property="customer"]').setValue('temporary'); await flushPromises()
    await parameters.get('[data-action="clear-query-parameters"]').trigger('click'); await flushPromises()
    const row = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.getEditingRow(editor.props('rowKey')!)!
    expect(row['queryContext']).toBeUndefined(); expect(row['queryConfig']).toEqual({outputType:'Table'})
    expect(parameters.get('[data-json-property="customer"]').element).toHaveProperty('value', '')
    expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
  })
  it('edits the request workspace directly in its selected view and preserves other query members after reopen', async () => {
    const f=fixture()
    f.stored.set('A',JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{queryConfig:{sourceInputMode:'mapped',fields:['rowid']}}}}}}))
    const {wrapper,instance}=await page();await select(wrapper,'shared')
    const editor=wrapper.getComponent(DataSpaceViewEditor)
    const request=editor.get('[data-request-workspace]')
    expect(request.text()).toContain('视图查询参数');expect(request.text()).toContain('自引用参数');expect(request.text()).toContain('结果读取')
    expect(instance.isDirty).toBe(false)
    request.get('[data-json-member="outputType"]').getComponent(ElRadioGroup).vm.$emit('update:modelValue','Table');await flushPromises()
    request.get('[data-json-member="allPages"]').getComponent(ElRadioGroup).vm.$emit('update:modelValue',false);await flushPromises()
    request.get('[data-json-member="maxRows"]').getComponent(ElInputNumber).vm.$emit('update:modelValue',50);await flushPromises()
    request.get('[data-json-member="cacheType"]').getComponent(ElRadioGroup).vm.$emit('update:modelValue','browser');await flushPromises()
    expect(instance.isDirty).toBe(true)
    await editor.get('[data-action="save-views"]').trigger('click');await flushPromises()
    expect(f.fileWrites).toHaveLength(1);expect(writes(f)).toHaveLength(0)
    const fresh=await f.open('A')
    expect(fresh.definitionDataSet!.getView('OrdersAlias','shared')!.queryConfig).toEqual({sourceInputMode:'mapped',fields:['rowid'],outputType:'Table',allPages:false,maxRows:50,cacheType:'browser'})
    expect(fresh.definitionDataSet!.getView('OrdersAlias','default')!.queryConfig).toEqual({})
  })
  it('protects request filter dialog drafts from save or switching and discards through the original view', async () => {
    const f=fixture(),{wrapper,instance}=await page();await select(wrapper,'shared')
    const editor=wrapper.getComponent(DataSpaceViewEditor),request=editor.get('[data-request-workspace]')
    const filter=request.getComponent(FilterExpressionEditor)
    await filter.get('[data-action="open"]').trigger('click'); await flushPromises()
    const body = new DOMWrapper(document.body)
    await body.get('[data-action="json"]').trigger('click');await flushPromises()
    filter.getComponent(JsonTreeEditor).vm.$emit('update:modelValue','{"logic":"and","conditions":[]} ');await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(editor.get('[data-action="save-views"]').attributes('disabled')).toBeDefined()
    request.get('[data-json-member="outputType"]').getComponent(ElRadioGroup).vm.$emit('update:modelValue','Join');await flushPromises()
    expect(editor.get('[data-action="save-views"]').attributes('disabled')).toBeDefined()
    expect(editor.text()).toContain('请先应用或取消过滤编辑')
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click');await flushPromises()
    expect(editor.find('[data-complex-property]').exists()).toBe(false)
    await editor.get('[data-action="discard-view-edits"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.hasEditingChanges()).toBe(false)
    expect(writes(f)).toHaveLength(0);expect(f.fileWrites).toHaveLength(0)
  })
  it.each([
    {field:'queryConfig',finish:'correct'}, {field:'queryConfig',finish:'cancel'},
    {field:'queryContext',finish:'correct'}, {field:'queryContext',finish:'cancel'},
  ])('protects rejected $field input through $finish and the original save/reopen chain',async({field,finish})=>{
    const f=fixture(),{wrapper,instance}=await page();await select(wrapper,'shared')
    const editor=wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get(`[data-edit-property="${field}"]`).trigger('click');await flushPromises()
    const input=field==='queryConfig'?editor.get<HTMLTextAreaElement>('[data-json-member="filterLookups"] textarea'):editor.get<HTMLInputElement>('[data-json-property="customer"]')
    await input.setValue(field==='queryConfig'?'[{':'1e999');await flushPromises()
    expect(editor.get('[data-action="finish-view-property"]').attributes('disabled')).toBeDefined()
    const toggle=editor.get(`[data-action="${field==='queryConfig'?'toggle-query-json':'toggle-context-json'}"]`)
    expect(toggle.attributes('disabled')).toBeDefined()
    await toggle.trigger('click');await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
    expect(editor.find(`[data-complex-property="${field}"]`).exists()).toBe(true)
    expect(input.element.value).toBe(field==='queryConfig'?'[{':'1e999')
    expect(f.fileWrites).toEqual([]);expect(writes(f)).toEqual([])
    if(finish==='correct') {
      await input.setValue(field==='queryConfig'?'[]':'false');await flushPromises()
      await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
      await editor.get('[data-action="save-views"]').trigger('click');await flushPromises()
      expect(instance.isDirty,editor.text()).toBe(false)
      const fresh=await f.open('A'),target=fresh.definitionDataSet!.getView('OrdersAlias','shared')!
      if(field==='queryConfig')expect(target.queryConfig.filterLookups).toEqual([])
      else expect(target.queryContext['customer']).toBe(false)
      expect(fresh.definitionDataSet!.getView('OrdersAlias','default')!.queryConfig).toEqual({})
      expect((await target.loadFromServer()).success).toBe(true)
      expect(f.fileWrites).toHaveLength(1)
    } else {
      const cancel=field==='queryConfig'?'[data-json-member="filterLookups"] [data-json-cancel-input]':'[data-json-cancel-property="customer"]'
      await editor.get(cancel).trigger('click');await flushPromises()
      await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
      expect(instance.isDirty).toBe(false);expect(f.fileWrites).toEqual([])
    }
    expect(writes(f)).toEqual([])
  })
  it('aggregates unfinished inline request editors and explicitly cancels unaccepted input without writes',async()=>{
    const f=fixture(),{wrapper,instance}=await page();await select(wrapper,'shared')
    const editor=wrapper.getComponent(DataSpaceViewEditor),request=editor.get('[data-request-workspace]')
    const node=request.get<HTMLInputElement>('[data-json-member="nodeId"] input')
    node.element.value='ROOT';await node.trigger('input');await flushPromises()
    expect(instance.isDirty).toBe(true)
    await request.get('[data-json-property="customer"]').setValue('1e999');await flushPromises()
    for(const action of ['preview-remote-views','remove-view']) {
      expect(editor.get(`[data-action="${action}"]`).attributes('disabled')).toBeDefined()
      await editor.get(`[data-action="${action}"]`).trigger('click');await flushPromises()
    }
    expect(request.get<HTMLInputElement>('[data-json-property="customer"]').element.value).toBe('1e999')
    expect(editor.get('[data-action="save-views"]').attributes('disabled')).toBeDefined()
    expect(request.get('[data-action="toggle-inline-context-json"]').attributes('disabled')).toBeDefined()
    await request.get('[data-json-cancel-property="customer"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(node.element.value).toBe('ROOT')
    expect(editor.get('[data-action="save-views"]').attributes('disabled')).toBeDefined()
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click');await flushPromises()
    expect(editor.find('[data-complex-property]').exists()).toBe(false)
    await editor.get('[data-action="discard-view-edits"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(editor.get<HTMLInputElement>('[data-json-member="nodeId"] input').element.value).toBe('')
    expect(editor.get<HTMLInputElement>('[data-json-property="customer"]').element.value).toBe('')
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.hasEditingChanges()).toBe(false)
    expect(writes(f)).toEqual([]);expect(f.fileWrites).toEqual([])
  })
  it.each(['correct','cancel'] as const)('guards rejected complete JSON until %s before named-view persistence',async finish=>{
    const f=fixture(),{wrapper,instance}=await page();await select(wrapper,'shared')
    const editor=wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryContext"]').trigger('click');await flushPromises()
    await editor.get('[data-action="toggle-context-json"]').trigger('click');await flushPromises()
    editor.getComponent(JsonTreeEditor).vm.$emit('update:modelValue','{}');await flushPromises()
    expect(editor.get('[data-action="finish-view-property"]').attributes('disabled')).toBeDefined()
    expect(editor.get('[data-action="toggle-context-json"]').attributes('disabled')).toBeDefined()
    expect(f.fileWrites).toHaveLength(0);expect(writes(f)).toHaveLength(0)
    if(finish==='cancel') {
      await editor.get('[data-json-cancel-editor-input]').trigger('click');await flushPromises()
      await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
      expect(instance.isDirty).toBe(false);expect(f.fileWrites).toHaveLength(0)
    } else {
      editor.getComponent(JsonTreeEditor).vm.$emit('update:modelValue','{"value":{"customer":false}}');await flushPromises()
      await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
      await editor.get('[data-action="save-views"]').trigger('click');await flushPromises()
      expect(instance.isDirty).toBe(false)
      const fresh=await f.open('A'),target=fresh.definitionDataSet!.getView('OrdersAlias','shared')!
      expect(target.queryContext['customer']).toBe(false)
      expect((await target.loadFromServer()).success).toBe(true)
      expect(f.fileWrites).toHaveLength(1);expect(writes(f)).toHaveLength(0)
    }
  })
  it('cancels native query output selection and rejects saving an empty list', async () => {
    const f=fixture(), {wrapper}=await page();await select(wrapper,'shared')
    const editor=wrapper.getComponent(DataSpaceViewEditor)
    const loadFields = vi.spyOn(f.sessions[0]!, 'loadViewFields')
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click');await flushPromises()
    expect(loadFields).not.toHaveBeenCalled()
    editor.get('[data-json-member="fields"]').getComponent(ElSelect).vm.$emit('update:modelValue',['rowid']);await flushPromises()
    await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
    await editor.get('[data-action="discard-view-edits"]').trigger('click');await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.hasEditingChanges()).toBe(false)
    await openViewProperties(editor)
    expect(editor.get('[data-property="queryConfig"]').text()).toContain('未配置')
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click');await flushPromises()
    editor.get('[data-json-member="fields"]').getComponent(ElSelect).vm.$emit('update:modelValue',[]);await flushPromises()
    await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click');await flushPromises()
    expect(editor.text()).toContain('非空且不重复的字段列表');expect(f.fileWrites).toHaveLength(0);expect(writes(f)).toHaveLength(0)
  })
  it('selects native query output fields and preserves aliases after save and fresh paged queries', async () => {
    const f = fixture({formalProjection: {kind:'source',name:'rowid'},sourceFields:[
      {rowid:'F1',dataModelId:'M1',Name:'rowid',type:'dataModel',FieldType:'string',IsPKey:1,IsOutput:1},
      {rowid:'F2',dataModelId:'M1',Name:'Source_Name',AsName:'title',description:'订单标题',type:'dataModel',FieldType:'string',IsOutput:1},
      {rowid:'F3',dataModelId:'M1',Name:'unused',type:'dataModel',FieldType:'string',IsOutput:1},
    ],businessRows:{Orders:[{rowid:'R1',title:'one',unused:'keep'}]}})
    f.setModelValues({Type:'数据库表'})
    f.stored.set('A',JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{pageSize:1}}}}}))
    const {wrapper} = await page(); await select(wrapper,'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click');await flushPromises()
    const selector = () => editor.get('[data-json-member="fields"]').getComponent(ElSelect)
    expect(selector().props('multiple')).toBe(true)
    await selector().get('.el-select__wrapper').trigger('click');await flushPromises()
    expect(selector().findAllComponents(ElOption).map(option=>option.props('value'))).toEqual(['rowid','title','unused'])
    selector().vm.$emit('update:modelValue',['title']);await flushPromises()
    await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click');await flushPromises()
    expect(f.fileWrites).toHaveLength(1);expect(writes(f)).toHaveLength(0)
    const fresh = await f.open('A'), target=fresh.definitionDataSet!.getView('OrdersAlias','shared')!
    expect(target.queryConfig.fields).toEqual(['title'])
    expect(fresh.definitionDataSet!.getView('OrdersAlias','default')!.queryConfig.fields).toBeUndefined()
    const preview=await fresh.openPreview({modelId:'M1',modelName:'Orders',tableName:'OrdersAlias',viewId:'shared'})
    try {
      expect((await preview.view.loadFromServer()).success).toBe(true)
      expect(preview.view.rows[0]).toMatchObject({rowid:'R1',title:'one'})
      expect(preview.view.rows[0]).not.toHaveProperty('unused')
      await preview.view.setSort([{field:'title',direction:'desc'}]);await preview.view.setPage(2)
      const requests=f.requests.filter(request=>isRecord(request.data)&&Array.isArray(request.data['Table'])&&isRecord(request.data['Table'][0])&&request.data['Table'][0]['Name']==='Orders')
      expect(requests.at(-1)?.data).toMatchObject({OutputFieldMode:'REQUEST',PageParam:{index:2},Table:[{Fields:expect.arrayContaining([expect.objectContaining({Name:'Source_Name',OrderType:'descending'}),expect.objectContaining({Name:'rowid'})])}]})
      expect(JSON.stringify(requests.at(-1)?.data)).not.toContain('AsName')
      expect(JSON.stringify(requests.at(-1)?.data)).not.toContain('unused')
    } finally {preview.dispose()}
  })
  it('creates a view query context from an unset native field without losing its first parameter', async () => {
    const f = fixture(), {wrapper} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryContext"]').trigger('click'); await flushPromises()
    await editor.get('[data-json-property="customer"]').setValue('FIRST'); await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.hasEditingChanges()).toBe(true)
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await openViewProperties(editor)
    expect(editor.get('[data-property="queryContext"]').text()).toContain('FIRST')
  })
  it.each(['mapped', 'direct'] as const)('edits %s query defaults by the proper parameter catalogue and preserves source mappings after reopen', async mode => {
    const f = fixture({sourceInput: true, businessRows: {Orders: [{rowid: 'O1', parentId: ''}]}})
    if (mode === 'mapped') {
      const setup = await f.open('A'), owner = setup.getSourceInput('F2')
      owner.stage('{"Type":"GetInputParam","ParamName":"customer"}'); await owner.save(); setup.dispose()
    }
    const mapping = f.sourceValue(), dbWrites = writes(f).length
    f.stored.set('A', JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{queryConfig:{sourceInputMode:mode},queryContext:{retained:{flag:false}}}}}}}))
    const {wrapper, instance} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor), name = mode === 'direct' ? 'customerArg' : 'customer'
    const loadInputs = vi.spyOn(f.sessions[0]!, 'loadSourceInputFields')
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryContext"]').trigger('click'); await flushPromises()
    expect(loadInputs).toHaveBeenCalledTimes(mode === 'direct' ? 1 : 0)
    expect(editor.find(`[data-json-property="${mode === 'direct' ? 'customer' : 'customerArg'}"]`).exists()).toBe(false)
    await editor.get(`[data-json-property="${name}"]`).setValue('false'); await flushPromises()
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(0)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryContext"]').trigger('click'); await flushPromises()
    expect(loadInputs).toHaveBeenCalledTimes(mode === 'direct' ? 1 : 0)
    expect(editor.get(`[data-json-property="${name}"]`).element).toHaveProperty('value', '')
    await editor.get(`[data-json-property="${name}"]`).setValue('false'); await flushPromises()
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(dbWrites)
    const fresh = await f.open('A'), preview = await fresh.openPreview({tableName:'OrdersAlias',viewId:'shared',modelId:'M1',modelName:'Orders'})
    try {
      expect(preview.view.queryContext).toEqual({retained:{flag:false},[name]:false})
      await preview.query({context:{}})
      expect(f.requests.filter(request => request.url === '/api/DataOperation/GetData').at(-1)?.data)
        .toMatchObject({Table:[{inputParams:expect.arrayContaining([{Name:'customerArg',Value:false},{Name:'retained',Value:{flag:false}}])}]})
    } finally {preview.dispose()}
    expect(f.sourceValue()).toBe(mapping)
  })
  it('places request settings under a selected native data view and keeps model attributes in the model workspace', async () => {
    const f = fixture(); f.setModelValues({OutputType: 'Join', cacheType: '页面', RequestComplete: 'legacy-handler'})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const tabs = wrapper.getComponent(RendererTabs)
    expect(tabs.findAll('[role="tab"]').filter(tab => tab.element.closest('.el-tabs') === tabs.get('.el-tabs').element).map(tab => tab.text()))
      .toEqual(['1 模型结构', '2 请求方案', '3 字段呈现', '4 数据处理', '5 数据视图'])
    const model = wrapper.getComponent(DataSpaceModelEditor)
    expect(model.isVisible()).toBe(true)
    expect(model.find('[data-model-field="IsBusinessMain"]').exists()).toBe(true)
    expect(model.find('[data-model-field="OutputType"]').exists()).toBe(false)
    await tabs.get('#tab-views').trigger('click'); await flushPromises()
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    expect(editor.get('[data-view-request-settings]').text()).toContain('请求设置')
    expect(editor.props('rowKey')).toBeDefined()
    await openViewProperties(editor)
    expect(editor.find('[data-view-request-settings] [data-property="queryConfig"]').exists()).toBe(true)
    await openViewProperties(editor)
    expect(editor.find('[data-view-request-settings] [data-property="filterExpression"]').exists()).toBe(true)
    expect(editor.get('[data-legacy-request]').text()).toContain('旧模型请求配置')
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('cancels view request settings without changing legacy model data or the saved file', async () => {
    const f = fixture({businessRows: {Orders: [{rowid: 'O1', parentId: null}]}})
    f.setModelValues({OutputType: 'Join', cacheType: '页面', RequestComplete: 'legacy-handler'})
    const {wrapper, instance} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    expect(editor.find('[data-view-request-settings] [data-property="queryConfig"]').exists()).toBe(true)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click'); await flushPromises()
    await writeJsonBound(editor, 'queryConfig', {outputType: 'Table', allPages: true, maxRows: 50})
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(0)
    expect(writes(f)).toHaveLength(0)
    expect(f.modelRow()).toMatchObject({OutputType:'Join',cacheType:'页面',RequestComplete:'legacy-handler'})
  })
  it('saves request settings to only the selected data view and reopens its own query without changing legacy model data', async () => {
    const f = fixture({businessRows: {Orders: [{rowid: 'O1', parentId: null}]}})
    f.setModelValues({OutputType: 'Join', cacheType: '页面', RequestComplete: 'legacy-handler'})
    const {wrapper, instance} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click'); await flushPromises()
    await writeJsonBound(editor, 'queryConfig', {outputType: 'Table', allPages: true, maxRows: 50})
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(1)
    const fresh = await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.getEditingRow('M1')).toMatchObject({OutputType: 'Join', cacheType: '页面', RequestComplete: 'legacy-handler'})
    expect(fresh.definitionDataSet!.getView('OrdersAlias', 'default')!.queryConfig).toEqual({})
    expect(fresh.definitionDataSet!.getView('CustomersAlias', 'shared')!.pageSize).toBe(24)
    const preview = await fresh.openPreview({tableName: 'OrdersAlias', viewId: 'shared', modelId: 'M1', modelName: 'Orders'})
    try {
      expect(preview.view.queryConfig).toEqual({outputType: 'Table', allPages: true, maxRows: 50})
      expect((await preview.view.loadFromServer()).success).toBe(true)
      await preview.view.setSort([{field: 'rowid', direction: 'desc'}])
      expect(f.requests.filter(request => request.url === '/api/DataOperation/GetData').at(-1)!.data).toMatchObject({Table: [{Name: 'Orders', OutputType: 'Table'}]})
    } finally {preview.dispose()}
  })

  it('edits native query settings with typed controls, preserves other members and reopens the same tree request', async () => {
    const f = fixture({businessRows: {Orders: [{rowid: 'O1', parentId: 'ROOT'}]}})
    const {wrapper, instance} = await page(); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click'); await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.hasEditingChanges()).toBe(false)
    const query = editor.get('[data-complex-property="queryConfig"]')
    query.get('[data-json-member="outputType"]').getComponent(ElSelect).vm.$emit('update:modelValue', 'SelfRefData'); await flushPromises()
    for (const [name, value] of [['keyField', 'rowid'], ['parentField', 'parentId'], ['mode', 'child']]) {
      query.get(`[data-json-member="tree"] [data-json-member="${name}"]`).getComponent(ElSelect).vm.$emit('update:modelValue', value); await flushPromises()
    }
    await query.get('[data-json-member="nodeId"] input').setValue('ROOT'); await flushPromises()
    query.get('[data-json-member="maxRows"]').getComponent(ElInputNumber).vm.$emit('update:modelValue', 50); await flushPromises()
    query.get('[data-json-member="allPages"]').getComponent(ElSelect).vm.$emit('update:modelValue', false); await flushPromises()
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0)
    const fresh = await f.open('A')
    const saved = fresh.definitionDataSet!.getView('OrdersAlias', 'shared')!
    expect(saved.queryConfig).toEqual({outputType: 'SelfRefData', tree: {keyField: 'rowid', parentField: 'parentId', nodeId: 'ROOT', mode: 'child'}, maxRows: 50, allPages: false})
    expect(saved.treeConfig).toMatchObject({idField: 'rowid', parentIdField: 'parentId'})
    expect(fresh.definitionDataSet!.getView('OrdersAlias', 'default')!.queryConfig).toEqual({})
    const preview = await fresh.openPreview({tableName: 'OrdersAlias', viewId: 'shared', modelId: 'M1', modelName: 'Orders'})
    try {expect(preview.view.queryConfig).toEqual(saved.queryConfig); expect((await preview.view.loadFromServer()).success).toBe(true)}
    finally {preview.dispose()}
  })

  it.each([
    {DbName: 'warehouse', MetaName: 'OrderSource', Type: '数据库表', label: 'warehouse.OrderSource (数据库表)'},
    {DbName: 'OrderSource', MetaName: 'OrderSource', Type: '', label: 'OrderSource'},
    {DbName: '', MetaName: 'OrderSource', Type: '接口', label: 'OrderSource (接口)'},
  ])('binds the reference source label without mixing deletion or raw definition into the model workspace: $label', async ({label, ...source}) => {
    const f = fixture(); f.setModelValues(source)
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    expect(wrapper.get('.meta-source').text()).toBe(`绑定源: ${label}`)
    expect(wrapper.find('[data-action="preview-remove-model"]').exists()).toBe(false)
    expect(wrapper.find('.design-detail details').exists()).toBe(false)
    const displays = wrapper.get('.meta-source').findAllComponents({name: 'DisplayText'})
    expect(displays.length).toBeGreaterThan(0)
    for (const display of displays) {
      expect(display.props('dataViewKey')).toBe(`${f.sessions[0]!.metadataDataSet.scenarioId}@Base_DataModel@default`)
      expect(display.props('dataMember')).toBe('currentRow')
    }
    expect(writes(f)).toHaveLength(0)
  })

  it('keeps unreadable source fields out of the reference source label', async () => {
    const f = fixture({hiddenModelProperties: ['DbName']})
    f.setModelValues({DbName: 'private-db', MetaName: 'OrderSource', Type: '数据库表'})
    const {wrapper} = await page(); await select(wrapper, 'Orders')
    expect(wrapper.find('.meta-source').exists()).toBe(true)
    expect(wrapper.get('.meta-source').text()).toContain('OrderSource')
    expect(wrapper.get('.meta-source').text()).not.toContain('private-db')
    expect(writes(f)).toHaveLength(0)
  })

  it('shows the overview and canvas without waiting for target assembly', async () => {
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const f = fixture({deferDefinition: true, assemblyGate: gate})
    const {wrapper} = await page()
    try {
      expect(wrapper.get('[aria-label="空间工作台概览"]').text()).toContain('空间 A')
      expect(wrapper.text()).not.toContain('正在装配画布定义')
      expect(wrapper.findComponent(RendererGraph).exists()).toBe(true)
      expect(f.sessions[0]!.definitionStatus).toBe('unloaded')
      expect(f.sessions).toHaveLength(1)
      expect(f.fileWrites).toEqual([])
    } finally {release(); await flushPromises()}
    expect(wrapper.findComponent(RendererGraph).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('正在装配画布定义')
    expect(f.fileWrites).toEqual([])
  })

  it('opens the selected model through its bound field view without loading whole-space directories', async () => {
    const f = fixture({overviewOnly: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'title', type: 'dataModel', FieldType: 'string', IsOutput: 1},
      {rowid: 'F2', dataModelId: 'M2', Name: 'note', type: 'dataModel', FieldType: 'string', IsOutput: 1},
    ]})
    const {wrapper} = await page('?scenarioId=A', true)
    const session = f.sessions[0]!
    const fields = session.metadataDataSet.getView('Base_DataModel_Field')!
    const relations = session.metadataDataSet.getView('Base_DataModel_Relation')!
    expect(fields.rows).toEqual([])
    expect(relations.rows).toEqual([])
    const navigation = resolveDataViewKey(wrapper.getComponent(RendererTree).props('dataViewKey'), session.metadataDataSet)!
    expect(navigation.rows.some(row => row['label'] === '字段（未加载）')).toBe(true)
    await wrapper.get('[data-design-node="models"]').trigger('click')
    await flushPromises()
    expect(fields.requestState).toBe(RequestState.Idle)
    expect(relations.requestState).toBe(RequestState.Loaded)
    await select(wrapper, 'Orders')
    const workspace = await session.loadModelFields('M1')
    expect(workspace.rows.map(row => row['rowid'])).toEqual(['F1'])
    expect(workspace.queryContext).toMatchObject({dataSpaceId: 'A', modelId: 'M1'})
    await openModelFieldsTab(wrapper)
    const table = wrapper.findComponent({name: 'DataSpaceFieldEditor'}).getComponent(RendererTable)
    expect(table.props('dataViewKey')).toBe(`${session.metadataDataSet.scenarioId}@Base_DataModel_Field@modelFields`)
    expect(resolveDataViewKey(table.props('dataViewKey'), session.metadataDataSet)).toBe(workspace)
    expect(table.getComponent(ElTable).props()).toMatchObject({maxHeight:520})
    expect(session.getModelEdit('M1').read().columns).toEqual([{name: 'title', type: 'string'}])
    expect(session.getModelEdit('M1').read().warning).toBe('')
    expect(fields.requestState).toBe(RequestState.Idle)
    expect(relations.requestState).toBe(RequestState.Loaded)
    expect(f.fileWrites).toEqual([])
  })

  it('keeps the overview usable after a deferred field failure and retries the selected workspace', async () => {
    const f = fixture({overviewOnly: true, sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'title', type: 'dataModel', FieldType: 'string', IsOutput: 1},
    ]})
    const {wrapper} = await page()
    f.failNextFieldRead()
    await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    expect(wrapper.findComponent({name: 'DataSpaceModelFields'}).text()).toContain('field read unavailable')
    expect(wrapper.findComponent({name: 'DataSpaceFieldEditor'}).exists()).toBe(false)
    expect(wrapper.findComponent({name: 'DataSpaceFieldCreate'}).exists()).toBe(false)
    expect(wrapper.text()).toContain('空间 A')
    expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    const retry = wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '重新读取模型字段')!
    await retry.get('button').trigger('click'); await flushPromises()
    expect(wrapper.text()).not.toContain('field read unavailable')
    expect(wrapper.findComponent({name: 'DataSpaceFieldCreate'}).exists()).toBe(true)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!.rows.map(row => row['rowid'])).toEqual(['F1'])
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    expect(f.fileWrites).toEqual([])
  })

  it('rebuilds from lazy graph endpoints despite an unavailable target resource', async () => {
    const f = fixture({overviewOnly: true, deferDefinition: true, broken: true})
    const {wrapper} = await page()
    const session = f.sessions.at(-1)!, fields = session.metadataDataSet.getView('Base_DataModel_Field')!
    const readFields = vi.spyOn(fields, 'loadFromServer'), save = vi.spyOn(session.metadataDataSet, 'saveChanges')
    await sourceButton(wrapper, 'prepare-layout-rebuild').trigger('click'); await flushPromises()
    expect(wrapper.find('[data-layout-rebuild]').exists()).toBe(true)
    expect(wrapper.text()).toContain('模型 2 个，关系 0 条')
    expect(readFields).not.toHaveBeenCalled()
    await sourceButton(wrapper, 'confirm-layout-rebuild').trigger('click'); await flushPromises()
    expect(save).toHaveBeenCalledWith({views: [{tableName: 'DataSpaceLayoutDefinition', viewId: 'default'}]})
    expect(f.fileWrites).toHaveLength(1)
    expect(f.assemblyScopes).toEqual([])
    expect(readFields).not.toHaveBeenCalled()
    expect(fields.requestState).toBe(RequestState.Idle)
    expect(wrapper.find('[data-layout-rebuild]').exists()).toBe(false)
    const reopened = await f.open('A', {deferDefinition: true})
    expect(reopened.viewState!.config['layout']).toEqual({modelPositions: {M1: {x: 250, y: 150}, M2: {x: 250, y: 356}}})
  })

  it('renders saved reference coordinates through the standard graph without writes or a missing-layout prompt', async () => {
    const f = fixture({readLegacyLayout: async () => JSON.stringify({graphVersion: 1,
      nodes: [{id: 'M1', x: 170, y: 110}, {id: 'M2', x: 998, y: 406}], edges: []})})
    const {wrapper} = await page()
    expect(wrapper.findComponent(RendererGraph).props('nodePositions')).toEqual({M1: {x: 170, y: 110}, M2: {x: 998, y: 406}})
    expect(wrapper.text()).not.toContain('尚未保存布局')
    expect(f.fileWrites).toHaveLength(0)
    expect(f.sessions[0]?.viewState?.dirty).toBe(false)
  })

  it('keeps all formal models in the canvas and layout preview, cancels without writes, and confirms through the original file owner', async () => {
    const f = fixture({allowDataProcess: true})
    f.setModelValues({addApi: 'Customers'})
    const {wrapper} = await page()
    const before = structuredClone(f.sessions.at(-1)!.viewState!.config)
    expect(wrapper.findAllComponents(RendererSection).find(section => section.props('title') === '布局重建')?.props('gridColumns')).toBe(1)
    expect(wrapper.getComponent(VueFlow).props('nodes')!.map(node => node.data.title)).toEqual(['Orders', 'Customers'])
    await sourceButton(wrapper, 'prepare-layout-rebuild').trigger('click'); await flushPromises()
    const preview = wrapper.findAllComponents(RendererGraph).find(graph => graph.attributes('data-layout-rebuild') !== undefined)!
    expect(preview.props('disabled')).toBe(true)
    expect(preview.props('hiddenNodeKeys')).toBeUndefined()
    expect(preview.getComponent(VueFlow).props('nodes')).toHaveLength(2)
    expect(f.fileWrites).toHaveLength(0)
    await sourceButton(wrapper, 'cancel-layout-rebuild').trigger('click'); await flushPromises()
    expect(wrapper.find('[data-layout-rebuild]').exists()).toBe(false)
    expect(f.fileWrites).toHaveLength(0)
    await sourceButton(wrapper, 'prepare-layout-rebuild').trigger('click'); await flushPromises()
    await sourceButton(wrapper, 'confirm-layout-rebuild').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(1)
    expect(wrapper.find('[data-layout-rebuild]').exists()).toBe(false)
    const reopened = await f.open('A'), config = reopened.viewState!.config
    expect(config['tables']).toEqual(before['tables'])
    expect(reopened.definitionDataSet?.layout?.modelPositions).toEqual({M1: {x: 250, y: 150}, M2: {x: 250, y: 356}})
    expect(sourceButton(wrapper, 'save-layout').attributes('disabled')).toBeDefined()
  })
})
