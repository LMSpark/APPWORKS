import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive } from 'vue'
import { FieldText, FieldTextarea, FieldCheckbox, FieldSlider, FieldRate, FieldColor, FieldMention, FieldNumber } from '@spark-appworks/spark-component'
import { DATA_ROW, DATA_SOURCE, SPARK_REGISTRY_KEY, Spark, useSparkComponent } from '@spark-appworks/spark-component'
import { SUBTREE_FIELD_POLICY } from '../../../../packages/spark-component/src/permission'
import { SparkData, type DataView } from '@spark-appworks/spark-data'
import { mountFieldInContext } from '../../../support/helpers/mount-field-in-context'
import { flushPromises, mount } from '@vue/test-utils'
import ElementPlus, { ElForm, ElInputNumber } from 'element-plus'
import { DataSpaceQueryTable } from '@spark-appworks/spark-data'
import { DataSpaceQueryContext } from '@spark-appworks/spark-data'
import { DataSpaceDesignApi } from '../../../../src/platform-adapters/api/platform/data-space/design/data-space-design-api'

it('reports original UTF-16 coordinates for readonly textarea text selection', async () => {
  const selections: unknown[] = []
  const wrapper = mountFieldInContext({
    component: FieldTextarea, type: 'r-textarea', model: { payload: { value: '甲\r\n😀乙' } }, fieldName: 'payload',
    componentProps: { readonly: true, valuePath: ['value'], valueFormat: 'native',
      onTextSelection: (selection: unknown) => selections.push(selection) },
    global: { plugins: [ElementPlus], stubs: { ElInput: false } },
  })
  try {
    const textarea = wrapper.get('textarea').element
    expect(textarea.readOnly).toBe(true)
    expect(textarea.disabled).toBe(false)
    expect(textarea.value).toBe('甲\n😀乙')
    textarea.setSelectionRange(2, 4)
    await wrapper.get('textarea').trigger('select')
    expect(selections).toEqual([{ start: 3, end: 5 }])
    textarea.setSelectionRange(4, 4)
    await wrapper.get('textarea').trigger('click')
    expect(selections).toEqual([{ start: 3, end: 5 }, { start: 5, end: 5 }])
  } finally { wrapper.unmount() }
})

const ElFormItemStub = defineComponent({
  props: ['label', 'prop', 'rules'],
  setup(_, { slots }) {
    return () => h('div', { class: 'el-form-item-stub' }, slots['default']?.())
  },
})

const ElInputStub = defineComponent({
  props: ['modelValue', 'disabled'],
  emits: ['update:modelValue'],
  setup(props) {
    return () => h('div', {
      class: 'el-input-stub',
      'data-value': String(props.modelValue ?? ''),
      'data-disabled': String(Boolean(props.disabled)),
    })
  },
})

const ElCheckboxStub = defineComponent({
  props: ['modelValue', 'disabled'],
  emits: ['update:modelValue'],
  setup(props, { slots }) {
    return () => h('div', {
      class: 'el-checkbox-stub',
      'data-value': String(Boolean(props.modelValue)),
      'data-disabled': String(Boolean(props.disabled)),
    }, slots['default']?.())
  },
})

const ElSliderStub = defineComponent({
  props: ['modelValue', 'min', 'max', 'step', 'disabled', 'showInput'],
  emits: ['update:modelValue'],
  setup(props) {
    return () => h('div', {
      class: 'el-slider-stub',
      'data-value': String(props.modelValue ?? ''),
      'data-min': String(props.min ?? ''),
      'data-max': String(props.max ?? ''),
    })
  },
})

const ElRateStub = defineComponent({
  props: ['modelValue', 'max', 'allowHalf', 'disabled'],
  emits: ['update:modelValue'],
  setup(props) {
    return () => h('div', {
      class: 'el-rate-stub',
      'data-value': String(props.modelValue ?? ''),
      'data-max': String(props.max ?? ''),
    })
  },
})

const ElColorPickerStub = defineComponent({
  props: ['modelValue', 'disabled'],
  emits: ['update:modelValue'],
  setup(props) {
    return () => h('div', {
      class: 'el-color-picker-stub',
      'data-value': String(props.modelValue ?? ''),
      'data-disabled': String(Boolean(props.disabled)),
    })
  },
})

