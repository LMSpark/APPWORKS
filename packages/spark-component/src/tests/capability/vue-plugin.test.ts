 
import { describe, it, expect } from 'vitest'
import { version } from '../../../package.json'
import { Spark, SPARK_REGISTRY_KEY, captureComponentVersionCheck, registerAllRenderers } from '@spark-appworks/spark-component'
import { createApp } from 'vue'

describe('Vue plugin integration', () => {
  it('checks captured nested versions against the same registry without walking business values', () => {
    const registry = Spark.createRegistry()
    registry.register('r-step', {}, {componentVersion:'one'})
    const props = {requiredComponentVersion:'one'}
    const node = {type:'r-step',props}
    const data = {type:'r-text',props:{requiredComponentVersion:'unavailable'}}
    const check = captureComponentVersionCheck([
      {type:'r-steps',children:[node],props:{model:data,options:[data]}},
    ], registry)
    props.requiredComponentVersion = 'two'
    expect(check).not.toThrow()
    registry.unregister('r-step')
    expect(check).toThrow('r-step')
  })

  it('registers core and extended renderers with the component package version', () => {
    registerAllRenderers()
    const registry = Spark.getRegistry()
    for (const type of ['r-table', 'r-timeline']) {
      expect(registry.get(type)?.meta?.['componentVersion']).toBe(version)
    }
  })

  it('Spark.createPlugin with default options uses global singleton', () => {
    const app = createApp({})
    const plugin = Spark.createPlugin()
    plugin.install!(app)
    
    // Should provide registry
    expect(Reflect.get(app._context.provides, SPARK_REGISTRY_KEY)).toBeDefined()
  })

  it('Spark.createPlugin with custom registry uses provided registry', () => {
    const registry = Spark.createRegistry()
    const plugin = Spark.createPlugin({ registry })
    const app = createApp({})
    plugin.install!(app)
    
    // Should provide the custom registry
    expect(Reflect.get(app._context.provides, SPARK_REGISTRY_KEY)).toBe(registry)
  })

  it('Spark.register rejects removed path-string registration', () => {
    expect(() => Spark.register('legacy-path', './Legacy.vue')).toThrow(/Path-string registration has been removed/)
    expect(() => Spark.registerAll({ 'legacy-path': './Legacy.vue' })).toThrow(/Path-string registration has been removed/)
  })

  it('registry rejects removed function registration', () => {
    const registry = Spark.createRegistry()
    expect(() => registry.register({
      type: 'legacy-loader',
      component: () => Promise.resolve({ default: {} }),
    })).toThrow(/Function registration has been removed/)
    expect(() => Spark.register('legacy-loader', () => null)).toThrow(/Function registration has been removed/)
  })

  it('Spark.normalizeNode rejects removed fallback type normalization', () => {
    expect(() => Spark.normalizeNode({ type: '' })).toThrow(/type must be a non-empty string/)
  })
})

it.each(['r-entity-picker','r-user-picker','r-dept-picker','r-product-picker'])(
  'rechecks the original server candidate column and filter versions for %s',type=>{
    const registry=Spark.createRegistry()
    const field={type:'r-text',props:{requiredComponentVersion:'one'}}
    const filter={type:'r-number',props:{requiredComponentVersion:'two'}}
    const example={type:'example',props:{requiredComponentVersion:'not-registered'}}
    const serverCandidate={dataViewKey:'S@User@options',fields:[field],filterFields:[filter],options:[example]}
    registry.register('r-text',{},{componentVersion:'one'})
    registry.register('r-number',{},{componentVersion:'two'})
    const check=captureComponentVersionCheck([{type,props:{serverCandidate}},
      {type:'r-section',props:{serverCandidate:{fields:[example]}}}],registry)
    expect(check).not.toThrow()
    serverCandidate.fields.length=0
    serverCandidate.filterFields.length=0
    registry.unregister('r-text')
    expect(check).toThrow('r-text')
    registry.register('r-text',{},{componentVersion:'one'})
    registry.unregister('r-number')
    expect(check).toThrow('r-number')
  })

