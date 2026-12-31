import { afterEach, beforeEach, expect, expectTypeOf, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { NativePageRuntimeSession, createDynamicRouter, SYSTEM_PAGE_NAVIGATION_ID_QUERY, useNavigation } from '@spark-appworks/spark-app'
import { createPageToolPublicationManifest } from '@spark-appworks/spark-page-delivery'
import { decodeProjectBlueprintRows } from '@spark-appworks/spark-project-model'
import { lowcodeApi, lowcodeHttp } from '@/platform-adapters/lowcode-http'
import { readNavigationAuthorizationDataView } from '@/platform-adapters/resources/shared/navigation-authorization-resource'
import {captureCodeDesignEntry} from '@/platform-adapters/resources/structured-config/data-code/design-entry'
import {LowcodeDataCode} from '@/platform-adapters/resources/structured-config/data-code/resource'
import { indexBlueprintNavigationGrants, verifyLowcodeNativeApplicationPlan } from '@/platform-adapters/application-access/blueprint-navigation-authorization'
import {
  assembleLowcodeRuntimeNavigation, readLowcodeBusinessHomeCandidates, resolveLowcodePageNavigationReceipt,
} from '@/platform-adapters/application-access/lowcode-navigation'
import * as runtimeSpace from '@/platform-adapters/data-space/runtime'

const application = {applicationName: '订单', projectId: 'APP', navigationRootId: 'ROOT'}
const assertCurrent = () => {}
const routePath = '/features/data-platform/structured-config/data-code/ui/data-code-list-page'
const moduleRow = {rowid: 'GROUP', prowid: 'ROOT', conType: 'Model', FunName: '业务', FunOrderValue: 1}
const task = {conType: 'Navitem', NavigationUrl: 'cfg:orders', conid: 'WORK'}
const records = decodeProjectBlueprintRows([
  moduleRow,
  {...task, rowid: 'ORDER', prowid: 'GROUP', FunName: '登记'},
  {...task, rowid: 'READY', prowid: 'ROOT', FunName: '登记', FunOrderValue: 2},
  {...task, rowid: 'NATIVE', prowid: 'GROUP', FunName: '编码', NavigationUrl: `vue:${routePath}`},
].map(row => ({...row, SysId: 'APP', IsShowAtNav: 1})))

type MenuChange = {
  app?: string
  groupParent?: string
  taskParent?: string
  groupStatus?: string
  taskStatus?: string
  mode?: number
}

function menu(change: MenuChange = {}) {
  const leaf = {NavigationType: change.mode, SysId: change.app ?? 'APP', pid: change.taskParent ?? 'GROUP', status: change.taskStatus ?? 'ready', conId: 'WORK'}
  return {Code: 200, Result: {
    TopMenus: [
      {id: 'GROUP', pid: change.groupParent ?? 'ROOT', SysId: 'APP', status: change.groupStatus ?? 'ready'},
      {id: 'READY', pid: 'ROOT', SysId: 'APP', NavigationUrl: 'cfg:orders', conId: 'WORK'},
    ],
    LeftMenus: [
      {...leaf, id: 'ORDER', NavigationUrl: 'cfg:orders'},
      {...leaf, id: 'NATIVE', NavigationUrl: `vue:${routePath}`},
    ],
  }}
}

async function navigation() {
  const authorization = await readNavigationAuthorizationDataView({applicationId: 'APP', navigationRootId: 'ROOT', assertCurrent})
  return assembleLowcodeRuntimeNavigation({...application, records, authorization})
}

beforeEach(() => {
  lowcodeApi.session.save({accessToken: 'test-access', refreshToken: 'test-refresh',
    accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
    identity: {userId: 'USER', account: 'test', displayName: 'Test', enterpriseId: 'ENT',
      enterpriseShortName: 'Enterprise', role: null, raw: {}},
    enterprise: {id: 'ENT', name: 'Enterprise', code: 'ENT', shortName: 'Enterprise', shortCode: 'Enterprise', raw: {}},
  })
  lowcodeApi.application.save({application: {id: 'APP', name: '订单'}, navigationRootId: 'ROOT'})
})

afterEach(() => {
  vi.restoreAllMocks()
  lowcodeApi.application.clear()
  lowcodeApi.session.clear()
})

it('accepts an explicitly published embedded Vue entry, without granting a hidden page or a plain URL', async () => {
  const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(menu({mode: 0}))
  const saved = records.map(row => row.nodeId === 'NATIVE' || row.nodeId === 'ORDER'
    ? {...row, navigation: {...row.navigation!, openMode: 'embedded' as const}} : row)
  const readBlueprintNode = async ({nodeId}: Parameters<typeof runtimeSpace.readLowcodeSavedBlueprintNode>[0]) => saved.find(row => row.nodeId === nodeId)
  const verify = () => verifyLowcodeNativeApplicationPlan({
    projectId: 'APP', nodeId: 'NATIVE', scenarioId: 'WORK', routePath, assertCurrent, readBlueprintNode,
  })
  const authorization = await readNavigationAuthorizationDataView({applicationId:'APP',navigationRootId:'ROOT',assertCurrent})
  const load = () => assembleLowcodeRuntimeNavigation({...application,records:saved,authorization})
  expect(Array.from(readLowcodeBusinessHomeCandidates(load()), item => item.nodeId)).toContain('NATIVE')
  expect(Array.from(readLowcodeBusinessHomeCandidates(load()), item => item.nodeId)).not.toContain('ORDER')
  await expect(verify()).resolves.toBeUndefined()
  request.mockResolvedValue(menu({mode:1}))
  await expect(verify()).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
})

it.each([0,1])('reads the exact hidden child for mode %i and keeps menu and internal revocation independent', async mode => {
  const nodeId = LowcodeDataCode.navigationScenarioId, childId = LowcodeDataCode.designScenarioId
  const [parent, child] = decodeProjectBlueprintRows([
    {rowid:nodeId, SysId:'APP',prowid:'ROOT',conid:nodeId,conType:'Navitem',FunName:'编码',NavigationType:0,
      IsShowAtNav:1,NavigationUrl:`vue:${routePath}`},
    {rowid:childId,SysId:'APP',prowid:nodeId,conid:childId,conType:'Navitem',FunName:'设计',NavigationType:mode,
      IsShowAtNav:0,NavigationUrl:''},
  ])
  if (!parent || !child) throw Error('missing fixture')
  let current = child, available = true
  let childFun: unknown = [{id:childId,granted:true}]
  const request = vi.spyOn(lowcodeHttp,'request').mockImplementation(async config => {
    if (config.url === `/api/Function/GetNavChildPermissions/${nodeId}`) return {Code:200, Result:{childFun}}
    if (config.url !== '/api/FormDesign/GetNavigationMenus/APP/ROOT') throw Error('unexpected navigation request')
    return {Code:200,Result:{TopMenus:available ? [{id:nodeId,pid:'ROOT',SysId:'APP',conId:nodeId,NavigationType:0,NavigationUrl:`vue:${routePath}`}] : []}}
  })
  vi.spyOn(runtimeSpace,'readLowcodeSavedBlueprintNode').mockImplementation(async input =>
    input.nodeId === nodeId ? parent : input.nodeId === childId ? current : undefined)
  const session = new NativePageRuntimeSession()
  const runtime = session.acquire({pageId:routePath,scenarioIds:[],loadScenario:async()=>{throw Error('unexpected')}})
  await runtime.load()
  const entry = captureCodeDesignEntry({projectId:'APP',nodeId,blueprint:true,scenarioId:nodeId,assertCurrent})
  const open = () => session.openChild(entry)
  const call = await open()
  expect(call.reference).toEqual({pageId:routePath.replace('list-page','editor-page'),nodeId:childId,
    scenarioId:childId,mode:mode === 1 ? 'modal' : 'embedded'})
  childFun = [{id:'other',granted:true},{id:childId,granted:false}]
  await expect(call.verify()).rejects.toThrow('原目录')
  await entry.verifyCatalog()
  for (const invalid of [[], [{id:childId,granted:'true'}], [{id:childId,hasPermission:true}],
    [{id:childId,granted:true},{id:childId,granted:true}],null]) {
    childFun = invalid
    await expect(open()).rejects.toThrow()
  }
  childFun = [{id:childId,granted:true}]
  await expect(call.verify()).rejects.toThrow('原调用')
  for (const change of [{parentNodeId:'other'},{projectId:'other'},{dataSpace:{scenarioId:'other',models:[]}},
    {navigation:{...child.navigation!,target:'vue:/other'}},{navigation:{...child.navigation!,publishInMenu:true}}]) {
    current = {...child,...change}
    await expect(open()).rejects.toThrow()
  }
  current = child
  const next = await open()
  available = false
  await expect(next.verify()).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
  const authorization = await readNavigationAuthorizationDataView({applicationId:'APP',navigationRootId:'ROOT',assertCurrent})
  const nav = assembleLowcodeRuntimeNavigation({...application,records:[parent,child],authorization})
  expect(JSON.stringify(nav.items)).not.toContain(routePath)
  available = true
  await (await open()).verify()
  session.dispose()
  expect(request.mock.calls.every(([config])=>config.method === 'GET' && config.cache === false)).toBe(true)
})

it('rejects a different application even when two node IDs, targets and scenarios match', async () => {
  vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(menu({app: 'OTHER'}))
  await expect(navigation()).rejects.toThrow('所属应用')
})

it.each([
  {taskParent: 'OTHER'},
  {taskStatus: 'Maintenance'},
  {groupStatus: 'maintenance'},
  {mode:0}, {mode:1}, {mode:2},
])('refreshes the actual menu, landing, direct route and both page readers together for %j', async change => {
  const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(menu())
  const readBlueprintNode = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async input =>
    records.find(row => row.nodeId === input.nodeId && row.projectId === input.projectId))
  const config = () => resolveLowcodePageNavigationReceipt({
    projectId: 'APP', nodeId: 'ORDER', pageId: 'orders', mainScenarioId: 'WORK', scenarioIds: ['WORK'],
  })
  const native = () => verifyLowcodeNativeApplicationPlan({
    projectId: 'APP', nodeId: 'NATIVE', scenarioId: 'WORK', routePath, assertCurrent, readBlueprintNode,
  })
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const dynamic = createDynamicRouter({router, pageComponent: defineComponent({}), applicationPathPrefix: '/apps/:projectId',
    loadNavigation: navigation})
  const available = (id: string) => router.resolve(`/apps/APP/__page/${id}?scenarioId=WORK`).matched.length
  await dynamic.registerRoutes()
  const homeIds = () => Array.from(readLowcodeBusinessHomeCandidates(dynamic.getApplicationNavTree()!), item => item.nodeId)
  expect(homeIds()).toContain('ORDER')
  expect(available('ORDER')).toBe(1)
  await expect(native()).resolves.toBeUndefined()
  // No publication pointer in this fixture. A valid entry reaches the publication check.
  expect((await config()).state).toBe('MANIFEST_MISSING')
  request.mockResolvedValue(menu(change))
  await dynamic.refreshRoutes()
  expect.soft(homeIds()).toEqual(['READY'])
  expect.soft(available('ORDER')).toBe(0)
  expect(available('READY')).toBe(1)
  expect.soft((await config()).state).toBe(change.mode === undefined ? 'BLUEPRINT_ONLY' : 'IDENTITY_CONFLICT')
  await expect.soft(native()).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
  request.mockResolvedValue(menu())
  await dynamic.refreshRoutes()
  expect(available('ORDER')).toBe(1)
  await expect(native()).resolves.toBeUndefined()
  expect((await config()).state).toBe('MANIFEST_MISSING')
})

