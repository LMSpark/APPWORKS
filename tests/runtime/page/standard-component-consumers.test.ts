import {config as testConfig, mount, flushPromises} from '@vue/test-utils'
import {defineComponent, h, markRaw} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {afterEach, expect, it, vi} from 'vitest'
import {DataSpaceQueryContext, DataSpaceQueryTable, SparkData, type DataViewKey, type SparkNode} from '@spark-appworks/spark-data'
import {PageRuntime, PageTool} from '@spark-appworks/spark-project-model'
import {
  FieldText, PAGE_HOST_COMMAND, PAGE_RUNTIME, RendererForm, RendererDetail, RendererList,
  Spark, SparkPageRenderer, registerAllRenderers, useSparkComponent,
} from '@spark-appworks/spark-component'

// 使用内含校验器的官方发行包，避免 Node 直载分包时的 CJS 构造器差异。
const {default: ElementPlus, ElForm, ElFormItem} = await vi.importActual<typeof import('element-plus')>('element-plus/dist/index.full.mjs')
const originalStubs = testConfig.global.stubs
afterEach(() => {testConfig.global.stubs = originalStubs})
const dataViewKey: DataViewKey = 'orders@Ticket@default'
const field = {field: 'title', label: '标题'}
const action: SparkNode = {type: 'r-button', props: {
  action: 'host-command', command: 'ticket.open', label: '查看', input: {key: {$rowKey: true}},
}}
const formProps = {dataViewKey, autoColumns: false, showDataViewMeta: false}
const listProps = {dataViewKey, showDataViewMeta: false}

/** 两次调用只复用定义与键名。每次装配自己的查询结果、草稿和宿主回调。 */
async function openPage(kind: 'config' | 'vue', nativeProps: Record<string, unknown> = {}) {
  const ds = SparkData.createDataSet({dataSetName: 'Orders', scenarioId: 'orders', tables: {
    Ticket: {tableName: 'Ticket', modelBinding: {modelId: 'M', modelName: 'Ticket'},
      columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'title', type: 'string'}],
      views: {default: {autoLoad: false, commitMode: 'staged'}},
    },
  }})
  const view = ds.getView('Ticket')!
  const table = new DataSpaceQueryTable({scenarioId: 'orders', metaName: 'Ticket'})
  const items = [
    {id: 'K', title: kind, lingma_sys_params: {r: ['title'], e: ['title'], h: [], m: [], d: false}},
    {id: 'R', title: '只读', lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}},
  ]
  const query = () => new DataSpaceQueryContext({identity: table.identity, scope: kind, readScope: () => kind,
    snapshot: table.applyResult({Result: {primaryKeyField: 'id', data: {Items: items, Count: items.length}}}),
  })
  const executeQuery = vi.fn(async () => query())
  view.bindQueryExecutor({executeQuery})
  const tool = new PageTool({pageId: kind})
  if (kind === 'config') {
    tool.hydrateFileText('rule.json', JSON.stringify([
      {type: 'r-form', props: {...formProps, formProps: nativeProps}, children: [{type: 'r-text', props: field}]},
      {type: 'r-detail', props: formProps, children: [{type: 'r-text', props: field}]},
      {type: 'r-list', props: listProps, children: [action]},
    ]))
    tool.markLoaded()
  }
  const runtime = markRaw(new PageRuntime({...(kind === 'config' ? {tool} : {pageId: kind}),
    scenarioIds: ['orders'], loadScenario: async () => ds}))
  await runtime.load()
  await view.loadFromServer()
  view.setCurrentRowById('K')
  const invoke = vi.fn(async () => ({}))
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/', component: defineComponent({render: () => null})}]})
  await router.push('/')
  const Host = defineComponent({setup() {
    if (kind === 'config') return () => h(SparkPageRenderer, {pageRuntime: runtime,
      routeSnapshot: {path: '/', fullPath: '/', name: 'orders', params: {}, query: {}, hash: ''},
      host: {runtime, assertCurrent: () => {}, invoke}})
    const {sparkProvide} = useSparkComponent({type: 'order-host'})
    sparkProvide(PAGE_RUNTIME, runtime)
    sparkProvide(PAGE_HOST_COMMAND, invoke)
    return () => h('div', [
      h(RendererForm, {...formProps, formProps: nativeProps}, {default: () => h(FieldText, field)}),
      h(RendererDetail, formProps, {default: () => h(FieldText, field)}),
      h(RendererList, {...listProps, children: [action]}),
    ])
  }})
  const wrapper = mount(Host, {global: {plugins: [ElementPlus, Spark.createPlugin(), router]}})
  await flushPromises()
  return {view, invoke, wrapper, executeQuery, items, close() {wrapper.unmount(); runtime.dispose()}}
}

