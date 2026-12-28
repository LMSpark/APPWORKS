import {readbackFixture} from '../model/readback-source.fixture'
import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {DOMWrapper, flushPromises} from '@vue/test-utils'
import {ElSelect, ElOption, ElTabs, ElPagination} from 'element-plus'
import {dataSpacePageFixture} from '../data-space-page.fixture'
import {wrappers, installDesignPageHooks, SourceTable, fixture, modelEditor, sourceEditor, openSourcePicker, sourceButton, previewSource, sourcePreviewDom, page, select, openModelFieldsTab, writes, afterMetadataSave, createDirectoryNode, createdFieldCountLabel, defaultFieldDirectoryReads, createDictionaryModelFromDirectory, cancelDirectoryNode, openBoundSelect, sourceTypeDisabled, chooseBound, writeBound} from './data-space-design-page.fixtures'
import {FilterValueFunctionDialog, FieldValueFunction, FieldCheckbox, FieldSelect, FieldText, RendererButton, RendererForm, RendererTable, RendererDialog} from '@spark-appworks/spark-component'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import DataSpaceModelEditor from '@/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue'
import DataSpaceModelSource from '@/views/features/data-platform/data-set-management/design/model/source/DataSpaceModelSource.vue'
import {DataSpaceSourceControls} from '@/views/features/data-platform/data-set-management/design/model/source/data-space-source-controls'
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
  // 同一会话切换来源后继续查询，再用独立设计会话复核已保存的资源和业务行。
  it('switches a table to a database view through bound source controls and retains the session with its new native resource', async () => {
    const source = {type: 'databaseView' as const, id: 'NEXT', name: 'NewView', description: '视图来源', dbid: 'DB2', databaseName: 'new', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly: true, allowSourceEdit: true, formalProjection: {kind:'model'},
      sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}], businessRows: {Orders: [{rowid: 'ORDER'}]},
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source,
        model: {Type: '数据库视图', MetaName: source.name, description: source.description, DbId: 'DB2', DbName: 'new',
          JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: [field]})}})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const session = f.sessions[0]!
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor); await chooseBound(editor, '来源类型', 'databaseView')
    await previewSource(editor, f.sessions[0]!.metadataDataSet)
    expect(sourceButton(editor, 'replace-source').attributes('disabled')).toBeUndefined()
    await sourceButton(editor, 'replace-source').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    expect(f.sessions).toHaveLength(1); expect(f.modelRow()).toMatchObject({Type: '数据库视图', Name: 'Orders', MetaName: 'NewView'})
    expect(f.sessions[0]).toBe(session)
    await session.loadDefinition()
    const view = resolveDataViewKey('A@Orders@shared', session.definitionDataSet!)!
    expect(view.dataTable?.resourceType).toBe('database-view')
    expect((await view.loadFromServer()).success).toBe(true); expect(view.rows[0]?.['rowid']).toBe('ORDER')
    const reopened = await f.open('A')
    expect(reopened).not.toBe(session)
    await reopened.loadDefinition()
    const independent = resolveDataViewKey('A@Orders@shared', reopened.definitionDataSet!)!
    expect(independent).not.toBe(view)
    expect(reopened.metadataDataSet.getView('Base_DataModel')!.rows.find(row => row['rowid'] === 'M1'))
      .toMatchObject({Name: 'Orders', Type: '数据库视图', MetaName: source.name, DbId: source.dbid})
    expect(independent.dataTable?.resourceType).toBe('database-view')
    expect((await independent.loadFromServer()).success).toBe(true)
    expect(independent.rows[0]?.['rowid']).toBe('ORDER')
    expect(writes(f)).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
  }, 10_000)

  it.each([false, true])('binds replacement deletion and new source parameters through standard views (parameter=%s)', async parameter => {
    const source = {type: parameter ? 'interface' as const : 'table' as const, id: 'NEXT', name: 'NewSource', description: '', dbid: 'DB2', databaseName: 'new', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly: true, allowSourceEdit: true, allowDelete: true, allowFieldAdd: true,
      sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}, {...field, rowid: 'F2', dataModelId: 'M1', Name: 'obsolete', IsPKey: 0, IsOutput: 0}],
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source,
        model: {Type: parameter ? '接口' : '数据库表', MetaName: source.name, description: '', DbId: 'DB2', DbName: 'new', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [field, ...parameter ? [{...field, type: 'inputParams' as const, Name: 'customerArg', IsPKey: 0, IsOutput: 0}] : []]})}})
    if (parameter) f.setModelValues({Type: '接口'})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const session = f.sessions[0]!, loadInputs = vi.spyOn(session, 'loadSourceInputFields')
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    if (parameter) await chooseBound(editor, '来源类型', 'interface')
    await previewSource(editor, f.sessions[0]!.metadataDataSet)
    const removal = editor.findAllComponents(FieldCheckbox).find(field => field.props('label') === '移除旧字段 obsolete')
    expect(removal).toBeDefined()
    expect(Object.hasOwn(removal!.vm.$.vnode.props ?? {}, 'modelValue')).toBe(false)
    await removal!.get('input[type="checkbox"]').setValue(true); await flushPromises()
    if (parameter) {
      const input = editor.getComponent(FieldValueFunction)
      expect(input.props('modelValue')).toBeUndefined()
      expect(resolveDataViewKey(input.props('inputParameterDataViewKey'), f.sessions[0]!.metadataDataSet)?.rows).toContainEqual(expect.objectContaining({value: 'customer'}))
      await input.get('button').trigger('click'); await flushPromises()
      const dialog = input.getComponent(FilterValueFunctionDialog)
      dialog.getComponent(ElTabs).vm.$emit('update:modelValue', 'GetInputParam'); await flushPromises()
      dialog.findAllComponents(ElSelect)[0]!.vm.$emit('update:modelValue', 'customer')
      await new DOMWrapper(document.body).get('[data-function-confirm]').trigger('click'); await flushPromises()
    }
    expect(sourceButton(editor, 'replace-source').attributes('disabled')).toBeUndefined()
    await sourceButton(editor, 'replace-source').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(1)
    expect(f.sessions).toHaveLength(1)
    const rows = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!.rows
    expect(rows.some(row => row['Name'] === 'obsolete')).toBe(false)
    if (parameter) {
      const inputs = session.metadataDataSet.getView('Base_DataModel_Field', 'sourceInputFields')!
      expect(inputs.requestState).toBe(RequestState.Loaded)
      const original = '{"Type":"GetInputParam","ParamName":"customer"}', next = '{"Type":"GetConstValue","Value":"after-replacement"}'
      expect(inputs.rows).toContainEqual(expect.objectContaining({Name: 'customerArg', type: 'inputParams', IsOutput: 0, ValueFun: original}))
      const modelEditor = wrapper.getComponent(DataSpaceModelEditor)
      expect(modelEditor.get('.request-source-inputs').text()).toContain('customerArg')
      expect(loadInputs).toHaveBeenCalledTimes(1)
      const id = String(inputs.getPkKey(inputs.rows.find(row => row['Name'] === 'customerArg')!))
      inputs.updateEditingValue(id, 'ValueFun', next); await flushPromises()
      await modelEditor.get('[data-action="cancel-model"]').trigger('click'); await flushPromises()
      expect(inputs.getEditingRow(id)?.['ValueFun']).toBe(original)
      expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
      expect(loadInputs).toHaveBeenCalledTimes(1)
      inputs.updateEditingValue(id, 'ValueFun', next); await flushPromises()
      await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
      expect(writes(f)).toHaveLength(2); expect(instance.isDirty).toBe(false)
      expect(writes(f)[1]?.data).toEqual([expect.objectContaining({TableName: 'Base_DataModel_Field', CrudModel: expect.objectContaining({
        Added: [], Deleted: [], Changed: [expect.objectContaining({rowid: id, ValueFun: next})],
      })})])
      const reopened = await f.open('A')
      expect((await reopened.loadSourceInputFields('M1')).getEditingRow(id)?.['ValueFun']).toBe(next)
    }
  }, 15_000)

  it.each([false, true])('maps a source field and adds an explicitly selected output, then shows the updated model (overview=%s)', async overviewOnly => {
    const source = {type: 'table' as const, id: 'NEXT', name: 'NewSource', description: '', dbid: 'DB2', databaseName: 'new', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly, allowSourceEdit: true, allowFieldEdit: true, allowFieldAdd: true, allowRelationEdit: true,
      sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}, {...field, rowid: 'F2', dataModelId: 'M1', Name: 'parentId', IsPKey: 0,
        ValueFun: '{"Type":"GetTableField","Field":"parentId"}'},
        {...field, rowid: 'C1', dataModelId: 'M1', Name: 'display', AsName: 'caption', FieldType: '计算字段', IsPKey: 0,
          ValueFun: '{"Type":"GetTableField","Field":"parentId"}'}],
      relationRows: [{rowid: 'R', parentModId: 'M2', childModId: 'M1', parentTable: 'Customers', childTable: 'Orders', depType: '', cascadeDel: 0,
        filter: '{"Type":"cond","Field":"parentId","Operator":"equal","ValueFun":{"Type":"GetTableField","Field":"rowid"}}'}],
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {Type: '数据库表', MetaName: source.name,
        description: '', DbId: 'DB2', DbName: 'new', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
      fields: [field, {...field, Name: 'parentCode', IsPKey: 0}, {...field, Name: 'extra', IsPKey: 0}]})}})
    f.setModelValues({parentField: 'parentId', hasChildField: 'hasChildren',
      Filter: '{"Type":"cond","Field":"parentId","Operator":"equal","ValueFun":{"Type":"GetInputParam","ParamName":"customer"}}'})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    await flushPromises()
    await previewSource(editor, f.sessions[0]!.metadataDataSet)
    expect(sourceButton(editor, 'replace-source').attributes('disabled')).toBeDefined()
    const mapping = editor.findAllComponents(FieldSelect).find(field => field.props('label') === '来源字段 parentId')!
    expect(mapping.props('options')).toBeUndefined()
    expect((await openBoundSelect(editor, '来源字段 parentId')).findAllComponents(ElOption).map(option => option.props('value'))).toContain('rowid')
    expect(sourcePreviewDom().text()).toContain('parentId（来源缺失或合同不符，原值保留）')
    await chooseBound(editor, '来源字段 parentId', 'parentCode')
    const addition = editor.findAllComponents(FieldCheckbox).find(field => field.props('label') === '引入字段 extra')!
    expect(Object.hasOwn(addition.vm.$.vnode.props ?? {}, 'modelValue')).toBe(false)
    await addition.get('input[type="checkbox"]').setValue(true); await flushPromises()
    expect(sourcePreviewDom().text()).toContain('保留记录ID及输出名 parentId')
    expect(sourcePreviewDom().get('[aria-label="关系引用迁移"]').text()).toContain('parentId')
    expect(sourcePreviewDom().get('[aria-label="关系引用迁移"]').text()).toContain('parentCode')
    expect(sourcePreviewDom().get('[aria-label="模型字段引用迁移"]').text()).toContain('父字段parentIdparentCode')
    expect(sourcePreviewDom().get('[aria-label="模型表达式迁移"]').text()).toContain('Orders · Filter')
    expect(sourcePreviewDom().get('[aria-label="模型表达式迁移"]').text()).toContain('parentCode')
    expect(sourcePreviewDom().get('[aria-label="字段取值引用迁移"]').text()).toContain('parentId')
    expect(sourcePreviewDom().get('[aria-label="字段取值引用迁移"]').text()).toContain('parentCode')
    expect(sourcePreviewDom().get('[aria-label="字段取值引用迁移"]').text()).toContain('display')
    expect(sourcePreviewDom().text()).toContain('保留计算字段及配置')
    await sourceButton(editor, 'replace-source').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(f.sessions).toHaveLength(1)
    expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    expect(wrapper.text()).not.toContain('DATA_SPACE_MODEL_CONTEXT')
    expect((await f.sessions[0]!.loadModelFields('M1')).rows).toHaveLength(4)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    expect(wrapper.text()).toContain('字段（未加载）')
    expect(f.modelRow()).toMatchObject({parentField: 'parentCode', hasChildField: 'hasChildren'})
    const reopened = await f.open('A')
    expect((await reopened.loadModelFields('M1')).rows.find(row => row['rowid'] === 'F2'))
      .toMatchObject({Name: 'parentCode', AsName: 'parentId', ValueFun: '{"Type":"GetTableField","Field":"parentCode"}'})
    expect((await reopened.loadModelFields('M1')).rows.find(row => row['rowid'] === 'C1'))
      .toMatchObject({Name: 'display', AsName: 'caption', FieldType: '计算字段', ValueFun: '{"Type":"GetTableField","Field":"parentCode"}'})
    await select(wrapper, 'shared')
    expect(wrapper.get('[data-definition-detail]').text()).toContain('parentId')
    expect(f.fileWrites).toHaveLength(0)
    expect(JSON.stringify(writes(f))).not.toContain('ModelSourceControls_')
  }, 20_000)

  it.each(['interface', 'logicView'] as const)('corrects a source synchronization conflict and binds new %s parameters through the standard editor', async type => {
    const source = {type, id: 'RESOURCE', name: 'OrderSource', description: '当前来源', dbid: '', databaseName: '', providerId: 'PROVIDER'}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    let incompatible = true
    const f = fixture({overviewOnly: true, deferDefinition: true, formalSourceInputs: true, allowSourceEdit: true, allowFieldAdd: true,
      sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}], businessRows: {Orders: [{rowid: 'RESULT'}]},
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: type === 'interface' ? '接口' : '视图', MetaName: source.name, description: source.description,
        DbId: type === 'interface' ? source.providerId : source.id, DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [{...field, FieldType: incompatible ? 'int' : 'varchar'}, {...field, type: 'inputParams', Name: 'newArg', IsPKey: 0, IsOutput: 0}]})}})
    f.setModelValues({Type: type === 'interface' ? '接口' : '视图', DbId: type === 'interface' ? source.providerId : source.id})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    expect(sourcePreviewDom().text()).toContain('varchar → int')
    expect(sourceButton(editor, 'confirm-sync-source').attributes('disabled')).toBeDefined()
    await sourceButton(editor, 'cancel-create').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
    expect((await f.sessions[0]!.loadModelFields('M1')).rows[0]?.['FieldType']).toBe('varchar')
    incompatible = false
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    expect(sourcePreviewDom().text()).not.toContain('varchar → int')
    expect(sourceButton(editor, 'confirm-sync-source').attributes('disabled')).toBeDefined()
    const input = editor.getComponent(FieldValueFunction)
    expect(input.props('modelValue')).toBeUndefined()
    expect(resolveDataViewKey(input.props('inputParameterDataViewKey'), f.sessions[0]!.metadataDataSet)?.rows).toContainEqual(expect.objectContaining({value: 'customer'}))
    await input.get('button').trigger('click'); await flushPromises()
    const dialog = input.getComponent(FilterValueFunctionDialog)
    dialog.getComponent(ElTabs).vm.$emit('update:modelValue', 'GetInputParam'); await flushPromises()
    dialog.findAllComponents(ElSelect)[0]!.vm.$emit('update:modelValue', 'customer')
    await new DOMWrapper(document.body).get('[data-function-confirm]').trigger('click'); await flushPromises()
    expect(sourceButton(editor, 'confirm-sync-source').attributes('disabled')).toBeUndefined()
    await sourceButton(editor, 'confirm-sync-source').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false); expect(f.sessions).toHaveLength(1)
    expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    const reopened = f.sessions[0]!
    expect((await reopened.loadSourceInputFields('M1')).rows).toContainEqual(expect.objectContaining({
      Name: 'newArg', ValueFun: '{"Type":"GetInputParam","ParamName":"customer"}', IsOutput: 0,
    }))
    await reopened.loadDefinition()
    const view = resolveDataViewKey('A@Orders@shared', reopened.definitionDataSet!)!
    expect((await view.loadFromServer({context: {customer: 'C10'}})).success).toBe(true)
    expect(view.rows[0]?.['rowid']).toBe('RESULT')
    expect(f.requests.map(request => request.data).filter(isRecord).flatMap(data => Array.isArray(data['Table']) ? data['Table'].filter(isRecord) : [])
      .filter(table => table['Name'] === 'Orders').at(-1)?.['inputParams']).toContainEqual({Name: 'newArg', Value: 'C10'})
    expect(f.fileWrites).toHaveLength(0)
  }, 10_000)

  it.each([false, true])('maps a changed replacement contract through standard views and reopens it (lost=%s)', async lost => {
    const source = {type: 'databaseView' as const, id: 'RESOURCE', name: 'NextView', description: '替换来源', dbid: 'DB2', databaseName: 'new', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly: true, deferDefinition: true, formalProjection: {kind:'model'}, allowSourceEdit: true, allowFieldEdit: true,
      editableFieldProperties: ['FieldType'], sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}], businessRows: {Orders: [{rowid: 42}]},
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '数据库视图', MetaName: source.name, description: source.description, DbId: source.dbid, DbName: source.databaseName,
        JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: [{...field, Name: 'nextId', FieldType: 'int'}]})}})
    const bootstrap = await f.open('A', {deferDefinition: true}); bootstrap.dispose()
    const config = JSON.parse(f.stored.get('A')!)
    config.tables.OrdersAlias.views.shared.fieldProjection = [{fieldId: 'F1', source: 'resource', resourceFieldId: 'F1', resourceField: 'rowid', viewField: 'rowid', type: 'varchar',
      label: 'ID', output: true, primaryKey: true, expression: '', value: '', valueFunction: '', group: 0, distinct: false, sortOrder: 0, sortDirection: null}]
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const active = f.sessions.at(-1)!, editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor); await chooseBound(editor, '来源类型', 'databaseView')
    await previewSource(editor, active.metadataDataSet)
    vi.spyOn(active.getModelSourceEdit('M1'), 'mapField').mockRejectedValueOnce(new Error('映射读取失败'))
    await chooseBound(editor, '来源字段 rowid', 'nextId')
    expect(sourcePreviewDom().text()).toContain('映射读取失败')
    expect(editor.findAllComponents(FieldSelect).find(field => field.props('label') === '来源字段 rowid')!.getComponent(ElSelect).props('modelValue')).toBe('rowid')
    let release = () => {}
    const waiting = new Promise<void>(resolve => {release = resolve}), originalRead = active.previewRemoteViews.bind(active)
    vi.spyOn(active, 'previewRemoteViews').mockImplementationOnce(async () => {await waiting; return originalRead()})
    await chooseBound(editor, '来源字段 rowid', 'nextId')
    expect(active.getModelSourceEdit('M1').getState().status).toBe('previewing')
    expect(sourceButton(editor, 'replace-source').attributes('disabled')).toBeDefined()
    expect(sourceButton(editor, 'cancel-create').attributes('disabled')).toBeDefined()
    release(); await flushPromises()
    expect(sourcePreviewDom().text()).toContain('将同步以下命名视图的字段合同')
    const checkbox = editor.findAllComponents(FieldCheckbox).find(field => field.props('label') === '确认字段 rowid')!
    expect(checkbox.vm.$.vnode.props?.['modelValue']).toBeUndefined()
    await checkbox.get('input[type="checkbox"]').setValue(true); await flushPromises()
    if (lost) f.loseNextFileResponse()
    expect(sourceButton(editor, 'replace-source').attributes('disabled')).toBeUndefined()
    await sourceButton(editor, 'replace-source').trigger('click'); await flushPromises()
    if (lost) {
      expect(active.getModelSourceEdit('M1').getState().status).toBe('configuration')
      expect(instance.isDirty).toBe(true)
      await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    }
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1); expect(instance.isDirty).toBe(false)
    const reopened = f.sessions.at(-1)!, fields = await reopened.loadModelFields('M1')
    expect(fields.rows).toContainEqual(expect.objectContaining({rowid: 'F1', Name: 'nextId', AsName: 'rowid', FieldType: 'int'}))
    await reopened.loadDefinition()
    const view = resolveDataViewKey('A@Orders@shared', reopened.definitionDataSet!)!
    expect(view.primaryKey).toBe('rowid'); expect(view.columns.find(column => column.name === 'rowid')?.type).toBe('int')
    expect((await view.loadFromServer()).success).toBe(true); expect(view.rows[0]?.['rowid']).toBe(42)
  }, 20_000)

  it.each([false, true])('confirms source type changes and named projections through standard fields, recovering a lost file receipt=%s', async lost => {
    const source = {type: 'databaseView' as const, id: 'RESOURCE', name: 'OrderSource', description: '当前来源', dbid: 'DB', databaseName: 'old-database', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly: true, deferDefinition: true, formalProjection: {kind:'model'}, allowSourceEdit: true,
      editableFieldProperties: ['FieldType'], sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}], businessRows: {Orders: [{rowid: 42}]},
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '数据库视图', MetaName: source.name, description: source.description, DbId: 'DB', DbName: source.databaseName,
        JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: [{...field, FieldType: 'int'}]})}})
    f.setModelValues({Type: '数据库视图'})
    const bootstrap = await f.open('A', {deferDefinition: true}); bootstrap.dispose()
    const config = JSON.parse(f.stored.get('A')!)
    config.tables.OrdersAlias.views.shared.fieldProjection = [{fieldId: 'F1', source: 'resource', resourceFieldId: 'F1', resourceField: 'rowid', viewField: 'rowid', type: 'varchar',
      label: 'ID', output: true, primaryKey: true, expression: '', value: '', valueFunction: '', group: 0, distinct: false, sortOrder: 0, sortDirection: null}]
    f.stored.set('A', JSON.stringify(config))
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const active = f.sessions.at(-1)!
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    expect(sourcePreviewDom().text()).toContain('将同步以下命名视图的字段合同')
    const projected = editor.findAllComponents(RendererTable).map(table => resolveDataViewKey(table.props('dataViewKey'), active.metadataDataSet))
      .find(view => view?.columns.some(column => column.name === 'fieldId') && view.columns.some(column => column.name === 'before'))!
    expect(projected.rows).toContainEqual(expect.objectContaining({tableName: 'OrdersAlias', viewId: 'shared', fieldId: 'F1'}))
    const checkbox = editor.findAllComponents(FieldCheckbox).find(field => field.props('label') === '确认字段 rowid')!
    expect(checkbox.vm.$.vnode.props?.['modelValue']).toBeUndefined()
    expect(sourceButton(editor, 'confirm-sync-source').attributes('disabled')).toBeDefined()
    await checkbox.get('input[type="checkbox"]').setValue(true); await flushPromises()
    expect(active.getModelSourceEdit('M1').getState().preview?.contractChanges[0]?.accepted).toBe(true)
    await sourceButton(editor, 'cancel-create').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(0)
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    const confirm = editor.findAllComponents(FieldCheckbox).find(field => field.props('label') === '确认字段 rowid')!
    expect((confirm.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(false)
    await confirm.get('input[type="checkbox"]').setValue(true); await flushPromises()
    if (lost) f.loseNextFileResponse()
    await sourceButton(editor, 'confirm-sync-source').trigger('click'); await flushPromises()
    if (lost) {
      expect(sourcePreviewDom().text()).toContain('数据库定义已确认')
      expect(active.getModelSourceEdit('M1').getState().status).toBe('configuration')
      expect(instance.isDirty).toBe(true)
      expect(editor.props('disabled')).toBe(false)
      expect(sourceButton(editor, 'verify-create').attributes('disabled')).toBeUndefined()
      await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    }
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
    expect(active.metadataDataSet.destroyed).toBe(false)
    const reopened = f.sessions.at(-1)!; await reopened.loadDefinition()
    const view = resolveDataViewKey('A@Orders@shared', reopened.definitionDataSet!)!
    expect(view.columns.find(column => column.name === 'rowid')?.type).toBe('int')
    expect((await view.loadFromServer()).success).toBe(true)
    expect(view.rows[0]?.['rowid']).toBe(42); expect(f.fileWrites).toHaveLength(1)
    expect(reopened).toBe(active)
    const independent = await f.open('A'); await independent.loadDefinition()
    expect(resolveDataViewKey('A@Orders@shared', independent.definitionDataSet!)?.columns.find(column => column.name === 'rowid')?.type).toBe('int')
  }, 10_000)

  it.each([false, true])('keeps a newly introduced source primary pending until its receipt is confirmed through bound standard views and independently reopens it (lost=%s)', async lost => {
    const source = {type: 'databaseView' as const, id: 'RESOURCE', name: 'OrderSource', description: '当前来源', dbid: 'DB', databaseName: 'old-database', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly: true, deferDefinition: true, formalProjection: {kind:'model'}, allowSourceEdit: true, allowFieldAdd: true, allowDelete: true,
      sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}], businessRows: {Orders: [{newKey: 73}]},
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '数据库视图', MetaName: source.name, description: source.description, DbId: 'DB', DbName: source.databaseName,
        JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: [{...field, Name: 'newKey', FieldType: 'int', IsOutput: 0}]})}})
    f.setModelValues({Type: '数据库视图', PrimaryKeyFields: 'rowid'})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const active = f.sessions.at(-1)!, editor = wrapper.getComponent(DataSpaceModelSource)
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    const bound = editor.findAllComponents(RendererTable).map(table => resolveDataViewKey(table.props('dataViewKey'), active.metadataDataSet))
    expect(bound.find(view => view?.columns.some(column => column.name === 'property'))?.rows)
      .toContainEqual(expect.objectContaining({id: 'PrimaryKeyFields', property: '主键字段', before: 'rowid', after: 'newKey'}))
    expect(sourcePreviewDom().text()).toContain('作为主键并参与输出')
    await sourceButton(editor, 'cancel-create').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(0); expect(instance.isDirty).toBe(false)
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    expect(sourceButton(editor, 'confirm-sync-source').attributes('disabled')).toBeUndefined()
    if (lost) f.loseNextResponse()
    await sourceButton(editor, 'confirm-sync-source').trigger('click'); await flushPromises()
    if (lost) {
      expect(instance.isDirty).toBe(true); expect(writes(f)).toHaveLength(1)
      await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    }
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false); expect(active.metadataDataSet.destroyed).toBe(false)
    if (lost) {
      expect(active.getModelSourceEdit('M1').getState().status).toBe('idle')
      expect(f.fileWrites).toHaveLength(0)
      const independent = await f.open('A')
      expect(independent.getModelEdit('M1').read().fields.find(item => item.name === 'PrimaryKeyFields')?.value).toBe('newKey')
      expect((await independent.loadModelFields('M1')).rows).toContainEqual(expect.objectContaining({Name: 'newKey', IsPKey: 1}))
      return
    }
    const reopened = f.sessions.at(-1)!; await reopened.loadDefinition()
    const view = resolveDataViewKey('A@Orders@shared', reopened.definitionDataSet!)!
    expect(view.primaryKey).toBe('newKey'); expect(view.columns.some(column => column.name === 'rowid')).toBe(false)
    expect((await view.loadFromServer()).success).toBe(true); expect(view.rows[0]?.['newKey']).toBe(73)
    expect(f.created.get('Base_DataModel_Field')?.filter(row => row['Name'] === 'newKey')).toHaveLength(1)
    expect(reopened).toBe(active)
    const independent = await f.open('A'); await independent.loadDefinition()
    expect(resolveDataViewKey('A@Orders@shared', independent.definitionDataSet!)?.primaryKey).toBe('newKey')
  }, 10_000)

  it.each([false, true])('previews the bound source through standard views, cancels without writes and synchronizes explicitly (overview=%s)', async overviewOnly => {
    const source = {type: 'table' as const, id: 'CURRENT', name: 'OrderSource', description: '当前来源', dbid: 'DB', databaseName: 'old-database', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly, allowSourceEdit: true, allowFieldAdd: true, allowDelete: true,
      sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}, {...field, rowid: 'F2', dataModelId: 'M1', Name: 'obsolete', IsPKey: 0, IsOutput: 0}],
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '数据库表', MetaName: source.name, description: source.description, DbId: 'DB', DbName: source.databaseName, JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [field, {...field, Name: 'fresh', IsPKey: 0, IsOutput: 0}]})}})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    expect(sourcePreviewDom().text()).toContain('来源字段同步预览')
    expect(sourcePreviewDom().text()).toContain('obsolete')
    expect(sourcePreviewDom().text()).toContain('fresh')
    expect(sourcePreviewDom().text()).not.toContain('引入为输出字段')
    const differences = editor.findAllComponents(RendererTable).map(table => resolveDataViewKey(table.props('dataViewKey'), f.sessions[0]!.metadataDataSet))
      .find(view => view?.columns.some(column => column.name === 'result'))!
    expect(differences.rows).toContainEqual(expect.objectContaining({name: 'obsolete'}))
    expect(writes(f)).toHaveLength(0); expect(instance.isDirty).toBe(true)
    await sourceButton(editor, 'cancel-create').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    await sourceButton(editor, 'confirm-sync-source').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
    expect(f.sessions).toHaveLength(1)
    expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    const fields = await f.sessions.at(-1)!.loadModelFields('M1')
    expect(fields.rows.some(row => row['Name'] === 'fresh')).toBe(true)
    expect(fields.rows.some(row => row['rowid'] === 'F2')).toBe(false)
    expect(f.modelRow().MetaName).toBe('OrderSource')
    if (overviewOnly) for (const name of ['Base_DataModel_Field', 'Base_DataModel_Relation']) {
      expect(f.sessions.at(-1)!.metadataDataSet.getView(name)?.requestState).toBe(name === 'Base_DataModel_Relation' ? RequestState.Loaded : RequestState.Idle)
    }
  })

  it('retries only the visible field read after a confirmed source save without replaying the write', async () => {
    const source = {type: 'table' as const, id: 'CURRENT', name: 'OrderSource', description: '当前来源', dbid: 'DB', databaseName: 'old-database', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'rowid', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly: true, allowSourceEdit: true, allowFieldAdd: true, sourceFields: [{...field, rowid: 'F1', dataModelId: 'M1'}],
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '数据库表', MetaName: source.name, description: source.description, DbId: 'DB', DbName: source.databaseName,
        JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: [field, {...field, Name: 'fresh', IsPKey: 0, IsOutput: 0}]})}})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const session = f.sessions[0]!, editor = wrapper.getComponent(DataSpaceModelSource)
    const fields = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    await sourceButton(editor, 'sync-source').trigger('click'); await flushPromises()
    const reading = vi.spyOn(fields, 'loadFromServer').mockRejectedValueOnce(new Error('当前字段读取暂不可用'))
    await sourceButton(editor, 'confirm-sync-source').trigger('click'); await flushPromises()
    expect(f.sessions).toHaveLength(1); expect(session.metadataDataSet.destroyed).toBe(false)
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
    expect(session.getModelSourceEdit('M1').getState().status).toBe('idle')
    await openModelFieldsTab(wrapper)
    expect(wrapper.text()).toContain('当前字段读取暂不可用')
    expect(reading).toHaveBeenCalledTimes(1)
    const retry = wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '重新读取模型字段')!
    await retry.trigger('click'); await flushPromises()
    expect(reading).toHaveBeenCalledTimes(2)
    expect(fields.requestState).toBe(RequestState.Loaded)
    expect(fields.rows).toContainEqual(expect.objectContaining({Name: 'fresh', IsOutput: 0}))
    expect(fields.rows).toContainEqual(expect.objectContaining({rowid: 'F1', description: 'ID'}))
    expect(wrapper.text()).not.toContain('当前字段读取暂不可用')
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
  })

  it.each([false, true])('replaces a compatible model source and retains an unconfirmed replacement: lost=%s', async lost => {
    const source = {type: 'dict' as const, id: 'NEXT', name: 'NextChoices', description: '新字典', dbid: '', databaseName: '', providerId: ''}
    const f = fixture({allowSourceEdit: true, sourceFields: [], modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'NEXT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: []}),
    }})
    f.setModelValues({Type: '字典'})
    const {wrapper, instance, dynamic} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    await flushPromises()
    await previewSource(editor, f.sessions[0]!.metadataDataSet)
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
    await select(wrapper, 'Customers'); expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    if (lost) f.loseNextResponse()
    await sourceButton(editor, 'replace-source').trigger('click'); await flushPromises()
    if (lost) {
      expect(instance.isDirty).toBe(true)
      expect(sourceButton(editor, 'verify-create').attributes('disabled')).toBeUndefined()
      expect(sourceButton(editor, 'verify-create').text()).toBe('核验原来源批次（保留本地修改）')
      expect(sourcePreviewDom().element.contains(sourceButton(editor, 'verify-create').element)).toBe(true)
      await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    }
    expect(f.modelRow().MetaName).toBe('NextChoices'); expect(f.modelRow().Name).toBe('Orders')
    expect(f.sessions).toHaveLength(1)
    expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
    if (lost) {
      expect(instance.isDirty).toBe(false)
      expect(f.sessions[0]!.getModelSourceEdit('M1').getState().status).toBe('idle')
      const independent = await f.open('A')
      expect(independent.metadataDataSet.getView('Base_DataModel')!.rows).toContainEqual(expect.objectContaining({rowid: 'M1', MetaName: 'NextChoices'}))
      return
    }
    expect(wrapper.text()).not.toContain('模型注册名或来源身份已变化')
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeDefined()
    expect(instance.isDirty).toBe(false)
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', '替换来源后的连续编辑')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(instance.isDirty, wrapper.text()).toBe(false)
    expect(f.modelRow()).toMatchObject({MetaName: 'NextChoices', description: '替换来源后的连续编辑'})
    expect(writes(f)).toHaveLength(2)
  })

  it('keeps source recovery pending when the confirmed replacement rereads a different formal result', async () => {
    const source = {type: 'dict' as const, id: 'NEXT', name: 'NextChoices', description: '新字典', dbid: '', databaseName: '', providerId: ''}
    const f = fixture({allowSourceEdit: true, sourceFields: [], modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'NEXT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: []}),
    }})
    f.setModelValues({Type: '字典'})
    const {wrapper, instance} = await page()
    await select(wrapper, 'Orders')
    const editor = wrapper.getComponent(DataSpaceModelSource), original = f.sessions[0]!
    await openSourcePicker(editor); await previewSource(editor, original.metadataDataSet)
    afterMetadataSave(f, () => f.failNextModelRead())
    await sourceButton(editor, 'replace-source').trigger('click'); await flushPromises()
    expect(original.getModelSourceEdit('M1').getState().status).toBe('readback')
    f.setModelValues({description: '正式描述另有修改'})
    await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    expect(sourcePreviewDom().text()).toContain('正式记录与预览不同')
    expect(editor.findAllComponents(RendererButton).some(button => button.attributes('data-action') === 'accept-create')).toBe(false)
    expect(sourceButton(editor, 'verify-create').text()).toBe('核验原来源批次（保留本地修改）')
    expect(f.sessions).toHaveLength(1)
    expect(original.metadataDataSet.destroyed).toBe(false)
    expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    expect(sourcePreviewDom().text()).toContain('正式记录与预览不同')
    expect(instance.isDirty).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  })

  it.each([false, true])('creates from the directory pending node and protects an unknown receipt: lost=%s', async lost => {
    const source = {type: 'dict' as const, id: 'DICT', name: 'Choices', description: '候选', dbid: '', databaseName: '', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'id', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({allowModelAdd: true, allowFieldAdd: true, modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'DICT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [field, {...field, Name: 'label', description: '名称', IsPKey: 0}]}),
    }})
    const {wrapper, instance, dynamic} = await page()
    await createDirectoryNode(wrapper)
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    const table = editor.getComponent(RendererTable)
    const view = resolveDataViewKey(table.props('dataViewKey'), f.sessions[0]!.metadataDataSet)!
    table.getComponent(SourceTable).vm.$emit('current-change', view.rows[0]); await flushPromises()
    expect(writes(f)).toHaveLength(0)
    await select(wrapper, 'Orders'); expect(wrapper.get('.design-detail h2').text()).toBe('待配置模型')
    if (lost) f.loseNextResponse()
    await sourceButton(editor, 'preview-source').trigger('click'); await flushPromises()
    if (lost) {
      expect(instance.isDirty).toBe(true)
      expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
      expect(sourceButton(editor, 'verify-create').text()).toBe('核验原模型及字段批次（保留本地修改）')
      expect(sourcePreviewDom().text()).toContain('并保留模型与字段本地修改')
      expect(sourceButton(editor, 'create-model').attributes('disabled')).toBeDefined()
      expect(sourceTypeDisabled(editor)).toBe(true)
      expect(editor.findAllComponents(FieldText).find(field => field.props('field') === 'name' && field.find('input').exists())!.get('input').attributes('disabled')).toBeDefined()
      await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    }
    if (lost) {
      const owner = f.sessions[0]!.getModelCreate()
      const modelId = owner.getState().modelId
        ?? f.created.get('Base_DataModel')?.find(row => row['Name'] === 'Choices')?.['rowid']
      if (typeof modelId !== 'string') throw new Error('missing recovered model identity')
      expect(owner.getState()).toMatchObject({status: 'idle', pending: false})
      expect(wrapper.get('.design-detail h2').text()).toBe('Choices')
      expect(instance.isDirty).toBe(false)
      expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
      const reopened = await f.open('A')
      expect(reopened.metadataDataSet.getView('Base_DataModel')!.rows).toContainEqual(expect.objectContaining({rowid: modelId, Name: 'Choices'}))
      expect((await reopened.loadModelFields(modelId)).rows).toHaveLength(2)
      expect(reopened.definitionDataSet?.layout?.modelPositions?.[modelId]).toEqual({x: 770, y: 90})
      return
    }
    expect(wrapper.get('.design-detail h2').text()).toBe('Choices')
    expect(wrapper.text()).toContain('模型（3）'); expect(instance.isDirty).toBe(false)
    expect(f.created.get('Base_DataModel')?.[0]).toMatchObject({Name: 'Choices', MetaName: 'Choices'})
    const createdModelId = String(f.created.get('Base_DataModel')?.[0]?.['rowid'])
    expect(createdFieldCountLabel(wrapper, createdModelId)).toBe('字段（2）')
    expect(f.created.get('Base_DataModel_Field')?.filter(row => row['dataModelId'] === createdModelId)).toHaveLength(2)
    expect(JSON.stringify(writes(f))).not.toContain('ModelSourceControls_')
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    const reopened = await f.open('A'), id = f.created.get('Base_DataModel')?.[0]?.['rowid'] as string
    expect(reopened.definitionDataSet?.layout?.modelPositions?.[id]).toBeDefined()
    expect(Object.keys(reopened.definitionDataSet?.layout?.unboundNodes ?? {})).toEqual([])
  })

  it('refreshes the displayed full field directory through the successful created-model page path', async () => {
    const source = {type: 'dict' as const, id: 'DICT', name: 'Choices', description: '候选', dbid: '', databaseName: '', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'id', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const sourceFields = ['F1', 'F3', 'F4'].map((rowid, index) => ({rowid, dataSetId: 'A', dataModelId: index === 2 ? 'M2' : 'M1',
      Name: index === 1 ? 'existing' : 'rowid', IsPKey: index === 1 ? 0 : 1, IsOutput: 1,
      type: 'dataModel', FieldType: 'varchar', ValueFun: ''}))
    const f = fixture({allowModelAdd: true, allowFieldAdd: true, sourceFields, modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'DICT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [field, {...field, Name: 'label', description: '名称', IsPKey: 0}]}),
    }})
    const {wrapper, instance} = await page()
    const session = f.sessions[0]!, directory = session.metadataDataSet.getView('Base_DataModel_Field', 'default')!
    expect(directory.requestState).toBe(RequestState.Loaded)
    expect(directory.rows).toHaveLength(3)
    directory.pageSize = 2
    const requestStart = f.requests.length

    await createDirectoryNode(wrapper)
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    const table = editor.getComponent(RendererTable)
    const candidates = resolveDataViewKey(table.props('dataViewKey'), session.metadataDataSet)!
    table.getComponent(SourceTable).vm.$emit('current-change', candidates.rows[0]); await flushPromises()
    await select(wrapper, 'Orders')
    await sourceButton(editor, 'preview-source').trigger('click'); await flushPromises()

    const created = f.created.get('Base_DataModel')?.[0]
    expect(created).toMatchObject({Name: 'Choices', MetaName: 'Choices'})
    const modelId = String(created?.['rowid'])
    expect(createdFieldCountLabel(wrapper, modelId), JSON.stringify({state: directory.requestState, total: directory.total,
      rows: directory.rows.map(row => ({rowid: row['rowid'], dataModelId: row['dataModelId']})), refreshPending: directory.refreshPending,
      defaultReads: defaultFieldDirectoryReads(f, requestStart).map(request => request.data)})).toBe('字段（2）')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(1)
    expect(f.created.get('Base_DataModel_Field')?.filter(row => row['dataModelId'] === modelId)).toHaveLength(2)

    const directoryReads = defaultFieldDirectoryReads(f, requestStart)
    expect(directoryReads.map(request => isRecord(request.data) && isRecord(request.data['PageParam'])
      ? request.data['PageParam']['index'] : undefined)).toEqual([1, 2, 3])
    expect(directory.rows.filter(row => row['dataModelId'] === modelId)).toHaveLength(2)
  })

  it('keeps the default field directory lazy when creation starts from an untouched Idle directory', async () => {
    const source = {type: 'dict' as const, id: 'DICT', name: 'Choices', description: '候选', dbid: '', databaseName: '', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'id', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({overviewOnly: true, allowModelAdd: true, allowFieldAdd: true, modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'DICT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [field, {...field, Name: 'label', description: '名称', IsPKey: 0}]}),
    }})
    const {wrapper} = await page()
    const directory = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!
    expect(directory.requestState).toBe(RequestState.Idle)
    const requestStart = f.requests.length
    const modelId = await createDictionaryModelFromDirectory(wrapper, f)

    expect(directory.requestState).toBe(RequestState.Idle)
    expect(directory.rows).toEqual([])
    expect(defaultFieldDirectoryReads(f, requestStart)).toEqual([])
    expect(createdFieldCountLabel(wrapper, modelId)).toBe('字段（未加载）')
    expect(f.created.get('Base_DataModel_Field')?.filter(row => row['dataModelId'] === modelId)).toHaveLength(2)
    expect(writes(f)).toHaveLength(1)
  })

  it('defers a loaded field directory refresh across a draft and updates after its cancellation', async () => {
    const source = {type: 'dict' as const, id: 'DICT', name: 'Choices', description: '候选', dbid: '', databaseName: '', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'id', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({allowModelAdd: true, allowFieldAdd: true, modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'DICT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [field, {...field, Name: 'label', description: '名称', IsPKey: 0}]}),
    }})
    const {wrapper} = await page()
    const directory = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!
    expect(directory.requestState).toBe(RequestState.Loaded)
    const requestRefresh = DataView.prototype.requestRefresh
    let staged = false
    vi.spyOn(DataView.prototype, 'requestRefresh').mockImplementation(async function (this: DataView, ...args) {
      if (this === directory && !staged) {
        staged = true
        const release = f.holdNextQuery()
        const pending = requestRefresh.apply(this, args)
        directory.updateEditingValue('F1', 'ValueFun', 'unrelated draft')
        release()
        return pending
      }
      return requestRefresh.apply(this, args)
    })
    const modelId = await createDictionaryModelFromDirectory(wrapper, f)

    expect(directory.refreshPending).toBe(true)
    expect(createdFieldCountLabel(wrapper, modelId)).toBe('字段（待更新）')
    expect(directory.getEditingRow('F1')?.['ValueFun']).toBe('unrelated draft')
    expect(directory.rows.some(row => row['dataModelId'] === modelId)).toBe(false)
    expect(writes(f)).toHaveLength(1)
    directory.discardEditingRows()
    await vi.waitFor(() => expect(directory.rows.filter(row => row['dataModelId'] === modelId)).toHaveLength(2))
    expect(directory.refreshPending).toBe(false)
    expect(createdFieldCountLabel(wrapper, modelId)).toBe('字段（2）')
    expect(writes(f)).toHaveLength(1)
  })

  it('keeps confirmed model creation and layout success when the directory refresh fails', async () => {
    const source = {type: 'dict' as const, id: 'DICT', name: 'Choices', description: '候选', dbid: '', databaseName: '', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'id', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const f = fixture({allowModelAdd: true, allowFieldAdd: true, modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'DICT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [field, {...field, Name: 'label', description: '名称', IsPKey: 0}]}),
    }})
    const {wrapper, instance} = await page()
    const directory = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!
    const loadFromServer = DataView.prototype.loadFromServer
    let directoryReadFailed = false, directoryReadCalls = 0
    vi.spyOn(DataView.prototype, 'loadFromServer').mockImplementation(async function (this: DataView, ...args) {
      if (this === directory) {
        directoryReadCalls++
        if (!directoryReadFailed) {directoryReadFailed = true; f.failNextFieldRead()}
      }
      return loadFromServer.apply(this, args)
    })
    const modelId = await createDictionaryModelFromDirectory(wrapper, f)

    expect(directoryReadFailed).toBe(true)
    expect(directoryReadCalls).toBe(1)
    expect(directory.requestState).toBe(RequestState.Failed)
    expect(directory.loadingError?.message).toContain('field read unavailable')
    expect(createdFieldCountLabel(wrapper, modelId)).toBe('字段（读取失败）')
    expect(f.created.get('Base_DataModel')?.filter(row => row['rowid'] === modelId)).toHaveLength(1)
    expect(f.created.get('Base_DataModel_Field')?.filter(row => row['dataModelId'] === modelId)).toHaveLength(2)
    expect(writes(f)).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(1)
    expect(instance.isDirty).toBe(false)
  })

  it('explicitly discards confirmed create drafts through the bound UI and finishes layout without replay', async () => {
    const source = {type: 'dict' as const, id: 'DICT', name: 'Choices', description: '候选', dbid: '', databaseName: '', providerId: ''}
    const f = fixture({allowModelAdd: true, allowFieldAdd: true, modelSources: {
      query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '字典', MetaName: source.name, description: source.description, DbId: 'DICT', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: []}),
    }})
    const {wrapper, instance} = await page()
    await createDirectoryNode(wrapper)
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    const table = editor.getComponent(RendererTable)
    const view = resolveDataViewKey(table.props('dataViewKey'), f.sessions[0]!.metadataDataSet)!
    table.getComponent(SourceTable).vm.$emit('current-change', view.rows[0]); await flushPromises()
    await select(wrapper, 'Orders')
    afterMetadataSave(f, () => f.failNextFieldRead())
    await sourceButton(editor, 'preview-source').trigger('click'); await flushPromises()
    expect(sourceButton(editor, 'verify-create').text()).toBe('核验原模型及字段批次（保留本地修改）')
    const session = f.sessions[0]!, owner = session.getModelCreate(), modelId = owner.getState().modelId!
    const models = session.metadataDataSet.getView('Base_DataModel', 'default')!
    expect(owner.getState()).toMatchObject({status: 'readback', pending: true, modelId})
    const load = models.loadFromServer.bind(models)
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const loaded = vi.fn()
    vi.spyOn(models, 'loadFromServer').mockImplementationOnce(async options => {
      const result = await load(options)
      loaded(); await gate; return result
    })
    await sourceButton(editor, 'verify-create').trigger('click')
    await vi.waitFor(() => expect(loaded).toHaveBeenCalledTimes(1))
    models.updateEditingValue(modelId, 'description', 'late description')
    release(); await flushPromises()
    expect(owner.getState()).toMatchObject({status: 'readback', pending: true, modelId})
    expect(models.getEditingRow(modelId)?.['description']).toBe('late description')
    expect(sourcePreviewDom().text()).toContain('后续本地修改')
    expect(sourceButton(editor, 'discard-confirmed-create-edits').text()).toBe('放弃模型及字段后续修改并继续核验')

    await sourceButton(editor, 'discard-confirmed-create-edits').trigger('click'); await flushPromises()
    expect(wrapper.get('.design-detail h2').text()).toBe('Choices')
    expect(owner.getState().pending).toBe(false)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(1)
    expect(instance.isDirty).toBe(false)
  })

  it.each(['model-only', 'absent', 'orphan-fields'] as const)('keeps an unknown creation pending without binding or replaying when readback is %s', async result => {
    const source = {type: 'table' as const, id: 'NEW', name: 'Recovered', description: '恢复来源', dbid: 'DB', databaseName: 'database', providerId: ''}
    const field = {type: 'dataModel' as const, Name: 'id', description: 'ID', FieldType: 'varchar', IsPKey: 1, IsOutput: 1,
      AsName: '', ValueFun: '', Expression: '', allowAIAdd: 0, OrderType: '', Order: 0, Group: 0}
    const options: Parameters<typeof dataSpacePageFixture>[0] = {overviewOnly: true, deferDefinition: true,
      allowModelAdd: true, allowFieldAdd: true, sourceFields: [], businessRows: {Recovered: [{rowid: 'R1', id: 'R1', title: '恢复后数据'}]},
      omitFieldWrite: result === 'model-only', omitFieldReceipt: result === 'model-only',
      modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source, model: {
        Type: '数据库表', MetaName: source.name, description: source.description, DbId: 'DB', DbName: 'database', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''},
        fields: [field, {...field, Name: 'title', IsPKey: 0}]}),
    }}
    const f = fixture(options), {wrapper, instance} = await page()
    const before = f.stored.get('A')
    await createDirectoryNode(wrapper)
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    f.loseNextResponse()
    await previewSource(editor, f.sessions[0]!.metadataDataSet)
    expect(writes(f)).toHaveLength(1)
    const modelId = String(f.created.get('Base_DataModel')![0]!['rowid'])
    if (result !== 'model-only') f.created.delete('Base_DataModel')
    if (result === 'absent') f.created.delete('Base_DataModel_Field')
    await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    expect(editor.text()).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(f.sessions[0]!.getModelCreate().getState()).toMatchObject({status: 'unknown', modelId, canAbandonNotApplied: false})
    expect(f.created.get('Base_DataModel') ?? []).toHaveLength(result === 'model-only' ? 1 : 0)
    expect(f.created.get('Base_DataModel_Field') ?? []).toHaveLength(result === 'orphan-fields' ? 2 : 0)
    expect(f.sessions[0]!.hasPendingModelCreate()).toBe(true)
    expect(editor.emitted('created')).toBeUndefined()
    expect(wrapper.get('.design-detail h2').text()).toBe('待配置模型')
    expect(instance.isDirty).toBe(true)
    expect(f.fileWrites).toHaveLength(0); expect(f.stored.get('A')).toBe(before)
    await sourceButton(editor, 'verify-create').trigger('click'); await flushPromises()
    expect(f.sessions[0]!.hasPendingModelCreate()).toBe(true)
    expect(writes(f)).toHaveLength(1); expect(f.fileWrites).toHaveLength(0)
  }, 10000)

  it.each(['confirm','cancel'])('从原目录明确选中文件日志后先显示字段，只有确认才提交 %s',async mode=>{
    const target='36B01771C627B9BF5CD493DC75B996A1'
    const sample=readbackFixture('Base_ImportData_log',['rowid','batch_id','type','import_status','uploadFileName'])
    const f=fixture({allowModelAdd:true,allowFieldAdd:true,modelSources:sample.reader})
    const {wrapper}=await page(`?scenarioId=${target}`)
    await createDirectoryNode(wrapper)
    const editor=wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    await previewSource(editor,f.sessions[0]!.metadataDataSet)
    expect(writes(f)).toHaveLength(0)
    expect(sourcePreviewDom().text()).toContain('Excel 文件日志')
    expect(f.sessions[0]!.getModelCreate().getState().preview?.prepared.fields.map(field=>field.Name)).not.toContain('internal')
    if(mode==='confirm'){
      await sourceButton(editor,'create-model').trigger('click')
      await flushPromises()
      expect(writes(f)).toHaveLength(1)
      expect(editor.emitted('created')).toEqual([[f.created.get('Base_DataModel')?.[0]?.['rowid']]])
      expect(f.created.get('Base_DataModel_Field')?.map(field=>field['Name'])).toEqual(['rowid','batch_id','type','import_status','uploadFileName'])
      return
    }
    await sourceButton(editor,'cancel-create').trigger('click')
    await flushPromises()
    expect(writes(f)).toHaveLength(0)
    expect(f.sessions[0]!.getModelCreate().getState().preview).toBeNull()
  })

  it('cancels a source preview without saving and invalidates it when filters change', async () => {
    const source = {type: 'dict' as const, id: 'D', name: 'Choices', description: '', dbid: '', databaseName: '', providerId: ''}
    const f = fixture({modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => ({source,
      model: {Type: '字典', MetaName: 'Choices', description: '', DbId: 'D', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: []})}})
    const {wrapper, instance} = await page(); await createDirectoryNode(wrapper)
    expect(instance.isDirty).toBe(true)
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    await flushPromises()
    await previewSource(editor, f.sessions[0]!.metadataDataSet)
    expect(instance.isDirty).toBe(true)
    for (const name of ['', 'Orders']) {
      await writeBound(editor, 'name', name)
      expect(editor.findAllComponents(FieldText).find(field => field.props('field') === 'name' && field.find('input').exists())!.get('input').element.value).toBe(name)
      expect(sourceButton(editor, 'create-model').attributes('disabled')).toBeDefined()
      expect(sourcePreviewDom().text()).toContain('模型注册名')
    }
    await writeBound(editor, 'name', 'BusinessChoices')
    expect(sourceButton(editor, 'create-model').attributes('disabled')).toBeUndefined()
    await openSourcePicker(editor)
    await writeBound(editor, 'keyword', 'different')
    expect(editor.find('[data-source-preview]').exists()).toBe(false)
    expect(instance.isDirty).toBe(true)
    await sourceButton(editor, 'cancel-source-dialog').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await cancelDirectoryNode(wrapper)
    expect(instance.isDirty).toBe(false)
    await select(wrapper, 'Orders')
    expect(wrapper.get('.design-detail h2').text()).toBe('Orders')
    expect(f.sessions[0]!.getModelCreate().getState().preview).toBeNull()
    expect(writes(f)).toHaveLength(0)
  })

  it.each(['table', 'databaseView'] as const)('restores the source database display and stable selection for %s', async type => {
    const source = {type, id: 'S', name: 'Orders', description: '', dbid: 'STABLE_DB_ID', databaseName: '', providerId: ''}
    const query = vi.fn(async () => ({rows: [source, {...source, id: 'NAMED', name: 'Named', databaseName: '业务库'},
      {...source, id: 'EMPTY', name: 'Empty', dbid: ''}], total: 25}))
    const f = fixture({modelSources: {query, prepare: async () => {throw new Error('not submitting')}}})
    const session = await f.open('A'), editor = await sourceEditor(session, true); wrappers.push(editor)
    if (type === 'databaseView') await new DOMWrapper(document.body).findAll('[role="tab"]')[5]!.trigger('click')
    await flushPromises()
    const table = editor.getComponent(RendererTable), view = resolveDataViewKey(table.props('dataViewKey'), session.metadataDataSet)!
    const rows = new DOMWrapper(document.body).get('.el-dialog').findAll('tbody tr')
    expect(rows[0]!.text()).toContain('STABLE_DB_ID')
    expect(rows[1]!.text()).toContain('业务库')
    expect(rows[1]!.text()).not.toContain('STABLE_DB_ID')
    expect(rows[2]!.findAll('td').at(-1)!.text()).toBe('-')
    await rows[0]!.trigger('click'); await flushPromises()
    expect(view.getSelectedValues()).toEqual(['S'])
    expect(view.rows[0]).toMatchObject({DbName: '', dbid: 'STABLE_DB_ID'})
    expect(view.hasEditingChanges()).toBe(false)
    await table.getComponent(ElPagination).get('button.btn-next').trigger('click'); await flushPromises()
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({page: 2, type}), session.metadataDataSet)
    expect(new DOMWrapper(document.body).get('.el-dialog').findAll('tbody tr')[0]!.text()).toContain('STABLE_DB_ID')
    expect(JSON.stringify(f.requests)).not.toContain('databaseDisplay')
    await sourceButton(editor, 'cancel-source-dialog').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(0); expect(session.getModelCreate().getState().pending).toBe(false)
  })

  it.each([
    {permissions: {h: ['DbName']}, name: '', expected: ''},
    {permissions: {m: ['DbName']}, name: '', expected: ''},
    {permissions: {h: ['dbid']}, name: '', expected: ''},
    {permissions: {m: ['dbid']}, name: '', expected: ''},
    {permissions: {h: ['dbid']}, name: '公开库名', expected: '公开库名'},
  ])('checks source database display input permissions: $permissions / $name', async ({permissions, name, expected}) => {
    const source = {type: 'table' as const, id: 'S', name: 'Orders', description: '', dbid: 'PRIVATE_DB_ID', databaseName: name, providerId: ''}
    const f = fixture({sourceFieldPermissions: permissions, modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => {throw new Error('not submitting')}}})
    const session = await f.open('A'), editor = await sourceEditor(session, true); wrappers.push(editor)
    const row = new DOMWrapper(document.body).get('.el-dialog tbody tr')
    expect(row.findAll('td').at(-1)!.text()).toBe(expected)
    expect(row.text()).not.toContain('PRIVATE_DB_ID')
    const table = editor.getComponent(RendererTable), view = resolveDataViewKey(table.props('dataViewKey'), session.metadataDataSet)!
    expect(view.fieldAccess(view.rows[0]!, 'databaseDisplay').read).toBe(expected ? 'visible' : 'invisible')
    expect(writes(f)).toHaveLength(0)
  })

  it('restores the reference source tabs and header filters through the same candidate DataViews', async () => {
    const source = {type: 'table' as const, id: 'S', name: 'Orders', description: '订单', dbid: 'DB', databaseName: '业务库', providerId: ''}
    const query = vi.fn(async () => ({rows: [source], total: 25}))
    const f = fixture({modelSources: {query, prepare: async () => {throw new Error('not submitting')}}})
    const session = await f.open('A'), editor = await sourceEditor(session, true); wrappers.push(editor)
    const dialog = editor.getComponent(RendererDialog)
    expect(dialog.props('title')).toBe('数据模型弹出层')
    expect(dialog.props('width')).toBe('min(980px, calc(100vw - 32px))')
    const dom = new DOMWrapper(document.body).get('.el-dialog')
    expect(dom.findAll('[role="tab"]').map(tab => tab.text())).toEqual(['数据库表', '字典', '接口', 'JSON', '视图', '数据库视图'])
    expect(dom.findAll('thead input')).toHaveLength(3)
    expect(dom.get('thead').text()).toContain('表名')
    expect(dom.get('thead').text()).toContain('数据库名称 / 稳定 ID')
    expect(editor.getComponent(RendererTable).props('maxHeight')).toBe(460)
    expect(editor.getComponent(ElPagination).props('pageSizes')).toEqual([10, 20, 50])
    expect(editor.getComponent(ElPagination).props('layout')).not.toContain('jumper')
    for (const [index, value] of ['Order', '订单', '业务'].entries()) {
      await dom.findAll('thead input')[index]!.setValue(value); await flushPromises()
    }
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({type: 'table', keyword: 'Order', description: '订单', databaseName: '业务', page: 1}), session.metadataDataSet)
    await editor.getComponent(ElPagination).get('button.btn-next').trigger('click'); await flushPromises()
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({keyword: 'Order', databaseName: '业务', page: 2}), session.metadataDataSet)
    await dom.findAll('[role="tab"]')[1]!.trigger('click'); await flushPromises()
    expect(dom.findAll('thead input')).toHaveLength(2)
    expect(dom.findAll<HTMLInputElement>('thead input').map(input => input.element.value)).toEqual(['', ''])
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({type: 'dict', keyword: '', description: '', page: 1}), session.metadataDataSet)
    expect(sourceButton(editor, 'preview-source').attributes('disabled')).toBeDefined()
    await dom.get('tbody tr').trigger('click'); await flushPromises()
    expect(sourceButton(editor, 'preview-source').attributes('disabled')).toBeUndefined()
    await sourceButton(editor, 'cancel-source-dialog').trigger('click'); await flushPromises()
    await openSourcePicker(editor)
    expect(sourceButton(editor, 'preview-source').attributes('disabled')).toBeDefined()
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
  })

  it('binds source filters and result views, keeps totals and excludes the database filter for other resource types', async () => {
    const source = {type: 'dict' as const, id: 'D', name: 'Choices', description: '候选', dbid: '', databaseName: '', providerId: ''}
    const query = vi.fn(async () => ({rows: [source], total: 11}))
    const f = fixture({modelSources: {query, prepare: async () => ({source, model: {Type: '字典', MetaName: 'Choices', description: '',
      DbId: 'D', DbName: '', JoinType: '', ForeignKeyFields: '', JoinFilter: '', PId: ''}, fields: []})}})
    const {wrapper, instance} = await page(); await createDirectoryNode(wrapper)
    const editor = wrapper.getComponent(DataSpaceModelSource), dataSet = f.sessions[0]!.metadataDataSet
    await openSourcePicker(editor)
    const form = editor.getComponent(RendererForm), view = resolveDataViewKey(form.props('dataViewKey'), dataSet)!
    expect(view.dataSet).toBe(dataSet)
    await writeBound(editor, 'databaseName', 'DB')
    await chooseBound(editor, '来源类型', 'dict')
    await writeBound(editor, 'keyword', 'Choices')
    await writeBound(editor, 'description', '候选')
    expect(view.getEditingRow('search')).toMatchObject({type: 'dict', keyword: 'Choices', description: '候选', databaseName: ''})
    expect(editor.findAllComponents(FieldText).some(field => field.props('field') === 'databaseName')).toBe(false)
    expect(instance.isDirty).toBe(true)
    await flushPromises()
    expect(query).toHaveBeenLastCalledWith({type: 'dict', keyword: 'Choices', description: '候选', page: 1, pageSize: 10}, dataSet)
    const results = resolveDataViewKey(editor.getComponent(RendererTable).props('dataViewKey'), dataSet)!
    expect(results.dataSet).toBe(dataSet)
    expect(results.isMultiSelect).toBe(false)
    expect(results.rows).toMatchObject([{rowid: 'D', TypeName: 'Choices'}]); expect(results.total).toBe(11)
    await editor.getComponent(RendererTable).getComponent(ElPagination).get('button.btn-next').trigger('click'); await flushPromises()
    expect(query).toHaveBeenLastCalledWith({type: 'dict', keyword: 'Choices', description: '候选', page: 2, pageSize: 10}, dataSet)
    editor.getComponent(RendererTable).getComponent(ElPagination).getComponent(ElSelect).vm.$emit('change', 20); await flushPromises()
    expect(sourceButton(editor, 'preview-source').attributes('disabled')).toBeDefined()
    expect(query).toHaveBeenLastCalledWith({type: 'dict', keyword: 'Choices', description: '候选', page: 1, pageSize: 20}, dataSet)
    await chooseBound(editor, '来源类型', 'table')
    expect(view.getEditingRow('search')?.['databaseName']).toBe('')
    expect(resolveDataViewKey(editor.getComponent(RendererTable).props('dataViewKey'), dataSet)?.dataTable?.modelBinding?.modelName).toBe('View_TblList')
    expect(query).toHaveBeenLastCalledWith({type: 'table', keyword: '', description: '', databaseName: '', page: 1, pageSize: 10}, dataSet)
    await sourceButton(editor, 'cancel-source-dialog').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await cancelDirectoryNode(wrapper)
    expect(instance.isDirty).toBe(false)
    await select(wrapper, '输入参数')
    expect(view.destroyed).toBe(true); expect(results.destroyed).toBe(true)
    expect(writes(f)).toHaveLength(0)
  })

  it('keeps the source dialog recoverable after query and preview failures and cancels without writes', async () => {
    const source = {type: 'table' as const, id: 'D', name: 'Candidate', description: '', dbid: '', databaseName: '', providerId: ''}
    const query = vi.fn(async () => ({rows: [source], total: 1}))
      .mockRejectedValueOnce(new Error('查询暂不可用')).mockResolvedValueOnce({rows: [], total: 0})
    const prepare = vi.fn(async () => {throw new Error('来源定义暂不可用')})
    const f = fixture({modelSources: {query, prepare}})
    const {wrapper, instance} = await page(); await createDirectoryNode(wrapper)
    const editor = wrapper.getComponent(DataSpaceModelSource)
    await openSourcePicker(editor)
    for (const expected of ['查询暂不可用', '没有符合条件的来源。']) {
      if (expected !== '查询暂不可用') {await sourceButton(editor, 'search-sources').trigger('click'); await flushPromises()}
      expect(new DOMWrapper(document.body).findAll('.el-dialog').find(dialog => dialog.find('.renderer-dialog-title').text() === '数据模型弹出层')?.text()).toContain(expected)
      expect(sourceButton(editor, 'preview-source').attributes('disabled')).toBeDefined()
      expect(sourceButton(editor, 'cancel-source-dialog').attributes('disabled')).toBeUndefined()
    }
    await writeBound(editor, 'keyword', 'Candidate')
    const table = editor.getComponent(RendererTable)
    const view = resolveDataViewKey(table.props('dataViewKey'), f.sessions[0]!.metadataDataSet)!
    table.getComponent(SourceTable).vm.$emit('current-change', view.rows[0]); await flushPromises()
    await sourceButton(editor, 'preview-source').trigger('click'); await flushPromises()
    expect(prepare).toHaveBeenCalledOnce()
    expect(editor.getComponent(RendererDialog).props('modelValue')).toBe(true)
    expect(new DOMWrapper(document.body).findAll('.el-dialog').find(dialog => dialog.find('.renderer-dialog-title').text() === '数据模型弹出层')?.text()).toContain('来源定义暂不可用')
    await sourceButton(editor, 'cancel-source-dialog').trigger('click'); await flushPromises()
    expect(instance.isDirty).toBe(true)
    await cancelDirectoryNode(wrapper)
    expect(instance.isDirty).toBe(false); expect(writes(f)).toHaveLength(0)
    expect(f.sessions[0]!.getModelCreate().getState().preview).toBeNull()
  })

  it('does not publish unchanged source projections back into the page revision loop', async () => {
    const source = {type: 'dict' as const, id: 'D', name: 'Choices', description: '', dbid: '', databaseName: '', providerId: ''}
    const f = fixture({modelSources: {query: async () => ({rows: [source], total: 1}), prepare: async () => {throw new Error('not previewing')}}})
    const session = await f.open('A'), owner = session.getModelCreate()
    const controls = new DataSpaceSourceControls(session.metadataDataSet, vi.fn())
    const changed = vi.fn(), stop = session.metadataDataSet.onAnyViewChange({rowsChanged: changed})
    try {
      controls.sync(owner.getState())
      changed.mockClear()
      for (let revision = 0; revision < 10; revision++) controls.sync(owner.getState())
      expect(changed).not.toHaveBeenCalled()
      controls.search.updateEditingValue('search', 'type', 'dict')
      controls.setOpen(true); await flushPromises()
      controls.sync(owner.getState())
      expect(changed).toHaveBeenCalled(); expect(controls.results.rows).toMatchObject([{rowid: 'D'}])
      changed.mockClear()
      for (let revision = 0; revision < 10; revision++) controls.sync(owner.getState())
      expect(changed).not.toHaveBeenCalled()
      expect(writes(f)).toHaveLength(0)
    } finally {stop(); controls.dispose()}
  })

  it('isolates source control views between component instances and releases only the disposed controls', async () => {
    const f = fixture({modelSources: {query: async () => ({rows: [], total: 0}), prepare: async () => {throw new Error('no candidate')}}})
    const session = await f.open('A'), dataSet = session.metadataDataSet
    const first = await sourceEditor(session)
    const second = await sourceEditor(session)
    wrappers.push(first, second)
    const a = resolveDataViewKey(first.getComponent(RendererForm).props('dataViewKey'), dataSet)!, b = resolveDataViewKey(second.getComponent(RendererForm).props('dataViewKey'), dataSet)!
    expect(a).not.toBe(b); expect(a.dataSet).toBe(dataSet); expect(b.dataSet).toBe(dataSet)
    await writeBound(first, 'keyword', 'only-first')
    expect(a.getEditingRow('search')?.['keyword']).toBe('only-first')
    expect(b.getEditingRow('search')?.['keyword']).toBe('')
    await first.setProps({disabled: true})
    expect(sourceTypeDisabled(first)).toBe(true)
    first.unmount(); wrappers.splice(wrappers.indexOf(first), 1)
    expect(a.destroyed).toBe(true); expect(b.destroyed).toBe(false)
    expect(dataSet.getView('Base_DataModel', 'default')?.destroyed).toBe(false)
    expect(writes(f)).toHaveLength(0)
  })

  it('releases source controls before a late query settles without updating the disposed projection', async () => {
    let release!: () => void
    const hold = new Promise<void>(resolve => {release = resolve})
    const query = vi.fn(async () => {await hold; return {rows: [], total: 0}})
    const f = fixture({modelSources: {query, prepare: async () => {throw new Error('no candidate')}}})
    const session = await f.open('A')
    const tableNames = Object.keys(session.metadataDataSet.tables).sort()
    const editor = await sourceEditor(session)
    wrappers.push(editor)
    const view = resolveDataViewKey(editor.getComponent(RendererForm).props('dataViewKey'), session.metadataDataSet)!
    await flushPromises()
    expect(query).toHaveBeenCalledOnce(); expect(sourceTypeDisabled(editor)).toBe(false)
    editor.unmount(); wrappers.splice(wrappers.indexOf(editor), 1)
    expect(view.destroyed).toBe(true)
    release(); await flushPromises()
    expect(Object.keys(session.metadataDataSet.tables).sort()).toEqual(tableNames)
    expect(session.getModelCreate().getState().status).toBe('idle')
    expect(writes(f)).toHaveLength(0)
  })
})