it('uses the requested application and root when another application owns the execution scope', async () => {
  lowcodeApi.application.save({application: {id: 'EXEC', name: '目录'}, navigationRootId: 'EXEC-ROOT'})
  const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(menu())
  expect(Array.from(readLowcodeBusinessHomeCandidates(await navigation()), item => item.nodeId)).toContain('ORDER')
  expect(request).toHaveBeenCalledWith(expect.objectContaining({url: '/api/FormDesign/GetNavigationMenus/APP/ROOT'}))
  request.mockResolvedValue(menu({app: 'EXEC'}))
  await expect(navigation()).rejects.toThrow('所属应用')
  request.mockResolvedValue(menu({groupParent: 'EXEC-ROOT'}))
  await expect(navigation()).rejects.toThrow('父键')
})

it.each(['grant', 'blueprint', 'moved', 'missing'])('checks %s across an omitted menu level at refresh and entry', async change => {
  const intermediate = decodeProjectBlueprintRows([
    {...moduleRow, SysId: 'APP', rowid: 'MID', prowid: 'GROUP', IsShowAtNav: 0},
  ])
  const initial = [...intermediate, ...records.map(node => node.parentNodeId === 'GROUP'
    ? {...node, parentNodeId: 'MID', source:{...node.source, prowid:'MID'}} : node)]
  let saved = initial
  const current = (groupStatus: string) => menu({taskParent: 'MID', groupStatus})
  const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(current('ready'))
  const readBlueprintNode = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async input =>
    saved.find(node => node.nodeId === input.nodeId && node.projectId === input.projectId))
  const loadNavigation = async () => {
    const authorization = await readNavigationAuthorizationDataView({applicationId:'APP', navigationRootId:'ROOT', assertCurrent})
    return assembleLowcodeRuntimeNavigation({...application, records:saved, authorization})
  }
  const router = createRouter({history:createMemoryHistory(), routes:[]})
  const dynamic = createDynamicRouter({router, pageComponent:defineComponent({}), applicationPathPrefix:'/apps/:projectId',
    loadNavigation})
  const config = () => resolveLowcodePageNavigationReceipt({
    projectId:'APP', nodeId:'ORDER', pageId:'orders', mainScenarioId:'WORK', scenarioIds:['WORK'],
  })
  const native = () => verifyLowcodeNativeApplicationPlan({
    projectId:'APP', nodeId:'NATIVE', scenarioId:'WORK', routePath, assertCurrent, readBlueprintNode,
  })
  const direct = (id:string) => router.resolve(`/apps/APP/__page/${id}?scenarioId=WORK`).matched.length
  const home = () => Array.from(readLowcodeBusinessHomeCandidates(dynamic.getApplicationNavTree()!), item => item.nodeId)
  try {
    await dynamic.registerRoutes()
    expect(direct('ORDER')).toBe(1)
    await native()
    if (change === 'blueprint') saved = initial.map(row => row.nodeId === 'GROUP'
      ? {...row, capability:{...row.capability, deliveryStatus:'maintenance'}} : row)
    if (change === 'moved') saved = initial.map(row => row.nodeId === 'GROUP' ? {...row, parentNodeId:'OTHER'} : row)
    if (change === 'missing') saved = initial.filter(row => row.nodeId !== 'GROUP')
    if (change === 'grant' || change === 'missing') request.mockResolvedValue(current('Maintenance'))
    await dynamic.refreshRoutes()
    expect.soft(home()).toEqual(['READY'])
    expect.soft(direct('ORDER')).toBe(0)
    expect(direct('READY')).toBe(1)
    expect.soft((await config()).state).toBe('BLUEPRINT_ONLY')
    await expect.soft(native()).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
    saved = initial
    request.mockResolvedValue(current('ready'))
    await dynamic.refreshRoutes()
    expect(direct('ORDER')).toBe(1)
    expect(home()).toContain('ORDER')
    expect((await config()).state).toBe('MANIFEST_MISSING')
    await native()
    if (change === 'grant') {
      readBlueprintNode.mockImplementation(async input => {
        const row = saved.find(node => node.nodeId === input.nodeId)
        return row?.nodeId === 'MID' ? {...row, parentNodeId:'', source:{}} : row
      })
      await expect(native()).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
    }
  } finally {
    dynamic.disposePageRuntimes()
  }
})