function installRenderers() {
  const stubs = {...testConfig.global.stubs}
  for (const name of ['el-button', 'el-input', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[name]
  testConfig.global.stubs = stubs
  registerAllRenderers()
}

it.each(['config', 'vue'] as const)('removes refused values and list actions until a new read on %s', async kind => {
  installRenderers()
  const {view, invoke, wrapper, executeQuery, items, close} = await openPage(kind)
  try {
    const values = () => wrapper.findAll<HTMLInputElement>('form input').map(input => input.element.value)
    const detail = () => wrapper.getComponent(RendererDetail).text()
    const buttons = () => wrapper.findAll('.renderer-list-cell button')
    expect(values()).toContain(kind)
    expect(detail()).toContain(kind)
    expect(buttons()).toHaveLength(2)
    for (const failure of [Object.assign(Error('读取拒绝'), {code: 403}), Error('重试失败')]) {
      executeQuery.mockRejectedValueOnce(failure)
      await view.refresh()
      await flushPromises()
      expect(view.loadingError).toBe(failure)
      expect.soft(values()).not.toContain(kind)
      expect.soft(detail()).not.toContain(kind)
      expect.soft(buttons()).toHaveLength(0)
      expect(invoke).not.toHaveBeenCalled()
    }
    items[0]!.title = '恢复工单'
    await view.refresh()
    view.setCurrentRowById('K')
    await flushPromises()
    expect(values()).toContain('恢复工单')
    expect(detail()).toContain('恢复工单')
    await buttons()[0]!.trigger('click')
    await flushPromises()
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke.mock.calls[0]?.slice(0, 2)).toEqual(['ticket.open', {key: 'K'}])
  } finally {close()}
})

it('keeps validation, edit permissions and clicked row identity across config and Vue pages', async () => {
  installRenderers()
  const config = await openPage('config')
  try {
    const vue = await openPage('vue')
    try {
      for (const page of [config, vue]) {
        const {view, invoke, wrapper} = page
        const input = () => wrapper.get<HTMLInputElement>('form input')
        const initial = page === config ? 'config' : 'vue'
        expect(input().element.value).toBe(initial)
        await input().setValue('')
        await flushPromises()
        expect(input().element.disabled).toBe(false)
        expect(view.getEditingRow('K')?.['title']).toBe('')
        expect(wrapper.getComponent(ElForm).props('model')?.['title']).toBe('')
        expect(view.fieldAccess(view.currentRow, 'title').required, initial).toBe(true)
        expect(wrapper.getComponent(ElFormItem).props('prop')).toBe('title')
        expect(wrapper.getComponent(ElFormItem).props('rules')).toEqual(expect.arrayContaining([expect.objectContaining({required: true})]))
        const form = wrapper.getComponent(ElForm).vm
        expect(form.fields).toHaveLength(1)
        expect(form.fields[0]?.fieldValue).toBe('')
        await expect(form.fields[0]!.validate('blur')).rejects.toHaveProperty('title')
        await expect(form.validate()).rejects.toHaveProperty('title')
        await input().setValue(`${initial}-draft`)
        await flushPromises()
        expect(view.getEditingRow('K')?.['title']).toBe(`${initial}-draft`)
        await expect(form.validate()).resolves.toBe(true)
        expect(wrapper.getComponent(RendererDetail).text()).toContain(`${initial}-draft`)
        expect(view.rows[0]?.['title']).toBe(initial)
        if (page === config) expect(vue.view.hasEditingChanges()).toBe(false)
        view.setCurrentRowById('R')
        await flushPromises()
        expect(input().element.disabled).toBe(true)
        expect(input().element.value).toBe('只读')
        expect(wrapper.getComponent(RendererDetail).text()).toContain('只读')
        wrapper.getComponent({name: 'ElInput'}).vm.$emit('update:modelValue', '拒写')
        await flushPromises()
        expect(view.getEditingRow('R')?.['title']).toBe('只读')
        expect(view.currentRow?.['id']).toBe('R')
        await wrapper.get('.renderer-list-cell button').trigger('click')
        await flushPromises()
        expect(invoke).toHaveBeenCalledTimes(1)
        expect(invoke.mock.calls[0]?.slice(0, 2)).toEqual(['ticket.open', {key: 'K'}])
      }
    } finally {vue.close()}
    expect(config.view.getEditingRow('K')?.['title']).toBe('config-draft')
    expect(config.invoke).toHaveBeenCalledTimes(1)
  } finally {config.close()}
})

it.each(['config', 'vue'] as const)('isolates validation feedback while retaining the original draft on %s', async kind => {
  installRenderers()
  const {view, wrapper, close, invoke} = await openPage(kind)
  try {
    const form = () => wrapper.getComponent(ElForm).vm
    const originalInput = wrapper.get('form input').element
    const input = () => wrapper.get<HTMLInputElement>('form input')
    await input().setValue('')
    await flushPromises()
    await expect(form().validate()).rejects.toHaveProperty('title')
    await flushPromises()
    expect(wrapper.find('form .is-error').exists()).toBe(true)
    expect(input().element).toBe(originalInput)
    view.setCurrentRowById('R')
    await flushPromises()
    expect(input().element.disabled).toBe(true)
    expect(input().element.value).toBe('只读')
    expect(wrapper.find('form .is-error').exists()).toBe(false)
    expect(view.getEditingPatch('K')).toEqual({title: ''})
    await expect(form().validate()).resolves.toBe(true)
    view.setCurrentRowById('K')
    await flushPromises()
    expect(input().element.value).toBe('')
    await expect(form().validate()).rejects.toHaveProperty('title')
    expect(invoke).not.toHaveBeenCalled()
  } finally {close()}
})
it.each(['config', 'vue'] as const)('replaces validation and write state on a same-key query on %s', async kind => {
  installRenderers()
  const {view, wrapper, items, close} = await openPage(kind)
  try {
    const reload = async () => {
      await view.refresh()
      view.setCurrentRowById('K')
      await flushPromises()
    }
    items[0]!.title = ''
    await reload()
    const previous = view.currentRow
    await expect(wrapper.getComponent(ElForm).vm.validate()).rejects.toHaveProperty('title')
    await flushPromises()
    expect(wrapper.find('form .is-error').exists()).toBe(true)
    items[0]!.lingma_sys_params.e = []
    items[0]!.lingma_sys_params.r = []
    items[0]!.title = '已复核'
    await reload()
    expect(view.currentRow).not.toBe(previous)
    expect(wrapper.find('form .is-error').exists()).toBe(false)
    expect(wrapper.get<HTMLInputElement>('form input').element.disabled).toBe(true)
    wrapper.getComponent({name: 'ElInput'}).vm.$emit('update:modelValue', '过期输入')
    await flushPromises()
    expect(view.hasEditingChanges()).toBe(false)
    expect(wrapper.getComponent(RendererDetail).text()).toContain('已复核')
  } finally {close()}
})
it.each([
  ['config', false], ['vue', false], ['config', true], ['vue', true],
] as const)('keeps a pending title error on its original row on %s (forwarded key %s)', async (kind, fixedKey) => {
  installRenderers()
  const {view, wrapper, close} = await openPage(kind, fixedKey ? {key: 'fixed'} : {})
  try {
    await wrapper.get('form input').setValue('')
    await flushPromises()
    const original = wrapper.getComponent(ElForm).vm.fields[0]!
    const pending = expect(original.validate('blur')).rejects.toHaveProperty('title')
    expect(original.validateState).toBe('validating')
    view.setCurrentRowById('R')
    await pending
    await flushPromises()
    expect(wrapper.getComponent(ElForm).vm.fields[0]).not.toBe(original)
    expect(wrapper.find('form .is-error').exists()).toBe(false)
    expect(wrapper.get<HTMLInputElement>('form input').element.value).toBe('只读')
    expect(view.getEditingPatch('K')).toEqual({title: ''})
  } finally {close()}
})
it.each(['config', 'vue'] as const)('keeps native validation on the actual editing row despite forwarded form props on %s', async kind => {
  installRenderers()
  const model = {id: 'K', title: 'unrelated'}
  const {view, wrapper, close, invoke} = await openPage(kind, {model, labelWidth: '136px'})
  try {
    const form = () => wrapper.getComponent(ElForm)
    expect(form().props('labelWidth')).toBe('136px')
    await wrapper.get('form input').setValue('')
    await flushPromises()
    expect(view.getEditingPatch('K')).toEqual({title: ''})
    expect(form().props('model')?.['title']).toBe('')
    await expect(form().vm.validate()).rejects.toHaveProperty('title')
    view.setCurrentRowById('R')
    await flushPromises()
    expect(form().props('model')?.['title']).toBe('只读')
    expect(wrapper.get<HTMLInputElement>('form input').element.disabled).toBe(true)
    await expect(form().vm.validate()).resolves.toBe(true)
    expect(model).toEqual({id: 'K', title: 'unrelated'})
    expect(invoke).not.toHaveBeenCalled()
  } finally {close()}
})
