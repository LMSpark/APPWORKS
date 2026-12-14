import {config as testConfig, mount, flushPromises} from '@vue/test-utils'
import {defineComponent, h, markRaw} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {afterEach, expect, it, vi} from 'vitest'
import {DataSpaceQueryContext, DataSpaceQueryTable, SparkData, type SparkNode} from '@spark-appworks/spark-data'
import {PageRuntime, PageTool} from '@spark-appworks/spark-project-model'
import {
  FieldText, PAGE_HOST_COMMAND, PAGE_RUNTIME, RendererForm, RendererDetail, RendererList,
  Spark, SparkPageRenderer, registerAllRenderers, useSparkComponent,
} from '@spark-appworks/spark-component'

// 使用内含校验器的官方发行包，避免 Node 直载分包时的 CJS 构造器差异。
const {default: ElementPlus, ElForm, ElFormItem} = await vi.importActual<typeof import('element-plus')>('element-plus/dist/index.full.mjs')
const originalStubs = testConfig.global.stubs
afterEach(() => {testConfig.global.stubs = originalStubs})
const dataViewKey = 'orders@Ticket@default'
const field = {field: 'title', label: '标题'}
const action: SparkNode = {type: 'r-button', props: {
  action: 'host-command', command: 'ticket.open', label: '查看', input: {key: {$rowKey: true}},
}}
const formProps = {dataViewKey, autoColumns: false, showDataViewMeta: false}
const listProps = {dataViewKey, showDataViewMeta: false}

/** 两次调用只复用定义与键名。每次装配自己的查询结果、草稿和宿主回调。 */
async function openPage(kind: 'config' | 'vue') {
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
  const query = new DataSpaceQueryContext({identity: table.identity, scope: kind, readScope: () => kind,
    snapshot: table.applyResult({Result: {primaryKeyField: 'id', data: {Items: items, Count: items.length}}}),
  })
  view.bindQueryExecutor({executeQuery: async () => query})
  const tool = new PageTool({pageId: kind})
  if (kind === 'config') {
    tool.hydrateFileText('rule.json', JSON.stringify([
      {type: 'r-form', props: formProps, children: [{type: 'r-text', props: field}]},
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
      h(RendererForm, formProps, {default: () => h(FieldText, field)}),
      h(RendererDetail, formProps, {default: () => h(FieldText, field)}),
      h(RendererList, {...listProps, children: [action]}),
    ])
  }})
  const wrapper = mount(Host, {global: {plugins: [ElementPlus, Spark.createPlugin(), router]}})
  await flushPromises()
  return {view, invoke, wrapper, close() {wrapper.unmount(); runtime.dispose()}}
}

it('keeps validation, edit permissions and clicked row identity across config and Vue pages', async () => {
  const stubs = {...testConfig.global.stubs}
  for (const name of ['el-button', 'el-input', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[name]
  testConfig.global.stubs = stubs
  registerAllRenderers()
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
