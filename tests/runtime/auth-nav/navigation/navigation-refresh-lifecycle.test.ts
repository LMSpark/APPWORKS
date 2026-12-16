import { expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createDynamicRouter, type RuntimeNavigation } from '@spark-appworks/spark-app'
import { DataSet } from '@spark-appworks/spark-data'

/** 同一应用换人或换企业时保留工单地址，用独有节点区分各次菜单。 */
function orders(marker: string): RuntimeNavigation {
  return { id: marker, projectId: 'APP', title: marker, childPlacement: 'header', items: [
    { id: 'orders', title: '工单', itemKind: 'page', path: '/__page/orders?scenarioId=WORK',
      tool: { projectId: 'APP', pageId: 'orders-tool' } },
    { id: marker, title: marker, itemKind: 'system-page', path: `/${marker}` },
  ] }
}

it.each(['tenant-B/person-A', 'tenant-A/person-B', 'logout'])('retires the loaded page before late navigation returns after %s', async next => {
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  let scopeKey = 'tenant-A/person-A'
  let release: () => void = () => { throw Error('refresh did not start') }
  const loadNavigation = vi.fn(async () => orders('current'))
    .mockResolvedValueOnce(orders('original'))
    .mockImplementationOnce(() => new Promise<RuntimeNavigation>(resolve => { release = () => resolve(orders('late')) }))
  const dynamic = createDynamicRouter({
    router, applicationPathPrefix: '/apps/:projectId', pageComponent: defineComponent({}),
    isAuthenticated: () => scopeKey !== 'logout', readNavigationScope: () => ({ projectId: 'APP', scopeKey }),
    preAuthNavTree: { id: 'public', title: '登录', childPlacement: 'header', items: [
      { id: 'login', title: '登录', itemKind: 'system-page', path: '/login' },
    ] },
    loadNavigation, readPageFile: async command => command.fileName === 'rule.json' ? '[]' : '',
    loadScenario: async ({ scenarioId }) => DataSet.fromJson({ scenarioId, dataSetName: scenarioId, tables: {} }),
  })
  await dynamic.registerRoutes()
  const path = '/apps/APP/__page/orders?scenarioId=WORK'
  await router.push(path)
  const original = dynamic.getPageRuntime(router.currentRoute.value)!
  await original.load()
  const data = original.getDataSet('WORK')!
  expect(data.destroyed).toBe(false)
  expect(router.hasRoute('nav-original')).toBe(true)
  const pending = dynamic.refreshRoutes()
  scopeKey = next
  await dynamic.refreshRoutes()
  expect(original.destroyed).toBe(true)
  expect(data.destroyed).toBe(true)
  expect(dynamic.getNavTree()?.id).toBe(next === 'logout' ? 'public' : 'current')
  release()
  await pending
  expect(dynamic.getPageRuntimeById(original.instanceId)).toBeUndefined()
  expect(router.hasRoute('nav-original')).toBe(false)
  expect(router.hasRoute('nav-late')).toBe(false)
  expect(dynamic.getNavTree()?.id).toBe(next === 'logout' ? 'public' : 'current')
  if (next === 'logout') {
    expect(dynamic.getApplicationNavTree()).toBeNull()
    expect(dynamic.getRegisteredRoutes()).toEqual(['/login'])
    expect(loadNavigation).toHaveBeenCalledTimes(2)
    return
  }
  expect(router.hasRoute('nav-current')).toBe(true)
  await router.push(path)
  const current = dynamic.getPageRuntime(router.currentRoute.value)!
  await current.load()
  expect(current.instanceId).not.toBe(original.instanceId)
  expect(current.getDataSet('WORK')?.destroyed).toBe(false)
  dynamic.disposePageRuntimes()
})
