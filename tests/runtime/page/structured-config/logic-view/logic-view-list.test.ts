import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {configureLogicFixture} from './logic-view.fixture'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {config, flushPromises, mount} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {Spark, registerAllRenderers, RendererTable, RendererForm, FieldText, FieldSelect, SparkPageRenderer} from '@spark-appworks/spark-component'
import {ElSelect} from 'element-plus'
import {defineComponent, h} from 'vue'
import LogicViewList from '@/views/features/data-platform/structured-config/logic-view/ui/logic-view-list-page.vue'
import {SYSTEM_PAGE_NAVIGATION_ID_QUERY} from '@spark-appworks/spark-app'
import {LowcodeLogicView} from '@/platform-adapters/resources/structured-config/logic-view/resource'
import {createDynamicRouter} from '../../../../../packages/spark-app/src/router/dynamic'
import {withTestPageService} from '../../../../support/helpers/page-service-host'
import {buildFormalModels} from '../catalog/structured-config-catalog.fixture'
import {ApiBackend} from '../../api-provider/api-provider.fixture'

vi.mock('@/views/features/data-platform/structured-config/logic-view/ui/catalog-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/data-platform/structured-config/logic-view/ui/catalog-tool/style.css', 'utf8')}
})

const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn(),readModelBatch:vi.fn(),readRelations:vi.fn(),createGateways:vi.fn()}))
let http: ApiBackend, runtime: DataSpaceRuntimeApi
const models = buildFormalModels({
  Base_DataViewList: ['rowid', 'sysid', 'name', 'description', 'createuser', 'createtime'],
  Base_UserInfo: ['ID', 'rowid', 'UserName'],
  Base_AppSystemList: ['rowid', 'AppDesc', 'AppName'],
})
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeDesignFileUpload:undefined,
  lowcodeApi: {design:{},readRequestScope: service.readRequestScope, dataSpace: {design: service, get runtime() {return runtime}}},
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways:(...args:unknown[])=>service.createGateways(...args),
}))
vi.mock('@/platform-adapters/page-delivery/file-transport', () => ({
  createPageToolFilesIo:()=>({readText:()=>{throw Error('Unexpected tool file read')},writeText:()=>{throw Error('Unexpected tool file write')}}),
}))
const originalStubs = {...config.global.stubs}
beforeEach(() => {
  http = new ApiBackend(); http.records = {
    Base_DataViewList: [{rowid: 'V1', sysid: 'APP', name: '销售汇总', description: '汇总视图', createuser: 'U-ROW'}],
    Base_UserInfo: [{ID: 'U-PK', rowid: 'U-ROW', UserName: '张三'}],
    Base_AppSystemList: [{rowid: 'APP', AppDesc: '应用甲', AppName: 'App'}],
  }
  service.readRequestScope.mockReturnValue({token: 'scope', headers: {'X-AppId': 'APP'}})
  service.readSpaceDefinition.mockResolvedValue({dataSpaceId: LowcodeLogicView.navigationScenarioId, name: '逻辑视图', raw: {}})
  service.readModel.mockImplementation(({metaName}: {metaName: string}) => Promise.resolve(models.find(m => m.metaName === metaName)))
  runtime = new DataSpaceRuntimeApi({http, readScope: service.readRequestScope})
  configureLogicFixture(service,http,models)
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
})
afterEach(() => {config.global.stubs = originalStubs; vi.restoreAllMocks()})

