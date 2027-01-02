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
import {withTestPageService} from '../../../support/helpers/page-service-host'
import {api, ORGANIZATION_SCENARIO, PERSONNEL_SCENARIO, resetUserFixture, UNASSIGNED_MODEL, USER_NAVIGATION, USER_PATH} from './user-management.fixture'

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
    readText: async (id: string) => id === ORGANIZATION_SCENARIO ? readOrganizationScenario()
      : id === USER_NAVIGATION ? readUserNavScenario()
      : id === PERSONNEL_SCENARIO ? readPersonnelScenario() : null,
    writeText: async () => {throw new Error('人员页不写场景文件')},
  }}),
}))
vi.mock('@/platform-adapters/resources/repository/scenarios/host-client', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/resources/repository/scenarios/host-client')>(),
  readRepositoryScenarioFromHost: async (resource: {scenarioId: string}) => {
    if (resource.scenarioId === ORGANIZATION_SCENARIO) return readOrganizationScenario()
    if (resource.scenarioId === USER_NAVIGATION) return readUserNavScenario()
    if (resource.scenarioId === PERSONNEL_SCENARIO) return readPersonnelScenario()
    throw new Error('目录页场景不符')
  },
}))

async function readOrganizationScenario(): Promise<string> {
  return (await import('../../../../config/pages/organization/organization-structure/pagedata.json?raw')).default
}

async function readUserNavScenario(): Promise<string> {
  return (await import('../../../../config/pages/organization/user-management-nav/pagedata.json?raw')).default
}

