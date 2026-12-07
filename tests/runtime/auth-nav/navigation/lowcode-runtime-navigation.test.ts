import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { SYSTEM_PAGE_NAVIGATION_ID_QUERY, type RuntimeNavigation, type RuntimeNavigationItem } from '@spark-appworks/spark-app'
import { createDynamicRouter } from '../../../../packages/spark-app/src/router/dynamic'
import { setDynamicRouter } from '../../../../packages/spark-app/src/navigation/nav-access'

import { ProjectNavigationGuard } from '@/services/project/navigation/project-navigation-guard'
import { APPLICATION_CATALOG_PROJECT_ID, buildApplicationPath } from '@/platform-adapters/application-access/application-scope'
import { DataSet, type DataRow } from '@spark-appworks/spark-data'
import { loadLowcodeRuntimeScenario } from '@/platform-adapters/data-space/runtime'
import * as repositoryScenarios from '@/platform-adapters/resources/repository/scenarios/resource'
import blueprintConfig from '../../../../config/pages/application/project-blueprint/pagedata.json'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY, LowcodeApiError } from '@/platform-adapters/api'
import { PageRuntime, ProjectWorkspace, type ProjectBlueprintRecord } from '@spark-appworks/spark-project-model'
import { createLowcodeProjectGateways } from '@/platform-adapters/project/project-gateways'
import { createPageToolFilesIo } from '@/platform-adapters/page-delivery/file-transport'
import * as VuePageRegistry from '@/registries/vue-page-registry'
import { applicationDesignItems, lowcodeEnterpriseNavigation, lowcodePlatformNavigation, withApplicationDesign } from '@/platform-adapters/application-access/system-navigation'

const applicationCatalogReader = vi.hoisted(() => ({read: vi.fn<(applicationId: string, assertCurrent: () => void) => Promise<unknown>>()}))
const applicationListReader = vi.hoisted(() => ({read: vi.fn<(assertCurrent: () => void) => Promise<unknown[]>>()}))
const navigationRootReader = vi.hoisted(() => ({read: vi.fn<(systemId: string, assertCurrent: () => void) => Promise<string>>()}))
vi.mock('@/platform-adapters/data-space/runtime', () => ({ loadLowcodeRuntimeScenario: vi.fn() }))
vi.mock('@/platform-adapters/application-access/lowcode-application-catalog', () => ({
  readLowcodeApplications: applicationListReader.read,
  readLowcodeApplicationById: applicationCatalogReader.read,
  readLowcodeNavigationRootId: navigationRootReader.read,
}))

import { lowcodeEnterpriseDisplayName, lowcodeApi, lowcodeBlueprintRecords } from '@/platform-adapters/lowcode-http'
import { assembleLowcodeRuntimeNavigation, readLowcodeBusinessHomeCandidates, readLowcodeRuntimeNavigation, verifyLowcodeNativeApplicationPlan } from '@/platform-adapters/application-access/lowcode-navigation'
import { activateLowcodeApplication, enterLowcodeApplicationCatalog } from '@/platform-adapters/application-access/lowcode-application-entry'
import {lowcodeNavigationAuthorization} from '@/platform-adapters/resources/shared/navigation-authorization-resource'

function saveExecutionScope(applicationId: string, navigationRootId = `ROOT-${applicationId}`): void {
  lowcodeApi.session.save({
    accessToken: 'fixture-access', refreshToken: 'fixture-refresh',
    accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
    identity: { userId: 'USER-1', account: 'fixture', displayName: 'fixture', enterpriseId: 'TENANT-1',
      enterpriseShortName: 'fixture-tenant', role: null, raw: {} },
    enterprise: { id: 'TENANT-1', name: 'fixture', code: 'fixture', shortName: 'fixture-tenant', shortCode: 'fixture', raw: {} },
  })
  lowcodeApi.application.save({
    application: { id: applicationId, code: applicationId, name: applicationId, description: '',
      enterpriseId: 'OWNER-1', enterpriseShortName: 'owner', isDefault: false },
    navigationRootId,
  })
}

function application(applicationId: string) {
  return { id: applicationId, code: applicationId, name: applicationId, description: '',
    enterpriseId: 'OWNER-1', enterpriseShortName: 'owner', isDefault: false }
}

function deferred<T>(): Readonly<{
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}> {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  navigationRootReader.read.mockReset()
  lowcodeApi.application.clear()
  lowcodeApi.session.clear()
})

type BlueprintQueryRead = Readonly<{viewId: string; projectId: string; allPages: boolean | undefined}>
type NavigationDataSetFixture = {dataSet: DataSet; filters: unknown[]; reads: BlueprintQueryRead[]}
type NavigationFixtureOptions = Readonly<{
  rows?: DataRow[]
  hiddenFields?: readonly string[]
  beforeQuery?: () => Promise<void>
  withoutSavedView?: boolean
  omitCount?: boolean
}>
let lastNavigationDataSet: NavigationDataSetFixture | undefined
function createNavigationDataSet(options: NavigationFixtureOptions = {}): NavigationDataSetFixture {
  const scenarioId = LOWCODE_APPLICATION_CATALOG_FORM_KEY
  const fields = ['rowid', 'SysId', 'prowid', 'FunOrderValue', 'name', 'FunName', 'conType', 'NavigationUrl', 'IsShowAtNav']
  const dataSet = DataSet.fromJson({scenarioId, tables: {Base_NavigationInfo: {
    modelBinding: {modelId: `${scenarioId}p000`, modelName: 'Base_NavigationInfo'},
    columns: fields.map(name => ({name, type: name === 'FunOrderValue' || name === 'IsShowAtNav' ? 'number' : 'string', isPrimaryKey: name === 'rowid'})),
    views: {
      default: {autoLoad: false},
      ...(options.withoutSavedView ? {} : {savedProjectNodes: {autoLoad: false,
        filterExpression: {field: 'SysId', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'projectId'}},
        queryConfig: {allPages: true, maxRows: 50000}}}),
    },
  }}})
  const filters: unknown[] = []
  const reads: BlueprintQueryRead[] = []
  for (const view of dataSet.getTable('Base_NavigationInfo')!.viewList) {
    view.bindQueryExecutor({executeQuery: async (_target, params) => {
      filters.push(params.filter)
      await options.beforeQuery?.()
      const findProject = (filter: unknown): string | undefined => {
        if (filter === null || typeof filter !== 'object') return undefined
        const item = filter as Record<string, unknown>
        if (item['field'] === 'SysId' && typeof item['value'] === 'string') return item['value']
        if (Array.isArray(item['filters'])) return item['filters'].map(findProject).find(value => value !== undefined)
        return undefined
      }
      const requested = params.context?.['projectId']
      const projectId = findProject(params.filter) ?? (typeof requested === 'string' ? requested : 'APP-B')
      reads.push({viewId: view.viewId, projectId, allPages: params.allPages})
      const selected = options.rows ?? [{rowid: `ROOT-${projectId}`, SysId: projectId, prowid: '000000', FunOrderValue: 0,
        name: projectId, FunName: projectId, conType: 'Model', NavigationUrl: '', IsShowAtNav: 0},
      {rowid: `PAGE-${projectId}`, SysId: projectId, prowid: `ROOT-${projectId}`, FunOrderValue: 1,
        name: '已发布页面', FunName: '已发布页面', conType: 'Navitem', NavigationUrl: 'vue:dashboard', IsShowAtNav: 1}]
      const rows = selected.filter(row => row['SysId'] === projectId)
      return {rows, total: rows.length, countReported: !options.omitCount, resultPrimaryKey: 'rowid',
        assertIdentity: actual => {if (actual.scenarioId !== scenarioId || actual.metaName !== 'Base_NavigationInfo') throw new Error('identity mismatch')},
        rowKey: row => row['rowid'],
        fieldAccess: (key, field) => !options.hiddenFields?.includes(field) && rows.some(row => row['rowid'] === key && Object.hasOwn(row, field))
          ? {read: 'visible', write: 'denied', component: 'readonly', required: false, writeMode: 'readonly'}
          : {read: 'invisible', write: 'denied', component: 'hidden', required: false, writeMode: 'readonly'},
        readFieldAccess: (row, field) => !options.hiddenFields?.includes(field) && Object.hasOwn(row, field) ? 'visible' : 'invisible',
        addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
        createChildActionState: () => 'hidden', viewActionState: () => 'hidden'}
    }})
  }
  const fixture = {dataSet, filters, reads}
  lastNavigationDataSet = fixture
  return fixture
}

async function expectApplicationReaderStarted(navigation: Promise<RuntimeNavigation>): Promise<boolean> {
  await Promise.resolve()
  if (applicationCatalogReader.read.mock.calls.length > 0) return true
  await navigation
  expect(applicationCatalogReader.read).toHaveBeenCalledOnce()
  return false
}

beforeEach(() => {
  lastNavigationDataSet = undefined
  applicationCatalogReader.read.mockReset()
  applicationCatalogReader.read.mockImplementation(async (id) => application(id))
  applicationListReader.read.mockReset()
  applicationListReader.read.mockImplementation(async (assertCurrent) => {
    assertCurrent()
    return [
      {id: 'APP-CURRENT', name: '当前应用', code: 'current', description: '财务系统说明'},
      {id: 'APP-OTHER', name: '其他应用', code: 'other', description: '采购系统说明'},
    ]
  })
  vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async () => createNavigationDataSet().dataSet)
})

type SavedReferenceFixture = Readonly<{rows: DataRow[]; withoutCount?: true}>

function wireReferenceRows({rows, withoutCount}: SavedReferenceFixture) {
  return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
    primaryKeyField: 'rowid', data: withoutCount ? {Items: rows} : {Count: rows.length, Items: rows},
  }}}
}

function mockReferenceBlueprintMetadata() {
  const scenarioId = blueprintConfig.scenarioId
  const {modelId, modelName} = blueprintConfig.tables.Base_NavigationInfo.modelBinding
  const config = vi.spyOn(repositoryScenarios, 'readRepositoryScenarioText').mockResolvedValue(JSON.stringify(blueprintConfig))
  vi.spyOn(lowcodeApi.dataSpace.design, 'readSpaceDefinition').mockResolvedValue({dataSpaceId: scenarioId, name: '蓝图'})
  vi.spyOn(lowcodeApi.dataSpace.design, 'readRelations').mockResolvedValue([])
  vi.spyOn(lowcodeApi.dataSpace.design, 'readModelBatch').mockResolvedValue([{
    id: modelId, metaName: modelName, name: modelName, sourceType: '数据库表', sourceId: 'DB', sourceName: modelName,
    primaryKey: 'rowid', businessMain: false, raw: {},
    fields: ['rowid', 'SysId', 'prowid', 'FunOrderValue', 'name', 'FunName', 'conType', 'NavigationUrl', 'IsShowAtNav', 'memo']
      .map(name => ({id: name, modelId, name, canonicalName: name, type: name === 'FunOrderValue' ? 'int' : 'varchar',
        description: '', output: true, computed: false, order: 0, orderType: '', primaryKey: name === 'rowid', raw: {}})),
  }])
  return config
}

const referenceRows: DataRow[] = [
  {rowid: 'TARGET-ROOT', SysId: 'APP-TARGET', prowid: '000000', FunOrderValue: 0, FunName: '目标蓝图',
    conType: 'Model', NavigationUrl: '', IsShowAtNav: '0'},
  {rowid: 'TARGET-PAGE', SysId: 'APP-TARGET', prowid: 'TARGET-ROOT', FunOrderValue: 1, FunName: '目标页面',
    conType: 'Navitem', NavigationUrl: 'cfg:report', IsShowAtNav: '0', memo: 'fixture hidden',
    lingma_sys_params: {e: [], h: ['memo'], m: [], d: false}},
]

