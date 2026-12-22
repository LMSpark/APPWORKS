import {readSingleExportLayout} from '@spark-appworks/spark-batch'
import type {PageSelectedFile} from '@spark-appworks/spark-component'
import {expect, it, vi} from 'vitest'
import {topicModels, topicTexts} from '../../structured-config/catalog/formal-topic.fixture'
import {EXCEL_DESIGN, excelDesignModels, designText, EXCEL_DICTIONARY, excelDictionaryReferenceModels} from './excel-import-design.fixture'
import {sourceModels, SOURCE_SCENE} from '../../structured-config/data-code/source-picker/fixture'
import sourceText from '../../../../../config/pages/shared/business-table-selector/pagedata.json?raw'
import dictionaryText from '../../../../../config/pages/data-platform/data-dictionary/pagedata.json?raw'
import {state} from './excel-import-formal-editor.state'
import {installExcelEditorHooks, open, seedLayout, stageOrdinaryEdit} from './excel-import-formal-editor.fixtures'

vi.mock('@spark-appworks/spark-app', async () => {
  const {NativePageRuntimeSession} = await import('../../../../../packages/spark-app/src/router/native-page-runtime-session')
  return {NativePageRuntimeSession, useSystemPageDirtySource: (source: {isDirty: boolean}) => state.dirtySources.push(source)}
})
const scope = vi.hoisted(() => ({tenant:'tenant'}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return state.http},
  lowcodeDesignFileUpload: async () => {throw new Error('unexpected upload')},
  lowcodeApi: {readRequestScope: () => ({token: 'scope', headers: {'X-AppId': 'D99A1DCE9894698799101EFD70F8FC76','tenant-id':scope.tenant}}), dataSpace: {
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

const browse = vi.fn<() => Promise<PageSelectedFile[]>>()

function workbook(text='one') {
  const file = new File([text], '订单.xlsx')
  if (!file.arrayBuffer) Object.defineProperty(file, 'arrayBuffer', {value: async () => new TextEncoder().encode(text).buffer})
  return {file, name:file.name, type:file.type, size:file.size, lastModified:file.lastModified}
}

function completeDesign() {
  scope.tenant = 'tenant'
  browse.mockReset().mockResolvedValue([workbook()])
  const data = state.http.records
  const scheme = data['Base_Import_solution']![0]!
  Object.assign(scheme,{templatePath:'/v1.xlsx', coding:'one', description:null})
  const nodes = data['Base_ImportData_Config']!, fields = data['Base_ImportData_Field']!
  Object.assign(nodes[0]!,{relatedappid:'app',table:'db@order',relatedAppName:null,tableDesc:null,parentField:null,
    parentFieldDesc:null,foreignKeyField:null,foreignKeyFieldDesc:null,filters:null})
  nodes.push({...nodes[0],rowid:'C2',pid:'C1',sheetName:'明细',table:'db@items'})
  Object.assign(fields[0]!,{isReadOnly:0,isDict:0,refTable:null,refTableDesc:null,refDataid:null,textField:null,
    textFieldDesc:null,valueField:null,valueFieldDesc:null,filterField:null,filterValue:null,DesenID:null})
  fields.push({...fields[0],rowid:'F2',configid:'C2',name:'price'})
  const rule = data['Base_Import_Transform_Rule']![0]!
  Object.assign(rule,{description:null,phase:'IMPORT'})
  return {scheme,fields,rule}
}

it('reopens saved declarations for all sheets, detects changes without advancing the original or dispatching', async () => {
  const {scheme,fields,rule} = completeDesign()
  const {wrapper, click} = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(wrapper.text()).toContain(text))
  await see('固定导入输入')
  await click('固定导入输入')
  await see('2 个节点、2 条映射、1 条规则')
  await click('复核导入输入')
  await see('上次复核一致')
  fields[1]!['name'] = 'amount'
  rule['enabled'] = 0
  scheme['templatePath'] = '/v2.xlsx'
  browse.mockResolvedValueOnce([workbook('two')])
  await click('复核导入输入')
  await see('工作簿、模板引用、字段映射、转换规则')
  expect(wrapper.get('.excel-input-status').attributes('role')).toBe('alert')
  await click('复核导入输入')
  await see('发现变化：模板引用、字段映射、转换规则')
  await click('解除固定')
  await see('尚未固定')
  expect(state.http.saves).toEqual([])
  expect(state.http.invocations).toEqual([])
})

it('rejects unreadable configuration, cancelled selection and unsaved changes', async () => {
  completeDesign()
  const f = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(f.wrapper.text()).toContain(text))
  await see('固定导入输入')
  state.http.hiddenFieldsById['Base_ImportData_Field'] = {F2:['name']}
  await f.click('固定导入输入')
  await see('字段不可读或缺失')
  state.http.hiddenFieldsById = {}
  browse.mockResolvedValueOnce([])
  await f.click('固定导入输入')
  await see('尚未固定')
  await f.click('固定导入输入')
  await see('2 个节点、2 条映射、1 条规则')
  await stageOrdinaryEdit(f, 'Base_ImportData_Config')
  await see('请先保存或取消修改')
  expect(f.wrapper.get('.excel-input-status').attributes('role')).toBe('status')
  await f.click('复核导入输入')
  expect(browse).toHaveBeenCalledTimes(3)
  expect(state.http.saves).toEqual([])
})

it('does not query the new tenant or apply a late file selection to it', async () => {
  completeDesign()
  const f = await open('E1','/editor',browse)
  await vi.waitFor(() => expect(f.wrapper.text()).toContain('固定导入输入'))
  const reads = state.http.reads.length
  browse.mockImplementationOnce(async () => {
    scope.tenant = 'another'
    return [workbook()]
  })
  await f.click('固定导入输入')
  await vi.waitFor(() => expect(f.wrapper.text()).toContain('原执行域已失效'))
  expect(f.wrapper.text()).not.toContain('已固定 订单.xlsx')
  expect(state.http.reads).toHaveLength(reads)
  expect(state.http.saves).toEqual([])
})

it('uploads only an explicitly rechecked workbook for the selected layout and recovers from a failed preview', async () => {
  completeDesign()
  const text = seedLayout().replace('"enabled":false', '"enabled":true')
  const nodes = state.http.records['Base_ImportData_Config']!
  nodes.pop()
  nodes[0]!['sheet_layout_json'] = text
  const request = state.http.request.bind(state.http)
  const uploads:FormData[] = []
  vi.spyOn(state.http, 'request').mockImplementation(async config => {
    if (config.url !== '/api/File/excel-transform/layout/preview') return request(config)
    if (!(config.data instanceof FormData)) throw Error('expected multipart')
    uploads.push(config.data)
    return uploads.length === 1 ? {Code:500} : {Code:200,Result:{gridRowCount:6,sourceRowCount:6,truncated:false,
      sections:[{}],highlights:[{row:4,col:0,role:'list',field:'code'}],tableLists:{detail:[{}]},messages:['layout.version=3']}}
  })
  const {wrapper,click} = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(wrapper.text()).toContain(text))
  await see('固定导入输入')
  await click('固定导入输入')
  await see('已固定')
  await wrapper.get('.el-tree-node__content').trigger('click')
  await vi.waitFor(() => expect(wrapper.findAll('button').find(button => button.text() === '上传并预检当前版式')?.attributes('disabled')).toBeUndefined())
  browse.mockResolvedValueOnce([workbook('different')])
  await click('上传并预检当前版式')
  await see('发现变化')
  expect(uploads).toHaveLength(0)
  await click('上传并预检当前版式')
  await see('未取得有效响应')
  await click('上传并预检当前版式')
  await see('扫描明细行号 5，解析明细 1 条')
  expect(uploads).toHaveLength(2)
  expect(uploads[1]?.get('sheetIndex')).toBe('0')
  expect(uploads[1]?.get('layoutJson')).toBe(text)
  expect(uploads[1]?.get('file')).toBeInstanceOf(File)
  expect(state.http.saves).toEqual([])
})

