import type { DataViewKey } from '@spark-appworks/spark-data'
import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {DOMWrapper, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {ElButton, ElInputNumber, ElTable, ElTableColumn} from 'element-plus'
import {installDesignPageHooks, SourceTable, fixture, sourceButton, parameterInput, page, select, openModelFieldsTab, writes, dragLayout, chooseBound, writeBound, fieldContractDom, openViewProperties} from './data-space-design-page.fixtures'
import {openLowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/design'
import {FieldJson, FieldValueFunction, FieldCheckbox, FieldText, FieldTextarea, RendererButton, RendererForm, RendererTable, RendererTabs, RendererDialog, PAGE_SERVICE, Spark, useSparkComponent, type PageServiceCapability} from '@spark-appworks/spark-component'
import {createTestPageService} from '../../../../../support/helpers/page-service-host'
import {getVuePageEntry} from '@/registries/vue-page-registry'
import {createDynamicRouter} from '../../../../../../packages/spark-app/src/router/dynamic'
import {designPageHost} from '../data-space-page.fixture'
import {DataSet, DataView, RequestState, resolveDataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import DataSpaceQueryPreview from '@/views/features/data-platform/data-set-management/design/views/preview/DataSpaceQueryPreview.vue'
import DataSpaceModelEditor from '@/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue'
import {VueFlow} from '@vue-flow/core'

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
  it('offers shared scenario history at the space level, outside individual model editors', async () => {
    fixture({overviewOnly: true})
    const {wrapper} = await page('?scenarioId=A')
    const entry = wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '场景历史')
    expect(entry).toBeDefined()
    await entry!.get('button').trigger('click'); await flushPromises()
    expect(wrapper.find('[aria-label="场景历史"]').exists()).toBe(true)
    expect(wrapper.findComponent(DataSpaceViewEditor).exists()).toBe(false)
  })
  it('does not treat an unloaded missing scenario file as an unresolved history attempt', async () => {
    fixture({missing: true, overviewOnly: true})
    const {instance} = await page('?scenarioId=A')
    expect(instance.isDirty).toBe(false)
  })
  it.each(['preview', 'readback failure', 'later draft', 'readback draft', 'partial receipt'])('restores from a fresh overview and retains confirmed history saves (%s)', async stage => {
    const f = fixture({overviewOnly: true})
    const {wrapper} = await page('?scenarioId=A')
    const historical = JSON.parse(f.stored.get('A')!) as {tables: Record<string, {views: Record<string, Record<string, unknown>>}>}
    historical.tables['OrdersAlias']!.views['default']!['pageSize'] = 37
    if (stage === 'partial receipt') historical.tables['OrdersAlias']!.views['detail'] = {pageSize: 52}
    const snapshot = JSON.stringify(historical)
    const session = f.sessions[0]!
    const source = session.metadataDataSet.getView('DataViewDefinition')!
    // Listing and previewing history must leave the current definition rows unchanged.
    const rowsBeforeRestore = JSON.stringify(source.rows)
    vi.spyOn(source, 'getSourceHistoryStatus').mockReturnValue({state: 'idle', version: null, fileName: null, message: null})
    vi.spyOn(source, 'listSourceVersions').mockResolvedValue([{version: 4, label: '4__pagedata.json', lastModified: null}])
    vi.spyOn(source, 'previewSourceVersion').mockResolvedValue(snapshot)

    const entry = wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '场景历史')!
    await entry.get('button').trigger('click'); await flushPromises()
    await wrapper.get('[data-test="scene-preview"]').trigger('click'); await flushPromises()
    expect(JSON.stringify(source.rows)).toBe(rowsBeforeRestore)
    await wrapper.get('[data-test="scene-restore"]').trigger('click'); await flushPromises()

    expect(wrapper.find('[aria-label="场景历史"] [role="alert"]').exists(), wrapper.text()).toBe(false)
    expect(source.rows.length).toBeGreaterThan(0)
    expect(source.hasEditingChanges()).toBe(true)
    expect(f.fileWrites).toEqual([])
    if (stage === 'partial receipt') {
      const detail = source.rows.find(row => row['tableName'] === 'OrdersAlias' && row['viewId'] === 'detail')!
      const key = source.getPkKey(detail)!
      expect(source.dirtyTracking.isPendingCreate(key)).toBe(true)
      const original = session.metadataDataSet.saveChanges.bind(session.metadataDataSet)
      const dispatch = vi.spyOn(session.metadataDataSet, 'saveChanges').mockImplementationOnce(options => {
        source.discardPendingChanges([key]); return original(options)
      })
      try {
        const panel = wrapper.get('[aria-label="场景历史"]')
        await panel.get('[data-test="scene-save"]').trigger('click'); await flushPromises()
        expect(f.fileWrites).toHaveLength(1)
        const reopened = await f.open('A')
        expect(reopened.definitionDataSet?.getView('OrdersAlias')?.pageSize).toBe(37)
        expect(reopened.definitionDataSet?.getView('OrdersAlias', 'detail')).toBeUndefined()
        expect(panel.get('[role="alert"]').text()).toContain('场景定义保存仅部分确认')
        expect(panel.text()).not.toContain('定义已显式保存')
      } finally {dispatch.mockRestore()}
    }
    if (stage === 'readback failure') {
      const refresh = vi.spyOn(session, 'refresh').mockRejectedValueOnce(new Error('历史定义隔离回读失败'))
      try {
        await wrapper.get('[aria-label="场景历史"] [data-test="scene-save"]').trigger('click'); await flushPromises()
        expect(refresh).toHaveBeenCalledOnce()
        expect(f.fileWrites).toHaveLength(1)
        const reopened = await f.open('A')
        expect(reopened.definitionDataSet?.getView('OrdersAlias')?.pageSize).toBe(37)
        const panel = wrapper.get('[aria-label="场景历史"]')
        expect(panel.get('[role="alert"]').text()).toContain('历史定义隔离回读失败')
        expect(panel.get('[role="status"]').text()).toContain('定义已显式保存')
      } finally {refresh.mockRestore()}
    }
    if (stage === 'later draft') {
      const release = f.holdFileResponse()
      const refresh = vi.spyOn(session, 'refresh')
      const panel = wrapper.get('[aria-label="场景历史"]')
      try {
        await panel.get('[data-test="scene-save"]').trigger('click'); await flushPromises()
        expect(f.fileWrites).toHaveLength(1)
        const row = source.rows.find(item => item['tableName'] === 'OrdersAlias' && item['viewId'] === 'default')!
        const key = source.getPkKey(row)!
        source.updateEditingValue(key, 'pageSize', 51)
        release(); await flushPromises()
        expect(refresh).not.toHaveBeenCalled()
        expect(panel.get('[role="status"]').text()).toContain('定义已显式保存')
        expect(panel.find('[data-test="scene-save"]').exists()).toBe(true)
        expect(source.getEditingRow(key)?.['pageSize']).toBe(51)
        const reopened = await f.open('A')
        expect(reopened.definitionDataSet?.getView('OrdersAlias')?.pageSize).toBe(37)
        expect(f.fileWrites).toHaveLength(1)
      } finally {release(); refresh.mockRestore()}
    }
    if (stage === 'readback draft') {
      const reload = session.refresh.bind(session)
      let release = () => {}
      const delayed = new Promise<void>(resolve => {release = resolve})
      const refresh = vi.spyOn(session, 'refresh').mockImplementationOnce(async options => {
        await delayed
        return reload(options)
      })
      const panel = wrapper.get('[aria-label="场景历史"]')
      try {
        await panel.get('[data-test="scene-save"]').trigger('click'); await flushPromises()
        expect(refresh).toHaveBeenCalledOnce()
        expect(f.fileWrites).toHaveLength(1)
        const row = source.rows.find(item => item['tableName'] === 'OrdersAlias' && item['viewId'] === 'default')!
        const key = source.getPkKey(row)!
        source.updateEditingValue(key, 'pageSize', 51)
        release(); await flushPromises()
        expect(panel.get('[role="status"]').text()).toContain('定义已显式保存')
        expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias')?.pageSize).toBe(37)
        await panel.get('[data-test="scene-save"]').trigger('click'); await flushPromises()
        expect(f.fileWrites).toHaveLength(2)
        expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias')?.pageSize).toBe(51)
      } finally {release(); refresh.mockRestore()}
    }
  })
  it('recomputes shared history dirtiness after undoing a restored named view and redoing it', async () => {
    const f = fixture({overviewOnly: true})
    await f.open('A', {deferDefinition: true})
    const snapshotText = f.stored.get('A')!
    const active = JSON.parse(snapshotText) as {tables: Record<string, {views: Record<string, unknown>}>}
    active.tables['OrdersAlias']!.views['temporaryUndoProbe'] = {pageSize: 41}
    f.stored.set('A', JSON.stringify(active))
    const {wrapper} = await page('?scenarioId=A')
    const source = f.sessions.at(-1)!.metadataDataSet.getView('DataViewDefinition')!
    vi.spyOn(source, 'getSourceHistoryStatus').mockReturnValue({state: 'idle', version: null, fileName: null, message: null})
    vi.spyOn(source, 'listSourceVersions').mockResolvedValue([{version: 1, label: '1__pagedata.json', lastModified: null}])
    vi.spyOn(source, 'previewSourceVersion').mockResolvedValue(snapshotText)

    const entry = wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '场景历史')!
    await entry.get('button').trigger('click'); await flushPromises()
    await wrapper.get('[data-test="scene-preview"]').trigger('click'); await flushPromises()
    await wrapper.get('[data-test="scene-restore"]').trigger('click'); await flushPromises()
    expect(source.rows.some(row => row['viewId'] === 'temporaryUndoProbe')).toBe(false)
    expect(wrapper.find('[data-test="scene-save"]').exists()).toBe(true)
    expect(f.fileWrites).toEqual([])

    await wrapper.get('[data-test="scene-history-undo"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('定义草稿已撤销')
    expect(wrapper.get('[data-test="scene-history-undo"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="scene-history-redo"]').attributes('disabled')).toBeUndefined()
    expect.soft(source.rows.some(row => row['viewId'] === 'temporaryUndoProbe')).toBe(true)
    const sameSourceViews = Object.values(f.sessions.at(-1)!.metadataDataSet.tables)
      .filter(table => table.resourceType === 'file' && typeof table.resourceId === 'string' && table.resourceId.startsWith('pagedata:'))
      .flatMap(table => table.viewList)
    expect(sameSourceViews.length).toBeGreaterThan(0)
    expect(sameSourceViews.every(view => !view.hasEditingChanges() && !view.dirtyTracking.hasPendingChanges() && !view.hasUnconfirmedSave)).toBe(true)
    expect.soft(wrapper.find('[data-test="scene-save"]').exists()).toBe(false)
    expect.soft(wrapper.get('[data-test="scene-snapshot"]').attributes('disabled')).toBeUndefined()
    expect.soft(wrapper.get('[data-test="scene-restore"]').attributes('disabled')).toBeUndefined()
    expect(f.fileWrites).toEqual([])

    await wrapper.get('[data-test="scene-history-redo"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('定义草稿已重做')
    expect(source.rows.some(row => row['viewId'] === 'temporaryUndoProbe')).toBe(false)
    expect(wrapper.find('[data-test="scene-save"]').exists()).toBe(true)
    expect(wrapper.get('[data-test="scene-snapshot"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="scene-restore"]').attributes('disabled')).toBeDefined()
    expect(f.fileWrites).toEqual([])
  })
  it('injects the formal navigation projection only after the page runtime adopts its exact DataView', async () => {
    fixture({overviewOnly:true})
    await page('?scenarioId=A')
    const call = vi.mocked(openLowcodeDataSpaceDesignSession).mock.calls[0]
    expect(call?.[0]).toBe('A')
    expect(call?.[1]?.blueprintTreeProjection?.()).toMatchObject({projectId:'APP',kind:'module'})
  })
  it('edits selected view sorting with standard child fields and priority, saves and reopens without changing sibling views', async () => {
    const f=fixture({overviewOnly:true})
    const {wrapper,instance}=await page('?scenarioId=A',true);await select(wrapper,'shared')
    const original=JSON.parse(f.stored.get('A')!)
    const editor=wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="sortExpression"]').trigger('click');await flushPromises()
    const sort=editor.getComponent(FieldJson)
    expect(sort.props('field')).toBe('sortExpression');expect(sort.props('mode')).toBe('rows')
    expect(sort.props('dataViewKey')).toContain('@DataViewDefinition@default')
    expect(instance.isDirty).toBe(true)
    await sort.get('[data-json-add]').trigger('click');await flushPromises()
    expect(editor.get('[data-action="finish-view-property"]').attributes('disabled')).toBeDefined()
    await sort.get('[data-json-cancel-row]').trigger('click');await flushPromises()
    for(const [field,direction] of [['rowid','asc'],['parentId','desc']]) {
      await sort.get('[data-json-add]').trigger('click');await flushPromises()
      await chooseBound(sort,'字段',field!);await chooseBound(sort,'方向',direction!)
      await sort.get('[data-json-save-row]').trigger('click');await flushPromises()
    }
    await sort.findAll('.el-table__body tr')[1]!.trigger('click')
    await sort.get('[data-json-move-up]').trigger('click');await flushPromises()
    const expected=[{field:'parentId',direction:'desc'},{field:'rowid',direction:'asc'}]
    const definitions=f.sessions[0]!.metadataDataSet.getView('DataViewDefinition')!
    expect(definitions.getEditingRow(definitions.getPkKey(definitions.currentRow!)!)?.['sortExpression']).toEqual(expected)
    await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
    await editor.get('[data-action="save-views"]').trigger('click');await flushPromises()
    expect(editor.text()).toContain('视图配置已保存并回读确认');expect(instance.isDirty).toBe(false)
    const reopened=await f.open('A')
    expect(reopened.definitionDataSet?.getView('OrdersAlias','shared')?.sortExpression).toEqual(expected)
    const saved=JSON.parse(f.stored.get('A')!)
    expect(saved.tables.OrdersAlias.views.default).toEqual(original.tables.OrdersAlias.views.default)
    expect(saved.tables.CustomersAlias).toEqual(original.tables.CustomersAlias)
    expect(f.fileWrites).toHaveLength(1);expect(writes(f)).toHaveLength(0)
    for(const name of ['Base_DataModel_Field','Base_DataModel_Relation'])
      expect(f.sessions[0]!.metadataDataSet.getView(name)?.requestState).toBe(name === 'Base_DataModel_Relation' ? RequestState.Loaded : RequestState.Idle)
  }, 15_000)

  it('discards reordered view sorting and cancels unfinished rows without changing persisted configuration',async()=>{
    const f=fixture({overviewOnly:true});(await f.open('A')).dispose()
    const config=JSON.parse(f.stored.get('A')!)
    const original=[{field:'rowid',direction:'asc'},{field:'parentId',direction:'desc'}]
    config.tables.OrdersAlias.views.shared.sortExpression=original;f.stored.set('A',JSON.stringify(config))
    const {wrapper,instance}=await page('?scenarioId=A',true);await select(wrapper,'shared')
    const editor=wrapper.getComponent(DataSpaceViewEditor)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="sortExpression"]').trigger('click');await flushPromises()
    const sort=editor.getComponent(FieldJson)
    await sort.findAll('.el-table__body tr')[0]!.trigger('click')
    await sort.get('[data-json-move-down]').trigger('click');await flushPromises()
    await sort.get('[data-json-add]').trigger('click');await flushPromises()
    await editor.get('[data-action="discard-view-edits"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect(f.sessions.at(-1)!.metadataDataSet.getView('DataViewDefinition')?.hasEditingChanges()).toBe(false)
    expect(f.fileWrites).toHaveLength(0)
    await openViewProperties(editor)
    await editor.get('[data-edit-property="sortExpression"]').trigger('click');await flushPromises()
    expect(editor.getComponent(FieldJson).findAll('.el-table__body tr')).toHaveLength(2)
    await editor.get('[data-action="finish-view-property"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false)
    expect((await f.open('A')).definitionDataSet?.getView('OrdersAlias','shared')?.sortExpression).toEqual(original)
  }, 15_000)

  it('creates a new array through bound inputs and the header dialog, cancels cleanly and reopens the saved definition', async () => {
    const f=fixture({overviewOnly:true,allowModelAdd:true,allowFieldAdd:true})
    const {wrapper,instance}=await page('?scenarioId=A',true);await select(wrapper,'Orders')
    await wrapper.get('[data-action="add-array"]').trigger('click');await flushPromises()
    let editor=wrapper.findComponent({name:'DataSpaceArrayCreate'})
    expect(instance.isDirty).toBe(true)
    expect(parameterInput(editor,'名称').element.closest('.el-form-item')?.classList.contains('is-required')).toBe(true)
    await new DOMWrapper(document.body).get('[data-action="save-new-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(0)
    expect(new DOMWrapper(document.body).text()).toContain('模型注册名不能为空')
    expect(parameterInput(editor,'名称').attributes('maxlength')).toBe('100')
    expect(parameterInput(editor,'描述').attributes('maxlength')).toBe('200')
    expect(editor.getComponent({name:'JsonArrayRows'}).getComponent(ElTable).props()).toMatchObject({height:460})
    expect(editor.getComponent(FieldJson).props('children')).toEqual([{type:'r-text',props:{field:'rowid',label:'主键',maxlength:200}}])
    await parameterInput(editor,'名称').setValue('InlineRows');await flushPromises()
    const form=editor.getComponent(RendererForm),key=form.props('dataViewKey')
    expect(key).toContain(`${f.sessions[0]!.metadataDataSet.scenarioId}@ArrayCreate_`)
    const view=resolveDataViewKey(key,f.sessions[0]!.metadataDataSet)!
    expect(view.getEditingRow('array')?.['name']).toBe('InlineRows')
    const body=new DOMWrapper(document.body)
    await body.get('[data-action="array-headers"]').trigger('click');await flushPromises()
    expect(body.text()).toContain('数据字段编辑')
    expect(body.get('[data-action="save-new-array"]').attributes('disabled')).toBeDefined()
    view.updateEditingValue('array','headerDraft',JSON.stringify([{id:'key',name:'code',label:'编码',order:0,primary:true}]))
    await body.get('[data-action="save-array-headers"]').trigger('click');await flushPromises()
    expect(String(view.getEditingRow('array')?.['headers'])).toContain('code')
    await body.get('[data-action="cancel-new-array"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false);expect(writes(f)).toHaveLength(0)
    expect(f.sessions[0]!.metadataDataSet.getTable(view.tableName)).toBeUndefined()
    await wrapper.get('[data-action="add-array"]').trigger('click');await flushPromises()
    editor=wrapper.findComponent({name:'DataSpaceArrayCreate'})
    await parameterInput(editor,'名称').setValue('InlineRows');await flushPromises()
    await body.get('[data-action="save-new-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1);expect(instance.isDirty).toBe(false)
    const fresh=await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.some(row=>row['Name']==='InlineRows' && row['Type']==='数组')).toBe(true)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.find(row=>row['rowid']==='M1')).toMatchObject({Name:'Orders',Type:'数据库'})
    expect(wrapper.findAllComponents(RendererDialog).some(dialog=>dialog.props('title')==='编辑前端数组' && dialog.props('modelValue'))).toBe(false)
  })
  it('keeps an unknown array creation pending after an empty readback through standard toolbar recovery', async () => {
    const f=fixture({overviewOnly:true,allowModelAdd:true,allowFieldAdd:true,omitModelWrite:true,omitFieldWrite:true})
    const {wrapper,instance}=await page('?scenarioId=A',true);await select(wrapper,'Orders')
    const body=new DOMWrapper(document.body)
    await wrapper.get('[data-action="add-array"]').trigger('click');await flushPromises()
    const editor=wrapper.findComponent({name:'DataSpaceArrayCreate'}),owner=f.sessions[0]!.getModelCreate()
    await parameterInput(editor,'名称').setValue('NeverWrittenArray');await flushPromises()
    f.loseNextResponse()
    await body.get('[data-action="save-new-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1);expect(owner.getState()).toMatchObject({status:'unknown',pending:true})
    await body.get('[data-action="verify-new-array"]').trigger('click');await flushPromises()
    expect(owner.getState()).toMatchObject({status:'unknown',pending:true,canAbandonNotApplied:false})
    expect(body.findAll('[data-action="accept-new-array"]')).toHaveLength(0)
    expect(body.findAll('[data-action="abandon-not-applied-array"]')).toHaveLength(0)
    await body.get('[data-action="verify-new-array"]').trigger('click');await flushPromises()
    expect(wrapper.findAllComponents(RendererDialog).some(dialog=>dialog.props('title')==='新增前端数组'&&dialog.props('modelValue'))).toBe(true)
    expect(owner.getState()).toMatchObject({status:'unknown',pending:true})
    expect(f.created.get('Base_DataModel')).toBeUndefined();expect(writes(f)).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0);expect(instance.isDirty).toBe(true)
  })
  it('explicitly discards a confirmed array target edit through the standard toolbar without replay', async () => {
    const f=fixture({overviewOnly:true,allowModelAdd:true,allowFieldAdd:true})
    const {wrapper,instance}=await page('?scenarioId=A',true);await select(wrapper,'Orders')
    const body=new DOMWrapper(document.body)
    await wrapper.get('[data-action="add-array"]').trigger('click');await flushPromises()
    const editor=wrapper.findComponent({name:'DataSpaceArrayCreate'}),owner=f.sessions[0]!.getModelCreate()
    await parameterInput(editor,'名称').setValue('ConfirmedArray');await flushPromises()
    const refresh=DataView.prototype.refresh
    let injected=false
    const readback=vi.spyOn(DataView.prototype,'refresh').mockImplementation(async function(this:DataView,...args){
      if(!injected&&writes(f).length===1&&this.tableName==='Base_DataModel_Field'&&this.viewId.startsWith('createModel:')){
        injected=true;f.failNextFieldRead()
      }
      return refresh.apply(this,args)
    })
    await body.get('[data-action="save-new-array"]').trigger('click');await flushPromises()
    readback.mockRestore()
    expect(writes(f)).toHaveLength(1);expect(owner.getState()).toMatchObject({status:'readback',pending:true})
    const dataSet=f.sessions[0]!.metadataDataSet
    const modelId=owner.getState().modelId!,models=dataSet.getView('Base_DataModel','default')!
    models.updateEditingValue(modelId,'description','late array description')
    await body.get('[data-action="verify-new-array"]').trigger('click');await flushPromises()
    expect(models.getEditingRow(modelId)?.['description']).toBe('late array description')
    expect(owner.getState()).toMatchObject({status:'readback',pending:true,modelId,canDiscardLocalChanges:true})
    expect(body.get('[data-action="discard-confirmed-array-edits"]').text()).toBe('放弃模型及字段后续修改并继续核验')

    await body.get('[data-action="discard-confirmed-array-edits"]').trigger('click');await flushPromises()
    expect(owner.getState().pending).toBe(false)
    expect(writes(f)).toHaveLength(1);expect(f.fileWrites).toHaveLength(0)
    expect(instance.isDirty).toBe(false)
    expect(wrapper.findAllComponents(RendererDialog).some(dialog=>dialog.props('title')==='新增前端数组'&&dialog.props('modelValue'))).toBe(false)
  })
  it('opens the reference array entry through the model DataView and protects its row edit lifecycle', async () => {
    const f = fixture({overviewOnly:true,allowArrayEdit:true,sourceFields:[{rowid:'F1',dataModelId:'M1',Name:'name',description:'名称',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:0}]})
    f.setModelValues({Type:'数组',items:'[{"name":"before","count":2}]'})
    const {wrapper,instance}=await page('?scenarioId=A',true);await select(wrapper,'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const editor=wrapper.findComponent({name:'DataSpaceArrayEditor'})
    expect(editor.exists()).toBe(true);expect(instance.isDirty).toBe(true)
    expect(parameterInput(editor,'名称').element.closest('.el-form-item')?.classList.contains('is-required')).toBe(true)
    const json=editor.findComponent({name:'FieldJson'}); expect(json.exists(),new DOMWrapper(document.body).text()).toBe(true)
    expect(json.props('field')).toBe('items');expect(json.props('mode')).toBe('rows')
    expect(json.props('children')).toEqual([{type:'r-text',props:{field:'name',label:'名称',maxlength:200}}])
    expect(parameterInput(editor,'名称').attributes('maxlength')).toBe('100')
    expect(parameterInput(editor,'描述').attributes('maxlength')).toBe('200')
    expect(json.getComponent(ElTable).props()).toMatchObject({height:460})
    expect(editor.findComponent(RendererForm).props('dataViewKey')).toBe(`${f.sessions[0]!.metadataDataSet.scenarioId}@Base_DataModel@default`)
    await new DOMWrapper(document.body).get('[data-action="cancel-array"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false);expect(writes(f)).toHaveLength(0)
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const rows=wrapper.getComponent({name:'DataSpaceArrayEditor'}).getComponent({name:'JsonArrayRows'})
    await rows.get('tbody tr').trigger('click');await flushPromises()
    await rows.get('[data-json-edit]').trigger('click');await flushPromises()
    const input=rows.getComponent(FieldText).get('input')
    expect(input.attributes('maxlength')).toBe('200')
    await input.setValue('after');await input.trigger('change');await flushPromises()
    await rows.get('[data-json-save-row]').trigger('click');await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!.getEditingRow('M1')?.['items']).toBe('[{"name":"after","count":2}]')
    const beforeSave=f.requests.length
    await new DOMWrapper(document.body).get('[data-action="save-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1);expect(instance.isDirty,new DOMWrapper(document.body).text()).toBe(false)
    expect(f.requests).toHaveLength(beforeSave+1)
    expect(f.sessions).toHaveLength(1);expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    expect(f.sessions.at(-1)!.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    expect(f.sessions.at(-1)!.metadataDataSet.getView('Base_DataModel_Relation')!.requestState).toBe(RequestState.Loaded)
    await writeBound(wrapper.getComponent(DataSpaceModelEditor),'description','数组保存后的模型编辑')
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(2);expect(instance.isDirty,new DOMWrapper(document.body).text()).toBe(false)
    expect(f.requests).toHaveLength(beforeSave+2);expect(f.sessions).toHaveLength(1)
    const fresh=await f.open('A');expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.find(r=>r['rowid']==='M1')?.['items']).toBe('[{"name":"after","count":2}]')
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.find(r=>r['rowid']==='M1')?.['description']).toBe('数组保存后的模型编辑')
  }, 15_000)
  it('keeps the array editor open after verifying a submission with no receipt', async () => {
    const f=fixture({overviewOnly:true,allowArrayEdit:true,sourceFields:[
      {rowid:'F1',dataModelId:'M1',Name:'code',description:'编码',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:1},
      {rowid:'F2',dataModelId:'M1',Name:'name',description:'名称',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:0},
    ]})
    f.setModelValues({Type:'数组',PrimaryKeyFields:'code',items:'[ {"code":"before","name":"one"} ]'})
    const {wrapper}=await page('?scenarioId=A',true);await select(wrapper,'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const editor=wrapper.getComponent({name:'DataSpaceArrayEditor'}),rows=editor.getComponent({name:'JsonArrayRows'}),body=new DOMWrapper(document.body)
    await rows.get('tbody tr').trigger('click');await flushPromises()
    await rows.get('[data-json-edit]').trigger('click');await flushPromises()
    const input=rows.getComponent(FieldText).get('input')
    await input.setValue('after');await input.trigger('change');await flushPromises()
    await rows.get('[data-json-save-row]').trigger('click');await flushPromises();f.loseNextResponse()
    await body.get('[data-action="save-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(body.get('[data-action="verify-array"]').text()).toBe('核验原提交')
    await body.get('[data-action="verify-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(wrapper.findAllComponents(RendererDialog).some(dialog=>dialog.props('title')==='编辑前端数组'&&dialog.props('modelValue'))).toBe(false)
    expect(body.text()).not.toContain('SPARK_SAVE_UNVERIFIABLE')
    expect((f.modelRow() as Record<string,unknown>)['items']).toBe('[{"code":"after","name":"one"}]')
  }, 15_000)
  it('requires a separate explicit UI action to discard drafts after confirmed array recovery', async () => {
    const f=fixture({overviewOnly:true,formalProjection: {kind:'model'},allowArrayEdit:true,allowFieldEdit:true,allowFieldAdd:true,editableFieldProperties:['IsPKey'],sourceFields:[
      {rowid:'F1',dataModelId:'M1',Name:'name',description:'名称',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:1,Order:0,allowAIAdd:1},
    ]})
    f.setModelValues({Type:'数组',PrimaryKeyFields:'name',items:'[{"name":"before","memo":"原有值"}]'})
    f.stored.set('A',JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{valueField:'name'}}}}}))
    const {wrapper}=await page();await select(wrapper,'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const body=new DOMWrapper(document.body),dataSet=f.sessions[0]!.metadataDataSet,models=dataSet.getView('Base_DataModel')!
    await body.get('[data-action="array-headers"]').trigger('click');await flushPromises()
    const key=wrapper.getComponent({name:'DataSpaceArrayHeaders'}).getComponent(RendererForm).props('dataViewKey')
    const draft=resolveDataViewKey(key,dataSet)!
    draft.updateEditingValue('array','headerDraft',JSON.stringify([{id:'F1',name:'name',label:'名称',order:0,primary:false},{name:'memo',label:'备注',order:1,primary:true}]))
    await body.get('[data-action="save-array-headers"]').trigger('click');await flushPromises()
    const load=models.loadFromServer.bind(models)
    let injected=false
    const spy=vi.spyOn(models,'loadFromServer').mockImplementation(async options=>{
      if(!injected&&writes(f).length===1){injected=true;throw new Error('array readback unavailable')}
      return load(options)
    })
    await body.get('[data-action="save-array"]').trigger('click');await flushPromises()
    spy.mockRestore()
    expect(writes(f)).toHaveLength(1)
    expect(body.text()).toContain('array readback unavailable')
    models.updateEditingValue('M1','description','点击前的本地新修改');await flushPromises()
    expect(body.get('[data-action="discard-local-array-changes"]').text()).toBe('放弃本地新修改并核验')
    await body.get('[data-action="verify-array"]').trigger('click');await flushPromises()
    expect(models.getEditingPatch('M1')).toEqual({description:'点击前的本地新修改'})
    await body.get('[data-action="discard-local-array-changes"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(wrapper.findAllComponents(RendererDialog).some(dialog=>dialog.props('title')==='编辑前端数组'&&dialog.props('modelValue'))).toBe(false)
    const fresh=await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.find(row=>row['rowid']==='M1')?.['description']).not.toBe('点击前的本地新修改')
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.find(row=>row['rowid']==='M1')?.['PrimaryKeyFields']).toBe('memo')
  }, 15_000)
  it('keeps a later bound array draft available after the earlier save completes',async()=>{
    const f=fixture({overviewOnly:true,allowArrayEdit:true,sourceFields:[{rowid:'F1',dataModelId:'M1',Name:'name',description:'名称',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:0}]})
    f.setModelValues({Type:'数组',items:'[{"name":"before"}]'})
    const {wrapper,instance}=await page();await select(wrapper,'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const models=f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!,body=new DOMWrapper(document.body)
    models.updateEditingValue('M1','items','[]');await flushPromises()
    const release=f.holdModelResponse()
    await body.get('[data-action="save-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1)
    models.updateEditingValue('M1','description','后续数组说明');release();await flushPromises()
    expect(wrapper.findAllComponents(RendererDialog).some(dialog=>dialog.props('title')==='编辑前端数组'&&dialog.props('modelValue'))).toBe(true)
    expect(instance.isDirty).toBe(true);expect(models.getEditingPatch('M1')).toEqual({description:'后续数组说明'})
    await body.get('[data-action="cancel-array"]').trigger('click');await flushPromises()
    expect(instance.isDirty).toBe(false);expect(f.sessions).toHaveLength(1)
    expect(models.rows.find(row=>row['rowid']==='M1')?.['items']).toBe('[]');expect(writes(f)).toHaveLength(1)
  })
  it.each([false,true])('opens an array draft only with model permission and checks fresh field permission before dispatch: %s',async allowModelAdd=>{
    const f=fixture({overviewOnly:true,allowModelAdd,allowFieldAdd:false})
    const {wrapper,instance}=await page();await select(wrapper,'Orders')
    const button=wrapper.get('[data-action="add-array"]')
    expect(button.attributes('disabled')!==undefined).toBe(!allowModelAdd)
    if(allowModelAdd){
      await button.trigger('click');await flushPromises()
      const editor=wrapper.findComponent({name:'DataSpaceArrayCreate'}),body=new DOMWrapper(document.body)
      await parameterInput(editor,'名称').setValue('ForbiddenArray');await flushPromises()
      await body.get('[data-action="save-new-array"]').trigger('click');await flushPromises()
      expect(body.text()).toContain('当前查询不允许新增模型或字段')
      expect(instance.isDirty).toBe(true)
      await body.get('[data-action="cancel-new-array"]').trigger('click');await flushPromises()
    }
    expect(instance.isDirty).toBe(false);expect(writes(f)).toHaveLength(0)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!.rows.some(r=>r['Name']==='ForbiddenArray')).toBe(false)
  })
  it('replaces only the pending canvas node with a new array after save, keeping cancellation local',async()=>{
    const f=fixture({overviewOnly:true,allowModelAdd:true,allowFieldAdd:true}),{wrapper,instance}=await page()
    await sourceButton(wrapper,'add-model-node').trigger('click');await flushPromises()
    await dragLayout(wrapper,'待配置模型')
    const graph=wrapper.getComponent(VueFlow),node=graph.props('nodes')!.find(n=>n.data?.title==='待配置模型')!
    graph.vm.$emit('nodeDoubleClick',{node});await flushPromises()
    await wrapper.get('[data-action="add-array"]').trigger('click');await flushPromises()
    const body=new DOMWrapper(document.body)
    await body.get('[data-action="cancel-new-array"]').trigger('click');await flushPromises()
    expect(graph.props('nodes')!.some(n=>n.data?.title==='待配置模型')).toBe(true)
    expect(writes(f)).toHaveLength(0);expect(f.fileWrites).toHaveLength(0)
    await wrapper.get('[data-action="add-array"]').trigger('click');await flushPromises()
    await parameterInput(wrapper.findComponent({name:'DataSpaceArrayCreate'}),'名称').setValue('CanvasArray');await flushPromises()
    await body.get('[data-action="save-new-array"]').trigger('click');await flushPromises()
    expect(writes(f),body.text()).toHaveLength(1);expect(instance.isDirty,body.text()).toBe(false)
    expect(graph.props('nodes')!.some(n=>n.data?.title==='待配置模型')).toBe(false)
    const id=String(f.created.get('Base_DataModel')?.[0]?.['rowid']),fresh=await f.open('A')
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.find(r=>r['rowid']===id)).toMatchObject({Name:'CanvasArray',Type:'数组'})
    expect(fresh.definitionDataSet?.layout?.modelPositions?.[id]).toEqual({x:396,y:240})
    expect(Object.keys(fresh.definitionDataSet?.layout?.unboundNodes??{})).toEqual([])
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field')!.requestState).toBe(RequestState.Idle)
  })
  it.each([false,true])('awaits formal header confirmation and retains input on failure, rejected=%s',async rejected=>{
    const f=fixture({overviewOnly:true,formalProjection: {kind:'model'},allowArrayEdit:true,allowFieldEdit:true,editableFieldProperties:['description'],sourceFields:[
      {rowid:'F1',dataModelId:'M1',Name:'name',description:'名称',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:1,Order:0},
    ]})
    f.setModelValues({Type:'数组',PrimaryKeyFields:'name',items:'[{"name":"before"}]'})
    const {wrapper}=await page();await select(wrapper,'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const session=f.sessions[0]!,owner=session.getArrayEdit('M1','modelFields'),fields=session.metadataDataSet.getView('Base_DataModel_Field','modelFields')!
    let complete=()=>{}
    const gate=new Promise<void>(resolve=>{complete=resolve}),apply=owner.applyHeaders.bind(owner)
    const confirm=vi.spyOn(owner,'applyHeaders').mockImplementationOnce(async value=>{await gate;if(rejected)throw new Error('确认写回失败');await apply(value)})
    const body=new DOMWrapper(document.body)
    await body.get('[data-action="array-headers"]').trigger('click');await flushPromises()
    const headers=wrapper.getComponent({name:'DataSpaceArrayHeaders'}),key=headers.getComponent(RendererForm).props('dataViewKey')
    const draft=resolveDataViewKey(key,session.metadataDataSet)!
    draft.updateEditingValue('array','headerDraft',JSON.stringify([{id:'F1',name:'name',label:'确认标题',order:0,primary:true}]))
    await body.get('[data-action="save-array-headers"]').trigger('click');await flushPromises()
    expect(wrapper.findComponent({name:'DataSpaceArrayHeaders'}).exists()).toBe(true)
    expect(headers.getComponent(FieldJson).props('readonly')).toBe(true)
    expect(body.get('[data-action="save-array-headers"]').attributes('disabled')).toBeDefined()
    expect(body.get('[data-action="cancel-array-headers"]').attributes('disabled')).toBeDefined()
    expect(confirm).toHaveBeenCalledTimes(1);expect(fields.hasEditingChanges()).toBe(false)
    complete();await flushPromises()
    if(rejected){
      expect(body.text()).toContain('确认写回失败');expect(fields.hasEditingChanges()).toBe(false)
      expect(JSON.parse(String(draft.getEditingRow('array')?.['headerDraft']))[0].label).toBe('确认标题')
      await body.get('[data-action="save-array-headers"]').trigger('click');await flushPromises()
    }
    expect(wrapper.findComponent({name:'DataSpaceArrayHeaders'}).exists()).toBe(false)
    expect(fields.getEditingRow('F1')?.['description']).toBe('确认标题')
    expect(body.get('[data-action="save-array"]').attributes('disabled')).toBeUndefined()
    fields.discardPendingChanges(['F1']);await flushPromises()
    expect(body.get('[data-action="save-array"]').attributes('disabled')).toBeDefined()
    await body.get('[data-action="cancel-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(0)
  })
  it.each([false,true])('adds an array header through the standard dialog without loading the full field catalog, new primary=%s',async primary=>{
    const f=fixture({overviewOnly:true,formalProjection: {kind:'model'},allowArrayEdit:true,allowFieldEdit:true,allowFieldAdd:true,editableFieldProperties:['IsPKey'],sourceFields:[
      {rowid:'F1',dataModelId:'M1',Name:'name',description:'名称',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:1,Order:0,allowAIAdd:1},
    ]})
    f.setModelValues({Type:'数组',PrimaryKeyFields:'name',items:'[{"name":"before","memo":"原有值"}]'})
    f.stored.set('A',JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{valueField:'name'}}}}}))
    const {wrapper,instance}=await page();await select(wrapper,'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const body=new DOMWrapper(document.body)
    await body.get('[data-action="array-headers"]').trigger('click');await flushPromises()
    const key=wrapper.getComponent({name:'DataSpaceArrayHeaders'}).getComponent(RendererForm).props('dataViewKey')
    const view=resolveDataViewKey(key,f.sessions[0]!.metadataDataSet)!
    view.updateEditingValue('array','headerDraft',JSON.stringify([{id:'F1',name:'name',label:'名称',order:0,primary:!primary},{name:'memo',label:'备注',order:1,primary}]))
    await body.get('[data-action="save-array-headers"]').trigger('click');await flushPromises()
    expect(wrapper.getComponent({name:'DataSpaceArrayEditor'}).getComponent({name:'FieldJson'}).props('children')).toContainEqual({type:'r-text',props:{field:'memo',label:'备注',maxlength:200}})
    await body.get('[data-action="save-array"]').trigger('click');await flushPromises()
    expect(writes(f),body.text()).toHaveLength(1);expect(instance.isDirty,body.text()).toBe(false);expect(f.fileWrites).toHaveLength(0)
    expect(f.sessions).toHaveLength(1);expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    for(const name of ['Base_DataModel_Field','Base_DataModel_Relation'])expect(f.sessions.at(-1)!.metadataDataSet.getView(name)!.requestState).toBe(name === 'Base_DataModel_Relation' ? RequestState.Loaded : RequestState.Idle)
    const fresh=await f.open('A');await fresh.loadModelFields('M1')
    expect(fresh.getArrayEdit('M1','modelFields').headers()).toContainEqual({id:expect.any(String),name:'memo',label:'备注',order:1,primary,type:'varchar'})
    const output=fresh.definitionDataSet!.getView('OrdersAlias','shared')!
    expect(output.primaryKey).toBe(primary?'memo':'name')
    expect((await output.loadFromServer()).success).toBe(true);expect(output.rows).toMatchObject([{name:'before',memo:'原有值'}])
    output.setSelectedRows(output.rows);expect(output.getSelectedValues()).toEqual([primary?'原有值':'before']);expect(output.value).toBe('before')
  })
  it('edits existing array headers with the shared standard dialog and saves stable field identities', async () => {
    const f=fixture({overviewOnly:true,deferDefinition:true,missing:false,formalProjection: {kind:'model'},allowArrayEdit:true,allowFieldEdit:true,editableFieldProperties:['description','Order'],sourceFields:[
      {rowid:'F1',dataModelId:'M1',Name:'name',description:'名称',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:1,Order:0,allowAIAdd:1},
    ]})
    f.setModelValues({Type:'数组',PrimaryKeyFields:'name',parentField:'name',items:'[{"name":"before"}]'})
    f.stored.set('A',JSON.stringify({scenarioId:'A',tables:{OrdersAlias:{modelBinding:{modelId:'M1',modelName:'Orders'},views:{default:{},shared:{valueField:'name'}}}}}))
    const {wrapper,instance}=await page('?scenarioId=A', true);await select(wrapper,'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const body=new DOMWrapper(document.body)
    await body.get('[data-action="array-headers"]').trigger('click');await flushPromises()
    const headers=wrapper.findComponent({name:'DataSpaceArrayHeaders'}),key=headers.getComponent(RendererForm).props('dataViewKey')
    const view=resolveDataViewKey(key,f.sessions[0]!.metadataDataSet)!
    expect(key).toContain('@ArrayCreate_');expect(body.get('[data-action="save-array"]').attributes('disabled')).toBeDefined()
    const rows = headers.getComponent({name:'JsonArrayRows'})
    expect(rows.getComponent(ElTable).props()).toMatchObject({height:400})
    const columns = rows.findAllComponents(ElTableColumn)
    expect(columns.map(column => column.props())).toMatchObject([
      {label:'列头',minWidth:180},{label:'描述',minWidth:180},{label:'排序',width:120},{label:'主键',width:90,align:'center'},
    ])
    expect(rows.get('input[type="checkbox"]').attributes('disabled')).toBeDefined()
    await rows.get('.el-table__body tbody tr').trigger('click'); await rows.get('[data-json-edit]').trigger('click'); await flushPromises()
    const inputs = rows.findAllComponents(FieldText)
    expect(inputs[0]!.get('input').attributes('maxlength')).toBe('100')
    expect(inputs[1]!.get('input').attributes('maxlength')).toBe('200')
    await inputs[0]!.get('input').setValue('label'); await inputs[1]!.get('input').setValue('标题')
    await inputs[0]!.get('input').trigger('change'); await inputs[1]!.get('input').trigger('change')
    const order = rows.getComponent(ElInputNumber)
    expect(order.props()).toMatchObject({min:0,step:1,controlsPosition:'right'})
    await order.get('.el-input-number__increase').trigger('mousedown', {button: 0}); document.dispatchEvent(new MouseEvent('mouseup')); await flushPromises()
    await rows.get('[data-json-save-row]').trigger('click'); await flushPromises()
    expect(JSON.parse(String(view.getEditingRow('array')?.['headerDraft']))).toMatchObject([{id:'F1',name:'label',label:'标题',order:1,primary:true}])
    await body.get('[data-action="save-array-headers"]').trigger('click');await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.getTable(view.tableName)).toBeUndefined();expect(instance.isDirty).toBe(true)
    await body.get('[data-action="save-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1);expect(instance.isDirty,body.text()).toBe(false)
    expect(f.sessions).toHaveLength(1);expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    const fresh=await f.open('A')
    expect((await fresh.loadModelFields('M1')).rows.find(r=>r['rowid']==='F1')).toMatchObject({Name:'label',description:'标题',Order:1,allowAIAdd:1})
    expect(fresh.metadataDataSet.getView('Base_DataModel')!.rows.find(r=>r['rowid']==='M1')).toMatchObject({parentField:'label',items:'[{"label":"before"}]'})
    expect(f.fileWrites).toHaveLength(1)
    expect(JSON.parse(f.stored.get('A')!).tables.OrdersAlias.views.shared.valueField).toBe('label')
  }, 15_000)
  it('renames an array through the bound standard name field and retains the outer model editor after saving',async()=>{
    const f=fixture({overviewOnly:true,deferDefinition:true,allowArrayEdit:true,allowModelRename:true,formalProjection:{kind:'model'},sourceFields:[{rowid:'F1',dataModelId:'M1',Name:'name',type:'dataModel',FieldType:'string',IsOutput:1,IsPKey:0}]})
    f.setModelValues({Type:'数组',items:'[{"name":"before"}]'})
    const {wrapper,instance}=await page();await select(wrapper,'Orders')
    await wrapper.get('[data-action="edit-array"]').trigger('click');await flushPromises()
    const editor=wrapper.getComponent({name:'DataSpaceArrayEditor'}),name=editor.findAllComponents(FieldText).find(field=>field.props('field')==='Name')!
    expect(name.props('readonly')).toBe(false);await name.get('input').setValue('LocalOrders');await flushPromises()
    expect(f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!.getEditingRow('M1')?.['Name']).toBe('LocalOrders')
    await new DOMWrapper(document.body).get('[data-action="save-array"]').trigger('click');await flushPromises()
    expect(writes(f)).toHaveLength(1);expect(instance.isDirty).toBe(false);expect(f.fileWrites).toHaveLength(1)
    expect(f.sessions).toHaveLength(1);expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    expect(f.sessions.at(-1)!.getModelRename('M1').input.getEditingRow('rename')?.['name']).toBe('LocalOrders')
    expect(wrapper.findAllComponents(RendererDialog).some(dialog=>dialog.props('title')==='编辑前端数组'&&dialog.props('modelValue'))).toBe(false)
    expect((await f.open('A')).metadataDataSet.getView('Base_DataModel')!.rows.find(row=>row['rowid']==='M1')?.['Name']).toBe('LocalOrders')
  })
  it.each([false, true])('previews the selected named view from lazy overview (via group: %s) with typed inputs and no persistence', async viaGroup => {
    const f = fixture({overviewOnly: true, businessRows: {Orders: [{rowid: 'O1', parentId: null}]}})
    const {wrapper} = await page()
    await select(wrapper, 'Orders')
    if (viaGroup) {
      await select(wrapper, '数据视图（2）')
      expect(wrapper.getComponent(DataSpaceViewEditor).props('modelId')).toBe('M1')
      expect(wrapper.getComponent(RendererTabs).props('modelValue')).toBe('views')
    }
    await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    const opened = vi.spyOn(f.sessions[0]!, 'openPreview')
    await sourceButton(editor, 'open-query-preview').trigger('click'); await flushPromises()
    const preview: Awaited<ReturnType<(typeof f.sessions)[number]['openPreview']>> = await opened.mock.results[0]?.value
    const dialog = editor.findAllComponents(RendererDialog).find(item => item.props('title') === '数据预览')!
    expect(dialog.props('width')).toBe('92%'); expect(dialog.props('top')).toBe('4vh')
    expect(dialog.props('destroyOnClose')).toBe(true)
    const field = dialog.findAllComponents(FieldText).find(item => item.props('field') === 'context')!
    await field.get('input').setValue('{"customer":["C1","C2"],"enabled":false}')
    await sourceButton(dialog, 'run-query-preview').trigger('click'); await flushPromises()
    const table = dialog.getComponent(RendererTable)
    expect(table.props('dataViewKey')).toBe('A@Orders@shared')
    expect(table.getComponent(SourceTable).props('data')).toMatchObject([{rowid: 'O1'}])
    const request = f.requests.find(item => JSON.stringify(item.data).includes('"Name":"Orders"'))!
    expect(request).toBeDefined()
    expect(JSON.stringify(request.data)).toContain('C1')
    expect(JSON.stringify(request.data)).toContain('false')
    expect(preview.view.rows[0]).not.toHaveProperty('lingma_sys_params')
    expect(preview.view.rows[0]).not.toHaveProperty('lingma_sys_key')
    expect(preview.view.fieldAccess(preview.view.rows[0]!, 'rowid').write).toBe('denied')
    await preview.view.setPage(2)
    const repeated = f.requests.filter(item => JSON.stringify(item.data).includes('"Name":"Orders"')).at(-1)!
    expect(JSON.stringify(repeated.data)).toContain('C1')
    expect(JSON.stringify(repeated.data)).toContain('false')
    expect(writes(f)).toHaveLength(0); expect(f.fileWrites).toHaveLength(0)
    expect(f.sessions[0]!.definitionStatus).toBe('unloaded')
    expect(() => f.sessions[0]!.definitionDataSet).toThrow('定义投影已失效')
    const previewView = preview.view
    await sourceButton(dialog, 'close-query-preview').trigger('click'); await flushPromises()
    expect(dialog.props('modelValue')).toBe(false)
    expect(preview.disposed).toBe(true)
    expect(previewView.destroyed).toBe(true)
    expect(() => preview.view).toThrow('SCENARIO_VIEW_PREVIEW_STALE')
    expect(f.sessions[0]!.metadataDataSet.destroyed).toBe(false)
    for (const name of ['Base_DataModel_Field', 'Base_DataModel_Relation']) {
      expect(f.sessions[0]!.metadataDataSet.getView(name)!.requestState).toBe(name === 'Base_DataModel_Relation' ? RequestState.Loaded : RequestState.Idle)
    }
  })

  it('opens preview without querying and rejects invalid inputs without dispatching', async () => {
    const f = fixture()
    const {wrapper} = await page()
    await select(wrapper, 'Orders'); await select(wrapper, 'shared')
    const editor = wrapper.getComponent(DataSpaceViewEditor)
    await sourceButton(editor, 'open-query-preview').trigger('click'); await flushPromises()
    const dialog = editor.findAllComponents(RendererDialog).find(item => item.props('title') === '数据预览')!
    const field = dialog.findAllComponents(FieldText).find(item => item.props('field') === 'context')!
    await field.get('input').setValue('[]')
    await sourceButton(dialog, 'run-query-preview').trigger('click'); await flushPromises()
    expect(dialog.getComponent(DataSpaceQueryPreview).text()).toContain('queryContext必须是JSON对象')
    expect(f.requests.filter(item => JSON.stringify(item.data).includes('"Name":"Orders"'))).toHaveLength(0)
    expect(dialog.findComponent(RendererTable).exists()).toBe(false)
  })

  it('preserves a formally empty primary key and quotes special registration names without identifier collisions', async () => {
    const f = fixture({missing: true, sourceInput: true, fixturePrimaryKey: '', sourceFields: []})
    const modelName = '订单-"明细"\n中文'
    f.setModelValues({Name: modelName})
    const session = await f.open('A')
    const content = await session.readApiInfo()
    const models = JSON.parse(content.split('const DataModels = ')[1]!.slice(0, -1))
    expect(models[0]).toEqual({modelId: 'M1', modelName, type: '接口', primaryKey: '', dataViewKeys: []})
    expect(f.fileWrites).toHaveLength(0)
  })

  it('refuses to copy a named view bound to an outdated model registration', async () => {
    const f = fixture()
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {
      modelBinding: {modelId: 'M1', modelName: 'OldOrders'}, views: {default: {}},
    }}}))
    const session = await f.open('A')
    await expect(session.readApiInfo()).rejects.toThrow('模型绑定已失效')
    expect(f.fileWrites).toHaveLength(0)
  })

  it('refuses copied bindings when a formal model resolves to multiple internal tables', async () => {
    const f = fixture()
    const table = {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}}
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {First: table, Second: table}}))
    const session = await f.open('A')
    await expect(session.readApiInfo()).rejects.toThrow('模型绑定不唯一')
    expect(f.fileWrites).toHaveLength(0)
  })

  it('copies unbound models when the scenario file is missing and never guesses primary keys', async () => {
    const f = fixture({missing: true, fixturePrimaryKey: 'orderId', sourceFields: [{rowid: 'FK', dataModelId: 'M1', Name: 'orderId', AsName: 'externalId', type: 'dataModel', IsPKey: 1, IsOutput: 1, FieldType: 'string'}]})
    const session = await f.open('A')
    const content = await session.readApiInfo()
    const models = JSON.parse(content.split('const DataModels = ')[1]!.slice(0, -1))
    expect(models).toEqual([
      {modelId: 'M1', modelName: 'Orders', type: '数据库', primaryKey: 'externalId', dataViewKeys: []},
      {modelId: 'M2', modelName: 'Customers', type: '数据库', primaryKey: 'rowid', dataViewKeys: []},
    ])
    expect(f.fileWrites).toHaveLength(0); expect(f.stored.has('A')).toBe(false)
  })

  it('refuses API copies from incomplete model metadata and keeps drafts intact', async () => {
    const clean = fixture(), other = await clean.open('A')
    const models = other.metadataDataSet.getView('Base_DataModel', 'default')!
    models.queryContext = {dataSpaceId: 'OTHER'}
    await expect(other.readApiInfo()).rejects.toThrow('未完整确认')
    models.queryContext = {dataSpaceId: 'A'}
    expect(() => models.updateEditingValue('M1', 'description', 'stale')).toThrow('DATA_VIEW_RESULT_STALE')
    await models.refresh()
    models.updateEditingValue('M1', 'description', 'unsaved')
    await expect(other.readApiInfo()).rejects.toThrow(/未提交|未完整确认/)
    expect(models.getEditingRow('M1')?.['description']).toBe('unsaved')
    expect(clean.fileWrites).toHaveLength(0)
  })

  it('does not copy an API result after metadata changes or application scope expires', async () => {
    const f = fixture(), writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {clipboard: {writeText}})
    const {wrapper} = await page()
    const release = f.holdDefinitionRead()
    await wrapper.get('[data-action="copy-api"]').trigger('click'); await flushPromises()
    f.setModelValues({description: 'changed remotely'})
    await f.sessions[0]!.metadataDataSet.getView('Base_DataModel', 'default')!.loadFromServer()
    release(); await flushPromises()
    expect(writeText).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('定义已变化')
    const releaseScope = f.holdDefinitionRead()
    await wrapper.get('[data-action="copy-api"]').trigger('click'); await flushPromises()
    f.invalidate(); releaseScope(); await flushPromises()
    expect(writeText).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('API 信息已复制')
  })

  it('reports clipboard denial without a false success and allows explicit retry', async () => {
    fixture()
    const writeText = vi.fn().mockRejectedValueOnce(new Error('clipboard denied')).mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {clipboard: {writeText}})
    const {wrapper, instance} = await page()
    await wrapper.get('[data-action="copy-api"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('clipboard denied')
    expect(wrapper.text()).not.toContain('API 信息已复制')
    expect(instance.isDirty).toBe(false)
    await wrapper.get('[data-action="copy-api"]').trigger('click'); await flushPromises()
    expect(writeText).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('API 信息已复制')
  })

  it('keeps API copy results scoped to each open page and ignores a disposed page', async () => {
    const f = fixture(), writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {clipboard: {writeText}})
    const a = await page(), b = await page('?scenarioId=B')
    await b.wrapper.get('[data-action="copy-api"]').trigger('click'); await flushPromises()
    expect(writeText.mock.calls[0]![0]).toContain('const DataSetId = "B"')
    expect(a.wrapper.text()).not.toContain('API 信息已复制')
    const release = f.holdDefinitionRead()
    await a.wrapper.get('[data-action="copy-api"]').trigger('click'); await flushPromises()
    a.wrapper.unmount(); release(); await flushPromises()
    expect(writeText).toHaveBeenCalledTimes(1)
  })

  it('copies formal model identities, primary keys and all named view bindings without writing definitions', async () => {
    const f = fixture(), writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {clipboard: {writeText}})
    const {wrapper, instance} = await page()
    await wrapper.get('[data-action="copy-api"]').trigger('click'); await flushPromises()
    expect(writeText).toHaveBeenCalledTimes(1)
    const copied = String(writeText.mock.calls[0]![0])
    expect(copied).toContain('const DataSetId = "A";')
    const models = JSON.parse(copied.split('const DataModels = ')[1]!.slice(0, -1))
    expect(models).toEqual([
      {modelId: 'M1', modelName: 'Orders', type: '数据库', primaryKey: 'rowid', dataViewKeys: ['A@Orders@default', 'A@Orders@shared']},
      {modelId: 'M2', modelName: 'Customers', type: '数据库', primaryKey: 'rowid', dataViewKeys: ['A@Customers@default', 'A@Customers@shared']},
    ])
    expect(f.sessions[0]!.definitionStatus).toBe('unloaded')
    await f.sessions[0]!.loadDefinition()
    for (const model of models) for (const key of model.dataViewKeys) {
      expect(resolveDataViewKey(key, f.sessions[0]?.definitionDataSet)?.dataTable?.modelBinding?.modelName).toBe(model.modelName)
    }
    expect(copied).not.toMatch(/token-|lingma_sys|OrderSource|CustomerSource/)
    expect(wrapper.text()).toContain('API 信息已复制')
    expect(f.fileWrites).toHaveLength(0)
    expect(f.requests.every(request => !request.url?.includes('BatchTableOperate'))).toBe(true)
    expect(instance.isDirty).toBe(false)
  })

  it('copies API information through host copyText instead of navigator.clipboard', async () => {
    fixture()
    const writeText = vi.fn().mockResolvedValue(undefined)
    const copyText = vi.fn(async (_text: string) => {})
    vi.stubGlobal('navigator', {clipboard: {writeText}})
    const path = '/features/data-platform/data-set-management/design/ui/data-set-design-page'
    const entry = getVuePageEntry(path)
    expect(entry).toBeDefined()
    const component = (await entry!.load()).default
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const Host = defineComponent({setup() {
      const pageService: PageServiceCapability = {...createTestPageService(router), copyText}
      useSparkComponent({type: 'design-copy-host'}).sparkProvide(PAGE_SERVICE, pageService)
      return () => h(component, {targetId: 'A'})
    }})
    const dynamic = createDynamicRouter({router, pageComponent: Host, componentMap: {[path]: Host},
      loadNavigation: async () => ({id: 'root', title: 'Root', childPlacement: 'header',
        items: [{id: 'design', title: '数据空间设计', path, itemKind: 'system-page'}]})})
    await dynamic.registerRoutes()
    await router.push(`${path}?scenarioId=A`)
    const instance = dynamic.getSystemPageInstance(router.currentRoute.value)!
    const wrapper = mount(instance.view, {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()],
      stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false, JsonTreeEditor: true, SparkJsonEditor: true, 'el-button': ElButton,
        'el-table': SourceTable, 'el-table-column': ElTableColumn}}})
    await flushPromises()
    await wrapper.get('[data-action="copy-api"]').trigger('click'); await flushPromises()
    expect(copyText).toHaveBeenCalledTimes(1)
    expect(writeText).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('API 信息已复制')
    wrapper.unmount()
  })

  it('restores reference computed creation: confirm stages, multiple additions stay editable, top save submits one batch', async () => {
    const f = fixture({allowFieldAdd: true, allowFieldEdit: true, editableFieldProperties: ['description', 'AsName'], sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', AsName: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1, ValueFun: ''},
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', AsName: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1, description: '金额', ValueFun: ''},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    const editor = wrapper.get('[aria-label="字段配置编辑"]'), view = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const createDom = () => new DOMWrapper(document.body.querySelector('.data-space-field-create')!.closest('.el-dialog')!)
    view.updateEditingValue('F1', 'description', '旧字段修改'); await flushPromises()
    for (const name of ['total', 'tax']) {
      expect(editor.get('[data-action="create-field"]').attributes('disabled')).toBeUndefined()
      await editor.get('[data-action="create-field"]').trigger('click'); await flushPromises()
      const dialog = wrapper.findAllComponents(RendererDialog).find((dialog: VueWrapper<InstanceType<typeof RendererDialog>>) => dialog.props('title') === '添加计算字段')!
      expect(dialog.props()).toMatchObject({width: '420px', appendToBody: true, destroyOnClose: true})
      const form = createDom().getComponent(RendererForm)
      expect(form.props('dataViewKey')).toMatch(/^META@FieldCreate_.*@default$/)
      expect(form.props('labelWidth')).toBe('68px')
      expect(createDom().getComponent(FieldTextarea).get('textarea').attributes()).toMatchObject({rows: '4', maxlength: '200'})
      expect(form.findAllComponents(FieldText).map(item => item.props('field'))).toEqual(['Name'])
      expect(form.findAllComponents(FieldCheckbox)).toHaveLength(0)
      await writeBound(createDom(), 'Name', name)
      await createDom().get('[data-action="save-field-create"]').trigger('click'); await flushPromises()
      expect(writes(f)).toHaveLength(0); expect(instance.isDirty).toBe(true)
    }
    const row = view.rows.find(row => row['Name'] === 'total')!
    editor.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', row); await flushPromises()
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await writeBound(fieldContractDom(), 'description', '撤销弹窗修改')
    await fieldContractDom().get('[data-action="cancel-field-editor"]').trigger('click'); await flushPromises()
    expect(view.getEditingRow(String(row['rowid']))?.['description']).toBe('')
    expect(view.dirtyTracking.pendingCreateIds.size).toBe(2)
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
    expect(f.fileWrites).toEqual([])
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet!.getTable('OrdersAlias')!.columns.map(column => column.name)).toEqual(expect.arrayContaining(['total', 'tax']))
    expect(f.created.get('Base_DataModel_Field')?.map(field => field['AsName'])).toEqual(['', ''])
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field')!.rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('旧字段修改')
  })

  it('restores the two-input computed editor and preserves other drafts through cancel, confirmation and top save', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['Name', 'description'], sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', AsName: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'TOTAL', dataModelId: 'M1', Name: 'total', AsName: 'totalOutput', type: 'dataModel', FieldType: '计算字段',
        IsPKey: 0, IsOutput: 1, description: '合计', ValueFun: ''},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    const editor = wrapper.get('[aria-label="字段配置编辑"]'), view = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    editor.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] === 'TOTAL')); await flushPromises()
    view.updateEditingValue('TOTAL', 'description', '打开前草稿'); view.updateEditingValue('PK', 'description', '其他字段草稿'); await flushPromises()
    const open = async () => {await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()}
    await open()
    const dialog = editor.findAllComponents(RendererDialog).find((item: VueWrapper<InstanceType<typeof RendererDialog>>) => item.props('title') === '编辑计算字段')
    expect(dialog?.props()).toMatchObject({width: '420px', appendToBody: true, destroyOnClose: true})
    expect(fieldContractDom().findAll('[data-field-property]').map(item => item.attributes('data-field-property'))).toEqual(['Name', 'description'])
    expect(fieldContractDom().getComponent(RendererForm).props()).toMatchObject({dataViewKey: 'META@Base_DataModel_Field@modelFields' as DataViewKey, labelWidth: '68px'})
    expect(fieldContractDom().get('[data-field-property="Name"] input').attributes('maxlength')).toBe('100')
    expect(fieldContractDom().getComponent(FieldTextarea).get('textarea').attributes()).toMatchObject({rows: '4', maxlength: '200'})
    await writeBound(fieldContractDom(), 'Name', 'cancelled')
    await writeBound(fieldContractDom(), 'description', '弹窗草稿')
    await fieldContractDom().get('[data-action="cancel-field-editor"]').trigger('click'); await flushPromises()
    expect(view.getEditingPatch('TOTAL')).toEqual({description: '打开前草稿'})
    expect(view.getEditingPatch('PK')).toEqual({description: '其他字段草稿'})
    await open()
    await writeBound(fieldContractDom(), 'Name', '   ')
    await writeBound(fieldContractDom(), 'description', '  新说明  ')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(fieldContractDom().text()).toContain('名称必须是有效非空文本')
    await writeBound(fieldContractDom(), 'Name', '  adjustedTotal  ')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(document.body.querySelector('.data-space-field-contract')).toBeNull()
    expect(view.getEditingPatch('TOTAL')).toEqual({Name: 'adjustedTotal', description: '新说明'})
    expect(writes(f)).toHaveLength(0); expect(instance.isDirty).toBe(true)
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
    const reopened = await f.open('A'), fields = await reopened.loadModelFields('M1')
    expect(fields.rows.find(row => row['rowid'] === 'TOTAL')).toMatchObject({Name: 'adjustedTotal', description: '新说明',
      AsName: 'totalOutput', FieldType: '计算字段', IsOutput: 1, IsPKey: 0, ValueFun: ''})
    expect(fields.rows.find(row => row['rowid'] === 'PK')?.['description']).toBe('其他字段草稿')
  })

  it('keeps source-field settings and cancels only changes made since opening', async () => {
    const f = fixture({allowFieldEdit: true, editableFieldProperties: ['description', 'AsName'], sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', AsName: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', AsName: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1, description: '金额'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    const editor = wrapper.get('[aria-label="字段配置编辑"]'), view = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    editor.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] === 'F1')); await flushPromises()
    view.updateEditingValue('F1', 'description', '打开前草稿'); view.updateEditingValue('PK', 'description', '另一行草稿'); await flushPromises()
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    const contract = (): VueWrapper<InstanceType<typeof RendererDialog>> | undefined => editor.findAllComponents(RendererDialog).find((dialog: VueWrapper<InstanceType<typeof RendererDialog>>) => dialog.props('title') === '编辑字段合同')
    expect(contract(), editor.text()).toBeDefined()
    let dialog = contract()!
    expect(dialog.props('title')).toBe('编辑字段合同'); expect(dialog.props('width')).toBe('420px')
    expect(dialog.props('appendToBody')).toBe(true); expect(dialog.props('destroyOnClose')).toBe(true)
    expect(fieldContractDom().findAll('[data-field-property]').map(item => item.attributes('data-field-property'))).toEqual(['Name', 'description', 'FieldType', 'AsName', 'IsOutput', 'IsPKey'])
    expect(dialog.findComponent(FieldValueFunction).exists()).toBe(false)
    expect(fieldContractDom().getComponent(FieldTextarea).get('textarea').attributes()).toMatchObject({rows: '4', maxlength: '200'})
    expect(fieldContractDom().get('[data-field-property="Name"] input').attributes('disabled')).toBeDefined()
    expect(fieldContractDom().get('[data-field-property="AsName"] input').attributes('maxlength')).toBe('100')
    await writeBound(fieldContractDom(), 'description', '本次弹窗草稿')
    await fieldContractDom().get('[data-action="cancel-field-editor"]').trigger('click'); await flushPromises()
    expect(contract()).toBeUndefined()
    expect(view.getEditingPatch('F1')).toEqual({description: '打开前草稿'})
    expect(view.getEditingPatch('PK')).toEqual({description: '另一行草稿'})
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    dialog = contract()!
    await writeBound(fieldContractDom(), 'description', '确认字段修改')
    await writeBound(fieldContractDom(), 'AsName', ' amount ')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(contract()).toBeDefined()
    expect(fieldContractDom().text()).toContain('无首尾空白')
    await writeBound(fieldContractDom(), 'AsName', 'amount')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(view.getEditingPatch('F1')).toEqual({description: '确认字段修改'})
    expect(writes(f)).toHaveLength(0); expect(instance.isDirty).toBe(true)
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1); expect(instance.isDirty).toBe(false)
    const reopened = await f.open('A')
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field')!.rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('确认字段修改')
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field')!.rows.find(row => row['rowid'] === 'PK')?.['description']).toBe('另一行草稿')
  })

  it('binds the reference primary checkbox to original drafts, cancels both flags and saves the confirmed key with field changes', async () => {
    const f = fixture({allowSourceEdit: true, allowFieldEdit: true, editableFieldProperties: ['IsPKey', 'IsOutput', 'description'], sourceFields: [
      {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', AsName: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'F1', dataModelId: 'M1', Name: 'code', AsName: 'businessCode', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 0},
    ]})
    f.setModelValues({Type: 'JSON', PrimaryKeyFields: 'rowid'})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    await openModelFieldsTab(wrapper)
    const editor = wrapper.get('[aria-label="字段配置编辑"]'), session = f.sessions[0]!, view = session.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    const open = async (id: string) => {
      editor.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] === id)); await flushPromises()
      await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    }
    await open('F1')
    await fieldContractDom().get('[data-field-property="IsPKey"] input').setValue(true); await flushPromises()
    expect(view.getEditingRow('F1')).toMatchObject({IsPKey: 1, IsOutput: 1})
    expect(fieldContractDom().get('[data-field-property="IsOutput"] input').attributes('disabled')).toBeDefined()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(fieldContractDom().text()).toContain('另一个正式主键')
    await fieldContractDom().get('[data-action="cancel-field-editor"]').trigger('click'); await flushPromises()
    expect(view.getEditingPatch('F1')).toBeUndefined(); expect(instance.isDirty).toBe(false)
    await open('PK'); await fieldContractDom().get('[data-field-property="IsPKey"] input').setValue(false); await flushPromises()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    await open('F1'); await fieldContractDom().get('[data-field-property="IsPKey"] input').setValue(true); await flushPromises()
    await writeBound(fieldContractDom(), 'description', '新主键')
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(0); expect(instance.isDirty).toBe(true)
    expect(wrapper.get('[data-action="save-model-workspace"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f), wrapper.findAll('[role="alert"]').map(item => item.text()).join('\n')).toHaveLength(1); expect(instance.isDirty).toBe(false)
    expect(f.modelRow()).toMatchObject({PrimaryKeyFields: 'code'})
    expect(view.rows.find(row => row['rowid'] === 'F1')).toMatchObject({IsPKey: 1, IsOutput: 1, description: '新主键'})
  })

  it('keeps a mixed native primary workspace capture unknown through the field recovery button', async () => {
    const f = fixture({partialFieldWriteId: 'F1', allowSourceEdit: true, allowFieldEdit: true,
      editableFieldProperties: ['IsPKey', 'IsOutput'], sourceFields: [
        {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', AsName: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
        {rowid: 'F1', dataModelId: 'M1', Name: 'code', AsName: 'businessCode', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 0},
      ]})
    f.setModelValues({Type: 'JSON', PrimaryKeyFields: 'rowid'})
    const {wrapper, instance} = await page('?scenarioId=A', true); await select(wrapper, 'Orders'); await openModelFieldsTab(wrapper)
    const editor = wrapper.get('[aria-label="字段配置编辑"]'), view = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'modelFields')!
    editor.getComponent(RendererTable).getComponent(ElTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] === 'PK')); await flushPromises()
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await fieldContractDom().get('[data-field-property="IsPKey"] input').setValue(false); await flushPromises()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    editor.getComponent(RendererTable).getComponent(ElTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] === 'F1')); await flushPromises()
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await fieldContractDom().get('[data-field-property="IsPKey"] input').setValue(true); await flushPromises()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    f.loseNextResponse()
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f), wrapper.findAll('[role="alert"]').map(item => item.text()).join('\n')).toHaveLength(1)
    expect(view.hasUnconfirmedSave).toBe(true)
    const modelView = f.sessions[0]!.metadataDataSet.getView('Base_DataModel')!
    expect(modelView.hasUnconfirmedSave).toBe(true)
    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(modelView.hasUnconfirmedSave).toBe(true)
    expect(instance.isDirty).toBe(true)
    expect(writes(f)).toHaveLength(1)
    expect(wrapper.findAll('[role="alert"]').map(item => item.text()).join('\n')).toMatch(/SPARK_SAVE_UNVERIFIABLE|未能确认|无法确认/)
  }, 30_000)

  it('keeps the original primary workspace batch pending when the database rows did not change', async () => {
    const f = fixture({omitModelWrite: true, omitAllFieldChanges: true, allowSourceEdit: true, allowFieldEdit: true,
      editableFieldProperties: ['IsPKey', 'IsOutput'], sourceFields: [
        {rowid: 'PK', dataModelId: 'M1', Name: 'rowid', AsName: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
        {rowid: 'F1', dataModelId: 'M1', Name: 'code', AsName: 'businessCode', type: 'dataModel', FieldType: 'string', IsPKey: 0, IsOutput: 0},
      ]})
    f.setModelValues({Type: 'JSON', PrimaryKeyFields: 'rowid'})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders'); await openModelFieldsTab(wrapper)
    const editor = wrapper.get('[aria-label="字段配置编辑"]'), dataSet = f.sessions[0]!.metadataDataSet
    const view = dataSet.getView('Base_DataModel_Field', 'modelFields')!, modelView = dataSet.getView('Base_DataModel')!
    editor.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] === 'PK')); await flushPromises()
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await fieldContractDom().get('[data-field-property="IsPKey"] input').setValue(false); await flushPromises()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    editor.getComponent(RendererTable).getComponent(SourceTable).vm.$emit('current-change', view.rows.find(row => row['rowid'] === 'F1')); await flushPromises()
    await editor.get('[data-action="edit-field"]').trigger('click'); await flushPromises()
    await fieldContractDom().get('[data-field-property="IsPKey"] input').setValue(true); await flushPromises()
    await fieldContractDom().get('[data-action="close-field-editor"]').trigger('click'); await flushPromises()
    f.loseNextResponse(); await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(view.hasUnconfirmedSave).toBe(true); expect(modelView.hasUnconfirmedSave).toBe(true)
    await wrapper.get('[data-action="verify-model"]').trigger('click'); await flushPromises()
    expect(wrapper.findAll('[role="alert"]').map(alert => alert.text()).join(';')).toContain('3 字段呈现')
    expect(view.hasUnconfirmedSave).toBe(true); expect(modelView.hasUnconfirmedSave).toBe(true)
    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(view.hasUnconfirmedSave).toBe(true); expect(modelView.hasUnconfirmedSave).toBe(true)
    expect(view.getEditingRow('F1')?.['IsPKey']).toBe(1)
    expect(f.modelRow()).toMatchObject({PrimaryKeyFields: 'rowid'})
    expect(wrapper.findAll('[role="alert"]').map(alert => alert.text()).join(';')).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(instance.isDirty).toBe(true); expect(writes(f)).toHaveLength(1)
  }, 30_000)

  it('recovers an invalid native receipt from the field workspace by adopting current formal rows', async () => {
    const f = fixture({allowSourceEdit: true, allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsOutput: 1, description: '金额'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const session = f.sessions[0]!, dataSet = session.metadataDataSet
    await openModelFieldsTab(wrapper)
    const fieldView = dataSet.getView('Base_DataModel_Field', 'modelFields')!
    fieldView.updateEditingValue('F1', 'description', '最终字段值')
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', '最终模型值')
    const nativeSave = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementation(async (...args) => {
      const result = await nativeSave(...args)
      return result.data ? {...result, data: {...result.data, viewResults: []}} : result
    })
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    expect(fieldView.hasUnconfirmedSave).toBe(false)
    expect(dataSet.getView('Base_DataModel')?.hasUnconfirmedSave).toBe(false)
    expect(instance.isDirty).toBe(true)

    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()

    expect(writes(f)).toHaveLength(1)
    expect(fieldView.rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('最终字段值')
    expect(dataSet.getView('Base_DataModel')?.rows.find(row => row['rowid'] === 'M1')?.['description']).toBe('最终模型值')
    expect(instance.isDirty).toBe(false)
    expect(wrapper.text()).toContain('已读取并采用当前正式结果')
  }, 30_000)

  it('preserves a second-view edit while adopting an invalid receipt across the original workspace', async () => {
    const f = fixture({allowSourceEdit: true, allowFieldEdit: true, editableFieldProperties: ['description'], sourceFields: [
      {rowid: 'F1', dataModelId: 'M1', Name: 'amount', type: 'dataModel', FieldType: 'number', IsOutput: 1, description: '金额'},
    ]})
    const {wrapper, instance} = await page(); await select(wrapper, 'Orders')
    const dataSet = f.sessions[0]!.metadataDataSet
    await openModelFieldsTab(wrapper)
    const fieldView = dataSet.getView('Base_DataModel_Field', 'modelFields')!
    fieldView.updateEditingValue('F1', 'description', '最终字段值')
    await writeBound(wrapper.getComponent(DataSpaceModelEditor), 'description', '最终模型值')
    const nativeSave = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementation(async (...args) => {
      const result = await nativeSave(...args)
      return result.data ? {...result, data: {...result.data, viewResults: []}} : result
    })
    await wrapper.get('[data-action="save-model-workspace"]').trigger('click'); await flushPromises()
    expect(writes(f)).toHaveLength(1)
    const modelView = dataSet.getView('Base_DataModel')!
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const load = modelView.loadFromServer.bind(modelView), held = vi.fn()
    vi.spyOn(modelView, 'loadFromServer').mockImplementationOnce(async options => {
      held(); const result = await load(options); await gate; return result
    })

    expect(wrapper.get('[data-action="verify-field"]').text()).toBe('读取并采用当前正式结果')
    await wrapper.get('[data-action="verify-field"]').trigger('click')
    await vi.waitFor(() => expect(held).toHaveBeenCalledTimes(1))
    fieldView.updateEditingValue('F1', 'description', '回读期间新修改')
    release(); await flushPromises()
    expect(fieldView.getEditingRow('F1')?.['description']).toBe('回读期间新修改')
    expect(instance.isDirty).toBe(true)
    expect(writes(f)).toHaveLength(1)
    expect(wrapper.text()).toContain('读取当前正式结果期间出现新草稿')

    await wrapper.get('[data-action="verify-field"]').trigger('click'); await flushPromises()
    expect(fieldView.rows.find(row => row['rowid'] === 'F1')?.['description']).toBe('最终字段值')
    expect(modelView.rows.find(row => row['rowid'] === 'M1')?.['description']).toBe('最终模型值')
    expect(instance.isDirty).toBe(false)
    expect(writes(f)).toHaveLength(1)
  }, 30_000)
})