const ElMentionStub = defineComponent({
  props: ['modelValue', 'options', 'prefix', 'split', 'disabled'],
  emits: ['update:model-value', 'select', 'search'],
  setup(props) {
    return () => h('div', {
      class: 'el-mention-stub',
      'data-value': String(props.modelValue ?? ''),
      'data-disabled': String(Boolean(props.disabled)),
    })
  },
})

async function createCurrentRowDataView(row: Record<string, unknown>, failOnRefresh = false,
  formalModel?: Awaited<ReturnType<DataSpaceDesignApi['readModel']>>): Promise<DataView> {
  const dataSet = SparkData.createDataSet({
    dataSetName: 'FieldBasicValueControlsDS',
    scenarioId: 'SCENE',
    tables: {
      Fields: {
        tableName: 'Fields',
        modelBinding: { modelId: 'MODEL', modelName: 'Fields' },
        columns: [
          { name: 'id', type: 'string', isPrimaryKey: true },
          { name: 'name', type: 'string' },
          { name: 'assignee', type: 'string' },
          { name: 'phone', type: 'string' },
          { name: 'secret', type: 'string' },
        ],
        views: {
          default: {
            autoCurrentFirst: false,
            autoSelectFirst: false,
          },
        },
      },
    },
  })

  const view = dataSet.getView('Fields', 'default')
  if (!view) throw new Error('测试 DataView 创建失败: Fields@default')
  const table = new DataSpaceQueryTable({ scenarioId: 'SCENE', metaName: 'Fields' })
  const result = new DataSpaceQueryContext({ identity: table.identity, scope: 'field', readScope: () => 'field',
    snapshot: table.applyResult({ Result: { primaryKeyField: 'id', allowAdd: formalModel !== undefined, data: { Items: [{
      id: 'current', lingma_sys_params: { e: ['name', 'assignee'], d: false }, ...row,
    }], Count: 1 } } }) })
  if (formalModel) result.bindFormalModel(formalModel)
  let loads = 0
  view.bindQueryExecutor({ executeQuery: async () => {
    if (loads++ > 0 && failOnRefresh) throw new Error('query failed')
    return result
  } })
  await view.loadFromServer()
  const currentRow = view.rows[0]
  if (!currentRow) throw new Error('测试 DataView 缺少 currentRow')
  view.setCurrentRow(currentRow)
  return view
}

function readCurrentFieldValue(view: DataView, field: string): unknown {
  const currentRow = view.currentRow
  if (!currentRow) throw new Error('测试 DataView 未设置 currentRow')
  const rowId = view.getPkKey(currentRow)
  if (rowId === undefined) return currentRow[field]
  return view.getEditingRow(rowId)?.[field] ?? currentRow[field]
}

function mountBasicField(
  component: object,
  type: 'r-text' | 'r-checkbox' | 'r-slider' | 'r-rate' | 'r-color',
  model: Record<string, unknown>,
  fieldName: string,
  componentProps?: Record<string, unknown>,
) {
  return mountFieldInContext({
    component,
    type,
    model,
    fieldName,
    componentProps,
    global: {
      stubs: {
        'el-form-item': ElFormItemStub,
        'el-input': ElInputStub,
        'el-checkbox': ElCheckboxStub,
        'el-slider': ElSliderStub,
        'el-rate': ElRateStub,
        'el-color-picker': ElColorPickerStub,
        'el-mention': ElMentionStub,
        'el-table-column': defineComponent({
          setup() { return () => h('div', { class: 'el-table-column-stub' }) },
        }),
      },
    },
  })
}

