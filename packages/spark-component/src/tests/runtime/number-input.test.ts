import {expect, it, vi} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, reactive} from 'vue'
import ElementPlus from 'element-plus'
import {DATA_ROW, FieldNumber, SPARK_REGISTRY_KEY, Spark, useSparkComponent} from '@spark-appworks/spark-component'
import {SUBTREE_FIELD_POLICY} from '../../permission'

it.each([false, true])('does not turn display precision into an edit near a boundary (range=%s)', async range => {
  const model = reactive({amount: range ? [2, 8] : 2})
  const update = vi.fn()
  const props = {min: 0.04, max: 9.96, precision: 1, 'onUpdate:modelValue': update,
    ...(range ? {filterMode: 'range' as const} : {})}
  const {registry, rootContext} = Spark.createSystem()
  const Root = defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type: 'r-form'}, {parentContext: rootContext})
    sparkProvide(DATA_ROW, model)
    sparkProvide(SUBTREE_FIELD_POLICY, 'unrestricted')
    return () => h(FieldNumber, {field:'amount', ...props})
  }})
  const wrapper = mount(Root, {global: {provide: {[SPARK_REGISTRY_KEY]: registry}, plugins: [ElementPlus]}})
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

it.each([false, true])('keeps finite values outside the implicit native bounds without writing on render (range=%s)', async range => {
  const {registry, rootContext} = Spark.createSystem()
  const model = reactive({amount: range ? [1, 2] : 1})
  const change = vi.fn()
  const Root = defineComponent({setup() {
    const {sparkProvide} = useSparkComponent({type: 'r-form'}, {parentContext: rootContext})
    sparkProvide(DATA_ROW, model)
    sparkProvide(SUBTREE_FIELD_POLICY, 'unrestricted')
    return () => h(FieldNumber, {field: 'amount', ...(range ? {filterMode: 'range' as const} : {}), 'onUpdate:modelValue': change})
  }})
  const wrapper = mount(Root, {global: {provide: {[SPARK_REGISTRY_KEY]: registry}, plugins: [ElementPlus]}})
  try {
    const limit = 2 ** 53
    model.amount = range ? [-limit, limit] : limit
    await flushPromises()
    expect(change).not.toHaveBeenCalled()
    expect(model.amount).toEqual(range ? [-limit, limit] : limit)
    expect(wrapper.findAll<HTMLInputElement>('input').map(el => el.element.value)).toEqual(
      range ? [String(-limit), String(limit)] : [String(limit)])
  } finally {wrapper.unmount()}
})
