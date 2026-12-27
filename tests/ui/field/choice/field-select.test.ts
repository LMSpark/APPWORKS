import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, reactive } from 'vue'
import { FieldSelect, type RSelectProps } from '@spark-appworks/spark-component'
import { isRecord } from '@spark-appworks/spark-utils'
import { mountFieldInContext } from '../../../support/helpers/mount-field-in-context'

const Select = defineComponent({
  props: ['modelValue', 'clearable', 'filterable', 'valueOnClear'],
  emits: ['update:modelValue'],
  setup(_, { slots }) {
    return () => h('div', slots['default']?.())
  },
})

const Option = defineComponent({
  props: ['label', 'value'],
  setup(props) {
    return () => h('div', props.label)
  },
})

type Selection = string | number
type OptionInput = Readonly<{label: string; value: Selection}>
type SelectionProps = Pick<RSelectProps, 'value' | 'onChange'> & {options: OptionInput[]}

function mountDepartment(model: {department: Selection | undefined}, componentProps: SelectionProps) {
  const wrapper = mountFieldInContext({
    component: FieldSelect,
    type: 'r-select',
    model,
    fieldName: 'department',
    componentProps,
    global: {
      stubs: {
        'el-form-item': {template: '<div><slot /></div>'},
        'el-select': Select,
        'el-option': Option,
        'el-table-column': true,
      },
    },
  })
  const select = wrapper.getComponent(Select)
  return {
    select,
    options: () => wrapper.findAllComponents(Option).map(item => item.props()),
    async choose(value: Selection) {
      select.vm.$emit('update:modelValue', value)
      await nextTick()
    },
  }
}

describe('FieldSelect 静态候选与原字段', () => {
  const options = [
    {label: '技术部', value: 'tech'},
    {label: '产品部', value: 'product'},
    {label: '编号零', value: 0},
    {label: '文本零', value: '0'},
  ]

  it('空值独立于布尔开关，选项保留名称、原值及值类型', () => {
    const field = mountDepartment(reactive({department: undefined}), {options})
    expect(field.select.props()).toMatchObject({modelValue: '', clearable: true, filterable: false, valueOnClear: ''})
    expect(field.options()).toEqual(options)
  })

  it('按选择顺序同步控件和原字段，保留数字零、文本零及清空值', async () => {
    const model = reactive<{department: Selection | undefined}>({department: 'tech'})
    const field = mountDepartment(model, {options})
    expect(field.select.props('modelValue')).toBe('tech')
    for (const choice of ['product', 0, '0', '']) {
      await field.choose(choice)
      expect(model.department).toBe(choice)
      expect(field.select.props('modelValue')).toBe(choice)
    }
  })

  it('业务回调先看到原值，取消后控件和原字段均不变', async () => {
    const model = reactive({department: 'tech'})
    const observed: unknown[] = []
    const field = mountDepartment(model, {
      options,
      onChange(next, previous, control) {
        if (!isRecord(control)) throw Error('缺少字段变更控制参数')
        observed.push([next, previous, control['cancel'], model.department])
        control['cancel'] = true
      },
    })
    await field.choose('product')
    expect(observed).toEqual([['product', 'tech', false, 'tech']])
    expect(model.department).toBe('tech')
    expect(field.select.props('modelValue')).toBe('tech')
  })

  it('显式值优先于原字段且不改写原行', () => {
    const model = reactive({department: 'tech'})
    const field = mountDepartment(model, {options, value: 0})
    expect(field.select.props('modelValue')).toBe(0)
    expect(model.department).toBe('tech')
  })
})