it('does not promote the children of a moved group even when the two left grants still match', async () => {
  vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(menu())
  const authorization = await readNavigationAuthorizationDataView({applicationId: 'APP', navigationRootId: 'ROOT', assertCurrent})
  const moved = records.map(node => node.nodeId === 'GROUP' ? {...node, parentNodeId: 'NEW-GROUP'} : node)
  const nav = assembleLowcodeRuntimeNavigation({...application, records: moved, authorization})
  expect(Array.from(readLowcodeBusinessHomeCandidates(nav), item => item.nodeId)).toEqual(['READY'])
})

it.each([{taskParent: 'OTHER'}, {groupStatus: 'maintenance'}])(
  'rejects a late publication after the confirmed menu changes to %j, then permits an independent reopen',
  async change => {
    const taskRow = records.find(row => row.nodeId === 'ORDER')
    if (!taskRow) throw Error('Missing saved node')
    vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async input =>
      input.nodeId === taskRow.nodeId
        ? {...taskRow, source: {...taskRow.source, VersionId: 'r=1;s=1;t=1;m=1'}}
        : records.find(row => row.nodeId === input.nodeId && row.projectId === input.projectId))
    const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(menu())
    const manifest = await createPageToolPublicationManifest({pageId: 'orders', files: [
      {fileName: 'rule.json', version: 1, text: '[]'},
      {fileName: 'script.js', version: 1, text: ''},
      {fileName: 'style.css', version: 1, text: ''},
    ], pagedata: [{scenarioId: 'WORK', version: 1, sourceRevision: 'proof', text: '{"scenarioId":"WORK","tables":{}}'}]})
    vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
    const files = vi.fn(async () => ['[]', '', ''])
    const open = () => resolveLowcodePageNavigationReceipt({
      projectId: 'APP', nodeId: 'ORDER', pageId: 'orders', mainScenarioId: 'WORK', scenarioIds: ['WORK'],
    }, files)
    files.mockImplementationOnce(async () => {
      request.mockResolvedValue(menu(change))
      return ['[]', '', '']
    })
    const stale = await open()
    expect(stale.state).toBe('BLUEPRINT_ONLY')
    expect(stale.publication).toBeUndefined()
    expect(stale.files).toBeUndefined()
    expect(files).toHaveBeenCalledTimes(1)
    request.mockResolvedValue(menu())
    const fresh = await open()
    expect(fresh.state).toBe('READY')
    request.mockResolvedValue(menu(change))
    await expect(fresh.recheck?.()).resolves.toMatchObject({state: 'BLUEPRINT_ONLY'})
    expect(files).toHaveBeenCalledTimes(2)
  },
)

