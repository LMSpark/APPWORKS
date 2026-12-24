import {afterEach, describe, expect, it, onTestFinished} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h, ref, type VNode} from 'vue'
import ElementPlus, {ElInput, ElInputNumber, ElSelect, ElSwitch} from 'element-plus'
import {SparkData, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {FieldNumber, FieldSelect, FieldSwitch, FieldText, Spark, PAGE_RUNTIME, RendererForm, RendererDetail, RendererTable, useSparkComponent} from '@spark-appworks/spark-component'

const wrappers: VueWrapper[] = [], runtimes: PageRuntime[] = []
afterEach(() => {wrappers.splice(0).forEach(w => w.unmount()); runtimes.splice(0).forEach(r => r.dispose())})

async function fixture(cfg: unknown, children: () => VNode[], includeReaders = false) {
  const ds = SparkData.fromJson({scenarioId: 'S', dataSetName: 'S', tables: {Ent: {resourceType: 'static-data',
    columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'cfg', type: 'string'}],
    views: {default: {commitMode: 'staged', rows: [{id: 'a', cfg}]}}}}})
  const runtime = new PageRuntime({pageId: 'member-test', scenarioIds: ['S'], loadScenario: async () => ds})
  await runtime.load(); runtimes.push(runtime)
  const view: DataView = ds.getView('Ent')!
  view.setCurrentRowById('a')
  const wrapper = mount(defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type: 'member-test'}); sparkProvide(PAGE_RUNTIME, runtime)
    const props = {dataViewKey: 'S@Ent@default' as DataViewKey, autoColumns: false, showDataViewMeta: false}
    return () => includeReaders ? h('section', [h(RendererForm, props, children), h(RendererDetail, props, children),
      h(RendererTable, {...props, showPagination: false}, children)]) : h(RendererForm, props, children)
  }}), {global: {plugins: [ElementPlus, Spark.createPlugin()]}})
  wrappers.push(wrapper); await flushPromises()
  return {wrapper, view}
}
const editedConfig = (view: DataView) => JSON.parse(String(view.getEditingRow('a')?.['cfg']))

