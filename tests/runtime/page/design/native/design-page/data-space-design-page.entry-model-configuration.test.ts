import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {DOMWrapper, flushPromises} from '@vue/test-utils'
import {ElSelect, ElOption, ElTabs, ElRadioGroup, ElTable} from 'element-plus'
import {wrappers, installDesignPageHooks, fixture, modelEditor, page, select, writes, chooseSourceParameter, boundChoiceProps, boundSelect, openBoundSelect, chooseBound, writeBound, writeJsonBound, openViewProperties, boundNumber} from './data-space-design-page.fixtures'
import {FilterValueFunctionDialog, JsonTreeEditor, FieldJson, FieldValueFunction, FieldCheckbox, FieldRadio, FieldText, FieldNumber, RendererButton, RendererForm, RendererTable, RendererTabs, RendererSection} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {FilterExpressionEditor, RendererFilterExpression} from '@spark-appworks/spark-component'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceModelEditor from '@/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue'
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
  it('edits model configuration through the original metadata view and reopens the saved definition', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelEditor)
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataModel', 'default')!
    expect(editor.findAllComponents(RendererForm).filter(form => !form.element.closest('[aria-label="模型注册名编辑"]')).every(form => form.props('dataSource') === undefined
      && form.props('dataViewKey') === `${view.dataSet?.scenarioId}@Base_DataModel@default`)).toBe(true)
    expect(editor.findAllComponents(RendererForm).length).toBeGreaterThan(0)
    await writeBound(editor, 'description', '订单查询')
    expect(view.currentRow?.['rowid']).toBe('M1')
    expect(view.getEditingRow('M1')?.['description']).toBe('订单查询')
    expect(instance.isDirty).toBe(true)
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('模型配置已保存并回读')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
    const reopened = await f.open('A')
    expect(reopened.metadataDataSet.getView('Base_DataModel', 'default')!.rows[0]).toMatchObject({rowid: 'M1', description: '订单查询'})
  })

  it('cancels model choices without sending writes and protects unapplied inline filters', async () => {
    const f = fixture()
    const {wrapper, instance, dynamic} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelEditor)
    await chooseBound(editor, '业务模型', 1)
    await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
    await editor.get('[data-action="cancel-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(f.modelRow().cacheType).toBe('')
    await wrapper.getComponent(RendererTabs).get('#tab-views').trigger('click'); await flushPromises()
    const viewEditor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(viewEditor)
    await viewEditor.get('[data-edit-property="filterExpression"]').trigger('click'); await flushPromises()
    const filter = viewEditor.getComponent(RendererFilterExpression)
    expect(filter.props('display')).toBe('inline')
    expect(filter.find('[data-action="open"]').exists()).toBe(false)
    await filter.get('[data-action="json"]').trigger('click')
    filter.getComponent(JsonTreeEditor).vm.$emit('update:modelValue', '{invalid'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(viewEditor.get('[data-action="save-views"]').attributes('disabled')).toBeDefined()
    expect(viewEditor.get('[data-action="finish-view-property"]').attributes('disabled')).toBeDefined()
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
    await writeBound(viewEditor, 'selectionDelimiter', '|')
    expect(filter.getComponent(JsonTreeEditor).props('modelValue')).toBe('{invalid')
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('default')
    await filter.get('[data-action="cancel"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await viewEditor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('provides formal model choices to the named-view value function dialog and cancels without writes', async () => {
    const f = fixture({overviewOnly: true})
    const config = {scenarioId: 'A', schemaVersion: 2, tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {filterExpression: {field: 'rowid', operator: 'eq', value: 'x'}}}},
      CustomersAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}}},
    }, resourceRelations: [{relationId: 'native', parentTable: 'CustomersAlias', childTable: 'OrdersAlias', filterExpression: {field: 'rowid', operator: 'eq', value: 'x'}}]}
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page(); await select(wrapper, 'default')
    const editor = wrapper.getComponent(DataSpaceViewEditor), filter = editor.getComponent(RendererFilterExpression)
    expect(filter.props('functionContext')?.tables?.map(table => table.name)).toEqual(['Orders', 'Customers'])
    expect(filter.props('functionContext')?.relatedFields).toContainEqual({label: 'Customers.rowid', value: 'Customers.rowid'})
    await filter.get('[data-action="open"]').trigger('click'); await flushPromises()
    const body = new DOMWrapper(document.body)
    await body.get('[aria-label="使用服务端值函数"]').trigger('click'); await flushPromises()
    const dialog = filter.getComponent(FilterValueFunctionDialog)
    dialog.getComponent(ElTabs).vm.$emit('update:modelValue', 'GetRefData'); await flushPromises()
    const choice = dialog.findAllComponents(ElSelect)[0]!
    expect(choice.findAllComponents(ElOption).map(option => option.props('value'))).toEqual(['Orders', 'Customers'])
    choice.vm.$emit('update:modelValue', 'Customers'); await flushPromises()
    expect(dialog.findAllComponents(ElSelect)[1]!.findAllComponents(ElOption).map(option => option.props('value'))).toContain('rowid')
    await body.findAll('button').filter(button => button.text() === '取消').at(-1)!.trigger('click'); await flushPromises()
    await body.get('[data-action="cancel"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(0); expect(writes(f)).toHaveLength(0)
    expect(f.sessions[0]!.definitionStatus).toBe('unloaded')
  })

  it('edits a declared space parameter in the view filter, saves, reopens and queries with its input', async () => {
    const f = fixture({allowSourceEdit: true, formalProjection: {kind:'source',name:'rowid'}, sourceFields: [
      {rowid: 'ID', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
    ], businessRows: {Orders: [{rowid: 'C1'}, {rowid: 'C2'}]}})
    f.setModelValues({Filter: '{"Type":"cond","Field":"rowid","Operator":"equal","ValueFun":{"Type":"GetConstValue","Value":"old"}}'})
    const {wrapper, instance} = await page(); await select(wrapper, 'default')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="filterExpression"]').trigger('click'); await flushPromises()
    const filter = editor.getComponent(RendererFilterExpression)
    filter.getComponent(FilterExpressionEditor).vm.$emit('update:modelValue', {field: 'rowid', operator: 'eq', value: 'old'}); await flushPromises()
    expect(filter.props('dataViewKey')).toBe(`${f.sessions[0]!.metadataDataSet.scenarioId}@DataViewDefinition@default`)
    expect(filter.props('functionContext')?.inputParams).toEqual([{label: '客户', value: 'customer'}])
    await filter.findAll('button').find(button => button.attributes('aria-label') === '使用服务端值函数')!.trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(editor.get('[data-action="save-views"]').attributes('disabled')).toBeDefined()
    const dialog = filter.getComponent(FilterValueFunctionDialog)
    dialog.getComponent(ElTabs).vm.$emit('update:modelValue', 'GetInputParam'); await flushPromises()
    const choice = dialog.findAllComponents(ElSelect)[0]!
    expect(choice.findAllComponents(ElOption).map(item => item.props('value'))).toContain('customer')
    choice.vm.$emit('update:modelValue', 'customer'); await flushPromises()
    await new DOMWrapper(document.body).get('[data-function-confirm]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(0)
    const fieldView = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!
    const expected = {field: 'rowid', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'customer'}}
    expect(fieldView.getEditingRow(editor.props('rowKey')!)?.['filterExpression']).toEqual(expected)
    expect(instance.isDirty).toBe(true)
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(1)
    const fresh = await f.open('A')
    expect(JSON.parse(String(fresh.metadataDataSet.getView('Base_DataModel')?.rows[0]?.['Filter']))).toMatchObject({ValueFun: {Value: 'old'}})
    expect(fresh.definitionDataSet!.getView('OrdersAlias', 'default')!.filterExpression).toEqual(expected)
    const preview = await fresh.openPreview({modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'default'})
    try {
      await preview.query({context: {customer: 'C1'}})
      expect(preview.view.rows.map(row => row['rowid'])).toEqual(['C1'])
      expect(f.requests.some(request => JSON.stringify(request.data).includes('"Name":"customer","Value":"C1"'))).toBe(true)
    } finally {preview.dispose()}
  })

  it.each([
    {options: {inputParameters: '[{"Name":"customer"},{"Name":"customer"}]'}, warning: '空间参数名称不唯一'},
    {options: {hidden: true}, warning: '引用身份不可读'},
  ])('keeps constants editable when the view filter parameter catalog is invalid: $warning', async ({options, warning}) => {
    const f = fixture(options)
    const {wrapper} = await page(); await select(wrapper, 'default')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="filterExpression"]').trigger('click'); await flushPromises()
    const filter = editor.getComponent(RendererFilterExpression)
    expect(filter.props('functionContext')?.inputParams).toEqual([])
    expect(editor.text()).toContain(warning)
    const tree = {field: 'rowid', operator: 'eq', value: false}
    filter.getComponent(FilterExpressionEditor).vm.$emit('update:modelValue', tree); await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.getEditingRow(editor.props('rowKey')!)?.['filterExpression']).toEqual(tree)
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(1)
    expect((await f.open('A')).definitionDataSet!.getView('OrdersAlias', 'default')!.filterExpression).toEqual(tree)
    expect(f.modelRow().Filter).toBe(''); expect(writes(f)).toHaveLength(0)
  })

  it('binds the reference request side panel to upstream field definitions and clears it at the root', async () => {
    const f = fixture({sourceFields: [
      {rowid: 'UP', dataModelId: 'M2', Name: 'customer', type: 'dataModel', description: '上游字段'},
      {rowid: 'INPUT', dataModelId: 'M2', Name: 'customerArg', type: 'inputParams', description: '上游入参'},
    ]})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}},
      CustomersAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}}},
    }, resourceRelations: [{relationId: 'N', parentTable: 'CustomersAlias', childTable: 'OrdersAlias', filterExpression: {logic: 'and', filters: []}}]}))
    const {wrapper, instance} = await page('?scenarioId=A', true); await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelEditor), side = editor.get('.request-side')
    expect(side.text()).toContain('模型输入参数')
    const table = editor.findAllComponents(RendererTable).find(item => item.props('dataViewKey')?.endsWith('@modelInputFields'))!
    const view = resolveDataViewKey(table.props('dataViewKey'), f.sessions[0]!.metadataDataSet)!
    expect(view.rows.map(row => row['rowid']).sort()).toEqual(['INPUT', 'UP'])
    expect(table.getComponent(ElTable).props()).toMatchObject({maxHeight:520})
    expect(table.findAllComponents(FieldText).map(field => field.props('minWidth'))).toEqual([180,220])
    expect(table.props('dataSource')).toBeUndefined()
    expect(table.findAllComponents(FieldText).map(field => [field.props('field'), field.props('readonly')])).toEqual([['Name', true], ['description', true]])
    expect(instance.isDirty).toBe(false)
    await select(wrapper, 'Customers')
    expect(view.rows).toEqual([]); expect(writes(f)).toHaveLength(0)
  })

  it('saves numeric model flags and explicitly clears a prior selection', async () => {
    const f = fixture(); f.setModelValues({cacheType: '页面', IsBusiness: 1})
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelEditor)
    expect(editor.findAllComponents(RendererSection).map(section => section.props('title'))).toEqual(['模型属性', '模型输入参数'])
    expect(editor.findAllComponents(FieldRadio)).toHaveLength(0)
    expect(editor.findAllComponents(FieldCheckbox).map(field => field.props('field'))).toEqual(['IsBusinessMain', 'IsBusiness'])
    await chooseBound(editor, '业务模型', 0)
    await chooseBound(editor, '业务主模型', 1)
    await flushPromises()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(f.modelRow()).toMatchObject({cacheType: '页面', IsBusinessMain: 1, IsBusiness: 0})
    expect(wrapper.text()).toContain('模型配置已保存并回读')
  })

  it('keeps unknown model writes dirty after explicit verification without a second write', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.get('[aria-label="模型配置编辑"]')
    await editor.get('[data-model-field="description"] input').setValue('未知回执')
    f.loseNextResponse()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(editor.text()).toContain('提交尚未完全确认')
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
    expect(editor.find('[data-action="verify-model"]').exists()).toBe(true)
    await editor.get('[data-action="verify-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(writes(f)).toHaveLength(1)
  })

  it('keeps a known pending model write locked without showing the unknown-result warning', async () => {
    const f = fixture()
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.get('[aria-label="模型配置编辑"]')
    await editor.get('[data-model-field="description"] input').setValue('保存中')
    const release = f.holdModelResponse()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click')
    await vi.waitFor(() => expect(writes(f)).toHaveLength(1))
    await flushPromises()

    const pendingText = editor.text()
    const saveDisabled = wrapper.get('[data-action="save-model-workspace"]').attributes('disabled') !== undefined
    const cancelDisabled = editor.get('[data-action="cancel-model"]').attributes('disabled') !== undefined
    const verifyDisabled = editor.get('[data-action="verify-model"]').attributes('disabled') !== undefined
    const visibleInputs = editor.findAll('input')
    const visibleInputsLocked = visibleInputs.length === 0 || visibleInputs.every(input =>
      input.attributes('disabled') !== undefined || input.attributes('readonly') !== undefined)
    const writesWhilePending = writes(f).length

    release(); await flushPromises()
    expect(editor.text()).toContain('模型配置已保存并回读')
    expect(f.modelRow()).toMatchObject({description: '保存中'})
    expect(writes(f)).toHaveLength(1)
    expect(pendingText).toContain('正在保存模型配置')
    expect(pendingText).not.toContain('提交尚未完全确认')
    expect(saveDisabled).toBe(true)
    expect(cancelDisabled).toBe(true)
    expect(verifyDisabled).toBe(true)
    expect(visibleInputsLocked).toBe(true)
    expect(writesWhilePending).toBe(1)
  })

  it.each(['row identity', 'identity field permission'] as const)('keeps an invalid %s visible during a pending model write', async invalidation => {
    const f = fixture(), session = await f.open('A'), editor = await modelEditor(session)
    wrappers.push(editor)
    await flushPromises()
    await editor.get('[data-model-field="description"] input').setValue('in flight')
    const release = f.holdModelResponse()
    await editor.get('[data-action="save-model"]').trigger('click')
    await vi.waitFor(() => expect(writes(f)).toHaveLength(1))
    const view = session.metadataDataSet.getView('Base_DataModel', 'default')!
    const row = view.rows.find(item => item['rowid'] === 'M1')!
    if (invalidation === 'row identity') row['Name'] = 'ChangedWhileSaving'
    else {
      const fieldAccess = view.fieldAccess.bind(view)
      vi.spyOn(view, 'fieldAccess').mockImplementation((target, field) => field === 'Name'
        ? {...fieldAccess(target, field), read: 'invisible', write: 'denied', component: 'hidden', writeMode: 'readonly'}
        : fieldAccess(target, field))
    }
    await editor.setProps({revision: 1}); await flushPromises()

    expect(editor.text()).not.toContain('正在保存模型配置')
    expect(editor.get('[role="alert"]').text()).toMatch(/身份|不可读/)
    expect(writes(f)).toHaveLength(1)
    release(); await flushPromises()
  })

  it('keeps a session-scope failure inside the mounted model editor error boundary', async () => {
    const f = fixture(), session = await f.open('A'), editor = await modelEditor(session)
    wrappers.push(editor)
    await flushPromises()
    f.invalidate()
    await editor.setProps({revision: 1}); await flushPromises()

    expect(editor.get('[role="alert"]').text()).toContain('SCOPE_STALE')
    expect(writes(f)).toHaveLength(0)
  })

  it('does not report success or dispatch again after the model query target changes during save', async () => {
    const f = fixture()
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.get('[aria-label="模型配置编辑"]')
    await editor.get('[data-model-field="description"] input').setValue('target changed during save')
    const release = f.holdModelResponse()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click')
    await vi.waitFor(() => expect(writes(f)).toHaveLength(1))
    const view = f.sessions[0]!.metadataDataSet.getView('Base_DataModel', 'default')!
    view.queryContext = {dataSpaceId: 'OTHER'}

    release(); await flushPromises()
    expect(editor.text()).toContain('DATA_VIEW_RESULT_STALE')
    expect(view.queryContext['dataSpaceId']).toBe('OTHER')
    expect(editor.text()).not.toContain('模型配置已保存并回读')
    expect(writes(f)).toHaveLength(1)
  })


  it('renders model field permissions without exposing hidden configuration', async () => {
    const f = fixture({hidden: true}); f.setModelValues({description: 'secret'})
    f.denyModelField('IsBusiness')
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelEditor)
    expect(editor.text()).not.toContain('secret')
    expect(editor.get('[data-model-field="description"]').text()).toContain('不可读')
    expect(boundChoiceProps(editor, '业务模型').disabled).toBe(true)
    expect(writes(f)).toHaveLength(0)
  })

  it('keeps legacy tree values read-only while view request choices follow the selected view', async () => {
    const f = fixture(); f.setModelValues({parentField: 'legacy-parent', OutputType: 'SelfRefData'})
    const {wrapper, instance} = await page(); await select(wrapper, 'default')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    const selector = editor.getComponent(RendererTabs)
    expect(selector.props('dataViewKey')).toBe(`${f.sessions[0]!.metadataDataSet.scenarioId}@DataViewDefinition@default`)
    const old = editor.get('[data-legacy-request]')
    const legacyFields = () => editor.findAllComponents(FieldText).filter(field => old.element.contains(field.element))
    expect(legacyFields()).toHaveLength(0)
    await old.get('button[aria-expanded]').trigger('click'); await flushPromises()
    expect(legacyFields()).toHaveLength(8)
    expect(legacyFields().every(field => field.props('readonly') === true)).toBe(true)
    const parent = legacyFields().find(field => field.props('field') === 'parentField')!
    expect(parent.get('input').element).toHaveProperty('value', 'legacy-parent')
    const parentField = parent.element
    await old.get('button[aria-expanded]').trigger('click'); await flushPromises()
    expect(legacyFields().find(field => field.props('field') === 'parentField')!.element).toBe(parentField)
    const rows = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!
    const defaultKey = editor.props('rowKey')
    const shared = rows.rows.find(row => row['tableName'] === 'OrdersAlias' && row['viewId'] === 'shared')!
    const sharedKey = String(rows.getPkKey(shared))
    selector.vm.$emit('update:modelValue', sharedKey); await flushPromises()
    expect(editor.props('rowKey')).toBe(sharedKey)
    expect((await boundNumber(editor, 'pageSize')).element.value).toBe('12')
    const outputType = editor.get('[data-json-member="outputType"]').getComponent(ElRadioGroup)
    expect(outputType.props('disabled')).toBe(false)
    outputType.vm.$emit('update:modelValue', 'SelfRefData'); await flushPromises()
    expect(rows.getEditingRow(sharedKey)?.['queryConfig']).toEqual({outputType: 'SelfRefData'})
    selector.vm.$emit('update:modelValue', String(defaultKey)); await flushPromises()
    expect(editor.props('rowKey')).toBe(sharedKey)
    expect(instance.isDirty).toBe(true)
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    selector.vm.$emit('update:modelValue', String(defaultKey)); await flushPromises()
    expect(editor.props('rowKey')).toBe(defaultKey)
    expect(f.modelRow()).toMatchObject({parentField: 'legacy-parent', OutputType: 'SelfRefData'})
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })
  it('retains null and unknown numeric flag formats without implicit model edits', async () => {
    const f = fixture(); f.setModelValues({cacheType: 'legacy-cache', IsBusiness: '1', IsBusinessMain: null, topValue: null})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelEditor)
    expect(instance.isDirty).toBe(false)
    expect(boundSelect(editor, '业务模型').props('modelValue')).toBe('1')
    expect(editor.text()).toContain('未确认，保留')
    await writeBound(editor, 'description', 'only description')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(f.modelRow()).toMatchObject({cacheType: 'legacy-cache', IsBusiness: '1', IsBusinessMain: null, topValue: null})
    expect(writes(f)).toHaveLength(1)
    expect(JSON.stringify(writes(f)[0]?.data)).not.toMatch(/IsBusiness|topValue|cacheType/)
  })

  it('binds primary key choices to a two-parent cascade and saves through the original metadata views', async () => {
    const f = fixture({allowSourceEdit: true, editableFieldProperties: ['IsPKey', 'IsOutput'], sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'CODE', dataModelId: 'M1', Name: 'code', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 0},
      {rowid: 'CALC', dataModelId: 'M1', Name: 'computed', type: 'dataModel', FieldType: '计算字段', IsPKey: 0, IsOutput: 0},
    ]})
    f.setModelValues({Type: 'JSON', PrimaryKeyFields: 'rowid'})
    const session = await f.open('A'), editor = await modelEditor(session)
    wrappers.push(editor); await flushPromises()
    const dataSet = session.metadataDataSet, models = dataSet.getView('Base_DataModel')!
    const cascade = dataSet.viewCascades?.find(item => item.kind === 'field' && item.targetField === 'PrimaryKeyFields')
    expect(cascade).toMatchObject({kind: 'field', parents: [expect.objectContaining({field: 'dataSetId'}), expect.objectContaining({field: 'rowid'})]})
    expect((await openBoundSelect(editor, '正式主键字段')).findAllComponents(ElOption).map(option => option.props('value'))).toEqual(['', 'rowid', 'code'])
    await chooseBound(editor, '正式主键字段', 'code')
    expect(models.getEditingRow('M1')?.['PrimaryKeyFields']).toBe('code')
    expect(models.rows[0]?.['PrimaryKeyFields']).toBe('rowid')
    await editor.get('[data-action="cancel-model"]').trigger('click'); await flushPromises()
    expect(boundSelect(editor, '正式主键字段').props('modelValue')).toBe('rowid')
    expect(writes(f)).toHaveLength(0)
    await chooseBound(editor, '正式主键字段', 'code')
    await editor.get('[data-action="save-model"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('模型配置已保存并回读')
    expect(f.modelRow()).toMatchObject({PrimaryKeyFields: 'code'})
    expect(writes(f)).toHaveLength(1)
  })

  it('rejects an unavailable view request tree field without changing the legacy model or stored file', async () => {
    const f = fixture(); f.setModelValues({parentField: 'legacy-parent'})
    const {wrapper, instance} = await page(); await select(wrapper, 'default')
    const original = f.stored.get('A')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="queryConfig"]').trigger('click'); await flushPromises()
    await writeJsonBound(editor, 'queryConfig', {outputType: 'SelfRefData', tree: {keyField: 'rowid', parentField: 'missing', nodeId: 'ROOT', mode: 'child'}})
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(editor.get('[role="alert"]').text()).toContain('missing')
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toHaveLength(0); expect(f.stored.get('A')).toBe(original)
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0); expect(f.modelRow().parentField).toBe('legacy-parent')
  })
  it('keeps bound model controls locked by the editor and restores original permissions on unlock', async () => {
    const f = fixture(), session = await f.open('A')
    f.denyModelField('IsBusinessMain')
    const editor = await modelEditor(session)
    wrappers.push(editor); await flushPromises()
    await f.sessions[0]!.getModelEdit('M1').reload(false)
    await editor.setProps({disabled: true, revision: (editor.props('revision') ?? 0) + 1}); await flushPromises()
    expect(boundChoiceProps(editor, '业务模型').disabled).toBe(true)
    expect(editor.get('[data-model-field="description"] input').attributes('disabled')).toBeDefined()
    await editor.setProps({disabled: false}); await flushPromises()
    expect(boundChoiceProps(editor, '业务模型').disabled).toBe(false)
    expect(boundChoiceProps(editor, '业务主模型').disabled).toBe(true)
    expect(writes(f)).toHaveLength(0)
  })

  it('explicitly migrates a source parameter, saves only ValueFun and uses it in a new query', async () => {
    const f = fixture({sourceInput: true})
    const {wrapper, instance} = await page()
    await select(wrapper, 'customerArg')
    const original = f.sourceValue()
    const boundFunction = wrapper.getComponent(FieldValueFunction)
    expect(boundFunction.props('dataViewKey')).toBe('META@Base_DataModel_Field@default')
    expect(boundFunction.props('field')).toBe('ValueFun')
    expect(boundFunction.props('modelValue')).toBeUndefined()
    expect(wrapper.get('[data-legacy-source-input]').text()).toBe(original.trim())
    expect(writes(f)).toHaveLength(0)
    await chooseSourceParameter(wrapper)
    expect(instance.isDirty).toBe(true)
    expect(f.sourceValue()).toBe(original)
    await wrapper.get('[data-action="save-source-input"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('本次来源入参已保存')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(1)
    expect(writes(f)[0]?.data).toEqual([expect.objectContaining({TableName: 'Base_DataModel_Field', CrudModel: expect.objectContaining({
      Changed: [expect.objectContaining({rowid: 'F2', ValueFun: '{"Type":"GetInputParam","ParamName":"customer"}', lingma_sys_key: 'token-A-F2'})],
    })})])
    expect(wrapper.text()).toContain('订单编号')
    expect(f.fileWrites).toHaveLength(0)
    const reopened = await f.open('A')
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field', 'default')!.rows).toHaveLength(2)
    const business = reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!
    business.queryContext = {customer: ['C1', 'C2']}
    expect((await business.loadFromServer()).success).toBe(true)
    const query = f.requests.at(-1)?.data
    expect(isRecord(query) && Array.isArray(query['Table']) && query['Table'][0]).toMatchObject({Name: 'Orders',
      inputParams: expect.arrayContaining([{Name: 'customerArg', Value: ['C1', 'C2']}])})
  })

  it('protects an open source dialog and cancels without changing legacy text', async () => {
    const f = fixture({sourceInput: true})
    const {wrapper, instance, dynamic} = await page()
    await select(wrapper, 'customerArg')
    await wrapper.getComponent(FieldValueFunction).get('[data-function-open]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
    await select(wrapper, 'Customers')
    expect(wrapper.get('.design-detail h2').text()).toBe('customerArg')
    expect(wrapper.getComponent(FilterValueFunctionDialog).props('modelValue')).toBe(true)
    await new DOMWrapper(document.body).findAll('button').find(item => item.text() === '取消')!.trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(f.sourceValue()).toContain('SystemData')
    expect(writes(f)).toHaveLength(0)
  })

  it('keeps an unknown source write pending without replay and preserves the whole field collection', async () => {
    const f = fixture({sourceInput: true}); f.loseNextResponse()
    const {wrapper, instance} = await page()
    await select(wrapper, 'customerArg'); await chooseSourceParameter(wrapper)
    await wrapper.get('[data-action="save-source-input"]').trigger('click'); await flushPromises()
    expect(wrapper.get('[data-action="save-source-input"]').attributes('disabled')).toBeDefined()
    expect(instance.isDirty).toBe(true)
    await wrapper.get('[data-action="verify-source-input"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(instance.isDirty).toBe(false)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!.rows).toHaveLength(2)
    expect(wrapper.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
  })

  it.each([{readOnly: true}, {hidden: true}])('enforces current source field permissions in the page: %j', async options => {
    const f = fixture({...options, sourceInput: true})
    const {wrapper} = await page()
    await select(wrapper, 'customerArg')
    expect(wrapper.get('[data-action="save-source-input"]').attributes('disabled')).toBeDefined()
    if (options.hidden) expect(wrapper.text()).not.toContain('SystemData')
    else expect(wrapper.getComponent(FieldValueFunction).get('[data-function-open]').attributes('disabled')).toBeDefined()
    expect(writes(f)).toHaveLength(0)
  })

  it('blocks closing the native page while a source save is in flight', async () => {
    const f = fixture({sourceInput: true})
    const {wrapper, instance, dynamic} = await page()
    await select(wrapper, 'customerArg'); await chooseSourceParameter(wrapper)
    const release = f.holdSourceResponse()
    await wrapper.get('[data-action="save-source-input"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
    expect(writes(f)).toHaveLength(1)
    release(); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(wrapper.text()).toContain('本次来源入参已保存')
  })

  it('reports an invalid projection and allows explicit repair without hiding it as an empty filter', async () => {
    const f = fixture()
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {
      modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {
        fieldProjection: [{fieldId: 'Orders-rowid', source: 'resource', resourceFieldId: 'Orders-rowid', resourceField: 'rowid',
          viewField: 'orderId', type: 'string', label: '编号', output: true, sortOrder: 0, sortDirection: null, group: 0,
          distinct: false, primaryKey: true, value: '', valueFunction: '', expression: ''}],
      }},
    }}}))
    const {wrapper} = await page()
    await select(wrapper, 'shared')
    await openViewProperties(wrapper)
    await wrapper.get('[data-edit-property="filterExpression"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('投影不得覆盖正式模型字段身份或计算定义')
    expect(wrapper.find('[data-action="open"]').exists()).toBe(false)
    expect(f.fileWrites).toHaveLength(0)
    expect(wrapper.find('[data-action="finish-view-property"]').exists()).toBe(false)
    await openViewProperties(wrapper)
    await wrapper.get('[data-clear-property="fieldProjection"]').trigger('click')
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(1)
    const reopened = await f.open('A')
    const row = reopened.metadataDataSet.getView('DataViewDefinition', 'default')!.rows.find(item => item['viewId'] === 'shared')
    expect(row).not.toHaveProperty('fieldProjection')
    expect(reopened.definitionDataSet?.getView('OrdersAlias', 'shared')).toBeDefined()
  }, 15_000)

  it('binds optional view booleans directly, preserving unset, cancel and independently reopened values', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await select(wrapper, 'default')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    const metadata = f.sessions[0]!.metadataDataSet
    const view = metadata.getView('DataViewDefinition', 'default')!
    const row = view.rows.find(item => item['tableName'] === 'OrdersAlias' && item['viewId'] === 'default')!
    const key = view.getPkKey(row)!
    expect(view.hasEditingChanges()).toBe(false)
    expect(instance.isDirty).toBe(false)
    expect(editor.findAll('form form')).toHaveLength(0)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="treeConfig"]').trigger('click'); await flushPromises()
    expect(JSON.parse(editor.getComponent(FieldJson).getComponent(JsonTreeEditor).props('modelValue')!)).toEqual({value:{}})
    expect(view.hasEditingChanges()).toBe(false)
    await editor.get('[data-action="finish-view-property"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    for (const name of ['autoLoad', 'autoSelectFirst', 'autoCurrentFirst']) {
      await openViewProperties(editor)
      const form = editor.findAllComponents(RendererForm).find(item => item.find(`[data-property="${name}"]`).exists())!
      expect(resolveDataViewKey(form.props('dataViewKey')!, metadata)).toBe(view)
      expect(form.get(`[data-property="${name}"]`).getComponent(FieldCheckbox).props('field')).toBe(name)
      await openViewProperties(editor)
      expect(editor.get(`[data-property="${name}"]`).text()).toContain('未配置')
    }
    await openViewProperties(editor)
    expect(editor.get('[data-property="pageSize"]').text()).toContain('未配置')
    await chooseBound(editor, '自动加载', 0)
    expect(view.getEditingRow(key)?.['autoLoad']).toBe(false)
    await openViewProperties(editor)
    await editor.get('[data-clear-property="autoLoad"]').trigger('click'); await flushPromises()
    expect(view.getEditingRow(key)?.['autoLoad']).toBeUndefined()
    expect(instance.isDirty).toBe(false)
    await chooseBound(editor, '自动加载', 1)
    expect(view.getEditingRow(key)?.['autoLoad']).toBe(true)
    await openViewProperties(editor)
    await editor.get('[data-clear-property="autoLoad"]').trigger('click'); await flushPromises()
    expect(boundChoiceProps(editor, '自动加载').modelValue).toBe(false)
    await openViewProperties(editor)
    expect(editor.get('[data-property="autoLoad"]').text()).toContain('未配置')
    expect(instance.isDirty).toBe(false)
    await chooseBound(editor, '取值字段候选', 'rowid')
    await chooseBound(editor, '自动加载', 0)
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    const reopened = await f.open('A')
    const saved = reopened.metadataDataSet.getView('DataViewDefinition', 'default')!.rows.find(item => item['tableName'] === 'OrdersAlias' && item['viewId'] === 'default')!
    expect(saved).toMatchObject({autoLoad: false, valueField: 'rowid'})
    for (const field of ['autoSelectFirst', 'autoCurrentFirst', 'page', 'pageSize', 'selectionDelimiter']) expect(saved).not.toHaveProperty(field)
    const reads = f.requests.length
    await chooseBound(editor, '自动加载', 1)
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(boundChoiceProps(editor, '自动加载').modelValue).toBe(false)
    expect(view.getEditingRow(key)?.['autoLoad']).toBe(false)
    expect(f.requests).toHaveLength(reads)
    expect(f.fileWrites).toHaveLength(1)
    expect(instance.isDirty).toBe(false)
    expect(f.stored.get('A')).not.toContain('ViewControls_')
    await select(wrapper, '输入参数')
    expect(Object.keys(metadata.tables).some(name => name.startsWith('ViewControls_'))).toBe(false)
    expect(metadata.viewCascades?.some(cascade => cascade.cascadeId?.startsWith('ViewControls_'))).toBe(false)
    expect(writes(f)).toHaveLength(0)
  }, 15_000)

  it('persists typed selection and tree configuration and clears only explicit properties', async () => {
    const f = fixture({overviewOnly: true})
    const {wrapper} = await page()
    await select(wrapper, 'shared')
    await openViewProperties(wrapper)
    expect(wrapper.find('[data-property="newRowFields"]').exists()).toBe(true)
    expect(wrapper.find('[data-property="scopeFilter"]').exists()).toBe(true)
    expect(wrapper.find('[data-property="aggregates"]').exists()).toBe(false)
    await openViewProperties(wrapper)
    expect(wrapper.find('[data-property="queryConfig"]').exists()).toBe(true)
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    const metadata = f.sessions[0]!.metadataDataSet
    const definition = metadata.getView('DataViewDefinition', 'default')!
    const forms = editor.findAllComponents(RendererForm)
    for (const form of forms) {
      expect(form.props('dataSource')).toBeUndefined()
      expect(form.props('contextDataMember')).toBe('currentRow')
      const key = form.props('dataViewKey')
      expect(key).toMatch(new RegExp(`^${metadata.scenarioId}@[^@]+@default$`))
      expect(resolveDataViewKey(key!, metadata)).toBeDefined()
    }
    expect(forms.some(form => resolveDataViewKey(form.props('dataViewKey')!, metadata) === definition)).toBe(true)
    const saveButton = editor.findAllComponents(RendererButton).find(button => button.attributes('data-action') === 'save-views')
    expect(saveButton?.text()).toBe('保存视图配置')
    // Follow the user sequence; opening one dropdown can close another through the native focus chain.
    await chooseBound(editor, '显示字段', 'rowid')
    await chooseBound(editor, '自动加载', 0)
    await chooseBound(editor, '自动选中首行', 0)
    await chooseBound(editor, '提交方式', 'staged')
    await writeBound(editor, 'selectionDelimiter', '|')
    await openViewProperties(wrapper)
    await wrapper.get('[data-clear-property="pageSize"]').trigger('click')
    const tree = {idField: 'rowid', parentIdField: 'parentId', treeMode: 'flat', lazy: false, depthLimit: 4,
      textField: 'rowid', serverPaginationMode: 'root', filterMode: 'include-ancestors'}
    // Exercise the public JSON editor output; VXE rendering is outside this persistence test.
    for (const [property, value] of Object.entries({treeConfig: tree, valueField: ['rowid'], newRowFields: ['parentId']})) {
      await openViewProperties(wrapper)
      await wrapper.get(`[data-edit-property="${property}"]`).trigger('click')
      const jsonField=editor.getComponent(FieldJson)
      expect(jsonField.props('field')).toBe(property)
      expect(resolveDataViewKey(jsonField.props('dataViewKey')!,metadata)).toBe(definition)
      expect(boundSelect(editor, '取值字段候选').props('disabled')).toBe(true)
      await writeJsonBound(editor, property, value)
      await flushPromises()
      await wrapper.get('[data-action="finish-view-property"]').trigger('click')
    }
    await saveButton!.trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('视图配置已保存并回读确认')
    const reopened = await f.open('A')
    const row = reopened.metadataDataSet.getView('DataViewDefinition', 'default')!.rows.find(item => item['tableName'] === 'OrdersAlias' && item['viewId'] === 'shared')!
    expect(row).toMatchObject({autoLoad: false, autoSelectFirst: false, commitMode: 'staged', selectionDelimiter: '|',
      treeConfig: tree, valueField: ['rowid'], labelField: 'rowid', newRowFields: ['parentId']})
    expect(row).not.toHaveProperty('pageSize')
    expect(reopened.definitionDataSet?.getView('OrdersAlias', 'shared')?.autoLoad).toBe(false)
    expect(f.fileWrites).toHaveLength(1)
    for (const current of [f.sessions[0]!, reopened]) {
      for (const name of ['Base_DataModel_Field', 'Base_DataModel_Relation']) {
        expect(current.metadataDataSet.getView(name)!.requestState).toBe(current === f.sessions[0] && name === 'Base_DataModel_Relation' ? RequestState.Loaded : RequestState.Idle)
      }
    }
  })


  it('persists typed call parameters together with the JSON tree filter through the selected view', async () => {
    const f = fixture({overviewOnly: true})
    const {wrapper} = await page()
    await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor), metadata = f.sessions[0]!.metadataDataSet
    const definition = metadata.getView('DataViewDefinition', 'default')!
    await openViewProperties(wrapper)
    await wrapper.get('[data-edit-property="queryContext"]').trigger('click')
    const jsonField = editor.getComponent(FieldJson)
    expect(jsonField.props('field')).toBe('queryContext')
    expect(resolveDataViewKey(jsonField.props('dataViewKey')!, metadata)).toBe(definition)
    expect(boundSelect(editor, '取值字段候选').props('disabled')).toBe(true)
    const queryContext = {customer: 'a,b', count: 0, enabled: false}
    await writeJsonBound(editor, 'queryContext', queryContext)
    await wrapper.get('[data-action="finish-view-property"]').trigger('click')
    await openViewProperties(wrapper)
    await wrapper.get('[data-edit-property="filterExpression"]').trigger('click'); await flushPromises()
    const dialog = editor.getComponent(RendererFilterExpression)
    expect(dialog.props('display')).toBe('inline')
    await dialog.get('[data-action="json"]').trigger('click')
    const filter = {field: 'rowid', operator: 'eq', value: 'a,b'}
    editor.getComponent(RendererFilterExpression).getComponent(JsonTreeEditor).vm.$emit('update:modelValue', JSON.stringify(filter)); await flushPromises()
    await dialog.get('[data-action="apply"]').trigger('click')
    await wrapper.get('[data-action="finish-view-property"]').trigger('click')
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('视图配置已保存并回读确认')
    const reopened = await f.open('A')
    const row = reopened.metadataDataSet.getView('DataViewDefinition')!.rows.find(item => item['tableName'] === 'OrdersAlias' && item['viewId'] === 'shared')!
    expect(row).toMatchObject({filterExpression: filter, queryContext})
    expect(reopened.definitionDataSet?.getView('OrdersAlias', 'shared')?.filterExpression).toEqual(filter)
    expect(reopened.definitionDataSet?.getView('OrdersAlias', 'default')?.filterExpression).toBeUndefined()
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toHaveLength(0)
    for (const current of [f.sessions[0]!, reopened]) {
      for (const name of ['Base_DataModel_Field', 'Base_DataModel_Relation']) {
        expect(current.metadataDataSet.getView(name)!.requestState).toBe(current === f.sessions[0] && name === 'Base_DataModel_Relation' ? RequestState.Loaded : RequestState.Idle)
      }
    }
  }, 15_000)
  it('keeps an invalid saved field reference visible until explicitly repaired through its bound control', async () => {
    const f = fixture()
    await f.open('A')
    const config: unknown = JSON.parse(f.stored.get('A')!)
    if (!isRecord(config) || !isRecord(config['tables']) || !isRecord(config['tables']['OrdersAlias'])
      || !isRecord(config['tables']['OrdersAlias']['views'])) throw new Error('missing saved views')
    config['tables']['OrdersAlias']['views']['shared'] = {labelField: 'missing-field'}
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor, '结果组织与编辑配置')
    expect(boundSelect(editor, '显示字段').props('modelValue')).toBe('missing-field')
    expect(editor.get('[data-property="labelField"]').text()).toContain('引用已失效')
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(0)
    await openViewProperties(editor, '结果组织与编辑配置')
    await editor.get('[data-clear-property="labelField"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias', 'shared')).toBeDefined()
    await chooseBound(editor, '显示字段', 'rowid')
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias', 'shared')?.labelField).toBe('rowid')
    expect(writes(f)).toHaveLength(0)
  })

  it('adds a named view to the unique formal model binding and resolves it after independent reopen', async () => {
    const f = fixture(), {wrapper} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    const choices = (await openBoundSelect(editor, '已有模型绑定')).findAllComponents(ElOption).map(option => option.props('value'))
    expect(choices).toEqual(['OrdersAlias'])
    expect(editor.findAllComponents(FieldText).map(field => field.props('field'))).not.toContain('newTable')
    await writeBound(editor, 'newName', 'review')
    await editor.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites, editor.text()).toHaveLength(1); expect(writes(f)).toEqual([])
    const fresh = await f.open('A')
    try {
      const dataSet = fresh.definitionDataSet!
      expect(resolveDataViewKey('A@Orders@review', dataSet)).toBe(dataSet.getView('OrdersAlias', 'review'))
      expect(Object.values(dataSet.tables).filter(table => table.modelBinding?.modelId === 'M1')).toHaveLength(1)
      expect(dataSet.getView('OrdersAlias', 'shared')?.pageSize).toBe(12)
    } finally {fresh.dispose()}
  })

  it('rejects duplicate view names without replacing configuration or offering another binding', async () => {
    const f = fixture()
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    await writeBound(wrapper, 'newName', 'shared')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('已有同名视图')
    const choices = (await openBoundSelect(wrapper, '已有模型绑定')).findAllComponents(ElOption).map(option => option.props('value'))
    expect(choices).toEqual(['OrdersAlias'])
    expect(f.sessions[0]!.viewState?.dirty).toBe(false)
    expect(f.sessions[0]!.definitionStatus).toBe('unloaded')
    expect(f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!.rows.find(row => row['tableName'] === 'OrdersAlias' && row['viewId'] === 'shared')?.['pageSize']).toBe(12)
    expect(f.fileWrites).toHaveLength(0)
  })

  it('blocks switching and closing while a view draft exists and rejects stale-scope saves', async () => {
    const f = fixture()
    const {wrapper, instance, dynamic} = await page()
    await select(wrapper, 'default')
    expect(wrapper.get('[data-action="remove-view"]').attributes('disabled')).toBeDefined()
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('32')
    await select(wrapper, 'Customers')
    expect(wrapper.text()).toContain('先保存或明确处理当前视图草稿')
    expect(wrapper.get('.design-detail h2').text()).toBe('shared')
    expect(instance.isDirty).toBe(true)
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
    f.invalidate()
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(true)
    expect(wrapper.text()).toContain('DATA_SPACE_DESIGN_SESSION_DISPOSED')
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(0)
  })

  it('edits one model view in the metadata table and persists it through the original file owner', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('31')
    const view = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition', 'default')!
    const row = view.rows.find(item => item['tableName'] === 'OrdersAlias' && item['viewId'] === 'shared')!
    expect(view.getEditingRow(view.getPkKey(row)!)?.['pageSize']).toBe(31)
    expect(instance.isDirty).toBe(true)
    expect(f.fileWrites).toHaveLength(0)
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('视图配置已保存并回读确认')
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(1)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.getView('OrdersAlias', 'shared')?.pageSize).toBe(31)
    expect(reopened.definitionDataSet?.getView('CustomersAlias', 'shared')?.pageSize).toBe(24)
    expect(writes(f)).toHaveLength(0)
    expect(f.fileWrites[0]?.text).not.toMatch(/DataViewDefinition|"rows"|dataModelId/)
  })

  it('creates the first binding explicitly for a missing file and persists the chosen named view', async () => {
    const f = fixture({missing: true})
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    await writeBound(wrapper, 'newName', 'detail')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(0)
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.getView('Orders', 'detail')).toBeDefined()
    expect(reopened.definitionDataSet?.getView('Orders', 'default')).toBeDefined()
    expect(f.fileWrites).toHaveLength(1)
  })

  it.each(['cancel', 'save'] as const)('refreshes implicit default views after later edits are resolved by %s', async resolution => {
    const f = fixture({missing: true}), {wrapper} = await page()
    await select(wrapper, 'Orders')
    await writeBound(wrapper, 'newName', 'detail')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    const dataSet = f.sessions[0]!.metadataDataSet, views = dataSet.getView('DataViewDefinition')!
    const save = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      const row = views.rows.find(row => row['tableName'] === 'Orders' && row['viewId'] === 'detail')!
      views.updateEditingValue(views.getPkKey(row)!, 'pageSize', 39)
      return result
    })
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(views.hasEditingChanges()).toBe(true)
    expect(views.rows.some(row => row['tableName'] === 'Orders' && row['viewId'] === 'default')).toBe(false)
    expect(f.fileWrites).toHaveLength(1)
    await wrapper.get(`[data-action="${resolution === 'cancel' ? 'discard-view-edits' : 'save-views'}"]`).trigger('click')
    await vi.waitFor(() => expect(views.rows.some(row => row['tableName'] === 'Orders' && row['viewId'] === 'default')).toBe(true))
    expect(views.hasEditingChanges()).toBe(false)
    expect(f.fileWrites).toHaveLength(resolution === 'save' ? 2 : 1)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.getView('Orders', 'default')).toBeDefined()
    if (resolution === 'save') expect(reopened.definitionDataSet?.getView('Orders', 'detail')?.pageSize).toBe(39)
  })

  it('reports a confirmed save with failed directory readback and retries the read without writing again', async () => {
    const f = fixture({missing: true}), {wrapper} = await page()
    await select(wrapper, 'Orders')
    await writeBound(wrapper, 'newName', 'detail')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    const views = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!
    vi.spyOn(views, 'loadFromServer').mockRejectedValueOnce(new Error('目录查询暂不可用'))
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toHaveLength(1)
    expect(wrapper.text()).toContain('保存已确认，目录回读未完成')
    expect(wrapper.text()).not.toContain('视图配置已保存并回读确认')
    await wrapper.get('[data-action="reload-view-directory"]').trigger('click'); await flushPromises()
    expect(views.requestState).toBe(RequestState.Loaded)
    expect(views.rows.some(row => row['tableName'] === 'Orders' && row['viewId'] === 'default')).toBe(true)
    expect(f.fileWrites).toHaveLength(1)
  })

  it('keeps invalid native edits for correction and explicitly cancels them', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('0')
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('pageSize')
    expect(f.fileWrites).toHaveLength(0)
    expect(instance.isDirty).toBe(true)
    await wrapper.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect((await boundNumber(wrapper, 'pageSize')).element).toHaveProperty('value', '12')
  })

  it.each([false, true])('consumes a confirmed property receipt without querying definitions again (unknown=%s)', async unknown => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor, '其他请求配置与完整编辑')
    const pageSize = editor.findAllComponents(FieldNumber).find(field => field.props('field') === 'pageSize')!
    expect(pageSize.props('modelValue')).toBeUndefined()
    await pageSize.get('input').setValue('47'); await flushPromises()
    const metadata = f.sessions[0]!.metadataDataSet
    const refreshes = [metadata.getView('DataViewDefinition')!, metadata.getView('DataTableBindingDefinition')!,
      metadata.getView('DataTableBindingDefinition', 'fileModels')!].map(view => vi.spyOn(view, 'refresh'))
    if (unknown) f.loseNextFileResponse()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    if (unknown) {
      expect(instance.isDirty).toBe(true)
      expect(f.fileWrites).toHaveLength(1)
      await editor.get('[data-action="verify-views"]').trigger('click'); await flushPromises()
    }
    for (const refresh of refreshes) expect(refresh.mock.calls.length).toBe(0)
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(1)
    expect(writes(f)).toHaveLength(0)
    expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias', 'shared')?.pageSize).toBe(47)
    await pageSize.get('input').setValue('48'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(pageSize.get('input').element.value).toBe('47')
    expect(f.fileWrites).toHaveLength(1)
  })

  it.each([false, true])('shows remaining native view edits after a stored property receipt (unknown=%s)', async unknown => {
    const f = fixture(), {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('47')
    const definitions = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!
    const row = definitions.rows.find(item => item['tableName'] === 'OrdersAlias' && item['viewId'] === 'shared')!
    const key = definitions.getPkKey(row)!, release = f.holdFileResponse()
    if (unknown) f.loseNextFileResponse()
    try {
      await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
      expect(f.fileWrites).toHaveLength(1)
      expect((await boundNumber(wrapper, 'pageSize')).attributes('disabled')).toBeDefined()
      definitions.updateEditingValue(key, 'pageSize', 58)
      release(); await flushPromises()
      if (unknown) {
        await wrapper.get('[data-action="verify-views"]').trigger('click'); await flushPromises()
      }
      expect(f.fileWrites).toHaveLength(1)
      expect(definitions.getEditingRow(key)?.['pageSize']).toBe(58)
      expect(instance.isDirty).toBe(true)
      expect(wrapper.getComponent(DataSpaceViewEditor).text()).toContain('仍有修改待保存')
      expect(wrapper.get('[data-action="save-views"]').attributes('disabled')).toBeUndefined()
      expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias', 'shared')?.pageSize).toBe(47)
      await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
      expect(f.fileWrites).toHaveLength(2)
      expect(instance.isDirty).toBe(false)
      expect(wrapper.getComponent(DataSpaceViewEditor).text()).toContain('视图配置已保存并回读确认')
      expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias', 'shared')?.pageSize).toBe(58)
    } finally {release()}
  }, 15000)

  it('verifies an unknown view file save without replaying the write', async () => {
    const f = fixture(); f.loseNextFileResponse()
    const {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('27')
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(wrapper.get('[data-action="save-views"]').attributes('disabled')).toBeDefined()
    expect((await boundNumber(wrapper, 'pageSize')).attributes('disabled')).toBeDefined()
    expect(boundChoiceProps(wrapper, '自动加载').disabled).toBe(true)
    expect(boundSelect(wrapper, '取值字段候选').props('disabled')).toBe(true)
    const originalSave = vi.spyOn(f.sessions[0]!.metadataDataSet, 'saveChanges')
    await wrapper.get('[data-action="verify-views"]').trigger('click'); await flushPromises()
    expect(originalSave).not.toHaveBeenCalled()
    expect(f.fileWrites).toHaveLength(1)
    expect(instance.isDirty).toBe(false)
    expect(wrapper.text()).toContain('已核验并确认保存结果')
  })

  it('adds, cancels and deletes a named view without losing the editing entry', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    await writeBound(wrapper, 'newName', 'detail')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    expect(wrapper.find('[data-view-properties]').exists()).toBe(true)
    await wrapper.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    await select(wrapper, 'shared')
    await wrapper.get('[data-action="remove-view"]').trigger('click'); await flushPromises()
    expect(wrapper.find('[data-action="save-views"]').exists()).toBe(true)
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias', 'shared')).toBeUndefined()
    expect(f.fileWrites).toHaveLength(1)
  })

  it('keeps a later binding edit visible when native remote adoption reaches another definition', async () => {
    const f = fixture(), {wrapper, instance} = await page()
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('33')
    const remote = f.stored.get('A')!.replace('"pageSize":12', '"pageSize":44')
    f.stored.set('A', remote)
    await wrapper.get('[data-action="preview-remote-views"]').trigger('click'); await flushPromises()
    const metadata = f.sessions[0]!.metadataDataSet, definitions = metadata.getView('DataViewDefinition')!
    const originalRefresh = definitions.refresh.bind(definitions)
    let release!: () => void, entered!: () => void
    const gate = new Promise<void>(resolve => {release = resolve}), ready = new Promise<void>(resolve => {entered = resolve})
    const refresh = vi.spyOn(definitions, 'refresh').mockImplementationOnce(async () => {await originalRefresh(); entered(); await gate})
    try {
      await wrapper.get('[data-action="adopt-remote-views"]').trigger('click'); await ready
      const bindings = metadata.getView('DataTableBindingDefinition')!, row = bindings.rows.find(item => item['tableName'] === 'OrdersAlias')!
      const key = bindings.getPkKey(row)!, config = bindings.getEditingRow(key)?.['configuration']
      if (!isRecord(config)) throw new Error('missing actual model binding configuration')
      bindings.updateEditingValue(key, 'configuration', {...config, businessCategory: 'later-category'})
      release(); await flushPromises()
      expect(bindings.getEditingRow(key)?.['configuration']).toMatchObject({businessCategory: 'later-category'})
      expect(wrapper.getComponent(DataSpaceViewEditor).text()).toContain('DATA_VIEW_UNSAVED_CHANGES')
      expect(instance.isDirty).toBe(true); expect(f.fileWrites).toHaveLength(0)
      expect((await boundNumber(wrapper, 'pageSize')).element.value).toBe('44')
      expect(wrapper.get('[data-action="save-views"]').attributes('disabled')).toBeUndefined()
      await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
      expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(1)
      const reopened = await f.open('A')
      expect(reopened.definitionDataSet!.getTable('OrdersAlias')!.businessCategory).toBe('later-category')
      expect(reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!.pageSize).toBe(44)
      expect(writes(f)).toHaveLength(0)
    } finally {release(); refresh.mockRestore()}
  }, 15000)

  it('shows remote changes before explicit adoption and preserves database parameter drafts', async () => {
    const f = fixture()
    const {wrapper, instance} = await page()
    const metadata = f.sessions[0]!.metadataDataSet
    metadata.getView('Base_DataSet', 'default')!.updateEditingValue('A', 'inputParams', '[]')
    await select(wrapper, 'shared')
    await (await boundNumber(wrapper, 'pageSize')).setValue('33')
    const remote = f.stored.get('A')!.replace('"pageSize":12', '"pageSize":44')
    f.stored.set('A', remote)
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('SCENARIO_VIEW_CONFLICT')
    expect(f.fileWrites).toHaveLength(0)
    await wrapper.get('[data-action="preview-remote-views"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('"pageSize":44')
    await wrapper.get('[data-action="adopt-remote-views"]').trigger('click'); await flushPromises()
    expect(metadata.getView('Base_DataSet', 'default')!.getEditingRow('A')?.['inputParams']).toBe('[]')
    expect(instance.isDirty).toBe(true)
    expect(f.fileWrites).toHaveLength(0)
    await select(wrapper, 'shared')
    expect((await boundNumber(wrapper, 'pageSize')).element).toHaveProperty('value', '44')
  }, 15_000)
})
