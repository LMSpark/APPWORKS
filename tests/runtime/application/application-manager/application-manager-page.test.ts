import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {config, DOMWrapper, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus, {ElMessage} from 'element-plus'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {isRecord} from '@spark-appworks/spark-utils'
import {PAGE_SERVICE, RendererButton, RendererTable, Spark, registerAllRenderers, useSparkComponent, type PageServiceCapability} from '@spark-appworks/spark-component'
import {createDynamicRouter, getNavHomePath, type DynamicRouter, type RuntimeNavigation} from '@spark-appworks/spark-app'
import {ApplicationNavigationGuard} from '@/services/application-entry/application-navigation-guard'
import {buildApplicationRootPath} from '@/platform-adapters/application-access/application-scope'
import * as VuePageRegistry from '@/registries/vue-page-registry'
import * as Fixture from './application-manager.fixture'
import {pagedata} from '../../page/api-provider/api-provider.fixture'
import applicationScenario from '../../../../config/pages/application/application-manager/pagedata.json'

import menuScenario from '../../../../config/pages/application/data-menu/pagedata.json?raw'

const menuScenarioId = '2CA968B3513084BA2537BB0C85AE945E'
const menuPath = '/features/application/data-menu/ui/data-menu-page'
const {api, APPLICATION_MANAGER_PATH, APPLICATION_MANAGER_SCENARIO: SCENARIO, OWNER_ROLE, resetApplicationManagerFixture} = Fixture
const confirmBox = vi.hoisted(() => vi.fn<(message: string, title: string) => Promise<string>>())
const pageUi = vi.hoisted(() => ({showMessage: vi.fn<(message: string, type?: string) => void>()}))
vi.mock('element-plus', async importOriginal => {
  const original = await importOriginal<typeof import('element-plus')>()
  return {...original, ElMessageBox: {...original.ElMessageBox, confirm: confirmBox}}
})
const pageMocks = vi.hoisted(() => ({submitDocument: vi.fn()}))
const defaultApp = vi.hoisted(() => {
  let recovery: 'receipt' | 'readback' | null = null
  const state = {id: '', writable: true, destroyed: 0,
    get recovery(): 'receipt' | 'readback' | null {return recovery},
    set recovery(value) {recovery = value},
    save: vi.fn(async (id: string | null, _expected?: string) => { state.id = id ?? '' }),
    verify: vi.fn(async () => {state.recovery = null; state.id = 'APP-1'}),
    checkExit: vi.fn(async (id: string) => {if (state.id === id) throw Error('请先清除或改设企业默认项目')})}
  return state
})
type EntryState = {selected: string | null; pendingActivation: (() => Promise<void>) | null; dynamic: DynamicRouter | null}
const entryState = vi.hoisted((): EntryState => ({selected:'APP', pendingActivation:null, dynamic:null}))

vi.mock('@spark-appworks/spark-app', async importOriginal => {
  const original = await importOriginal<typeof import('@spark-appworks/spark-app')>()
  return {...original, getDynamicRouter: () => entryState.dynamic ?? original.getDynamicRouter(),
    getNavHomePath: () => entryState.dynamic?.getNavTree()?.homePath ?? original.getNavHomePath()}
})
const session = vi.hoisted(() => ({identity: {userId: 'USER-1', enterpriseId: 'ENT-1'}, enterprise: {id: 'ENT-1', shortName: 'ME'}}))

vi.mock('@/services/tenant/enterprise-landing', () => ({EnterpriseDefaultApplication: {load: async () => ({
  get applicationId() {return defaultApp.id},
  get writable() {return defaultApp.writable},
  get recoveryAction() {return defaultApp.recovery},
  get blocksDeparture() {return defaultApp.recovery === 'receipt'},
  save: (...args: Parameters<typeof defaultApp.save>) => defaultApp.save(...args),
  verifyOriginalSave: () => defaultApp.verify(),
  assertNotReferenced: (id: string) => defaultApp.checkExit(id),
  destroy: () => { defaultApp.destroyed++ },
})}}))

vi.mock('@/platform-adapters/resources/application/project-blueprint-document', () => ({
  submitBlueprintDocument: (...args: unknown[]) => pageMocks.submitDocument(...args),
}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.state.http},
  hasLowcodeSession: () => true,
  lowcodeApi: {
    platform: {captureAuthenticationScope: () => () => true, cancelPendingApplicationSelection() {}},
    readRequestScope: (...args: unknown[]) => api.service.readRequestScope(...args),
    session: {get: () => session},
    dataSpace: {get design() {return api.service}, get runtime() {return api.state.runtime}},
  },
  lowcodeDesignFileUpload: {
    uploadWorkingText: async () => {throw new Error('应用管理页不写场景文件')},
    uploadTextVersion: async () => {throw new Error('应用管理页不写场景版本')},
  },
  readLowcodePrincipal: () => ({applicationId: entryState.selected}),
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {
    readScope: () => 'scope',
    readText: async (id: string) => pagedata[id] ?? null,
    writeText: async () => {throw new Error('应用管理页不写场景文件')},
  }}),
}))

const {default: ApplicationManagerPage} = await import('@/views/features/application/application-manager/ui/application-manager-page.vue')
const wrappers: VueWrapper[] = []
const originalStubs = {...config.global.stubs}
let http: ReturnType<typeof resetApplicationManagerFixture>
beforeEach(() => {
  http = resetApplicationManagerFixture()
  Object.assign(defaultApp, {id: '', writable: true, destroyed: 0, recovery: null})
  defaultApp.save.mockClear()
  defaultApp.verify.mockClear()
  defaultApp.checkExit.mockClear()
  confirmBox.mockReset().mockResolvedValue('confirm')
  pageMocks.submitDocument.mockReset()
  pageUi.showMessage.mockClear()
  pageMocks.submitDocument.mockResolvedValue({
    projectId: 'APP-1', kind: 'requirements-specification', status: 'submitted',
    coverage: 'legacy-menu-scope', message: '提交回执格式未知；文档生成状态未知',
  })
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks(); vi.unstubAllGlobals()
  config.global.stubs = originalStubs
})

async function settle(): Promise<void> {
  for (let index = 0; index < 6; index++) await flushPromises()
}

async function open(wait = true, entry: 'manager' | 'relations' | 'menu' = 'manager') {
  const observed = new Set<PageRuntime>()
  const load = PageRuntime.prototype.load
  vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function(this: PageRuntime) {
    observed.add(this)
    return load.call(this)
  })
  const pool = new SystemPageIdentityPool()
  const nativeManager = defineComponent({
    setup: () => () => h(pool.get(router.currentRoute.value, {
      scope: 'application', projectId: 'APP', path: APPLICATION_MANAGER_PATH, nodeId: SCENARIO,
      title: '应用系统列表', pageId: APPLICATION_MANAGER_PATH, explicitQuery: {}, blueprintScenarioId: SCENARIO,
      component: ApplicationManagerPage,
    }).view),
  })
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path: `/apps/:projectId${APPLICATION_MANAGER_PATH}`, component: nativeManager,
      meta: {blueprintScenarioId: SCENARIO, nodeId: SCENARIO, systemPageIdentityState: 'resolved'}},
    {path: '/:pathMatch(.*)*', component: defineComponent({setup: () => () => h('div')})},
  ]})
  if (entry === 'relations') api.service.readRequestScope.mockReturnValue({token: 'scope', headers: {'X-AppId': 'APP-1'}})
  if (entry === 'relations') router.addRoute({
    path: '/apps/:projectId/features/application/application-context/ui/application-database-relations-page',
    component: () => import('@/views/features/application/application-context/ui/application-database-relations-page.vue'),
    meta: {blueprintScenarioId: Fixture.DATABASE_RELATIONS_SCENARIO, nodeId: Fixture.DATABASE_RELATIONS_SCENARIO, systemPageIdentityState: 'resolved'},
  })
  if (entry === 'menu') router.addRoute({
    path: `/apps/:projectId${menuPath}`,
    component: () => import('@/views/features/application/data-menu/ui/data-menu-page.vue'),
    meta: {blueprintScenarioId: menuScenarioId, nodeId: menuScenarioId, systemPageIdentityState: 'resolved'},
  })
  await router.push(entry === 'menu' ? `/apps/APP${menuPath}` : entry === 'relations'
    ? '/apps/APP-1/features/application/application-context/ui/application-database-relations-page'
    : `/apps/APP${APPLICATION_MANAGER_PATH}`)
  await router.isReady()
  const pageService: PageServiceCapability = {
    copyText: async () => {},
    showMessage: (message, type = 'info') => { pageUi.showMessage(message, type); ElMessage({message, type}) },
    showConfirm: async (message, title) => confirmBox(message, title ?? '确认').then(() => true, () => false),
    showPrompt: async () => null,
    showAlert: async () => {},
    showDialog: async () => 'cancel',
    selectEntities: async () => [],
    browseFiles: async () => [],
    uploadFiles: async () => { throw new Error('应用管理页测试不模拟上传') },
    showLoading: () => {},
    navigate: () => {},
  }
  const wrapper = mount(defineComponent({
    setup() {
      const {sparkProvide} = useSparkComponent({type: 'application-manager-page-test'})
      sparkProvide(PAGE_SERVICE, pageService)
      return () => h(RouterView)
    },
  }), {
    attachTo: document.body,
    global: {
      stubs: {transition: false},
      plugins: [router, ElementPlus, Spark.createPlugin()],
    },
  })
  wrappers.push(wrapper)
  if (wait) await vi.waitFor(async () => {
    await flushPromises()
    expect(wrapper.text()).not.toContain('正在读取应用目录')
  }, {timeout: 10000})
  await settle()
  const dataSet = () => {
    const runtime = [...observed].find(item => !item.destroyed && item.getDataSet(SCENARIO))
    const found = runtime?.getDataSet(SCENARIO)
    if (!found) throw new Error('应用管理正式数据集未装配')
    return found
  }
  const view = (table: string, viewId = 'default') => {
    const found = dataSet().getView(table, viewId)
    if (!found) throw new Error(`应用管理缺少视图 ${table}@${viewId}`)
    return found
  }
  return {wrapper, router, observed, dataSet, view}
}

function buttons(label: string): HTMLButtonElement[] {
  return [...document.body.querySelectorAll('button')].filter(item => item.textContent?.trim() === label)
}
function button(label: string, index = 0): HTMLButtonElement {
  const found = buttons(label)[index]
  if (!found) throw new Error(`按钮不存在: ${label}`)
  return found
}
async function click(label: string, index = 0): Promise<void> {
  button(label, index).click()
  await settle()
}
/** 列表行内按钮按行序出现；index 为该标签在可见行中的序号。 */
function rowButtonFor(wrapper: VueWrapper, rowText: string, label: string): HTMLButtonElement {
  const row = wrapper.findAll('.el-table__body tr').find(item => item.text().includes(rowText))
  const found = row?.findAll('button').find(item => item.text().trim() === label)
  if (!found) throw new Error(`行 ${rowText} 缺少按钮 ${label}`)
  return found.element
}
const bodyText = () => document.body.textContent ?? ''
const inputValues = () => [...document.body.querySelectorAll<HTMLInputElement>('.el-dialog input')].map(input => input.value)
async function pickReference(label: string): Promise<void> {
  const row = [...document.body.querySelectorAll('.el-dialog .el-table__body tr')].find(item => item.textContent?.includes(label))
  const confirm = [...row?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === '确定')
  if (!confirm) throw new Error(`候选缺少 ${label}`)
  confirm.click()
  await settle()
}

