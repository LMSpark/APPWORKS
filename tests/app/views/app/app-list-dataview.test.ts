import {afterEach, describe, expect, it, vi} from 'vitest'
import {defineComponent, h, KeepAlive, ref} from 'vue'
import {flushPromises, mount} from '@vue/test-utils'
import {createMemoryHistory, createRouter, type Router} from 'vue-router'
import ElementPlus from 'element-plus'
import {PAGE_SERVICE, useSparkComponent, type PageServiceCapability} from '@spark-appworks/spark-component'
import AppList from '@/views/app/AppList.vue'

const state = vi.hoisted(() => ({
  rows: [{rowid: 'APP-1', AppName: 'alpha', AppDesc: 'Alpha', IsSys: 0}] as Array<{rowid: string; AppName: string; AppDesc: string; IsSys?: unknown; AppType?: string | number}>,
  dataViewLoad: vi.fn(async () => ({success: true, refreshStatus: 'read' as const})),
  applicationCatalogLoad: vi.fn(async () => ({scenarioId: '7AB874097A1E8711A42FD845939A6E05'})),
  hideStatus: false, hideFlag: false,
  disposed: 0,
  allPages: true,
  distinct: true as boolean | undefined,
  catalogTotal: undefined as number | undefined,
  projectId: 'APP',
  loadedScenarioIds: [] as string[],
  sessionRevision: 0,
  catalogCurrent: true,
  rowCurrent: true,
  openApplication: vi.fn<(router: Pick<Router,'push'>, projectId: string, assertCurrent: () => void) => Promise<unknown>>(),
  captureReadRow: vi.fn((_row: unknown, _fields: readonly string[]) => () => {
    if (!state.rowCurrent) throw Error('已选择的应用原行失效')
  }),
}))

vi.mock('@/services/project/navigation/project-navigation-guard', () => ({pushApplicationHome: state.openApplication}))

vi.mock('@spark-appworks/spark-project-model', async importOriginal => ({
  ...await importOriginal<typeof import('@spark-appworks/spark-project-model')>(),
  PageRuntime: class {
    destroyed = false
    constructor(readonly options: {scenarioIds: string[]; loadScenario: (id: string) => Promise<unknown>}) {}
    async load() { for (const id of this.options.scenarioIds) { state.loadedScenarioIds.push(id); await this.options.loadScenario(id) } }
    getDataSet() {
      return {
        getView: () => ({primaryKey: 'rowid', queryConfig: {allPages: state.allPages, distinct: state.distinct}, dataTable: {modelBinding: {modelName: 'Base_AppSystemList'}},
          countReported: true, get total() { return state.catalogTotal ?? state.rows.length },
          isCompleteResult: (expected?: number) => (state.catalogTotal ?? state.rows.length) === state.rows.length && (expected === undefined || state.rows.length === expected),
          get rows() { return state.rows }, fieldAccess: () => ({read: 'visible'}), requestRefresh: state.dataViewLoad,
          getPkKey: (row: {rowid: string}) => row.rowid,
          captureReadResult: () => () => {if (!state.catalogCurrent) throw Error('应用目录原读取失效')},
          captureReadRow: state.captureReadRow,
          events: {on: () => {}, off: () => {}}}),
        onAnyViewChange: () => () => undefined,
      }
    }
    dispose() { this.destroyed = true; state.disposed++ }
  },
}))
vi.mock('@/platform-adapters/application-access/lowcode-application-catalog', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/application-access/lowcode-application-catalog')>(),
  loadLowcodeApplicationCatalog: state.applicationCatalogLoad,
}))
vi.mock('@/platform-adapters/data-space/catalog-dataview', () => ({
  getFormalModelView: (dataSet: {getView: () => unknown}) => dataSet.getView(),
  captureAuthenticatedScope: (assertCurrent: () => void) => assertCurrent,
}))
vi.mock('@/platform-adapters/lowcode-http', () => ({
  lowcodeApi: {application: {get: () => ({application: {id: state.projectId}})}, platform: {
    captureAuthenticationScope: () => {
      const revision = state.sessionRevision
      return () => revision === state.sessionRevision
    },
  }},
  readLowcodePrincipal: () => ({enterpriseName: 'acme'}),
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => { throw new Error('Unexpected file owner') },
}))
vi.mock('@/platform-adapters/application-access/application-scope', () => ({
  parseApplicationPathScope: () => ({projectId: state.projectId}),
  buildApplicationPath: () => '/target', APPLICATION_CATALOG_PROJECT_ID: 'homepage',
}))

