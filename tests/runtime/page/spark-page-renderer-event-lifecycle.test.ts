import {flushPromises,mount} from '@vue/test-utils'
import {defineComponent,h,KeepAlive,markRaw,ref} from 'vue'
import {createMemoryHistory,createRouter} from 'vue-router'
import {expect,it} from 'vitest'
import {Spark,SparkPageRenderer} from '@spark-appworks/spark-component'
import {DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime,PageTool} from '@spark-appworks/spark-project-model'

const ITEMS_VIEW = 'SCENE@Items@default' as DataViewKey

function create() {
  const tool=new PageTool({pageId:'events'})
  tool.hydrateFileText('rule.json',JSON.stringify([{type:'RenderProbe'}]))
  tool.hydrateFileText('script.js',`function RenderProbe() {
    return h('div', {}, [h('button', {class:'probe', onClick:function(event){event.preventDefault()}}, 'probe')])
  }`)
  tool.hydrateFileText('style.css','')
  tool.markLoaded()
  return markRaw(new PageRuntime({tool,scenarioIds:[],loadScenario:async()=>{throw Error('静态页不加载场景')}}))
}

it('stops detached Render events on replacement and unmount without disabling the active layout', async () => {
  const router = createRouter({history:createMemoryHistory(),routes:[{path:'/probe',component:defineComponent({render:()=>null})}]})
  await router.push('/probe')
  const routeSnapshot={path:'/probe',fullPath:'/probe',name:null,params:{},query:{},hash:''}
  const click=(element:Element)=>element.dispatchEvent(new MouseEvent('click',{cancelable:true}))
  const first=create(),second=create()
  const visible=ref(true),switched=ref(false)
  const parent=defineComponent({setup:()=>()=>h(KeepAlive,null,()=>visible.value
    ? h(SparkPageRenderer,{routeSnapshot,pageRuntime:switched.value?second:first}) : null)})
  const wrapper=mount(parent,{global:{stubs:{SparkComponentRenderer:false,'spark-component-renderer':false},plugins:[Spark.createPlugin(),router]}})
  let current:Element
  try {
    await flushPromises()
    const original=wrapper.get('.probe').element
    expect(click(original)).toBe(false)
    visible.value=false
    await flushPromises()
    expect(click(original)).toBe(true)
    visible.value=true
    await flushPromises()
    expect(click(wrapper.get('.probe').element)).toBe(false)
    switched.value=true
    await flushPromises()
    current=wrapper.get('.probe').element
    expect(current).not.toBe(original)
    expect(first.destroyed).toBe(false)
    expect(click(original)).toBe(true)
    expect(click(current)).toBe(false)
  } finally {wrapper.unmount();first.dispose();second.dispose()}
    expect(click(current)).toBe(true)
})

it('keeps the other page instance editing after one layout reloads', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/probe', component: defineComponent({render: () => null})}]})
  await router.push('/probe')
  const routeSnapshot = {path: '/probe', fullPath: '/probe', name: null, params: {}, query: {}, hash: ''}
  const clicks: string[] = []
  const create = (owner: string, color: string) => {
    const tool = new PageTool({pageId: owner})
    tool.hydrateFileText('rule.json', JSON.stringify([{type: 'RenderProbe'}]))
    tool.hydrateFileText('script.js', `function RenderProbe() {
      return h('button', {class:'probe-${owner}', onClick:function(event){event.preventDefault(); this.owner='${owner}'}}, '${owner}')
    }`)
    tool.hydrateFileText('style.css', `.probe-${owner}{color:${color}}`)
    tool.markLoaded()
    return markRaw(new PageRuntime({tool, scenarioIds: [], loadScenario: async () => {throw Error('静态页不加载场景')}}))
  }
  const first = create('A', 'red')
  const second = create('B', 'blue')
  const reload = ref(0)
  const parent = defineComponent({setup: () => () => h('div', [
    h('section', {class: 'call-a'}, [h(SparkPageRenderer, {key: reload.value, routeSnapshot, pageRuntime: first})]),
    h('section', {class: 'call-b'}, [h(SparkPageRenderer, {routeSnapshot, pageRuntime: second})]),
  ])})
  const wrapper = mount(parent, {global: {stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false}, plugins: [Spark.createPlugin(), router]}})
  const click = (selector: string) => wrapper.get(selector).element.dispatchEvent(new MouseEvent('click', {cancelable: true}))
  try {
    await flushPromises()
    expect(wrapper.get('.call-a .probe-A').text()).toBe('A')
    expect(wrapper.get('.call-b .probe-B').text()).toBe('B')
    expect(wrapper.html()).toContain('.probe-A')
    expect(wrapper.html()).toContain('.probe-B')
    expect(click('.call-a .probe-A')).toBe(false)
    expect(click('.call-b .probe-B')).toBe(false)
    reload.value += 1
    await flushPromises()
    expect(wrapper.get('.call-a .probe-A').text()).toBe('A')
    expect(wrapper.get('.call-b .probe-B').text()).toBe('B')
    expect(click('.call-b .probe-B')).toBe(false)
    expect(wrapper.html()).toContain('.probe-B')
    expect(second.destroyed).toBe(false)
  } finally {wrapper.unmount(); first.dispose(); second.dispose()}
})

