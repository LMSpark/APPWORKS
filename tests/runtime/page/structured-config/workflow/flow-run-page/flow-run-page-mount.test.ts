import type { DataViewKey } from '@spark-appworks/spark-data'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {DOMWrapper,config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import ElementPlus from 'element-plus'
import {defineComponent, h, markRaw, reactive} from 'vue'
import {PAGE_RUNTIME, SparkPageRenderer, RendererDialog, RendererForm, RendererTable, RendererTabs, Spark, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'
import type {PageRuntime, PageTool} from '@spark-appworks/spark-project-model'
import {DataSet, DataViewFilter, bindDataSetCommandSubmit, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView, ensureDataSetStaticInputTable, getSparkNodeChildren, parseDataViewKey, type DataView} from '@spark-appworks/spark-data'
import {ensureFlowRunApprovalViews} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace'
import {createHistoryBinding, queryStepHandover} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding'
import {createFlowRunOptionsBinding} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/query/options-binding'
import {FlowRunCommandResource} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource'
import {FLOW_DESIGN_SCENARIO_ID, FLOW_MONITOR_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID} from '@/platform-adapters/resources/system/workflow/manage'
import {withTestPageService} from '../../../../../support/helpers/page-service-host'
import {createMemoryHistory, createRouter, stringifyQuery} from 'vue-router'
import {SystemPageIdentityPool} from '../../../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import workbenchScenario from '../../../../../../config/pages/workflow/flow-workbench/pagedata.json'
import {handlingFixture} from './command/handling-waiting.fixture'
import {fixture as designFixture} from '../flow-design/flow-design-data.fixture'
import FlowAppendUser from '@/views/features/workflow/flow-append-user/ui/flow-append-user.vue'
const {reloadRuntime} = vi.hoisted(() => ({reloadRuntime: vi.fn(async () => undefined)}))
const {openTool, runtimeOptions} = vi.hoisted(() => ({
  openTool: vi.fn<(pageId: string) => PageTool>(),
  runtimeOptions: vi.fn<(options: {tool: (pageId: string) => PageTool; scenarioId: string; navigationId?: string; preserveRuntime: () => boolean}) => void>(),
}))
let replaceForm: (unmount?: boolean) => void
let changeReceiver: (change: string, replacement: () => void) => void
const callbacks = vi.hoisted(() => ({end: vi.fn(async (_payload: unknown) => true), succeeded: vi.fn(async (_payload: unknown) => {}), failed: vi.fn(async (_payload: unknown) => {})}))

vi.mock('@/views/features/shared/runtime/use-feature-page-runtime', async () => {
  const {ref, toRef} = await import('vue')
  return {
    useFeaturePageRuntime: (options: Parameters<typeof runtimeOptions>[0]) => {
      runtimeOptions(options)
      openTool.mockImplementation(options.tool)
      const tool = options.tool(options.navigationId ?? 'mobile-navigation-node')
      const runtime = markRaw({...(fixturePageRuntime ?? createRuntime()), tool, pageId: tool.pageId, materialize: () => tool.toDefinition()})
      return {
        session: {runtime, isCurrent: (candidate: unknown) => candidate === runtime},
        viewKey: ref<DataViewKey>('E328FBBF518141973C575D612CD75151@View_FlowObjList@default'),
        ready: ref(true),
        loading: ref(false),
        error: ref(''),
        reloadBlocked: toRef(routeState, 'reloadBlocked'),
        loadCurrentRoute: reloadRuntime,
      }
    },
  }
})
const routeState = reactive({query: {wfid: 'WF-1', flowid: 'FM-1', stepid: ''}, meta: {}, path: '/test', params: {}, hash: '', get fullPath(): string { return `${this.path}?${stringifyQuery(this.query)}` }, reloadBlocked: false})
let releaseOldQuery: (() => void) | undefined
let delayFirstQuery = false
let instanceReads = 0
const approvalState = {rows: [], hasUnconfirmedSave: false, mutating: false, hasEditingChanges: () => false, dirtyTracking: {hasPendingChanges: () => false}}
let originalCommandView: DataView | undefined
let originalOptionsView: DataView | undefined
let originalDirectoryView: DataView | undefined
vi.mock('vue-router', async importOriginal => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRoute: () => routeState,
    useRouter: () => fixtureRouter,
  }
})
vi.mock('@/views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer.vue', async () => {
  const {defineComponent, h, onMounted, onBeforeUnmount} = await import('vue')
  return {default: defineComponent({name: 'FlowRunRouteRenderer', props: ['fallbackProps', 'registry', 'tabKey', 'route'], setup(props) {
    let release = () => { /* 尚未挂载 */ }
    onMounted(() => {
      const mountForm = (receiver = exposedForm()) => {
        const registration = props['registry'].begin(props['tabKey'])
        release = registration.release
        registration.mount(receiver)
        if (props['tabKey'] === 'F1') changeReceiver = (change, replacement) => {
          if (change === 'receiver-remount') mountForm(receiver)
          else if (change === 'receiver-delete') Reflect.deleteProperty(receiver, 'flowSubmitEnd')
          else Reflect.set(receiver, 'flowSubmitSucceeded', replacement)
        }
      }
      if (props['tabKey'] === 'F1') replaceForm = unmount => unmount ? release() : mountForm()
      mountForm()
    })
    onBeforeUnmount(() => release())
    return () => h('div', {'data-testid': 'biz-route', 'data-form-route': props['route'].path}, JSON.stringify(props['fallbackProps']))
  }})}
})
vi.mock('@/registries/vue-page-registry', () => ({getVuePageOptions: () => [{path: '/business'}, {path: '/business-mobile'}]}))
vi.mock('@/views/features/workflow/flow-runtime/run-page/ui/tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/workflow/flow-runtime/run-page/ui/tool/style.css', 'utf8')}
})
const {default: MobileFlowRunPage} = await import('@/views/features/workflow/flow-runtime/run-page/ui/flow-run-page-mobile.vue')
const {default: FlowRunPage} = await import('@/views/features/workflow/flow-runtime/run-page/ui/flow-run-page.vue')

type MockView = {
  getColumn:(name:string)=>{name:string}|undefined
  fieldAccess:()=>{read:'visible'}
  destroyed: boolean
  queryContext: Record<string, string>
  loadingError: Error | null
  refresh: ReturnType<typeof vi.fn>
  rows: Array<Record<string, unknown>>
  total: number
  captureReadRow: ReturnType<typeof vi.fn>
  captureReadResult: ReturnType<typeof vi.fn>
  events: {on: (event: string, handler: () => void) => void; off: (event: string, handler: () => void) => void}
}

function createView(rows: MockView['rows']): MockView {
  const handlers = new Map<string, Array<() => void>>()
  return {
    getColumn:(name:string)=>rows.some(row=>Object.hasOwn(row,name))?{name}:undefined,
    fieldAccess:()=>({read:'visible'}),
    destroyed: false,
    queryContext: {},
    loadingError: null,
    refresh: vi.fn(async () => {
      if (delayFirstQuery) {
        delayFirstQuery = false
        await new Promise<void>(resolve => {releaseOldQuery = resolve})
      }
    }),
    rows,
    total: rows.length,
    captureReadRow: vi.fn(() => () => {}),
    captureReadResult: vi.fn(() => () => {}),
    events: {
      on: (event, handler) => {
        const list = handlers.get(event) ?? []
        list.push(handler)
        handlers.set(event, list)
      },
      off: (event, handler) => {
        handlers.set(event, (handlers.get(event) ?? []).filter(item => item !== handler))
      },
    },
  }
}

let designDataSet:DataSet
let emptyInstanceForms = false
let formRevision = 0
let formParams = 'rowid=BUS-9'
let historyFixtureDataSet:DataSet | undefined
function createRuntime(): PageRuntime {
  const monitor = {
    View_FlowObjList: createView([{rowid: 'WF-OTHER', TITLE: '另一流程', WFMID: 'FM-1', BusTblObjID: 'BUS-OTHER'}]),
    WFOBJ_FLOW: createView([{rowid: 'WF-1', WFMID: 'FM-1', TITLE: '实例', BusTblObjID: 'BUS-1'}]),
    Dict_state: createView([]),
    Base_UserInfo: originalDirectoryView ?? createView([]),
  }
  const workbench = {
    ApprovalOptions: originalOptionsView,
    ApprovalCommand: originalCommandView ?? approvalState,
    WFOBJ_FLOW: createView([{rowid: 'WF-1', WFMID: 'FM-1', BusTblObjID: 'BUS-1'}]),
    WFOBJ_FLOW_FORM: createView(emptyInstanceForms ? [] : [
      {rowid: 'OF1', WFOBJID: 'WF-1', FORMID: 'F1', FormPath: '/business', FormParams: formParams, FormName: ''},
      {rowid: 'OF2', WFOBJID: 'WF-1', FORMID: 'F2', FormPath: '/business', FormParams: 'rowid=BUS-10', FormName: ''},
    ]),
    WFOBJ_FLOW_Waiting: createView([]),
  }
  workbench.WFOBJ_FLOW_FORM.captureReadRow.mockImplementation((_row, fields: string[]) => {
    const revision = formRevision
    return () => {
      if (fields.includes('FormParams') && revision !== formRevision) throw Error('原表单参数已变化')
    }
  })
  const instanceRows = monitor.WFOBJ_FLOW.rows
  const actualWorkbench = historyFixtureDataSet ?? originalOptionsView?.dataSet ?? DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
  if (!actualWorkbench.getView('WFOBJ_FLOW_RELATIONLINE_STEP')) {
    const resource = {resourceType: 'service-query', resourceId: 'steps'}
    const steps = ensureDataSetResourceView({dataSet: actualWorkbench, tableName: 'WFOBJ_FLOW_RELATIONLINE_STEP', resource,
      columns: [{name: 'rowid', primary: true}, ...['WFOBJID', 'FlowID', 'description', 'ReceiveUserName', 'STARTTIME', 'StepState'].map(name => ({name}))]})
    bindDataSetReadonlyCommandQuery(steps, {resource, guard: () => {}, loadPage: async () => ({rows:[{rowid: 'S1', WFOBJID: 'WF-1', FlowID: 'FM-1'}],total:1})})
  }
  vi.spyOn(actualWorkbench, 'getView').mockImplementation((name, id) => DataSet.prototype.getView.call(actualWorkbench, name, id) ?? workbench[name as keyof typeof workbench] as DataView | undefined)
  Object.defineProperty(monitor.WFOBJ_FLOW, 'rows', {get: () => {instanceReads += 1; return instanceRows}})
  return {
    instanceId: 'flow-run-page-mount',
    source: {mode:'design', sourceRevision:'working', publicationRef:null, scenarioIds:[FLOW_WORKBENCH_SCENARIO_ID]} satisfies PageRuntime['source'],
    getDataSet: (id: string) => {
      if (id === FLOW_DESIGN_SCENARIO_ID) return designDataSet
      if (id === FLOW_MONITOR_SCENARIO_ID) return {getView: (name: string) => monitor[name as keyof typeof monitor]}
      if (id === FLOW_WORKBENCH_SCENARIO_ID) return actualWorkbench
      return undefined
    },
    resolveView: (key: string) => {
      if (key === `${FLOW_MONITOR_SCENARIO_ID}@Base_UserInfo@default`) return originalDirectoryView ?? null
      const descriptor = parseDataViewKey(key)
      const actual = descriptor && actualWorkbench.getView(descriptor.tableName, descriptor.viewId)
      if (actual) return actual
      if (key.includes('View_FlowObjList')) return monitor.View_FlowObjList
      if (key.includes('WFM_FLOW_NODE')) return designDataSet.getView('WFM_FLOW_NODE')
      if (key.includes('WFM_NODE_REALATION')) return designDataSet.getView('WFM_NODE_REALATION')
      return null
    },
    dispose: () => undefined,
    call: {scenarioIds: [FLOW_WORKBENCH_SCENARIO_ID]},
    load: async () => undefined,
    onContentChange: () => () => {},
    onDeferredScenarioLoaded: () => () => {},
  } as unknown as PageRuntime
}

