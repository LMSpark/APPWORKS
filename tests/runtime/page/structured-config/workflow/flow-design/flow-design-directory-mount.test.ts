import {readFileSync} from 'node:fs'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {config, DOMWrapper, flushPromises, mount} from '@vue/test-utils'
import {createMemoryHistory, createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {RendererDialog, RendererGraph, Spark, SparkPageRenderer, registerAllRenderers} from '@spark-appworks/spark-component'
import {SystemPageIdentityPool} from '../../../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import {FLOW_DESIGN_SCENARIO_ID} from '@/platform-adapters/resources/system/workflow/manage'
import FlowModelList from '@/views/features/workflow/flow-model/ui/flow-model-list-page.vue'
import {withTestPageService} from '../../../../../support/helpers/page-service-host'
import {buildFormalModels} from '../../catalog/structured-config-catalog.fixture'
import {ApiBackend} from '../../../api-provider/api-provider.fixture'
import {buildFlowDesignScenario, storage} from './flow-design-data.fixture'

vi.mock('@/platform-adapters/data-space/runtime', () => ({loadLowcodeRuntimeScenario: vi.fn()}))

const catalogId = '87F0EF6AD1B64D67FFE597E7E3285994'
const path = '/apps/APP/features/workflow/flow-model/ui/flow-model-list-page'
const originalStubs = {...config.global.stubs}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-table', 'el-table-column', 'el-button', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
})
afterEach(() => {config.global.stubs = originalStubs; vi.unstubAllGlobals()})

function catalogFixture() {
  const http = new ApiBackend()
  http.records = {WFM_FLOW_MODLE: [{rowid: 'FM-1', TITLE: 'Catalog Flow 1', MEMO: '', sysid: 'APP'}], Base_UserInfo: []}
  const modelFields = {WFM_FLOW_MODLE: ['rowid', 'TITLE', 'MEMO', 'CRTUSER', 'CRTDATE', 'STATE', 'BusinessTable', 'sysid', 'createuser'],
    Base_UserInfo: ['ID', 'rowid', 'UserName']}
  const models = buildFormalModels(modelFields, name => catalogId + (name === 'WFM_FLOW_MODLE' ? 'p000' : 'p001'))
  const text = readFileSync('config/pages/workflow/flow-model-list/pagedata.json', 'utf8').replace('__SCENARIO__', catalogId)
  const runtime = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const ds = new LowcodeDataSpaceAssembler(runtime, http).assemble({config: new ScenarioViewConfig(catalogId, text),
    space: {dataSpaceId: catalogId, name: 'Catalog'}, models, relations: []}).dataSet
  return {ds, http}
}

it.each(['删除', '编辑', 'same-key directory'] as const)('checks directory identity at confirmation and verifies lost receipts (%s)', async action => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  const view = catalog.ds.getView('WFM_FLOW_MODLE')!
  const load = vi.mocked(loadLowcodeRuntimeScenario)
  load.mockImplementation(async args => args.scenarioId === catalogId ? catalog.ds : design.ds)
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: FlowModelList,
    meta: {nodeId: catalogId, blueprintScenarioId: catalogId, systemPageIdentityState: 'resolved'}}]})
  await router.push(path)
  const page = new SystemPageIdentityPool().get(router.currentRoute.value, {scope: 'application', projectId: 'APP',
    nodeId: catalogId, pageId: catalogId, path, title: '流程模型', explicitQuery: {}, component: FlowModelList})
  const wrapper = mount(withTestPageService(page.view, router), {attachTo: document.body,
    global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  const body = new DOMWrapper(document.body)
  const button = (label: string) => body.findAll('button').find(item => item.text().trim() === label)
  try {
    if (action === 'same-key directory') {
      await vi.waitFor(() => expect(button('删除')).toBeDefined())
      await button('删除')!.trigger('click')
      const confirm = () => body.findAll('.el-message-box__btns .el-button--primary').at(-1)
      await vi.waitFor(() => expect(confirm()).toBeDefined())
      await view.refresh()
      await confirm()!.trigger('click')
      await flushPromises()
      expect(catalog.http.saves).toEqual([])
      await vi.waitFor(() => expect(body.text()).toContain('原查询'))
      return
    }
    await vi.waitFor(() => expect(button(action)).toBeDefined())
    catalog.http.failAfterWrite = true
    await button(action)!.trigger('click')
    if (action === '删除') {
      const confirm = () => body.findAll('.el-message-box__btns .el-button--primary').at(-1)
      await vi.waitFor(() => expect(confirm()).toBeDefined())
      await confirm()!.trigger('click')
    } else {
      await vi.waitFor(() => expect(button('保存')).toBeDefined())
      view.updateEditingValue('FM-1', 'TITLE', '本次编辑内容')
      await button('保存')!.trigger('click')
    }
    await vi.waitFor(() => expect(body.text()).toContain('回执中断'))
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(button('核验原保存结果')).toBeDefined()
    expect(button('刷新')?.attributes('disabled')).toBeDefined()

    const batchId = catalog.ds.saveJournal.batchId
    const readCount = catalog.http.reads.length
    await button('核验原保存结果')!.trigger('click')
    await vi.waitFor(() => expect(body.text()).toContain('仍缺少原请求终态'))
    expect(catalog.ds.saveJournal).toMatchObject({batchId, completed: false})
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(page.isDirty).toBe(true)
    expect(catalog.http.saves).toHaveLength(1)
    if (action === '删除') expect(catalog.http.records['WFM_FLOW_MODLE']).toEqual([])
    else expect(catalog.http.records['WFM_FLOW_MODLE']).toMatchObject([{rowid: 'FM-1', TITLE: '本次编辑内容'}])
    expect(catalog.http.reads.slice(readCount).filter(read => read.table === 'WFM_FLOW_MODLE')).toEqual([
      expect.objectContaining({data: expect.objectContaining({Table: [expect.objectContaining({
        Filter: {Type: 'cond', Field: 'rowid', Operator: 'in', Value: null, ValueFun: {Type: 'GetConstValue', Value: ['FM-1']}},
      })]})}),
    ])
  } finally {wrapper.unmount(); load.mockReset()}
})

