import {describe, expect, it, vi} from 'vitest'
import {flushPromises, type VueWrapper} from '@vue/test-utils'
import {ElRadioGroup, ElSelect} from 'element-plus'
import {installDesignPageHooks, fixture, page, select, writes, boundNumber} from './data-space-design-page.fixtures'
import {FieldJson, FieldText, FieldTextarea, RendererForm, RendererTabs} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceModelSource from '@/views/features/data-platform/data-set-management/design/model/source/DataSpaceModelSource.vue'
import DataSpaceTableConfiguration from '@/views/features/data-platform/data-set-management/design/ui/node-panel/configuration/DataSpaceTableConfiguration.vue'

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

describe('native DataTable data processing', () => {
  it('keeps legacy local aggregates read-only through cancellation and an unrelated view save', async () => {
    const f = fixture({overviewOnly: true})
    const original = {oldCount: {type: 'count', field: 'rowid'}}
    f.stored.set('A', JSON.stringify({scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {aggregates: original}}},
    }}))
    const {wrapper} = await page('?scenarioId=A', true); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    expect(editor.find('[data-edit-property="aggregates"]').exists()).toBe(false)
    expect(editor.get('[data-legacy-aggregates]').text()).toContain('旧本地汇总')
    expect(editor.get('[data-legacy-aggregates]').text()).toContain('已停止旧配置的本地汇总')
    expect(editor.find('[data-action="initialize-query-output"]').exists()).toBe(true)
    const definitions = f.sessions[0]!.metadataDataSet.getView('DataViewDefinition', 'default')!
    const row = definitions.rows.find(row => row['viewId'] === 'shared')!, key = definitions.getPkKey(row)!
    await editor.get('[data-clear-property="aggregates"]').trigger('click'); await flushPromises()
    expect(definitions.getEditingRow(key)?.['aggregates']).toBeUndefined()
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(definitions.getEditingRow(key)?.['aggregates']).toEqual(original)
    expect(f.fileWrites).toEqual([])
    await (await boundNumber(wrapper, 'pageSize')).setValue('19'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites, editor.text()).toHaveLength(1)
    const retained = await f.open('A')
    const retainedView = retained.definitionDataSet!.getView('OrdersAlias', 'shared')!
    expect(retainedView.pageSize).toBe(19)
    expect(retainedView.aggregates).toEqual(original)
    expect(retainedView.aggregateError?.message).toContain('DATA_VIEW_REMOTE_AGGREGATE')
    expect(() => retainedView.aggregateResult).toThrow('DATA_VIEW_REMOTE_AGGREGATE')
    expect(writes(f)).toEqual([])
  }, 15_000)
  it('saves explicit legacy aggregate removal and reopens without changing other view settings', async () => {
    const f = fixture({overviewOnly: true})
    const original = {oldCount: {type: 'count', field: 'rowid'}}
    f.stored.set('A', JSON.stringify({scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {pageSize: 19, aggregates: original}}},
    }}))
    const {wrapper} = await page('?scenarioId=A', true); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    expect(editor.get('[data-legacy-aggregates]').text()).toContain('旧本地汇总')
    await editor.get('[data-clear-property="aggregates"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites, wrapper.text()).toHaveLength(1)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!.aggregates).toEqual({})
    expect(reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!.aggregateError).toBeNull()
    expect(reopened.definitionDataSet!.getView('OrdersAlias', 'shared')!.pageSize).toBe(19)
    expect(writes(f)).toEqual([])
  })
  it('edits completion through the bound definition view, cancels and saves for independent runtime assembly', async () => {
    const f = fixture({overviewOnly: true}), {wrapper, instance} = await page('?scenarioId=A', true)
    await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    const input = () => editor.get('[data-completion-config]').getComponent(FieldText).get('input')
    await input().setValue('ordersLoaded'); await input().trigger('change'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(0)
    expect(input().element.value).toBe('')
    await input().setValue('ordersLoaded'); await input().trigger('change'); await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, editor.text()).toBe(false)
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toEqual([])
    const fresh = await f.open('A')
    try {
      expect(fresh.definitionDataSet!.getView('OrdersAlias', 'shared')!.onRequestComplete).toBe('ordersLoaded')
      expect(fresh.definitionDataSet!.getView('OrdersAlias', 'default')!.onRequestComplete).toBe('')
    } finally {fresh.dispose()}
  })
  it.each(['legacy', 'native'])('edits %s computed fields in the model workspace and uses its top save without writing DB fields', async format => {
    const f = fixture({overviewOnly: true})
    if (format === 'native') {
      f.stored.set('A', JSON.stringify({scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: {
        OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {pageSize: 12}}},
        CustomersAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}, shared: {pageSize: 24}}},
        Unavailable: {modelBinding: {modelId: 'UNAVAILABLE', modelName: 'Unavailable'}, views: {default: {}}},
      }}))
    }
    const {wrapper, instance} = await page('?scenarioId=A', true)
    await select(wrapper, 'Orders')
    expect(wrapper.findComponent(DataSpaceTableConfiguration).exists()).toBe(false)
    await wrapper.get('[data-local-computed] .renderer-section-toggle').trigger('click'); await flushPromises()
    const editor = wrapper.getComponent(DataSpaceTableConfiguration)
    expect(editor.props('section')).toBe('columns')
    await editor.get('[data-action="initialize-table-columns"]').trigger('click'); await flushPromises()
    const json = editor.getComponent(FieldJson)
    await json.get('[data-json-add]').trigger('click'); await flushPromises()
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
    const text = json.findAllComponents(FieldText)
    for (const [index, value] of ['displayName', '显示名', 'string'].entries()) {
      await text[index]!.get('input').setValue(value); await text[index]!.get('input').trigger('change')
    }
    const expression = json.getComponent(FieldTextarea).get('textarea')
    await expression.setValue("name + '!'"); await expression.trigger('change')
    await json.get('[data-json-save-row]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await select(wrapper, 'Customers'); expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('字段配置已保存并回读确认')
    expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toEqual([])
    expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias.columns).toEqual([
      {name: 'displayName', label: '显示名', type: 'string', computeExpression: "name + '!'"},
    ])
    if (format === 'native') {
      expect(f.assemblyScopes).toEqual([['OrdersAlias']])
      expect(JSON.parse(f.stored.get('A')!).tables.Unavailable.modelBinding.modelId).toBe('UNAVAILABLE')
      const reopened = await f.open('A', {deferDefinition: true})
      expect(reopened.metadataDataSet.getView('DataTableBindingDefinition')!.rows
        .find(row => row['tableName'] === 'OrdersAlias')?.['configuration']).toMatchObject({columns: [
        {name: 'displayName', computeExpression: "name + '!'"},
      ]})
    }
  })

  async function openProcess() {
    const mounted = await page('?scenarioId=A', true)
    await select(mounted.wrapper, 'Orders')
    await mounted.wrapper.getComponent(RendererTabs).get('#tab-dataProcess').trigger('click'); await flushPromises()
    return {...mounted, editor: mounted.wrapper.getComponent(DataSpaceTableConfiguration)}
  }
  async function member(editor: Pick<VueWrapper, 'get'>, name: string, value: string) {
    const input = editor.get(`[data-json-member="${name}"] input, [data-json-member="${name}"] textarea`)
    await input.setValue(value); await input.trigger('change'); await flushPromises()
  }
  function processView(editor: Pick<VueWrapper, 'findAllComponents'>, session: ReturnType<typeof fixture>['sessions'][number]) {
    const form = editor.findAllComponents(RendererForm).find(form => form.findComponent(FieldJson).exists())!
    return resolveDataViewKey(form.props('dataViewKey')!, session.metadataDataSet)!
  }
  it('edits native API and strategies through standard bindings and reopens the actual configured query', async () => {
    const f = fixture({overviewOnly: true, queryEndpoint: '/api/Orders/query'})
    f.setModelValues({addApi: 'LegacyWriteOrders'})
    const {wrapper, editor, instance} = await openProcess()
    const original = JSON.parse(f.stored.get('A')!)
    expect(editor.findComponent(DataSpaceModelSource).exists()).toBe(false)
    await editor.get('.renderer-section-toggle').trigger('click'); await flushPromises()
    expect(editor.findAllComponents(FieldText).find(field => field.props('field') === 'addApi')!.get('input').element.value).toBe('LegacyWriteOrders')
    const assembliesBefore = f.assemblyScopes.length
    await member(editor, 'url', '/api/Orders/query')
    await member(editor, 'params', '{"purpose":"designer"}')
    await member(editor, 'headers', '{"x-query-purpose":"designer"}')
    await member(editor, 'timeout', '4500')
    const receipt = editor.get('[data-json-member="requireOriginalReceipt"]').getComponent(ElSelect)
    receipt.vm.$emit('update:modelValue', true)
    await flushPromises()
    expect(instance.isDirty).toBe(true)
    const view = processView(editor, f.sessions[0]!)
    expect(view.tableName).toBe('DataTableBindingDefinition')
    expect(view.rows.map(row => row['tableName'])).toEqual(['OrdersAlias'])
    expect(view.currentRow?.['tableName']).toBe('OrdersAlias')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, editor.text()).toBe(false)
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toEqual([])
    expect(f.assemblyScopes).toHaveLength(assembliesBefore)
    const stored = JSON.parse(f.stored.get('A')!)
    expect(stored.tables.OrdersAlias.views).toEqual(original.tables.OrdersAlias.views)
    expect(stored.tables.CustomersAlias).toEqual(original.tables.CustomersAlias)
    const reopened = await f.open('A'), table = reopened.definitionDataSet!.getTable('OrdersAlias')!
    expect(table.api?.list).toMatchObject({url: '/api/Orders/query', params: {purpose: 'designer'}, headers: {'x-query-purpose': 'designer'}})
    expect(table.crudConfig).toEqual({timeout: 4500, requireOriginalReceipt: true})
    expect(reopened.metadataDataSet.getView('Base_DataModel')!.getEditingRow('M1')?.['addApi']).toBe('LegacyWriteOrders')
    for (const id of ['default', 'shared']) {
      expect((await table.getView(id)!.loadFromServer()).success).toBe(true)
      const request = f.requests.at(-1)!
      expect(request).toMatchObject({url: '/api/Orders/query', timeout: 4500, headers: {'x-query-purpose': 'designer'}})
      expect(Object.entries(request.headers ?? {}).find(([key]) => key.toLowerCase() === 'x-formkey')?.[1]).toBe('A')
      expect(request.params).toMatchObject({purpose: 'designer'})
    }
  })
  it('protects API drafts across model and URL changes and cancels only its native view', async () => {
    const f = fixture({overviewOnly: true}), {wrapper, editor, instance} = await openProcess()
    await member(editor, 'url', '/api/Orders/cancelled')
    expect(instance.isDirty).toBe(true)
    await select(wrapper, 'Customers'); expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    await wrapper.vm.$router.push('?scenarioId=B'); await flushPromises()
    expect(f.sessions).toHaveLength(1)
    await editor.get('[data-action="discard-table-api"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toEqual([]); expect(f.fileWrites).toEqual([])
    expect(processView(editor, f.sessions[0]!).getEditingRow(processView(editor, f.sessions[0]!).getPkKey(processView(editor, f.sessions[0]!).currentRow!)!)?.['configuration']).not.toHaveProperty('api')
  })
  it.each(['correct', 'cancel'] as const)('protects unfinished process JSON until explicit %s and saves only accepted configuration', async finish => {
    const f = fixture({overviewOnly: true}), {wrapper, editor, instance} = await openProcess()
    const input = editor.get<HTMLTextAreaElement>('[data-json-member="params"] textarea')
    input.element.value = '{"probe":'; await input.trigger('input'); await flushPromises()
    await input.trigger('change'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(editor.getComponent(ElRadioGroup).props('disabled')).toBe(true)
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
    await select(wrapper, 'Customers'); expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    await wrapper.vm.$router.push('?scenarioId=B'); await flushPromises(); expect(f.sessions).toHaveLength(1)
    await wrapper.getComponent(RendererTabs).get('#tab-source').trigger('click'); await flushPromises()
    expect(wrapper.findComponent(DataSpaceTableConfiguration).exists()).toBe(true)
    expect(wrapper.getComponent(RendererTabs).get('#tab-dataProcess').attributes('aria-selected')).toBe('true')
    expect(input.element.value).toBe('{"probe":')
    expect(f.fileWrites).toEqual([]); expect(writes(f)).toEqual([])
    if (finish === 'correct') {
      await input.setValue('{"probe":false}'); await flushPromises()
      expect(processView(editor, f.sessions[0]!).getEditingRow(processView(editor, f.sessions[0]!).getPkKey(processView(editor, f.sessions[0]!).currentRow!)!)?.['configuration']).toMatchObject({api:{list:{params:{probe:false}}}})
      await member(editor, 'url', '/api/Orders/query')
      expect(editor.getComponent(ElRadioGroup).props('disabled')).toBe(false)
      expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled'), editor.text()).toBeUndefined()
      await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
      const reopened = await f.open('A')
      expect(reopened.definitionDataSet!.getTable('OrdersAlias')!.api?.list?.params).toEqual({probe:false})
      expect(f.fileWrites).toHaveLength(1)
    } else {
      await editor.get('[data-json-member="params"] [data-json-cancel-input]').trigger('click'); await flushPromises()
      expect(editor.getComponent(ElRadioGroup).props('disabled')).toBe(false)
      expect(input.element.value).toBe('')
      expect(f.fileWrites).toEqual([])
    }
    expect(instance.isDirty, editor.text()).toBe(false)
    expect(writes(f)).toEqual([])
  })
  it('rejects invalid API configuration before writing and preserves the draft for correction', async () => {
    const f = fixture({overviewOnly: true}), {wrapper, editor, instance} = await openProcess()
    await member(editor, 'url', 'https://wrong.example/query')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('api.list 请求端点必须是')
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toEqual([])
    await member(editor, 'url', '/api/Orders/query')
    await editor.get('[data-action="discard-table-api"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
  })
  it.each([false, true])('creates a missing native binding with a default view and preserves CRUD mappings with unavailable unrelated=%s', async unrelated => {
    const f = fixture({overviewOnly: true})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: unrelated ? {
      Unavailable: {modelBinding: {modelId: 'UNAVAILABLE', modelName: 'Unavailable'}, views: {default: {}}},
    } : {}}))
    const {wrapper, editor, instance} = await openProcess()
    await editor.get('[data-action="create-table-api-binding"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toEqual([])
    await editor.get('[data-action="discard-table-api"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    await editor.get('[data-action="create-table-api-binding"]').trigger('click'); await flushPromises()
    for (const operation of ['create', 'update', 'delete']) {
      editor.getComponent(ElRadioGroup).vm.$emit('update:modelValue', operation); await flushPromises()
      await member(editor, 'url', '/api/Orders/write')
    }
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, editor.text()).toBe(false)
    expect(f.assemblyScopes).toEqual([['Orders']])
    const reopened = await f.open('A', {deferDefinition: true})
    const preview = await reopened.openPreview({tableName: 'Orders', viewId: 'default', modelId: 'M1', modelName: 'Orders'})
    try {
      const table = preview.view.dataTable!
      expect(table.modelBinding).toEqual({modelId: 'M1', modelName: 'Orders'})
      expect(table.getView('default')).toBeDefined()
      expect(table.api).toEqual(Object.fromEntries(['create', 'update', 'delete'].map(operation => [operation, {url: '/api/Orders/write'}])))
    } finally {preview.dispose()}
    if (unrelated) expect(JSON.parse(f.stored.get('A')!).tables.Unavailable.modelBinding.modelId).toBe('UNAVAILABLE')
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toEqual([])
  })
  it.each([false, true])('retains a shared view directory refresh after a model configuration save (failed read=%s)', async failedRead => {
    const f = fixture({overviewOnly: true})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: {
      CustomersAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'}, views: {default: {}, shared: {pageSize: 24}}},
    }}))
    const {wrapper, editor} = await openProcess()
    await editor.get('[data-action="create-table-api-binding"]').trigger('click'); await flushPromises()
    await member(editor, 'url', '/api/Orders/query')
    const dataSet = f.sessions[0]!.metadataDataSet, views = dataSet.getView('DataViewDefinition')!
    const save = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      const customer = views.rows.find(row => row['tableName'] === 'CustomersAlias' && row['viewId'] === 'shared')!
      views.updateEditingValue(views.getPkKey(customer)!, 'pageSize', 39)
      return result
    })
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(views.hasEditingChanges()).toBe(true)
    expect(views.refreshPending).toBe(true)
    expect(views.rows.some(row => row['tableName'] === 'Orders')).toBe(false)
    expect(editor.text()).toContain('目录将在当前修改或操作结束后更新')
    if (failedRead) vi.spyOn(views, 'loadFromServer').mockRejectedValueOnce(new Error('共享目录查询失败'))
    views.discardPendingChanges()
    if (failedRead) {
      await vi.waitFor(() => expect(views.requestState).toBe(RequestState.Failed))
      await flushPromises()
      expect(editor.text()).toContain('共享目录查询失败')
      await editor.get('[data-action="reload-table-directory"]').trigger('click'); await flushPromises()
    }
    await vi.waitFor(() => expect(views.rows.some(row => row['tableName'] === 'Orders' && row['viewId'] === 'default')).toBe(true))
    expect(views.refreshPending).toBe(false)
    expect(views.rows.find(row => row['tableName'] === 'CustomersAlias' && row['viewId'] === 'shared')?.['pageSize']).toBe(24)
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.getTable('Orders')?.api?.list?.url).toBe('/api/Orders/query')
    expect(reopened.definitionDataSet?.getView('Orders', 'default')).toBeDefined()
    expect(f.fileWrites).toHaveLength(1)
  })
  it('verifies an unknown file receipt through the original DataSet save without replaying the write', async () => {
    const f = fixture({overviewOnly: true}), {wrapper, editor, instance} = await openProcess()
    await member(editor, 'url', '/api/Orders/query')
    f.loseNextFileResponse()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toHaveLength(1)
    expect(editor.get('[data-action="discard-table-api"]').attributes('disabled')).toBeDefined()
    const originalSave = vi.spyOn(f.sessions[0]!.metadataDataSet, 'saveChanges')
    await editor.findAll('button').find(button => button.text() === '核验数据处理提交')!.trigger('click'); await flushPromises()
    expect(originalSave).not.toHaveBeenCalled()
    expect(instance.isDirty, editor.text()).toBe(false); expect(f.fileWrites).toHaveLength(1)
    expect((await f.open('A')).definitionDataSet!.getTable('OrdersAlias')!.api?.list?.url).toBe('/api/Orders/query')
  })
})

