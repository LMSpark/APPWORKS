import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, DOMWrapper, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus, {ElSelect} from 'element-plus'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {createDynamicRouter, SYSTEM_PAGE_NAVIGATION_ID_QUERY} from '@spark-appworks/spark-app'
import {RendererFilter, RendererTable, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {assembleLowcodeRuntimeNavigation} from '@/platform-adapters/application-access/lowcode-navigation'
import {lowcodeEnterpriseNavigation} from '@/platform-adapters/application-access/system-navigation'
import {buildComponentMap} from '@/registries/vue-page-registry'
import {api, ORGANIZATION_SCENARIO, resetUserFixture, USER_NAVIGATION, USER_PATH} from './user-management.fixture'

const {readCatalogScope} = vi.hoisted(() => ({readCatalogScope: () => ({token: 'enterprise-catalog', headers: {}})}))

vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.state.http},
  readLowcodeCatalogRuntimeRequestScope: readCatalogScope,
  get lowcodeCatalogRuntimeDataSpace() {
    return {design: api.service, runtime: new DataSpaceRuntimeApi({http: api.state.http, readScope: readCatalogScope})}
  },
  lowcodeApi: {
    readRequestScope: (...args: unknown[]) => api.service.readRequestScope(...args),
    dataSpace: {get design() {return api.service}, get runtime() {return api.state.runtime}},
  },
  lowcodeDesignFileUpload: {
    uploadWorkingText: async () => {throw new Error('人员页不写场景文件')},
    uploadTextVersion: async () => {throw new Error('人员页不写场景版本')},
  },
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {
    readScope: () => 'scope',
    readText: async (id: string) => id === ORGANIZATION_SCENARIO ? readOrganizationScenario() : null,
    writeText: async () => {throw new Error('人员页不写场景文件')},
  }}),
}))
vi.mock('@/platform-adapters/resources/repository/scenarios/host-client', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/resources/repository/scenarios/host-client')>(),
  readRepositoryScenarioFromHost: async (resource: {scenarioId: string}) => {
    if (resource.scenarioId !== ORGANIZATION_SCENARIO) throw new Error('目录页场景不符')
    return readOrganizationScenario()
  },
}))

async function readOrganizationScenario(): Promise<string> {
  return (await import('../../../../config/pages/organization/organization-structure/pagedata.json?raw')).default
}

