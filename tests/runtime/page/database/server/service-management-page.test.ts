import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {config, DOMWrapper, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import ElementPlus from 'element-plus'
import {registerAllRenderers, RendererFilter, RendererTable, Spark, SparkPageRenderer} from '@spark-appworks/spark-component'
import {createMemoryHistory, createRouter} from 'vue-router'
import {defineComponent, h} from 'vue'
import {provideTestPageService} from '../../../../support/helpers/page-service-host'
import ServiceManagementPage from '@/views/features/data-platform/database-management/ui/service-management-page.vue'
import {LowcodeDatabaseServer} from '@/platform-adapters/resources/database/server/resource'
import {DATABASE_SERVER_REGISTER_COLUMNS, DATABASE_SERVER_TYPE_OPTIONS} from '@/platform-adapters/resources/database/server/catalog-metadata'
import {
  databaseServerCanCreate,
  requireDatabaseServerView,
} from '@/platform-adapters/resources/database/server/view-ops'
import {
  DATABASE_SERVER_SCENARIO_ID,
  DatabaseServerHttp,
  bootstrapDatabaseServerRuntime,
} from './resource.fixture'

const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn()}))
let http: DatabaseServerHttp, runtime: DataSpaceRuntimeApi
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeApi: {readRequestScope: service.readRequestScope, application: {get: () => ({application: {id: 'APP'}})}, dataSpace: {design: service, get runtime() {return runtime}}},
}))

const sets: DataSet[] = []
const wrappers: VueWrapper[] = []
const originalStubs = {...config.global.stubs}

