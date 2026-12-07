import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, DOMWrapper, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus, {ElSelect} from 'element-plus'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {RendererFilter, RendererTable, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {api, ORGANIZATION_SCENARIO, resetUserFixture, UNASSIGNED_MODEL, USER_NAVIGATION, USER_PATH} from './user-management.fixture'

vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.state.http},
  get lowcodeCatalogRuntimeDataSpace() {return {design: api.service, runtime: api.state.runtime}},
  readLowcodeCatalogRuntimeRequestScope: () => ({token: 'scope', headers: {}}),
  lowcodeApi: {
    readRequestScope: (...args: unknown[]) => api.service.readRequestScope(...args),
    dataSpace: {get design() {return api.service}, get runtime() {return api.state.runtime}},
    platform: {captureAuthenticationScope: () => () => true},
  },
  lowcodeDesignFileUpload: {
    uploadWorkingText: async () => {throw new Error('人员页不写场景文件')},
    uploadTextVersion: async () => {throw new Error('人员页不写场景版本')},
  },
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {
    readScope: () => 'scope',
    readText: async (id: string) => id === ORGANIZATION_SCENARIO
      ? (await import('../../../../config/pages/organization/organization-structure/pagedata.json?raw')).default : null,
    writeText: async () => {throw new Error('人员页不写场景文件')},
  }}),
}))
vi.mock('@/platform-adapters/resources/repository/scenarios/resource', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/resources/repository/scenarios/resource')>(),
  readRepositoryScenarioText: async () => (await import('../../../../config/pages/organization/organization-structure/pagedata.json?raw')).default,
}))

const {default: UserPage} = await import('@/views/features/organization/user-management/ui/user-management-page.vue')
const wrappers: VueWrapper[] = []
const originalStubs = {...config.global.stubs}
let http: ReturnType<typeof resetUserFixture>
beforeEach(() => {
  http = resetUserFixture()
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'el-tabs', 'el-tab-pane', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  vi.restoreAllMocks(); vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

async function open(options: {wait?: boolean; nodeId?: string; directory?: boolean} = {}) {
  const {wait = true, nodeId = USER_NAVIGATION, directory = false} = options
  if (directory) api.service.readRequestScope.mockReturnValue({token: 'scope', headers: {}})
  const observed = new Set<PageRuntime>()
  const load = PageRuntime.prototype.load
  vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function(this: PageRuntime) {
    observed.add(this)
    return load.call(this)
  })
  const meta = {blueprintScenarioId: ORGANIZATION_SCENARIO, nodeId, systemPageIdentityState: 'resolved'}
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path: `/apps/:projectId${USER_PATH}`, component: UserPage, meta},
    {path: `/platform${USER_PATH}`, component: UserPage, meta},
  ]})
  await router.push(`${directory ? '/platform' : '/apps/APP'}${USER_PATH}`)
  await router.isReady()
  const wrapper = mount(defineComponent({setup: () => () => h(RouterView)}), {
    attachTo: document.body, global: {stubs: {transition: false}, plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  wrappers.push(wrapper)
  if (wait) await vi.waitFor(async () => {
    await flushPromises()
    expect(wrapper.text()).not.toContain('正在读取人员')
    expect(wrapper.text()).not.toContain('正在读取机构选项')
  }, {timeout: 10000})
  await flushPromises()
  return {wrapper, router, observed}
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

  it('rejects a route whose navigation identity is the consumed data space', async () => {
    const {wrapper, observed} = await open({nodeId: ORGANIZATION_SCENARIO})
    expect(wrapper.get('.renderer-section-error').text()).toContain('人员管理入口缺少正式导航身份')
    expect(observed.size).toBe(0)
    expect(http.reads).toHaveLength(0)
  })

  it('fails the entry on an option query failure and retries users with options in the same batch', async () => {
    http.failNextTable = 'Base_DepartInfo'
    const {wrapper} = await open()
    expect(wrapper.get('.renderer-section-error').text()).toContain('目录查询失败')
    expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    await getButton(wrapper, '重试').trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(wrapper.findComponent(RendererTable).exists()).toBe(true))
    expect((await openDepartmentOptions(wrapper)).map(option => option.text())).toEqual(['机构甲', '机构乙'])
  })

  it('offers retry after an initial user query failure', async () => {
    http.failNextTable = 'View_UserDJAndDepCSR'
    const {wrapper} = await open()
    expect(wrapper.get('.renderer-section-error').text()).toContain('目录查询失败')
    expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    await getButton(wrapper, '重试').trigger('click'); await flushPromises()
    await vi.waitFor(() => expect(wrapper.findComponent(RendererTable).exists()).toBe(true))
  })

  it('opens unassigned people on demand with the enterprise query and no application header', async () => {
    const {wrapper, observed} = await open({directory: true})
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
    await vi.waitFor(() => expect(pane.text()).not.toContain('FREE-11'))
    expect(pane.text()).toContain('FREE-13')
    expect(http.reads.at(-1)?.data).toMatchObject({Table: [{Name: UNASSIGNED_MODEL, Filter: {
      Field: 'UserName', Operator: 'contains', ValueFun: {Value: '伊宁'},
    }}], PageParam: {index: 1, size: 10}})
    expect(http.saves).toHaveLength(0)
  })

  it('distinguishes an unassigned query failure from an empty result and preserves the appointment directory', async () => {
    http.failNextTable = UNASSIGNED_MODEL
    http.records[UNASSIGNED_MODEL] = []
    const {wrapper, observed} = await open({directory: true})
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
    const {wrapper, observed} = await open({directory: true})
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

  it('ignores late institution results after the application identity changes', async () => {
    let release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    http.beforeDefinitionRead = table => table === 'Base_DepartInfo' ? pending : Promise.resolve()
    const {wrapper, router, observed} = await open({wait: false})
    await vi.waitFor(() => expect(http.reads.map(read => read.table)).toEqual(['View_UserDJAndDepCSR', 'Base_DepartInfo']))
    const prior = [...observed][0]
    await router.push(`/apps/OTHER${USER_PATH}`); await flushPromises()
    release(); await flushPromises()
    expect(prior?.destroyed).toBe(true)
    expect(wrapper.text()).toContain('SPARK_EXECUTION_SCOPE_STALE')
    expect(http.saves).toHaveLength(0)
  })
})
