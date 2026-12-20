import {expect,it} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, reactive} from 'vue'
import AppBreadcrumb from '@/layout/AppBreadcrumb.vue'
import {createMemoryHistory,createRouter} from 'vue-router'
import {createDynamicRouter, SYSTEM_PAGE_NAVIGATION_ID_QUERY, useNavigation, type NavigationContext} from '@spark-appworks/spark-app'
import type {ProjectBlueprintRecord} from '@spark-appworks/spark-project-model'
import {assembleLowcodeRuntimeNavigation,readLowcodeBusinessHomeCandidates} from '@/platform-adapters/application-access/lowcode-navigation'

function page(nodeId:string,order:number,parentNodeId:string,target='cfg:orders'):ProjectBlueprintRecord {
  return {nodeId,parentNodeId,projectId:'PROJECT-1',kind:'page',capability:{name:nodeId},
    navigation:{title:nodeId,order,target,publishInMenu:true,showChildren:true,beginGroup:false},
    dataSpace:{scenarioId:'WORK',models:[]},source:{}}
}

it('keeps the config navigation hierarchy for direct calls and menu switches with the same tool', async () => {
  const group: ProjectBlueprintRecord = {nodeId:'GROUP', parentNodeId:'', projectId:'PROJECT-1', kind:'module',
    capability:{name:'任务'}, navigation:{title:'任务', order:0, publishInMenu:true, showChildren:true, beginGroup:false}, source:{}}
  const records = [page('ORDER', 1, 'GROUP'), page('OTHER', 2, 'GROUP')]
  const menu = reactive(assembleLowcodeRuntimeNavigation({
    applicationName:'工单', projectId:'PROJECT-1', navigationRootId:'ROOT',
    records:[group, ...records.map(record => ({...record, navigation:{...record.navigation!, title:'工单'}}))],
    authorization:{items:[{id:'GROUP', target:'', targetKind:'empty', formKey:null, children:records.map(record => ({
      id:record.nodeId, target:'cfg:orders', targetKind:'cfg' as const, formKey:'WORK', children:[],
    }))}], contexts:[]},
  }))
  const router = createRouter({history:createMemoryHistory(), routes:[]})
  const dynamic = createDynamicRouter({router, pageComponent:defineComponent({}), applicationPathPrefix:'/apps/:projectId',
    loadNavigation:async () => menu})
  await dynamic.registerRoutes()
  await router.push('/apps/PROJECT-1/__page/ORDER?scenarioId=WORK&ticket=42#detail')
  const context: {nav?: NavigationContext} = {}
  const wrapper = mount(defineComponent({setup() {
    context.nav = useNavigation(menu)
    return () => h(AppBreadcrumb)
  }}), {global:{plugins:[router], stubs:{DisplayIcon:true}}})
  try {
    const nav = context.nav!
    const crumbs = () => wrapper.findAll('.app-breadcrumb__item').map(item => item.text())
    expect(crumbs()).toEqual(['任务', '工单'])
    expect(nav.regionItems.value.sidebar.map(item => item.id)).toEqual(['ORDER', 'OTHER'])
    expect(nav.activePath.value.map(item => item.id)).toEqual(['GROUP', 'ORDER'])
    nav.navigateTo(nav.regionItems.value.sidebar[1]!)
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/apps/PROJECT-1/__page/OTHER?scenarioId=WORK')
    expect(nav.activePath.value.map(item => item.id)).toEqual(['GROUP', 'OTHER'])
    expect(crumbs()).toEqual(['任务', '工单'])
    menu.items = [{...menu.items[0]!, children:menu.items[0]!.children!.filter(item => item.id === 'ORDER')}]
    await flushPromises()
    expect(nav.activePath.value).toEqual([])
    expect(nav.regionItems.value.sidebar).toEqual([])
  } finally {
    wrapper.unmount()
    dynamic.disposePageRuntimes()
  }
})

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

