import {afterEach, describe, expect, it, vi} from 'vitest'
import {config, DOMWrapper, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h, ref} from 'vue'
import ElementPlus, {ElOption, ElSelect, ElTabs} from 'element-plus'
import {SparkData,DataViewOptionCatalog,bindDataSetReadonlyCommandQuery, type DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {PAGE_RUNTIME, RendererForm, Spark, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'

const wrappers: VueWrapper[] = [], runtimes: PageRuntime[] = [], originalStubs = {...config.global.stubs}
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  runtimes.splice(0).forEach(runtime => runtime.dispose())
  config.global.stubs = originalStubs
})

async function fixture(value: string | number = 'first', selection = false, inherited=false) {
  registerAllRenderers()
  const dataSet = SparkData.fromJson({scenarioId: 'S', dataSetName: 'Selection', tables: {
    Inputs: {resourceType: 'static-data', columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'choice', type: 'string'}],
      views: {default: {commitMode: 'staged', rows: [{id: 'a', choice: value}, {id: 'b', choice: 'second'}]}}},
    Choices: {resourceType: 'static-data', columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'title', type: 'string'}, {name:'disabled',type:'boolean'}],
      views: {
        default: {valueField: 'id', labelField: 'title', rows: [{id: 'first', title: '第一项'}, {id: 'second', title: '第二项'}]},
        alternate: {valueField: 'id', labelField: 'title', rows: [{id: 'first', title: '另一项'}, {id: 'second', title: '另一第二项'}]},
      }},
  }})
  const peer = SparkData.fromJson({scenarioId: 'PEER', dataSetName: 'Peer', tables: {
    Choices: {resourceType: 'static-data', columns: [{name: 'id', type: 'string', isPrimaryKey: true},
      {name: 'title', type: 'string'}, {name: 'disabled', type: 'boolean'}],
      views: {default: {valueField: 'id', labelField: 'title', rows: [{id: 'second', title: '跨空间候选'}]}}},
  }})
  const runtime = new PageRuntime({pageId: 'select-lifecycle', scenarioIds: ['S', 'PEER'], mainScenarioId: 'S',
    loadScenario: async id => id === 'PEER' ? peer : dataSet})
  await runtime.load(); runtimes.push(runtime)
  const view = dataSet.getView('Inputs')!, choices = dataSet.getView('Choices')!, readonly = ref(false), disabled = ref(false)
  const selectionKey = ref<DataViewKey>('S@Choices@default'), optionKey = ref<DataViewKey>('S@Choices@default')
  const formKey=ref<DataViewKey>(inherited?'S@Choices@default':'S@Inputs@default')
  const tabs = ref(false), allowCreate=ref(false),filterable=ref(true),staticOptions=ref<unknown[]>(),optionValueTrim=ref(false), optionValueField = ref<string>()
  const onChange = ref<((...args: unknown[]) => unknown) | undefined>()
  view.setCurrentRowById('a')
  const stubs = {...originalStubs}
  for (const name of ['SparkComponentRenderer', 'spark-component-renderer', 'el-table', 'el-table-column']) delete stubs[name]
  config.global.stubs = stubs
  const wrapper = mount(defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type: 'select-lifecycle'})
    sparkProvide(PAGE_RUNTIME, runtime)
    return () => h(RendererForm, {dataViewKey: formKey.value, formProps: {disabled: disabled.value}, children: [{type: 'r-select', props: {
      ...(selection ? {...(inherited?{}:{dataViewKey: selectionKey.value}), dataMember: 'value'} : {field: 'choice'}),
      ...(staticOptions.value?{options:staticOptions.value}:{optionDataViewKey:optionKey.value}), optionDisabledField:'disabled', filterable: filterable.value, allowCreate:allowCreate.value, readonly: readonly.value,
      ...(optionValueTrim.value ? {optionValueTrim: true, optionValueField: 'id'} : {optionValueField: optionValueField.value}),
      ...(tabs.value ? {presentation: 'tabs'} : {}), onChange: onChange.value,
    }}]})
  }}), {global: {stubs: {transition: false}, plugins: [ElementPlus, Spark.createPlugin()]}})
  wrappers.push(wrapper); await flushPromises()
  return {wrapper, view, choices, peer, readonly, disabled, selectionKey, optionKey, onChange,formKey,dataSet,allowCreate,filterable,staticOptions,optionValueTrim,optionValueField,tabs}
}

