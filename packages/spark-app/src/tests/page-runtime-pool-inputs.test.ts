import {expect, it, vi} from 'vitest'
import {createApp, defineComponent, h} from 'vue'
import type {PageCommandHost} from '@spark-appworks/spark-component'
import {createMemoryHistory, createRouter} from 'vue-router'
import {PageRuntimePool} from '../router/page-runtime-pool'

it.each(['nodeInputs', 'viewInputs', 'pageInputs'])('keeps %s out of a configuration route snapshot', async key => {
  const page = defineComponent({})
  const router = createRouter({history: createMemoryHistory(), routes: [{
    path: '/orders', component: page,
    meta: {type: 'config-page', nodeId: 'pending', tool: {projectId: 'APP', pageId: 'orders'}},
  }]})
  const preparePageCall = vi.fn(() => ({
    scenarioInputs: {}, nodeInputs: {declarations: {mode: {type: 'string' as const, fixed: 'pending'}}, args: {}},
    assertCurrent() {},
  }))
  const readPageFiles = vi.fn(), loadScenario = vi.fn()
  const pool = new PageRuntimePool({pageComponent: page, readPageFile: undefined, readPageFiles, loadScenario,
    preparePageCall, readNavTree: () => null, refreshRoutes: async () => undefined})
  try {
    for (const suffix of [key, `${key}=&${key}=all`, `${key}=%7B%7D`, `filter=a?b&${key}=all`]) {
      await router.push(`/orders?${suffix}`)
      expect(() => pool.getPageRuntime(router.currentRoute.value)).toThrow(key)
      expect(() => pool.getPageRuntime({...router.currentRoute.value, query: {}})).toThrow(key)
    }
    expect(preparePageCall).not.toHaveBeenCalled()
    expect(readPageFiles).not.toHaveBeenCalled()
    expect(loadScenario).not.toHaveBeenCalled()
    await router.push('/orders?filter=all')
    expect(pool.getPageRuntime(router.currentRoute.value)?.call.pageInputs).toEqual({mode: 'pending'})
  } finally {pool.invalidatePageRuntimes()}
})

it('keeps each command source on its own page instance', async () => {
  const page = defineComponent((props: {host: PageCommandHost}) =>
    () => h('button', {disabled: !props.host.supportsCommand?.('submit')}), {props:['host']})
  const router = createRouter({history:createMemoryHistory(),routes:[{
    path:'/orders',component:page,meta:{type:'config-page',nodeId:'pending',tool:{projectId:'APP',pageId:'orders'}},
  }]})
  const invoke = vi.fn()
  const pool = new PageRuntimePool({pageComponent:page,readPageFile:undefined,loadScenario:undefined,
    readNavTree:()=>null,refreshRoutes:async()=>undefined,
    preparePageCall: route => ({
      scenarioInputs:{},assertCurrent() {},
      createHost:runtime=>({
        runtime,assertCurrent() {},invoke,
        supportsCommand(name) {return this.runtime === runtime && name === route.query['command']},
      }),
    }),
  })
  const root = document.createElement('div')
  const apps: ReturnType<typeof createApp>[] = []
  try {
    for (const command of ['read','submit']) {
      await router.push({path:'/orders',query:{command}})
      const view = pool.getPageRuntimeView(router.currentRoute.value)
      if (!view) throw Error('Missing orders page')
      const app = createApp(view)
      apps.push(app)
      app.mount(root.appendChild(document.createElement('div')))
    }
    expect(Array.from(root.querySelectorAll('button'),button=>button.disabled)).toEqual([true,false])
    expect(invoke).not.toHaveBeenCalled()
  } finally {
    for (const app of apps) app.unmount()
    pool.invalidatePageRuntimes()
  }
})

it.each(['missing', 'other'])('rejects a published route if its application projection is %s', async mode => {
  const page = defineComponent({})
  const tool = {projectId: 'APP', pageId: 'orders'}
  const router = createRouter({history: createMemoryHistory(), routes: [{
    path: '/orders', component: page, meta: {type: 'config-page', nodeId: 'pending', tool},
  }]})
  await router.push('/orders')
  const tree = {projectId: 'APP', title: 'App', childPlacement: 'header' as const,
    items: [{id: 'pending', title: 'Orders', path: '/orders', tool}]}
  const resolvePageNavigationReceipt = vi.fn()
  const pool = new PageRuntimePool({pageComponent: page, readPageFile: undefined, loadScenario: vi.fn(),
    resolvePageNavigationReceipt, readNavTree: () => tree, refreshRoutes: async () => undefined,
    readApplicationNavTree: () => mode === 'other' ? {...tree, projectId: 'OTHER'} : null})
  try {
    expect(pool.getPageRuntime(router.currentRoute.value)).toBeUndefined()
    expect(resolvePageNavigationReceipt).not.toHaveBeenCalled()
  } finally {pool.invalidatePageRuntimes()}
})
