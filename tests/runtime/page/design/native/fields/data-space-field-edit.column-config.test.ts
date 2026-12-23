import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {FieldText, registerAllRenderers} from '@spark-appworks/spark-component'
import {openLowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/design'
import {installAuthenticatedLowcodeTestSession, installRepositoryScenarioTestFetch, restoreLowcodeTestSession} from '../../../../../support/helpers/authenticated-lowcode-session'
import {fixtures, wrappers, originalFields, fixture, setup, page, select} from './data-space-field-edit.fixtures'

vi.mock('@/platform-adapters/data-space/design', () => ({openLowcodeDataSpaceDesignSession: vi.fn()}))
vi.mock('@/platform-adapters/data-space/runtime', async () => {
  const {DataSet} = await import('@spark-appworks/spark-data')
  return {readLowcodeExecutionProject: () => ({projectId: 'APP', assertCurrent() {}}), loadLowcodeRuntimeScenario: vi.fn(async ({scenarioId}: {scenarioId: string}) => DataSet.fromJson({
    scenarioId, tables: {Base_NavigationInfo: {columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}], views: {default: {}}}},
  }))}
})
vi.mock('@/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview', () => ({
  BlueprintWorkspaceDataView: class {
    view: unknown
    constructor(dataSet: {getView: (table: string, view: string) => unknown}) {this.view = dataSet.getView('Base_NavigationInfo', 'default')}
    async loadProjectTree() {return {nodeId: 'ROOT', parentNodeId: '', projectId: 'APP', kind: 'module', capability: {name: 'App'}, source: {}, children: []}}
    treeProjection() {return {nodeId: 'ROOT', parentNodeId: '', projectId: 'APP', kind: 'module', capability: {name: 'App'}, source: {}, children: []}}
    dispose() {}
  },
  isBlueprintViewAttachedToRuntime: () => true,
}))

beforeAll(() => registerAllRenderers())
beforeEach(() => {installAuthenticatedLowcodeTestSession({applicationId: 'APP'}); installRepositoryScenarioTestFetch(); vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})})
afterEach(() => {wrappers.splice(0).forEach(wrapper => wrapper.unmount()); fixtures.splice(0).forEach(f => f.dispose()); restoreLowcodeTestSession()})

describe('complete model column save validation', () => {
  it.each(['default', 'modelFields'] as const)('rejects non-output alias collisions through %s and allows cancellation', async viewId => {
    const f = fixture({overviewOnly: viewId === 'modelFields', editableFieldProperties: ['AsName'],
      sourceFields: originalFields.map(row => row.rowid === 'PK' ? row : {...row, IsOutput: 0})})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'},
      columns: [{name: 'localTotal', type: 'number', computeExpression: '1'}], views: {default: {}}}}}))
    const session = await f.open('A'), fields = viewId === 'modelFields' ? await session.loadModelFields('M1') : session.metadataDataSet.getView('Base_DataModel_Field')!
    const owner = session.getFieldEdit('AMOUNT', viewId), originalFile = f.stored.get('A')
    for (const [alias, message] of [['parentId', '重复'], ['localTotal', '本地计算'], ['_pk', '保留字段']]) {
      fields.updateEditingValue('AMOUNT', 'AsName', alias)
      await expect(owner.save()).rejects.toThrow(message)
      expect(fields.getEditingPatch('AMOUNT')?.['AsName']).toBe(alias)
      owner.discard()
      expect(fields.hasEditingChanges()).toBe(false)
    }
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toEqual([])
    expect(f.fileWrites).toEqual([]); expect(f.stored.get('A')).toBe(originalFile)
  })

  it.each((['default', 'modelFields'] as const).flatMap(viewId => [false, true].map(clearAlias => ({viewId, clearAlias}))))('protects a non-output native relation column rename through $viewId; clearAlias=$clearAlias', async ({viewId, clearAlias}) => {
    const f = fixture({overviewOnly: viewId === 'modelFields', editableFieldProperties: ['AsName'],
      sourceFields: originalFields.map(row => row.rowid === 'AMOUNT' ? {...row, IsOutput: 0, AsName: clearAlias ? 'amountAlias' : ''} : row)})
    const configuration = {schemaVersion: 2, scenarioId: 'A', tables: {OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}}},
      resourceRelations: [{relationId: 'R', parentTable: 'OrdersAlias', childTable: 'OrdersAlias',
        filterExpression: {field: 'parentId', operator: 'eq', value: {Type: 'GetTableField', Field: clearAlias ? 'amountAlias' : 'amount'}}}]}
    f.stored.set('A', JSON.stringify(configuration))
    const session = await f.open('A'), fields = viewId === 'modelFields' ? await session.loadModelFields('M1') : session.metadataDataSet.getView('Base_DataModel_Field')!
    const owner = session.getFieldEdit('AMOUNT', viewId)
    fields.updateEditingValue('AMOUNT', 'AsName', clearAlias ? '' : 'renamed')
    await expect(owner.save()).rejects.toThrow('resourceRelations[0]')
    owner.discard()
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toEqual([])
    expect(f.stored.get('A')).toBe(JSON.stringify(configuration)); expect(f.fileWrites).toEqual([])
  })

  it('keeps a native model relation when only output is disabled and reopens the full column', async () => {
    const f = fixture({editableFieldProperties: ['IsOutput']})
    const configuration = {schemaVersion: 2, scenarioId: 'A', tables: {OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}}},
      resourceRelations: [{relationId: 'R', parentTable: 'OrdersAlias', childTable: 'OrdersAlias',
        filterExpression: {field: 'parentId', operator: 'eq', value: {Type: 'GetTableField', Field: 'amount'}}}]}
    f.stored.set('A', JSON.stringify(configuration))
    const session = await f.open('A'), fields = session.metadataDataSet.getView('Base_DataModel_Field')!
    fields.updateEditingValue('AMOUNT', 'IsOutput', 0)
    await session.getFieldEdit('AMOUNT').save()
    const reopened = await f.open('A'); await reopened.loadDefinition()
    const table = reopened.definitionDataSet!.getTable('OrdersAlias')!
    expect(table.columns.some(column => column.name === 'amount')).toBe(true)
    expect(table.getOrCreateView('default').fieldProjection.find(column => column.fieldId === 'AMOUNT')?.output).toBe(false)
    expect(reopened.definitionDataSet!.resourceRelations?.[0]?.filterExpression).toEqual(configuration.resourceRelations[0]!.filterExpression)
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
    expect(f.fileWrites).toEqual([]); expect(f.stored.get('A')).toBe(JSON.stringify(configuration))
  })

  it('saves an unused non-output alias and reopens it without widening output', async () => {
    const {f, owner, fields, writes} = await setup({editableFieldProperties: ['AsName'],
      sourceFields: originalFields.map(row => row.rowid === 'AMOUNT' ? {...row, IsOutput: 0} : row)})
    fields.updateEditingValue('AMOUNT', 'AsName', 'renamed')
    await owner.save()
    const reopened = await f.open('A'); await reopened.loadDefinition()
    const table = reopened.definitionDataSet!.getTable('OrdersAlias')!
    expect(table.columns.some(column => column.name === 'renamed')).toBe(true)
    expect(table.columns.some(column => column.name === 'amount')).toBe(false)
    expect(table.getOrCreateView('default').fieldProjection.find(column => column.fieldId === 'AMOUNT')?.output).toBe(false)
    expect(writes()).toHaveLength(1); expect(f.fileWrites).toEqual([])
  })
})

