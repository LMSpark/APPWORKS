import { expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createDynamicRouter, type RuntimeNavigation } from '@spark-appworks/spark-app'
import { DataSet } from '@spark-appworks/spark-data'
import { createPageToolPublicationManifest } from '@/platform-adapters/page-delivery/page-tool-publication'
import { assembleLowcodeRuntimeNavigation } from '@/platform-adapters/application-access/lowcode-navigation'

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

it.each(['published', 'design'])('switches people with different nodes sharing the same orders page and scenario (%s)', async mode => {
  const files = [{fileName: 'rule.json', version: 1, text: '[]'},
    {fileName: 'script.js', version: 1, text: ''}, {fileName: 'style.css', version: 1, text: ''}] as const
  const manifest = await createPageToolPublicationManifest({pageId: 'orders-tool', files,
    pagedata: [{scenarioId: 'WORK', version: 1, sourceRevision: 'work-v1', text: '{"scenarioId":"WORK","tables":{}}'}]})
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  const nodes = ['mine', 'team']
  let person = 'A'
  const loadNavigation = async () => assembleLowcodeRuntimeNavigation({
    applicationName: '工单', projectId: 'APP', navigationRootId: 'ROOT',
    records: nodes.map(nodeId => ({
      projectId: 'APP', nodeId, parentNodeId: '', kind: 'page', capability: { name: '工单' }, source: {},
      navigation: { title: '工单', order: 0, publishInMenu: true, showChildren: true, beginGroup: false, target: 'cfg:orders-tool' },
      dataSpace: { scenarioId: 'WORK', models: [] },
    })),
    authorization: { contexts: [], items: [
      { id: person === 'A' ? 'mine' : 'team', target: 'cfg:orders-tool', targetKind: 'cfg', formKey: 'WORK', children: [] },
    ] },
  })
  const reads: string[] = []
  const receipts: string[] = []
  const dynamic = createDynamicRouter({
    router, applicationPathPrefix: '/apps/:projectId', pageComponent: defineComponent({}), loadNavigation,
    readNavigationScope: () => ({ projectId: 'APP', scopeKey: person }),
    readPageFile: async command => command.fileName === 'rule.json' ? '[]' : '',
    ...(mode === 'published' ? {resolvePageNavigationReceipt: async command => {
      receipts.push(command.nodeId)
      return {state: 'READY' as const, files, assertCurrent() {},
        publication: {manifest, publicationRef: manifest.sourceRevision, assertCurrent() {}}}
    }} : {}),
    loadScenario: async ({ scenarioId }) => {
      reads.push(person)
      return DataSet.fromJson({ scenarioId, dataSetName: scenarioId, tables: {} })
    },
  })
  await dynamic.registerRoutes()
  const address = (node: string) => `/apps/APP/__page/${node}?scenarioId=WORK`
  for (const [who, allowed, removed] of [['A', 'mine', 'team'], ['B', 'team', 'mine'], ['A', 'mine', 'team']] as const) {
    if (who !== person) {
      person = who
      await dynamic.refreshRoutes()
      const stale = dynamic.getPageRuntime(router.currentRoute.value)
      if (mode === 'published') expect(stale).toBeUndefined()
      else await expect(stale!.load()).rejects.toThrow('蓝图工具绑定已改变')
    }
    const menu = dynamic.getApplicationNavTree()!
    expect(menu.items.filter(item => nodes.includes(item.id)).map(item => item.id)).toEqual([allowed])
    expect(router.resolve(address(removed)).matched).toHaveLength(0)
    expect(`/apps/APP${menu.homePath}`).toBe(address(allowed))
    await router.push(address(allowed))
    await dynamic.getPageRuntime(router.currentRoute.value)!.load()
  }
  expect(reads).toEqual(['A', 'B', 'A'])
  expect(receipts).toEqual(mode === 'published' ? ['mine', 'team', 'mine'] : [])
  dynamic.disposePageRuntimes()
})