it('keeps the explicit current row and draft when the same PageRuntime remounts its renderer', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/probe', component: defineComponent({render: () => null})}]})
  await router.push('/probe')
  const routeSnapshot = {path: '/probe', fullPath: '/probe', name: null, params: {}, query: {}, hash: ''}
  const tool = new PageTool({pageId: 'items'})
  tool.hydrateFileText('rule.json', JSON.stringify([{type: 'RenderProbe'}]))
  tool.hydrateFileText('script.js', `function RenderProbe() { return h('div', {class:'probe'}, 'probe') }`)
  tool.hydrateFileText('style.css', '')
  tool.markLoaded()
  const runtime = markRaw(new PageRuntime({
    tool, scenarioIds: ['SCENE'],
    loadScenario: async () => DataSet.fromJson({
      scenarioId: 'SCENE', dataSetName: 'Items',
      tables: {Items: {
        tableName: 'Items', modelBinding: {modelId: 'MODEL', modelName: 'Items'},
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}],
        views: {default: {autoLoad: false, rows: [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}]}},
      }},
    }),
  }))
  const reload = ref(0)
  const parent = defineComponent({setup: () => () => h(SparkPageRenderer, {key: reload.value, routeSnapshot, pageRuntime: runtime})})
  const wrapper = mount(parent, {global: {stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false}, plugins: [Spark.createPlugin(), router]}})
  try {
    await flushPromises()
    const view = runtime.getDataSet('SCENE')?.getView('Items', 'default')
    if (!view) throw new Error('Items@default missing')
    view.setCurrentRowById('B')
    view.setSelectedRows([view.rows[1]!])
    view.updateEditingValue('B', 'name', 'draft-B')
    expect(view.currentRow?.['id']).toBe('B')
    expect(view.currentRowExplicit).toBe(true)
    reload.value += 1
    await flushPromises()
    expect(runtime.destroyed).toBe(false)
    expect(view.currentRow?.['id']).toBe('B')
    expect(view.selectedRows.map(row => row['id'])).toEqual(['B'])
    expect(view.currentRowExplicit).toBe(true)
    expect(view.selectionExplicit).toBe(true)
    expect(view.getEditingPatch('B')).toEqual({name: 'draft-B'})
  } finally {wrapper.unmount(); runtime.dispose()}
})

it('keeps same-named views isolated across two page instances', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/probe', component: defineComponent({render: () => null})}]})
  await router.push('/probe')
  const routeSnapshot = {path: '/probe', fullPath: '/probe', name: null, params: {}, query: {}, hash: ''}
  const create = (pageId: string) => {
    const tool = new PageTool({pageId})
    tool.hydrateFileText('rule.json', JSON.stringify([{type: 'RenderProbe', props: {dataViewKey: ITEMS_VIEW}}]))
    tool.hydrateFileText('script.js', `function RenderProbe() { return h('div', {class:'probe-${pageId}'}, '${pageId}') }`)
    tool.hydrateFileText('style.css', '')
    tool.markLoaded()
    return markRaw(new PageRuntime({
      tool, scenarioIds: ['SCENE'], mainScenarioId: 'SCENE',
      loadScenario: async () => DataSet.fromJson({
        scenarioId: 'SCENE', dataSetName: 'Items',
        tables: {Items: {
          tableName: 'Items', modelBinding: {modelId: 'MODEL', modelName: 'Items'},
          columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}],
          views: {default: {autoLoad: false, rows: [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}]}},
        }},
      }),
    }))
  }
  const first = create('A')
  const second = create('B')
  const parent = defineComponent({setup: () => () => h('div', [
    h('section', {class: 'call-a'}, [h(SparkPageRenderer, {routeSnapshot, pageRuntime: first})]),
    h('section', {class: 'call-b'}, [h(SparkPageRenderer, {routeSnapshot, pageRuntime: second})]),
  ])})
  const wrapper = mount(parent, {global: {stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false}, plugins: [Spark.createPlugin(), router]}})
  try {
    await flushPromises()
    const firstView = first.resolveView(ITEMS_VIEW)
    const secondView = second.resolveView(ITEMS_VIEW)
    if (!firstView || !secondView) throw new Error('Items@default missing')
    expect(firstView).not.toBe(secondView)
    expect(first.resolveView('Items@default')).toBe(firstView)
    expect(second.resolveView('Items@default')).toBe(secondView)
    expect(() => first.resolveView('OTHER@Items@default')).toThrow('未声明')
    firstView.setCurrentRowById('B')
    firstView.setSelectedRows([firstView.rows[1]!])
    firstView.updateEditingValue('B', 'name', 'draft-A')
    expect(firstView.currentRow?.['id']).toBe('B')
    expect(firstView.selectionExplicit).toBe(true)
    expect(firstView.getEditingPatch('B')).toEqual({name: 'draft-A'})
    expect(secondView.currentRow?.['id']).toBe('A')
    expect(secondView.currentRowExplicit).toBe(false)
    expect(secondView.selectedRows.map(row => row['id'])).toEqual(['A'])
    expect(secondView.selectionExplicit).toBe(false)
    expect(secondView.getEditingPatch('B')).toBeUndefined()
    first.dispose()
    expect(() => first.resolveView(ITEMS_VIEW)).toThrow('PAGE_RUNTIME_DESTROYED')
    expect(second.destroyed).toBe(false)
    secondView.setCurrentRowById('B')
    secondView.setSelectedRows([secondView.rows[1]!])
    secondView.updateEditingValue('B', 'name', 'draft-B')
    expect(secondView.currentRow?.['id']).toBe('B')
    expect(secondView.currentRowExplicit).toBe(true)
    expect(secondView.getEditingPatch('B')).toEqual({name: 'draft-B'})
  } finally {wrapper.unmount(); if (!first.destroyed) first.dispose(); second.dispose()}
})

