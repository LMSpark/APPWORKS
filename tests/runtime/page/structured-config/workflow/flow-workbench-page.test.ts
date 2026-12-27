import {expect, it, vi} from 'vitest'
import {config, flushPromises, mount} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {DataSet, bindDataSetReadonlyCommandQuery} from '@spark-appworks/spark-data'
import {Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {createDynamicRouter} from '@spark-appworks/spark-app'
import {getSystemPageIdentityCompanions} from '@/registries/vue-page-registry'
import * as scenarioLoader from '@/platform-adapters/data-space/runtime'
import * as lowcode from '@/platform-adapters/lowcode-http'
import {buildFlowRunDetailRoute, buildFlowRunPageRoute, FLOW_MONITOR_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID} from '@/platform-adapters/resources/system/workflow/manage'
import MobileTodo from '@/views/features/workflow/flow-workbench/ui/flow-workbench-todo-mobile.vue'
import FlowWorkbenchTodoPanel from '@/views/features/workflow/flow-workbench/ui/flow-workbench-todo-panel.vue'
import {captureFlowWorkbenchRoute} from '@/platform-adapters/resources/system/workflow/manage/flow-workbench/flow-workbench-row'
import {withTestPageService} from '../../../../support/helpers/page-service-host'

it.each(['pending-duplicate','pending-alias','pending-detail','pending-other','pending-switch','pending-context','pending-step','mobile-other','processed-other','processed-model','processed-switch','shared-other','started-other','pending', 'processed', 'shared', 'started', 'mobile', 'mobile-missing', 'mobile-ambiguous', 'mobile-companion', 'conflict'] as const)('opens the original process from the configured %s tab', async variant => {
  const negative = variant.endsWith('-other') || variant.endsWith('-switch') || ['pending-context','pending-step','processed-model','pending-duplicate','pending-alias'].includes(variant)
  const tab = negative ? variant.split('-')[0] ?? '' : variant
  const owner = variant.endsWith('-other') ? 'U2' : 'U1'
  const scene = FLOW_WORKBENCH_SCENARIO_ID
  const mobile = tab.startsWith('mobile')
  const ownNode = mobile && tab !== 'mobile-companion'
  const todoPath = '/features/workflow/flow-workbench/ui/flow-workbench-todo-mobile'
  const runPath = '/features/workflow/flow-runtime/run-page/ui/flow-run-page-mobile'
  const assemble = () => {
    const ds = DataSet.fromJson({scenarioId: scene, tables: {
      WFOBJ_FLOW_Waiting: {resourceId: 'waiting', resourceType: 'logical-view',
        columns: ['rowid', 'wfid', 'WFOBJID', 'FlowID', 'StepID', 'NodeName', 'UserName', 'UserID'].map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'})),
        views: {default: {autoLoad: false}, workbenchPending: {autoLoad: false, queryConfig: {pagination: 'none', autoQuery: false}}}},
      WFOBJ_FLOW_RELATIONLINE_STEP: {resourceId: 'steps', resourceType: 'logical-view',
        columns: ['rowid', 'WFOBJID', 'FlowID', 'WFMID', 'SendUserId', 'ReceiveUserId', 'description'].map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'})),
        views: {default: {autoLoad: false}, workbenchProcessed: {autoLoad: false}, workbenchShared: {autoLoad: false}}},
      WFOBJ_FLOW: {resourceId: 'started', resourceType: 'logical-view',
        columns: ['rowid', 'WFMID', 'createuser', 'TITLE'].map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'})),
        views: {default: {autoLoad: false}, workbenchStarted: {autoLoad: false}}},
    }})
    const bindings = [
      ['WFOBJ_FLOW_Waiting', 'workbenchPending', 'waiting', {rowid: 'R1', wfid: 'WF1', WFOBJID: tab === 'conflict' ? 'WF2' : 'WF1', FlowID: 'DEF1', StepID: variant === 'pending-step' ? ' STEP1 ' : 'STEP1', UserID: tab === 'pending' || mobile ? owner : 'U1', NodeName: '办理节点'}],
      ['WFOBJ_FLOW_RELATIONLINE_STEP', 'workbenchProcessed', 'steps', {rowid: 'R2', WFOBJID: 'WF2', FlowID: 'DEF2', WFMID: variant === 'processed-model' ? 'OTHER' : 'DEF2', SendUserId: owner, description: '已处理流程'}],
      ['WFOBJ_FLOW_RELATIONLINE_STEP', 'workbenchShared', 'steps', {rowid: 'R3', WFOBJID: 'WF3', FlowID: 'DEF3', WFMID:'DEF3', ReceiveUserId: owner, description: '传阅流程'}],
      ['WFOBJ_FLOW', 'workbenchStarted', 'started', {rowid: 'WF4', WFMID: 'DEF4', createuser:owner, TITLE: '发起流程'}],
    ] as const
    const instance=ds.getView('WFOBJ_FLOW','default')!
    bindDataSetReadonlyCommandQuery(instance,{resource:{resourceType:'logical-view',resourceId:'started'},guard:()=>{},
      loadRows:async()=>instance.queryContext['rowid']==='WF2'?[{rowid:'WF2',WFMID:'DEF2'}]:[{rowid:'WF3',WFMID:'DEF3'}]})
    for (const [model, view, resourceId, row] of bindings) {
      bindDataSetReadonlyCommandQuery(ds.getView(model, view)!, {resource: {resourceType: 'logical-view', resourceId}, guard: () => {}, loadRows: async () =>
        variant === 'pending-duplicate' && view === 'workbenchPending' ? [{...row},{...row,rowid:'R9',StepID:'STEP9'}] :
          (variant==='processed'||variant==='shared')&&resourceId==='steps'
            ? [Object.fromEntries(Object.entries(row).filter(([name])=>name!=='FlowID'&&name!=='WFMID'))] : [{...row}]})
    }
    return ds
  }
  const loaded: DataSet[] = []
  const loader = vi.spyOn(scenarioLoader, 'loadLowcodeRuntimeScenario').mockImplementation(async () => {
    const ds = assemble()
    loaded.push(ds)
    return ds
  })
  const principal = vi.spyOn(lowcode, 'readLowcodePrincipal').mockReturnValue({userId: 'U1'} as ReturnType<typeof lowcode.readLowcodePrincipal>)
  const companion = getSystemPageIdentityCompanions().find(item => item.path.endsWith('/flow-workbench-todo-panel'))
  if (!companion) throw new Error('缺少流程待办伴随登记')
  const path = `/apps/APP${mobile ? todoPath : companion.path}`
  const index = ['pending', 'processed', 'shared', 'started'].indexOf(tab) + 1
  const target = tab === 'pending-detail' ? buildFlowRunDetailRoute({wfid:'WF1', flowid:'DEF1', stepid:'STEP1'}, {projectId:'APP'})
    : tab === 'pending' || mobile || tab === 'conflict'
    ? buildFlowRunPageRoute({wfid: 'WF1', flowid: 'DEF1', stepid: 'STEP1'}, {projectId: 'APP'})
    : buildFlowRunDetailRoute({wfid: `WF${index}`, flowid: `DEF${index}`, ...(tab === 'started' ? {} : {stepid:`R${index}`})}, {projectId: 'APP'})
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path: target.path, component: {template: '<div>办理目标</div>'}},
  ]})
  const push = vi.spyOn(router, 'push')
  const monitor = {template: '<main>监控宿主</main>'}
  const dynamic = createDynamicRouter({
    router, pageComponent: monitor, applicationPathPrefix: '/apps/:projectId',
    componentMap: {[companion.path]: FlowWorkbenchTodoPanel, [companion.hostPath]: monitor, [todoPath]: MobileTodo, [runPath]: monitor},
    systemPageIdentityCompanions: [tab === 'mobile-companion' ? {...companion, path: todoPath} : companion],
    loadNavigation: async () => ({id: 'ROOT', projectId: 'APP', title: 'APP', childPlacement: 'header',
      items: [{id: FLOW_MONITOR_SCENARIO_ID, title: '流程监控', itemKind: 'system-page',
        path: companion.hostPath, blueprintScenarioId: FLOW_MONITOR_SCENARIO_ID},
        ...(ownNode ? [{id:'TODO', title:'移动待办', itemKind:'system-page' as const, path:todoPath, blueprintScenarioId:scene}] : []),
        ...(mobile && tab !== 'mobile-missing' ? (tab === 'mobile-ambiguous' ? ['RUN','RUN2'] : ['RUN']).map(id => ({
          id, title:'移动办理', itemKind:'system-page' as const, path:runPath, blueprintScenarioId:FLOW_MONITOR_SCENARIO_ID,
        })) : [])]}),
  })
  await dynamic.registerRoutes()
  await router.push(path)
  push.mockClear()
  expect(router.currentRoute.value.meta).toMatchObject(ownNode ? {nodeId:'TODO', blueprintScenarioId:scene} : {
    nodeId: FLOW_MONITOR_SCENARIO_ID, blueprintScenarioId: FLOW_MONITOR_SCENARIO_ID, companionScenarioId: scene,
  })
  registerAllRenderers()
  const originalStubs = config.global.stubs
  const stubs = {...originalStubs}
  for (const name of ['SparkComponentRenderer', 'spark-component-renderer', 'el-table', 'el-table-column', 'el-button']) delete stubs[name]
  config.global.stubs = stubs
  const wrapper = mount(withTestPageService(RouterView, router), {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  try {
    const run = () => wrapper.findAll('button').find(button => button.text() === '办理')
    await vi.waitFor(() => expect(run(), wrapper.text()).toBeDefined())
    expect(loaded[0]?.getView('WFOBJ_FLOW_Waiting', 'workbenchPending')?.queryContext['currentUserId']).toBe('U1')
    if (tab === 'pending-detail') {
      const source = loaded[0]?.getView('WFOBJ_FLOW_Waiting','workbenchPending'), row = source?.rows[0]
      if (!source || !row) throw Error('缺少原待办行')
      const proof = captureFlowWorkbenchRoute(source, row, 'pending')
      const access = source.fieldAccess.bind(source)
      const masked = vi.spyOn(source, 'fieldAccess').mockImplementation((item, field) =>
        field === 'UserID' ? {...access(item,field), read:'masked'} : access(item,field))
      try {
        expect(() => captureFlowWorkbenchRoute(source, row, 'pending')).toThrow()
        expect(proof.assertCurrent).toThrow()
      } finally {masked.mockRestore()}
      proof.assertCurrent()
      await source.refresh()
      expect(proof.assertCurrent).toThrow()
      await flushPromises()
    }
    if (negative) {
      if (tab !== 'pending' && !mobile) {
        await wrapper.get(`#tab-${tab}`).trigger('click')
        await vi.waitFor(() => expect(loaded[0]?.destroyed).toBe(true))
      }
      const action = () => wrapper.findAll('button').find(button => button.text() === (tab === 'pending' || mobile ? '办理' : '运行详情'))
      await vi.waitFor(() => expect(action()).toBeDefined())
      if (variant.endsWith('-switch')) principal.mockReturnValue({...lowcode.readLowcodePrincipal()!, userId:'U2'})
      if (variant === 'pending-duplicate' || variant === 'pending-alias') {
        const source = loaded[0]?.getView('WFOBJ_FLOW_Waiting','workbenchPending'), row = source?.rows[0]
        if (!source || !row) throw Error('缺少待办查询')
        const proof = captureFlowWorkbenchRoute(source,row,'pending')
        if (variant === 'pending-duplicate') source.rows[1]!['rowid'] = 'R1'
        else row['FLOWID'] = 'OTHER'
        expect.soft(proof.assertCurrent).toThrow()
      }
      if (variant === 'pending-context') {
        const view = loaded[0]?.getView('WFOBJ_FLOW_Waiting', 'workbenchPending')
        if (!view) throw Error('缺少待办查询')
        view.queryContext = {...view.queryContext, currentUserId:'U2'}
      }
      await action()!.trigger('click')
      await flushPromises()
      expect(push).not.toHaveBeenCalled()
      expect(router.currentRoute.value.path).toBe(path)
      return
    }
    if (mobile || tab === 'conflict') {
      await run()!.trigger('click')
      await flushPromises()
      if (tab === 'mobile-missing' || tab === 'conflict') {
        expect(push).not.toHaveBeenCalled()
        expect(router.currentRoute.value.path).toBe(path)
        return
      }
      expect(router.currentRoute.value.path).toBe(`/apps/APP${runPath}`)
      expect(router.currentRoute.value.query).toEqual({wfid:'WF1', flowid:'DEF1', stepid:'STEP1'})
      if (tab === 'mobile-ambiguous') {
        expect(router.currentRoute.value.meta['systemPageIdentityState']).toBe('error')
        expect(router.currentRoute.value.meta['nodeId']).toBeUndefined()
      } else {
        expect(router.currentRoute.value.meta).toMatchObject({nodeId:'RUN', systemPageIdentityState:'resolved', blueprintScenarioId:FLOW_MONITOR_SCENARIO_ID})
      }
      return
    }
    if (tab === 'pending-detail') await wrapper.findAll('button').find(button => button.text() === '运行详情')!.trigger('click')
    else if (tab === 'pending') await run()!.trigger('click')
    else {
      await wrapper.get(`#tab-${tab}`).trigger('click')
      const detail = () => wrapper.findAll('button').find(button => button.text() === '运行详情')
      await vi.waitFor(() => {expect(loaded[0]?.destroyed).toBe(true); expect(detail()).toBeDefined()})
      expect(run()).toBeUndefined()
      await detail()!.trigger('click')
    }
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(target.path))
    expect(router.currentRoute.value.query).toEqual(target.query)
  } finally {
    wrapper.unmount()
    config.global.stubs = originalStubs
    loader.mockRestore()
    principal.mockRestore()
  }
})
