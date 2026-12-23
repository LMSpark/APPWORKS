import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createDynamicRouter } from '@spark-appworks/spark-app'
import { createPageToolPublicationManifest } from '@spark-appworks/spark-page-delivery'
import { decodeProjectBlueprintRows } from '@spark-appworks/spark-project-model'
import { lowcodeApi, lowcodeHttp } from '@/platform-adapters/lowcode-http'
import { readNavigationAuthorizationDataView } from '@/platform-adapters/resources/shared/navigation-authorization-resource'
import { verifyLowcodeNativeApplicationPlan } from '@/platform-adapters/application-access/blueprint-navigation-authorization'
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
}

function menu(change: MenuChange = {}) {
  const leaf = {SysId: change.app ?? 'APP', pid: change.taskParent ?? 'GROUP', status: change.taskStatus ?? 'ready', conId: 'WORK'}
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

it('rejects a different application even when two node IDs, targets and scenarios match', async () => {
  vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(menu({app: 'OTHER'}))
  await expect(navigation()).rejects.toThrow('所属应用')
})

it.each([
  {taskParent: 'OTHER'},
  {taskStatus: 'Maintenance'},
  {groupStatus: 'maintenance'},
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
  expect.soft((await config()).state).toBe('BLUEPRINT_ONLY')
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
    vi.spyOn(runtimeSpace, 'readLowcodeSavedBlueprintNode').mockResolvedValue({
      ...taskRow, source: {...taskRow.source, VersionId: 'r=1;s=1;t=1;m=1'},
    })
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