it('opens the granted native node from a tree response in a new window and reopens the original route', async () => {
  const row = {SysId:'APP',prowid:'ROOT',name:'订单',FunName:'订单',conType:'Navitem',conid:'SCENE',IsShowAtNav:1}
  const target = 'vue:/orders?item=A&item=B#details'
  const saved = decodeProjectBlueprintRows([
    {...row,rowid:'ORDER',FunOrderValue:1,NavigationUrl:target,NavigationType:2},
    {...row,rowid:'CURRENT',FunOrderValue:2,NavigationUrl:'cfg:orders',NavigationType:3},
  ])
  vi.spyOn(lowcodeHttp,'request').mockResolvedValue({Code:200, Result:{TopMenus:[
    {id:'ORDER',NavigationUrl:target,conId:'SCENE',NavigationType:2},
    {id:'CURRENT',NavigationUrl:'cfg:orders',conId:'SCENE',NavigationType:3},
  ]}})
  const authorization = await readNavigationAuthorizationDataView({applicationId:'APP',navigationRootId:'ROOT',assertCurrent})
  const navTree = assembleLowcodeRuntimeNavigation({...application,records:saved,authorization})
  expect(navTree.items.find(item => item.id === 'ORDER')).toMatchObject({linkTarget:'new-tab',path:'/orders?item=A&item=B#details'})
  expect(Array.from(readLowcodeBusinessHomeCandidates(navTree)).map(item => item.nodeId)).toEqual(['CURRENT'])
  expect(navTree.homePath).toContain('/__page/CURRENT')

  const page = defineComponent({setup:() => () => h('main','orders')})
  const router = createRouter({history:createMemoryHistory(),routes:[{path:'/apps/:projectId/start',component:page}]})
  const dynamic = createDynamicRouter({router,pageComponent:page,applicationPathPrefix:'/apps/:projectId',
    loadNavigation:async () => navTree,componentMap:{'/orders':page}})
  await dynamic.registerRoutes()
  await router.push('/apps/APP/start')
  const open = vi.spyOn(window,'open').mockReturnValue(window)
  const wrapper = mount(defineComponent({setup() {
    const nav = useNavigation(navTree)
    return () => h('button',{onClick:() => nav.navigateTo(navTree.items.find(item => item.id === 'ORDER')!)})
  }}),{global:{plugins:[router]}})
  try {
    await wrapper.get('button').trigger('click')
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP/start')
    const address = new URL(String(open.mock.calls[0]?.[0]))
    expect(address.searchParams.getAll('item')).toEqual(['A','B'])
    expect(address.searchParams.get(SYSTEM_PAGE_NAVIGATION_ID_QUERY)).toBe('ORDER')
    await router.push(address.pathname + address.search + address.hash)
    expect(router.currentRoute.value.meta['nodeId']).toBe('ORDER')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
  } finally {
    wrapper.unmount()
    open.mockRestore()
  }
})

