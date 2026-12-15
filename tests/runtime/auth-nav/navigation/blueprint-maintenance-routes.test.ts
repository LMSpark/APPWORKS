import {expect,it} from 'vitest'
import {defineComponent} from 'vue'
import {createMemoryHistory,createRouter} from 'vue-router'
import {createDynamicRouter} from '@spark-appworks/spark-app'
import type {ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import {assembleLowcodeRuntimeNavigation} from '@/platform-adapters/application-access/lowcode-navigation'

function page(nodeId:string,order:number,parentNodeId:string,target='cfg:orders'):ProjectBlueprintRecord {
  return {nodeId,parentNodeId,projectId:'PROJECT-1',kind:'page',capability:{name:nodeId},
    navigation:{title:nodeId,order,target,publishInMenu:true,showChildren:true,beginGroup:false},
    dataSpace:{scenarioId:'WORK',models:[]},source:{}}
}

it.each(['broken','hidden','ungranted'])('keeps a promoted child under its maintenance boundary when the parent is %s',async mode=>{
  const group:ProjectBlueprintRecord = {nodeId:'GROUP',parentNodeId:'',projectId:'PROJECT-1',kind:'module',
    capability:{name:'任务'},navigation:{title:'任务',order:0,publishInMenu:true,showChildren:true,beginGroup:false},source:{}}
  const target = mode === 'broken' ? 'cfg:dispatch?scenarioInputs=invalid' : 'cfg:dispatch'
  const parent = page('PARENT',0,'GROUP',target)
  const child = page('CHILD',1,'PARENT')
  const sibling = page('READY',2,'')
  const grant = (id:string) => ({id,target:'cfg:orders',targetKind:'cfg' as const,formKey:'WORK',children:[]})
  const items = [{id:'GROUP',target:'',targetKind:'empty' as const,formKey:null,children:[]},
    ...(mode === 'ungranted' ? [] : [{...grant('PARENT'),target}]),grant('CHILD'),grant('READY')]
  const project = (paused:boolean) => assembleLowcodeRuntimeNavigation({
    applicationName:'工单',projectId:'PROJECT-1',navigationRootId:'ROOT',
    records:[paused ? {...group,capability:{...group.capability,deliveryStatus:'maintenance'}} : group,
      {...parent,navigation:{...parent.navigation!,publishInMenu:mode !== 'hidden'}},child,sibling],
    authorization:{items,contexts:[]},
  })
  for (const paused of [true,false]) {
    const menu = project(paused)
    const router = createRouter({history:createMemoryHistory(),routes:[]})
    await createDynamicRouter({router,pageComponent:defineComponent({}),applicationPathPrefix:'/apps/:projectId',
      loadNavigation:async()=>menu}).registerRoutes()
    const direct = (id:string) => router.resolve(`/apps/PROJECT-1/__page/${id}?scenarioId=WORK`).matched.length
    expect(direct('READY')).toBe(1)
    expect(direct('CHILD')).toBe(paused ? 0 : 1)
    expect(menu.homePath).toBe(`/__page/${paused ? 'READY' : 'CHILD'}?scenarioId=WORK`)
  }
})