it('lets the original flow save complete while creator names are unavailable and refreshes names on recovery', async () => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  const record = catalog.http.records['WFM_FLOW_MODLE']?.[0]
  const view = catalog.ds.getView('WFM_FLOW_MODLE')
  if (!record || !view) throw new Error('缺少原流程目录')
  record['createuser'] = 'U-ROW'
  catalog.http.records['Base_UserInfo'] = [{ID:'U-MODEL',rowid:'U-ROW',UserName:'流程创建人甲'}]
  catalog.http.beforeDefinitionRead = async table => {
    if (table === 'Base_UserInfo') throw new Error('人员名单暂不可用')
  }
  const load = vi.mocked(loadLowcodeRuntimeScenario)
  load.mockImplementation(async args => args.scenarioId === catalogId ? catalog.ds : design.ds)
  const router = createRouter({history:createMemoryHistory(), routes:[{path,component:FlowModelList,
    meta:{nodeId:catalogId,blueprintScenarioId:catalogId,systemPageIdentityState:'resolved'}}]})
  await router.push(path); await router.isReady()
  const page = new SystemPageIdentityPool().get(router.currentRoute.value,{scope:'application',projectId:'APP',
    nodeId:catalogId,pageId:catalogId,path,title:'流程模型',explicitQuery:{},component:FlowModelList})
  const wrapper = mount(withTestPageService(page.view,router),{attachTo:document.body,
    global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  const body = new DOMWrapper(document.body)
  const button = (label: string) => body.findAll('button').find(item => item.text().trim() === label)
  const editing = () => wrapper.findAllComponents(RendererDialog).some(dialog => dialog.props('title') === '编辑流程')
  try {
    await vi.waitFor(() => expect(body.text()).toContain('创建人姓名读取失败'))
    await button('编辑')!.trigger('click')
    await vi.waitFor(() => expect(editing()).toBe(true))
    view.updateEditingValue('FM-1','TITLE','流程已保存')
    await button('保存')!.trigger('click')
    await vi.waitFor(() => expect(editing()).toBe(false))
    expect(catalog.http.saves).toMatchObject([{table:'WFM_FLOW_MODLE',changed:[{rowid:'FM-1',TITLE:'流程已保存'}]}])
    expect(view.rows[0]?.['TITLE']).toBe('流程已保存')
    delete catalog.http.beforeDefinitionRead
    await button('刷新')!.trigger('click')
    await vi.waitFor(() => expect(body.text()).toContain('流程创建人甲'))
    expect(body.text()).not.toContain('创建人姓名读取失败')
    expect(catalog.http.saves).toHaveLength(1)
  } finally {wrapper.unmount();load.mockReset()}
})

it('retains the directory through exact readback and reopens the same key without replay', async () => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  const records = catalog.http.records['WFM_FLOW_MODLE']!
  records.push({rowid:'FM-2',TITLE:'Shared title',MEMO:'',sysid:'APP'})
  const load = vi.mocked(loadLowcodeRuntimeScenario)
  const router = createRouter({history:createMemoryHistory(),routes:[{path,component:FlowModelList,
    meta:{nodeId:catalogId,blueprintScenarioId:catalogId,systemPageIdentityState:'resolved'}}]})
  await router.push(path)
  const pool = new SystemPageIdentityPool()
  const open = (source: ReturnType<typeof catalogFixture>, peer: ReturnType<typeof buildFlowDesignScenario>) => {
    load.mockImplementation(async args => args.scenarioId === catalogId ? source.ds : peer.ds)
    const page = pool.get(router.currentRoute.value,{scope:'application',projectId:'APP',
      nodeId:catalogId,pageId:catalogId,path,title:'流程模型',explicitQuery:{},component:FlowModelList})
    const wrapper = mount(withTestPageService(page.view,router),{attachTo:document.body,
      global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
    return {page,wrapper}
  }
  const body = new DOMWrapper(document.body)
  const button = (label:string) => body.findAll('button').find(item=>item.text().trim()===label)
  const {page,wrapper} = open(catalog,design)
  let release!:()=>void
  const gate = new Promise<void>(resolve=>{release=resolve})
  let reading = false
  try {
    await vi.waitFor(()=>expect(button('编辑')).toBeDefined())
    await button('编辑')!.trigger('click')
    await vi.waitFor(()=>expect(button('保存')).toBeDefined())
    const view = catalog.ds.getView('WFM_FLOW_MODLE')!
    view.updateEditingValue('FM-1','TITLE','Shared title')
    view.updateEditingValue('FM-1','MEMO','Original key only')
    catalog.http.beforeDefinitionRead = async table=>{
      if (table !== 'WFM_FLOW_MODLE' || !catalog.http.saves.length) return
      reading = true
      await gate
      records[0]!['TITLE'] = 'Older title'
    }
    await button('保存')!.trigger('click')
    await vi.waitFor(()=>expect(reading).toBe(true))
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(page.isDirty).toBe(true)
    expect(()=>pool.close(page.instanceId)).toThrow('待核验')
    release()
    await vi.waitFor(()=>expect(button('重读原流程模型')).toBeDefined())
    expect(()=>pool.assertClean()).toThrow('待核验')
    delete catalog.http.beforeDefinitionRead
    records[0]!['TITLE'] = 'Shared title'
    const before = catalog.http.reads.length
    await button('重读原流程模型')!.trigger('click')
    await vi.waitFor(()=>expect(page.isDirty).toBe(false))
    expect(catalog.http.reads[before]).toMatchObject({table:'WFM_FLOW_MODLE',data:{Table:[{
      Filter:{Type:'cond',Field:'rowid',Operator:'equal',ValueFun:{Type:'GetConstValue',Value:'FM-1'}},
    }]}})
    expect(catalog.http.saves).toHaveLength(1)
    expect(pool.close(page.instanceId)).toBe(true)
  } finally {release();wrapper.unmount();load.mockReset()}
  const fresh = catalogFixture()
  fresh.http.records['WFM_FLOW_MODLE'] = structuredClone(records).reverse()
  await router.push(path)
  const reopened = open(fresh,buildFlowDesignScenario())
  try {
    await vi.waitFor(()=>expect(button('编辑')).toBeDefined())
    expect(reopened.page.instanceId).not.toBe(page.instanceId)
    const rows = fresh.ds.getView('WFM_FLOW_MODLE')!.rows
    expect(rows.find(row=>row['rowid']==='FM-1')?.['MEMO']).toBe('Original key only')
    expect(rows.find(row=>row['rowid']==='FM-2')?.['MEMO']).toBe('')
    expect(fresh.http.saves).toHaveLength(0)
  } finally {reopened.wrapper.unmount();pool.reset();load.mockReset()}
})

it('cancels only the opened record and retries its confirmed readback without saving again', async () => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  catalog.http.records['WFM_FLOW_MODLE']!.push({rowid:'FM-2', TITLE:'Peer title', MEMO:'', sysid:'APP'})
  const view = catalog.ds.getView('WFM_FLOW_MODLE')!
  const load = vi.mocked(loadLowcodeRuntimeScenario)
  load.mockImplementation(async args => args.scenarioId === catalogId ? catalog.ds : design.ds)
  const router = createRouter({history: createMemoryHistory(), routes:[{path,component:FlowModelList,
    meta:{nodeId:catalogId,blueprintScenarioId:catalogId,systemPageIdentityState:'resolved'}}]})
  await router.push(path)
  const page = new SystemPageIdentityPool().get(router.currentRoute.value,{scope:'application',projectId:'APP',
    nodeId:catalogId,pageId:catalogId,path,title:'流程模型',explicitQuery:{},component:FlowModelList})
  const wrapper = mount(withTestPageService(page.view,router),{attachTo:document.body,
    global:{plugins:[router,ElementPlus,Spark.createPlugin()]}})
  const body = new DOMWrapper(document.body)
  const button = (label: string) => body.findAll('button').find(item => item.text().trim() === label)
  try {
    await vi.waitFor(() => expect(button('编辑')).toBeDefined())
    view.updateEditingValue('FM-2','TITLE','Peer draft')
    await button('编辑')!.trigger('click')
    const cancel = () => body.findAll('.el-dialog button').find(item => item.text().trim() === '取消')
    await vi.waitFor(() => expect(cancel()).toBeDefined())
    const key = view.getPkKey(view.currentRow!)!
    expect(key).toBe('FM-1')
    view.updateEditingValue(key,'TITLE','Draft to cancel')
    await cancel()!.trigger('click')
    await vi.waitFor(() => expect(view.hasEditingChanges(key), body.text()).toBe(false))
    expect(view.getEditingRow('FM-2')?.['TITLE']).toBe('Peer draft')
    expect(catalog.http.saves).toEqual([])

    const original = catalog.http.records['WFM_FLOW_MODLE']![0]!
    catalog.http.beforeDefinitionRead = async table => {
      if (table === 'WFM_FLOW_MODLE' && catalog.http.saves.length) original['TITLE'] = 'Older title'
    }
    await button('编辑')!.trigger('click')
    await vi.waitFor(() => expect(button('保存')).toBeDefined())
    view.updateEditingValue(key,'TITLE','Submitted title')
    await button('保存')!.trigger('click')
    await vi.waitFor(() => expect(button('重读原流程模型')).toBeDefined())
    expect(catalog.http.saves).toMatchObject([{changed:[{rowid:key,TITLE:'Submitted title'}]}])
    delete catalog.http.beforeDefinitionRead
    original['TITLE'] = 'Submitted title'
    await button('重读原流程模型')!.trigger('click')
    await vi.waitFor(() => expect(button('重读原流程模型')).toBeUndefined())
    expect(catalog.http.saves).toHaveLength(1)
    expect(view.getEditingRow('FM-2')?.['TITLE']).toBe('Peer draft')
  } finally {wrapper.unmount(); load.mockReset()}
})

it('runs the approval design tool in the original directory and keeps each save locked until its directory readback completes', async () => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  const load = vi.mocked(loadLowcodeRuntimeScenario)
  load.mockImplementation(async args => {
    expect(args.projectId).toBe('APP')
    if (args.scenarioId === catalogId) return catalog.ds
    if (args.scenarioId === FLOW_DESIGN_SCENARIO_ID) return design.ds
    throw Error('unexpected scenario')
  })
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: FlowModelList,
    meta: {nodeId: catalogId, blueprintScenarioId: catalogId, systemPageIdentityState: 'resolved'}}]})
  await router.push(path); await router.isReady()
  const page = new SystemPageIdentityPool().get(router.currentRoute.value, {scope: 'application', projectId: 'APP',
    nodeId: catalogId, pageId: catalogId, path, title: '流程模型', explicitQuery: {}, component: FlowModelList})
  const wrapper = mount(withTestPageService(page.view, router), {attachTo: document.body,
    global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  const body = new DOMWrapper(document.body)
  const button = (label: string) => body.findAll('button').find(item => item.text().trim() === label)
  let releaseDirectory: () => void = () => undefined
  try {
    await vi.waitFor(() => expect(button('设计'), '初次加载目录').toBeDefined())
    await button('设计')!.trigger('click')
    await vi.waitFor(() => expect(button('保存设计'), '打开设计工作区').toBeDefined())
    const runtime = wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!
    expect(runtime.tool.toDefinition().rule[0]?.id).toBe('approval-flow-design')
    expect(runtime.getDataSet(catalogId)).toBe(catalog.ds)
    expect(runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)).toBe(design.ds)
    const graph = wrapper.getComponent(RendererGraph)
    expect(runtime.resolveView(graph.props('dataViewKey')!)).toBe(design.nodes)
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '流程设计')!
    const directoryReads = catalog.http.reads.length

    for (const round of [1, 2]) {
      await button('新增节点')!.trigger('click')
      await vi.waitFor(() => expect(dialog.props('closeDisabled')).toBe(true))
      await vi.waitFor(() => expect(button('保存设计')!.attributes('disabled')).toBeUndefined())
      expect(page.isDirty).toBe(true)
      dialog.vm.$emit('update:modelValue', false)
      await flushPromises()
      expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true)
      expect(catalog.http.reads).toHaveLength(directoryReads + round - 1)

      const directoryReadback = new Promise<void>(resolve => { releaseDirectory = resolve })
      catalog.http.beforeDefinitionRead = () => directoryReadback
      await button('保存设计')!.trigger('click')
      await vi.waitFor(() => expect(catalog.http.reads).toHaveLength(directoryReads + round))
      await flushPromises()
      expect(storage.writes).toBe(round)
      expect(dialog.props('closeDisabled'), `第 ${round} 次回读前关闭锁`).toBe(true)
      for (const action of ['新增节点', '保存设计']) {
        expect(button(action)!.attributes('disabled'), `第 ${round} 次回读前 ${action}`).toBeDefined()
        await button(action)!.trigger('click')
      }
      await flushPromises()
      expect(storage.writes).toBe(round)
      expect(catalog.http.reads).toHaveLength(directoryReads + round)
      releaseDirectory()
      await vi.waitFor(() => expect(dialog.props('closeDisabled')).toBe(false))
    }
    expect(storage.writes).toBe(2)
    dialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(false)
    expect(runtime.destroyed).toBe(false)
    expect(catalog.ds.destroyed).toBe(false)
    expect(design.ds.destroyed).toBe(false)
    expect(button('设计'), '关闭后返回原目录').toBeDefined()
    expect(load.mock.calls.map(([args]) => args.scenarioId)).toEqual([catalogId, FLOW_DESIGN_SCENARIO_ID])
  } finally {releaseDirectory(); wrapper.unmount(); load.mockReset()}
})


