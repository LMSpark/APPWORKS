import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {createTestProjectToolFileExecutor} from '../data-space-page.fixture'
import {installDesignPageHooks, fixture, sourceButton, page, select, writes, chooseBound, writeBound, boundNumber} from './data-space-design-page.fixtures'
import {JsonTreeEditor, FieldJson, FieldRadio, FieldSelect} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceQueryPreview from '@/views/features/data-platform/data-set-management/design/views/preview/DataSpaceQueryPreview.vue'
import {isRecord} from '@spark-appworks/spark-utils'
import {VueFlow} from '@vue-flow/core'
import {RendererGraph} from '@spark-appworks/spark-component'
import {DataSpaceLayoutEdit} from '@/views/features/data-platform/data-set-management/design/graph/data-space-layout-edit'
import definitionConfig from '../../../../../../config/pages/data-platform/data-space-design/pagedata.json'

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

describe('file model workspace', () => {
  it('binds tool file request parameters to the native view and previews a published snapshot without saving it', async () => {
    const published='style=3;rule=2;script=1',files=new Map([[`ONE/${published}/rule.json`,JSON.stringify({type:'r-text',props:{label:'Published text'}})]])
    const f = fixture({overviewOnly: true, projectToolFileExecutor:createTestProjectToolFileExecutor(files,[])})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: {
      ProjectToolFile: {...definitionConfig.tables.ProjectToolFile, views: {default: {}, toolRequests: {
        queryContext: {pageId: 'ONE', fileName: 'rule.json', versionId: published}, commitMode: 'staged',
      }}},
    }}))
    const {wrapper, instance} = await page('?scenarioId=A', true)
    await select(wrapper, 'toolRequests')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    for (const field of ['pageId', 'fileName', 'versionId']) expect(editor.find(`[data-json-property="${field}"]`).exists()).toBe(true)
    expect(editor.find('[data-json-property="dataSpaceId"]').exists()).toBe(false)
    await editor.get('[data-action="open-query-preview"]').trigger('click'); await flushPromises()
    const preview = wrapper.getComponent(DataSpaceQueryPreview)
    for (const field of ['pageId', 'fileName', 'versionId']) expect(preview.find(`[data-json-property="${field}"]`).exists()).toBe(true)
    await preview.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    const result = preview.findAllComponents(FieldJson).find(field => field.props('dataMember') === 'rows')!
    expect(result.getComponent(JsonTreeEditor).props('modelValue')).toContain('Published text')
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toEqual([]); expect(writes(f)).toEqual([])
  })
  function fileConfig() {
    return {scenarioId: 'A', schemaVersion: 2, resourceRelations: [], tables: {
      DataViewDefinition: {...definitionConfig.tables.DataViewDefinition, views: {default: {autoLoad: false, queryContext: {dataSpaceId: 'A'}}, compact: {autoLoad: false, pageSize: 7, queryContext: {dataSpaceId: 'A'}}}},
    }}
  }
  it('retains native view and binding edits when the remote file changes after preview', async () => {
    const f=fixture({overviewOnly:true}), original=fileConfig()
    f.stored.set('A',JSON.stringify(original))
    const {wrapper,instance}=await page(),session=f.sessions[0]!
    await select(wrapper,'compact')
    await (await boundNumber(wrapper, 'pageSize')).setValue('33'); await flushPromises()
    const views=session.metadataDataSet.getView('DataViewDefinition')!, row=views.rows.find(row=>row['viewId']==='compact')!,key=views.getPkKey(row)!
    const bindings=session.metadataDataSet.getView('DataTableBindingDefinition')!, binding=bindings.rows.find(row=>row['tableName']==='DataViewDefinition')!, bindingKey=bindings.getPkKey(binding)!
    const config=structuredClone(binding['configuration'])
    expect(isRecord(config)).toBe(true)
    if(!isRecord(config)) throw new Error('file configuration missing')
    config['primaryKey']='viewId';bindings.updateEditingValue(bindingKey,'configuration',config)
    await flushPromises()
    const editor=wrapper.getComponent(DataSpaceViewEditor)
    await editor.get('[data-action="preview-remote-views"]').trigger('click');await flushPromises()
    f.stored.set('A',JSON.stringify({...original,version:2}))
    await editor.get('[data-action="adopt-remote-views"]').trigger('click');await flushPromises()
    expect(editor.text()).toContain('SCENARIO_VIEW_PREVIEW_CHANGED')
    expect(views.getEditingRow(key)?.['pageSize']).toBe(33)
    expect(bindings.getEditingRow(bindingKey)?.['configuration']).toEqual(config)
    expect(instance.isDirty).toBe(true);expect(f.fileWrites).toEqual([]);expect(writes(f)).toEqual([])
  })
  it('configures file query inputs and modes through native views and retains them across preview interactions',async()=>{
    const f=fixture({overviewOnly:true}),original=fileConfig()
    f.stored.set('A',JSON.stringify(original))
    f.stored.set('B',JSON.stringify({...original,scenarioId:'B'}))
    const {wrapper,instance}=await page('?scenarioId=A',true)
    await select(wrapper,'compact')
    const editor=wrapper.getComponent(DataSpaceViewEditor)
    expect(editor.get('[data-request-workspace]').text()).not.toContain('关联表查询')
    expect(editor.get('[data-request-workspace]').text()).not.toContain('自引用参数')
    const parameter=()=>editor.get('[data-json-property="dataSpaceId"]')
    expect(parameter().element).toBeDefined()
    await parameter().setValue('B');await flushPromises()
    expect(instance.isDirty).toBe(true)
    await editor.get('[data-action="discard-view-edits"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false);expect(f.fileWrites).toEqual([])
    await parameter().setValue('B');await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click');await flushPromises()
    expect(instance.isDirty,wrapper.text()).toBe(false)
    expect(JSON.parse(f.stored.get('A')!).tables.DataViewDefinition.views.compact.queryContext).toEqual({dataSpaceId:'B'})
    const reopened=await f.open('A',{deferDefinition:true})
    const saved=reopened.metadataDataSet.getView('DataViewDefinition')!.rows.find(row=>row['viewId']==='compact')!
    expect(saved['queryContext']).toEqual({dataSpaceId:'B'})
    await editor.get('[data-action="open-query-preview"]').trigger('click');await flushPromises()
    const preview=wrapper.getComponent(DataSpaceQueryPreview)
    const output=preview.findAllComponents(FieldRadio).find(field=>field.props('field')==='outputType')!
    expect(output.props('options')).toEqual([{label: '沿用视图默认', value: ''}, {label: '列表查询', value: 'Table'}, {label: '完整集合（不分页）', value: 'SelfRefData'}])
    expect(preview.find('[data-json-property="dataSpaceId"]').exists()).toBe(true)
    await preview.get('[data-action="run-query-preview"]').trigger('click');await flushPromises()
    const result=preview.findAllComponents(FieldJson).find(field=>field.props('dataMember')==='rows')!
    expect(result.getComponent(JsonTreeEditor).props('modelValue')).toContain('B')
    await preview.get('[data-json-property="dataSpaceId"]').setValue('A');await flushPromises()
    expect(result.getComponent(JsonTreeEditor).props('modelValue')).toContain('compact')
    expect(preview.findAllComponents(FieldSelect).some(field=>field.props('field')==='keyField')).toBe(false)
    await preview.get('[data-action="close-query-preview"]').trigger('click');await flushPromises()
    expect(JSON.parse(f.stored.get('A')!).tables.DataViewDefinition.views.compact.queryContext).toEqual({dataSpaceId:'B'})
    expect(f.fileWrites).toHaveLength(1);expect(writes(f)).toEqual([]);expect(f.modelReads).toEqual([])
  })
  it('edits file columns with standard bound rows, guards unfinished edits, cancels and independently reopens saved fields', async () => {
    const f=fixture({overviewOnly:true}), original=fileConfig()
    f.stored.set('A',JSON.stringify(original))
    const {wrapper,instance}=await page('?scenarioId=A',true),session=f.sessions[0]!
    await select(wrapper,'DataViewDefinition')
    const tab=wrapper.findAll('[role="tab"]').find(item=>item.text()==='字段')
    expect(tab,'file field workspace').toBeDefined();await tab!.trigger('click');await flushPromises()
    const editor=wrapper.findAllComponents(FieldJson).find(field=>field.props('mode')==='rows' && field.props('field')==='configuration')!
    expect(editor.props('dataViewKey')).toBe('META@DataTableBindingDefinition@default')
    expect(editor.props('valuePath')).toEqual(['columns'])
    const bindings=session.metadataDataSet.getView('DataTableBindingDefinition')!, key=bindings.getPkKey(bindings.currentRow!)!
    const change=async()=>{
      expect(editor.text()).toContain('viewId')
      await editor.findAll('.el-table__body tr').find(row=>row.text().includes('viewId'))!.trigger('click')
      await editor.get('[data-json-edit]').trigger('click');await flushPromises()
      await editor.findAll('.el-table__body input[type="text"]')[1]!.setValue('字段列表新标题');await flushPromises()
    }
    await change()
    expect(instance.isDirty).toBe(true);expect(bindings.hasEditingChanges()).toBe(false)
    expect(wrapper.get('[data-action="close-definition"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-action="save-file-model"]').attributes('disabled')).toBeDefined()
    for (const name of ['1 模型','数据视图']) {
      await wrapper.findAll('[role="tab"]').find(item=>item.text()===name)!.trigger('click');await flushPromises()
      expect(tab!.attributes('aria-selected')).toBe('true')
    }
    await editor.get('[data-json-cancel-row]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false)
    await change();await editor.get('[data-json-save-row]').trigger('click');await flushPromises()
    const columns=()=>{const value=bindings.getEditingRow(key)!['configuration'];return isRecord(value)?value['columns']:undefined}
    expect(columns()).toEqual(original.tables.DataViewDefinition.columns.map(column=>column.name==='viewId'?{...column,label:'字段列表新标题'}:column))
    await wrapper.get('[data-action="discard-file-model"]').trigger('click');await flushPromises()
    expect(columns()).toEqual(original.tables.DataViewDefinition.columns);expect(f.fileWrites).toEqual([])
    await change();await editor.get('[data-json-save-row]').trigger('click');await flushPromises()
    await wrapper.get('[data-action="save-file-model"]').trigger('click');await flushPromises()
    expect(instance.isDirty,wrapper.text()).toBe(false);expect(f.fileWrites).toHaveLength(1);expect(writes(f)).toEqual([])
    const saved=JSON.parse(f.stored.get('A')!)
    expect(saved.tables.DataViewDefinition).toEqual({...original.tables.DataViewDefinition,columns:original.tables.DataViewDefinition.columns.map(column=>column.name==='viewId'?{...column,label:'字段列表新标题'}:column)})
    const reopened=await f.open('A',{deferDefinition:true})
    const binding=reopened.metadataDataSet.getView('DataTableBindingDefinition')!.rows.find(row=>row['tableName']==='DataViewDefinition')!
    expect(binding['configuration']).toEqual(bindings.currentRow!['configuration']);expect(f.modelReads).toEqual([])
  })
  it('previews, cancels and saves a file model removal through its native binding without loading database fields', async () => {
    const f = fixture({overviewOnly: true}), original = {...fileConfig(), layout: {tablePositions: {DataViewDefinition: {x: 30, y: 40}}},
      tables: {...fileConfig().tables, OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}}}}
    f.stored.set('A', JSON.stringify(original))
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    await select(wrapper, 'DataViewDefinition'); await select(wrapper, 'compact')
    const editor = wrapper.getComponent(DataSpaceViewEditor), bindings = session.metadataDataSet.getView('DataTableBindingDefinition')!
    const row = bindings.rows.find(item => item['tableName'] === 'DataViewDefinition')!, key = bindings.getPkKey(row)!
    f.modelReads.length = 0; f.assemblyScopes.length = 0
    const preview = async () => {await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()}
    const confirm = async () => {await editor.get('[data-action="confirm-remove-binding"]').trigger('click'); await flushPromises()}
    await preview()
    expect(editor.get('[data-binding-removal]').text()).toContain('文件模型')
    expect(editor.get('[data-binding-removal]').text()).toContain('default、compact')
    await editor.get('[data-action="cancel-remove-binding"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    await preview(); await confirm()
    expect(bindings.dirtyTracking.isPendingDelete(key), wrapper.text()).toBe(true)
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toEqual([])
    await editor.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(bindings.rows.some(item => bindings.getPkKey(item) === key)).toBe(true)
    expect(instance.isDirty).toBe(false)
    await chooseBound(editor, '已有模型绑定', 'DataViewDefinition')
    await preview(); await confirm()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(f.fileWrites, wrapper.text()).toHaveLength(1)
    expect(writes(f)).toEqual([]); expect(f.modelReads).toEqual([]); expect(f.assemblyScopes).toEqual([])
    expect(instance.isDirty).toBe(false)
    const saved = JSON.parse(f.stored.get('A')!)
    expect(saved.tables.DataViewDefinition).toBeUndefined(); expect(saved.tables.OrdersAlias).toEqual(original.tables.OrdersAlias)
    expect(saved.layout.tablePositions).toEqual({})
    expect(wrapper.getComponent(RendererGraph).getComponent(VueFlow).props('nodes')!.map(node => node.data.title)).not.toContain('DataViewDefinition')
    const reopened = await f.open('A', {deferDefinition: true})
    expect(reopened.metadataDataSet.getView('DataTableBindingDefinition')!.rows.map(item => item['tableName'])).toEqual(['OrdersAlias'])
  })
  it('keeps the file removal workspace available for an unknown receipt and verifies without replaying the write', async () => {
    const f = fixture({overviewOnly: true})
    f.stored.set('A', JSON.stringify(fileConfig()))
    const {wrapper, instance} = await page()
    await select(wrapper, 'DataViewDefinition'); await select(wrapper, 'compact')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await editor.get('[data-action="preview-remove-binding"]').trigger('click'); await flushPromises()
    await editor.get('[data-action="confirm-remove-binding"]').trigger('click'); await flushPromises()
    f.loseNextFileResponse()
    await editor.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(wrapper.findComponent(DataSpaceViewEditor).exists()).toBe(true)
    expect(editor.text()).toContain('文件提交结果未知')
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toHaveLength(1)
    await editor.get('[data-action="verify-views"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, wrapper.text()).toBe(false); expect(f.fileWrites).toHaveLength(1)
    expect(JSON.parse(f.stored.get('A')!).tables).toEqual({})
    expect(writes(f)).toEqual([])
  })
  it('shows file models in the graph and summary, opens their bound workspace and saves native table positions', async () => {
    const f = fixture({overviewOnly: true}), original = fileConfig()
    f.stored.set('A', JSON.stringify(original))
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    const files = session.metadataDataSet.getView('DataTableBindingDefinition', 'fileModels')!
    expect(files.rows.map(row => row['tableName'])).toEqual(['DataViewDefinition'])
    const key = files.getPkKey(files.rows[0]!)!
    const graph = wrapper.getComponent(RendererGraph), flow = graph.getComponent(VueFlow)
    expect(flow.props('nodes')!.map(node => node.data.title)).toContain('DataViewDefinition')
    expect(wrapper.text()).toContain('文件资源1')
    expect(flow.props('nodes')).toHaveLength(3)
    graph.props('onNodeMove')!({id: key, x: 600, y: 350, edges: []}); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(key).toBe('A+DataViewDefinition')
    expect(files.requestState).toBe(RequestState.Loaded)
    expect(files.queryContext['dataSpaceId']).toBe('A')
    for (const field of ['dataSetId', 'tableName', 'resourceType']) expect(files.fieldAccess(files.rows[0]!, field).read).toBe('visible')
    await wrapper.get('[data-action="save-layout"]').trigger('click'); await flushPromises()
    const saved = JSON.parse(f.stored.get('A')!)
    expect(saved.layout, wrapper.text()).toBeDefined()
    expect(saved.layout.tablePositions.DataViewDefinition).toEqual({x: 600, y: 350})
    expect(saved.layout.modelPositions).toBeUndefined()
    expect(saved.tables).toEqual(original.tables); expect(writes(f)).toEqual([])
    expect(f.assemblyScopes).toEqual([]); expect(f.modelReads).toEqual([])
    const fileNode = flow.props('nodes')!.find(node => node.data.title === 'DataViewDefinition')!
    flow.vm.$emit('nodeDoubleClick', {node: fileNode}); await flushPromises()
    const editor = wrapper.findAllComponents(FieldJson).find(field => field.props('field') === 'configuration')!
    expect(editor.props('dataViewKey')).toBe('META@DataTableBindingDefinition@default')
    expect(session.metadataDataSet.getView('DataTableBindingDefinition')!.currentRow?.['tableName']).toBe('DataViewDefinition')
    const reopened = await f.open('A', {deferDefinition: true}), layout = new DataSpaceLayoutEdit(reopened)
    try {await layout.initialize(); expect(layout.state().positions[String(key)]).toEqual({x: 600, y: 350})}
    finally {layout.dispose()}
  })
  it('connects file models by their view identities and saves a native relation without loading database fields', async () => {
    const f = fixture({overviewOnly: true}), original = fileConfig()
    f.stored.set('A', JSON.stringify({...original, tables: {...original.tables, DataSpaceLayoutDefinition: definitionConfig.tables.DataSpaceLayoutDefinition}}))
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    const files = session.metadataDataSet.getView('DataTableBindingDefinition', 'fileModels')!
    const [source, target] = files.rows.map(row => files.getPkKey(row)!)
    await wrapper.getComponent(RendererGraph).props('onConnect')!({source: source!, target: target!}); await flushPromises()
    const relations = session.metadataDataSet.getView('DataResourceRelationDefinition')!, row = relations.rows[0]!
    expect(row, wrapper.text()).toMatchObject({parentTable: 'DataViewDefinition', childTable: 'DataSpaceLayoutDefinition'})
    expect(instance.isDirty).toBe(true)
    relations.updateEditingValue(relations.getPkKey(row)!, 'filterExpression', {field: 'dataSetId', operator: 'eq', value: 'A'})
    await flushPromises(); await sourceButton(wrapper, 'save-relations').trigger('click'); await flushPromises()
    expect(instance.isDirty, wrapper.text()).toBe(false)
    expect(JSON.parse(f.stored.get('A')!).resourceRelations).toMatchObject([{parentTable: 'DataViewDefinition', childTable: 'DataSpaceLayoutDefinition'}])
    expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toEqual([]); expect(f.modelReads).toEqual([])
    expect(f.assemblyScopes).toEqual([['DataViewDefinition', 'DataSpaceLayoutDefinition']])
  })
  it.each([false, true])('edits and cancels resource field configuration in the bound native view and preserves named views on save (lost=%s)', async lost => {
    const f = fixture({overviewOnly: true}), original = {...fileConfig(), tables: {...fileConfig().tables,
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}, other: {pageSize: 19}}}}}
    f.stored.set('A', JSON.stringify(original))
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    await select(wrapper, 'DataViewDefinition')
    const editor = wrapper.findAllComponents(FieldJson).find(field => field.props('field') === 'configuration')!
    const bindings = session.metadataDataSet.getView('DataTableBindingDefinition')!, key = bindings.getPkKey(bindings.currentRow!)!
    const configuration = structuredClone(bindings.currentRow!['configuration']) as {columns: {name: string; label?: string}[]}
    configuration.columns.find(column => column.name === 'viewId')!.label = '视图名称修订'
    const edit = async () => {editor.getComponent(JsonTreeEditor).vm.$emit('update:modelValue', JSON.stringify({value: configuration})); await flushPromises()}
    await edit(); expect(instance.isDirty).toBe(true)
    expect((bindings.getEditingRow(key)!['configuration'] as typeof configuration).columns.find(column => column.name === 'viewId')?.label).toBe('视图名称修订')
    await wrapper.get('[data-action="discard-file-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toEqual([])
    await edit()
    if (lost) f.loseNextFileResponse()
    await wrapper.get('[data-action="save-file-model"]').trigger('click'); await flushPromises()
    if (lost) {
      expect(f.fileWrites).toHaveLength(1)
      expect(bindings.hasUnconfirmedSave).toBe(true)
      const originalSave = vi.spyOn(session.metadataDataSet, 'saveChanges')
      const verify = wrapper.get('[data-action="save-file-model"]')
      expect(verify.text()).toContain('核验文件提交')
      await verify.trigger('click'); await flushPromises()
      expect(originalSave).not.toHaveBeenCalled()
    }
    expect(instance.isDirty).toBe(false); expect(f.fileWrites).toHaveLength(1); expect(writes(f)).toEqual([])
    const saved = JSON.parse(f.stored.get('A')!)
    expect(saved.tables.DataViewDefinition.views).toEqual(original.tables.DataViewDefinition.views)
    expect(saved.tables.OrdersAlias).toEqual(original.tables.OrdersAlias)
    expect(f.assemblyScopes).toEqual([['DataViewDefinition']])
    expect(saved.tables.DataViewDefinition.columns.find((column: {name: string}) => column.name === 'viewId').label).toBe('视图名称修订')
    const reopened = await f.open('A', {deferDefinition: true})
    await reopened.loadViewFields({tableName: 'DataViewDefinition', viewId: 'compact', fileResourceId: 'pagedata:views'})
    expect(reopened.getViewFields({tableName: 'DataViewDefinition', viewId: 'compact', fileResourceId: 'pagedata:views'})?.find(column => column.name === 'viewId')?.label).toBe('视图名称修订')
    expect(f.modelReads).toEqual([])
  })
  it('rejects removing a field still consumed by a file model view and retains the edit for cancellation', async () => {
    const f = fixture({overviewOnly: true}), original = fileConfig()
    const config = {...original, tables: {DataViewDefinition: {...original.tables.DataViewDefinition, views: {
      ...original.tables.DataViewDefinition.views, compact: {...original.tables.DataViewDefinition.views.compact, valueField: 'viewId'},
    }}}}
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    await select(wrapper, 'DataViewDefinition')
    const editor = wrapper.findAllComponents(FieldJson).find(field => field.props('field') === 'configuration')!
    const bindings = session.metadataDataSet.getView('DataTableBindingDefinition')!
    const configuration = structuredClone(bindings.currentRow!['configuration']) as {columns: {name: string}[]}
    configuration.columns = configuration.columns.filter(column => column.name !== 'viewId')
    editor.getComponent(JsonTreeEditor).vm.$emit('update:modelValue', JSON.stringify({value: configuration})); await flushPromises()
    await wrapper.get('[data-action="save-file-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true); expect(f.fileWrites).toEqual([]); expect(writes(f)).toEqual([])
    expect(wrapper.text()).toContain('SCENARIO_VIEW_FIELD: valueField')
    expect(JSON.parse(f.stored.get('A')!)).toEqual(config)
    await wrapper.get('[data-action="discard-file-model"]').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
  })
  it('adds, cancels and deletes a file model named view through the shared editor', async () => {
    const f = fixture({overviewOnly: true})
    f.stored.set('A', JSON.stringify(fileConfig()))
    const {wrapper} = await page()
    await select(wrapper, 'compact')
    await writeBound(wrapper, 'newName', 'details')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    expect(wrapper.getComponent(DataSpaceViewEditor).text()).toContain('DataViewDefinition @ details')
    await wrapper.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
    expect(f.fileWrites).toEqual([])
    await writeBound(wrapper, 'newName', 'details')
    await wrapper.get('[data-action="add-view"]').trigger('click'); await flushPromises()
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(JSON.parse(f.stored.get('A')!).tables.DataViewDefinition.views.details).toEqual({})
    await wrapper.get('[data-action="remove-view"]').trigger('click'); await flushPromises()
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(JSON.parse(f.stored.get('A')!).tables.DataViewDefinition.views).toEqual(fileConfig().tables.DataViewDefinition.views)
    expect(writes(f)).toEqual([])
  })
  it('previews the file resource through the native runtime and rejects mismatched resource or model identities', async () => {
    const f = fixture({overviewOnly: true})
    f.stored.set('A', JSON.stringify(fileConfig()))
    const {wrapper} = await page(), session = f.sessions[0]!
    await expect(session.openPreview({tableName: 'DataViewDefinition', viewId: 'compact', modelId: 'M1', modelName: 'Orders'})).rejects.toThrow('预览选择')
    await expect(session.openPreview({tableName: 'DataViewDefinition', viewId: 'compact', fileResourceId: 'pagedata:tables'})).rejects.toThrow('预览选择')
    await select(wrapper, 'compact')
    await wrapper.get('[data-action="open-query-preview"]').trigger('click'); await flushPromises()
    const preview = wrapper.getComponent(DataSpaceQueryPreview)
    expect(preview.text()).not.toContain('身份不一致')
    expect(preview.text()).not.toContain('SCENARIO_')
    await preview.get('[data-action="run-query-preview"]').trigger('click'); await flushPromises()
    const result = preview.findAllComponents(FieldJson).find(field => field.props('dataMember') === 'rows')!
    expect(result.props('dataViewKey')).toBe('A@DataViewDefinition@compact')
    expect(result.getComponent(JsonTreeEditor).props('modelValue')).toContain('compact')
    expect(f.modelReads).toEqual([]); expect(writes(f)).toEqual([]); expect(f.fileWrites).toEqual([])
    await preview.get('[data-action="close-query-preview"]').trigger('click'); await flushPromises()
  })
  it('places declared file models and multiple views without database identities and saves a named view', async () => {
    const f = fixture({overviewOnly: true})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', schemaVersion: 2, tables: {
      DataViewDefinition: {...definitionConfig.tables.DataViewDefinition, views: {default: {autoLoad: false, queryContext: {dataSpaceId: 'A'}}, compact: {autoLoad: false, pageSize: 7, queryContext: {dataSpaceId: 'A'}}}},
    }}))
    const {wrapper, instance} = await page(), session = f.sessions[0]!
    expect(wrapper.text()).not.toContain('未归类定义')
    await select(wrapper, 'DataViewDefinition')
    const configuration = wrapper.findAllComponents(FieldJson).find(field => field.props('field') === 'configuration')!
    expect(configuration.exists()).toBe(true)
    expect(resolveDataViewKey(configuration.props('dataViewKey'), session.metadataDataSet)).toBe(session.metadataDataSet.getView('DataTableBindingDefinition'))
    await select(wrapper, 'compact')
    expect(wrapper.getComponent(DataSpaceViewEditor).text()).toContain('DataViewDefinition @ compact')
    expect(wrapper.getComponent(DataSpaceViewEditor).text()).not.toContain('字段目录模型身份不可确认')
    expect(f.modelReads).toEqual([])
    await (await boundNumber(wrapper, 'pageSize')).setValue('23')
    await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
    expect(wrapper.getComponent(DataSpaceViewEditor).text()).toContain('已保存并回读确认')
    expect(instance.isDirty).toBe(false); expect(writes(f)).toEqual([]); expect(f.fileWrites).toHaveLength(1)
    const reopened = await f.open('A', {deferDefinition: true})
    const records = reopened.metadataDataSet.getView('DataViewDefinition')!.rows
    expect(records.find(row => row['viewId'] === 'compact')).toMatchObject({pageSize: 23, tableName: 'DataViewDefinition'})
    expect(records.every(row => row['dataModelId'] === undefined && row['dataModelName'] === undefined)).toBe(true)
  })
})