const EmptyPage = defineComponent({setup: () => () => h('div')})
const RendererListStub = defineComponent({
  name: 'RendererList',
  props: {
    dataViewKey: {type: String, default: ''},
    gridGap: {type: [Number, String], default: undefined},
    itemGridGap: {type: [Number, String], default: undefined},
    columns: {type: Number, default: undefined},
    children: {type: Array, default: () => []},
  },
  setup(props) {
    return () => {
      const row = state.rows[0]
      const dataSource = {fieldAccess: (_row: unknown, field: string) => ({read: (field === 'AppType' && state.hideStatus) || (field === 'IsSys' && state.hideFlag) ? 'hidden' : 'visible'})}
      const children = props.children as Array<{id: string; type: string; props?: Record<string, unknown>; children?: Array<{id: string; props?: Record<string, unknown>}>}>
      const toolbar = children.find(child => child.type === 'r-toolbar')
      const switchAction = toolbar?.children?.find(child => child.id === 'app-switch')
      const refresh = toolbar?.children?.find(child => child.id === 'app-stopped')?.props?.['onClick']
      const onSwitch = switchAction?.props?.['onClick']
      const visible = children.flatMap(child => child.type === 'r-toolbar' ? child.children ?? [] : [child]).filter(child => {
        const condition = child.props?.['onBeforeRender']
        return typeof condition !== 'function' || condition({row, dataSource})
      }).map(child => child.id).join(',')
      return h('div', {
        'data-testid': 'scenario-list',
        'data-view-key': props.dataViewKey,
        'data-grid-gap': String(props.gridGap ?? ''),
        'data-item-grid-gap': String(props.itemGridGap ?? ''),
        'data-columns': String(props.columns ?? ''),
        'data-visible-children': visible,
        'data-toolbar-id': toolbar?.id ?? '',
        'data-toolbar-wrap': String(toolbar?.props?.['wrap'] ?? ''),
        'data-toolbar-span': String(toolbar?.props?.['gridColSpan'] ?? ''),
        'data-toolbar-has-explicit-binding': String(['dataSource', 'dataViewKey', 'dataMember', 'dataField']
          .some(key => Object.hasOwn(toolbar?.props ?? {}, key))),
        'data-toolbar-children': toolbar?.children?.map(child => child.id).join(',') ?? '',
        'data-switch-has-handler': String(typeof switchAction?.props?.['onClick'] === 'function'),
        'data-switch-view-key': String(switchAction?.props?.['dataViewKey'] ?? ''),
        'data-description-field': String(children.find(child => child.id === 'app-description')?.props?.['dataField'] ?? ''),
      }, [state.rows.map(item => item.AppDesc).join(' '),
        typeof refresh === 'function' && visible.includes('app-stopped')
          ? h('button', {'data-testid': 'refresh-stopped', onClick: () => refresh(row)}) : null, typeof onSwitch === 'function' && row
        ? h('button', {'data-testid':'enter-application', onClick:() => onSwitch(row)}, '进入应用') : null])
    }
  },
})
const RendererPageHeaderStub = defineComponent({
  props: {dataViewKey: {type: String, default: ''}, title: {type: String, default: ''}},
  setup(props) { return () => h('header', {'data-testid': 'standard-page-header', 'data-view-key': props.dataViewKey}, props.title) },
})
const mounted: Array<{unmount: () => void}> = []
afterEach(() => {
  mounted.splice(0).forEach(item => item.unmount())
  Object.assign(state, {hideStatus:false, hideFlag:false, allPages:true, distinct:true, catalogTotal:undefined, projectId:'APP', loadedScenarioIds:[],
    rows:[{rowid:'APP-1', AppName:'alpha', AppDesc:'Alpha', IsSys:0}], catalogCurrent:true, rowCurrent:true})
  state.openApplication.mockReset()
  vi.clearAllMocks()
})