const {default: UserPage} = await import('@/views/features/organization/user-management/ui/user-management-page.vue')
const {default: OrganizationPage} = await import('@/views/features/organization/organization-structure/ui/organization-structure-page.vue')
const organizationPath = '/features/organization/organization-structure/ui/organization-structure-page'
const wrappers: VueWrapper[] = []
const originalStubs = {...config.global.stubs}
let http: ReturnType<typeof resetUserFixture>
beforeEach(() => {
  http = resetUserFixture()
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  vi.restoreAllMocks(); vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

async function mountPage(router: ReturnType<typeof createRouter>, wait = true) {
  const observed = new Set<PageRuntime>()
  const load = PageRuntime.prototype.load
  vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function(this: PageRuntime) {
    observed.add(this)
    return load.call(this)
  })
  await router.isReady()
  const wrapper = mount(defineComponent({setup: () => () => h(RouterView)}), {
    attachTo: document.body, global: {stubs: {transition: false}, plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  wrappers.push(wrapper)
  if (wait) await vi.waitFor(async () => {
    await flushPromises()
    expect(wrapper.text()).not.toContain('正在读取人员')
    expect(wrapper.text()).not.toContain('正在读取机构…')
    expect(wrapper.text()).not.toContain('正在读取机构选项')
  }, {timeout: 10000})
  await flushPromises()
  return {wrapper, router, observed}
}

async function open(options: {wait?: boolean} = {}) {
  const router = createRouter({history: createMemoryHistory(), routes: [{
    path: `/apps/:projectId${USER_PATH}`, component: UserPage,
    meta: {blueprintScenarioId: ORGANIZATION_SCENARIO, nodeId: USER_NAVIGATION, systemPageIdentityState: 'resolved'},
  }]})
  await router.push(`/apps/APP${USER_PATH}`)
  return mountPage(router, options.wait)
}

async function openProjectDirectory(options: {mode?: 'people' | 'organizations'; decision?: 'granted' | 'missing' | 'target changed' | 'scene changed'; marker?: string; scenarioId?: string} = {}) {
  const {mode = 'people', decision = 'granted', marker, scenarioId = ORGANIZATION_SCENARIO} = options
  const path = mode === 'people' ? USER_PATH : organizationPath
  const nodeId = mode === 'people' ? 'MASTER-DATA-PEOPLE' : 'MASTER-DATA-ORGANIZATIONS'
  const target = `vue:${path}`
  const navigation = assembleLowcodeRuntimeNavigation({projectId: 'APP', applicationName: 'Enterprise master data', navigationRootId: 'ROOT',
    records: [{projectId: 'APP', nodeId, parentNodeId: 'ROOT', kind: 'page', capability: {name: mode},
      navigation: {title: mode, target, order: 0, publishInMenu: true, showChildren: false, beginGroup: false},
      dataSpace: {scenarioId, models: []}, source: {}}],
    authorization: {items: decision === 'missing' ? [] : [{id: nodeId,
      target: decision === 'target changed' ? 'vue:/unrelated-page' : target, targetKind: 'vue',
      formKey: decision === 'scene changed' ? 'STALE-SCENE' : scenarioId, children: []}], contexts: []}})
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/:pathMatch(.*)*', component: {render: () => null}}]})
  const dynamic = createDynamicRouter({router, pageComponent: UserPage, applicationPathPrefix: '/apps/:projectId',
    componentMap: {...await buildComponentMap(), [USER_PATH]: UserPage, [organizationPath]: OrganizationPage},
    loadNavigation: async () => navigation})
  await dynamic.registerRoutes()
  await router.push({path: `/apps/APP${path}`, query: {[SYSTEM_PAGE_NAVIGATION_ID_QUERY]: marker ?? nodeId}})
  return {...await mountPage(router), nodeId}
}

function getButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find(item => item.text() === label)
  if (!button) throw new Error(`按钮不存在: ${label}`)
  return button
}

function currentViews(observed: Set<PageRuntime>) {
  const current = [...observed].find(item => !item.destroyed && item.getDataSet(ORGANIZATION_SCENARIO))
  const users = current?.getDataSet(ORGANIZATION_SCENARIO)?.getView('View_UserDJAndDepCSR', 'default')
  const departments = current?.getDataSet(ORGANIZATION_SCENARIO)?.getView('Base_DepartInfo', 'options')
  if (!users || !departments) throw new Error('人员或机构正式视图未装配')
  return {users, departments}
}

async function openDepartmentOptions(wrapper: VueWrapper) {
  const select = wrapper.getComponent(RendererFilter).getComponent(ElSelect)
  const dropdownId = select.get('input').attributes('aria-controls')
  if (!dropdownId) throw new Error('机构选择器缺少选项面板身份')
  await select.get('.el-select__wrapper').trigger('click'); await flushPromises()
  return new DOMWrapper(document.body).get(`#${dropdownId}`).findAll('[role="option"]')
}

describe('reference user page through the organization data space', () => {
  it('consumes the organization space under its own navigation identity and renders read-only fields', async () => {
    const {wrapper, observed} = await open()
    const table = wrapper.getComponent(RendererTable), {users, departments} = currentViews(observed)
    expect(table.props('dataViewKey')).toBe(`${ORGANIZATION_SCENARIO}@View_UserDJAndDepCSR@default`)
    expect([...observed][0]?.pageId).toBe(USER_NAVIGATION)
    expect(table.findAll('.el-table__header-wrapper th').map(header => header.text()))
      .toEqual(['#', '人员姓名', '人员 ID', '所属机构', '岗位'])
    expect(table.findAll('.el-table__body-wrapper tbody tr')).toHaveLength(10)
    expect(users.total).toBe(14)
    expect(departments.rows).toHaveLength(2)
    expect((await openDepartmentOptions(wrapper)).map(option => option.text())).toEqual(['机构甲', '机构乙'])
    for (const cell of table.findAll('.el-table__body-wrapper tbody tr:first-child td')) await cell.trigger('dblclick')
    expect(table.findAll('.el-table__body-wrapper input')).toHaveLength(0)
    expect(users.hasEditingChanges()).toBe(false)
    expect(http.reads.map(read => read.table)).toEqual(['View_UserDJAndDepCSR', 'Base_DepartInfo'])
    expect(http.saves).toHaveLength(0)
  })

  it('queries trimmed names and selected institutions, then resets and preserves refresh paging', async () => {
    const {wrapper, observed} = await open(), {users} = currentViews(observed)
    const filter = wrapper.getComponent(RendererFilter)
    await filter.findAll('input')[0]!.setValue('  人员1  ')
    const options = await openDepartmentOptions(wrapper)
    await options[0]!.trigger('click'); await flushPromises()
    await getButton(wrapper, '查询').trigger('click'); await flushPromises()
    expect(users.filterExpression).toEqual({logic: 'and', filters: [
      {field: 'UserName', operator: 'contains', value: '人员1'},
      {field: 'DepID', operator: 'eq', value: 'D1'},
    ]})
    expect(users.rows.length).toBeGreaterThan(0)
    expect(users.rows.every(row => row['DepID'] === 'D1' && String(row['UserName']).includes('人员1'))).toBe(true)
    await getButton(wrapper, '重置').trigger('click'); await flushPromises()
    expect(users.filterExpression).toBeUndefined()
    expect(users.total).toBe(14)
    await wrapper.get('.el-pagination .btn-next').trigger('click'); await flushPromises()
    expect(users.page).toBe(2)
    await getButton(wrapper, '刷新').trigger('click'); await flushPromises()
    expect(users.page).toBe(2)
    expect(users.rows).toHaveLength(4)
    expect(http.saves).toHaveLength(0)
  })

  it.each(['people', 'organizations'] as const)('opens a distinct authorized project node for %s with the original scene', async mode => {
    const requests = vi.spyOn(http, 'request')
    const {wrapper, router, observed, nodeId} = await openProjectDirectory({mode})
    expect(router.currentRoute.value.meta).toMatchObject({nodeId, blueprintScenarioId: ORGANIZATION_SCENARIO, systemPageIdentityState: 'resolved'})
    expect(wrapper.getComponent(RendererTable).props('dataViewKey')).toBe(mode === 'people'
      ? `${ORGANIZATION_SCENARIO}@View_UserDJAndDepCSR@default` : `${ORGANIZATION_SCENARIO}@Base_DepartInfo@default`)
    expect([...observed].map(runtime => runtime.pageId)).toEqual([nodeId])
    const reads = requests.mock.calls.filter(([request]) => request.url === '/api/DataOperation/GetData')
    expect(reads).toHaveLength(mode === 'people' ? 2 : 1)
    for (const [request] of reads) expect(request.headers).toMatchObject({'X-AppId': 'APP', 'x-FormKey': ORGANIZATION_SCENARIO})
    expect(http.saves).toEqual([])
  })

  it('keeps the enterprise directory on its registered personnel node and catalog request scope', async () => {
    const requests = vi.spyOn(http, 'request')
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const dynamic = createDynamicRouter({router, pageComponent: UserPage, applicationPathPrefix: '/apps/:projectId',
      componentMap: {...await buildComponentMap(), [USER_PATH]: UserPage}, loadNavigation: async () => lowcodeEnterpriseNavigation()})
    await dynamic.registerRoutes()
    await router.push({path: `/apps/homepage${USER_PATH}`, query: {[SYSTEM_PAGE_NAVIGATION_ID_QUERY]: USER_NAVIGATION}})
    const {wrapper, observed} = await mountPage(router)
    expect(wrapper.getComponent(RendererTable).props('dataViewKey')).toBe(`${ORGANIZATION_SCENARIO}@View_UserDJAndDepCSR@default`)
    expect([...observed].map(runtime => runtime.pageId)).toEqual([USER_NAVIGATION])
    const reads = requests.mock.calls.filter(([request]) => request.url === '/api/DataOperation/GetData')
    expect(reads).toHaveLength(2)
    for (const [request] of reads) {
      expect(request.headers).toMatchObject({'x-FormKey': ORGANIZATION_SCENARIO})
      expect(request.headers).not.toHaveProperty('X-AppId')
    }
  })

  it('reports a project node that is duly authorized for a different scene without reading personnel', async () => {
    const {wrapper, router, observed} = await openProjectDirectory({scenarioId: USER_NAVIGATION})
    expect(router.currentRoute.value.meta).toMatchObject({systemPageIdentityState: 'resolved', blueprintScenarioId: USER_NAVIGATION})
    expect(wrapper.get('.renderer-section-error').text()).toContain('人员管理主场景与正式导航入口不符')
    expect(observed.size).toBe(0)
    expect(http.reads).toHaveLength(0)
  })

  it('rejects a direct route marker that uses the consumed space instead of the authorized node', async () => {
    const {wrapper, observed} = await openProjectDirectory({marker: ORGANIZATION_SCENARIO})
    expect(wrapper.get('.system-page-identity-error').text()).toContain('页面身份标记未命中当前导航')
    expect(observed.size).toBe(0)
    expect(http.reads).toHaveLength(0)
  })

  it.each(['missing', 'target changed', 'scene changed'] as const)('keeps the project page closed when its formal authorization is %s', async decision => {
    const {wrapper, router, observed} = await openProjectDirectory({decision})
    expect(router.currentRoute.value.meta['systemPageIdentityState']).not.toBe('resolved')
    expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    expect(observed.size).toBe(0)
    expect(http.reads).toHaveLength(0)
  })

  it('keeps the personnel query and filter available while retrying only the failed institution options', async () => {
    http.failNextTable = 'Base_DepartInfo'
    const {wrapper, observed} = await open()
    expect(wrapper.findComponent(RendererTable).exists()).toBe(true)
    const {users, departments} = currentViews(observed)
    expect(users.total).toBe(14)
    expect(wrapper.text()).toContain('目录查询失败')
    const filter = wrapper.getComponent(RendererFilter)
    expect(filter.getComponent(ElSelect).props('disabled')).toBe(true)
    await filter.findAll('input')[0]!.setValue('  人员1  ')
    await getButton(wrapper, '查询').trigger('click'); await flushPromises()
    expect(users.filterExpression).toEqual({field: 'UserName', operator: 'contains', value: '人员1'})

    const readCount = http.reads.length
    await getButton(wrapper, '重试机构选项').trigger('click'); await flushPromises()
    expect(http.reads.slice(readCount).map(read => read.table)).toEqual(['Base_DepartInfo'])
    expect(currentViews(observed)).toEqual({users, departments})
    expect(users.filterExpression).toEqual({field: 'UserName', operator: 'contains', value: '人员1'})
    expect(filter.getComponent(ElSelect).props('disabled')).toBe(false)
    expect(wrapper.text()).not.toContain('目录查询失败')
    expect((await openDepartmentOptions(wrapper)).map(option => option.text())).toEqual(['机构甲', '机构乙'])
    expect(http.saves).toEqual([])
  })

  it('offers retry after an initial user query failure', async () => {
    http.failNextTable = 'View_UserDJAndDepCSR'
    const {wrapper, observed} = await open()
    const table = wrapper.getComponent(RendererTable)
    expect(table.get('[data-view-error]').text()).toContain('目录查询失败')
    expect((await openDepartmentOptions(wrapper)).map(option => option.text())).toEqual(['机构甲', '机构乙'])
    await getButton(wrapper, '重试读取').trigger('click'); await flushPromises()
    expect(table.find('[data-view-error]').exists()).toBe(false)
    expect(currentViews(observed).users.total).toBe(14)
    expect(http.reads.map(read => read.table)).toEqual(['View_UserDJAndDepCSR', 'Base_DepartInfo', 'View_UserDJAndDepCSR'])
  })

  it('shows successful empty reads without a retry error', async () => {
    http.records['View_UserDJAndDepCSR'] = []
    http.records['Base_DepartInfo'] = []
    const {wrapper, observed} = await open()
    const {users, departments} = currentViews(observed)
    expect(users.total).toBe(0)
    expect(departments.total).toBe(0)
    expect(wrapper.find('[data-view-error], .renderer-section-error').exists()).toBe(false)
    expect(wrapper.findAll('button').some(button => button.text() === '重试机构选项')).toBe(false)
  })

  it('ignores late institution results after the application identity changes', async () => {
    let release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    http.beforeDefinitionRead = table => table === 'Base_DepartInfo' ? pending : Promise.resolve()
    const {wrapper, router, observed} = await open({wait: false})
    await vi.waitFor(() => expect(http.reads.map(read => read.table)).toEqual(['View_UserDJAndDepCSR', 'Base_DepartInfo']))
    const prior = [...observed][0]
    await vi.waitFor(() => expect(wrapper.getComponent(RendererTable).findAll('.el-table__body-wrapper tbody tr')).toHaveLength(10))
    expect(wrapper.text()).toContain('正在读取机构选项')
    await router.push(`/apps/OTHER${USER_PATH}`); await flushPromises()
    release(); await flushPromises()
    expect(prior?.destroyed).toBe(true)
    expect(wrapper.text()).toContain('SPARK_EXECUTION_SCOPE_STALE')
    expect(http.saves).toHaveLength(0)
  })
})