async function readPersonnelScenario(): Promise<string> {
  return (await import('../../../../config/pages/organization/hr-personnel-master/pagedata.json?raw')).default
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
  const wrapper = mount(withTestPageService(defineComponent({setup: () => () => h(RouterView)}), router), {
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

async function openEnterpriseDirectory() {
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: UserPage, applicationPathPrefix: '/apps/:projectId',
    componentMap: {...await buildComponentMap(), [USER_PATH]: UserPage}, loadNavigation: async () => lowcodeEnterpriseNavigation()})
  await dynamic.registerRoutes()
  await router.push({path: `/apps/homepage${USER_PATH}`, query: {[SYSTEM_PAGE_NAVIGATION_ID_QUERY]: USER_NAVIGATION}})
  return mountPage(router)
}

function getButton(wrapper: Pick<DOMWrapper<Element>, 'findAll'>, label: string) {
  const button = wrapper.findAll('button').find(item => item.text() === label)
  if (!button) throw new Error(`按钮不存在: ${label}`)
  return button
}

async function selectDirectory(wrapper: VueWrapper, name: string) {
  const tab = wrapper.findAll('[role="tab"]').find(item => item.text() === name)
  if (!tab) throw new Error(`目录标签不存在: ${name}`)
  await tab.trigger('click')
  await flushPromises()
}

function seedHierarchy(): void {
  http.records['Base_DepartInfo']?.push(
    {rowid: 'dep-child-a', DepID: 'D1-A', DepName: '机构甲一', Prowid: 'D1'},
    {rowid: 'dep-child-b', DepID: 'D1-B', DepName: '机构甲二', Prowid: 'D1'},
    {rowid: 'dep-grandchild', DepID: 'D1-A-LEAF', DepName: '机构甲孙', Prowid: 'D1-A'},
    {rowid: 'dep-neighbor', DepID: 'D10', DepName: '相邻机构', Prowid: 'D2'},
  )
  http.records['View_UserDJAndDepCSR']?.push(
    {rowid: 'scope-a', DepID: 'D1-A', DepName: '机构甲一', UserID: 'CHILD-A', UserName: '分支甲', JobID: 'JOB-A', JobName: '子机构岗位'},
    {rowid: 'scope-b', DepID: 'D1-B', DepName: '机构甲二', UserID: 'CHILD-B', UserName: '分支乙', JobID: 'JOB-B', JobName: '子机构岗位'},
    {rowid: 'scope-leaf', DepID: 'D1-A-LEAF', DepName: '机构甲孙', UserID: 'CHILD-LEAF', UserName: '末级人员', JobID: 'JOB-LEAF', JobName: '末级岗位'},
    {rowid: 'scope-more', DepID: 'D1-B', DepName: '机构甲二', UserID: 'CHILD-MORE', UserName: '次页人员', JobID: 'JOB-MORE', JobName: '子机构岗位'},
    {rowid: 'scope-neighbor', DepID: 'D10', DepName: '相邻机构', UserID: 'NEIGHBOR', UserName: '相邻人员', JobID: 'JOB-N', JobName: '相邻岗位'},
  )
}

async function chooseScopeDepartment(dialog: Pick<DOMWrapper<Element>, 'get'>, name: string): Promise<void> {
  const input = dialog.get('.el-select input')
  const controls = input.attributes('aria-controls')
  if (!controls) throw Error('机构选择器缺少选项面板身份')
  await dialog.get('.el-select__wrapper').trigger('click')
  await flushPromises()
  const option = new DOMWrapper(document.body).get(`#${controls}`).findAll('[role="option"]').find(item => item.text() === name)
  if (!option) throw Error(`机构选项不存在: ${name}`)
  await option.trigger('click')
  await flushPromises()
}

async function openDepartmentScope(wrapper: VueWrapper) {
  await getButton(wrapper, '按机构查任职').trigger('click')
  await flushPromises()
  return new DOMWrapper(document.body).get('[role="dialog"]')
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
      .toEqual(['#', '人员姓名', '人员 ID', '所属机构', '岗位', '岗位引用键'])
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

  it('distinguishes same-named jobs by the original JobID on both appointment lists', async () => {
    http.records['View_UserDJAndDepCSR'] = [
      {rowid: 'dj-same-x', UserName: '同名人员', UserID: 'U-SAME', DepName: '机构甲', DepID: 'D1', JobID: 'JOB-X', JobName: '同名岗位'},
      {rowid: 'dj-same-y', UserName: '同名人员', UserID: 'U-SAME', DepName: '机构甲', DepID: 'D1', JobID: 'JOB-Y', JobName: '同名岗位'},
    ]
    const {wrapper} = await openEnterpriseDirectory()
    const assigned = wrapper.get('#pane-assigned')
    await vi.waitFor(() => expect(assigned.text()).toContain('JOB-X'))
    expect(assigned.text()).toContain('JOB-Y')
    expect(assigned.text()).toContain('同名岗位')
    const dialog = await openDepartmentScope(wrapper)
    await chooseScopeDepartment(dialog, '机构甲')
    await getButton(dialog, '查看人员').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('JOB-X'))
    expect(dialog.text()).toContain('JOB-Y')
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
    expect(wrapper.findAll('[role="tab"]').some(tab => tab.text() === '未分配人员')).toBe(false)
    expect(wrapper.findAll('button').some(button => button.text() === '按机构查任职')).toBe(false)
    const reads = requests.mock.calls.filter(([request]) => request.url === '/api/DataOperation/GetData')
    expect(reads).toHaveLength(mode === 'people' ? 2 : 1)
    for (const [request] of reads) expect(request.headers).toMatchObject({'X-AppId': 'APP', 'x-FormKey': ORGANIZATION_SCENARIO})
    expect(http.saves).toEqual([])
  })

  it('keeps the enterprise directory on its registered personnel node and catalog request scope', async () => {
    const requests = vi.spyOn(http, 'request')
    const {wrapper, observed} = await openEnterpriseDirectory()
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

  it('opens unassigned people on demand with the enterprise query and no application header', async () => {
    const {wrapper, observed} = await openEnterpriseDirectory()
    expect(http.reads.map(read => read.table)).toEqual(['View_UserDJAndDepCSR', 'Base_DepartInfo'])
    await selectDirectory(wrapper, '未分配人员')
    const pane = await vi.waitFor(() => {
      const target = wrapper.get('#pane-unassigned')
      expect(target.text()).toContain('FREE-01')
      return target
    })
    expect(pane.text()).not.toContain('岗位1')
    expect(http.reads.at(-1)?.data).toMatchObject({Table: [{
      Name: UNASSIGNED_MODEL, Fields: [expect.objectContaining({Name: 'UserID'}), expect.objectContaining({Name: 'UserName'})],
    }], PageParam: {index: 1, size: 10}})
    expect(http.unassignedScopes).toHaveLength(1)
    expect(new Headers(http.unassignedScopes[0]).has('X-AppId')).toBe(false)
    const unassigned = [...observed].at(-1)?.getDataSet(ORGANIZATION_SCENARIO)?.getView(UNASSIGNED_MODEL)
    expect(unassigned?.primaryKey).toBe('')
    await pane.get('.el-pagination .btn-next').trigger('click')
    await vi.waitFor(() => expect(pane.text()).toContain('FREE-13'))
    expect(http.reads.at(-1)?.data).toMatchObject({PageParam: {index: 2, size: 10}})
    await pane.get('input[placeholder="请输入人员姓名"]').setValue('  伊宁  ')
    await getButton(pane, '查询').trigger('click')
    await vi.waitFor(() => {
      expect(pane.text()).not.toContain('FREE-11')
      expect(pane.text()).toContain('FREE-13')
    })
    expect(pane.text()).toContain('FREE-13')
    expect(http.reads.at(-1)?.data).toMatchObject({Table: [{Name: UNASSIGNED_MODEL, Filter: {
      Field: 'UserName', Operator: 'contains', ValueFun: {Value: '伊宁'},
    }}], PageParam: {index: 1, size: 10}})
    expect(http.saves).toHaveLength(0)
  })

  it('distinguishes an unassigned query failure from an empty result and preserves the appointment directory', async () => {
    http.failNextTable = UNASSIGNED_MODEL
    http.records[UNASSIGNED_MODEL] = []
    const {wrapper, observed} = await openEnterpriseDirectory()
    const assigned = currentViews(observed).users
    await selectDirectory(wrapper, '未分配人员')
    const pane = wrapper.get('#pane-unassigned')
    await vi.waitFor(() => expect(pane.get('.renderer-section-error').text()).toContain('目录查询失败'))
    expect(pane.find('table').exists()).toBe(false)
    await getButton(pane, '重试').trigger('click')
    await vi.waitFor(() => expect(pane.find('table').exists()).toBe(true))
    expect(pane.find('.renderer-section-error').exists()).toBe(false)
    expect([...observed].at(-1)?.getDataSet(ORGANIZATION_SCENARIO)?.getView(UNASSIGNED_MODEL)?.total).toBe(0)
    await selectDirectory(wrapper, '任职人员')
    expect(wrapper.get('#pane-assigned').text()).toContain('岗位1')
    expect(currentViews(observed).users).toBe(assigned)
    expect(http.reads.filter(read => read.table === 'View_UserDJAndDepCSR')).toHaveLength(1)
    expect(http.saves).toHaveLength(0)
  })

  it('disposes a pending unassigned read on leaving the pane and opens a new authorized view', async () => {
    let release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    http.beforeDefinitionRead = table => table === UNASSIGNED_MODEL ? pending : Promise.resolve()
    const {wrapper, observed} = await openEnterpriseDirectory()
    try {
      await selectDirectory(wrapper, '未分配人员')
      await vi.waitFor(() => expect(http.reads.filter(read => read.table === UNASSIGNED_MODEL)).toHaveLength(1))
      const prior = [...observed].at(-1)
      await selectDirectory(wrapper, '任职人员')
      expect(prior?.destroyed).toBe(true)
      http.hiddenFields[UNASSIGNED_MODEL] = ['UserName']
      release()
      await selectDirectory(wrapper, '未分配人员')
      const pane = wrapper.get('#pane-unassigned')
      await vi.waitFor(() => expect(pane.text()).toContain('FREE-01'))
      expect(pane.text()).not.toContain('未分配人员1')
      expect([...observed].at(-1)).not.toBe(prior)
      expect(http.reads.filter(read => read.table === UNASSIGNED_MODEL)).toHaveLength(2)
      expect(http.saves).toHaveLength(0)
    } finally {release()}
  })

  it('queries the selected department and its authorized descendants through the scoped directory', async () => {
    seedHierarchy()
    const {wrapper} = await openEnterpriseDirectory()
    const dialog = await openDepartmentScope(wrapper)
    await chooseScopeDepartment(dialog, '机构甲')
    await getButton(dialog, '查看人员').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('人员1'))
    expect(dialog.text()).not.toContain('分支甲')
    expect(http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Field: 'DepID', Operator: 'in', ValueFun: {Value: ['D1']},
    }}]})

    await dialog.get('[role="switch"]').trigger('click')
    await getButton(dialog, '查看人员').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('末级人员'))
    expect(dialog.text()).toContain('分支甲')
    expect(dialog.text()).toContain('分支乙')
    expect(dialog.text()).not.toContain('相邻人员')
    expect(http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Field: 'DepID', Operator: 'in', ValueFun: {Value: ['D1', 'D1-A', 'D1-B', 'D1-A-LEAF']},
    }}], PageParam: {index: 1, size: 10}})
    await dialog.get('.el-pagination .btn-next').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('次页人员'))
    expect(dialog.text()).not.toContain('相邻人员')
    expect(http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Field: 'DepID', Operator: 'in', ValueFun: {Value: ['D1', 'D1-A', 'D1-B', 'D1-A-LEAF']},
    }}], PageParam: {index: 2, size: 10}})
    await dialog.get('input[placeholder="请输入人员姓名"]').setValue('末级')
    await getButton(dialog, '查询').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('末级人员'))
    expect(http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {Type: 'and', Filters: expect.arrayContaining([
      expect.objectContaining({Field: 'DepID', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['D1', 'D1-A', 'D1-B', 'D1-A-LEAF']}}),
      expect.objectContaining({Field: 'UserName', Operator: 'contains', ValueFun: {Type: 'GetConstValue', Value: '末级'}}),
    ])}}], PageParam: {index: 1, size: 10}})
    expect(http.saves).toHaveLength(0)
  })

  it('uses the selected original institution from the tree as the appointment query root', async () => {
    seedHierarchy()
    const root = http.records['Base_DepartInfo']?.find(row => row['DepID'] === 'D1')
    if (!root) throw Error('缺少测试机构')
    root['Prowid'] = '000000'
    const {wrapper} = await openEnterpriseDirectory()
    const dialog = await openDepartmentScope(wrapper)
    await getButton(dialog, '从机构树选择').trigger('click')
    await vi.waitFor(() => expect(dialog.get('[data-tree-department-label]').text()).toBe('机构甲'))
    await getButton(dialog, '展开下级').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('机构甲一'))
    const branch = dialog.findAll('[data-tree-department-label]').find(item => item.text() === '机构甲一')
    if (!branch) throw Error('缺少展开的子机构')
    await branch.trigger('click')
    await vi.waitFor(() => expect(dialog.find('[data-tree-department-label]').exists()).toBe(false))
    await getButton(dialog, '查看人员').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('分支甲'))
    expect(dialog.text()).not.toContain('分支乙')
    expect(http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {
      Field: 'DepID', Operator: 'in', ValueFun: {Value: ['D1-A']},
    }}]})
    expect(http.saves).toHaveLength(0)
  })

  it.each(['unreadable', 'repeated'])('does not dispatch a scoped appointment read for department branch failure %s', async fault => {
    seedHierarchy()
    if (fault === 'unreadable') http.hiddenFieldsById['Base_DepartInfo'] = {'dep-child-a': ['Prowid']}
    const {wrapper} = await openEnterpriseDirectory()
    if (fault === 'repeated') {
      http.records['Base_DepartInfo']?.push({rowid: 'dep-duplicate', DepID: 'D1', DepName: '重复机构', Prowid: 'D1-A'})
    }
    const dialog = await openDepartmentScope(wrapper)
    await chooseScopeDepartment(dialog, '机构甲')
    await dialog.get('[role="switch"]').trigger('click')
    await getButton(dialog, '查看人员').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('无法确认机构查询范围'))
    expect(dialog.find('table').exists()).toBe(false)
    expect(http.reads.filter(read => read.table === 'View_UserDJAndDepCSR')).toHaveLength(1)
    expect(wrapper.get('#pane-assigned').text()).toContain('岗位1')
    expect(http.saves).toHaveLength(0)
  })

  it('ignores a pending descendant lookup after switching back to a single department', async () => {
    seedHierarchy()
    let release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    http.beforeDefinitionRead = table => table === 'Base_DepartInfo' && JSON.stringify(http.reads.at(-1)?.data).includes('Prowid')
      ? pending : Promise.resolve()
    const {wrapper} = await openEnterpriseDirectory()
    try {
      const dialog = await openDepartmentScope(wrapper)
      await chooseScopeDepartment(dialog, '机构甲')
      await dialog.get('[role="switch"]').trigger('click')
      await getButton(dialog, '查看人员').trigger('click')
      await vi.waitFor(() => expect(http.reads.filter(read => read.table === 'Base_DepartInfo')).toHaveLength(2))
      await dialog.get('[role="switch"]').trigger('click')
      await chooseScopeDepartment(dialog, '机构乙')
      await getButton(dialog, '查看人员').trigger('click')
      await vi.waitFor(() => expect(dialog.text()).toContain('人员2'))
      release()
      await flushPromises()
      expect(dialog.text()).not.toContain('分支甲')
      expect(dialog.text()).not.toContain('末级人员')
      expect(http.reads.filter(read => read.table === 'View_UserDJAndDepCSR')).toHaveLength(2)
      expect(http.reads.at(-1)?.data).toMatchObject({Table: [{Filter: {Field: 'DepID', Operator: 'in', ValueFun: {Value: ['D2']}}}]})
      expect(http.saves).toHaveLength(0)
    } finally {release()}
  })

  it.each(['other-branch', 'replaced', 'padded', 'partial', 'filtered'] as const)(
    'rejects an unproven department identity before reading appointments (%s)', async fault => {
      seedHierarchy()
      const rows = http.records['Base_DepartInfo']!
      const child = rows.find(row => row['rowid'] === 'dep-child-a')!
      if (fault === 'other-branch') rows.push({...child, rowid: 'another-child', Prowid: 'D2'})
      if (fault === 'padded') child['DepID'] = ' D1-A'
      const {wrapper, observed} = await openEnterpriseDirectory()
      const {departments} = currentViews(observed)
      const dialog = await openDepartmentScope(wrapper)
      await chooseScopeDepartment(dialog, '机构甲')
      await dialog.get('[role="switch"]').trigger('click')
      if (fault === 'replaced') child['rowid'] = 'replacement'
      if (fault === 'partial') vi.spyOn(departments, 'isCompleteResult').mockReturnValue(false)
      if (fault === 'filtered') {
        departments.filterExpression = {field: 'DepID', operator: 'eq', value: 'D1'}
        await departments.refresh()
      }
      await getButton(dialog, '查看人员').trigger('click')
      await flushPromises()
      expect(http.reads.filter(read => read.table === 'View_UserDJAndDepCSR')).toHaveLength(1)
      expect(dialog.text()).toContain('无法确认机构查询范围')
      expect(dialog.find('table').exists()).toBe(false)
      expect(http.saves).toHaveLength(0)
    },
  )

  it('rejects a narrowed child lookup and retries with all visible branches', async () => {
    seedHierarchy()
    const {wrapper, observed} = await openEnterpriseDirectory()
    const {departments} = currentViews(observed)
    const children = departments.dataTable!.getView('childrenForAppointments')!
    const dialog = await openDepartmentScope(wrapper)
    await chooseScopeDepartment(dialog, '机构甲')
    await dialog.get('[role="switch"]').trigger('click')
    children.filterExpression = {field: 'DepID', operator: 'eq', value: 'D1-A'}
    await getButton(dialog, '查看人员').trigger('click')
    await flushPromises()
    expect(http.reads.filter(read => read.table === 'View_UserDJAndDepCSR')).toHaveLength(1)
    expect(dialog.text()).toContain('无法确认机构查询范围')
    children.filterExpression = undefined
    await getButton(dialog, '查看人员').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('分支乙'))
    expect(dialog.text()).toContain('末级人员')
    expect(http.reads.filter(read => read.table === 'View_UserDJAndDepCSR')).toHaveLength(2)
    expect(http.saves).toHaveLength(0)
  })

  it.each([false, true])('does not reuse a selection for a replacement department with the same code (already queried: %s)', async queried => {
    const root = http.records['Base_DepartInfo']!.find(row => row['DepID'] === 'D1')!
    root['Prowid'] = '000000'
    const {wrapper, observed} = await openEnterpriseDirectory()
    const {departments} = currentViews(observed)
    const dialog = await openDepartmentScope(wrapper)
    if (!queried) await chooseScopeDepartment(dialog, '机构甲')
    else {
      await getButton(dialog, '从机构树选择').trigger('click')
      await vi.waitFor(() => expect(dialog.get('[data-tree-department-label]').text()).toBe('机构甲'))
      await dialog.get('[data-tree-department-label]').trigger('click')
      await flushPromises()
      await getButton(dialog, '查看人员').trigger('click')
      await vi.waitFor(() => expect(dialog.find('table').exists()).toBe(true))
    }
    const reads = () => http.reads.filter(read => read.table === 'View_UserDJAndDepCSR').length
    const before = reads()
    root['rowid'] = 'replacement'
    await departments.refresh()
    await flushPromises()
    await getButton(dialog, '查看人员').trigger('click')
    await flushPromises()
    expect(reads()).toBe(before)
    expect(dialog.text()).toContain('机构档案已变化，请重新选择机构')
    expect(dialog.text()).not.toContain('重试')
    expect(dialog.find('table').exists()).toBe(false)
    await chooseScopeDepartment(dialog, '机构乙')
    await getButton(dialog, '查看人员').trigger('click')
    await vi.waitFor(() => expect(dialog.text()).toContain('人员2'))
    expect(reads()).toBe(before + 1)
    expect(http.saves).toHaveLength(0)
  })

  it('opens read-only application permissions for the selected appointed person', async () => {
    const {wrapper, observed} = await openEnterpriseDirectory()
    const table = wrapper.get('#pane-assigned').getComponent(RendererTable)
    await table.get('.el-table__body-wrapper tbody tr:first-child').trigger('click')
    await flushPromises()
    expect(currentViews(observed).users.currentRow?.['UserID']).toBe('U1')
    await getButton(wrapper, '查看应用权限').trigger('click')
    const appsDialog = await vi.waitFor(() => new DOMWrapper(document.body).get('[role="dialog"]'))
    await vi.waitFor(() => expect(appsDialog.text()).toContain('示例应用'))
    await getButton(appsDialog, '示例应用').trigger('click')
    await vi.waitFor(() => expect(new DOMWrapper(document.body).findAll('[role="dialog"]').some(dialog => dialog.text().includes('根功能'))).toBe(true))
    const authDialog = new DOMWrapper(document.body).findAll('[role="dialog"]').find(dialog => dialog.text().includes('根功能'))
    if (!authDialog) throw new Error('缺少权限查看窗口')
    expect(authDialog.text()).toContain('子功能')
    expect(authDialog.text()).toContain('可见（页面默认功能）')
    expect(authDialog.text()).toContain('不可见（操作码）')
    expect(authDialog.text()).toContain('查看')
    expect(authDialog.text()).toContain('编辑')
    expect(http.saves).toHaveLength(0)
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