async function mountAt(path: string) {
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path: '/app-list', component: AppList},
    {path: '/target', component: EmptyPage},
  ]})
  await router.push(path)
  const pageService: PageServiceCapability = {
    copyText: async () => {}, showMessage: vi.fn(), showConfirm: async () => true, showPrompt: async () => null,
    showAlert: async () => {}, showDialog: async () => 'cancel', selectEntities: async () => [], browseFiles: async () => [],
    downloadFile: async () => {},
    openUrl: async () => {},
    assignUrl: async () => {},
    replaceUrl: async () => {},
    toggleFullscreen: async () => {},
    readDesktopNotificationPermission: () => 'unsupported' as const,
    requestDesktopNotificationPermission: async () => 'unsupported' as const,
    showDesktopNotification: async () => {},
    uploadFiles: async () => { throw new Error('app list fixture must not upload') }, showLoading: () => {}, navigate: () => {},
  }
  const visible = ref(true)
  const Host = defineComponent({setup() {
    useSparkComponent({type: 'app-list-test-host'}).sparkProvide(PAGE_SERVICE, pageService)
    return () => h(KeepAlive, null, () => visible.value ? h(AppList) : h(EmptyPage))
  }})
  const wrapper = mount(Host, {global: {plugins: [router, ElementPlus], stubs: {RendererList: RendererListStub, RendererPageHeader: RendererPageHeaderStub}}})
  mounted.push(wrapper)
  await flushPromises()
  return {wrapper, router, pageService, visible}
}

