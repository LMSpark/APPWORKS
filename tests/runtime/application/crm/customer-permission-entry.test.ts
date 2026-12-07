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
import {buildComponentMap} from '@/registries/vue-page-registry'
import pagedata from '../../../../config/pages/application/crm/customer-permission/pagedata.json?raw'
import scenarios from '../../../../config/pages/system-scenarios.json'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../../page/structured-config/catalog/structured-config-catalog.fixture'
import {IncompleteAppointmentPageBackend} from './appointment-page.fixture'

vi.mock('@/platform-adapters/data-space/lowcode-data-space-runtime', () => ({loadLowcodeRuntimeScenario: vi.fn()}))

const projectId = '9D23288E069FF46DFEDC74A96AE24986', scenarioId = 'DE0B8B98FFDB7BDBA03356A7D79115C1'
const target = 'vue:/CustomerPermissionView', path = `/apps/${projectId}/CustomerPermissionView`, modelName = 'pmp_crm_setting'
const transferTarget = 'vue:/CustomerTransferView', transferPath = `/apps/${projectId}/CustomerTransferView`
const transferScenario = 'B0F3B7A9FC819CB8ACAEFE2F7D3D54AC'
const scenarioFiles = import.meta.glob('../../../../config/pages/application/crm/*/pagedata.json', {query: '?raw', import: 'default'})
const modelId = 'D135D3AB74F34D58A7001ADAE29F6A5B'
const record = {id: 'PERMISSION-1', setting_kind: 'permission', is_deleted: 0, setting_no: 'PERM-1', customer_scope: '客户范围甲',
  customer_id: 'CUS-1', source_owner_user_id: 'USER-SOURCE', target_owner_user_id: 'USER-TARGET', permission_level: '范围限定',
  status: '待应用', approval_status: '待审', setting_date: '2026-12-05', updated_at: '2026-12-05 11:00:00',
  department_name: '设置中的部门', data_range: '已分配客户', notify_user_id: 'USER-NOTIFY',
  effective_date: '2026-12-05', expire_date: '2027-01-05', allow_view: 1, allow_edit: 0, allow_transfer: 0, remark: '不可显示的备注'}
const customer = {id: 'CUS-1', customer_name: '正式客户甲', customer_no: 'CRM-001', is_deleted: 0, lingma_sys_is_delete: 0}
const appointment = {rowid: 'JOB-ROW-1', UserID: 'USER-SOURCE', UserName: '张三授权任职', DepID: 'DEPT-KEY',
  DepName: '任职登记部门名', JobName: '第一任职', lingma_sys_is_delete: 0}
const department = {rowid: 'DEPT-PHYSICAL-ROW', DepID: 'DEPT-KEY', DepName: '现行机构名称', lingma_sys_is_delete: 0}
const definitions = {
  [modelName]: {id: modelId, key: 'id', fields: Object.keys(record)},
  pmp_customer: {id: '96EC40E834ED4FBA9107A259E0FE63F1', key: 'id', fields: Object.keys(customer)},
  Base_User_DJ: {id: '4FD514C48D7540D380D0F14160590BE7', key: 'rowid', fields: Object.keys(appointment)},
  Base_DepartInfo: {id: 'DE70711CA4134B8D894692BE746A3026', key: 'rowid', fields: Object.keys(department)},
}
const leaf: ProjectBlueprintRecord = {projectId, nodeId: scenarioId, parentNodeId: 'ROOT', kind: 'page', capability: {name: '客户数据权限'},
  navigation: {title: '客户数据权限', target, order: 1, publishInMenu: true, beginGroup: false, showChildren: false},
  dataSpace: {scenarioId, models: []}, source: {}}
const transferLeaf: ProjectBlueprintRecord = {...leaf, nodeId: transferScenario, capability: {name: '客户移交'},
  navigation: {title: '客户移交', target: transferTarget, order: 2, publishInMenu: true, beginGroup: false, showChildren: false},
  dataSpace: {scenarioId: transferScenario, models: []}}
const originalStubs = {...config.global.stubs}
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-table', 'el-table-column', 'el-button', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
})
afterEach(() => {config.global.stubs = originalStubs; vi.unstubAllGlobals(); vi.mocked(loadLowcodeRuntimeScenario).mockReset()})

