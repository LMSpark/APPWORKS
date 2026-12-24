import {afterEach, expect, it, vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {defineComponent, h, ref} from 'vue'
import {config, mount, flushPromises} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import VXETable from 'vxe-table'
import {PageRuntime, ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {DataSpaceRuntimeApi, type DataViewKey} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, RendererButton, Spark, SparkPageRenderer, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import BugDetailDialog from '@/views/features/system/bug-manage/ui/bug-detail-dialog.vue'
import BugManagePage from '@/views/features/system/bug-manage/ui/bug-manage-page.vue'
import * as scenarioLoader from '@/platform-adapters/data-space/runtime'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../../page/structured-config/catalog/structured-config-catalog.fixture'

const dispose: Array<() => void> = []
afterEach(() => {dispose.splice(0).reverse().forEach(fn => fn()); vi.restoreAllMocks()})
async function open(hidden = false) {
  const http = new ApiBackend()
  http.records = {Bugs: [{rowid: 'B', Title: 'bug', State: 'open', CompleteUserID: 'U1', CompleteUserName: 'original'}],
    Users: [{rowid: 'U2', ID: 'U2', UserName: 'restricted'}]}
  if (hidden) http.hiddenFields['Users'] = ['UserName']
  const fields = {Bugs: ['rowid', 'Title', 'CompleteUserID', 'CompleteUserName', 'SystemID', 'FkType', 'State', 'FormPath', 'Content'], Users: ['rowid', 'ID', 'UserName']}
  const tables = Object.fromEntries(Object.entries(fields).map(([name, columns]) => [name, {
    modelBinding: {modelId: `${name}-model`, modelName: name},
    views: {default: {commitMode: 'staged', queryConfig: {fields: columns, allPages: true}}},
  }]))
  const api = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const config = new ScenarioViewConfig('BUG', JSON.stringify({scenarioId: 'BUG', tables}))
  const ds = new LowcodeDataSpaceAssembler(api, http).assemble({config,
    space: {dataSpaceId: 'BUG', name: 'Bug'}, models: buildFormalModels(fields), relations: []}).dataSet
  const runtime = new PageRuntime({pageId: 'bug-test', scenarioIds: ['BUG'], loadScenario: async () => ds})
  await runtime.load()
  await Promise.all([ds.getView('Bugs')!.refresh(), ds.getView('Users')!.refresh()])
  const generation = ref(0)
  const wrapper = mount(defineComponent({setup() {
    useSparkComponent({type: 'bug-host'}).sparkProvide(PAGE_RUNTIME, runtime)
    return () => h(BugDetailDialog, {key: generation.value, dataViewKey: 'BUG@Bugs@default' as DataViewKey, recordId: 'B',
      userKey: 'BUG@Users@default', systemKey: 'BUG@Users@default', typeKey: 'BUG@Users@default', stateKey: 'BUG@Users@default'})
  }}), {global: {stubs: {RendererDialog: {template: '<div><slot/><slot name="footer"/></div>'}}}})
  dispose.push(() => runtime.dispose(), () => wrapper.unmount())
  ds.getView('Bugs')!.updateEditingValue('B', 'CompleteUserID', 'U2')
  return {http, wrapper, reopen: async () => { generation.value++; await flushPromises() }, bugs: ds.getView('Bugs')!, users: ds.getView('Users')!}
}
async function submit(f: Awaited<ReturnType<typeof open>>) {
  f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '保存')!.vm.$emit('click')
  await flushPromises()
}
async function openDirectory() {
  const scenarioId = '5B54AEBD5BD1BBC72710D4022589A404'
  const text = readFileSync('config/pages/system/bug-manage/pagedata.json', 'utf8')
  const scenario = new ScenarioViewConfig(scenarioId, text)
  const tables = JSON.parse(text).tables as Record<string, {modelBinding: {modelId: string}; views: {default: {queryConfig: {fields: string[]}}}}>
  const fields = Object.fromEntries(Object.entries(tables).map(([name, table]) => [name, table.views.default.queryConfig.fields]))
  const models = buildFormalModels(fields).map(model => {
    const id = tables[model.name]!.modelBinding.modelId
    return {...model, id, fields: model.fields.map(field => ({...field, modelId: id}))}
  })
  const http = new ApiBackend()
  http.records = {Base_Bug_Info: [{rowid: 'B1', Title: '原BUG', State: 'open', CompleteUserID: 'U1', CompleteUserName: '原处理人'}, {rowid: 'B2', Title: '另一个BUG', State: 'open', CompleteUserID: 'U1', CompleteUserName: '原处理人'}]}
  const api = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const ds = new LowcodeDataSpaceAssembler(api, http).assemble({config: scenario,
    space: {dataSpaceId: scenarioId, name: 'Bug'}, models, relations: []}).dataSet
  vi.spyOn(scenarioLoader, 'loadLowcodeRuntimeScenario').mockResolvedValue(ds)
  registerAllRenderers()
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/apps/APP/bugs', component: BugManagePage,
    meta: {nodeId: scenarioId, blueprintScenarioId: scenarioId, systemPageIdentityState: 'resolved'}}]})
  await router.push('/apps/APP/bugs')
  const originalStubs = config.global.stubs
  const stubs = {...originalStubs}
  for (const key of ['SparkComponentRenderer', 'spark-component-renderer', 'el-table', 'el-table-column', 'el-button']) delete stubs[key]
  config.global.stubs = stubs
  dispose.push(() => {config.global.stubs = originalStubs})
  const wrapper = mount(RouterView, {attachTo: document.body, global: {plugins: [router, ElementPlus, VXETable, Spark.createPlugin()]}})
  dispose.push(() => wrapper.unmount())
  await vi.waitFor(() => expect(wrapper.findAllComponents(RendererButton).filter(button => button.props('label') === '详情'), wrapper.text()).toHaveLength(2))
  const click = () => wrapper.findAllComponents(RendererButton).filter(button => button.props('label') === '详情')[1]!.trigger('click')
  return {wrapper, http, click, bugs: ds.getView('Base_Bug_Info')!}
}
it('opens the original BUG record through the configured directory action', async () => {
  const {wrapper, http, click} = await openDirectory()
  await click()
  await vi.waitFor(() => expect(wrapper.getComponent(BugDetailDialog).props('recordId')).toBe('B2'))
  expect(http.saves).toHaveLength(0)
})
it('does not copy an unreadable user name into the bug record', async () => {
  const f = await open(true)
  await submit(f)
  expect(f.http.saves).toHaveLength(0)
  expect(f.wrapper.get('[role="alert"]').text()).toContain('DATA_VIEW_READ_ROW')
})
it('saves the selected exact identity and readable name together', async () => {
  const f = await open()
  await submit(f)
  expect(f.http.records['Bugs']?.[0], f.wrapper.text()).toMatchObject({CompleteUserID: 'U2', CompleteUserName: 'restricted'})
  expect(f.http.saves).toHaveLength(1)
})
it('rejects a stale option query without submitting the bug', async () => {
  const f = await open()
  f.users.queryContext = {different: 'scope'}
  await submit(f)
  expect(f.http.saves).toHaveLength(0)
})
it('does not coerce differently typed user identities', async () => {
  const f = await open()
  f.http.records['Users'] = [{rowid: 'U2', ID: '2', UserName: 'restricted'}]
  await f.users.refresh()
  f.bugs.updateEditingValue('B', 'CompleteUserID', 2)
  await submit(f)
  expect(f.http.saves).toHaveLength(0)
})
it('clears the redundant name when the selected identity is cleared', async () => {
  const f = await open()
  f.bugs.updateEditingValue('B', 'CompleteUserID', '')
  await submit(f)
  expect(f.http.records['Bugs']?.[0]).toMatchObject({CompleteUserID: '', CompleteUserName: ''})
})
it('preserves an unchanged historical handler without requiring a new option row', async () => {
  const f = await open(true)
  f.bugs.updateEditingValue('B', 'CompleteUserID', 'U1')
  f.bugs.updateEditingValue('B', 'Title', 'changed')
  await submit(f)
  expect(f.http.records['Bugs']?.[0]).toMatchObject({Title: 'changed', CompleteUserName: 'original'})
})
it('restores the original name when a rejected submit is followed by reverting the handler', async () => {
  const f = await open()
  vi.spyOn(f.bugs.dataSet!, 'saveChanges').mockRejectedValueOnce(new Error('pre-save validation rejected'))
  await submit(f)
  expect(f.http.saves).toHaveLength(0)
  f.bugs.updateEditingValue('B', 'CompleteUserID', 'U1')
  await submit(f)
  expect(f.http.records['Bugs']?.[0]).toMatchObject({CompleteUserID: 'U1', CompleteUserName: 'original'})
})

