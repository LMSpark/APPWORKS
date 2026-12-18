import { describe, expect, it, vi } from 'vitest'
import * as components from '@spark-appworks/spark-component'
import { version as componentVersion } from '../../../packages/spark-component/package.json'
import { mount } from '@vue/test-utils'
import { createApp, defineComponent, h } from 'vue'
import { Spark, PAGE_COMPONENT_REGISTRY, registerAllRenderers, useSparkComponent } from '@spark-appworks/spark-component'
import { createPageComponentRegistry } from '../../../packages/spark-component/src/page/context/page-component-registry'
import { buildPageChildren } from '../../../packages/spark-component/src/page/binding/build-page-children'
import type { BuildPageChildrenOptions } from '../../../packages/spark-component/src/page/binding/build-page-children'
import type { SparkNode } from '@spark-appworks/spark-data'

describe('SparkNode runtime contract', () => {
  function createTestPlugin() {
    const registry = Spark.createRegistry()
    return { plugin: Spark.createPlugin({ registry }), registry }
  }

  function requireSparkNode(value: SparkNode | string | number | undefined): SparkNode {
    if (value !== undefined && typeof value !== 'string' && typeof value !== 'number') return value
    throw new Error('Expected SparkNode child')
  }

  it('uses child runtime inputs for context id and instance registry instead of parent config injection', () => {
    const { plugin } = createTestPlugin()
    const componentRegistry = createPageComponentRegistry()

    const ChildComp = defineComponent({
      props: {
        id: String,
        visible: Boolean,
        disabled: Boolean,
        field: String,
      },
      setup(props) {
        // 节点定位 id 走顶层 id（硬切换语义：不再从 vnode.props.id 自动提升）。
        const node: SparkNode = {
          type: 'test-child',
          ...(props.id !== undefined ? { id: props.id } : {}),
        }
        const result = useSparkComponent(node)
        const pageRegistry = result.sparkConsume(PAGE_COMPONENT_REGISTRY)

        expect(result.isVisible.value).toBe(false)
        expect(result.isDisabled.value).toBe(true)

        const instance = pageRegistry?.getInstance('orders-table')
        expect(instance?.id).toBe('orders-table')
        expect(instance?.type).toBe('test-child')
        expect(instance?.props?.['field']).toBe('orderNo')
        expect(instance?.props?.['visible']).toBe(false)
        expect(instance?.props?.['disabled']).toBe(true)

        return () => h('div', { class: 'sparknode-runtime-child' }, 'ok')
      },
    })

    const RootComp = defineComponent({
      setup() {
        const node: SparkNode = { type: 'root-comp' }
        const result = useSparkComponent(node)
        result.sparkProvide(PAGE_COMPONENT_REGISTRY, componentRegistry)
        return () => h(ChildComp, {
          id: 'orders-table',
          visible: false,
          disabled: true,
          field: 'orderNo',
        })
      },
    })

    const wrapper = mount(RootComp, {
      global: {
        plugins: [plugin],
      },
    })

    expect(wrapper.find('.sparknode-runtime-child').exists()).toBe(true)
  })

  it('keeps structural wrapper nodes in children during page binding', () => {
    const node: SparkNode = {
      type: 'r-tree',
      children: [
        {
          type: 'r-editor',
          children: [
            { type: 'r-form' },
          ],
        },
        { type: 'r-toolbar', children: [{ type: 'builtin-action' }] },
        { type: 'r-tree-node-summary' },
      ],
    }

    const rule: SparkNode = node
    const actionCtx: BuildPageChildrenOptions['actionCtx'] = {
      getDataSet: () => null,
      resolveView: () => null,
      getPageService: () => null,
      getRouter: () => null,
    }
    const [built] = buildPageChildren(
      [rule],
      {
        callFunc: () => undefined,
        actionCtx,
      },
    )
    expect(built).toBeDefined()
    if (!built) throw new Error('buildPageChildren should return the bound node')

    expect(built.props?.['editor']).toBeUndefined()
    expect(built.props?.['toolbar']).toBeUndefined()
    expect(built.children).toHaveLength(3)
    const firstChild = requireSparkNode(built.children?.[0])
    const secondChild = requireSparkNode(built.children?.[1])
    expect(firstChild.children).toHaveLength(1)
    expect((firstChild.children ?? [])[0]).toEqual(
      expect.objectContaining({ type: 'r-form' }),
    )
    expect(secondChild.children).toHaveLength(1)
    expect((secondChild.children ?? [])[0]).toEqual(
      expect.objectContaining({ type: 'builtin-action' }),
    )
    expect(built.children?.[2]).toEqual(
      expect.objectContaining({ type: 'r-tree-node-summary' }),
    )
  })

  it('shares the registered renderer and package version with each public Vue consumer', () => {
    const registry = Spark.getRegistry()
    const registration = vi.spyOn(registry, 'register')
    try {
      registerAllRenderers()
      const exports = new Set<unknown>(Object.values(components))
      const seen = new Set<string>()
      const missing: string[] = []
      const calls: ReadonlyArray<readonly [string | components.ComponentDefinition, ...unknown[]]> = registration.mock.calls
      for (const [input, component] of calls) {
        const type = typeof input === 'string' ? input : input.type
        const renderer = typeof input === 'string' ? component : input.component
        expect(seen.has(type), type).toBe(false)
        seen.add(type)
        const definition = registry.get(type)
        expect(definition?.component, type).toBe(renderer)
        expect(definition?.meta?.['componentVersion'], type).toBe(componentVersion)
        // RendererFieldScope is an internal field host, not a public page component.
        if (type !== 'r-field-scope' && !exports.has(renderer)) missing.push(type)
      }
      expect(missing).toEqual([])
      const {registry: local, plugin} = createTestPlugin()
      registerAllRenderers(createApp({}).use(plugin))
      expect(new Set(local.getAll().keys())).toEqual(seen)
      for (const type of seen) {
        expect(local.get(type)?.component, type).toBe(registry.get(type)?.component)
        expect(local.get(type)?.meta?.['componentVersion'], type).toBe(componentVersion)
      }
      expect(seen.has('r-field-scope')).toBe(true)
      expect(registry.get('r-editor')?.component).toBe(components.RendererEditor)
      expect(registry.get('r-header')?.component).toBe(components.RendererHeader)
      expect(registry.get('r-footer')?.component).toBe(components.RendererFooter)
      expect(registry.get('r-tail')?.component).toBe(components.RendererTail)
    } finally {
      registration.mockRestore()
    }
  })

  it('renders the same editor child and event through Vue and versioned configuration', async () => {
    const { registry, plugin } = createTestPlugin()
    const clicked = vi.fn()
    registry.register('r-editor', components.RendererEditor, {componentVersion})
    registry.register('probe', defineComponent({
      props: { label: String },
      emits: ['choose'],
      setup: (props, {emit}) => () => h('button', {onClick: () => emit('choose', props.label)}, props.label),
    }))
    const children: SparkNode[] = [{type: 'probe', props: {label: '工单', onChoose: clicked}}]
    const wrapper = mount(defineComponent({
      setup: () => () => h('div', [
        h(components.RendererEditor, {children}),
        h(components.SparkComponentRenderer, {config: {
          type: 'r-editor', props: {requiredComponentVersion: componentVersion}, children,
        }}),
      ]),
    }), {global: {plugins: [plugin], stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false}}})
    try {
      const buttons = wrapper.findAll('.renderer-editor button')
      expect(buttons.map(button => button.text()), wrapper.html()).toEqual(['工单', '工单'])
      for (const button of buttons) await button.trigger('click')
      expect(clicked.mock.calls).toEqual([['工单'], ['工单']])
    } finally {
      wrapper.unmount()
    }
  })

  it('registers built-in primitives through the component registry', () => {
    registerAllRenderers()

    expect(Spark.getRegistry().get('r-column-group')).toBeDefined()
    expect(Spark.getRegistry().get('r-row-fragment')).toBeUndefined()
    expect(Spark.getRegistry().get('display-image')).toBeDefined()
    expect(Spark.getRegistry().get('display-calendar')).toBeDefined()
    expect(Spark.getRegistry().get('display-countdown')).toBeDefined()
    expect(Spark.getRegistry().get('display-icon')).toBeDefined()
  })
})