describe('AppList DataView routing', () => {
  it.each(['6', 6])('offers a fresh directory for stopped status %s before switching', async status => {
    state.rows[0]!.AppType = status
    const {wrapper} = await mountAt('/app-list')
    const actions = () => wrapper.get('[data-testid="scenario-list"]').attributes('data-visible-children')
    expect(actions()).toContain('app-stopped')
    expect(actions()).not.toContain('app-switch')
    state.rows[0]!.AppType = '4'
    await wrapper.get('[data-testid="refresh-stopped"]').trigger('click')
    await flushPromises()
    expect(state.openApplication).not.toHaveBeenCalled()
    expect(state.dataViewLoad).toHaveBeenCalledTimes(2)
    expect(actions()).toContain('app-switch')
    expect(actions()).not.toContain('app-stopped')
    await wrapper.get('[data-testid="enter-application"]').trigger('click')
    expect(state.openApplication).toHaveBeenCalledOnce()
  })

  it('does not disclose a hidden application status on the directory card', async () => {
    state.rows[0]!.AppType = '6'
    state.hideStatus = true
    const {wrapper} = await mountAt('/app-list')
    const actions = wrapper.get('[data-testid="scenario-list"]').attributes('data-visible-children')
    expect(actions).not.toContain('app-stopped')
    expect(actions).toContain('app-switch')
  })

  it('discards the assembled directory if another enterprise takes over before the first query', async () => {
    state.applicationCatalogLoad.mockImplementationOnce(async () => {
      queueMicrotask(() => { state.sessionRevision++ })
      return {scenarioId: '7AB874097A1E8711A42FD845939A6E05'}
    })
    const {wrapper} = await mountAt('/app-list')
    expect(state.dataViewLoad).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="enter-application"]').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('登录')
    state.rows = [{rowid:'APP-1', AppName:'alpha', AppDesc:'企业 B 的同一应用'}]
    await wrapper.findAll('button').find(button => button.text() === '重试读取应用目录')?.trigger('click')
    await flushPromises()
    expect(state.applicationCatalogLoad).toHaveBeenCalledTimes(2)
    expect(state.dataViewLoad).toHaveBeenCalledOnce()
    expect(wrapper.get('[data-testid="scenario-list"]').text()).toContain('企业 B 的同一应用')
  })

  it('expires a cached selection and rereads the current application on return', async () => {
    const {wrapper, visible, pageService} = await mountAt('/app-list')
    const actions = () => wrapper.get('[data-testid="scenario-list"]').attributes('data-visible-children')
    expect(actions()).toContain('app-switch')
    let finish = () => {}
    const pending = new Promise<void>(resolve => {finish = resolve})
    state.openApplication.mockImplementationOnce(async () => {
      await pending
      throw Error('旧目录选择失败')
    })
    await wrapper.get('[data-testid="enter-application"]').trigger('click')
    const check = state.openApplication.mock.calls[0]?.[2]
    if (!check) throw Error('未捕获应用目录原选择')
    visible.value = false
    await flushPromises()
    expect.soft(() => check()).toThrow()
    state.projectId = 'APP-1'
    visible.value = true
    await flushPromises()
    finish()
    await flushPromises()
    expect.soft(state.dataViewLoad).toHaveBeenCalledTimes(2)
    expect.soft(actions()).toContain('app-current-tag')
    expect.soft(actions()).not.toContain('app-switch')
    expect.soft(() => check()).toThrow()
    expect(pageService.showMessage).not.toHaveBeenCalled()
  })

  it.each(['session', 'selection'])('ignores a late switch failure after a newer %s', async mode => {
    const {wrapper, pageService} = await mountAt('/app-list')
    let finish = () => {}
    const pending = new Promise<void>(resolve => {finish = resolve})
    state.openApplication.mockImplementationOnce(async () => {
      await pending
      throw new Error('前次选择失败')
    })
    const button = wrapper.get('[data-testid="enter-application"]')
    await button.trigger('click')
    expect(state.openApplication).toHaveBeenCalledOnce()
    if (mode === 'session') state.sessionRevision++
    else {
      state.openApplication.mockRejectedValueOnce(new Error('当前选择失败'))
      await button.trigger('click')
      await flushPromises()
      expect(pageService.showMessage).toHaveBeenCalledWith('当前选择失败', 'error')
    }
    const firstCheck = state.openApplication.mock.calls[0]?.[2]
    expect(firstCheck).toBeDefined()
    expect(() => firstCheck?.()).toThrow('原应用选择已失效')
    finish()
    await flushPromises()
    expect(pageService.showMessage).toHaveBeenCalledTimes(mode === 'session' ? 0 : 1)
  })

  it.each(['current', 'expired catalog', 'expired row'] as const)(
    'uses the formal catalog and row proof at application activation for a %s selection', async selection => {
      state.openApplication.mockImplementationOnce(async (router, _projectId, assertCurrent) => {
        assertCurrent()
        await Promise.resolve()
        state.catalogCurrent = selection !== 'expired catalog'
        state.rowCurrent = selection !== 'expired row'
        assertCurrent()
        return router.push('/target')
      })
      const {wrapper, router, pageService} = await mountAt('/app-list')
      await wrapper.get('[data-testid="enter-application"]').trigger('click')
      await flushPromises()
      expect(state.openApplication).toHaveBeenCalledExactlyOnceWith(router, 'APP-1', expect.any(Function))
      expect(state.captureReadRow).toHaveBeenCalledExactlyOnceWith(state.rows[0], ['rowid'])
      expect(router.currentRoute.value.path).toBe(selection === 'current' ? '/target' : '/app-list')
      if (selection !== 'current') expect(pageService.showMessage).toHaveBeenCalledWith(expect.stringContaining('失效'), 'error')
    },
  )

  it('loads the default catalog through its formal DataView without requiring an app selection', async () => {
    state.projectId = ''
    state.rows = [{rowid: 'APP-1', AppName: 'alpha', AppDesc: 'Alpha'}]
    const {wrapper} = await mountAt('/app-list')
    expect(state.applicationCatalogLoad).toHaveBeenCalledOnce()
    expect(state.loadedScenarioIds).toEqual(['7AB874097A1E8711A42FD845939A6E05'])
    expect(state.dataViewLoad).toHaveBeenCalledOnce()
    expect(wrapper.get('[data-testid="scenario-list"]').attributes('data-view-key')).toBe('7AB874097A1E8711A42FD845939A6E05@Base_AppSystemList@catalogApps')
    expect(wrapper.text()).toContain('Alpha')
    const visible = wrapper.get('[data-testid="scenario-list"]').attributes('data-visible-children')
    expect(visible).not.toContain('app-home-tag')
    expect(visible).not.toContain('app-standard-tag')
    expect(visible).not.toContain('app-delete')
    const list = wrapper.get('[data-testid="scenario-list"]')
    expect(wrapper.get('[data-testid="standard-page-header"]').attributes('data-view-key'))
      .toBe('7AB874097A1E8711A42FD845939A6E05@Base_AppSystemList@catalogApps')
    expect(list.attributes('data-grid-gap')).toBe('20')
    expect(list.attributes('data-item-grid-gap')).toBe('0')
    expect(list.attributes('data-columns')).toBe('4')
    expect(list.attributes('data-toolbar-id')).toBe('app-actions')
    expect(list.attributes('data-toolbar-wrap')).toBe('true')
    expect(list.attributes('data-toolbar-span')).toBe('24')
    expect(list.attributes('data-toolbar-has-explicit-binding')).toBe('false')
    expect(list.attributes('data-toolbar-children')).toBe('app-home-tag,app-standard-tag,app-stopped,app-switch,app-current-tag')
    expect(wrapper.text()).not.toContain('创建应用')
    expect(list.attributes('data-visible-children')).not.toContain('app-settings')
    expect(list.attributes('data-visible-children')).not.toContain('app-delete')
    expect(list.attributes('data-switch-has-handler')).toBe('true')
    expect(list.attributes('data-switch-view-key')).toBe('7AB874097A1E8711A42FD845939A6E05@Base_AppSystemList@catalogApps')
    expect(list.attributes('data-description-field')).toBe('Memo')
  })

  it('fails closed when the formal view does not request the full directory', async () => {
    state.allPages = false
    const {wrapper} = await mountAt('/app-list')
    expect(state.dataViewLoad).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('allPages')
  })

  it('shows the query failure instead of an empty directory', async () => {
    state.dataViewLoad.mockImplementationOnce(async () => { throw new Error('catalog query failed') })
    const {wrapper} = await mountAt('/app-list')
    expect(wrapper.find('[data-testid="scenario-list"]').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('catalog query failed')
  })

  it('reassembles the authenticated catalog when the operator explicitly retries a failed read', async () => {
    state.dataViewLoad.mockImplementationOnce(async () => {throw new Error('catalog query failed')})
    const {wrapper} = await mountAt('/app-list')
    const retry = wrapper.findAll('button').find(button => button.text() === '重试读取应用目录')
    expect(retry?.exists()).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toContain('catalog query failed')
    await retry?.trigger('click')
    await flushPromises()
    expect(state.applicationCatalogLoad).toHaveBeenCalledTimes(2)
    expect(state.dataViewLoad).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="scenario-list"]').text()).toContain('Alpha')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('shows the complete empty directory separately from a query failure', async () => {
    state.rows = []
    const {wrapper} = await mountAt('/app-list')
    expect(wrapper.get('[role="status"]').text()).toContain('当前没有可见应用')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="scenario-list"]').exists()).toBe(false)
  })

  it.each(['duplicate', 'incomplete'] as const)('rejects %s catalog results before enabling project cards', async kind => {
    if (kind === 'duplicate') state.rows.push({rowid: 'APP-1', AppName: 'duplicate', AppDesc: 'Duplicate project'})
    else state.catalogTotal = 2
    const {wrapper} = await mountAt('/app-list')
    expect(wrapper.find('[data-testid="scenario-list"]').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toMatch(/重复|不完整/)
  })
})

