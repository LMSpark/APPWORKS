import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {defineComponent, h} from 'vue'
import ElementPlus, {ElSelect, ElInputNumber} from 'element-plus'
import {Spark, registerAllRenderers, RendererForm, FieldText, RendererTable, RendererButton} from '@spark-appworks/spark-component'
import {hasDetachedCreateDrafts, RequestState, type DataRow, type DataSet} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {LowcodeDataCode} from '@/platform-adapters/resources/structured-config/data-code/resource'
import {CodeExampleWorkspace} from '@/platform-adapters/resources/structured-config/data-code/example-workspace'
import {createSourceDataSet, sourceRecords} from './source-picker/fixture'
import SequenceSelectorDialog from '@/views/features/data-platform/structured-config/data-code/ui/sequence-selector-dialog.vue'
import TimeStringDialog from '@/views/features/data-platform/structured-config/data-code/ui/time-string-dialog.vue'
import ParentCodeDialog from '@/views/features/data-platform/structured-config/data-code/ui/parent-code-dialog.vue'
import DataCodeEditor from '@/views/features/data-platform/structured-config/data-code/ui/data-code-editor-page.vue'
import {codeService, designCall, designText} from './data-code.fixture'

const state = vi.hoisted(() => ({current: undefined as unknown as ReturnType<typeof codeService>}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return state.current.http},
  lowcodeApi: {readRequestScope: () => state.current.readRequestScope(), dataSpace: {
    get design() {return state.current}, get runtime() {return state.current.runtime},
  }},
  lowcodeDesignFileUpload: async () => {throw new Error('unexpected file upload')},
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {readText: async (id: string) => id === '868E62F90DB8118C74CDC9F6BCA61157' ? designText : null}}),
}))
const wrappers: VueWrapper[] = []
const originalStubs = {...config.global.stubs}
beforeEach(() => {
  state.current = codeService(); registerAllRenderers()
  const stubs = {...originalStubs}
  for (const name of ['SparkComponentRenderer', 'spark-component-renderer', 'el-table', 'el-table-column']) delete stubs[name]
  config.global.stubs = stubs
})
afterEach(() => {wrappers.splice(0).forEach(w => w.unmount()); config.global.stubs = originalStubs; vi.restoreAllMocks()})
async function open(query: Record<string, string> = {codeDesignId: 'C1', applicationId: 'A'}, hostTarget?: {applicationId?: string; codeDesignId?: string; create?: boolean}) {
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/editor', component: DataCodeEditor,
    props: route => ({call:designCall(),create:false,...(hostTarget ?? route.query)}), meta: {blueprintScenarioId: 'A133D679691178F192D7E9DA06829506'}}, {path: '/other', component: {template: '<p>其他页</p>'}}]})
  await router.push({path: '/editor', query}); await router.isReady()
  const wrapper = mount(defineComponent({setup: () => () => h(RouterView)}), {attachTo: document.body,
    global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  wrappers.push(wrapper); await flushPromises()
  return {wrapper, router}
}

describe('code editor formal main and node views', () => {
  it('reads the same formal design again while retaining both layers of segment edits', async () => {
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor')
    await open()
    const ds: DataSet = await loaded.mock.results[0]!.value
    const nodes = ds.getView('Base_CodeNodeDesign')!
    await vi.waitFor(() => expect(nodes.rows.map(row => row['rowid'])).toEqual(['N1']))
    await nodes.editRowById('N1', {ParameterName: 'staged'})
    nodes.updateEditingValue('N1', 'ParameterName', 'in editor')
    const http = state.current.http, readsBefore = http.reads.length
    expect(await nodes.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
    expect(http.reads.slice(readsBefore).map(read => read.table)).toEqual(['Base_CodeNodeDesign'])
    expect(nodes.rows.map(row => [row['rowid'], row['ParameterName']])).toEqual([['N1', 'staged']])
    expect(nodes.getEditingPatch('N1')).toEqual({ParameterName: 'in editor'})
    expect(http.saves).toEqual([])
    expect(await ds.saveChanges({views: [nodes]})).toMatchObject({success: true})
    expect(http.saves.map(save => [save.table, save.changed[0]?.['rowid'], save.changed[0]?.['ParameterName']]))
      .toEqual([['Base_CodeNodeDesign', 'N1', 'in editor']])
  })

  it('protects the previous segment draft when the formal design switches and resumes only on its original parent', async () => {
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor')
    await open()
    const ds: DataSet = await loaded.mock.results[0]!.value
    const main = ds.getView('Base_CodeDesign')!, nodes = ds.getView('Base_CodeNodeDesign')!
    await vi.waitFor(() => expect(nodes.rows.map(row => row['rowid'])).toEqual(['N1']))
    const originalInputs = main.queryContext, http = state.current.http
    await nodes.editRowById('N1', {ParameterName: 'staged'})
    main.queryContext = {...originalInputs, applicationId: 'B', codeDesignId: 'C2'}
    await main.refresh()
    expect(main.currentRow?.['rowid']).toBe('C2')
    const readsBefore = http.reads.length
    expect(await nodes.requestRefresh({defer: false})).toMatchObject({success: false})
    expect(http.reads).toHaveLength(readsBefore)
    expect(nodes.rows[0]).toMatchObject({rowid: 'N1', ParameterName: 'staged'})
    expect(() => nodes.captureReadResult()).toThrow()
    const attempted = await Promise.allSettled([ds.saveChanges({views: [nodes]})])
    expect(attempted[0]).not.toMatchObject({status: 'fulfilled', value: {success: true}})
    expect(http.saves).toEqual([])
    main.queryContext = originalInputs
    await main.refresh()
    expect(main.currentRow?.['rowid']).toBe('C1')
    expect(await nodes.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
    expect(nodes.rows[0]).toMatchObject({rowid: 'N1', ParameterName: 'staged'})
    expect(http.saves).toEqual([])
  })

  it('invalidates in-flight segment readback when the selection leaves and returns to the same formal design', async () => {
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor')
    await open()
    const ds: DataSet = await loaded.mock.results[0]!.value
    const main = ds.getView('Base_CodeDesign')!, nodes = ds.getView('Base_CodeNodeDesign')!
    await vi.waitFor(() => expect(nodes.rows.map(row => row['rowid'])).toEqual(['N1']))
    await nodes.editRowById('N1', {ParameterName: 'staged'})
    const http = state.current.http, readsBefore = http.reads.length, originalRows = nodes.rows
    const completed = vi.fn()
    nodes.events.on('requestCompleted', completed)
    let release = (): void => {}
    const pending = new Promise<void>(resolveRead => {release = resolveRead})
    http.beforeDefinitionRead = async table => {if (table === 'Base_CodeNodeDesign') await pending}
    const reread = nodes.requestRefresh({defer: false})
    try {
      await vi.waitFor(() => expect(http.reads).toHaveLength(readsBefore + 1))
      main.setSelectedRows([])
      main.setSelectedRows(main.rows)
    } finally {delete http.beforeDefinitionRead; release()}
    expect(await reread).toMatchObject({success: false, refreshStatus: 'invalidated'})
    expect(completed).not.toHaveBeenCalled()
    expect(nodes.rows).toBe(originalRows)
    expect(nodes.rows[0]).toMatchObject({rowid: 'N1', ParameterName: 'staged'})
    expect(await nodes.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
    expect(completed).toHaveBeenCalledTimes(1)
    expect(http.saves).toEqual([])
  })

  it('waits for the exact original parent selection before restoring an edit made during a confirmed segment add', async () => {
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor')
    await open()
    const ds: DataSet = await loaded.mock.results[0]!.value
    const main = ds.getView('Base_CodeDesign')!, nodes = ds.getView('Base_CodeNodeDesign')!
    const http = state.current.http
    await vi.waitFor(() => expect(nodes.rows.map(row => row['rowid'])).toEqual(['N1']))
    http.records['Base_CodeDesign']!.push({rowid: 'C3', AppID: 'A', Name: '同应用的另一编码方案'})
    main.filterExpression = {field: 'AppID', operator: 'eq', value: 'A'}
    await main.refresh()
    const originalParent = main.rows.find(row => row['rowid'] === 'C1')!
    main.setSelectedRows([originalParent])
    await vi.waitFor(() => expect(nodes.rows.map(row => row['rowid'])).toEqual(['N1']))
    const added = await nodes.addRow({CodeDesignID: 'C1', NodeNo: 2, NodeType: 2, ParameterName: 'original', CodeNodeDesignJson: '{"ConstString":"original"}'})
    if ('success' in added) throw new Error('Expected a staged segment')
    const id = nodes.getPkKey(added)!
    let start = (): void => {}, release = (): void => {}
    const started = new Promise<void>(resolveWrite => {start = resolveWrite})
    const pending = new Promise<void>(resolveWrite => {release = resolveWrite})
    http.beforeSave = async () => {start(); await pending}
    const writing = ds.saveChanges({views: [{tableName: nodes.tableName, viewId: nodes.viewId, ids: [id]}]})
    const settled = Promise.allSettled([writing])
    try {
      await Promise.race([started, writing.then(() => {throw new Error('Expected the write to reach the formal fixture')})])
      await nodes.editRowById(id, {ParameterName: 'after submit'})
      const input = nodes.queryContext
      nodes.queryContext = {...input, temporarySelection: 'different'}
      nodes.queryContext = input
    } finally {delete http.beforeSave; release()}
    expect((await settled)[0]).toMatchObject({status: 'rejected', reason: expect.objectContaining({message: expect.stringContaining('原保存已确认')})})
    expect(hasDetachedCreateDrafts(nodes)).toBe(true)
    main.setSelectedRows(main.rows)
    await vi.waitFor(() => expect(nodes.rows.some(row => nodes.getPkKey(row) === id)).toBe(true))
    expect(nodes.getEditingPatch(id)).toBeUndefined()
    expect(hasDetachedCreateDrafts(nodes)).toBe(true)
    main.setSelectedRows([originalParent])
    await vi.waitFor(() => expect(nodes.getEditingPatch(id)).toEqual({ParameterName: 'after submit'}))
    expect(hasDetachedCreateDrafts(nodes)).toBe(false)
    expect(http.saves).toHaveLength(1)
  })

  it('hosts the code design runtime through the shared native session', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/views/features/data-platform/structured-config/data-code/ui/data-code-editor-page.vue'), 'utf8')
    expect(source).toContain('deferredScenarioIds: [LowcodeDataCode.referenceScenarioId]')
    expect(source).toContain('scenarioInputs: {[scene]: {applicationId: app, codeDesignId: code}}')
  })
  it.each([['time',3,'时间字符串'],['parent',5,'父编码串']] as const)('opens %s fields from the unsaved business table mapping',async(kind,type,label)=>{
    state.current.http.records['Base_CodeNodeDesign']![0]={rowid:'N1',CodeDesignID:'C1',NodeNo:1,NodeType:type,ParameterName:'规则',CodeNodeDesignJson:kind==='time'?'{"DateFormat":"yyyyMMdd"}':'{}'}
    state.current.http.records['Dict_CodeNodeType']!.push({rowid:'RULE',val:String(type),txt:label})
    state.current.http.records['Base_TblField']=[{rowid:'OLD',tblid:'T1',enname:'old_field',cnname:'旧表字段'},{rowid:'NEW',tblid:'T_NEW',enname:'new_field',cnname:'新表字段'}]
    const loaded=vi.spyOn(LowcodeDataCode,'loadEditor'),{wrapper}=await open()
    await vi.waitFor(()=>expect(wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='选择')).toBe(true))
    const ds=await loaded.mock.results[0]!.value,main=ds.getView('Base_CodeDesign')!
    main.updateEditingValue('C1','BusTableRowid','T_NEW')
    await wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='选择')!.get('button').trigger('click');await flushPromises()
    const dialog=wrapper.getComponent(kind==='time'?TimeStringDialog:ParentCodeDialog)
    expect(dialog.props('busTableRowid')).toBe('T_NEW')
    await vi.waitFor(()=>expect(ds.getView('Base_TblField')!.rows.map((row:DataRow)=>row['enname'])).toEqual(['new_field']))
    expect(main.rows[0]?.['BusTableRowid']).toBe('T1');expect(state.current.http.saves).toEqual([])
  })
  it('refreshes the example through its semantic view, shows the original draft and cancels without saving',async()=>{
    vi.spyOn(LowcodeDataCode,'example').mockImplementation(ds=>new CodeExampleWorkspace({dataSet:ds,client:{read:async()=> 'BROWSER_EXAMPLE'}}))
    const loaded=vi.spyOn(LowcodeDataCode,'loadEditor'),{wrapper}=await open()
    await vi.waitFor(()=>expect(wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='刷新示例')).toBe(true))
    await wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='刷新示例')!.get('button').trigger('click');await flushPromises()
    const ds=await loaded.mock.results[0]!.value,main=ds.getView('Base_CodeDesign')!
    expect(main.getEditingRow('C1')?.['CodeExample']).toBe('BROWSER_EXAMPLE')
    const field=wrapper.findAllComponents(FieldText).find(component=>component.props('field')==='CodeExample')!
    expect((field.get('input').element as HTMLInputElement).value).toBe('BROWSER_EXAMPLE')
    await wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='取消修改')!.get('button').trigger('click');await flushPromises()
    expect(main.hasEditingChanges()).toBe(false);expect(state.current.http.saves).toEqual([])
    expect((field.get('input').element as HTMLInputElement).value).toBe('A')
  })
  it.each([false,true])('checks saved initialization preconditions before mounting its dialog (new=%s)',async create=>{
    const {wrapper}=create?await open({}, {applicationId:'A',codeDesignId:'NEW',create:true}):await open()
    await vi.waitFor(()=>expect(wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='初始化数据…'&&button.get('button').attributes('disabled')===undefined)).toBe(true))
    await wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='初始化数据…')!.get('button').trigger('click');await flushPromises()
    expect(wrapper.text()).toContain(create?'请先保存':'必须包含顺序号串')
    expect(state.current.http.reads.map(read=>read.table)).not.toContain('Base_CodeSerialPerform')
  })
  it('saves the new main definition and reopens it with the native segment action enabled', async () => {
    const loaded=vi.spyOn(LowcodeDataCode,'loadEditor'),{wrapper}=await open({}, {applicationId:'A',codeDesignId:'NEW',create:true})
    await vi.waitFor(()=>expect(wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='新增分段')).toBe(true))
    const ds=await loaded.mock.results[0]!.value,main=ds.getView('Base_CodeDesign')!
    expect(wrapper.text()).toContain('先保存主定义，再进入设计维护分段')
    expect(wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='新增分段')!.get('button').attributes('disabled')).toBeDefined()
    main.updateEditingValue('NEW','Name','新编码')
    main.updateEditingValue('NEW','BusTableRowid','T1')
    main.updateEditingValue('NEW','BusTableName','订单')
    await wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='保存设计')!.get('button').trigger('click');await flushPromises()
    await vi.waitFor(()=>expect(state.current.http.records['Base_CodeDesign']).toContainEqual(expect.objectContaining({rowid:'NEW',Name:'新编码'})))
    expect(main.hasUnconfirmedSave).toBe(false);expect(main.dirtyTracking.pendingCreateIds.size).toBe(0)
    expect(state.current.http.saves.map(save=>save.table)).toEqual(['Base_CodeDesign'])
    wrapper.unmount()
    const reopened=(await open({applicationId:'A',codeDesignId:'NEW'})).wrapper
    await vi.waitFor(()=>expect(reopened.findAllComponents(RendererButton).some(button=>button.props('label')==='新增分段')).toBe(true))
    expect(reopened.text()).not.toContain('先保存主定义，再进入设计维护分段')
    expect(reopened.findAllComponents(RendererButton).find(button=>button.props('label')==='新增分段')!.get('button').attributes('disabled')).toBeUndefined()
    expect(state.current.http.records['Base_CodeNodeDesign']).toHaveLength(2)
  })
  it('adds a native segment to a stored definition, edits its type and literal, and saves through the original views', async () => {
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '新增分段')).toBe(true))
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '新增分段')!.get('button').trigger('click'); await flushPromises()
    const ds = await loaded.mock.results[0]!.value, nodes = ds.getView('Base_CodeNodeDesign')!
    expect(nodes.dirtyTracking.pendingCreateIds.size).toBe(1)
    const id = [...nodes.dirtyTracking.pendingCreateIds][0]!
    expect(nodes.currentRow).toMatchObject({CodeDesignID: 'C1', NodeNo: 2, NodeType: ''})
    const type = wrapper.findAllComponents(ElSelect).find(select => select.props('modelValue') === '')!
    expect(type).toBeDefined(); expect(type.props('disabled')).toBe(false)
    expect(ds.getView('Dict_CodeNodeType')!.rows[0]).toMatchObject({val: '2', nodeTypeValue: 2})
    type.vm.$emit('update:modelValue', 2); await flushPromises()
    const parameter = wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'ParameterName' && field.find('input').exists() && (field.get('input').element as HTMLInputElement).value === '')!
    expect(parameter.get('input').attributes('disabled')).toBeUndefined()
    await parameter.get('input').setValue('X2'); await parameter.get('input').trigger('change'); await flushPromises()
    expect(nodes.getEditingRow(id)).toMatchObject({NodeType: 2, ParameterName: 'X2'})
    const numberInput = wrapper.findAllComponents(ElInputNumber).find(input => input.props('modelValue') === 2)!
    expect(numberInput.props('disabled')).toBe(false)
    numberInput.vm.$emit('update:modelValue', 3); await flushPromises()
    expect(nodes.getEditingRow(id)?.['NodeNo']).toBe(3)
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '保存设计')!.get('button').trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(state.current.http.records['Base_CodeNodeDesign']).toContainEqual(expect.objectContaining({CodeDesignID: 'C1', ParameterName: 'X2', CodeNodeDesignJson: '{"ConstString":"X2"}'})))
    expect(state.current.http.records['Base_CodeDesign']![0]?.['CodeDescription']).toBe('固定字符串(A)+固定字符串(X2)')
    expect(state.current.http.records['Base_CodeNodeDesign']![1]?.['CodeDesignID']).toBe('C2')
  })
  it('cancels only a newly staged segment and preserves existing main edits', async () => {
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '新增分段')).toBe(true))
    const ds = await loaded.mock.results[0]!.value, main = ds.getView('Base_CodeDesign')!, nodes = ds.getView('Base_CodeNodeDesign')!
    main.updateEditingValue('C1', 'Name', '此前草稿')
    const click = async (label: string) => {await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === label)!.get('button').trigger('click'); await flushPromises()}
    await click('新增分段'); expect(nodes.dirtyTracking.pendingCreateIds.size).toBe(1)
    await click('删除分段')
    expect(nodes.dirtyTracking.pendingCreateIds.size).toBe(0)
    expect(nodes.rows.map((row: DataRow) => row['rowid'])).toEqual(['N1'])
    expect(main.getEditingRow('C1')?.['Name']).toBe('此前草稿')
    expect(state.current.http.saves).toEqual([])
  })
  it.each(['refresh', 'deselect'])('refuses stale segment confirmation after %s', async mode => {
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '删除分段')).toBe(true))
    const ds = await loaded.mock.results[0]!.value, nodes = ds.getView('Base_CodeNodeDesign')!
    nodes.setCurrentRowById('N1'); nodes.setSelectedRows([nodes.currentRow!]); await flushPromises()
    const click = async (label: string) => {await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === label)!.get('button').trigger('click'); await flushPromises()}
    await click('删除分段')
    if (mode === 'refresh') {
      await nodes.refresh()
      nodes.setCurrentRowById('N1')
      nodes.setSelectedRows([nodes.currentRow!])
    } else nodes.setSelectedRows([])
    await flushPromises()
    await click('确定删除分段')
    expect(nodes.dirtyTracking.pendingDeleteIds.size).toBe(0)
    expect(nodes.rows[0]?.['rowid']).toBe('N1')
    expect(state.current.http.saves).toEqual([])
  })
  it('requires confirmation before staging a persisted segment deletion and restores it on design cancel', async () => {
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '删除分段')).toBe(true))
    const ds = await loaded.mock.results[0]!.value, nodes = ds.getView('Base_CodeNodeDesign')!
    nodes.setCurrentRowById('N1'); nodes.setSelectedRows([nodes.currentRow!]); await flushPromises()
    const click = async (label: string) => {await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === label)!.get('button').trigger('click'); await flushPromises()}
    await click('删除分段'); expect(nodes.dirtyTracking.pendingDeleteIds.size).toBe(0)
    await click('取消删除分段'); expect(nodes.rows).toHaveLength(1)
    await click('删除分段'); await click('确定删除分段')
    expect(nodes.dirtyTracking.pendingDeleteIds.has('N1')).toBe(true)
    expect(state.current.http.saves).toEqual([])
    await click('取消修改'); expect(nodes.rows[0]?.['rowid']).toBe('N1')
    expect(nodes.dirtyTracking.pendingDeleteIds.size).toBe(0)
  })
  it('clears the old rule atomically on type change and restores it on cancel', async () => {
    state.current.http.records['Dict_CodeNodeType']!.push({rowid: 'D4', val: '4', txt: '顺序号串', ordIdx: '4'})
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '新增分段')).toBe(true))
    const ds = await loaded.mock.results[0]!.value, nodes = ds.getView('Base_CodeNodeDesign')!
    nodes.setCurrentRowById('N1'); await flushPromises()
    const type = wrapper.findAllComponents(ElSelect).find(select => select.props('modelValue') === 2 && select.props('disabled') === false)!
    expect(type).toBeDefined(); type.vm.$emit('update:modelValue', 4); await flushPromises()
    expect(nodes.getEditingRow('N1')).toMatchObject({NodeType: 4, ParameterName: '', CodeNodeDesignJson: ''})
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '选择')!.get('button').trigger('click'); await flushPromises()
    expect(wrapper.findComponent(SequenceSelectorDialog).exists()).toBe(true)
    expect(wrapper.findComponent(SequenceSelectorDialog).text()).not.toContain('不是顺序号串')
    await wrapper.findComponent(SequenceSelectorDialog).findAllComponents(RendererButton).find(button => button.props('label') === '关闭')!.get('button').trigger('click'); await flushPromises()
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '取消修改')!.get('button').trigger('click'); await flushPromises()
    expect(nodes.hasEditingChanges()).toBe(false)
    expect(nodes.currentRow).toMatchObject({NodeType: 2, ParameterName: 'A', CodeNodeDesignJson: '{"ConstString":"A"}'})
    expect(state.current.http.saves).toEqual([])
  })
  it.each(['apply', 'changed-key'] as const)('checks the original business reference before applying all three fields (%s)', async mode => {
    Object.assign(state.current.http.records, sourceRecords())
    const source = await createSourceDataSet(state.current.http), loadSource = vi.spyOn(LowcodeDataCode, 'loadReferenceSources').mockResolvedValue(source)
    const loadMain = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(FieldText).some(field => field.props('field') === 'Name')).toBe(true))
    expect(loadSource).not.toHaveBeenCalled()
    const dataSet: DataSet = await loadMain.mock.results[0]!.value, main = dataSet.getView('Base_CodeDesign')!
    main.updateEditingValue('C1', 'Name', '此前名称草稿')
    const click = async (label: string) => {const button = wrapper.findAllComponents(RendererButton).find(item => item.props('label') === label); expect(button, label).toBeDefined(); await button!.get('button').trigger('click'); await flushPromises()}
    await click('设置业务表及其字段')
    await vi.waitFor(() => expect(source.getView('_Base_TblList', 'storedObject')!.getSelectedValues()).toEqual(['T1']))
    await click('取消选择业务表')
    expect(main.getEditingRow('C1')).toMatchObject({Name: '此前名称草稿', BusTableRowid: 'T1', BusTableName: '订单'})
    await click('设置业务表及其字段'); expect(loadSource).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(item => item.props('label') === '浏览其他来源')).toBe(true))
    await click('浏览其他来源')
    const view = (model: string, id = 'default') => source.getView(model, id)!
    const choose = (model: string, key: string, id = 'default') => {const selected = view(model, id); selected.setCurrentRowById(key); selected.setSelectedRows([selected.currentRow!])}
    const sourceForms = wrapper.findAllComponents(RendererForm).filter(form => String(form.props('dataViewKey')).startsWith(LowcodeDataCode.referenceScenarioId))
    expect(sourceForms).toHaveLength(3)
    expect(sourceForms.map(form => form.props('gridColumns'))).toEqual([1, 1, 1])
    await vi.waitFor(() => expect(view('Base_AppSystemList').requestState).toBe(RequestState.Loaded)); choose('Base_AppSystemList', 'A1')
    await vi.waitFor(() => expect(view('Base_AppAndSource_Relation').rows).toHaveLength(1)); choose('Base_AppAndSource_Relation', 'R1')
    await vi.waitFor(() => expect(view('_Base_TblList').rows).toHaveLength(2)); choose('_Base_TblList', 'T3')
    await vi.waitFor(() => expect(view('Base_TblField', 'textFields').rows).toHaveLength(1))
    choose('Base_TblField', 'F3', 'textFields'); choose('Base_TblField', 'F3', 'valueFields'); await flushPromises()
    if (mode === 'changed-key') main.updateEditingValue('C1', 'KeyFields', 'later_key')
    const changes: unknown[] = []
    main.events.on('editingFieldChanged', event => changes.push({...event.patch}))
    await click('确定业务表')
    if (mode === 'changed-key') {
      expect(changes).toEqual([])
      expect(main.getEditingRow('C1')).toMatchObject({BusTableRowid: 'T1', BusTableName: '订单', KeyFields: 'later_key'})
      expect(document.body.textContent).toContain('编码引用目标或草稿已改变')
      expect(state.current.http.saves).toEqual([])
      return
    }
    expect(changes[0]).toMatchObject({BusTableRowid: 'T3', BusTableName: 'table_three', KeyFields: 'code'})
    expect(main.getEditingRow('C1')).toMatchObject({Name: '此前名称草稿', BusTableRowid: 'T3', BusTableName: 'table_three', KeyFields: 'code'})
    expect(main.currentRow?.['Name']).toBe('订单编码')
    expect(dataSet.getView('Base_CodeNodeDesign')!.hasEditingChanges()).toBe(false)
    expect(state.current.http.saves).toEqual([])
    await click('设置业务表及其字段')
    await vi.waitFor(() => expect(view('Base_TblField', 'storedTableValue').getSelectedValues()).toEqual(['F3']))
    expect(view('_Base_TblList', 'storedObject').getSelectedValues()).toEqual(['T3'])
    expect(document.body.textContent).toContain('业务表的显示字段不保存')
    await click('确定业务表')
    expect(main.getEditingRow('C1')).toMatchObject({Name: '此前名称草稿', BusTableRowid: 'T3', BusTableName: 'table_three', KeyFields: 'code'})
    expect(state.current.http.saves).toEqual([])
    await click('取消修改')
    expect(main.hasEditingChanges()).toBe(false)
    expect(main.currentRow).toMatchObject({BusTableRowid: 'T1', BusTableName: '订单'})
    expect(state.current.http.saves).toEqual([])
  })
  it('rejects a business-table confirmation after the original query target changes', async () => {
    Object.assign(state.current.http.records, sourceRecords())
    const source = await createSourceDataSet(state.current.http)
    vi.spyOn(LowcodeDataCode, 'loadReferenceSources').mockResolvedValue(source)
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '设置业务表及其字段')).toBe(true))
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '设置业务表及其字段')!.get('button').trigger('click')
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '确定业务表')?.props('disabled')).toBe(false))
    const dataSet = await loaded.mock.results[0]!.value, main = dataSet.getView('Base_CodeDesign')!
    main.queryContext = {...main.queryContext, applicationId: 'OTHER'}
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '确定业务表')!.get('button').trigger('click'); await flushPromises()
    expect(document.body.textContent).toContain('业务表编辑目标已改变')
    expect(main.hasEditingChanges()).toBe(false)
    expect(state.current.http.saves).toEqual([])
  })
  it('reopens a persisted business reference without rewriting its historical name or guessing a source application', async () => {
    Object.assign(state.current.http.records, sourceRecords())
    state.current.http.records['Base_CodeDesign']![0]!['KeyFields'] = 'id'
    const source = await createSourceDataSet(state.current.http)
    vi.spyOn(LowcodeDataCode, 'loadReferenceSources').mockResolvedValue(source)
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '设置业务表及其字段')).toBe(true))
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '设置业务表及其字段')!.get('button').trigger('click')
    await vi.waitFor(() => expect(source.getView('Base_TblField', 'storedTableValue')!.getSelectedValues()).toEqual(['F1']))
    const main = (await loaded.mock.results[0]!.value).getView('Base_CodeDesign')!
    expect(source.getView('_Base_TblList', 'storedObject')!.getSelectedValues()).toEqual(['T1'])
    expect(source.getView('Base_AppSystemList')!.getSelectedValues()).toEqual([])
    expect(source.getView('Base_AppAndSource_Relation')!.getSelectedValues()).toEqual([])
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '确定业务表')!.get('button').trigger('click'); await flushPromises()
    expect(main.hasEditingChanges()).toBe(false)
    expect(main.currentRow?.['BusTableName']).toBe('订单')
    expect(state.current.http.saves).toEqual([])
  })
  it('preserves a changed business draft when its old reference lookup returns late', async () => {
    Object.assign(state.current.http.records, sourceRecords())
    state.current.http.records['Base_CodeDesign']![0]!['KeyFields'] = 'id'
    const source = await createSourceDataSet(state.current.http)
    vi.spyOn(LowcodeDataCode, 'loadReferenceSources').mockResolvedValue(source)
    const loaded = vi.spyOn(LowcodeDataCode, 'loadEditor'), {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).some(button => button.props('label') === '设置业务表及其字段')).toBe(true))
    let started = false, release = () => {}
    const barrier = new Promise<void>(resolve => {release = resolve})
    state.current.http.interceptors.request.use({onRequest: async request => {
      const body: unknown = request.data
      if (isRecord(body) && Array.isArray(body['Table']) && isRecord(body['Table'][0]) && body['Table'][0]['Name'] === '_Base_TblList') {
        started = true; await barrier
      }
      return request
    }})
    await wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '设置业务表及其字段')!.get('button').trigger('click')
    await vi.waitFor(() => expect(started).toBe(true))
    const main = (await loaded.mock.results[0]!.value).getView('Base_CodeDesign')!
    main.updateEditingValue('C1', 'KeyFields', 'later_field'); release()
    await vi.waitFor(() => expect(document.body.textContent).toContain('草稿已改变'))
    expect(main.getEditingRow('C1')?.['KeyFields']).toBe('later_field')
    expect(source.getView('_Base_TblList', 'storedObject')!.getSelectedValues()).toEqual([])
    expect(state.current.http.saves).toEqual([])
  })
  it('rejects create mode for an already existing identity without overwriting it', async () => {
    const {wrapper} = await open({}, {applicationId: 'A', codeDesignId: 'C1', create: true})
    await vi.waitFor(() => expect(wrapper.text()).toContain('新增编码身份已存在'))
    expect(state.current.http.saves).toEqual([])
    expect(state.current.http.records['Base_CodeDesign']![0]?.['Name']).toBe('订单编码')
  })
  it('uses the formal create denial instead of inventing writable new-record permissions', async () => {
    state.current.http.denyAdd.add('Base_CodeDesign')
    const {wrapper} = await open({}, {applicationId: 'A', codeDesignId: 'NEW', create: true})
    await vi.waitFor(() => expect(wrapper.text()).toContain('不允许新增'))
    expect(state.current.http.saves).toEqual([])
    expect(state.current.http.records['Base_CodeDesign']).toHaveLength(2)
  })
  it('rejects a missing managed application before querying design records', async () => {
    const {wrapper} = await open({codeDesignId: 'C1'})
    expect(wrapper.text()).toContain('applicationId')
    expect(state.current.http.reads).toEqual([])
  })

  it('does not complete a partial host target with an unrelated route target', async () => {
    const {wrapper} = await open({applicationId: 'B', codeDesignId: 'C2'}, {applicationId: 'A'})
    expect(wrapper.text()).toContain('codeDesignId')
    expect(state.current.http.reads).toEqual([])
  })

  it('binds the real main definition, edits its name and persists through DataSet', async () => {
    const {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findComponent(RendererForm).exists()).toBe(true))
    const name = wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'Name')!
    await vi.waitFor(() => expect((name.get('input').element as HTMLInputElement).value).toBe('订单编码'))
    await name.get('input').setValue('新订单编码'); await name.get('input').trigger('change'); await flushPromises()
    expect(state.current.http.records['Base_CodeDesign']![0]!['Name']).toBe('订单编码')
    await wrapper.findAll('button').find(b => b.text() === '保存设计')!.trigger('click')
    await vi.waitFor(() => expect(state.current.http.records['Base_CodeDesign']![0]!['Name']).toBe('新订单编码'))
    expect(state.current.http.saves.map(save => save.table)).toEqual(['Base_CodeDesign'])
  })

  it('keeps both main and nodes empty for a design owned by another application', async () => {
    const {wrapper} = await open({codeDesignId: 'C1', applicationId: 'B'})
    await vi.waitFor(() => expect(wrapper.text()).toContain('当前应用下未找到'))
    expect(wrapper.text()).not.toContain('订单编码')
    expect(state.current.http.saves).toEqual([])
  })

  it('compiles an edited fixed segment into its original rule field and the main description', async () => {
    state.current.http.records['Base_CodeNodeDesign']![0]!['CodeNodeDesignJson'] = '{"ConstString":"A","retained":"original"}'
    const {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(FieldText).some(f => f.props('field') === 'ParameterName' && f.find('input').exists())).toBe(true))
    const node = wrapper.findAllComponents(FieldText).find(f => f.props('field') === 'ParameterName' && f.find('input').exists())!
    await node.get('input').setValue('INV'); await node.get('input').trigger('change'); await flushPromises()
    await wrapper.findAll('button').find(b => b.text() === '保存设计')!.trigger('click')
    await vi.waitFor(() => expect(state.current.http.records['Base_CodeNodeDesign']![0]!['ParameterName']).toBe('INV'))
    expect(JSON.parse(String(state.current.http.records['Base_CodeNodeDesign']![0]!['CodeNodeDesignJson']))).toEqual({ConstString: 'INV', retained: 'original'})
    expect(state.current.http.records['Base_CodeDesign']![0]!['CodeDescription']).toBe('固定字符串(INV)')
    expect(state.current.http.records['Base_CodeNodeDesign']![1]!['ParameterName']).toBe('B')
  })

  it('keeps invalid stored rule JSON visible as an error without issuing a save', async () => {
    state.current.http.records['Base_CodeNodeDesign']![0]!['CodeNodeDesignJson'] = '{invalid'
    const {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(FieldText).some(f => f.props('field') === 'ParameterName' && f.find('input').exists())).toBe(true))
    const node = wrapper.findAllComponents(FieldText).find(f => f.props('field') === 'ParameterName' && f.find('input').exists())!
    await node.get('input').setValue('INV'); await node.get('input').trigger('change'); await flushPromises()
    await wrapper.findAll('button').find(b => b.text() === '保存设计')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('JSON无效'))
    expect(state.current.http.saves).toEqual([])
    expect(state.current.http.records['Base_CodeNodeDesign']![0]!['CodeNodeDesignJson']).toBe('{invalid')
  })

  it('keeps dirty edits on the same target and allows navigation only after explicit cancellation', async () => {
    const {wrapper, router} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(FieldText).some(f => f.props('field') === 'Name')).toBe(true))
    const name = wrapper.findAllComponents(FieldText).find(f => f.props('field') === 'Name')!
    await name.get('input').setValue('未保存'); await name.get('input').trigger('change'); await flushPromises()
    await router.push({path: '/editor', query: {applicationId: 'B', codeDesignId: 'C2'}})
    expect(router.currentRoute.value.query['applicationId']).toBe('A')
    await router.push('/other')
    expect(router.currentRoute.value.path).toBe('/editor')
    await wrapper.findAll('button').find(b => b.text() === '取消修改')!.trigger('click'); await flushPromises()
    expect((name.get('input').element as HTMLInputElement).value).toBe('订单编码')
    expect(state.current.http.saves).toEqual([])
    await router.push('/other')
    expect(router.currentRoute.value.path).toBe('/other')
  })

  it('does not replace a new target with a late model-load result from the previous target', async () => {
    const original = state.current.readModelBatch
    let release!: () => void
    vi.spyOn(state.current, 'readModelBatch').mockImplementationOnce(async input => {
      await new Promise<void>(resolve => {release = resolve})
      return original(input)
    })
    const {wrapper, router} = await open()
    await router.push({path: '/editor', query: {applicationId: 'B', codeDesignId: 'C2'}})
    await vi.waitFor(() => expect(wrapper.findAllComponents(FieldText).some(f => f.props('field') === 'Name' && f.find('input').exists())).toBe(true))
    release(); await flushPromises()
    const name = wrapper.findAllComponents(FieldText).find(f => f.props('field') === 'Name')!
    expect((name.get('input').element as HTMLInputElement).value).toBe('其他应用编码')
    expect(wrapper.text()).not.toContain('固定字符串(A)')
    expect(state.current.http.saves).toEqual([])
  })

  it('does not replay a write when the save receipt is lost', async () => {
    const {wrapper} = await open()
    await vi.waitFor(() => expect(wrapper.findAllComponents(FieldText).some(f => f.props('field') === 'Name' && f.find('input').exists())).toBe(true))
    const name = wrapper.findAllComponents(FieldText).find(f => f.props('field') === 'Name')!
    await name.get('input').setValue('回执丢失后的名称'); await name.get('input').trigger('change'); await flushPromises()
    state.current.http.failAfterWrite = true
    await wrapper.findAll('button').find(b => b.text() === '保存设计')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))
    expect(state.current.http.saves).toHaveLength(1)
    expect(state.current.http.records['Base_CodeDesign']![0]!['Name']).toBe('回执丢失后的名称')
    await wrapper.findAll('button').find(b => b.text() === '核验保存结果')!.trigger('click'); await flushPromises()
    expect(state.current.http.saves).toHaveLength(1)
  })
})

