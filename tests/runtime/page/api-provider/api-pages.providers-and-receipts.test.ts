import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe, expect, it, vi} from 'vitest'
import {config, flushPromises} from '@vue/test-utils'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import type {DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {RendererForm, RendererButton, RendererTable} from '@spark-appworks/spark-component'
import {getVuePageEntry} from '@/registries/vue-page-registry'
import {RendererDialog, RendererTabs} from '@spark-appworks/spark-component'
import {createApiService, seed, NAV, API, CONFIG, pagedata} from './api-provider.fixture'
import {createApiPagesHarness} from './api-pages.fixtures'

const api = vi.hoisted(() => ({current: undefined as unknown as ReturnType<typeof import('./api-provider.fixture')['createApiService']>}))
const confirmBox = vi.hoisted(() => vi.fn<(message: string, title: string, _options?: unknown) => Promise<string>>())
// Vitest strips CSS imports by default. Use the actual tool stylesheet.
vi.mock('@/views/features/integration/api-management/ui/interface-list/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/integration/api-management/ui/interface-list/style.css', 'utf8')}
})
vi.mock('@/views/features/integration/api-management/ui/provider-tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/integration/api-management/ui/provider-tool/style.css', 'utf8')}
})
vi.mock('element-plus', async importOriginal => {
  const original = await importOriginal<typeof import('element-plus')>()
  return {...original, ElMessageBox: {...original.ElMessageBox, confirm: confirmBox}}
})
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.current.state.http},
  lowcodeApi: {readRequestScope: (...args: unknown[]) => api.current.service.readRequestScope(...args),
    dataSpace: {get design() {return api.current.service}, get runtime() {return api.current.state.runtime}}},
  lowcodeDesignFileUpload: {
    uploadWorkingText: async () => {throw new Error('API provider page fixture must not upload scenario files')},
    uploadTextVersion: async () => {throw new Error('API provider page fixture must not upload scenario versions')},
  },
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: () => ({scenarioViews: {readScope: () => 'scope', readText: async (id: string) => pagedata[id] ?? null,
    writeText: async () => {throw new Error('pages must not write scenario files')}}}),
}))
const {default: ManagementPage} = await import('@/views/features/integration/api-management/ui/api-management-page.vue')
const {default: InterfacePage} = await import('@/views/features/integration/api-management/ui/api-interface-list-page.vue')