describe('project reference application catalog owner', () => {
  it('does not expose the unscoped legacy application directory API', () => {
    expect(Reflect.get(lowcodeApi.platform, 'listApplications')).toBeUndefined()
  })

  it('uses the shared formal catalog reader and preserves reference exclusion and projection', async () => {
    saveExecutionScope('APP-CURRENT')
    const gateway = createLowcodeProjectGateways('APP-CURRENT')
    const workspace = new ProjectWorkspace({projectId: 'APP-CURRENT',
      blueprint: {}, projectReferences: gateway.projectReferences})
    const projects = await workspace.listReferenceProjects()

    expect(applicationListReader.read).toHaveBeenCalledOnce()
    expect(applicationListReader.read).toHaveBeenCalledWith(expect.any(Function))
    expect(projects).toEqual([{
      projectId: 'APP-OTHER', name: '其他应用', icon: '', description: '采购系统说明',
    }])
  })

  it('rejects reference candidates when the bound workspace is no longer the request application', async () => {
    saveExecutionScope('APP-OTHER')
    const gateway = createLowcodeProjectGateways('APP-CURRENT')
    const workspace = new ProjectWorkspace({projectId: 'APP-CURRENT',
      blueprint: {}, projectReferences: gateway.projectReferences})

    await expect(workspace.listReferenceProjects()).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(applicationListReader.read).not.toHaveBeenCalled()
  })

  it('discards a late reference catalog after the request application changes', async () => {
    saveExecutionScope('APP-CURRENT')
    const pending = deferred<unknown[]>()
    applicationListReader.read.mockReturnValue(pending.promise)
    const gateway = createLowcodeProjectGateways('APP-CURRENT')
    const workspace = new ProjectWorkspace({projectId: 'APP-CURRENT',
      blueprint: {}, projectReferences: gateway.projectReferences})

    const result = workspace.listReferenceProjects()
    saveExecutionScope('APP-OTHER')
    pending.resolve([{id: 'APP-THIRD', name: '第三应用'}])

    await expect(result).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
  })

  it('prefers stale scope over a late reference catalog error', async () => {
    saveExecutionScope('APP-CURRENT')
    const pending = deferred<unknown[]>()
    applicationListReader.read.mockReturnValue(pending.promise)
    const gateway = createLowcodeProjectGateways('APP-CURRENT')
    const workspace = new ProjectWorkspace({projectId: 'APP-CURRENT',
      blueprint: {}, projectReferences: gateway.projectReferences})

    const result = workspace.listReferenceProjects()
    saveExecutionScope('APP-OTHER')
    pending.reject(new Error('formal catalog request failed'))

    await expect(result).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
  })

  it('preserves target-project blueprint reads behind the project reference gateway', async () => {
    saveExecutionScope('APP-CURRENT')
    mockReferenceBlueprintMetadata()
    const savedView = vi.spyOn(DataSet.prototype, 'getView')
    const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(wireReferenceRows({rows: referenceRows}))
    const gateway = createLowcodeProjectGateways('APP-CURRENT')
    const blueprint = await gateway.projectReferences.loadProjectBlueprint('APP-TARGET')

    expect(savedView).toHaveBeenCalledWith('Base_NavigationInfo', 'savedProjectNodes')
    const ownerIndex = savedView.mock.calls.findIndex(([, viewId]) => viewId === 'savedProjectNodes')
    expect(savedView.mock.contexts[ownerIndex]).toMatchObject({destroyed: true})
    expect(blueprint.children).toEqual([expect.objectContaining({nodeId: 'TARGET-PAGE', projectId: 'APP-TARGET',
      navigation: expect.objectContaining({publishInMenu: false})})])
    expect(blueprint.children?.[0]?.source).not.toHaveProperty('memo')
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-CURRENT')
    const workspace = new ProjectWorkspace({projectId: 'APP-CURRENT', blueprint: {}, projectReferences: gateway.projectReferences})
    try {
      await expect(workspace.listReferenceProjectPages('APP-TARGET')).resolves.toEqual([expect.objectContaining({
        projectId: 'APP-TARGET', nodeId: 'TARGET-PAGE', pageId: 'report', title: '目标页面',
      })])
    } finally {
      workspace.dispose()
    }
    expect(request).toHaveBeenCalledTimes(2)
    for (const [dispatched] of request.mock.calls) {
      expect(dispatched).toMatchObject({url: '/api/DataOperation/GetData', headers: {'X-AppId': 'APP-CURRENT'}})
      const body = JSON.stringify(dispatched.data)
      expect(body).toContain('"Field":"SysId"')
      expect(body).toContain('"Value":"APP-TARGET"')
    }
  })

  it('stops a reference blueprint read if assigning the target changes its formal view filter', async () => {
    saveExecutionScope('APP-CURRENT')
    mockReferenceBlueprintMetadata()
    const getView = DataSet.prototype.getView
    vi.spyOn(DataSet.prototype, 'getView').mockImplementation(function (this: DataSet, tableName, viewId) {
      const view = getView.call(this, tableName, viewId)
      if (viewId !== 'savedProjectNodes' || !view) return view
      const narrow = () => {
        if (view.queryContext['projectId'] !== 'APP-TARGET' || !view.filterExpression) return
        view.events.off('configChanged', narrow)
        view.filterExpression = {logic: 'and', filters: [view.filterExpression, {field: 'rowid', operator: 'eq', value: 'TARGET-ROOT'}]}
      }
      view.events.on('configChanged', narrow)
      return view
    })
    const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(wireReferenceRows({rows: [referenceRows[0]!]}))
    const gateway = createLowcodeProjectGateways('APP-CURRENT')
    await expect(gateway.projectReferences.loadProjectBlueprint('APP-TARGET')).rejects.toThrow('正式蓝图查询范围已变化')
    expect(request).not.toHaveBeenCalled()
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-CURRENT')
  })

  it.each(['missing view','missing count','wrong project'] as const)('refuses a reference blueprint with %s', async mode => {
    saveExecutionScope('APP-CURRENT')
    const config = mockReferenceBlueprintMetadata()
    if (mode === 'missing view') {
      const definition = structuredClone(blueprintConfig)
      const {savedProjectNodes: _ignored, ...views} = definition.tables.Base_NavigationInfo.views
      config.mockResolvedValue(JSON.stringify({...definition, tables: {...definition.tables,
        Base_NavigationInfo: {...definition.tables.Base_NavigationInfo, views}}}))
    }
    const rows = mode === 'wrong project' ? [{...referenceRows[0], SysId: 'APP-OTHER'}] : referenceRows
    const request = vi.spyOn(lowcodeHttp, 'request').mockResolvedValue(wireReferenceRows({
      rows, ...(mode === 'missing count' ? {withoutCount:true as const} : {}),
    }))
    const gateway = createLowcodeProjectGateways('APP-CURRENT')
    const error = {'missing view': '缺少 savedProjectNodes', 'missing count': '缺少后端总数', 'wrong project': '跨项目'}
    await expect(gateway.projectReferences.loadProjectBlueprint('APP-TARGET')).rejects.toThrow(error[mode])
    if (mode === 'missing view') expect(request).not.toHaveBeenCalled()
  })

  it('discards target blueprint rows after the original workspace changes application', async () => {
    saveExecutionScope('APP-CURRENT')
    mockReferenceBlueprintMetadata()
    const response = deferred<ReturnType<typeof wireReferenceRows>>()
    const request = vi.spyOn(lowcodeHttp, 'request').mockReturnValue(response.promise)
    const gateway = createLowcodeProjectGateways('APP-CURRENT')
    const outcome = gateway.projectReferences.loadProjectBlueprint('APP-TARGET')
    const rejected = expect(outcome).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce())
    lowcodeApi.application.save({application: application('APP-OTHER'), navigationRootId: 'ROOT-OTHER'})
    response.resolve(wireReferenceRows({rows: referenceRows}))
    await rejected
  })
})

type BlueprintFixtureInput = Readonly<{
  nodeId: string
  parentNodeId?: string
  name: string
  title: string
  kind?: ProjectBlueprintRecord['kind']
  target?: string
  scenarioId?: string
  order?: number
}>

function record(input: BlueprintFixtureInput): ProjectBlueprintRecord {
  return {
    nodeId: input.nodeId,
    parentNodeId: input.parentNodeId ?? '',
    projectId: 'PROJECT-1',
    kind: input.kind ?? 'page',
    capability: { name: input.name },
    navigation: { title: input.title, ...(input.target === undefined ? {} : { target: input.target }), order: input.order ?? 0,
      publishInMenu: true, showChildren: true, beginGroup: false },
    ...(input.scenarioId ? { dataSpace: { scenarioId: input.scenarioId, models: [] } } : {}),
    source: {},
  }
}