async function open(hideKey = false, initial = path, http = new ApiBackend()) {
  http.primaryKeys[modelName] = 'id'
  http.primaryKeys['pmp_customer'] = 'id'
  http.records[modelName] = [record, {...record, id: 'PERMISSION-2', customer_scope: '客户范围乙', is_deleted: null,
    customer_id: 'CUS-2', source_owner_user_id: 'USER-SECOND', target_owner_user_id: '', notify_user_id: ''},
    {...record, id: 'TRANSFER', setting_kind: 'transfer', setting_no: 'XFER-1', customer_scope: '移交流记录',
      customer_id: 'CUS-2', source_owner_user_id: 'USER-SECOND', status: '待移交', approval_status: '待审'},
    {...record, id: 'TRANSFER-DELETED', setting_kind: 'transfer', is_deleted: 1, customer_scope: '已删除移交流记录'},
    {...record, id: 'DELETED', is_deleted: 1, customer_scope: '已删除记录'}]
  http.records['pmp_customer'] = [customer, {...customer, id: 'CUS-2', customer_name: '正式客户乙'},
    {...customer, id: 'OTHER-CUSTOMER', customer_name: '无关客户'}]
  http.records['Base_User_DJ'] = [appointment,
    {...appointment, rowid: 'JOB-ROW-2', JobName: '第二任职'},
    {...appointment, rowid: 'JOB-ROW-3', UserID: 'USER-TARGET', UserName: '被授权人真实姓名', JobName: '被授权人任职'},
    {...appointment, rowid: 'JOB-ROW-4', UserID: 'USER-SECOND', UserName: '第二设置人员', JobName: '第二设置任职'},
    {...appointment, rowid: 'JOB-ROW-5', UserID: 'OTHER-PERSON', UserName: '无关任职'},
    {...appointment, rowid: 'JOB-DELETED', lingma_sys_is_delete: 1, UserName: '已删任职'}]
  http.records['Base_DepartInfo'] = [department, {...department, rowid: 'DEPT-KEY', DepID: 'OTHER-DEP', DepName: '误用行键的机构'}]
  http.hiddenFields[modelName] = hideKey ? ['id', 'remark'] : ['remark']
  const pagedataConfig = new ScenarioViewConfig(scenarioId, pagedata)
  for (const name of Object.keys(definitions)) http.paginatedTables.add(name)
  const models = Object.entries(definitions).flatMap(([name, definition]) => buildFormalModels({[name]: definition.fields}).map(model => ({
    ...model, id: definition.id, primaryKey: definition.key, fields: model.fields.map(field => ({...field, modelId: definition.id,
      primaryKey: field.name === definition.key, type: field.name === 'is_deleted' || field.name === 'lingma_sys_is_delete' ? 'bit' : 'varchar'}))})))
  const executor = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'CRM-fixture', headers: {'X-AppId': projectId}})})
  const dataSets: DataSet[] = []
  vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async command => {
    expect(command.projectId).toBe(projectId)
    expect([scenarioId, transferScenario]).toContain(command.scenarioId)
    const entry = scenarios.scenarios.find(item => item.scenarioId === transferScenario)
    const source = entry && command.scenarioId === transferScenario ? await scenarioFiles[`../../../../${entry.path}`]?.() : undefined
    const transferIds: Record<string, string> = {pmp_crm_setting: '2CA45D06089F4C448CE9802C6E39C337',
      pmp_customer: 'C9CC66499FC34B7D91A982F04E283455', Base_User_DJ: '0F78011C89104477A3361075B14ACCEB',
      Base_DepartInfo: 'F7AF0C634B0B42CD98B8652A260D4B47'}
    const selectedModels = command.scenarioId === transferScenario ? models.map(model => {
      const id = transferIds[model.metaName]
      if (!id) throw Error('Missing transfer model in fixture')
      return {...model, id, fields: model.fields.map(field => ({...field, id: `${id}-${field.name}`, modelId: id}))}
    }) : models
    if (command.scenarioId === transferScenario && typeof source !== 'string') throw Error('Missing registered transfer scenario')
    const selectedConfig = typeof source === 'string' ? new ScenarioViewConfig(transferScenario, source) : pagedataConfig
    const dataSet = new LowcodeDataSpaceAssembler(executor, http).assemble({config: selectedConfig,
      space: {dataSpaceId: command.scenarioId, name: command.scenarioId === transferScenario ? '客户移交' : '客户数据权限'}, models: selectedModels, relations: []}).dataSet
    dataSets.push(dataSet)
    return dataSet
  })
  const fallback = defineComponent({render: () => h('p', '无业务入口')})
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: fallback},
    {path: '/:pathMatch(.*)*', component: fallback}]})
  const grants = new Set([scenarioId, transferScenario])
  const dynamic = createDynamicRouter({router, pageComponent: fallback, componentMap: await buildComponentMap(),
    applicationPathPrefix: '/apps/:projectId', isAuthenticated: () => true,
    loadNavigation: async () => assembleLowcodeRuntimeNavigation({projectId, applicationName: 'CRM', navigationRootId: 'ROOT', records: [leaf, transferLeaf],
      authorization: {items: [leaf, transferLeaf].filter(item => grants.has(item.nodeId)).map(item => ({id: item.nodeId,
        formKey: item.nodeId, target: item.navigation?.target ?? '', targetKind: 'vue', children: []})), contexts: []}})})
  await dynamic.registerRoutes()
  await router.push(initial); await router.isReady()
  const body = new DOMWrapper(document.body)
  const wrapper = mount(RouterView, {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  const button = async (label: string, index = 0) => {
    const item = body.findAll('button').filter(element => element.text().trim() === label)[index]
    if (!item) throw new Error(`未找到 ${label} 入口`)
    await item.trigger('click')
    await flushPromises()
  }
  const action = (index = 0) => button('查看详情', index)
  const reads = (table: string) => http.reads.filter(read => read.table === table)
  return {http, dataSets, wrapper, body, router, dynamic, action, button, reads,
    setGrant: async (value: boolean, scene = scenarioId) => {
      if (value) grants.add(scene)
      else grants.delete(scene)
      await dynamic.refreshRoutes()
    }}
}

it('opens transfer from its own grant and reads the original transfer record and references without loading permission settings', async () => {
  const f = await open(false, transferPath)
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('移交流记录'))
    expect(f.wrapper.text()).not.toMatch(/客户范围甲|已删除移交流记录/)
    await f.action()
    await vi.waitFor(() => expect(f.body.text()).toContain('正式客户乙'))
    await vi.waitFor(() => expect(f.body.text()).toContain('第二设置人员'))
    expect(f.body.text()).toMatch(/移交人.*接收人/)
    expect(f.body.text()).toContain('待移交')
    expect(f.body.text()).not.toContain('执行移交')
    expect(f.reads(modelName)).toHaveLength(2)
    expect(JSON.stringify(f.reads(modelName)[1]?.data)).toContain('TRANSFER')

    await f.router.push(path)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    expect(f.wrapper.text()).not.toContain('移交流记录')
    expect(f.body.text()).not.toContain('正式客户乙')
    expect(f.dataSets[0]?.destroyed).toBe(true)
    await f.router.push(transferPath)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('移交流记录'))
    expect(f.dataSets.map(dataSet => dataSet.scenarioId)).toEqual([transferScenario, scenarioId, transferScenario])

    await f.setGrant(false, transferScenario)
    await vi.waitFor(() => expect(f.dataSets[2]?.destroyed).toBe(true))
    await f.router.push('/'); await f.router.push(transferPath); await flushPromises()
    expect(f.reads(modelName)).toHaveLength(4)
    await f.router.push(path)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    expect(f.wrapper.text()).not.toContain('移交流记录')
    expect(f.dataSets.map(dataSet => dataSet.scenarioId)).toEqual([transferScenario, scenarioId, transferScenario, scenarioId])
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('keeps a transfer detail closed to related reads when the original response does not expose its record type', async () => {
  const f = await open(false, transferPath)
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('移交流记录'))
    f.http.hiddenFields[modelName] = ['setting_kind']
    await f.action()
    await vi.waitFor(() => expect(f.body.text()).toContain('当前查询无法核对原设置类型'))
    expect(f.reads('pmp_customer')).toHaveLength(0)
    expect(f.reads('Base_User_DJ')).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it.each([
  {entry: path, label: '客户范围甲', customer: '正式客户甲', appointment: '第一任职'},
  {entry: transferPath, label: '移交流记录', customer: '正式客户乙', appointment: '第二设置任职'},
])('retries only the original incomplete appointments in $label', async ({entry, label, customer: customerName, appointment: jobName}) => {
  const http = new IncompleteAppointmentPageBackend()
  const f = await open(false, entry, http)
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain(label))
    await f.action()
    await vi.waitFor(() => expect(f.body.text()).toContain('无法确认任职的分页结果'))
    await vi.waitFor(() => expect(f.body.text()).toContain(customerName))
    expect(f.body.text()).not.toMatch(/第一任职|第二任职|第二设置任职/)
    http.incomplete = false
    await f.button('重试读取任职')
    await vi.waitFor(() => expect(f.body.text()).toContain(jobName))
    expect(f.body.text()).toContain(customerName)
    const reads = f.reads('Base_User_DJ')
    expect(reads).toHaveLength(2)
    expect(reads[1]?.data).toEqual(reads[0]?.data)
    expect(f.reads('pmp_customer')).toHaveLength(1)
    expect(http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('opens the original authorized route, isolates permission rows, reads exact details and removes the instance on revocation', async () => {
  const f = await open()
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    expect(f.wrapper.text()).toContain('客户范围乙')
    expect(f.wrapper.text()).not.toMatch(/移交流记录|已删除记录/)
    const instance = f.dynamic.getSystemPageInstance(f.router.currentRoute.value)
    expect(instance).toBeDefined()
    expect(f.router.currentRoute.value.meta).toMatchObject({nodeId: scenarioId, blueprintScenarioId: scenarioId, systemPageIdentityState: 'resolved'})
    await f.action()
    await vi.waitFor(() => expect(f.body.text()).toContain('USER-NOTIFY'))
    expect(f.body.html()).not.toContain('不可显示的备注')
    expect(JSON.stringify(f.reads(modelName).at(-1)?.data)).toContain('PERMISSION-1')
    expect(f.reads(modelName)).toHaveLength(2)
    expect(f.http.saves).toHaveLength(0)

    await f.setGrant(false)
    await vi.waitFor(() => expect(f.dataSets[0]?.destroyed).toBe(true))
    expect(instance && f.dynamic.getSystemPageInstanceById(instance.instanceId)).toBeUndefined()
    await f.router.push('/'); await f.router.push(path); await flushPromises()
    expect(f.wrapper.text()).not.toContain('客户范围甲')
    expect(f.reads(modelName)).toHaveLength(2)

    await f.router.push('/')
    await f.setGrant(true)
    await f.router.push(path)
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    expect(f.dataSets).toHaveLength(2)
    expect(f.dataSets[1]?.destroyed).toBe(false)
    expect(f.reads(modelName)).toHaveLength(3)
  } finally {f.wrapper.unmount()}
})

it('reads the exact customer, preserves multiple appointments and opens a department by its business key', async () => {
  const f = await open()
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    await f.action()
    await vi.waitFor(() => expect(f.body.text()).toContain('正式客户甲'))
    await vi.waitFor(() => expect(f.body.text()).toContain('第一任职'))
    expect(f.body.text()).toContain('第二任职')
    expect(f.body.text()).toContain('张三授权任职')
    expect(f.body.text()).not.toMatch(/无关客户|无关任职|已删任职|第二设置人员/)
    expect(JSON.stringify(f.reads('Base_User_DJ')[0]?.data)).toContain('USER-SOURCE')
    expect(f.reads('Base_DepartInfo')).toHaveLength(0)
    await f.button('查看任职机构')
    await vi.waitFor(() => expect(f.body.text()).toContain('现行机构名称'))
    expect(f.body.text()).toContain('设置中的部门')
    expect(f.body.text()).not.toContain('误用行键的机构')
    expect(JSON.stringify(f.reads('Base_DepartInfo')[0]?.data)).toContain('DEPT-KEY')
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('queries only reference fields readable on the original setting detail', async () => {
  const f = await open()
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    f.http.hiddenFields[modelName] = ['remark', 'customer_scope', 'source_owner_user_id']
    f.http.hiddenFields['Base_User_DJ'] = ['DepID']
    f.http.maskedFields[modelName] = ['notify_user_id']
    await f.action()
    await vi.waitFor(() => expect(f.body.text()).toContain('被授权人真实姓名'))
    expect(f.reads('pmp_customer')).toHaveLength(0)
    const request = JSON.stringify(f.reads('Base_User_DJ')[0]?.data)
    expect(request).toContain('USER-TARGET')
    expect(request).not.toMatch(/USER-SOURCE|USER-NOTIFY/)
    expect(f.body.text()).not.toMatch(/正式客户甲|张三授权任职/)
    await f.button('查看任职机构')
    expect(f.body.text()).toContain('原任职机构引用不可读取')
    expect(f.reads('Base_DepartInfo')).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('keeps a late appointment result associated with its original setting after reopening another', async () => {
  const f = await open()
  let release: () => void = () => {}
  const pending = new Promise<void>(resolve => {release = () => {resolve()}})
  let held = false
  f.http.beforeDefinitionRead = table => {
    if (table === 'Base_User_DJ' && !held) {held = true; return pending}
    return Promise.resolve()
  }
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    await f.action()
    await vi.waitFor(() => expect(f.reads('Base_User_DJ')).toHaveLength(1))
    await f.button('关闭')
    await f.action(1)
    await vi.waitFor(() => expect(f.body.text()).toContain('第二设置人员'))
    release()
    await flushPromises()
    expect(f.body.text()).toContain('正式客户乙')
    expect(f.body.text()).not.toContain('张三授权任职')
    expect(f.body.text()).not.toContain('正式客户甲')
    expect(f.http.saves).toHaveLength(0)
  } finally {release(); f.wrapper.unmount()}
})

it('reports ambiguous department identity without adopting a name or hiding the original setting', async () => {
  const f = await open()
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    f.http.records['Base_DepartInfo']?.push({...department, rowid: 'OTHER-PHYSICAL-ROW', DepName: '冲突机构名称'})
    await f.action()
    await vi.waitFor(() => expect(f.body.text()).toContain('第一任职'))
    await f.button('查看任职机构')
    await vi.waitFor(() => expect(f.body.text()).toContain('无法确认唯一机构'))
    expect(f.body.text()).toContain('设置中的部门')
    expect(f.body.text()).not.toMatch(/现行机构名称|冲突机构名称/)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it('does not dispatch customer permission detail with an added filter from its preparation notification', async () => {
  const f = await open()
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    const detail = f.dataSets[0]?.getView(modelName, 'byId')
    if (!detail) throw Error('Missing formal permission detail')
    const addFilter = () => {
      detail.events.off('configChanged', addFilter)
      detail.filterExpression = {field: 'customer_scope', operator: 'eq', value: '客户范围甲'}
    }
    detail.events.on('configChanged', addFilter)
    await f.action()
    expect(f.reads(modelName)).toHaveLength(1)
    await vi.waitFor(() => expect(f.body.text()).toContain('详情查询范围已变化'))
    expect(f.reads('Base_User_DJ')).toHaveLength(0)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})

it.each([true, false])('never claims exact detail when its key is hidden or the original record is gone (%s)', async hideKey => {
  const f = await open(hideKey)
  try {
    await vi.waitFor(() => expect(f.wrapper.text()).toContain('客户范围甲'))
    if (!hideKey) f.http.records[modelName] = f.http.records[modelName]?.filter(item => item['id'] !== 'PERMISSION-1') ?? []
    await f.action()
    await vi.waitFor(() => expect(f.body.text()).toContain(hideKey ? '原设置键不可读取或已失效' : '未能按原设置键确认唯一详情'))
    expect(f.body.html()).not.toContain('USER-NOTIFY')
    expect(f.http.reads).toHaveLength(hideKey ? 1 : 2)
    expect(f.http.saves).toHaveLength(0)
  } finally {f.wrapper.unmount()}
})
