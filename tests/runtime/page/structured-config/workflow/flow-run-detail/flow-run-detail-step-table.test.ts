import type { DataViewKey } from '@spark-appworks/spark-data'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h, reactive} from 'vue'
import ElementPlus, {ElTable, ElTableColumn} from 'element-plus'
import {DataSet, bindDataSetReadonlyCommandQuery, buildDataViewKey, ensureDataSetResourceView, isSparkNode} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererTable, Spark, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'
import detailRule from '@/views/features/workflow/flow-runtime/detail/ui/tool/rule.json'
import StepTable from '@/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table.vue'
import {FLOW_WORKBENCH_SCENARIO_ID} from '@/platform-adapters/resources/system/workflow/manage'
import {ApiBackend} from '../../../api-provider/api-provider.fixture'
import {buildFormalModels} from '../../catalog/structured-config-catalog.fixture'
import {withTestPageService} from '../../../../../support/helpers/page-service-host'

const fields = ['rowid','WFOBJID','FlowID','STEPTYPE','StepState','description','STARTTIME','SendNodeModelId','ReceiveNodeModelId','SendUserId','ReceiveUserId','SendUserName','ReceiveUserName','STATUS']
const instances: Array<{wrapper: VueWrapper; runtime: PageRuntime}> = []
const defaultStubs = config.global.stubs
beforeEach(() => {
  config.global.stubs = {...defaultStubs}
  Reflect.deleteProperty(config.global.stubs, 'el-table')
  Reflect.deleteProperty(config.global.stubs, 'el-table-column')
  registerAllRenderers(); vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  instances.splice(0).forEach(({wrapper, runtime}) => {wrapper.unmount(); runtime.dispose()})
  config.global.stubs = defaultStubs; vi.unstubAllGlobals()
})

async function fixture(hidden = false) {
  const ds = DataSet.fromJson({scenarioId: FLOW_WORKBENCH_SCENARIO_ID, tables: {Steps: {modelBinding: {modelId: 'Steps-model', modelName: 'Steps'},
    columns: fields.map(name => ({name, type: 'string' as const, ...(name === 'rowid' ? {isPrimaryKey: true} : {})})),
    views: {default: {autoLoad: false, queryContext: {WFOBJID: 'WF-1'}, filterExpression: {logic: 'and', filters: [
      {field: 'WFOBJID', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'WFOBJID'}},
      {field: 'STEPTYPE', operator: 'ne', value: '12'},
    ]}, queryConfig: {allPages: true, fields}}}}}})
  const http = new ApiBackend()
  http.records['Steps'] = [
    {rowid: 'A', WFOBJID: 'WF-1', STEPTYPE: '0', StepState: '0', description: '收到的正常步骤', SendNodeModelId: 'N0', ReceiveNodeModelId: 'N1'},
    {rowid: 'B', WFOBJID: 'WF-1', STEPTYPE: '0', StepState: '2', description: '收到的作废步骤', SendNodeModelId: 'N0', ReceiveNodeModelId: 'N1'},
    {rowid: 'C', WFOBJID: 'WF-1', STEPTYPE: '0', StepState: '1', description: '发出的步骤', SendNodeModelId: 'N1', ReceiveNodeModelId: 'N2'},
    {rowid: 'D', WFOBJID: 'WF-2', STEPTYPE: '0', StepState: '0', description: '其他实例不得混入', ReceiveNodeModelId: 'N1'},
    {rowid: 'E', WFOBJID: 'WF-1', STEPTYPE: '12', StepState: '0', description: '原查询排除的类型', ReceiveNodeModelId: 'N1'},
  ]
  for (const row of http.records['Steps']) Object.assign(row, {FlowID: 'FM-1', SendUserId: 'U1', ReceiveUserId: 'U2', SendUserName: '同名', ReceiveUserName: '同名', STATUS: '1'})
  if (hidden) http.hiddenFields['Steps'] = ['description']
  const source = ds.getView('Steps')!, api = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'fixture', headers: {}})})
  api.bindModelView(source, buildFormalModels({Steps: fields})[0]!)
  await source.refresh()
  const record={resourceType:'logical-view',resourceId:'instances'} as const
  const instance=ensureDataSetResourceView({dataSet:ds,tableName:'WFOBJ_FLOW',resource:record,
    columns:[{name:'rowid',primary:true},{name:'WFMID'}]})
  bindDataSetReadonlyCommandQuery(instance,{resource:record,guard:()=>{},loadRows:async()=>[{rowid:'WF-1',WFMID:'FM-1'}]})
  instance.queryContext={rowid:'WF-1'}
  await instance.refresh()
  const resource = {resourceType: 'logical-view', resourceId: 'application-dictionary:流程步骤状态'}
  const states = ensureDataSetResourceView({dataSet: ds, tableName: 'AppendStepStates', resource,
    columns: [{name: 'rowid', primary: true}, {name: 'value'}, {name: 'label'}]})
  bindDataSetReadonlyCommandQuery(states, {resource, guard: () => {}, loadRows: async () => [{rowid: '0', value: '0', label: '未签收'}]})
  await states.refresh()
  const runtime = new PageRuntime({pageId: 'step-detail', scenarioIds: [FLOW_WORKBENCH_SCENARIO_ID], loadScenario: async () => ds})
  await runtime.load()
  const options = reactive<{viewKey: DataViewKey; receivedNodeId?: string; sentNodeId?: string; showVoided: boolean}>({viewKey: buildDataViewKey('Steps','default',FLOW_WORKBENCH_SCENARIO_ID), receivedNodeId: 'N1', showVoided: false})
  const rule = detailRule[0]?.children.find(node => node.id === 'stepDrilldowns')?.props.stepTable
  if (!isSparkNode(rule)) throw Error('运行详情缺少钻取表规则')
  const Host = defineComponent({setup() {const {sparkProvide} = useSparkComponent({type: 'step-host'}); sparkProvide(PAGE_RUNTIME, runtime); return () => h(StepTable, {...options, rule})}})
  const wrapper = mount(withTestPageService(Host), {global: {plugins: [ElementPlus, Spark.createPlugin()],
    components: {'el-table': ElTable, 'el-table-column': ElTableColumn},
    stubs: {SparkComponentRenderer: false}}})
  instances.push({wrapper, runtime}); await flushPromises(); await flushPromises()
  return {ds, source, http, runtime, wrapper, options}
}