it.each(['cfg:orders','vue:/orders'] as const)('keeps internal calls and mode conflicts off direct routes for %s', async target => {
  const http = vi.spyOn(lowcodeHttp,'request')
  for (const [savedMode, grant] of [[0,0],[1,1],[3,2],[2,null],[null,1]] as const) {
    const saved = decodeProjectBlueprintRows([{...task,SysId:'APP',IsShowAtNav:1,rowid:'NODE',prowid:'ROOT',
      NavigationUrl:target,NavigationType:savedMode,FunName:'订单'}])
    http.mockResolvedValue({Code:200,Result:{TopMenus:[{id:'NODE',NavigationUrl:target,conId:'WORK',NavigationType:grant}]}})
    const authorization = await readNavigationAuthorizationDataView({applicationId:'APP',navigationRootId:'ROOT',assertCurrent})
    const projection = assembleLowcodeRuntimeNavigation({...application,records:saved,authorization})
    expect(projection.items.some(item => item.id === 'NODE')).toBe(false)
    expect([...readLowcodeBusinessHomeCandidates(projection)]).toEqual([])
  }
})

function grantLeavesWithoutParent(): void {
  const {TopMenus, LeftMenus} = menu().Result
  const items = LeftMenus.map(({id, SysId, NavigationUrl, conId, status}) => ({id, SysId, NavigationUrl, conId, status}))
  vi.spyOn(lowcodeHttp, 'request').mockResolvedValue({Code: 200, Result: {TopMenus, LeftMenus: items}})
}

