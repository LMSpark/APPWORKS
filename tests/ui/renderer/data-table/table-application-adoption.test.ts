import {afterEach, expect, it, vi} from 'vitest'
import {config, flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, shallowRef, type Component} from 'vue'
import ElementPlus from 'element-plus'
import {DataSet, DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {registerAllRenderers, PAGE_RUNTIME, RendererButton, RendererToolbar, RendererTable, Spark, SparkComponentRenderer, useSparkComponent, type RTableProps} from '@spark-appworks/spark-component'
import type {RequestConfig} from '@spark-appworks/spark-utils'
import {ApiBackend} from '../../../runtime/page/api-provider/api-provider.fixture'

const original = config.global.stubs
const cleanup: Array<() => void> = []
afterEach(() => {
  for (const release of cleanup.splice(0).reverse()) release()
  config.global.stubs = original
  vi.unstubAllGlobals()
})

const work = {session: 'A', hideInternal: true, app: 'WORK', model: 'Ticket', list: 'queue', label: '工单', key: 'ticketId'}
const bid = {session: 'A', hideInternal: false, app: 'BID', model: 'Task', list: 'tasks', label: '标包', key: 'packageRef'}

type TableConsumer = typeof work & {actions?: RTableProps['actions']; toolbar?: RTableProps['toolbar']}

/** 数据和调用归各自应用，组件登记可由同一 Vue 宿主提供。 */
async function preparePage(consumer: TableConsumer, requiredComponentVersion: string) {
  const {app, model, list, label, key} = consumer
  const ds = DataSet.fromJson({scenarioId: 'SPACE', dataSetName: app, tables: {
    [model]: {tableName: model, modelBinding: {modelId: model, modelName: model},
      columns: [{name: key, type: 'string', isPrimaryKey: true}, {name: 'status', type: 'string'},
        {name: 'internal', type: 'string'}], views: {default: {}, [list]: {}, detail: {}}},
  }})
  const requests: RequestConfig[] = []
  class ConsumerBackend extends ApiBackend {
    protected override async executeRequest(request: RequestConfig) {
      requests.push(request)
      return super.executeRequest(request)
    }
  }
  const http = new ConsumerBackend()
  http.primaryKeys[model] = key
  http.records[model] = ['K', 'N'].map(id => ({[key]: id, status: label + id, internal: `内部${  label}`}))
  http.hiddenFields[model] = consumer.hideInternal ? ['internal'] : []
  const api = new DataSpaceRuntimeApi({http, readScope: () => ({token: consumer.session, headers: {'X-AppId': app}})})
  const view = ds.getView(model, list)!
  const detail = ds.getView(model, 'detail')!
  for (const source of [view, detail]) source.bindQueryExecutor(api)
  const runtime = new PageRuntime({pageId: list, scenarioIds: ['SPACE'], loadScenario: async () => ds})
  const dispose = () => runtime.dispose(); cleanup.push(dispose)
  await runtime.load()
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  view.setCurrentRowById('K')
  const onRowClick: NonNullable<RTableProps['onRowClick']> = async row => {
    const value = row[key]
    if (typeof value !== 'string') throw new Error('缺少业务键')
    detail.filterExpression = {field: key, operator: 'eq', value}
    await detail.refresh()
  }
  const host = defineComponent({setup() {
    useSparkComponent({type: 'consumer'}).sparkProvide(PAGE_RUNTIME, runtime)
    return () => h(SparkComponentRenderer, {config: {type: 'r-table', props: {
      dataViewKey: `SPACE@${  model  }@${  list}`, requiredComponentVersion, autoColumns: true,
      showDataViewMeta: false, showPagination: false, highlightCurrentRow: true, onRowClick, actions: consumer.actions, toolbar: consumer.toolbar,
    }}})
  }})
  return {host, view, detail, http, requests, dispose}
}

async function openPage(consumer: TableConsumer, installed: string | {version: string; component: Component}, requiredComponentVersion: string) {
  const {host, view, detail, http, requests, dispose} = await preparePage(consumer, requiredComponentVersion)
  const registry = Spark.createRegistry()
  const entry = typeof installed === 'string' ? {component: RendererTable, version: installed} : installed
  registry.register('r-table', entry.component, {componentVersion: entry.version})
  // 字段由宿主内置登记提供，表格和工具栏使用本次显式选择。
  registry.register('r-toolbar', RendererToolbar, {componentVersion: '1'})
  registry.register('r-button', RendererButton, {componentVersion: 'N'})
  const wrapper = mount(host, {global: {plugins: [ElementPlus, Spark.createPlugin({registry}), registerAllRenderers]}})
  const unmount = () => wrapper.unmount(); cleanup.push(unmount)
  await flushPromises()
  function close() {
    for (const release of [unmount, dispose]) {
      const index = cleanup.indexOf(release)
      if (index >= 0) cleanup.splice(index, 1)[0]!()
    }
  }
  return {wrapper, view, detail, http, requests, close}
}

function enableTable() {
  const stubs = {...original}
  for (const name of ['el-table', 'el-table-column', 'el-button', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[name]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
}

it.each(['left', 'right'] as const)('keeps component versions independent of row data in %s actions', async position => {
  enableTable()
  const allowed = vi.fn()
  const blocked = vi.fn()
  const actions = {position, children: [
    {type: 'r-button', props: {label: '禁止', requiredComponentVersion: '$[ticketId]', onClick: blocked}},
    {type: 'r-button', props: {label: '打开$[ticketId]', requiredComponentVersion: 'N', onClick: allowed}},
  ]}
  const {wrapper} = await openPage({...work, actions}, '1', '1')
  const buttons = wrapper.findAll('.renderer-table-row-actions button')
  expect(wrapper.text().match(/组件版本不匹配/g)).toHaveLength(2)
  expect(buttons.map(button => button.text())).toEqual(['打开K', '打开N'])
  await buttons[1]!.trigger('click')
  await flushPromises()
  expect(allowed).toHaveBeenCalledTimes(1)
  expect(blocked).not.toHaveBeenCalled()
})

it('reopens independent table consumers across an upgrade and reads only their own selected detail', async () => {
  enableTable()
  for (const [version, bidVersion] of [['1', '1'], ['2', '1'], ['2', '2']] as const) {
    const x = await openPage(work, version, version)
    const y = await openPage(bid, bidVersion, bidVersion)
    expect(x.wrapper.text()).toContain('工单N')
    expect(x.wrapper.text()).not.toContain('内部工单')
    expect(y.wrapper.text()).toContain('内部标包')
    await x.wrapper.findAll('tbody tr')[1]!.trigger('click')
    await flushPromises()
    expect(x.view.currentRow?.['ticketId']).toBe('N')
    expect(x.detail.rows.map(row => row['status'])).toEqual(['工单N'])
    expect(y.view.currentRow?.['packageRef']).toBe('K')
    expect(y.http.reads).toHaveLength(1)
    await y.wrapper.findAll('tbody tr')[1]!.trigger('click')
    await flushPromises()
    expect(y.view.currentRow?.['packageRef']).toBe('N')
    expect(y.detail.rows.map(row => row['status'])).toEqual(['标包N'])
    expect(x.detail.rows.map(row => row['status'])).toEqual(['工单N'])
    expect(x.requests.map(request => request.headers?.['X-AppId'])).toEqual(['WORK', 'WORK'])
    expect(y.requests.map(request => request.headers?.['X-AppId'])).toEqual(['BID', 'BID'])
    for (const release of cleanup.splice(0).reverse()) release()
  }
  const incompatible = await openPage(bid, '2', '1')
  expect(incompatible.wrapper.text()).toContain('组件版本不匹配')
  expect(incompatible.wrapper.find('table').exists()).toBe(false)
  expect(incompatible.http.reads).toHaveLength(1)
})

it('rejects an empty toolbar binding instead of using the table row', async () => {
  enableTable()
  // 空绑定走 JSON 配置入口，由运行时拒绝，不把空串收成 DataViewKey。
  const toolbar = {dataViewKey: '', children: [{type: 'r-button', props: {label: '办理'}}]} as unknown as RTableProps['toolbar']
  await expect(openPage({...work, toolbar}, '1', '1')).rejects.toThrow('视图绑定必须')
})

it('keeps identical view keys and business keys independent in concurrent calls', async () => {
  enableTable()
  const first = await openPage(work, '1', '1')
  const second = await openPage(work, '1', '1')
  expect(first.view).not.toBe(second.view)
  await first.wrapper.findAll('tbody tr')[1]!.trigger('click')
  await flushPromises()
  expect(first.detail.rows.map(row => row['ticketId'])).toEqual(['N'])
  expect(second.view.currentRow?.['ticketId']).toBe('K')
  expect(second.detail.rows).toHaveLength(0)
  expect(second.http.reads).toHaveLength(1)
})

it.each(['toolbar', 'actions'])('renders only the compatible projected toolbar in %s', async slot => {
  enableTable()
  const children = [{type: 'r-button', props: {label: '办理'}}]
  const open = (requiredComponentVersion: string) =>
    openPage({...work, [slot]: {requiredComponentVersion, children}}, '1', '1')
  const blocked = await open('2')
  expect(blocked.wrapper.text()).toContain('组件版本不匹配')
  expect(blocked.wrapper.text()).not.toContain('办理')
  const allowed = await open('1')
  expect(allowed.wrapper.text()).toContain('办理')
})

it('keeps query visibility and detail routing local across two applications in two sessions', async () => {
  enableTable()
  // 故意共用同一场景、模型、视图、行键与组件版本，按各自查询结果显示字段。
  const scopes = [
    {...work, label: '甲工单'},
    {...work, app: bid.app, label: '甲标包', hideInternal: false},
    {...work, session: 'B', label: '乙工单', hideInternal: false},
    {...work, session: 'B', app: bid.app, label: '乙标包'},
  ]
  const pages = []
  for (const scope of scopes) pages.push({...await openPage(scope, '1', '1'), scope})
  for (const page of pages) {
    const {scope, wrapper, detail, requests} = page
    expect(wrapper.text()).toContain(`${scope.label}N`)
    expect(wrapper.text().includes(`内部${scope.label}`)).toBe(!scope.hideInternal)
    for (const other of scopes) {
      if (other !== scope) expect(wrapper.text()).not.toContain(other.label)
    }
    await wrapper.findAll('tbody tr')[1]!.trigger('click')
    await flushPromises()
    expect(detail.rows.map(row => row['status'])).toEqual([`${scope.label}N`])
    expect(requests.map(request => request.headers?.['X-AppId'])).toEqual([scope.app, scope.app])
  }
  const target = pages[1]!
  target.http.hiddenFields[work.model] = ['internal']
  await target.view.refresh()
  await flushPromises()
  expect(target.wrapper.text()).toContain('甲标包N')
  expect(target.wrapper.text()).not.toContain('内部甲标包')
  expect(pages[2]!.wrapper.text()).toContain('内部乙工单')
  expect(pages.map(page => page.requests.length)).toEqual([2, 3, 2, 2])
  for (const {scope, detail} of pages) expect(detail.rows.map(row => row['status'])).toEqual([`${scope.label}N`])
})

it('adopts searchable tables per host while the other application stays open', async () => {
  enableTable()
  const searchable = defineComponent({
    inheritAttrs: false,
    setup(_, {attrs}) {
      return () => h(RendererTable, {...attrs, currentPageSearch: {fields: ['status']}})
    },
  })
  const upgrade = {version: '2', component: searchable}
  const input = 'input[aria-label="搜索当前页"]'
  const oldWork = await openPage(work, '1', '1')
  const oldBid = await openPage(bid, '1', '1')
  expect(oldWork.wrapper.find(input).exists()).toBe(false)
  oldWork.close()
  const x = await openPage(work, upgrade, '2')
  await x.wrapper.get(input).setValue('工单N')
  await flushPromises()
  expect(x.wrapper.findAll('tbody tr')).toHaveLength(1)
  expect(x.requests).toHaveLength(1)
  await x.wrapper.get('tbody tr').trigger('click')
  await flushPromises()
  expect(x.detail.rows.map(row => row['status'])).toEqual(['工单N'])
  expect(oldBid.wrapper.find(input).exists()).toBe(false)
  expect(oldBid.wrapper.findAll('tbody tr')).toHaveLength(2)
  expect(oldBid.view.currentRow?.['packageRef']).toBe('K')
  await oldBid.wrapper.findAll('tbody tr')[1]!.trigger('click')
  await flushPromises()
  expect(oldBid.detail.rows.map(row => row['status'])).toEqual(['标包N'])
  oldBid.close()
  const y = await openPage(bid, upgrade, '2')
  await y.wrapper.get(input).setValue('标包K')
  await flushPromises()
  expect(y.wrapper.findAll('tbody tr')).toHaveLength(1)
  await y.wrapper.get('tbody tr').trigger('click')
  await flushPromises()
  expect(y.detail.rows.map(row => row['status'])).toEqual(['标包K'])
  expect(x.view.currentRow?.['ticketId']).toBe('N')
  expect(x.wrapper.get('tbody tr').text()).toContain('工单N')
  expect(x.requests.map(request => request.headers?.['X-AppId'])).toEqual(['WORK', 'WORK'])
  for (const page of [oldBid, y]) expect(page.requests.map(request => request.headers?.['X-AppId'])).toEqual(['BID', 'BID'])
})

it('boots separate SPARK hosts with their own selected implementation and compatible defaults',async()=>{
  const {start}=await import('@spark-appworks/spark-app')
  const globalTable=Spark.getRegistry().get('r-table')
  for(const name of ['WORK','BID']){
    const element=document.createElement('div')
    element.id=`consumer-${name}`
    document.body.appendChild(element)
    cleanup.push(()=>element.remove())
    const registry=Spark.createRegistry()
    registry.register('r-table',defineComponent({render:()=>h('span',name)}),{componentVersion:name})
    await start({
      rootComponent:defineComponent({setup:()=>()=>h(SparkComponentRenderer,{config:{type:'r-table',props:{requiredComponentVersion:name}}})}),
      config:{apiBaseUrl:'/api',enableMock:true},
      spark:{registry},mountTarget:`#${element.id}`,
      afterMount({app,router}){
        cleanup.push(()=>{app.unmount();router.options.history.destroy()})
        expect(Spark.getRegistry(app)).toBe(registry)
        expect(registry.has('r-text')).toBe(true)
      },
    })
    expect(element.textContent).toBe(name)
  }
  expect(document.querySelector('#consumer-WORK')?.textContent).toBe('WORK')
  expect(Spark.getRegistry().get('r-table')).toBe(globalTable)
})

it('runs two independently pinned applications in one Vue host and retires only the selected version', async () => {
  enableTable()
  const registry = Spark.createRegistry()
  registry.register('r-table', RendererTable, {componentVersion: '1'})
  const searchable = defineComponent({
    inheritAttrs: false,
    setup(_, {attrs}) {
      return () => h(RendererTable, {...attrs, currentPageSearch: {fields: ['status']}})
    },
  })
  registry.register({type: 'r-table', component: searchable, meta: {componentVersion: '2'}, options: {pinnedOnly: true}})
  const first = await preparePage(work, '1')
  const current = shallowRef(first.host)
  const y = await preparePage(bid, '1')
  const root = defineComponent({

    setup: () => () => h('main', [
      h('section', [h(current.value)]),
      h('aside', [h(y.host)]),
    ]),
  })
  const wrapper = mount(root, {global: {plugins: [ElementPlus, Spark.createPlugin({registry}), registerAllRenderers]}})
  cleanup.push(() => wrapper.unmount())
  await flushPromises()
  const input = 'input[aria-label="搜索当前页"]'
  expect(wrapper.get('section').text()).toContain('工单N')
  expect(wrapper.get('section').find(input).exists()).toBe(false)
  const bidTable = wrapper.get('aside table').element
  const x = await preparePage(work, '2')
  current.value = x.host
  await flushPromises()
  first.dispose()
  expect(first.requests).toHaveLength(1)
  expect(wrapper.get('aside').text()).toContain('标包N')
  expect(wrapper.get('aside').find(input).exists()).toBe(false)
  await wrapper.get('section').get(input).setValue('工单N')
  await flushPromises()
  expect(wrapper.get('section').findAll('tbody tr')).toHaveLength(1)
  await wrapper.get('section').get('tbody tr').trigger('click')
  await flushPromises()
  expect(x.detail.rows.map(row => row['status'])).toEqual(['工单N'])
  expect(y.detail.rows).toHaveLength(0)
  registry.unregister('r-table', '2')
  const reopened = await preparePage(work, '2')
  current.value = reopened.host
  await flushPromises()
  expect(wrapper.get('aside table').element).toBe(bidTable)
  expect(reopened.requests).toHaveLength(1)
  expect(wrapper.get('section').text()).toContain('组件版本不匹配')
  expect(wrapper.get('section').find('table').exists()).toBe(false)
  await wrapper.get('aside').findAll('tbody tr')[1]!.trigger('click')
  await flushPromises()
  expect(y.detail.rows.map(row => row['status'])).toEqual(['标包N'])
  expect(x.requests.map(request => request.headers?.['X-AppId'])).toEqual(['WORK', 'WORK'])
  expect(y.requests.map(request => request.headers?.['X-AppId'])).toEqual(['BID', 'BID'])
})
