import {flushPromises,mount} from '@vue/test-utils'
import {defineComponent,h,KeepAlive,markRaw,ref} from 'vue'
import {createMemoryHistory,createRouter} from 'vue-router'
import {expect,it} from 'vitest'
import {Spark,SparkPageRenderer} from '@spark-appworks/spark-component'
import {DataSet} from '@spark-appworks/spark-data'
import {PageRuntime,PageTool} from '@spark-appworks/spark-project-model'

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
