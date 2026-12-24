import {afterEach, describe, expect, it, vi} from 'vitest'
import {config, flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, shallowRef} from 'vue'
import ElementPlus, {ElSelect, ElTable, ElTableColumn} from 'element-plus'
import {DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import {FieldColor, FieldHtmlEditor, FieldIcon, FieldSelect, RendererTable, Spark, PAGE_RUNTIME, DATA_ROW, useSparkComponent} from '@spark-appworks/spark-component'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {DataSpaceQueryContext} from '@spark-appworks/spark-data'
import {DataSpaceQueryTable} from '@spark-appworks/spark-data'

const originalStubs = config.global.stubs, cleanups: Array<() => void> = []
afterEach(() => {cleanups.splice(0).reverse().forEach(fn => fn()); config.global.stubs = originalStubs; vi.unstubAllGlobals()})

async function fixture(onChange?: () => Promise<void>) {
  const stubs = {...config.global.stubs}
  for (const name of ['el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[name]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  const ds = DataSet.fromJson({scenarioId: 'S', dataSetName: 'S', tables: {
    Items: {modelBinding: {modelId: 'M', modelName: 'Items'}, columns: [
      {name: 'id', type: 'string', isPrimaryKey: true}, {name: 'rule', type: 'string'},
    ], views: {default: {commitMode: 'staged'}, other: {commitMode: 'staged'}}},
    Rules: {resourceType: 'static-data', columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      views: {default: {valueField: 'id', labelField: 'name', rows: [{id: 'one', name: '规则一'}, {id: 'two', name: '规则二'}]}}},
  }})
  const source = new DataSpaceQueryTable({scenarioId: 'S', metaName: 'Items'})
  for (const viewId of ['default', 'other']) {
    const view = ds.getView('Items', viewId)!
    view.bindQueryExecutor({executeQuery: async () => new DataSpaceQueryContext({identity: source.identity, scope: 'q', readScope: () => 'q',
      snapshot: source.applyResult({Result: {primaryKeyField: 'id', data: {Items: [
        {id: 'a', rule: 'one', lingma_sys_params: {r: [], e: ['rule'], h: [], m: [], d: false}},
        {id: 'b', rule: 'two', lingma_sys_params: {r: [], e: ['rule'], h: [], m: [], d: false}},
        {id: 'denied', rule: 'one', lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}},
        {id: 'hidden', rule: 'one', lingma_sys_params: {r: [], e: ['rule'], h: ['rule'], m: [], d: false}},
        {id: 'masked', rule: 'one', lingma_sys_params: {r: [], e: [], h: [], m: ['rule'], d: false}},
      ], Count: 5}}})})})
    await view.refresh(); view.setCurrentRowById('a')
  }
  const runtime = new PageRuntime({pageId: 'select-test', scenarioIds: ['S'], loadScenario: async () => ds})
  await runtime.load(); cleanups.push(() => runtime.dispose())
  const registry = Spark.createRegistry(); registry.register({type: 'r-select', component: FieldSelect})
  const binding = shallowRef<DataViewKey>('S@Items@default'), readonly = shallowRef(false), locked = shallowRef(''), showControl = shallowRef(true), doubleClick = shallowRef(false)
  const extra = shallowRef<Record<string, unknown>>({})
  const Host = defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type: 'select-test'})
    sparkProvide(PAGE_RUNTIME, runtime); sparkProvide(DATA_ROW, {id: 'OUTER', rule: 'one'})
    return () => h(RendererTable, {dataViewKey: binding.value, autoColumns: false, showPagination: false, showDataViewMeta: false,
      children: [{type: 'r-select', props: {dataViewKey: binding.value, field: 'rule', label: '规则', showCellControl: showControl.value,
        editOnDblclick: doubleClick.value, optionDataViewKey: 'S@Rules@default', readonly: readonly.value,
        cellReadonly: (row: Readonly<Record<string, unknown>>) => row['id'] === locked.value, onChange, ...extra.value}}]})
  }})
  const wrapper = mount(Host, {attachTo: document.body, global: {plugins: [ElementPlus, Spark.createPlugin({registry})],
    components: {'el-table': ElTable, 'el-table-column': ElTableColumn}, stubs: {'el-table': ElTable, 'el-table-column': ElTableColumn}}})
  cleanups.push(() => wrapper.unmount()); await flushPromises()
  return {wrapper, view: ds.getView('Items')!, other: ds.getView('Items', 'other')!, binding, readonly, locked, showControl, doubleClick, extra}
}

