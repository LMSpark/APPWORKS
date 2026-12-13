import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import ElementPlus from 'element-plus'
import {createRouter,createMemoryHistory,type Router} from 'vue-router'
import {SystemPageIdentityPool} from '../../../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import {defineComponent, h, reactive, ref, isRef, type Ref} from 'vue'
import {buildFlowDesignScenario, fixture, storage} from './flow-design-data.fixture'
import {lowcodeApi} from '@/platform-adapters/lowcode-http'
import {PAGE_RUNTIME, Spark, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'
import {PageRuntime, PageTool, ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {getSystemScenarioResource} from '@/registries/system-scenario-registry'
import {readRepositoryScenarioText} from '@/platform-adapters/resources/repository/scenarios/resource'
import {FLOW_DESIGN_SCENARIO_ID, prepareFlowDesignViews, saveFlowDesignInfo} from '@/platform-adapters/resources/system/workflow/manage'
import {withTestPageService} from '../../../../../support/helpers/page-service-host'
import rule from '@/views/features/workflow/flow-model/design/ui/tool/rule.json?raw'
import script from '@/views/features/workflow/flow-model/design/ui/tool/script.js?raw'
import style from '@/views/features/workflow/flow-model/design/ui/tool/style.css?raw'

vi.mock('@/platform-adapters/resources/system/workflow/manage', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/resources/system/workflow/manage')>(),
  saveFlowDesignInfo: vi.fn(async () => ({complete:true})),
}))

vi.mock('@/views/features/workflow/flow-model/design/ui/node-panel/flow-design-node-panel.vue', () => ({
  default: defineComponent({
    name: 'FlowDesignNodePanel',
    props: {viewKey: String, highlightId: [String, Number, null]},
    emits: ['selectGraphId'],
    template: '<button data-testid="pick-node" type="button" @click="$emit(\'selectGraphId\', \'N-42\')">流程节点</button>',
  }),
}))
vi.mock('@/views/features/workflow/flow-model/design/ui/node-panel/flow-design-node-auth-panel.vue', () => ({
  default: defineComponent({
    name: 'FlowDesignNodeAuthPanel',
    props: {viewKey: String, selectedNodeId: String},
    template: '<div data-testid="node-auth-panel" />',
  }),
}))
vi.mock('@/views/features/workflow/flow-model/design/ui/form-panel/flow-design-form-panel.vue', () => ({
  default: defineComponent({
    name: 'FlowDesignFormPanel',
    props: {viewKey: String},
    template: '<div data-testid="form-panel" />',
  }),
}))
vi.mock('@/views/features/workflow/flow-model/design/ui/edge-panel/flow-design-edge-panel.vue', () => ({
  default: defineComponent({
    name: 'FlowDesignEdgePanel',
    props: {viewKey: String, highlightId: [String, Number, null]},
    emits: ['selectGraphId'],
    template: '<button data-testid="pick-edge" type="button" @click="$emit(\'selectGraphId\', \'E-7\')">流程连线</button>',
  }),
}))
const {default: FlowDesignPage} = await import('@/views/features/workflow/flow-model/design/ui/flow-design-page.vue')

const refreshDirectory = vi.fn(async () => {})
let currentRuntime:PageRuntime
let queryGate:Promise<void>|undefined
const Host = defineComponent({
  props: {flowModelId: {type: String, required: true}},
  setup(props) {
    const {sparkProvide} = useSparkComponent({type: 'flow-design-mount-host'})
    sparkProvide(PAGE_RUNTIME, currentRuntime)
    return () => h(FlowDesignPage, {flowModelId: props.flowModelId, afterSave:refreshDirectory})
  },
})