describe('基础值字段组件', () => {
  it.each([false, true])('FieldNumber keeps disabled accessibility state current (range=%s)', async range => {
    const model = reactive({amount: range ? [2, 8] : 2})
    const props = reactive({readonly: true, ...(range ? {filterMode: 'range'} : {})})
    const wrapper = mountFieldInContext({component: FieldNumber, type: 'r-number', model, fieldName: 'amount',
      componentProps: props, global: {plugins: [ElementPlus], components: {'el-input-number': ElInputNumber},
        stubs: {'el-form-item': ElFormItemStub}}})
    try {
      expect(wrapper.findAll('[role="spinbutton"]').map(input => input.attributes('aria-disabled')))
        .toEqual(range ? ['true', 'true'] : ['true'])
      props.readonly = false
      await nextTick()
      expect(wrapper.findAll('[role="spinbutton"]').map(input => input.attributes('aria-disabled')))
        .toEqual(range ? ['false', 'false'] : ['false'])
      props.readonly = true
      await nextTick()
      expect(wrapper.findAll('[role="spinbutton"]').map(input => input.attributes('aria-disabled')))
        .toEqual(range ? ['true', 'true'] : ['true'])
    } finally {wrapper.unmount()}
  })

  it.each([false, true])('FieldNumber consumes step and control placement through standard value binding (range=%s)', async range => {
    const model = reactive({amount: range ? [2, 8] : 2})
    const wrapper = mountFieldInContext({component: FieldNumber, type: 'r-number', model, fieldName: 'amount',
      componentProps: {step: 3, controlsPosition: 'right', min: 0, max: 10, ...(range ? {filterMode: 'range'} : {})},
      global: {plugins: [ElementPlus], components: {'el-input-number': ElInputNumber}, stubs: {'el-form-item': ElFormItemStub}}})
    try {
      const inputs = wrapper.findAllComponents(ElInputNumber)
      expect(inputs).toHaveLength(range ? 2 : 1)
      for (const input of inputs) {
        expect(input.props('step')).toBe(3); expect(input.props('controlsPosition')).toBe('right')
      }
      await inputs[0]!.get('.el-input-number__increase').trigger('mousedown', {button: 0}); document.dispatchEvent(new MouseEvent('mouseup')); await nextTick()
      expect(model.amount).toEqual(range ? [5, 8] : 5)
      if (range) {
        await inputs[1]!.get('.el-input-number__decrease').trigger('mousedown', {button: 0}); document.dispatchEvent(new MouseEvent('mouseup')); await nextTick()
        expect(model.amount).toEqual([5, 5])
      }
    } finally {wrapper.unmount()}
  })
  it.each(['existing', 'new'] as const)('FieldText consumes formal derived output constraints for %s rows without disabling ordinary inputs', async kind => {
    const formal = DataSpaceDesignApi.projectModel({rowid: 'MODEL', Name: 'Fields', Type: '数据库表',
      MetaName: 'PhysicalFields', PrimaryKeyFields: 'id'}, [
      {rowid: 'ID', dataModelId: 'MODEL', Name: 'id', FieldType: 'string', IsOutput: 1},
      {rowid: 'NAME', dataModelId: 'MODEL', Name: 'rawName', AsName: 'name', FieldType: 'string', IsOutput: 1,
        ValueFun: {Type: 'GetConstValue', Value: 0}},
      {rowid: 'ASSIGNEE', dataModelId: 'MODEL', Name: 'assignee', FieldType: 'string', IsOutput: 1},
    ], {kind:'source',name:'id'})
    const view = await createCurrentRowDataView({name: 'Server output', assignee: ''}, false, formal)
    if (kind === 'new') {
      await view.addRowWithIdentity({field: 'id', value: 'new'}, {})
      view.setCurrentRow(view.rows.find(row => row['id'] === 'new')!)
    }
    const {registry, rootContext} = Spark.createSystem()
    const Provider = defineComponent({setup() {
      const {sparkProvide} = useSparkComponent({type: 'r-form'}, {parentContext: rootContext})
      sparkProvide(DATA_SOURCE, view)
      return () => h('div', [h(FieldText, {field: 'name'}), h(FieldText, {field: 'assignee'})])
    }})
    const wrapper = mount(Provider, {global: {provide: {[SPARK_REGISTRY_KEY]: registry},
      stubs: {'el-form-item': ElFormItemStub, 'el-input': ElInputStub}}})
    try {
      const [derived, ordinary] = wrapper.findAllComponents(ElInputStub)
      expect(derived!.props('disabled')).toBe(true)
      expect(ordinary!.props('disabled')).toBe(false)
      derived!.vm.$emit('update:modelValue', 'Cannot overwrite')
      ordinary!.vm.$emit('update:modelValue', 'Alice')
      await nextTick()
      expect(readCurrentFieldValue(view, 'name')).toBe(kind === 'new' ? undefined : 'Server output')
      expect(readCurrentFieldValue(view, 'assignee')).toBe('Alice')
      view.discardEditingRows()
      await nextTick()
      expect(readCurrentFieldValue(view, 'assignee')).toBe(kind === 'new' ? undefined : '')
    } finally {wrapper.unmount(); view.dataSet?.destroy()}
  })

  it('FieldText 应继续将输入值写回 contextData', async () => {
    const model = reactive<Record<string, unknown>>({ name: '' })
    const wrapper = mountBasicField(FieldText, 'r-text', model, 'name')

    const input = wrapper.findComponent(ElInputStub)
    input.vm.$emit('update:modelValue', 'Alice')
    await nextTick()

    expect(model['name']).toBe('Alice')
    expect(wrapper.find('.el-input-stub').attributes('data-value')).toBe('Alice')
  })

  it('FieldCheckbox 应继续同步布尔值', async () => {
    const model = reactive<Record<string, unknown>>({ agreed: false })
    const wrapper = mountBasicField(FieldCheckbox, 'r-checkbox', model, 'agreed', {
      checkboxText: '同意协议',
    })

    const checkbox = wrapper.findComponent(ElCheckboxStub)
    checkbox.vm.$emit('update:modelValue', true)
    await nextTick()

    expect(model['agreed']).toBe(true)
    expect(wrapper.find('.el-checkbox-stub').text()).toContain('同意协议')
  })

  it('FieldSlider 应继续同步数字值', async () => {
    const model = reactive<Record<string, unknown>>({ score: 10 })
    const wrapper = mountBasicField(FieldSlider, 'r-slider', model, 'score', {
      min: 0,
      max: 100,
      step: 5,
    })

    const slider = wrapper.findComponent(ElSliderStub)
    slider.vm.$emit('update:modelValue', 25)
    await nextTick()

    expect(model['score']).toBe(25)
  })

  it('FieldRate 应继续同步评分值', async () => {
    const model = reactive<Record<string, unknown>>({ rating: 2 })
    const wrapper = mountBasicField(FieldRate, 'r-rate', model, 'rating', {
      max: 5,
      allowHalf: true,
    })

    const rate = wrapper.findComponent(ElRateStub)
    rate.vm.$emit('update:modelValue', 4)
    await nextTick()

    expect(model['rating']).toBe(4)
    expect(wrapper.find('.el-rate-stub').attributes('data-value')).toBe('4')
  })

  it('FieldColor 应继续将 null 归一为空字符串', async () => {
    const model = reactive<Record<string, unknown>>({ color: '#409eff' })
    const wrapper = mountBasicField(FieldColor, 'r-color', model, 'color')

    const colorPicker = wrapper.findComponent(ElColorPickerStub)
    colorPicker.vm.$emit('update:modelValue', null)
    await nextTick()

    expect(model['color']).toBe('')
    expect(wrapper.find('.el-color-picker-stub').attributes('data-value')).toBe('')
  })

  it('FieldText 在缺失 DATA_ROW 时应通过 DATA_SOURCE.currentRow 读写', async () => {
    const view = await createCurrentRowDataView({ name: '' })
    const { registry, rootContext } = Spark.createSystem()

    const Provider = defineComponent({
      setup() {
        const { sparkProvide } = useSparkComponent({ type: 'r-form' }, { parentContext: rootContext })
        sparkProvide(DATA_SOURCE, view)
        return () => h(FieldText, { type: 'r-text', field: 'name' })
      },
    })

    const wrapper = mount(Provider, {
      global: {
        provide: {
          [SPARK_REGISTRY_KEY]: registry,
        },
        stubs: {
          'el-form-item': ElFormItemStub,
          'el-input': ElInputStub,
          'el-checkbox': ElCheckboxStub,
          'el-slider': ElSliderStub,
          'el-rate': ElRateStub,
          'el-color-picker': ElColorPickerStub,
          'el-mention': ElMentionStub,
          'el-table-column': defineComponent({
            setup() { return () => h('div', { class: 'el-table-column-stub' }) },
          }),
        },
      },
    })

    const input = wrapper.findComponent(ElInputStub)
    input.vm.$emit('update:modelValue', 'Bob')
    await nextTick()

    expect(readCurrentFieldValue(view, 'name')).toBe('Bob')
    expect(wrapper.find('.el-input-stub').attributes('data-value')).toBe('Bob')
  })


  it('resolves the declared mention candidate view in the active field', () => {
    const dataSet = SparkData.createDataSet({dataSetName:'Mention', scenarioId:'extra', tables:{
      Orders:{tableName:'Orders', resourceType:'static-data',
        columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'name',type:'string'}],
        views:{default:{rows:[{id:'chosen',name:'Original candidate'}]}}},
    }})
    const open = (key: string) => mountFieldInContext({component:FieldMention, type:'r-mention',
      model:{assignee:''}, fieldName:'assignee', pageDataSet:dataSet,
      componentProps:{mentionTriggers:[{prefix:'@',split:' ',options:{dataViewKey:key,valueField:'id',labelField:'name'}}]},
      global:{stubs:{'el-form-item':ElFormItemStub,'el-mention':ElMentionStub}},
    })
    try {
      const wrapper = open('extra@Orders@default')
      try {
        expect(wrapper.getComponent(ElMentionStub).props('options')).toEqual([
          {value:'Original candidate',label:'Original candidate',persistedValue:'chosen'},
        ])
      } finally {wrapper.unmount()}
      expect(() => open('extra@Orders@missing')).toThrow('DATA_VIEW_MISSING: extra@Orders@missing')
    } finally {dataSet.destroy()}
  })

  it('FieldMention 在缺失 DATA_ROW 时应通过 DATA_SOURCE.currentRow 写回字段', async () => {
    const view = await createCurrentRowDataView({ assignee: '' })
    const { registry, rootContext } = Spark.createSystem()

    const Provider = defineComponent({
      setup() {
        const { sparkProvide } = useSparkComponent({ type: 'r-form' }, { parentContext: rootContext })
        sparkProvide(DATA_SOURCE, view)
        return () => h(FieldMention, {
          type: 'r-mention',
          field: 'assignee',
          mentionTriggers: [{ prefix: '@', split: ' ' }],
          options: [{ value: 'alice', label: 'Alice' }],
        })
      },
    })

    const wrapper = mount(Provider, {
      global: {
        provide: {
          [SPARK_REGISTRY_KEY]: registry,
        },
        stubs: {
          'el-form-item': ElFormItemStub,
          'el-input': ElInputStub,
          'el-checkbox': ElCheckboxStub,
          'el-slider': ElSliderStub,
          'el-rate': ElRateStub,
          'el-color-picker': ElColorPickerStub,
          'el-mention': ElMentionStub,
          'el-table-column': defineComponent({
            setup() { return () => h('div', { class: 'el-table-column-stub' }) },
          }),
        },
      },
    })

    const mention = wrapper.findComponent(ElMentionStub)
    mention.vm.$emit('update:model-value', 'Alice')
    await nextTick()

    expect(readCurrentFieldValue(view, 'assignee')).toBe('Alice')
    expect(wrapper.find('.el-mention-stub').attributes('data-value')).toBe('Alice')
  })
})