describe('application manager restored with standard components and formal DataViews', () => {
  it('declares the list, form, companion and navigation views with constant owner scope and no cascades', () => {
    const page = VuePageRegistry.getVuePageEntry(APPLICATION_MANAGER_PATH)
    const text = readFileSync('config/pages/application/application-manager/pagedata.json', 'utf8')
    const scenario: {viewCascades: unknown[]; tables: Record<string, {views: Record<string, {commitMode?: string; scopeFilter?: unknown; queryConfig?: {fields?: string[]}}>}>} = JSON.parse(text)
    const views = (table: string) => scenario.tables[table]?.views ?? {}
    expect(page?.source).toBe('src/views/features/application/application-manager/ui/application-manager-page.vue')
    expect(views('Base_AppSystemList')['default']?.queryConfig?.fields)
      .toEqual(['rowid', 'AppDesc', 'AppName', 'WebUrl', 'DeveloperName', 'CreateTime', 'AppType'])
    expect(views('Base_AppSystemList')['form']?.commitMode).toBe('staged')
    expect(views('Base_AppAndSource_Relation')['cleanup']?.commitMode).toBe('staged')
    expect(JSON.stringify(views('Base_MainBody_RoleUser')['default']?.scopeFilter)).toContain(OWNER_ROLE)
    expect(views('Base_NavigationInfo')['default']?.commitMode).toBe('staged')
    expect(views('Base_NavigationInfo')['children']?.queryConfig?.fields).toEqual(['rowid'])
    expect(scenario.viewCascades).toEqual([])
    expect(text).not.toContain('_base_dbInfo')
    expect(text).not.toMatch(/Password|ConnString/i)
  })

  it('renders the standard section, list columns and paging without the old association section', async () => {
    const {wrapper, view} = await open()
    const table = wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey') === `${SCENARIO}@Base_AppSystemList@default`)
    if (!table) throw new Error('应用目录表格未渲染')
    expect(wrapper.find('.renderer-section-title').text()).toBe('应用系统列表')
    expect(table.findAll('.el-table__header-wrapper th').map(header => header.text()))
      .toEqual(['#', '简称', '系统名称', 'WebUrl', '开发商名称', '创建时间', '状态', '操作'])
    expect(bodyText()).not.toContain('所选应用关联信息')
    expect(bodyText()).not.toContain('暂不可用')
    expect(table.text()).toContain('2025-01-01')
    expect(table.text()).not.toContain('2025-01-01 08:00:00')
    expect(table.text()).toContain('停用')
    expect(view('Base_AppSystemList').total).toBe(23)
    expect(view('Base_AppSystemList').rows).toHaveLength(10)
    await wrapper.get('.el-pagination .btn-next').trigger('click'); await settle()
    expect(view('Base_AppSystemList').page).toBe(2)
    const id = view('Base_AppSystemList').rows[0]?.['rowid']
    const refreshed = http.records['Base_AppSystemList']?.find(row => row['rowid'] === id)
    if (!refreshed) throw new Error('第二页应用记录缺失')
    refreshed['AppDesc'] = '刷新后应用'
    expect(table.text()).not.toContain('刷新后应用')
    const reads = http.reads.filter(read => read.table === 'Base_AppSystemList').length
    await click('刷新')
    expect(http.reads.filter(read => read.table === 'Base_AppSystemList')).toHaveLength(reads + 1)
    expect(table.text()).toContain('刷新后应用')
    expect(view('Base_AppSystemList').page).toBe(2)
    const actions = wrapper.findAllComponents(RendererButton).filter(item => item.props('dataViewKey') !== undefined)
    expect(actions.length).toBeGreaterThan(1)
    for (const action of actions) {
      expect(typeof action.props('dataViewKey')).toBe('string')
      expect(action.props('dataViewKey')).toBe(`${SCENARIO}@Base_AppSystemList@default`)
    }
    expect(http.saves).toHaveLength(0)
  })

  it('reports export and quotation as not delivered', async () => {
    await open()
    await click('导出')
    await click('报价管理')
    expect(pageUi.showMessage.mock.calls).toEqual([['导出尚未交付', 'info'], ['报价管理尚未交付', 'info']])
    expect(http.saves).toHaveLength(0)
  })

  it('pages and searches owner candidates, then writes and reopens the original owner relation', async () => {
    http.records['Base_UserInfo']?.push(...Array.from({length: 21}, (_, i) =>
      ({ID: `PERSON-${i}`, rowid: `USER-PAGE-${i}`, UserName: `候选${String(i).padStart(2, '0')}`})))
    const {wrapper, view} = await open()
    const reads = () => http.reads.filter(read => read.table === 'Base_UserInfo').map(read => read.data)
    expect(reads()).toHaveLength(0)
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    expect(reads()).toHaveLength(1)
    expect(reads()[0]).toMatchObject({PageParam: {index: 1, size: 2}})
    expect(JSON.stringify(reads()[0])).toContain('USER-1')
    await click('选择负责人')
    expect(reads().at(-1)).toMatchObject({PageParam: {index: 1, size: 20}})
    const dialog = [...document.body.querySelectorAll('.el-dialog')].find(item => item.querySelector('.btn-next') && item.textContent?.includes('姓名'))
    const next = dialog?.querySelector<HTMLButtonElement>('.btn-next')
    if (!next) throw Error('负责人分页按钮未渲染')
    next.click()
    await settle()
    expect(reads().at(-1)).toMatchObject({PageParam: {index: 2, size: 20}})
    const input = dialog?.querySelector<HTMLInputElement>('.renderer-table-filters input')
    if (!input) throw Error('负责人姓名筛选未渲染')
    await new DOMWrapper(input).setValue('候选20')
    await settle()
    const search = [...dialog?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === '查询')
    if (!search) throw Error('负责人查询按钮未渲染')
    search.click()
    await settle()
    expect(reads().at(-1)).toMatchObject({PageParam: {index: 1, size: 20}})
    expect(JSON.stringify(reads().at(-1))).toContain('候选20')
    await pickReference('候选20')
    expect(reads().at(-1)).toMatchObject({PageParam: {index: 1, size: 2}})
    expect(JSON.stringify(reads().at(-1))).toContain('USER-PAGE-20')
    expect(view('Base_MainBody_RoleUser').getEditingRow('OWNER-1')?.['UserIdField']).toBe('USER-PAGE-20')
    await click('保存')
    expect(http.saves).toEqual([expect.objectContaining({table: 'Base_MainBody_RoleUser',
      changed: [expect.objectContaining({rowid: 'OWNER-1', UserIdField: 'USER-PAGE-20'})]})])
    expect(bodyText()).not.toContain('编辑应用系统')
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    expect(inputValues()).toContain('候选20')
    expect(reads().at(-1)).toMatchObject({PageParam: {index: 1, size: 2}})
    expect(JSON.stringify(reads().at(-1))).toContain('USER-PAGE-20')
  })

  it('keeps the application and owner drafts when the selected person is no longer readable at save time', async () => {
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    await click('选择负责人')
    await pickReference('李四')
    view('Base_AppSystemList', 'form').updateEditingValue('APP-1', 'AppName', '含负责人修订的应用')
    http.hiddenFieldsById['Base_UserInfo'] = {'USER-2': ['UserName']}
    await click('保存')
    expect(http.saves).toHaveLength(0)
    expect(bodyText()).toContain('编辑应用系统')
    expect(view('Base_MainBody_RoleUser').getEditingRow('OWNER-1')?.['UserIdField']).toBe('USER-2')
    expect(inputValues()).not.toContain('李四')
  })

  it('edits the original application and owner when scenario table keys differ from formal models', async () => {
    const {Base_AppSystemList: applicationRows, Base_AppAndSource_Relation: databaseLinks,
      Base_MainBody_RoleUser: ownerRows, Base_NavigationInfo: navigationRows, ...other} = applicationScenario.tables
    pagedata[SCENARIO] = JSON.stringify({...applicationScenario, tables: {applicationRows, databaseLinks, ownerRows, navigationRows, ...other}})
    try {
      const {wrapper, view} = await open()
      rowButtonFor(wrapper, 'needle description', '编辑').click()
      await settle()
      expect(bodyText()).toContain('编辑应用系统')
      const main = view('applicationRows', 'form'), owner = view('ownerRows')
      expect(main.rows.map(row => row['rowid'])).toEqual(['APP-1'])
      expect(owner.rows.map(row => row['rowid'])).toEqual(['OWNER-1'])
      expect(inputValues()).toContain('database 1 / 数据库 1')
      main.updateEditingValue('APP-1', 'AppName', 'renamed')
      owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
      await click('保存')
      expect(http.saves).toHaveLength(2)
      expect(http.saves.find(save => save.table === 'Base_AppSystemList')?.changed)
        .toEqual([expect.objectContaining({rowid: 'APP-1', AppName: 'renamed'})])
      expect(http.saves.find(save => save.table === 'Base_MainBody_RoleUser')?.changed)
        .toEqual([expect.objectContaining({rowid: 'OWNER-1', UserIdField: 'USER-2'})])
      expect(bodyText()).not.toContain('编辑应用系统')
    } finally {
      pagedata[SCENARIO] = JSON.stringify(applicationScenario)
    }
  })

  it('edits the main record and owner through their views and saves both in one phase', async () => {
    const {wrapper, view} = await open()
    wrapper.findAll('.field-table-action').find(item => item.text() === 'needle description')?.element.dispatchEvent(new MouseEvent('click', {bubbles: true}))
    await settle()
    expect(bodyText()).toContain('编辑应用系统')
    const main = view('Base_AppSystemList', 'form'), owner = view('Base_MainBody_RoleUser')
    expect(main.rows.map(row => row['rowid'])).toEqual(['APP-1'])
    expect(owner.currentRow?.['rowid']).toBe('OWNER-1')
    expect(inputValues()).toContain('database 1 / 数据库 1')
    expect(button('选择').disabled).toBe(true)
    main.updateEditingValue('APP-1', 'AppName', 'renamed')
    owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
    await click('保存')
    expect(http.saves.map(save => save.table).sort()).toEqual(['Base_AppSystemList', 'Base_MainBody_RoleUser'])
    expect(http.saves.find(save => save.table === 'Base_AppSystemList')?.changed[0]).toMatchObject({rowid: 'APP-1', AppName: 'renamed'})
    expect(http.records['Base_MainBody_RoleUser']?.[0]).toMatchObject({rowid: 'OWNER-1', UserIdField: 'USER-2'})
    expect(bodyText()).not.toContain('编辑应用系统')
  })

  it.each(['changed-person', 'duplicate-relation', 'wrong-role'] as const)(
    'stops all edit writes when the original owner relation changed before submission (%s)', async mode => {
      const {wrapper, view} = await open()
      rowButtonFor(wrapper, 'needle description', '编辑').click()
      await settle()
      const main = view('Base_AppSystemList', 'form'), owner = view('Base_MainBody_RoleUser')
      main.updateEditingValue('APP-1', 'AppName', 'draft app name')
      owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
      const original = http.records['Base_MainBody_RoleUser']?.[0]
      if (!original) throw Error('Missing fixture owner')
      if (mode === 'changed-person') original['UserIdField'] = 'USER-OTHER'
      if (mode === 'duplicate-relation') http.records['Base_MainBody_RoleUser']?.push({...original, rowid: 'OWNER-OTHER'})
      if (mode === 'wrong-role') http.amendReadResult = (name, result) => {
        if (name === 'Base_MainBody_RoleUser' && Array.isArray(result['Items'])) {
          Object.assign(result['Items'][0], {RoleIdField: 'ANOTHER-ROLE'})
        }
      }
      await click('保存')
      expect(http.saves).toHaveLength(0)
      expect(bodyText()).toMatch(/原负责人关系已变化|多条负责人关系|角色或分类/u)
      expect(main.getEditingRow('APP-1')?.['AppName']).toBe('draft app name')
      expect(owner.getEditingRow('OWNER-1')?.['UserIdField']).toBe('USER-2')
      expect(bodyText()).toContain('编辑应用系统')
    },
  )

  it('resolves an accepted owner write through the same original relation with a read-only retry', async () => {
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    view('Base_MainBody_RoleUser').updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
    http.amendReadResult = (name, result) => {
      if (name === 'Base_MainBody_RoleUser' && http.saves.length > 0 && Array.isArray(result['Items'])) {
        Object.assign(result['Items'][0], {rowid: 'REPLACED-OWNER', UserIdField: 'USER-2'})
      }
    }
    await click('保存')
    expect(http.saves).toHaveLength(1)
    expect(bodyText()).toContain('原关系回读未确认')
    expect(pageUi.showMessage).not.toHaveBeenCalledWith('保存成功', 'success')
    delete http.amendReadResult
    await click('核验负责人')
    expect(http.saves).toHaveLength(1)
    expect(pageUi.showMessage).toHaveBeenCalledWith('保存成功', 'success')
    expect(bodyText()).not.toContain('编辑应用系统')
  })

  it('uses the original batch before reading back an owner write whose receipt was lost', async () => {
    const {wrapper, view, dataSet} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    const owner = view('Base_MainBody_RoleUser')
    owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
    http.failAfterWrite = true
    await click('保存')
    expect(http.saves).toHaveLength(1)
    expect(owner.hasUnconfirmedSave).toBe(true)
    const ds = dataSet(), verify = ds.verifySaveJournalAndRead.bind(ds), batchId = ds.saveJournal.batchId
    const read = vi.spyOn(ds, 'verifySaveJournalAndRead').mockImplementationOnce(async options => {
      expect(options.batchId).toBe(batchId)
      const result = await verify(options)
      expect(result.journal.views).toContainEqual(expect.objectContaining({ids: ['OWNER-1'], state: 'applied'}))
      http.hiddenFields['Base_MainBody_RoleUser'] = ['UserIdField']
      return result
    })
    await click('核验原提交')
    expect(read).toHaveBeenCalledOnce()
    expect(owner.hasUnconfirmedSave).toBe(false)
    expect(bodyText()).toContain('原关系回读未确认')
    delete http.hiddenFields['Base_MainBody_RoleUser']
    await click('核验负责人')
    expect(http.saves).toHaveLength(1)
    expect(bodyText()).not.toContain('编辑应用系统')
  })


  it.each(['changed-person', 'duplicate-relation', 'wrong-role'] as const)(
    'stops all edit writes when the original owner relation changed before submission (%s)', async mode => {
      const {wrapper, view} = await open()
      rowButtonFor(wrapper, 'needle description', '编辑').click()
      await settle()
      const main = view('Base_AppSystemList', 'form'), owner = view('Base_MainBody_RoleUser')
      main.updateEditingValue('APP-1', 'AppName', 'draft app name')
      owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
      const original = http.records['Base_MainBody_RoleUser']?.[0]
      if (!original) throw Error('Missing fixture owner')
      if (mode === 'changed-person') original['UserIdField'] = 'USER-OTHER'
      if (mode === 'duplicate-relation') http.records['Base_MainBody_RoleUser']?.push({...original, rowid: 'OWNER-OTHER'})
      if (mode === 'wrong-role') http.amendReadResult = (name, result) => {
        if (name === 'Base_MainBody_RoleUser' && Array.isArray(result['Items'])) {
          Object.assign(result['Items'][0], {RoleIdField: 'ANOTHER-ROLE'})
        }
      }
      await click('保存')
      expect(http.saves).toHaveLength(0)
      expect(bodyText()).toMatch(/原负责人关系已变化|多条负责人关系|角色或分类/u)
      expect(main.getEditingRow('APP-1')?.['AppName']).toBe('draft app name')
      expect(owner.getEditingRow('OWNER-1')?.['UserIdField']).toBe('USER-2')
      expect(bodyText()).toContain('编辑应用系统')
    },
  )

  it('resolves an accepted owner write through the same original relation with a read-only retry', async () => {
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    view('Base_MainBody_RoleUser').updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
    http.amendReadResult = (name, result) => {
      if (name === 'Base_MainBody_RoleUser' && http.saves.length > 0 && Array.isArray(result['Items'])) {
        Object.assign(result['Items'][0], {rowid: 'REPLACED-OWNER', UserIdField: 'USER-2'})
      }
    }
    await click('保存')
    expect(http.saves).toHaveLength(1)
    expect(bodyText()).toContain('原关系回读未确认')
    expect(pageUi.showMessage).not.toHaveBeenCalledWith('保存成功', 'success')
    delete http.amendReadResult
    await click('核验负责人')
    expect(http.saves).toHaveLength(1)
    expect(pageUi.showMessage).toHaveBeenCalledWith('保存成功', 'success')
    expect(bodyText()).not.toContain('编辑应用系统')
  })

  it('uses the original batch before reading back an owner write whose receipt was lost', async () => {
    const {wrapper, view, dataSet} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    const owner = view('Base_MainBody_RoleUser')
    owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
    http.failAfterWrite = true
    await click('保存')
    expect(http.saves).toHaveLength(1)
    expect(owner.hasUnconfirmedSave).toBe(true)
    const ds = dataSet(), verify = ds.verifySaveJournalAndRead.bind(ds), batchId = ds.saveJournal.batchId
    const read = vi.spyOn(ds, 'verifySaveJournalAndRead').mockImplementationOnce(async options => {
      expect(options.batchId).toBe(batchId)
      const result = await verify(options)
      expect(result.journal.views).toContainEqual(expect.objectContaining({ids: ['OWNER-1'], state: 'applied'}))
      http.hiddenFields['Base_MainBody_RoleUser'] = ['UserIdField']
      return result
    })
    await click('核验原提交')
    expect(read).toHaveBeenCalledOnce()
    expect(owner.hasUnconfirmedSave).toBe(false)
    expect(bodyText()).toContain('原关系回读未确认')
    delete http.hiddenFields['Base_MainBody_RoleUser']
    await click('核验负责人')
    expect(http.saves).toHaveLength(1)
    expect(bodyText()).not.toContain('编辑应用系统')
  })


  it('renames an application without validating or rewriting its unchanged stored external URL', async () => {
    const original = http.records['Base_AppSystemList']?.[0]
    if (!original) throw Error('Expected a stored application')
    original['WebUrl'] = 'https://apps.example.test/page?q=1#section'
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    const form = view('Base_AppSystemList', 'form')
    form.updateEditingValue('APP-1', 'AppName', 'renamed')
    await click('保存')
    expect(http.saves.find(save => save.table === 'Base_AppSystemList')?.changed).toEqual([
      expect.objectContaining({rowid: 'APP-1', AppName: 'renamed'}),
    ])
    expect(http.saves.find(save => save.table === 'Base_AppSystemList')?.changed[0]).not.toHaveProperty('WebUrl')
    expect(http.records['Base_AppSystemList']?.find(row => row['rowid'] === 'APP-1')?.['WebUrl']).toBe('https://apps.example.test/page?q=1#section')
    expect(bodyText()).not.toContain('编辑应用系统')
  })

  it('still validates a newly entered URL before the original application form can save', async () => {
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    const form = view('Base_AppSystemList', 'form')
    form.updateEditingValue('APP-1', 'WebUrl', 'https://apps.example.test/other')
    await click('保存')
    expect(bodyText()).toContain('站点运行地址必须是')
    expect(http.saves).toHaveLength(0)
    form.updateEditingValue('APP-1', 'WebUrl', '')
    await click('保存')
    expect(http.saves.find(save => save.table === 'Base_AppSystemList')?.changed[0]).toMatchObject({rowid: 'APP-1', WebUrl: ''})
    expect(bodyText()).not.toContain('编辑应用系统')
  })


  it.each(['normal','current-value-changed','current-value-unreadable','query-rejected','scope-replaced','hidden-key','masked-key'] as const)
  ('verifies the original app URL once and does not post again for %s',async mode=>{
    const {wrapper,view}=await open()
    rowButtonFor(wrapper,'needle description','编辑').click()
    await settle()
    const form=view('Base_AppSystemList','form')
    form.updateEditingValue('APP-1','WebUrl','/new-runtime-route')
    const portal=[...document.body.querySelectorAll('.el-form-item')].find(item=>item.textContent?.includes('租户门户'))
    portal?.querySelector<HTMLElement>('.el-switch')?.click()
    await settle()
    let diverged=false
    http.beforeDefinitionRead=async table=>{
      if(table!=='Base_AppSystemList'||diverged||http.saves.length===0)return
      diverged=true
      if(mode==='current-value-changed'){
        const row=http.records[table]?.find(row=>row['rowid']==='APP-1')
        if(!row)throw Error('Expected source application')
        row['WebUrl']='/changed-after-write'
      }
      if(mode==='current-value-unreadable')http.hiddenFieldsById={[table]:{'APP-1':['WebUrl']}}
      if(mode==='hidden-key')http.hiddenFieldsById={[table]:{'APP-1':['rowid']}}
      if(mode==='masked-key')http.maskedFields={[table]:['rowid']}
      if(mode==='query-rejected')http.failNextTable=table
      if(mode==='scope-replaced')api.service.readRequestScope.mockReturnValue({token:'replacement',headers:{'X-AppId':'APP'}})
    }
    const readsBefore=http.reads.length
    await click('保存')
    expect(http.saves.filter(save=>save.table==='Base_AppSystemList')).toMatchObject([
      {added:[],changed:[{rowid:'APP-1',WebUrl:'/new-runtime-route'}],deleted:[]},
    ])
    const exactReads=()=>http.reads.slice(readsBefore).filter(call=>call.table==='Base_AppSystemList'
      &&JSON.stringify(call.data).includes('"Name":"appId","Value":"APP-1"'))
    if(mode==='normal'){
      expect(exactReads()).toHaveLength(1)
      expect(pageUi.showMessage).toHaveBeenCalledWith('保存成功','success')
      expect(defaultApp.save).toHaveBeenCalledExactlyOnceWith('APP-1', '')
      expect(bodyText()).not.toContain('编辑应用系统')
      return
    }
    expect(pageUi.showMessage).not.toHaveBeenCalledWith('保存成功','success')
    expect(defaultApp.save).not.toHaveBeenCalled()
    expect(bodyText()).toMatch(/应用已保存，站点运行地址回读未确认/u)
    expect(exactReads()).toHaveLength(1)
    expect(button('核验运行地址')).toBeDefined()
    if(mode==='scope-replaced'){
      await click('核验运行地址')
      expect(exactReads()).toHaveLength(1)
      expect(http.saves).toHaveLength(1)
      expect(defaultApp.save).not.toHaveBeenCalled()
      expect(bodyText()).toContain('站点运行地址回读未确认')
      return
    }
    http.hiddenFieldsById={}
    http.maskedFields={}
    const row=http.records['Base_AppSystemList']?.find(row=>row['rowid']==='APP-1')
    if(!row)throw Error('Expected original app for current readback')
    row['WebUrl']='/new-runtime-route'
    await click('核验运行地址')
    expect(exactReads()).toHaveLength(2)
    expect(http.saves).toHaveLength(1)
    expect(defaultApp.save).toHaveBeenCalledExactlyOnceWith('APP-1', '')
    expect(bodyText()).not.toContain('编辑应用系统')
  })

  it.each(['changed-value','hidden-key','masked-key'] as const)
  ('defers the portal after recovering a lost URL receipt with %s until the independent readback succeeds', async mode => {
    const {wrapper,view,dataSet}=await open()
    rowButtonFor(wrapper,'needle description','编辑').click()
    await settle()
    const form=view('Base_AppSystemList','form')
    form.updateEditingValue('APP-1','WebUrl','/new-runtime-route')
    const portal=[...document.body.querySelectorAll('.el-form-item')].find(item=>item.textContent?.includes('租户门户'))
    portal?.querySelector<HTMLElement>('.el-switch')?.click()
    await settle()
    http.failAfterWrite=true
    await click('保存')
    expect(form.hasUnconfirmedSave).toBe(true)
    expect(http.saves).toHaveLength(1)
    const dataset=dataSet()
    const verify=dataset.verifySaveJournalAndRead.bind(dataset)
    const row=http.records['Base_AppSystemList']?.find(item=>item['rowid']==='APP-1')!
    const reconcile=vi.spyOn(dataset,'verifySaveJournalAndRead').mockImplementationOnce(async options=>{
      const result=await verify(options)
      expect(result.journal.views).toContainEqual(expect.objectContaining({viewId:'form',ids:['APP-1'],state:'applied'}))
      if(mode==='changed-value')row['WebUrl']='/changed-after-original-verification'
      if(mode==='hidden-key')http.hiddenFieldsById={'Base_AppSystemList':{'APP-1':['rowid']}}
      if(mode==='masked-key')http.maskedFields={'Base_AppSystemList':['rowid']}
      return result
    })
    await click('核验原提交')
    expect(reconcile).toHaveBeenCalledOnce()
    expect(form.hasUnconfirmedSave).toBe(false)
    expect(http.saves).toHaveLength(1)
    expect(defaultApp.save).not.toHaveBeenCalled()
    expect(bodyText()).toContain('站点运行地址回读未确认')
    row['WebUrl']='/new-runtime-route'
    http.hiddenFieldsById={}
    http.maskedFields={}
    await click('核验运行地址')
    expect(http.saves).toHaveLength(1)
    expect(defaultApp.save).toHaveBeenCalledExactlyOnceWith('APP-1', '')
    expect(bodyText()).not.toContain('编辑应用系统')
  })

  it('retains the original address while the same edit retries a companion', async () => {
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    const main = view('Base_AppSystemList', 'form')
    const owner = view('Base_MainBody_RoleUser')
    main.updateEditingValue('APP-1', 'WebUrl', '/new-runtime-route')
    owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
    const portal = [...document.body.querySelectorAll('.el-form-item')].find(item => item.textContent?.includes('租户门户'))
    portal?.querySelector<HTMLElement>('.el-switch')?.click()
    await settle()
    vi.spyOn(owner, 'applyEditingRows').mockResolvedValueOnce({
      success: false,
      data: {appliedCount: 0, failedCount: 1, failedIds: ['OWNER-1'], failedErrors: {'OWNER-1': 'fixture editing denied'}},
    })
    const readsBefore = http.reads.length
    const exactReads = () => http.reads.slice(readsBefore).filter(call => call.table === 'Base_AppSystemList'
      && JSON.stringify(call.data).includes('"Name":"appId","Value":"APP-1"'))
    await click('保存')
    expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList'])
    expect(exactReads()).toHaveLength(0)
    expect(defaultApp.save).not.toHaveBeenCalled()
    expect(bodyText()).toContain('编辑应用系统')
    const row = http.records['Base_AppSystemList']?.find(item => item['rowid'] === 'APP-1')
    if (!row) throw new Error('Expected source application')
    row['WebUrl'] = '/changed-after-write'
    await click('保存')
    expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList', 'Base_MainBody_RoleUser'])

    expect(exactReads()).toHaveLength(1)
    expect(defaultApp.save).not.toHaveBeenCalled()
    expect(bodyText()).toMatch(/应用已保存，站点运行地址回读未确认/u)
    row['WebUrl'] = '/new-runtime-route'
    await click('核验运行地址')
    expect(exactReads()).toHaveLength(2)
    expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList', 'Base_MainBody_RoleUser'])
    expect(defaultApp.save).toHaveBeenCalledExactlyOnceWith('APP-1', '')
    expect(pageUi.showMessage).toHaveBeenCalledWith('保存成功', 'success')
  })
  it('maps the tenant portal switch to the enterprise default application after the record is saved', async () => {
    const {wrapper} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click(); await settle()
    const portal = [...document.body.querySelectorAll('.el-form-item')].find(item => item.textContent?.includes('租户门户'))
    portal?.querySelector<HTMLElement>('.el-switch')?.click(); await settle()
    await click('保存')
    expect(defaultApp.save).toHaveBeenCalledWith('APP-1', '')
  })

  it('keeps the old default seen when the portal dialog opened if another setting arrived later', async () => {
    defaultApp.id = 'APP-1'
    const {wrapper} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    const portal = [...document.body.querySelectorAll('.el-form-item')].find(item => item.textContent?.includes('租户门户'))
    portal?.querySelector<HTMLElement>('.el-switch')?.click()
    await settle()
    defaultApp.id = 'APP-REPLACED'
    defaultApp.save.mockRejectedValueOnce(Error('默认项目已变化，请按当前配置重新办理'))
    await click('保存')
    expect(defaultApp.save).toHaveBeenCalledExactlyOnceWith(null, 'APP-1')
    expect(bodyText()).toContain('应用已保存，租户门户未确认')
    expect(bodyText()).toContain('APP-REPLACED')
  })

  it('keeps an unknown default submission on its original page until verified', async () => {
    const {wrapper, router} = await open()
    defaultApp.save.mockImplementationOnce(async () => {defaultApp.recovery = 'receipt'; throw Error('回执中断')})
    rowButtonFor(wrapper, 'needle description', '设为默认').click()
    await settle()
    const originalPath = router.currentRoute.value.path
    await router.push('/other')
    expect(router.currentRoute.value.path).toBe(originalPath)
    expect(defaultApp.destroyed).toBe(0)
    await click('核验原默认项目提交')
    expect(defaultApp.verify).toHaveBeenCalledOnce()
    expect(defaultApp.save).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('APP-1')
    await router.push('/other')
    expect(router.currentRoute.value.path).toBe('/other')
  })

  it('verifies the original portal submission without saving the application again', async () => {
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    view('Base_AppSystemList', 'form').updateEditingValue('APP-1', 'AppName', '已修改的系统名称')
    const portal = [...document.body.querySelectorAll('.el-form-item')].find(item => item.textContent?.includes('租户门户'))
    portal?.querySelector<HTMLElement>('.el-switch')?.click()
    await settle()
    defaultApp.save.mockImplementationOnce(async () => {defaultApp.recovery = 'receipt'; throw Error('回执中断')})
    await click('保存')
    expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList'])
    expect(bodyText()).toContain('应用已保存，租户门户未确认')
    await click('核验原租户门户提交')
    expect(defaultApp.verify).toHaveBeenCalledOnce()
    expect(defaultApp.save).toHaveBeenCalledOnce()
    expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList'])
  })

  it('creates the main record first, then the default database, owner and navigation root', async () => {
    const {view} = await open()
    await click('新增')
    expect(bodyText()).toContain('新增应用系统')
    const main = view('Base_AppSystemList', 'form'), owner = view('Base_MainBody_RoleUser')
    const appId = String(main.rows[0]?.['rowid'] ?? '')
    expect(appId).toMatch(/^[0-9A-F]{32}$/)
    main.updateEditingValue(appId, 'AppName', '新系统')
    main.updateEditingValue(appId, 'AppDesc', '新简称')
    main.updateEditingValue(appId, 'WebUrl', '/new-app')
    owner.updateEditingValue(owner.getPkKey(owner.currentRow!)!, 'UserIdField', 'USER-2')
    await click('保存')
    expect(bodyText()).toContain('请选择默认数据库')
    expect(http.saves).toHaveLength(0)

    await click('选择')
    expect(bodyText()).toContain('选择数据库')
    await click('确定', buttons('确定').length - 1)
    expect(bodyText()).toContain('请选择数据库')
    await pickReference('server 2')
    expect(inputValues()).toContain('database 2 / 数据库 2')
    await click('保存')

    const tables = http.saves.map(save => save.table)
    expect(tables[0]).toBe('Base_AppSystemList')
    expect(tables.slice(1).sort()).toEqual(['Base_AppAndSource_Relation', 'Base_MainBody_RoleUser', 'Base_NavigationInfo'])
    const added = (table: string) => http.saves.find(save => save.table === table)?.added[0]
    expect(added('Base_AppSystemList')).toMatchObject({rowid: appId, AppName: '新系统', AppDesc: '新简称', WebUrl: '/new-app', AppType: '1',
      CreateUser: 'USER-1', EntId: 'ENT-1', isdel: 0, IsSys: 1, isSass: 0})
    expect(String(added('Base_AppSystemList')?.['CreateTime'])).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect(added('Base_AppAndSource_Relation')).toMatchObject({sysid: appId, type: 'database', isRef: 0, conid: 'DATABASE-2', conName: 'database 2', cnName: '数据库 2'})
    expect(added('Base_MainBody_RoleUser')).toMatchObject({EntityPKValue: appId, sysId: appId, UserIdField: 'USER-2', RoleIdField: OWNER_ROLE, CategoryID: '1'})
    expect(added('Base_NavigationInfo')).toMatchObject({rowid: appId, SysId: appId, prowid: '000000', modid: appId, FunName: '新简称', name: '新系统', conType: 'Model'})
    expect(bodyText()).not.toContain('新增应用系统')
  })

  async function fillCreate(view: Awaited<ReturnType<typeof open>>['view']): Promise<void> {
    await click('新增')
    const main = view('Base_AppSystemList', 'form'), owner = view('Base_MainBody_RoleUser')
    const appId = String(main.rows[0]?.['rowid'] ?? '')
    for (const [field, value] of [['AppName', 'n'], ['AppDesc', 'd'], ['WebUrl', '/n']]) main.updateEditingValue(appId, field!, value)
    owner.updateEditingValue(owner.getPkKey(owner.currentRow!)!, 'UserIdField', 'USER-1')
    await click('选择')
    await pickReference('server 1')
  }

  it('reports an unknown companion result after the main record is confirmed without claiming failure', async () => {
    const {view} = await open()
    await fillCreate(view)
    let calls = 0
    http.beforeSave = async () => { if (++calls === 2) throw new Error('companion lost') }
    await click('保存')
    expect(bodyText()).toContain('应用系统已创建，默认数据库、负责人或导航根保存结果未确认')
    expect(bodyText()).toContain('新增应用系统')
    const relation = view('Base_AppAndSource_Relation')
    expect(relation.hasUnconfirmedSave).toBe(true)
    expect(button('取消').disabled).toBe(true)
    await click('取消')
    expect(bodyText()).toContain('新增应用系统')
    expect(bodyText()).toContain('原提交')
    await click('核验原提交')
    expect(relation.hasUnconfirmedSave).toBe(true)
    expect(calls).toBe(2)
    expect(bodyText()).toContain('SPARK_SAVE_UNVERIFIABLE')
  })

  it('verifies the original application create before validating later edits or dispatching companions', async () => {
    const {view} = await open()
    await fillCreate(view)
    const main = view('Base_AppSystemList', 'form')
    const appId = main.getPkKey(main.rows[0]!)!
    const dispatch = vi.fn(async () => { throw new Error('main receipt lost') })
    http.beforeSave = dispatch
    await click('保存')
    expect(main.hasUnconfirmedSave).toBe(true)
    main.updateEditingValue(appId, 'AppDesc', '')
    await click('核验原提交')
    expect(bodyText()).toContain('SPARK_SAVE_UNVERIFIABLE')
    expect(main.getEditingRow(appId)?.['AppDesc']).toBe('')
    expect(main.hasUnconfirmedSave).toBe(true)
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(view('Base_AppAndSource_Relation').hasUnconfirmedSave).toBe(false)
  })

  it('reports a confirmed main record with rejected companions and completes them on the next save', async () => {
    const {view} = await open()
    await fillCreate(view)
    let calls = 0
    http.beforeSave = async () => { if (++calls === 1) http.rejectNextSave = true }
    await click('保存')
    expect(bodyText()).toContain('应用系统已创建，默认数据库、负责人或导航根未写入')
    expect(http.saves.map(save => save.table)).toEqual(['Base_AppSystemList'])
    await click('保存')
    expect(http.saves.filter(save => save.table === 'Base_AppSystemList')).toHaveLength(1)
    expect(http.saves.map(save => save.table).slice(1).sort()).toEqual(['Base_AppAndSource_Relation', 'Base_MainBody_RoleUser', 'Base_NavigationInfo'])
    expect(bodyText()).not.toContain('新增应用系统')
  })

  it('keeps companion writes closed until the confirmed main record can be read back by its original key', async () => {
    const {view} = await open()
    await fillCreate(view)
    const staleMain = '另一个主记录简称'
    http.amendReadResult = (table, response) => {
      if (table === 'Base_AppSystemList' && http.saves.length === 1 && Array.isArray(response['Items']) && response['Items'].length === 1) {
        Object.assign(response['Items'][0], {AppDesc: staleMain})
      }
    }
    await click('保存')
    expect(http.saves.map(save => save.table)).toEqual(['Base_AppSystemList'])
    expect(bodyText()).toContain('应用主记录回读未确认')
    expect(bodyText()).not.toContain('新增成功')
    delete http.amendReadResult
    await click('核验应用主记录')
    expect(http.saves.map(save => save.table)).toEqual(['Base_AppSystemList'])
    expect(bodyText()).toContain('仍有依附记录待提交')
    await click('保存')
    expect(http.saves.map(save => save.table).sort()).toEqual([
      'Base_AppAndSource_Relation', 'Base_AppSystemList', 'Base_MainBody_RoleUser', 'Base_NavigationInfo',
    ])
    expect(bodyText()).not.toContain('新增应用系统')
  })

  it.each([
    {table: 'Base_AppAndSource_Relation', field: 'conid', label: '默认数据库'},
    {table: 'Base_NavigationInfo', field: 'rowid', label: '导航根'},
  ])('requires independent $label readback after its creation receipt', async ({table, field, label}) => {
    const {view} = await open()
    await fillCreate(view)
    http.amendReadResult = (name, response) => {
      if (name !== table || !http.saves.some(save => save.table === table)) return
      const rows: unknown = response['Items']
      if (Array.isArray(rows)) for (const row of rows) if (isRecord(row)) row[field] = 'different-original'
    }

    await click('保存')
    expect(http.saves).toHaveLength(4)
    expect(bodyText()).toContain(`${label}回读未确认`)
    expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')

    delete http.amendReadResult
    await click('核验开通关联')
    expect(http.saves).toHaveLength(4)
    expect(bodyText()).not.toContain('新增应用系统')
    expect(pageUi.showMessage).toHaveBeenCalledWith('新增成功', 'success')
  })

  it('does not create any companion when the original main draft was withdrawn before its dispatch', async () => {
    const {view, dataSet} = await open()
    await fillCreate(view)
    const main = view('Base_AppSystemList', 'form'), appId = main.getPkKey(main.rows[0]!)!
    const ds = dataSet(), dispatch = ds.saveChangesInPhases.bind(ds)
    vi.spyOn(ds, 'saveChangesInPhases').mockImplementationOnce(async phases => {
      main.discardPendingChanges([appId])
      return dispatch(phases)
    })
    await click('保存')
    expect(http.saves).toHaveLength(0)
    expect(bodyText()).toContain('新增应用系统')
    expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')
  })

  it.each([1, 2])('keeps later edits as a separate update after recovering create phase %s', async lostPhase => {
    const {view} = await open()
    await fillCreate(view)
    const main = view('Base_AppSystemList', 'form'), appId = main.getPkKey(main.rows[0]!)!
    let dispatches = 0
    http.beforeSave = async () => {if (++dispatches === lostPhase) http.failAfterWrite = true}
    await click('保存')
    expect(button('核验原提交')).toBeDefined()
    main.updateEditingValue(appId, 'AppDesc', '后来简称')
    const savedBefore = http.saves.length
    await click('核验原提交')
    expect(http.saves).toHaveLength(savedBefore)
    expect(bodyText()).toContain('新增应用系统')
    if (lostPhase === 1) await click('保存')
    const savedRoot = () => http.records['Base_NavigationInfo']?.find(row => row['rowid'] === appId)
    expect(savedRoot()?.['FunName']).toBe('d')
    expect(http.saves.filter(save => save.table !== 'Base_AppSystemList')).toHaveLength(3)
    expect(main.getEditingRow(appId)?.['AppDesc']).toBe('后来简称')
    expect(bodyText()).toContain('仍有未提交的修改')
    await click('保存')
    expect(http.saves.filter(save => save.table !== 'Base_AppSystemList')).toHaveLength(3)
    expect(http.saves.at(-1)?.changed).toEqual([expect.objectContaining({rowid: appId, AppDesc: '后来简称'})])
    expect(savedRoot()?.['FunName']).toBe('d')
    expect(bodyText()).not.toContain('新增应用系统')
  })

  it('offers delete only for stopped applications and removes companions before the main record', async () => {
    const {wrapper} = await open()
    expect(() => rowButtonFor(wrapper, 'needle description', '删除')).toThrow()
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    expect(confirmBox).toHaveBeenCalledWith('确认删除应用系统“fixture record 6”吗？', '删除确认')
    const tables = http.saves.map(save => save.table)
    expect(tables.at(-1)).toBe('Base_AppSystemList')
    expect(tables.slice(0, -1).sort()).toEqual(['Base_AppAndSource_Relation', 'Base_NavigationInfo'])
    expect(http.records['Base_AppSystemList']?.some(row => row['rowid'] === 'APP-6')).toBe(false)
    expect(http.records['Base_NavigationInfo']?.some(row => row['rowid'] === 'APP-6')).toBe(false)
    expect(http.records['Base_AppAndSource_Relation']?.some(row => row['sysid'] === 'APP-6')).toBe(false)
    expect(pageUi.showMessage).toHaveBeenCalledWith('原应用删除已确认并回读', 'success')
  })

  it('preserves the original application and its companions if the enterprise default changes during deletion checks', async () => {
    const {wrapper, dataSet} = await open()
    http.beforeDefinitionRead = async table => {
      if (table === 'Base_NavigationInfo') defaultApp.id = 'APP-6'
    }
    rowButtonFor(wrapper, 'fixture record 6', '删除').click()
    await settle()
    expect(defaultApp.checkExit).toHaveBeenCalledExactlyOnceWith('APP-6')
    expect(wrapper.text()).toContain('请先清除或改设企业默认项目')
    expect(wrapper.text()).toContain('APP-6')
    expect(http.saves).toHaveLength(0)
    expect(dataSet().saveJournal.batchId).toBeNull()
    expect(http.records['Base_NavigationInfo']?.some(row => row['SysId'] === 'APP-6')).toBe(true)
  })

  it('does not delete dependencies if the current enterprise default cannot be checked', async () => {
    const {wrapper, dataSet} = await open()
    defaultApp.checkExit.mockRejectedValueOnce(Error('无法读取本企业默认项目'))
    rowButtonFor(wrapper, 'fixture record 6', '删除').click()
    await settle()
    expect(wrapper.text()).toContain('无法读取本企业默认项目')
    expect(http.saves).toHaveLength(0)
    expect(dataSet().saveJournal.batchId).toBeNull()
  })

  it('blocks a new stopped status for the default application and preserves its edit draft', async () => {
    defaultApp.id = 'APP-1'
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    const form = view('Base_AppSystemList', 'form')
    form.updateEditingValue('APP-1', 'AppType', '6')
    await click('保存')
    expect(defaultApp.checkExit).toHaveBeenCalledExactlyOnceWith('APP-1')
    expect(bodyText()).toContain('请先清除或改设企业默认项目')
    expect(form.getEditingRow('APP-1')?.['AppType']).toBe('6')
    expect(http.saves).toHaveLength(0)
  })

  it('still saves other fields of an already stopped application with a legacy default reference', async () => {
    defaultApp.id = 'APP-1'
    const prior = http.records['Base_AppSystemList']?.find(row => row['rowid'] === 'APP-1')
    if (!prior) throw Error('missing original application record')
    prior['AppType'] = '6'
    const {wrapper, view} = await open()
    rowButtonFor(wrapper, 'needle description', '编辑').click()
    await settle()
    view('Base_AppSystemList', 'form').updateEditingValue('APP-1', 'AppDesc', '更正应用简称')
    await click('保存')
    expect(defaultApp.checkExit).not.toHaveBeenCalled()
    expect(http.saves.filter(item => item.table === 'Base_AppSystemList')[0]?.changed).toEqual([{rowid: 'APP-1', AppDesc: '更正应用简称'}])
  })

  it('refuses to delete an application whose blueprint still has navigation children', async () => {
    const {wrapper} = await open()
    await wrapper.get('.el-pagination .btn-next').trigger('click'); await settle()
    rowButtonFor(wrapper, 'fixture record 12', '删除').click(); await settle()
    expect(bodyText()).toContain('该应用的项目蓝图下仍有节点，不能删除')
    expect(http.saves).toHaveLength(0)
  })

  it('rejects the confirmed deletion when a later list read contains the same application key', async () => {
    const {wrapper, view} = await open()
    let confirm = () => {}
    confirmBox.mockImplementationOnce(() => new Promise(resolve => {confirm = () => resolve('confirm')}))
    rowButtonFor(wrapper, 'fixture record 6', '删除').click()
    await vi.waitFor(() => expect(confirmBox).toHaveBeenCalledTimes(1))
    await view('Base_AppSystemList').refresh()
    confirm()
    await settle()
    expect(bodyText()).toContain('原应用列表已变化')
    expect(http.saves).toHaveLength(0)
  })

  it('does not treat a child query with no reported count as an empty blueprint', async () => {
    const {wrapper} = await open()
    http.amendReadResult = (table, result) => {
      if (table === 'Base_NavigationInfo' && Array.isArray(result['Items']) && result['Items'].length === 0) delete result['Count']
    }
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    expect(bodyText()).toContain('数据资源分页缺少后端总数')
    expect(http.saves).toHaveLength(0)
    expect(http.records['Base_NavigationInfo']?.some(row => row['rowid'] === 'APP-6')).toBe(true)
  })

  it('does not delete rows returned under the wrong application relationship', async () => {
    const {wrapper} = await open()
    http.amendReadResult = (table, result) => {
      if (table === 'Base_AppAndSource_Relation' && Array.isArray(result['Items'])) {
        result['Items'] = result['Items'].map((row: unknown) => isRecord(row) ? {...row, sysid: 'APP-12'} : row)
      }
    }
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    expect(bodyText()).toContain('关联记录与原应用查询范围不一致')
    expect(http.saves).toHaveLength(0)
    expect(http.records['Base_AppAndSource_Relation']?.some(row => row['rowid'] === 'RELATION-6')).toBe(true)
  })

  it('preserves an earlier form draft when deletion is requested from the application list', async () => {
    const {wrapper, view} = await open()
    const form = view('Base_AppSystemList', 'form')
    form.queryContext = {appId: 'APP-1'}
    await form.refresh()
    form.updateEditingValue('APP-1', 'AppDesc', '另一次办理的草稿')
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    expect(bodyText()).toContain('存在其他待处理修改')
    expect(form.getEditingPatch('APP-1')?.['AppDesc']).toBe('另一次办理的草稿')
    expect(http.saves).toHaveLength(0)
  })

  it('does not prepare the deletion of ambiguous navigation roots', async () => {
    const {wrapper} = await open()
    http.records['Base_NavigationInfo']?.push({rowid: 'OTHER-ROOT-6', SysId: 'APP-6', prowid: '000000'})
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    expect(bodyText()).toContain('应用导航根或负责人关系不唯一')
    expect(http.saves).toHaveLength(0)
  })

  it('does not conclude that the application was deleted when the original companion receipt is lost', async () => {
    const {wrapper, router, dataSet} = await open()
    http.failAfterWrite = true
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    expect(bodyText()).toContain('结果未知')
    expect(http.saves.map(item => item.table)).toEqual(['Base_AppAndSource_Relation', 'Base_NavigationInfo'])
    expect(http.records['Base_AppSystemList']?.some(row => row['rowid'] === 'APP-6')).toBe(true)
    const original = dataSet().saveJournal.batchId, route = router.currentRoute.value.fullPath
    await router.push('/apps/OTHER/unrelated')
    expect(router.currentRoute.value.fullPath).toBe(route)
    await click('核验原应用删除')
    await vi.waitFor(() => expect(bodyText()).toContain('主记录尚未提交'))
    expect(dataSet().saveJournal.batchId).toBe(original)
    expect(http.saves).toHaveLength(2)
    await click('结束原删除办理')
    await vi.waitFor(() => expect(buttons('结束原删除办理')).toHaveLength(0))
    expect(dataSet().saveJournal.batchId).toBeNull()
    expect(http.records['Base_AppSystemList']?.some(row => row['rowid'] === 'APP-6')).toBe(true)
    expect(http.saves).toHaveLength(2)
  })

  it('retries a confirmed application deletion by using only the original keys for readback', async () => {
    const root = http.records['Base_NavigationInfo']?.find(row => row['SysId'] === 'APP-6')
    if (!root) throw Error('缺少原导航根')
    root['rowid'] = 'ROOT-6'
    const {wrapper} = await open()
    let attemptedReadback = false
    http.beforeDefinitionRead = async table => {
      if (!attemptedReadback && table === 'Base_AppSystemList' && http.saves.some(save => save.table === table)) {
        attemptedReadback = true
        http.failNextTable = table
      }
    }
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    await vi.waitFor(() => expect(bodyText()).toContain('删除回执已确认，按原键回读失败'))
    const count = http.saves.length, reads = http.reads.length
    await click('核验原应用删除')
    await vi.waitFor(() => expect(bodyText()).toContain('原应用删除已确认并回读'))
    expect(http.saves).toHaveLength(count)
    expect(http.reads.slice(reads).map(read => [read.table, JSON.stringify(read.data)])).toEqual(expect.arrayContaining([
      ['Base_AppSystemList', expect.stringContaining('APP-6')], ['Base_AppAndSource_Relation', expect.stringContaining('RELATION-6')],
      ['Base_NavigationInfo', expect.stringContaining('ROOT-6')],
    ]))
  })

  it('verifies a lost application main-record receipt without repeating either phase', async () => {
    const {wrapper, dataSet} = await open()
    let dispatches = 0
    http.beforeSave = async () => {if (++dispatches === 2) http.failAfterWrite = true}
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    expect(bodyText()).toContain('结果未知')
    const count = http.saves.length, batchId = dataSet().saveJournal.batchId
    await click('核验原应用删除')
    await vi.waitFor(() => expect(bodyText()).toContain('原应用删除已确认并回读'))
    expect(dataSet().saveJournal.batchId).toBe(batchId)
    expect(http.saves).toHaveLength(count)
    expect(http.records['Base_AppSystemList']?.some(row => row['rowid'] === 'APP-6')).toBe(false)
  })

  it('preserves a newer same-key draft when the operator tries to end a settled partial deletion', async () => {
    const {wrapper, dataSet, view} = await open()
    http.failAfterWrite = true
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    await click('核验原应用删除')
    await vi.waitFor(() => expect(bodyText()).toContain('主记录尚未提交'))
    const batchId = dataSet().saveJournal.batchId, main = view('Base_AppSystemList', 'form')
    main.discardPendingChanges(['APP-6'])
    main.updateEditingValue('APP-6', 'AppDesc', '后来编辑的原应用')
    await click('结束原删除办理')
    expect(bodyText()).toContain('原删除草稿已变化')
    expect(main.getEditingPatch('APP-6')?.['AppDesc']).toBe('后来编辑的原应用')
    expect(dataSet().saveJournal.batchId).toBe(batchId)
    expect(http.saves).toHaveLength(2)
  })

  it('reports the confirmed companion receipts when the application record is explicitly rejected', async () => {
    const {wrapper} = await open()
    http.beforeSave = async () => {http.rejectNextSave = true}
    rowButtonFor(wrapper, 'fixture record 6', '删除').click(); await settle()
    expect(bodyText()).toContain('已确认 2 组关联记录的删除回执')
    expect(bodyText()).toContain('应用删除未确认')
    expect(pageUi.showMessage).not.toHaveBeenCalledWith('原应用删除已确认并回读', 'success')
    expect(http.records['Base_AppSystemList']?.some(row => row['rowid'] === 'APP-6')).toBe(true)
    expect(http.saves.map(item => item.table)).toEqual(['Base_AppAndSource_Relation', 'Base_NavigationInfo'])
  })

  it('opens the reused database relations content for the selected application in a dialog', async () => {
    const {wrapper} = await open()
    rowButtonFor(wrapper, 'needle description', '关联数据库').click(); await settle()
    expect(bodyText()).toContain('关联数据库 - needle description')
    await vi.waitFor(async () => { await settle(); expect(bodyText()).toContain('server 1') })
    expect(http.saves).toHaveLength(0)
  })

  it.each(['zero dispatch', 'failed readback'] as const)('settles the original relation delete with %s', async mode => {
    http.records['Base_AppAndSource_Relation']![0]!['isRef'] = 1
    const {wrapper, observed} = await open()
    rowButtonFor(wrapper, 'needle description', '关联数据库').click()
    await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
    const dataSet = [...observed].find(runtime => runtime.getDataSet(Fixture.DATABASE_RELATIONS_SCENARIO))?.getDataSet(Fixture.DATABASE_RELATIONS_SCENARIO)
    const target = dataSet?.getView('Base_AppAndSource_Relation')
    const row = target?.rows.find(item => item['rowid'] === 'RELATION-1')
    if (!dataSet || !target || !row) throw new Error('missing original relation owner or row')
    target.setCurrentRow(row)
    await settle()
    const remove = [...document.body.querySelectorAll<HTMLButtonElement>('.database-relations-content button')]
      .find(item => item.textContent?.trim() === '删除')
    if (!remove || remove.disabled) throw new Error('delete not enabled')
    const save = dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      if (mode === 'zero dispatch') target.discardPendingChanges()
      const result = await save(options)
      if (mode === 'failed readback') http.failNextTable = 'Base_AppAndSource_Relation'
      return result
    })
    confirmBox.mockResolvedValueOnce('confirm')
    remove.click()
    await vi.waitFor(() => expect(dataSet.saveChanges).toHaveBeenCalledOnce())
    await settle()
    expect(http.saves).toHaveLength(mode === 'zero dispatch' ? 0 : 1)
    if (mode === 'failed readback') expect(bodyText()).toContain('删除已确认，关联列表回读失败')
    else expect(bodyText()).toContain('原记录没有已确认的保存回执')
    expect(bodyText()).not.toContain('删除成功')
  })

  it.each(['manager', 'relations'] as const)('keeps the original relation deletion pending from the %s entry', async entry => {
    http.records['Base_AppAndSource_Relation']![0]!['isRef'] = 1
    const {wrapper, observed} = await open(true, entry)
    if (entry === 'manager') rowButtonFor(wrapper, 'needle description', '关联数据库').click()
    await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
    const scenarioId = Fixture.DATABASE_RELATIONS_SCENARIO
    const dataSet = [...observed].find(runtime => runtime.getDataSet(scenarioId))?.getDataSet(scenarioId)
    const target = dataSet?.getView('Base_AppAndSource_Relation')
    const row = target?.rows.find(item => item['rowid'] === 'RELATION-1')
    if (!dataSet || !target || !row) throw new Error('missing original relation owner or row')
    target.setCurrentRow(row)
    await settle()
    const remove = [...document.body.querySelectorAll<HTMLButtonElement>('.database-relations-content button')]
      .find(item => item.textContent?.trim() === '删除')
    if (!remove || remove.disabled) throw new Error('delete not enabled')
    http.failAfterWrite = true
    remove.click()
    await vi.waitFor(() => expect(target.hasUnconfirmedSave).toBe(true))
    expect(http.saves).toHaveLength(1)
    const batchId = dataSet.saveJournal.batchId
    const verify = vi.spyOn(dataSet, 'verifySaveJournalAndRead')
    if (entry === 'manager') {
      await click('关闭')
      rowButtonFor(wrapper, 'fixture record 3', '关联数据库').click()
      await settle()
      expect(target.queryContext['sysid']).toBe('APP-1')
      expect(bodyText()).toContain('请返回原应用核验关联提交')
      expect(buttons('核验原提交')).toHaveLength(0)
      await click('关闭')
      rowButtonFor(wrapper, 'needle description', '关联数据库').click()
    }
    await vi.waitFor(() => expect(buttons('核验原提交')).toHaveLength(1))
    const readsBefore = http.reads.length
    await click('核验原提交')
    await vi.waitFor(() => expect(bodyText()).toContain('仍缺少原请求终态'))
    expect(target.hasUnconfirmedSave).toBe(true)
    expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({batchId, receiptViews: [target]}))
    const reads = http.reads.slice(readsBefore)
    expect(reads).toHaveLength(1)
    expect(reads[0]).toMatchObject({table: 'Base_AppAndSource_Relation', data: {Table: [{
      Filter: {Field: 'rowid', ValueFun: {Type: 'GetConstValue', Value: ['RELATION-1']}},
    }]}})
    expect(http.saves).toHaveLength(1)
    expect(http.records['Base_AppAndSource_Relation']?.some(item => item['rowid'] === 'RELATION-1')).toBe(false)
    expect(buttons('核验原提交')).toHaveLength(1)
  })

  it.each(['missing key', 'lost receipt', 'confirmed'] as const)('checks the selected database association with %s', async mode => {
    const {observed} = await open(true, 'relations')
    await vi.waitFor(() => expect(bodyText()).toContain('server 1'))
    const dataSet = [...observed].find(runtime => runtime.getDataSet(Fixture.DATABASE_RELATIONS_SCENARIO))
      ?.getDataSet(Fixture.DATABASE_RELATIONS_SCENARIO)
    const target = dataSet?.getView('Base_AppAndSource_Relation')
    if (!target) throw new Error('missing original relation view')
    await click('添加')
    await vi.waitFor(() => expect(bodyText()).toContain('选择数据库'))
    await vi.waitFor(() => expect(buttons('选择').length).toBeGreaterThan(0))
    if (mode === 'missing key') http.beforeSave = async () => {
      http.amendReadResult = (table, result) => {
        if (table !== 'Base_AppAndSource_Relation' || !Array.isArray(result['Items'])) return
        const rows = result['Items'].filter(row => isRecord(row) && row['conid'] !== 'DATABASE-2')
        result['Items'] = rows
        result['Count'] = rows.length
      }
    }
    http.failAfterWrite = mode === 'lost receipt'
    const candidate = [...document.body.querySelectorAll('.el-dialog .el-table__body tr')]
      .find(row => row.textContent?.includes('database 2'))
    const choose = [...candidate?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === '选择')
    if (!choose) throw new Error('missing database 2 choice')
    const readsBefore = http.reads.length
    choose.click()
    await vi.waitFor(() => expect(http.saves).toHaveLength(1))
    const added = http.saves[0]?.added[0]
    expect(added).toMatchObject({sysid: 'APP-1', type: 'database', conid: 'DATABASE-2', isRef: 1})
    if (mode === 'lost receipt') {
      await vi.waitFor(() => expect(buttons('核验原提交')).toHaveLength(1))
      await click('核验原提交')
      await vi.waitFor(() => expect(bodyText()).toContain('仍缺少原请求终态'))
      expect(target.hasUnconfirmedSave).toBe(true)
    } else if (mode === 'missing key') {
      await vi.waitFor(() => expect(bodyText()).toContain('关联已确认，关联列表回读失败'))
      expect(bodyText()).not.toContain('关联成功')
    } else {
      await vi.waitFor(() => expect(bodyText()).toContain('关联成功'))
      expect(target.rows).toContainEqual(expect.objectContaining({rowid: added?.['rowid'], conid: 'DATABASE-2'}))
      const exact = http.reads.slice(readsBefore).find(read => {
        if (read.table !== 'Base_AppAndSource_Relation' || !isRecord(read.data) || !Array.isArray(read.data['Table'])) return false
        const [query] = read.data['Table']
        const filter = isRecord(query) ? query['Filter'] : undefined
        return isRecord(filter) && Array.isArray(filter['Filters']) && filter['Filters']
          .some(term => isRecord(term) && term['Field'] === 'rowid')
      })
      expect(exact).toMatchObject({data: {Table: [{Filter: {Filters: expect.arrayContaining([
        expect.objectContaining({Field: 'sysid', ValueFun: expect.objectContaining({Value: 'APP-1'})}),
        expect.objectContaining({Field: 'type', ValueFun: expect.objectContaining({Value: 'database'})}),
        expect.objectContaining({Field: 'rowid', ValueFun: expect.objectContaining({Value: added?.['rowid']})}),
      ])}}]}})
    }
    expect(http.saves).toHaveLength(1)
  })

  it.each(['zero dispatch', 'confirmed', 'original receipt lost', 'readback failure'] as const)
  ('settles a standalone navigation host delete with %s', async mode => {
    pagedata[menuScenarioId] = menuScenario
    http.records['Base_DataMenu'] = [{rowid: 'MENU-HOST-PROBE', Name: 'navigation host probe', DataType: 'Table'}]
    const {wrapper, observed, router} = await open(true, 'menu')
    await vi.waitFor(() => expect(bodyText()).toContain('navigation host probe'))
    const runtime = [...observed].find(item => !item.destroyed && item.getDataSet(menuScenarioId))
    const dataSet = runtime?.getDataSet(menuScenarioId), target = dataSet?.getView('Base_DataMenu')
    const row = target?.rows.find(item => item['rowid'] === 'MENU-HOST-PROBE')
    if (!dataSet || !target || !row) throw new Error('missing navigation host model or row')
    target.setCurrentRow(row)
    target.setSelectedRows([row])
    await settle()
    expect(target.deleteActionState(row)).toBe('enabled')
    const renderedDelete = wrapper.findAllComponents(RendererButton).find(component => component.props('label') === '删除')
    expect(target.currentRow).toBe(row)
    expect(renderedDelete?.props('disabled'), 'Page-level disabled prop after original current row changes').toBe(false)
    await vi.waitFor(() => expect(button('删除').disabled).toBe(false))
    const readsBefore = http.reads.length
    const isExactKey = (query: unknown) => {
      const wire = JSON.stringify(query) ?? ''
      return wire.includes('"Field":"rowid"') && wire.includes('"Value":"MENU-HOST-PROBE"')
    }
    const subsequentReads = () => http.reads.slice(readsBefore).filter(call => call.table === 'Base_DataMenu')
    const save = dataSet.saveChanges.bind(dataSet)
    const dispatch = vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      if (mode === 'zero dispatch') target.discardPendingChanges()
      if (mode === 'original receipt lost') http.failAfterWrite = true
      const result = await save(options)
      if (mode === 'readback failure') {
        http.beforeDefinitionRead = async table => {
          if (table === 'Base_DataMenu' && !isExactKey(http.reads.at(-1)?.data)) http.failNextTable = table
        }
      }
      return result
    })
    await click('删除')
    await vi.waitFor(() => expect(dispatch).toHaveBeenCalledOnce())
    if (mode === 'zero dispatch') {
      expect(http.saves).toHaveLength(0)
      expect(http.records['Base_DataMenu']).toHaveLength(1)
      expect(bodyText()).not.toContain('删除成功')
      return
    }
    expect(http.saves).toHaveLength(1)
    expect(http.records['Base_DataMenu']).toHaveLength(0)
    if (mode === 'readback failure' || mode === 'confirmed') {
      const expected = mode === 'confirmed' ? '删除成功' : '删除已确认，回读失败'
      await vi.waitFor(() => expect(bodyText()).toContain(expected))
      expect(subsequentReads().map(call => isExactKey(call.data))).toEqual([true, false])
      return
    }
    await vi.waitFor(() => expect(target.hasUnconfirmedSave).toBe(true))
    const batchId = dataSet.saveJournal.batchId
    const verify = vi.spyOn(dataSet, 'verifySaveJournalAndRead')
    expect(button('删除').disabled).toBe(true)
    const originalRoute = router.currentRoute.value.fullPath
    await router.push('/apps/OTHER/unrelated')
    expect(router.currentRoute.value.fullPath).toBe(originalRoute)
    expect(bodyText()).toContain('原删除结果待核验，请处理后再离开')
    await click('核验原提交')
    await vi.waitFor(() => expect(target.hasUnconfirmedSave).toBe(false))
    expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({batchId, receiptViews: [target]}))
    await vi.waitFor(() => expect(bodyText()).toContain('删除成功'))
    expect(subsequentReads().some(call => isExactKey(call.data))).toBe(true)
    expect(http.saves).toHaveLength(1)
    expect(target.rows).toHaveLength(0)
  })

  it.each(['USER-1','USER-2'])('requires a unique owner relation even when another row names %s', async secondPerson => {
    const original = http.records['Base_MainBody_RoleUser']?.[0]
    if (!original) throw new Error('缺少原应用负责人行')
    const rows = [original,{...original,rowid:'OWNER-2',UserIdField:secondPerson}]
    http.records['Base_MainBody_RoleUser'] = rows
    const {wrapper} = await open()
    rowButtonFor(wrapper,'needle description','编辑').click()
    await vi.waitFor(() => expect(bodyText()).toContain('当前应用存在多条负责人关系'))
    expect(buttons('保存')).toEqual([])
    expect(http.saves).toEqual([])
    expect(http.records['Base_MainBody_RoleUser']).toEqual(rows)
  })

  it('does not stage a replacement when the original owner relation key is hidden', async () => {
    http.hiddenFieldsById['Base_MainBody_RoleUser'] = {'OWNER-1':['rowid']}
    const {wrapper} = await open()
    rowButtonFor(wrapper,'needle description','编辑').click()
    await vi.waitFor(() => expect(bodyText()).toContain('未能确认当前应用的原负责人关系'))
    expect(buttons('保存')).toEqual([])
    expect(http.saves).toEqual([])
    expect(http.records['Base_MainBody_RoleUser']).toHaveLength(1)
  })

  it('submits the application root so the target can choose its own homepage', async () => {
    const {wrapper,router} = await open()
    const targetPath = '/apps/APP-1/formal-landing'
    const target = defineComponent({render:() => null})
    router.addRoute({path:'/apps/APP-1',redirect:targetPath})
    router.addRoute({path:targetPath,component:target,meta:{nodeId:'formal-home'}})
    const push = vi.spyOn(router,'push')
    rowButtonFor(wrapper,'needle description','进入应用').click()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(targetPath))
    expect(push).toHaveBeenCalledExactlyOnceWith('/apps/APP-1')
    expect(router.currentRoute.value.meta['nodeId']).toBe('formal-home')
    expect(http.saves).toEqual([])
  })

  it('enters project management through the guarded application route', async () => {
    const {wrapper, router} = await open()
    rowButtonFor(wrapper, 'needle description', '项目管理').click(); await settle()
    expect(router.currentRoute.value.path).toBe('/apps/APP-1/features/application/application-function-management/ui/application-function-page')
    expect(Object.values(router.currentRoute.value.query)).toContain('7AB874097A1E8711A42FD845939A6E05')
    expect(http.saves).toHaveLength(0)
  })
  it.each(['updated', 'missing'] as const)('takes project management route identity from the system page registration (%s)', async mode => {
    const {wrapper, router} = await open()
    const path = '/features/application/application-function-management/ui/application-function-page'
    const registered = VuePageRegistry.getVuePageEntry(path)
    if (!registered) throw Error('缺少项目蓝图用例登记')

    const original = router.currentRoute.value.fullPath
    const updatedId = 'FECE04A1E05A4F9DB0633A1130B2EE06'
    const getPage = VuePageRegistry.getVuePageEntry
    vi.spyOn(VuePageRegistry, 'getVuePageEntry').mockImplementation(requested => {
      if (requested !== path) return getPage(requested)
      return mode === 'updated' ? {...registered, navigationId: updatedId} : undefined
    })
    rowButtonFor(wrapper, 'needle description', '项目管理').click()
    await settle()

    if (mode === 'updated') {
      expect(router.currentRoute.value.path).toBe(`/apps/APP-1${path}`)
      expect(Object.values(router.currentRoute.value.query)).toContain(updatedId)
    } else {
      expect(router.currentRoute.value.fullPath).toBe(original)
      expect(pageUi.showMessage).toHaveBeenCalledWith(expect.stringContaining('项目蓝图缺少正式系统页登记'), 'error')
    }
    expect(http.saves).toHaveLength(0)
  })

  it('does not preselect another application when project navigation is cancelled', async () => {
    const {wrapper, router} = await open()
    const original = router.currentRoute.value.fullPath
    router.beforeEach(() => false)
    rowButtonFor(wrapper, 'needle description', '项目管理').click(); await settle()
    expect(router.currentRoute.value.fullPath).toBe(original)
    expect(pageUi.showMessage).toHaveBeenCalledWith(expect.stringContaining('导航未完成'), 'error')
    expect(http.saves).toHaveLength(0)
  })

  it('marks, sets and clears the enterprise default application through its config member', async () => {
    const {wrapper} = await open()
    const labels = () => wrapper.findAll('button').map(item => item.text().trim())
    expect(labels()).not.toContain('默认')
    rowButtonFor(wrapper, 'needle description', '设为默认').click(); await settle()
    expect(defaultApp.save).toHaveBeenLastCalledWith('APP-1', '')
    await vi.waitFor(() => expect(labels()).toContain('取消默认'))
    expect(labels()).toContain('默认')
    rowButtonFor(wrapper, 'needle description', '取消默认').click(); await settle()
    expect(defaultApp.save).toHaveBeenLastCalledWith(null, 'APP-1')
    expect(http.saves).toHaveLength(0)
    wrapper.unmount()
    expect(defaultApp.destroyed).toBe(1)
  })

  it('clears an enterprise default by its original configured key when its application row is absent', async () => {
    defaultApp.id = 'APP-RETIRED'
    const {wrapper} = await open()
    expect(bodyText()).toContain('APP-RETIRED')
    expect(wrapper.findAll('button').map(button => button.text().trim())).not.toContain('取消默认')
    const clear = wrapper.findAll('button').find(button => button.text().trim() === '清除默认项目')
    if (!clear) throw Error('缺少企业默认项目清除入口')
    await clear.trigger('click')
    await settle()
    expect(defaultApp.save).toHaveBeenCalledExactlyOnceWith(null, 'APP-RETIRED')
    expect(bodyText()).not.toContain('APP-RETIRED')
    expect(http.saves).toHaveLength(0)
  })

  it('shows the saved default without a clear action when the enterprise config is read-only', async () => {
    defaultApp.id = 'APP-RETIRED'
    defaultApp.writable = false
    const {wrapper} = await open()
    expect(bodyText()).toContain('APP-RETIRED')
    expect(wrapper.findAll('button').map(button => button.text().trim())).not.toContain('清除默认项目')
    expect(defaultApp.save).not.toHaveBeenCalled()
  })

  it.each([
    ['/apps/APP-1', `${window.location.origin}/apps/APP-1`],
    ['https://external.example/path?app=1#home', 'https://external.example/path?app=1#home'],
  ])('opens a valid WebUrl %s and treats the browser result as unknown', async (value, expected) => {
    const {wrapper, view} = await open()
    http.records['Base_AppSystemList']![0]!['WebUrl'] = value
    await view('Base_AppSystemList').refresh(); await settle()
    const openWindow = vi.spyOn(window, 'open').mockReturnValue(null)
    rowButtonFor(wrapper, 'needle description', '应用链接').click(); await settle()
    expect(openWindow).toHaveBeenCalledWith(expected, '_blank', 'noopener,noreferrer')
    expect(pageUi.showMessage).toHaveBeenCalledWith('已请求打开应用链接；浏览器打开状态无法确认。', 'info')
  })

  it.each(['javascript:alert(1)', `${new URL(window.location.origin).protocol}//user:password@${window.location.host}/path`, ''])(
    'refuses an unsafe or invalid WebUrl: %s', async value => {
      const {wrapper, view} = await open()
      http.records['Base_AppSystemList']![0]!['WebUrl'] = value
      await view('Base_AppSystemList').refresh(); await settle()
      const openWindow = vi.spyOn(window, 'open').mockReturnValue(null)
      rowButtonFor(wrapper, 'needle description', '应用链接').click(); await settle()
      expect(openWindow).not.toHaveBeenCalled()
      expect(pageUi.showMessage).toHaveBeenCalledWith(expect.stringContaining('应用链接不可用'), 'error')
    })

  it('submits documents with the readable application identity and never claims file generation', async () => {
    const {wrapper} = await open()
    rowButtonFor(wrapper, 'needle description', '需求说明书').click(); await settle()
    expect(pageMocks.submitDocument).toHaveBeenCalledWith('APP-1', 'requirements-specification')
    expect(pageUi.showMessage).toHaveBeenCalledWith('需求说明书请求已收到提交回执；文件生成状态未知。', 'info')
    rowButtonFor(wrapper, 'needle description', '功能设计说明书').click(); await settle()
    expect(pageMocks.submitDocument).toHaveBeenLastCalledWith('APP-1', 'system-detailed-design')
    expect(http.saves).toHaveLength(0)
  })

  it('hides identity-based actions when the row identity is unreadable', async () => {
    http.hiddenFields['Base_AppSystemList'] = ['rowid']
    const {wrapper} = await open()
    expect(wrapper.findComponent(RendererTable).exists()).toBe(true)
    for (const label of ['编辑', '进入应用', '项目管理', '关联数据库']) expect(buttons(label)).toHaveLength(0)
    expect(wrapper.findAll('.field-table-action')).toHaveLength(0)
  })

  it('reports an entry query failure and retries the same formal route', async () => {
    http.failNextTable = '应用系统状态'
    const {wrapper} = await open()
    expect(wrapper.get('[role="alert"]').text()).toContain('应用目录查询失败')
    expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    await click('重试')
    await vi.waitFor(() => expect(wrapper.findComponent(RendererTable).exists()).toBe(true))
    expect(http.saves).toHaveLength(0)
  })

  it('ignores a late result after the application identity changes', async () => {
    const release = http.holdNextRead('Base_AppSystemList')
    const {wrapper, router, observed} = await open(false)
    await vi.waitFor(() => expect(http.reads.map(read => read.table)).toContain('Base_AppSystemList'))
    const prior = [...observed][0]
    await router.push(`/apps/OTHER${APPLICATION_MANAGER_PATH}`); await settle()
    release(); await settle()
    expect(prior?.destroyed).toBe(true)
    expect(wrapper.findComponent(RendererTable).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('fixture record 1')
  })
})