it('reprojects same-title tasks from the current project after revocation and restoration', async () => {
  const group: ProjectBlueprintRecord = {nodeId:'GROUP', parentNodeId:'', projectId:'PROJECT-1', kind:'module',
    capability:{name:'任务'}, navigation:{title:'任务', order:0, publishInMenu:true, showChildren:true, beginGroup:false}, source:{}}
  const task = (id: string, publishInMenu = true) => {
    const node = page(id, 0, 'GROUP')
    return {...node, navigation:{...node.navigation!, title:'工单', publishInMenu}}
  }
  const records = [group, {...task('ORDER'), projectId:'PROJECT-2'}, task('ORDER'), task('HIDDEN', false),
    task('OTHER'), {...task('FOREIGN'), projectId:'PROJECT-2'}, page('READY', 2, '')]
  const grant = (id: string) => ({id, target:'cfg:orders', targetKind:'cfg' as const, formKey:'WORK', children:[]})
  const project = (allowed: boolean) => assembleLowcodeRuntimeNavigation({
    applicationName:'工单', projectId:'PROJECT-1', navigationRootId:'ROOT', records,
    authorization:{items:[{id:'GROUP', target:'', targetKind:'empty', formKey:null,
      children:[grant('HIDDEN'), grant('FOREIGN'), ...(allowed ? [grant('ORDER')] : [])]}, grant('READY')], contexts:[]},
  })
  let menu = project(true)
  const router = createRouter({history:createMemoryHistory(), routes:[]})
  const dynamic = createDynamicRouter({router, pageComponent:defineComponent({}), applicationPathPrefix:'/apps/:projectId',
    loadNavigation:async () => menu})
  await dynamic.registerRoutes()
  const check = (allowed: boolean) => {
    expect(menu.items.find(item => item.id === 'GROUP')?.children?.map(item => item.id)).toEqual(allowed ? ['ORDER'] : [])
    expect(menu.homePath).toBe(allowed ? '/__page/ORDER?scenarioId=WORK' : '/__page/READY?scenarioId=WORK')
    const routes = router.getRoutes().filter(route => route.path.includes('/__page/')).map(route => route.path.split('/').pop())
    expect(routes.sort()).toEqual(allowed ? ['ORDER', 'READY'] : ['READY'])
  }
  check(true)
  for (const allowed of [false, true]) {
    menu = project(allowed)
    await dynamic.refreshRoutes()
    check(allowed)
  }
})

it.each(['module','service','embedded','unknown'] as const)(
  'withdraws a stale local route after a page becomes %s without dropping an independent call',async kind=>{
    const target = '/orders/dispatch'
    const original = page('DISPATCH',0,'',target)
    const ready = page('READY',1,'')
    const project = (record:ProjectBlueprintRecord) => assembleLowcodeRuntimeNavigation({
      projectId:'PROJECT-1',applicationName:'工单',navigationRootId:'ROOT',records:[record,ready],
      authorization:{items:[
        {id:'DISPATCH',target,targetKind:'route',formKey:'WORK',children:[]},
        {id:'READY',target:'cfg:orders',targetKind:'cfg',formKey:'WORK',children:[]},
      ],contexts:[]},
    })
    let menu = project(original)
    const router = createRouter({history:createMemoryHistory(),routes:[]})
    const dynamic = createDynamicRouter({router,pageComponent:defineComponent({}),applicationPathPrefix:'/apps/:projectId',
      loadNavigation:async()=>menu})
    const registered = () => router.getRoutes().some(route=>route.path.endsWith(target))
    try {
      await dynamic.registerRoutes()
      expect(menu.homePath).toBe(target)
      expect(registered()).toBe(true)
      menu = project({...original,kind})
      await dynamic.refreshRoutes()
      expect(registered()).toBe(false)
      expect(menu.homePath).toBe('/__page/READY?scenarioId=WORK')
      expect(router.resolve('/apps/PROJECT-1/__page/READY?scenarioId=WORK').matched).toHaveLength(1)
      menu = project(original)
      await dynamic.refreshRoutes()
      expect(registered()).toBe(true)
    } finally {dynamic.disposePageRuntimes()}
  })

it.each([0,2])('isolates a Vue call containing a host identity at menu order %i', async order => {
  const marker = SYSTEM_PAGE_NAVIGATION_ID_QUERY
  const good = 'vue:/orders?mode=view&mode=history#details?__sparkNavigationId=fragment'
  const entries = [
    {id:'BAD',target:'vue:/orders?mode=view&%5F%5FsparkNavigationId=READY',order},
    {id:'READY',target:good,order:1},
  ]
  const navigation = assembleLowcodeRuntimeNavigation({
    applicationName:'工单',projectId:'PROJECT-1',navigationRootId:'ROOT',
    records:entries.map(entry => page(entry.id,entry.order,'',entry.target)),
    authorization:{items:entries.map(({id,target})=>({id,target,targetKind:'vue',formKey:'WORK',children:[]})),contexts:[]},
  })
  const path = `/orders?mode=view&mode=history&${marker}=READY#details?__sparkNavigationId=fragment`
  expect(navigation.items.some(item=>item.id==='BAD')).toBe(false)
  expect(navigation.homePath).toBe(path)
  expect(Array.from(readLowcodeBusinessHomeCandidates(navigation))).toEqual([{nodeId:'READY',path}])
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  const component = defineComponent({})
  const dynamic = createDynamicRouter({router,pageComponent:component,applicationPathPrefix:'/apps/:projectId',
    loadNavigation:async()=>navigation,componentMap:{'/orders':component}})
  try {
    await dynamic.registerRoutes()
    await router.push(`/apps/PROJECT-1${path}`)
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
    expect(router.currentRoute.value.query['mode']).toEqual(['view','history'])
    await router.push(`/apps/PROJECT-1${path.replace('=READY','=BAD')}`)
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeUndefined()
  } finally {dynamic.disposePageRuntimes()}
})