describe('原查询字段双通道呈现', () => {
  it.each([true, false])('form disabled only restricts the original field permission (editable=%s)', async (editable) => {
    const view = await createCurrentRowDataView({ name: 'original',
      lingma_sys_params: { e: editable ? ['name'] : [], d: false },
    })
    const state = reactive({ disabled: true })
    const onChange = vi.fn(), onUpdate = vi.fn()
    const { registry, rootContext } = Spark.createSystem()
    const Provider = defineComponent({ setup() {
      const { sparkProvide } = useSparkComponent({ type: 'r-form' }, { parentContext: rootContext })
      sparkProvide(DATA_SOURCE, view)
      return () => h(ElForm, { disabled: state.disabled }, {
        default: () => h(FieldText, { type: 'r-text', field: 'name', onChange, 'onUpdate:modelValue': onUpdate }),
      })
    } })
    const wrapper = mount(Provider, { global: {
      provide: { [SPARK_REGISTRY_KEY]: registry },
      stubs: { 'el-input': ElInputStub, 'el-form-item': ElFormItemStub },
    } })
    try {
      const input = wrapper.findComponent(ElInputStub)
      expect(input.props('disabled')).toBe(true)
      input.vm.$emit('update:modelValue', 'blocked')
      await nextTick()
      expect(view.hasEditingChanges()).toBe(false)
      expect(view.fieldAccess(view.currentRow, 'name').write === 'allowed').toBe(editable)
      expect(onChange).not.toHaveBeenCalled()
      expect(onUpdate).not.toHaveBeenCalled()

      state.disabled = false
      await nextTick()
      expect(input.props('disabled')).toBe(!editable)
      input.vm.$emit('update:modelValue', 'explicit edit')
      await flushPromises()
      expect(onChange).toHaveBeenCalledTimes(editable ? 1 : 0)
      expect(onUpdate.mock.calls).toEqual(editable ? [['explicit edit']] : [])
      expect(readCurrentFieldValue(view, 'name')).toBe(editable ? 'explicit edit' : 'original')

      state.disabled = true
      await nextTick()
      input.vm.$emit('update:modelValue', 'blocked again')
      await flushPromises()
      expect(onChange).toHaveBeenCalledTimes(editable ? 1 : 0)
      expect(onUpdate.mock.calls).toEqual(editable ? [['explicit edit']] : [])
      expect(readCurrentFieldValue(view, 'name')).toBe(editable ? 'explicit edit' : 'original')
      expect(view.currentRow?.['name']).toBe('original')
    } finally {
      wrapper.unmount()
      view.destroy()
    }
  })

  async function fixture(failOnRefresh = false) {
    return createCurrentRowDataView({ name: null, phone: null, secret: null,
      lingma_sys_params: { e: ['name', 'phone'], r: ['name'], h: ['name', 'secret'], m: ['phone'], d: false },
    }, failOnRefresh)
  }

  function mountBoundText(view: DataView, fieldName: string) {
    return mountFieldInContext({ component: FieldText, type: 'r-text', model: view.currentRow!, fieldName, dataSource: view,
      componentProps: { modelValue: 'must not reveal protected input' },
      global: { stubs: { 'el-input': ElInputStub, 'el-form-item': ElFormItemStub } },
    })
  }

  it('does not expose selection on masked or hidden readonly textarea fields', async () => {
    const view = await fixture()
    try {
      for (const fieldName of ['phone', 'secret']) {
        const selections: unknown[] = []
        const wrapper = mountFieldInContext({
          component: FieldTextarea, type: 'r-textarea', model: view.currentRow!, fieldName, dataSource: view,
          componentProps: { readonly: true, onTextSelection: (selection: unknown) => selections.push(selection) },
          global: { plugins: [ElementPlus], stubs: { ElInput: false } },
        })
        try {
          const textarea = wrapper.find('textarea')
          if (textarea.exists()) {
            expect(textarea.element.disabled).toBe(true)
            await textarea.trigger('select')
            await textarea.trigger('click')
          }
          expect(selections).toEqual([])
        } finally { wrapper.unmount() }
      }
    } finally { view.destroy() }
  })

  it.each(['name', 'phone'])('renders protected but writable %s as a blank input', async (fieldName) => {
    const view = await fixture()
    const wrapper = mountBoundText(view, fieldName)
    expect(wrapper.get('.el-input-stub').attributes('data-value')).toBe('')
    expect(wrapper.get('.el-input-stub').attributes('data-disabled')).toBe('false')
    expect(view.hasEditingChanges()).toBe(false)
    wrapper.findComponent(ElInputStub).vm.$emit('update:modelValue', 'new explicit value')
    await nextTick()
    expect(view.getEditingRow('current')?.[fieldName]).toBe('new explicit value')
    expect(view.currentRow?.[fieldName]).toBeNull()
    wrapper.unmount()
    view.destroy()
  })

  it('decorates required fields from the current original R set', async () => {
    const view = await fixture()
    const wrapper = mountBoundText(view, 'name')
    expect(wrapper.findComponent(ElFormItemStub).props('rules')).toEqual(expect.arrayContaining([expect.objectContaining({ required: true })]))
    wrapper.unmount()
    view.destroy()
  })

  it('does not render a hidden readonly field despite a forged public E set', async () => {
    const view = await fixture()
    if (!view.currentRow) throw new Error('missing current row')
    view.currentRow['lingma_sys_params'] = { e: ['secret'], h: [], m: [], r: [], d: false }
    const wrapper = mountBoundText(view, 'secret')
    expect(wrapper.find('.el-input-stub').exists()).toBe(false)
    wrapper.unmount()
    view.destroy()
  })

  it('keeps visible false and zero values from returned rows', async () => {
    for (const value of [false, 0]) {
      const view = await createCurrentRowDataView({ name: value })
      const wrapper = mountFieldInContext({ component: FieldText, type: 'r-text', model: view.currentRow!, fieldName: 'name', dataSource: view,
        global: { stubs: { 'el-input': ElInputStub, 'el-form-item': ElFormItemStub } },
      })
      expect(wrapper.get('.el-input-stub').attributes('data-value')).toBe(String(value))
      wrapper.unmount()
      view.destroy()
    }
  })

  it('pauses the field write channel after a query error', async () => {
    const view = await fixture(true)
    const wrapper = mountBoundText(view, 'phone')
    await expect(view.loadFromServer()).rejects.toThrow('query failed')
    await nextTick()
    expect(wrapper.get('.el-input-stub').attributes('data-disabled')).toBe('true')
    wrapper.findComponent(ElInputStub).vm.$emit('update:modelValue', 'stale write')
    await nextTick()
    expect(view.hasEditingChanges()).toBe(false)
    wrapper.unmount()
    view.destroy()
  })

  it('keeps local filter input separate from a business draft with the same key', async () => {
    const view = await createCurrentRowDataView({ name: 'business' })
    view.updateEditingValue('current', 'name', 'business draft')
    const filter = reactive({ id: 'current', name: 'filter' })
    const { registry, rootContext } = Spark.createSystem()
    const Provider = defineComponent({ setup() {
      const { sparkProvide } = useSparkComponent({ type: 'r-form' }, { parentContext: rootContext })
      sparkProvide(DATA_SOURCE, view)
      sparkProvide(DATA_ROW, filter)
      sparkProvide(SUBTREE_FIELD_POLICY, 'unrestricted')
      return () => h(FieldText, { type: 'r-text', field: 'name' })
    } })
    const wrapper = mount(Provider, { global: {
      provide: { [SPARK_REGISTRY_KEY]: registry },
      stubs: { 'el-input': ElInputStub, 'el-form-item': ElFormItemStub },
    } })
    expect(wrapper.get('.el-input-stub').attributes('data-value')).toBe('filter')
    wrapper.findComponent(ElInputStub).vm.$emit('update:modelValue', 'new filter')
    await nextTick()
    expect(filter.name).toBe('new filter')
    expect(view.getEditingRow('current')?.['name']).toBe('business draft')
    wrapper.unmount()
    view.destroy()
  })
})

