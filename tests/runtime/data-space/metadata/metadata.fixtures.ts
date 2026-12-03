import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {expect} from 'vitest'
import {DATA_SPACE_DESIGN_FORM_KEY} from '@/platform-adapters/api'
import {ProjectWorkspace} from '@spark-appworks/spark-project-model'
import type {RequestConfig} from '@spark-appworks/spark-utils'
import {loadLowcodeDataSpaceMetadata} from '@/platform-adapters/data-space/runtime'
import {LowcodeDataSpaceMetadata} from '@/platform-adapters/data-space/metadata'
import {LowcodeDataSpaceViewDesign, type LowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/view-design/view-design'
import type {Mock} from 'vitest'

/** Hoisted mock state each metadata test file declares for itself; the helpers close over that file's instance. */
export type MetadataMocks = {
  scope: Mock; readSpaceDefinition: Mock; readModelBatch: Mock; readRelations: Mock; request: Mock
  readConfiguration: Mock; gateways: Mock; fileUpload: {uploadWorkingText: Mock}
}

export const tables = ['Base_DataSet', 'Base_DataModel', 'Base_DataModel_Field', 'Base_DataModel_Relation'] as const

export const configuration: unknown = JSON.parse(readFileSync(resolve('config/pages/data-platform/data-space-design/pagedata.json'), 'utf8'))

export function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('expected record')
  return Object.fromEntries(Object.entries(value))
}

export function configTables(): Record<string, unknown> { return record(record(configuration)['tables']) }

export function formalModel(metaName: string) {
  const modelId = record(record(configTables()[metaName])['modelBinding'])['modelId']
  if (typeof modelId !== 'string') throw new Error('missing formal model ID')
  const sourceFields: Record<string, string[]> = {
    Base_Desensitization_Rule: ['rowid', 'name'],
    View_TblList: ['rowid', 'tblname', 'tbldesc', 'dbid', 'DbName'],
    _Base_DictType: ['rowid', 'TypeName', 'functiondesc'],
    Base_DataServiceInterface: ['rowid', 'Name', 'Desc', 'ProviderID', 'secret'],
    Base_JsonData: ['rowid', 'name'], Base_DataViewList: ['rowid', 'name'],
    View_ViewList: ['rowid', 'vewname', 'vewdesc', 'dbid', 'DbName'],
    Base_TblField: ['rowid', 'tblid', 'enname', 'cnname', 'description', 'DataType', 'IsPKey'],
    _Base_ParamList: ['parid', 'pid', 'parname', 'pardesc', 'parzdtype', 'testvalue'],
  }
  const fields = sourceFields[metaName] ?? ['rowid', ...(metaName === 'Base_DataSet' ? ['inputParams'] : ['dataSetId']),
    ...(metaName === 'Base_DataModel' ? ['Name','Type','DbId','MetaName'] : []),
    ...(metaName === 'Base_DataModel_Field' ? ['Name', 'dataModelId', 'type', 'ValueFun'] : [])]
  const primaryKey = metaName === '_Base_ParamList' ? 'parid' : 'rowid'
  return {id: modelId, name: metaName, metaName, sourceName: metaName,
    sourceId: '', sourceType: 'table', primaryKey, businessMain: false, raw: {},
    fields: fields.map((name, order) => ({id: `${metaName}-${name}`, modelId, name,
      canonicalName: name, type: 'string', primaryKey: name === primaryKey, description: '', output: true,
      computed: false, order, orderType: '', raw: {}}))}
}

export function rowsFor(target = 'SPACE') {
  const row = (rowid: string, extra: Record<string, unknown>) => ({rowid, ...extra,
    lingma_sys_key: `key-${rowid}`, lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}})
  return new Map<string, Array<Record<string, unknown>>>([
    ['Base_DataSet', [row(target, {inputParams: '[]'})]],
    ['Base_DataModel', Array.from({length: 25}, (_, index) => row(`MODEL-${index}`, {dataSetId: target, Name: `Model ${index}`}))],
    ['Base_DataModel_Field', [row('FIELD-1', {dataSetId: target, dataModelId: 'MODEL-0', Name: 'name'})]],
    ['Base_DataModel_Relation', [row('REL-1', {dataSetId: target})]],
  ])
}

export function wireConditions(input: unknown): Array<Record<string, unknown>> {
  if (input === undefined) return []
  const filter = record(input)
  return Array.isArray(filter['Filters']) ? filter['Filters'].flatMap(wireConditions) : [filter]
}

export function declarationRows(raw = ' [{ "rowid": "P1", "Name": "customer", "IsBusParam": true, "extra": 7 }] ') {
  const rows = rowsFor()
  const space = rows.get('Base_DataSet')?.[0]
  if (!space) throw new Error('missing space fixture')
  space['inputParams'] = raw
  space['lingma_sys_params'] = {r: [], e: ['inputParams'], h: [], m: [], d: false}
  return {rows, space, raw}
}

