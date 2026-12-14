import {it,expect,vi} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import {defineComponent,h,markRaw} from 'vue'
import {createRouter,createMemoryHistory} from 'vue-router'
import ElementPlus from 'element-plus'
import {Spark,SparkPageRenderer,registerAllRenderers} from '@spark-appworks/spark-component'
import {PageRuntime,PageTool} from '@spark-appworks/spark-project-model'
import {executeActionDescriptor} from '../../../packages/spark-component/src/page/actions/action-executor'
import {createTestPageService} from '../../support/helpers/page-service-host'

const routeSnapshot={path:'/pages/test',fullPath:'/pages/test',name:'test',params:{},query:{},hash:''}

  it.each(['r-dialog','r-drawer'])('opens the named overlay only in the originating page for %s',async type=>{
    const router=createRouter({history:createMemoryHistory(),routes:[{path:'/',component:defineComponent({render:()=>h('div')})}]})
    await router.push('/')
    registerAllRenderers()
    const runtimes:PageRuntime[]=[]
    const Overlay=defineComponent({props:{modelValue:Boolean},setup:props=>()=>h('span',{'data-open':String(props.modelValue)})})
    function renderPage(pageId:string) {
      const tool=new PageTool({pageId})
      tool.hydrateFileText('rule.json',JSON.stringify([
        {type:'r-button',id:'launch',props:{label:'详情',onClick:{action:'open',target:'detail'}}},
        {type,id:'panel',props:{name:'detail'}},
      ]))
      tool.markLoaded()
      const pageRuntime=markRaw(new PageRuntime({tool,scenarioIds:[],loadScenario:vi.fn()}))
      runtimes.push(pageRuntime)
      return mount(SparkPageRenderer,{props:{routeSnapshot,pageRuntime},global:{
        plugins:[ElementPlus,Spark.createPlugin(),router],stubs:{SparkComponentRenderer:false,ElDrawer:Overlay,ElDialog:Overlay},
      }})
    }
    const first=renderPage('first'),second=renderPage('second')
    try {
      await flushPromises()
      expect(first.get('[data-open]').attributes('data-open')).toBe('false')
      await first.get('button').trigger('click')
      await flushPromises()
      expect(first.get('[data-open]').attributes('data-open')).toBe('true')
      expect(second.get('[data-open]').attributes('data-open')).toBe('false')
    } finally { first.unmount();second.unmount();for(const runtime of runtimes) runtime.dispose() }
  })

it.each(['missing','remount','hidden','release','stable'])('continues open only for the original visible overlay after %s',async mode=>{
  const service={...createTestPageService(),showMessage:vi.fn()}
  let active=true
  const api={open:vi.fn(()=>{if(mode==='release') active=false}),isVisible:()=>mode!=='hidden'}
  const next={open:vi.fn(),isVisible:()=>true}
  let current=mode==='missing'?null:api
  service.showConfirm=async()=>{
    if(mode==='remount'||mode==='missing') current=next
    return true
  }
  const ctx={getDataSet:()=>null,resolveView:()=>null,getRouter:()=>null,getPageService:()=>service,isCurrent:()=>active,resolveOverlay:()=>current}
  await executeActionDescriptor({action:'confirm',message:'go',onConfirm:{action:'open',target:'detail',
    then:{action:'show-message',message:'done'}}},ctx)
  expect(next.open).not.toHaveBeenCalled()
  expect(api.open).toHaveBeenCalledTimes(['missing','remount'].includes(mode)?0:1)
  if(mode==='stable') expect(service.showMessage).toHaveBeenCalledWith('done',expect.anything())
  else expect(service.showMessage).not.toHaveBeenCalled()
})