let fixturePageRuntime: PageRuntime | undefined
const RawHost = defineComponent({
  setup() {
    const {sparkProvide} = useSparkComponent({type: 'flow-run-page-mount-host'})
    fixturePageRuntime = createRuntime()
    sparkProvide(PAGE_RUNTIME, fixturePageRuntime)
    return () => h(FlowRunPage)
  },
})
const pagePool = new SystemPageIdentityPool()
const fixtureRouter = createRouter({history: createMemoryHistory(), routes: ['/workbench', '/test/mobile', '/business', '/business-mobile']
  .map(path => ({path, component: {render: () => null}}))})
const mobileInstance = () => pagePool.get(fixtureRouter.currentRoute.value, {scope: 'application', nodeId: 'mobile-navigation-node',
  pageId: 'mobile-navigation-node', path: '/test/mobile', title: '移动办理', component: MobileFlowRunPage, explicitQuery: {}})
const pageInstance = pagePool.get(fixtureRouter.currentRoute.value, {scope: 'application', nodeId: 'run', pageId: 'run', path: '/test', title: '办理', component: RawHost, explicitQuery: {}})
const Host = pageInstance.view

const wrappers: VueWrapper[] = []
const baselineStubs = {...config.global.stubs}
beforeEach(async () => {
  const prepared=await designFixture(false,false);designDataSet=prepared.ds
  prepared.http.records['WFM_FLOW_NODE']!.push({rowid:'N2',FLOWID:'FM-1',TITLE:'Next',TYPEID:11})
  prepared.http.records['WFM_NODE_REALATION']=[{rowid:'E1',FLOWID:'FM-1',UpNodeID:'N1',NextNodeID:'N2',submitType:'manyToOne'}]
  registerAllRenderers()
  approvalState.hasUnconfirmedSave = false
  originalOptionsView = undefined
  originalDirectoryView = undefined
  emptyInstanceForms = false
  formParams = 'rowid=BUS-9'; requiredForm = ''
  historyFixtureDataSet = undefined
  config.global.stubs = {...baselineStubs}
  delete config.global.stubs['SparkPageRenderer']
  delete config.global.stubs['spark-page-renderer']
  delete config.global.stubs['SparkComponentRenderer']
  delete config.global.stubs['spark-component-renderer']
  reloadRuntime.mockClear()
  callbacks.end.mockReset().mockResolvedValue(true); callbacks.succeeded.mockReset().mockResolvedValue(undefined); callbacks.failed.mockClear()
  routeState.reloadBlocked = false
  routeState.query.wfid = 'WF-1'
  fixturePageRuntime = undefined
  routeState.query.stepid = ''
  releaseOldQuery = undefined
  delayFirstQuery = false
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(item => item.unmount())
  config.global.stubs = {...baselineStubs}
  vi.unstubAllGlobals()
})