vi.mock('@/platform-adapters/application-access/lowcode-application-entry', () => ({
  activateLowcodeApplication: async (project: string, signal: AbortSignal, beforeCommit: () => void) => {
    if (project === 'APP-1') await entryState.pendingActivation?.()
    signal.throwIfAborted()
    beforeCommit()
    entryState.selected = project
    return {assertCurrent() {if (entryState.selected !== project) throw new Error('原项目已失效')}}
  },
  enterLowcodeApplicationCatalog: () => {
    entryState.selected = null
    return {assertCurrent() {if (entryState.selected !== null) throw new Error('原目录已失效')}}
  },
}))

function clearEntry() {
  entryState.selected = 'APP'
  entryState.pendingActivation = null
  entryState.dynamic = null
}

afterEach(clearEntry)

async function setupEntry(hasSamePath: boolean, hasTargetHome = true) {
  clearEntry()
  const {router, wrapper} = await open()
  const sourceRoute = router.currentRoute.value.path
  const component = defineComponent({render: () => null})
  const sourceHome = '/source-home', targetHome = '/target-home'
  const item = (id: string, path: string) => ({id, title: id, path, itemKind: 'system-page' as const})
  const loads: string[] = [], submissions: string[] = [], reportRecovery = vi.fn()
  const recordsFor = (project: string): RuntimeNavigation => {
    if (project === 'APP') return {id: 'source-root', title: 'Source', projectId: project, childPlacement: 'header',
      homePath: sourceHome, items: [item('source-home', sourceHome)]}
    if (project === 'APP-1') return {id: 'target-root', title: 'Target', projectId: project, childPlacement: 'header',
      homePath: targetHome, items: [...(hasTargetHome ? [item('target-home', targetHome)] : []),
        ...(hasSamePath ? [item('unrelated-node', sourceHome)] : [])]}
    return {id: 'catalog-root', title: 'Catalog', childPlacement: 'header', projectId: 'homepage',
      homePath: '/app-list', items: [item('directory', '/app-list')]}
  }
  const dynamic = createDynamicRouter({router, pageComponent: component, applicationPathPrefix: '/apps/:projectId',
    loadNavigation: async () => {
      const project = entryState.selected ?? 'homepage'
      loads.push(project)
      return recordsFor(project)
    }, componentMap: {[sourceHome]: component, [targetHome]: component, '/app-list': component}})
  await dynamic.registerRoutes()
  entryState.dynamic = dynamic
  expect(getNavHomePath()).toBe(sourceHome)
  const guard = new ApplicationNavigationGuard({router, publicPaths: new Set(['/login', '/']), publicHomePath: '/',
    isPlatformWorkspacePath: () => false, reportRecovery})
  guard.installRouteSubmission()
  router.beforeEach((to, from) => {
    submissions.push(to.path)
    return guard.resolve(to, from)
  })
  router.beforeResolve(to => guard.commit(to))
  return {router, wrapper, sourceHome, sourceRoute, targetHome, submissions, loads, reportRecovery, dynamic}
}