it('traces one business key on the actual design and checks again when the segment is removed',async()=>{
 const loaded=vi.spyOn(LowcodeDataCode,'loadEditor'),{wrapper}=await open()
 await vi.waitFor(()=>expect(wrapper.text()).toContain('核对业务占用'))
 const ds=await loaded.mock.results[0]!.value,nodes=ds.getView('Base_CodeNodeDesign')!
 const click=async(label:string)=>{
  await wrapper.findAllComponents(RendererButton).find(item=>item.props('label')===label)!.get('button').trigger('click')
  await flushPromises()
 }
 await click('核对业务占用')
 await vi.waitFor(()=>expect(wrapper.text()).toContain('本次未查到可见分配'))
 state.current.http.records['CodeLog']=[{rowid:'LINK',CodeDesignId:'C1',BusRowid:'BUS'}]
 nodes.setCurrentRowById('N1');nodes.setSelectedRows([nodes.currentRow!]);await flushPromises()
 await click('删除分段');await click('确定删除分段');await click('保存设计')
 await vi.waitFor(()=>expect(wrapper.text()).toContain('分配 LINK'))
 expect(wrapper.text()).toContain('业务行 BUS')
 expect(state.current.http.saves).toEqual([])
 expect(state.current.http.reads.filter(read=>read.table==='CodeLog')).toHaveLength(2)
})