it.each(['name', 'assignee', 'both'])('checks mention text and companion write permissions separately (%s)', async mode => {
  const view = await createCurrentRowDataView({name: 'text', assignee: 'old',
    lingma_sys_params: {e: mode === 'both' ? ['name', 'assignee'] : [mode], r: ['name'], d: false}})
  const onSearch = vi.fn(), onSelect = vi.fn()
  const option = {value: 'Alice', persistedValue: 'U1'}
  const wrapper = mountFieldInContext({component: FieldMention, type: 'r-mention', model: view.currentRow!,
    fieldName: 'name', dataSource: view, componentProps: {onSearch, onSelect, options: [option],
      mentionTriggers: [{prefix: '@', split: ' ', writebackField: 'assignee'}]},
    global: {stubs: {'el-form-item': ElFormItemStub, 'el-mention': ElMentionStub}},
  })
  try {
    const mention = wrapper.getComponent(ElMentionStub)
    mention.vm.$emit('search', 'Al', '@')
    mention.vm.$emit('select', option, '@')
    await flushPromises()
    expect(view.getEditingRow('current')?.['assignee']).toBe(mode === 'both' ? 'U1' : 'old')
    expect(onSearch).toHaveBeenCalledTimes(mode === 'assignee' ? 0 : 1)
    expect(onSelect).toHaveBeenCalledTimes(mode === 'assignee' ? 0 : 1)
    expect(view.currentRow?.['assignee']).toBe('old')
  } finally {wrapper.unmount(); view.destroy()}
})
it.each([null, undefined, '', 0])('preserves an incoming numeric value of %s until the user edits', async amount => {
  const model = reactive({amount})
  const update = vi.fn()
  const wrapper = mountFieldInContext({component: FieldNumber, type: 'r-number', model, fieldName: 'amount',
    componentProps: {min: 0, 'onUpdate:modelValue': update},
    global: {plugins: [ElementPlus], components: {'el-input-number': ElInputNumber}, stubs: {'el-form-item': ElFormItemStub}}})
  try {
    await flushPromises()
    expect(wrapper.get('input').element.value).toBe(amount === 0 ? '0' : '')
    expect(model.amount).toBe(amount)
    expect(update).not.toHaveBeenCalled()
    wrapper.getComponent(ElInputNumber).vm.$emit('update:modelValue', null)
    await flushPromises()
    expect(model.amount).toBeNull()
    expect(wrapper.get('input').element.value).toBe('')
    expect(update.mock.calls).toEqual([[null]])
  } finally {wrapper.unmount()}
})

