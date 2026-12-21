import {readFileSync} from 'node:fs'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import {AiDataEntryHost} from '@/platform-adapters/resources/shared/ai-data-entry-host'
import {config, flushPromises} from '@vue/test-utils'
import {RendererForm, RendererTable, RendererDialog, SparkAiDataEntry, SparkPageRenderer, type AiDataEntryAttachment} from '@spark-appworks/spark-component'
import DictionaryData from '@/views/features/data-platform/structured-config/data-dictionary/ui/dictionary-data-page.vue'
import DictionarySetting from '@/views/features/data-platform/structured-config/data-dictionary/ui/dictionary-setting.vue'
import {DictionaryHttp, fixture} from '../../../../src/platform-adapters/api/platform/resources/structured-config/dictionary/tests/workspace.fixture'
import {models, CatalogHttp, CatalogDictionaryHttp, sets, wrappers, originalStubs, openCatalog} from './dictionary-catalog.fixtures'

vi.mock('@/views/features/data-platform/structured-config/data-dictionary/ui/catalog-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/data-platform/structured-config/data-dictionary/ui/catalog-tool/style.css', 'utf8')}
})
vi.mock('@/views/features/data-platform/structured-config/data-dictionary/ui/definition-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/data-platform/structured-config/data-dictionary/ui/definition-tool/style.css', 'utf8')}
})
vi.mock('@/views/features/data-platform/structured-config/data-dictionary/ui/entries-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/data-platform/structured-config/data-dictionary/ui/entries-tool/style.css', 'utf8')}
})

const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn()}))
let http: CatalogHttp, runtime: DataSpaceRuntimeApi, dictionaryHttp: DictionaryHttp
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeApi: {readRequestScope: service.readRequestScope, dataSpace: {design: service, get runtime() {return runtime}}},
}))

beforeEach(() => {
  http = new CatalogHttp()
  dictionaryHttp = new CatalogDictionaryHttp()
  service.readRequestScope.mockReturnValue({token: 'scope', headers: {'X-AppId': 'APP'}})
  service.readSpaceDefinition.mockResolvedValue({dataSpaceId: 'CATALOG', name: '字典目录', raw: {}})
  service.readModel.mockImplementation(({metaName}: {metaName: string}) => Promise.resolve(models.find(m => m.metaName === metaName)))
  runtime = new DataSpaceRuntimeApi({http, readScope: service.readRequestScope})
  vi.spyOn(LowcodeDictionary, 'loadEditor').mockImplementation(async () => {
    const {dataSet} = fixture(dictionaryHttp, false, LowcodeDictionary.editorScenarioId)
    sets.push(dataSet)
    return {dataSet}
  })
})
afterEach(() => {wrappers.splice(0).forEach(w => w.unmount()); sets.splice(0).forEach(ds => ds.destroy()); vi.restoreAllMocks(); vi.unstubAllGlobals(); config.global.stubs = originalStubs})

function captureDictionaryAiOwner(hosts: AiDataEntryHost[], attachments: AiDataEntryAttachment[]): void {
  const create = LowcodeDictionary.createAiDataEntryHost.bind(LowcodeDictionary)
  vi.spyOn(LowcodeDictionary, 'createAiDataEntryHost').mockImplementation((dataSet, workspace) => {
    const host = create(dataSet, workspace)
    hosts.push(host)
    const openSession = host.openSession.bind(host)
    vi.spyOn(host, 'openSession').mockImplementation(target => {
      const attachment = openSession(target)
      attachments.push(attachment)
      return attachment
    })
    return host
  })
}