it.each(['r-entity-picker','r-user-picker','r-dept-picker','r-product-picker'])(
  'requires the projected candidate filter registration for searchable %s', type => {
    const registry = Spark.createRegistry()
    registry.register(type, {})
    registry.register('r-text', {})
    const check = captureComponentVersionCheck([{type, props: {
      serverCandidate: {dataViewKey: 'S@User@options', fields: [], filterFields: [{type: 'r-text'}]},
    }}], registry, 'standard')
    expect(check).toThrow('r-filter')
    registry.register('r-filter', {})
    expect(check).not.toThrow()
  })

it.each(['r-entity-picker','r-user-picker','r-dept-picker','r-product-picker'])(
  'does not project a candidate filter when search is disabled for %s', type => {
    const registry = Spark.createRegistry()
    registry.register(type, {})
    registry.register('r-text', {})
    const check = captureComponentVersionCheck([{type, props: {
      searchable: false,
      serverCandidate: {dataViewKey: 'S@User@options', fields: [], filterFields: [{type: 'r-text'}]},
    }}], registry, 'standard')
    expect(check).not.toThrow()
  })

it.each(['r-table', 'r-list', 'r-tree', 'r-form', 'r-detail', 'r-graph', 'r-virtual-card', 'r-tabs', 'r-collapse', 'r-steps'])(
  'checks projected toolbar versions only in active slots of %s', type => {
  const registry = Spark.createRegistry()
  registry.register('r-toolbar', {}, {componentVersion: '1'})
  const area = {requiredComponentVersion: '1', tail: {children: [{type: 'r-button'}]}}
  const check = captureComponentVersionCheck([
    {type, props: {toolbar: area}},
    {type: 'r-table', props: {toolbar: {requiredComponentVersion: 'unused', children: []}}},
    {type: 'r-json', props: {actions: {...area, requiredComponentVersion: 'business'}}},
  ], registry)
  const actions = captureComponentVersionCheck([{type, props: {actions: area}}], registry)
  area.requiredComponentVersion = 'later'
  expect(actions).not.toThrow()
  expect(check).not.toThrow()
  registry.unregister('r-toolbar')
  expect(check).toThrow('r-toolbar')
  if (['r-table', 'r-list', 'r-tree'].includes(type)) expect(actions).toThrow('r-toolbar')
  else expect(actions).not.toThrow()
})

it('rechecks standard candidate slots without treating business values as components', () => {
  const registry = Spark.createRegistry()
  registry.register('r-table', {}, {componentVersion:'1'})
  registry.register('r-toolbar', {})
  const child = {type:'r-text',props:{requiredComponentVersion:'2'}}
  const check = captureComponentVersionCheck([{type:'div',children:[{type:'r-table',props:{
    model:{type:'r-data-only'},toolbar:{children:[child]},
  }}]}], registry, 'standard')
  expect(check).toThrow('未登记的标准组件 r-text')
  registry.register('r-text', {}, {componentVersion:'1'})
  expect(check).toThrow('组件版本不匹配')
  registry.unregister('r-text')
  registry.register('r-text', {}, {componentVersion:'2'})
  expect(check).not.toThrow()
  registry.unregister('r-table')
  expect(check).toThrow('未登记的标准组件 r-table')
})

it.each(['toolbar','actions','filter'])('checks the actual table projection for %s without an explicit type',slot=>{
  const registry=Spark.createRegistry()
  registry.register('r-table',{})
  registry.register('r-button',{})
  const type=slot==='filter'?'r-filter':'r-toolbar'
  const area=slot==='filter'?{}:{tail:{children:[{type:'r-button'}]}}
  const rule=[{type:'r-table',props:{[slot]:area}}]
  const check=captureComponentVersionCheck(rule,registry,'standard')
  expect(check).toThrow(type)
  registry.register(type,{},{componentVersion:'1'})
  expect(check).not.toThrow()
  const pinned=captureComponentVersionCheck([{type:'r-table',props:{[slot]:{...area,requiredComponentVersion:'1'}}}],registry)
  expect(pinned).not.toThrow()
  registry.unregister(type)
  expect(check).toThrow(type)
  registry.register(type,{},{componentVersion:'2'})
  expect(pinned).toThrow(type)
  expect(check).not.toThrow()
  registry.unregister(type)
  expect(captureComponentVersionCheck([{type:'r-table',props:{toolbar:{children:[]}}},
    {type:'div',props:{filter:{requiredComponentVersion:'business'}}}],registry,'standard')).not.toThrow()
})