describe('从应用管理进入目标应用自己的运行首页', () => {
  it.each([false, true])('当前页按钮用正式目标根选择目标首页，有同路径等于 %s', async samePath => {
    const f = await setupEntry(samePath)
    rowButtonFor(f.wrapper, 'needle description', '进入应用').click()
    await settle()
    expect(f.submissions[0]).toBe('/apps/APP-1')
    expect(f.loads).toContain('APP-1')
    expect(f.router.currentRoute.value.path).toBe(`/apps/APP-1${f.targetHome}`)
    expect(f.router.currentRoute.value.meta['nodeId']).toBe('target-home')
    expect(f.reportRecovery).not.toHaveBeenCalled()
    expect(pageUi.showMessage).toHaveBeenCalledWith('已进入应用','success')
    expect(http.saves).toEqual([])
  })

  it('使用既有应用根入口，由守卫打开目标项目及其正式首页', async () => {
    const f = await setupEntry(false)
    await f.router.push(buildApplicationRootPath({projectId: 'APP-1'}))
    await settle()
    expect(f.submissions[0]).toBe('/apps/APP-1')
    expect(f.router.currentRoute.value.path).toBe(`/apps/APP-1${f.targetHome}`)
    expect(f.router.currentRoute.value.meta['nodeId']).toBe('target-home')
    expect(f.reportRecovery).not.toHaveBeenCalled()
    expect(entryState.selected).toBe('APP-1')
    expect(http.saves).toEqual([])
  })

  it('目标项目的首页未获准时恢复目录，不报告进入成功', async () => {
    const f = await setupEntry(false,false)
    rowButtonFor(f.wrapper,'needle description','进入应用').click()
    await vi.waitFor(() => expect(f.router.currentRoute.value.path).toBe('/apps/homepage/app-list'))
    expect(entryState.selected).toBeNull()
    expect(f.reportRecovery).toHaveBeenCalled()
    expect(pageUi.showMessage).not.toHaveBeenCalledWith('已进入应用','success')
    expect(http.saves).toEqual([])
  })

  it('后续导航取消原切换时保留当前应用，不报告进入成功', async () => {
    const f = await setupEntry(false)
    let release: () => void = () => undefined
    let waiting = false
    const gate = new Promise<void>(resolve => {release = resolve})
    entryState.pendingActivation = async () => {waiting = true; await gate}
    try {
      rowButtonFor(f.wrapper,'needle description','进入应用').click()
      await vi.waitFor(() => expect(waiting).toBe(true))
      await f.router.push(`/apps/APP${f.sourceHome}`)
      release()
      await settle()
      expect(f.router.currentRoute.value.path).toBe(`/apps/APP${f.sourceHome}`)
      expect(entryState.selected).toBe('APP')
      expect(pageUi.showMessage).not.toHaveBeenCalledWith('已进入应用','success')
      expect(http.saves).toEqual([])
    } finally {release()}
  })
})