describe('cached target reopening', () => {
  it.each(['changed', 'deleted'] as const)('reopens the same workspace and renders the %s remote definition without uploading', async change => {
    const f = fixture({overviewOnly: true, sharedWorkspace: true, missing: true})
    const config = {scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, shared: {pageSize: 12}}},
    }}
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page('?scenarioId=A', true)
    if (change === 'deleted') f.stored.delete('A')
    else f.stored.set('A', JSON.stringify({...config, tables: {OrdersAlias: {...config.tables.OrdersAlias,
      views: {default: {}, fromRemote: {pageSize: 47}}}}}))
    const writesBefore = f.fileWrites.length
    await wrapper.findAll('button').find(button => button.text() === '重新打开')!.trigger('click'); await flushPromises()
    expect(f.workspaces).toHaveLength(2); expect(f.workspaces[0]).toBe(f.workspaces[1])
    expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(true)
    const reopened = f.sessions[1]!, definitions = reopened.metadataDataSet.getView('DataViewDefinition')!
    if (change === 'deleted') {
      expect(reopened.viewState).toBeNull(); expect(definitions.rows).toEqual([])
      expect(wrapper.text()).toContain('尚无视图配置；正式模型、字段和输入参数仍可维护。')
    } else {
      await select(wrapper, 'fromRemote')
      expect(wrapper.getComponent(DataSpaceViewEditor).text()).toContain('fromRemote')
      expect(definitions.rows.find(row => row['viewId'] === 'fromRemote')?.['pageSize']).toBe(47)
      expect(definitions.rows.some(row => row['viewId'] === 'shared')).toBe(false)
    }
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(writesBefore); expect(writes(f)).toEqual([])
  })
})