it('binds a native derived view, preserves the source scope and switches voided-step filtering without copying rows', async () => {
  const {ds, source, http, runtime, wrapper, options} = await fixture()
  const rendered = wrapper.findComponent(RendererTable)
  expect(rendered.exists()).toBe(true)
  const key = rendered.props('dataViewKey') as DataViewKey
  expect(key.startsWith(`${FLOW_WORKBENCH_SCENARIO_ID}@Steps@`)).toBe(true)
  expect(runtime.resolveView(key)?.rows.map(row => row['rowid'])).toEqual(['A'])
  options.showVoided = true; await flushPromises()
  expect(runtime.resolveView(key)?.rows.map(row => row['rowid'])).toEqual(['A','B'])
  expect(source.rows.map(row => row['rowid'])).toEqual(['A','B','C'])
  expect(http.saves).toHaveLength(0)
  wrapper.unmount()
  expect(ds.getTable('Steps')!.viewList.map(view => view.viewId)).toEqual(['default'])
})

it('keeps original field visibility in the standard bound table', async () => {
  const {wrapper} = await fixture(true)
  expect(wrapper.findComponent(RendererTable).exists()).toBe(true)
  expect(wrapper.text()).not.toContain('收到的正常步骤')
})

it('routes start-time header sorting through the derived query view only', async () => {
  const {runtime, source, wrapper, http} = await fixture()
  const table = wrapper.getComponent(RendererTable)
  const header = table.findAll('th').find(item => item.text() === '开始时间')
  expect(header?.classes()).toContain('is-sortable')
  await header?.trigger('click')
  await flushPromises()
  const key = table.props('dataViewKey') as DataViewKey
  expect(runtime.resolveView(key)?.sortExpression).toEqual([{field: 'STARTTIME', direction: 'asc'}])
  expect(http.reads.at(-1)).toMatchObject({table: 'Steps', data: {
    Table: [{Fields: expect.arrayContaining([expect.objectContaining({Name: 'STARTTIME', OrderType: 'ascending'})])}],
  }})
  expect(source.sortExpression).toBeUndefined()
})

it('withdraws the drilldown when its original source query is retargeted', async () => {
  const {ds, source, wrapper} = await fixture()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(true)
  source.queryContext = {WFOBJID: 'WF-2'}
  await flushPromises()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
  expect(ds.getTable('Steps')!.viewList.map(view => view.viewId)).toEqual(['default'])
})

it('releases the derived view when its source is disposed', async () => {
  const {ds, wrapper} = await fixture()
  ds.getTable('Steps')!.destroyView('default')
  await flushPromises()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
  expect(ds.getTable('Steps')!.viewList).toHaveLength(0)
})