describe('FieldSelect native option lifecycle', () => {
  it.each(['source', 'target'])('checks the original %s when confirming a cross-space choice', async mode => {
    const f = await fixture()
    f.optionKey.value = 'PEER@Choices@default'
    let current = true
    const guarded = mode === 'source' ? f.peer : f.dataSet
    guarded.bindFormalQueryGuard(() => {if (!current) throw Error('retired')})
    f.onChange.value = async () => {await Promise.resolve(); current = false}
    await flushPromises()
    const select = f.wrapper.getComponent(ElSelect)
    expect(select.props('disabled')).toBe(false)
    select.vm.$emit('update:modelValue', 'second')
    await flushPromises()
    expect(current).toBe(false)
    expect(f.view.hasEditingChanges()).toBe(false)
    expect(f.peer.getView('Choices')!.hasEditingChanges()).toBe(false)
  })

  it.each([false, true])('rejects a displayed option after publication retirement, record mode %s', async selection => {
    const f = await fixture('first', selection)
    const onChange = vi.fn()
    f.onChange.value = onChange
    await flushPromises()
    const control = f.wrapper.getComponent(ElSelect)
    const original = f.choices.currentRow
    f.dataSet.bindFormalQueryGuard(() => {throw Error('retired')})
    control.vm.$emit('update:modelValue', 'second')
    await flushPromises()
    expect(onChange).not.toHaveBeenCalled()
    expect(f.view.hasEditingChanges()).toBe(false)
    expect(f.choices.currentRow).toBe(original)
    expect(f.choices.getSelectedValues()).toEqual([])
  })

  it.each([false, true])('rechecks a pending option before applying it, record mode %s', async selection => {
    const f = await fixture('first', selection)
    let current = true
    f.dataSet.bindFormalQueryGuard(() => {if (!current) throw Error('retired')})
    const original = f.choices.currentRow
    f.onChange.value = async () => {await Promise.resolve(); current = false}
    await flushPromises()
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'second')
    await flushPromises()
    expect(current).toBe(false)
    expect(f.view.hasEditingChanges()).toBe(false)
    expect(f.choices.currentRow).toBe(original)
    expect(f.choices.getSelectedValues()).toEqual([])
  })

  it('keeps trimmed options inside the original query proof after its source expires', async () => {
    const f = await fixture(), table = f.choices.dataTable!
    let scope = 'original'
    table.resourceType = 'logical-view'; table.resourceId = 'choices'
    f.choices.queryConfig = {pagination: 'none'}
    bindDataSetReadonlyCommandQuery(f.choices, {resource: {resourceType: 'logical-view', resourceId: 'choices'}, guard: () => {},
      captureQueryInputs: () => {const original = scope; return () => {if (scope !== original) throw Error('original choice scope expired')}},
      loadRows: async () => [{id: ' first ', title: '原选项'}]})
    await f.choices.refresh(); f.optionValueTrim.value = true; await flushPromises()
    expect(f.wrapper.getComponent(ElSelect).props('disabled')).toBe(false)
    const apply = f.wrapper.getComponent(ElSelect).vm.$.vnode.props?.['onUpdate:modelValue']
    scope = 'next'; f.choices.queryConfig = {pagination: 'none', fields: ['id', 'title']}; await flushPromises()
    expect(f.wrapper.getComponent(ElSelect).props('disabled')).toBe(true)
    expect(f.wrapper.text()).not.toContain('原选项')
    if (typeof apply !== 'function') throw Error('Missing select callback')
    await apply('first'); await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false)
  })
  it('keeps new selections writable after appending a sibling while invalidating the previous callback',async()=>{
    const f=await fixture(),oldApply=f.wrapper.getComponent(ElSelect).vm.$.vnode.props?.['onUpdate:modelValue'],row=f.view.currentRow
    f.view.appendRow({id:'c',choice:'first'});await flushPromises()
    expect(f.view.currentRow).toBe(row)
    if(typeof oldApply!=='function')throw Error('Missing select callback')
    await oldApply('second');await flushPromises();expect(f.view.hasEditingChanges()).toBe(false)
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','second');await flushPromises()
    expect(f.view.getEditingRow('a')?.['choice']).toBe('second')
    expect(f.view.rows.find(item=>item['id']==='c')?.['choice']).toBe('first')
  })
  it('refreshes the control callback after a row event with unchanged current-row identity while rejecting its previous callback',async()=>{
    const f=await fixture(),oldApply=f.wrapper.getComponent(ElSelect).vm.$.vnode.props?.['onUpdate:modelValue']
    const row=f.view.currentRow
    f.view.replaceRows(f.view.rows)
    await flushPromises()
    expect(f.view.currentRow).toBe(row)
    if(typeof oldApply!=='function')throw Error('Missing select callback')
    await oldApply('second');await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false)
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','second');await flushPromises()
    expect(f.view.getEditingRow('a')?.['choice']).toBe('second')
    expect(f.view.rows[0]?.['choice']).toBe('first')
  })
  it('rebinds an inherited selection when its form switches to a derived option view',async()=>{
    const f=await fixture('first',true,true),catalog=new DataViewOptionCatalog(f.dataSet)
    catalog.replace([{value:'first',label:'第一项'},{value:'second',label:'第二项'}])
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','second');await flushPromises()
    expect(f.choices.getSelectedValues()).toEqual(['second'])
    f.formKey.value=catalog.dataViewKey;await flushPromises()
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','first');await flushPromises()
    expect(f.choices.getSelectedValues()).toEqual(['second'])
    expect(catalog.view.getSelectedValues()).toEqual(['first'])
    catalog.dispose()
  })
  it('uses the latest field change handler after its parent updates the interaction target', async () => {
    const f=await fixture(), first=vi.fn(), second=vi.fn()
    f.onChange.value=first;await flushPromises()
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','second');await flushPromises()
    expect(first).toHaveBeenCalledTimes(1)
    f.view.setCurrentRowById('b');f.onChange.value=second;await flushPromises()
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','first');await flushPromises()
    expect(second).toHaveBeenCalledTimes(1);expect(first).toHaveBeenCalledTimes(1)
    expect(f.view.getEditingRow('b')?.['choice']).toBe('first')
  })
  it('selects and clears view members without editing records, and respects readonly', async () => {
    const f = await fixture('first', true), select = f.wrapper.getComponent(ElSelect)
    expect(select.props('disabled')).toBe(false)
    select.vm.$emit('update:modelValue', 'second'); await flushPromises()
    expect(f.choices.getSelectedValues()).toEqual(['second'])
    expect(f.choices.currentRow?.['id']).toBe('second')
    expect(select.props('modelValue')).toBe('second')
    expect(f.choices.hasEditingChanges()).toBe(false)
    f.readonly.value = true; await flushPromises()
    expect(select.props('disabled')).toBe(true)
    select.vm.$emit('update:modelValue', 'first'); await flushPromises()
    expect(f.choices.getSelectedValues()).toEqual(['second'])
    f.readonly.value = false; await flushPromises()
    select.vm.$emit('update:modelValue', ''); await flushPromises()
    expect(f.choices.getSelectedValues()).toEqual([])
    expect(f.choices.currentRow).toBeNull()
  })

  it('rejects a delayed selection after the bound view changes', async () => {
    const f = await fixture('first', true), select = f.wrapper.getComponent(ElSelect)
    let release!: () => void
    f.onChange.value = () => new Promise<void>(resolve => {release = resolve})
    await flushPromises()
    select.vm.$emit('update:modelValue', 'second'); await flushPromises()
    expect(f.choices.getSelectedValues()).toEqual([])
    f.selectionKey.value = 'S@Inputs@default'; await flushPromises()
    release(); await flushPromises()
    expect(f.choices.getSelectedValues()).toEqual([])
    expect(f.view.getSelectedValues()).toEqual([])
  })

  it('filters candidates without editing the bound DataView until an option is selected', async () => {
    const f=await fixture(),select=f.wrapper.getComponent(ElSelect),documentRoot=new DOMWrapper(document.body)
    const dropdownId=select.get('input').attributes('aria-controls')!
    await select.get('.el-select__wrapper').trigger('click');await flushPromises()
    await select.get('input').setValue('第二');await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false)
    expect(f.view.rows[0]?.['choice']).toBe('first')
    const visibleOptions=documentRoot.get(`#${dropdownId}`).findAll('[role="option"]').filter(option=>option.isVisible())
    expect(visibleOptions.map(option=>option.text())).toEqual(['第二项'])
    await visibleOptions[0]!.trigger('click');await flushPromises()
    expect(f.view.getEditingRow('a')?.['choice']).toBe('second')
    expect(f.view.rows[0]?.['choice']).toBe('first')
  })

  it('only trims opted-in option values, preserves their types and never edits their source rows', async () => {
    const f = await fixture(), select = f.wrapper.getComponent(ElSelect)
    f.choices.replaceRows([
      {id: ' first ', title: '第一项'},
      {id: ' second ', title: '第二项'},
      {id: '   ', title: '空白项'},
      {id: 0, title: '数字零'},
    ])
    await flushPromises()
    await select.get('.el-select__wrapper').trigger('click'); await flushPromises()
    expect(select.findAllComponents(ElOption).map(option => option.props('value')))
      .toEqual([' first ', ' second ', '   ', 0])
    f.optionValueTrim.value = true; await flushPromises()
    expect(select.findAllComponents(ElOption).map(option => option.props('value')))
      .toEqual(['first', 'second', 0])
    expect(f.choices.rows.map(row => row['id'])).toEqual([' first ', ' second ', '   ', 0])
    select.vm.$emit('update:modelValue', 'second'); await flushPromises()
    expect(f.view.getEditingRow('a')?.['choice']).toBe('second')
    expect(f.choices.hasEditingChanges()).toBe(false)
  })

  it('rejects a pending selection when option normalization changes and changes back', async () => {
    const f = await fixture()
    f.optionValueTrim.value = true
    let started = false, release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    f.onChange.value = async () => {started = true; await pending}
    await flushPromises()
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'second'); await flushPromises()
    expect(started).toBe(true)
    f.optionValueTrim.value = false; await flushPromises()
    f.optionValueTrim.value = true; await flushPromises()
    release(); await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false)
    expect(f.choices.hasEditingChanges()).toBe(false)
  })

  it('rejects a pending normalized selection after the option view changes and changes back', async () => {
    const f = await fixture()
    f.optionValueTrim.value = true
    let started = false, release = () => {}
    const pending = new Promise<void>(resolve => {release = resolve})
    f.onChange.value = async () => {started = true; await pending}
    await flushPromises()
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'second'); await flushPromises()
    expect(started).toBe(true)
    f.optionKey.value = 'S@Choices@alternate'; await flushPromises()
    f.optionKey.value = 'S@Choices@default'; await flushPromises()
    release(); await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false)
    expect(f.choices.hasEditingChanges()).toBe(false)
  })

  it('opens options on demand and edits, clears and cancels through the bound DataView', async () => {
    const f = await fixture(), select = f.wrapper.getComponent(ElSelect), documentRoot = new DOMWrapper(document.body)
    const dropdownId = select.get('input').attributes('aria-controls')!
    expect(select.text()).toContain('第一项')
    expect(documentRoot.find(`#${dropdownId}`).exists()).toBe(false)
    await select.get('.el-select__wrapper').trigger('click'); await flushPromises()
    const options = documentRoot.get(`#${dropdownId}`).findAll('[role="option"]')
    expect(options.map(option => option.text())).toEqual(['第一项', '第二项'])
    await options[1]!.trigger('click'); await flushPromises()
    expect(f.view.getEditingRow('a')?.['choice']).toBe('second')
    expect(f.view.rows[0]?.['choice']).toBe('first')
    expect(select.text()).toContain('第二项')
    await vi.waitFor(() => expect(documentRoot.find(`#${dropdownId}`).exists()).toBe(false))
    await select.trigger('mouseenter'); await flushPromises()
    await select.get('.el-select__clear').trigger('click'); await flushPromises()
    expect(f.view.getEditingRow('a')?.['choice']).toBe('')
    f.view.discardEditingRows(['a']); await flushPromises()
    expect(select.text()).toContain('第一项')
    expect(f.view.hasEditingChanges()).toBe(false)
  })

  it('uses current option-view labels before opening and forgets a removed cached label without changing the field', async () => {
    const f = await fixture(), select = f.wrapper.getComponent(ElSelect), documentRoot = new DOMWrapper(document.body)
    const dropdownId = select.get('input').attributes('aria-controls')!
    f.choices.replaceRows([{id: 'first', title: '更新标题'}, {id: 'second', title: '第二项'}]); await flushPromises()
    expect(select.text()).toContain('更新标题')
    expect(documentRoot.find(`#${dropdownId}`).exists()).toBe(false)
    await select.get('.el-select__wrapper').trigger('click'); await flushPromises()
    await select.get('input').trigger('keydown', {code: 'Escape', key: 'Escape'}); await flushPromises()
    await vi.waitFor(() => expect(documentRoot.find(`#${dropdownId}`).exists()).toBe(false))
    f.choices.replaceRows([{id: 'second', title: '第二项'}]); await flushPromises()
    expect(select.text()).toContain('first')
    expect(select.text()).not.toContain('更新标题')
    expect(f.view.rows[0]?.['choice']).toBe('first')
    expect(f.view.hasEditingChanges()).toBe(false)
  })

  it.each([0, '0'])('matches the typed value %j without substituting an option or moving the current row', async value => {
    const f = await fixture(value), select = f.wrapper.getComponent(ElSelect)
    f.choices.replaceRows([{id: '0', title: '文本零'}]); await flushPromises()
    expect(select.text()).toContain(typeof value === 'string' ? '文本零' : '0')
    if (typeof value === 'number') expect(select.text()).not.toContain('文本零')
    expect(f.view.rows[0]?.['choice']).toBe(value)
    f.view.setCurrentRowById('b'); await flushPromises()
    expect(select.props('modelValue')).toBe('second')
    f.readonly.value = true; await flushPromises()
    expect(select.props('disabled')).toBe(true)
    select.vm.$emit('update:modelValue', '0'); await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false)
  })
  it('creates only a bound text value through an explicit searchable control without changing the option view',async()=>{
    const f=await fixture();f.allowCreate.value=true;await flushPromises()
    const select=f.wrapper.getComponent(ElSelect);expect(select.props('allowCreate')).toBe(true)
    select.vm.$emit('update:modelValue','generated');await flushPromises()
    expect(f.view.getEditingRow('a')?.['choice']).toBe('generated')
    expect(f.view.rows[0]?.['choice']).toBe('first')
    expect(f.choices.rows).toHaveLength(2);expect(f.choices.hasEditingChanges()).toBe(false)
    f.view.discardEditingRows(['a']);await flushPromises()
    expect(f.wrapper.getComponent(ElSelect).props('modelValue')).toBe('first')
  })
  it('does not expose creation for a record selector or non-searchable field',async()=>{
    const field=await fixture();field.allowCreate.value=true;field.filterable.value=false;await flushPromises()
    expect(field.wrapper.getComponent(ElSelect).props('allowCreate')).toBe(false)
    const selection=await fixture('first',true);selection.allowCreate.value=true;await flushPromises()
    expect(selection.wrapper.getComponent(ElSelect).props('allowCreate')).toBe(false)
    selection.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','generated');await flushPromises()
    expect(selection.choices.rows).toHaveLength(2);expect(selection.choices.getSelectedValues()).toEqual([])
  })
  it('cannot create a disabled candidate by typing the same value',async()=>{
    const f=await fixture();f.allowCreate.value=true
    f.choices.replaceRows([{id:'first',title:'第一项'},{id:'blocked',title:'禁用项',disabled:true}]);await flushPromises()
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','blocked');await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false)
  })
  it('does not apply a late create event from the previous target row popup',async()=>{
    const f=await fixture();f.allowCreate.value=true;await flushPromises()
    const old=f.wrapper.getComponent(ElSelect)
    old.vm.$emit('visible-change',true);await flushPromises()
    f.view.setCurrentRowById('b');await flushPromises()
    old.vm.$emit('update:modelValue','generated');await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false)
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','current');await flushPromises()
    expect(f.view.getEditingRow('b')?.['choice']).toBe('current')
  })

  it.each(['disabled','allowCreate','filterable','allowCycle','filterCycle'])('rejects a custom input invalidated during async onChange by %s',async kind=>{
    const f=await fixture();f.allowCreate.value=true;f.staticOptions.value=[{value:'first',label:'第一项'}]
    let started=false,release=()=>{};const barrier=new Promise<void>(resolve=>{release=resolve})
    f.onChange.value=async()=>{started=true;await barrier};await flushPromises()
    f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue','generated');await flushPromises();expect(started).toBe(true)
    if(kind==='disabled')f.staticOptions.value=[{value:'first',label:'第一项'},{value:'generated',label:'已禁用',disabled:true}]
    else if(kind==='allowCreate')f.allowCreate.value=false
    else if(kind==='allowCycle'){f.allowCreate.value=false;await flushPromises();f.allowCreate.value=true}
    else if(kind==='filterCycle'){f.filterable.value=false;await flushPromises();f.filterable.value=true}
    else f.filterable.value=false
    await flushPromises();release();await flushPromises()
    expect(f.view.hasEditingChanges()).toBe(false);expect(f.view.rows[0]?.['choice']).toBe('first')
  })

})

