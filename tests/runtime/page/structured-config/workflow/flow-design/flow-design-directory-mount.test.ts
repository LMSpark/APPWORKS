import {readFileSync} from 'node:fs'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {config, DOMWrapper, flushPromises, mount} from '@vue/test-utils'
import {createMemoryHistory, createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {RendererDialog, RendererGraph, Spark, SparkPageRenderer, registerAllRenderers} from '@spark-appworks/spark-component'
import {SystemPageIdentityPool} from '../../../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/lowcode-data-space-runtime'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/lowcode-data-space-assembler'
import {FLOW_DESIGN_SCENARIO_ID} from '@/platform-adapters/resources/system/workflow/manage'
import FlowModelList from '@/views/features/workflow/flow-model/ui/flow-model-list-page.vue'
import {withTestPageService} from '../../../../../support/helpers/page-service-host'
import {buildFormalModels} from '../../catalog/structured-config-catalog.fixture'
import {ApiBackend} from '../../../api-provider/api-provider.fixture'
import {buildFlowDesignScenario, storage} from './flow-design-data.fixture'

vi.mock('@/platform-adapters/data-space/lowcode-data-space-runtime', () => ({loadLowcodeRuntimeScenario: vi.fn()}))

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
  const models = buildFormalModels(modelFields).map(model => ({
    ...model, id: catalogId + (model.name === 'WFM_FLOW_MODLE' ? 'p000' : 'p001'),
  }))
  const text = readFileSync('config/pages/workflow/flow-model-list/pagedata.json', 'utf8').replace('__SCENARIO__', catalogId)
  const runtime = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const ds = new LowcodeDataSpaceAssembler(runtime, http).assemble({config: new ScenarioViewConfig(catalogId, text),
    space: {dataSpaceId: catalogId, name: 'Catalog'}, models, relations: []}).dataSet
  return {ds, http}
}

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
    await vi.waitFor(() => expect(body.text()).toContain('人员名单暂不可用'))
    await button('编辑')!.trigger('click')
    await vi.waitFor(() => expect(editing()).toBe(true))
    view.updateEditingValue('FM-1','TITLE','流程已保存')
    await button('保存')!.trigger('click')
    await vi.waitFor(() => expect(editing()).toBe(false))
    expect(catalog.http.saves).toMatchObject([{table:'WFM_FLOW_MODLE',changed:[{rowid:'FM-1',TITLE:'流程已保存'}]}])
    expect(view.rows[0]?.['TITLE']).toBe('流程已保存')
    expect(body.text()).toContain('创建人姓名读取失败')
    delete catalog.http.beforeDefinitionRead
    await button('刷新')!.trigger('click')
    await vi.waitFor(() => expect(body.text()).toContain('流程创建人甲'))
    expect(body.text()).not.toContain('创建人姓名读取失败')
    expect(catalog.http.saves).toHaveLength(1)
  } finally {wrapper.unmount();load.mockReset()}
})

