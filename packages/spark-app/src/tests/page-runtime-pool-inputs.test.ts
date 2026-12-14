import {expect, it, vi} from 'vitest'
import {defineComponent} from 'vue'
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