it('installs builtins into each Vue host without replacing its chosen component or the default registry', () => {
  const original = Spark.getRegistry().get('r-table')
  const x = Spark.createRegistry()
  const y = Spark.createRegistry()
  const selected = {}
  x.register('r-table',selected,{componentVersion:'work'})
  const first = createApp({}).use(Spark.createPlugin({registry:x}))
  const second = createApp({}).use(Spark.createPlugin({registry:y}))
  registerAllRenderers(first)
  registerAllRenderers(second)
  expect(Spark.getRegistry(first)).toBe(x)
  expect(Spark.getRegistry(second)).toBe(y)
  expect(x.get('r-table')?.component).toBe(selected)
  expect(y.get('r-table')?.meta?.['componentVersion']).toBe(version)
  expect(x.get('r-timeline')?.meta?.['componentVersion']).toBe(version)
  expect(Spark.getRegistry().get('r-table')).toBe(original)
  expect(() => registerAllRenderers(createApp({}))).toThrow('SPARK_REGISTRY')
})

it.for([null, undefined, false, 0, []])('rejects invalid implementation %j before changing the selected version', invalid => {
  const registry = Spark.createRegistry()
  const type = 'r-table'
  const check = captureComponentVersionCheck([{type, props: {requiredComponentVersion: '2'}}], registry, 'standard')
  expect(() => registry.register(type, invalid, {componentVersion: '2'})).toThrow(type)
  expect(registry.has(type)).toBe(false)
  expect(check).toThrow('未登记')
  const original = {render: () => null}
  registry.register(type, original, {componentVersion: '1'})
  expect(() => registry.register({type, component: invalid, meta: {componentVersion: '2'}})).toThrow(type)
  expect(registry.get(type)?.component).toBe(original)
  expect(check).toThrow('版本不匹配')
})

it('keeps pinned implementations separate from defaults and rechecks removal at delivery', () => {
  const registry = Spark.createRegistry()
  const type = 'r-table'
  const base = {name: 'Base'}
  const next = {name: 'Next'}
  const install = (componentVersion: string) =>
    registry.register(type, next, {componentVersion}, {pinnedOnly: true})
  registry.register(type, base, {componentVersion: '1'})
  const check = captureComponentVersionCheck(['1', '2'].map(requiredComponentVersion =>
    ({type, props: {requiredComponentVersion}})), registry, 'standard')
  expect(check).toThrow(type)
  install('2')
  expect(registry.get(type)?.component).toBe(base)
  expect(registry.get(type, '2')?.component).toBe(next)
  expect(registry.get(type, '3')).toBeUndefined()
  expect(check).not.toThrow()
  for (const invalid of ['1', '2', '', ' 2']) expect(() => install(invalid)).toThrow(type)
  expect(() => registry.register(type, base, {componentVersion: '2'})).toThrow(type)
  expect(registry.unregister(type, '3')).toBe(false)
  expect(check).not.toThrow()
  expect(registry.unregister(type, '2')).toBe(true)
  expect(check).toThrow(type)
  expect(registry.get(type)?.component).toBe(base)
  install('2')
  expect(check).not.toThrow()
  registry.unregister(type)
  expect(registry.get(type, '2')).toBeUndefined()
})

it('does not substitute an alternate component for a column group projected directly by the table', () => {
  const registry = Spark.createRegistry()
  const type = 'r-column-group'
  expect(() => registry.register(type, {}, {componentVersion: '2'}, {pinnedOnly: true})).toThrow(type)
  registry.register(type, {}, {componentVersion: '1'})
  registry.register(type, {}, {componentVersion: '2'}, {pinnedOnly: true})
  const check = captureComponentVersionCheck([{type, props: {requiredComponentVersion: '2'}}], registry, 'standard')
  expect(check).toThrow('版本不匹配')
})