it.each(['missing', 'disabled', 'unmatched'])('rejects %s record selection before page dispatch', async mode => {
  const f = await fixture('first', true)
  const changed = vi.fn()
  f.onChange.value = changed
  if (mode === 'unmatched') f.selectionKey.value = 'PEER@Choices@default'
  if (mode === 'disabled') f.staticOptions.value = [{label: '第一项', value: 'first', disabled: true}]
  await flushPromises()
  f.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', mode === 'missing' ? 'gone' : 'first')
  await flushPromises()
  expect(changed).not.toHaveBeenCalled()
  expect(f.choices.getSelectedValues()).toEqual([])
  expect(f.peer.getView('Choices')!.getSelectedValues()).toEqual([])
})

it.each([false, true])('retires only the rebound page choice after an option source round trip, record mode %s', async selection => {
  const first = await fixture('first', selection), second = await fixture('first', selection)
  const original = first.choices.currentRow
  let release!: () => void
  const pending = new Promise<void>(resolve => {release = resolve})
  const started = vi.fn(() => pending)
  first.onChange.value = second.onChange.value = started
  await flushPromises()
  for (const page of [first, second]) page.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'second')
  await flushPromises()
  expect(started).toHaveBeenCalledTimes(2)
  first.optionKey.value = 'PEER@Choices@default'
  await flushPromises()
  first.optionKey.value = 'S@Choices@default'
  await flushPromises()
  release()
  await flushPromises()
  expect(first.view.hasEditingChanges()).toBe(false)
  expect(first.choices.getSelectedValues()).toEqual([])
  expect(first.choices.currentRow).toBe(original)
  expect(first.peer.getView('Choices')!.getSelectedValues()).toEqual([])
  expect(second.choices.getSelectedValues()).toEqual(selection ? ['second'] : [])
  expect(second.view.getEditingPatch('a')).toEqual(selection ? undefined : {choice: 'second'})
  first.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'second')
  await flushPromises()
  expect(first.choices.getSelectedValues()).toEqual(selection ? ['second'] : [])
  expect(first.view.getEditingPatch('a')).toEqual(selection ? undefined : {choice: 'second'})
})