it('queries sent, edge and all-step scopes through the same original source', async () => {
  const {runtime, wrapper, options} = await fixture()
  const rows = () => runtime.resolveView(wrapper.findComponent(RendererTable).props('dataViewKey') as DataViewKey)?.rows.map(row => row['rowid'])
  delete options.receivedNodeId; options.sentNodeId = 'N1'; await flushPromises()
  expect(rows()).toEqual(['C'])
  options.receivedNodeId = 'N2'; await flushPromises()
  expect(rows()).toEqual(['C'])
  delete options.sentNodeId; delete options.receivedNodeId; await flushPromises()
  expect(rows()).toEqual(['A','C'])
  options.showVoided = true; await flushPromises()
  expect(rows()).toEqual(['A','B','C'])
  options.viewKey = 'Steps@default'; await flushPromises()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
  expect(wrapper.text()).toContain('scenarioId@modelName@viewId')
})

it('keeps the current drilldown after an older node query completes late', async () => {
  const {runtime, source, http, wrapper, options} = await fixture()
  let releaseOldQuery!: () => void
  const pending = new Promise<void>(resolve => { releaseOldQuery = resolve })
  http.beforeDefinitionRead = async () => {
    delete http.beforeDefinitionRead
    await pending
  }
  const reads = http.reads.length
  options.showVoided = true
  await flushPromises()
  expect(http.reads).toHaveLength(reads + 1)
  delete options.receivedNodeId
  options.sentNodeId = 'N1'
  await flushPromises()
  const key = wrapper.getComponent(RendererTable).props('dataViewKey') as DataViewKey
  const current = runtime.resolveView(key)
  expect(current?.rows.map(row => row['rowid'])).toEqual(['C'])
  releaseOldQuery()
  await flushPromises()
  expect(runtime.resolveView(key)).toBe(current)
  expect(current?.rows.map(row => row['rowid'])).toEqual(['C'])
  expect(source.rows.map(row => row['rowid'])).toEqual(['A', 'B', 'C'])
})

it.each(['instance', 'model', 'unknown', 'received', 'sent', 'voided', 'hidden', 'sort', 'kind', 'masked-kind'] as const)('withdraws a mismatched drilldown result (%s)', async fault => {
  const {http, source, wrapper, options, ds} = await fixture()
  const row: Record<string, unknown> = {...http.records['Steps']![0]!, description: '错误结果不得展示'}
  if (fault === 'instance' || fault === 'sort') row['WFOBJID'] = 'WF-2'
  if (fault === 'model') row['FlowID'] = 'FM-2'
  if (fault === 'unknown') row['rowid'] = 'NEW'
  if (fault === 'kind') row['STEPTYPE'] = 12
  if (fault === 'masked-kind') http.hiddenFields['Steps'] = ['STEPTYPE']
  if (fault === 'received') row['ReceiveNodeModelId'] = 'N2'
  if (fault === 'sent') row['SendNodeModelId'] = 'N9'
  if (fault === 'voided') row['StepState'] = '2'
  if (fault === 'hidden') http.hiddenFields['Steps'] = ['WFOBJID']
  http.records['Steps'] = [row]
  http.beforeDefinitionRead = async () => {
    // 模拟服务忽略过滤表达式。原查询和页面仍提交完整筛选条件。
    const body = http.reads.at(-1)?.data
    if (body && typeof body === 'object' && 'Table' in body && Array.isArray(body.Table)) Reflect.deleteProperty(body.Table[0], 'Filter')
  }
  if (fault === 'sort') {
    const header = wrapper.getComponent(RendererTable).findAll('th').find(item => item.text() === '开始时间')
    await header!.trigger('click')
  } else options.sentNodeId = 'N0'
  await flushPromises()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
  expect(wrapper.text()).toContain('步骤钻取')
  expect(wrapper.text()).not.toContain('错误结果不得展示')
  expect(source.rows.map(item => item['rowid'])).toEqual(['A', 'B', 'C'])
  expect(ds.getTable('Steps')!.viewList).toEqual([source])
  expect(http.saves).toHaveLength(0)
})