it('rejects an expired handler query at transport and rechecks the staged assignment before retry', async () => {
  const f = await open()
  const remove = f.http.interceptors.request.use({beforeDispatch: () => {
    f.users.queryContext = {different: 'scope'}
  }})
  try { await submit(f) } finally { remove() }
  expect(f.http.saves).toHaveLength(0)
  expect(f.bugs.hasUnconfirmedSave).toBe(false)
  expect(f.bugs.dirtyTracking.hasPendingChanges('B')).toBe(true)
  await f.reopen()
  await submit(f)
  expect(f.http.saves).toHaveLength(0)
  f.http.records['Users'] = [{rowid: 'U2', ID: 'U2', UserName: 'renamed'}]
  await f.users.refresh()
  await submit(f)
  expect(f.http.saves).toHaveLength(0)
  f.http.records['Users'] = [{rowid: 'U2', ID: 'U2', UserName: 'restricted'}]
  await f.users.refresh()
  await submit(f)
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.records['Bugs']?.[0]).toMatchObject({rowid: 'B', CompleteUserID: 'U2', CompleteUserName: 'restricted'})
})

it('does not use a new query for the same person to finish the original dispatch', async () => {
  const f = await open()
  const reads = f.http.reads.length
  const remove = f.http.interceptors.request.use({onRequest: async request => {
    if (request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') await f.users.refresh()
    return request
  }})
  try { await submit(f) } finally { remove() }
  expect(f.http.saves).toHaveLength(0)
  expect(f.bugs.hasUnconfirmedSave).toBe(false)
  expect(f.http.reads).toHaveLength(reads + 1)
  await f.reopen()
  f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '放弃本条暂存修改')!.vm.$emit('click')
  await flushPromises()
  expect(f.bugs.dirtyTracking.hasPendingChanges('B')).toBe(false)
  expect(f.bugs.rows[0]).toMatchObject({CompleteUserID: 'U1', CompleteUserName: 'original'})
  expect(f.http.saves).toHaveLength(0)
})

