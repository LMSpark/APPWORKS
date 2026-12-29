import {createHistoryBinding} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {config, flushPromises, mount} from '@vue/test-utils'
import ElementPlus, {ElTable, ElTableColumn} from 'element-plus'
import {defineComponent, h, shallowRef} from 'vue'
import {createMemoryHistory, createRouter, useRoute} from 'vue-router'
import {DataSet, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView} from '@spark-appworks/spark-data'
import {RendererDialog, RendererTable, RendererTabs, Spark, SparkPageRenderer, registerAllRenderers} from '@spark-appworks/spark-component'
import {SYSTEM_PAGE_NAVIGATION_ID_QUERY} from '@spark-appworks/spark-app'
import {FLOW_DESIGN_SCENARIO_ID, FLOW_MONITOR_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID} from '@/platform-adapters/resources/system/workflow/manage'
import workbenchScenario from '../../../../../../config/pages/workflow/flow-workbench/pagedata.json'
import monitorScenario from '../../../../../../config/pages/system/flow-monitor/pagedata.json'
import BusFlowDetailPage from '@/views/features/workflow/flow-runtime/bus-detail/ui/bus-flow-detail-page.vue'
import FlowRunPage from '@/views/features/workflow/flow-runtime/run-page/ui/flow-run-page.vue'
import {SystemPageIdentityPool} from '../../../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import FlowRunDetailPage from '@/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-page.vue'
import FlowRunDetailStepTable from '@/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table.vue'
import {buildFlowDesignScenario} from '../flow-design/flow-design-data.fixture'
import {withTestPageService} from '../../../../../support/helpers/page-service-host'

const {loadScenario} = vi.hoisted(() => ({loadScenario: vi.fn()}))
vi.mock('@/platform-adapters/data-space/runtime', () => ({loadLowcodeRuntimeScenario: loadScenario}))
vi.mock('@/registries/vue-page-registry', async importOriginal => {
  const actual = await importOriginal<typeof import('@/registries/vue-page-registry')>()
  return {...actual, getVuePageOptions: () => [...actual.getVuePageOptions(), {path: '/fixture/business-form'}]}
})
// Vitest strips CSS imports by default. Pass the actual tool text to the runtime.
vi.mock('@/views/features/workflow/flow-runtime/detail/ui/tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/workflow/flow-runtime/detail/ui/tool/style.css', 'utf8')}
})
vi.mock('@/views/features/workflow/flow-runtime/bus-detail/ui/tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/workflow/flow-runtime/bus-detail/ui/tool/style.css', 'utf8')}
})

