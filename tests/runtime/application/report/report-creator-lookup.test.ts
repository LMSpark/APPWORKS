import {afterEach, expect, it, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView, useRoute} from 'vue-router'
import ElementPlus from 'element-plus'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {RendererTable, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import ReportPage from '@/views/features/integration/report/ui/report-management-page.vue'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import * as loader from '@/platform-adapters/data-space/runtime'
import scenario from '../../../../config/pages/integration/report-management/pagedata.json'
import {SystemPageIdentityPool} from '../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import {withTestPageService} from '../../../support/helpers/page-service-host'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../../page/structured-config/catalog/structured-config-catalog.fixture'

let wrapper: VueWrapper | undefined
const originalStubs = config.global.stubs
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  config.global.stubs = originalStubs
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function backend() {
  const http = new ApiBackend()
  http.primaryKeys['Base_UserInfo'] = 'ID'
  http.records = {
    Base_ReportInfo: [{rowid: 'REPORT', RptName: '原业务报表', createuser: 'C-DIRECTORY', version_id: 'VERSION'}],
    Base_Report: [{rowid: 'VERSION', RptID: 'REPORT', Version: '历史版本甲', State: '1', createuser: 'C-VERSION'}],
    Base_UserInfo: [
      {ID: 'PHYSICAL-DIRECTORY', rowid: 'C-DIRECTORY', UserName: '报表创建人甲'},
      {ID: 'PHYSICAL-VERSION', rowid: 'C-VERSION', UserName: '版本创建人乙'},
      {ID: 'C-DIRECTORY', rowid: 'C-UNRELATED', UserName: '无关同号人员'},
    ],
  }
  return http
}

async function openReport(http: ApiBackend, projectId = 'REPORT-APP') {
  const tables = Object.entries(scenario.tables)
  const entries = Object.fromEntries(tables.map(([name, table]) => [name, [...new Set([
    name === 'Base_UserInfo' ? 'ID' : 'rowid',
    ...Object.values(table.views).flatMap(view => view.queryConfig.fields),
  ])]]))
  const modelIds = new Map(tables.map(([name, table]) => [name, table.modelBinding.modelId]))
  const models = buildFormalModels(entries, name => {
    const id = modelIds.get(name)
    if (!id) throw Error(`缺少报表模型 ${name}`)
    return id
  }).map(model => {
    if (model.metaName === 'Base_UserInfo' && http.primaryKeys['Base_UserInfo'] === 'rowid') {
      return {...model, primaryKey: 'rowid', fields: model.fields.map(field => ({...field, primaryKey: field.name === 'rowid'}))}
    }
    return model
  })
  const api = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'report-test', headers: {'X-AppId': projectId}})})
  const {dataSet} = new LowcodeDataSpaceAssembler(api, http).assemble({models, relations: [],
    config: new ScenarioViewConfig(scenario.scenarioId, JSON.stringify(scenario)),
    space: {dataSpaceId: scenario.scenarioId, name: '报表'},
  })
  vi.spyOn(loader, 'loadLowcodeRuntimeScenario').mockResolvedValueOnce(dataSet)
  const path = `/apps/${projectId}/reports`
  const pool = new SystemPageIdentityPool()
  const native = defineComponent({setup() {
    const instance = pool.get(useRoute(), {scope: 'application', projectId, path, nodeId: 'REPORT-PAGE',
      title: '业务报表管理', pageId: 'REPORT-PAGE', explicitQuery: {}, component: ReportPage})
    return () => h(instance.view)
  }})
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: native,
    meta: {nodeId: 'REPORT-PAGE', blueprintScenarioId: scenario.scenarioId, systemPageIdentityState: 'resolved'}}]})
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  await router.push(path)
  const mounted = mount(withTestPageService(RouterView, router), {
    attachTo: document.body, global: {stubs: {transition: false}, plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  wrapper = mounted
  return {mounted, dataSet}
}

function peopleReads(http: ApiBackend): string[] {
  return http.reads.filter(read => read.table === 'Base_UserInfo').map(read => JSON.stringify(read.data))
}

it('refuses a creator model using the reference as its physical key', async () => {
  const http = backend()
  http.primaryKeys['Base_UserInfo'] = 'rowid'
  const {mounted} = await openReport(http)
  await vi.waitFor(() => expect(mounted.text()).toContain('原业务报表'))
  await vi.waitFor(() => expect(mounted.text()).toContain('创建人视图缺少正式人员主键 ID'))
  expect(mounted.text()).not.toContain('报表创建人甲')
  expect(peopleReads(http)).toHaveLength(0)
  expect(http.saves).toHaveLength(0)
})

it('matches numeric and textual creator references separately in the rendered list', async () => {
  const http = backend()
  http.records['Base_ReportInfo'] = [
    {rowid: 'ONE', RptName: '数字引用报表', createuser: 17},
    {rowid: 'TWO', RptName: '文本引用报表', createuser: '17'},
  ]
  http.records['Base_UserInfo'] = [
    {ID: 'P1', rowid: 17, UserName: '数字创建人'},
    {ID: 'P2', rowid: '17', UserName: '文本创建人'},
  ]
  const {mounted} = await openReport(http)
  const row = (name: string) => mounted.findAll('tr').find(item => item.text().includes(name))?.text()
  await vi.waitFor(() => expect(row('数字引用报表')).toContain('数字创建人'))
  expect(row('文本引用报表')).toContain('文本创建人')
  expect(http.saves).toHaveLength(0)
})

it('keeps the admitted report visible and retries only its creator lookup when people reading fails', async () => {
  const http = backend()
  http.beforeDefinitionRead = async table => {
    if (table === 'Base_UserInfo') throw Error('人员姓名暂不可读')
  }
  const {mounted} = await openReport(http)
  await vi.waitFor(() => expect(mounted.text()).toContain('原业务报表'))
  await vi.waitFor(() => expect(mounted.text()).toContain('人员姓名暂不可读'))
  const originalReportReads = http.reads.filter(read => read.table === 'Base_ReportInfo').length
  delete http.beforeDefinitionRead
  const retry = mounted.findAll('button').find(button => button.text() === '重试姓名读取')
  if (!retry) throw Error('缺少只读重试入口')
  await retry.trigger('click')
  await vi.waitFor(() => expect(mounted.text()).toContain('报表创建人甲'))
  expect(http.reads.filter(read => read.table === 'Base_ReportInfo')).toHaveLength(originalReportReads)
  expect(http.saves).toHaveLength(0)
})

it('queries directory and version creator keys separately without treating the physical key as a reference', async () => {
  const http = backend()
  const {mounted} = await openReport(http)
  await vi.waitFor(() => expect(mounted.text()).toContain('报表创建人甲'))
  expect(mounted.text()).not.toContain('无关同号人员')
  expect(peopleReads(http)).toHaveLength(1)
  expect(peopleReads(http)[0]).toContain('C-DIRECTORY')
  expect(peopleReads(http)[0]).not.toContain('C-VERSION')

  const action = mounted.findAll('button').find(button => button.text() === '历史版本')
  if (!action) throw Error('缺少历史版本入口')
  await action.trigger('click')
  await flushPromises()
  await vi.waitFor(() => expect(document.body.textContent).toContain('版本创建人乙'))
  expect(mounted.findAllComponents(RendererTable)).toHaveLength(2)
  expect(mounted.text()).toContain('报表创建人甲')
  expect(peopleReads(http)).toHaveLength(2)
  expect(peopleReads(http)[1]).toContain('C-VERSION')
  expect(peopleReads(http)[1]).not.toContain('C-DIRECTORY')
  expect(http.saves).toHaveLength(0)
})

it('keeps a readable reference when its name is hidden and issues no lookup for a hidden source reference', async () => {
  const http = backend()
  http.hiddenFieldsById['Base_UserInfo'] = {'PHYSICAL-DIRECTORY': ['UserName']}
  const {mounted} = await openReport(http)
  await vi.waitFor(() => expect(mounted.text()).toContain('部分报表创建人姓名不可用'))
  expect(mounted.text()).toContain('C-DIRECTORY')
  expect(mounted.text()).not.toContain('报表创建人甲')
  expect(peopleReads(http)).toHaveLength(1)

  mounted.unmount()
  http.hiddenFieldsById['Base_ReportInfo'] = {REPORT: ['createuser']}
  const reopened = await openReport(http, 'SECOND-REPORT-APP')
  await vi.waitFor(() => expect(reopened.mounted.text()).toContain('原业务报表'))
  expect(reopened.mounted.text()).not.toContain('C-DIRECTORY')
  expect(peopleReads(http)).toHaveLength(1)
})

it('keeps names from the new report result when an earlier lookup completes later', async () => {
  const http = backend()
  let releaseOld = () => {}
  const old = new Promise<void>(resolve => {releaseOld = resolve})
  let queries = 0
  http.beforeDefinitionRead = async table => {
    if (table === 'Base_UserInfo' && ++queries === 1) await old
  }
  const {mounted, dataSet} = await openReport(http)
  try {
    await vi.waitFor(() => expect(queries).toBe(1))
    http.records['Base_ReportInfo'] = [{rowid: 'NEW-REPORT', RptName: '后读报表', createuser: 'C-VERSION'}]
    const directory = dataSet.getView('Base_ReportInfo')
    expect((await directory?.requestRefresh({defer: false}))?.refreshStatus).toBe('read')
    releaseOld()
    await vi.waitFor(() => expect(mounted.text()).toContain('版本创建人乙'))
    expect(mounted.text()).toContain('后读报表')
    expect(mounted.text()).not.toContain('报表创建人甲')
    expect(mounted.text()).not.toContain('创建人姓名读取失败')
    expect(peopleReads(http)[1]).toContain('C-VERSION')
  } finally {releaseOld()}
})