it.each(['empty', 'missing-voided', 'missing-other', 'state', 'hidden-state', 'sent', 'received', 'sort'] as const)(
  'withdraws a drilldown when the reported count agrees but original step evidence differs (%s)', async fault => {
    const {source, http, wrapper, options, ds} = await fixture()
    const rows = http.records['Steps']!
    if (fault === 'empty' || fault === 'sort') http.records['Steps'] = []
    if (fault === 'missing-voided') http.records['Steps'] = rows.filter(row => row['rowid'] !== 'B')
    if (fault === 'missing-other') http.records['Steps'] = rows.filter(row => row['rowid'] !== 'C')
    if (fault === 'state') rows[0]!['StepState'] = '1'
    if (fault === 'hidden-state') http.hiddenFields['Steps'] = ['StepState']
    if (fault === 'sent') rows[0]!['SendNodeModelId'] = 'N9'
    if (fault === 'received') rows[2]!['ReceiveNodeModelId'] = 'N9'
    if (fault === 'sort') {
      const header = wrapper.getComponent(RendererTable).findAll('th').find(item => item.text() === '开始时间')
      await header!.trigger('click')
    } else if (fault === 'missing-other' || fault === 'received') delete options.receivedNodeId
    else options.showVoided = true
    await flushPromises()
    expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    expect(wrapper.text()).toContain('步骤钻取失败')
    expect(ds.getTable('Steps')!.viewList).toEqual([source])
    expect(source.rows.map(row => row['rowid'])).toEqual(['A','B','C'])
    expect(http.saves).toHaveLength(0)
  },
)

it('allows an empty drilldown when no original step belongs to the selected node', async () => {
  const {runtime, wrapper, options} = await fixture()
  options.receivedNodeId = 'N9'
  await flushPromises()
  const table = wrapper.getComponent(RendererTable)
  expect(runtime.resolveView(table.props('dataViewKey') as DataViewKey)?.rows).toEqual([])
  expect(wrapper.text()).not.toContain('步骤钻取失败')
})

it.each(['SendUserId', 'ReceiveUserId', 'STATUS'])('does not combine a changed %s with the original graph evidence', async field => {
  const {http, wrapper, options} = await fixture()
  http.records['Steps']![0]![field] = field === 'STATUS' ? '0' : 'U3'
  options.showVoided = true
  await flushPromises()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
  expect(wrapper.text()).toContain('步骤钻取失败')
  expect(http.saves).toHaveLength(0)
})

it('keeps a permitted detail without exposing newly hidden participant references', async () => {
  const {http, wrapper, options} = await fixture()
  http.hiddenFields['Steps'] = ['SendUserId', 'ReceiveUserId', 'SendUserName', 'ReceiveUserName']
  options.showVoided = true
  await flushPromises()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(true)
  expect(wrapper.text()).not.toContain('同名')
  expect(wrapper.text()).not.toContain('U2')
})

it.each(['source', 'detail', 'both', 'removed', 'sorted'])('withdraws the open table when original drilldown evidence changes (%s)', async fault => {
  const {runtime, wrapper, source, http, ds} = await fixture()
  const table = wrapper.getComponent(RendererTable)
  const detail = runtime.resolveView(table.props('dataViewKey') as DataViewKey)!
  if (fault === 'sorted') {
    await table.findAll('th').find(item => item.text() === '开始时间')!.trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(RendererTable).exists()).toBe(true)
  }
  const reads = http.reads.length
  if (fault === 'source' || fault === 'both') source.rows[0]!['STEPTYPE'] = '3'
  if (fault === 'both') detail.rows[0]!['STEPTYPE'] = '3'
  if (fault === 'detail' || fault === 'sorted') detail.rows[0]!['ReceiveUserId'] = 'U9'
  if (fault === 'removed') detail.rows.splice(0, 1)
  const changed = fault === 'source' ? source : detail
  changed.events.emit('rowsChanged')
  await flushPromises()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
  expect(wrapper.text()).toContain('步骤钻取失败')
  expect(ds.getTable('Steps')!.viewList).toEqual([source])
  expect(http.reads).toHaveLength(reads)
  expect(http.saves).toHaveLength(0)
})

it('retains an unchanged open table across row notifications and releases both observers on unmount', async () => {
  const {runtime, wrapper, source, http} = await fixture()
  const detail = runtime.resolveView(wrapper.getComponent(RendererTable).props('dataViewKey') as DataViewKey)!
  const reads = http.reads.length
  source.events.emit('rowsChanged')
  detail.events.emit('rowsChanged')
  await flushPromises()
  expect(wrapper.findComponent(RendererTable).exists()).toBe(true)
  wrapper.unmount()
  expect(detail.destroyed).toBe(true)
  source.events.emit('rowsChanged')
  expect(http.reads).toHaveLength(reads)
})