it.each(['ORDER', 'NATIVE'])('refuses a missing parent on leaf %s when the menu supplies no pid', async nodeId => {
  const original = records.find(row => row.nodeId === nodeId)
  if (!original) throw Error('missing leaf')
  grantLeavesWithoutParent()
  const files = vi.fn(async () => ['[]', '', ''])
  const manifest = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockRejectedValue(Error('unexpected publication request'))
  let saved = records
  const readBlueprintNode = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async input =>
    saved.find(row => row.nodeId === input.nodeId && row.projectId === input.projectId))
  const config = (id: string) => resolveLowcodePageNavigationReceipt({
    projectId: 'APP', nodeId: id, pageId: 'orders', mainScenarioId: 'WORK', scenarioIds: ['WORK'],
  }, files)
  const native = () => verifyLowcodeNativeApplicationPlan({
    projectId: 'APP', nodeId: 'NATIVE', scenarioId: 'WORK', routePath, assertCurrent, readBlueprintNode,
  })
  const accept = async () => {
    if (nodeId === 'ORDER') expect((await config(nodeId)).state).toBe('MANIFEST_MISSING')
    else await expect(native()).resolves.toBeUndefined()
  }
  await accept()
  const leaf = {...original.source}
  delete leaf['prowid']
  const withoutParent = decodeProjectBlueprintRows([leaf])
  saved = [...records.filter(row => row.nodeId !== nodeId), ...withoutParent]
  if (nodeId === 'ORDER') expect((await config(nodeId)).state).toBe('BLUEPRINT_ONLY')
  else await expect(native()).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
  expect(files).not.toHaveBeenCalled()
  expect(manifest).not.toHaveBeenCalled()
  expect((await config('READY')).state).toBe('MANIFEST_MISSING')
  saved = [...records.filter(row => row.nodeId !== nodeId), ...decodeProjectBlueprintRows([{...leaf, prowid: '000000'}])]
  await accept()
  saved = records
  await accept()
})

it('discards the configuration read when the leaf loses its parent between two menu reads without pid', async () => {
  const original = records.find(row => row.nodeId === 'ORDER')
  if (!original) throw Error('missing ORDER')
  grantLeavesWithoutParent()
  let lost = false
  const source = {...original.source, VersionId: 'r=1;s=1;t=1;m=1'}
  const [projected] = decodeProjectBlueprintRows([{...source, prowid: undefined}])
  vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async input =>
    input.nodeId === 'ORDER' ? (lost ? projected : {...original, source}) : records.find(row => row.nodeId === input.nodeId))
  const manifest = await createPageToolPublicationManifest({pageId: 'orders', files: [
    {fileName: 'rule.json', version: 1, text: '[]'},
    {fileName: 'script.js', version: 1, text: ''},
    {fileName: 'style.css', version: 1, text: ''},
  ], pagedata: [{scenarioId: 'WORK', version: 1, sourceRevision: 'proof', text: '{"scenarioId":"WORK","tables":{}}'}]})
  vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode(JSON.stringify(manifest)))
  const files = vi.fn(async () => ['[]', '', ''])
  const open = () => resolveLowcodePageNavigationReceipt({
    projectId: 'APP', nodeId: 'ORDER', pageId: 'orders', mainScenarioId: 'WORK', scenarioIds: ['WORK'],
  }, files)
  files.mockImplementationOnce(async () => {
    lost = true
    return ['[]', '', '']
  })
  const stale = await open()
  expect(stale.state).toBe('BLUEPRINT_ONLY')
  expect(stale.publication).toBeUndefined()
  expect(stale.files).toBeUndefined()
  expect(files).toHaveBeenCalledTimes(1)
  lost = false
  const fresh = await open()
  expect(fresh.state).toBe('READY')
  lost = true
  await expect(fresh.recheck?.()).resolves.toMatchObject({state: 'BLUEPRINT_ONLY'})
  expect(files).toHaveBeenCalledTimes(2)
})