describe('dictionary catalog formal view assembly', () => {
  it('opens design dialog for selected dictionary from toolbar', async () => {
    const {wrapper} = await openCatalog()
    const table = wrapper.findComponent(RendererTable)
    await table.get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    const design = wrapper.findAll('button').find(button => button.text() === '方案设计')!
    await design.trigger('click')
    await flushPromises()
    const tool = wrapper.getComponent(DictionarySetting).getComponent(SparkPageRenderer)
    expect(tool.props('pageRuntime').tool?.pageId).toBe('dictionary-setting')
    expect(tool.props('pageRuntime').resolveView(`${LowcodeDictionary.editorScenarioId}@_Base_DictType@default`)).toBeDefined()
    expect(tool.props('pageRuntime').materialize().css).toContain('.dictionary-setting__note')
    expect(wrapper.text()).toContain('保存设计')
    expect(wrapper.text()).toContain('编码类型')
  })

  it('opens the selected dictionary data workspace from its catalog host', async () => {
    const {wrapper, router} = await openCatalog('/apps/PROJ/catalog')
    const table = wrapper.findComponent(RendererTable)
    await table.get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    const openData = wrapper.findAll('button').find(button => button.text() === '打开数据维护')!
    await openData.trigger('click')
    await flushPromises()
    const dataPage = wrapper.findComponent(DictionaryData)
    expect(dataPage.exists()).toBe(true)
    const tool = dataPage.getComponent(SparkPageRenderer)
    expect(tool.props('pageRuntime').tool?.pageId).toBe('dictionary-data-page')
    expect(tool.props('pageRuntime').resolveView(`${LowcodeDictionary.editorScenarioId}@_Base_DictData@default`)).toBeDefined()
    expect(tool.props('pageRuntime').materialize().css).toContain('.dictionary-data-page')
    expect(router.currentRoute.value.path).toBe('/apps/PROJ/catalog')
    expect(router.currentRoute.value.query).toEqual({})
    expect(dataPage.text()).toContain('当前方案：配色（D1）')
    expect(dataPage.findComponent(RendererTable).text()).toContain('白')
    for (const label of ['新增条目', '删除当前条目', '保存数据', '取消数据修改并重读']) {
      expect(dataPage.findAll('button').some(button => button.text() === label)).toBe(true)
    }
    await dataPage.findAll('button').find(button => button.text() === 'AI 候选')!.trigger('click')
    await flushPromises()
    expect(dataPage.findComponent(SparkAiDataEntry).exists()).toBe(true)
  })

  it('keeps the dictionary data owner mounted outside the dialog after a clean close', async () => {
    const {wrapper} = await openCatalog()
    const table = wrapper.findComponent(RendererTable)
    await table.get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(DictionaryData).exists()).toBe(true)
    const editingDataSet = sets.at(-1)
    if (editingDataSet === undefined) throw new Error('字典编辑DataSet没有由目录宿主创建')

    await wrapper.findAll('button').find(button => button.text() === '关闭')!.trigger('click')
    await flushPromises()

    expect.soft(wrapper.findComponent(DictionaryData).exists()).toBe(true)
    expect.soft(wrapper.find('.dictionary-data-page').exists()).toBe(false)
    expect.soft(editingDataSet.destroyed).toBe(true)
    expect(dictionaryHttp.saves).toHaveLength(0)
  })

  it('keeps the data workspace open while dirty, then closes after ordinary cancel rereads', async () => {
    const {wrapper} = await openCatalog()
    const catalogTable = wrapper.findComponent(RendererTable)
    await catalogTable.get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    const dataPage = wrapper.findComponent(DictionaryData)
    const table = dataPage.findComponent(RendererTable)
    await table.get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    await dataPage.findComponent(RendererForm).find('input').setValue('未提交草稿')
    await flushPromises()
    const footerClose = () => dataPage.findAll('button').find(button => button.text() === '关闭')!
    expect(dataPage.vm.isDirty).toBe(true)
    expect(dataPage.findComponent(RendererDialog).props('closeDisabled')).toBe(true)
    expect(footerClose().attributes('disabled')).toBeDefined()
    expect(dataPage.findAll('button').some(button => button.text() === '保存数据')).toBe(true)
    const dataDialog = wrapper.findAllComponents(RendererDialog).find(dialog => dialog.props('modelValue') === true)
    if (!dataDialog) throw new Error('数据工作区标准Dialog未打开')
    dataDialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(wrapper.findComponent(DictionaryData).exists()).toBe(true)
    expect(dataPage.findComponent(RendererDialog).props('modelValue')).toBe(true)
    await dataPage.findAll('button').find(button => button.text() === '取消数据修改并重读')!.trigger('click')
    await flushPromises()
    expect(dataPage.findComponent(RendererDialog).props('closeDisabled')).toBe(false)
    expect(footerClose().attributes('disabled')).toBeUndefined()
    dataPage.findComponent(RendererDialog).vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(wrapper.findComponent(DictionaryData).exists()).toBe(true)
    expect(wrapper.find('.dictionary-data-page').exists()).toBe(false)
    expect(dictionaryHttp.saves).toHaveLength(0)
  })

  it('releases the current data owner before switching to design, another dictionary, or create mode', async () => {
    http.dictionaryRows.push({rowid: 'D2', AppId: 'OTHER-APP', TypeName: '第二字典', createuser: 'U-ROW', StructureTypeID: 'S1'})
    dictionaryHttp.records['_Base_DictType']!.push({rowid: 'D2', AppId: 'OTHER-APP', TypeName: '第二字典', dictionaryType: '0',
      val: '编码', txt: '名称', secondValue: '', thirdValue: '', fourthvalue: '', fiveValue: '', functiondesc: ''})
    const {wrapper} = await openCatalog()
    const catalogTable = wrapper.findComponent(RendererTable)
    const catalogRows = catalogTable.findAll('.el-table__body .el-table__row')
    expect(catalogRows).toHaveLength(2)
    await catalogRows[0]!.trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    const dataPage = wrapper.findComponent(DictionaryData)
    const exposed = dataPage.vm.$.exposed
    if (exposed === null || typeof exposed['releaseClean'] !== 'function') throw new Error('数据页未暴露clean release')
    const release = vi.spyOn(exposed, 'releaseClean').mockImplementation(() => {throw new Error('AI临时视图仍有关系引用')})
    const originalDataSet = sets.at(-1)
    if (originalDataSet === undefined) throw new Error('字典编辑DataSet没有由目录宿主创建')

    await catalogTable.findAll('.el-table__body .el-table__row')[1]!.trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await wrapper.findAll('button').find(button => button.text() === '方案设计')!.trigger('click')
    await wrapper.findAll('button').find(button => button.text() === '新增字典')!.trigger('click')
    await flushPromises()

    expect(release).toHaveBeenCalledTimes(3)
    expect(wrapper.findComponent(DictionaryData).text()).toContain('当前方案：配色（D1）')
    expect(wrapper.findComponent(DictionaryData).props('open')).toBe(true)
    expect(originalDataSet.destroyed).toBe(false)
    expect(sets).toHaveLength(1)
    expect(wrapper.text()).not.toContain('保存设计')
  })

  it('keeps an unsubmitted AI business prompt dirty in the real directory owner and blocks close and switching', async () => {
    service.readRequestScope.mockReturnValue({token: 'scope', headers: {'tenant-id': 'ENT', 'X-AppId': 'APP'}})
    vi.stubEnv('VITE_AI_DATA_ENTRY_AGENTS', JSON.stringify({ENT: 'AGENT-DICTIONARY'}))
    http.dictionaryRows.push({rowid: 'D2', AppId: 'OTHER-APP', TypeName: '第二字典', createuser: 'U-ROW', StructureTypeID: 'S1'})
    const hosts: AiDataEntryHost[] = [], attachments: AiDataEntryAttachment[] = []
    captureDictionaryAiOwner(hosts, attachments)
    const {wrapper, router, dynamic} = await openCatalog('/apps/PROJ/catalog')
    const catalogTable = wrapper.findComponent(RendererTable)
    await catalogTable.findAll('.el-table__body .el-table__row')[0]!.trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    const dataPage = wrapper.findComponent(DictionaryData)
    await dataPage.findAll('button').find(button => button.text() === 'AI 候选')!.trigger('click')
    await flushPromises()
    const ai = dataPage.findComponent(SparkAiDataEntry)
    await ai.get('textarea').setValue('保留在目录owner中的业务提示')
    await flushPromises()

    const instance = dynamic.getSystemPageInstance(router.currentRoute.value)
    const dataSet = sets.at(-1)
    if (instance === undefined || dataSet === undefined || hosts.length !== 1 || attachments.length !== 1) {
      throw new Error('真实目录未建立系统页实例、字典DataSet或AI host attachment')
    }
    const input = dataSet.getView('AiDataEntryInput', 'default')
    const inputRow = input?.currentRow
    if (input === undefined || inputRow === null || inputRow === undefined) throw new Error('AI输入视图没有当前提示行')

    expect(input.hasEditingChanges()).toBe(true)
    expect(input.getEditingRow(input.getPkKey(inputRow)!)?.['businessPrompt']).toBe('保留在目录owner中的业务提示')
    expect(hosts[0]!.isDirty).toBe(true)
    expect(dataPage.vm.isDirty).toBe(true)
    expect(instance.isDirty).toBe(true)
    expect(() => dynamic.assertPageRuntimesClean()).toThrow('未保存')
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')
    expect(dataPage.findAll('button').find(button => button.text() === '关闭')!.attributes('disabled')).toBeDefined()

    const dataDialog = dataPage.findComponent(RendererDialog)
    dataDialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(dataDialog.props('modelValue')).toBe(true)
    await catalogTable.findAll('.el-table__body .el-table__row')[1]!.trigger('click')
    await flushPromises()
    expect(wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.attributes('disabled')).toBeDefined()
    expect(dataPage.text()).toContain('当前方案：配色（D1）')
    expect(attachments[0]!.signal.aborted).toBe(false)
  })

  it('retains a lost AI create capture across candidate unmount and reattachment without reposting', async () => {
    service.readRequestScope.mockReturnValue({token: 'scope', headers: {'tenant-id': 'ENT', 'X-AppId': 'APP'}})
    vi.stubEnv('VITE_AI_DATA_ENTRY_AGENTS', JSON.stringify({ENT: 'AGENT-DICTIONARY'}))
    http.failAiCreate = true
    const hosts: AiDataEntryHost[] = [], attachments: AiDataEntryAttachment[] = []
    captureDictionaryAiOwner(hosts, attachments)
    const {wrapper, router, dynamic} = await openCatalog('/apps/PROJ/catalog')
    const catalogTable = wrapper.findComponent(RendererTable)
    await catalogTable.get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    const dataPage = wrapper.findComponent(DictionaryData)
    await dataPage.findAll('button').find(button => button.text() === 'AI 候选')!.trigger('click')
    await flushPromises()
    const ai = dataPage.findComponent(SparkAiDataEntry)
    await ai.get('textarea').setValue('创建回执未知的提示')
    await dataPage.findAll('button').find(button => button.text() === '开始生成')!.trigger('click')
    await flushPromises()

    const instance = dynamic.getSystemPageInstance(router.currentRoute.value)
    const dataSet = sets.at(-1)
    if (instance === undefined || dataSet === undefined || hosts.length !== 1 || attachments.length !== 1) {
      throw new Error('真实目录未建立系统页实例、字典DataSet或AI host attachment')
    }
    const requestView = dataSet.getView('AiTurnRequest', 'default')
    const requestRow = requestView?.rows[0]
    const idempotencyKey = requestRow?.['idempotencyKey']
    if (requestView === undefined || requestRow === undefined || typeof idempotencyKey !== 'string') {
      throw new Error('未知AI创建未保留正式AiTurnRequest捕获')
    }
    const postCount = http.aiRequests.filter(request => request.method === 'POST' && request.url === '/api/ai/v1/turns').length
    expect(postCount).toBe(1)
    expect(requestView.hasUnconfirmedSave).toBe(true)
    expect(hosts[0]!.isDirty).toBe(true)
    expect(dataPage.vm.isDirty).toBe(true)
    expect(instance.isDirty).toBe(true)
    expect(() => dynamic.assertPageRuntimesClean()).toThrow('未保存')
    expect(() => dynamic.closeSystemPageInstance(instance.instanceId)).toThrow('未保存')

    const setupState: unknown = Reflect.get(dataPage.vm.$, 'setupState')
    if (typeof setupState !== 'object' || setupState === null || !Reflect.set(setupState, 'aiVisible', false)) {
      throw new Error('无法在测试中卸载AI面板组件')
    }
    await flushPromises()
    expect(dataPage.findComponent(SparkAiDataEntry).exists()).toBe(false)
    expect(attachments[0]!.signal.aborted).toBe(true)
    expect(hosts[0]!.isDirty).toBe(true)
    expect(dataPage.vm.isDirty).toBe(true)

    if (!Reflect.set(setupState, 'aiVisible', true)) throw new Error('无法在测试中重挂AI面板组件')
    await flushPromises()
    expect(dataPage.findComponent(SparkAiDataEntry).exists()).toBe(true)
    expect(attachments).toHaveLength(2)
    expect(attachments[1]!.session).toBe(attachments[0]!.session)
    expect(attachments[1]!.session.hasUnconfirmedSave).toBe(true)
    expect(attachments[1]!.session.input.hasEditingChanges()).toBe(true)
    expect(dataSet.getView('AiTurnRequest', 'default')?.rows[0]?.['idempotencyKey']).toBe(idempotencyKey)
    expect(http.aiRequests.filter(request => request.method === 'POST' && request.url === '/api/ai/v1/turns')).toHaveLength(postCount)
    expect(hosts[0]!.isDirty).toBe(true)
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)?.isDirty).toBe(true)
  })

  it('keeps the original label draft in the data tool when the definition is replaced', async () => {
    const {wrapper} = await openCatalog()
    await wrapper.findComponent(RendererTable).get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    const page = wrapper.findComponent(DictionaryData)
    const dataSet = sets.at(-1)!
    const entries = dataSet.getView('_Base_DictData')!
    entries.updateEditingValue('E1', 'txt', '原应用草稿')
    dictionaryHttp.records['_Base_DictType']![0]!['AppId'] = 'OTHER-APP'
    await dataSet.getView('_Base_DictType')!.refresh()
    await flushPromises()
    const action = (name: string) => page.findAll('button').find(button => button.text() === name)!
    for (const name of ['保存数据', '新增条目', '设置排序', 'AI 候选']) {
      expect(action(name).attributes('disabled')).toBeDefined()
    }
    await action('保存数据').trigger('click')
    await flushPromises()
    expect(dictionaryHttp.saves).toHaveLength(0)
    expect(entries.getEditingRow('E1')?.['txt']).toBe('原应用草稿')
    expect(page.text()).toMatch(/失效|变化/)
    await page.findAll('button').find(button => button.text() === '取消数据修改并重读')!.trigger('click')
    await flushPromises()
    expect(action('新增条目').attributes('disabled')).toBeUndefined()
    expect(entries.hasEditingChanges()).toBe(false)
    expect(dictionaryHttp.saves).toHaveLength(0)
  })

  it('keeps the data workspace open when a save receipt is unknown', async () => {
    const {wrapper} = await openCatalog()
    const catalogTable = wrapper.findComponent(RendererTable)
    await catalogTable.get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    const dataPage = wrapper.findComponent(DictionaryData)
    await dataPage.findComponent(RendererTable).get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    await dataPage.findComponent(RendererForm).find('input').setValue('回执未知修改')
    await flushPromises()
    dictionaryHttp.afterResponse = async request => {
      if (request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') throw new Error('回执中断')
    }
    await dataPage.findAll('button').find(button => button.text() === '保存数据')!.trigger('click')
    await flushPromises()
    expect(dataPage.findAll('button').some(button => button.text() === '核验原提交（保留本地修改）')).toBe(true)
    expect(wrapper.findAll('button').find(button => button.text() === '关闭')!.attributes('disabled')).toBeDefined()
    expect(dictionaryHttp.saves).toHaveLength(1)
  })

  it('saves D1 from the catalog host, closes its runtime, and opens an isolated D2 workspace', async () => {
    http.dictionaryRows.push({rowid: 'D2', AppId: 'OTHER-APP', TypeName: '双目标', createuser: 'U-ROW', StructureTypeID: 'S1'})
    dictionaryHttp.records['_Base_DictType']!.push({rowid: 'D2', AppId: 'OTHER-APP', TypeName: '双目标', dictionaryType: '0',
      val: '代码', txt: '名称', secondValue: '色号', thirdValue: '类别', fourthvalue: 'D2用途', fiveValue: 'D2说明', functiondesc: ''})
    dictionaryHttp.records['_Base_DictData']!.push({rowid: 'E2', typeid: 'D2', ordIdx: 1, val: '20', txt: '黑',
      exVal_1: '#000', exVal_2: '基础', exVal_3: '', exVal_4: 'D2原值'})
    const {wrapper, router} = await openCatalog('/apps/PROJ/catalog')
    const catalogTable = wrapper.findComponent(RendererTable)
    const catalogRows = catalogTable.findAll('.el-table__body .el-table__row')
    expect(catalogRows).toHaveLength(2)
    expect(catalogTable.find('.el-table__body').text()).toContain('OTHER-APP')

    await catalogRows[0]!.trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    const d1Page = wrapper.findComponent(DictionaryData)
    expect(d1Page.text()).toContain('当前方案：配色（D1）')
    await d1Page.findComponent(RendererTable).get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    const d1Note = d1Page.findComponent(RendererForm).findAll('.el-form-item')
      .find(item => item.find('label').text() === '说明')!.find('input')
    await d1Note.setValue('D1目录入口保存')
    await flushPromises()
    await d1Page.findAll('button').find(button => button.text() === '保存数据')!.trigger('click')
    await flushPromises()

    expect(dictionaryHttp.saves).toHaveLength(1)
    expect(dictionaryHttp.saves[0]!.data).toMatchObject([{TableName: '_Base_DictData', CrudModel: {
      Changed: [expect.objectContaining({rowid: 'E1', exVal_4: 'D1目录入口保存'})],
    }}])
    expect(dictionaryHttp.saves[0]!.data).toHaveLength(1)
    expect(dictionaryHttp.records['_Base_DictData']![0]!['exVal_4']).toBe('D1目录入口保存')

    const d1RuntimeDataSet = sets.at(-1)!
    await wrapper.findAll('button').find(button => button.text() === '关闭')!.trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(DictionaryData).exists()).toBe(true)
    expect(wrapper.find('.dictionary-data-page').exists()).toBe(false)
    expect(d1RuntimeDataSet.destroyed).toBe(true)

    await catalogTable.findAll('.el-table__body .el-table__row')[1]!.trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click')
    await flushPromises()
    const d2Page = wrapper.findComponent(DictionaryData)
    const d2RuntimeDataSet = sets.at(-1)!
    expect(d2Page.exists()).toBe(true)
    expect(d2RuntimeDataSet).not.toBe(d1RuntimeDataSet)
    expect(d1RuntimeDataSet.destroyed).toBe(true)
    expect(d2RuntimeDataSet.destroyed).toBe(false)
    expect(d2Page.text()).toContain('当前方案：双目标（D2）')
    expect(d2Page.text()).toContain('D2用途')
    expect(d2Page.findComponent(RendererTable).text()).toContain('黑')
    expect(router.currentRoute.value.path).toBe('/apps/PROJ/catalog')
    expect(router.currentRoute.value.query).toEqual({})

    await d2Page.findComponent(RendererTable).get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    const d2Note = d2Page.findComponent(RendererForm).findAll('.el-form-item')
      .find(item => item.find('label').text() === 'D2用途')!.find('input')
    await d2Note.setValue('D2目录入口保存')
    await flushPromises()
    await d2Page.findAll('button').find(button => button.text() === '保存数据')!.trigger('click')
    await flushPromises()

    expect(dictionaryHttp.saves).toHaveLength(2)
    expect(dictionaryHttp.saves[1]!.data).toMatchObject([{TableName: '_Base_DictData', CrudModel: {
      Changed: [expect.objectContaining({rowid: 'E2', exVal_3: 'D2目录入口保存'})],
    }}])
    expect(dictionaryHttp.saves[1]!.data).toHaveLength(1)
    expect(dictionaryHttp.records['_Base_DictData']![0]!['exVal_4']).toBe('D1目录入口保存')
    expect(dictionaryHttp.records['_Base_DictData']![1]!['exVal_3']).toBe('D2目录入口保存')
    expect(dictionaryHttp.records['_Base_DictData']![1]!['exVal_4']).toBe('D2原值')

    await wrapper.findAll('button').find(button => button.text() === '关闭')!.trigger('click'); await flushPromises()
    expect(d2RuntimeDataSet.destroyed).toBe(true)
    await catalogTable.findAll('.el-table__body .el-table__row')[1]!.trigger('click'); await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '方案设计')!.trigger('click'); await flushPromises()
    const d2Design = wrapper.findComponent(DictionarySetting)
    await d2Design.findAll('.el-form-item').find(item => item.find('label').text() === '功能描述')!.get('input').setValue('跨应用设计保存')
    await d2Design.findAll('.el-form-item').find(item => item.find('label').text() === '第四文本标题')!.get('input').setValue('生效后的用途')
    await wrapper.findAll('button').find(button => button.text() === '保存设计')!.trigger('click'); await flushPromises()
    expect(dictionaryHttp.records['_Base_DictType']![1]).toMatchObject({
      rowid: 'D2', AppId: 'OTHER-APP', functiondesc: '跨应用设计保存', fourthvalue: '生效后的用途',
    })
    expect(dictionaryHttp.saves[2]!.data).toMatchObject([{TableName: '_Base_DictType', CrudModel: {
      Changed: [expect.objectContaining({rowid: 'D2', functiondesc: '跨应用设计保存'})],
    }}])
    expect((dictionaryHttp.saves[2]!.data as Array<{CrudModel: {Changed: Array<Record<string, unknown>>}}>)
      [0]!.CrudModel.Changed[0]).not.toHaveProperty('AppId')
    await wrapper.findAll('button').find(button => button.text() === '关闭')!.trigger('click'); await flushPromises()
    await catalogTable.findAll('.el-table__body .el-table__row')[1]!.trigger('click'); await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click'); await flushPromises()
    const reopened = wrapper.findComponent(DictionaryData)
    expect(reopened.text()).toContain('当前方案：双目标（D2）')
    expect(reopened.findComponent(RendererTable).text()).toContain('生效后的用途')
    expect(reopened.findComponent(RendererTable).text()).toContain('D2目录入口保存')
    await wrapper.findAll('button').find(button => button.text() === '关闭')!.trigger('click'); await flushPromises()
    expect(sets.at(-1)?.destroyed).toBe(true)
  })

  it('sorts and saves displayed entry order inside the catalog host, then isolates the next dictionary', async () => {
    dictionaryHttp.records['_Base_DictData'] = [
      {rowid: 'C', typeid: 'D1', ordIdx: 1, val: 'C', txt: 'C'},
      {rowid: 'A', typeid: 'D1', ordIdx: 2, val: 'A', txt: 'A'},
      {rowid: 'B', typeid: 'D1', ordIdx: 3, val: 'B', txt: 'B'},
    ]
    http.dictionaryRows.push({rowid: 'D2', AppId: 'APP', TypeName: '双目标', createuser: 'U-ROW', StructureTypeID: 'S1'})
    dictionaryHttp.records['_Base_DictType']!.push({rowid: 'D2', AppId: 'APP', TypeName: '双目标', dictionaryType: '0',
      val: '代码', txt: '名称', secondValue: '色号', thirdValue: '类别', fourthvalue: 'D2用途', fiveValue: 'D2说明', functiondesc: ''})
    dictionaryHttp.records['_Base_DictData']!.push({rowid: 'E2', typeid: 'D2', ordIdx: 1, val: '20', txt: '黑',
      exVal_1: '#000', exVal_2: '基础', exVal_3: '', exVal_4: 'D2原值'})
    const {wrapper, router} = await openCatalog('/apps/PROJ/catalog?retain=yes')
    const catalogTable = wrapper.findComponent(RendererTable)
    await catalogTable.findAll('.el-table__body .el-table__row')[0]!.trigger('click'); await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click'); await flushPromises()
    const dataPage = wrapper.findComponent(DictionaryData)
    const dataSetD1 = sets.at(-1)!
    const table = dataPage.findComponent(RendererTable)
    const codeHeading = table.findAll('.el-table__header-wrapper th').find(cell => cell.text().includes('代码'))!
    await codeHeading.trigger('click'); await flushPromises()
    expect(table.find('.el-table__body').text().indexOf('A')).toBeLessThan(table.find('.el-table__body').text().indexOf('C'))
    const apply = dataPage.findAll('button').find(button => button.text() === '设置排序')
    expect(apply).toBeDefined()
    await apply!.trigger('click'); await flushPromises()
    expect(dataPage.findComponent(RendererTable).text()).toContain('1')
    expect(dictionaryHttp.saves).toHaveLength(0)
    await dataPage.findAll('button').find(button => button.text() === '保存数据')!.trigger('click'); await flushPromises()
    expect(dictionaryHttp.saves).toHaveLength(1)
    const orderSave = dictionaryHttp.saves[0]!.data as Array<{TableName: string; CrudModel: {Changed: Array<Record<string, unknown>>}}>
    expect(orderSave).toHaveLength(1)
    expect(orderSave[0]!.TableName).toBe('_Base_DictData')
    expect(orderSave[0]!.CrudModel.Changed.map(row => Object.fromEntries(Object.entries(row)
      .filter(([field]) => !field.startsWith('lingma_sys_'))))).toEqual([
      {rowid: 'A', ordIdx: 1}, {rowid: 'B', ordIdx: 2}, {rowid: 'C', ordIdx: 3},
    ])
    await wrapper.findAll('button').find(button => button.text() === '关闭')!.trigger('click'); await flushPromises()
    expect(dataSetD1.destroyed).toBe(true)
    await catalogTable.findAll('.el-table__body .el-table__row')[0]!.trigger('click'); await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click'); await flushPromises()
    const reopenedD1 = wrapper.findComponent(DictionaryData)
    const reopenedD1DataSet = sets.at(-1)!
    expect(reopenedD1DataSet).not.toBe(dataSetD1)
    const reopenedText = reopenedD1.findComponent(RendererTable).find('.el-table__body').text()
    expect(reopenedText.indexOf('A')).toBeLessThan(reopenedText.indexOf('B'))
    expect(reopenedText.indexOf('B')).toBeLessThan(reopenedText.indexOf('C'))
    await wrapper.findAll('button').find(button => button.text() === '关闭')!.trigger('click'); await flushPromises()
    expect(reopenedD1DataSet.destroyed).toBe(true)
    await catalogTable.findAll('.el-table__body .el-table__row')[1]!.trigger('click'); await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === '打开数据维护')!.trigger('click'); await flushPromises()
    const dataPageD2 = wrapper.findComponent(DictionaryData)
    expect(sets.at(-1)).not.toBe(dataSetD1)
    expect(dataPageD2.text()).toContain('当前方案：双目标（D2）')
    expect(dataPageD2.findComponent(RendererTable).text()).toContain('黑')
    expect(router.currentRoute.value.path).toBe('/apps/PROJ/catalog')
    expect(router.currentRoute.value.query).toEqual({retain: 'yes'})
    expect(dictionaryHttp.records['_Base_DictData']![0]).toMatchObject({rowid: 'C', ordIdx: 3})
    expect(dictionaryHttp.records['_Base_DictData']!.find(row => row['rowid'] === 'E2')?.['exVal_4']).toBe('D2原值')
  })
})