describe('lowcode project navigation projection', () => {
  it('hosts startup navigation through the shared native session', () => {
    const source = readFileSync('src/platform-adapters/application-access/lowcode-navigation.ts', 'utf8')
    expect(source).toContain('new NativePageRuntimeSession')
    expect(source).not.toContain('new ProjectModel.PageRuntime')
  })

  it('returns a current receipt for the application catalog state', () => {
    saveExecutionScope('APP-A')
    const originalCatalog = lowcodeApi.platform.enterApplicationCatalog.bind(lowcodeApi.platform)
    const captured: { receipt: ReturnType<typeof lowcodeApi.platform.enterApplicationCatalog> | null } = { receipt: null }
    vi.spyOn(lowcodeApi.platform, 'enterApplicationCatalog').mockImplementation(() => {
      const receipt = originalCatalog()
      captured.receipt = receipt
      return receipt
    })

    const receipt = enterLowcodeApplicationCatalog()

    expect(receipt).toEqual(expect.objectContaining({ assertCurrent: expect.any(Function) }))
    expect(receipt).toBe(captured.receipt)
    expect(lowcodeApi.application.get()).toBeNull()
    expect(() => receipt.assertCurrent()).not.toThrow()
  })

  it('returns the platform activation receipt unchanged', async () => {
    saveExecutionScope('APP-OLD')
    const appB = application('APP-B')
    vi.spyOn(applicationCatalogReader, 'read').mockResolvedValue(appB)
    navigationRootReader.read.mockResolvedValue('ROOT-B')
    const originalActivate = lowcodeApi.platform.activateApplication.bind(lowcodeApi.platform)
    const captured: { receipt: Awaited<ReturnType<typeof lowcodeApi.platform.activateApplication>> | null } = { receipt: null }
    vi.spyOn(lowcodeApi.platform, 'activateApplication').mockImplementation(async (applicationId) => {
      const receipt = await originalActivate(applicationId)
      captured.receipt = receipt
      return receipt
    })

    const receipt = await activateLowcodeApplication('APP-B')

    expect(receipt).toBe(captured.receipt)
    expect(() => receipt.assertCurrent()).not.toThrow()
  })

  it('forwards an aborted navigation signal to the real platform selection fence', async () => {
    saveExecutionScope('APP-A')
    const previous = lowcodeApi.application.get()
    if (previous === null) throw new Error('application fixture missing')
    const applicationRead = deferred<unknown>()
    const list = vi.spyOn(applicationCatalogReader, 'read').mockReturnValue(applicationRead.promise)
    const root = navigationRootReader.read.mockResolvedValue('ROOT-B')
    const controller = new AbortController()
    const reason = new Error('navigation intent superseded')
    const activation = activateLowcodeApplication('APP-B', controller.signal)
    await vi.waitFor(() => expect(list).toHaveBeenCalledOnce())

    controller.abort(reason)
    applicationRead.resolve(application('APP-B'))

    await expect(activation).rejects.toBe(reason)
    expect(root).not.toHaveBeenCalled()
    expect(lowcodeApi.application.get()).toEqual(previous)
  })

  it('exports the reserved system-page identity key through the spark-app package root', () => {
    expect(SYSTEM_PAGE_NAVIGATION_ID_QUERY).toBe('__sparkNavigationId')
  })

  it.each([0, 1])('opens application design for a confirmed empty root even when its menu flag is %s', async menuFlag => {
    saveExecutionScope('APP-A')
    const root = {rowid: 'ROOT-APP-A', SysId: 'APP-A', prowid: '000000', FunOrderValue: 0,
      name: 'APP-A', FunName: 'APP-A', conType: 'Model', NavigationUrl: '', IsShowAtNav: menuFlag}
    const draft = {rowid: 'DRAFT', SysId: 'APP-A', prowid: 'ROOT-APP-A', FunOrderValue: 1,
      name: '未发布页面', FunName: '未发布页面', conType: 'Navitem', NavigationUrl: 'vue:dashboard', IsShowAtNav: 0}
    vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async () => createNavigationDataSet({rows: [root, draft]}).dataSet)
    const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      .mockRejectedValue(new Error('导航菜单不存在'))

    const navigation = await readLowcodeRuntimeNavigation()

    expect(authorization).not.toHaveBeenCalled()
    expect(navigation).toMatchObject({id: 'ROOT-APP-A', projectId: 'APP-A'})
    expect(navigation.homePath).toBe('/features/application/application-function-management/ui/application-function-page'
      + `?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=7AB874097A1E8711A42FD845939A6E05`)
    expect(navigation.items.some(item => item.id === 'DRAFT' || item.id === 'ROOT-APP-A')).toBe(false)
    expect(lastNavigationDataSet?.dataSet.destroyed).toBe(true)
  })

  it.each(['published-child', 'root-target', 'missing-root'] as const)('preserves authorization errors for %s instead of treating it as an empty application', async kind => {
    saveExecutionScope('APP-A')
    const root = {rowid: 'ROOT-APP-A', SysId: 'APP-A', prowid: '000000', FunOrderValue: 0,
      name: 'APP-A', FunName: 'APP-A', conType: 'Model', NavigationUrl: kind === 'root-target' ? 'vue:dashboard' : '', IsShowAtNav: 1}
    const child = {rowid: 'PAGE', SysId: 'APP-A', prowid: 'ROOT-APP-A', FunOrderValue: 1,
      name: '页面', FunName: '页面', conType: 'Navitem', NavigationUrl: 'vue:dashboard', IsShowAtNav: 1}
    const rows = kind === 'missing-root' ? [] : kind === 'published-child' ? [root, child] : [root]
    vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async () => createNavigationDataSet({rows}).dataSet)
    const failure = new Error('导航菜单不存在')
    const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockRejectedValue(failure)

    await expect(readLowcodeRuntimeNavigation()).rejects.toBe(failure)
    expect(authorization).toHaveBeenCalledWith('APP-A', 'ROOT-APP-A')
    expect(lastNavigationDataSet?.dataSet.destroyed).toBe(true)
  })

  it.each(['missing-target', 'hidden-target', 'missing-publish', 'hidden-publish', 'invalid-publish', 'moved-root'] as const)(
    'does not infer an empty menu from %s blueprint evidence', async kind => {
      saveExecutionScope('APP-A')
      const root: DataRow = {rowid: 'ROOT-APP-A', SysId: 'APP-A', prowid: kind === 'moved-root' ? 'OTHER' : '000000', FunOrderValue: 0,
        name: 'APP-A', FunName: 'APP-A', conType: 'Model', NavigationUrl: '', IsShowAtNav: 1}
      const child: DataRow = {rowid: 'DRAFT', SysId: 'APP-A', prowid: 'ROOT-APP-A', FunOrderValue: 1,
        name: '页面', FunName: '页面', conType: 'Navitem', NavigationUrl: 'vue:dashboard', IsShowAtNav: 0}
      if (kind === 'missing-target') delete root['NavigationUrl']
      if (kind === 'missing-publish') delete child['IsShowAtNav']
      if (kind === 'invalid-publish') child['IsShowAtNav'] = null
      const hiddenFields = kind === 'hidden-target' ? ['NavigationUrl'] : kind === 'hidden-publish' ? ['IsShowAtNav'] : []
      vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async () => createNavigationDataSet({rows: [root, child], hiddenFields}).dataSet)
      const failure = new Error('菜单授权未确认')
      const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockRejectedValue(failure)

      await expect(readLowcodeRuntimeNavigation()).rejects.toBe(failure)
      expect(authorization).toHaveBeenCalledWith('APP-A', 'ROOT-APP-A')
      expect(lastNavigationDataSet?.dataSet.destroyed).toBe(true)
    },
  )

  it('rejects navigation when the execution application changes during authorization read', async () => {
    saveExecutionScope('APP-A')
    const authorization = deferred<Awaited<ReturnType<typeof lowcodeNavigationAuthorization.readNavigationAuthorization>>>()
    const authorizationRead = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockReturnValue(authorization.promise)

    const navigation = readLowcodeRuntimeNavigation()
    await vi.waitFor(() => expect(authorizationRead).toHaveBeenCalledOnce())
    saveExecutionScope('APP-B')
    authorization.resolve({ items: [], contexts: [] })

    await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
  })

  it.each(['session-reset', 'application-round-trip', 'navigation-root-change'] as const)(
    'rejects navigation when %s changes while authorization is pending', async (change) => {
      saveExecutionScope('APP-A')

      const authorization = deferred<Awaited<ReturnType<typeof lowcodeNavigationAuthorization.readNavigationAuthorization>>>()
      vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockReturnValue(authorization.promise)
      const navigation = readLowcodeRuntimeNavigation()
      await vi.waitFor(() => expect(lowcodeNavigationAuthorization.readNavigationAuthorization).toHaveBeenCalledOnce())

      if (change === 'session-reset') {
        lowcodeApi.session.clear()
        saveExecutionScope('APP-A')
      } else if (change === 'application-round-trip') {
        lowcodeApi.application.save({ application: application('APP-B'), navigationRootId: 'ROOT-B' })
        lowcodeApi.application.save({ application: application('APP-A'), navigationRootId: 'ROOT-APP-A' })
      } else {
        lowcodeApi.application.save({ application: application('APP-A'), navigationRootId: 'ROOT-CHANGED' })
      }
      authorization.resolve({ items: [], contexts: [] })

      await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    },
  )

  it('keeps an explicit target separate from the stable execution application', async () => {
    saveExecutionScope('APP-A')
    const readApplication = vi.spyOn(applicationCatalogReader, 'read').mockResolvedValue(application('APP-B'))
    navigationRootReader.read.mockImplementation(async (systemId, assertCurrent) => {
      assertCurrent()
      return `ROOT-${systemId}`
    })
    const resolveRoot = navigationRootReader.read.mockResolvedValue('ROOT-B')
    const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({ items: [], contexts: [] })

    const navigation = await readLowcodeRuntimeNavigation('APP-B')

    expect(readApplication).toHaveBeenCalledOnce()
    expect(readApplication).toHaveBeenCalledWith('APP-B', expect.any(Function))
    expect(navigationRootReader.read).toHaveBeenCalledWith('APP-B', expect.any(Function))
    expect(resolveRoot).toHaveBeenCalledOnce()
    expect(authorization).toHaveBeenCalledWith('APP-B', 'ROOT-B')
    expect(navigation).toMatchObject({projectId: 'APP-B', title: 'APP-B'})
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-A')
  })

  it('reads explicit target navigation through its scoped DataView while authorization stays independent', async () => {
    saveExecutionScope('APP-A')
    applicationCatalogReader.read.mockResolvedValue(application('APP-B'))
    const resolveRoot = navigationRootReader.read.mockResolvedValue('ROOT-B')
    const row: DataRow = {rowid: 'NODE-B', SysId: 'APP-B', prowid: '000000', FunOrderValue: 1, name: 'Page B', FunName: 'Page B',
      conType: 'Navitem', NavigationUrl: 'vue:dashboard', IsShowAtNav: 1}
    vi.mocked(loadLowcodeRuntimeScenario).mockImplementation(async () => createNavigationDataSet({rows: [row]}).dataSet)
    const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      .mockResolvedValue({items: [{id: 'NODE-B', target: 'vue:dashboard', targetKind: 'vue', formKey: null, children: []}], contexts: []})

    const navigation = await readLowcodeRuntimeNavigation('APP-B')

    expect(loadLowcodeRuntimeScenario).toHaveBeenCalledWith({projectId: 'APP-A', scenarioId: LOWCODE_APPLICATION_CATALOG_FORM_KEY})
    expect(lastNavigationDataSet?.filters[0]).toMatchObject({field: 'SysId', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'projectId'}})
    expect(lastNavigationDataSet?.reads).toEqual([{viewId: 'savedProjectNodes', projectId: 'APP-B', allPages: true}])
    expect(lowcodeApi.readRequestScope().headers['X-AppId']).toBe('APP-A')
    expect(resolveRoot).toHaveBeenCalledWith('APP-B', expect.any(Function))
    expect(authorization).toHaveBeenCalledWith('APP-B', 'ROOT-B')
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-A')
    expect(navigation.items.some(item => item.id === 'NODE-B')).toBe(true)
  })

  it('reads persisted blueprint nodes without touching the application editor view', async () => {
    saveExecutionScope('APP-A')
    const fixture = createNavigationDataSet()
    const editing = fixture.dataSet.getView('Base_NavigationInfo', 'default')!
    const refreshEditing = vi.spyOn(editing, 'refresh')
    vi.mocked(loadLowcodeRuntimeScenario).mockResolvedValue(fixture.dataSet)
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({items: [], contexts: []})

    await expect(readLowcodeRuntimeNavigation()).resolves.toMatchObject({projectId: 'APP-A'})
    expect(refreshEditing).not.toHaveBeenCalled()
    expect(fixture.reads).toEqual([{viewId: 'savedProjectNodes', projectId: 'APP-A', allPages: true}])
  })

  it('stops before the blueprint owner if a config notification replaces the navigation project', async () => {
    saveExecutionScope('APP-A')
    const fixture = createNavigationDataSet()
    const view = fixture.dataSet.getView('Base_NavigationInfo', 'savedProjectNodes')
    if (!view) throw Error('Missing formal fixture tree view')
    const replaceProject = () => {
      if (view.queryContext['projectId'] !== 'APP-A') return
      view.events.off('configChanged', replaceProject)
      view.queryContext = {projectId: 'APP-OTHER'}
    }
    view.events.on('configChanged', replaceProject)
    vi.mocked(loadLowcodeRuntimeScenario).mockResolvedValue(fixture.dataSet)
    const authorize = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      .mockResolvedValue({items: [], contexts: []})

    await expect(readLowcodeRuntimeNavigation()).rejects.toThrow('正式蓝图查询范围已变化')
    expect(fixture.reads).toEqual([])
    expect(authorize).not.toHaveBeenCalled()
    expect(fixture.dataSet.destroyed).toBe(true)
  })

  it('stops before personal authorization when the formal saved blueprint view is missing', async () => {
    saveExecutionScope('APP-A')
    const fixture = createNavigationDataSet({withoutSavedView: true})
    vi.mocked(loadLowcodeRuntimeScenario).mockResolvedValue(fixture.dataSet)
    const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      .mockResolvedValue({items: [], contexts: []})

    await expect(readLowcodeRuntimeNavigation()).rejects.toThrow('蓝图运行时缺少 savedProjectNodes 视图')
    expect(authorization).not.toHaveBeenCalled()
    expect(fixture.reads).toEqual([])
    expect(fixture.dataSet.destroyed).toBe(true)
  })

  it('rejects an empty saved blueprint response without a reported count before reading authorization', async () => {
    saveExecutionScope('APP-A')
    const fixture = createNavigationDataSet({rows: [], omitCount: true})
    vi.mocked(loadLowcodeRuntimeScenario).mockResolvedValue(fixture.dataSet)
    const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')
      .mockResolvedValue({items: [], contexts: []})

    await expect(readLowcodeRuntimeNavigation()).rejects.toThrow('蓝图节点读取不完整')
    expect(authorization).not.toHaveBeenCalled()
    expect(fixture.dataSet.destroyed).toBe(true)
  })

  it('preserves application directory reader errors without a legacy list fallback', async () => {
    saveExecutionScope('APP-A')
    const readApplication = vi.spyOn(applicationCatalogReader, 'read').mockRejectedValue(new Error('formal app catalog query failed'))
    const resolveRoot = navigationRootReader.read

    await expect(readLowcodeRuntimeNavigation('APP-B')).rejects.toThrow('formal app catalog query failed')

    expect(readApplication).toHaveBeenCalledOnce()
    expect(resolveRoot).not.toHaveBeenCalled()
  })

  it('rejects an execution-app change while the by-ID directory reader is pending', async () => {
    saveExecutionScope('APP-A')
    const pendingApplication = deferred<unknown>()
    const readApplication = vi.spyOn(applicationCatalogReader, 'read').mockReturnValue(pendingApplication.promise)
    const resolveRoot = navigationRootReader.read
    const navigation = readLowcodeRuntimeNavigation('APP-B')
    if (!await expectApplicationReaderStarted(navigation)) return

    lowcodeApi.application.save({application: application('APP-C'), navigationRootId: 'ROOT-C'})
    pendingApplication.resolve(application('APP-B'))

    await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(resolveRoot).not.toHaveBeenCalled()
  })

  it('waits for the DataView read before authorization and disposal when execution scope changes', async () => {
    saveExecutionScope('APP-A')
    const queryGate = deferred<void>()
    let startQuery!: () => void
    const queryStarted = new Promise<void>(resolve => {startQuery = resolve})
    const fixture = createNavigationDataSet({beforeQuery: async () => {startQuery(); await queryGate.promise}})
    vi.mocked(loadLowcodeRuntimeScenario).mockResolvedValue(fixture.dataSet)
    const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockRejectedValue(new Error('authorization read failed'))
    const runtimeDispose = vi.spyOn(PageRuntime.prototype, 'dispose')

    const navigation = readLowcodeRuntimeNavigation()
    await queryStarted
    await Promise.resolve()
    expect(authorization).not.toHaveBeenCalled()
    expect(runtimeDispose).not.toHaveBeenCalled()
    saveExecutionScope('APP-B')
    queryGate.resolve()

    await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(authorization).not.toHaveBeenCalled()
    expect(runtimeDispose).toHaveBeenCalledOnce()
    expect(fixture.dataSet.destroyed).toBe(true)
  })

  it('does not let a late application catalog overwrite a newer activation intent', async () => {
    saveExecutionScope('APP-OLD')
    const appA = application('APP-A')
    const appB = application('APP-B')
    const applicationsA = deferred<unknown>()
    const applicationsB = deferred<unknown>()
    const rootB = deferred<string>()
    const readApplication = vi.spyOn(applicationCatalogReader, 'read')
      .mockReturnValueOnce(applicationsA.promise)
      .mockReturnValueOnce(applicationsB.promise)
    const resolveRoot = navigationRootReader.read.mockImplementation((id) => (
      id === 'APP-B' ? rootB.promise : Promise.resolve('ROOT-A')
    ))

    const activationA = activateLowcodeApplication('APP-A')
    const activationB = activateLowcodeApplication('APP-B')
    applicationsB.resolve(appB)
    await vi.waitFor(() => expect(resolveRoot).toHaveBeenCalledWith('APP-B', expect.any(Function)))
    applicationsA.resolve(appA)

    await expect(activationA).rejects.toThrow('LOWCODE_APPLICATION_SELECTION_STALE')
    expect(resolveRoot).toHaveBeenCalledTimes(1)
    rootB.resolve('ROOT-B')
    await expect(activationB).resolves.toMatchObject({ application: appB, navigationRootId: 'ROOT-B' })
    expect(lowcodeApi.application.get()).toEqual({ application: appB, navigationRootId: 'ROOT-B' })
    expect(readApplication).toHaveBeenCalledTimes(2)
  })

  it('keeps the active URL, platform application, and native page instance aligned after same-app navigation supersedes activation', async () => {
    saveExecutionScope('APP-A')
    const page = defineComponent({ setup: () => () => h('main', 'dashboard') })
    const navigation: RuntimeNavigation = {
      id: 'ROOT-APP-A', title: 'App A', projectId: 'APP-A', childPlacement: 'header',
      items: [{ id: 'dashboard', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' }],
    }
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({
      router,
      pageComponent: page,
      applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => navigation,
      componentMap: { '/dashboard': page },
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    const guard = new ApplicationNavigationGuard({
      router, reportRecovery: () => undefined,
      publicPaths: new Set(['/login']),
      publicHomePath: '/login',
      isPlatformWorkspacePath: (path) => path.startsWith('/platform'),
    })
    router.beforeEach((to, from) => guard.resolve(to, from))
    router.beforeResolve((to) => guard.commit(to))

    await router.push(`/apps/APP-A/dashboard?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()

    const applicationRead = deferred<unknown>()
    const readApplication = vi.spyOn(applicationCatalogReader, 'read').mockReturnValue(applicationRead.promise)
    navigationRootReader.read.mockResolvedValue('ROOT-APP-B')
    const staleNavigation = router.push('/apps/APP-B/dashboard?from=activation')
    await vi.waitFor(() => expect(readApplication).toHaveBeenCalledOnce())

    await router.push(`/apps/APP-A/dashboard?view=latest&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)
    applicationRead.resolve(application('APP-B'))
    await staleNavigation

    const observed = {
      url: router.currentRoute.value.fullPath,
      applicationId: lowcodeApi.application.get()?.application.id ?? null,
      nativeInstanceId: dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId ?? null,
    }
    expect(observed).toEqual({
      url: `/apps/APP-A/dashboard?view=latest&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`,
      applicationId: 'APP-A',
      nativeInstanceId: expect.any(String),
    })
  })

  it('cancels a pending external activation when same-app query navigation takes ownership', async () => {
    saveExecutionScope('APP-A')
    const page = defineComponent({ setup: () => () => h('main', 'dashboard') })
    const navigation: RuntimeNavigation = {
      id: 'ROOT-APP-A', title: 'App A', projectId: 'APP-A', childPlacement: 'header',
      items: [{ id: 'dashboard', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' }],
    }
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({
      router,
      pageComponent: page,
      applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => navigation,
      componentMap: { '/dashboard': page },
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    const guard = new ApplicationNavigationGuard({
      router, reportRecovery: () => undefined,
      publicPaths: new Set(['/login']),
      publicHomePath: '/login',
      isPlatformWorkspacePath: (path) => path.startsWith('/platform'),
    })
    router.beforeEach((to, from) => guard.resolve(to, from))
    router.beforeResolve((to) => guard.commit(to))
    await router.push(`/apps/APP-A/dashboard?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)
    const initialInstance = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!initialInstance) throw new Error('APP-A system-page fixture did not create a native instance')

    const applicationRead = deferred<unknown>()
    const readApplication = vi.spyOn(applicationCatalogReader, 'read').mockReturnValue(applicationRead.promise)
    navigationRootReader.read.mockResolvedValue('ROOT-APP-B')
    const externalActivation = activateLowcodeApplication('APP-B')
    await vi.waitFor(() => expect(readApplication).toHaveBeenCalledOnce())

    await router.push(`/apps/APP-A/dashboard?view=latest&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)
    applicationRead.resolve(application('APP-B'))
    const activationOutcome = await externalActivation.then(
      (receipt) => {
        receipt.assertCurrent()
        return { status: 'committed' }
      },
      (error: unknown) => ({ status: 'rejected', errorMessage: error instanceof Error ? error.message : String(error) }),
    )

    const observed = {
      activationOutcome,
      url: router.currentRoute.value.fullPath,
      applicationId: lowcodeApi.application.get()?.application.id ?? null,
      navigationProjectId: dynamic.getNavTree()?.projectId ?? null,
      nativeInstanceId: dynamic.getSystemPageInstance(router.currentRoute.value)?.instanceId ?? null,
    }
    console.info('C2D2F_EXTERNAL_ACTIVATION_OUTCOME', JSON.stringify(observed))
    expect(observed).toEqual({
      activationOutcome: { status: 'rejected', errorMessage: expect.stringContaining('STALE') },
      url: `/apps/APP-A/dashboard?view=latest&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`,
      applicationId: 'APP-A',
      navigationProjectId: 'APP-A',
      nativeInstanceId: expect.any(String),
    })
  })

  it('keeps a committed application receipt current through an ordinary same-app query navigation', async () => {
    saveExecutionScope('APP-A')
    const page = defineComponent({ setup: () => () => h('main', 'dashboard') })
    const navigation: RuntimeNavigation = {
      id: 'ROOT-APP-A', title: 'App A', projectId: 'APP-A', childPlacement: 'header',
      items: [{ id: 'dashboard', title: 'Dashboard', itemKind: 'system-page', path: '/dashboard' }],
    }
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({
      router,
      pageComponent: page,
      applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => navigation,
      componentMap: { '/dashboard': page },
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    const guard = new ApplicationNavigationGuard({
      router, reportRecovery: () => undefined,
      publicPaths: new Set(['/login']),
      publicHomePath: '/login',
      isPlatformWorkspacePath: (path) => path.startsWith('/platform'),
    })
    router.beforeEach((to, from) => guard.resolve(to, from))
    router.beforeResolve((to) => guard.commit(to))
    await router.push(`/apps/APP-A/dashboard?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)

    vi.spyOn(applicationCatalogReader, 'read').mockResolvedValue(application('APP-A'))
    navigationRootReader.read.mockResolvedValue('ROOT-APP-A')
    const receipt = await activateLowcodeApplication('APP-A')
    await router.push(`/apps/APP-A/dashboard?view=latest&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)

    expect(() => receipt.assertCurrent()).not.toThrow()
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-A')
    expect(dynamic.getNavTree()?.projectId).toBe('APP-A')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
  })

  it('reinstalls the real target owner when navigation supersedes an activation just after platform commit', async () => {
    saveExecutionScope('APP-A')
    const page = defineComponent({ setup: () => () => h('main', 'dashboard') })
    const navigationForApplication = (projectId: string): RuntimeNavigation => ({
      id: `ROOT-${projectId}`, title: projectId, projectId, childPlacement: 'header',
      items: [{ id: 'dashboard', title: 'Dashboard', itemKind: 'system-page' as const, path: '/dashboard' }],
    })
    const router = createRouter({ history: createMemoryHistory(), routes: [] })
    const dynamic = createDynamicRouter({
      router,
      pageComponent: page,
      applicationPathPrefix: '/apps/:projectId',
      loadNavigation: async () => navigationForApplication(lowcodeApi.application.get()?.application.id ?? 'homepage'),
      componentMap: { '/dashboard': page },
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    const guard = new ApplicationNavigationGuard({
      router, reportRecovery: () => undefined,
      publicPaths: new Set(['/login']),
      publicHomePath: '/login',
      isPlatformWorkspacePath: (path) => path.startsWith('/platform'),
    })
    router.beforeEach((to, from) => guard.resolve(to, from))
    router.beforeResolve((to) => guard.commit(to))
    await router.push(`/apps/APP-A/dashboard?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)

    const appB = application('APP-B')
    vi.spyOn(applicationCatalogReader, 'read').mockResolvedValue(appB)
    navigationRootReader.read.mockResolvedValue('ROOT-APP-B')
    const newerNavigation = deferred<void>()
    const originalActivate = lowcodeApi.platform.activateApplication.bind(lowcodeApi.platform)
    let scheduleNewerNavigation = true
    vi.spyOn(lowcodeApi.platform, 'activateApplication').mockImplementation(async (applicationId, signal) => {
      const receipt = await originalActivate(applicationId, signal)
      if (scheduleNewerNavigation) {
        scheduleNewerNavigation = false
        queueMicrotask(() => {
          void router.push(`/apps/APP-B/dashboard?intent=new&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)
            .then(() => newerNavigation.resolve(), newerNavigation.reject)
        })
      }
      return receipt
    })

    const staleNavigation = router.push(`/apps/APP-B/dashboard?intent=old&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)
    await newerNavigation.promise
    await staleNavigation

    expect(router.currentRoute.value.fullPath)
      .toBe(`/apps/APP-B/dashboard?intent=new&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=dashboard`)
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-B')
    expect(dynamic.getNavTree()?.projectId).toBe('APP-B')
    expect(dynamic.getSystemPageInstance(router.currentRoute.value)).toBeDefined()
  })

  it('rechecks the activation receipt after the runtime await continuation', async () => {
    saveExecutionScope('APP-OLD')
    const appB = application('APP-B')
    vi.spyOn(applicationCatalogReader, 'read').mockResolvedValue(appB)
    navigationRootReader.read.mockResolvedValue('ROOT-B')
    const originalActivate = lowcodeApi.platform.activateApplication.bind(lowcodeApi.platform)
    vi.spyOn(lowcodeApi.platform, 'activateApplication').mockImplementation(async (applicationId) => {
      const receipt = await originalActivate(applicationId)
      queueMicrotask(() => {
        lowcodeApi.application.save({ application: application('APP-C'), navigationRootId: 'ROOT-C' })
      })
      return receipt
    })

    const activation = activateLowcodeApplication('APP-B')

    await expect(activation).rejects.toThrow('LOWCODE_APPLICATION_SELECTION_STALE')
    expect(lowcodeApi.application.get()).toEqual({ application: application('APP-C'), navigationRootId: 'ROOT-C' })
  })

  it.each(['application-clear', 'session-replacement'] as const)(
    'stops a pending application selection after %s', async (change) => {
      saveExecutionScope('APP-OLD')
      const appB = application('APP-B')
      const applicationRead = deferred<unknown>()
      const list = vi.spyOn(applicationCatalogReader, 'read').mockReturnValue(applicationRead.promise)
      const root = navigationRootReader.read
      const activation = activateLowcodeApplication('APP-B')
      await vi.waitFor(() => expect(list).toHaveBeenCalledOnce())

      if (change === 'application-clear') lowcodeApi.application.clear()
      else {
        lowcodeApi.session.clear()
        saveExecutionScope('APP-OLD')
      }
      applicationRead.resolve(appB)

      await expect(activation).rejects.toThrow('LOWCODE_APPLICATION_SELECTION_STALE')
      expect(root).not.toHaveBeenCalled()
      expect(lowcodeApi.application.get()?.application.id).not.toBe('APP-B')
    },
  )

  it('allows token refresh while an application selection is pending', async () => {
    saveExecutionScope('APP-OLD')
    const appB = application('APP-B')
    const originalSession = lowcodeApi.session.get()
    if (originalSession === null) throw new Error('session fixture missing')
    const applicationRead = deferred<unknown>()
    vi.spyOn(applicationCatalogReader, 'read').mockReturnValue(applicationRead.promise)
    navigationRootReader.read.mockResolvedValue('ROOT-B')
    const activation = activateLowcodeApplication('APP-B')
    await vi.waitFor(() => expect(applicationCatalogReader.read).toHaveBeenCalledOnce())
    lowcodeApi.session.save({ ...originalSession, accessToken: 'fixture-refreshed-access' })
    applicationRead.resolve(appB)

    await expect(activation).resolves.toMatchObject({ application: appB, navigationRootId: 'ROOT-B' })
    expect(lowcodeApi.application.get()).toEqual({ application: appB, navigationRootId: 'ROOT-B' })
  })

  it('stops after a pending target lookup invalidates the execution scope', async () => {
    saveExecutionScope('APP-A')
    const deferredApplication = deferred<unknown>()
    applicationCatalogReader.read.mockReturnValue(deferredApplication.promise)
    const resolveRoot = navigationRootReader.read

    const navigation = readLowcodeRuntimeNavigation('APP-B')
    await vi.waitFor(() => expect(applicationCatalogReader.read).toHaveBeenCalledOnce())
    lowcodeApi.application.save({ application: application('APP-B'), navigationRootId: 'ROOT-B' })
    deferredApplication.resolve(application('APP-B'))

    await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(resolveRoot).not.toHaveBeenCalled()
  })

  it('stops before blueprint reads when navigation-root resolution becomes stale', async () => {
    saveExecutionScope('APP-A')
    vi.spyOn(applicationCatalogReader, 'read').mockResolvedValue(application('APP-B'))
    const root = deferred<string>()
    navigationRootReader.read.mockImplementation((_id, assertCurrent) => root.promise.then(value => {
      assertCurrent()
      return value
    }))
    navigationRootReader.read.mockReturnValue(root.promise)

    const navigation = readLowcodeRuntimeNavigation('APP-B')
    await vi.waitFor(() => expect(navigationRootReader.read).toHaveBeenCalledWith('APP-B', expect.any(Function)))
    lowcodeApi.session.clear()
    root.resolve('ROOT-B')

    await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(navigationRootReader.read).toHaveBeenCalledWith('APP-B', expect.any(Function))
  })

  it('rechecks immediately after application lookup before resolving the target root', async () => {
    saveExecutionScope('APP-A')
    const deferredApplication = deferred<unknown>()
    applicationCatalogReader.read.mockReturnValue(deferredApplication.promise)
    const resolveRoot = navigationRootReader.read.mockResolvedValue('ROOT-B')

    const navigation = readLowcodeRuntimeNavigation('APP-B')
    await vi.waitFor(() => expect(applicationCatalogReader.read).toHaveBeenCalledOnce())
    lowcodeApi.application.save({ application: application('APP-B'), navigationRootId: 'ROOT-B' })
    deferredApplication.resolve(application('APP-B'))

    await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(resolveRoot).not.toHaveBeenCalled()
  })

  it('rechecks after the authorization response before assembling navigation', async () => {
    saveExecutionScope('APP-A')

    const authorization = deferred<Awaited<ReturnType<typeof lowcodeNavigationAuthorization.readNavigationAuthorization>>>()
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockReturnValue(authorization.promise)

    const navigation = readLowcodeRuntimeNavigation()
    await vi.waitFor(() => expect(lowcodeNavigationAuthorization.readNavigationAuthorization).toHaveBeenCalledOnce())
    authorization.resolve({ items: [], contexts: [] })
    queueMicrotask(() => {
      lowcodeApi.application.save({ application: application('APP-B'), navigationRootId: 'ROOT-B' })
    })

    await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
  })

  it('turns a late request failure into stale-scope failure after the execution application changes', async () => {
    saveExecutionScope('APP-A')

    const authorization = deferred<Awaited<ReturnType<typeof lowcodeNavigationAuthorization.readNavigationAuthorization>>>()
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockReturnValue(authorization.promise)
    const navigation = readLowcodeRuntimeNavigation()
    await vi.waitFor(() => expect(lowcodeNavigationAuthorization.readNavigationAuthorization).toHaveBeenCalledOnce())
    lowcodeApi.application.save({ application: application('APP-B'), navigationRootId: 'ROOT-B' })
    authorization.reject(new Error('late backend failure'))

    await expect(navigation).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
  })

  it('allows token refresh with stable identity references and preserves stable request errors', async () => {
    saveExecutionScope('APP-A')
    const originalSession = lowcodeApi.session.get()
    if (originalSession === null) throw new Error('session fixture missing')
    const authorization = deferred<Awaited<ReturnType<typeof lowcodeNavigationAuthorization.readNavigationAuthorization>>>()

    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockReturnValue(authorization.promise)
    const navigation = readLowcodeRuntimeNavigation()
    await vi.waitFor(() => expect(lowcodeNavigationAuthorization.readNavigationAuthorization).toHaveBeenCalledOnce())
    lowcodeApi.session.save({ ...originalSession, accessToken: 'fixture-refreshed-access' })
    authorization.resolve({ items: [], contexts: [] })
    await expect(navigation).resolves.toMatchObject({ projectId: 'APP-A' })

    const stableError = new Error('fixture authorization failure')
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockRejectedValue(stableError)
    await expect(readLowcodeRuntimeNavigation()).rejects.toBe(stableError)
  })

  it('uses the local catalog without reading a request scope when no application is selected', async () => {
    lowcodeApi.application.clear()
    const scope = vi.spyOn(lowcodeApi, 'readRequestScope')
    const authorization = vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization')

    await expect(readLowcodeRuntimeNavigation()).resolves.toEqual(lowcodeEnterpriseNavigation())

    expect(scope).not.toHaveBeenCalled()
    expect(authorization).not.toHaveBeenCalled()
    expect(lowcodeEnterpriseNavigation().projectId).toBe(APPLICATION_CATALOG_PROJECT_ID)
    expect(lowcodeApi.application.get()).toBeNull()
  })

  it('accepts the explicit missing directory response only for the scoped tool directory', async () => {
    saveExecutionScope('APP-A')
    const list = vi.spyOn(lowcodeApi.design, 'listFiles')
      .mockRejectedValueOnce(new LowcodeApiError(1003, '[1003] 文件夹路径不存在'))
      .mockRejectedValueOnce(new LowcodeApiError(1003, '当前目录不可访问'))
    const tool = createPageToolFilesIo('APP-A')
    await expect(tool.list('APP-A', 'new-tool')).resolves.toEqual([])
    await expect(tool.list('APP-A', 'existing-tool')).rejects.toThrow('当前目录不可访问')
    await expect(tool.list('APP-B', 'new-tool')).rejects.toThrow('FILE_SCOPE')
    expect(list).toHaveBeenCalledTimes(2)
    expect(list).toHaveBeenNthCalledWith(1, {appType:'designfile', folderPath:'APP-A/new-tool'})
  })

  it('uses the Chinese enterprise short name as the AppWorks display label', () => {
    expect(lowcodeEnterpriseDisplayName({
      id: 'E1',
      name: 'QinYanTech',
      code: '武汉领码科技有限公司',
      shortName: 'NewApp',
      shortCode: '领码科技',
      raw: {},
    })).toBe('领码科技')
  })

  it('builds the enterprise menu from enterprise pages with groups ordered by their members', () => {
    const catalog = lowcodeEnterpriseNavigation()

    expect(catalog.homePath).toBe('/app-list')
    expect(buildApplicationPath({ projectId: catalog.projectId ?? APPLICATION_CATALOG_PROJECT_ID }, catalog.homePath ?? '/app-list'))
      .toBe('/apps/homepage/app-list')
    expect(catalog.items[0]?.path).toBe('/app-list')
    expect(catalog.items.at(-1)?.path).toBe('/settings')
    const database = catalog.items.find(item => item.id === 'appworks-enterprise-group:数据库管理')
    expect(database).toMatchObject({itemKind: 'module', order: 11})
    expect(database?.children?.map(child => child.order)).toEqual([11, 12, 13])
    const visible = VuePageRegistry.getVuePageOptions().filter(page => page.scope === 'enterprise' && page.hidden !== true)
    const leaves = catalog.items.flatMap(item => item.children ?? [item])
    expect(leaves.map(leaf => leaf.path).sort()).toEqual(visible.map(page => page.path).sort())
    expect(leaves.every(leaf => leaf.itemKind === 'system-page')).toBe(true)
    expect(leaves.some(leaf => leaf.path === '/tenants')).toBe(false)
  })

  it('projects dataSpaceId and navigationId into the system-page navigation identity', () => {
    const leaves = lowcodeEnterpriseNavigation().items.flatMap(item => item.children ?? [item])
    const people = VuePageRegistry.getVuePageOptions().find(page => page.navigationId !== undefined && page.scope === 'enterprise')
    if (!people?.dataSpaceId || !people.navigationId) throw new Error('expected an enterprise page with its own navigation identity')
    expect(leaves.find(leaf => leaf.path === people.path)).toMatchObject({id: people.navigationId, blueprintScenarioId: people.dataSpaceId})
    expect(leaves.find(leaf => leaf.path === '/app-list')?.blueprintScenarioId).toBeUndefined()
  })

  it('keeps public, platform and enterprise pages out of application navigation and native routes', async () => {
    const publicPath = '/login'
    const platformPath = '/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page'
    const enterprisePath = '/features/organization/organization-structure/ui/organization-structure-page'
    const appPath = '/features/integration/mp-open/ui/application-page'
    const entries = [publicPath, platformPath, enterprisePath, appPath].map(path => {
      const entry = VuePageRegistry.getVuePageEntry(path)
      if (!entry) throw Error(`Missing registered Vue entry: ${  path}`)
      return {path, entry}
    })
    expect(entries.map(({entry}) => entry.scope)).toEqual(['public', 'platform', 'enterprise', 'app'])
    const records = entries.map(({path, entry}, index) => record({
      nodeId: entry.navigationId ?? entry.dataSpaceId ?? 'PUBLIC', name: entry.title, title: entry.title,
      target: `vue:${  path}`, scenarioId: entry.dataSpaceId ?? 'LOGIN', order: index,
    }))
    const projectId = 'PROJECT-1'
    const navigation = assembleLowcodeRuntimeNavigation({
      applicationName: '独立应用', projectId, navigationRootId: 'ROOT', records,
      authorization: {contexts: [], items: records.map(node => ({id: node.nodeId,
        target: node.navigation?.target ?? '', targetKind: 'vue', formKey: node.dataSpace?.scenarioId ?? null, children: [],
      }))},
    })
    const component = defineComponent({setup: () => () => h('main')})
    const router = createRouter({history: createMemoryHistory(), routes: []})
    let activeNavigation = navigation
    let authenticated = true
    const dynamic = createDynamicRouter({
      router, applicationPathPrefix: '/apps/:projectId', pageComponent: component,
      loadNavigation: async () => activeNavigation,
      preAuthNavTree: VuePageRegistry.buildPreAuthNavTree(),
      loadPlatformNavigation: async () => lowcodePlatformNavigation(),
      isPlatformNavigationEnabled: () => true, platformPathPrefix: '/platform',
      isAuthenticated: () => authenticated,
      componentMap: Object.fromEntries(entries.map(({path}) => [path, component])),
    })
    await dynamic.registerRoutes()

    expect(navigation.homePath?.split('?')[0]).toBe(appPath)
    expect(router.getRoutes().map(route => route.path)).toContain(`/apps/:projectId${  appPath}`)
    for (const path of [publicPath, platformPath, enterprisePath]) {
      expect(navigation.items.some(item => item.path === path)).toBe(false)
      expect(router.getRoutes().map(route => route.path)).not.toContain(`/apps/:projectId${  path}`)
    }
    expect(router.getRoutes().map(route => route.path)).toContain(`/platform${  platformPath}`)

    activeNavigation = lowcodeEnterpriseNavigation()
    await dynamic.refreshRoutes()
    const catalog = buildApplicationPath({projectId: APPLICATION_CATALOG_PROJECT_ID}, enterprisePath)
    expect(router.resolve(catalog).matched[0]?.path).toBe(`/apps/:projectId${  enterprisePath}`)
    authenticated = false
    await dynamic.refreshRoutes()
    expect(router.resolve('/login').matched[0]?.path).toBe('/login')
  })

  it.each([
    'vue://features/organization/organization-structure/ui/organization-structure-page/?from=blueprint#body',
    '/features/organization/organization-structure/ui/organization-structure-page',
  ])('does not turn the registered enterprise directory into a business landing path (%s)', target => {
    const node = record({nodeId: 'DIRECTORY', name: '机构目录', title: '机构目录', target})
    const navigation = assembleLowcodeRuntimeNavigation({
      applicationName: '独立应用', projectId: node.projectId, navigationRootId: 'ROOT', records: [node],
      authorization: {contexts: [], items: [{id: node.nodeId, target, targetKind: 'route', formKey: null, children: []}]},
    })
    expect(navigation.items.some(item => item.id === node.nodeId)).toBe(false)
    expect(navigation.homePath).toContain('application-function-page')
  })

  it.each(['target changed', 'form changed', 'form missing', 'wrong kind', 'different project'] as const)(
    'leaves a stale ordinary Vue grant out of business navigation (%s)', mismatch => {
      const nodeId = 'MINI-APP-APPLICATION'
      const target = 'vue:/features/integration/mp-open/ui/application-page'
      const formKey = 'CURRENT-FORM'
      const node = record({nodeId, name: 'Application', title: '小程序申请', target, scenarioId: formKey})
      const declared = {...node, projectId: mismatch === 'different project' ? 'OTHER-PROJECT' : node.projectId}
      const navigation = assembleLowcodeRuntimeNavigation({
        applicationName: '目标应用', projectId: node.projectId, navigationRootId: 'ROOT', records: [declared],
        authorization: {contexts: [], items: [{
          id: nodeId,
          target: mismatch === 'target changed' ? 'vue:/features/integration/mp-open/ui/catalog-page' : target,
          targetKind: mismatch === 'wrong kind' ? 'route' : 'vue',
          formKey: mismatch === 'form missing' ? null : mismatch === 'form changed' ? 'OLD-FORM' : formKey,
          children: [],
        }]},
      })
      expect(navigation.items.find(item => item.id === nodeId)).toBeUndefined()
      expect(navigation.homePath).toContain('/application-function-page')
    },
  )

  it('restores the source app when a cross-app direct link has a stale native grant and opens once the grant matches', async () => {
    const nodeId = 'TARGET-NATIVE'
    const projectId = 'APP-B'
    const routePath = '/features/integration/mp-open/ui/application-page'
    const target = `vue:${routePath}`
    const recordB = {...record({nodeId, name: 'Application', title: '小程序申请', target, scenarioId: 'SCENE-B'}), projectId}
    let grantFormKey = 'OLD-SCENE'
    const page = defineComponent({setup: () => () => h('main')})
    const router = createRouter({history: createMemoryHistory(), routes: []})
    const sourceNavigation: RuntimeNavigation = {projectId: 'APP-A', title: '原应用', childPlacement: 'header',
      items: [{id: 'SOURCE', title: '原页面', itemKind: 'system-page', path: '/source'}]}
    const nativeNavigation = () => assembleLowcodeRuntimeNavigation({
      applicationName: '目标应用', projectId, navigationRootId: 'ROOT-APP-B', records: [recordB],
      authorization: {contexts: [], items: [{id: nodeId, target, targetKind: 'vue', formKey: grantFormKey, children: []}]},
    })
    saveExecutionScope('APP-A')
    vi.spyOn(applicationCatalogReader, 'read').mockImplementation(async id => application(id))
    navigationRootReader.read.mockImplementation(async id => `ROOT-${id}`)
    const dynamic = createDynamicRouter({
      router, applicationPathPrefix: '/apps/:projectId', pageComponent: page,
      componentMap: {'/source': page, [routePath]: page},
      loadNavigation: async () => lowcodeApi.application.get()?.application.id === projectId ? nativeNavigation() : sourceNavigation,
    })
    await dynamic.registerRoutes()
    setDynamicRouter(dynamic)
    const reportRecovery = vi.fn()
    const guard = new ApplicationNavigationGuard({
      router, reportRecovery, publicPaths: new Set(['/login']), publicHomePath: '/login',
      isPlatformWorkspacePath: path => path.startsWith('/platform'),
    })
    router.beforeEach((to, from) => guard.resolve(to, from))
    router.beforeResolve(to => guard.commit(to))
    const source = `/apps/APP-A/source?keep=1&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=SOURCE#original`
    const destination = `/apps/${projectId}${routePath}?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=${nodeId}`
    await router.push(source)
    await router.push(destination)

    expect(router.currentRoute.value.fullPath).toBe(source)
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-A')
    expect(dynamic.getNavTree()?.projectId).toBe('APP-A')
    expect(router.currentRoute.value.meta).toMatchObject({nodeId: 'SOURCE', systemPageIdentityState: 'resolved'})
    expect(reportRecovery).toHaveBeenCalledWith(expect.objectContaining({message: '目标页面未在当前人的正式导航中登记'}))

    grantFormKey = 'SCENE-B'
    await router.push(destination)
    expect(router.currentRoute.value.fullPath).toBe(destination)
    expect(lowcodeApi.application.get()?.application.id).toBe(projectId)
    expect(router.currentRoute.value.meta).toMatchObject({nodeId, blueprintScenarioId: 'SCENE-B', systemPageIdentityState: 'resolved'})
  })

  it('builds the platform menu from platform pages only', () => {
    const platform = lowcodePlatformNavigation()
    const visible = VuePageRegistry.getVuePageOptions().filter(page => page.scope === 'platform' && page.hidden !== true)
    expect(platform.items.flatMap(item => item.children ?? [item]).map(leaf => leaf.path).sort())
      .toEqual(visible.map(page => page.path).sort())
    expect(platform).not.toHaveProperty('projectId')
  })

  it.each(['Payroll.Calculate', 'Payroll.Calculate.Renamed'])('keeps the menu title and nested home path for capability %s', (name) => {
    const projection = assembleLowcodeRuntimeNavigation({
      applicationName: 'SPARK薪酬管理',
      projectId: 'PROJECT-1',
      navigationRootId: 'ROOT-1',
      records: [
        record({ nodeId: 'module-1', name: 'Payroll', title: '工资管理', kind: 'module', order: 0 }),
        record({
          nodeId: 'page-1',
          parentNodeId: 'module-1',
          name,
          title: '工资核算',
          kind: 'page',
          target: 'vue:payroll/salary-calculation',
          scenarioId: 'FORM-1',
          order: 1,
        }),
      ],
      authorization: {
        items: [{
          id: 'module-1',
          target: '',
          targetKind: 'empty',
          formKey: null,
          children: [{
            id: 'page-1',
            target: 'vue:payroll/salary-calculation',
            targetKind: 'vue',
            formKey: 'FORM-1',
            children: [],
          }],
        }],
        contexts: [],
      },
    })

    expect(projection.homePath).toBe(`/payroll/salary-calculation?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=page-1`)
    expect(projection.items[0]).not.toHaveProperty('dataSpaceId')
    expect(projection.items[0]?.children?.[0]).toMatchObject({
      title: '工资核算',
      path: '/payroll/salary-calculation',
      itemKind: 'system-page',
    })
    expect(projection.items[0]?.children?.[0]).not.toHaveProperty('formKey')
    expect(projection.items[0]?.children?.[0]).not.toHaveProperty('dataSpaceId')
    const design = projection.items.at(-1)
    expect(design).toMatchObject({id: 'appworks-application-design', title: '应用设计', itemKind: 'module'})
    expect(design?.children?.[0]).toMatchObject({id: '7AB874097A1E8711A42FD845939A6E05', title: '项目蓝图',
      path: '/features/application/application-function-management/ui/application-function-page'})
    const appPages = VuePageRegistry.getVuePageOptions().filter(page => page.scope === 'app' && page.hidden !== true)
    expect(design?.children?.flatMap(child => child.children ?? [child]).map(leaf => leaf.path).sort())
      .toEqual(appPages.map(page => page.path).sort())
    expect(design?.children?.some(child => child.path === '/dev')).toBe(false)
  })

  it('omits design pages whose node identity the business navigation already carries', () => {
    const logicView = VuePageRegistry.getVuePageOptions().find(page => page.path.endsWith('/logic-view/ui/logic-view-list-page'))
    if (!logicView?.dataSpaceId) throw new Error('expected the logic view catalog to carry its navigation identity')
    const target = `vue:${logicView.path.slice(1)}`
    const projection = assembleLowcodeRuntimeNavigation({
      applicationName: '元数据管理', projectId: 'PROJECT-1', navigationRootId: 'ROOT-1',
      records: [
        record({nodeId: 'module-1', name: 'Structured', title: '结构化配置', kind: 'module', order: 0}),
        record({nodeId: logicView.dataSpaceId, parentNodeId: 'module-1', name: 'LogicView', title: '逻辑视图', kind: 'page', target,
          scenarioId: logicView.dataSpaceId, order: 1}),
      ],
      authorization: {items: [{id: 'module-1', target: '', targetKind: 'empty', formKey: null, children: [
        {id: logicView.dataSpaceId, target, targetKind: 'vue', formKey: logicView.dataSpaceId, children: []},
      ]}], contexts: []},
    })
    const ids: string[] = []
    const walk = (items: readonly RuntimeNavigationItem[]): void => {
      for (const item of items) {ids.push(item.id); walk(item.children ?? [])}
    }
    walk(projection.items)
    expect(ids.filter(id => id === logicView.dataSpaceId)).toHaveLength(1)
    expect(new Set(ids).size).toBe(ids.length)
    const design = projection.items.at(-1)
    expect(design?.children?.flatMap(child => child.children ?? [child]).some(leaf => leaf.path === logicView.path)).toBe(false)
  })

  it('keeps the cfg tool target separate from the scenario call parameter', () => {
    const tool = record({ nodeId: 'NODE-1', name: 'Orders.Query', title: '订单查询',
      target: 'cfg:orders', scenarioId: 'SCENE-1' })
    const projection = assembleLowcodeRuntimeNavigation({
      applicationName: '测试应用', projectId: 'PROJECT-1', navigationRootId: 'ROOT-1',
      records: [tool], authorization: { items: [{ id: 'NODE-1', target: 'cfg:orders',
        targetKind: 'cfg', formKey: 'SCENE-1', children: [] }], contexts: [] },
    })

    expect(tool.navigation?.target).toBe('cfg:orders')
    expect(projection.items[0]).toMatchObject({ id: 'NODE-1', title: '订单查询',
      itemKind: 'page', path: '/__page/NODE-1?scenarioId=SCENE-1', tool: { projectId: 'PROJECT-1', pageId: 'orders' } })
    expect(projection.items[0]?.blueprintScenarioId).toBe('SCENE-1')
    expect(projection.homePath).toBe('/__page/NODE-1?scenarioId=SCENE-1')
    expect(Array.from(readLowcodeBusinessHomeCandidates(projection))).toEqual([{nodeId:'NODE-1', path:projection.homePath}])
    expect(Array.from(readLowcodeBusinessHomeCandidates({...projection}))).toEqual([])
    expect(projection.items[0]).not.toHaveProperty('formKey')
    expect(projection.items[0]?.path).not.toContain('orders')
  })

  it.each([
    {target: 'cfg:old-tool', formKey: 'CURRENT-SCENE'},
    {target: 'cfg:current-tool', formKey: 'OLD-SCENE'},
  ])('skips a configuration page when the current grant names $target and $formKey', stale => {
    const first = record({nodeId: 'STALE', name: 'Stale', title: '旧入口',
      target: 'cfg:current-tool', scenarioId: 'CURRENT-SCENE', order: 0})
    const second = record({nodeId: 'VALID', name: 'Valid', title: '有效入口',
      target: 'cfg:second-tool', scenarioId: 'VALID-SCENE', order: 1})
    const navigation = assembleLowcodeRuntimeNavigation({
      applicationName: '测试应用', projectId: 'PROJECT-1', navigationRootId: 'ROOT', records: [first, second],
      authorization: {items: [
        {id: 'STALE', targetKind: 'cfg', children: [], ...stale},
        {id: 'VALID', targetKind: 'cfg', target: 'cfg:second-tool', formKey: 'VALID-SCENE', children: []},
      ], contexts: []},
    })

    expect(navigation.items.find(item => item.id === 'STALE')).toBeUndefined()
    expect(navigation.homePath).toBe('/__page/VALID?scenarioId=VALID-SCENE')
    expect(Array.from(readLowcodeBusinessHomeCandidates(navigation))).toEqual([
      {nodeId: 'VALID', path: '/__page/VALID?scenarioId=VALID-SCENE'},
    ])
  })

  it('lands apps without business pages on the current application blueprint with its navigation identity', () => {
    const projection = assembleLowcodeRuntimeNavigation({
      applicationName: '空应用', projectId: 'PROJECT-1', navigationRootId: 'ROOT-1',
      records: [], authorization: { items: [], contexts: [] },
    })

    expect(projection.homePath).toBe('/features/application/application-function-management/ui/application-function-page'
      + `?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=7AB874097A1E8711A42FD845939A6E05`)
    expect(Array.from(readLowcodeBusinessHomeCandidates(projection))).toEqual([])
  })

  it('distinguishes a formally authorized native homepage from the same node and path added by design', () => {
    const page = VuePageRegistry.getVuePageOptions().find(entry => entry.path.endsWith('/application-function-page'))
    if (!page?.dataSpaceId) throw Error('缺少项目蓝图的原页面登记')
    const nodeId = page.navigationId ?? page.dataSpaceId
    const target = `vue:${page.path}`
    const node = record({nodeId, name:'项目蓝图', title:'项目蓝图', target, scenarioId:page.dataSpaceId})
    const current = {applicationName:'测试应用',projectId:'PROJECT-1',navigationRootId:'ROOT-1',records:[node]}
    const absent = assembleLowcodeRuntimeNavigation({...current,authorization:{items:[],contexts:[]}})
    const allowed = assembleLowcodeRuntimeNavigation({...current,authorization:{
      items:[{id:nodeId,target,targetKind:'vue',formKey:page.dataSpaceId,children:[]}],contexts:[],
    }})
    expect(absent.homePath).toBe(allowed.homePath)
    expect(Array.from(readLowcodeBusinessHomeCandidates(absent))).toEqual([])
    expect(Array.from(readLowcodeBusinessHomeCandidates(allowed))).toEqual([{nodeId, path:allowed.homePath}])
  })

  it('routes an authorized cfg menu using the explicit additional spaces and input values', () => {
    const inputs = JSON.stringify({'SCENE-2': {order: 'O-1'}})
    const target = `cfg:orders?${new URLSearchParams({additionalScenarioIds:'SCENE-2', scenarioInputs:inputs})}`
    const tool = record({nodeId:'NODE-1', name:'Orders', title:'订单', target, scenarioId:'SCENE-1'})
    const projection = assembleLowcodeRuntimeNavigation({
      applicationName:'测试应用', projectId:'PROJECT-1', navigationRootId:'ROOT-1', records:[tool],
      authorization:{items:[{id:'NODE-1', target, targetKind:'cfg', formKey:'SCENE-1', children:[]}], contexts:[]},
    })
    const menu = projection.items[0]!
    expect(menu.tool?.pageId).toBe('orders')
    expect(menu.path?.split('?')[0]).toBe('/__page/NODE-1')
    const query = new URLSearchParams(menu.path?.split('?')[1])
    expect(query.get('scenarioId')).toBe('SCENE-1')
    expect(query.getAll('additionalScenarioIds')).toEqual(['SCENE-2'])
    expect(query.get('scenarioInputs')).toBe(inputs)
  })

  it('skips maintenance pages and maintenance groups when selecting the landing page', () => {
    const maintenance = (node: ProjectBlueprintRecord): ProjectBlueprintRecord => ({
      ...node, capability: {...node.capability, deliveryStatus: 'maintenance'},
    })
    const initial = {applicationName: '测试应用', projectId: 'PROJECT-1', navigationRootId: 'ROOT-1'}
    const route = (id: string) => ({id, target: `cfg:${id}`, targetKind: 'cfg' as const, formKey: `SCENE-${id}`, children: []})
    const page = (id: string, order: number, parentNodeId?: string) => record({nodeId: id, name: id, title: id,
      target: `cfg:${id}`, scenarioId: `SCENE-${id}`, order, ...(parentNodeId === undefined ? {} : {parentNodeId})})
    const records = [maintenance(page('paused', 0)),
      maintenance(record({nodeId: 'group', name: 'group', title: 'group', kind: 'module', order: 1})), page('nested', 0, 'group')]
    const items = [route('paused'), {id: 'group', target: '', targetKind: 'empty' as const, formKey: null, children: [route('nested')]}]
    const fallback = assembleLowcodeRuntimeNavigation({...initial, records: [], authorization: {items: [], contexts: []}})
    expect(assembleLowcodeRuntimeNavigation({...initial, records, authorization: {items, contexts: []}}).homePath).toBe(fallback.homePath)
    expect(assembleLowcodeRuntimeNavigation({...initial, records: [...records, page('ready', 2)],
      authorization: {items: [...items, route('ready')], contexts: []}}).homePath).toBe('/__page/ready?scenarioId=SCENE-ready')
  })

  it('rejects cfg navigation targets that cannot name one tool file directory', () => {
    const tool = record({ nodeId: 'NODE-1', name: 'Orders.Query', title: '订单查询',
      target: 'cfg:PROJECT-1/orders', scenarioId: 'SCENE-1' })
    expect(() => assembleLowcodeRuntimeNavigation({
      applicationName: '测试应用', projectId: 'PROJECT-1', navigationRootId: 'ROOT-1',
      records: [tool], authorization: { items: [{ id: 'NODE-1', target: 'cfg:PROJECT-1/orders',
        targetKind: 'cfg', formKey: 'SCENE-1', children: [] }], contexts: [] },
    })).toThrow('配置工具目标无效')
  })

  it('preserves native scene call parameters and hash while projecting the Vue resource', () => {
    const target = 'vue:/orders?scenarioId=SCENE-1&item=A&item=B&bare&empty=#details'
    const projection = assembleLowcodeRuntimeNavigation({
      applicationName: '测试应用', projectId: 'PROJECT-1', navigationRootId: 'ROOT-1',
      records: [record({ nodeId: 'native', name: 'Orders', title: '订单', target, scenarioId: 'BOUND-SCENARIO' })],
      authorization: { items: [{ id: 'native', target, targetKind: 'vue', formKey: 'BOUND-SCENARIO', children: [] }], contexts: [] },
    })
    expect(projection.items[0]?.path).toBe('/orders?scenarioId=SCENE-1&item=A&item=B&bare&empty=#details')
    expect(projection.items[0]?.blueprintScenarioId).toBe('BOUND-SCENARIO')
    expect(projection.homePath).toBe(`/orders?scenarioId=SCENE-1&item=A&item=B&bare&empty=&${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=native#details`)
  })
})

it.each(['cfg', 'vue'] as const)('keeps a %s parent and its authorized child independently routable', async kind => {
  const parentTarget = kind === 'cfg' ? 'cfg:parent-tool' : 'vue:parent-page'
  const parentPath = kind === 'cfg' ? '/__page/PARENT' : '/parent-page'
  const parent = record({nodeId: 'PARENT', name: 'Parent', title: '父页', target: parentTarget, scenarioId: 'PARENT-FORM'})
  const child = record({nodeId: 'CHILD', parentNodeId: 'PARENT', name: 'Child', title: '子页',
    target: 'cfg:child-tool', scenarioId: 'CHILD-FORM'})
  const projection = (allowed: boolean) => assembleLowcodeRuntimeNavigation({
    applicationName: '父子用例', projectId: 'PROJECT-1', navigationRootId: 'ROOT',
    records: [parent, child],
    authorization: {items: [{
      id: 'PARENT', target: parentTarget, targetKind: kind, formKey: 'PARENT-FORM',
      children: allowed ? [{id: 'CHILD', target: 'cfg:child-tool', targetKind: 'cfg',
        formKey: 'CHILD-FORM', children: []}] : [],
    }], contexts: []},
  })
  let menu = projection(true)
  const parentNode = menu.items[0]
  expect(parentNode).toMatchObject({id: 'PARENT', blueprintScenarioId: 'PARENT-FORM',
    itemKind: kind === 'cfg' ? 'page' : 'system-page',
    path: kind === 'cfg' ? `${parentPath}?scenarioId=PARENT-FORM` : parentPath})
  expect(parentNode?.children?.[0]).toMatchObject({id: 'CHILD', itemKind: 'page', blueprintScenarioId: 'CHILD-FORM'})
  expect(menu.homePath).toBe(kind === 'cfg' ? `${parentPath}?scenarioId=PARENT-FORM`
    : `${parentPath}?${SYSTEM_PAGE_NAVIGATION_ID_QUERY}=PARENT`)

  const page = defineComponent({setup: () => () => h('main', 'page')})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const tools = new Set<string>(), scenes: string[] = []
  const dynamic = createDynamicRouter({
    readPageFile: async ({pageId, fileName}) => {
      tools.add(pageId)
      return fileName === 'rule.json' ? '[]' : ''
    },
    loadScenario: async ({scenarioId}) => {
      scenes.push(scenarioId)
      return DataSet.fromJson({scenarioId, tables: {}})
    },
    router, pageComponent: page, applicationPathPrefix: '/apps/:projectId', loadNavigation: async () => menu,
    componentMap: {'/parent-page': page},
  })
  await dynamic.registerRoutes()
  const parentUrl = `/apps/PROJECT-1${menu.homePath}`
  const childUrl = '/apps/PROJECT-1/__page/CHILD?scenarioId=CHILD-FORM'
  expect(router.resolve(parentUrl).matched).toHaveLength(1)
  expect(router.resolve(childUrl).matched).toHaveLength(1)
  const originalParentPath = router.resolve(parentUrl).matched[0]?.path
  await router.push(parentUrl)
  const openParent = async () => {
    if (kind === 'cfg') {
      const runtime = dynamic.getPageRuntime(router.currentRoute.value)
      if (!runtime) throw new Error('缺少父配置实例')
      await runtime.load()
      return runtime.instanceId
    }
    const instance = dynamic.getSystemPageInstance(router.currentRoute.value)
    if (!instance) throw new Error('缺少父原生实例')
    return instance.instanceId
  }
  const parentInstanceId = await openParent()
  await router.push(childUrl)
  const childRuntime = dynamic.getPageRuntime(router.currentRoute.value)
  if (!childRuntime) throw new Error('缺少子配置实例')
  await childRuntime.load()
  expect(childRuntime.instanceId).not.toBe(parentInstanceId)
  expect(scenes).toEqual(kind === 'cfg' ? ['PARENT-FORM', 'CHILD-FORM'] : ['CHILD-FORM'])
  expect([...tools]).toEqual(kind === 'cfg' ? ['parent-tool', 'child-tool'] : ['child-tool'])
  await router.push(parentUrl)
  menu = projection(false)
  await dynamic.refreshRoutes()
  expect(router.currentRoute.value.fullPath).toBe(parentUrl)
  dynamic.closePageRuntime(childRuntime.instanceId)
  if (kind === 'cfg') dynamic.closePageRuntime(parentInstanceId)
  else dynamic.closeSystemPageInstance(parentInstanceId)
  const reopened = await openParent()
  expect(reopened).not.toBe(parentInstanceId)
  if (kind === 'cfg') dynamic.closePageRuntime(reopened)
  else dynamic.closeSystemPageInstance(reopened)
  expect(router.resolve(parentUrl).matched[0]?.path).toBe(originalParentPath)
  expect(menu.items[0]?.children).toEqual([])
  expect(router.getRoutes().some(route => route.path.endsWith('/__page/CHILD'))).toBe(false)
})

describe('D99 working Plan navigation admission uses formal node and current authorization', () => {
  const projectId = 'D99A1DCE9894698799101EFD70F8FC76'
  const nodeId = 'B9EB9A416B3AFC711E3787399368D247'
  const routePath = '/features/integration/mp-open/ui/application-page'
  const target = `vue:${routePath}`
  const leaf = {...record({nodeId, name: '审批', title: '审批', target, scenarioId: nodeId}), projectId}
  const readBlueprintNode = vi.fn<() => Promise<typeof leaf | undefined>>()
  const command = {projectId, nodeId, scenarioId: nodeId, routePath, assertCurrent: () => undefined, readBlueprintNode}
  const item = {id: nodeId, target, targetKind: 'vue' as const, formKey: nodeId, children: []}

  beforeEach(() => {
    saveExecutionScope(projectId)
    readBlueprintNode.mockReset().mockResolvedValue(leaf)
    vi.spyOn(lowcodeNavigationAuthorization, 'readNavigationAuthorization').mockResolvedValue({items: [item], contexts: []})
  })

  it('accepts only the actual blueprint and matching formal authorization with its original scope', async () => {
    await expect(verifyLowcodeNativeApplicationPlan(command)).resolves.toBeUndefined()
    expect(lowcodeNavigationAuthorization.readNavigationAuthorization).toHaveBeenCalledExactlyOnceWith(projectId, `ROOT-${projectId}`)
  })

  it('registers a Vue component without adding a synthetic application design entry', async () => {
    const entry = VuePageRegistry.getVuePageEntry(routePath)
    expect(entry?.scope).toBe('app')
    await expect(entry?.load()).resolves.toHaveProperty('default')
    expect(applicationDesignItems(withApplicationDesign([])).some(page => page.path === routePath)).toBe(false)
  })

  it('does not open an application working Plan for the platform admission page', async () => {
    const routePath = '/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page'
    const original = VuePageRegistry.getVuePageEntry(routePath)
    if (!original?.dataSpaceId) throw Error('Missing platform page registration')
    const target = `vue:${  routePath}`
    const platformLeaf = {...leaf, dataSpace: {scenarioId: original.dataSpaceId, models: []},
      navigation: {title: '入驻管理', target, order: 0, publishInMenu: true, showChildren: true, beginGroup: false}}
    readBlueprintNode.mockResolvedValueOnce(platformLeaf)
    vi.mocked(lowcodeNavigationAuthorization.readNavigationAuthorization).mockResolvedValueOnce({
      contexts: [], items: [{...item, target, formKey: original.dataSpaceId}],
    })
    await expect(verifyLowcodeNativeApplicationPlan({...command, routePath, scenarioId: original.dataSpaceId}))
      .rejects.toThrow('原生入口未登记为应用页面')
    expect(readBlueprintNode).not.toHaveBeenCalled()
    expect(lowcodeNavigationAuthorization.readNavigationAuthorization).not.toHaveBeenCalled()
  })

  it('requires a matching blueprint owner before authorization lookup', async () => {
    readBlueprintNode.mockResolvedValueOnce(undefined)
    await expect(verifyLowcodeNativeApplicationPlan(command)).rejects.toThrow('原生入口与正式应用蓝图不一致')
    expect(lowcodeNavigationAuthorization.readNavigationAuthorization).not.toHaveBeenCalled()
    readBlueprintNode.mockResolvedValueOnce({...leaf, nodeId: 'wrong-node'})
    await expect(verifyLowcodeNativeApplicationPlan(command)).rejects.toThrow('原生入口与正式应用蓝图不一致')
    readBlueprintNode.mockResolvedValueOnce({...leaf, projectId: 'another-app'})
    await expect(verifyLowcodeNativeApplicationPlan(command)).rejects.toThrow('原生入口与正式应用蓝图不一致')
  })

  it.each([
    ['no node', []],
    ['wrong URL', [{...item, target: 'vue:/not-the-application-entry'}]],
    ['wrong form', [{...item, formKey: 'other-scenario'}]],
  ])('rejects authorization with %s', async (_case, items) => {
    vi.mocked(lowcodeNavigationAuthorization.readNavigationAuthorization).mockResolvedValueOnce({items, contexts: []})
    await expect(verifyLowcodeNativeApplicationPlan(command)).rejects.toThrow('当前人缺少本入口和主场景的正式授权')
  })

  it('rejects a matching authorization delivered after application navigation root changed', async () => {
    const authorization = deferred<Awaited<ReturnType<typeof lowcodeNavigationAuthorization.readNavigationAuthorization>>>()
    vi.mocked(lowcodeNavigationAuthorization.readNavigationAuthorization).mockReturnValueOnce(authorization.promise)
    const outcome = verifyLowcodeNativeApplicationPlan(command)
    const rejected = expect(outcome).rejects.toThrow(/SCOPE_STALE|NAVIGATION_UNAUTHORIZED/)
    await vi.waitFor(() => expect(lowcodeNavigationAuthorization.readNavigationAuthorization).toHaveBeenCalledOnce())
    lowcodeApi.application.save({application: application(projectId), navigationRootId: 'other-root'})
    authorization.resolve({items: [item], contexts: []})
    await rejected
  })
})

describe.each([
  {page: 'CustomerPermissionView', title: '客户数据权限', nodeId: 'DE0B8B98FFDB7BDBA03356A7D79115C1'},
  {page: 'CustomerTransferView', title: '客户移交', nodeId: 'B0F3B7A9FC819CB8ACAEFE2F7D3D54AC'},
])('CRM original $page entry', ({page, title, nodeId}) => {
  const projectId = '9D23288E069FF46DFEDC74A96AE24986'
  const path = `/${page}`, target = `vue:${path}`
  function assemble(mode: string) {
    const project = mode === 'other project' ? 'OTHER' : projectId
    const node = mode === 'other node' ? 'OTHER' : nodeId
    const scene = mode === 'other scene' ? 'OTHER' : nodeId
    const originalTarget = mode === 'bare path' ? path
      : mode === 'variant' ? `vue:/${path}/?x=1`
      : mode === 'no leading slash' ? `vue:${page}`
      : mode === 'different case' ? target.toLowerCase() : target
    const leaf = {...record({nodeId: node, name: title, title, target: originalTarget, scenarioId: scene}), projectId: project}
    const items = mode === 'no personal menu' ? [] : [{id: node, target: mode === 'wrong granted URL' ? 'vue:/other' : originalTarget,
      formKey: mode === 'wrong granted scene' ? 'OTHER' : scene, targetKind: 'vue' as const, children: []}]
    return assembleLowcodeRuntimeNavigation({projectId: project, applicationName: 'CRM', navigationRootId: 'ROOT', records: [leaf],
      authorization: {items, contexts: []}})
  }

  it('ships the exact native component and projects the original personally authorized node', async () => {
    const entry = VuePageRegistry.getVuePageEntry(path)
    expect(entry).toMatchObject({scope: 'app', hidden: true, navigationId: nodeId, dataSpaceId: nodeId})
    await expect(entry?.load()).resolves.toHaveProperty('default')
    const nav = assemble('valid')
    expect(nav.items).toEqual(expect.arrayContaining([expect.objectContaining({id: nodeId, path, blueprintScenarioId: nodeId})]))
    expect(applicationDesignItems(nav.items).some(item => item.path === path)).toBe(false)
  })

  it.each(['other project','other node','other scene','variant','bare path','no leading slash','different case',
    'no personal menu','wrong granted URL','wrong granted scene'])
  ('denies the CRM original entry with %s', mode => {
    expect(assemble(mode).items.some(item => item.path?.toLowerCase().includes(page.toLowerCase()))).toBe(false)
  })
})

it('reads changed working tool and scenario bytes even when lastModified repeats', async () => {
  const app = 'APP-WORKING-BODY'
  saveExecutionScope(app)
  let script = '// first script'
  let scenario = '{"revision":"first"}'
  const readTime = vi.spyOn(lowcodeApi.design, 'readFileLastModified').mockResolvedValue('2026-11-28 08:00:00 123')
  const readText = vi.spyOn(lowcodeApi.design, 'readTextFile').mockImplementation(async locator =>
    locator.fileName === 'script.js' ? script : scenario)
  const readSnapshot = vi.spyOn(lowcodeApi.design, 'readFileBytes').mockResolvedValue(new TextEncoder().encode('// published original'))
  const first = createPageToolFilesIo(app)
  await expect(first.read(app, 'PAGE', 'script.js')).resolves.toBe(script)
  await expect(createLowcodeProjectGateways(app).scenarioViews.readText('DYNAMIC-FORM')).resolves.toBe(scenario)

  script = '// second script'
  scenario = '{"revision":"second"}'
  const reopened = createPageToolFilesIo(app)
  const reopenedScript = await reopened.read(app, 'PAGE', 'script.js')
  const reopenedScenario = await createLowcodeProjectGateways(app).scenarioViews.readText('DYNAMIC-FORM')
  expect([reopenedScript, reopenedScenario]).toEqual([script, scenario])
  expect(readText).toHaveBeenCalledTimes(4)
  expect(readTime).not.toHaveBeenCalled()

  const locator = {appId: app, customPath: `${app}/PAGE`, fileName: 'script.js', version: 2}
  await expect(first.readVersion(locator)).resolves.toBe('// published original')
  await expect(reopened.readVersion(locator)).resolves.toBe('// published original')
  expect(readSnapshot).toHaveBeenCalledTimes(2)
  expect(readSnapshot).toHaveBeenCalledWith({appType:'designfile',customPath:`${app}/PAGE`,fileName:'2__script.js'})
})