it('rejects a blank handler name without dispatching', async () => {
  const f = await open()
  f.http.records['Users'] = [{rowid: 'U2', ID: 'U2', UserName: '  '}]
  await f.users.refresh()
  await submit(f)
  expect(f.http.saves).toHaveLength(0)
})

it('verifies the original uncertain write without reassigning or needing the candidate again', async () => {
  const f = await open()
  f.http.failAfterWrite = true
  await submit(f)
  expect(f.bugs.hasUnconfirmedSave).toBe(true)
  expect(f.http.saves).toHaveLength(1)
  const reads = f.http.reads.length
  f.users.queryContext = {different: 'scope'}
  f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '核验原保存结果')!.vm.$emit('click')
  await flushPromises()
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.reads.slice(reads).map(entry => entry.table)).toEqual(['Bugs'])
  expect(f.wrapper.text()).toContain('未取得原保存回执')
  expect(f.wrapper.getComponent(BugDetailDialog).emitted('close')).toBeUndefined()
})

it('does not send a pending assignment after the original dialog was released', async () => {
  const f = await open()
  const remove = f.http.interceptors.request.use({beforeDispatch: () => { f.wrapper.unmount() }})
  try { await submit(f) } finally { remove() }
  expect(f.http.saves).toHaveLength(0)
  expect(f.bugs.hasUnconfirmedSave).toBe(false)
})