it('rejects the original field choice when the option value mapping changes back', async () => {
  const page = await fixture()
  let release!: () => void
  page.onChange.value = () => new Promise<void>(resolve => {release = resolve})
  await flushPromises()
  page.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'second')
  await flushPromises()
  page.optionValueField.value = 'title'
  await flushPromises()
  page.optionValueField.value = undefined
  await flushPromises()
  release()
  await flushPromises()
  expect(page.view.hasEditingChanges()).toBe(false)
})

it.each([false, true])('keeps a newer clear after a delayed choice completes, record mode %s', async selection => {
  const page = await fixture('first', selection)
  if (selection) {
    page.choices.setCurrentRowById('first')
    page.choices.setSelectedRows([page.choices.currentRow!])
  }
  let release!: () => void
  const pending = new Promise<void>(resolve => {release = resolve})
  const changed = vi.fn(async (value: unknown) => {if (value === 'second') await pending})
  page.onChange.value = changed
  await flushPromises()
  const choose = async (value: string) => {
    page.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', value)
    await flushPromises()
  }
  await choose('second')
  await choose('')
  expect(changed.mock.calls.map(([value]) => value)).toEqual(['second', ''])
  const checkClear = () => {
    expect(page.view.getEditingPatch('a')).toEqual(selection ? undefined : {choice: ''})
    expect(page.choices.getSelectedValues()).toEqual([])
    if (selection) expect(page.choices.currentRow).toBeNull()
  }
  checkClear()
  release()
  await flushPromises()
  checkClear()
})

