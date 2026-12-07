import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {RendererTree, RendererFilterExpression, FieldJson, FieldText, FieldSelect, RendererTable, RendererButton} from '@spark-appworks/spark-component'
import {ElSelect, ElTabs} from 'element-plus'
import {RendererTabs, RendererTabPane} from '@spark-appworks/spark-component'
import SparkJsonEditor from '../../../../../packages/spark-component/src/components/editors/SparkJsonEditor.vue'
import {readSingleExportLayout} from '@/platform-adapters/resources/semi-structured/excel-import/layout/definition'
import {topicModels, topicTexts} from '../../structured-config/catalog/formal-topic.fixture'
import {EXCEL_DESIGN, excelDesignModels, designText, EXCEL_DICTIONARY, excelDictionaryReferenceModels} from './excel-import-design.fixture'
import {sourceModels, SOURCE_SCENE} from '../../structured-config/data-code/source-picker/fixture'
import sourceText from '../../../../../config/pages/shared/business-table-selector/pagedata.json?raw'
import dictionaryText from '../../../../../config/pages/data-platform/data-dictionary/pagedata.json?raw'
import {state, initializationProbe} from './excel-import-formal-editor.state'
import {installExcelEditorHooks, open, seedLayout, layoutTab, layoutField, enableLayout, rejectedLayoutRow} from './excel-import-formal-editor.fixtures'

vi.mock('../../../../../packages/spark-component/src/page/context/buildPageContext', async importOriginal => {
  const original = await importOriginal<typeof import('../../../../../packages/spark-component/src/page/context/buildPageContext')>()
  return {...original, buildPageContext(deps: Parameters<typeof original.buildPageContext>[0]) {
    const host = deps.host, probe = initializationProbe.invoke
    if (!host || !probe) return original.buildPageContext(deps)
    return original.buildPageContext({...deps, host: {...host, async invoke(command, input, signal) {
      await probe(command, input)
      return host.invoke(command, input, signal)
    }}})
  }}
})
vi.mock('@spark-appworks/spark-app', async () => {
  const {NativePageRuntimeSession} = await import('../../../../../packages/spark-app/src/router/native-page-runtime-session')
  return {NativePageRuntimeSession, useSystemPageDirtySource: (source: {isDirty: boolean}) => state.dirtySources.push(source)}
})
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return state.http},
  lowcodeDesignFileUpload: async () => {throw new Error('unexpected upload')},
  lowcodeApi: {readRequestScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76','tenant-id':'tenant'}}), dataSpace: {
    get runtime() {return state.runtime}, design: {
      readSpaceDefinition: async ({dataSpaceId}: {dataSpaceId: string}) => ({dataSpaceId, name: 'Excel'}),
      readModelBatch: async ({dataSpaceId, metaNames}: {dataSpaceId: string; metaNames: string[]}) => (dataSpaceId === EXCEL_DESIGN ? excelDesignModels() : dataSpaceId === SOURCE_SCENE ? await sourceModels() : dataSpaceId===EXCEL_DICTIONARY?excelDictionaryReferenceModels():topicModels(dataSpaceId)).filter(model => metaNames.includes(model.metaName)),
      readRelations: async () => [],
    },
  }},
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {readText: async (id: string) => id === EXCEL_DESIGN ? designText : id === SOURCE_SCENE ? sourceText : id===EXCEL_DICTIONARY?dictionaryText:topicTexts[id] ?? null}}),
}))

installExcelEditorHooks()