async function openList() {
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  await createDynamicRouter({router, pageComponent: LogicViewList, componentMap: {'/lv': LogicViewList},
    loadNavigation: async () => ({id: 'root', title: 'Root', childPlacement: 'header', items: [
      {id: 'lv', title: '逻辑视图', path: '/lv', itemKind: 'system-page', blueprintScenarioId: LowcodeLogicView.navigationScenarioId},
    ]})}).registerRoutes()
  await router.push('/lv'); await router.isReady()
  const wrapper = mount(defineComponent({setup: () => () => h(withTestPageService(RouterView, router))}), {attachTo: document.body,
    global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  await flushPromises()
  return {wrapper, router}
}

describe('logic-view list page', () => {
  it('renders the directory tool with the original formal view and row selection', async () => {
    const {wrapper} = await openList()
    try {
      const renderer = wrapper.getComponent(SparkPageRenderer)
      const runtime = renderer.props('pageRuntime')
      const table = renderer.getComponent(RendererTable)
      const scenarioId = LowcodeLogicView.navigationScenarioId
      const catalog = runtime.getDataSet(scenarioId)?.getView('Base_DataViewList')
      expect(runtime.call.mainScenarioId).toBe(scenarioId)
      expect(table.props('dataViewKey')).toBe(`${scenarioId}@Base_DataViewList@default`)
      expect(runtime.resolveView(table.props('dataViewKey')!)).toBe(catalog)
      expect(renderer.get('style').text()).toContain(`[data-page="${runtime.instanceId}"].spark-page-container .logic-view-catalog`)
      const queries = http.reads.length
      await table.get('.el-table__body .el-table__row').trigger('click'); await flushPromises()
      expect(catalog?.getSelectedValues()).toEqual(['V1'])
      expect(http.reads).toHaveLength(queries)
      expect(http.saves).toEqual([])
    } finally {wrapper.unmount()}
  })
  it('keeps the catalog readable when the selected row key is hidden', async () => {
    http.hiddenFieldsById['Base_DataViewList'] = {V1: ['rowid']}
    http.records['Base_DataViewList']?.push({rowid: 'V2', sysid: 'APP', name: '库存汇总', description: '可选择的视图'})
    const {wrapper, router} = await openList()
    try {
      const table = wrapper.getComponent(RendererTable), push = vi.spyOn(router, 'push'), queries = http.reads.length
      const button = (label: string) => {
        const action = wrapper.findAll('button').find(item => item.text() === label)
        if (!action) throw Error(`Missing catalog button: ${label}`)
        return action
      }
      const select = async (label: string) => {
        const row = table.findAll('.el-table__body .el-table__row').find(item => item.text().includes(label))
        if (!row) throw Error(`Missing catalog row: ${label}`)
        await row.trigger('click')
        await flushPromises()
      }
      await select('销售汇总')
      expect(table.text()).toContain('销售汇总')
      expect(wrapper.text()).toContain('当前查询无法读取所选视图身份')
      expect(button('编辑视图').attributes('disabled')).toBeDefined()
      expect(button('打开设计').attributes('disabled')).toBeDefined()
      expect(button('刷新').attributes('disabled')).toBeUndefined()
      await button('打开设计').trigger('click')
      expect(push).not.toHaveBeenCalled()
      expect(http.saves).toEqual([])
      expect(http.reads).toHaveLength(queries)

      await select('库存汇总')
      expect(wrapper.text()).not.toContain('当前查询无法读取所选视图身份')
      expect(button('编辑视图').attributes('disabled')).toBeUndefined()
      expect(button('打开设计').attributes('disabled')).toBeUndefined()
    } finally {wrapper.unmount()}
  })
  it('does not submit an empty catalog name or missing owning application', async () => {
    const {wrapper} = await openList()
    try {
      await wrapper.findAll('button').find(b => b.text() === '新增视图')!.trigger('click'); await flushPromises()
      await wrapper.findAll('button').find(b => b.text() === '保存目录')!.trigger('click'); await flushPromises()
      expect(http.saves).toEqual([])
      expect(wrapper.findComponent(RendererForm).exists()).toBe(true)
      await wrapper.findAll('button').find(b => b.text() === '取消')!.trigger('click'); await flushPromises()
      expect(wrapper.findComponent(RendererForm).exists()).toBe(false)
    } finally {wrapper.unmount()}
  })

  it('keeps a matching catalog insert pending until explicit exit without replaying it', async () => {
    const {wrapper} = await openList()
    try {
      await wrapper.findAll('button').find(b => b.text() === '新增视图')!.trigger('click'); await flushPromises()
      const form = wrapper.getComponent(RendererForm)
      await form.findAllComponents(FieldText).find(f => f.props('field') === 'name')!.get('input').setValue('待核验视图')
      form.getComponent(FieldSelect).getComponent(ElSelect).vm.$emit('update:modelValue', 'APP'); await flushPromises()
      http.failAfterWrite = true
      await wrapper.findAll('button').find(b => b.text() === '保存目录')!.trigger('click'); await flushPromises()
      expect(http.saves).toHaveLength(1)
      expect(wrapper.findAll('button').find(b => b.text() === '取消')!.attributes('disabled')).toBeDefined()
      const ds=wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(LowcodeLogicView.navigationScenarioId)!
      const save=vi.spyOn(ds,'saveChanges'),verify=vi.spyOn(ds,'verifySaveJournalAndRead')
      await wrapper.findAll('button').find(b => b.text() === '核验目录保存结果')!.trigger('click'); await flushPromises()
      expect(save).not.toHaveBeenCalled()
      expect(verify).toHaveBeenCalledOnce()
      expect(http.saves).toHaveLength(1)
      expect(http.records['Base_DataViewList']).toHaveLength(2)
      expect(wrapper.findComponent(RendererForm).exists()).toBe(true)
      expect(ds.getView('Base_DataViewList')?.hasUnconfirmedSave).toBe(true)
      expect(document.body.textContent).toContain('原请求终态')
      const click=async(label:string)=>{await wrapper.findAll('button').find(b=>b.text()===label)!.trigger('click');await flushPromises()}
      await click('退出目录核验');await click('保留原核验')
      await click('核验目录保存结果')
      expect(verify).toHaveBeenCalledTimes(2)
      await click('退出目录核验');await click('确认退出并重读')
      expect(http.saves).toHaveLength(1)
      expect(wrapper.findComponent(RendererForm).exists()).toBe(false)
      expect(wrapper.findAll('button').find(b => b.text() === '核验目录保存结果')).toBeUndefined()
      expect(wrapper.getComponent(RendererTable).text()).toContain('待核验视图')
    } finally {wrapper.unmount()}
  })

  it.each(['create','edit'] as const)('leaves the directory editor open when %s is withdrawn before dispatch',async mode=>{
    const {wrapper}=await openList()
    try{
      if(mode==='edit')await wrapper.getComponent(RendererTable).get('.el-table__body .el-table__row').trigger('click')
      await flushPromises()
      await wrapper.findAll('button').find(item=>item.text()===(mode==='create'?'新增视图':'编辑视图'))!.trigger('click');await flushPromises()
      const form=wrapper.getComponent(RendererForm)
      await form.findAllComponents(FieldText).find(field=>field.props('field')==='name')!.get('input').setValue('撤回目录草稿')
      if(mode==='create')form.getComponent(FieldSelect).getComponent(ElSelect).vm.$emit('update:modelValue','APP')
      await flushPromises()
      const ds=wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(LowcodeLogicView.navigationScenarioId)!
      const save=ds.saveChanges.bind(ds)
      vi.spyOn(ds,'saveChanges').mockImplementationOnce(options=>{ds.getView('Base_DataViewList')!.discardPendingChanges();return save(options)})
      await wrapper.findAll('button').find(item=>item.text()==='保存目录')!.trigger('click');await flushPromises()
      expect(http.saves).toEqual([])
      expect(wrapper.findComponent(RendererForm).exists()).toBe(true)
      expect(document.body.textContent).toContain('原记录没有已确认的保存回执')
    }finally{wrapper.unmount()}
  })

  it('creates the catalog record before design navigation and saves only that native row', async () => {
    const {wrapper, router} = await openList()
    try {
      const push = vi.spyOn(router, 'push')
      await wrapper.findAll('button').find(b => b.text() === '新增视图')!.trigger('click'); await flushPromises()
      expect(push).not.toHaveBeenCalled()
      const form = wrapper.getComponent(RendererForm)
      await form.findAllComponents(FieldText).find(f => f.props('field') === 'name')!.get('input').setValue(' 新建视图 ')
      form.getComponent(FieldSelect).getComponent(ElSelect).vm.$emit('update:modelValue', 'APP'); await flushPromises()
      await wrapper.findAll('button').find(b => b.text() === '保存目录')!.trigger('click'); await flushPromises()
      expect(http.saves).toHaveLength(1)
      expect(http.saves[0]).toMatchObject({table: 'Base_DataViewList', changed: [], deleted: [], added: [{name: '新建视图', sysid: 'APP'}]})
      expect(http.records['Base_DataViewList']).toHaveLength(2)
      expect(wrapper.findComponent(RendererForm).exists()).toBe(false)
      expect(push).not.toHaveBeenCalled()
    } finally {wrapper.unmount()}
  })

  it('cancels a new directory draft without writing or navigating', async () => {
    const {wrapper, router} = await openList()
    try {
      const push = vi.spyOn(router, 'push')
      await wrapper.findAll('button').find(b => b.text() === '新增视图')!.trigger('click'); await flushPromises()
      expect(wrapper.findComponent(RendererForm).exists()).toBe(true)
      await wrapper.findAll('button').find(b => b.text() === '取消')!.trigger('click'); await flushPromises()
      expect(http.saves).toEqual([])
      expect(http.records['Base_DataViewList']).toHaveLength(1)
      expect(push).not.toHaveBeenCalled()
    } finally {wrapper.unmount()}
  })

  it('edits description through the original view while retaining the file locator name', async () => {
    const {wrapper} = await openList()
    try {
      await wrapper.getComponent(RendererTable).get('.el-table__body .el-table__row').trigger('click'); await flushPromises()
      const button = wrapper.findAll('button').find(b => b.text() === '编辑视图')
      expect(button).toBeDefined(); await button!.trigger('click'); await flushPromises()
      const form = wrapper.getComponent(RendererForm)
      await form.findAllComponents(FieldText).find(f => f.props('field') === 'description')!.get('input').setValue('新描述')
      await wrapper.findAll('button').find(b => b.text() === '保存目录')!.trigger('click'); await flushPromises()
      expect(http.saves).toHaveLength(1)
      expect(http.saves[0]).toMatchObject({table: 'Base_DataViewList', added: [], deleted: [], changed: [{rowid: 'V1', description: '新描述'}]})
      expect(http.records['Base_DataViewList']![0]).toMatchObject({name: '销售汇总', sysid: 'APP', description: '新描述'})
    } finally {wrapper.unmount()}
  })
  it('shows catalog row and opens design route', async () => {
    const {wrapper, router} = await openList()
    expect(wrapper.text()).toContain('逻辑视图')
    expect(wrapper.findComponent(RendererTable).text()).toContain('销售汇总')
    const push = vi.spyOn(router, 'push')
    await wrapper.findComponent(RendererTable).get('.el-table__body .el-table__row').trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(b => b.text() === '打开设计')!.trigger('click')
    await flushPromises()
    expect(push).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({viewId: 'V1', [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: 'lv'}),
    }))
    wrapper.unmount()
  })

  it('disables 打开设计 without selection', async () => {
    const {wrapper} = await openList()
    const btn = wrapper.findAll('button').find(b => b.text() === '打开设计')!
    expect(btn.attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })
})

it('keeps a catalog edit pending on a different current value and protects later local edits',async()=>{
 const {wrapper}=await openList()
 try{
  const click=async(label:string)=>{await wrapper.findAll('button').find(b=>b.text()===label)!.trigger('click');await flushPromises()}
  await wrapper.getComponent(RendererTable).get('.el-table__body .el-table__row').trigger('click');await flushPromises()
  await click('编辑视图')
  const form=wrapper.getComponent(RendererForm)
  await form.findAllComponents(FieldText).find(f=>f.props('field')==='description')!.get('input').setValue('本次描述')
  http.failAfterWrite=true
  await click('保存目录')
  http.records['Base_DataViewList']![0]!['description']='后续正式值'
  await click('核验目录保存结果')
  const ds=wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!.getDataSet(LowcodeLogicView.navigationScenarioId)!
  const view=ds.getView('Base_DataViewList')!
  expect(view.hasUnconfirmedSave).toBe(true)
  await click('退出目录核验')
  view.updateEditingValue('V1','description','新草稿')
  await click('确认退出并重读')
  expect(view.hasUnconfirmedSave).toBe(true)
  expect(view.getEditingRow('V1')?.['description']).toBe('新草稿')
  expect(http.saves).toHaveLength(1)
  expect(http.records['Base_DataViewList']![0]!['description']).toBe('后续正式值')
 }finally{wrapper.unmount()}
})