describe('standard select table cells', () => {
  it('writes the cell row without moving the pointer, keeps native storage and cancels through its DataView', async () => {
    const {wrapper, view} = await fixture()
    const selects = wrapper.findAllComponents(ElSelect)
    expect(selects.map(select => select.props('modelValue'))).toEqual(['one', 'two', 'one'])
    expect(selects[1]!.text()).toContain('规则二')
    selects[1]!.vm.$emit('update:modelValue', 'one'); await flushPromises()
    expect(view.getEditingPatch('b')).toEqual({rule: 'one'})
    expect(view.currentRow?.['id']).toBe('a')
    expect(view.hasEditingChanges('a')).toBe(false)
    expect(view.rows[1]?.['rule']).toBe('two')
    view.discardEditingRows(); await flushPromises()
    expect(selects[1]!.props('modelValue')).toBe('two')
  })

  it('uses row and field permissions plus additional readonly restrictions without exposing hidden or masked values', async () => {
    const {wrapper, view, locked, readonly} = await fixture(), rows = wrapper.findAll('tbody tr')
    expect(rows[2]!.getComponent(ElSelect).props('disabled')).toBe(true)
    expect(rows[3]!.findComponent(ElSelect).exists()).toBe(false)
    expect(rows[4]!.findComponent(ElSelect).exists()).toBe(false)
    expect(rows[4]!.text()).not.toContain('规则一')
    locked.value = 'b'; await flushPromises()
    expect(rows[1]!.getComponent(ElSelect).props('disabled')).toBe(true)
    rows[1]!.getComponent(ElSelect).vm.$emit('update:modelValue', 'one'); await flushPromises()
    expect(view.hasEditingChanges()).toBe(false)
    readonly.value = true; await flushPromises()
    expect(rows[0]!.getComponent(ElSelect).props('disabled')).toBe(true)
  })

  it.each(['view', 'readonly', 'reload'] as const)('rejects an awaited cell write after %s changes', async change => {
    let release!: () => void
    const pending = new Promise<void>(resolve => {release = resolve})
    const {wrapper, view, other, binding, readonly} = await fixture(() => pending)
    wrapper.findAllComponents(ElSelect)[1]!.vm.$emit('update:modelValue', 'one')
    await flushPromises()
    if (change === 'view') binding.value = 'S@Items@other'
    else if (change === 'readonly') readonly.value = true
    else await view.refresh()
    await flushPromises(); release(); await flushPromises()
    expect(view.hasEditingChanges()).toBe(false); expect(other.hasEditingChanges()).toBe(false)
  })

  it('preserves text and double-click modes unless direct controls are requested', async () => {
    const {wrapper, showControl, doubleClick} = await fixture()
    showControl.value = false; await flushPromises()
    expect(wrapper.findAllComponents(FieldSelect)[0]!.props('showCellControl')).toBe(false)
    expect(wrapper.findAllComponents(ElSelect)).toHaveLength(0)
    expect(wrapper.findAll('tbody tr')[0]!.text()).toContain('规则一')
    doubleClick.value = true; await flushPromises()
    await wrapper.findAll('tbody tr')[0]!.get('.field-table-cell').trigger('dblclick'); await flushPromises()
    expect(wrapper.findAllComponents(ElSelect)).toHaveLength(1)
    showControl.value = true; await flushPromises()
    expect(wrapper.findAllComponents(ElSelect)).toHaveLength(3)
  })

  it('shows readonly cells as value-typed tags with a permitted same-row title, never for masked values', async () => {
    const {wrapper, showControl, extra} = await fixture()
    showControl.value = false
    extra.value = {valueTagTypes: {one: 'success'}, cellTitleField: 'id'}
    await flushPromises()
    const rows = wrapper.findAll('tbody tr')
    const tag = (index: number) => rows[index]!.find('.el-tag-global-stub')
    expect(tag(0).attributes('type')).toBe('success')
    expect(tag(0).text()).toBe('规则一')
    expect(tag(0).attributes('title')).toBe('a')
    expect(tag(1).attributes('type')).toBe('info')
    expect(tag(4).exists()).toBe(false)
    expect(rows[4]!.text()).not.toContain('规则一')
    extra.value = {cellTitleField: 'rule'}
    await flushPromises()
    expect(rows[0]!.find('.el-tag-global-stub').exists()).toBe(false)
    expect(rows[0]!.find('.field-table-value').attributes('title')).toBe('one')
    expect(rows[4]!.find('.field-table-value').attributes('title')).toBeUndefined()
  })
})

