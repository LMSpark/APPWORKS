import {describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {RendererFilterExpression, FilterExpressionEditor, FieldJson, FieldCheckbox, FieldText, RendererTable, RendererButton} from '@spark-appworks/spark-component'
import {ElCheckbox} from 'element-plus'
import {topicModels, topicTexts} from '../../structured-config/catalog/formal-topic.fixture'
import {EXCEL_DESIGN, excelDesignModels, designText, EXCEL_DICTIONARY, excelDictionaryReferenceModels} from './excel-import-design.fixture'
import {DataSet, DataViewFilterCodec, getSparkNodeChildren, nodeInputProps} from '@spark-appworks/spark-data'
import {sourceModels, SOURCE_SCENE} from '../../structured-config/data-code/source-picker/fixture'
import sourceText from '../../../../../config/pages/shared/business-table-selector/pagedata.json?raw'
import dictionaryText from '../../../../../config/pages/data-platform/data-dictionary/pagedata.json?raw'
import {state, initializationProbe} from './excel-import-formal-editor.state'
import {installExcelEditorHooks, open, ordinarySaves, stageOrdinaryEdit} from './excel-import-formal-editor.fixtures'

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

describe('formal Excel design editor', () => {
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
})