it('sends only selected detail rows and projected rules on explicit trial and discards a late response', async () => {
  const {scheme} = completeDesign()
  scheme['transform_enabled'] = 1
  const text = seedLayout().replace('"enabled":false', '"enabled":true')
  const nodes = state.http.records['Base_ImportData_Config']!
  nodes.pop()
  nodes[0]!['sheet_layout_json'] = text
  const detail = String(readSingleExportLayout(text)?.detailTable['id'])
  const request = state.http.request.bind(state.http)
  const trials: unknown[] = []
  vi.spyOn(state.http, 'request').mockImplementation(async config => {
    if (config.url === '/api/File/excel-transform/layout/preview') return {Code:200,Result:{
      gridRowCount:6,sourceRowCount:6,truncated:false,sections:[{}],messages:['layout.version=3'],
      highlights:[{row:4,col:0,role:'list',field:'code'}],tableLists:{[detail]:[{code:'item'}]},tableForms:{other:{title:'hidden'}},
    }}
    if (config.url !== '/api/File/excel-transform/preview') return request(config)
    trials.push(config.data)
    if (trials.length === 2) scope.tenant = 'other'
    return {Code:200,Result:{sourceRowCount:1,outputRowCount:0,rows:[],errors:[{ruleId:'R1',sourceRow:1,message:'private'}]}}
  })
  const {wrapper,click} = await open('E1','/editor',browse)
  const see = (text:string) => vi.waitFor(() => expect(wrapper.text()).toContain(text))
  await see('固定导入输入')
  await click('固定导入输入')
  await see('已固定')
  await wrapper.get('.el-tree-node__content').trigger('click')
  await vi.waitFor(() => expect(wrapper.findAll('button').find(button => button.text() === '上传并试算明细规则')?.attributes('disabled')).toBeUndefined())
  await click('上传并预检当前版式')
  await see('扫描明细行号 5')
  expect(trials).toHaveLength(0)
  await click('上传并试算明细规则')
  await see('明细 #1 / 规则 R1')
  expect(wrapper.text()).not.toContain('private')
  expect(trials).toEqual([{rows:[{code:'item'}],rules:[expect.objectContaining({id:'R1',config_id:'C1'})]}])
  expect(JSON.stringify(trials)).not.toContain('description')
  await click('上传并试算明细规则')
  await vi.waitFor(() => expect(trials).toHaveLength(2))
  await vi.waitFor(() => expect(wrapper.text()).not.toContain('明细 #1 / 规则 R1'))
  scope.tenant = 'tenant'
  expect(state.http.saves).toEqual([])
})