const HostWithPageService=withTestPageService(Host)
let currentPage:ReturnType<SystemPageIdentityPool['get']>
let ownerRouter: Router
function systemOwner(component:ReturnType<typeof defineComponent>){
 ownerRouter=createRouter({history:createMemoryHistory(),routes:[]})
 currentPage=new SystemPageIdentityPool().get(ownerRouter.currentRoute.value,{scope:'application',nodeId:'design',pageId:'design',path:'/test',title:'流程设计',component,explicitQuery:{}})
 return currentPage.view
}
const wrappers: VueWrapper[] = []
const mountedRuntimes: PageRuntime[] = []
const originalStubs = {...config.global.stubs}

beforeEach(() => {
  refreshDirectory.mockReset()
  queryGate = undefined
  vi.mocked(saveFlowDesignInfo).mockReset().mockResolvedValue({complete:true})
  vi.mocked(lowcodeApi.design.readTextFile).mockClear()
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-table', 'el-table-column', 'el-button', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(item => item.unmount())
  mountedRuntimes.splice(0).forEach(item => item.dispose())
  config.global.stubs = originalStubs
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function mountDesign(flowModelId: string | Ref<string> = 'FM-1', state = buildFlowDesignScenario(true)): Promise<VueWrapper> {
  const tool = new PageTool({pageId: 'design'})
  tool.hydrateFileText('rule.json', rule)
  tool.hydrateFileText('script.js', script)
  tool.hydrateFileText('style.css', style)
  tool.markLoaded()
  currentRuntime = new PageRuntime({tool, scenarioIds: [FLOW_DESIGN_SCENARIO_ID], loadScenario: async () => state.ds})
  mountedRuntimes.push(currentRuntime)
  await currentRuntime.load()
  state.http.beforeDefinitionRead=async()=>{await queryGate}
  const wrapper = mount(systemOwner(defineComponent({
    setup: () => () => h(HostWithPageService, {flowModelId: isRef(flowModelId) ? flowModelId.value : flowModelId}),
  })), {
    attachTo: document.body,
    global: {plugins: [ownerRouter, ElementPlus, Spark.createPlugin()]},
  })
  wrappers.push(wrapper)
  await flushPromises()
  await flushPromises()
  return wrapper
}

describe('flow design page mount', () => {
  it('consumes the registered design model and views and rejects the directory file under its identity', async () => {
    vi.stubEnv('DEV', false)
    const design = getSystemScenarioResource('flowDesign')
    const directory = getSystemScenarioResource('flowModelList')
    const directoryConfig = new ScenarioViewConfig(directory.scenarioId,
      await readRepositoryScenarioText(directory, () => undefined))
    expect(directoryConfig.toJSON()['tables']).toMatchObject({WFM_FLOW_MODLE:{
      modelBinding:{modelId:'87F0EF6AD1B64D67FFE597E7E3285994p000'}, views:{default:expect.any(Object)},
    }})
    const config = new ScenarioViewConfig(design.scenarioId, await readRepositoryScenarioText(design, () => undefined))
    const state = await fixture(false, false, config)
    expect(state.ds.getTable('WFM_FLOW_MODLE')?.modelBinding?.modelId).toBe('6E462C4A39EE0D96F4D1A28FFE887C89p000')
    expect(state.ds.getView('WFM_FLOW_MODLE', 'fileTarget')).toBeDefined()
    const views = await prepareFlowDesignViews(state.runtime, 'FM-1')
    expect(state.runtime.resolveView(views.nodeViewKey)).toBe(state.nodes)
    expect(state.runtime.resolveView(views.workFormViewKey)).toBe(state.forms)
    expect(state.runtime.resolveView(views.edgeViewKey)).toBe(state.ds.getView('WFM_NODE_REALATION'))
    expect(state.http.reads.find(read => read.table === 'WFM_NODE_REALATION')?.data).toMatchObject({
      Table: [{Fields: expect.arrayContaining([expect.objectContaining({Name: 'submitType'})])}],
    })

    const swapped = await readRepositoryScenarioText({...design, path:directory.path}, () => undefined)
    const sameIdentity = new ScenarioViewConfig(design.scenarioId, swapped)
    await expect(fixture(false, false, sameIdentity)).rejects.toThrow('场景表 WFM_FLOW_MODLE 未解析到唯一正式模型')
  })

  it('selects only rows issued by the active node and edge views', async () => {
    const state = await fixture(false, false)
    state.http.records['WFM_NODE_REALATION'] = [
      {rowid: 'E1', FLOWID: 'FM-1', UpNodeID: 'N1', NextNodeID: 'N1', TITLE: 'Edge'},
    ]
    const prepared = await prepareFlowDesignViews(state.runtime, 'FM-1')
    const nodes = state.runtime.resolveView(prepared.nodeViewKey)
    const edges = state.runtime.resolveView(prepared.edgeViewKey)
    const node = nodes?.rows[0]
    const edge = edges?.rows[0]
    if (!nodes || !edges || !node || !edge) throw new Error('The original formal fixtures must return a node and edge')
    const {default: NodePanel} = await vi.importActual<typeof import('@/views/features/workflow/flow-model/design/ui/node-panel/flow-design-node-panel.vue')>(
      '@/views/features/workflow/flow-model/design/ui/node-panel/flow-design-node-panel.vue')
    const {default: EdgePanel} = await vi.importActual<typeof import('@/views/features/workflow/flow-model/design/ui/edge-panel/flow-design-edge-panel.vue')>(
      '@/views/features/workflow/flow-model/design/ui/edge-panel/flow-design-edge-panel.vue')
    const nodeSelect = vi.fn(), edgeSelect = vi.fn()
    const ActualPanels = defineComponent({
      setup() {
        const {sparkProvide} = useSparkComponent({type: 'flow-design-formal-panel-fixture'})
        sparkProvide(PAGE_RUNTIME, state.runtime)
        return () => h('div', [
          h(NodePanel, {viewKey: prepared.nodeViewKey, onSelectGraphId: nodeSelect}),
          h(EdgePanel, {viewKey: prepared.edgeViewKey, onSelectGraphId: edgeSelect}),
        ])
      },
    })
    const wrapper = mount(withTestPageService(ActualPanels), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper)
    const [nodeTable, edgeTable] = wrapper.findAllComponents({name: 'RendererTable'})
    if (!nodeTable || !edgeTable) throw new Error('Both standard tables must be mounted')
    nodeTable.vm.$emit('row-click', reactive(node))
    edgeTable.vm.$emit('current-change', edge)
    await flushPromises()
    expect(nodeSelect).toHaveBeenCalledExactlyOnceWith('N1')
    expect(edgeSelect).toHaveBeenCalledExactlyOnceWith('E1')
    nodeSelect.mockClear(); edgeSelect.mockClear()
    nodeTable.vm.$emit('row-click', {...node})
    edgeTable.vm.$emit('current-change', {...edge})
    await flushPromises()

    expect(nodeSelect).not.toHaveBeenCalled()
    expect(edgeSelect).not.toHaveBeenCalled()
    await nodes.refresh()
    await edges.refresh()
    await flushPromises()
    nodeSelect.mockClear(); edgeSelect.mockClear()
    nodeTable.vm.$emit('row-click', node)
    edgeTable.vm.$emit('current-change', edge)
    await flushPromises()
    expect(nodeSelect).not.toHaveBeenCalled()
    expect(edgeSelect).not.toHaveBeenCalled()
    nodeTable.vm.$emit('row-click', nodes.rows[0])
    edgeTable.vm.$emit('current-change', edges.rows[0])
    await flushPromises()
    expect(nodeSelect).toHaveBeenCalledExactlyOnceWith('N1')
    expect(edgeSelect).toHaveBeenCalledExactlyOnceWith('E1')
  })

  it.each(['unmount', 'switch'])('stops the original file read after %s while model queries are pending', async outcome => {
    let release: (() => void) | undefined
    queryGate = new Promise(resolve => {release = resolve})
    const target = ref('FM-1'), wrapper = await mountDesign(target)
    if (outcome === 'unmount') wrapper.unmount()
    else {target.value = 'FM-2'; await flushPromises()}
    release?.(); await flushPromises(); await flushPromises()
    const files = vi.mocked(lowcodeApi.design.readTextFile).mock.calls.map(([input]) => input.fileName)
    expect(files).not.toContain('FM-1EJ2.json')
    if (outcome === 'switch') expect(files).toEqual(['FM-2EJ2.json'])
  })

  it('unlocks the graph after successful save and reload', async () => {
    const wrapper = await mountDesign()
    const save = wrapper.findAll('button').find(button => button.text().includes('保存设计'))
    expect(save).toBeDefined()
    await save!.trigger('click'); await flushPromises(); await flushPromises()
    expect(saveFlowDesignInfo).toHaveBeenCalledTimes(1)
    expect(wrapper.findComponent({name: 'RendererGraph'}).props('disabled')).toBe(false)
    expect(wrapper.getComponent({name: 'RendererGraph'}).props('edgeMarkers')).toMatchObject({field: 'submitType'})
    const again = wrapper.findAll('button').find(button => button.text().includes('保存设计'))!
    expect(again.attributes('disabled')).toBeUndefined()
  })

  it('renders target title, read-only graph, and node/edge sections', async () => {
    const wrapper = await mountDesign()
    expect(wrapper.text()).toContain('设计目标：Flow 1')
    expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(true)
    expect(wrapper.text()).toContain('流程节点')
    expect(wrapper.text()).toContain('流程连线')
  })

  it('updates node highlight when table emits selectGraphId', async () => {
    const wrapper = await mountDesign()
    await wrapper.find('[data-testid="pick-node"]').trigger('click')
    await flushPromises()
    const nodePanel = wrapper.findComponent({name: 'FlowDesignNodePanel'})
    expect(nodePanel.props('highlightId')).toBe('N-42')
    const edgePanel = wrapper.findComponent({name: 'FlowDesignEdgePanel'})
    expect(edgePanel.props('highlightId')).toBeNull()
  })

  it('stages graph creation and cancels it without writes while guarding page close',async()=>{
    const wrapper=await mountDesign(),nodes=currentRuntime.getDataSet(FLOW_DESIGN_SCENARIO_ID)!.getView('WFM_FLOW_NODE')!
    const add=wrapper.findAll('button').find(button=>button.text().includes('新增节点'))!
    await add.trigger('click');await flushPromises()
    expect(nodes.rows).toHaveLength(2);expect(currentPage.isDirty).toBe(true)
    const graph = wrapper.getComponent({name: 'RendererGraph'})
    const displayKeys = nodes.rows.map(row => nodes.getPkKey(row))
    expect(graph.props('draggableKeys')).toEqual(displayKeys)
    expect(graph.props('connectableKeys')).toEqual(displayKeys)
    const cancel=wrapper.findAll('button').find(button=>button.text().includes('取消修改'))!
    await cancel.trigger('click');await flushPromises()
    expect(nodes.rows.map(row=>row['rowid'])).toEqual(['N1']);expect(currentPage.isDirty).toBe(false)
    expect(graph.props('draggableKeys')).toEqual(['N1'])
    expect(graph.props('connectableKeys')).toEqual(['N1'])
  })

  it.each(['database','file'])('keeps a lost %s receipt with the original flow across target changes', async phase=>{
    const actual = await vi.importActual<typeof import('@/platform-adapters/resources/system/workflow/manage')>('@/platform-adapters/resources/system/workflow/manage')
    vi.mocked(saveFlowDesignInfo).mockImplementation(actual.saveFlowDesignInfo)
    const state = buildFlowDesignScenario(true)
    const target = ref('FM-1'), wrapper = await mountDesign(target,state)
    const nodes = state.ds.getView('WFM_FLOW_NODE')!
    const button = (label:string) => wrapper.findAll('button').find(item=>item.text().trim()===label)
    nodes.updateEditingValue('N1','TITLE','Original edit')
    state.http.failAfterWrite = phase === 'database'
    storage.loseReceipt = phase === 'file'
    await button('保存设计')!.trigger('click')
    await vi.waitFor(()=>expect(button('核验原提交')).toBeDefined())
    const batchId = state.ds.saveJournal.batchId
    expect(batchId).toBeTruthy()
    const reads = state.http.reads.length
    target.value = 'FM-2'
    await flushPromises()
    expect(wrapper.text()).toContain('请返回流程 FM-1')
    expect(button('核验原提交')?.attributes('disabled')).toBeDefined()
    expect(button('取消修改')?.attributes('disabled')).toBeDefined()
    expect(currentPage.isDirty).toBe(true)
    target.value = 'FM-1'
    await flushPromises()
    expect(state.ds.saveJournal.batchId).toBe(batchId)
    expect(state.http.reads).toHaveLength(reads)
    expect(nodes.queryContext['FLOWID']).toBe('FM-1')
    expect(wrapper.text()).not.toContain('仍有未保存修改')
    await button('核验原提交')!.trigger('click')
    if (phase === 'database') {
      await vi.waitFor(()=>expect(wrapper.text()).toContain('仍缺少原请求终态'))
      expect(state.ds.saveJournal).toMatchObject({batchId,currentRecoverableAction:'verify-original-receipt'})
      expect(state.http.reads.slice(reads)).toMatchObject([{table:'WFM_FLOW_NODE',data:{Table:[{
        Filter:{Field:'rowid',Operator:'in',ValueFun:{Type:'GetConstValue',Value:['N1']}},
      }]}}])
      expect(currentPage.isDirty).toBe(true)
      expect(storage.writes).toBe(0)
      expect(refreshDirectory).not.toHaveBeenCalled()
    } else {
      await vi.waitFor(()=>expect(currentPage.isDirty).toBe(false))
      expect(storage.writes).toBe(1)
      expect(refreshDirectory).toHaveBeenCalledOnce()
      expect(nodes.rows.find(row=>row['rowid']==='N1')?.['TITLE']).toBe('Original edit')
    }
    expect(state.http.saves).toHaveLength(1)
  })

  it('resumes the original workspace read when the target changes before the confirmed result arrives',async()=>{
    const actual = await vi.importActual<typeof import('@/platform-adapters/resources/system/workflow/manage')>('@/platform-adapters/resources/system/workflow/manage')
    const target = ref('FM-1'), wrapper = await mountDesign(target)
    const nodes = currentRuntime.getDataSet(FLOW_DESIGN_SCENARIO_ID)!.getView('WFM_FLOW_NODE')!
    const button = (label:string) => wrapper.findAll('button').find(item=>item.text().trim()===label)
    vi.mocked(saveFlowDesignInfo).mockImplementationOnce(async command=>{
      const receipt = await actual.saveFlowDesignInfo(command)
      target.value = 'FM-2'
      return receipt
    })
    await button('新增节点')!.trigger('click')
    await flushPromises()
    await button('保存设计')!.trigger('click')
    await vi.waitFor(()=>expect(button('重试设计回读')).toBeDefined())
    expect(button('重试设计回读')?.attributes('disabled')).toBeDefined()
    expect(currentPage.isDirty).toBe(true)
    expect(nodes.queryContext['FLOWID']).toBe('FM-1')
    expect(refreshDirectory).not.toHaveBeenCalled()
    target.value = 'FM-1'
    await flushPromises()
    await button('重试设计回读')!.trigger('click')
    await vi.waitFor(()=>expect(currentPage.isDirty).toBe(false))
    expect(nodes.queryContext['FLOWID']).toBe('FM-1')
    expect(refreshDirectory).toHaveBeenCalledOnce()
    expect(saveFlowDesignInfo).toHaveBeenCalledOnce()
    expect(storage.writes).toBe(1)
  })

  it.each(['pending','reading','completed'])('keeps the confirmed design with its original target while directory refresh is %s',async phase=>{
    const actual = await vi.importActual<typeof import('@/platform-adapters/resources/system/workflow/manage')>('@/platform-adapters/resources/system/workflow/manage')
    vi.mocked(saveFlowDesignInfo).mockImplementation(actual.saveFlowDesignInfo)
    const target = ref('FM-1'), wrapper = await mountDesign(target)
    const nodes = currentRuntime.getDataSet(FLOW_DESIGN_SCENARIO_ID)!.getView('WFM_FLOW_NODE')!
    const button = (label:string) => wrapper.findAll('button').find(item=>item.text().trim()===label)
    let release!:()=>void
    const gate = new Promise<void>(resolve=>{release=resolve})
    refreshDirectory.mockImplementationOnce(async()=>{
      if (phase!=='pending') await gate
      if (phase==='completed') return
      throw Error('目录未读到')
    })
    try {
      await button('新增节点')!.trigger('click')
      await flushPromises()
      await button('保存设计')!.trigger('click')
      await vi.waitFor(()=>expect(refreshDirectory).toHaveBeenCalledOnce())
      if (phase==='pending') await vi.waitFor(()=>expect(button('重试目录刷新')).toBeDefined())
      target.value='FM-2'
      await flushPromises()
      expect(nodes.queryContext['FLOWID']).toBe('FM-1')
      expect(wrapper.text()).toContain('请返回流程 FM-1')
      release()
      await flushPromises()
      if (phase==='completed') {
        await vi.waitFor(()=>expect(nodes.queryContext['FLOWID']).toBe('FM-2'))
        expect(refreshDirectory).toHaveBeenCalledOnce()
        expect(storage.writes).toBe(1)
        return
      }
      expect(nodes.queryContext['FLOWID']).toBe('FM-1')
      expect(currentPage.isDirty).toBe(true)
      expect(button('重试目录刷新')?.attributes('disabled')).toBeDefined()
      expect(refreshDirectory).toHaveBeenCalledOnce()
      target.value='FM-1'
      await flushPromises()
      await button('重试目录刷新')!.trigger('click')
      await vi.waitFor(()=>expect(currentPage.isDirty).toBe(false))
      expect(refreshDirectory).toHaveBeenCalledTimes(2)
      expect(saveFlowDesignInfo).toHaveBeenCalledOnce()
      expect(storage.writes).toBe(1)
      target.value='FM-2'
      await flushPromises()
      await vi.waitFor(()=>expect(nodes.queryContext['FLOWID']).toBe('FM-2'))
    } finally {release();await flushPromises()}
  })

  it('retains the original dirty workspace when its parent supplies another target',async()=>{
    const target=ref('FM-1'),wrapper=await mountDesign(target),ds=currentRuntime.getDataSet(FLOW_DESIGN_SCENARIO_ID)!,nodes=ds.getView('WFM_FLOW_NODE')!
    await wrapper.findAll('button').find(button=>button.text().includes('新增节点'))!.trigger('click');await flushPromises()
    target.value='FM-2';await flushPromises()
    expect(nodes.queryContext['FLOWID']).toBe('FM-1');expect(nodes.dirtyTracking.hasPendingChanges()).toBe(true);expect(currentPage.isDirty).toBe(true)
    const cancel=wrapper.findAll('button').find(button=>button.text().includes('取消修改'))!
    expect(cancel.attributes('disabled')).toBeUndefined()
    await cancel.trigger('click');await flushPromises();await flushPromises()
    expect(nodes.queryContext['FLOWID']).toBe('FM-2');expect(currentPage.isDirty).toBe(false)
  })

  it('surfaces error when parent runtime is missing', async () => {
    const wrapper = mount(systemOwner(defineComponent({
      setup: () => () => h(withTestPageService(FlowDesignPage), {flowModelId: 'FM-2'}),
    })), {
      attachTo: document.body,
      global: {plugins: [ownerRouter, ElementPlus, Spark.createPlugin()]},
    })
    wrappers.push(wrapper)
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('缺少父页运行实例')
  })
})
