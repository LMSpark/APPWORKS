import {flushPromises,mount} from '@vue/test-utils'
import {defineComponent,h,KeepAlive,markRaw,ref} from 'vue'
import {createMemoryHistory,createRouter} from 'vue-router'
import {expect,it} from 'vitest'
import {Spark,SparkPageRenderer} from '@spark-appworks/spark-component'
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