beforeEach(() => {
  http = new DatabaseServerHttp()
  runtime = bootstrapDatabaseServerRuntime(http, service)
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  sets.splice(0).forEach(dataSet => dataSet.destroy())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

async function open(scenarioId: string): Promise<VueWrapper> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{path: '/', component: ServiceManagementPage, meta: {blueprintScenarioId: scenarioId}}],
  })
  await router.push('/')
  await router.isReady()
  const host = defineComponent({setup: () => {
    provideTestPageService(router)
    return () => h(ServiceManagementPage)
  }})
  const wrapper = mount(host, {
    attachTo: document.body,
    global: {plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  wrappers.push(wrapper)
  await flushPromises()
  await flushPromises()
  return wrapper
}

describe('service-management-page', () => {
  it('loads the server catalog when blueprintScenarioId is bound', async () => {
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    await flushPromises()
    const runtime = wrapper.getComponent(SparkPageRenderer).props('pageRuntime')
    expect(runtime?.tool.toDefinition().rule[0]?.id).toBe('server-directory')
    expect(wrapper.text()).toContain('服务器管理')
    expect(http.requests.some(request => JSON.stringify(request.data).includes('Base_serverInfo'))).toBe(true)
    const table = wrapper.findComponent(RendererTable)
    expect(table.exists()).toBe(true)
    expect(runtime?.resolveView(table.props('dataViewKey')!)).toBe(runtime?.getDataSet(DATABASE_SERVER_SCENARIO_ID)?.getView('Base_serverInfo'))
    const header = table.find('.el-table__header-wrapper').text()
    expect(header).toContain('服务器名称')
    expect(header).toContain('端口')
    expect(header).not.toMatch(/账号|密码|用户名/)
    expect(table.find('.el-table__body-wrapper').text()).toContain('主库')
  })

  it('filters the server catalog by name through the bound DataView', async () => {
    let loaded: DataSet | undefined
    const originalLoadCatalog = LowcodeDatabaseServer.loadCatalog.bind(LowcodeDatabaseServer)
    const loadCatalog = vi.spyOn(LowcodeDatabaseServer, 'loadCatalog').mockImplementation(async (...args) => {
      loaded = await originalLoadCatalog(...args)
      return loaded
    })
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    const table = wrapper.findComponent(RendererTable)
    const filter = wrapper.findComponent(RendererFilter)
    expect(filter.exists()).toBe(true)
    const ds = loaded!
    const view = requireDatabaseServerView(ds)
    const requestsBeforeSearch = http.requests.filter(request => request.url === '/api/DataOperation/GetData').length
    filter.vm.filterModel['ServerName'] = '主'
    await flushPromises()
    expect(http.requests.filter(request => request.url === '/api/DataOperation/GetData')).toHaveLength(requestsBeforeSearch)
    expect(view.filterExpression).toBeUndefined()
    await filter.findAll('button').find(button => button.text() === '查询')!.trigger('click')
    await flushPromises()
    expect(filter.props('children')).toEqual(expect.arrayContaining([
      expect.objectContaining({type: 'r-text', props: expect.objectContaining({field: 'ServerName'})}),
      expect.objectContaining({type: 'r-text', props: expect.objectContaining({field: 'ip_address'})}),
      expect.objectContaining({type: 'r-select', props: expect.objectContaining({field: 'Type'})}),
    ]))
    expect(table.props('filter')).toMatchObject({autoQuery: false})
    const queryRequests = http.requests.filter(request => request.url === '/api/DataOperation/GetData')
    expect(queryRequests).toHaveLength(requestsBeforeSearch + 1)
    expect(view.filterExpression).toEqual({field: 'ServerName', operator: 'contains', value: '主'})
    const searchedTable = (queryRequests.at(-1)?.data as {Table: Array<{Name: string; Filter?: unknown}>}).Table
      .find(item => item.Name === 'Base_serverInfo')
    expect(searchedTable?.Filter).toMatchObject({Field: 'ServerName', ValueFun: {Value: '主'}})
    expect(table.find('.el-table__body-wrapper').text()).toContain('主库')
    await filter.findAll('button').find(button => button.text() === '重置')!.trigger('click')
    await flushPromises()
    expect(filter.vm.filterModel['ServerName']).toBeUndefined()
    expect(view.filterExpression).toBeDefined()
    await filter.findAll('button').find(button => button.text() === '查询')!.trigger('click')
    await flushPromises()
    expect(view.filterExpression).toBeUndefined()
    const resetRequests = http.requests.filter(request => request.url === '/api/DataOperation/GetData')
    expect(resetRequests).toHaveLength(requestsBeforeSearch + 2)
    const resetTable = (resetRequests.at(-1)?.data as {Table: Array<{Name: string; Filter?: unknown}>}).Table
      .find(item => item.Name === 'Base_serverInfo')
    expect(resetTable?.Filter).toBeNull()
  })

  it.each(['DM', 'KINGBASE'])('filters the server catalog by observed server type %s without changing registration types', async (type) => {
    let loaded: DataSet | undefined
    const originalLoadCatalog = LowcodeDatabaseServer.loadCatalog.bind(LowcodeDatabaseServer)
    vi.spyOn(LowcodeDatabaseServer, 'loadCatalog').mockImplementation(async (...args) => {
      loaded = await originalLoadCatalog(...args)
      return loaded
    })
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    const filter = wrapper.findComponent(RendererFilter)
    const ds = loaded!
    const view = requireDatabaseServerView(ds)
    const filterChildren = filter.props('children')
    if (!filterChildren) throw new Error('Type filter children are missing')
    const filterNode = filterChildren.find((node: {props?: Record<string, unknown>}) => node.props?.['field'] === 'Type')
    expect(filterNode).toBeDefined()
    if (!filterNode) throw new Error('Type filter node is missing')
    expect(filterNode.props?.['options']).toEqual(expect.arrayContaining([
      expect.objectContaining({value: type}),
    ]))
    expect(DATABASE_SERVER_TYPE_OPTIONS.map(option => option.value)).not.toContain(type)
    expect(DATABASE_SERVER_REGISTER_COLUMNS.find(column => column.name === 'Type')?.enumOptions)
      .toEqual([...DATABASE_SERVER_TYPE_OPTIONS])

    filter.vm.filterModel['Type'] = type
    await filter.findAll('button').find(button => button.text() === '查询')!.trigger('click')
    await flushPromises()

    expect(view.filterExpression).toEqual({field: 'Type', operator: 'eq', value: type})
  })

  it('reports missing navigation scenario identity before loading', async () => {
    const wrapper = await open('')
    expect(wrapper.text()).toContain('缺少导航绑定的数据空间ID')
  })

  it('allows register after catalog load in view-ops contract', async () => {
    const ds = await LowcodeDatabaseServer.loadCatalog(DATABASE_SERVER_SCENARIO_ID)
    sets.push(ds)
    const v = requireDatabaseServerView(ds)
    expect(databaseServerCanCreate(v, undefined)).toBe(true)
  })

  it('opens register server dialog from toolbar', async () => {
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    const table = wrapper.findComponent(RendererTable)
    expect(table.findAll('.el-table__body-wrapper tbody tr').length).toBeGreaterThan(0)
    await flushPromises()
    const add = wrapper.findAll('button').find(button => button.text() === '注册')
    expect(add).toBeTruthy()
    expect(add!.element.hasAttribute('disabled')).toBe(false)
    await add!.trigger('click')
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    expect(body.text()).toContain('确定')
    expect(body.findAll('button').some(button => button.text() === '测试连接')).toBe(true)
    const dialog = body.findAll('.el-dialog').at(-1)!
    for (const label of ['类型', '服务器名称', '服务器IP地址', '端口', '账号', '密码', '描述']) expect(dialog.text()).toContain(label)
    expect(dialog.text()).not.toContain('rowid')
    expect(dialog.findAll('input[type="password"]')).toHaveLength(1)
    expect(dialog.findAll('input').length).toBeGreaterThan(0)
  })

  it('registers a server through register dialog confirm', async () => {
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    await flushPromises()
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    await fillRegistration(dialog)
    const ok = dialog.findAll('button').find(button => button.text() === '确定')
    expect(ok).toBeTruthy()
    await ok!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(document.body.textContent).toContain('服务器注册成功')
    expect(http.requests.some(request => request.url === '/api/Db/registerServer')).toBe(true)
    expect(wrapper.text()).toContain('新库')
  })

  it('keeps an unconfirmed server registration in the rendered dialog and verifies only that submission', async () => {
    http.registerMode = 'dropped'
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const button = (label: string) => dialog.findAll('button').find(item => item.text() === label)
    const registrations = () => http.requests.filter(request => request.url === '/api/Db/registerServer')
    const queries = () => http.requests.filter(request => request.url === '/api/DataOperation/GetData')
    await fillRegistration(dialog)
    await button('确定')!.trigger('click')
    await vi.waitFor(() => expect(button('核验保存结果')?.exists()).toBe(true))
    expect(dialog.text()).toContain('保存结果尚未确认')
    expect(button('确定')).toBeUndefined()
    expect(button('测试连接')).toBeUndefined()
    expect(registrations()).toHaveLength(1)
    const priorQueries = queries().length
    await button('核验保存结果')!.trigger('click')
    await flushPromises()
    expect(queries().length).toBeGreaterThan(priorQueries)
    expect(registrations()).toHaveLength(1)
    expect(dialog.text()).toContain('保存结果尚未确认')
    expect(http.rows.map(row => row.rowid)).toEqual(['S1'])
  })

  it('offers only a catalog read after registration is accepted but not yet visible', async () => {
    const successNotices = () => Array.from(document.querySelectorAll('.el-message--success'))
    const previous = successNotices()
    http.hideAddedOnRead = true
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const button = (label: string) => dialog.findAll('button').find(item => item.text() === label)
    await fillRegistration(dialog)
    await button('确定')!.trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('重新读取目录未见该服务器'))
    expect(button('确定')).toBeUndefined()
    expect(button('测试连接')).toBeUndefined()
    expect(button('核验保存结果')).toBeUndefined()
    expect(successNotices().filter(item => !previous.includes(item))).toHaveLength(0)
    http.hideAddedOnRead = false
    await button('重新读取')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('新库'))
    expect(successNotices().some(item => !previous.includes(item) && item.textContent?.includes('服务器注册成功'))).toBe(true)
    expect(http.requests.filter(request => request.url === '/api/Db/registerServer')).toHaveLength(1)
  })

  it('edits selected server description through edit dialog confirm', async () => {
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    await flushPromises()
    const table = wrapper.findComponent(RendererTable)
    await table.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await pageButton(wrapper, '编辑').trigger('click')
    await flushPromises()
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('编辑服务器')
    for (const label of ['类型', '服务器名称', '服务器IP地址', '端口', '账号', '描述']) expect(dialog.text()).toContain(label)
    const setByLabel = async (label: string, value: string) => {
      const item = dialog.findAll('.el-form-item').find(row => row.text().includes(label))
      expect(item).toBeTruthy()
      const input = item!.find('input, textarea')
      expect(input.exists()).toBe(true)
      await input.setValue(value)
      await input.trigger('input')
    }
    await setByLabel('描述', '更新后的描述')
    const ok = dialog.findAll('button').find(button => button.text() === '确定')
    await ok!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(document.body.textContent).toContain('服务器编辑成功')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(wrapper.text()).toContain('更新后的描述')
  })

  it('tests connection from register server dialog', async () => {
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    await flushPromises()
    await pageButton(wrapper, '注册').trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    const setByLabel = async (label: string, value: string) => {
      const item = dialog.findAll('.el-form-item').find(row => row.text().includes(label))
      expect(item).toBeTruthy()
      const input = item!.find('input')
      await input.setValue(value)
      await input.trigger('input')
    }
    await setByLabel('服务器名称', '测连库')
    await setByLabel('服务器IP地址', '127.0.0.1')
    await setByLabel('账号', 'root')
    const test = dialog.findAll('button').find(button => button.text() === '测试连接')
    expect(test).toBeTruthy()
    await test!.trigger('click')
    await flushPromises()
    await flushPromises()
    expect(document.body.textContent).toContain('测试连接成功')
    expect(http.requests.some(request => request.url === '/api/Db/testConnection')).toBe(true)
  })

  it('does not transfer a deletion to a later selection in the same server catalog', async () => {
    http.rows.push({...http.rows[0]!, rowid: 'S2', ServerName: '其他库'})
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    const runtime = wrapper.getComponent(SparkPageRenderer).props('pageRuntime')!
    const view = requireDatabaseServerView(runtime.getDataSet(DATABASE_SERVER_SCENARIO_ID)!)
    await pageButton(wrapper, '删除').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('主库')
    view.setSelectedRows([view.rows[1]!])
    await dialog.findAll('button').find(item => item.text() === '删除')!.trigger('click')
    await flushPromises()
    expect(http.rows.map(item => item.rowid)).toEqual(['S2'])
  })

  it.each(['lost', 'stale'] as const)('recovers the original server deletion after %s without another write', async mode => {
    http.deleteMode = mode
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    await pageButton(wrapper, '删除').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.body).findAll('.el-dialog').at(-1)!
    const button = (label: string) => dialog.findAll('button').find(item => item.text() === label)
    const writes = () => http.requests.filter(item => item.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
    await button('删除')!.trigger('click')
    await flushPromises()
    const recovery = mode === 'lost' ? '核验删除结果' : '重新读取'
    expect(writes()).toHaveLength(1)
    expect(button(recovery)).toBeDefined()
    expect(button('删除')).toBeUndefined()
    if (mode === 'stale') http.rows = []
    const before = new Set(document.querySelectorAll('.el-message--success'))
    await button(recovery)!.trigger('click')
    await vi.waitFor(() => expect(Array.from(document.querySelectorAll('.el-message--success'))
      .some(item => !before.has(item) && item.textContent?.includes('删除成功'))).toBe(true))
    await vi.waitFor(() => expect(wrapper.findComponent(RendererTable).text()).not.toContain('主库'))
    expect(writes()).toHaveLength(1)
    expect(http.requests.at(-1)?.data).toMatchObject({Table: [{Filter: {Field: 'rowid', ValueFun: {Value: 'S1'}}}]})
  })

  it('deletes selected server through confirm dialog and saveChanges', async () => {
    const wrapper = await open(DATABASE_SERVER_SCENARIO_ID)
    await flushPromises()
    const table = wrapper.findComponent(RendererTable)
    await table.find('.el-table__body-wrapper tbody tr').trigger('click')
    await flushPromises()
    await pageButton(wrapper, '删除').trigger('click')
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const dialog = body.findAll('.el-dialog').at(-1)!
    expect(dialog.text()).toContain('确定要删除服务器')
    expect(dialog.text()).toContain('主库')
    const confirm = dialog.findAll('button').find(button => button.text() === '删除')
    expect(confirm).toBeTruthy()
    await confirm!.trigger('click')
    await flushPromises()
    await flushPromises()
    await flushPromises()
    expect(document.body.textContent).toContain('删除成功')
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
    expect(table.find('.el-table__body-wrapper').text()).not.toContain('主库')
  })
})

function pageButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find(item => item.text() === label)
  expect(button).toBeTruthy()
  return button!
}

async function fillRegistration(dialog: DOMWrapper<Element>): Promise<void> {
  for (const [label, value] of [['服务器名称', '新库'], ['服务器IP地址', '127.0.0.1'], ['账号', 'root'], ['密码', 'secret']] as const) {
    const item = dialog.findAll('.el-form-item').find(row => row.text().includes(label))
    expect(item).toBeTruthy()
    await item!.get('input').setValue(value)
  }
}