it.each([
  ['missing', '未读到原 BUG'],
  ['title', '回读与本次提交不一致'],
  ['name', '回读与本次提交不一致'],
  ['handler', '回读与本次提交不一致'],
  ['state', '回读与本次提交不一致'],
  ['hidden', '字段不可读'],
  ['offline', '读取失败'],
])('checks the original BUG after confirmation and only rereads on %s', async (mode, reason) => {
  const f = await open()
  const dialog = f.wrapper.getComponent(BugDetailDialog)
  f.bugs.updateEditingValue('B', 'Title', 'changed')
  const other = {rowid: 'OTHER', Title: 'changed', State: 'open', CompleteUserID: 'U2', CompleteUserName: 'restricted'}
  const expected = {...other, rowid: 'B'}
  const reads = f.http.reads.length
  f.http.beforeDefinitionRead = async table => {
    if (table !== 'Bugs') return
    const row = {...expected}
    if (mode === 'title') row.Title = 'bug'
    if (mode === 'name') row.CompleteUserName = 'original'
    if (mode === 'handler') row.CompleteUserID = 'U1'
    if (mode === 'state') row.State = 'closed'
    if (mode === 'hidden') f.http.hiddenFields['Bugs'] = ['Title']
    if (mode === 'offline') throw Error('offline')
    f.http.records['Bugs'] = mode === 'missing' ? [other] : [other, row]
  }
  await submit(f)
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.reads.slice(reads).map(item => item.table), f.wrapper.text()).toEqual(['Bugs'])
  expect(dialog.emitted('close')).toBeUndefined()
  expect(f.wrapper.text()).toContain('保存已确认')
  expect(f.wrapper.text()).toContain(reason)
  expect(f.bugs.rows).toHaveLength(1)
  expect(f.bugs.rows[0]?.['Title']).toBe('changed')
  delete f.http.beforeDefinitionRead
  f.http.records['Bugs'] = [other, expected]
  f.http.hiddenFields['Bugs'] = []
  const retry = f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '重新回读')!
  retry.vm.$emit('click')
  retry.vm.$emit('click')
  await flushPromises()
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.reads.slice(reads).map(item => item.table)).toEqual(['Bugs', 'Bugs'])
  expect(dialog.emitted('close')).toEqual([['saved']])
  expect(f.http.records['Bugs'][0]).toEqual(other)
})

it('finishes only after independently reading the submitted BUG and leaves another BUG alone', async () => {
  const f = await open()
  const other = {rowid: 'C', Title: 'other', State: 'open', CompleteUserID: 'U1', CompleteUserName: 'original'}
  f.http.records['Bugs']!.unshift({...other})
  const reads = f.http.reads.length
  await submit(f)
  expect(f.http.reads.slice(reads).map(entry => entry.table)).toEqual(['Bugs'])
  expect(f.wrapper.getComponent(BugDetailDialog).emitted('close'), f.wrapper.text()).toEqual([['saved']])
  expect(f.http.records['Bugs']?.[0]).toEqual(other)
})

it('rejects a late readback after the original query scope changes and refuses retry in the new scope', async () => {
  const f = await open()
  f.http.beforeDefinitionRead = async () => { f.bugs.queryContext = {different: 'scope'} }
  await submit(f)
  expect(f.wrapper.text()).toContain('查询范围已变化')
  const reads = f.http.reads.length
  f.wrapper.findAllComponents(RendererButton).find(button => button.props('label') === '重新回读')!.vm.$emit('click')
  await flushPromises()
  expect(f.http.reads).toHaveLength(reads)
  expect(f.http.saves).toHaveLength(1)
  expect(f.wrapper.getComponent(BugDetailDialog).emitted('close')).toBeUndefined()
})

it('closes without a readback or submission for an unchanged BUG', async () => {
  const f = await open()
  const reads = f.http.reads.length
  f.bugs.updateEditingValue('B', 'CompleteUserID', 'U1')
  await submit(f)
  expect(f.http.saves).toHaveLength(0)
  expect(f.http.reads).toHaveLength(reads)
  expect(f.wrapper.getComponent(BugDetailDialog).emitted('close')).toEqual([['cancelled']])
})

it.each(['hidden', 'duplicate', 'changed', 'stale'])('rejects a directory action without its original BUG identity (%s)', async fault => {
  const {wrapper, click, bugs, http} = await openDirectory()
  if (fault === 'hidden') {
    const access = bugs.fieldAccess.bind(bugs)
    vi.spyOn(bugs, 'fieldAccess').mockImplementation((row, field) => field === 'rowid'
      ? {...access(row, field), read: 'invisible'} : access(row, field))
  }
  if (fault === 'duplicate') bugs.rows[0]!['rowid'] = 'B2'
  if (fault === 'changed') bugs.rows[1]!['rowid'] = 'B3'
  if (fault === 'stale') bugs.queryContext = {other: 'scope'}
  await click()
  await flushPromises()
  expect(wrapper.findComponent(BugDetailDialog).exists()).toBe(false)
  expect(wrapper.text()).toContain('请重新查询')
  expect(http.saves).toHaveLength(0)
})