it('keeps same-table named views independent inside one page call', async () => {
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/probe', component: defineComponent({render: () => null})}]})
  await router.push('/probe')
  const routeSnapshot = {path: '/probe', fullPath: '/probe', name: null, params: {}, query: {}, hash: ''}
  const pendingKey = 'SCENE@Items@pending' as DataViewKey
  const detailKey = 'SCENE@Items@detail' as DataViewKey
  const tool = new PageTool({pageId: 'items'})
  tool.hydrateFileText('rule.json', JSON.stringify([
    {type: 'RenderProbe', props: {dataViewKey: pendingKey}},
    {type: 'RenderProbe', props: {dataViewKey: detailKey}},
  ]))
  tool.hydrateFileText('script.js', `function RenderProbe() { return h('div', {class:'probe'}, 'probe') }`)
  tool.hydrateFileText('style.css', '')
  tool.markLoaded()
  const runtime = markRaw(new PageRuntime({
    tool, scenarioIds: ['SCENE'], mainScenarioId: 'SCENE',
    loadScenario: async () => DataSet.fromJson({
      scenarioId: 'SCENE', dataSetName: 'Items',
      tables: {Items: {
        tableName: 'Items', modelBinding: {modelId: 'MODEL', modelName: 'Items'},
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'name', type: 'string'}],
        views: {
          default: {autoLoad: false, rows: [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}]},
          pending: {autoLoad: false, rows: [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}]},
          detail: {autoLoad: false, rows: [{id: 'A', name: 'first'}, {id: 'B', name: 'second'}]},
        },
      }},
    }),
  }))
  const wrapper = mount(SparkPageRenderer, {props: {routeSnapshot, pageRuntime: runtime}, global: {stubs: {SparkComponentRenderer: false, 'spark-component-renderer': false}, plugins: [Spark.createPlugin(), router]}})
  try {
    await runtime.load()
    await flushPromises()
    const pending = runtime.resolveView(pendingKey)
    const detail = runtime.resolveView(detailKey)
    if (!pending || !detail) throw new Error('named views missing')
    expect(pending).not.toBe(detail)
    expect(pending.dataTable).toBe(detail.dataTable)
    pending.setCurrentRowById('B')
    pending.setSelectedRows([pending.rows[1]!])
    pending.updateEditingValue('B', 'name', 'draft-pending')
    expect(pending.currentRow?.['id']).toBe('B')
    expect(pending.currentRowExplicit).toBe(true)
    expect(pending.selectionExplicit).toBe(true)
    expect(pending.getEditingPatch('B')).toEqual({name: 'draft-pending'})
    expect(detail.currentRow?.['id']).toBe('A')
    expect(detail.currentRowExplicit).toBe(false)
    expect(detail.selectedRows.map(row => row['id'])).toEqual(['A'])
    expect(detail.selectionExplicit).toBe(false)
    expect(detail.getEditingPatch('B')).toBeUndefined()
    expect(() => runtime.resolveView('OTHER@Items@pending')).toThrow('未声明')
    expect(runtime.resolveView('SCENE@Items@missing')).toBeUndefined()
  } finally {wrapper.unmount(); runtime.dispose()}
})
