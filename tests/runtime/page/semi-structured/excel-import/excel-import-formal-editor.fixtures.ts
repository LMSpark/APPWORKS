import {afterEach, beforeEach, expect, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {provideTestPageService} from '../../../../support/helpers/page-service-host'
import type {PageServiceCapability} from '@spark-appworks/spark-component'
import {defineComponent, h} from 'vue'
import ElementPlus from 'element-plus'
import {RendererTree, FieldJson, FieldCheckbox, FieldText, FieldSelect, RendererTable, RendererButton, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {ElSelect, ElCheckbox, ElTabs} from 'element-plus'
import {RendererTabs} from '@spark-appworks/spark-component'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import type {ExcelImportOrder} from '@/platform-adapters/resources/semi-structured/excel-import/import-command'
import ExcelEditor from '@/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue'
import {createSingleExportLayout, readSingleExportLayout} from '@spark-appworks/spark-batch'
import {ApiBackend} from '../../api-provider/api-provider.fixture'
import {EXCEL} from '../../structured-config/catalog/formal-topic.fixture'
import {sourceRecords} from '../../structured-config/data-code/source-picker/fixture'
import {state} from './excel-import-formal-editor.state'

export const wrappers: VueWrapper[] = [], original = {...config.global.stubs}
export function installExcelEditorHooks(): void {
  beforeEach(() => {
    state.dirtySources = []
    state.http = new ApiBackend(); state.http.primaryKeys['Base_Import_Transform_Rule'] = 'id'
    state.http.records = {
      ...sourceRecords(),
      Base_Import_solution: [{rowid: 'E1', solutionName: '订单导入', dataSetId: 'S1', transform_enabled:0, status:'UNCHANGED'}, {rowid: 'E2', solutionName: '其他方案'}],
      Base_DataSet: [], Base_UserInfo: [],
      _Base_DictType:[{rowid:'D1',AppId:'A1',lingma_sys_is_delete:0,TypeName:'状态',functiondesc:'业务状态',txt:'状态名',val:'状态码',secondValue:'扩展一',thirdValue:'',fourthvalue:'',fiveValue:''}],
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
}
type ImportSelection = Readonly<{browseFiles:PageServiceCapability['browseFiles'];importOrder:ExcelImportOrder}>
export async function open(importConfigId = 'E1',path='/editor',selection?:PageServiceCapability['browseFiles']|ImportSelection) {
  const browseFiles = typeof selection==='object' ? selection.browseFiles : selection
  const importOrder = typeof selection==='object' ? selection.importOrder : undefined
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: ExcelEditor, props:{importOrder}, meta: {blueprintScenarioId: EXCEL}}, {path: '/other', component: {template: '<div>other</div>'}}]})
  await router.push({path, query: {importConfigId}}); await router.isReady()
  const wrapper = mount(defineComponent({setup() {
    if (browseFiles) provideTestPageService(router).browseFiles = browseFiles
    return () => h(RouterView)
  }}), {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}}); wrappers.push(wrapper)
  await flushPromises()
  const click = async (label: string) => {const button = wrapper.findAll('button').find(button => button.text() === label); expect(button, label).toBeDefined(); await button!.trigger('click'); await flushPromises()}
  const choose = async (tableCount=2) => {
    await vi.waitFor(() => expect(wrapper.findComponent(RendererTree).exists(),wrapper.text()).toBe(true))
    await wrapper.get('.el-tree-node__content').trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(wrapper.findAllComponents(RendererTable)).toHaveLength(tableCount))
  }
  return {wrapper, router, click, choose}
}
export function seedLayout():string{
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
export async function layoutTab(f:Awaited<ReturnType<typeof open>>):Promise<void>{f.wrapper.findAllComponents(RendererTabs)[0]!.getComponent(ElTabs).vm.$emit('update:modelValue','layout');await flushPromises()}
export function layoutField(f:Awaited<ReturnType<typeof open>>,label:string){return f.wrapper.findAllComponents(FieldJson).find(field=>field.props('label')===label)!}
export async function enableLayout(f:Awaited<ReturnType<typeof open>>):Promise<void>{await layoutTab(f);await vi.waitFor(()=>expect(layoutField(f,'启用设置').props('readonly')).toBe(false));layoutField(f,'启用设置').getComponent(ElSelect).vm.$emit('update:modelValue',true);await flushPromises()}
export const ordinarySaves=[
  ['Base_Import_solution','保存增强规则开关','核验增强规则开关保存结果'],
  ['Base_ImportData_Config','保存配置','核验配置保存结果'],
  ['Base_ImportData_Field','保存字段','核验字段保存结果'],
] as const
export async function stageOrdinaryEdit(f:Awaited<ReturnType<typeof open>>,table:typeof ordinarySaves[number][0]):Promise<void>{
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

export async function rejectedLayoutRow(f:Awaited<ReturnType<typeof open>>){await layoutTab(f);const field=layoutField(f,'主表字段');await vi.waitFor(()=>expect(field.props('readonly')).toBe(false));await field.get('[data-json-add]').trigger('click');await flushPromises();await field.get('[data-json-save-row]').trigger('click');await flushPromises();return field}
export async function selectTarget(f: Awaited<ReturnType<typeof open>>) {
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