const defaultStubs = config.global.stubs
beforeEach(() => {
  loadScenario.mockClear()
  config.global.stubs = {...defaultStubs}
  Reflect.deleteProperty(config.global.stubs, 'el-table')
  Reflect.deleteProperty(config.global.stubs, 'el-table-column')
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {config.global.stubs = defaultStubs; vi.unstubAllGlobals()})

it.each([
  ...['revoke-sender','revoke-hidden','return-anchor','return-open','applicant','start','start-hidden','start-changed','start-revoked'].map(mode=>({
    name:`applicant handover ${mode}`,component:BusFlowDetailPage,nodeId:'business-detail',
    suffix:'bus-detail/ui/bus-flow-detail-page',denyDictionary:false,formMode:`check-${mode}`,
  })),
  ...['revoke-recipient','revoke-end','return-actor','return-receiver','return-masked','return-revoked','recipient','end','other','switched','reloaded','unreadable','changed','no-design','actor-revoked','status-revoked','status-hidden','source-changed','merge','merge-hidden','merge-revoked','merge-cleared','contributor'].map(mode=>({
    name:`runtime handover ${mode}`,component:FlowRunDetailPage,nodeId:FLOW_MONITOR_SCENARIO_ID,
    suffix:'detail/ui/flow-run-detail-page',denyDictionary:false,formMode:`check-${mode}`,
  })),
  ...['history-instance','history-model','history-uncounted'].flatMap(formMode=>[
    {name:`applicant ${formMode}`,component:BusFlowDetailPage,nodeId:'business-detail',suffix:'bus-detail/ui/bus-flow-detail-page',denyDictionary:false,formMode},
    {name:`recipient ${formMode}`,component:FlowRunPage,nodeId:FLOW_MONITOR_SCENARIO_ID,suffix:'run-page/ui/flow-run-page',denyDictionary:false,formMode},
  ]),
  {name: 'business detail', component: BusFlowDetailPage, nodeId: 'business-detail', suffix: 'bus-detail/ui/bus-flow-detail-page', denyDictionary: false, formMode: 'empty'},
  {name: 'business detail with conflicting identity', component: BusFlowDetailPage, nodeId: 'business-detail', suffix: 'bus-detail/ui/bus-flow-detail-page', denyDictionary: false, formMode: 'conflict'},
  {name: 'workflow run with conflicting identity', component: FlowRunPage, nodeId: FLOW_MONITOR_SCENARIO_ID, suffix: 'run-page/ui/flow-run-page', denyDictionary: false, formMode: 'conflict'},
  {name: 'business detail with forms', component: BusFlowDetailPage, nodeId: 'business-detail', suffix: 'bus-detail/ui/bus-flow-detail-page', denyDictionary: false, formMode: 'valid'},
  {name: 'business detail with mismatched form', component: BusFlowDetailPage, nodeId: 'business-detail', suffix: 'bus-detail/ui/bus-flow-detail-page', denyDictionary: false, formMode: 'foreign'},
  ...['other-instance', 'other-model', 'duplicate', 'stale', 'hidden-model', 'changed-before-open', 'step-ok', 'step-refresh', 'step-waiting', 'step-release', 'step-nodes', 'step-edges', 'step-snapshot', 'step-missing', 'step-stale', 'step-foreign', 'step-switch', 'step-hidden', 'step-duplicate'].map(formMode => ({
    name: `runtime detail ${formMode}`, component: FlowRunDetailPage, nodeId: FLOW_MONITOR_SCENARIO_ID,
    suffix: 'detail/ui/flow-run-detail-page', denyDictionary: false, formMode,
  })),
  {name: 'runtime detail with missing steps', component: FlowRunDetailPage, nodeId: FLOW_MONITOR_SCENARIO_ID, suffix: 'detail/ui/flow-run-detail-page', denyDictionary: false, formMode: 'partial'},
  ...['StepID', 'NodeID', 'FlowID', 'WFOBJID', 'rowid', 'UserID', 'masked', 'multi'].map(fault => ({
    name: `runtime detail waiting evidence ${fault}`, component: FlowRunDetailPage, nodeId: FLOW_MONITOR_SCENARIO_ID,
    suffix: 'detail/ui/flow-run-detail-page', denyDictionary: false, formMode: `waiting-${fault}`,
  })),
  {name: 'runtime detail', component: FlowRunDetailPage, nodeId: FLOW_MONITOR_SCENARIO_ID, suffix: 'detail/ui/flow-run-detail-page', denyDictionary: false, formMode: undefined},
  {name: 'runtime detail with voided steps', component: FlowRunDetailPage, nodeId: FLOW_MONITOR_SCENARIO_ID, suffix: 'detail/ui/flow-run-detail-page', denyDictionary: false, formMode: undefined},
  {name: 'runtime detail with state dictionary denied', component: FlowRunDetailPage, nodeId: FLOW_MONITOR_SCENARIO_ID, suffix: 'detail/ui/flow-run-detail-page', denyDictionary: true, formMode: undefined},
  {name: 'workflow run', component: FlowRunPage, nodeId: FLOW_MONITOR_SCENARIO_ID, suffix: 'run-page/ui/flow-run-page', denyDictionary: false, formMode: undefined},
])('renders $name through the owned runtime and peer scenarios', async ({name, component, nodeId, suffix, denyDictionary, formMode}) => {
  const runtimeDetail = component === FlowRunDetailPage
  const monitor = DataSet.fromJson({scenarioId: FLOW_MONITOR_SCENARIO_ID, tables: {}})
  const designSource = runtimeDetail ? buildFlowDesignScenario() : undefined
  if (designSource) {
    designSource.http.records['WFM_FLOW_NODE']?.push({rowid: 'N2', FLOWID: 'FM-1', TITLE: 'Target', TYPEID: 11})
    designSource.http.records['WFM_NODE_REALATION'] = [{rowid: 'E1', FLOWID: 'FM-1', UpNodeID: 'N1', NextNodeID: 'N2', submitType: 'oneToMany'}]
  }
  const design = designSource?.ds ?? DataSet.fromJson({scenarioId: FLOW_DESIGN_SCENARIO_ID, tables: {}})
  const workbench = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
  const instance = {rowid: 'WF-1', WFMID: 'FM-1', TITLE: '流程实例摘要', status: '1', UserNameList: '正式经办人乙', BusTblObjID: 'BUS-1', CrtUserID:'APPLICANT'}
  const reads = new Map<string, unknown>()
  function bind(dataSet: DataSet, tableName: string, value?: Record<string, string> | Record<string, string>[]) {
    const resource = {resourceType: 'logical-view', resourceId: tableName}
    const records = Array.isArray(value) ? value : value ? [value] : []
    const fields=workbenchScenario.tables.WFOBJ_FLOW.views.default.queryConfig.fields
    const rows = dataSet===workbench && tableName==='WFOBJ_FLOW'
      ? records.map(row=>Object.fromEntries(Object.entries(row).filter(([field])=>fields.includes(field)))) : records
    const names = new Set(Object.keys(rows[0] ?? {rowid: ''}))
    if (tableName==='WFOBJ_FLOW_RELATIONLINE_STEP') {
      for (const name of workbenchScenario.tables.WFOBJ_FLOW_RELATIONLINE_STEP.views.default.queryConfig.fields) names.add(name)
    }
    if (tableName === 'View_FlowObjList') {
      const model = monitorScenario.tables.View_FlowObjList
      for (const name of model.views.default.queryConfig.fields) names.add(name)
    }
    const columns = [...names].map(name => ({name, primary: name === 'rowid'}))
    const view = ensureDataSetResourceView({dataSet, tableName, resource, columns})
    if (tableName === 'Dict_state') {view.valueField = 'val'; view.labelField = 'txt'}
    if ((!runtimeDetail || formMode?.startsWith('check-')) && tableName === 'WFOBJ_FLOW_RELATIONLINE_STEP' && formMode !== 'history-uncounted') {
      bindDataSetReadonlyCommandQuery(view,{resource,guard:()=>{},loadPage:async()=>{
        reads.set(tableName,{...view.queryContext})
        return {rows,total:rows.length}
      }})
      return
    }
    bindDataSetReadonlyCommandQuery(view, {resource, guard: () => {}, loadRows: async () => {
      if (!reads.has(tableName)) reads.set(tableName, {...view.queryContext})
      if (tableName === 'AppendStepStates' && denyDictionary) throw Error('当前人不可读')
      return rows
    }})
  }
  const foreign = {...instance, rowid: 'WF-OTHER', TITLE: '另一流程', BusTblObjID: 'BUS-OTHER'}
  const summary = formMode === 'other-instance' ? foreign : formMode === 'other-model'
    ? {...instance, WFMID: 'FM-OTHER', TITLE: '另一流程'} : formMode === 'duplicate' ? [instance, foreign] : instance
  bind(monitor, 'View_FlowObjList', runtimeDetail ? summary : foreign)
  const summaryView = monitor.getView('View_FlowObjList')!
  if (formMode === 'hidden-model') {
    const access = summaryView.fieldAccess.bind(summaryView)
    vi.spyOn(summaryView, 'fieldAccess').mockImplementation((row, field) => field === 'WFMID'
      ? {...access(row, field), read: 'invisible'} : access(row, field))
  }
  bind(monitor, 'WFOBJ_FLOW', instance)
  if (!runtimeDetail) bind(design, 'WFM_WORKFORM')
  bind(monitor, 'Dict_state', {rowid:'STATE', val:'1', txt:'待核实资料'})
  bind(workbench, 'WFOBJ_FLOW_Waiting', [{rowid: 'W1', UserID: 'U1', wfid: 'WF-1', FlowID: 'FM-1', StepID: 'S1', NodeID: 'N1'},
    ...(formMode === 'waiting-multi' ? [{rowid: 'W3', UserID: 'U2', wfid: 'WF-1', FlowID: 'FM-1', StepID: 'S1', NodeID: 'N1'}] : []),
    {rowid: 'W2', wfid: 'WF-OTHER', StepID: 'S2', NodeID: 'N1'}])
  const form = {rowid: 'OF1', WFOBJID: 'WF-1', FORMID: 'F1', FormPath: '/fixture/business-form', FormParams: 'rowid=BUS-1', FormName: '原业务表单'}
  bind(workbench, 'WFOBJ_FLOW_FORM', formMode === 'valid' ? [form, {...form, rowid: 'OF2', FORMID: 'F2', FormPath: '/fixture/unregistered-form', FormName: '未登记表单'}]
    : formMode === 'conflict' ? {...form, FormParams:'flowobjid=WF-OTHER&rowid=BUS-1'} : formMode === 'foreign' ? {...form, WFOBJID: 'WF-OTHER', FormParams: 'rowid=BUS-OTHER'} : undefined)
  const step = {rowid: 'S1', WFOBJID: 'WF-1', WFMID: 'FM-1', STEPTYPE: '0', StepState: '0', description: '待处理的正式步骤',
    STARTTIME: '2026-11-26 08:00:00', ReceiveNodeModelId: 'N1', SendNodeModelId: 'N2'}
  const otherStep = {...step, rowid:'S2', description:'另一实例同键步骤'}
  if(formMode==='history-instance')otherStep.WFOBJID='WF-OTHER'
  if(formMode==='history-model')otherStep.WFMID='FM-OTHER'
  const voided = name === 'runtime detail with voided steps' ? [
    {...step, rowid: 'S3', StepState: '2', description: '节点收到的作废步骤'},
    {...step, rowid: 'S4', StepState: '2', description: '连线发出的作废步骤', SendNodeModelId: 'N1', ReceiveNodeModelId: 'N2'},
  ] : []
  const checking = formMode?.startsWith('check-')
  const revoked=formMode?.startsWith('check-revoke-')
  const returned=formMode?.startsWith('check-return-')
  const waitingAgain=formMode==='check-return-open'
  const initial=formMode==='check-revoke-sender'||formMode==='check-revoke-hidden'||formMode?.startsWith('check-start')||formMode==='check-return-anchor'||waitingAgain
  const merged=formMode?.startsWith('check-merge')
  const contribution=formMode==='check-contributor'
  let person = initial||formMode==='check-applicant'?'APPLICANT':merged?'U9':contribution?'U2':formMode==='check-other'?'OTHER':'U1'
  const current={...step,LastStepID:'S0',SendUserId:'APPLICANT',ReceiveUserId:'U1',Executor:'U1',STATUS:'1',StepState:'1'}
  const previous={...current,rowid:'S0',LastStepID:'',SendNodeModelId:'N0',ReceiveNodeModelId:'N2',
    ReceiveUserId:'APPLICANT',Executor:'APPLICANT',description:'发起原步骤'}
  const closed={...current,rowid:'S9',LastStepID:'S1',SendUserId:'U1',ReceiveUserId:'',Executor:'',
    SendNodeModelId:'N1',ReceiveNodeModelId:'N9',description:'结束记录'}
  const parallel={...current,rowid:'SM',ReceiveUserId:'U2',description:'并行办理'}
  const joined={...closed,ReceiveUserId:'U9',Executor:'U9',description:'汇合后续'}
  const trail={...closed,rowid:'TR',SendUserId:'',ReceiveNodeModelId:'N2',StepState:'3',Executor:'U1',description:'退回操作记录'}
  const retry={...current,rowid:'RETRY',ReceiveUserId:'U2',Executor:'U2',description:'重办后的节点'}
  const canceled=formMode==='check-revoke-end'?closed:current
  if(revoked){
    canceled.StepState='2'
    canceled.Executor=canceled.SendUserId
    if(initial){previous.STATUS='0';previous.StepState='0';previous.Executor=''}
  }
  if(returned) current.StepState='3'
  if(waitingAgain){previous.STATUS='0';previous.StepState='0'}
  if(formMode==='check-return-receiver') person='U2'
  const handoverRows=revoked&&canceled===current?[current,previous]:returned?[current,previous,trail,...(waitingAgain?[]:[retry])]:merged||contribution?[current,previous,parallel,joined]:[current,previous,closed]
  const fetchStepHistory=vi.fn(async (id:string)=>{
    if(formMode==='check-switched')person='OTHER'
    if(formMode==='check-start-changed')workbench.getView('WFOBJ_FLOW')!.rows[0]!['CrtUserID']='OTHER'
    if(formMode==='check-reloaded')await workbench.getView('WFOBJ_FLOW')!.refresh()
    return {currentNodeId:`step:${id}`,relationsComplete:!revoked,issues:revoked?
        [canceled.LastStepID,canceled.rowid].map(key=>({nodeId:`step:${key}`,code:'REVOKE_RESUME_UNKNOWN'})):[],
      nodes:handoverRows.map(item=>({rowid:item.rowid,stepId:item.rowid,nodeId:`step:${item.rowid}`,nodeType:'STEP',
        WFOBJID:item.WFOBJID,SendNodeModelId:item.SendNodeModelId,ReceiveNodeModelId:item.ReceiveNodeModelId,ReceiveUserId:item.ReceiveUserId,
        LastStepID:item.LastStepID,STATUS:item.STATUS,StepState:item===previous&&formMode==='check-changed'?'8':item.StepState})),
      edges:revoked&&canceled===current?[{from:'step:S0',to:'step:S1',type:'FLOW'}]:returned?[{from:'step:S0',to:'step:S1',type:'FLOW'},{from:'step:S1',to:'step:TR',type:'ROLLBACK'},
        {from:'step:TR',to:'step:S0',type:'ROLLBACK_TARGET'},
        ...(waitingAgain?[]:[{from:'step:TR',to:'step:RETRY',type:'FLOW'}])]:
        [{from:'step:S0',to:'step:S1',type:'FLOW'},{from:'step:S1',to:'step:S9',type:'FLOW'},
        ...(merged||contribution?[{from:'step:S0',to:'step:SM',type:'FLOW'},{from:'step:SM',to:'step:S9',type:'MERGE'}]:[])]}
  })
  if(checking){
    if(formMode==='check-no-design')vi.spyOn(design.getView('WFM_FLOW_NODE')!,'refresh').mockRejectedValueOnce(Error('不能读取设计节点'))
    const source=workbenchScenario.tables.ApprovalHistory
    const view=ensureDataSetResourceView({dataSet:workbench,tableName:'ApprovalHistory',
      resource:{resourceType:'logical-view',resourceId:source.resourceId},
      columns:source.columns.map(field=>({name:field.name,primary:'isPrimaryKey' in field&&field.isPrimaryKey===true}))})
    bindDataSetReadonlyCommandQuery(view,createHistoryBinding({view,client:{fetchStepHistory},guard:()=>{},user:()=>person}))
  }
  bind(workbench, 'WFOBJ_FLOW_RELATIONLINE_STEP', checking ? handoverRows : [step, otherStep, ...voided])
  if (formMode === 'partial') vi.spyOn(workbench.getView('WFOBJ_FLOW_RELATIONLINE_STEP')!, 'countReported', 'get').mockReturnValue(false)
  bind(workbench, 'AppendStepStates', {rowid: '0', value: '0', label: '未签收'})
  bind(workbench, 'WFOBJ_FLOW', instance)
  const scenarios = new Map([[FLOW_MONITOR_SCENARIO_ID, monitor], [FLOW_DESIGN_SCENARIO_ID, design], [FLOW_WORKBENCH_SCENARIO_ID, workbench]])
  loadScenario.mockImplementation(async ({scenarioId}: {scenarioId: string}) => scenarios.get(scenarioId))
  const path = `/apps/APP-1/features/workflow/flow-runtime/${suffix}`
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component,
    meta: {nodeId, blueprintScenarioId: FLOW_MONITOR_SCENARIO_ID, systemPageIdentityState: 'resolved'}}]})
  if (formMode === 'valid' || formMode === 'foreign' || formMode === 'conflict') router.addRoute({path: '/fixture/business-form', component: defineComponent({setup() {
    const embedded = useRoute()
    return () => h('div', {class: 'fixture-embedded-form'}, `表单当前业务行 ${embedded.query['rowid']}`)
  }})})
  const byStep = formMode?.startsWith('step-') || formMode==='check-recipient'
  const query = {wfid: 'WF-1', flowid: 'FM-1', ...(byStep ? {stepid: formMode === 'step-missing' ? 'S3' : 'S1'} : {})}
  const steps = workbench.getView('WFOBJ_FLOW_RELATIONLINE_STEP')!
  function hide(view:typeof steps,id:string,name:string){
    const access=view.fieldAccess.bind(view)
    vi.spyOn(view,'fieldAccess').mockImplementation((row,field)=>row?.['rowid']===id&&field===name
      ? {...access(row,field),read:'invisible'}:access(row,field))
  }
  if(formMode==='check-status-hidden')hide(workbench.getView('WFOBJ_FLOW')!,'WF-1','status')
  if(formMode==='check-start-hidden')hide(workbench.getView('WFOBJ_FLOW')!,'WF-1','CrtUserID')
  if(formMode==='check-revoke-hidden')hide(steps,'S1','Executor')
  if(formMode==='check-return-masked')hide(steps,'RETRY','ReceiveUserId')
  if(formMode==='check-merge-hidden')hide(steps,'SM','ReceiveUserId')
  if(formMode==='check-unreadable'){
    const v=workbench.getView('WFOBJ_FLOW')!, access=v.fieldAccess.bind(v)
    vi.spyOn(v,'fieldAccess').mockImplementation((row,field)=>field==='BusTblObjID'?{...access(row,field),read:'invisible'}:access(row,field))
  }
  if (formMode === 'step-hidden') {
    const access = steps.fieldAccess.bind(steps)
    vi.spyOn(steps, 'fieldAccess').mockImplementation((row, field) => {
      const result = access(row, field)
      return field === 'rowid' ? {...result, read: 'invisible'} : result
    })
  }
  if (name.startsWith('recipient ')) Object.assign(query,{stepid:'S1'})
  await router.push({path, query})
  const pool = new SystemPageIdentityPool()
  const page = pool.get(router.currentRoute.value, {
    scope: 'application', nodeId, pageId: nodeId, path, title: name, component, explicitQuery: query,
  })
  const selectedPage = shallowRef(formMode === 'step-switch' ? FlowRunDetailPage : page.view)
  const pageOutlet = defineComponent({setup: () => () => h(selectedPage.value)})
  registerAllRenderers()
  const wrapper = mount(withTestPageService(pageOutlet, router), {global: {plugins: [router, ElementPlus, Spark.createPlugin()],
    components: {'el-table': ElTable, 'el-table-column': ElTableColumn},
    stubs: {SparkComponentRenderer: false}}})
  try {
    await flushPromises()
    expect(loadScenario.mock.calls.map(([input]) => input.scenarioId), wrapper.text()).toEqual(expect.arrayContaining([...scenarios.keys()]))
    const viewKey = `${FLOW_MONITOR_SCENARIO_ID}@View_FlowObjList@default`
    const expected = runtimeDetail ? {rowid:'WF-1', WFMID:'FM-1'} : {rowid:'WF-1', WFOBJID:'WF-1'}
    expect(reads.get('View_FlowObjList')).toMatchObject(expected)
    if(checking) {
      if(formMode==='check-no-design')expect(wrapper.text()).toContain('不能读取设计节点')
      const selected=formMode==='check-revoke-end'?closed:formMode==='check-return-receiver'?retry:initial?previous:merged?joined:contribution?parallel:formMode==='check-end'?closed:current
      const {rowid:id,description:label}=selected
      const action=()=>wrapper.findAll('tr').find(tr=>tr.text().includes(label))?.findAll('button').find(button=>button.text()==='核对交接')
      if(formMode==='check-unreadable'){
        expect(wrapper.text()).toContain('流程实例摘要')
        expect(action()).toBeUndefined()
        expect(fetchStepHistory).not.toHaveBeenCalled()
        return
      }
      await vi.waitFor(()=>expect(action(),wrapper.text().slice(-240)).toBeDefined())
      const go=vi.spyOn(router,'push')
      await action()!.trigger('click')
      await flushPromises()
      expect(go).not.toHaveBeenCalled()
      if(formMode==='check-other'||formMode==='check-start-hidden'){
        expect(fetchStepHistory).not.toHaveBeenCalled()
        expect(wrapper.text()).not.toContain('已核直接后继')
        return
      }
      expect(fetchStepHistory).toHaveBeenCalledExactlyOnceWith(id)
      if(formMode==='check-switched'||formMode==='check-reloaded'||formMode==='check-changed'||formMode==='check-start-changed'){
        expect(wrapper.text()).not.toContain('已核直接后继')
        expect(wrapper.text()).not.toContain('执行人 APPLICANT')
        return
      }
      expect(wrapper.text()).toContain('业务行 BUS-1，流程实例 WF-1')
      expect(wrapper.text()).toContain(formMode==='check-status-hidden'?'原流程实例状态待核':'原流程实例已结束')
      if(revoked){
        expect(wrapper.text()).toContain(`普通撤回记录：步骤 ${canceled.rowid}`)
        expect(wrapper.text()).toContain('无法确认重办轮次')
        expect(wrapper.text()).not.toContain('已核直接后继记录')
        if(initial)expect(wrapper.text()).toContain('原发送步骤当前未办')
        if(formMode==='check-revoke-hidden')expect(wrapper.text()).not.toContain('撤回执行人 APPLICANT')
        else expect(wrapper.text()).toContain(`撤回执行人 ${canceled.SendUserId}`)
        hide(steps,canceled.rowid,'StepState')
        steps.events.emit('rowsChanged')
        await flushPromises()
        expect(wrapper.text()).not.toContain('普通撤回记录')
        return
      }
      if(returned){
        expect(wrapper.text()).toContain('普通退回记录 TR，原步骤 S1，恢复步骤 S0')
        if(waitingAgain){
          expect(wrapper.text()).toContain('恢复步骤仍待办理')
          expect(wrapper.text()).not.toContain('恢复后转交步骤')
        }else if(formMode==='check-return-masked'){
          expect(wrapper.text()).not.toContain('恢复后转交步骤 RETRY')
        }else{
          expect(wrapper.text()).toContain('恢复后转交步骤 RETRY（节点 N1，接收人 U2')
          expect(wrapper.text()).not.toContain('已核直接后继记录：步骤 S1')
        }
        if(formMode==='check-return-actor')expect(wrapper.text()).toContain('原步骤已退回，执行人 U1')
      }else if(initial){
        expect(wrapper.text()).toContain('本人发送并接收，发起步骤 S0')
        expect(wrapper.text()).toContain('已核直接后继记录：步骤 S1（节点 N1，接收人 U1')
        expect(wrapper.text()).not.toContain('→ S0')
        expect(wrapper.text()).not.toContain('前序步骤')
      } else if(merged){
        expect(wrapper.text()).toContain('汇合，共 2 个来源步骤')
        expect(wrapper.text()).toContain('汇合来源：步骤 S1（节点 N1，接收人 U1')
        expect(wrapper.text().includes('步骤 SM（节点 N1，接收人 U2')).toBe(formMode!=='check-merge-hidden')
        expect(wrapper.text()).not.toContain('前序步骤')
      } else if(contribution){
        expect(wrapper.text()).toContain('本人接收，步骤 S0 → SM')
        expect(wrapper.text()).toContain('汇合后继：步骤 S9（节点 N9，接收人 U9')
        expect(wrapper.text()).not.toContain('已核直接后继')
      } else if(id==='S9'){
        expect(wrapper.text()).toContain('本人发送，步骤 S1 → S9')
        expect(wrapper.text()).toContain('前序步骤 S1')
        expect(wrapper.text()).toContain('无指定接收人')
      } else {
        expect(wrapper.text()).toContain(`${formMode==='check-applicant'?'本人发送':'本人接收'}，步骤 S0 → S1`)
        expect(wrapper.text()).toContain('执行人 APPLICANT')
        expect(wrapper.text()).toContain('执行人 U1')
        expect(wrapper.text()).toContain('步骤 S9（节点 N9，无指定接收人')
      }
      expect(wrapper.text()).not.toContain('已签收')
      if (formMode==='check-return-revoked'){
        hide(steps,'TR','ReceiveNodeModelId')
        steps.events.emit('rowsChanged')
      } else if (formMode==='check-merge-cleared'){
        workbench.getTable('ApprovalHistory')!.destroyView('default')
      } else if (formMode==='check-start-revoked'||formMode==='check-status-revoked'){
        const flow=workbench.getView('WFOBJ_FLOW')!
        hide(flow,'WF-1',formMode==='check-status-revoked'?'status':'CrtUserID')
        flow.events.emit('rowsChanged')
      } else if (formMode==='check-actor-revoked'||formMode==='check-merge-revoked'){
        hide(steps,merged?'SM':'S0','Executor')
        steps.events.emit('rowsChanged')
      } else if (formMode==='check-source-changed') {
        steps.rows[0]!['StepState']='8'
        steps.events.emit('rowsChanged')
      } else await steps.refresh()
      await flushPromises()
      expect(wrapper.text()).not.toContain('业务行 BUS-1，流程实例 WF-1')
      expect(wrapper.text()).not.toContain('原流程实例已结束')
      return
    }
    if (formMode?.startsWith('history-')) {
      expect(reads.get('WFOBJ_FLOW_RELATIONLINE_STEP')).toMatchObject({WFOBJID:'WF-1'})
      expect(wrapper.text()).toContain(formMode==='history-uncounted'?'结果不完整':formMode==='history-instance'?'与原实例不符':'与原模型不符')
      expect(wrapper.text()).not.toContain('另一实例同键步骤')
      expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
      return
    }
    if (formMode === 'conflict') {
      expect(wrapper.text()).toContain('宿主')
      expect(wrapper.find('.fixture-embedded-form').exists()).toBe(false)
      return
    }
    if (runtimeDetail) expect(reads.get('Dict_state')).toEqual({})
    if (byStep) {
      const navigate = vi.spyOn(router, 'push').mockResolvedValue(undefined)
      const button = wrapper.findAll('button').find(item => item.text() === '前往办理')
      if (formMode === 'step-hidden' || formMode === 'step-missing') {
        expect(button).toBeUndefined()
        expect(wrapper.text()).toContain('原步骤')
        return
      }
      if (!button) throw Error('缺少原步骤办理入口')
      if (formMode === 'step-refresh' || formMode === 'step-waiting' || formMode === 'step-release' || formMode === 'step-nodes' || formMode === 'step-edges') {
        const graph = wrapper.getComponent({name: 'RendererGraph'})
        graph.vm.$emit('select', {kind: formMode === 'step-edges' ? 'edge' : 'node', id: formMode === 'step-edges' ? 'E1' : 'N1', open: true, control: {cancel: false}})
        await flushPromises()
        const dialog = () => wrapper.findAllComponents(RendererDialog).some(item => item.props('modelValue') && (formMode === 'step-edges' ? item.props('title')?.includes(' → ') : item.props('title')?.endsWith(' - 步骤信息')))
        expect(dialog()).toBe(true)
        if (formMode === 'step-refresh') await steps.refresh()
        else if (formMode === 'step-release') workbench.getTable('WFOBJ_FLOW_Waiting')!.destroyView('default')
        else if (formMode === 'step-nodes' || formMode === 'step-edges') await design.getView(formMode === 'step-nodes' ? 'WFM_FLOW_NODE' : 'WFM_NODE_REALATION')!.refresh()
        else await workbench.getView('WFOBJ_FLOW_Waiting')!.refresh()
        await flushPromises()
        expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(false)
        expect(dialog()).toBe(false)
        expect(wrapper.text()).toContain('请重新读取流程图')
        expect(wrapper.text()).not.toContain('历史执行路径尚未核实')
        expect(wrapper.text().includes('前往办理')).toBe(formMode !== 'step-refresh')
        if (formMode !== 'step-refresh') {
          await steps.refresh()
          await flushPromises()
          expect(wrapper.text()).not.toContain('前往办理')
        }
        expect(navigate).not.toHaveBeenCalled()
        return
      }
      if (formMode === 'step-stale') await steps.refresh()
      if (formMode === 'step-foreign') steps.rows[0]!['WFOBJID'] = 'WF-OTHER'
      if (formMode === 'step-duplicate') steps.rows[1]!['rowid'] = 'S1'
      if (formMode === 'step-switch' || formMode === 'step-snapshot') router.currentRoute.value.query['stepid'] = 'S2'
      await button.trigger('click')
      await flushPromises()
      if (formMode === 'step-ok' || formMode === 'step-snapshot') {
        expect(navigate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({query: expect.objectContaining(query)}))
      } else {
        expect(navigate).not.toHaveBeenCalled()
        expect(wrapper.text()).not.toContain('前往办理')
      }
      return
    }
    if (runtimeDetail && formMode && formMode !== 'partial' && !formMode.startsWith('waiting-')) {
      if (formMode === 'changed-before-open') {
        const button = wrapper.findAll('button').find(item => item.text() === '前往办理')
        if (!button) throw Error('缺少办理入口')
        const navigate = vi.spyOn(router, 'push')
        const row = summaryView.rows[0]!
        row['WFMID'] = 'FM-OTHER'
        await button.trigger('click')
        await flushPromises()
        expect(navigate).not.toHaveBeenCalled()
      } else if (formMode === 'stale') {
        expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(true)
        await summaryView.refresh()
        await flushPromises()
      } else {
        expect(reads.has('WFOBJ_FLOW_RELATIONLINE_STEP')).toBe(false)
        expect(reads.has('WFOBJ_FLOW_Waiting')).toBe(false)
      }
      expect(wrapper.text()).toContain('流程摘要')
      expect(wrapper.text()).not.toContain('另一流程')
      expect(wrapper.text()).not.toContain('前往办理')
      expect(wrapper.findComponent(SparkPageRenderer).exists()).toBe(false)
      expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(false)
      return
    }
    expect(wrapper.getComponent(SparkPageRenderer).props('pageRuntime')?.call.viewInputs).toEqual({[viewKey]:expected})
    if (runtimeDetail) {
      if (formMode === 'partial') {
        expect(wrapper.text()).toContain('步骤查询结果不完整')
        expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(false)
        const freshMonitor = DataSet.fromJson({scenarioId: FLOW_MONITOR_SCENARIO_ID, tables: {}})
        const freshWorkbench = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
        bind(freshMonitor, 'View_FlowObjList', instance)
        bind(freshMonitor, 'Dict_state')
        bind(freshWorkbench, 'WFOBJ_FLOW', instance)
        const {WFMID: model,...physicalStep}=step
        expect(model).toBe(instance.WFMID)
        bind(freshWorkbench, 'WFOBJ_FLOW_RELATIONLINE_STEP', physicalStep)
        bind(freshWorkbench, 'WFOBJ_FLOW_Waiting')
        bind(freshWorkbench, 'AppendStepStates', {rowid: '0', value: '0', label: '未签收'})
        scenarios.set(FLOW_MONITOR_SCENARIO_ID, freshMonitor)
        scenarios.set(FLOW_WORKBENCH_SCENARIO_ID, freshWorkbench)
        scenarios.set(FLOW_DESIGN_SCENARIO_ID, buildFlowDesignScenario().ds)
        const steps = vi.spyOn(freshWorkbench.getView('WFOBJ_FLOW_RELATIONLINE_STEP')!, 'refresh')
        const waiting = vi.spyOn(freshWorkbench.getView('WFOBJ_FLOW_Waiting')!, 'refresh')
        const retry = wrapper.findAll('button').find(item => item.text() === '重试')
        if (!retry) throw Error('流程图缺页后未提供重试入口')
        await retry.trigger('click')
        await flushPromises()
        expect(wrapper.text()).not.toContain('步骤查询结果不完整')
        expect(wrapper.findComponent({name: 'RendererGraph'}).exists()).toBe(true)
        expect(steps).toHaveBeenCalledOnce()
        expect(waiting).toHaveBeenCalledOnce()
        return
      }
      const pageRoot = wrapper.get('.spark-page-container')
      const instanceId = pageRoot.attributes('data-page')
      expect(instanceId).toBeTruthy()
      expect(wrapper.get('style').element.textContent).toContain(`[data-page="${instanceId}"].spark-page-container .flow-run-detail-page__graph`)
      expect(wrapper.text()).toContain('当前设计图')
      expect(wrapper.text()).toContain('历史执行路径尚未核实')
      expect(wrapper.text()).not.toContain('运行轨迹')
      expect(wrapper.text()).not.toContain('部分步骤节点')
      expect(wrapper.text()).toContain('待核实资料')
      expect(wrapper.text()).toContain('正式经办人乙')
      const graph = wrapper.getComponent({name: 'RendererGraph'})
      expect(graph.props('disabled')).toBe(true)
      expect(graph.props('edgeSourceField')).toBe('UpNodeID')
      expect(graph.props('edgeTargetField')).toBe('NextNodeID')
      expect(graph.props('dataViewKey')).toBe(`${FLOW_DESIGN_SCENARIO_ID}@WFM_FLOW_NODE@default`)
      expect(graph.props('edgeDataViewKey')).toBe(`${FLOW_DESIGN_SCENARIO_ID}@WFM_NODE_REALATION@default`)
      expect(designSource?.http.reads.find(read => read.table === 'WFM_NODE_REALATION')?.data).toMatchObject({
        Table: [{Fields: expect.arrayContaining([expect.objectContaining({Name: 'submitType'})])}],
      })
      expect(graph.get('[aria-label="关系图例"]').text()).toContain('○▶ 一对多')
      graph.vm.$emit('select', {kind: 'node', id: 'N1', open: true, control: {cancel: false}})
      if (formMode?.startsWith('waiting-') && formMode !== 'waiting-multi') {
        const waiting = workbench.getView('WFOBJ_FLOW_Waiting')!
        const field = formMode.slice('waiting-'.length)
        if (field === 'masked') {
          const access = waiting.fieldAccess.bind(waiting)
          vi.spyOn(waiting, 'fieldAccess').mockImplementation((row, key) => key === 'NodeID'
            ? {...access(row, key), read: 'masked'} : access(row, key))
        } else waiting.rows[0]![field] = field === 'StepID' ? 'S2' : 'OTHER'
      }
      await flushPromises()
      const drilldown = wrapper.findAllComponents(RendererDialog).find(dialog => dialog.props('title')?.endsWith(' - 步骤信息'))
      expect(drilldown?.props('modelValue')).toBe(true)
      expect(drilldown?.getComponent(FlowRunDetailStepTable).props()).toMatchObject({
        viewKey: `${FLOW_WORKBENCH_SCENARIO_ID}@WFOBJ_FLOW_RELATIONLINE_STEP@default`, receivedNodeId: 'N1', showVoided: false,
      })
      const receivedSteps = drilldown?.getComponent(FlowRunDetailStepTable)
      const stepTable = receivedSteps?.getComponent(RendererTable)
      const rows = stepTable?.findAll('.el-table__row') ?? []
      expect(rows.map(row => row.text())).toEqual(expect.arrayContaining([expect.stringContaining('待处理的正式步骤'), expect.stringContaining('另一实例同键步骤')]))
      if (formMode?.startsWith('waiting-') && formMode !== 'waiting-multi') {
        expect(rows.some(row => row.text().includes('待办'))).toBe(false)
        return
      }
      expect(rows.find(row => row.text().includes('待处理的正式步骤'))?.text()).toContain('待办')
      expect(rows.find(row => row.text().includes('另一实例同键步骤'))?.text()).not.toContain('待办')
      if (denyDictionary) {
        expect(receivedSteps?.text()).toContain('流程步骤状态字典读取失败')
        expect(stepTable?.text()).not.toContain('未签收')
      } else {
        expect(stepTable?.text()).toContain('未签收')
      }
      if (voided.length) {
        if (!drilldown || !receivedSteps) throw Error('缺少节点步骤弹窗')
        const checkbox = drilldown.getComponent({name: 'FieldCheckbox'})
        expect(checkbox.text()).toContain('显示作废信息')
        expect(receivedSteps.text()).not.toContain('节点收到的作废步骤')
        await checkbox.get('input[type="checkbox"]').setValue(true)
        await flushPromises()
        expect(receivedSteps.text()).toContain('节点收到的作废步骤')
        expect(receivedSteps.text()).not.toContain('连线发出的作废步骤')
      }
      drilldown?.getComponent(RendererTabs).vm.$emit('update:modelValue', 'sent')
      await flushPromises()
      expect(drilldown?.findAllComponents(FlowRunDetailStepTable).some(table => table.props('sentNodeId') === 'N1')).toBe(true)
      drilldown?.vm.$emit('update:modelValue', false)
      const edge = design.getView('WFM_NODE_REALATION')?.rows[0]
      expect(edge?.['rowid']).toBeDefined()
      graph.vm.$emit('select', {kind: 'edge', id: edge?.['rowid'], open: true, control: {cancel: false}})
      await flushPromises()
      const edgeDrilldown = wrapper.findAllComponents(RendererDialog).find(dialog => dialog.props('title')?.includes(' → '))
      expect(drilldown?.props('modelValue')).toBe(false)
      expect(edgeDrilldown?.props('modelValue')).toBe(true)
      expect(edgeDrilldown?.getComponent(FlowRunDetailStepTable).props()).toMatchObject({sentNodeId: 'N1', receivedNodeId: 'N2'})
      expect(wrapper.getComponent(RendererTable).props('dataViewKey')).toBe(`${FLOW_MONITOR_SCENARIO_ID}@View_FlowObjList@default`)
      if (voided.length) {
        if (!edgeDrilldown) throw Error('缺少连线步骤弹窗')
        const checkbox = edgeDrilldown.getComponent({name: 'FieldCheckbox'})
        const panel = edgeDrilldown.getComponent(FlowRunDetailStepTable)
        expect(panel.props('showVoided')).toBe(false)
        expect(panel.text()).not.toContain('连线发出的作废步骤')
        await checkbox.get('input[type="checkbox"]').setValue(true)
        await flushPromises()
        expect(panel.text()).toContain('连线发出的作废步骤')
        expect(panel.text()).not.toContain('节点收到的作废步骤')
        await checkbox.get('input[type="checkbox"]').setValue(false)
        await flushPromises()
        expect(panel.text()).not.toContain('连线发出的作废步骤')
        expect(steps.rows.map(row => row['rowid'])).toEqual(['S1', 'S2', 'S3', 'S4'])
        expect(steps.hasEditingChanges()).toBe(false)
      }
      const destination = '/apps/APP-1/features/workflow/flow-runtime/run-page/ui/flow-run-page'
      router.addRoute({path: destination, component: {render: () => null}})
      const button = wrapper.findAll('button').find(item => item.text() === '前往办理')
      expect(button).toBeDefined()
      await button!.trigger('click')
      await flushPromises()
      expect(router.currentRoute.value.path).toBe(destination)
      expect(router.currentRoute.value.query).toMatchObject({...query, [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: FLOW_MONITOR_SCENARIO_ID})
      return
    }
    if (name === 'workflow run') {
      expect(wrapper.text()).toContain('流程实例摘要')
      expect(wrapper.text()).not.toContain('另一流程')
      expect(wrapper.text()).toContain('步骤历史')
      expect(wrapper.getComponent(RendererTable).props('dataViewKey')).toBe(`${FLOW_WORKBENCH_SCENARIO_ID}@WFOBJ_FLOW_RELATIONLINE_STEP@default`)
      return
    }
    if (formMode === 'foreign') {
      expect(wrapper.text()).toContain('业务表单与当前流程实例不符')
      expect(wrapper.text()).not.toContain('未查询到业务表单')
      expect(wrapper.find('.fixture-embedded-form').exists()).toBe(false)
      expect(wrapper.findAll('button').some(button => button.text() === '办理')).toBe(false)
      return
    }
    const summary = wrapper.getComponent(RendererTable)
    expect(wrapper.text()).toContain('流程实例摘要')
    expect(wrapper.text()).not.toContain('另一流程')
    expect(summary.props('dataViewKey')).toBe(`${FLOW_MONITOR_SCENARIO_ID}@WFOBJ_FLOW@default`)
    expect(summary.props('children')).toEqual(expect.arrayContaining([expect.objectContaining({props: expect.objectContaining({field: 'TITLE', label: '流程标题'})})]))
    expect(monitor.getView('WFOBJ_FLOW')?.rows[0]).toMatchObject(instance)
    const instanceId = wrapper.get('.spark-page-container').attributes('data-page')
    expect(wrapper.get('style').element.textContent).toContain(`[data-page="${instanceId}"].spark-page-container .bus-flow-detail-page__tabs`)
    if (formMode === 'valid') {
      expect(wrapper.get('.fixture-embedded-form').text()).toBe('表单当前业务行 BUS-1')
      const tabs = wrapper.getComponent(RendererTabs)
      expect(tabs.props('modelValue')).toBe('F1')
      tabs.vm.$emit('update:modelValue', 'F2')
      await flushPromises()
      expect(tabs.props('modelValue')).toBe('F2')
      expect(wrapper.text()).toContain('/fixture/unregistered-form 未在当前应用注册')

      const nextInstance = {...instance, rowid: 'WF-2', TITLE: '第二流程', BusTblObjID: 'BUS-2'}
      const nextMonitor = DataSet.fromJson({scenarioId: FLOW_MONITOR_SCENARIO_ID, tables: {}})
      bind(nextMonitor, 'View_FlowObjList', nextInstance)
      bind(nextMonitor, 'WFOBJ_FLOW', nextInstance)
      const nextDesign = DataSet.fromJson({scenarioId: FLOW_DESIGN_SCENARIO_ID, tables: {}})
      bind(nextDesign, 'WFM_WORKFORM')
      const nextWorkbench = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {}})
      bind(nextWorkbench, 'WFOBJ_FLOW_FORM', {...form, rowid: 'OF3', WFOBJID: 'WF-2', FormParams: 'rowid=BUS-2', FormName: '第二流程表单'})
      bind(nextWorkbench, 'WFOBJ_FLOW_RELATIONLINE_STEP')
      bind(nextWorkbench, 'WFOBJ_FLOW', nextInstance)
      scenarios.set(FLOW_MONITOR_SCENARIO_ID, nextMonitor)
      scenarios.set(FLOW_DESIGN_SCENARIO_ID, nextDesign)
      scenarios.set(FLOW_WORKBENCH_SCENARIO_ID, nextWorkbench)
      const nextQuery = {...query, wfid: 'WF-2'}
      await router.replace({path, query: nextQuery})
      const nextPage = pool.get(router.currentRoute.value, {
        scope: 'application', nodeId, pageId: nodeId, path, title: name, component, explicitQuery: nextQuery,
      })
      expect(nextPage.instanceId).not.toBe(page.instanceId)
      selectedPage.value = nextPage.view
      await flushPromises()
      expect(wrapper.getComponent(SparkPageRenderer).props('pageRuntime')?.call.viewInputs).toEqual({
        [viewKey]: {rowid:'WF-2', WFOBJID:'WF-2'},
      })
      expect(wrapper.text()).toContain('第二流程表单')
      expect(wrapper.get('.fixture-embedded-form').text()).toBe('表单当前业务行 BUS-2')
      expect(wrapper.text()).not.toContain('未登记表单')
      expect(wrapper.getComponent(RendererTabs).props('modelValue')).toBe('F1')
      return
    }
    expect(wrapper.text()).toContain('未查询到业务表单')
    for (const [label, destination] of [
      ['办理', '/apps/APP-1/features/workflow/flow-runtime/run-page/ui/flow-run-page'],
      ['运行详情', '/apps/APP-1/features/workflow/flow-runtime/detail/ui/flow-run-detail-page'],
    ] as const) {
      router.addRoute({path: destination, component: {render: () => null}})
      const button = wrapper.findAll('button').find(item => item.text() === label)
      expect(button).toBeDefined()
      await button!.trigger('click')
      await flushPromises()
      expect(router.currentRoute.value.path).toBe(destination)
      expect(router.currentRoute.value.query).toMatchObject({...query, [SYSTEM_PAGE_NAVIGATION_ID_QUERY]: FLOW_MONITOR_SCENARIO_ID})
    }
  } finally {wrapper.unmount()}
})