it.each(['before','pending','pending-error'])('retires visible cards when the login changes %s selection',async mode=>{
  const {wrapper,pageService}=await mountAt('/app-list')
  expect(wrapper.text()).toContain('Alpha')
  const previous=state.disposed
  if(mode==='before') state.sessionRevision++
  else state.openApplication.mockImplementationOnce(async()=>{
    state.sessionRevision++
    if(mode==='pending-error') throw Error('企业 A 的迟到错误')
  })
  await wrapper.get('[data-testid="enter-application"]').trigger('click')
  await flushPromises()
  expect(state.openApplication).toHaveBeenCalledTimes(mode==='before'?0:1)
  expect(wrapper.find('[data-testid="scenario-list"]').exists()).toBe(false)
  expect(wrapper.get('[role="alert"]').text()).toContain('登录')
  expect(state.disposed).toBe(previous+1)
  expect(pageService.showMessage).not.toHaveBeenCalledWith('企业 A 的迟到错误','error')
  state.rows=[{rowid:'APP-1',AppName:'beta',AppDesc:'企业 B 的同键应用'}]
  await wrapper.findAll('button').find(button=>button.text()==='重试读取应用目录')?.trigger('click')
  await flushPromises()
  expect(wrapper.get('[data-testid="scenario-list"]').text()).toContain('企业 B 的同键应用')
  expect(state.dataViewLoad).toHaveBeenCalledTimes(2)
})