describe('standard field valuePath members', () => {
  it.each(['switch', 'return', 'whole', 'format cycle', 'equivalent'])('checks the original member after async change: %s', async mode => {
    const path = ref(['title']), format = ref<'text' | 'native'>('text')
    let finish!: () => void, started = false
    const pending = new Promise<void>(resolve => {finish = resolve})
    const updates: string[] = []
    const {wrapper, view} = await fixture('{"title":"old","note":"keep"}', () => [
      h(FieldText, {field: 'cfg', valuePath: path.value, valueFormat: format.value,
        onChange: async () => {started = true; await pending},
        'onUpdate:modelValue': (value: string) => updates.push(value)}),
    ])
    wrapper.getComponent(ElInput).vm.$emit('update:modelValue', 'new')
    await flushPromises()
    expect(started).toBe(true)
    if (mode === 'format cycle') format.value = 'native'
    else path.value = mode === 'equivalent' ? ['title'] : mode === 'whole' ? [] : ['note']
    await flushPromises()
    if (mode === 'return') path.value = ['title']
    if (mode === 'format cycle') format.value = 'text'
    await flushPromises()
    finish()
    await flushPromises()
    if (mode === 'equivalent') {
      expect(updates).toEqual(['new'])
      expect(editedConfig(view)).toEqual({title: 'new', note: 'keep'})
    } else {
      expect(updates).toEqual([])
      expect(view.hasEditingChanges()).toBe(false)
    }
  })

  it('releases a creatable select popup after an in-place member switch and accepts the new target', async () => {
    const path = ref(['left'])
    const options = [{label: 'A', value: 'a'}, {label: 'B', value: 'b'}]
    const {wrapper, view} = await fixture('{"left":"a","right":"a"}', () => [
      h(FieldSelect, {field: 'cfg', valuePath: path.value, options, allowCreate: true, filterable: true}),
    ])
    const old = wrapper.getComponent(ElSelect)
    old.vm.$emit('visible-change', true)
    await flushPromises()
    path.value[0] = 'right'
    await flushPromises()
    old.vm.$emit('update:modelValue', 'b')
    await flushPromises()
    expect(view.hasEditingChanges()).toBe(false)
    wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'b')
    await flushPromises()
    expect(editedConfig(view)).toEqual({left: 'a', right: 'b'})
  })

  it('reads and writes text, number, switch and select members through the source field', async () => {
    const {wrapper, view} = await fixture('{"keep":true,"title":"t","limit":3,"on":false,"mode":"a"}', () => [
      h(FieldText, {field: 'cfg', valuePath: ['title']}),
      h(FieldNumber, {field: 'cfg', valuePath: ['limit']}),
      h(FieldSwitch, {field: 'cfg', valuePath: ['on']}),
      h(FieldSelect, {field: 'cfg', valuePath: ['mode'], options: [{label: 'A', value: 'a'}, {label: 'B', value: 'b'}]}),
    ])
    expect(wrapper.getComponent(ElInput).props('modelValue')).toBe('t')
    expect(wrapper.getComponent(ElInputNumber).props('modelValue')).toBe(3)
    expect(wrapper.getComponent(ElSwitch).props('modelValue')).toBe(false)
    wrapper.getComponent(ElInput).vm.$emit('update:modelValue', 'x'); await flushPromises()
    await wrapper.getComponent(ElInputNumber).get('input').setValue('7'); await flushPromises()
    wrapper.getComponent(ElSwitch).vm.$emit('update:modelValue', true); await flushPromises()
    wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'b'); await flushPromises()
    expect(editedConfig(view)).toEqual({keep: true, title: 'x', limit: 7, on: true, mode: 'b'})
    view.discardEditingRows(['a']); await flushPromises()
    expect(wrapper.getComponent(ElInput).props('modelValue')).toBe('t')
    expect(view.hasEditingChanges()).toBe(false)
  })

  it('preserves a legacy numeric value until a user types a replacement and deletes only that member on clear', async () => {
    const {wrapper, view} = await fixture('{"limit":100,"keep":true}', () => [
      h(FieldNumber, {field: 'cfg', valuePath: ['limit'], min: 4, max: 32, placeholder: '沿用默认'}),
    ])
    const input = wrapper.getComponent(ElInputNumber).get('input')
    expect(input.attributes('placeholder')).toContain('100')
    expect(view.hasEditingChanges()).toBe(false)

    await input.setValue('32'); await flushPromises()
    expect(editedConfig(view)).toEqual({limit: 32, keep: true})
    await input.setValue(''); await flushPromises()
    expect(editedConfig(view)).toEqual({keep: true})
    expect(input.element.value).toBe('')
    expect(input.attributes('placeholder')).toBe('沿用默认')
  })

  it('keeps inherited, explicit false and explicit null distinct for a Boolean member', async () => {
    const {wrapper, view} = await fixture('{"on":null,"keep":true}', () => [
      h(FieldSwitch, {field: 'cfg', valuePath: ['on']}),
    ])
    expect(wrapper.text()).toContain('已保存空值')
    expect(view.hasEditingChanges()).toBe(false)
    const clickChoice = async (label: string) => {
      const choice = wrapper.findAll('button').find(button => button.text() === label)
      if (!choice) throw Error(`缺少策略选项 ${label}`)
      await choice.trigger('click'); await flushPromises()
    }

    await clickChoice('恢复默认')
    expect(editedConfig(view)).toEqual({keep: true})
    expect(wrapper.text()).toContain('沿用默认')
    await clickChoice('否')
    expect(editedConfig(view)).toEqual({keep: true, on: false})
    expect(wrapper.getComponent(ElSwitch).props('modelValue')).toBe(false)
  })

  it('starts an empty source from an object and blocks editing of malformed sources', async () => {
    const empty = await fixture(null, () => [h(FieldText, {field: 'cfg', valuePath: ['title']})])
    empty.wrapper.getComponent(ElInput).vm.$emit('update:modelValue', 'n'); await flushPromises()
    expect(editedConfig(empty.view)).toEqual({title: 'n'})
    const bad = await fixture('{bad', () => [h(FieldText, {field: 'cfg', valuePath: ['title']})])
    expect(bad.wrapper.findComponent(ElInput).exists() ? bad.wrapper.getComponent(ElInput).props('disabled') : true).toBe(true)
    expect(bad.wrapper.text()).toContain('DATA_FIELD_MEMBER')
    expect(bad.view.hasEditingChanges()).toBe(false)
  })
})

it('projects the bound member before fallback in detail and table while the form edits the same row', async () => {
  const original = config.global.stubs, stubs = {...original}
  delete stubs['el-table']
  delete stubs['el-table-column']
  config.global.stubs = stubs
  onTestFinished(() => {config.global.stubs = original})
  const seen: unknown[] = []
  const {wrapper, view} = await fixture('{"title":"Public","note":"Sibling"}', () => [
    h(FieldText, {field: 'cfg', valuePath: ['title'], displayFallbackFields: ['cfg', 'id'],
      displayFormatter: value => {seen.push(value); return `display(${value})`}}),
  ], true)
  const input = wrapper.getComponent(ElInput)
  expect(input.props('modelValue')).toBe('Public')
  const verify = async (text: string) => {
    await flushPromises()
    expect(wrapper.getComponent(RendererDetail).text()).toContain(`display(${text})`)
    expect(wrapper.getComponent(RendererTable).text()).toContain(`display(${text})`)
    expect(seen.every(value => !String(value).includes('Sibling'))).toBe(true)
  }
  await verify('Public')
  input.vm.$emit('update:modelValue', 'Edited')
  await verify('Edited')
  input.vm.$emit('update:modelValue', '')
  await verify('a')
  expect(editedConfig(view)).toEqual({title: '', note: 'Sibling'})
  view.discardEditingRows(['a'])
  await verify('Public')
})