describe('formal Excel design editor', () => {
  it('rejects a navigation application mismatch before reading design data',async()=>{
    const f=await open('E1','/apps/another-app/editor')
    expect(f.wrapper.text()).toContain('Excel设计导航与当前执行应用不一致')
    expect(f.wrapper.findComponent(RendererTree).exists()).toBe(false)
    expect(state.http.reads).toEqual([])
    expect(state.http.saves).toEqual([])
  })
  it('hosts the Excel design runtime through the shared native session', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue'), 'utf8')
    expect(source).toContain('new NativePageRuntimeSession')
    expect(source).toContain('session.isCurrent(current)')
    expect(source).toContain('deferredScenarioIds:[LowcodeExcelImport.referenceScenarioId,LowcodeDictionary.editorScenarioId]')
    expect(source).toContain('scenarioInputs:{[catalogScene]:{importConfigId:id},[scene]:{importConfigId:id}}')
    expect(source).not.toContain('new PageRuntime')
  })
  it.each(['ready', 'rejected', 'unmounted'] as const)('waits for the actual Excel design host before changing tabs (%s)', async mode => {
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const hostProbe = vi.fn(async (command: string) => {
      if (command !== 'excel.design.connect') return
      await gate
      if (mode === 'rejected') throw new Error('Isolated Excel host initialization failed')
    })
    initializationProbe.invoke = hostProbe
    try {
      const f = await open()
      await vi.waitFor(() => expect(hostProbe).toHaveBeenCalledWith('excel.design.connect', undefined))
      const readCount = state.http.reads.length
      await layoutTab(f)
      expect(hostProbe.mock.calls.filter(([command]) => command === 'excel.design.selectTopTab')).toHaveLength(0)
      const layout = () => f.wrapper.findAllComponents(RendererTabPane).find(pane => pane.props('name') === 'layout')!
      expect(layout().props('disabled')).toBe(true)
      expect(layout().findComponent(FieldJson).exists()).toBe(false)
      expect(state.http.reads).toHaveLength(readCount)
      if (mode === 'unmounted') {
        await f.router.push('/other')
        expect(f.router.currentRoute.value.path).toBe('/other')
        expect(f.wrapper.text()).toBe('other')
        release()
        await flushPromises()
        expect(f.wrapper.text()).toBe('other')
        expect(hostProbe.mock.calls.filter(([command]) => command === 'excel.design.selectTopTab')).toHaveLength(0)
        expect(state.http.reads).toHaveLength(readCount)
        expect(state.http.saves).toEqual([])
        return
      }
      release()
      await flushPromises()
      if (mode === 'rejected') {
        await vi.waitFor(() => expect(f.wrapper.text()).toContain('页面初始化失败'))
        await layoutTab(f)
        expect(hostProbe.mock.calls.filter(([command]) => command === 'excel.design.selectTopTab')).toHaveLength(0)
        expect(layout().props('disabled')).toBe(true)
      } else {
        await vi.waitFor(() => expect(layout().props('disabled')).toBe(false))
        await layoutTab(f)
        expect(hostProbe.mock.calls.filter(([command]) => command === 'excel.design.selectTopTab')).toHaveLength(1)
        expect(layout().text()).toContain('请选择左侧节点后再编辑')
      }
      expect(state.http.saves).toEqual([])
    } finally {
      release()
      await flushPromises()
      delete initializationProbe.invoke
    }
  })
  it('shows the configured layout empty state without querying its source or writing a draft', async () => {
    state.http.records['Base_ImportData_Config'] = []
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(RendererTree).exists()).toBe(true))
    const reads = state.http.reads.length
    await layoutTab(f)
    const pane = f.wrapper.findAllComponents(RendererTabPane).find(tab => tab.props('name') === 'layout')!
    expect(pane.text()).toContain('请选择左侧节点后再编辑')
    expect(pane.findComponent(FieldJson).exists()).toBe(false)
    expect(state.http.reads).toHaveLength(reads)
    expect(state.http.saves).toEqual([])
  })
  it('creates the structured layout from a selected formal detail and cancels through the original node',async()=>{
    Object.assign(state.http.records['Base_ImportData_Config']![0]!,{relatedappid:'A1',table:'数据库一@table_one',exportType:'default',sheet_layout_json:''})
    state.http.records['Base_ImportData_Config']!.push({rowid:'C2',schemeid:'E1',pid:'C1',sheetName:'明细',relatedappid:'A1',table:'数据库一@table_three',exportType:'default',sheet_layout_json:'',sorted:''})
    const f=await open();await f.choose()
    const tabs=f.wrapper.findAllComponents(RendererTabs).find(tab=>tab.props('dataViewKey')?.includes('@Base_ImportData_Config@'))!
    tabs.getComponent(ElTabs).vm.$emit('update:modelValue','layout');await flushPromises()
    const choices=()=>f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')===`${EXCEL_DESIGN}@Base_ImportData_Config@layoutChildren`)!
    await vi.waitFor(()=>expect(choices().findAll('tbody tr')).toHaveLength(1));await choices().get('tbody tr').trigger('click');await flushPromises()
    await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='创建单组导出版式')?.props('disabled')).toBe(false))
    await f.click('创建单组导出版式')
    expect(f.wrapper.findAllComponents(FieldJson).filter(field=>field.props('mode')==='rows'&&field.props('field')==='sheet_layout_json')).toHaveLength(3)
    const head=f.wrapper.findAllComponents(FieldJson).find(field=>field.props('label')==='主表字段')!
    await head.get('[data-json-add]').trigger('click');await flushPromises()
    const field=head.findAllComponents(FieldSelect).find(field=>field.props('label')==='物理字段')!
    expect(field.props('optionDataViewKey')).toBe(`${SOURCE_SCENE}@Base_TblField@excelLayoutRootFields`)
    field.getComponent(ElSelect).vm.$emit('update:modelValue','name');await flushPromises()
    await head.findAllComponents(FieldText).find(field=>field.props('label')==='固定单元格')!.get('input').setValue('B3');await flushPromises()
    await head.get('[data-json-save-row]').trigger('click');await flushPromises()
    expect(head.text()).toContain('B3');expect(state.http.saves).toEqual([])
    await head.get('[data-json-add]').trigger('click');await flushPromises();expect(state.dirtySources[0]?.isDirty).toBe(true)
    await head.get('[data-json-cancel-row]').trigger('click');await flushPromises()
    await f.click('取消配置修改')
    expect(state.http.records['Base_ImportData_Config']![0]!['sheet_layout_json']).toBe('')
    expect(state.http.saves).toEqual([])
    expect(f.wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='创建单组导出版式')).toBe(true)
  })
  it('edits sorting with bound physical selects, cancels, saves and reopens the original node field',async()=>{
    Object.assign(state.http.records['Base_ImportData_Config']![0]!,{relatedappid:'A1',table:'数据库一@table_one',sorted:''})
    const f=await open();await f.choose()
    const sort=()=>f.wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='sorted')!
    await vi.waitFor(()=>expect(sort().props('readonly')).toBe(false))
    expect(sort().props('mode')).toBe('rows')
    const add=async()=>{
      await sort().get('[data-json-add]').trigger('click');await flushPromises()
      const physical=sort().findAllComponents(FieldSelect).find(field=>field.props('label')==='字段')!
      const direction=sort().findAllComponents(FieldSelect).find(field=>field.props('label')==='排序类型')!
      expect(physical.props('optionDataViewKey')).toBe(`${SOURCE_SCENE}@Base_TblField@excelSortFields`)
      expect(direction.getComponent(ElSelect).props('modelValue')).toBe('ascending')
      physical.getComponent(ElSelect).vm.$emit('update:modelValue','name');await flushPromises()
      await sort().get('[data-json-save-row]').trigger('click');await flushPromises()
    }
    await add();expect(state.http.saves).toEqual([])
    await f.click('取消配置修改');expect(state.http.records['Base_ImportData_Config']![0]!['sorted']).toBe('')
    await add();await f.click('保存配置')
    expect(JSON.parse(String(state.http.records['Base_ImportData_Config']![0]!['sorted']))).toEqual([{Type:'ascending',Field:'name'}])
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Config'])
    f.wrapper.unmount()
    const reopened=await open();await reopened.choose()
    const saved=reopened.wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='sorted')!
    await vi.waitFor(()=>expect(saved.props('readonly')).toBe(false))
    expect(saved.text()).toContain('name')
    await saved.get('tbody tr').trigger('click');await saved.get('[data-json-delete]').trigger('click');await flushPromises()
    await reopened.click('保存配置')
    expect(state.http.records['Base_ImportData_Config']![0]!['sorted']).toBe('')
  })
  it('keeps two independent standard tab groups and the same draft components without querying or saving on tab changes',async()=>{
    const f=await open();await f.choose()
    await layoutTab(f)
    const groups=f.wrapper.findAllComponents(RendererTabs)
    expect(groups).toHaveLength(2)
    expect(groups[0]!.props('id')).toBe('excel-design-tabs')
    expect(groups[0]!.findAllComponents(RendererTabPane).map(pane=>pane.props('label'))).toEqual(['基本信息','增强规则','相对版式'])
    expect(groups[1]!.findAllComponents(RendererTabPane).map(pane=>pane.props('label'))).toEqual(['列配置','动态列字典'])
    const field=f.wrapper.findAllComponents(FieldText).find(field=>field.props('field')==='sheetName'&&!field.props('readonly'))!
    await field.get('input').setValue('页签中保留草稿');await flushPromises()
    const nodeField=field.vm.$.uid,layout=f.wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='sheet_layout_json')!.vm.$.uid
    const reads=state.http.reads.length
    for(const name of ['transform','layout','basic']){groups[0]!.getComponent(ElTabs).vm.$emit('update:modelValue',name);await flushPromises()}
    groups[1]!.getComponent(ElTabs).vm.$emit('update:modelValue','dynamicDict');await flushPromises()
    expect(groups[0]!.props('modelValue')).toBe('basic')
    expect(groups[1]!.props('modelValue')).toBe('dynamicDict')
    expect(field.vm.$.uid).toBe(nodeField)
    expect(f.wrapper.findAllComponents(FieldJson).find(field=>field.props('field')==='sheet_layout_json')!.vm.$.uid).toBe(layout)
    expect(field.get('input').element.value).toBe('页签中保留草稿')
    expect(state.http.reads).toHaveLength(reads);expect(state.http.saves).toEqual([])
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    await f.click('取消配置修改');expect(field.get('input').element.value).toBe('订单')
  })
  it.each(['sorted'])('retains rejected %s input and its close guard across tabs until the original cancel',async(field)=>{
    const f=await open();await f.choose()
    if(field==='sorted')await f.click('完整JSON编辑')
    const tabs=f.wrapper.findAllComponents(RendererTabs)[0]!,original=field==='sorted'?'basic':'layout'
    tabs.getComponent(ElTabs).vm.$emit('update:modelValue',original);await flushPromises()
    const component=f.wrapper.findAllComponents(FieldJson).find(item=>item.props('field')===field)!,uid=component.vm.$.uid
    component.getComponent(SparkJsonEditor).vm.$emit('update:modelValue','{');await flushPromises()
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    const alerts=component.findAll('[role="alert"]').map(item=>item.text())
    expect(alerts.length).toBeGreaterThan(0)
    tabs.getComponent(ElTabs).vm.$emit('update:modelValue','transform');await flushPromises()
    tabs.getComponent(ElTabs).vm.$emit('update:modelValue',original);await flushPromises()
    const returned=f.wrapper.findAllComponents(FieldJson).find(item=>item.props('field')===field)!
    expect(returned.vm.$.uid).toBe(uid)
    expect(returned.findAll('[role="alert"]').map(item=>item.text())).toEqual(alerts)
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    expect(state.http.saves).toEqual([])
    await f.click('取消配置修改')
    expect(state.dirtySources[0]?.isDirty).toBe(false)
    expect(returned.findAll('[role="alert"]')).toHaveLength(0)
  })
  it('retains an unaccepted structured layout row across tabs until the original cancel',async()=>{
    seedLayout();const f=await open();await f.choose();const component=await rejectedLayoutRow(f),uid=component.vm.$.uid
    expect(state.dirtySources[0]?.isDirty).toBe(true);const alerts=component.findAll('[role="alert"]').map(item=>item.text());expect(alerts.length).toBeGreaterThan(0)
    const tabs=f.wrapper.findAllComponents(RendererTabs)[0]!
    tabs.getComponent(ElTabs).vm.$emit('update:modelValue','transform');await flushPromises();await layoutTab(f)
    const returned=layoutField(f,'主表字段');expect(returned.vm.$.uid).toBe(uid);expect(returned.findAll('[role="alert"]').map(item=>item.text())).toEqual(alerts)
    expect(state.http.saves).toEqual([]);await f.click('取消配置修改');expect(state.dirtySources[0]?.isDirty).toBe(false);expect(returned.findAll('[role="alert"]')).toHaveLength(0)
  })
  it.each([true,false])('uses root layout mode for a child filter instead of the child layout flag (%s)',async(rootEnabled)=>{
    state.http.records['Base_ImportData_Config']![0]!['sheet_layout_json']=JSON.stringify({version:3,enabled:rootEnabled})
    state.http.records['Base_ImportData_Config']!.push({rowid:'CHILD',schemeid:'E1',pid:'C1',sheetName:'子表',sheet_layout_json:JSON.stringify({version:3,enabled:!rootEnabled})})
    const f=await open();await f.choose(rootEnabled?1:2)
    await f.wrapper.get('.el-tree-node__expand-icon').trigger('click');await flushPromises()
    await f.wrapper.findAll('.el-tree-node__content').find(row=>row.text().includes('子表'))!.trigger('click');await flushPromises()
    expect(f.wrapper.getComponent(RendererFilterExpression).props('readonly')).toBe(rootEnabled)
    expect(state.http.saves).toHaveLength(0)
  })
  it('preserves an unknown layout version byte-for-byte during an unrelated edit and independent reopen', async () => {
    const original = '{"version":73,"enabled":false,"future":{"zero":0,"active":false}}'
    state.http.records['Base_ImportData_Config']![0]!['sheet_layout_json'] = original
    const f = await open(); await f.choose()
    const sheet = f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'sheetName' && field.props('label') === '工作表名称')!
    await sheet.get('input').setValue('保留版式'); await flushPromises(); await f.click('保存配置')
    expect(state.http.records['Base_ImportData_Config']![0]!['sheet_layout_json']).toBe(original)
    const reopened = await open(); await reopened.choose()
    await layoutTab(reopened)
    const layout = reopened.wrapper.findAllComponents(FieldJson).find(field => field.props('field') === 'sheet_layout_json')!
    expect(layout.getComponent(SparkJsonEditor).props('modelValue')).toBe(original)
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_ImportData_Config'])
  })
  it('locks node navigation while a structured layout row remains unaccepted and releases it through the original cancel', async () => {
    seedLayout();const f = await open(); await f.choose();await rejectedLayoutRow(f)
    expect(f.wrapper.get('aside').element.hasAttribute('inert')).toBe(true)
    expect(f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '保存配置')?.props('disabled')).toBe(true)
    await f.click('取消配置修改')
    expect(f.wrapper.get('aside').element.hasAttribute('inert')).toBe(false)
    expect(state.http.saves).toEqual([])
  })
  it('hides classical mappings for enabled layout, preserves their records and restores them on cancel', async () => {
    seedLayout()
    const f=await open();await f.choose()
    const originalFields=structuredClone(state.http.records['Base_ImportData_Field'])
    await enableLayout(f)
    expect(f.wrapper.findAllComponents(RendererTable).some(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))).toBe(false)
    expect(f.wrapper.text()).toContain('已启用相对版式')
    expect(f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='选择目标数据')?.props('disabled')).toBe(true)
    expect(state.http.records['Base_ImportData_Field']).toEqual(originalFields)
    expect(state.http.saves).toEqual([])
    await f.click('取消配置修改')
    expect(f.wrapper.findAllComponents(RendererTable).some(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))).toBe(true)
  })
  it('rejects hiding unsaved classical mapping edits without dropping the original draft', async()=>{
    const original=seedLayout()
    const f=await open();await f.choose()
    const table=f.wrapper.findAllComponents(RendererTable).find(item=>item.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await table.get('tbody tr').trigger('click');await flushPromises()
    const title=table.findAllComponents(FieldText).find(field=>field.props('field')==='title'&&field.find('input').exists())!
    await title.get('input').setValue('尚未保存标题');await flushPromises()
    await enableLayout(f)
    expect(f.wrapper.text()).toContain('请先保存或取消字段修改')
    expect(title.get('input').element.value).toBe('尚未保存标题')
    await f.click('保存配置')
    expect(state.http.saves).toEqual([])
    expect(state.http.records['Base_ImportData_Config']![0]!['sheet_layout_json']).toBe(original)
    await f.click('保存字段')
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Field'])
    expect(state.http.records['Base_ImportData_Field']![0]!['title']).toBe('尚未保存标题')
  })
  it('reopens the saved layout mode without deleting or resubmitting classical mapping rows',async()=>{
    seedLayout()
    const f=await open();await f.choose()
    const mappings=structuredClone(state.http.records['Base_ImportData_Field'])
    await enableLayout(f)
    await f.click('保存配置')
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Config'])
    expect(state.http.records['Base_ImportData_Field']).toEqual(mappings)
    f.wrapper.unmount()
    const reopened=await open();await reopened.choose(1)
    expect(reopened.wrapper.text()).toContain('已启用相对版式')
    expect(reopened.wrapper.findAllComponents(RendererTable).some(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))).toBe(false)
    expect(state.http.records['Base_ImportData_Field']).toEqual(mappings)
  })
  it('saves layout changes through the node view without submitting field or transform edits', async () => {
    seedLayout()
    const f = await open(); await f.choose()
    await layoutTab(f);const layout=layoutField(f,'主表字段');await vi.waitFor(()=>expect(layout.props('readonly')).toBe(false));await layout.get('tbody tr').trigger('click');await layout.get('[data-json-edit]').trigger('click');await flushPromises()
    await layout.findAllComponents(FieldText).find(field=>field.props('label')==='固定单元格')!.get('input').setValue('B3');await flushPromises();await layout.get('[data-json-save-row]').trigger('click');await flushPromises()
    const bounds=layoutField(f,'主表范围');await bounds.get('input[aria-label="范围起点"]').setValue('B3');await flushPromises();await bounds.get('input[aria-label="范围终点"]').setValue('B3');await flushPromises()
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    await f.click('保存配置')
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_ImportData_Config'])
    const saved=readSingleExportLayout(state.http.records['Base_ImportData_Config']![0]!['sheet_layout_json'])!
    expect(saved.form['fields']).toEqual([{name:'name',locate:{mode:'cell',cell:'B3'}}]);expect(saved.form['bounds']).toMatchObject({from:'B3',to:'B3'});expect(saved.document['keep']).toBe(false)
    await vi.waitFor(()=>expect(layoutField(f,'主表字段').props('readonly')).toBe(false))
    expect(state.dirtySources[0]?.isDirty).toBe(false)
  })
})