it('keeps a replacement catalog when a previous selection settles after the retry',async()=>{
  const {wrapper,pageService}=await mountAt('/app-list')
  let finish!:()=>void
  const pending=new Promise<void>(resolve=>{finish=resolve})
  state.openApplication.mockImplementationOnce(async()=>{await pending;throw Error('旧选择')})
  const enter=wrapper.get('[data-testid="enter-application"]')
  await enter.trigger('click')
  state.sessionRevision++
  await enter.trigger('click')
  await flushPromises()
  state.rows=[{rowid:'APP-1',AppName:'beta',AppDesc:'新企业目录'}]
  await wrapper.findAll('button').find(button=>button.text()==='重试读取应用目录')?.trigger('click')
  await flushPromises()
  finish()
  await flushPromises()
  expect(wrapper.get('[data-testid="scenario-list"]').text()).toContain('新企业目录')
  expect(state.openApplication).toHaveBeenCalledOnce()
  expect(pageService.showMessage).not.toHaveBeenCalledWith('旧选择','error')
})

it.each(['success', 'failure'])('keeps the reactivated directory usable after a late %s from the previous enterprise', async outcome => {
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  state.dataViewLoad.mockImplementationOnce(async () => {
    await pending
    if (outcome === 'failure') throw Error('企业 A 的旧目录查询失败')
    return {success: true, refreshStatus: 'read'}
  })
  const {wrapper, visible, pageService} = await mountAt('/app-list')
  expect(state.dataViewLoad).toHaveBeenCalledOnce()
  expect(wrapper.find('[data-testid="enter-application"]').exists()).toBe(false)
  visible.value = false
  await flushPromises()
  state.sessionRevision++
  const current = {rowid: 'APP-1', AppName: 'beta', AppDesc: '企业 B 的同键应用'}
  state.rows = [current]
  visible.value = true
  await flushPromises()
  const list = () => wrapper.get('[data-testid="scenario-list"]')
  expect(list().text()).toContain(current.AppDesc)
  const released = state.disposed
  finish()
  await flushPromises()
  expect(state.disposed).toBe(released)
  expect(state.dataViewLoad).toHaveBeenCalledTimes(2)
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  expect(list().text()).toContain(current.AppDesc)
  expect(state.openApplication).not.toHaveBeenCalled()
  await wrapper.get('[data-testid="enter-application"]').trigger('click')
  await flushPromises()
  expect(state.captureReadRow.mock.calls[0]?.[0]).toBe(current)
  expect(state.openApplication).toHaveBeenCalledOnce()
  expect(state.openApplication.mock.calls[0]?.[1]).toBe(current.rowid)
  const check = state.openApplication.mock.calls[0]?.[2]
  if (!check) throw Error('缺少当前目录选择核验')
  expect(check).not.toThrow()
  expect(pageService.showMessage).not.toHaveBeenCalled()
})

it.each([0, '0', 1, '1', null, '', '01', ' 1 ', true, 2])('uses only the formal catalog flag for application tags (%j)', async flag => {
  state.projectId = ''
  state.rows[0]!.IsSys = flag
  const {wrapper} = await mountAt('/app-list')
  const visible = wrapper.get('[data-testid="scenario-list"]').attributes('data-visible-children')
  if (!visible) throw Error('未取得应用卡片的可见项')
  expect(visible.includes('app-home-tag')).toBe(flag === 1 || flag === '1')
  expect(visible.includes('app-standard-tag')).toBe(flag === 0 || flag === '0')
  expect(visible).toContain('app-switch')
  expect(state.openApplication).not.toHaveBeenCalled()
})

it('omits both application tags when the catalog flag is hidden', async () => {
  state.hideFlag = true
  state.rows[0]!.IsSys = 1
  const {wrapper} = await mountAt('/app-list')
  const visible = wrapper.get('[data-testid="scenario-list"]').attributes('data-visible-children')
  expect(visible).not.toContain('app-home-tag')
  expect(visible).not.toContain('app-standard-tag')
  expect(visible).toContain('app-switch')
})