it.each(['query', 'changed', 'missing', 'corrupt', 'node value', 'node key'])('keeps the saved workroom open when the design reread fails (%s)', async issue => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  const load = vi.mocked(loadLowcodeRuntimeScenario)
  load.mockImplementation(async args => args.scenarioId === catalogId ? catalog.ds : design.ds)
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: FlowModelList,
    meta: {nodeId: catalogId, blueprintScenarioId: catalogId, systemPageIdentityState: 'resolved'}}]})
  await router.push(path)
  const page = new SystemPageIdentityPool().get(router.currentRoute.value, {scope: 'application', projectId: 'APP',
    nodeId: catalogId, pageId: catalogId, path, title: '流程模型', explicitQuery: {}, component: FlowModelList})
  const wrapper = mount(withTestPageService(page.view, router), {attachTo: document.body,
    global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  const body = new DOMWrapper(document.body)
  const button = (label: string) => body.findAll('button').find(item => item.text().trim() === label)
  try {
    await vi.waitFor(() => expect(button('设计')).toBeDefined())
    await button('设计')!.trigger('click')
    await vi.waitFor(() => expect(button('新增节点')).toBeDefined())
    await button('新增节点')!.trigger('click')
    await vi.waitFor(() => expect(button('保存设计')!.attributes('disabled')).toBeUndefined())
    const directoryReads = catalog.http.reads.length
    let savedText = ''
    const mismatch = issue.startsWith('node') ? '设计记录回读不一致' : '设计文件回读不一致'
    design.http.beforeDefinitionRead = async table => {
      if (table !== 'WFM_FLOW_NODE' || !storage.writes || savedText) return
      savedText = storage.text
      if (issue === 'query') throw Error('设计节点回读失败')
      if (issue === 'changed') storage.text += ' '
      if (issue === 'missing') storage.exists = false
      if (issue === 'corrupt') storage.text = '{'
      const created = design.http.records['WFM_FLOW_NODE']![1]!
      if (issue === 'node value') created['TITLE'] = 'Later'
      if (issue === 'node key') created['rowid'] = 'OTHER'
    }
    await button('保存设计')!.trigger('click')
    await vi.waitFor(() => expect(body.text()).toContain(issue === 'query' ? '设计节点回读失败' : mismatch))
    expect(storage.writes).toBe(1)
    expect(design.http.saves).toContainEqual(expect.objectContaining({table: 'WFM_FLOW_NODE'}))
    expect(catalog.http.reads).toHaveLength(directoryReads)
    expect(body.text()).toContain('流程设计已确认，工作区回读失败')
    expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true)
    await vi.waitFor(() => expect(button('重试设计回读')).toBeDefined())
    const dialog = wrapper.getComponent(RendererDialog)
    expect(dialog.props('closeDisabled')).toBe(true)
    expect(page.isDirty).toBe(true)
    delete design.http.beforeDefinitionRead
    if (issue !== 'query') {
      const previousReads = design.http.reads.length
      await button('重试设计回读')!.trigger('click')
      await vi.waitFor(() => {
        expect(design.http.reads.length).toBeGreaterThan(previousReads)
        expect(body.text()).toContain(mismatch)
        expect(button('重试设计回读')!.attributes('disabled')).toBeUndefined()
      })
      expect(catalog.http.reads).toHaveLength(directoryReads)
      expect(dialog.props('closeDisabled')).toBe(true)
    }
    storage.text = savedText
    if (issue.startsWith('node')) {
      const node = JSON.parse(savedText).nodes[1]
      Object.assign(design.http.records['WFM_FLOW_NODE']![1]!, {rowid:node.id,TITLE:node.properties.title})
    }
    storage.exists = true
    catalog.http.beforeDefinitionRead = async () => {throw Error('目录暂不可用')}
    await button('重试设计回读')!.trigger('click')
    await vi.waitFor(() => expect(button('重试目录刷新')).toBeDefined())
    expect(body.text()).not.toContain('流程设计已确认，工作区回读失败')
    expect(wrapper.getComponent(SparkPageRenderer).text()).toContain('目录暂不可用')
    expect(page.isDirty).toBe(true)
    expect(dialog.props('closeDisabled')).toBe(true)
    dialog.vm.$emit('update:modelValue',false)
    await flushPromises()
    expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true)
    const designReads = design.http.reads.length
    delete catalog.http.beforeDefinitionRead
    const failedReads = catalog.http.reads.length
    expect(failedReads).toBeGreaterThan(directoryReads)
    await button('重试目录刷新')!.trigger('click')
    await vi.waitFor(() => expect(dialog.props('closeDisabled')).toBe(false))
    expect(catalog.http.reads).toHaveLength(failedReads + 1)
    expect(design.http.reads).toHaveLength(designReads)
    expect(page.isDirty).toBe(false)
    expect(button('保存设计')).toBeDefined()
    expect(body.text()).not.toContain('目录暂不可用')
    expect(storage.writes).toBe(1)
    expect(design.http.saves).toHaveLength(1)
  } finally {wrapper.unmount(); load.mockReset()}
})