it('keeps flat grants without pid distinct from explicit menu nesting', () => {
  type Input = Parameters<typeof indexBlueprintNavigationGrants>[0][number]
  const leaf: Input = {id:'ORDER', target:'cfg:orders', targetKind:'cfg', formKey:'WORK', children:[]}
  const group: Input = {id:'GROUP', target:'', targetKind:'empty', formKey:null, children:[leaf]}
  const nested = indexBlueprintNavigationGrants([group], records)
  expectTypeOf<Input['parentNodeId']>().toEqualTypeOf<string | null | undefined>()
  expectTypeOf<number>().not.toExtend<Input['parentNodeId']>()
  expectTypeOf(nested.parents).toEqualTypeOf<ReadonlyMap<string, string | null>>()
  expectTypeOf(nested.parents).not.toExtend<Map<string, string | null>>()
  expectTypeOf<ReturnType<typeof nested.parents.get>>().toEqualTypeOf<string | null | undefined>()
  expect(nested.parents.get(leaf.id)).toBe(group.id)
  expect(nested.grants.get(leaf.id)).toBe(leaf)
  expect(leaf).not.toHaveProperty('parentNodeId')
  const flat = indexBlueprintNavigationGrants([leaf], records)
  expect(flat.parents.has(leaf.id)).toBe(false)
  expect(flat.moved.size).toBe(0)
})

it.each(['leaf', 'ancestor'] as const)('checks nested menu ownership without pid on the %s', async level => {
  const saved = level === 'leaf' ? records : [
    ...records.map(row => row.nodeId === 'GROUP'
      ? {...row, parentNodeId:'PARENT', source:{...row.source, prowid:'PARENT'}} : row),
    ...decodeProjectBlueprintRows([{...moduleRow, rowid:'PARENT', SysId:'APP', IsShowAtNav:0}]),
  ]
  const readBlueprintNode = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async input =>
    saved.find(row => row.nodeId === input.nodeId && row.projectId === input.projectId))
  const files = vi.fn(async () => ['[]', '', ''])
  const manifest = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockRejectedValue(Error('unexpected publication request'))
  const wire = (parent: string) => {
    const {TopMenus, LeftMenus} = menu().Result
    const leaves = LeftMenus.map(({id, SysId, NavigationUrl, conId}) => ({id, SysId, NavigationUrl, conId}))
    const items = level === 'leaf' ? leaves : [{id:'GROUP', SysId:'APP', items:leaves}]
    const root = {id:parent, SysId:'APP', pid:'ROOT', items}
    return {Code:200, Result:{TopMenus:[root, ...TopMenus.filter(item => item.id === 'READY')], LeftMenus:[]}}
  }
  const expected = level === 'leaf' ? 'GROUP' : 'PARENT'
  const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(wire(expected))
  const loadNavigation = async () => {
    const authorization = await readNavigationAuthorizationDataView({applicationId:'APP', navigationRootId:'ROOT', assertCurrent})
    return assembleLowcodeRuntimeNavigation({...application, records:saved, authorization})
  }
  const router = createRouter({history:createMemoryHistory(),routes:[]})
  const dynamic = createDynamicRouter({router, pageComponent:defineComponent({}), applicationPathPrefix:'/apps/:projectId', loadNavigation})
  const direct = (id:string) => router.resolve(`/apps/APP/__page/${id}?scenarioId=WORK`).matched.length
  const config = () => resolveLowcodePageNavigationReceipt({
    projectId:'APP', nodeId:'ORDER', pageId:'orders', mainScenarioId:'WORK', scenarioIds:['WORK'],
  }, files)
  const native = () => verifyLowcodeNativeApplicationPlan({
    projectId:'APP', nodeId:'NATIVE', scenarioId:'WORK', routePath, assertCurrent, readBlueprintNode,
  })
  try {
    await dynamic.registerRoutes()
    expect(direct('ORDER')).toBe(1)
    expect((await config()).state).toBe('MANIFEST_MISSING')
    await native()
    request.mockResolvedValue(wire('OTHER'))
    await dynamic.refreshRoutes()
    expect.soft(direct('ORDER')).toBe(0)
    expect.soft(Array.from(readLowcodeBusinessHomeCandidates(dynamic.getApplicationNavTree()!), item => item.nodeId)).toEqual(['READY'])
    expect(direct('READY')).toBe(1)
    expect.soft((await config()).state).toBe('BLUEPRINT_ONLY')
    await expect.soft(native()).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
    expect(files).not.toHaveBeenCalled()
    expect(manifest).not.toHaveBeenCalled()
    request.mockResolvedValue(wire(expected))
    await dynamic.refreshRoutes()
    expect(direct('ORDER')).toBe(1)
    expect((await config()).state).toBe('MANIFEST_MISSING')
    await native()
  } finally {
    dynamic.disposePageRuntimes()
  }
})

