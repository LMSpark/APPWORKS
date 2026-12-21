import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {RendererTree, FieldText, FieldNumber, FieldSelect, RendererTable, RendererButton} from '@spark-appworks/spark-component'
import {ElSelect} from 'element-plus'
import ExcelEditor from '@/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue'
import {topicModels, topicTexts} from '../../structured-config/catalog/formal-topic.fixture'
import {EXCEL_DESIGN, excelDesignModels, designText, EXCEL_DICTIONARY, excelDictionaryReferenceModels} from './excel-import-design.fixture'
import {DataSet} from '@spark-appworks/spark-data'
import {sourceModels, SOURCE_SCENE} from '../../structured-config/data-code/source-picker/fixture'
import sourceText from '../../../../../config/pages/shared/business-table-selector/pagedata.json?raw'
import dictionaryText from '../../../../../config/pages/data-platform/data-dictionary/pagedata.json?raw'
import {state, initializationProbe} from './excel-import-formal-editor.state'
import {installExcelEditorHooks, open, selectTarget} from './excel-import-formal-editor.fixtures'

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
  it('rechecks the selected physical columns before replacing the original mappings and can recover', async () => {
    state.http.records['Base_Import_Transform_Rule'] = []
    const f = await open(); await f.choose(); await selectTarget(f)
    const fields = state.http.records['Base_TblField']!
    const index = fields.findIndex(row => row['rowid'] === 'F1')
    const original = fields[index]!
    for (const replacement of [{...original, DataType: 'bigint'}, {...original, rowid: 'NEW'}]) {
      fields[index] = replacement
      await f.click('保存目标及字段')
      expect(state.http.saves).toEqual([])
      expect(f.wrapper.text()).toContain('物理来源')
      expect(state.dirtySources[0]?.isDirty).toBe(true)
    }
    fields[index] = original
    await f.click('保存目标及字段')
    expect(state.http.saves.map(save => save.table).sort()).toEqual(['Base_ImportData_Config', 'Base_ImportData_Field'])
    expect(state.http.records['Base_ImportData_Field']!.map(row => row['name'])).toEqual(['id', 'name'])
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