describe('flow run page mount', () => {
  it('keeps the mobile navigation node distinct from the monitoring data space', async () => {
    const mobile = mobileInstance()
    const wrapper = mount(withTestPageService(mobile.view), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await flushPromises()
    const options = runtimeOptions.mock.lastCall?.[0]
    expect(options?.scenarioId).toBe(FLOW_MONITOR_SCENARIO_ID)
    expect(options).not.toHaveProperty('navigationId')
    const tool = openTool('mobile-navigation-node')
    expect(tool.pageId).toBe('mobile-navigation-node')
    expect(tool.getFileText('rule.json')).toBe(openTool(FLOW_MONITOR_SCENARIO_ID).getFileText('rule.json'))
    const page = wrapper.get('.spark-page-container')
    expect(page.find('.flow-run-page__layout--mobile').exists()).toBe(true)
    expect(wrapper.get('style').element.textContent).toContain(`[data-page="${page.attributes('data-page')}"].spark-page-container .flow-run-page__layout.flow-run-page__layout--mobile`)
  })

  it('returns to the original navigation only after the unresolved work is cleared', async () => {
    await fixtureRouter.push('/workbench')
    await fixtureRouter.push('/test/mobile')
    const wrapper = mount(withTestPageService(mobileInstance().view), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await flushPromises()
    const goBack = () => wrapper.get('.flow-run-page__mobile-footer').findAll('button').find(button => button.text() === '返回')!
    approvalState.hasUnconfirmedSave = true
    await goBack().trigger('click'); await flushPromises()
    expect(fixtureRouter.currentRoute.value.path).toBe('/test/mobile')
    expect(wrapper.text()).toContain('先处理原办理操作')
    approvalState.hasUnconfirmedSave = false
    await goBack().trigger('click')
    await vi.waitFor(() => expect(fixtureRouter.currentRoute.value.path).toBe('/workbench'))
  })

  it('mounts the registered mobile design form with the same flow and form identity', async () => {
    const design = await designFixture(false, false)
    design.http.records['WFM_WORKFORM']![0] = {rowid: 'WF1', FlowID: 'FM-1', FORMID: 'FORM1', FormName: '原设计表单',
      URL: '/business', mobileUrl: '/business-mobile'}
    designDataSet = design.ds
    emptyInstanceForms = true
    const wrapper = mount(withTestPageService(mobileInstance().view), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await flushPromises()
    const form = wrapper.get('[data-testid="biz-route"]')
    expect(form.attributes('data-form-route')).toBe('/business-mobile')
    expect(JSON.parse(form.text())).toMatchObject({flowobjid: 'WF-1', workFormId: 'FORM1', pageParam: 'flowobjid=WF-1&formkey=FORM1'})
  })

  it.each(['desktop', 'mobile'])('loads %s history from the current workbench with field permissions', async mode => {
    const model = 'WFOBJ_FLOW_RELATIONLINE_STEP'
    const configured = workbenchScenario.tables[model]
    const workbench = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {
      [model]: {...configured, views: {default: configured.views.default}, columns: configured.views.default.queryConfig.fields
        .map(name => ({name, type: name === 'STEPTYPE' ? 'number' : 'string', isPrimaryKey: name === 'rowid'}))},
    }})
    const approval = ensureFlowRunApprovalViews(workbench)
    expect([approval.inputs.rows, approval.nodes.rows, approval.forceTargets.rows]).toEqual([[], [], []])
    delete config.global.stubs['el-table']
    delete config.global.stubs['el-table-column']
    try {
      const handover = ensureDataSetResourceView({dataSet:workbench,tableName:'ApprovalHistory',
        resource:{resourceType:'logical-view',resourceId:'workflow:approval-history'},
        columns:[{name:'id',primary:true},{name:'previous'},{name:'direction'},{name:'relation'}]})
      const original = {Executor:'receiver',STATUS:1,LastStepID:'STEP-0',SendUserId:'sender',ReceiveUserId:'receiver',SendNodeModelId:'N0',ReceiveNodeModelId:'N1'}
      let user = mode === 'mobile' ? 'receiver' : 'sender'
      const following = {...original,rowid:'STEP-4',WFOBJID:'WF-1',StepState:0,LastStepID:'STEP-1',
        SendUserId:'receiver',ReceiveUserId:'next-user',SendNodeModelId:'N1',ReceiveNodeModelId:'N4',STEPTYPE:0}
      let changeUser = false
      let kind = 'FLOW'
      const fetchStepHistory = vi.fn(async (stepId:string) => {
        if (changeUser) user = 'other'
        return {currentNodeId:`step:${stepId}`,relationsComplete:true,issues:[],nodes:[
          {...following,stepId:'STEP-4',nodeId:'step:STEP-4',nodeType:'STEP'},
          {nodeId:'step:STEP-0',nodeType:'STEP',rowid:'STEP-0',stepId:'STEP-0',WFOBJID:'WF-1',ReceiveNodeModelId:'N0',STATUS:1,StepState:1},
          {...original,StepState:kind==='CHANGED'?0:1,nodeId:'step:STEP-1',nodeType:'STEP',stepId:'STEP-1',rowid:'STEP-1',WFOBJID:'WF-1'},
          {nodeId:'step:STEP-2',nodeType:'STEP',rowid:'STEP-2',stepId:'STEP-2',WFOBJID:'WF-1',ReceiveNodeModelId:'N0',LastStepID:'STEP-3',STATUS:1,StepState:1,ReceiveUserId:'other-branch'},
          {nodeId:'step:STEP-3',nodeType:'STEP',rowid:'STEP-3',stepId:'STEP-3',WFOBJID:'WF-1'},
        ],edges:[
          {from:'step:STEP-1',to:'step:STEP-4',type:'FLOW'},
          {from:kind==='RESUMED'?'step:STEP-2':'step:STEP-0',to:'step:STEP-1',type:kind === 'ROLLBACK' ? kind : 'FLOW'},
          ...(kind==='RESUMED'?[{from:'step:STEP-3',to:'step:STEP-2',type:'ROLLBACK'},
            {from:'step:STEP-2',to:'step:STEP-0',type:'ROLLBACK_TARGET'}]:[]),
          ...(kind === 'MERGE' ? [{from:'step:STEP-2',to:'step:STEP-1',type:'MERGE'}] : []),
          ...(kind === 'ROLLBACK' ? [{from:'step:STEP-1',to:'step:STEP-2',type:'ROLLBACK_TARGET'}] : []),
        ]}
      })
      bindDataSetReadonlyCommandQuery(handover,createHistoryBinding({view:handover,client:{fetchStepHistory},guard:()=>{},user:()=>user}))
      const history = workbench.getView(model)
      if (!history) throw new Error('步骤历史视图装配失败')
      history.queryContext = {WFOBJID: 'WF-1'}
      const readAccess = (field: string) => field === 'STARTTIME' ? 'invisible' as const : 'visible' as const
      history.bindQueryExecutor({executeQuery: async () => ({
        rows: [{...original,rowid: 'STEP-1', WFOBJID: 'WF-1', STEPTYPE: 0, description: '原步骤摘要',
          ReceiveUserName: '测试办理人', STARTTIME: '2026-11-19', StepState: '1'},following],
        total: 2, countReported: true,
        assertIdentity: identity => expect(identity).toMatchObject({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, metaName: model}),
        rowKey: row => row['rowid'],
        fieldAccess: (_key, field) => ({read: readAccess(field), write: 'denied', required: false,
          component: readAccess(field) === 'visible' ? 'readonly' : 'hidden', writeMode: 'readonly'}),
        readFieldAccess: (_row, field) => readAccess(field),
        addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
        createChildActionState: () => 'hidden', viewActionState: () => 'enabled',
      })})
      historyFixtureDataSet = workbench
      const wrapper = mount(withTestPageService(mode === 'mobile' ? mobileInstance().view : Host), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
      wrappers.push(wrapper)
      await flushPromises()
      expect(history.loadingError).toBeNull()
      await flushPromises()
      if (mode === 'mobile') {
        expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
        await wrapper.get('.flow-run-page__mobile-footer').findAll('button').find(button => button.text() === '历史')!.trigger('click')
        await flushPromises()
        const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '步骤历史')
        expect(dialog?.props('modelValue')).toBe(true)
        expect(dialog?.props('fullscreen')).toBe(true)
      } else expect(wrapper.text()).toContain('步骤历史')
      expect(wrapper.findComponent({name: 'ElTable'}).props('data')).toMatchObject([{rowid: 'STEP-1', description: '原步骤摘要', ReceiveUserName: '测试办理人'},{rowid:'STEP-4'}])
      const historyText = mode === 'mobile' ? new DOMWrapper(document.body).text() : wrapper.text()
      expect(historyText).toContain('原步骤摘要')
      expect(historyText).toContain('测试办理人')
      const surface = mode === 'mobile' ? new DOMWrapper(document.body) : wrapper
      await surface.findAll('button').find(button => button.text() === '核对交接')!.trigger('click')
      await flushPromises()
      expect(fetchStepHistory).toHaveBeenCalledWith('STEP-1')
      expect(surface.text()).toContain(`${mode === 'mobile' ? '本人接收' : '本人发送'}，步骤 STEP-0 → STEP-1`)
      expect(surface.text()).toContain('业务行 BUS-1，流程实例 WF-1')
      expect(surface.text()).toContain('原步骤由指定接收人办理，执行人 receiver')
      expect(surface.text()).toContain('已核直接后继记录：步骤 STEP-4（节点 N4，接收人 next-user，步骤状态码 0）')
      for (const [type,label] of [['MERGE','汇合，共 2 个来源步骤'],['ROLLBACK','退回，目标步骤不可见'],['RESUMED','退回恢复后转交']] as const) {
        kind = type
        await surface.findAll('button').find(button => button.text() === '核对交接')!.trigger('click')
        await vi.waitFor(()=>expect(surface.text()).toContain(label))
        expect(surface.text()).not.toContain('other-branch')
        expect(surface.text()).not.toContain('STEP-2')
        expect(surface.text()).toContain('未确认审批决定')
      }
      const target={flowObjectId:'WF-1',flowModelId:'FM-1',busRowId:'BUS-1',stepId:'STEP-1'}
      await expect(queryStepHandover(workbench,{...target,busRowId:'BUS-OTHER'})).rejects.toThrow('业务行')
      kind = 'CHANGED'
      await expect(queryStepHandover(workbench,target)).rejects.toThrow('步骤状态')
      kind = 'FLOW'
      changeUser = true
      await expect(queryStepHandover(workbench,target)).rejects.toThrow()
      await expect(queryStepHandover(workbench,target)).rejects.toThrow()
      expect(fetchStepHistory).toHaveBeenCalledTimes(6)
      expect(historyText).not.toContain('2026-11-19')
      expect(wrapper.findAll('button').some(button => button.text() === '核验原办理结果')).toBe(true)
    } finally {
      wrappers.pop()?.unmount()
      workbench.destroy()
    }

  })

  it('retains the original context when a navigation change is blocked', async () => {
    const wrapper = mount(withTestPageService(Host), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await flushPromises()
    const reads = instanceReads
    routeState.reloadBlocked = true
    routeState.query.wfid = 'WF-2'
    await flushPromises()
    expect(instanceReads).toBe(reads)
    expect(wrapper.text()).toContain('当前仍显示原办理记录')
    expect(wrapper.getComponent(SparkPageRenderer).props('routeSnapshot')).toMatchObject({query: {wfid: 'WF-1'}})
    for (const label of ['流程图', '加签', '撤回', '办理']) {
      expect(wrapper.findAll('button').find(button => button.text() === label)?.attributes('disabled')).toBeDefined()
    }
    expect(wrapper.findAll('button').find(button => button.text() === '核验原办理结果')?.element.disabled).toBe(false)
  })

  it.each(['desktop', 'mobile'])('opens the %s flow chart with the original formal edge endpoints',async mode=>{
    const wrapper=mount(withTestPageService(mode === 'mobile' ? mobileInstance().view : Host),{global:{plugins:[ElementPlus,Spark.createPlugin()]}})
    wrappers.push(wrapper);await flushPromises()
    await wrapper.findAll('button').find(button=>button.text()==='流程图')!.trigger('click');await flushPromises()
    const graph=wrapper.findComponent({name: 'RendererGraph'}),edge=designDataSet.getView('WFM_NODE_REALATION')!.rows[0]!
    expect(graph.exists()).toBe(true)
    const source=graph.props('edgeSourceField'),target=graph.props('edgeTargetField')
    if(!source||!target)throw Error('流程图必须声明正式连线端点字段')
    expect(edge[source]).toBe('N1')
    expect(edge[target]).toBe('N2')
    expect(graph.get('[aria-label="关系图例"]').text()).toContain('●▷ 多对一')
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '流程图')
    expect(dialog?.props('modelValue')).toBe(true)
    dialog?.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(dialog?.props('modelValue')).toBe(false)
    await wrapper.findAll('button').find(button => button.text() === '流程图')!.trigger('click')
    await flushPromises()
    expect(dialog?.props('modelValue')).toBe(true)
    expect(wrapper.getComponent({name: 'RendererGraph'}).get('[aria-label="关系图例"]').text()).toContain('●▷ 多对一')
    routeState.query.stepid = 'missing-step'
    await flushPromises()
    expect(dialog?.props('modelValue')).toBe(false)
  })
  it.each(['mobile-unknown-WFMID', 'mobile-unknown-BusTblObjID', 'mobile-unknown-denied',
    'handoff-resumed','mobile-handoff-resumed','handoff-resumed-late','handoff-end','mobile-handoff-end','handoff-end-repeat','handoff-end-revoked','mobile-handoff-end-revoked','handoff-end-hidden','handoff-end-masked','handoff', 'mobile-handoff', 'handoff-actor', 'handoff-outcomes', 'mobile-handoff-outcomes', 'handoff-sibling', 'handoff-empty', 'handoff-other', 'handoff-self', 'handoff-state', 'handoff-kind', 'handoff-uncounted', 'handoff-empty-uncounted', 'handoff-partial', 'handoff-parent', 'handoff-node', 'handoff-model', 'handoff-instance', 'handoff-repeated', 'handoff-duplicate', 'handoff-pending', 'handoff-changed', 'handoff-error', 'readback', 'mobile-readback', 'readback-switch', 'readback-business', 'readback-failure', 'revoke-readback', 'mobile-revoke-readback', 'wrong-current', 'mobile-wrong-current', 'deny-returns', 'mobile-deny-returns', 'waiting-missing', 'mobile-waiting-missing', 'waiting-refresh', 'mobile-waiting-refresh', 'revoke-ok', 'mobile-revoke-ok', 'revoke-refresh', 'mobile-revoke-refresh', 'revoke-navigation', 'revoke-route', 'revoke-command', 'revoke-late', 'revoke-unknown', 'failure-wait', 'mobile-failure-wait', 'command-replaced', 'success', 'unknown', 'callback-error', 'form-switch', 'business-error', 'directory', 'append-input', 'append-hidden-title',
    'append-masked-title', 'append-hidden-parent', 'mobile-success', 'mobile-unknown', 'mobile-directory',
    'identity-conflict', 'mobile-identity-conflict', 'form-proof-open', 'form-proof-gate', 'mobile-form-proof-gate', 'form-proof-sent',
    'pre-save-missing','mobile-pre-save-missing','pre-save-unknown','mobile-pre-save-unknown','pre-save-ok','mobile-pre-save-ok','pre-save-expired','mobile-pre-save-expired','receiver-delete', 'mobile-receiver-delete', 'receiver-remount', 'receiver-change', 'receiver-confirmed', 'receiver-unknown',
    'form-instance-missing', 'mobile-form-instance-gate', 'form-instance-gate', 'form-instance-sent', 'form-instance-unknown',
    'step-refresh-options', 'step-refresh', 'mobile-step-refresh', 'mobile-back', 'mobile-force-back', 'mobile-to-creator'])('uses original parameter views through the %s outcome', async variant => {
    const mobile = variant.startsWith('mobile-')
    const unknownChange = variant.startsWith('mobile-unknown-') ? variant.slice('mobile-unknown-'.length) : ''
    const outcome = unknownChange ? 'unknown' : mobile ? variant.slice('mobile-'.length) : variant
    const ending=outcome.startsWith('handoff-end')
    const resumed=outcome.startsWith('handoff-resumed')
    const selectPerson = resumed || outcome === 'directory' || outcome === 'handoff' || outcome === 'handoff-repeated' || outcome==='handoff-outcomes'
    requiredForm = outcome.startsWith('pre-save-') ? outcome : ''
    if (outcome === 'identity-conflict') formParams = 'rowid=BUS-9&busRowid=BUS-OTHER'
    const ds = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: outcome === 'append-input' ? {AppendCandidates: workbenchScenario.tables.AppendCandidates} : {}})
    const view = ensureDataSetResourceView({dataSet: ds, tableName: 'ApprovalOptions', resource: {resourceType: 'logical-view', resourceId: 'workflow:approval-options'}, columns: [{name: 'id', primary: true}, {name: 'payload', type: 'object'}]})
    ensureDataSetResourceView({dataSet: ds, tableName: 'ApprovalCandidates', resource: {resourceType: 'logical-view', resourceId: 'workflow:approval-candidates'}, columns: [{name: 'id', primary: true}, {name: 'name'}, {name: 'value'}, {name: 'nodeId'}]})
    const model = 'WFOBJ_FLOW_RELATIONLINE_STEP'
    const steps = ensureDataSetResourceView({dataSet: ds, tableName: model, resource: {resourceType: 'service-query', resourceId: 'steps'}, columns: [{name: 'rowid', primary: true}, ...['WFOBJID', 'description', 'ReceiveUserId', 'ReceiveUserName', 'STARTTIME', 'StepState', 'SendNodeModelId', 'ReceiveNodeModelId', 'LastStepID', 'SendUserId', 'STEPTYPE', 'FlowID', 'WFMID', 'Executor', 'STATUS'].map(name => ({name}))]})
    const {waiting, rows: waitingRows} = handlingFixture(ds, 'WF-1', 'FM-1')
    if (outcome === 'waiting-missing') waitingRows.splice(0)
    const decision=steps.dataTable?.addView('handlingDecision')
    if(!decision) throw Error('缺少办理决定复查视图')
    const decisionConfig=workbenchScenario.tables.WFOBJ_FLOW_RELATIONLINE_STEP.views.handlingDecision
    const decisionFilter=DataViewFilter.parse(decisionConfig.filterExpression)
    if (!decisionFilter.ok) throw Error('办理决定过滤声明无效')
    decision.configure({...decisionConfig,queryConfig:{...decisionConfig.queryConfig,cacheType:'none'},filterExpression:decisionFilter.value.toJSON()})
    let actorReads=0
    const actor=outcome==='unknown'?'U2':'U1'
    bindDataSetReadonlyCommandQuery(decision,{resource:{resourceType:'service-query',resourceId:'steps'},guard:()=>{},loadPage:async()=>({
      rows:[{rowid:'S1',WFOBJID:'WF-1',ReceiveNodeModelId:'N2',ReceiveUserId:'U1',Executor:actor,StepState:outcome==='unknown'?8:outcome==='handoff-actor'&&++actorReads===2?9:outcome==='handoff-actor'?6:'1',STATUS:1}],total:1,
    })})
    const successors = steps.dataTable?.addView('handlingSuccessors')
    if (!successors) throw Error('缺少回读视图')
    const definition = workbenchScenario.tables.WFOBJ_FLOW_RELATIONLINE_STEP.views.handlingSuccessors
    const filter = DataViewFilter.parse(definition.filterExpression)
    if (!filter.ok) throw Error('后继办理过滤声明无效')
    // 某些正式模型另有同名输出。明确声明该投影后才可能检查返回的冲突别名。
    const queryConfig=outcome==='handoff-model'?{...definition.queryConfig,fields:[...definition.queryConfig.fields,'WFMID']}:definition.queryConfig
    successors.configure({...definition,queryConfig:{...queryConfig,cacheType:'none'},filterExpression:filter.value.toJSON()})
    const successor = {rowid:'S2', WFOBJID:'WF-1', SendUserId:'U1', LastStepID:'S1',
      ReceiveUserId:'U2', SendNodeModelId:'N2', ReceiveNodeModelId:'NEXT-1', STEPTYPE:'0', StepState:'1',STATUS:1,Executor:'U2'}
    let mismatch = true
    let nextDecision='original'
    let businessKey='BUS-1'
    {
      const resource={resourceType:'service-query',resourceId:'instances'} as const
      const source=ensureDataSetResourceView({dataSet:ds,tableName:'WFOBJ_FLOW',resource,
        columns:[{name:'rowid',primary:true},...['WFMID','BusTblObjID','status'].map(name=>({name}))]})
      const instance=source.dataTable!.addView('handlingInstance')
      const config=workbenchScenario.tables.WFOBJ_FLOW.views.handlingInstance
      const filter=DataViewFilter.parse(config.filterExpression)
      if (!filter.ok) throw Error('流程实例过滤声明无效')
      instance.configure({...config,queryConfig:{...config.queryConfig,cacheType:'none'},filterExpression:filter.value.toJSON()})
      for (const view of [source,instance]) {
        bindDataSetReadonlyCommandQuery(view,{resource,guard:()=>{},loadPage:async()=>{
          if (view === instance && (nextDecision === 'denied' || ending && nextDecision === 'revoked')) throw Error('原实例不可读')
          if (view === instance && (nextDecision === 'WFMID' || nextDecision === 'BusTblObjID')) {
            return {rows:[{rowid:'WF-1', WFMID:'FM-1', BusTblObjID:'BUS-1', [nextDecision]:'OTHER'}], total:1}
          }
          return {rows:[{rowid:'WF-1',WFMID:'FM-1',BusTblObjID:businessKey,status:nextDecision==='arrived'?1:0}],total:1}
        }})
      }
    }
    const prior={...successor,rowid:'PRIOR',StepState:'3'}
    const readSuccessors = vi.fn(async () => {
      if (resumed) return outcome==='handoff-resumed-late'&&nextDecision==='original'?[prior]:[successor,prior]
      if (ending) {
        const end={...successor,ReceiveUserId:outcome==='handoff-end-masked'?null:'',Executor:null}
        if (outcome==='handoff-end-revoked') return [{...end,StepState:2,Executor:'U1'}]
        if (outcome==='handoff-end-hidden'&&nextDecision==='original') return [{...end,Executor:undefined}]
        if (nextDecision==='replaced') return [{...end,rowid:'S9'}]
        return outcome==='handoff-end-repeat'?[end,{...end,rowid:'S3'}]:[end]
      }
      if (nextDecision==='reassigned') return [successor,{...successor,rowid:'S3'}]
      if (nextDecision==='arrived') return [{...successor,StepState:'7'}]
      if (nextDecision==='revoked') throw Error('后继不可读')
      if (outcome==='handoff-outcomes') return [
        {...successor,StepState:'8',Executor:'OTHER-PERSON'}, {...successor,rowid:'S3',StepState:'7'},
        {...successor,rowid:'S4',STATUS:0,Executor:''},{...successor,rowid:'S5',Executor:null},{...successor,rowid:'S6',StepState:'2',Executor:'U1'},
      ]
      if (outcome==='handoff-repeated') return [successor,{...successor,rowid:'S3'}]
      if (mismatch && outcome==='handoff-instance') {
        const instance=ds.getView('WFOBJ_FLOW')?.rows[0]
        if (!instance) throw Error('缺少原实例')
        instance['BusTblObjID']='OTHER'
      }
      if (mismatch && outcome === 'handoff-self') return [{...successor, rowid:'S1'}]
      if (outcome === 'handoff-sibling') return [{...successor,ReceiveNodeModelId:'OTHER'}, {...successor,rowid:'S3',ReceiveNodeModelId:'OTHER'}]
      if (outcome === 'handoff-empty') return []
      if (mismatch) {
        if (outcome === 'handoff-state') return [{...successor, StepState:['1']}]
        if (outcome === 'handoff-kind') return [{...successor, STEPTYPE:['3']}]
        if (outcome === 'handoff-error') throw Error('已办查询失败')
        if (outcome === 'handoff-other') return [{...successor, SendUserId:'U2'}]
        if (outcome === 'handoff-parent') return [{...successor, LastStepID:'OTHER'}]
        if (outcome === 'handoff-node') return [{...successor, SendNodeModelId:'OTHER'}]
        if (outcome === 'handoff-model') return [{...successor, WFMID:'OTHER'}]
        if (outcome === 'handoff-duplicate') return [successor, {...successor}]
      }
      return [successor, {...successor, rowid:'S3',ReceiveUserId:'U1',Executor:'U1'}]
    })
    bindDataSetReadonlyCommandQuery(successors, {resource:{resourceType:'service-query', resourceId:'steps'}, guard:() => {}, loadPage:async () => {
      const rows = await readSuccessors()
      if (mismatch && outcome.endsWith('-uncounted')) {
        vi.spyOn(successors,'isCompleteResult').mockReturnValueOnce(false)
        if (outcome === 'handoff-empty-uncounted') return {rows:[],total:0}
      }
      return {rows, total:rows.length + (outcome === 'handoff-partial' && mismatch ? 1 : 0)}
    }})
    let failReadback = false
    const step = {rowid: 'S1', WFOBJID: 'WF-1', description: '原步骤标题', SendNodeModelId: 'N1', ReceiveNodeModelId: 'N2', LastStepID: 'S0'}
    if (['append-hidden-title', 'append-masked-title', 'append-hidden-parent'].includes(outcome)) {
      const readAccess = (field: string) => {
        if (outcome === 'append-hidden-parent' && field === 'ReceiveNodeModelId') return 'invisible' as const
        if (field === 'description') return outcome === 'append-masked-title' ? 'masked' as const : 'invisible' as const
        return 'visible' as const
      }
      steps.bindQueryExecutor({executeQuery: async () => ({rows: [step], total: 1, countReported: true,
        assertIdentity: identity => expect(identity).toMatchObject({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, metaName: model}),
        rowKey: row => row['rowid'],
        fieldAccess: (_key, field) => ({read: readAccess(field), write: 'denied', required: false,
          component: 'readonly', writeMode: 'readonly'}),
        readFieldAccess: (_row, field) => readAccess(field),
        addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
        createChildActionState: () => 'hidden', viewActionState: () => 'enabled',
      })}, {resource: {resourceType: 'service-query', resourceId: 'steps'}})
    } else bindDataSetReadonlyCommandQuery(steps, {resource: {resourceType: 'service-query', resourceId: 'steps'}, guard: () => {}, loadPage: async () => {
      if (resumed) {
        const rows=dispatch.mock.calls.length?[step,prior,successor]:[step,prior]
        return {rows,total:rows.length}
      }
      if (failReadback && outcome === 'readback-failure') throw Error('步骤查询失败')
      return {rows:failReadback && outcome !== 'readback-business' ? [{...step, rowid:'S2'}] : [step],total:1}
    }})
    if (outcome === 'append-input') {
      const list = steps.dataTable?.addView('appendParticipants')
      if (!list) throw Error('加签列表未装配')
      bindDataSetReadonlyCommandQuery(list, {resource: {resourceType: 'service-query', resourceId: 'steps'}, guard: () => {}, loadRows: async () => []})
      for (const tableName of ['AppendStepStates', 'AppendHandleStates']) {
        const resource = {resourceType: 'logical-view', resourceId: tableName}
        const states = ensureDataSetResourceView({dataSet: ds, tableName, resource, columns: [{name: 'rowid', primary: true}]})
        bindDataSetReadonlyCommandQuery(states, {resource, guard: () => {}, loadRows: async () => []})
      }
    }
    const directorySet = DataSet.fromJson({scenarioId: FLOW_MONITOR_SCENARIO_ID, tables: {}})
    const directory = ensureDataSetResourceView({dataSet: directorySet, tableName: 'Base_UserInfo', resource: {resourceType: 'logical-view', resourceId: 'directory'}, columns: [{name: 'rowid', primary: true}, {name: 'UserName'}]})
    directory.queryConfig = {allPages: true, fields: ['rowid', 'UserName']}
    const readDirectory = vi.fn(async () => [{rowid: 'U1', UserName: '张三'}, {rowid: 'U2', UserName: '李四'}])
    bindDataSetReadonlyCommandQuery(directory, {resource: {resourceType: 'logical-view', resourceId: 'directory'}, guard: () => {}, loadRows: readDirectory})
    if (selectPerson) originalDirectoryView = directory
    const payload = {curNode: {rowid: outcome === 'wrong-current' ? 'OTHER' : 'N2', ...(outcome === 'to-creator' ? {AllowToCreator:true} : {}), TYPEID: '1', TITLE: '当前'}, nextNodes: [{...(ending?{TYPEID:'9'}:{}),rowid: 'NEXT-1', title: '正式后续节点', direction: 'forward'}],
      execUser: ending ? [{nodeId:'NEXT-1',minNum:0,maxNum:0,allowChange:'0',userList:null}] : selectPerson ? [{nodeId: 'NEXT-1', minNum: 1, maxNum: 1, allowChange: '1', userList: [{UserId: 'U1', UserName: '张三'}]}] : [],
      ...(outcome === 'back' ? {allowToBackSteps: [{rowid: 'PRIOR', title: '可退回步骤'}]} : {}),
      ...(outcome === 'force-back' || outcome === 'deny-returns' ? {AllowToForceBack: outcome === 'force-back', forceBackNodes: [{rowid: 'TARGET', title: '指定退回目标'}]} : {})}
    const query = vi.fn(async () => payload)
    if (outcome === 'step-refresh-options') query.mockImplementationOnce(async () => {
      await steps.refresh()
      return payload
    })
    bindDataSetReadonlyCommandQuery(view, createFlowRunOptionsBinding({view, client: {getHandleOptionData: query}, guard: () => {}, captureTarget: () => () => {}}))
    const command = ensureDataSetResourceView({dataSet: ds, tableName: 'ApprovalCommand', resource: {resourceType: 'command', resourceId: 'workflow:approval'}, columns: [{name: 'rowid', primary: true}, ...['action', 'flowObjectId', 'stepId', 'flowId', 'busRowid', 'formKey', 'idea', 'nodeId', 'type', 'notifyType'].map(name => ({name})), {name: 'isReturn', type: 'boolean'}, {name: 'nextNode', type: 'array'}]})
    const dispatch = vi.fn(async (_row: Readonly<Record<string, unknown>>, _attempt: (started: boolean) => void) => {if (outcome === 'unknown') throw Error('lost receipt')})
    if (outcome === 'callback-error') callbacks.succeeded.mockRejectedValueOnce(Error('callback refresh failed'))
    bindDataSetCommandSubmit(command, new FlowRunCommandResource({view: command, guard: () => {}, captureTarget: () => () => {}, dispatch}).binding())
    const continuation = ensureDataSetResourceView({dataSet: ds, tableName: 'ApprovalContinuation', resource: {resourceType: 'logical-view', resourceId: 'workflow:approval-continuation'}, columns: [{name: 'id', primary: true}, {name: 'enableNext', type: 'boolean'}]})
    bindDataSetReadonlyCommandQuery(continuation, {resource: {resourceType: 'logical-view', resourceId: 'workflow:approval-continuation'}, guard: () => {}, loadRows: async () => [{id: 'current', enableNext: false}]})
    const appendOptions = ensureDataSetResourceView({dataSet: ds, tableName: 'AppendOptions', resource: {resourceType: 'logical-view', resourceId: 'workflow:append-options'}, columns: [{name: 'id', primary: true}]})
    const readAppendOptions = vi.fn(async () => [])
    bindDataSetReadonlyCommandQuery(appendOptions, {resource: {resourceType: 'logical-view', resourceId: 'workflow:append-options'}, guard: () => {}, loadRows: readAppendOptions})
    originalOptionsView = view
    const originalStubs = {...config.global.stubs}, stubs = {...config.global.stubs}
    for (const key of ['el-table', 'el-table-column', 'el-button']) delete stubs[key]
    config.global.stubs = stubs
    routeState.query.stepid = 'S1'
    const wrapper = mount(withTestPageService(mobile ? mobileInstance().view : Host), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    try {
      await flushPromises()
      const setBusinessKey = (key: string) => {
        businessKey = key
        // 模拟回读期间的独立换绑，不能提前改写命令仍在核对的原工作台行。
        for (const id of [FLOW_WORKBENCH_SCENARIO_ID, FLOW_MONITOR_SCENARIO_ID]) {
          if (outcome === 'readback-business' && id === FLOW_WORKBENCH_SCENARIO_ID) continue
          const row = fixturePageRuntime?.getDataSet(id)?.getView('WFOBJ_FLOW')?.rows[0]
          if (!row) throw Error('流程原实例未装配')
          row['BusTblObjID'] = key
        }
      }
      const verifyReadback = async () => {
        const label = outcome.startsWith('revoke-') ? '撤回已确认' : '审批提交已确认'
        await vi.waitFor(() => expect(wrapper.text()).toContain(label))
        expect(wrapper.text()).toContain('原步骤回读失败')
        expect(wrapper.text()).toContain(outcome === 'readback-business' ? '业务行或步骤已变化' : outcome === 'readback-failure' ? '步骤查询失败' : '指定办理步骤')
        expect(command.hasUnconfirmedSave).toBe(false)
        expect(dispatch).toHaveBeenCalledOnce()
        const callbackCount = callbacks.end.mock.calls.length
        if (outcome === 'readback-switch') {
          routeState.query.stepid = 'S2'
          await flushPromises()
          expect(wrapper.text()).not.toContain(label)
          expect(wrapper.text()).not.toContain('原步骤回读失败')
        } else {
          const retry = async () => {
            wrapper.findComponent({name:'RendererSection'}).vm.$emit('retry')
            await flushPromises()
          }
          await retry()
          expect(wrapper.text()).toContain('原步骤回读失败')
          failReadback = false
          if (outcome === 'readback-business') setBusinessKey('BUS-1')
          await retry()
          expect(wrapper.text()).toContain(label)
          expect(wrapper.text()).toContain('已回读原步骤')
          expect(wrapper.text()).not.toContain('原步骤回读失败')
          expect(steps.rows.map(row => row['rowid'])).toEqual(['S1'])
          expect(reloadRuntime).not.toHaveBeenCalled()
          if (outcome === 'readback') {
            const previous = fixturePageRuntime
            originalOptionsView = undefined
            const reopened = mount(withTestPageService(Host), {global:{plugins:[ElementPlus, Spark.createPlugin()]}})
            try {
              await flushPromises()
              const fresh = fixturePageRuntime?.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
              expect(fixturePageRuntime).not.toBe(previous)
              expect(fresh).not.toBe(ds)
              expect(fresh?.getView(model)?.rows).toMatchObject([{rowid:'S1', WFOBJID:'WF-1'}])
              expect(reopened.text()).not.toContain(label)
              expect(reopened.text()).not.toContain('原步骤回读失败')
            } finally {reopened.unmount()}
          }
        }
        expect(callbacks.end).toHaveBeenCalledTimes(callbackCount)
        expect(dispatch).toHaveBeenCalledOnce()
      }
      if (outcome.startsWith('revoke-')) {
        const revoke = wrapper.findAll('button').find(item => item.text() === '撤回')
        if (!revoke) throw Error('撤回入口缺失')
        const refresh = command.refresh.bind(command)
        const sent = vi.fn()
        if (outcome === 'revoke-refresh') vi.spyOn(command, 'refresh').mockImplementationOnce(async () => {
          await refresh()
          await steps.refresh()
        })
        dispatch.mockImplementationOnce(async (row, attempt) => {
          attempt(false)
          if (outcome === 'revoke-navigation') routeState.reloadBlocked = true
          if (outcome === 'revoke-route') routeState.query.stepid = 'S2'
          if (outcome === 'revoke-command') {
            const get = vi.mocked(ds.getView).getMockImplementation()
            if (!get) throw Error('fixture lookup missing')
            vi.spyOn(ds, 'getView').mockImplementation((name, id) => name === 'ApprovalCommand' ? continuation : get(name, id))
          }
          attempt(true)
          sent(row)
          if (outcome === 'revoke-readback') failReadback = true
          if (outcome === 'revoke-late') routeState.reloadBlocked = true
          if (outcome === 'revoke-unknown') throw Error('lost receipt')
        })
        await revoke.trigger('click'); await flushPromises()
        if (['revoke-refresh', 'revoke-navigation', 'revoke-route', 'revoke-command'].includes(outcome)) {
          expect(sent).not.toHaveBeenCalled()
          expect(command.hasUnconfirmedSave).toBe(false)
          expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
          expect(wrapper.text()).toContain('原撤回目标已变化')
        } else {
          expect(sent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({action:'revoke', flowObjectId:'WF-1', stepId:'S1'}))
          expect(command.hasUnconfirmedSave).toBe(outcome === 'revoke-unknown')
          if (outcome === 'revoke-readback') await verifyReadback()
          if (outcome === 'revoke-late') expect(wrapper.text()).toContain('撤回已确认')
          if (outcome === 'revoke-unknown') {
            expect(wrapper.text()).toContain('审批结果未知')
            await revoke.trigger('click'); await flushPromises()
            expect(dispatch).toHaveBeenCalledOnce()
          }
        }
        expect(callbacks.end).not.toHaveBeenCalled()
        return
      }
      if (outcome.startsWith('append-')) {
        await wrapper.findAll('button').find(item => item.text() === '加签')!.trigger('click')
        await flushPromises()
        const appendDialog = wrapper.findAllComponents(RendererDialog).find(dialog => dialog.props('title') === '追加办理人')
        if (outcome === 'append-hidden-parent') {
          expect(appendDialog?.props('modelValue') ?? false).toBe(false)
          expect(wrapper.text()).toContain('原正式字段不可读')
          return
        }
        expect(appendDialog?.props('modelValue')).toBe(true)
        expect(new DOMWrapper(document.body).text()).toContain('追加参与人')
        const heading = new DOMWrapper(document.body).get('.flow-append-user__node-value')
        expect(heading.text()).toBe(outcome === 'append-input' ? '原步骤标题' : '当前步骤')
        if (outcome !== 'append-input') return
        ensureDataSetStaticInputTable(ds, 'AppendInput', [{name: 'inputId', primary: true}, {name: 'receiveUsers', type: 'array'}])
        const input = ds.getView('AppendInput')!; input.commitMode = 'staged'
        await appendOptions.refresh(); await flushPromises()
        input.replaceRows([{inputId: 'current', receiveUsers: ['U1:张三']}]); input.setCurrentRowById('current'); await flushPromises()
        expect(pageInstance.isDirty).toBe(true)
        expect(wrapper.findAllComponents(RendererDialog).find(dialog => dialog.props('title') === '追加办理人')?.props('closeDisabled')).toBe(true)
        await wrapper.findAll('button').find(item => item.text() === '办理')!.trigger('click'); await flushPromises()
        expect(query).not.toHaveBeenCalled(); expect(input.rows).toHaveLength(1)
        input.replaceRows([]); await flushPromises()
        expect(pageInstance.isDirty).toBe(false)
        expect(wrapper.findAllComponents(RendererDialog).find(dialog => dialog.props('title') === '追加办理人')?.props('closeDisabled')).toBe(false)
        const appendAction = () => {
          const section = wrapper.getComponent(FlowAppendUser).props('toolRules').find(node => node.id === 'appendActions')
          const action = getSparkNodeChildren(section?.children).find(node => node.id === 'openAppendInput')?.props?.['onClick']
          if (typeof action !== 'function') throw Error('缺少本次工具加签动作')
          return action
        }
        const previous = appendAction()
        appendDialog?.vm.$emit('update:modelValue', false); await flushPromises()
        await wrapper.findAll('button').find(item => item.text() === '加签')!.trigger('click'); await flushPromises()
        readAppendOptions.mockClear()
        await previous()
        await flushPromises()
        expect(readAppendOptions).not.toHaveBeenCalled()
        await appendAction()()
        await flushPromises()
        expect(readAppendOptions).toHaveBeenCalledOnce()
        return
      }
      const button = wrapper.findAll('button').find(item => item.text() === '办理')!
      if (outcome === 'identity-conflict') {
        await button.trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('宿主')
        expect(query).not.toHaveBeenCalled()
        expect(callbacks.end).not.toHaveBeenCalled()
        expect(dispatch).not.toHaveBeenCalled()
        return
      }
      if (outcome === 'wrong-current') {
        await button.trigger('click'); await flushPromises()
        expect(wrapper.text()).toContain('接收节点')
        expect(ds.getView('ApprovalInput')?.rows).toEqual([])
        expect(dispatch).not.toHaveBeenCalled()
        return
      }
      if (outcome === 'waiting-missing') {
        await button.trigger('click'); await flushPromises()
        expect(query).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('待办')
        expect(dispatch).not.toHaveBeenCalled()
        return
      }
      if (outcome === 'form-proof-open') {
        formRevision++
        await button.trigger('click')
        await flushPromises()
        expect(query).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('原业务表单')
        return
      }
      if (outcome === 'step-refresh-options') {
        await button.trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('原办理步骤查询已变化')
        expect(wrapper.text()).not.toContain('正式后续节点')
        expect(dispatch).not.toHaveBeenCalled()
      }
      await button.trigger('click')
      await flushPromises()
      const dialog = () => wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '办理流程')
      const approval = () => mobile ? new DOMWrapper(document.body).get('[role="dialog"][aria-label="办理流程"]') : wrapper
      const submit = () => approval().findAll('button').find(item => item.text() === '提交')!
      if (mobile) {
        expect(dialog()?.props('modelValue')).toBe(true)
        expect(dialog()?.props('fullscreen')).toBe(true)
        expect(wrapper.find('textarea').exists()).toBe(false)
        expect(approval().text()).toContain('方向')
        expect(approval().text()).toContain('向前')
      }
      expect(query).toHaveBeenCalledWith({modelId: 'FM-1', stepId: 'S1', busRowId: 'BUS-1', formid: 'F1'})
      expect(approval().text()).toContain('正式后续节点')
      const nodes = wrapper.findAllComponents(RendererTable)
        .find(table => table.props('dataViewKey') === `${FLOW_WORKBENCH_SCENARIO_ID}@ApprovalNodeInput@default`)
      expect(nodes?.text()).toContain('下一节点')
      expect(wrapper.findAllComponents(RendererForm).some(form => form.props('dataViewKey') === `${FLOW_WORKBENCH_SCENARIO_ID}@ApprovalInput@default`)).toBe(true)
      expect(view.rows[0]?.['payload']).toEqual(payload)
      expect(readDirectory).toHaveBeenCalledTimes(selectPerson ? 1 : 0)
      if (selectPerson) ds.getView('ApprovalNodeInput')!.updateEditingValue('NEXT-1', 'ExecUserList', ['U2:李四'])
      if (outcome === 'form-switch') {
        const tabs = wrapper.findComponent(RendererTabs)
        expect(tabs.exists()).toBe(true)
        await tabs.get('#tab-F2').trigger('click'); await flushPromises()
        expect(tabs.props('modelValue')).toBe('F1')
        expect(tabs.get('#tab-F1').attributes('aria-selected')).toBe('true')
        expect(wrapper.text()).toContain('取消原办理参数')
        await wrapper.findAll('button').find(item => item.text() === '关闭')!.trigger('click'); await flushPromises()
        await tabs.get('#tab-F2').trigger('click'); await flushPromises()
        expect(tabs.props('modelValue')).toBe('F2')
        await button.trigger('click'); await flushPromises()
        expect(query).toHaveBeenLastCalledWith(expect.objectContaining({formid: 'F2'}))
        await wrapper.get('textarea').setValue('保留原目标意见')
        routeState.query.wfid = 'WF-OTHER'; await flushPromises()
        await wrapper.findAll('button').find(item => item.text() === '提交')!.trigger('click'); await flushPromises()
        expect(dispatch).not.toHaveBeenCalled()
        expect(callbacks.end).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('目标已变化')
        return
      }
      await approval().get('textarea').setValue('同意')
      if (outcome === 'deny-returns') {
        const labels = approval().findAll('button').map(item => item.text())
        expect(labels).not.toContain('强制退回')
        expect(labels).not.toContain('退回发起人')
        expect(ds.getView('ApprovalForceTargets')?.rows).toEqual([])
        expect(dispatch).not.toHaveBeenCalled()
        return
      }
      const returnActions = {
        back: {label: '普通退回', action: 'back', payload: {name: '返回'}, nodeId: ''},
        'force-back': {label: '强制退回', action: 'forceBack', payload: {name: '强退', targetNode: {rowid: 'TARGET', TITLE: '指定退回目标'}}, nodeId: 'TARGET'},
        'to-creator': {label: '退回发起人', action: 'toCreator', payload: {name: '驳回'}, nodeId: ''},
      }
      if (outcome === 'back' || outcome === 'force-back' || outcome === 'to-creator') {
        const target = returnActions[outcome]
        await approval().findAll('button').find(item => item.text() === target.label)!.trigger('click')
        await vi.waitFor(() => expect(dispatch).toHaveBeenCalledOnce())
        expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({action: target.action, flowObjectId: 'WF-1', stepId: 'S1', idea: '同意', nodeId: target.nodeId}), expect.any(Function))
        expect(callbacks.end).toHaveBeenCalledWith(expect.objectContaining({action: target.payload, opinionText: '同意'}))
        return
      }
      ds.getView('ApprovalInput')!.updateEditingValue('current', 'notifySms', true)
      if (outcome === 'form-proof-gate' || outcome === 'form-proof-sent') {
        const sent = outcome === 'form-proof-sent'
        if (sent) dispatch.mockImplementationOnce(async () => {formRevision++})
        else callbacks.end.mockImplementationOnce(async () => {formRevision++; return true})
        await submit().trigger('click')
        await flushPromises()
        expect(callbacks.end).toHaveBeenCalledOnce()
        expect(dispatch).toHaveBeenCalledTimes(sent ? 1 : 0)
        expect(callbacks.succeeded).not.toHaveBeenCalled()
        expect(callbacks.failed).not.toHaveBeenCalled()
        expect(command.hasUnconfirmedSave).toBe(false)
        expect(approval().text()).toContain(sent ? '审批提交已确认' : '原业务表单')
        if (!sent) expect(ds.getView('ApprovalInput')?.getEditingRow('current')?.['idea']).toBe('同意')
        return
      }
      if (outcome.startsWith('receiver-')) {
        const replacement = vi.fn()
        const sent = outcome === 'receiver-confirmed' || outcome === 'receiver-unknown'
        if (outcome === 'receiver-delete') changeReceiver(outcome, replacement)
        else if (sent) dispatch.mockImplementationOnce(async () => {
          changeReceiver(outcome, replacement)
          if (outcome === 'receiver-unknown') throw Error('lost receipt')
        })
        else callbacks.end.mockImplementationOnce(async () => {changeReceiver(outcome, replacement); return true})
        await submit().trigger('click')
        await flushPromises()
        expect(dispatch).toHaveBeenCalledTimes(sent ? 1 : 0)
        expect(replacement).not.toHaveBeenCalled()
        expect(callbacks.failed).not.toHaveBeenCalled()
        expect(callbacks.succeeded).not.toHaveBeenCalled()
        expect(command.hasUnconfirmedSave).toBe(outcome === 'receiver-unknown')
        if (sent) expect(wrapper.text()).toContain(outcome === 'receiver-unknown' ? '审批结果未知' : '审批提交已确认')
        else {
          expect(approval().text()).toContain('业务表单')
          expect(ds.getView('ApprovalInput')?.getEditingRow('current')?.['idea']).toBe('同意')
        }
        return
      }
      if (outcome.startsWith('form-instance-')) {
        if (outcome === 'form-instance-missing') {
          replaceForm(true)
          await submit().trigger('click')
          await flushPromises()
          expect(approval().text()).toContain('业务表单尚未就绪')
          expect(dispatch).not.toHaveBeenCalled()
          expect(callbacks.end).not.toHaveBeenCalled()
          replaceForm()
          await submit().trigger('click')
          await vi.waitFor(() => expect(callbacks.succeeded).toHaveBeenCalledOnce())
          expect(dispatch).toHaveBeenCalledOnce()
          return
        }
        if (outcome === 'form-instance-gate') callbacks.end.mockImplementationOnce(async () => {replaceForm(); return true})
        else dispatch.mockImplementationOnce(async () => {
          replaceForm()
          if (outcome === 'form-instance-unknown') throw Error('lost receipt')
        })
        await submit().trigger('click')
        await flushPromises()
        expect(callbacks.succeeded).not.toHaveBeenCalled()
        expect(callbacks.failed).not.toHaveBeenCalled()
        expect(dispatch).toHaveBeenCalledTimes(outcome === 'form-instance-gate' ? 0 : 1)
        expect(command.hasUnconfirmedSave).toBe(outcome === 'form-instance-unknown')
        if (outcome === 'form-instance-gate') {
          expect(approval().text()).toContain('业务表单实例已变化')
          expect(ds.getView('ApprovalInput')?.getEditingRow('current')?.['idea']).toBe('同意')
        } else expect(wrapper.text()).toContain(outcome === 'form-instance-unknown' ? '审批结果未知' : '审批提交已确认')
        return
      }
      if (outcome === 'waiting-refresh') {
        await waiting.refresh()
        await submit().trigger('click'); await flushPromises()
        expect(dispatch).not.toHaveBeenCalled()
        expect(callbacks.end).not.toHaveBeenCalled()
        expect(approval().text()).toContain('待办')
        return
      }
      if (outcome === 'step-refresh') {
        await steps.refresh()
        await submit().trigger('click')
        await flushPromises()
        expect(dispatch).not.toHaveBeenCalled()
        expect(callbacks.end).not.toHaveBeenCalled()
        expect(approval().text()).toContain('原办理步骤查询已变化')
        expect(ds.getView('ApprovalInput')?.getEditingRow('current')?.['idea']).toBe('同意')
        await approval().findAll('button').find(item => item.text() === '关闭')!.trigger('click')
        await flushPromises()
        await button.trigger('click')
        await flushPromises()
        expect(query).toHaveBeenCalledTimes(2)
        expect(approval().text()).toContain('正式后续节点')
        expect(approval().text()).not.toContain('原办理步骤查询已变化')
        return
      }
      if (requiredForm) {
        await submit().trigger('click'); await flushPromises()
        if (requiredForm === 'pre-save-ok') {
          expect(dispatch).toHaveBeenCalledOnce()
          expect(callbacks.succeeded).toHaveBeenCalledOnce()
        } else {
          expect(dispatch).not.toHaveBeenCalled()
          expect(callbacks.succeeded).not.toHaveBeenCalled()
          expect(approval().text()).toContain('表单保存')
          expect(command.hasUnconfirmedSave).toBe(false)
          expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
          expect(ds.getView('ApprovalInput')?.getEditingRow('current')?.['idea']).toBe('同意')
        }
        return
      }
      callbacks.end.mockResolvedValueOnce(false)
      await submit().trigger('click'); await flushPromises()
      expect(dispatch).not.toHaveBeenCalled()
      expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(ds.getView('ApprovalInput')?.getEditingRow('current')?.['idea']).toBe('同意')
      if (outcome === 'command-replaced') {
        const get = vi.mocked(ds.getView).getMockImplementation()
        if (!get) throw Error('fixture lookup missing')
        const replacement = ensureDataSetResourceView({dataSet:ds, tableName:'ReplacementCommand', resource:{resourceType:'command', resourceId:'workflow:approval'}, columns:[{name:'rowid', primary:true}]})
        const refresh = vi.spyOn(replacement, 'refresh')
        callbacks.end.mockImplementationOnce(async () => {
          vi.spyOn(ds, 'getView').mockImplementation((name, id) => name === 'ApprovalCommand' ? replacement : get(name, id))
          return true
        })
        await submit().trigger('click'); await flushPromises()
        expect(dispatch).not.toHaveBeenCalled()
        expect(callbacks.failed).not.toHaveBeenCalled()
        expect(refresh).not.toHaveBeenCalled()
        expect(approval().text()).toContain('原审批命令视图已变化')
        return
      }
      if (outcome === 'failure-wait') {
        let release = () => {}
        const pending = new Promise<void>(resolve => {release = resolve})
        dispatch.mockImplementationOnce(async (_row, attempt) => {attempt(false); throw Error('审批提交被拦截')})
        callbacks.failed.mockImplementationOnce(() => pending)
        await submit().trigger('click'); await flushPromises()
        expect(callbacks.failed).toHaveBeenCalledOnce()
        try {
          expect(command.hasUnconfirmedSave).toBe(false)
          await submit().trigger('click'); await flushPromises()
          expect(dispatch).toHaveBeenCalledOnce()
          expect(callbacks.succeeded).not.toHaveBeenCalled()
        } finally {release()}
        await flushPromises()
        expect(approval().text()).toContain('审批提交被拦截')
        expect(ds.getView('ApprovalInput')?.getEditingRow('current')?.['idea']).toBe('同意')
        await submit().trigger('click'); await flushPromises()
        expect(dispatch).toHaveBeenCalledTimes(2)
        expect(callbacks.succeeded).toHaveBeenCalledOnce()
        expect(callbacks.failed).toHaveBeenCalledOnce()
        return
      }
      if (outcome === 'business-error') {
        callbacks.end.mockRejectedValueOnce(Error('business validation failed'))
        await wrapper.findAll('button').find(item => item.text() === '提交')!.trigger('click'); await flushPromises()
        expect(dispatch).not.toHaveBeenCalled()
        expect(callbacks.failed).not.toHaveBeenCalled()
        expect(command.dirtyTracking.hasPendingChanges()).toBe(false)
        expect(wrapper.text()).toContain('business validation failed')
      }
      if (outcome.startsWith('readback')) dispatch.mockImplementationOnce(async () => {
        failReadback = true
        if (outcome === 'readback-business') setBusinessKey('BUS-2')
      })
      const priorChecks = callbacks.end.mock.calls.length
      if (outcome.startsWith('handoff')) dispatch.mockImplementationOnce(async () => {
        if (outcome === 'handoff-changed') waitingRows[0] = {...waitingRows[0]!, rowid:'OTHER'}
        else if (outcome !== 'handoff-pending') waitingRows.splice(0)
      })
      callbacks.end.mockResolvedValue(true)
      await vi.waitFor(() => expect(submit()?.attributes('disabled')).toBeUndefined())
      await submit().trigger('click')
      // 先让提交前的业务校验和确认回调完成，避免把本轮渲染耗时计入派发等待。
      await flushPromises()
      await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1))
      expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({idea: '同意', notifyType: '0', nextNode: [{NodeId: 'NEXT-1', ExecUserList: selectPerson ? ['U2:李四'] : []}]}), expect.any(Function))
      if (outcome.startsWith('readback')) {await verifyReadback(); return}
      if (outcome.startsWith('handoff')) {
        await flushPromises()
        expect(readSuccessors).toHaveBeenCalledOnce()
        expect(successors.queryContext).toMatchObject({wfid:'WF-1', stepId:'S1', currentUserId:'U1'})
        if(resumed){
          expect(wrapper.text()).toContain('提交前已可见的后继 PRIOR')
          expect(wrapper.text()).not.toContain('同一接收人存在多条后继')
          if(outcome==='handoff-resumed-late'){
            expect(wrapper.text()).toContain('暂无可核对的后继步骤')
            nextDecision='arrived'
            await wrapper.findAll('button').find(item=>item.text()==='核验原办理结果')!.trigger('click')
          }
          await vi.waitFor(()=>expect(wrapper.text()).toContain('所选第 1 人对应步骤 S2（指定接收人已办理）'))
          expect(wrapper.text()).toContain('所选节点可见后继：NEXT-1（1 条）')
          expect(wrapper.text()).not.toContain('同一接收人存在多条后继')
          expect(dispatch).toHaveBeenCalledOnce()
          return
        }
        if(ending){
          if(outcome==='handoff-end-revoked') {
            expect(wrapper.text()).toContain('结束步骤 S2 已普通撤回')
            expect(wrapper.text()).toContain('原流程实例仍在运行')
            expect(wrapper.text()).not.toContain('已核结束步骤')
            expect(dispatch).toHaveBeenCalledOnce()
            return
          }
          if(outcome!=='handoff-end') {
            expect(wrapper.text()).toContain('结束记录缺失、冲突或无法核对')
            expect(wrapper.text()).not.toContain('已核结束步骤')
            if(outcome==='handoff-end-hidden'){
              nextDecision='arrived'
              await wrapper.findAll('button').find(item=>item.text()==='核验原办理结果')!.trigger('click')
              await vi.waitFor(()=>expect(wrapper.text()).toContain('已核结束步骤 S2'))
              expect(dispatch).toHaveBeenCalledOnce()
            }
            return
          }
          expect(wrapper.text()).toContain('已核结束步骤 S2')
          expect(wrapper.text()).toContain('原流程实例仍在运行')
          nextDecision='replaced'
          await wrapper.findAll('button').find(item=>item.text()==='核验原办理结果')!.trigger('click')
          await flushPromises()
          expect(wrapper.text()).not.toContain('已核结束步骤')
          expect(wrapper.text()).toContain('后继复查失败')
          const verify=()=>wrapper.findAll('button').find(item=>item.text()==='核验原办理结果')!
          nextDecision='arrived'
          await verify().trigger('click')
          await vi.waitFor(()=>expect(wrapper.text()).toContain('原流程实例已结束'))
          nextDecision='revoked'
          await verify().trigger('click')
          await vi.waitFor(()=>expect(wrapper.text()).toContain('后继复查失败'))
          expect(wrapper.text()).not.toContain('原流程实例已结束')
          expect(dispatch).toHaveBeenCalledTimes(1)
          return
        }
        if (outcome==='handoff-outcomes') {
          for (const item of ['S2（被抢签）','S3（已驳回）','S4（尚未办结）','S5（执行情况待核）','S6（已普通撤回）']) expect(wrapper.text()).toContain(item)
          expect(wrapper.text()).not.toContain('OTHER-PERSON')
          expect(wrapper.text()).toContain('不能确认本次决定的有效次数')
          expect(dispatch).toHaveBeenCalledOnce()
          return
        }
        if (outcome==='handoff-repeated') expect(wrapper.text()).toContain('同一接收人存在多条后继')
        if (!['handoff','handoff-empty','handoff-sibling','handoff-pending','handoff-repeated'].includes(outcome)) {
          expect(wrapper.text()).toContain('审批提交已确认')
          expect(wrapper.text()).toContain('原步骤回读失败')
          expect(wrapper.text()).not.toContain('本人发送的直接后继')
          mismatch = false
          if (outcome==='handoff-instance') setBusinessKey('BUS-1')
          waitingRows.splice(0)
          wrapper.findComponent({name:'RendererSection'}).vm.$emit('retry')
          await flushPromises()
          expect(readSuccessors).toHaveBeenCalledTimes(2)
        }
        expect(wrapper.text()).toContain(outcome === 'handoff-pending' ? '本人原待办仍可见' : '本次未查到本人原待办')
        expect(wrapper.text()).toContain(outcome === 'handoff-empty' ? '本次未查到关联后继' : '本人发送的直接后继可见 2 条')
        if (outcome === 'handoff-sibling') expect(wrapper.text()).toContain('另有其他节点可见后继：OTHER（2 条）')
        expect(wrapper.text()).toContain(['handoff-empty','handoff-sibling'].includes(outcome)
          ? '所选节点暂无可见后继：NEXT-1' : '所选节点可见后继：NEXT-1（2 条）')
        if(outcome==='handoff'){
          expect(wrapper.text()).toContain('原步骤由指定接收人办理，执行人 U1')
          expect(wrapper.text()).toContain('NEXT-1 所选第 1 人对应步骤 S2（指定接收人已办理）')
          expect(wrapper.text()).toContain('所选节点另有其他接收人的步骤 S3')
          expect(wrapper.text()).toContain('可见后继与原选择冲突')
          expect(wrapper.text()).not.toContain('对应步骤 S2、S3')
          const verify=()=>wrapper.findAll('button').find(item=>item.text()==='核验原办理结果')!
          nextDecision='reassigned'
          await verify().trigger('click')
          await vi.waitFor(()=>expect(wrapper.text()).toContain('审批提交已确认，后继复查失败'))
          expect(wrapper.text()).not.toContain('同一接收人存在多条后继')
          nextDecision='arrived'
          await verify().trigger('click')
          await vi.waitFor(()=>expect(wrapper.text()).toContain('NEXT-1 所选第 1 人对应步骤 S2（已驳回）'))
          expect(wrapper.text()).not.toContain('S2（指定接收人已办理）')
          nextDecision='revoked'
          await verify().trigger('click')
          await vi.waitFor(()=>expect(wrapper.text()).toContain('审批提交已确认，后继复查失败'))
          expect(wrapper.text()).not.toContain('S2（已驳回）')
          nextDecision='arrived'
          await verify().trigger('click')
          await vi.waitFor(()=>expect(wrapper.text()).toContain('NEXT-1 所选第 1 人对应步骤 S2（已驳回）'))
          expect(readSuccessors).toHaveBeenCalledTimes(5)
        }
        expect(wrapper.text()).not.toContain('已接收')
        expect(dispatch).toHaveBeenCalledOnce()
        expect(callbacks.end).toHaveBeenCalledTimes(priorChecks + 1)
        return
      }
      if (outcome === 'unknown') {
        expect(command.hasUnconfirmedSave).toBe(true)
        expect(runtimeOptions.mock.lastCall?.[0].preserveRuntime()).toBe(true)
        expect(wrapper.findAllComponents(RendererDialog).find(dialog => dialog.props('title') === '追加办理人')?.props('closeDisabled')).toBe(true)
        expect(approval().text()).toContain('审批结果未知')
        expect(ds.getView('ApprovalInput')?.getEditingRow('current')?.['idea']).toBe('同意')
        expect(callbacks.succeeded).not.toHaveBeenCalled()
        expect(callbacks.failed).not.toHaveBeenCalled()
        if (mobile) {
          expect(dialog()?.props('closeDisabled')).toBe(true)
          dialog()?.vm.$emit('update:modelValue', false); await flushPromises()
          expect(dialog()?.props('modelValue')).toBe(true)
          const verify = async () => {
            await approval().findAll('button').find(item => item.text() === '核验原办理结果')!.trigger('click')
            await flushPromises()
          }
          const batch = ds.saveJournal.batchId
          if (unknownChange) {
            nextDecision = unknownChange
            await verify()
            expect(approval().text()).not.toContain('S2')
            expect(approval().text()).toContain('原命令结果仍待核验，禁止重发')
            expect(readSuccessors).not.toHaveBeenCalled()
            expect(command.hasUnconfirmedSave).toBe(true)
            expect(ds.saveJournal.batchId).toBe(batch)
            expect(dispatch).toHaveBeenCalledOnce()
            nextDecision = 'original'
          }
          await verify()
          expect(ds.saveJournal.batchId).toBe(batch)
          expect(approval().text()).not.toContain('原流程实例仍在运行')
          await vi.waitFor(()=>expect(approval().text()).toContain('原步骤已被抢签，执行人 U2'))
          expect(approval().text()).toContain('原命令结果仍待核验，禁止重发')
          expect(approval().text()).toContain('NEXT-1 未指定人员的分支可见步骤 S2（指定接收人已办理）')
          expect(readSuccessors).toHaveBeenCalledOnce()
          expect(decision.queryContext).toEqual({wfid:'WF-1',stepId:'S1',currentUserId:'U1'})
          expect(command.hasUnconfirmedSave).toBe(true)
        } else {
          await wrapper.findAll('button').find(item => item.text() === '关闭')!.trigger('click'); await flushPromises()
        }
        expect(approval().find('textarea').exists()).toBe(true)
        await submit().trigger('click'); await flushPromises()
        expect(dispatch).toHaveBeenCalledTimes(1)
        return
      }
      if (outcome === 'callback-error') {
        expect(wrapper.text()).toContain('审批提交已确认')
        expect(wrapper.find('textarea').exists()).toBe(false)
        const beforeRepeat = callbacks.end.mock.calls.length
        await button.trigger('click'); await flushPromises()
        await wrapper.findAll('button').find(item => item.text() === '提交')!.trigger('click'); await flushPromises()
        expect(callbacks.end).toHaveBeenCalledTimes(beforeRepeat)
        expect(dispatch).toHaveBeenCalledTimes(1)
      }
      expect(callbacks.succeeded).toHaveBeenCalledTimes(1)
      if (mobile) expect(dialog()?.props('modelValue') ?? false).toBe(false)
      expect(callbacks.failed).not.toHaveBeenCalled()
      expect(callbacks.end).toHaveBeenCalledWith(expect.objectContaining({action: {name: '提交', nodes: [{nodeId: 'NEXT-1', title: '正式后续节点', direction: 'forward', selectedUsers: selectPerson ? ['U2:李四'] : []}]}, currentNode: expect.objectContaining({rowid: 'N2'}), opinionText: '同意'}))
      expect(wrapper.findAll('button').find(item => item.text() === '办理')!.attributes('disabled')).toBeUndefined()
    } finally {wrapper.unmount(); originalOptionsView = undefined; originalDirectoryView = undefined; config.global.stubs = originalStubs; ds.destroy(); directorySet.destroy()}
  })
  it('retains the actual unknown DataSet command when the system page is closed', async () => {
    const ds = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
    const view = ensureDataSetResourceView({dataSet: ds, tableName: 'ApprovalCommand', resource: {resourceType: 'command', resourceId: 'workflow:approval'}, columns: [{name: 'rowid', primary: true}, {name: 'action'}, {name: 'flowObjectId'}, {name: 'stepId'}]})
    const dispatch = vi.fn(async () => {throw Error('lost receipt')})
    bindDataSetCommandSubmit(view, new FlowRunCommandResource({view, guard: () => {}, captureTarget: () => () => {}, dispatch}).binding())
    originalCommandView = view
    const wrapper = mount(defineComponent({setup: () => () => h(withTestPageService(Host))}), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    try {
      await flushPromises()
      await view.refresh()
      await view.addRow({action: 'submit', flowObjectId: 'WF-1', stepId: 'S1'})
      await expect(ds.saveChanges()).rejects.toThrow()
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(() => pagePool.close(pageInstance.instanceId)).toThrow('待核验')
      expect(view.destroyed).toBe(false)
      expect(dispatch).toHaveBeenCalledTimes(1)
      originalCommandView = undefined
      const second = pagePool.get({...fixtureRouter.currentRoute.value, path: '/second'}, {scope: 'application', nodeId: 'second', pageId: 'second', path: '/second', title: '另一个办理页', component: RawHost, explicitQuery: {}})
      const secondWrapper = mount(defineComponent({setup: () => () => h(withTestPageService(second.view))}), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
      try {
        await flushPromises()
        expect(second.isDirty).toBe(false)
        expect(pagePool.close(second.instanceId)).toBe(true)
        expect(() => pagePool.close(pageInstance.instanceId)).toThrow('待核验')
      } finally {secondWrapper.unmount()}
    } finally {wrapper.unmount(); originalCommandView = undefined; ds.destroy()}
  })
  it('blocks releasing the real system-page instance while its original command is unknown', async () => {
    const wrapper = mount(defineComponent({setup: () => () => h(withTestPageService(Host))}), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await flushPromises()
    approvalState.hasUnconfirmedSave = true
    expect(() => pagePool.assertClean()).toThrow('待核验')
    expect(() => pagePool.close(pageInstance.instanceId)).toThrow('待核验')
    wrapper.findComponent({name: 'RendererSection'}).vm.$emit('retry')
    await flushPromises()
    expect(reloadRuntime).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('原审批命令')
    approvalState.hasUnconfirmedSave = false
    expect(() => pagePool.assertClean()).not.toThrow()
  })
  it('stops an outstanding query after the page is unmounted', async () => {
    delayFirstQuery = true
    const wrapper = mount(defineComponent({setup: () => () => h(withTestPageService(Host))}), {
      global: {plugins: [ElementPlus, Spark.createPlugin()]},
    })
    await flushPromises()
    wrapper.unmount()
    const readsBeforeRelease = instanceReads
    releaseOldQuery?.()
    await flushPromises()
    expect(instanceReads).toBe(readsBeforeRelease)
  })

  it('does not let a late old query replace the newer rejected step', async () => {
    delayFirstQuery = true
    const wrapper = mount(defineComponent({setup: () => () => h(withTestPageService(Host))}), {
      global: {plugins: [ElementPlus, Spark.createPlugin()]},
    })
    wrappers.push(wrapper)
    await flushPromises()
    routeState.query.stepid = 'missing'
    await flushPromises()
    expect(wrapper.text()).toContain('指定办理步骤')
    const readsBeforeRelease = instanceReads
    releaseOldQuery?.()
    await flushPromises()
    expect(instanceReads).toBe(readsBeforeRelease)
    expect(wrapper.text()).not.toContain('未查询到业务页签')
  })

  it('rejects a duplicate instance reference before reading the instance', async () => {
    const before = instanceReads
    Object.assign(routeState.query, {wfid: ['WF-1', 'WF-2']})
    const wrapper = mount(withTestPageService(Host), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
    wrappers.push(wrapper)
    await flushPromises()
    expect(wrapper.text()).toContain('wfid')
    expect(instanceReads).toBe(before)
    routeState.query.wfid = 'WF-1'
    await flushPromises()
    expect(wrapper.text()).toContain('流程图')
  })

  it('loads instance title and header actions', async () => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(withTestPageService(Host)),
    }), {
      attachTo: document.body,
      global: {plugins: [ElementPlus, Spark.createPlugin()]},
    })
    wrappers.push(wrapper)
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('实例')
    expect(wrapper.text()).toContain('流程图')
    expect(wrapper.text()).toContain('加签')
    expect(wrapper.text()).toContain('撤回')
    expect(wrapper.text()).toContain('核验原办理结果')
    expect(JSON.parse(wrapper.find('[data-testid="biz-route"]').text())).toEqual({
      flowid: 'FM-1', flowobjid: 'WF-1', stepid: '', workFormId: 'F1', pageParam: 'rowid=BUS-9', busRowid: 'BUS-1',
    })
    routeState.query.stepid = 'missing-step'
    await flushPromises()
    expect(wrapper.text()).toContain('指定办理步骤不在本次实例正式查询结果中')
  })
})