it.each(['removed', 'refreshed', 'authorization response'])('keeps node authorization bound to the original formal selection (%s)', async change => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  design.http.records['WFM_FLOW_NODE']!.push({rowid: 'N2', FLOWID: 'FM-1', TITLE: 'Second', TYPEID: 11, MEMO: ''})
  design.http.records['FunctionNodeAuth'] = [
    {rowid: 'AUTH1', pageID: 'FM-1', FunCodeID: 'N1', contenttype: 1, QID: 'subject-only-N1'},
    {rowid: 'AUTH2', pageID: 'FM-1', FunCodeID: 'N2', contenttype: 1, QID: 'subject-only-N2'},
  ]
  const load = vi.mocked(loadLowcodeRuntimeScenario)
  load.mockImplementation(async args => args.scenarioId === catalogId ? catalog.ds : design.ds)
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: FlowModelList,
    meta: {nodeId: catalogId, blueprintScenarioId: catalogId, systemPageIdentityState: 'resolved'}}]})
  await router.push(path); await router.isReady()
  const page = new SystemPageIdentityPool().get(router.currentRoute.value, {scope: 'application', projectId: 'APP',
    nodeId: catalogId, pageId: catalogId, path, title: '流程模型', explicitQuery: {}, component: FlowModelList})
  const wrapper = mount(withTestPageService(page.view, router), {attachTo: document.body,
    global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  const body = new DOMWrapper(document.body)
  const button = (label: string) => body.findAll('button').find(item => item.text().trim() === label)
  let releaseCandidates: () => void = () => undefined
  const candidates = new Promise<void>(resolve => {releaseCandidates = resolve})
  let awaitingCandidates = false
  let releaseOldSelection: () => void = () => undefined
  const oldSelection = new Promise<void>(resolve => {releaseOldSelection = resolve})
  let releaseStaleNode: () => void = () => undefined
  const staleNode = new Promise<void>(resolve => {releaseStaleNode = resolve})
  try {
    await vi.waitFor(() => expect(button('设计')).toBeDefined())
    await button('设计')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.findComponent(RendererGraph).exists()).toBe(true))
    const graph = wrapper.getComponent(RendererGraph)
    const select = (id: string) => graph.vm.$emit('select', {kind: 'node', id})
    select('N1')
    await vi.waitFor(() => expect(body.text()).toContain('subject-only-N1'))
    design.http.beforeDefinitionRead = async table => {
      if (table !== '_Base_FunctionNode') return
      awaitingCandidates = true
      await candidates
    }
    select('N2')
    await vi.waitFor(() => expect(awaitingCandidates).toBe(true))
    expect(graph.props('current')).toEqual({kind: 'node', id: 'N2'})
    expect(body.text()).not.toContain('subject-only-N1')
    releaseCandidates()
    await vi.waitFor(() => expect(body.text()).toContain('subject-only-N2'))
    expect(body.text()).not.toContain('subject-only-N1')

    const readsNodeAuth = (read: (typeof design.http.reads)[number] | undefined, id: string) =>
      read?.table === 'FunctionNodeAuth' && expect.objectContaining({
        Table: expect.arrayContaining([expect.objectContaining({
          Filter: expect.objectContaining({Filters: expect.arrayContaining([
            expect.objectContaining({Field: 'FunCodeID', ValueFun: {Type: 'GetConstValue', Value: id}}),
          ])}),
        })]),
      }).asymmetricMatch(read.data)
    const authReads = () => design.http.reads.filter(read => read.table === 'FunctionNodeAuth').length
    let oldSelectionStarted = false
    design.http.beforeDefinitionRead = async table => {
      if (oldSelectionStarted) return
      if (change === 'authorization response'
        ? !readsNodeAuth(design.http.reads.at(-1), 'N1')
        : table !== '_Base_FunctionNode') return
      oldSelectionStarted = true
      await oldSelection
    }
    select('N1')
    await vi.waitFor(() => expect(oldSelectionStarted).toBe(true))
    select('N2')
    if (change !== 'authorization response') await vi.waitFor(() => expect(body.text()).toContain('subject-only-N2'))
    select('N1')
    await vi.waitFor(() => expect(body.text()).toContain('subject-only-N1'))
    await flushPromises()
    const auth = design.ds.getView('FunctionNodeAuth', 'nodeAuth')!
    const assertAcceptedN1 = change === 'authorization response' ? auth.captureReadResult() : undefined
    const afterReselect = authReads()
    releaseOldSelection()
    await flushPromises()
    assertAcceptedN1?.()
    expect(authReads()).toBe(afterReselect)
    expect(body.text()).not.toContain('subject-only-N2')

    let staleNodeStarted = false
    const staleReadTable = change === 'authorization response' ? 'FunctionNodeAuth' : '_Base_FunctionNode'
    design.http.beforeDefinitionRead = async table => {
      if (table !== staleReadTable || (table === 'FunctionNodeAuth' && !readsNodeAuth(design.http.reads.at(-1), 'N2'))) return
      staleNodeStarted = true
      await staleNode
    }
    select('N2')
    await vi.waitFor(() => expect(staleNodeStarted).toBe(true))
    design.nodes.autoCurrentFirst = false
    design.nodes.selection.setCurrentRow(null)
    await flushPromises()
    const originalNode = design.nodes.rows.find(row => design.nodes.getPkKey(row) === 'N2')!
    const serverNodes = design.http.records['WFM_FLOW_NODE']!
    const previousServerNode = serverNodes.find(row => row['rowid'] === 'N2')!
    if (change === 'removed') design.http.records['WFM_FLOW_NODE'] = serverNodes.filter(row => row['rowid'] !== 'N2')
    else previousServerNode['TITLE'] = 'Second from a new read'
    expect((await design.nodes.requestRefresh({defer: false})).refreshStatus).toBe('read')
    expect(design.nodes.rows.includes(originalNode)).toBe(false)
    expect(graph.props('current')).toEqual({kind: 'node', id: 'N2'})
    const beforeStaleNode = design.http.reads.length
    releaseStaleNode(); await flushPromises()
    const staleAuthReads = design.http.reads.slice(beforeStaleNode)
      .filter(read => read.table === 'FunctionNodeAuth' && !readsNodeAuth(read, 'N1'))
    expect(staleAuthReads).toEqual([])
    expect(body.text()).not.toContain('subject-only-N2')
    expect(design.http.saves).toHaveLength(0)

    delete design.http.beforeDefinitionRead
    if (change === 'removed') {
      design.http.records['WFM_FLOW_NODE']!.push(previousServerNode)
      expect((await design.nodes.requestRefresh({defer: false})).refreshStatus).toBe('read')
    }
    select('N2')
    await vi.waitFor(() => expect(body.text()).toContain('subject-only-N2'))
    select('N1')
    await vi.waitFor(() => expect(body.text()).toContain('subject-only-N1'))

    const canvasNode = (label: string) => graph.findAll('.vue-flow__node').find(node => node.text().includes(label))
    await vi.waitFor(() => expect(canvasNode('Start')).toBeDefined())
    await canvasNode('Start')!.trigger('click')
    await vi.waitFor(() => expect(design.nodes.currentRow?.['rowid']).toBe('N1'))
    auth.updateEditingValue('AUTH1', 'QID', 'unsubmitted-subject-N1')
    const beforeDirtySwitch = authReads()
    await canvasNode('Second')!.trigger('click')
    await vi.waitFor(() => expect(body.text()).toContain('必须先保存或明确放弃修改'))
    expect(design.nodes.currentRow?.['rowid']).toBe('N1')
    expect(graph.props('current')).toEqual({kind: 'node', id: 'N1'})
    expect(auth.queryContext['selectedNodeId']).toBe('N1')
    expect(auth.getEditingRow('AUTH1')?.['QID']).toBe('unsubmitted-subject-N1')
    expect(authReads()).toBe(beforeDirtySwitch)
    auth.discardPendingChanges()

    await button('新增节点')!.trigger('click')
    await vi.waitFor(() => {
      const selection = graph.props('current')
      expect(selection?.kind).toBe('node')
      expect(design.nodes.dirtyTracking.isPendingCreate(selection!.id)).toBe(true)
    })
    const draftId = String(graph.props('current')!.id)
    select(draftId)
    await flushPromises()
    expect(body.text()).not.toContain('subject-only-N1')
    expect(body.text()).not.toContain('subject-only-N2')
    expect(authReads()).toBe(beforeDirtySwitch)
    expect(design.http.saves).toHaveLength(0)
  } finally {releaseCandidates(); releaseOldSelection(); releaseStaleNode(); wrapper.unmount(); load.mockReset()}
})