/** Builds the helpers that read or drive one test file's hoisted mocks. */
export function createMetadataFixtures(mocks: MetadataMocks) {
  // Existing full-definition cases explicitly open both deferred directories.
  async function loadCompleteMetadata(targetId: string, executors?: Parameters<typeof loadLowcodeDataSpaceMetadata>[1]) {
    const scope = record(mocks.scope())['token']
    const dataSet = await loadLowcodeDataSpaceMetadata(targetId, executors)
    try {
      await new LowcodeDataSpaceMetadata(dataSet, targetId, () => {
        if (record(mocks.scope())['token'] !== scope) throw new Error('STALE_SCOPE')
      }).load(['Base_DataModel_Field', 'Base_DataModel_Relation'])
      return dataSet
    } catch (cause) {dataSet.destroy(); throw cause}
  }

  function installRows(rows: Map<string, Array<Record<string, unknown>>>, options: { loseSaveResponse?: boolean; rejectSave?: boolean } = {}) {
    mocks.request.mockImplementation(async (config: RequestConfig) => {
      if (config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
        const groups = config.data
        if (!Array.isArray(groups) || groups.length !== 1) throw new Error('expected one save group')
        const group = record(groups[0])
        expect(group['TableName']).toBe('Base_DataSet')
        const changed = record(group['CrudModel'])['Changed']
        if (!Array.isArray(changed) || changed.length !== 1) throw new Error('expected one changed row')
        const change = record(changed[0])
        const stored = rows.get('Base_DataSet')?.find(row => row['rowid'] === change['rowid'])
        if (!stored || typeof change['inputParams'] !== 'string') throw new Error('invalid declaration target')
        expect(change).toEqual({rowid: stored['rowid'], inputParams: change['inputParams'],
          ...(stored['lingma_sys_key'] ? {lingma_sys_key: stored['lingma_sys_key']} : {})})
        expect(config.headers?.['x-FormKey']).toBe(DATA_SPACE_DESIGN_FORM_KEY)
        if (options.rejectSave) return {Code: 403, Message: 'fixture server rejected declaration write'}
        stored['inputParams'] = change['inputParams']
        if (options.loseSaveResponse) throw new Error('response lost after database write')
        return {Code: 200, Result: {maplistedit: [{Base_DataSet: [{rowid: stored['rowid'], inputParams: stored['inputParams']}]}]}}
      }
      if (config.url !== '/api/DataOperation/GetData') throw new Error('unexpected endpoint')
      const request = record(config.data)
      const entries = request['Table']
      if (!Array.isArray(entries)) throw new Error('missing formal model')
      const table = record(entries[0])
      const name = table['Name']
      if (typeof name !== 'string') throw new Error('missing formal model name')
      const page = request['PageParam'] === undefined ? {} : record(request['PageParam'])
      const modelFilter = wireConditions(table['Filter']).find(condition => condition['Field'] === 'dataModelId')
      const ids = modelFilter === undefined ? undefined : record(modelFilter['ValueFun'])['Value']
      const all = (rows.get(name) ?? []).filter(row => ids === undefined || (Array.isArray(ids) && ids.includes(row['dataModelId'])))
      const index = typeof page['index'] === 'number' ? page['index'] : 1
      const size = typeof page['size'] === 'number' ? page['size'] : all.length
      return {Code: 200, Result: {primaryKeyField: 'rowid', allowAdd: false,
        data: {Items: all.slice((index - 1) * size, index * size).map(row => ({...row})), Count: all.length}}}
    })
  }

  const metadataSessions: LowcodeDataSpaceDesignSession[] = []

  async function openMetadataSession(targetId = 'SPACE') {
    const scope: unknown = mocks.scope()
    const token = record(scope)['token']
    const workspace = new ProjectWorkspace({projectId: 'APP-1',
      blueprint: {},
      scenarioViews: {readScope: () => String(record(mocks.scope())['token']), readText: async () => null,
        writeText: async () => {throw new Error('declarations must not write pagedata')}},
    })
    const service = new LowcodeDataSpaceViewDesign({workspace, loadMetadata: loadCompleteMetadata,
      readModel: async () => {throw new Error('missing target pagedata must not read target models')},
      assemble: async () => {throw new Error('missing target pagedata must not assemble target')},
      assertScope: () => {if (record(mocks.scope())['token'] !== token) throw new Error('STALE_SCOPE')},
    })
    const session = await service.openDesignSession(targetId)
    metadataSessions.push(session)
    const view = session.metadataDataSet.getView('Base_DataSet', 'default')
    if (!view || view.rows.length !== 1) throw new Error('missing unique space row')
    return {session, view}
  }

  function saveRequests() {
    return mocks.request.mock.calls.map(([config]) => record(config))
      .filter(config => config['url'] === '/api/DataOperation/BatchTableOperateRequestByCRUD')
  }
  return {loadCompleteMetadata, installRows, metadataSessions, openMetadataSession, saveRequests}
}