describe('formal field configuration maintenance', () => {
  it.each((['ValueFun', 'OrderType', 'AsName'] as const).flatMap(field => (['default', 'modelFields'] as const).map(viewId => ({field, viewId}))))('confirms a cleared $field returned as null through $viewId and reopens without resubmission', async ({field, viewId}) => {
    const sourceFields: Record<string, unknown>[] = originalFields.map(row => ({...row}))
    if (field === 'OrderType') sourceFields[2]![field] = 'descending'
    if (field === 'AsName') sourceFields[2]![field] = 'previousAlias'
    // Keep the real batch receipt/query chain; the server's stored clear differs from the submitted empty text.
    const f = fixture({sourceFields, overviewOnly: viewId === 'modelFields', editableFieldProperties: [field], omitFieldProperties: [field]})
    const session = await f.open('A')
    const fields = viewId === 'modelFields' ? await session.loadModelFields('M1') : session.metadataDataSet.getView('Base_DataModel_Field', viewId)!
    const owner = session.getFieldEdit('AMOUNT', viewId), initial = fields.rows.find(row => row['rowid'] === 'AMOUNT')?.[field]
    const stage = () => field === 'ValueFun' ? owner.stageValueFunction('') : fields.updateEditingValue('AMOUNT', field, '')
    stage(); owner.discard()
    expect(fields.rows.find(row => row['rowid'] === 'AMOUNT')?.[field]).toBe(initial)
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
    const release = f.holdModelResponse()
    stage()
    const saving = owner.save().catch((cause: unknown) => cause)
    await vi.waitFor(() => expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1))
    sourceFields[2]![field] = null
    release()
    expect(await saving).toBeUndefined()
    expect(owner.getState()).toEqual({status: 'idle', pending: false})
    expect(fields.rows.find(row => row['rowid'] === 'AMOUNT')?.[field]).toBeNull()
    const reopened = await f.open('A')
    const reloaded = viewId === 'modelFields' ? await reopened.loadModelFields('M1') : reopened.metadataDataSet.getView('Base_DataModel_Field', viewId)!
    expect(reloaded.rows.find(row => row['rowid'] === 'AMOUNT')?.[field]).toBeNull()
    expect(reopened.getFieldEdit('AMOUNT', viewId).getState()).toEqual({status: 'idle', pending: false})
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
    expect(f.fileWrites).toEqual([])
    if (viewId === 'modelFields') {
      expect(session.metadataDataSet.getView('Base_DataModel_Field', 'default')?.rows).toEqual([])
      expect(session.metadataDataSet.getView('Base_DataModel_Relation', 'default')?.rows).toEqual([])
    }
  })

  it.each(['ValueFun', 'OrderType', 'AsName'].flatMap(field => ['missing', 'hidden', 'number', 'boolean', 'whitespace', 'nonempty', 'other-field'].map(mismatch => ({field, mismatch}))))('does not accept $mismatch as confirmation of a cleared $field', async ({field, mismatch}) => {
    const sourceFields: Record<string, unknown>[] = originalFields.map(row => ({...row})), hidden: string[] = []
    if (field === 'OrderType') sourceFields[2]![field] = 'descending'
    if (field === 'AsName') sourceFields[2]![field] = 'previousAlias'
    const f = fixture({sourceFields, hiddenFieldProperties: hidden, editableFieldProperties: [field, 'Group'], omitFieldProperties: [field, 'Group']})
    const session = await f.open('A'), owner = session.getFieldEdit('AMOUNT')
    if (field === 'ValueFun') owner.stageValueFunction('')
    else session.metadataDataSet.getView('Base_DataModel_Field')!.updateEditingValue('AMOUNT', field, '')
    if (mismatch === 'other-field') session.metadataDataSet.getView('Base_DataModel_Field')!.updateEditingValue('AMOUNT', 'Group', 1)
    const release = f.holdModelResponse(), saving = owner.save().catch((cause: unknown) => cause)
    await vi.waitFor(() => expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1))
    sourceFields[2]![field] = mismatch === 'number' ? 0 : mismatch === 'boolean' ? false : mismatch === 'whitespace' ? ' ' : mismatch === 'nonempty' ? field === 'ValueFun' ? initialValueFunction : 'descending' : null
    if (mismatch === 'missing') delete sourceFields[2]![field]
    if (mismatch === 'hidden') hidden.push(field)
    release()
    expect(await saving).toBeInstanceOf(Error)
    expect(owner.getState().status).toBe('readback')
    await expect(owner.save()).rejects.toThrow('先核验')
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
  })

  const initialValueFunction = '{"Type":"GetConstValue","Value":0}'

  it.each(['ValueFun', 'OrderType', 'AsName'])('verifies a lost cleared %s receipt without replaying the write', async field => {
    const sourceFields: Record<string, unknown>[] = originalFields.map(row => ({...row}))
    if (field === 'OrderType') sourceFields[2]![field] = 'descending'
    if (field === 'AsName') sourceFields[2]![field] = 'previousAlias'
    const f = fixture({sourceFields, editableFieldProperties: [field], omitFieldProperties: [field]})
    const session = await f.open('A'), owner = session.getFieldEdit('AMOUNT')
    const release = f.holdModelResponse()
    if (field === 'ValueFun') owner.stageValueFunction('')
    else session.metadataDataSet.getView('Base_DataModel_Field')!.updateEditingValue('AMOUNT', field, '')
    f.loseNextResponse()
    const saving = owner.save().catch((cause: unknown) => cause)
    await vi.waitFor(() => expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1))
    sourceFields[2]![field] = null; release()
    expect(await saving).toBeInstanceOf(Error)
    expect(owner.getState().status).toBe('unknown')
    await expect(owner.save()).rejects.toThrow('先核验')
    await expect(owner.reload(true)).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
    expect(owner.getState().status).toBe('unknown')
    const fresh = (await f.open('A')).metadataDataSet.getView('Base_DataModel_Field')!
    expect(fresh.rows.find(row => row['rowid'] === 'AMOUNT')?.[field]).toBeNull()
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
  })

  it.each(['api', 'crudConfig', 'both'])('saves field aliases and output flags with static %s settings, preserving the request configuration', async kind => {
    const api = {list: {url: '/api/DataOperation/GetData', method: 'POST',
      headers: {'X-View-Note': 'amount'}, params: {note: 'amount', nested: {field: 'amount'}}}}
    const crudConfig = {timeout: 12000, retryCount: 0, validateData: true}
    const f = fixture({overviewOnly: true, editableFieldProperties: ['AsName', 'IsOutput'],
      businessRows: {Orders: [{rowid: 'R1', parentId: '', amountOutput: 12}]}})
    const configuration = JSON.stringify({scenarioId: 'A', tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'},
        ...(kind === 'crudConfig' ? {} : {api}), ...(kind === 'api' ? {} : {crudConfig}), views: {default: {}}},
    }})
    f.stored.set('A', configuration)
    const session = await f.open('A'), fields = await session.loadModelFields('M1'), owner = session.getFieldEdit('AMOUNT', 'modelFields')
    fields.updateEditingValue('AMOUNT', 'AsName', 'discardedAlias'); owner.discard()
    expect(fields.getEditingPatch('AMOUNT')).toBeUndefined()
    fields.updateEditingValue('AMOUNT', 'AsName', 'amountOutput')
    await owner.save()
    expect(fields.rows.find(row => row['rowid'] === 'AMOUNT')).toMatchObject({Name: 'amount', AsName: 'amountOutput', IsOutput: 1})
    const reopened = await f.open('A'), reloaded = await reopened.loadModelFields('M1')
    const preview = await reopened.openPreview({modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'default'})
    await preview.refresh()
    expect(preview.view.columns.map(column => column.name)).toContain('amountOutput')
    expect(preview.view.rows).toEqual([expect.objectContaining({rowid: 'R1', amountOutput: 12})])
    preview.dispose()
    reloaded.updateEditingValue('AMOUNT', 'IsOutput', 0)
    await reopened.getFieldEdit('AMOUNT', 'modelFields').save()
    const final = await f.open('A'), finalFields = await final.loadModelFields('M1')
    expect(finalFields.rows.find(row => row['rowid'] === 'AMOUNT')).toMatchObject({Name: 'amount', AsName: 'amountOutput', IsOutput: 0})
    const hidden = await final.openPreview({modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'default'})
    expect(hidden.view.columns.map(column => column.name)).not.toContain('amountOutput')
    hidden.dispose()
    expect(f.stored.get('A')).toBe(configuration); expect(f.fileWrites).toEqual([])
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(2)
  })

  it('keeps actual view field dependencies when static request configuration is present', async () => {
    const f = fixture({overviewOnly: true, editableFieldProperties: ['AsName']})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, api: {list: {url: '/api/DataOperation/GetData'}},
        crudConfig: {timeout: 12000}, views: {default: {labelField: 'amount'}}},
    }}))
    const session = await f.open('A'), fields = await session.loadModelFields('M1')
    fields.updateEditingValue('AMOUNT', 'AsName', 'amountOutput')
    await expect(session.getFieldEdit('AMOUNT', 'modelFields').save()).rejects.toThrow('views.default.labelField')
    expect(fields.getEditingPatch('AMOUNT')?.['AsName']).toBe('amountOutput')
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
    expect(f.fileWrites).toEqual([])
  })

  it('saves an output alias despite unrelated computed columns and preserves the file on reopen', async () => {
    const f = fixture({overviewOnly: true, editableFieldProperties: ['AsName'], sourceFields: [
      ...originalFields,
      {rowid: 'C_PK', dataModelId: 'M2', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
      {rowid: 'C_AMOUNT', dataModelId: 'M2', Name: 'amount', type: 'dataModel', FieldType: 'number', IsPKey: 0, IsOutput: 1},
    ], businessRows: {Orders: [{rowid: 'R1', parentId: '', amountOutput: 12}]}})
    const text = JSON.stringify({scenarioId: 'A', tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}},
      CustomerAlias: {modelBinding: {modelId: 'M2', modelName: 'Customers'},
        columns: [{name: 'display', type: 'string', computeExpression: "amount || '-'"}], views: {default: {}}},
    }})
    f.stored.set('A', text)
    const session = await f.open('A'), fields = await session.loadModelFields('M1')
    fields.updateEditingValue('AMOUNT', 'AsName', 'amountOutput')
    await session.getFieldEdit('AMOUNT', 'modelFields').save()
    expect(fields.rows.find(row => row['rowid'] === 'AMOUNT')?.['AsName']).toBe('amountOutput')
    expect(session.metadataDataSet.getView('Base_DataModel_Field', 'default')?.rows).toEqual([])
    expect(session.metadataDataSet.getView('Base_DataModel_Relation', 'default')?.rows).toEqual([])
    expect(f.stored.get('A')).toBe(text); expect(f.fileWrites).toEqual([])
    const reopened = await f.open('A'), reloadedFields = await reopened.loadModelFields('M1')
    expect(reloadedFields.rows.find(row => row['rowid'] === 'AMOUNT')?.['AsName']).toBe('amountOutput')
    const preview = await reopened.openPreview({modelId: 'M1', modelName: 'Orders', tableName: 'OrdersAlias', viewId: 'default'})
    await preview.refresh()
    expect(preview.view.columns.map(column => column.name)).toContain('amountOutput')
    expect(preview.view.rows).toEqual([expect.objectContaining({rowid: 'R1', amountOutput: 12})])
    preview.dispose()
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
  })

  it.each(['same-model', 'second-binding', 'direct-parent', 'legacy-aggregate'])('keeps %s computed-column dependencies before saving an output alias', async scope => {
    const f = fixture({overviewOnly: true, editableFieldProperties: ['AsName'], sourceFields: [
      ...originalFields,
      {rowid: 'C_PK', dataModelId: 'M2', Name: 'rowid', type: 'dataModel', FieldType: 'string', IsPKey: 1, IsOutput: 1},
    ]})
    const local = [{name: 'display', type: 'number', computeExpression: scope === 'direct-parent' || scope === 'legacy-aggregate'
      ? "$sum('OrdersAlias', ctx.field || 'amount')" : 'amount * 2'}]
    f.stored.set('A', JSON.stringify({scenarioId: 'A', ...(scope === 'legacy-aggregate' ? {} : {schemaVersion: 2}), tables: {
      OrdersAlias: {modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {}}, ...(scope === 'same-model' ? {columns: local} : {})},
      OtherAlias: {modelBinding: scope === 'second-binding' ? {modelId: 'M1', modelName: 'Orders'} : {modelId: 'M2', modelName: 'Customers'},
        views: {default: {}}, ...(scope !== 'same-model' ? {columns: local} : {})},
    }, ...(scope === 'direct-parent' ? {resourceRelations: [{relationId: 'orders', parentTable: 'OtherAlias', childTable: 'OrdersAlias',
      filterExpression: {field: 'parentId', operator: 'eq', value: {Type: 'GetTableField', Field: 'rowid'}}}]} : {})}))
    const session = await f.open('A'), fields = await session.loadModelFields('M1')
    fields.updateEditingValue('AMOUNT', 'AsName', 'amountOutput')
    await expect(session.getFieldEdit('AMOUNT', 'modelFields').save()).rejects.toThrow('computeExpression')
    expect(fields.getEditingPatch('AMOUNT')?.['AsName']).toBe('amountOutput')
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
    expect(f.fileWrites).toEqual([])
  })

  it.each(['ValueFun', 'AsName'])('saves model-scoped %s and reopens without reading all field or relation records', async property => {
    const f = fixture({overviewOnly: true, editableFieldProperties: [property], allowFieldEdit: true})
    const session = await f.open('A'), view = await session.loadModelFields('M1')
    const owner = session.getFieldEdit('AMOUNT', 'modelFields')
    const value = property === 'ValueFun' ? '{"Type":"GetTableField","Field":"parentId"}' : 'amountOutput'
    if (property === 'ValueFun') owner.stageValueFunction(value)
    else view.updateEditingValue('AMOUNT', property, value)
    await owner.save()
    expect(view.rows.find(row => row['rowid'] === 'AMOUNT')?.[property]).toBe(value)
    expect(session.metadataDataSet.getView('Base_DataModel_Field', 'default')?.rows).toEqual([])
    expect(session.metadataDataSet.getView('Base_DataModel_Relation', 'default')?.rows).toEqual([])
    const reopened = await f.open('A'), fields = await reopened.loadModelFields('M1')
    expect(fields.rows.find(row => row['rowid'] === 'AMOUNT')?.[property]).toBe(value)
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
    expect(f.fileWrites).toEqual([])
  })

  const computedFields = (alias = '') => originalFields.map(row => row.rowid === 'AMOUNT'
    ? {...row, FieldType: '计算字段', AsName: alias, Expression: '', ValueFun: '{"Type":"GetConstValue","Value":"amount"}'} : {...row})

  it.each(['hide', 'rename'] as const)('saves %s from an overview workspace without loading default catalogs and reopens the result', async action => {
    const f = fixture({overviewOnly: true, editableFieldProperties: ['Name', 'IsOutput'], sourceFields: computedFields()})
    const session = await f.open('A'), fields = await session.loadModelFields('M1')
    const owner = session.getFieldEdit('AMOUNT', 'modelFields'), property = action === 'hide' ? 'IsOutput' : 'Name'
    const value = action === 'hide' ? 0 : 'subtotal'
    fields.updateEditingValue('AMOUNT', property, value)
    owner.discard()
    expect(fields.getEditingRow('AMOUNT')?.[property]).toBe(action === 'hide' ? 1 : 'amount')
    fields.updateEditingValue('AMOUNT', property, value)
    await owner.save()
    expect(fields.rows.find(row => row['rowid'] === 'AMOUNT')?.[property]).toBe(value)
    expect(session.metadataDataSet.getView('Base_DataModel_Field', 'default')?.rows).toEqual([])
    expect(session.metadataDataSet.getView('Base_DataModel_Relation', 'default')?.rows).toEqual([])
    const reopened = await f.open('A'), reloaded = await reopened.loadModelFields('M1')
    expect(reloaded.rows.find(row => row['rowid'] === 'AMOUNT')?.[property]).toBe(value)
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
    expect(f.fileWrites).toEqual([])
  })

  it('checks a remote relation before hiding output from an overview workspace and preserves the draft', async () => {
    const relationRows: Record<string, unknown>[] = []
    const f = fixture({overviewOnly: true, editableFieldProperties: ['IsOutput'], relationRows})
    const session = await f.open('A'), fields = await session.loadModelFields('M1')
    fields.updateEditingValue('AMOUNT', 'IsOutput', 0)
    relationRows.push({rowid: 'R', dataSetId: 'A', parentModId: 'M1', childModId: 'M2',
      filter: '{"Type":"cond","Field":"parentId","Operator":"equal","ValueFun":{"Type":"GetTableField","Field":"amount"}}'})
    await expect(session.getFieldEdit('AMOUNT', 'modelFields').save()).rejects.toThrow('Base_DataModel_Relation(R).filter')
    expect(fields.getEditingRow('AMOUNT')?.['IsOutput']).toBe(0)
    expect(fields.hasEditingChanges()).toBe(true)
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toEqual([])
    expect(session.metadataDataSet.getView('Base_DataModel_Relation', 'default')?.rows).toEqual([])
  })

  it('renames a computed field through the original bound control and reopens the same field ID', async () => {
    const f = fixture({editableFieldProperties: ['Name'], sourceFields: computedFields().map(row => ({...row, Expression: 'amount'}))}), wrapper = await page()
    await select(wrapper, 'amount')
    const control = wrapper.findAllComponents(FieldText).find(item => item.props('field') === 'Name')
    expect(control).toBeDefined(); expect(control!.props('modelValue')).toBeUndefined()
    const fields = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!
    await control!.get('input').setValue('subtotal'); await flushPromises()
    expect(fields.getEditingRow('AMOUNT')?.['Name']).toBe('subtotal')
    await wrapper.get('[data-action="cancel-field"]').trigger('click'); await flushPromises()
    expect(control!.get('input').element.value).toBe('amount')
    await control!.get('input').setValue('subtotal'); await flushPromises()
    await wrapper.get('[data-action="save-field"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('本次字段配置已保存')
    const reopened = await f.open('A')
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field')?.rows.find(row => row['rowid'] === 'AMOUNT'))
      .toMatchObject({Name: 'subtotal', AsName: '', FieldType: '计算字段', ValueFun: '{"Type":"GetConstValue","Value":"amount"}', Expression: 'amount'})
    expect(reopened.metadataDataSet.getView('Base_DataModel_Field')?.rows.every(row => row['Expression'] === 'amount')).toBe(true)
    expect(reopened.definitionDataSet?.getTable('OrdersAlias')?.columns.map(column => column.name)).toContain('subtotal')
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
  })

  it.each(['stable', ''])('checks computed name changes against the actual output alias %j', async alias => {
    const f = fixture({editableFieldProperties: ['Name'], sourceFields: computedFields(alias)})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {
      modelBinding: {modelId: 'M1', modelName: 'Orders'}, views: {default: {labelField: alias || 'amount'}},
    }}}))
    const session = await f.open('A'), fields = session.metadataDataSet.getView('Base_DataModel_Field')!
    fields.updateEditingValue('AMOUNT', 'Name', 'subtotal')
    if (alias) {
      await session.getFieldEdit('AMOUNT').save()
      expect((await f.open('A')).definitionDataSet?.getTable('OrdersAlias')?.columns.map(column => column.name)).toContain('stable')
    } else {
      await expect(session.getFieldEdit('AMOUNT').save()).rejects.toThrow('labelField')
      expect(f.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(false)
    }
    expect(f.fileWrites).toHaveLength(0)
  })

  it.each(['', '_pk', ' new ', 'parentId'])('rejects an invalid or duplicate computed field name: %j', async name => {
    const {owner, fields, writes} = await setup({editableFieldProperties: ['Name'], sourceFields: computedFields('stable')})
    fields.updateEditingValue('AMOUNT', 'Name', name)
    await expect(owner.save()).rejects.toThrow('名称')
    expect(writes()).toHaveLength(0)
  })

  it.each(['self', 'other', 'relation'])('diagnoses the %s reference before renaming a computed field', async usage => {
    const sourceFields = computedFields('stable')
    if (usage === 'self') sourceFields[2]!.ValueFun = '{"Type":"GetTableField","Field":"amount"}'
    if (usage === 'other') sourceFields[1]!.ValueFun = '{"Type":"GetTableField","Field":"amount"}'
    if (usage === 'relation') sourceFields.push({...originalFields[1]!, rowid: 'CHILD_PARENT', dataModelId: 'M2'})
    const relationRows = usage === 'relation' ? [{rowid: 'R', dataSetId: 'A', parentModId: 'M1', childModId: 'M2',
      filter: '{"Type":"cond","Field":"parentId","Operator":"equal","ValueFun":{"Type":"GetTableField","Field":"amount"}}'}] : []
    const {owner, fields, writes} = await setup({editableFieldProperties: ['Name'], sourceFields, relationRows})
    fields.updateEditingValue('AMOUNT', 'Name', 'subtotal')
    await expect(owner.save()).rejects.toThrow(usage === 'relation' ? 'Base_DataModel_Relation(R).filter.ValueFun' : 'ValueFun')
    expect(fields.hasEditingChanges('AMOUNT')).toBe(true); expect(writes()).toHaveLength(0)
  })

  it('keeps a lost rename unresolved while a fresh session can edit the persisted name', async () => {
    const {f, owner, fields, writes} = await setup({editableFieldProperties: ['Name'], sourceFields: computedFields('stable')})
    fields.updateEditingValue('AMOUNT', 'Name', 'subtotal'); f.loseNextResponse()
    await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    await expect(owner.reload(true)).resolves.toBeUndefined()
    expect(writes()).toHaveLength(1)
    const reopened = await f.open('A'), fresh = reopened.metadataDataSet.getView('Base_DataModel_Field')!
    expect(fresh.rows.find(row => row['rowid'] === 'AMOUNT')?.['Name']).toBe('subtotal')
    fresh.updateEditingValue('AMOUNT', 'Name', 'total'); await reopened.getFieldEdit('AMOUNT').save()
    expect(owner.getState().status).toBe('idle')
    expect(writes()).toHaveLength(2)
  })

  it('keeps parameter names separate from formal field references while changing a computed name and alias', async () => {
    const sourceFields = computedFields('stable')
    sourceFields[2]!.ValueFun = '{"Type":"GetTableField","Field":"parentId"}'
    sourceFields.push({...originalFields[1]!, rowid: 'INPUT_PARENT', type: 'inputParams'})
    const {f, owner, fields, writes} = await setup({editableFieldProperties: ['Name', 'AsName'], sourceFields})
    fields.updateEditingValue('AMOUNT', 'Name', 'subtotal'); fields.updateEditingValue('AMOUNT', 'AsName', '')
    await owner.save()
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.getTable('OrdersAlias')?.columns.map(column => column.name)).toContain('subtotal')
    expect(fields.rows.find(row => row['rowid'] === 'INPUT_PARENT')?.['Name']).toBe('parentId')
    expect(writes()).toHaveLength(1)
  })

  it.each(['draft', 'permission', 'formal', 'file'])('rejects %s changes before dispatching a computed rename', async change => {
    const sourceFields = computedFields('stable')
    const {f, owner, fields, writes} = await setup({editableFieldProperties: ['Name'], sourceFields})
    const release = f.holdDefinitionRead()
    fields.updateEditingValue('AMOUNT', 'Name', 'subtotal')
    const pending = owner.save().catch((cause: unknown) => cause)
    try {
      if (change === 'draft') fields.updateEditingValue('AMOUNT', 'Name', 'newer')
      if (change === 'permission') {
        f.denyFieldProperty('Name'); fields.discardEditingRows(['AMOUNT']); await fields.loadFromServer({allPages: true})
        fields.updateEditingValue('AMOUNT', 'Name', 'subtotal')
      }
      if (change === 'formal') sourceFields[2]!.Name = 'otherName'
      if (change === 'file') f.stored.set('A', `${f.stored.get('A')!} `)
    } finally {release()}
    expect(await pending).toBeInstanceOf(Error); expect(writes()).toHaveLength(0)
  })

  it.each(['self', 'other', 'new'])('refuses a computed rename after a new %s source reference appeared remotely', async kind => {
    const sourceFields = computedFields('stable')
    const {owner, fields, writes} = await setup({editableFieldProperties: ['Name'], sourceFields})
    if (kind === 'self') sourceFields[2]!.ValueFun = '{"Type":"GetTableField","Field":"amount"}'
    if (kind === 'other') sourceFields[1]!.ValueFun = '{"Type":"GetTableField","Field":"amount"}'
    if (kind === 'new') sourceFields.push({...sourceFields[2]!, rowid: 'NEW_CALC', Name: 'newCalculation', AsName: 'newOutput',
      ValueFun: '{"Type":"GetTableField","Field":"amount"}'})
    fields.updateEditingValue('AMOUNT', 'Name', 'subtotal')
    await expect(owner.save()).rejects.toThrow('正式字段定义已变化')
    expect(writes()).toHaveLength(0)
  })

  it('edits the formal type through a standard bound field, cancels, saves and rebuilds native columns', async () => {
    const f = fixture({editableFieldProperties: ['FieldType']}), wrapper = await page()
    await select(wrapper, 'amount')
    const fields = f.sessions[0]!.metadataDataSet.getView('Base_DataModel_Field', 'default')!
    const control = wrapper.findAllComponents(FieldText).find(item => item.props('field') === 'FieldType')
    expect(control).toBeDefined()
    expect(control!.props('modelValue')).toBeUndefined()
    await control!.get('input').setValue('decimal'); await flushPromises()
    expect(fields.getEditingRow('AMOUNT')?.['FieldType']).toBe('decimal')
    await wrapper.get('[data-action="cancel-field"]').trigger('click'); await flushPromises()
    expect(control!.get('input').element.value).toBe('number')
    await control!.get('input').setValue('decimal'); await flushPromises()
    await wrapper.get('[data-action="save-field"]').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('本次字段配置已保存')
    expect(fields.rows.find(row => row['rowid'] === 'AMOUNT')).toMatchObject({Name: 'amount', FieldType: 'decimal', IsPKey: 0})
    const reopened = await f.open('A')
    expect(reopened.definitionDataSet?.getTable('OrdersAlias')?.columns.find(column => column.name === 'amount')?.type).toBe('decimal')
    expect(f.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(1)
    expect(f.fileWrites).toHaveLength(0)
  })

  it.each(['', ' number ', 'number\n', '计算字段', '引用'])('rejects an invalid type or a derived-kind conversion: %j', async value => {
    const {owner, fields, writes} = await setup({editableFieldProperties: ['FieldType']})
    fields.updateEditingValue('AMOUNT', 'FieldType', value)
    await expect(owner.save()).rejects.toThrow('字段类型')
    expect(fields.hasEditingChanges('AMOUNT')).toBe(true); expect(writes()).toHaveLength(0)
  })

  it.each(['计算字段', '引用'])('keeps %s classification read-only even with metadata write permission', async type => {
    const {owner, fields, writes} = await setup({editableFieldProperties: ['FieldType'],
      sourceFields: originalFields.map(row => row.rowid === 'AMOUNT' ? {...row, FieldType: type} : row)})
    expect(owner.read().fields.find(field => field.name === 'FieldType')?.writable).toBe(false)
    fields.updateEditingValue('AMOUNT', 'FieldType', 'string')
    await expect(owner.save()).rejects.toThrow('字段类型')
    expect(writes()).toHaveLength(0)
  })

  it('keeps the actual source primary key type stable despite an editable IsPKey flag', async () => {
    const {owner, fields, writes} = await setup({editableFieldProperties: ['FieldType'], fixturePrimaryKey: 'amount'})
    fields.updateEditingValue('AMOUNT', 'FieldType', 'string')
    await expect(owner.save()).rejects.toThrow('主键')
    expect(writes()).toHaveLength(0)
  })

  it.each(['AMOUNT','VIEW-AMOUNT'])('rejects a type change conflicting with projection %s', async fieldId => {
    const f = fixture({editableFieldProperties: ['FieldType']})
    f.stored.set('A', JSON.stringify({scenarioId: 'A', tables: {OrdersAlias: {
      modelBinding: {modelId: 'M1', modelName: 'Orders'},
      views: {default: {fieldProjection: [{fieldId, resourceField: 'amount', viewField: 'amount',
        source: 'resource', resourceFieldId: 'AMOUNT', type: 'number', primaryKey: false,
        label: '金额', output: true, sortOrder: 0, sortDirection: null,
        expression: '', valueFunction: '', value: '', group: 0, distinct: false}]}},
    }}}))
    const session = await f.open('A'), fields = session.metadataDataSet.getView('Base_DataModel_Field', 'default')!
    fields.updateEditingValue('AMOUNT', 'FieldType', 'decimal')
    await expect(session.getFieldEdit('AMOUNT').save()).rejects.toThrow('fieldProjection')
    expect(f.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(false)
    expect(f.fileWrites).toHaveLength(0)
  })

  it('preserves a lost type-save reply while a fresh session submits a subsequent edit', async () => {
    const {f, owner, fields, writes} = await setup({editableFieldProperties: ['FieldType']})
    fields.updateEditingValue('AMOUNT', 'FieldType', 'decimal'); f.loseNextResponse()
    await expect(owner.save()).rejects.toThrow()
    expect(owner.getState().status).toBe('unknown')
    await expect(owner.reload(true)).resolves.toBeUndefined()
    expect(writes()).toHaveLength(1)
    const reopened = await f.open('A'), fresh = reopened.metadataDataSet.getView('Base_DataModel_Field')!
    expect(fresh.rows.find(row => row['rowid'] === 'AMOUNT')?.['FieldType']).toBe('decimal')
    fresh.updateEditingValue('AMOUNT', 'FieldType', 'number'); await reopened.getFieldEdit('AMOUNT').save()
    expect(owner.getState().status).toBe('idle')
    expect(writes()).toHaveLength(2)
  })

  it.each(['draft', 'permission', 'formal', 'file'])('rejects a concurrent %s change before dispatching the field type', async change => {
    const sourceFields = originalFields.map(row => ({...row}))
    const {f, fields, owner, writes} = await setup({sourceFields, editableFieldProperties: ['FieldType']})
    const release = f.holdDefinitionRead()
    fields.updateEditingValue('AMOUNT', 'FieldType', 'decimal')
    const pending = owner.save().catch((cause: unknown) => cause)
    try {
      await expect(owner.save()).rejects.toThrow('先核验')
      if (change === 'draft') fields.updateEditingValue('AMOUNT', 'FieldType', 'text')
      if (change === 'permission') {
        f.denyFieldProperty('FieldType'); fields.discardEditingRows(['AMOUNT'])
        await fields.loadFromServer({allPages: true}); fields.updateEditingValue('AMOUNT', 'FieldType', 'decimal')
      }
      if (change === 'formal') sourceFields[2]!.FieldType = 'int'
      if (change === 'file') f.stored.set('A', `${f.stored.get('A')!} `)
    } finally {release()}
    expect(await pending).toBeInstanceOf(Error); expect(writes()).toHaveLength(0)
    expect(owner.getState().status).toBe('idle')
  })

  it('retains an unconfirmed type readback and explicitly reloads without replay', async () => {
    const {owner, fields, writes} = await setup({editableFieldProperties: ['FieldType'], omitFieldProperties: ['FieldType']})
    fields.updateEditingValue('AMOUNT', 'FieldType', 'decimal')
    await expect(owner.save()).rejects.toThrow('回读与提交值不一致')
    expect(owner.getState().status).toBe('readback')
    await owner.reload(owner.getState().pending)
    expect(fields.rows.find(row => row['rowid'] === 'AMOUNT')?.['FieldType']).toBe('number')
    expect(writes()).toHaveLength(1)
  })
})