it.each([
  ['readonly', false], ['readonly', true], ['disabled', false], ['disabled', true],
] as const)('retires a choice across a %s cycle and accepts a new choice, record mode %s', async (lock, selection) => {
  const page = await fixture('first', selection)
  let release!: () => void
  const pending = new Promise<void>(resolve => {release = resolve})
  const change = vi.fn(() => pending)
  page.onChange.value = change
  await flushPromises()
  const choose = async () => {
    page.wrapper.getComponent(ElSelect).vm.$emit('update:modelValue', 'second')
    await flushPromises()
  }
  await choose()
  page[lock].value = true
  await flushPromises()
  await choose()
  expect(change).toHaveBeenCalledTimes(1)
  page[lock].value = false
  await flushPromises()
  release()
  await flushPromises()
  expect(page.view.hasEditingChanges()).toBe(false)
  expect(page.choices.getSelectedValues()).toEqual([])
  await choose()
  expect(change).toHaveBeenCalledTimes(2)
  expect(page.view.getEditingPatch('a')).toEqual(selection ? undefined : {choice: 'second'})
  expect(page.choices.getSelectedValues()).toEqual(selection ? ['second'] : [])
})

it.each([false, true])('rejects a retired tab listener after an option view round trip, record mode %s', async selection => {
  const f = await fixture('first', selection)
  const change = vi.fn()
  f.tabs.value = true
  f.onChange.value = change
  await flushPromises()
  const old = f.wrapper.getComponent(ElTabs).vm.$.vnode.props?.['onUpdate:modelValue']
  if (typeof old !== 'function') throw Error('Missing tab callback')
  f.optionKey.value = 'S@Choices@alternate'
  await flushPromises()
  f.optionKey.value = 'S@Choices@default'
  await flushPromises()
  await old('second')
  await flushPromises()
  expect(change).not.toHaveBeenCalled()
  expect(f.view.hasEditingChanges()).toBe(false)
  expect(f.choices.getSelectedValues()).toEqual([])
  f.wrapper.getComponent(ElTabs).vm.$emit('update:modelValue', 'second')
  await flushPromises()
  expect(change).toHaveBeenCalledTimes(1)
  if (selection) {
    expect(f.choices.getSelectedValues()).toEqual(['second'])
    expect(f.choices.currentRow?.['id']).toBe('second')
  } else expect(f.view.getEditingRow('a')?.['choice']).toBe('second')
})

