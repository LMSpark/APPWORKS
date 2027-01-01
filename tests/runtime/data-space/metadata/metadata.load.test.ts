import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import ElementPlus from 'element-plus'
import {FieldNumber, PAGE_RUNTIME, RendererForm, RendererSection, registerAllRenderers, useSparkComponent} from '@spark-appworks/spark-component'
import {DATA_SPACE_DESIGN_FORM_KEY} from '@/platform-adapters/api'
import {DataMember, DataSet, RequestState, resolveDataViewMember, type DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntime, ProjectWorkspace} from '@spark-appworks/spark-project-model'
import type {RequestConfig} from '@spark-appworks/spark-utils'
import {loadLowcodeDataSpaceMetadata, loadScenarioDataSet} from '@/platform-adapters/data-space/runtime'
import {LowcodeDataSpaceMetadata} from '@/platform-adapters/data-space/metadata'
import {LowcodeDataSpaceModelSourceReader} from '@/platform-adapters/data-space/model-source/model-source-reader'
import {LowcodeDataSpaceViewDesign, type LowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/view-design/view-design'
import DataSpaceViewEditor from '@/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue'
import {tables, configuration, record, configTables, formalModel, rowsFor, wireConditions, createMetadataFixtures} from './metadata.fixtures'

const mocks = vi.hoisted(() => ({
  scope: vi.fn(), readSpaceDefinition: vi.fn(), readModelBatch: vi.fn(), readRelations: vi.fn(), request: vi.fn(),
  readConfiguration: vi.fn(), gateways: vi.fn(), fileUpload: {uploadWorkingText: vi.fn()},
}))

vi.mock('@/platform-adapters/page-delivery/file-transport', () => ({
  createPageToolFilesIo: () => ({list: async () => [], read: async () => null,
    upload: async () => {throw new Error('unexpected ProjectToolFile upload')},
    remove: async () => {throw new Error('unexpected ProjectToolFile remove')},
    restoreWorkingFile: async () => {throw new Error('unexpected ProjectToolFile restore')},
    listVersions: async () => [], uploadVersion: async () => {throw new Error('unexpected ProjectToolFile version upload')},
    readVersion: async () => null}),
}))
vi.mock('@/platform-adapters/project/project-gateways', () => ({
  createLowcodeProjectGateways: mocks.gateways,
}))
vi.mock('@/platform-adapters/lowcode-http', async () => {
  const { DataSpaceRuntimeApi } = await import('@spark-appworks/spark-data')
  const { HttpClientBase } = await import('@spark-appworks/spark-utils')
  class FixtureHttp extends HttpClientBase {
    protected override async executeRequest(config: RequestConfig) {
      return { data: await mocks.request(config), status: 200, statusText: 'OK', headers: {} }
    }
  }
  const http = new FixtureHttp()
  return { lowcodeHttp: http, lowcodeApi: {
    readRequestScope: mocks.scope,
    dataSpace: {design: {readSpaceDefinition: mocks.readSpaceDefinition, readModelBatch: mocks.readModelBatch, readRelations: mocks.readRelations},
      runtime: new DataSpaceRuntimeApi({http, readScope: mocks.scope})},
  }, lowcodeDesignFileUpload: mocks.fileUpload }
})

const {loadCompleteMetadata, installRows, metadataSessions, saveRequests} = createMetadataFixtures(mocks)

describe('data-space metadata DataSet', () => {
  beforeAll(() => registerAllRenderers())
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.scope.mockReturnValue({token: 'SCOPE-1', headers: {'X-AppId': 'APP-1'}})
    mocks.readConfiguration.mockReset().mockImplementation(async (id: string) => {
      expect(id).toBe(DATA_SPACE_DESIGN_FORM_KEY)
      return JSON.stringify(configuration)
    })
    mocks.gateways.mockReturnValue({scenarioViews: {readText: mocks.readConfiguration},
      blueprint: {}})
    mocks.readModelBatch.mockImplementation(async ({metaNames}: {metaNames: string[]}) => metaNames.map(formalModel))
    mocks.readSpaceDefinition.mockImplementation(async ({dataSpaceId}: {dataSpaceId: string}) =>
      ({dataSpaceId, name: '元数据正式空间'}))
    mocks.readRelations.mockResolvedValue([])
    installRows(rowsFor())
  })
  afterEach(() => {
    for (const session of metadataSessions.splice(0)) session.dispose()
    vi.restoreAllMocks()
  })

  it('consumes the saved designer configuration on each open and keeps existing runtimes independent', async () => {
    const saved = structuredClone(record(configuration))
    const models = record(record(saved['tables'])['Base_DataModel'])
    const views = record(models['views'])
    views['custom'] = {...record(views['default']), pageSize: 3}
    models['views'] = views
    saved['tables'] = {...record(saved['tables']), Base_DataModel: models}
    mocks.readConfiguration.mockImplementation(async () => JSON.stringify(saved))
    const first = await loadLowcodeDataSpaceMetadata('SPACE')
    try {
      expect(mocks.gateways).toHaveBeenCalledWith('APP-1')
      expect(first.scenarioId).toBe(DATA_SPACE_DESIGN_FORM_KEY)
      expect(first.getView('Base_DataModel', 'custom')?.pageSize).toBe(3)
      expect(first.getView('Base_DataModel', 'custom')?.queryContext).toMatchObject({dataSpaceId: 'SPACE'})
      views['custom'] = {...record(views['custom']), pageSize: 7}
      const reopened = await loadLowcodeDataSpaceMetadata('SPACE')
      try {
        expect(reopened.getView('Base_DataModel', 'custom')?.pageSize).toBe(7)
        expect(first.getView('Base_DataModel', 'custom')?.pageSize).toBe(3)
        expect(saveRequests()).toEqual([])
      } finally {reopened.destroy()}
    } finally {first.destroy()}
  })

  it.each([false, true])('edits its own saved metadata space through the native view editor and consumes it on reopen (unknown=%s)', async unknown => {
    const id = DATA_SPACE_DESIGN_FORM_KEY, stored = new Map([[id, JSON.stringify(configuration)]]), fileWrites: string[] = []
    let loseNext = unknown
    const rows = rowsFor(id)
    rows.set('Base_DataModel', Object.values(configTables()).flatMap(table => {
      const binding = record(table)['modelBinding']
      return binding ? [{rowid: record(binding)['modelId'], Name: record(binding)['modelName'], dataSetId: id,
        lingma_sys_key: 'metadata-model', lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}}] : []
    }))
    rows.set('Base_DataModel_Relation', [])
    installRows(rows)
    mocks.readConfiguration.mockImplementation(async (target: string) => stored.get(target) ?? null)
    const gateways = {scenarioViews: {readScope: () => 'SCOPE-1', readText: mocks.readConfiguration,
      writeText: async (target: string, text: string) => {
        stored.set(target, text); fileWrites.push(target)
        if (loseNext) {loseNext = false; throw new Error('response lost after metadata configuration write')}
      }}, blueprint: {}}
    mocks.gateways.mockReturnValue(gateways)
    const open = async (target: string) => {
      const assertScope = () => {expect(record(mocks.scope())['token']).toBe('SCOPE-1')}
      const workspace = new ProjectWorkspace({projectId: 'APP-1', ...gateways})
      const service = new LowcodeDataSpaceViewDesign({workspace, assertScope, loadMetadata: loadLowcodeDataSpaceMetadata,
        readModel: async input => formalModel(input.modelName),
        assemble: ({scenarioId, config, fileExecutors, projectionBindings, modelScope}) => loadScenarioDataSet({scenarioId, config, assertCurrent: assertScope,
          ...(fileExecutors ? {fileExecutors} : {}), ...(projectionBindings ? {projectionBindings} : {}), ...(modelScope === undefined ? {} : {modelScope})})})
      const session = await service.openDesignSession(target, {deferDefinition: true})
      metadataSessions.push(session)
      return session
    }
    const wrappers: VueWrapper[] = [], runtimes: PageRuntime[] = []
    const attach = async (session: LowcodeDataSpaceDesignSession) => {
      const runtime = new PageRuntime({pageId: '/data-space-design', scenarioIds: [id], loadScenario: async () => session.metadataDataSet})
      await runtime.load(); runtimes.push(runtime)
      return runtime
    }
    const editorFor = async (session: LowcodeDataSpaceDesignSession, runtime: PageRuntime, tableName: string) => {
      const view = session.metadataDataSet.getView('DataViewDefinition')!
      const row = view.rows.find(row => row['tableName'] === tableName && row['viewId'] === 'default')!
      const model = record(configTables()[tableName]), binding = model['modelBinding']
      const wrapper = mount(defineComponent({setup() {
        useSparkComponent({type: 'self-describing-designer-test'}).sparkProvide(PAGE_RUNTIME, runtime)
        return () => h(DataSpaceViewEditor, {session, rowKey: view.getPkKey(row), revision: 0,
          ...(binding ? {modelId: String(record(binding)['modelId']), modelName: tableName}
            : {fileResource: {tableName, resourceId: String(model['resourceId'])}})})
      }}), {global: {plugins: [ElementPlus]}})
      wrappers.push(wrapper); await flushPromises()
      const section = wrapper.findAllComponents(RendererSection).find(item => item.props('title') === '其他请求配置与完整编辑')!
      await section.get('.renderer-section-toggle').trigger('click'); await flushPromises()
      const field = wrapper.findAllComponents(FieldNumber).find(item => item.props('field') === 'pageSize')!
      expect(field.props('modelValue')).toBeUndefined()
      const form = wrapper.findAllComponents(RendererForm).find(form => form.find('[data-property="pageSize"]').exists())!
      expect(form.props('dataViewKey')).toBe(`${id}@DataViewDefinition@default`)
      return {wrapper, input: field.get('input')}
    }
    try {
      const session = await open(id), runtime = await attach(session)
      expect(session.targetId).toBe(id); expect(session.metadataDataSet.scenarioId).toBe(id)
      const original = session.metadataDataSet.getView('Base_DataModel')!
      expect(original.pageSize).toBe(500)
      for (const [tableName, size] of [['Base_DataModel', 7], ['DataViewDefinition', 11]] as const) {
        const {wrapper, input} = await editorFor(session, runtime, tableName)
        if (tableName === 'Base_DataModel') {
          await input.setValue('9'); await flushPromises()
          await wrapper.get('[data-action="discard-view-edits"]').trigger('click'); await flushPromises()
          expect(fileWrites).toEqual([]); expect(input.element.value).toBe('500')
        }
        await input.setValue(String(size)); await flushPromises()
        await wrapper.get('[data-action="save-views"]').trigger('click'); await flushPromises()
        if (unknown && tableName === 'Base_DataModel') {
          expect(session.viewState?.saveStatus).toBe('unknown')
          expect(fileWrites).toEqual([id])
          await wrapper.get('[data-action="verify-views"]').trigger('click'); await flushPromises()
        }
        expect(session.metadataDataSet.getView('DataViewDefinition')!.hasEditingChanges(), wrapper.text()).toBe(false)
        expect(JSON.parse(stored.get(id)!).tables[tableName].views.default.pageSize).toBe(size)
        wrapper.unmount()
      }
      expect(original.pageSize).toBe(500)
      expect(session.metadataDataSet.getView('DataViewDefinition')!.pageSize).not.toBe(11)
      runtime.dispose(); session.dispose()
      const reopened = await open(id), nextRuntime = await attach(reopened)
      expect(reopened.metadataDataSet).not.toBe(session.metadataDataSet)
      expect(reopened.metadataDataSet.getView('Base_DataModel')!.pageSize).toBe(7)
      expect(reopened.metadataDataSet.getView('DataViewDefinition')!.pageSize).toBe(11)
      const second = await editorFor(reopened, nextRuntime, 'Base_DataModel')
      expect(second.input.element.value).toBe('7')
      expect(fileWrites).toEqual([id, id]); expect(saveRequests()).toEqual([])
      second.wrapper.unmount(); nextRuntime.dispose(); reopened.dispose()
      installRows(rowsFor('ANOTHER-TARGET'))
      const another = await open('ANOTHER-TARGET')
      expect(another.metadataDataSet.scenarioId).toBe(id)
      const modelView = another.metadataDataSet.getView('Base_DataModel')!
      expect(modelView.pageSize).toBe(7); expect(modelView.queryContext['dataSpaceId']).toBe('ANOTHER-TARGET')
      expect(modelView.rows).toHaveLength(25)
      expect(modelView.rows.every(row => row['dataSetId'] === 'ANOTHER-TARGET')).toBe(true)
      const calls = mocks.request.mock.calls.map(([request]) => request as RequestConfig)
      const request = calls.filter(request => {
        const tables = record(request.data)['Table']
        return Array.isArray(tables) && record(tables[0])['Name'] === 'Base_DataModel'
      }).at(-1)!
      expect(request.headers?.['x-FormKey']).toBe(id)
      expect(record(record(request.data)['PageParam'])['size']).toBe(7)
      const queriedTable = record((record(request.data)['Table'] as unknown[])[0])
      expect(wireConditions(queriedTable['Filter'])).toContainEqual(expect.objectContaining({Field: 'dataSetId',
        ValueFun: expect.objectContaining({Type: 'GetConstValue', Value: 'ANOTHER-TARGET'})}))
      expect([...stored.keys()]).toEqual([id])
      expect(fileWrites).toEqual([id, id])
    } finally {wrappers.forEach(wrapper => wrapper.unmount()); runtimes.forEach(runtime => runtime.dispose())}
  }, 30000)

  it.each(['missing', 'invalid', 'wrong-space', 'read-failed', 'scope-changed'])('rejects %s saved designer configuration without falling back or querying metadata rows', async kind => {
    mocks.readConfiguration.mockImplementation(async () => {
      if (kind === 'missing') return null
      if (kind === 'invalid') return '{'
      if (kind === 'read-failed') throw new Error('CONFIG_READ_FAILED')
      if (kind === 'scope-changed') mocks.scope.mockReturnValue({token: 'OTHER', headers: {'X-AppId': 'APP-2'}})
      return JSON.stringify({...record(configuration), ...(kind === 'wrong-space' ? {scenarioId: 'OTHER'} : {})})
    })
    await expect(loadLowcodeDataSpaceMetadata('SPACE')).rejects.toThrow()
    expect(mocks.readSpaceDefinition).not.toHaveBeenCalled()
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it.each(['missing', 'or-bypass', 'wrong-parameter'])('rejects %s target scope before issuing any overview query', async kind => {
    const saved = structuredClone(record(configuration)), tables = record(saved['tables'])
    const table = record(tables['Base_DataModel']), views = record(table['views']), view = record(views['default'])
    const filter = record(view['filterExpression'])
    if (kind === 'missing') delete view['filterExpression']
    else view['filterExpression'] = kind === 'or-bypass'
      ? {logic: 'or', filters: [filter, {field: 'Name', operator: 'eq', value: 'other'}]}
      : {...filter, value: {Type: 'GetInputParam', ParamName: 'anotherSpace'}}
    saved['tables'] = {...tables, Base_DataModel: {...table, views: {...views, default: view}}}
    mocks.readConfiguration.mockResolvedValue(JSON.stringify(saved))
    await expect(loadLowcodeDataSpaceMetadata('SPACE')).rejects.toThrow('DATA_SPACE_METADATA_FILTER')
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it('loads the overview without querying field and source-relation directories', async () => {
    const execute = mocks.request.getMockImplementation()
    if (!execute) throw new Error('missing transport fixture')
    let release = () => {}
    const gate = new Promise<void>(resolve => {release = resolve})
    const started: string[] = []
    mocks.request.mockImplementation(async (config: RequestConfig) => {
      const entries = record(config.data)['Table']
      if (!Array.isArray(entries)) throw new Error('missing query table')
      const name = String(record(entries[0])['Name'])
      started.push(name)
      if (name === 'Base_DataSet') await gate
      return execute(config)
    })
    let delivered = false
    const pending = loadLowcodeDataSpaceMetadata('SPACE').then(dataSet => {delivered = true; return dataSet})
    try {
      await vi.waitFor(() => expect(started).toEqual(['Base_DataSet', 'Base_DataModel']))
      expect(delivered).toBe(false)
    } finally {
      release()
      const dataSet = await pending
      try {
        expect(tables.map(name => dataSet.getView(name, 'default')?.rows.length)).toEqual([1, 25, 0, 0])
        expect(dataSet.getView('Base_DataModel_Field')?.requestState).toBe(RequestState.Idle)
        expect(dataSet.getView('Base_DataModel_Relation')?.requestState).toBe(RequestState.Idle)
        const metadata = new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {})
        await metadata.load(['Base_DataModel_Field'])
        expect(started).toEqual(['Base_DataSet', 'Base_DataModel', 'Base_DataModel_Field'])
        expect(dataSet.getView('Base_DataModel_Field')?.rows).toHaveLength(1)
        await metadata.load(['Base_DataModel_Field'])
        expect(started).toHaveLength(3)
      } finally {dataSet.destroy()}
    }
  })

  it.each(tables.flatMap(table => ['foreign', 'hidden'].map(fault => ({table, fault}))))(
    'rejects $fault $table results before metadata consumers observe them and retains the last confirmed query', async ({table, fault}) => {
      const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
      try {
        const metadata = new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {})
        await metadata.load([table])
        const view = dataSet.getView(table)!, original = view.rows, rows = rowsFor()
        const field = table === 'Base_DataSet' ? 'rowid' : 'dataSetId'
        const invalid = rows.get(table)![0]!
        if (fault === 'foreign') invalid[field] = 'FOREIGN'
        else invalid['lingma_sys_params'] = {r: [], e: [], h: [field], m: [], d: false}
        installRows(rows)
        const observed = vi.fn()
        view.events.on('rowsChanged', observed)
        await expect(view.loadFromServer({allPages: true})).rejects.toThrow()
        expect(observed).not.toHaveBeenCalled()
        expect(view.rows).toBe(original)
        expect(view.requestState).toBe(RequestState.Failed)
        expect(view.loadingError).toBeInstanceOf(Error)
        installRows(rowsFor())
        await metadata.load([table])
        expect(view.requestState).toBe(RequestState.Loaded)
        expect(view.loadingError).toBeNull()
        expect(view.rows).not.toBe(original)
        expect(observed).toHaveBeenCalledTimes(1)
        expect(saveRequests()).toEqual([])
      } finally {dataSet.destroy()}
    })

  it.each(['Base_DataModel_Field', 'Base_DataModel_Relation'] as const)(
    'rejects the first foreign %s response before publishing rows instead of publishing and clearing them', async table => {
      const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
      try {
        const metadata = new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {}), view = dataSet.getView(table)!
        const rows = rowsFor(); rows.get(table)![0]!['dataSetId'] = 'FOREIGN'; installRows(rows)
        const observed = vi.fn(); view.events.on('rowsChanged', observed)
        await expect(metadata.load([table])).rejects.toThrow('DATA_SPACE_METADATA_SCOPE')
        expect(observed).not.toHaveBeenCalled()
        expect(view.rows).toEqual([])
        expect(view.requestState).toBe(RequestState.Failed)
        expect(view.loadingError?.message).toContain('DATA_SPACE_METADATA_SCOPE')
        expect(dataSet.getView('Base_DataModel')?.rows).toHaveLength(25)
        expect(saveRequests()).toEqual([])
      } finally {dataSet.destroy()}
    })

  it('does not let a rejected foreign metadata owner replace the active query validator', async () => {
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    try {
      const view = dataSet.getView('Base_DataModel')!, guard = view.validateQueryResult
      await expect(new LowcodeDataSpaceMetadata(dataSet, 'FOREIGN', () => {}).load(['Base_DataModel'])).rejects.toThrow('DATA_SPACE_METADATA_SCOPE')
      expect(view.validateQueryResult).toBe(guard)
      expect((await view.loadFromServer({allPages: true})).success).toBe(true)
      expect(view.rows).toHaveLength(25)
    } finally {dataSet.destroy()}
  })

  it('allows a paged default model query and loads the full directory only when requested', async () => {
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    try {
      const view = dataSet.getView('Base_DataModel')!
      expect((await view.loadFromServer({allPages: false, page: 1, pageSize: 5})).success).toBe(true)
      expect(view.rows).toHaveLength(5); expect(view.total).toBe(25)
      expect(view.requestState).toBe(RequestState.Loaded)
      await new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {}).load(['Base_DataModel'])
      expect(view.rows).toHaveLength(25); expect(view.requestState).toBe(RequestState.Loaded)
    } finally {dataSet.destroy()}
  })

  it('does not impose complete-directory semantics on a separately configured named view', async () => {
    const saved = structuredClone(record(configuration)), tables = record(saved['tables'])
    const model = record(tables['Base_DataModel']), views = record(model['views'])
    views['pagedModels'] = {...record(views['default']), pageSize: 3}
    model['views'] = views; tables['Base_DataModel'] = model; saved['tables'] = tables
    mocks.readConfiguration.mockResolvedValue(JSON.stringify(saved))
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    try {
      const view = dataSet.getView('Base_DataModel', 'pagedModels')!
      expect(view.validateQueryResult).toBeUndefined()
      expect((await view.loadFromServer({allPages: false})).success).toBe(true)
      expect(view.rows).toHaveLength(3); expect(view.total).toBe(25)
      expect(dataSet.getView('Base_DataModel')?.rows).toHaveLength(25)
    } finally {dataSet.destroy()}
  })

  it.each(['and', 'or'])('keeps explicit nested %s target filters in the saved view and query', async logic => {
    const saved = structuredClone(record(configuration)), tables = record(saved['tables'])
    const table = record(tables['Base_DataModel']), views = record(table['views']), view = record(views['default'])
    const scope = record(view['filterExpression'])
    const narrowed = {logic: 'and', filters: [scope, {field: 'Name', operator: 'ne', value: 'excluded'}]}
    const filter = {logic, filters: [narrowed, scope]}
    saved['tables'] = {...tables, Base_DataModel: {...table, views: {...views, default: {...view, filterExpression: filter}}}}
    mocks.readConfiguration.mockResolvedValue(JSON.stringify(saved))
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    try {
      expect(dataSet.getView('Base_DataModel')?.filterExpression).toEqual(filter)
      const requests = mocks.request.mock.calls.map(([config]) => record(config))
      expect(requests).toHaveLength(2)
      expect(JSON.stringify(requests[1]?.['data'])).toContain('excluded')
      expect(saveRequests()).toEqual([])
    } finally {dataSet.destroy()}
  })

  it('validates deferred target filters only when that directory is requested and retains the overview', async () => {
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    try {
      const view = dataSet.getView('Base_DataModel_Field')
      if (!view) throw new Error('missing fields view')
      view.filterExpression = undefined
      const count = mocks.request.mock.calls.length
      await expect(new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {}).load(['Base_DataModel_Field']))
        .rejects.toThrow('DATA_SPACE_METADATA_FILTER')
      expect(mocks.request).toHaveBeenCalledTimes(count)
      expect(dataSet.getView('Base_DataModel')?.rows).toHaveLength(25)
      expect(dataSet.destroyed).toBe(false)
    } finally {dataSet.destroy()}
  })

  it.each(['query-failure', 'stale-scope'])('drains outstanding metadata reads before disposal on %s', async failure => {
    const execute = mocks.request.getMockImplementation()
    if (!execute) throw new Error('missing transport fixture')
    let release = () => {}
    const gate = new Promise<void>(resolve => {release = resolve})
    const started: string[] = []
    const destroy = vi.spyOn(DataSet.prototype, 'destroy')
    mocks.request.mockImplementation(async (config: RequestConfig) => {
      const entries = record(config.data)['Table']
      if (!Array.isArray(entries)) throw new Error('missing query table')
      const name = String(record(entries[0])['Name'])
      started.push(name)
      if (name === 'Base_DataSet' && failure === 'query-failure') throw new Error('space query failed')
      if (name === 'Base_DataModel') await gate
      return execute(config)
    })
    let settled = false
    const pending = loadLowcodeDataSpaceMetadata('SPACE').then(
      dataSet => {settled = true; dataSet.destroy(); return null},
      (error: unknown) => {settled = true; return error})
    try {
      await vi.waitFor(() => expect(started).toEqual(['Base_DataSet', 'Base_DataModel']))
      if (failure === 'stale-scope') mocks.scope.mockReturnValue({token: 'SCOPE-2', headers: {'X-AppId': 'APP-2'}})
      expect(settled).toBe(false)
      expect(destroy).not.toHaveBeenCalled()
    } finally {release(); await pending}
    expect(await pending).toBeInstanceOf(Error)
    expect(destroy).toHaveBeenCalledTimes(1)
    expect(saveRequests()).toEqual([])
  })

  it('keeps the overview after a deferred failure and shares a field retry without loading source relations', async () => {
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    const metadata = new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {})
    const execute = mocks.request.getMockImplementation()!
    let failed = true, calls = 0, release = () => {}
    const gate = new Promise<void>(resolve => {release = resolve})
    mocks.request.mockImplementation(async config => {
      calls++
      if (failed) throw new Error('field source unavailable')
      await gate
      return execute(config)
    })
    try {
      await expect(metadata.load(['Base_DataModel_Field'])).rejects.toThrow('field source unavailable')
      expect(dataSet.destroyed).toBe(false)
      expect(dataSet.getView('Base_DataModel')?.rows).toHaveLength(25)
      failed = false
      const first = metadata.load(['Base_DataModel_Field'])
      const second = metadata.load(['Base_DataModel_Field'])
      await vi.waitFor(() => expect(calls).toBe(2))
      release(); await Promise.all([first, second])
      expect(calls).toBe(2)
      expect(dataSet.getView('Base_DataModel_Field')?.rows).toHaveLength(1)
      expect(dataSet.getView('Base_DataModel_Relation')?.requestState).toBe(RequestState.Idle)
    } finally {release(); dataSet.destroy()}
  })

  it.each(['target', 'dispose'])('rejects a deferred response after %s changes', async change => {
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    const metadata = new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {})
    const fields = dataSet.getView('Base_DataModel_Field')!
    const execute = mocks.request.getMockImplementation()!
    let release = () => {}, started = false
    const gate = new Promise<void>(resolve => {release = resolve})
    mocks.request.mockImplementation(async config => {started = true; await gate; return execute(config)})
    const pending = expect(metadata.load(['Base_DataModel_Field'])).rejects.toThrow()
    try {
      await vi.waitFor(() => expect(started).toBe(true))
      if (change === 'target') fields.queryContext = {dataSpaceId: 'OTHER'}
      else dataSet.destroy()
      release(); await pending
      expect(fields.rows).toEqual([])
      expect(saveRequests()).toEqual([])
    } finally {release(); dataSet.destroy()}
  })

  it('cascades selected model values into scoped field options without narrowing complete metadata', async () => {
    const rows = rowsFor()
    const original = rows.get('Base_DataModel_Field')?.[0]
    if (!original) throw new Error('Missing field fixture')
    const allFields = [original, {...original, rowid: 'FIELD-2', dataModelId: 'MODEL-1', lingma_sys_key: 'key-FIELD-2'},
      {...original, rowid: 'FIELD-3', dataModelId: 'MODEL-1', lingma_sys_key: 'key-FIELD-3'}]
    rows.set('Base_DataModel_Field', allFields)
    installRows(rows)
    const dataSet = await loadCompleteMetadata('SPACE')
    const other = await loadCompleteMetadata('SPACE')
    try {
      const models = dataSet.getView('Base_DataModel', 'modelOptions')
      const fields = dataSet.getView('Base_DataModel_Field', 'modelFieldOptions')
      expect(models).toBeDefined()
      expect(fields).toBeDefined()
      if (!models || !fields) throw new Error('Missing metadata option views')
      expect(models.requestState).toBe(RequestState.Idle)
      expect(fields.requestState).toBe(RequestState.Idle)
      expect(models.autoLoad).toBe(false)
      expect(fields.autoLoad).toBe(false)
      const wholeFields = dataSet.getView('Base_DataModel_Field', 'default')?.rows
      const wholeModels = dataSet.getView('Base_DataModel', 'default')?.rows
      const calls = mocks.request.mock.calls.length
      dataSet.triggerAutoLoad()
      expect(mocks.request.mock.calls.length).toBe(calls)
      models.valueField = 'Name'
      models.selectionDelimiter = '|'
      expect((await models.loadFromServer({allPages: true})).success).toBe(true)
      await vi.waitFor(() => expect(fields.requestState).toBe(RequestState.Loaded))
      expect(models.selectedRows).toEqual([])
      const first = models.rows[0]
      const second = models.rows[1]
      if (!first || !second) throw new Error('Missing model records')
      for (const selection of [[first], [first, second], [second], []]) {
        models.setSelectedRows(selection)
        const ids = selection.map(row => models.getPkKey(row))
        expect(resolveDataViewMember({dataViewKey: 'Base_DataModel@modelOptions' as DataViewKey, dataMember: DataMember.Value}, dataSet)).toEqual(ids)
        expect(models.value).toBe(selection.map(row => row['Name']).join('|'))
        await vi.waitFor(() => {
          expect(fields.requestState).toBe(RequestState.Loaded)
          expect(fields.rows.map(row => row['rowid'])).toEqual(allFields.filter(row => ids.some(id => id === row['dataModelId'])).map(row => row['rowid']))
          if (!ids.length) return
          const last = mocks.request.mock.calls.at(-1)?.[0]
          const entries = record(record(last)['data'])['Table']
          if (!Array.isArray(entries)) throw new Error('Missing child wire request')
          expect(wireConditions(record(entries[0])['Filter'])).toEqual(expect.arrayContaining([
            expect.objectContaining({Field: 'dataSetId', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'SPACE'}}),
            expect.objectContaining({Field: 'dataModelId', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ids}}),
          ]))
        })
        expect(dataSet.getView('Base_DataModel_Field', 'default')?.rows).toBe(wholeFields)
        expect(dataSet.getView('Base_DataModel', 'default')?.rows).toBe(wholeModels)
        expect(other.getView('Base_DataModel_Field', 'modelFieldOptions')?.requestState).toBe(RequestState.Idle)
        const afterQuery = mocks.request.mock.calls.length
        models.setCurrentRowById(models.getPkKey(first)!)
        models.setCurrentRowById(models.getPkKey(second)!)
        await Promise.resolve()
        expect(mocks.request.mock.calls.length).toBe(afterQuery)
      }
    } finally {dataSet.destroy(); other.destroy()}
  })

  it('scopes definition views by dataSpaceId while resource catalogs stay application scoped', () => {
    expect(record(configuration)['scenarioId']).toBe(DATA_SPACE_DESIGN_FORM_KEY)
    for (const [tableName, input] of Object.entries(configTables())) {
      const table = record(input)
      if(tableName==='ProjectToolCatalog'){
        expect(table).toMatchObject({resourceType:'logical-view',resourceId:'project:tool-catalog'})
        expect(table).not.toHaveProperty('modelBinding')
        expect(table['columns']).toMatchObject([{name:'pageId',isPrimaryKey:true},{name:'versions'}])
        for(const view of Object.values(record(table['views']))){expect(record(view)['queryContext']).toBeUndefined();expect(view).not.toHaveProperty('rows')}
        continue
      }
      if (table['resourceType'] === 'file') {
        expect(table).not.toHaveProperty('modelBinding')
        expect(Array.isArray(table['columns'])).toBe(true)
        for (const view of Object.values(record(table['views']))) {
          if (tableName === 'ProjectToolFile') expect(record(view)['queryContext']).toEqual({pageId: '', fileName: 'rule.json', versionId: ''})
          else expect(record(view)['queryContext']).toMatchObject({dataSpaceId: ''})
          expect(view).not.toHaveProperty('rows')
        }
        continue
      }
      const ownerField = tableName === 'Base_DataSet' ? 'rowid' : 'dataSetId'
      if (tableName === 'View_TblList' || tableName === 'View_ViewList') {
        expect(table['columns']).toEqual([{name: 'databaseDisplay', type: 'string', label: '数据库名称 / 稳定 ID', computeExpression: "DbName || dbid || '-'"}])
        expect(formalModel(tableName).fields.map(field => field.name)).not.toContain('databaseDisplay')
      } else if(tableName==='_Base_ParamList')expect(table['columns']).toEqual([{name:'pid',immutable:true},{name:'parname',required:true,trim:'normalize',unique:true}])
      else expect(table).not.toHaveProperty('columns')
      for (const [viewId,view] of Object.entries(record(table['views']))) {
        if(tableName==='Base_DataModel'&&viewId==='logicViewConsumers'){
          expect(record(view)['filterExpression']).toEqual({logic:'and',filters:[{field:'Type',operator:'eq',value:'视图'},{field:'DbId',operator:'eq',value:{Type:'GetInputParam',ParamName:'viewId'}}]})
          expect(record(record(view)['queryConfig'])['allPages']).toBe(true)
          continue
        }
        if (tables.some(name => name === tableName)) {
          const filter = record(record(view)['filterExpression'])
          if (Array.isArray(filter['filters'])) expect(filter['logic']).toBe('and')
          expect(Array.isArray(filter['filters']) ? filter['filters'] : [filter]).toContainEqual({field: ownerField, operator: 'eq',
            value: {Type: 'GetInputParam', ParamName: 'dataSpaceId'}})
        } else {
          if(tableName==='_Base_ParamList'&&viewId==='logicViewParameters')expect(record(view)['filterExpression']).toEqual({field:'pid',operator:'eq',value:{Type:'GetInputParam',ParamName:'viewId'}})
          else if(tableName==='Base_TblField'&&viewId==='logicViewOutputFields')expect(record(view)['filterExpression']).toEqual({field:'tblid',operator:'eq',value:{Type:'GetInputParam',ParamName:'viewId'}})
          else expect(view).not.toHaveProperty('filterExpression')
          expect(record(record(view)['queryConfig'])['fields']).toContain(tableName === '_Base_ParamList' ? 'parid' : 'rowid')
        }
        expect(view).not.toHaveProperty('rows')
      }
    }
  })

  it('binds lazy source views to the same formal runtime and keeps narrow fields on native refresh', async () => {
    const rows = rowsFor()
    rows.set('Base_DataServiceInterface', [{rowid: 'API', Name: 'Search', Desc: 'Find', ProviderID: 'PROVIDER'}])
    installRows(rows)
    const dataSet = await loadCompleteMetadata('SPACE')
    try {
      const catalogs = ['View_TblList', '_Base_DictType', 'Base_DataServiceInterface', 'Base_JsonData', 'Base_DataViewList', 'View_ViewList', 'Base_TblField', '_Base_ParamList']
      for (const name of catalogs) {
        expect(dataSet.getView(name, 'default')?.requestState).toBe(RequestState.Idle)
        expect(dataSet.getView(name, 'sourceDetails')?.queryConfig.allPages).toBe(true)
      }
      expect(mocks.request).toHaveBeenCalledTimes(4)
      const reader = new LowcodeDataSpaceModelSourceReader()
      const result = await reader.query({type: 'interface', keyword: 'Search'}, dataSet)
      expect(result.rows[0]).toMatchObject({id: 'API', name: 'Search', providerId: 'PROVIDER'})
      const view = dataSet.getView('Base_DataServiceInterface', 'sourceCandidates')!
      expect(view.dataTable?.columns.some(column => column.name === 'secret')).toBe(true)
      await view.refresh()
      const request = record(mocks.request.mock.calls.at(-1)?.[0])
      const body = record(request['data'])
      expect(body).toMatchObject({OutputFieldMode: 'REQUEST', PageParam: {index: 1, size: 10}})
      const wire = record((body['Table'] as unknown[])[0])
      expect((wire['Fields'] as unknown[]).map(field => record(field)['Name'])).toEqual(['rowid', 'Name', 'Desc', 'ProviderID'])
      expect(wireConditions(wire['Filter'])).toEqual(expect.arrayContaining([expect.objectContaining({Field: 'Name'})]))
      expect(view.rows[0]?.['rowid']).toBe('API')
    } finally {dataSet.destroy()}
  })

  it('returns a native isolated DataSet with formal columns, scoped wire input and complete pages', async () => {
    const originalConfig = JSON.stringify(configuration)
    const rows = rowsFor()
    const model = rows.get('Base_DataModel')?.[0]
    if (!model) throw new Error('missing model fixture')
    rows.set('Base_DataModel', Array.from({length: 501}, (_, index) => ({...model,
      rowid: `MODEL-${index}`, Name: `Model ${index}`, lingma_sys_key: `key-MODEL-${index}`})))
    installRows(rows)
    const first = await loadCompleteMetadata('SPACE')
    const second = await loadCompleteMetadata('SPACE')
    expect(first).toBeInstanceOf(DataSet)
    expect(second).not.toBe(first)
    expect(first.scenarioId).toBe(DATA_SPACE_DESIGN_FORM_KEY)
    expect(first.dataSetName).toBe('元数据正式空间')
    expect(mocks.readSpaceDefinition).toHaveBeenCalledWith(expect.objectContaining({
      designScenarioId: DATA_SPACE_DESIGN_FORM_KEY, dataSpaceId: DATA_SPACE_DESIGN_FORM_KEY}), undefined)
    for (const tableName of tables) {
      const table = first.getTable(tableName)
      expect(table?.columns.some(column => column.name === 'rowid')).toBe(true)
      expect(first.getView(tableName, 'default')?.queryContext).toMatchObject({dataSpaceId: 'SPACE'})
      expect(first.getView(tableName, 'default')?.rows.length).toBe(tableName === 'Base_DataModel' ? 501 : 1)
    }
    expect(first.getView('Base_DataModel', 'designModels')?.queryContext).toMatchObject({dataSpaceId: 'SPACE'})
    const sent = mocks.request.mock.calls.map(([config]) => {
      const entries = record(record(config)['data'])['Table']
      if (!Array.isArray(entries)) throw new Error('missing wire tables')
      return record(entries[0])
    })
    expect(sent.every(table => table['inputParams'] && JSON.stringify(table['inputParams'])
      === JSON.stringify([{Name: 'dataSpaceId', Value: 'SPACE'}]))).toBe(true)
    for (const table of sent) {
      expect(table['Filter']).toMatchObject({Type: 'cond', Field: table['Name'] === 'Base_DataSet' ? 'rowid' : 'dataSetId',
        ValueFun: {Type: 'GetConstValue', Value: 'SPACE'}})
    }
    expect(sent.filter(table => table['Name'] === 'Base_DataModel').length).toBeGreaterThan(2)
    expect(JSON.stringify(configuration)).toBe(originalConfig)
    first.destroy()
    second.destroy()
  })

  it.each([498, 501])('loads all %i fields in metadata batches while retaining row permissions', async count => {
    const rows = rowsFor()
    const field = rows.get('Base_DataModel_Field')?.[0]
    if (!field) throw new Error('missing field fixture')
    rows.set('Base_DataModel_Field', Array.from({length: count}, (_, index) => ({...field,
      rowid: `FIELD-${index}`, lingma_sys_key: `key-FIELD-${index}`,
      lingma_sys_params: {r: [], e: index === count - 1 ? ['Name'] : [], h: [], m: [], d: false}})))
    installRows(rows)
    const dataSet = await loadCompleteMetadata('SPACE')
    try {
      const view = dataSet.getView('Base_DataModel_Field', 'default')
      if (!view) throw new Error('missing field view')
      expect(view.total).toBe(count)
      expect(view.rows.map(row => row['rowid'])).toEqual(rows.get('Base_DataModel_Field')?.map(row => row['rowid']))
      expect(view.fieldAccess(view.rows[0]!, 'Name').write).toBe('denied')
      expect(view.fieldAccess(view.rows.at(-1)!, 'Name').write).toBe('allowed')
      const requests = mocks.request.mock.calls.map(([config]) => record(record(config)['data']))
        .filter(request => Array.isArray(request['Table']) && record(request['Table'][0])['Name'] === 'Base_DataModel_Field')
      expect(requests.map(request => request['PageParam'])).toEqual(
        count > 500 ? [{index: 1, size: 500}, {index: 2, size: 500}] : [{index: 1, size: 500}])
      expect(view.sortExpression).toEqual([{field: 'rowid', direction: 'asc'}])
      expect(saveRequests()).toEqual([])
    } finally {dataSet.destroy()}
  })

  it.each(['foreign', 'hidden-owner'])('rejects %s field ownership on the second metadata batch', async failure => {
    const rows = rowsFor()
    const field = rows.get('Base_DataModel_Field')?.[0]
    if (!field) throw new Error('missing field fixture')
    const fields: Array<Record<string, unknown>> = Array.from({length: 501}, (_, index) => ({...field, rowid: `FIELD-${index}`}))
    const last = fields.at(-1)
    if (!last) throw new Error('missing final field fixture')
    if (failure === 'foreign') last['dataSetId'] = 'OTHER'
    else last['lingma_sys_params'] = {r: [], e: [], h: ['dataSetId'], m: [], d: false}
    rows.set('Base_DataModel_Field', fields)
    installRows(rows)
    const destroy = vi.spyOn(DataSet.prototype, 'destroy')
    await expect(loadCompleteMetadata('SPACE')).rejects.toThrow('DATA_SPACE_METADATA_SCOPE')
    expect(destroy).toHaveBeenCalled()
    expect(saveRequests()).toEqual([])
  })

  it.each(['missing', 'reordered', 'partial', 'cached-partial'])('checks the complete field directory against its original inputs (%s)', async mode => {
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    try {
      const metadata = new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {})
      const fields = dataSet.getView('Base_DataModel_Field')!
      fields.queryContext = {dataSpaceId:'SPACE', includeHidden:false}
      if (mode === 'cached-partial') await metadata.load(['Base_DataModel_Field'])
      if (mode.endsWith('partial')) vi.spyOn(fields, 'isCompleteResult').mockReturnValue(false)
      const load = fields.loadFromServer.bind(fields)
      const read = vi.spyOn(fields, 'loadFromServer').mockImplementation(async options => {
        const result = await load(options)
        if (mode === 'missing') fields.queryContext = {...fields.queryContext, modelId:undefined}
        if (mode === 'reordered') fields.queryContext = {includeHidden:false, dataSpaceId:'SPACE'}
        return result
      })

      const pending = metadata.load(['Base_DataModel_Field'])
      if (mode === 'reordered') await expect(pending).resolves.toBeUndefined()
      else await expect(pending).rejects.toThrow(/DATA_SPACE_METADATA_/)
      expect(read).toHaveBeenCalledOnce()
      expect(saveRequests()).toEqual([])
    } finally { dataSet.destroy() }
  })

  it('rejects invalid input before I/O and destroys candidates after an out-of-scope row', async () => {
    await expect(loadCompleteMetadata('')).rejects.toThrow()
    await expect(loadCompleteMetadata('../OTHER')).rejects.toThrow()
    expect(mocks.readModelBatch).not.toHaveBeenCalled()
    installRows(rowsFor('OTHER'))
    const destroy = vi.spyOn(DataSet.prototype, 'destroy')
    await expect(loadCompleteMetadata('SPACE')).rejects.toThrow()
    expect(destroy).toHaveBeenCalled()
  })

  it.each(['cached','shared','empty','input','stable','owner','masked'])('requires the original directory results at batch delivery (%s)', async mode => {
    if (mode === 'empty') installRows(rowsFor().set('Base_DataModel_Field', []))
    const dataSet = await loadLowcodeDataSpaceMetadata('SPACE')
    const metadata = new LowcodeDataSpaceMetadata(dataSet, 'SPACE', () => {})
    const fields = dataSet.getView('Base_DataModel_Field')!
    const relations = dataSet.getView('Base_DataModel_Relation')!
    let release = () => {}
    const gate = new Promise<void>(resolve => {release = resolve})
    const load = relations.loadFromServer.bind(relations)
    vi.spyOn(relations, 'loadFromServer').mockImplementationOnce(async options => {
      await gate
      return load(options)
    })
    try {
      if (mode === 'cached') await metadata.load(['Base_DataModel_Field'])
      const read = vi.spyOn(fields, 'loadFromServer')
      const batch = metadata.load(['Base_DataModel_Field','Base_DataModel_Relation'])
      await metadata.load(['Base_DataModel_Field'])
      expect(read).toHaveBeenCalledTimes(mode === 'cached' ? 0 : 1)
      if (mode === 'empty') expect(fields.rows).toHaveLength(0)
      if (mode === 'input') fields.queryContext = {...fields.queryContext, extra:undefined}
      else if (mode === 'owner') fields.rows[0]!['dataSetId']='OTHER'
      else if (mode === 'masked') {
        const access = fields.fieldAccess.bind(fields)
        vi.spyOn(fields, 'fieldAccess').mockImplementation((row, field) => {
          const original = access(row, field)
          return field === 'dataSetId' ? {...original, read: 'masked' as const} : original
        })
      }
      else if (mode !== 'stable') expect((await fields.loadFromServer({allPages:true})).success).toBe(true)
      release()
      if (mode === 'stable') await expect(batch).resolves.toBeUndefined()
      else await expect(batch).rejects.toThrow(/DATA_VIEW_READ_RESULT|DATA_SPACE_METADATA_SCOPE/)
      if (mode === 'masked') vi.mocked(fields.fieldAccess).mockRestore()
      if (mode === 'owner') expect((await fields.loadFromServer({allPages:true})).success).toBe(true)
      await metadata.load(['Base_DataModel_Field','Base_DataModel_Relation'])
      expect(saveRequests()).toEqual([])
    } finally {release(); dataSet.destroy()}
  })
})
