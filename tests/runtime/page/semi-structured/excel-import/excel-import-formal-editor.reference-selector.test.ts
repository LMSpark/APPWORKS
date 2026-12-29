import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {FieldSelect, RendererTable, RendererButton} from '@spark-appworks/spark-component'
import {ElSelect} from 'element-plus'
import ExcelEditor from '@/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue'
import {topicModels, topicTexts} from '../../structured-config/catalog/formal-topic.fixture'
import {EXCEL_DESIGN, excelDesignModels, designText, EXCEL_DICTIONARY, excelDictionaryReferenceModels} from './excel-import-design.fixture'
import {sourceModels, SOURCE_SCENE} from '../../structured-config/data-code/source-picker/fixture'
import sourceText from '../../../../../config/pages/shared/business-table-selector/pagedata.json?raw'
import dictionaryText from '../../../../../config/pages/data-platform/data-dictionary/pagedata.json?raw'
import {state, initializationProbe} from './excel-import-formal-editor.state'
import {installExcelEditorHooks, open} from './excel-import-formal-editor.fixtures'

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
    state.http.records['_Base_ViewList']=[{rowid:'V1',dbid:'D1',vewname:'view_one',vewdesc:'当前视图标题',version:8}]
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
    state.http.records['_Base_ViewList']=[{rowid:'V1',dbid:'D1',vewname:'view_one',vewdesc:'视图一',version:8}]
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
  async function stagePhysicalReference() {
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
    return f
  }
  it('does not write a staged physical reference after its registered outputs change',async()=>{
    const f=await stagePhysicalReference()
    const target=state.http.records['Base_TblField']!.find(row=>row['rowid']==='F2')!
    const title=target['cnname']
    target['cnname']='变更后的标题'
    await f.click('保存字段')
    expect(state.http.saves).toEqual([])
    expect(state.dirtySources[0]?.isDirty).toBe(true)
    target['cnname']=title
    await f.click('保存字段')
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Field'])
  })
  it('opens a bound table reference selector, cancels without drafts, then saves only the selected mapping',async()=>{
    const f=await stagePhysicalReference()
    await f.click('保存字段')
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Field'])
    expect(state.http.records['Base_ImportData_Field']![0]!).toMatchObject({refDataid:'T1',refTable:'数据库一@table_one',textField:'name',valueField:'id',isDict:0,filterField:'',filterValue:''})
    await f.click('清空引用');await f.click('取消字段修改')
    expect(state.http.records['Base_ImportData_Field']![0]!['refDataid']).toBe('T1')
  })
  async function stageDictionary() {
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
    await click('确认引用');expect([...document.querySelectorAll('[role="alert"]')].map(alert=>alert.textContent)).toEqual([])
    return f
  }
  it('refuses a replaced dictionary or changed output before saving the staged reference',async()=>{
    const f=await stageDictionary()
    const definitions=state.http.records['_Base_DictType']!
    const original={...definitions[0]}
    for(const replacement of [{...original,rowid:'D2'},{...original,txt:'改名'},{...original,AppId:'A2'},{...original,lingma_sys_is_delete:1}]){
      definitions[0]=replacement
      await f.click('保存字段')
      expect(state.http.saves).toEqual([])
      expect(f.wrapper.text()).toContain('字典')
      expect(state.dirtySources[0]?.isDirty).toBe(true)
    }
    definitions[0]=original
    await f.click('保存字段')
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Field'])
    expect(state.http.reads.some(read=>read.table==='_Base_DictData')).toBe(false)
  })
  it('checks only the original field receipt after a lost acknowledgement, even if the definition is gone',async()=>{
    const f=await stageDictionary()
    state.http.failAfterWrite=true
    await f.click('保存字段')
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Field'])
    state.http.records['_Base_DictType']=[]
    const start=state.http.reads.length
    await f.click('核验字段保存结果')
    expect(state.http.reads.slice(start).some(read=>read.table==='_Base_DictType')).toBe(false)
    expect(state.http.saves).toHaveLength(1)
    expect(state.dirtySources[0]?.isDirty).toBe(false)
  })
  it('loads dictionary definitions on demand and binds separate text and value option views without reading entries',async()=>{
    const f=await stageDictionary()
    await f.click('保存字段')
    expect(state.http.records['Base_ImportData_Field']![0]!).toMatchObject({isDict:1,refDataid:'D1',refTable:'_Base_DictData',filterField:'typeid',filterValue:'D1',textField:'txt',valueField:'val'})
    expect(state.http.reads.some(read=>read.table==='_Base_DictData')).toBe(false)
    expect(state.http.saves.map(save=>save.table)).toEqual(['Base_ImportData_Field'])
  })
})