api.current = createApiService()
const {mountAt, button, records, messages, wrappers, interfaceFixture} = createApiPagesHarness({api, confirmBox, InterfacePage})
describe('external API pages assembled through the standard scenario entry', () => {
  it('keeps the original business path', () => {
    const path = '/features/integration/api-management/ui/api-management-page'
    expect(getVuePageEntry(path)).toMatchObject({source: `src/views${path}.vue`, scope: 'enterprise'})
  })

  it('lists providers with the reference columns and creates one through the shared record dialog', async () => {
    const wrapper = await mountAt(ManagementPage)
    for (const text of ['外部服务管理', '服务提供商名称', 'API 基础 URL', '修改人', '修改时间', '提供商操作', '服务甲', '服务乙', '修改人甲']) expect(wrapper.text()).toContain(text)
    const rowActions = wrapper.findAllComponents(RendererButton).filter(item => ['编辑', '删除', '接口列表', '基础配置'].includes(item.props('label') ?? ''))
    expect(rowActions).toHaveLength(8)
    for (const action of rowActions) expect(action.props('dataViewKey')).toBe(`${NAV}@Base_InterfaceProvider@default`)
    await button(wrapper, '新建')!.trigger('click')
    await vi.waitFor(async () => {await flushPromises(); expect(document.body.textContent).toContain('新增外部服务提供商')})
    const form = wrapper.findAllComponents(RendererForm).at(-1)!
    const inputs = form.findAll('input')
    await inputs[0]!.setValue('新服务'); await inputs[1]!.setValue('https://new.test')
    wrapper.findAllComponents(RendererButton).find(item => item.props('label') === '确定')!.vm.$emit('click')
    await vi.waitFor(async () => {await flushPromises(); expect(records('Base_InterfaceProvider').some(row => row['Name'] === '新服务')).toBe(true)})
    expect(api.current.state.http.saves.at(-1)).toMatchObject({table: 'Base_InterfaceProvider', changed: [], deleted: []})
  })


  it.each(['reads', 'unmounts'] as const)('retries the failed provider page from the standard table without writing and %s', async mode => {
    const table = 'Base_InterfaceProvider'
    const original = records(table)[0]
    if (!original) throw new Error('Missing provider seed')
    const added = Array.from({length: 10}, (_, index) => ({...original,
      rowid: `PROBE-${index + 1}`, Name: `隔离目录-${index + 1}`}))
    records(table).push(...added)
    api.current.state.http.paginatedTables.add(table)
    const observed = new Set<PageRuntime>(), load = PageRuntime.prototype.load
    vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function (this: PageRuntime) {
      observed.add(this)
      return load.call(this)
    })
    const wrapper = await mountAt(ManagementPage)
    const view = [...observed].find(runtime => runtime.getDataSet(NAV))?.getDataSet(NAV)?.getView(table)
    if (!view) throw new Error('Missing original provider view')
    const http = api.current.state.http
    expect(wrapper.text()).toContain('隔离目录-8')
    expect(wrapper.text()).not.toContain('隔离目录-9')
    const requestedIndices = () => http.reads.filter(item => item.table === table).map(({data}) => {
      const page = isRecord(data) ? data['PageParam'] : undefined
      return isRecord(page) ? page['index'] : undefined
    })
    let failing = true
    let started = false
    let release!: () => void
    const held = new Promise<void>(resolve => {release = resolve})
    http.beforeDefinitionRead = async name => {
      if (name !== table || requestedIndices().at(-1) !== 2) return
      if (failing) throw new Error('隔离目录第2页暂不可用')
      if (mode === 'unmounts') {
        started = true
        await held
      }
    }
    try {
      await wrapper.get('.api-provider-catalog button.btn-next').trigger('click')
      await vi.waitFor(() => expect(wrapper.text()).toContain('隔离目录第2页暂不可用'))
      expect(requestedIndices()).toEqual([1, 2])
      expect(wrapper.findAll('.api-provider-catalog button')
        .filter(item => item.text() === '编辑' && item.attributes('disabled') === undefined)).toHaveLength(0)
      expect(wrapper.text()).not.toContain('隔离目录-8')
      expect(view.rows.some(row => Object.values(row).includes('隔离目录-8'))).toBe(true)
      failing = false
      const retry = wrapper.findAll('button').find(item => item.text() === '重试读取')
      expect(retry?.exists()).toBe(true)
      await retry!.trigger('click')
      if (mode === 'unmounts') {
        await vi.waitFor(() => expect(started).toBe(true))
        const index = wrappers.indexOf(wrapper)
        if (index < 0) throw new Error('Missing original provider wrapper')
        wrappers.splice(index, 1)
        wrapper.unmount()
        expect(view.destroyed).toBe(true)
        release()
        await flushPromises()
        expect(view.rows).toEqual([])
        expect(document.body.textContent).not.toContain('隔离目录-10')
        expect(requestedIndices()).toEqual([1, 2, 2])
        expect(http.saves).toHaveLength(0)
        return
      }
      await vi.waitFor(() => expect(wrapper.text()).toContain('隔离目录-10'))
      expect(wrapper.text()).not.toContain('隔离目录第2页暂不可用')
      expect(wrapper.text()).not.toContain('隔离目录-8')
      expect(requestedIndices()).toEqual([1, 2, 2])
      expect(http.saves).toHaveLength(0)
    } finally {release(); delete http.beforeDefinitionRead}
  })

  it('refuses to delete a provider that still owns interfaces or request settings', async () => {
    confirmBox.mockReset().mockResolvedValue('confirm')
    const wrapper = await mountAt(ManagementPage)
    await wrapper.findAll('button').filter(item => item.text() === '删除')[0]!.trigger('click')
    await vi.waitFor(async () => {await flushPromises(); expect(wrapper.text()).toContain('该服务提供商下仍有接口、请求头、公共参数、认证账号，不能删除')})
    expect(api.current.state.http.saves).toHaveLength(0)
    expect(records('Base_InterfaceProvider').map(row => row['rowid'])).toEqual(['P1', 'P2'])
  })

  it('deletes a provider without child records by its original identity only', async () => {
    records('Base_InterfaceProvider').push({rowid: 'P3', Name: '服务丙', BaseURL: 'https://c.test'})
    confirmBox.mockReset().mockResolvedValue('confirm')
    const wrapper = await mountAt(ManagementPage)
    expect(wrapper.text()).toContain('服务丙')
    await wrapper.findAll('button').filter(item => item.text() === '删除')[2]!.trigger('click')
    await vi.waitFor(async () => {await flushPromises(); expect(records('Base_InterfaceProvider').map(row => row['rowid'])).toEqual(['P1', 'P2'])})
    expect(api.current.state.http.saves).toEqual([{table: 'Base_InterfaceProvider', added: [], changed: [], deleted: [expect.objectContaining({rowid: 'P3'})]}])
  })

  it('opens the provider configuration in four tabs and saves the JWT settings verbatim', async () => {
    const observed = new Set<PageRuntime>(), original = PageRuntime.prototype.load
    vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function (this: PageRuntime) {observed.add(this); return original.call(this)})
    const wrapper = await mountAt(ManagementPage)
    await wrapper.findAll('button').filter(item => item.text() === '基础配置')[0]!.trigger('click')
    await vi.waitFor(async () => {await flushPromises(); expect(document.body.textContent).toContain('配置信息设置')})
    for (const text of ['JWT设置', '请求头部信息', '公共参数', '认证账号', '认证设置', '令牌过期刷新', '认证接口', '从响应中提取的令牌字段名', 'Header提取令牌属性'])
      expect(document.body.textContent).toContain(text)
    const ds = [...observed].find(page => page.getDataSet(CONFIG))!.getDataSet(CONFIG)!
    const auth = ds.getView('Base_InterfaceProvider', 'authentication')!
    expect(auth.rows.map(row => row['rowid'])).toEqual(['P1'])
    expect(auth.currentRow?.['rowid']).toBe('P1')
    expect(auth.currentRowExplicit).toBe(true)
    expect(api.current.state.http.reads.some(read => read.table === 'Base_InterfaceProvider_Headers')).toBe(false)
    auth.updateEditingValue('P1', 'loginApiName', 'I1')
    await vi.waitFor(() => expect(ds.getFieldCascadeState({tableName: 'Base_InterfaceProvider', viewId: 'authentication', field: 'TokenField'})
      .options.map(row => row['enname'])).toEqual(['token']))
    auth.updateEditingValue('P1', 'TokenPrefix', ' Token ')
    confirmBox.mockClear().mockRejectedValueOnce('cancel')
    await button(wrapper, '关闭')!.trigger('click')
    await flushPromises()
    expect(confirmBox).toHaveBeenCalledWith(expect.stringContaining('存在未保存的修改'), '关闭确认', expect.objectContaining({type: 'warning'}))
    expect(wrapper.text()).toContain('配置信息设置')
    expect(auth.getEditingRow('P1')?.['TokenPrefix']).toBe(' Token ')
    expect(api.current.state.http.saves).toHaveLength(0)
    await button(wrapper, '保存')!.trigger('click')
    await vi.waitFor(async () => {await flushPromises(); expect(records('Base_InterfaceProvider')[0]).toMatchObject({TokenPrefix: ' Token ', loginApiName: 'I1'})})
    expect(api.current.state.http.saves).toHaveLength(1)
  })

  it('verifies only the original configuration save and preserves an unrelated header draft',async()=>{
    const observed=new Set<PageRuntime>(),original=PageRuntime.prototype.load
    vi.spyOn(PageRuntime.prototype,'load').mockImplementation(function(this:PageRuntime){observed.add(this);return original.call(this)})
    const wrapper=await mountAt(ManagementPage)
    await button(wrapper,'基础配置')!.trigger('click')
    await vi.waitFor(()=>expect(document.body.textContent).toContain('配置信息设置'))
    const tab=(label:string)=>wrapper.findAll('.el-tabs__item').find(item=>item.text()===label)!
    await vi.waitFor(()=>expect(tab('请求头部信息')).toBeDefined())
    await tab('请求头部信息').trigger('click')
    const ds=[...observed].find(page=>page.getDataSet(CONFIG))!.getDataSet(CONFIG)!
    const auth=ds.getView('Base_InterfaceProvider','authentication')!,headers=ds.getView('Base_InterfaceProvider_Headers')!
    await vi.waitFor(()=>expect(headers.rows).toHaveLength(1))
    const id=headers.getPkKey(headers.rows[0]!)!
    headers.updateEditingValue(id,'paramName','unsaved-header')
    await tab('JWT设置').trigger('click')
    auth.updateEditingValue('P1','TokenPrefix','Updated prefix ')
    api.current.state.http.failAfterWrite=true
    const save=wrapper.findAllComponents(RendererButton).find(item=>item.props('label')==='保存'&&item.props('dataViewKey')?.endsWith('@authentication'))
    expect(save).toBeDefined()
    save!.vm.$emit('click')
    await vi.waitFor(()=>expect(auth.hasUnconfirmedSave,wrapper.text()).toBe(true))
    const batchId = ds.saveJournal.batchId
    expect(batchId).toEqual(expect.any(String))
    expect(ds.saveJournal.views).toMatchObject([{tableName:'Base_InterfaceProvider', viewId:'authentication', state:'unknown'}])
    expect(ds.saveJournal.completed).toBe(false)
    const beforeReadback = api.current.state.http.reads.length
    await button(wrapper,'核验原保存结果')!.trigger('click')
    await vi.waitFor(()=>expect(auth.hasUnconfirmedSave).toBe(false))
    expect(api.current.state.http.saves).toHaveLength(1)
    expect(api.current.state.http.reads.slice(beforeReadback).some(read=>read.table==='Base_InterfaceProvider')).toBe(true)
    expect(auth.rows.find(row => row['rowid'] === 'P1')?.['TokenPrefix']).toBe('Updated prefix ')
    expect(headers.getEditingRow(id)?.['paramName']).toBe('unsaved-header')
    expect(headers.hasEditingChanges()).toBe(true)
    expect(ds.saveJournal.batchId).toBe(batchId)
    expect(ds.saveJournal.views).toMatchObject([{tableName:'Base_InterfaceProvider', viewId:'authentication', state:'applied'}])
    expect(ds.saveJournal.completed).toBe(true)
  })

  it('loads each configuration tab on demand and adds an account owned by the provider', async () => {
    const observed = new Set<PageRuntime>(), original = PageRuntime.prototype.load
    vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function (this: PageRuntime) {observed.add(this); return original.call(this)})
    const wrapper = await mountAt(ManagementPage)
    await wrapper.findAll('button').filter(item => item.text() === '基础配置')[0]!.trigger('click')
    await vi.waitFor(async () => {await flushPromises(); expect(document.body.textContent).toContain('配置信息设置')})
    const tabItem = (label: string) => wrapper.findAll('.el-tabs__item').find(item => item.text() === label)!
    await tabItem('请求头部信息').trigger('click')
    await vi.waitFor(async () => {await flushPromises(); expect(wrapper.findAllComponents(RendererTable).some(table => table.text().includes('使用场景'))).toBe(true)})
    const ds = [...observed].find(page => page.getDataSet(CONFIG))!.getDataSet(CONFIG)!
    expect(ds.getView('Base_InterfaceProvider_Headers')!.rows.map(row => row['rowid'])).toEqual(['H1'])
    await tabItem('认证账号').trigger('click')
    const accounts = ds.getView('Base_InterfaceProvider_Account')!
    await vi.waitFor(async () => {await flushPromises(); expect(accounts.rows.map(row => row['rowid'])).toEqual(['C1'])})
    await wrapper.findAll('button').filter(item => item.text() === '新增').at(-1)!.trigger('click')
    await flushPromises()
    const created = accounts.rows.find(row => accounts.dirtyTracking.isPendingCreate(accounts.getPkKey(row)!))!
    expect(created['ProviderID']).toBe('P1')
    accounts.updateEditingValue(accounts.getPkKey(created)!, 'UserName', 'second')
    await wrapper.findAll('button').filter(item => item.text() === '保存').at(-1)!.trigger('click')
    await vi.waitFor(() => expect(api.current.state.http.saves).toHaveLength(1))
    expect(api.current.state.http.saves[0]).toMatchObject({table: 'Base_InterfaceProvider_Account', added: [expect.objectContaining({ProviderID: 'P1', UserName: 'second'})]})
  })

  it('retries only the failed provider configuration tab', async () => {
    config.global.stubs = {...config.global.stubs, transition: false}
    const wrapper = await mountAt(ManagementPage)
    await button(wrapper, '基础配置')!.trigger('click')
    const http = api.current.state.http
    const accountTable = 'Base_InterfaceProvider_Account'
    let attempts = 0
    http.beforeDefinitionRead = async table => {
      if (table === accountTable && ++attempts === 1) throw new Error('认证账号读取暂不可用')
    }
    await vi.waitFor(() => expect(wrapper.findAll('.el-tabs__item').some(item => item.text() === '认证账号')).toBe(true))
    await wrapper.findAll('.el-tabs__item').find(item => item.text() === '认证账号')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('认证账号读取暂不可用'))
    const previousReadCount = http.reads.length
    await button(wrapper, '重试')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('用户名'))
    expect(http.reads.slice(previousReadCount).map(read => read.table)).toEqual([accountTable])
    expect(http.saves).toHaveLength(0)
    const dialog = wrapper.findAllComponents(RendererDialog).find(item => item.props('width') === 1180)!
    await dialog.get('.el-dialog__headerbtn').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('配置信息设置'))
  })

  it('reopens the configured tab group for a different provider without reusing the previous tab results', async () => {
    const observed = new Set<PageRuntime>(), original = PageRuntime.prototype.load
    vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function (this: PageRuntime) {observed.add(this); return original.call(this)})
    const wrapper = await mountAt(ManagementPage)
    const configButton = (index: number) => wrapper.findAll('button').filter(item => item.text() === '基础配置')[index]!
    const headersTab = () => wrapper.findAll('.el-tabs__item').find(item => item.text() === '请求头部信息')!
    await configButton(0).trigger('click')
    await vi.waitFor(() => expect(headersTab()?.exists()).toBe(true))
    expect(wrapper.getComponent(RendererTabs).props('id')).toBe('api-provider-config-tabs')
    const page = wrapper.get('.spark-page-container')
    expect(wrapper.get('style').element.textContent).toContain(`[data-page="${page.attributes('data-page')}"].spark-page-container .api-config-page`)
    await headersTab().trigger('click')
    const dataSet = [...observed].find(runtime => runtime.getDataSet(CONFIG))!.getDataSet(CONFIG)!
    const headers = dataSet.getView('Base_InterfaceProvider_Headers')!
    await vi.waitFor(() => expect(headers.rows.map(row => row['rowid'])).toEqual(['H1']))
    const oldToolbar = wrapper.findAllComponents(RendererTable).find(table =>
      table.props('dataViewKey') === `${CONFIG}@Base_InterfaceProvider_Headers@default`)?.props('toolbar')
    const oldAddNode = oldToolbar?.children?.find(node => isRecord(node) && isRecord(node['props']) && node['props']['label'] === '新增')
    const oldAdd = isRecord(oldAddNode) && isRecord(oldAddNode['props']) ? oldAddNode['props']['onClick'] : undefined
    if (typeof oldAdd !== 'function') throw Error('原请求头工具栏缺少新增动作')
    await button(wrapper, '关闭')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.findComponent(RendererTabs).exists()).toBe(false))
    const http = api.current.state.http
    const reads = http.reads.length
    await configButton(1).trigger('click')
    await vi.waitFor(() => expect(headersTab()?.exists()).toBe(true))
    expect(dataSet.getView('Base_InterfaceProvider', 'authentication')!.rows.map(row => row['rowid'])).toEqual(['P2'])
    expect(wrapper.getComponent(RendererTabs).props('modelValue')).toBe('jwt')
    expect(http.reads.slice(reads).map(read => read.table)).not.toContain('Base_InterfaceProvider_Headers')
    await headersTab().trigger('click')
    await vi.waitFor(() => expect(headers.rows.map(row => row['rowid'])).toEqual(['H2']))
    await oldAdd()
    expect(headers.rows.map(row => row['rowid'])).toEqual(['H2'])
    expect(headers.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(http.saves).toHaveLength(0)
    expect(observed.size).toBe(1)
  })

  it('opens the configured interface scheme from the provider directory and loads the work area after selection', async () => {
    const wrapper = await mountAt(ManagementPage)
    await wrapper.findAll('button').find(item => item.text() === '接口列表')!.trigger('click')
    const workbench = () => wrapper.getComponent(InterfacePage)
    await vi.waitFor(() => expect(workbench().text()).toContain('请选择左侧接口，或先新建接口'))
    const dialog = workbench().getComponent(RendererDialog)
    expect(dialog.props('dataViewKey')).toBe(`${API}@Base_DataServiceInterface@default`)
    expect(dialog.props('width')).toBe(1480)
    const page = workbench().get('.spark-page-container')
    const scope = `[data-page="${page.attributes('data-page')}"].spark-page-container`
    expect(page.find('.interface-list').exists()).toBe(true)
    expect(workbench().get('style').element.textContent).toContain(`${scope} .interface-list {`)
    expect(dialog.text()).toContain('取令牌')
    expect(dialog.text()).not.toContain('其他')
    expect(api.current.state.http.reads.some(read => read.table === '_Base_ParamList')).toBe(false)
    const sidebar = dialog.get('.interface-list__sidebar')
    await sidebar.findAll('.renderer-list-item-shell').find(node => node.text() === '取令牌')!.trigger('click')
    await vi.waitFor(() => {
      const tabs = workbench().findAllComponents(RendererTabs).find(item => item.props('id') === 'api-interface-tabs')
      expect(tabs?.findAll('.el-tabs__item').map(item => item.text())).toEqual(
        expect.arrayContaining(['接口编辑', '调用输出', '输出内容']),
      )
      expect(dialog.text()).toContain('服务甲 / 取令牌')
    })
    dialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(wrapper.findComponent(InterfacePage).exists()).toBe(false)
  })

  it('passes the original request parameter label placement to the underlying form', async () => {
    const f = await interfaceFixture()
    f.select('I1')
    await f.tab('Params')
    const forms = f.wrapper.findAllComponents(RendererForm)
    const params = forms.find(form => form.text().includes('路径参数'))
    expect(params?.props('dataViewKey')).toBe(`${API}@Base_DataServiceInterface@default`)
    expect(params?.get('form').classes()).toContain('el-form--label-top')
  })

  it('keeps a single interface close confirmation and preserves the draft when canceled', async () => {
    const f = await interfaceFixture()
    f.select('I1')
    f.interfaces.updateEditingValue('I1', 'Name', '保留接口草稿')
    await flushPromises()
    let cancel!: () => void
    confirmBox.mockClear().mockReturnValueOnce(new Promise<string>((_, reject) => {cancel = () => reject('cancel')}))
    const dialog = f.wrapper.getComponent(RendererDialog)
    dialog.vm.$emit('update:modelValue', false)
    dialog.vm.$emit('update:modelValue', false)
    await flushPromises()
    expect(confirmBox).toHaveBeenCalledTimes(1)
    cancel()
    await flushPromises()
    expect(f.interfaces.getEditingRow('I1')?.['Name']).toBe('保留接口草稿')
    expect(f.wrapper.getComponent(InterfacePage).emitted('close')).toBeUndefined()
  })
})