it.each(['partial', 'dispatch', 'padded', 'blank', 'duplicate'])('does not dispatch a BUG assignment without an exact complete candidate (%s)', async fault => {
  const f = await open()
  if (fault === 'padded' || fault === 'blank') {
    const id = fault === 'blank' ? ' ' : ' U2 '
    f.http.records['Users']![0]!['ID'] = id
    await f.users.refresh()
    f.bugs.updateEditingValue('B', 'CompleteUserID', id)
  }
  if (fault === 'duplicate') {
    f.http.records['Users']!.push({rowid: 'U3', ID: 'U2', UserName: 'restricted'})
    await f.users.refresh()
  }
  if (fault === 'partial') vi.spyOn(f.users, 'isCompleteResult').mockReturnValue(false)
  const remove = f.http.interceptors.request.use({beforeDispatch: () => {
    if (fault === 'dispatch') vi.spyOn(f.users, 'isCompleteResult').mockReturnValue(false)
  }})
  try {await submit(f)} finally {remove()}
  expect(f.http.saves).toHaveLength(0)
  expect(f.bugs.hasUnconfirmedSave).toBe(false)
  expect(f.http.records['Bugs']![0]!['CompleteUserID']).toBe('U1')
})

it('reopens a staged BUG through the same directory without losing its pending change', async () => {
  const {wrapper, bugs, click, http} = await openDirectory()
  bugs.updateEditingValue('B2', 'Title', '暂存修改')
  await bugs.applyEditingRows(['B2'])
  await flushPromises()
  expect(bugs.dirtyTracking.isDirty('B2')).toBe(true)
  expect(bugs.dirtyTracking.getOriginal('B2')?.['Title']).toBe('另一个BUG')
  bugs.captureReadResult()()
  expect(bugs.fieldAccess(bugs.rows[1]!, 'rowid').read).toBe('visible')
  await vi.waitFor(() => expect(wrapper.text()).toContain('暂存修改'))
  await click()
  await flushPromises()
  expect(wrapper.getComponent(BugDetailDialog).props('recordId')).toBe('B2')
  expect(bugs.rows[1]?.['Title']).toBe('暂存修改')
  expect(http.saves).toHaveLength(0)
})

it('does not let a stale action open a new result with the same BUG key', async () => {
  const {wrapper, bugs, click, http} = await openDirectory()
  const old = bugs.rows[1]!
  await bugs.refresh()
  expect(bugs.rows[1]).not.toBe(old)
  const host = wrapper.getComponent(SparkPageRenderer).props('host')!
  await host.invoke('bugs.detail', old, new AbortController().signal)
  await flushPromises()
  expect(wrapper.findComponent(BugDetailDialog).exists()).toBe(false)
  expect(wrapper.text()).toContain('请重新查询')
  await click()
  await flushPromises()
  expect(wrapper.getComponent(BugDetailDialog).props('recordId')).toBe('B2')
  expect(http.saves).toHaveLength(0)
})

it.each(['duplicate', 'hidden'])('rejects an invalid BUG target at the dispatch boundary (%s)', async fault => {
  const f = await open()
  const remove = f.http.interceptors.request.use({beforeDispatch: () => {
    if (fault === 'duplicate') f.bugs.rows.push({...f.bugs.rows[0]!, _pk: 'OTHER'})
    else {
      const access = f.bugs.fieldAccess.bind(f.bugs)
      vi.spyOn(f.bugs, 'fieldAccess').mockImplementation((row, field) => field === 'rowid'
        ? {...access(row, field), read: 'masked'} : access(row, field))
    }
  }})
  try {await submit(f)} finally {remove()}
  expect(f.http.saves).toHaveLength(0)
  expect(f.bugs.hasUnconfirmedSave).toBe(false)
})