it('projects text, icons, colors and select hints from the authorized fields on every read', async () => {
  const stubs = {...config.global.stubs}
  for (const name of ['el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[name]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  const fields = ['note', 'icon', 'color', 'metadata']
  const ds = DataSet.fromJson({scenarioId: 'S', dataSetName: 'S', tables: {
    Items: {modelBinding: {modelId: 'M', modelName: 'Items'}, columns: [
      {name: 'id', type: 'string', isPrimaryKey: true}, ...fields.map(name => ({name, type: 'string'})),
    ], views: {default: {autoLoad: false}}},
  }})
  const source = new DataSpaceQueryTable({scenarioId: 'S', metaName: 'Items'})
  const view = ds.getView('Items')!
  let mode = 'visible'
  view.bindQueryExecutor({executeQuery: async () => new DataSpaceQueryContext({identity: source.identity, scope: 'q', readScope: () => 'q',
    snapshot: source.applyResult({Result: {primaryKeyField: 'id', data: {Items: [
      {id: 'K', note: '<b>Title text</b>', icon: 'star-icon', color: '#123456', metadata: '{"status":"ok","other":"sibling"}',
        lingma_sys_params: {r: [], e: [], h: mode === 'hidden' ? fields : [], m: mode === 'masked' ? fields : [], d: false}},
    ], Count: 1}}})})})
  const runtime = new PageRuntime({pageId: 'cell-display', scenarioIds: ['S'], loadScenario: async () => ds})
  await runtime.load()
  cleanups.push(() => runtime.dispose())
  const host = defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type: 'cell-display'})
    sparkProvide(PAGE_RUNTIME, runtime)
    return () => h(RendererTable, {dataViewKey: 'S@Items@default' as DataViewKey, autoColumns: false, showPagination: false, showDataViewMeta: false},
      {default: () => [
        h(FieldHtmlEditor, {field: 'note'}), h(FieldIcon, {field: 'icon'}), h(FieldColor, {field: 'color'}),
        h(FieldSelect, {field: 'metadata', valuePath: ['status'], cellTitleField: 'metadata',
          options: [{value: 'ok', label: 'Ready'}], valueTagTypes: {ok: 'success'}}),
      ]})
  }})
  const wrapper = mount(host, {global: {plugins: [ElementPlus, Spark.createPlugin()],
    stubs: {'el-table': ElTable, 'el-table-column': ElTableColumn}}})
  cleanups.push(() => wrapper.unmount())
  for (mode of ['visible', 'masked', 'hidden', 'visible']) {
    await view.refresh()
    await flushPromises()
    const row = wrapper.get('tbody tr')
    expect.soft(row.html()).not.toContain('sibling')
    if (mode === 'visible') {
      expect.soft(row.get('.html-editor-text').text()).toBe('Title text')
      expect.soft(row.find('.star-icon').exists()).toBe(true)
      expect.soft(row.get('.color-chip').attributes('style')).toContain('rgb(18, 52, 86)')
      expect.soft(row.get('.el-tag-global-stub').attributes('title')).toBe('ok')
      expect.soft(row.get('.el-tag-global-stub').attributes('type')).toBe('success')
    } else {
      expect.soft(row.html()).not.toMatch(/Title text|star-icon|123456|18, 52, 86|Ready/u)
      expect.soft(row.find('.color-chip').exists()).toBe(false)
      expect.soft(row.text()).toBe(mode === 'masked' ? '••••'.repeat(4) : '')
    }
  }
  expect(view.hasEditingChanges()).toBe(false)
})
