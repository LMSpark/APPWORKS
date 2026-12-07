import {config, DOMWrapper, flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import ElementPlus from 'element-plus'
import {createDynamicRouter} from '@spark-appworks/spark-app'
import {registerAllRenderers, Spark} from '@spark-appworks/spark-component'
import {DataSpaceRuntimeApi, type DataSet} from '@spark-appworks/spark-data'
import {ScenarioViewConfig, type ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import {assembleLowcodeRuntimeNavigation} from '@/platform-adapters/application-access/lowcode-navigation'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/lowcode-data-space-assembler'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/lowcode-data-space-runtime'
import {resolveSystemScenarioResource} from '@/registries/system-scenario-registry'
import {buildComponentMap} from '@/registries/vue-page-registry'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../../page/structured-config/catalog/structured-config-catalog.fixture'
import {IncompleteAppointmentPageBackend} from './appointment-page.fixture'

vi.mock('@/platform-adapters/data-space/lowcode-data-space-runtime', () => ({loadLowcodeRuntimeScenario: vi.fn()}))

const projectId = '9D23288E069FF46DFEDC74A96AE24986', scenarioId = 'D0F50B4D8FC7F7AA7CF460D729809123'
const target = 'vue:/AttendanceView', path = `/apps/${projectId}/AttendanceView`, modelName = 'pmp_crm_attendance'
const scenarioFiles = import.meta.glob('../../../../config/pages/application/crm/*/pagedata.json', {query: '?raw', import: 'default'})
const attendance = {id: 'SIGN-1', attendance_no: '同名单号', attendance_date: '2026-12-05', attendance_time: '2026-12-05 09:23:00',
  updated_at: '2026-12-05 09:24:00', visit_no: '拜访原单号', customer_id: 'CRM-1', customer_code: 'CUS-CODE',
  customer_name_snapshot: '签到客户历史快照', contact_name: '可读联系人', visitor_user_id: 'PERSON-1', visitor_user_name: '外勤姓名历史快照',
  visit_address: '原签到地址', sign_type: '到场', longitude: '114.321', latitude: '30.567', remark: '原签到备注', status: '已签到', is_deleted: 0}
const appointment = {rowid: 'APPOINTMENT-1', UserID: 'PERSON-1', UserName: '目前任职姓名', DepName: '获准任职部门', JobName: '外勤岗位甲', lingma_sys_is_delete: 0}
const definitions = {
  [modelName]: {id: 'C9F521A1430F43C5AF716BC4B6BD03B7', key: 'id', fields: Object.keys(attendance)},
  Base_User_DJ: {id: 'A1A968E34B10434C8AF178E61E0BC1EC', key: 'rowid', fields: Object.keys(appointment)},
}
const leaf: ProjectBlueprintRecord = {projectId, nodeId: scenarioId, parentNodeId: 'ROOT', kind: 'page', capability: {name: '外勤签到'},
  navigation: {title: '外勤签到', target, order: 1, publishInMenu: true, beginGroup: false, showChildren: false},
  dataSpace: {scenarioId, models: []}, source: {}}
const originalStubs = {...config.global.stubs}
beforeEach(() => {
  vi.setSystemTime(new Date(2026, 11, 5, 12))
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-table', 'el-table-column', 'el-button', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
})
afterEach(() => {config.global.stubs = originalStubs; vi.useRealTimers(); vi.unstubAllGlobals(); vi.mocked(loadLowcodeRuntimeScenario).mockReset()})

async function open(http = new ApiBackend()) {
  http.primaryKeys[modelName] = 'id'
  http.records[modelName] = [attendance,
    {...attendance, id: 'SIGN-OLD', attendance_date: '2026-11-30', customer_name_snapshot: '上月同单号客户'},
    {...attendance, id: 'SIGN-FUTURE', attendance_date: '2026-12-06', customer_name_snapshot: '未来签到'},
    {...attendance, id: 'SIGN-DEL', is_deleted: 1, customer_name_snapshot: '已删除签到'}]
  http.records['Base_User_DJ'] = [appointment, {...appointment, rowid: 'APPOINTMENT-2', JobName: '外勤岗位乙'},
    {...appointment, rowid: 'PERSON-1', UserID: 'ANOTHER', UserName: '误按任职行键的人名'},
    {...appointment, rowid: 'APPOINTMENT-DEL', lingma_sys_is_delete: 1, UserName: '已删除任职姓名'}]
  for (const name of Object.keys(definitions)) http.paginatedTables.add(name)
  const models = Object.entries(definitions).flatMap(([name, definition]) => buildFormalModels({[name]: definition.fields}).map(model => ({
    ...model, id: definition.id, primaryKey: definition.key, fields: model.fields.map(field => ({...field, modelId: definition.id,
      primaryKey: field.name === definition.key, type: field.name === 'is_deleted' || field.name === 'lingma_sys_is_delete' ? 'bit' : 'varchar'}))})))
  const executor = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'CRM-attendance-fixture', headers: {'X-AppId': projectId}})})
  const dataSets: DataSet[] = []
  vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async command => {
    expect(command).toMatchObject({projectId, scenarioId})
    const entry = resolveSystemScenarioResource(scenarioId)
    const source = entry ? await scenarioFiles[`../../../../${entry.path}`]?.() : undefined
    if (typeof source !== 'string') throw Error('Missing registered attendance scenario')
    const dataSet = new LowcodeDataSpaceAssembler(executor, http).assemble({config: new ScenarioViewConfig(scenarioId, source),
      space: {dataSpaceId: scenarioId, name: '外勤签到'}, models, relations: []}).dataSet
    dataSets.push(dataSet)
    return dataSet
  })
  const fallback = defineComponent({render: () => h('p', '无业务入口')})
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: fallback}, {path: '/:pathMatch(.*)*', component: fallback}]})
  let granted = true
  const dynamic = createDynamicRouter({router, pageComponent: fallback, componentMap: await buildComponentMap(),
    applicationPathPrefix: '/apps/:projectId', isAuthenticated: () => true,
    loadNavigation: async () => assembleLowcodeRuntimeNavigation({projectId, applicationName: 'CRM', navigationRootId: 'ROOT', records: [leaf],
      authorization: {items: granted ? [{id: scenarioId, formKey: scenarioId, target, targetKind: 'vue', children: []}] : [], contexts: []}})})
  await dynamic.registerRoutes()
  await router.push(path)
  const body = new DOMWrapper(document.body)
  const wrapper = mount(RouterView, {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  const click = async (label: string) => {
    const button = body.findAll('button').find(element => element.text().trim() === label)
    if (!button) throw Error(`缺少签到操作「${label}」`)
    await button.trigger('click')
    await flushPromises()
  }
  const revoke = async () => {granted = false; await dynamic.refreshRoutes()}
  return {http, body, wrapper, router, dataSets, click, revoke}
}

it('reads the current month and exact signed attendance, preserving snapshots and separately paging original-person appointments', async () => {
  const f = await open()
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('签到客户历史快照'))
    expect(f.wrapper.text()).not.toMatch(/上月同单号客户|未来签到|已删除签到/)
    expect(f.http.reads.map(read => read.table)).toEqual([modelName])
    expect(JSON.stringify(f.http.reads[0]?.data)).toMatch(/2026-12-01.*2026-12-05/)
    await f.click('查看详情')
    await vi.waitFor(() => expect(f.body.text()).toContain('拜访原单号'))
    await vi.waitFor(() => expect(f.body.text()).toContain('外勤岗位乙'))
    expect(f.body.text()).toContain('外勤姓名历史快照')
    expect(f.body.text()).toContain('外勤岗位甲')
    expect(f.body.text()).toContain('114.321')
    expect(f.body.text()).not.toMatch(/上月同单号客户|误按任职行键的人名|已删除任职姓名/)
    expect(JSON.stringify(f.http.reads[1]?.data)).toContain('SIGN-1')
    expect(JSON.stringify(f.http.reads[1]?.data)).not.toContain('同名单号')
    expect(f.http.reads.map(read => read.table)).toEqual([modelName, modelName, 'Base_User_DJ'])
    await f.click('关闭')
    await f.wrapper.get('input[placeholder="客户名称或编号"]').setValue('CUS-CODE')
    await f.click('查询')
    expect(f.wrapper.text()).not.toContain('上月同单号客户')
    expect(JSON.stringify(f.http.reads.at(-1)?.data)).toMatch(/2026-12-01.*2026-12-05/)
    await f.click('重置')
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('上月同单号客户'))
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('does not dispatch attendance detail if preparing its query invalidates the source list', async () => {
  const f = await open()
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('签到客户历史快照'))
    const detail = f.dataSets[0]?.getView(modelName, 'byId'), list = f.dataSets[0]?.getView(modelName)
    if (!list || !detail) throw Error('Missing formal attendance views')
    const expire = () => {
      detail.events.off('configChanged', expire)
      list.filterExpression = {field: 'attendance_date', operator: 'eq', value: '2026-12-04'}
    }
    detail.events.on('configChanged', expire)
    await f.click('查看详情')
    expect(f.http.reads.map(read => read.table)).toEqual([modelName])
    await vi.waitFor(() => expect(f.body.text()).not.toContain('签到详情'))
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('keeps hidden personnel references out of requests and releases the original attendance instance on withdrawal', async () => {
  const f = await open()
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('签到客户历史快照'))
    f.http.maskedFields[modelName] = ['visitor_user_id']
    await f.click('查看详情')
    await vi.waitFor(() => expect(f.body.text()).toContain('拜访原单号'))
    expect(f.http.reads.map(read => read.table)).toEqual([modelName, modelName])
    await f.revoke()
    await vi.waitFor(() => expect(f.dataSets[0]?.destroyed).toBe(true))
    await f.router.push('/'); await f.router.push(path); await flushPromises()
    expect(f.body.text()).not.toContain('拜访原单号')
    expect(f.http.reads).toHaveLength(2)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('retries the original later page of attendance appointments and independently reopens at page one', async () => {
  const http = new IncompleteAppointmentPageBackend(2)
  const f = await open(http)
  try {
    for (let index = 3; index <= 11; index++) {
      http.records['Base_User_DJ']?.push({...appointment, rowid: `PAGE-APPOINTMENT-${index}`, JobName: `分页任职 ${index}`})
    }
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('签到客户历史快照'))
    await f.click('查看详情')
    await vi.waitFor(() => expect(f.body.text()).toContain('外勤岗位甲'))
    await f.body.get('[role="dialog"] button.btn-next:not([disabled])').trigger('click')
    await vi.waitFor(() => expect(f.body.text()).toContain('无法确认任职的分页结果'))
    expect(f.body.text()).toContain('外勤姓名历史快照')
    expect(f.body.text()).not.toContain('分页任职 11')
    http.incomplete = false
    await f.click('重试读取任职')
    await vi.waitFor(() => expect(f.body.text()).toContain('分页任职 11'))
    const reads = () => http.reads.filter(read => read.table === 'Base_User_DJ')
    expect(reads()).toHaveLength(3)
    expect(reads()[1]?.data).toMatchObject({PageParam: {index: 2, size: 10}})
    expect(reads()[2]?.data).toEqual(reads()[1]?.data)
    await f.click('关闭')
    await f.click('查看详情')
    await vi.waitFor(() => expect(f.body.text()).toContain('外勤岗位甲'))
    expect(reads()[3]?.data).toMatchObject({PageParam: {index: 1, size: 10}})
    expect(http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})