it('keeps the original write unknown if the view is released before the receipt', async()=>{
 const f=await interfaceFixture()
 f.select('I1')
 await flushPromises()
 const view=f.ds.getView('_Base_ParamList')!
 await vi.waitFor(()=>expect(view.rows.some(row=>view.getPkKey(row)==='A1')).toBe(true))
 view.updateEditingValue('A1','pardesc','写入后丢回执')
 f.http.beforeSave=async()=>{view.destroy()}
 f.http.failAfterWrite=true
 const outcome=await f.ds.saveView(view)
 expect(f.http.saves).toHaveLength(1)
 expect(view.destroyed).toBe(true)
 expect(f.ds.saveJournal.views).toMatchObject([{tableName:'_Base_ParamList',state:'unknown'}])
 expect(outcome.state).toBe('unknown')
})

function clearOriginalDraftBeforeSaving(view: DataView, id: string | number) {
  const dataSet = view.dataSet!
  const save = dataSet.saveChanges.bind(dataSet)
  return vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(options => {
    expect(view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id)).toBe(true)
    view.discardPendingChanges([id])
    return save(options)
  })
}

it('requires a formal receipt before reporting interface definition saved', async () => {
  const f = await interfaceFixture()
  f.select('I1')
  await flushPromises()
  const originalName = records('Base_DataServiceInterface').find(row => row['rowid'] === 'I1')?.['Name']
  f.interfaces.updateEditingValue('I1', 'Name', '未派发的定义修改')
  const save = clearOriginalDraftBeforeSaving(f.interfaces, 'I1')
  const submit = button(f.wrapper, '保存')!
  await vi.waitFor(() => expect(submit.attributes('disabled')).toBeUndefined())
  await submit.trigger('click')
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce())
  await flushPromises()
  expect(f.http.saves).toHaveLength(0)
  expect(records('Base_DataServiceInterface').find(row => row['rowid'] === 'I1')?.['Name']).toBe(originalName)
  expect(messages).not.toHaveBeenCalledWith('保存成功', 'success')
  expect(messages).toHaveBeenCalledWith('本次未提交变更', 'info')
})

