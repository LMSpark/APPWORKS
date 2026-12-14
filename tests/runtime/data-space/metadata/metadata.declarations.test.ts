import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'
import {registerAllRenderers} from '@spark-appworks/spark-component'
import {DATA_SPACE_DESIGN_FORM_KEY} from '@/platform-adapters/api'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import type {RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceInputParameterReferences} from '@/platform-adapters/data-space/input-parameters/input-parameter-references'
import {configuration, formalModel, rowsFor, declarationRows, createMetadataFixtures} from './metadata.fixtures'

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

const {installRows, metadataSessions, openMetadataSession, saveRequests} = createMetadataFixtures(mocks)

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

  it('persists declarations through the native metadata session and reopens without target pagedata', async () => {
    const {rows, space, raw} = declarationRows()
    const sourceReference = JSON.stringify({Type: 'GetInputParam', ParamName: 'customer'})
    const field = rows.get('Base_DataModel_Field')?.[0]
    if (!field) throw new Error('missing source input fixture')
    field['type'] = 'inputParams'
    field['ValueFun'] = sourceReference
    installRows(rows)
    const {session, view} = await openMetadataSession()
    const independent = await openMetadataSession()
    expect(session.viewState).toBeNull()
    expect(session.definitionDataSet).toBeNull()
    expect(session.metadataDataSet.scenarioId).toBe(DATA_SPACE_DESIGN_FORM_KEY)
    expect(view.queryContext).toEqual({dataSpaceId: 'SPACE'})
    expect(view.rows[0]?.['inputParams']).toBe(raw)
    expect(view.rows[0]).not.toHaveProperty('lingma_sys_key')
    expect(view.fieldAccess(view.rows[0]!, 'inputParams').write).toBe('allowed')
    view.updateEditingValue('SPACE', 'inputParams', '[]')
    expect(view.rows[0]?.['inputParams']).toBe(raw)
    view.discardPendingChanges(['SPACE'])
    expect(view.getEditingPatch('SPACE')).toBeUndefined()
    expect(saveRequests()).toEqual([])

    const next = JSON.stringify([{rowid: 'P1', Name: 'client', Description: '客户', IsBusParam: true, extra: 7},
      {rowid: 'P2', Name: 'enabled', Description: '', IsBusParam: false}])
    session.stageInputParameters({expectedValue: raw, value: next})
    await expect(session.metadataDataSet.saveChanges({views: [{tableName: 'Base_DataSet', viewId: 'default', ids: ['SPACE']}]}))
      .resolves.toMatchObject({success: true, data: {savedCount: 1, failedCount: 0, failedEditingRows: 0}})
    expect(space['inputParams']).toBe(next)
    expect(saveRequests()).toHaveLength(1)
    expect(view.getEditingPatch('SPACE')).toBeUndefined()
    expect((await view.loadFromServer({allPages: true})).success).toBe(true)
    expect(view.rows).toEqual([{rowid: 'SPACE', _pk: 'SPACE', inputParams: next}])
    expect(independent.view.rows[0]?.['inputParams']).toBe(raw)
    expect(independent.view.queryContext).toEqual({dataSpaceId: 'SPACE'})
    session.dispose()
    const fresh = await openMetadataSession()
    expect(fresh.view).not.toBe(view)
    expect(fresh.view.rows).toEqual([{rowid: 'SPACE', _pk: 'SPACE', inputParams: next}])
    expect(fresh.session.metadataDataSet.scenarioId).toBe(DATA_SPACE_DESIGN_FORM_KEY)
    expect(fresh.view.queryContext).toEqual({dataSpaceId: 'SPACE'})
    expect(field['ValueFun']).toBe(sourceReference)
    expect(fresh.session.metadataDataSet.getView('Base_DataModel_Field', 'default')?.rows[0]?.['ValueFun']).toBe(sourceReference)
    expect(saveRequests()).toHaveLength(1)
  })

  it('inspects edited declaration references using formal model IDs and independent named-view contexts without writing', async () => {
    const {rows, raw} = declarationRows()
    const field = rows.get('Base_DataModel_Field')?.[0]
    if (!field) throw new Error('missing source field')
    field['type'] = 'inputParams'
    field['ValueFun'] = JSON.stringify({Type: 'GetInputParam', ParamName: 'customer'})
    rows.set('Base_DataModel_Relation', [])
    installRows(rows)
    const {session} = await openMetadataSession()
    const views = session.metadataDataSet.getView('DataViewDefinition', 'default')
    if (!views) throw new Error('missing view definitions')
    views.replaceRows([
      {dataSetId: 'SPACE', dataModelId: 'MODEL-0', tableName: 'alias', viewId: 'first', queryContext: {customer: 0}},
      {dataSetId: 'SPACE', dataModelId: 'MODEL-0', tableName: 'alias', viewId: 'second', queryContext: {},
        filterExpression: {logic: 'and', filters: [
          {field: 'id', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'external'}},
          {field: 'id', operator: 'eq', value: {Type: 'GetConstValue', Value: {Type: 'GetInputParam', ParamName: 'literal'}}},
        ]}},
    ])
    session.stageInputParameters({expectedValue: raw, value: [{rowid: 'P1', Name: 'client'}]})
    const count = mocks.request.mock.calls.length
    const inspected = session.inspectInputParameters()
    expect(inspected.issues).toEqual([])
    expect(inspected.complete).toBe(true)
    expect(inspected.references).toHaveLength(2)
    expect(inspected.references).toEqual(expect.arrayContaining([
      expect.objectContaining({kind: 'source-input', recordId: 'FIELD-1', modelId: 'MODEL-0', parameterName: 'customer',
        declared: false, removedByEdit: true, contexts: [
          {tableName: 'alias', viewId: 'first', configured: true}, {tableName: 'alias', viewId: 'second', configured: false},
        ]}),
      expect.objectContaining({kind: 'view-filter', parameterName: 'external', declared: false, removedByEdit: false,
        contexts: [{tableName: 'alias', viewId: 'second', configured: false}]}),
    ]))
    expect(JSON.stringify(inspected)).not.toContain('literal')
    expect(mocks.request.mock.calls).toHaveLength(count)
    expect(field['ValueFun']).toBe(JSON.stringify({Type: 'GetInputParam', ParamName: 'customer'}))
    expect(saveRequests()).toEqual([])
    await session.saveInputParameters({expectedValue: raw})
    const fresh = await openMetadataSession()
    expect(fresh.session.inspectInputParameters().references).toEqual([
      expect.objectContaining({kind: 'source-input', parameterName: 'customer', declared: false, removedByEdit: false}),
    ])
    expect(field['ValueFun']).toBe(JSON.stringify({Type: 'GetInputParam', ParamName: 'customer'}))
    expect(saveRequests()).toHaveLength(1)
  })

  it('checks native parameter references independently of retained legacy records', async () => {
    const {rows} = declarationRows()
    rows.set('Base_DataModel_Field', [])
    installRows(rows)
    const {session} = await openMetadataSession()
    const inspector = new LowcodeDataSpaceInputParameterReferences(session.metadataDataSet, 'SPACE')
    expect(inspector.inspect(null).complete).toBe(false)
    const config = new ScenarioViewConfig('SPACE', JSON.stringify({scenarioId: 'SPACE', schemaVersion: 2,
      tables: {}, resourceRelations: []}))
    expect(inspector.inspect(config)).toEqual({complete: true, references: [], issues: []})
    expect(session.metadataDataSet.getView('Base_DataModel_Relation')?.rows).toHaveLength(1)
    expect(saveRequests()).toEqual([])
  })

  it('inspects projected relation expressions and current view drafts while distinguishing unresolved database relations', async () => {
    const {rows} = declarationRows()
    rows.set('Base_DataModel_Field', [])
    installRows(rows)
    const {session} = await openMetadataSession()
    expect(session.inspectInputParameters()).toMatchObject({complete: false,
      issues: [expect.stringContaining('REL-1')]})
    const views = session.metadataDataSet.getView('DataViewDefinition', 'default')
    const relations = session.metadataDataSet.getView('DataResourceRelationDefinition', 'default')
    if (!views || !relations) throw new Error('missing definition views')
    await views.addRow({dataSetId: 'SPACE', dataModelId: 'MODEL-0', tableName: 'alias', viewId: 'detail', queryContext: {customer: null}})
    await views.addRow({dataSetId: 'SPACE', dataModelId: 'MODEL-1', tableName: 'other', viewId: 'detail', queryContext: {customer: true}})
    await relations.addRow({definitionKey: 'relation', dataSetId: 'SPACE', sourceRelationId: 'REL-1',
      parentTable: 'other', childTable: 'alias', filterExpression: {logic: 'or', filters: [
        {field: 'name', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'customer'}},
        {field: 'name', operator: 'eq', value: {Type: 'GetConstValue', Value: 'unchanged'}},
      ]}})
    expect(session.inspectInputParameters()).toMatchObject({complete: true, issues: [], references: [
      {kind: 'model-relation', modelId: 'MODEL-0', recordId: 'relation', path: 'filterExpression.filters[0].value',
        parameterName: 'customer', declared: true, removedByEdit: false,
        contexts: [{tableName: 'alias', viewId: 'detail', configured: true}]},
    ]})
    const key = views.getPkKey(views.rows[0]!)
    if (key === undefined) throw new Error('missing local definition key')
    views.updateEditingValue(key, 'queryContext', {})
    expect(session.inspectInputParameters().references[0]?.contexts).toEqual([
      {tableName: 'alias', viewId: 'detail', configured: false},
    ])
    expect(views.rows[0]?.['queryContext']).toEqual({customer: null})
    expect(views.getEditingPatch(key)).toEqual({queryContext: {}})
    expect(saveRequests()).toEqual([])
  })

  it('does not interpret SystemData or constant payloads as parameter references and preserves exact parameter spelling', async () => {
    const {rows} = declarationRows()
    const field = rows.get('Base_DataModel_Field')?.[0]
    if (!field) throw new Error('missing source field')
    field['type'] = 'inputParams'
    field['ValueFun'] = JSON.stringify({Type: 'SystemData', Name: 'customer'})
    rows.set('Base_DataModel_Relation', [])
    installRows(rows)
    const {session} = await openMetadataSession()
    const view = session.metadataDataSet.getView('Base_DataModel_Field', 'default')
    if (!view) throw new Error('missing source view')
    expect(session.inspectInputParameters().references).toEqual([])
    view.updateEditingValue('FIELD-1', 'ValueFun', JSON.stringify({Type: 'GetConstValue',
      Value: {Type: 'GetInputParam', ParamName: 'customer'}}))
    expect(session.inspectInputParameters()).toMatchObject({complete: true, references: []})
    view.updateEditingValue('FIELD-1', 'ValueFun', JSON.stringify({Type: 'GetInputParam', ParamName: ' customer '}))
    expect(session.inspectInputParameters().references).toEqual([
      expect.objectContaining({parameterName: ' customer ', declared: false, removedByEdit: false}),
    ])
    expect(JSON.parse(String(field['ValueFun']))).toEqual({Type: 'SystemData', Name: 'customer'})
    expect(saveRequests()).toEqual([])
  })

  it('does not inspect a stale target query or a disposed session as current', async () => {
    const {rows} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    view.queryContext = {dataSpaceId: 'OTHER'}
    expect(session.inspectInputParameters()).toMatchObject({complete: false, references: []})
    session.dispose()
    expect(() => session.inspectInputParameters()).toThrow('DISPOSED')
    expect(saveRequests()).toEqual([])
  })

  it.each(['hidden', 'broken', 'foreign-model'])('reports incomplete %s source inspection without leaking or rewriting the source', async failure => {
    const {rows} = declarationRows()
    const field = rows.get('Base_DataModel_Field')?.[0]
    if (!field) throw new Error('missing source field')
    field['type'] = 'inputParams'
    field['ValueFun'] = failure === 'broken' ? '{broken SECRET' : JSON.stringify({Type: 'GetInputParam', ParamName: 'SECRET'})
    if (failure === 'hidden') field['lingma_sys_params'] = {r: [], e: [], h: ['ValueFun']}
    if (failure === 'foreign-model') field['dataModelId'] = 'MODEL-OUTSIDE'
    rows.set('Base_DataModel_Relation', [])
    const before = JSON.stringify(field)
    installRows(rows)
    const {session} = await openMetadataSession()
    const result = session.inspectInputParameters()
    expect(result.complete).toBe(false)
    expect(result.issues.length).toBeGreaterThan(0)
    expect(result.references).toEqual([])
    expect(JSON.stringify(result)).not.toContain('SECRET')
    expect(JSON.stringify(field)).toBe(before)
    expect(saveRequests()).toEqual([])
  })

  it('keeps declaration draft and database refresh separate from the file session refresh', async () => {
    const {rows, raw, space} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    view.updateEditingValue('SPACE', 'inputParams', '[]')
    const requestCount = mocks.request.mock.calls.length
    space['inputParams'] = '[{"rowid":"REMOTE","Name":"remote"}]'
    await session.refresh()
    expect(mocks.request.mock.calls).toHaveLength(requestCount)
    expect(view.rows[0]?.['inputParams']).toBe(raw)
    expect(view.getEditingPatch('SPACE')).toEqual({inputParams: '[]'})
    view.discardPendingChanges(['SPACE'])
    await view.loadFromServer({allPages: true})
    expect(view.rows[0]?.['inputParams']).toBe(space['inputParams'])
    expect(saveRequests()).toEqual([])
  })

  it.each([undefined, null, '', false, 0])('distinguishes explicit baseline %j from an omitted input parameter baseline', async expectedValue => {
    const {rows, raw, space} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    session.stageInputParameters({expectedValue: raw, value: []})
    await expect(session.saveInputParameters({expectedValue})).rejects.toThrow('DATA_SPACE_INPUT_PARAMETERS_STALE')
    expect(saveRequests()).toHaveLength(0)
    expect(space['inputParams']).toBe(raw)
    expect(view.getEditingPatch('SPACE')).toEqual({inputParams: '[]'})
    await expect(session.saveInputParameters({})).resolves.toEqual([])
    expect(saveRequests()).toHaveLength(1)
    expect(space['inputParams']).toBe('[]')
  })

  it('submits staged declarations with the shared edit owner, verifies the target and preserves a fresh-session result', async () => {
    const {rows, raw, space} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    session.stageInputParameters({expectedValue: raw, value: []})
    await expect(session.saveInputParameters({expectedValue: raw})).resolves.toEqual([])
    expect(session.getInputParameterState()).toMatchObject({status: 'idle', pending: false})
    expect(view.rows[0]?.['inputParams']).toBe('[]')
    expect(space['inputParams']).toBe('[]')
    expect(saveRequests()).toHaveLength(1)
    const fresh = await openMetadataSession()
    expect(fresh.view.rows[0]?.['inputParams']).toBe('[]')
  })

  it.each(['during-write', 'after-receipt'])('verifies a declaration save without replacing later edits created %s', async timing => {
    const {rows, raw, space} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    const table = view.dataTable!
    const initialViews = [...table.viewList]
    const later = '[{"Name":"later","Description":"keep this draft"}]'
    const editLater = () => view.updateEditingValue('SPACE', 'inputParams', later)
    const execute = mocks.request.getMockImplementation()!
    mocks.request.mockImplementation(async (config: RequestConfig) => {
      const result = await execute(config)
      if (timing === 'during-write' && config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') editLater()
      return result
    })
    session.stageInputParameters({expectedValue: raw, value: []})
    const readsBefore = mocks.request.mock.calls.filter(([request]) => request.url === '/api/DataOperation/GetData').length
    await expect(session.saveInputParameters({expectedValue: raw, ...(timing === 'after-receipt' ? {onReceipt: editLater} : {})})).resolves.toEqual([])
    expect(session.getInputParameterState()).toEqual({status: 'idle', pending: true})
    expect(view.rows[0]?.['inputParams']).toBe('[]')
    expect(view.getEditingPatch('SPACE')).toEqual({inputParams: later})
    expect(space['inputParams']).toBe('[]')
    expect(saveRequests()).toHaveLength(1)
    expect(mocks.request.mock.calls.filter(([request]) => request.url === '/api/DataOperation/GetData')).toHaveLength(readsBefore + 1)
    expect(table.viewList).toEqual(initialViews)
    view.discardPendingChanges(['SPACE'])
    expect(view.getEditingRow('SPACE')?.['inputParams']).toBe('[]')
    expect(session.getInputParameterState()).toEqual({status: 'idle', pending: false})
    expect((await openMetadataSession()).view.rows[0]?.['inputParams']).toBe('[]')
  })

  it.each(['lost-response', 'server-rejection'])('holds a %s result for native verification before any replay', async failure => {
    const {rows, raw, space} = declarationRows()
    installRows(rows, {loseSaveResponse: failure === 'lost-response', rejectSave: failure === 'server-rejection'})
    const {session, view} = await openMetadataSession()
    session.stageInputParameters({expectedValue: raw, value: []})
    await expect(session.saveInputParameters({expectedValue: raw})).rejects.toThrow(/response lost|server rejected/)
    expect(session.getInputParameterState()).toMatchObject({status: failure === 'lost-response' ? 'unknown' : 'unsubmitted', pending: true})
    await expect(session.saveInputParameters({expectedValue: raw})).rejects.toThrow(/核验|PENDING/)
    if (failure === 'lost-response') {
      const later = '[{"Name":"later"}]'
      view.updateEditingValue('SPACE', 'inputParams', later)
      await expect(session.reloadInputParameters({discardPending: false})).rejects.toThrow('DATA_SPACE_INPUT_PARAMETERS_PENDING')
      expect(view.hasUnconfirmedSaveFor(['SPACE'])).toBe(false)
      expect(view.getEditingPatch('SPACE')).toEqual({inputParams: later})
      await session.reloadInputParameters({discardPending: true})
      expect(view.hasUnconfirmedSaveFor(['SPACE'])).toBe(false)
      expect(view.getEditingPatch('SPACE')).toBeUndefined()
      expect(session.getInputParameterState()).toMatchObject({status: 'idle', pending: false})
      const fresh = await openMetadataSession()
      expect(fresh.view.rows[0]).toMatchObject({rowid: 'SPACE', inputParams: '[]'})
      expect(space['inputParams']).toBe('[]')
      expect(saveRequests()).toHaveLength(1)
      return
    }
    await expect(session.reloadInputParameters({discardPending: false})).rejects.toThrow('DATA_SPACE_INPUT_PARAMETERS_PENDING')
    expect(saveRequests()).toHaveLength(1)
    expect(view.getEditingRow('SPACE')?.['inputParams']).toBe('[]')
    await session.reloadInputParameters({discardPending: true})
    expect(session.getInputParameterState()).toMatchObject({status: 'idle', pending: false})
    expect(view.rows[0]?.['inputParams']).toBe(raw)
    expect(space['inputParams']).toBe(view.rows[0]?.['inputParams'])
    expect(saveRequests()).toHaveLength(1)
  })

  it.each(['wrong-input', 'stale-original', 'other-field'])('refuses %s at submit time and retains the edit without issuing a save', async failure => {
    const {rows, raw} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    session.stageInputParameters({expectedValue: raw, value: []})
    if (failure === 'wrong-input') view.queryContext = {dataSpaceId: 'OTHER'}
    if (failure === 'other-field') view.updateEditingValue('SPACE', 'description', 'other edit')
    const patch = view.getEditingPatch('SPACE')
    await expect(session.saveInputParameters({expectedValue: failure === 'stale-original' ? '[]' : raw}))
      .rejects.toThrow(/DATA_SPACE_INPUT_PARAMETERS/)
    expect(view.getEditingPatch('SPACE')).toEqual(patch)
    expect(saveRequests()).toEqual([])
  })

  it('rechecks the scope after applying editing rows and before sending a write', async () => {
    const {rows, raw} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    session.stageInputParameters({expectedValue: raw, value: []})
    const apply = view.applyEditingRows.bind(view)
    vi.spyOn(view, 'applyEditingRows').mockImplementation(async ids => {
      const result = await apply(ids)
      mocks.scope.mockReturnValue({token: 'CHANGED', headers: {'X-AppId': 'APP-2'}})
      return result
    })
    await expect(session.saveInputParameters({expectedValue: raw})).rejects.toThrow(/STALE_SCOPE/)
    expect(session.getInputParameterState().status).toBe('unsubmitted')
    expect(saveRequests()).toEqual([])
  })

  it('reloads the original declaration view directly through SPARK data', async () => {
    const {rows} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    const before = mocks.request.mock.calls.length
    await session.reloadInputParameters({discardPending: false})
    expect(mocks.request.mock.calls).toHaveLength(before + 1)
    expect(session.getInputParameterState().status).toBe('idle')
    expect(view.rows).toHaveLength(1)
    expect(saveRequests()).toEqual([])
  })

  it.each(['read-only', 'hidden'])('checks %s permissions at submit time even if another caller wrote the edit overlay', async failure => {
    const {rows, space, raw} = declarationRows()
    space['lingma_sys_params'] = failure === 'read-only' ? {r: [], e: [], h: []} : {r: [], e: ['inputParams'], h: ['inputParams']}
    installRows(rows)
    const {session, view} = await openMetadataSession()
    view.updateEditingValue('SPACE', 'inputParams', '[]')
    await expect(session.saveInputParameters({expectedValue: raw})).rejects.toThrow(/读写权限/)
    expect(view.getEditingPatch('SPACE')).toEqual({inputParams: '[]'})
    expect(session.getInputParameterState().status).toBe('idle')
    expect(saveRequests()).toEqual([])
  })

  it.each(['failed-read', 'mismatched-value', 'unreadable-value'])('retains confirmed-write recovery for %s without replaying', async failure => {
    const {rows, raw, space} = declarationRows()
    installRows(rows)
    const execute = mocks.request.getMockImplementation()
    if (!execute) throw new Error('missing transport fixture')
    let failNextRead = false
    mocks.request.mockImplementation(async (config: RequestConfig) => {
      if (failNextRead && config.url === '/api/DataOperation/GetData') {
        failNextRead = false
        throw new Error('readback unavailable')
      }
      const result = await execute(config)
      if (config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
        failNextRead = failure === 'failed-read'
        if (failure === 'mismatched-value') space['inputParams'] = raw
        if (failure === 'unreadable-value') space['lingma_sys_params'] = {r: [], e: [], h: ['inputParams']}
      }
      return result
    })
    const {session, view} = await openMetadataSession()
    session.stageInputParameters({expectedValue: raw, value: []})
    const initialViews = [...view.dataTable!.viewList]
    await expect(session.saveInputParameters({expectedValue: raw})).rejects.toThrow(/readback unavailable|回读值|读写权限/)
    expect(view.dataTable!.viewList).toEqual(initialViews)
    expect(session.getInputParameterState()).toMatchObject({status: 'readback', pending: false})
    await expect(session.saveInputParameters({expectedValue: raw})).rejects.toThrow(/核验/)
    space['lingma_sys_params'] = {r: [], e: [], h: []}
    await session.reloadInputParameters({discardPending: false})
    expect(view.rows[0]?.['inputParams']).toBe(failure === 'mismatched-value' ? raw : '[]')
    expect(session.getInputParameterState()).toMatchObject({status: 'idle', pending: false})
    expect(saveRequests()).toHaveLength(1)
  })

  it('rejects a scope change during declaration verification and releases the temporary query without replacing later edits', async () => {
    const {rows, raw} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    const initialViews = [...view.dataTable!.viewList]
    const execute = mocks.request.getMockImplementation()!
    let verifying = false
    mocks.request.mockImplementation(async (config: RequestConfig) => {
      const result = await execute(config)
      if (verifying && config.url === '/api/DataOperation/GetData') view.queryContext = {dataSpaceId: 'OTHER'}
      return result
    })
    session.stageInputParameters({expectedValue: raw, value: []})
    await expect(session.saveInputParameters({expectedValue: raw, onReceipt: () => {
      view.updateEditingValue('SPACE', 'inputParams', '[{"Name":"later"}]'); verifying = true
    }})).rejects.toThrow(/CONTEXT/)
    expect(session.getInputParameterState()).toEqual({status: 'readback', pending: true})
    expect(view.getEditingPatch('SPACE')).toEqual({inputParams: '[{"Name":"later"}]'})
    expect(view.dataTable!.viewList).toEqual(initialViews)
    expect(saveRequests()).toHaveLength(1)
  })

  it('locks one declaration submission while allowing an independent session to retain its own values', async () => {
    const {rows, raw} = declarationRows()
    installRows(rows)
    const {session} = await openMetadataSession()
    const other = await openMetadataSession()
    const execute = mocks.request.getMockImplementation()
    if (!execute) throw new Error('missing transport fixture')
    let release = () => {}
    const gate = new Promise<void>(resolve => {release = resolve})
    mocks.request.mockImplementation(async (config: RequestConfig) => {
      if (config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') await gate
      return execute(config)
    })
    session.stageInputParameters({expectedValue: raw, value: []})
    const save = session.saveInputParameters({expectedValue: raw})
    await vi.waitFor(() => expect(saveRequests()).toHaveLength(1))
    expect(session.getInputParameterState().status).toBe('pending')
    await expect(session.saveInputParameters({expectedValue: raw})).rejects.toThrow(/核验/)
    await expect(session.reloadInputParameters({discardPending: true})).rejects.toThrow(/进行/)
    expect(() => session.stageInputParameters({expectedValue: raw, value: []})).toThrow(/核验/)
    expect(other.view.rows[0]?.['inputParams']).toBe(raw)
    release()
    await save
    expect(saveRequests()).toHaveLength(1)
  })

  it('stages normalized declarations through the shared contract and preserves the draft on invalid input', async () => {
    const {rows, raw} = declarationRows()
    installRows(rows)
    const {session, view} = await openMetadataSession()
    session.stageInputParameters({expectedValue: raw, value: [{rowid: 'P1', Name: ' client ', IsBusParam: true, extra: 7}]})
    const expected = JSON.stringify([{rowid: 'P1', Name: 'client', IsBusParam: true, extra: 7, Description: ''}])
    expect(view.getEditingPatch('SPACE')).toEqual({inputParams: expected})
    expect(view.rows[0]?.['inputParams']).toBe(raw)
    expect(() => session.stageInputParameters({expectedValue: raw,
      value: [{rowid: 'P1', Name: 'same'}, {rowid: 'P2', Name: ' same '}]})).toThrow(/名称重复/)
    expect(view.getEditingPatch('SPACE')).toEqual({inputParams: expected})
    expect(() => session.stageInputParameters({expectedValue: '[]', value: []})).toThrow(/原文|变化/)
    session.stageInputParameters({expectedValue: raw, value: raw})
    expect(view.getEditingPatch('SPACE')).toBeUndefined()
    expect(saveRequests()).toEqual([])
  })

  it.each(['read-only', 'hidden', 'wrong-input', 'pending-save', 'stale-scope'])(
    'rejects declaration staging before any edit or request for %s', async failure => {
      const {rows, space, raw} = declarationRows()
      if (failure === 'read-only') space['lingma_sys_params'] = {e: [], r: []}
      if (failure === 'hidden') space['lingma_sys_params'] = {e: ['inputParams'], h: ['inputParams'], r: []}
      installRows(rows)
      const {session, view} = await openMetadataSession()
      if (failure === 'wrong-input') view.queryContext = {dataSpaceId: 'OTHER'}
      if (failure === 'pending-save') {view.updateEditingValue('SPACE', 'inputParams', '[]'); await view.applyEditingRows(['SPACE'])}
      const pending = view.getEditingPatch('SPACE')
      const count = mocks.request.mock.calls.length
      if (failure === 'stale-scope') mocks.scope.mockReturnValue({token: 'CHANGED', headers: {'X-AppId': 'APP-2'}})
      expect(() => session.stageInputParameters({expectedValue: raw, value: [{rowid: 'P2', Name: 'new'}]}))
        .toThrow(failure === 'stale-scope' ? /STALE_SCOPE/ : /DATA_SPACE_INPUT_PARAMETERS/)
      expect(mocks.request.mock.calls).toHaveLength(count)
      expect(space['inputParams']).toBe(raw)
      if (failure !== 'stale-scope') expect(view.getEditingPatch('SPACE')).toEqual(pending)
    })

  it.each(['read-only', 'missing-signature', 'stale-scope'])(
    'retains declaration changes after %s rejection and distinguishes server from scope rejection', async failure => {
      const {rows, space, raw} = declarationRows()
      if (failure === 'read-only') space['lingma_sys_params'] = {r: [], e: [], h: [], m: [], d: false}
      if (failure === 'missing-signature') delete space['lingma_sys_key']
      installRows(rows, {rejectSave: failure !== 'stale-scope'})
      const {session, view} = await openMetadataSession()
      expect(view.fieldAccess(view.rows[0]!, 'inputParams').write).toBe(failure === 'read-only' ? 'denied' : 'allowed')
      view.updateEditingValue('SPACE', 'inputParams', '[]')
      if (failure === 'stale-scope') mocks.scope.mockReturnValue({token: 'SCOPE-2', headers: {'X-AppId': 'APP-2'}})
      await expect(session.metadataDataSet.saveChanges({views: [{tableName: 'Base_DataSet', viewId: 'default', ids: ['SPACE']}]}))
        .rejects.toThrow(failure === 'stale-scope' ? /SPARK_/ : failure === 'read-only'
          ? /DATA_VIEW_SAVE_FIELD_DENIED/ : /fixture server rejected/)
      expect(saveRequests()).toHaveLength(failure === 'missing-signature' ? 1 : 0)
      expect(space['inputParams']).toBe(raw)
      expect(view.getEditingRow('SPACE')?.['inputParams']).toBe('[]')
      expect(view.dirtyTracking.hasPendingChanges() || view.hasEditingChanges()).toBe(true)
    })

  it('keeps unreadable declarations separate from field write permission', async () => {
    const {rows, space} = declarationRows()
    space['lingma_sys_params'] = {r: [], e: ['inputParams'], h: ['inputParams'], m: [], d: false}
    installRows(rows)
    const {view} = await openMetadataSession()
    expect(view.fieldAccess(view.rows[0]!, 'inputParams')).toMatchObject({read: 'invisible', write: 'allowed'})
    expect(saveRequests()).toEqual([])
  })

  it('confirms the original declaration capture when exact readback proves the submitted value', async () => {
    const {rows, space} = declarationRows()
    installRows(rows, {loseSaveResponse: true})
    const {session, view} = await openMetadataSession()
    view.updateEditingValue('SPACE', 'inputParams', '[]')
    await expect(session.metadataDataSet.saveChanges({views: [{tableName: 'Base_DataSet', viewId: 'default', ids: ['SPACE']}]}))
      .rejects.toThrow('response lost after database write')
    expect(space['inputParams']).toBe('[]')
    expect(saveRequests()).toHaveLength(1)
    expect(view.getEditingRow('SPACE')?.['inputParams']).toBe('[]')
    expect(view.dirtyTracking.hasPendingChanges() || view.hasEditingChanges()).toBe(true)
    expect(view.hasUnconfirmedSave).toBe(true)
    const requests = mocks.request.mock.calls.length
    await expect(session.metadataDataSet.resolveUnconfirmedSaves()).resolves.toMatchObject({
      state: 'confirmed', views: [{tableName: 'Base_DataSet', viewId: 'default', state: 'confirmed'}],
    })
    expect(mocks.request.mock.calls.length).toBeGreaterThan(requests)
    const fresh = await openMetadataSession()
    expect(fresh.view.rows).toEqual([{rowid: 'SPACE', _pk: 'SPACE', inputParams: '[]'}])
    expect(view.hasUnconfirmedSaveFor(['SPACE'])).toBe(false)
    expect(view.dirtyTracking.hasPendingChanges('SPACE') || view.hasEditingChanges('SPACE')).toBe(false)
    expect(saveRequests()).toHaveLength(1)
  })

  it('preserves damaged declaration text for repair instead of interpreting it as empty input', async () => {
    const {rows, raw} = declarationRows('[broken legacy declaration')
    installRows(rows)
    const {session, view} = await openMetadataSession()
    expect(view.rows[0]?.['inputParams']).toBe(raw)
    expect(session.viewState).toBeNull()
    expect(saveRequests()).toEqual([])
  })
})