it.each(['edit', 'delete'] as const)('keeps the mounted original %s open for read-only receipt verification', async operation => {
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
    await vi.waitFor(() => expect(button('编辑')).toBeDefined())
    catalog.http.failAfterWrite = true
    if (operation === 'edit') {
      await button('编辑')!.trigger('click')
      view.updateEditingValue('FM-1', 'TITLE', 'New persisted title')
      await button('保存')!.trigger('click')
    } else {
      await button('删除')!.trigger('click')
      const confirm = () => body.findAll('.el-message-box button').find(item => item.text().trim() === '确定')
      await vi.waitFor(() => expect(confirm()).toBeDefined())
      await confirm()!.trigger('click')
    }
    await vi.waitFor(() => expect(view.hasUnconfirmedSave).toBe(true))
    const before = catalog.http.reads.length
    await vi.waitFor(() => expect(button('核验原保存结果')).toBeDefined())
    await button('核验原保存结果')!.trigger('click')
    await vi.waitFor(() => expect(body.text()).toContain('仍缺少原请求终态'))
    expect(page.isDirty).toBe(true)
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(catalog.http.saves).toHaveLength(1)
    const reads = catalog.http.reads.slice(before)
    expect(reads).toHaveLength(1)
    expect(reads[0]).toMatchObject({table: 'WFM_FLOW_MODLE', data: {Table: [
      {Filter: {Field: 'rowid', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['FM-1']}}},
    ]}})
    expect(button('刷新')!.attributes('disabled')).toBeDefined()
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
  const directoryReadback = new Promise<void>(resolve => { releaseDirectory = resolve })
  try {
    await vi.waitFor(() => expect(button('设计')).toBeDefined())
    await button('设计')!.trigger('click')
    await vi.waitFor(() => expect(button('保存设计')).toBeDefined())
    const runtime = wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!
    expect(runtime.tool.toDefinition().rule[0]?.id).toBe('approval-flow-design')
    expect(runtime.getDataSet(catalogId)).toBe(catalog.ds)
    expect(runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)).toBe(design.ds)
    const graph = wrapper.getComponent(RendererGraph)
    expect(runtime.resolveView(graph.props('dataViewKey')!)).toBe(design.nodes)
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '流程设计')!
    const directoryReads = catalog.http.reads.length

    await button('新增节点')!.trigger('click')
    await vi.waitFor(() => expect(dialog.props('closeDisabled')).toBe(true))
    await vi.waitFor(() => expect(button('保存设计')!.attributes('disabled')).toBeUndefined())
    expect(page.isDirty).toBe(true)
    dialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true)
    expect(catalog.http.reads).toHaveLength(directoryReads)

    catalog.http.beforeDefinitionRead = () => directoryReadback
    await button('保存设计')!.trigger('click')
    await vi.waitFor(() => expect(catalog.http.reads).toHaveLength(directoryReads + 1))
    await flushPromises()
    expect(storage.writes).toBe(1)
    expect(button('新增节点')!.attributes('disabled')).toBeDefined()
    expect(button('保存设计')!.attributes('disabled')).toBeDefined()
    await button('新增节点')!.trigger('click')
    await button('保存设计')!.trigger('click')
    await flushPromises()
    expect(storage.writes).toBe(1)

    releaseDirectory()
    await vi.waitFor(() => expect(dialog.props('closeDisabled')).toBe(false))
    await button('新增节点')!.trigger('click')
    await vi.waitFor(() => expect(dialog.props('closeDisabled')).toBe(true))
    await vi.waitFor(() => expect(button('保存设计')!.attributes('disabled')).toBeUndefined())
    await button('保存设计')!.trigger('click')
    await vi.waitFor(() => expect(catalog.http.reads).toHaveLength(directoryReads + 2))
    await vi.waitFor(() => expect(dialog.props('closeDisabled')).toBe(false))
    expect(storage.writes).toBe(2)
    dialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(false)
    expect(runtime.destroyed).toBe(false)
    expect(catalog.ds.destroyed).toBe(false)
    expect(design.ds.destroyed).toBe(false)
    expect(button('设计')).toBeDefined()
    expect(load.mock.calls.map(([args]) => args.scenarioId)).toEqual([catalogId, FLOW_DESIGN_SCENARIO_ID])
  } finally {releaseDirectory(); wrapper.unmount(); load.mockReset()}
})