it.each([{raw:null}, {raw:undefined}, {raw:0}, {raw:['GROUP']}, {raw:' GROUP '}, {raw:'000000'}, {raw:'0'}, {raw:'GROUP'}] as const)(
  'checks saved parents for the home and direct entry, including null at the top level (%j)', async ({raw}) => {
    grantLeavesWithoutParent()
    const source = records.find(row => row.nodeId === 'ORDER')?.source
    if (!source) throw Error('missing ORDER')
    const saved = [...records.filter(row => row.nodeId !== 'ORDER'), ...decodeProjectBlueprintRows([{...source, prowid:raw}])]
    vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async query =>
      saved.find(row => row.nodeId === query.nodeId && row.projectId === query.projectId))
    const authorization = await readNavigationAuthorizationDataView({applicationId:'APP', navigationRootId:'ROOT', assertCurrent})
    const menu = assembleLowcodeRuntimeNavigation({...application, records:saved, authorization})
    const allowed = raw === null || raw === '000000' || raw === '0' || raw === 'GROUP'
    const home = Array.from(readLowcodeBusinessHomeCandidates(menu), item => item.nodeId)
    expect(home.includes('ORDER')).toBe(allowed)
    expect(home).toContain('READY')
    const result = await resolveLowcodePageNavigationReceipt({
      projectId:'APP', nodeId:'ORDER', pageId:'orders', mainScenarioId:'WORK', scenarioIds:['WORK'],
    })
    expect(result.state).toBe(allowed ? 'MANIFEST_MISSING' : 'BLUEPRINT_ONLY')
  },
)

it.each(['omitted','top','conflict'] as const)('keeps null root distinct from a missing or conflicting parent (%s)', async mode => {
  const top = decodeProjectBlueprintRows(records.map(row => row.nodeId === 'ORDER' || row.nodeId === 'NATIVE'
    ? {...row.source, prowid:null} : row.source))
  const {TopMenus, LeftMenus} = menu().Result
  const leaves = LeftMenus.map(({id, SysId, NavigationUrl, conId}) => ({
    id, SysId, NavigationUrl, conId, ...(mode === 'omitted' ? {} : {pid:mode === 'top' ? null : 'GROUP'}),
  }))
  vi.spyOn(lowcodeHttp, 'request').mockResolvedValue({Code:200, Result:{TopMenus, LeftMenus:leaves}})
  const readBlueprintNode = vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockImplementation(async query =>
    top.find(row => row.nodeId === query.nodeId && row.projectId === query.projectId))
  const authorization = await readNavigationAuthorizationDataView({applicationId:'APP', navigationRootId:'ROOT', assertCurrent})
  const nav = assembleLowcodeRuntimeNavigation({...application, records:top, authorization})
  const home = Array.from(readLowcodeBusinessHomeCandidates(nav), item => item.nodeId)
  expect(home).toContain('READY')
  expect(home.includes('ORDER')).toBe(mode !== 'conflict')
  expect(home.includes('NATIVE')).toBe(mode !== 'conflict')
  const result = await resolveLowcodePageNavigationReceipt({
    projectId:'APP', nodeId:'ORDER', pageId:'orders', mainScenarioId:'WORK', scenarioIds:['WORK'],
  })
  expect(result.state).toBe(mode === 'conflict' ? 'BLUEPRINT_ONLY' : 'MANIFEST_MISSING')
  const native = verifyLowcodeNativeApplicationPlan({
    projectId:'APP', nodeId:'NATIVE', scenarioId:'WORK', routePath, assertCurrent, readBlueprintNode,
  })
  if (mode === 'conflict') await expect(native).rejects.toThrow('NATIVE_DATASET_PLAN_NAVIGATION_UNAUTHORIZED')
  else await expect(native).resolves.toBeUndefined()
})
