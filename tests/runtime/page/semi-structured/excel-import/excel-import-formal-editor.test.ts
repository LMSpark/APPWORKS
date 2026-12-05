import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {defineComponent, h} from 'vue'
import ElementPlus from 'element-plus'
import {RendererTree, RendererFilterExpression, FilterExpressionEditor, FieldJson, FieldCheckbox, FieldText, FieldNumber, FieldSelect, RendererTable, RendererButton, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {ElSelect, ElCheckbox, ElTabs} from 'element-plus'
import {RendererTabs,RendererTabPane} from '@spark-appworks/spark-component'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import SparkJsonEditor from '../../../../../packages/spark-component/src/components/editors/SparkJsonEditor.vue'
import ExcelEditor from '@/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue'
import {createSingleExportLayout,readSingleExportLayout} from '@/platform-adapters/resources/semi-structured/excel-import/layout/definition'
import {ApiBackend} from '../../api-provider/api-provider.fixture'
import {EXCEL, topicModels, topicTexts} from '../../structured-config/catalog/formal-topic.fixture'
import {EXCEL_DESIGN, excelDesignModels, designText,EXCEL_DICTIONARY,excelDictionaryReferenceModels} from './excel-import-design.fixture'
import {DataSet,DataViewFilterCodec,getSparkNodeChildren,nodeInputProps} from '@spark-appworks/spark-data'
import {sourceModels, sourceRecords, SOURCE_SCENE} from '../../structured-config/data-code/source-picker/fixture'
import sourceText from '../../../../../config/pages/shared/business-table-selector/pagedata.json?raw'
import dictionaryText from '../../../../../config/pages/data-platform/data-dictionary/pagedata.json?raw'
const state = vi.hoisted(() => ({http: undefined as unknown as ApiBackend, runtime: undefined as unknown as DataSpaceRuntimeApi, dirtySources: [] as Array<{isDirty: boolean}>}))
type ExcelInitializationProbe = {invoke?: (command: string, input: unknown) => Promise<void>}
const initializationProbe = vi.hoisted((): ExcelInitializationProbe => ({}))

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
const wrappers: VueWrapper[] = [], original = {...config.global.stubs}
beforeEach(() => {
  state.dirtySources = []
  state.http = new ApiBackend(); state.http.primaryKeys['Base_Import_Transform_Rule'] = 'id'
  state.http.records = {
    ...sourceRecords(),
    Base_Import_solution: [{rowid: 'E1', solutionName: '订单导入', dataSetId: 'S1', transform_enabled:0, status:'UNCHANGED'}, {rowid: 'E2', solutionName: '其他方案'}],
    Base_DataSet: [], Base_UserInfo: [],
    _Base_DictType:[{rowid:'D1',TypeName:'状态',functiondesc:'业务状态',txt:'状态名',val:'状态码',secondValue:'扩展一',thirdValue:'',fourthvalue:'',fiveValue:''}],
    Base_ImportData_Config: [{rowid: 'C1', schemeid: 'E1', pid: 'E1', sheetName: '订单', sheet: 0, titleIndex: 1, dataIndex: 2, sheet_layout_json: '{"keep":false}',relatedappid:null,table:null,sorted:null,exportType:null}],
    Base_ImportData_Field: [{rowid: 'F1', configid: 'C1', name: 'code', title: '编码', index: '01', type: 1}],
    Base_Import_Transform_Rule: [{id: 'R1', scheme_id: 'E1', config_id: 'C1', rule_name: '去空格', rule_type:'TRIM', source_field:'code', target_field:'code', sort_order:10, enabled:1, on_error:'FAIL_ROW', condition_json:'', config_json: '{"keep":true}'}],
    ImportExportMethods: [{rowid: 'M1', val: 'tree', txt: '树形导入', ordIdx: 1}],
  }
  state.runtime = new DataSpaceRuntimeApi({http: state.http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76','tenant-id':'tenant'}})})
  registerAllRenderers()
  const stubs = {...original}; for (const key of ['SparkComponentRenderer', 'spark-component-renderer', 'el-table', 'el-table-column', 'el-tree']) delete stubs[key]
  config.global.stubs = stubs
})
afterEach(() => {wrappers.splice(0).forEach(wrapper => wrapper.unmount()); config.global.stubs = original})
async function open(importConfigId = 'E1',path='/editor') {
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: ExcelEditor, meta: {blueprintScenarioId: EXCEL}}, {path: '/other', component: {template: '<div>other</div>'}}]})
  await router.push({path, query: {importConfigId}}); await router.isReady()
  const wrapper = mount(defineComponent({setup: () => () => h(RouterView)}), {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}}); wrappers.push(wrapper)
  await flushPromises()
  const click = async (label: string) => {const button = wrapper.findAll('button').find(button => button.text() === label); expect(button, label).toBeDefined(); await button!.trigger('click'); await flushPromises()}
  const choose = async (tableCount=2) => {
    await vi.waitFor(() => expect(wrapper.findComponent(RendererTree).exists(),wrapper.text()).toBe(true))
    await wrapper.get('.el-tree-node__content').trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererTable)).toHaveLength(tableCount))
  }
  return {wrapper, router, click, choose}
}
function seedLayout():string{
  const parsed=readSingleExportLayout(JSON.stringify(createSingleExportLayout('数据库一@table_one','数据库一@table_three')))!
  parsed.document['keep']=false
  parsed.form['bounds']={sheet:0,from:'B2',to:'B2'};parsed.form['fields']=[{name:'name',locate:{mode:'cell',cell:'B2'}}]
  parsed.list['bounds']={sheet:0,from:'A4',to:'A6'};parsed.list['scan']={headerRow:4,dataStartOffset:1};parsed.list['fields']=[{name:'code',title:'ITEM',locate:{mode:'listColumn',column:'A'}}]
  parsed.list['link']={fromTableId:parsed.rootTable['id']!,fromRegionId:parsed.form['id']!,parentField:'id',foreignKeyField:'code'}
  parsed.block['bounds']={sheet:0,from:'B6',to:'B7'};parsed.block['fields']=[{name:'id',locate:{mode:'afterList',rowOffset:1,column:'B'}}]
  const text=JSON.stringify(parsed.document)
  Object.assign(state.http.records['Base_ImportData_Config']![0]!,{relatedappid:'A1',table:'数据库一@table_one',exportType:'default',sheet_layout_json:text})
  state.http.records['Base_ImportData_Config']!.push({rowid:'C2',schemeid:'E1',pid:'C1',sheetName:'明细',relatedappid:'A1',table:'数据库一@table_three',exportType:'default',sheet_layout_json:'',sorted:''})
  return text
}
async function layoutTab(f:Awaited<ReturnType<typeof open>>):Promise<void>{f.wrapper.findAllComponents(RendererTabs)[0]!.getComponent(ElTabs).vm.$emit('update:modelValue','layout');await flushPromises()}
function layoutField(f:Awaited<ReturnType<typeof open>>,label:string){return f.wrapper.findAllComponents(FieldJson).find(field=>field.props('label')===label)!}
async function enableLayout(f:Awaited<ReturnType<typeof open>>):Promise<void>{await layoutTab(f);await vi.waitFor(()=>expect(layoutField(f,'启用设置').props('readonly')).toBe(false));layoutField(f,'启用设置').getComponent(ElSelect).vm.$emit('update:modelValue',true);await flushPromises()}
const ordinarySaves=[
  ['Base_Import_solution','保存增强规则开关','核验增强规则开关保存结果'],
  ['Base_ImportData_Config','保存配置','核验配置保存结果'],
  ['Base_ImportData_Field','保存字段','核验字段保存结果'],
] as const
async function stageOrdinaryEdit(f:Awaited<ReturnType<typeof open>>,table:typeof ordinarySaves[number][0]):Promise<void>{
  await f.choose()
  if(table==='Base_Import_solution'){
    f.wrapper.findAllComponents(FieldCheckbox).find(field=>field.props('field')==='transform_enabled')!.getComponent(ElCheckbox).vm.$emit('update:modelValue',true)
  }else if(table==='Base_ImportData_Config'){
    await f.wrapper.findAllComponents(FieldText).find(field=>field.props('field')==='sheetName'&&field.props('label')==='工作表名称')!.get('input').setValue('新工作表名称')
  }else{
    const mapping=f.wrapper.findAllComponents(RendererTable).find(item=>item.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mapping.get('tbody tr').trigger('click');await flushPromises()
    await mapping.findAllComponents(FieldText).find(field=>field.props('field')==='title'&&field.find('input').exists())!.get('input').setValue('新字段标题')
  }
  await flushPromises()
}

describe('ordinary Excel design save receipts',()=>{
  it.each(ordinarySaves)('%s does not confirm a withdrawn draft or start its follow-up read',async(table,saveLabel)=>{
    const f=await open();await stageOrdinaryEdit(f,table)
    const nativeSave=DataSet.prototype.saveChanges
    const save=vi.spyOn(DataSet.prototype,'saveChanges').mockImplementationOnce(function(this:DataSet,options){
      const selection=options?.views?.[0]
      expect(selection?.tableName).toBe(table)
      this.getView(table,selection?.viewId)!.discardPendingChanges()
      return nativeSave.call(this,options)
    })
    try{
      const reads=state.http.reads.length
      await f.click(saveLabel)
      expect(state.http.saves).toEqual([])
      expect(state.http.reads).toHaveLength(reads)
      expect(f.wrapper.text()).toMatch(/本次未提交变更|原记录没有已确认的保存回执/)
    }finally{save.mockRestore()}
  })

  it.each(ordinarySaves)('%s verifies only its original batch after the response is lost',async(table,saveLabel,verifyLabel)=>{
    const f=await open();await stageOrdinaryEdit(f,table)
    state.http.failAfterWrite=true
    await f.click(saveLabel)
    expect(state.http.saves.map(item=>item.table)).toEqual([table])
    const save=vi.spyOn(DataSet.prototype,'saveChanges'),verify=vi.spyOn(DataSet.prototype,'verifySaveJournalAndRead')
    const readStart=state.http.reads.length
    try{
      await f.click(verifyLabel)
      expect(verify).toHaveBeenCalledOnce()
      expect(save).not.toHaveBeenCalled()
      expect(state.http.saves.map(item=>item.table)).toEqual([table])
      const result=await verify.mock.results[0]?.value
      expect(result?.settlement,result?.verificationError?.message??f.wrapper.text()).toBe('confirmed')
      if(table==='Base_ImportData_Config'){
        const request=state.http.reads.slice(readStart).find(read=>read.table===table)?.data
        expect(request).toMatchObject({Table:[{Fields:[{Name:'rowid'},{Name:'pid'},{Name:'sheetName'}]}]})
      }
      expect(state.dirtySources[0]?.isDirty,f.wrapper.text()).toBe(false)
    }finally{save.mockRestore();verify.mockRestore()}
  })

  it('keeps the confirmed field write when its filter directory cannot be read',async()=>{
    const f=await open();await stageOrdinaryEdit(f,'Base_ImportData_Field')
    state.http.beforeSave=async()=>{
      state.http.beforeDefinitionRead=async table=>{if(table==='Base_ImportData_Field')throw new Error('过滤字段目录暂不可读')}
    }
    await f.click('保存字段')
    expect(f.wrapper.text()).toContain('字段已保存，但过滤字段目录读取失败')
    expect(f.wrapper.text()).toContain('过滤字段目录暂不可读')
    expect(state.http.saves.map(item=>item.table)).toEqual(['Base_ImportData_Field'])
    expect(state.http.records['Base_ImportData_Field']?.[0]?.['title']).toBe('新字段标题')
  })

  it('retains the original tree save when its parent key becomes unreadable',async()=>{
    const f=await open();await stageOrdinaryEdit(f,'Base_ImportData_Config')
    state.http.failAfterWrite=true
    await f.click('保存配置')
    state.http.hiddenFields['Base_ImportData_Config']=['pid']
    await f.click('核验配置保存结果')
    expect(f.wrapper.text()).toContain('树字段未返回或不可读: pid')
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    expect(state.http.saves).toHaveLength(1)
    delete state.http.hiddenFields['Base_ImportData_Config']
    await f.click('核验配置保存结果')
    expect(state.dirtySources[0]?.isDirty).toBe(false)
    expect(state.http.saves).toHaveLength(1)
  })
})

async function rejectedLayoutRow(f:Awaited<ReturnType<typeof open>>){await layoutTab(f);const field=layoutField(f,'主表字段');await vi.waitFor(()=>expect(field.props('readonly')).toBe(false));await field.get('[data-json-add]').trigger('click');await flushPromises();await field.get('[data-json-save-row]').trigger('click');await flushPromises();return field}
async function selectTarget(f: Awaited<ReturnType<typeof open>>) {
  await f.click('选择目标数据')
  await vi.waitFor(() => expect(document.body.textContent).toContain('字段替换预览'))
  f.wrapper.findAllComponents(FieldSelect).find(field => field.props('dataMember') === 'value')!.getComponent(ElSelect).vm.$emit('update:modelValue', 'A1'); await flushPromises()
  const table = (model: string) => f.wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey')?.includes(`@${model}@`))!
  for (const model of ['Base_AppAndSource_Relation', '_Base_TblList']) {
    await vi.waitFor(() => expect(table(model).findAll('tbody tr').length).toBeGreaterThan(0))
    await table(model).get('tbody tr').trigger('click'); await flushPromises()
  }
  await vi.waitFor(() => expect(table('Base_TblField').text()).toContain('编号'))
  const confirm = f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '确认并暂存目标及字段')!
  await vi.waitFor(() => expect((confirm.get('button').element as HTMLButtonElement).disabled).toBe(false))
  await confirm.get('button').trigger('click'); await flushPromises()
  await vi.waitFor(() => expect(f.wrapper.text()).toContain('目标及字段替换共同保存'))
}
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
  it('uses the standard bound condition editor and persists its SPARK filter through the original node save',async()=>{
    const f=await open();await f.choose()
    const component=f.wrapper.getComponent(RendererFilterExpression),editor=component.getComponent(FilterExpressionEditor)
    expect(component.props('format')).toBe('spark-json')
    expect(component.props('columnDataViewKey')).toBe(`${EXCEL_DESIGN}@Base_ImportData_Field@foreignKeyFields`)
    expect(f.wrapper.findAllComponents(FieldJson).some(field=>field.props('field')==='filters')).toBe(false)
    expect(editor.props('columns')).toContainEqual({name:'code',label:'编码',type:'number'})
    const count=state.http.saves.length
    editor.vm.$emit('update:modelValue',{field:'code',operator:'eq',value:0});await flushPromises()
    expect(state.http.saves).toHaveLength(count)
    await f.click('保存配置')
    const raw=state.http.records['Base_ImportData_Config']![0]!['filters'];if(typeof raw!=='string')throw Error('Filter not saved as text')
    expect(DataViewFilterCodec.parseStored(raw)?.toJSON()).toEqual({field:'code',operator:'eq',value:0})
    const reopened=await open();await reopened.choose()
    expect(reopened.wrapper.getComponent(RendererFilterExpression).getComponent(FilterExpressionEditor).props('modelValue')).toEqual({field:'code',operator:'eq',value:0})
  })
  it('uses the single-record rule workspace and locks node changes until a new rule is cancelled', async () => {
    const f=await open();await f.choose()
    expect(f.wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='保存规则')).toBe(false)
    const rules=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_Import_Transform_Rule@'))
    expect(getSparkNodeChildren(rules?.props('children')).every(node=>nodeInputProps(node)['readonly']===true)).toBe(true)
    await f.click('新增规则')
    expect(f.wrapper.get('aside').element.hasAttribute('inert')).toBe(true)
    const cancel=f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='取消')
    expect(cancel).toBeDefined();await cancel!.get('button').trigger('click');await flushPromises()
    expect(f.wrapper.get('aside').element.hasAttribute('inert')).toBe(false)
    expect(state.http.saves).toEqual([])
    expect(state.http.records['Base_Import_Transform_Rule']).toHaveLength(1)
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

  it('rejects a single returned scheme whose real primary key differs from the requested target', async () => {
    let injected = false
    state.http.interceptors.request.use({onRequest: request => {
      const body = request.data as {Table?: Array<{Name?: string}>} | undefined
      if (request.url === '/api/DataOperation/GetData' && body?.Table?.[0]?.Name === 'Base_Import_solution') {
        const text = JSON.stringify(body)
        if (text.includes('"E1"')) {request.data = JSON.parse(text.replaceAll('"E1"', '"E2"')); injected = true}
      }
      return request
    }})
    const f = await open()
    await vi.waitFor(() => expect(injected).toBe(true))
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('方案身份与调用参数不一致'))
    expect(f.wrapper.findAllComponents(FieldCheckbox).some(field => field.props('field') === 'transform_enabled')).toBe(false)
    expect(state.http.saves).toEqual([])
    expect(state.dirtySources[0]?.isDirty).toBe(false)
  })

  it('saves and reopens only the scheme switch while retaining independent node drafts and original status', async () => {
    const f = await open(); await f.choose()
    const checkbox = () => f.wrapper.findAllComponents(FieldCheckbox).find(field => field.props('field') === 'transform_enabled')!
    expect(checkbox()).toBeDefined()
    checkbox().getComponent(ElCheckbox).vm.$emit('update:modelValue', true); await flushPromises()
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    expect(state.http.saves).toEqual([])
    await f.click('取消增强规则开关修改')
    expect(checkbox().getComponent(ElCheckbox).props('modelValue')).toBe(false)
    expect(state.dirtySources[0]?.isDirty).toBe(false)
    const sheet = f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'sheetName' && field.props('label') === '工作表名称')!
    await sheet.get('input').setValue('节点草稿'); await flushPromises()
    checkbox().getComponent(ElCheckbox).vm.$emit('update:modelValue', true); await flushPromises()
    await f.click('保存增强规则开关')
    expect(f.wrapper.findAll('[role="alert"]').map(item=>item.text())).toEqual([])
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_Import_solution'])
    expect(state.http.records['Base_Import_solution']![0]).toMatchObject({rowid:'E1', transform_enabled:1, status:'UNCHANGED'})
    expect(state.http.records['Base_ImportData_Config']![0]!['sheetName']).toBe('订单')
    expect(sheet.get('input').element.value).toBe('节点草稿')
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    await f.click('取消配置修改'); expect(state.dirtySources[0]?.isDirty).toBe(false)
    const reopened = await open()
    const actual = reopened.wrapper.findAllComponents(FieldCheckbox).find(field => field.props('field') === 'transform_enabled')!
    await vi.waitFor(() => expect(actual.getComponent(ElCheckbox).props('modelValue')).toBe(true))
    expect(state.http.saves).toHaveLength(1)
  })

  it('keeps unsaved scheme switch changes inside the original page navigation guard', async () => {
    const f = await open(); await f.choose()
    const checkbox = f.wrapper.findAllComponents(FieldCheckbox).find(field => field.props('field') === 'transform_enabled')!
    expect(checkbox).toBeDefined()
    checkbox.getComponent(ElCheckbox).vm.$emit('update:modelValue', true); await flushPromises()
    await f.router.push('/other'); expect(f.router.currentRoute.value.path).toBe('/editor')
    await f.click('取消增强规则开关修改')
    await f.router.push('/other'); expect(f.router.currentRoute.value.path).toBe('/other')
    expect(state.http.saves).toEqual([])
  })

  it('does not carry a cancelled browsing choice into another empty mapping in the same runtime',async()=>{
    state.http.records['Base_ImportData_Field']!.push({rowid:'NEW_MAPPING',configid:'C1',name:'other',title:'另一个字段',index:'B',type:0})
    const f=await open();await f.choose();const mappings=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mappings.findAll('tbody tr')[0]!.trigger('click');await flushPromises();await f.click('设置引用')
    const application=()=>f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('label')==='来源应用')!
    await vi.waitFor(()=>expect(application()).toBeDefined());application().getComponent(ElSelect).vm.$emit('update:modelValue','A1');await flushPromises()
    for(const model of ['Base_AppAndSource_Relation','_Base_TblList']){
      const table=()=>f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')===`${SOURCE_SCENE}@${model}@default`)!
      await vi.waitFor(()=>expect(table().findAll('tbody tr').length).toBeGreaterThan(0));if(model==='_Base_TblList')expect(table().text()).toContain('table_one');await table().get('tbody tr').trigger('click');await flushPromises()
    }
    for(const [view,value] of [['textFields','F2'],['valueFields','F1']]){const field=f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('optionDataViewKey')===`${SOURCE_SCENE}@Base_TblField@${view}`)!;field.getComponent(ElSelect).vm.$emit('update:modelValue',value);await flushPromises()}
    const cancel=async()=>{await f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='取消引用选择')!.get('button').trigger('click');await flushPromises()}
    await cancel();await mappings.findAll('tbody tr')[1]!.trigger('click');await flushPromises();await f.click('设置引用')
    await vi.waitFor(()=>expect(application()).toBeDefined());expect(application().getComponent(ElSelect).props('modelValue')).toBe('')
    await f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='确认引用')!.get('button').trigger('click');await flushPromises()
    expect(state.http.saves).toEqual([]);expect(state.http.records['Base_ImportData_Field']![1]!['refDataid']).toBeUndefined()
    await cancel();expect(state.dirtySources[0]?.isDirty).toBe(false)
  })
  it('cancels an in-flight saved reference restore without applying a late selection or keeping the editor dirty',async()=>{
    Object.assign(state.http.records['Base_ImportData_Field']![0]!,{isDict:0,refDataid:'T1',refTable:'数据库一@table_one',filterField:'',filterValue:'',textField:'name',valueField:'id'})
    const f=await open();await f.choose();const before=structuredClone(state.http.records['Base_ImportData_Field'])
    let started=false,release=()=>{};const barrier=new Promise<void>(resolve=>{release=resolve})
    const record=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)
    state.http.interceptors.request.use({onRequest:async request=>{const body:unknown=request.data;if(record(body)&&Array.isArray(body['Table'])&&record(body['Table'][0])&&body['Table'][0]['Name']==='Base_AppAndSource_Relation'){started=true;await barrier}return request}})
    const mappings=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mappings.get('tbody tr').trigger('click');await flushPromises();await f.click('设置引用')
    await vi.waitFor(()=>expect(started).toBe(true))
    await f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='取消引用选择')!.get('button').trigger('click');await flushPromises()
    expect(state.dirtySources[0]?.isDirty).toBe(false);release();await flushPromises()
    expect(f.wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='确认引用')).toBe(false)
    expect(state.http.saves).toEqual([]);expect(state.http.records['Base_ImportData_Field']).toEqual(before)
  })
  it.each(['Table','View','Dict'] as const)('reopens saved %s fields without choosing a browsing application or changing the persisted group',async kind=>{
    state.http.records['_Base_ViewList']=[{rowid:'V1',dbid:'D1',vewname:'view_one',vewdesc:'当前视图标题'}]
    state.http.records['Base_TblField']!.push({rowid:'VF1',tblid:'V1',enname:'id',cnname:'当前视图编码'},{rowid:'VF2',tblid:'V1',enname:'name',cnname:'当前视图名称'})
    state.http.records['Base_AppAndSource_Relation']!.push({rowid:'OTHER_APP',sysid:'A2',conid:'D1',conName:'数据库一'})
    Object.assign(state.http.records['Base_ImportData_Field']![0]!,kind==='Dict'?{isDict:1,refDataid:'D1',refTable:'_Base_DictData',filterField:'typeid',filterValue:'D1',textField:'txt',valueField:'val',refTableDesc:'历史字典标题'}:{isDict:0,refDataid:kind==='View'?'V1':'T1',refTable:kind==='View'?'数据库一@view_one':'数据库一@table_one',filterField:'',filterValue:'',textField:'name',valueField:'id',refTableDesc:'历史物理标题'})
    const before=structuredClone(state.http.records['Base_ImportData_Field']),f=await open();await f.choose()
    const mappings=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mappings.get('tbody tr').trigger('click');await flushPromises();await f.click('设置引用')
    const confirm=()=>f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='确认引用')!
    await vi.waitFor(()=>expect(confirm().props('disabled')).toBe(false))
    expect([...document.querySelectorAll('[role="alert"]')].map(alert=>alert.textContent)).toEqual([])
    expect(f.wrapper.findAllComponents(FieldSelect).some(field=>field.props('label')==='来源应用')).toBe(false)
    const text=f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('label')==='文本字段')!,value=f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('label')==='值字段')!
    expect(text.getComponent(ElSelect).props('modelValue')).toBe(kind==='Dict'?'txt':kind==='View'?'VF2':'F2')
    expect(value.getComponent(ElSelect).props('modelValue')).toBe(kind==='Dict'?'val':kind==='View'?'VF1':'F1')
    if(kind==='Dict'){
      const definition=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')===`${EXCEL_DICTIONARY}@_Base_DictType@excelStoredReference`)!
      await definition.get('tbody tr').trigger('click');await flushPromises()
      expect(text.getComponent(ElSelect).props('modelValue')).toBe('txt');expect(value.getComponent(ElSelect).props('modelValue')).toBe('val')
    }
    await confirm().get('button').trigger('click');await flushPromises()
    expect(state.dirtySources[0]?.isDirty).toBe(false)
    await f.click('保存字段');expect(state.http.saves).toEqual([])
    expect(state.http.records['Base_ImportData_Field']).toEqual(before)
  })
  it('preserves an unresolved saved reference and enters an unfiltered browsing range only when requested',async()=>{
    Object.assign(state.http.records['Base_ImportData_Field']![0]!,{isDict:0,refDataid:'DELETED',refTable:'数据库一@table_one',filterField:'',filterValue:'',textField:'name',valueField:'id',refTableDesc:'历史标题'})
    const before=structuredClone(state.http.records['Base_ImportData_Field']),f=await open();await f.choose()
    const mappings=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mappings.get('tbody tr').trigger('click');await flushPromises();await f.click('设置引用')
    await vi.waitFor(()=>expect(document.body.textContent).toContain('当前引用未能定位'))
    expect(f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='确认引用')?.props('disabled')).toBe(true)
    const browse=f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='浏览其他来源')!
    await browse.get('button').trigger('click');await flushPromises()
    const application=()=>f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('label')==='来源应用')!
    await vi.waitFor(()=>expect(application()).toBeDefined());application().getComponent(ElSelect).vm.$emit('update:modelValue','A1');await flushPromises()
    const databases=()=>f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')===`${SOURCE_SCENE}@Base_AppAndSource_Relation@default`)!
    await vi.waitFor(()=>expect(databases().findAll('tbody tr').length).toBe(1));await databases().get('tbody tr').trigger('click');await flushPromises()
    const tables=()=>f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')===`${SOURCE_SCENE}@_Base_TblList@default`)!
    await vi.waitFor(()=>expect(tables().findAll('tbody tr').length).toBe(2))
    await f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='取消引用选择')!.get('button').trigger('click');await flushPromises()
    expect(state.dirtySources[0]?.isDirty).toBe(false);expect(state.http.saves).toEqual([]);expect(state.http.records['Base_ImportData_Field']).toEqual(before)
  })
  it('closes an unconfirmed reference selector through the original host discard contract',async()=>{
    const f=await open();await f.choose()
    const mappings=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mappings.get('tbody tr').trigger('click');await flushPromises();await f.click('设置引用')
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    expect(f.wrapper.getComponent(ExcelEditor).vm.discardChanges()).toBe(true);await flushPromises()
    expect(state.dirtySources[0]?.isDirty).toBe(false)
    expect(f.wrapper.findAllComponents(RendererButton).some(button=>button.props('label')==='确认引用')).toBe(false)
    expect(state.http.saves).toEqual([])
  })
  it('selects registered physical view fields through its independent bound views',async()=>{
    state.http.records['_Base_ViewList']=[{rowid:'V1',dbid:'D1',vewname:'view_one',vewdesc:'视图一'}]
    state.http.records['Base_TblField']!.push({rowid:'VF1',tblid:'V1',enname:'id',cnname:'视图编码'},{rowid:'VF2',tblid:'V1',enname:'name',cnname:'视图标题'})
    const f=await open();await f.choose()
    const mappings=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mappings.get('tbody tr').trigger('click');await flushPromises();await f.click('设置引用')
    const click=async(label:string)=>{await f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')===label)!.get('button').trigger('click');await flushPromises()}
    await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='视图')?.props('disabled')).toBe(false));await click('视图')
    const application=()=>f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('optionDataViewKey')===`${SOURCE_SCENE}@Base_AppSystemList@default`)
    await vi.waitFor(()=>expect(application()).toBeDefined())
    application()!.getComponent(ElSelect).vm.$emit('update:modelValue','A1');await flushPromises()
    for(const model of ['Base_AppAndSource_Relation','_Base_ViewList']){
      const table=()=>f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')===`${SOURCE_SCENE}@${model}@default`)!
      await vi.waitFor(()=>expect(table().findAll('tbody tr').length).toBeGreaterThan(0));if(model==='_Base_ViewList')expect(table().text()).toContain('view_one');await table().get('tbody tr').trigger('click');await flushPromises()
    }
    for(const [view,value] of [['viewTextFields','VF2'],['viewValueFields','VF1']]){
      const field=f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('optionDataViewKey')===`${SOURCE_SCENE}@Base_TblField@${view}`)!
      await vi.waitFor(()=>expect(field.getComponent(ElSelect).props('disabled')).toBe(false));field.getComponent(ElSelect).vm.$emit('update:modelValue',value);await flushPromises()
    }
    await click('确认引用');expect([...document.querySelectorAll('[role="alert"]')].map(alert=>alert.textContent)).toEqual([]);await f.click('保存字段')
    expect(state.http.records['Base_ImportData_Field']![0]!).toMatchObject({refDataid:'V1',refTable:'数据库一@view_one',refTableDesc:'视图一',textField:'name',valueField:'id'})
  })
  it('opens a bound table reference selector, cancels without drafts, then saves only the selected mapping',async()=>{
    const f=await open();await f.choose()
    const mappings=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mappings.get('tbody tr').trigger('click');await flushPromises()
    await f.click('设置引用');await vi.waitFor(()=>expect(document.body.textContent).toContain('选择引用表／视图／字典字段'))
    const click=async(label:string)=>{await f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')===label)!.get('button').trigger('click');await flushPromises()}
    await click('取消引用选择');expect(state.dirtySources[0]?.isDirty).toBe(false);expect(state.http.saves).toEqual([])
    await f.click('设置引用')
    const application=()=>f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('optionDataViewKey')===`${SOURCE_SCENE}@Base_AppSystemList@default`)!
    await vi.waitFor(()=>expect(application()).toBeDefined());application().getComponent(ElSelect).vm.$emit('update:modelValue','A1');await flushPromises()
    for(const model of ['Base_AppAndSource_Relation','_Base_TblList']){
      const table=()=>f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')===`${SOURCE_SCENE}@${model}@default`)!
      await vi.waitFor(()=>expect(table().findAll('tbody tr').length).toBeGreaterThan(0));await table().get('tbody tr').trigger('click');await flushPromises()
    }
    for(const [view,value] of [['textFields','F2'],['valueFields','F1']]){
      const field=f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('optionDataViewKey')===`${SOURCE_SCENE}@Base_TblField@${view}`)!
      await vi.waitFor(()=>expect(field.getComponent(ElSelect).props('disabled')).toBe(false));field.getComponent(ElSelect).vm.$emit('update:modelValue',value);await flushPromises()
    }
    await click('确认引用');expect(state.http.saves).toEqual([])
    await f.click('保存字段')
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Field'])
    expect(state.http.records['Base_ImportData_Field']![0]!).toMatchObject({refDataid:'T1',refTable:'数据库一@table_one',textField:'name',valueField:'id',isDict:0,filterField:'',filterValue:''})
    await f.click('清空引用');await f.click('取消字段修改')
    expect(state.http.records['Base_ImportData_Field']![0]!['refDataid']).toBe('T1')
  })
  it('loads dictionary definitions on demand and binds separate text and value option views without reading entries',async()=>{
    const f=await open();await f.choose()
    expect(state.http.reads.some(read=>read.table==='_Base_DictType')).toBe(false)
    const mappings=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await mappings.get('tbody tr').trigger('click');await flushPromises();await f.click('设置引用')
    const click=async(label:string)=>{await f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')===label)!.get('button').trigger('click');await flushPromises()}
    await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='字典')?.props('disabled')).toBe(false));await click('字典')
    const definitions=()=>f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')===`${EXCEL_DICTIONARY}@_Base_DictType@excelReferences`)!
    await vi.waitFor(()=>expect(definitions()?.findAll('tbody tr').length).toBe(1));await definitions().get('tbody tr').trigger('click');await flushPromises()
    for(const [label,value] of [['文本字段','txt'],['值字段','val']]){
      const field=f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('label')===label)!
      expect(field.props('dataMember')).toBe('value');expect(field.props('optionDataViewKey')).toContain('optionCatalog_')
      field.getComponent(ElSelect).vm.$emit('update:modelValue',value);await flushPromises()
    }
    await vi.waitFor(()=>expect(f.wrapper.findAllComponents(RendererButton).find(button=>button.props('label')==='确认引用')?.props('disabled')).toBe(false))
    await click('确认引用');expect([...document.querySelectorAll('[role="alert"]')].map(alert=>alert.textContent)).toEqual([]);await f.click('保存字段')
    expect(state.http.records['Base_ImportData_Field']![0]!).toMatchObject({isDict:1,refDataid:'D1',refTable:'_Base_DictData',filterField:'typeid',filterValue:'D1',textField:'txt',valueField:'val'})
    expect(state.http.reads.some(read=>read.table==='_Base_DictData')).toBe(false)
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Field'])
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
  it('previews a leaf deletion and cancels without changing configuration, fields, or rules', async () => {
    const f = await open(); await f.choose(); await f.click('删除配置')
    await vi.waitFor(() => expect(document.body.textContent).toContain('同时删除 1 个字段和 1 条转换规则'))
    const cancel = f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '取消删除配置')!
    await cancel.get('button').trigger('click'); await flushPromises()
    expect(state.http.saves).toEqual([])
    expect(state.http.records['Base_ImportData_Config']).toHaveLength(1)
    expect(state.http.records['Base_ImportData_Field']).toHaveLength(1)
    expect(state.http.records['Base_Import_Transform_Rule']).toHaveLength(1)
  })
  it('cancels a target replacement as one operation while retaining an earlier worksheet-name draft', async () => {
    state.http.records['Base_Import_Transform_Rule'] = []
    const f = await open(); await f.choose()
    await f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'sheetName' && field.props('label') === '工作表名称')!.get('input').setValue('此前工作表草稿'); await flushPromises()
    await selectTarget(f); await f.click('取消字段修改'); await f.click('保存配置')
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_ImportData_Config'])
    expect(state.http.records['Base_ImportData_Config']![0]).toMatchObject({sheetName: '此前工作表草稿'})
    expect(state.http.records['Base_ImportData_Config']![0]!['table']).toBeNull()
    expect(state.http.records['Base_ImportData_Field']!.map(row => row['rowid'])).toEqual(['F1'])
  })
  it('jointly saves a confirmed target and its mapped fields then reopens through a fresh page runtime', async () => {
    state.http.records['Base_Import_Transform_Rule'] = []
    const f = await open(); await f.choose(); await selectTarget(f); await f.click('保存目标及字段')
    expect(state.http.saves.map(save => save.table).sort()).toEqual(['Base_ImportData_Config', 'Base_ImportData_Field'])
    expect(state.http.records['Base_ImportData_Config']![0]).toMatchObject({table: '数据库一@table_one', relatedappid: 'A1'})
    expect(state.http.records['Base_ImportData_Field']!.map(row => row['name'])).toEqual(['id', 'name'])
    f.wrapper.unmount(); const reopened = await open(); await reopened.choose()
    const names = reopened.wrapper.findAll('input').map(input => (input.element as HTMLInputElement).value)
    expect(names).toContain('编号'); expect(names).toContain('名称')
  })
  it('rejects an empty worksheet name when saving a joint source change from the fields action', async () => {
    state.http.records['Base_Import_Transform_Rule'] = []
    const f = await open(); await f.choose()
    await f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'sheetName' && field.props('label') === '工作表名称')!.get('input').setValue('   '); await flushPromises()
    await selectTarget(f); await f.click('保存目标及字段')
    expect(state.http.saves).toEqual([])
    expect(f.wrapper.text()).toContain('请输入工作表名称')
    expect(state.http.records['Base_ImportData_Config']![0]!['table']).toBeNull()
  })
  it.each(['换源', '删除'] as const)('can explicitly adopt a formal result after an invalid %s receipt and leave the page', async operation => {
    state.http.records['Base_Import_Transform_Rule'] = []
    const nativeSave = DataSet.prototype.saveChanges
    const receipt = vi.spyOn(DataSet.prototype, 'saveChanges').mockImplementation(async function(this: DataSet, options) {
      const result = await nativeSave.call(this, options)
      return {...result, data: {...result.data!, viewResults: result.data!.viewResults.slice(1)}}
    })
    try {
      const f = await open(); await f.choose()
      if (operation === '换源') {await selectTarget(f); await f.click('保存目标及字段')}
      else {
        await f.click('删除配置')
        const confirm = f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '确认删除配置')!
        await confirm.get('button').trigger('click'); await flushPromises()
      }
      const writes = state.http.saves.length
      const adopt = f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === `读取并采用当前正式结果，结束原${operation}`)!
      expect(adopt).toBeDefined()
      await adopt.get('button').trigger('click'); await flushPromises()
      expect(f.wrapper.text()).toContain(`未确认原${operation}成功`)
      expect(state.http.saves).toHaveLength(writes)
      expect(state.dirtySources[0]?.isDirty).toBe(false)
      await f.router.push('/other'); expect(f.router.currentRoute.value.path).toBe('/other')
    } finally {receipt.mockRestore()}
  })
  it('binds direct-parent and own mapping selectors and persists names with their matching descriptions', async () => {
    state.http.records['Base_ImportData_Config']!.push({rowid: 'CHILD', schemeid: 'E1', pid: 'C1', sheetName: '子表'})
    state.http.records['Base_ImportData_Field']!.push({rowid: 'CF', configid: 'CHILD', name: 'code', title: '子编码',type:0})
    const f = await open(); await f.choose()
    await f.wrapper.get('.el-tree-node__expand-icon').trigger('click'); await flushPromises()
    const child = f.wrapper.findAll('.el-tree-node__content').find(row => row.text().includes('子表'))!
    await child.trigger('click'); await flushPromises()
    const parent = f.wrapper.findAllComponents(FieldSelect).find(field => field.props('field') === 'parentField')
    const foreign = f.wrapper.findAllComponents(FieldSelect).find(field => field.props('field') === 'foreignKeyField')
    expect(parent, 'parent selector bound to original node').toBeDefined(); expect(foreign).toBeDefined()
    parent!.getComponent(ElSelect).vm.$emit('update:modelValue', 'code'); await flushPromises()
    foreign!.getComponent(ElSelect).vm.$emit('update:modelValue', 'code'); await flushPromises()
    expect(f.wrapper.findAll('[role="alert"]').map(item=>item.text())).toEqual([])
    await f.click('保存配置')
    expect(state.http.records['Base_ImportData_Config']!.find(row => row['rowid'] === 'CHILD')).toMatchObject({parentField: 'code', parentFieldDesc: '编码', foreignKeyField: 'code', foreignKeyFieldDesc: '子编码'})
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_ImportData_Config'])
  })
  it('exposes only source-generated mappings with readonly field identity and type', async () => {
    const f=await open();await f.choose()
    expect(f.wrapper.findAll('button').some(button=>button.text()==='新增字段')).toBe(false)
    const table=f.wrapper.findAllComponents(RendererTable).find(item=>item.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await table.get('tbody tr').trigger('click');await flushPromises()
    for(const field of table.findAllComponents(FieldText).filter(item=>item.props('field')==='name')) {
      if(field.find('input').exists()){const input=field.get('input').element;expect(input.readOnly||input.disabled).toBe(true)}
    }
    expect(table.findAllComponents(FieldNumber).find(field=>field.props('field')==='type')?.props('readonly')).toBe(true)
  })
  it('refuses to stage removal of a mapping referenced by a saved child association', async () => {
    state.http.records['Base_ImportData_Config']!.push({rowid:'CHILD',schemeid:'E1',pid:'C1',sheetName:'子表',parentField:'code',parentFieldDesc:'编码'})
    const f=await open();await f.choose()
    const table=f.wrapper.findAllComponents(RendererTable).find(item=>item.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await table.get('tbody tr').trigger('click');await flushPromises();await f.click('删除字段')
    expect(f.wrapper.text()).toContain('引用')
    expect(table.findAll('tbody tr')).toHaveLength(1);expect(state.http.saves).toEqual([])
  })
  it('refuses an association save when its selected formal mapping has since been deleted',async()=>{
    const f=await open();await f.choose()
    const foreign=f.wrapper.findAllComponents(FieldSelect).find(field=>field.props('field')==='foreignKeyField')!
    foreign.getComponent(ElSelect).vm.$emit('update:modelValue','code');await flushPromises()
    state.http.records['Base_ImportData_Field']=[]
    await f.click('保存配置')
    expect(state.http.saves).toEqual([]);expect(f.wrapper.text()).toContain('关联')
    expect(state.http.records['Base_ImportData_Config']![0]!['foreignKeyField']).toBeUndefined()
  })
  it('previews a target through bound source views and cancels selection without changing the original configuration', async () => {
    const f = await open(); await f.choose(); await f.click('选择目标数据')
    await vi.waitFor(() => expect(document.body.textContent).toContain('字段替换预览'))
    const app = f.wrapper.findAllComponents(FieldSelect).find(field => field.props('dataMember') === 'value')!
    app.getComponent(ElSelect).vm.$emit('update:modelValue', 'A1'); await flushPromises()
    const sourceTable = (model: string) => f.wrapper.findAllComponents(RendererTable).find(table => table.props('dataViewKey')?.includes(`@${model}@`))!
    await vi.waitFor(() => expect(sourceTable('Base_AppAndSource_Relation').findAll('tbody tr').length).toBeGreaterThan(0))
    await sourceTable('Base_AppAndSource_Relation').get('tbody tr').trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(sourceTable('_Base_TblList').findAll('tbody tr').length).toBeGreaterThan(0))
    await sourceTable('_Base_TblList').get('tbody tr').trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(sourceTable('Base_TblField').text()).toContain('编号'))
    const cancel = [...document.body.querySelectorAll('button')].find(button => button.textContent?.trim() === '取消目标选择')!
    expect(cancel).toBeDefined(); cancel.click(); await flushPromises()
    expect(state.http.saves).toEqual([])
    expect(state.http.records['Base_ImportData_Field']!.map(row => row['rowid'])).toEqual(['F1'])
    expect(state.http.records['Base_ImportData_Config']![0]!['table']).toBeNull()
  })
  it('stages child and sibling configurations in the original tree and cancels without writes', async () => {
    const f = await open(); await f.choose()
    await f.click('新增子级配置')
    const sheet = () => f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'sheetName' && field.props('label') === '工作表名称')!
    await sheet().get('input').setValue('子配置一'); await flushPromises()
    await f.click('新增同级配置')
    await sheet().get('input').setValue('子配置二'); await flushPromises()
    expect(f.wrapper.findAll('.el-tree-node__content')).toHaveLength(3)
    expect(state.http.saves).toEqual([])
    await f.click('取消配置修改')
    expect(f.wrapper.findAll('.el-tree-node__content')).toHaveLength(1)
    expect(state.http.saves).toEqual([])
  })

  it('persists a child configuration under its captured parent using the scheme query scope', async () => {
    const f = await open(); await f.choose(); await f.click('新增子级配置')
    const sheet = f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'sheetName' && field.props('label') === '工作表名称')!
    await sheet.get('input').setValue('子Sheet'); await flushPromises(); await f.click('保存配置')
    expect(state.http.records['Base_ImportData_Config']!.find(row => row['sheetName'] === '子Sheet')).toMatchObject({schemeid: 'E1', pid: 'C1'})
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_ImportData_Config'])
  })

  it('retains the selected root parent for a saved sibling rather than nesting it', async () => {
    const f = await open(); await f.choose(); await f.click('新增同级配置')
    const sheet = f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'sheetName' && field.props('label') === '工作表名称')!
    await sheet.get('input').setValue('同级Sheet'); await flushPromises(); await f.click('保存配置')
    expect(state.http.records['Base_ImportData_Config']!.find(row => row['sheetName'] === '同级Sheet')).toMatchObject({schemeid: 'E1', pid: 'E1'})
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_ImportData_Config'])
  })
  it('verifies the catalog target before querying design nodes, then consumes the selected node children', async () => {
    const f = await open(); await f.choose()
    expect(state.http.reads[0]?.table).toBe('Base_Import_solution')
    expect(f.wrapper.getComponent(RendererTree).props('dataViewKey')).toBe(`${EXCEL_DESIGN}@Base_ImportData_Config@default`)
    expect(f.wrapper.findAll('input').map(input => (input.element as HTMLInputElement).value)).toContain('编码')
    const rules=f.wrapper.findAllComponents(RendererTable).find(table=>table.props('dataViewKey')?.includes('@Base_Import_Transform_Rule@'))
    expect(rules?.text()).toContain('去空格')
    expect(state.http.reads.some(read => read.table === 'Base_ImportData_Field')).toBe(true)
    expect(state.http.saves).toEqual([])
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
  it('saves standard field edits separately and does not overwrite the original layout', async () => {
    const f = await open(); await f.choose()
    const fieldTable = f.wrapper.findAllComponents(RendererTable).find(table => table.props('dataViewKey')?.includes('@Base_ImportData_Field@'))!
    await fieldTable.get('tbody tr').trigger('click'); await flushPromises()
    const title = fieldTable.findAllComponents(FieldText).filter(field => field.props('field') === 'title').find(field => field.find('input').exists())!
    await title.get('input').setValue('订单编码'); await flushPromises(); await f.click('保存字段')
    expect(state.http.saves.map(save => save.table)).toEqual(['Base_ImportData_Field'])
    expect(state.http.records['Base_ImportData_Field']![0]!['title']).toBe('订单编码')
    expect(state.http.records['Base_ImportData_Config']![0]!['sheet_layout_json']).toBe('{"keep":false}')
  })
  it('does not load design data for a missing formal scheme target', async () => {
    const f = await open('MISSING')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('当前方案不存在'))
    expect(state.http.reads.map(read => read.table)).toEqual(['Base_Import_solution'])
    expect(f.wrapper.findComponent(RendererTree).exists()).toBe(false)
  })
  it('can discard a new root without requiring unqueried child views to have a save baseline', async () => {
    const f = await open()
    await vi.waitFor(() => expect(f.wrapper.findComponent(RendererTree).exists()).toBe(true))
    await f.click('新增根配置')
    await vi.waitFor(() => expect(f.wrapper.getComponent(ExcelEditor).vm.busy).toBe(false))
    expect(() => f.wrapper.getComponent(ExcelEditor).vm.discardChanges()).not.toThrow()
    expect(state.dirtySources[0]?.isDirty).toBe(false)
    expect(state.http.saves).toEqual([])
  })
  it('saves a new root before creating fields and binds the field to that new root rather than the previous selection', async () => {
    const f = await open(); await f.choose(); await f.click('新增根配置')
    const sheet = f.wrapper.findAllComponents(FieldText).find(field => field.props('field') === 'sheetName' && field.props('label') === '工作表名称')!
    await sheet.get('input').setValue('新增Sheet'); await flushPromises(); await f.click('保存配置')
    const created = state.http.records['Base_ImportData_Config']!.find(row => row['sheetName'] === '新增Sheet')!
    expect(created).toBeDefined()
    await selectTarget(f);await f.click('保存目标及字段')
    const fields=state.http.records['Base_ImportData_Field']!.filter(item=>item['configid']===created['rowid'])
    expect(fields.map(field=>field['name'])).toEqual(['id','name'])
    expect(state.http.records['Base_ImportData_Field']!.find(item=>item['rowid']==='F1')?.['configid']).toBe('C1')
  })
})