it('requires a formal receipt before reporting a childless interface deleted', async () => {
  records('Base_DataServiceInterface').push({rowid:'I4',ProviderID:'P1',Name:'空接口',LinkUrl:'/empty',request:'GET',requiresAuth:0,RequestType:'Body'})
  confirmBox.mockReset().mockResolvedValue('confirm')
  const f = await interfaceFixture()
  f.select('I4')
  await flushPromises()
  const save = clearOriginalDraftBeforeSaving(f.interfaces, 'I4')
  await button(f.wrapper, '删除')!.trigger('click')
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce())
  await flushPromises()
  expect(confirmBox).toHaveBeenCalledWith('确定要删除接口“空接口”吗？', '删除确认', expect.anything())
  expect(f.http.saves).toHaveLength(0)
  expect(records('Base_DataServiceInterface').some(row => row['rowid'] === 'I4')).toBe(true)
  expect(messages).not.toHaveBeenCalledWith('删除成功', 'success')
  expect(f.wrapper.text()).toContain('原记录没有已确认的保存回执')
})

it('requires a formal receipt before reporting a childless provider deleted', async () => {
  records('Base_InterfaceProvider').push({rowid:'P3',Name:'服务丙',BaseURL:'https://c.test'})
  confirmBox.mockReset().mockResolvedValue('confirm')
  const observed = new Set<PageRuntime>(), original = PageRuntime.prototype.load
  vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function (this: PageRuntime) {observed.add(this); return original.call(this)})
  const wrapper = await mountAt(ManagementPage)
  const provider = [...observed].find(page => page.getDataSet(NAV))!.getDataSet(NAV)!.getView('Base_InterfaceProvider')!
  const save = clearOriginalDraftBeforeSaving(provider, 'P3')
  expect(wrapper.text()).toContain('服务丙')
  await wrapper.findAll('button').filter(item => item.text() === '删除')[2]!.trigger('click')
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce())
  await flushPromises()
  expect(confirmBox).toHaveBeenCalledWith('确定要删除服务提供商“服务丙”吗？', '删除确认', expect.anything())
  expect(api.current.state.http.saves).toHaveLength(0)
  expect(records('Base_InterfaceProvider').some(row => row['rowid'] === 'P3')).toBe(true)
  expect(messages).not.toHaveBeenCalledWith('删除成功', 'success')
  expect(wrapper.text()).toContain('原记录没有已确认的保存回执')
})
it('separates confirmed provider deletion from failed catalog readback', async () => {
  const http = api.current.state.http
  records('Base_InterfaceProvider').push({rowid:'P3',Name:'服务丙',BaseURL:'https://c.test'})
  confirmBox.mockReset().mockResolvedValue('confirm')
  const observed = new Set<PageRuntime>(), original = PageRuntime.prototype.load
  vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function (this: PageRuntime) {observed.add(this); return original.call(this)})
  const wrapper = await mountAt(ManagementPage)
  const dataSet = [...observed].find(page => page.getDataSet(NAV))!.getDataSet(NAV)!
  const provider = dataSet.getView('Base_InterfaceProvider')!
  let failedReadbacks = 0
  http.beforeDefinitionRead = async table => {
    if (table === 'Base_InterfaceProvider' && http.saves.length === 1) {
      failedReadbacks++
      throw Error('隔离目录回读故障')
    }
  }
  await wrapper.findAll('button').filter(item => item.text() === '删除')[2]!.trigger('click')
  await vi.waitFor(() => expect(provider.loadingError?.message).toContain('隔离目录回读故障'))
  await flushPromises()
  expect(failedReadbacks).toBe(1)
  expect(http.saves).toEqual([{table:'Base_InterfaceProvider', added:[], changed:[], deleted:[expect.objectContaining({rowid:'P3'})]}])
  expect(records('Base_InterfaceProvider').some(row => row['rowid'] === 'P3')).toBe(false)
  expect(provider.refreshPending).toBe(false)
  expect(dataSet.saveJournal.completed).toBe(true)
  expect(dataSet.saveJournal.views).toMatchObject([{tableName:'Base_InterfaceProvider', state:'applied'}])
  expect(wrapper.text()).not.toContain('删除服务提供商失败')
  expect(messages).toHaveBeenCalledWith('删除已确认，外部服务目录回读失败：隔离目录回读故障', 'warning')
  expect(messages).not.toHaveBeenCalledWith('删除成功', 'success')

  const batchId = dataSet.saveJournal.batchId
  delete http.beforeDefinitionRead
  await button(wrapper, '重试读取')!.trigger('click')
  await vi.waitFor(() => expect(() => provider.captureReadResult()()).not.toThrow())
  expect(provider.rows.some(row => row['rowid'] === 'P3')).toBe(false)
  expect(dataSet.saveJournal.batchId).toBe(batchId)
  expect(http.saves).toHaveLength(1)
})