it.each([false, true])('does not turn display precision into an edit near a boundary (range=%s)', async range => {
  const model = reactive({amount: range ? [2, 8] : 2})
  const update = vi.fn()
  const props = {min: 0.04, max: 9.96, precision: 1, 'onUpdate:modelValue': update,
    ...(range ? {filterMode: 'range' as const} : {})}
  const wrapper = mountFieldInContext({component: FieldNumber, type: 'r-number', model, fieldName: 'amount',
    componentProps: props, global: {plugins: [ElementPlus], components: {'el-input-number': ElInputNumber},
      stubs: {'el-form-item': ElFormItemStub}}})
  try {
    model.amount = range ? [0.09, 9.91] : 9.91
    await flushPromises()
    expect(wrapper.findAll<HTMLInputElement>('input').map(el => el.element.value)).toEqual(range ? ['0.1', '9.9'] : ['9.9'])
    model.amount = range ? [0.041, 9.959] : 9.959
    await flushPromises()
    expect(update).not.toHaveBeenCalled()
    expect(model.amount).toEqual(range ? [0.041, 9.959] : 9.959)
    expect(wrapper.findAll('input').map(el => el.attributes('placeholder'))).toEqual(
      (range ? [0.041, 9.959] : [9.959]).map(value => expect.stringContaining(String(value))))
    const input = wrapper.get('input')
    await input.setValue('5.2')
    await input.trigger('change')
    await flushPromises()
    expect(model.amount).toEqual(range ? [5.2, 9.959] : 5.2)
  } finally {wrapper.unmount()}
})