it('keeps the saved workroom open and skips directory refresh when the design reread fails', async () => {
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
    await vi.waitFor(() => expect(button('保存设计')?.attributes('disabled')).toBeUndefined())
    const directoryReads = catalog.http.reads.length
    design.http.beforeDefinitionRead = async table => {
      if (table === 'WFM_FLOW_NODE' && storage.writes > 0) throw Error('设计节点回读失败')
    }
    await button('保存设计')!.trigger('click')
    await vi.waitFor(() => expect(body.text()).toContain('设计节点回读失败'))
    expect(storage.writes).toBe(1)
    expect(design.http.saves).toContainEqual(expect.objectContaining({table: 'WFM_FLOW_NODE'}))
    expect(catalog.http.reads).toHaveLength(directoryReads)
    expect(body.text()).toContain('流程设计已确认，工作区回读失败')
    expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(true)
    await vi.waitFor(() => expect(button('重试设计回读')).toBeDefined())
    delete design.http.beforeDefinitionRead
    await button('重试设计回读')!.trigger('click')
    await vi.waitFor(() => expect(catalog.http.reads).toHaveLength(directoryReads + 1))
    expect(body.text()).not.toContain('流程设计已确认，工作区回读失败')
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

it.each(['replaced before save', 'removed during panel save', 'removed during design save', 'receipt lost after save'] as const)(
  'settles node authorization against the selected formal node (%s)', async situation => {
  const catalog = catalogFixture(), design = buildFlowDesignScenario()
  design.http.records['FunctionNodeAuth'] = [
    {rowid: 'AUTH1', pageID: 'FM-1', FunCodeID: 'N1', contenttype: 1, QID: 'initial-subject'},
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
  let releaseSave: () => void = () => undefined
  const requestPreparation = new Promise<void>(resolve => { releaseSave = resolve })
  let preparing = false
  try {
    await vi.waitFor(() => expect(button('设计')).toBeDefined())
    await button('设计')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.findComponent(RendererGraph).exists()).toBe(true))
    const graph = wrapper.getComponent(RendererGraph)
    const select = () => graph.vm.$emit('select', {kind: 'node', id: 'N1'})
    select()
    await vi.waitFor(() => expect(body.text()).toContain('initial-subject'))
    const auth = design.ds.getView('FunctionNodeAuth', 'nodeAuth')!
    const nodes = design.http.records['WFM_FLOW_NODE']!
    const replace = async (remove: boolean) => {
      design.nodes.autoCurrentFirst = false
      design.nodes.selection.setCurrentRow(null)
      await flushPromises()
      design.http.records['WFM_FLOW_NODE'] = remove ? [] : nodes.map(row => ({...row, TITLE: 'Reloaded node'}))
      expect((await design.nodes.requestRefresh({defer: false})).refreshStatus).toBe('read')
      await flushPromises()
    }
    auth.updateEditingValue('AUTH1', 'QID', 'updated-subject')
    await flushPromises()

    if (situation === 'receipt lost after save') {
      design.http.failAfterWrite = true
      await button('保存设计')!.trigger('click')
      await vi.waitFor(() => expect(button('核验原提交')).toBeDefined())
      expect(auth.hasUnconfirmedSave).toBe(true)
      await replace(true)
      const reads = design.http.reads.length
      await button('核验原提交')!.trigger('click')
      await vi.waitFor(() => expect(body.text()).toContain('仍缺少原请求终态'))
      expect(auth.hasUnconfirmedSave).toBe(true)
      expect(design.http.reads.slice(reads)).toMatchObject([{table: 'FunctionNodeAuth', data: {Table: [{
        Filter: {Field: 'rowid', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['AUTH1']}},
      }]}}])
      expect(design.http.saves).toMatchObject([{table: 'FunctionNodeAuth', changed: [{rowid: 'AUTH1', QID: 'updated-subject'}]}])
      return
    }
    if (situation === 'replaced before save') {
      await replace(false)
      expect(body.text()).not.toContain('updated-subject')
      await button('保存设计')!.trigger('click')
    } else {
      design.http.interceptors.request.use({onRequest: async request => {
        if (request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
          preparing = true
          await requestPreparation
        }
        return request
      }})
      const saveButton = situation === 'removed during panel save' ? '保存' : '保存设计'
      await vi.waitFor(() => expect(button(saveButton)?.attributes('disabled')).toBeUndefined())
      expect(button(saveButton)).toBeDefined()
      await button(saveButton)!.trigger('click')
      await vi.waitFor(() => expect(preparing).toBe(true))
      await replace(true)
      releaseSave()
    }
    await flushPromises()
    expect(design.http.saves).toHaveLength(0)
    expect(auth.hasUnconfirmedSave).toBe(false)
    expect(auth.getEditingRow('AUTH1')?.['QID']).toBe('updated-subject')
    expect(storage.writes).toBe(0)
    await button('取消修改')!.trigger('click')
    await vi.waitFor(() => expect(auth.hasEditingChanges()).toBe(false))
    design.http.records['WFM_FLOW_NODE'] = nodes
    expect((await design.nodes.requestRefresh({defer: false})).refreshStatus).toBe('read')
    select()
    await vi.waitFor(() => expect(body.text()).toContain('initial-subject'))
    expect(design.http.saves).toHaveLength(0)
  } finally {releaseSave(); wrapper.unmount(); load.mockReset()}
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