async function closeConfirmedBug() {
  const f = await openDirectory()
  const button = (label: string) => f.wrapper.findAllComponents(RendererButton).find(item => item.props('label') === label)
  await f.click()
  await flushPromises()
  f.bugs.updateEditingValue('B2', 'Title', '本次修改')
  f.http.beforeDefinitionRead = async table => {
    if (table === 'Base_Bug_Info') throw Error('offline')
  }
  button('保存')!.vm.$emit('click')
  await flushPromises()
  expect(f.http.saves).toHaveLength(1)
  expect(document.body.textContent).toContain('保存已确认')
  expect(document.body.textContent).toContain('原 BUG 读取失败')
  button('关闭')!.vm.$emit('click')
  await flushPromises()
  delete f.http.beforeDefinitionRead
  expect(f.wrapper.findComponent(BugDetailDialog).exists()).toBe(false)
  expect(f.wrapper.text()).toContain('保存已确认')
  return {...f, button}
}

it('resumes the confirmed BUG after closing, never resubmits and clears only after exact readback', async () => {
  const f = await closeConfirmedBug()
  const reads = f.http.reads.length
  await f.click()
  await flushPromises()
  expect(f.button('保存')).toBeUndefined()
  expect(f.http.reads).toHaveLength(reads)
  const saved = f.http.records['Base_Bug_Info']![1]!
  saved['Title'] = '其他值'
  const retry = f.button('继续回读')!
  retry.vm.$emit('click')
  retry.vm.$emit('click')
  await flushPromises()
  expect(f.wrapper.text()).toContain('回读与本次提交不一致')
  expect(f.http.reads).toHaveLength(reads + 1)
  saved['Title'] = '本次修改'
  f.button('继续回读')!.vm.$emit('click')
  await flushPromises()
  expect(f.http.reads).toHaveLength(reads + 2)
  expect(f.button('继续回读')).toBeUndefined()
  expect(f.wrapper.text()).toContain('原 BUG 回读一致')
  expect(f.http.saves).toHaveLength(1)
  expect(f.http.records['Base_Bug_Info']![0]!['Title']).toBe('原BUG')
})

it.each(['before', 'during'])('keeps a confirmed BUG unresolved across a scope change %s retry', async when => {
  const f = await closeConfirmedBug()
  const reads = f.http.reads.length
  const change = () => { f.bugs.queryContext = {other: 'scope'} }
  if (when === 'before') change()
  else f.http.beforeDefinitionRead = async () => change()
  f.button('继续回读')!.vm.$emit('click')
  await flushPromises()
  expect(f.wrapper.text()).toContain('查询范围已变化')
  expect(f.wrapper.text()).not.toContain('原 BUG 回读一致')
  expect(f.http.reads).toHaveLength(reads + (when === 'before' ? 0 : 1))
  expect(f.http.saves).toHaveLength(1)
})

it('keeps two confirmed BUGs separate and resolves only the selected submission', async () => {
  const f = await closeConfirmedBug()
  await f.button('详情')!.trigger('click')
  await flushPromises()
  expect(f.wrapper.getComponent(BugDetailDialog).props('recordId')).toBe('B1')
  f.bugs.updateEditingValue('B1', 'Title', '另一笔')
  f.http.beforeDefinitionRead = async () => {throw Error('offline')}
  f.button('保存')!.vm.$emit('click')
  await flushPromises()
  f.button('关闭')!.vm.$emit('click')
  await flushPromises()
  delete f.http.beforeDefinitionRead
  const pending = () => f.wrapper.findAllComponents(RendererButton).filter(item => item.props('label') === '继续回读')
  expect(pending()).toHaveLength(2)
  expect(f.wrapper.text()).toContain('待核对记录 1')
  expect(f.wrapper.text()).toContain('待核对记录 2')
  f.http.records['Base_Bug_Info']![1]!['Title'] = '差异'
  pending()[1]!.vm.$emit('click')
  await flushPromises()
  expect(pending()).toHaveLength(1)
  expect(f.wrapper.text()).toContain('待核对记录 1')
  expect(f.wrapper.text()).not.toContain('待核对记录 2')
  pending()[0]!.vm.$emit('click')
  await flushPromises()
  expect(f.wrapper.text()).toContain('回读与本次提交不一致')
  expect(f.http.saves).toHaveLength(2)
})