it.each(['desktop', 'mobile'])('withdraws the open %s chart on same-key history refresh and reopens it', async mode => {
  const workbench = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
  historyFixtureDataSet = workbench
  const wrapper = mount(withTestPageService(mode === 'mobile' ? mobileInstance().view : Host), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
  wrappers.push(wrapper)
  await flushPromises()
  const open = async () => {
    await wrapper.findAll('button').find(button => button.text() === '流程图')!.trigger('click')
    await flushPromises()
    expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(true)
    expect(new DOMWrapper(document.body).get('[role="dialog"][aria-label="流程图"]').text()).toContain('历史执行路径尚未核实')
  }
  await open()
  const steps = workbench.getView('WFOBJ_FLOW_RELATIONLINE_STEP')!
  await steps.refresh()
  await flushPromises()
  expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(false)
  expect(new DOMWrapper(document.body).get('[role="dialog"][aria-label="流程图"]').text()).toContain('请重新读取流程图')
  expect(new DOMWrapper(document.body).get('[role="dialog"][aria-label="流程图"]').text()).not.toContain('历史执行路径尚未核实')
  wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '流程图')!.vm.$emit('update:modelValue', false)
  await flushPromises()
  await open()
})

it.each(['success', 'failure'])('ignores a closed chart request returning late with %s', async mode => {
  const workbench = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
  historyFixtureDataSet = workbench
  const wrapper = mount(withTestPageService(Host), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
  wrappers.push(wrapper)
  await flushPromises()
  const steps = workbench.getView('WFOBJ_FLOW_RELATIONLINE_STEP')!
  let release!: () => void
  const pending = new Promise<void>(resolve => {release = resolve})
  const refresh = steps.refresh.bind(steps)
  vi.spyOn(steps, 'refresh').mockImplementationOnce(async () => {
    const result = await refresh()
    await pending
    if (mode === 'failure') throw Error('旧图失败')
    return result
  })
  const open = async () => {
    await wrapper.findAll('button').find(button => button.text() === '流程图')!.trigger('click')
    await flushPromises()
  }
  const nodes = vi.spyOn(designDataSet.getView('WFM_FLOW_NODE')!, 'refresh')
  await open()
  expect(nodes).not.toHaveBeenCalled()
  wrapper.findAllComponents(RendererDialog).find(item => item.props('title') === '流程图')!.vm.$emit('update:modelValue', false)
  await flushPromises()
  await open()
  expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(true)
  release()
  await flushPromises()
  expect(nodes).toHaveBeenCalledTimes(1)
  expect(new DOMWrapper(document.body).text()).not.toContain('旧图失败')
  expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(true)
})

let requiredForm = ''
function exposedForm() {
  const events = {flowSubmitSucceeded: callbacks.succeeded, flowSubmitFailed: callbacks.failed}
  if (!requiredForm) return {...events, flowSubmitEnd: callbacks.end}
  if (requiredForm === 'pre-save-missing') return {...events, flowSaveRequired:true}
  let checks = 0
  return {...events, flowSaveRequired:true, flowSubmitEnd:async () =>
    requiredForm === 'pre-save-unknown' ? undefined : () => requiredForm === 'pre-save-ok' || ++checks === 1}
}