it.each([false, true])('does not clamp incoming values into an edit or emit a locked change (range=%s)', async range => {
  const model = reactive({amount: range ? [2, 8] : 2})
  const update = vi.fn()
  const props = reactive({min: 1, max: 10, readonly: false, 'onUpdate:modelValue': update,
    ...(range ? {filterMode: 'range'} : {})})
  const wrapper = mountFieldInContext({component: FieldNumber, type: 'r-number', model, fieldName: 'amount',
    componentProps: props, global: {plugins: [ElementPlus], components: {'el-input-number': ElInputNumber},
      stubs: {'el-form-item': ElFormItemStub}}})
  try {
    model.amount = range ? [0, 12] : 12
    await flushPromises()
    expect(model.amount).toEqual(range ? [0, 12] : 12)
    expect(update).not.toHaveBeenCalled()
    const inputs = wrapper.findAll<HTMLInputElement>('input')
    expect(inputs.map(input => input.element.value)).toEqual(range ? ['', ''] : [''])
    expect(inputs.map(input => input.attributes('placeholder'))).toEqual(
      (range ? [0, 12] : [12]).map(value => expect.stringContaining(String(value))))
    props.readonly = true
    await flushPromises()
    wrapper.getComponent(ElInputNumber).vm.$emit('update:modelValue', 6)
    await flushPromises()
    expect(update).not.toHaveBeenCalled()
    expect(model.amount).toEqual(range ? [0, 12] : 12)
    props.readonly = false
    await flushPromises()
    wrapper.getComponent(ElInputNumber).vm.$emit('update:modelValue', 6)
    await flushPromises()
    expect(model.amount).toEqual(range ? [6, 12] : 6)
    expect(update.mock.calls).toEqual([[range ? [6, 12] : 6]])
  } finally {wrapper.unmount()}
})

it('keeps the actual large number typed into an unbounded field for model validation', async () => {
  const model = reactive({amount: 1})
  const wrapper = mountFieldInContext({component: FieldNumber, type: 'r-number', model, fieldName: 'amount',
    global: {plugins: [ElementPlus], components: {'el-input-number': ElInputNumber}, stubs: {'el-form-item': ElFormItemStub}}})
  try {
    const input = wrapper.get('input')
    await input.setValue('9007199254740992')
    await input.trigger('change')
    await flushPromises()
    expect(model.amount).toBe(2 ** 53)
    await input.setValue('8')
    await input.trigger('change')
    await flushPromises()
    expect(model.amount).toBe(8)
  } finally {wrapper.unmount()}
})