it('guides a direct successful save back to a fresh list query', async () => {
  const f = await openDirectory()
  await f.click()
  await flushPromises()
  f.bugs.updateEditingValue('B2', 'Title', '正常修改')
  f.wrapper.findAllComponents(RendererButton).find(item => item.props('label') === '保存')!.vm.$emit('click')
  await flushPromises()
  expect(f.wrapper.text()).toContain('请先点击列表“查询”')
  expect(f.wrapper.findComponent(BugDetailDialog).exists()).toBe(false)
  expect(f.http.saves).toHaveLength(1)
})

it('opens the same BUG after matching the confirmed readback', async () => {
  const f = await closeConfirmedBug()
  f.button('继续回读')!.vm.$emit('click')
  await flushPromises()
  expect(f.wrapper.text()).toContain('原 BUG 回读一致')
  await f.click()
  await flushPromises()
  expect(f.wrapper.findComponent(BugDetailDialog).exists()).toBe(false)
  expect(f.wrapper.text()).toContain('请重新查询')
  await f.wrapper.findAll('button').find(button => button.text() === '查询')!.trigger('click')
  await flushPromises()
  await f.click()
  await flushPromises()
  expect(f.wrapper.findComponent(BugDetailDialog).exists(), f.wrapper.text()).toBe(true)
  expect(f.wrapper.getComponent(BugDetailDialog).props('recordId')).toBe('B2')
  expect(f.http.saves).toHaveLength(1)
})

it('keeps original BUG readback independent of directory pagination', async () => {
  const f = await closeConfirmedBug()
  f.bugs.pageSize = 30
  f.bugs.page = 2
  f.button('继续回读')!.vm.$emit('click')
  await flushPromises()
  expect(f.wrapper.text()).toContain('原 BUG 回读一致')
  expect(f.bugs.page).toBe(2)
  expect(f.http.saves).toHaveLength(1)
})

it('reads the original BUG after a new directory filter without replacing the filtered rows', async () => {
  const f = await closeConfirmedBug()
  await f.bugs.executeFilter({field: 'Title', operator: 'eq', value: '原BUG'}, true)
  expect(f.bugs.rows.map(row => row['rowid'])).toEqual(['B1'])
  f.button('继续回读')!.vm.$emit('click')
  await flushPromises()
  expect(f.wrapper.text()).toContain('原 BUG 回读一致')
  expect(f.bugs.rows.map(row => row['rowid'])).toEqual(['B1'])
  expect(f.http.saves).toHaveLength(1)
})

it('keeps a lost BUG receipt distinct from verified field values through retry and dialog close', async () => {
  const f = await openDirectory()
  const button = (label: string) => f.wrapper.findAllComponents(RendererButton).find(item => item.props('label') === label)
  await f.click()
  await flushPromises()
  f.bugs.updateEditingValue('B2', 'Title', '回执中断前的修改')
  f.http.failAfterWrite = true
  button('保存')!.vm.$emit('click')
  await vi.waitFor(() => expect(f.bugs.hasUnconfirmedSave).toBe(true))
  await flushPromises()
  expect(document.body.textContent).toContain('保存结果未知')
  expect(button('保存')).toBeUndefined()
  const reads = f.http.reads.length
  f.http.beforeDefinitionRead = async () => {throw Error('读取暂不可用')}
  button('核验原保存结果')!.vm.$emit('click')
  await flushPromises()
  expect(f.bugs.hasUnconfirmedSave).toBe(true)
  expect(document.body.textContent).toContain('保存结果未知')
  delete f.http.beforeDefinitionRead
  const verify = button('核验原保存结果')!
  verify.vm.$emit('click')
  verify.vm.$emit('click')
  await flushPromises()
  expect(document.body.textContent).toContain('未取得原保存回执')
  expect(button('重新回读')).toBeUndefined()
  button('关闭')!.vm.$emit('click')
  await flushPromises()
  expect(f.wrapper.findComponent(BugDetailDialog).exists()).toBe(false)
  expect(f.wrapper.text()).toContain('未取得原保存回执')
  expect(f.wrapper.text()).not.toContain('原 BUG 回读一致')
  expect(button('继续回读')).toBeUndefined()
  expect(f.http.reads.slice(reads).map(item => item.table)).toEqual(['Base_Bug_Info','Base_Bug_Info'])
  expect(f.http.saves).toHaveLength(1)
})