it.each(['in-flight', 'accepted', 'filter changed', 'filter restored', 'sort changed'] as const)('rejects an invalidated peer while the approval directory is pending (%s)', async window => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  const view = design.ds.getView('Base_AppSystemList')
  if (!view) throw Error('流程设计空间缺少跨场景应用选项')
  const load = vi.mocked(loadLowcodeRuntimeScenario)
  load.mockImplementation(async args => {
    if (args.projectId !== 'APP') throw Error('unexpected project')
    if (args.scenarioId === catalogId) return catalog.ds
    if (args.scenarioId === FLOW_DESIGN_SCENARIO_ID) return design.ds
    throw Error('unexpected scenario')
  })
  let releaseCatalog = () => {}
  const firstCatalog = new Promise<void>(resolve => {releaseCatalog = resolve})
  catalog.http.beforeDefinitionRead = table => table === 'WFM_FLOW_MODLE' ? firstCatalog : Promise.resolve()
  let releaseOptions = () => {}
  const firstOptions = new Promise<void>(resolve => {releaseOptions = resolve})
  let optionCalls = 0
  design.http.beforeDefinitionRead = table => table === 'Base_AppSystemList' && ++optionCalls === 1 && window === 'in-flight'
    ? firstOptions : Promise.resolve()
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: FlowModelList,
    meta: {nodeId: catalogId, blueprintScenarioId: catalogId, systemPageIdentityState: 'resolved'}}]})
  await router.push(path); await router.isReady()
  const page = new SystemPageIdentityPool().get(router.currentRoute.value, {scope: 'application', projectId: 'APP',
    nodeId: catalogId, pageId: catalogId, path, title: '流程模型', explicitQuery: {}, component: FlowModelList})
  const wrapper = mount(withTestPageService(page.view, router), {attachTo: document.body,
    global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  try {
    await vi.waitFor(() => expect(catalog.http.reads.some(read => read.table === 'WFM_FLOW_MODLE')).toBe(true))
    await vi.waitFor(() => expect(design.http.reads.filter(read => read.table === 'Base_AppSystemList')).toHaveLength(1))
    const reread = window === 'in-flight' || window === 'accepted'
    if (window !== 'in-flight') {
      await vi.waitFor(() => expect(view.rows[0]?.['AppDesc']).toBe('Original'))
      await flushPromises()
    }
    const expectedAppName = reread ? '同应用键的新查询' : 'Original'
    if (reread) {
      const row = design.http.records['Base_AppSystemList']?.[0]
      if (!row) throw Error('跨场景选项夹具缺少原键')
      row['AppDesc'] = expectedAppName
      await view.refresh()
      expect(view.rows[0]).toMatchObject({rowid: 'APP', AppDesc: expectedAppName})
    } else if (window === 'sort changed') {
      view.sortExpression = [{field: 'rowid', direction: 'desc'}]
    } else {
      const originalFilter = view.filterExpression
      view.filterExpression = {field: 'rowid', operator: 'eq', value: 'ANOTHER-APP'}
      if (window === 'filter restored') view.filterExpression = originalFilter
    }

    releaseOptions()
    await flushPromises()
    expect(wrapper.findAll('button').some(item => item.text().trim() === '设计')).toBe(false)
    releaseCatalog()
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('正在读取流程模型'))
    expect(design.http.reads.filter(read => read.table === 'Base_AppSystemList')).toHaveLength(reread ? 2 : 1)
    expect(catalog.http.saves).toHaveLength(0)
    expect(design.http.saves).toHaveLength(0)
    expect(wrapper.findAll('button').some(item => item.text().trim() === '设计')).toBe(false)
    expect(wrapper.get('.renderer-section-error').text()).toContain('Base_AppSystemList@default')
    expect(catalog.ds.destroyed).toBe(true)
    expect(design.ds.destroyed).toBe(true)

    const reopenedCatalog = catalogFixture(), reopenedDesign = buildFlowDesignScenario()
    const reopenedApp = reopenedDesign.http.records['Base_AppSystemList']?.[0]
    if (!reopenedApp) throw Error('重开夹具缺少原应用键')
    reopenedApp['AppDesc'] = expectedAppName
    load.mockImplementation(async args => {
      if (args.projectId !== 'APP') throw Error('unexpected project')
      if (args.scenarioId === catalogId) return reopenedCatalog.ds
      if (args.scenarioId === FLOW_DESIGN_SCENARIO_ID) return reopenedDesign.ds
      throw Error('unexpected scene')
    })
    const retry = wrapper.findAll('button').find(item => item.text().trim() === '重试')
    if (!retry) throw Error('流程目录缺少明确重试入口')
    await retry.trigger('click')
    await vi.waitFor(() => expect(wrapper.findAll('button').some(item => item.text().trim() === '设计')).toBe(true))
    expect(reopenedDesign.ds.getView('Base_AppSystemList')?.rows[0]).toMatchObject({rowid: 'APP', AppDesc: expectedAppName})
    expect(reopenedDesign.http.reads.filter(read => read.table === 'Base_AppSystemList')).toHaveLength(1)
    expect(reopenedCatalog.http.saves).toHaveLength(0)
    expect(reopenedDesign.http.saves).toHaveLength(0)
  } finally {
    releaseCatalog()
    releaseOptions()
    wrapper.unmount()
    load.mockReset()
  }
})