it.each(['missing', 'disabled'])('rejects a %s field option before page dispatch and still allows clear', async mode => {
  const f = await fixture()
  const change = vi.fn()
  f.onChange.value = change
  f.staticOptions.value = [{label:'第一项',value:'first'}, {label:'禁用项',value:'blocked',disabled:true}]
  await flushPromises()
  const control = f.wrapper.getComponent(ElSelect)
  control.vm.$emit('update:modelValue', mode === 'missing' ? 'gone' : 'blocked')
  await flushPromises()
  expect(change).not.toHaveBeenCalled()
  expect(f.view.hasEditingChanges()).toBe(false)
  control.vm.$emit('update:modelValue', '')
  await flushPromises()
  expect(change).toHaveBeenCalledTimes(1)
  expect(f.view.getEditingRow('a')?.['choice']).toBe('')
})

it.each([false, true])('retires pending tab selection when the presentation changes back, record mode %s', async selection => {
  const f = await fixture('first', selection)
  f.tabs.value = true
  let release!: () => void
  const pending = new Promise<void>(resolve => {release = resolve})
  const change = vi.fn(() => pending)
  f.onChange.value = change
  await flushPromises()
  f.wrapper.getComponent(ElTabs).vm.$emit('update:modelValue', 'second')
  await flushPromises()
  expect(change).toHaveBeenCalledTimes(1)
  f.tabs.value = false
  await flushPromises()
  f.tabs.value = true
  await flushPromises()
  release()
  await flushPromises()
  expect(f.view.hasEditingChanges()).toBe(false)
  expect(f.choices.getSelectedValues()).toEqual([])
})
