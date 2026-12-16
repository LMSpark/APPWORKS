import {afterEach, describe, expect, it, vi} from 'vitest'
import {DataSpaceRuntimeApi, RequestState, type DataSet} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {LOWCODE_APPLICATION_CATALOG_FORM_KEY as scenario} from '@/platform-adapters/api'
import {LowcodeDataSpaceAssembler} from '@/platform-adapters/data-space/assembler'
import blueprint from '../../../../config/pages/application/project-blueprint/pagedata.json'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import {buildFormalModels} from '../../page/structured-config/catalog/structured-config-catalog.fixture'

const host = 'Base_Navigation_DataRelation', model = 'Base_DataModel', fields = 'Base_DataModel_Field'
const targets = ['selectTextParam', 'selectValParam', 'selectPid']
const sets: DataSet[] = []
afterEach(() => sets.splice(0).forEach(ds => ds.destroy()))

async function open(ids: string[], missingCount = false) {
  const http = new ApiBackend()
  const source = blueprint.tables
  const tables = {[host]: source[host], [model]: source[model], [fields]: source[fields], Base_DataSet: source.Base_DataSet}
  const bindings = new Map(Object.entries(tables).map(([name, table]) => [name, table.modelBinding.modelId]))
  const models = buildFormalModels({
    [host]: ['rowid', ...source[host].columns.map(column => column.name), 'selectPid', 'dataType'],
    [model]: ['rowid', 'dataSetId', 'Name', 'MetaName', 'Type'],
    [fields]: ['rowid', 'dataModelId', 'dataSetId', 'Name', 'description', 'FieldType', 'AsName', 'type', 'IsOutput', 'IsPKey', 'ValueFun'],
    Base_DataSet: ['rowid', 'Name', 'sysid'],
  }, name => bindings.get(name)!)
  http.records[host] = [{rowid: 'H', prowid: 'N', dataSetId: 'SPACE', dataName: 'orders',
    selectTextParam: 'title', selectValParam: 'id', selectPid: 'parent'}]
  http.records[model] = ids.map(rowid => ({rowid, dataSetId: 'SPACE', MetaName: 'orders', Name: '订单', Type: 'table'}))
  http.records[fields] = ['title', 'id', 'parent'].map(Name => ({rowid: Name, Name, description: Name, dataModelId: 'M', type: 'dataModel'}))
  http.records[model].unshift({rowid: 'FOREIGN', dataSetId: 'OTHER', MetaName: 'orders', Name: '订单', Type: 'table'})
  http.paginatedTables.add(model)
  if (missingCount) http.interceptors.response.use({onResponse(response) {
    if (isRecord(response.data) && isRecord(response.data['Result']) && isRecord(response.data['Result']['data'])) {
      const data = response.data['Result']['data']
      if (Array.isArray(data['Items']) && data['Items'].some((row: unknown) => isRecord(row) && row['rowid'] === 'M')) delete data['Count']
    }
    return response
  }})
  const api = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'scope', headers: {'X-AppId': 'APP'}})})
  const config = new ScenarioViewConfig(scenario, JSON.stringify({scenarioId: scenario, tables, viewCascades: blueprint.viewCascades}))
  const {dataSet, diagnostics} = new LowcodeDataSpaceAssembler(api, http).assemble({
    config, space: {dataSpaceId: scenario, name: 'Catalog'}, models, relations: [],
  })
  sets.push(dataSet)
  expect(diagnostics).toEqual([])
  const relation = dataSet.getView(host, 'byNode')!, resource = dataSet.getView(model, 'navHostResource')!
  relation.queryContext = {nodeId: 'N'}
  await relation.refresh()
  expect(relation.setCurrentRowById('H')).toBe(true)
  await vi.waitFor(() => expect([RequestState.Loaded, RequestState.Failed]).toContain(resource.requestState))
  const load = () => Promise.all(targets.map(field => dataSet.refreshFieldCascade({tableName: host, viewId: 'byNode', field})))
  return {http, resource, relation, load}
}

describe('蓝图导航宿主的模型字段候选', () => {
  it('resolves all three field lists for a single complete model', async () => {
    const f = await open(['M'])
    expect(f.resource.isCompleteResult(1)).toBe(true)
    for (const state of await f.load()) expect(state, JSON.stringify(state)).toMatchObject({status: 'ready', valueStatus: 'valid'})
    expect(f.http.reads.some(read => read.table === fields)).toBe(true)
  })

  it('preserves all mapping drafts on a later ambiguous model refresh and recovers on a unique result', async () => {
    const f = await open(['M'])
    await f.load()
    for (const field of targets) f.relation.updateEditingValue('H', field, 'title')
    const original = f.http.records[model]!
    const before = f.http.reads.filter(read => read.table === fields).length
    const sameSpace = original.find(row => row['rowid'] === 'M')!
    f.http.records[model] = [{...sameSpace, rowid: 'B'}, ...original, {...sameSpace, rowid: 'C'}]
    await f.resource.requestRefresh({defer: false})
    expect(f.resource.requestState).toBe(RequestState.Failed)
    const states = await f.load()
    for (const state of states) expect(state.valueStatus).toBe('unverified')
    expect(f.http.reads.filter(read => read.table === fields)).toHaveLength(before)
    for (const field of targets) expect(f.relation.getEditingRow('H')?.[field]).toBe('title')
    f.http.records[model] = original
    await f.resource.requestRefresh({defer: false})
    for (const state of await f.load()) expect(state.valueStatus).toBe('valid')
    expect(f.http.saves).toEqual([])
  })

  it('never uses a lone row without its reported count', async () => {
    const f = await open(['M'], true)
    for (const state of await f.load()) expect(state.valueStatus).toBe('unverified')
    expect(f.http.reads.filter(read => read.table === fields)).toHaveLength(0)
  })

  it('does not borrow the same model name from another space', async () => {
    const f = await open([])
    expect(f.resource.isCompleteResult(0)).toBe(true)
    for (const state of await f.load()) expect(state.valueStatus).toBe('unverified')
    expect(f.http.reads.filter(read => read.table === fields)).toHaveLength(0)
  })

  it.each([['M', 'B'], ['B', 'M'], ['B', 'M', 'C']])('rejects ambiguous or incomplete models starting with %s', async (...ids) => {
    const f = await open(ids)
    const states = await f.load()
    expect(f.http.reads.filter(read => read.table === fields)).toHaveLength(0)
    expect(f.resource.currentRow).toBeNull()
    for (const state of states) expect(state.valueStatus).toBe('unverified')
    expect(f.relation.hasEditingChanges()).toBe(false)
  })
})
