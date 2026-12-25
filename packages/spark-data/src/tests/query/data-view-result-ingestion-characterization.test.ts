import {afterEach, describe, expect, it, vi} from 'vitest'
import {DataSet} from '../../dataset/dataset'
import type {DataView} from '../../data-view/data-view'
import {RequestState} from '../../types'
import type {DataColumn, DataRow} from '../../types'
import {createQueryFixture, type QueryFixture} from './query-characterization-fixture'

/**
 * Characterization of result ingestion, tree-mode parameters and single-record retrieval of DataView, recorded
 * before those clusters move into a delegate. Expectations describe observed behavior, not design intent.
 */
const open: QueryFixture[] = []
const datasets: DataSet[] = []
async function start(options: Parameters<typeof createQueryFixture>[0] = {}): Promise<QueryFixture> {
  const fixture = await createQueryFixture(options)
  open.push(fixture)
  return fixture
}
afterEach(() => {
  open.splice(0).forEach(fixture => fixture.dataSet.destroy())
  datasets.splice(0).forEach(dataSet => dataSet.destroy())
})

const ids = (view: DataView): unknown[] => view.rows.map(row => row['id'])
const column = (name: string): DataColumn => ({name, type: 'string'})

describe('query result ingestion', () => {
  it('replaces rows, total and the automatic current/selected row on every load without merging', async () => {
    const f = await start()
    f.configureResult({total: 50})
    await f.view.loadFromServer()
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.total).toBe(50)
    expect(f.view.currentRow?.['id']).toBe('1')
    expect(f.view.selectedRows.map(row => row['id'])).toEqual(['1'])

    f.configureResult({})
    f.store([{id: '7', name: 'seven'}])
    await f.view.loadFromServer()
    expect(ids(f.view)).toEqual(['7'])
    expect(f.view.total).toBe(1)
    expect(f.view.currentRow?.['id']).toBe('7')
    expect(f.view.selectedRows.map(row => row['id'])).toEqual(['7'])
  })

  it('takes the primary key from the owner result in preference to the column declaration and reverts with the next result', async () => {
    const f = await start()
    f.configureResult({resultPrimaryKey: 'name'})
    await f.view.loadFromServer()
    expect(f.view.primaryKey).toBe('name')
    expect(f.view.rows.map(row => f.view.getPkKey(row))).toEqual(['one', 'two'])

    f.configureResult({resultPrimaryKey: ''})
    await f.view.loadFromServer()
    expect(f.view.primaryKey).toBe('')

    f.configureResult({})
    await f.view.loadFromServer()
    expect(f.view.primaryKey).toBe('id')
    expect(f.view.rows.map(row => f.view.getPkKey(row))).toEqual(['1', '2'])
  })

  it('rejects a result whose identity check throws, keeps the previous rows read-only and recovers on the next good result', async () => {
    const f = await start()
    await f.view.loadFromServer()
    const retained = f.view.rows
    expect(f.view.fieldAccess(retained[0] ?? null, 'name').write).toBe('allowed')

    f.store([{id: '9', name: 'foreign'}])
    f.configureResult({assertIdentity: () => {throw new Error('SPARK_IDENTITY_MISMATCH: other scenario')}})
    await expect(f.view.loadFromServer()).rejects.toThrow('SPARK_IDENTITY_MISMATCH')
    expect(f.view.rows).toBe(retained)
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.total).toBe(2)
    expect(f.view.requestState).toBe(RequestState.Failed)
    expect(f.view.loadingError?.message).toBe('SPARK_IDENTITY_MISMATCH: other scenario')
    expect(f.view.fieldAccess(retained[0] ?? null, 'name').write).toBe('denied')

    f.configureResult({})
    await f.view.loadFromServer()
    expect(ids(f.view)).toEqual(['9'])
    expect(f.view.requestState).toBe(RequestState.Loaded)
    expect(f.view.loadingError).toBeNull()
    expect(f.view.fieldAccess(f.view.rows[0] ?? null, 'name').write).toBe('allowed')
  })

  it('rejects a join projection that declares a writable entity key and accepts it keyless', async () => {
    const f = await start()
    await f.view.loadFromServer()
    f.configureResult({resultKind: 'join'})
    await expect(f.view.loadFromServer()).rejects.toThrow('DATA_VIEW_JOIN_IDENTITY: 连接投影不能声明可写实体键')
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.requestState).toBe(RequestState.Failed)

    f.configureResult({resultKind: 'join', resultPrimaryKey: ''})
    await f.view.loadFromServer()
    expect(f.view.resultKind).toBe('join')
    expect(f.view.primaryKey).toBe('')
    expect(ids(f.view)).toEqual(['1', '2'])
  })

  it.each([
    ['duplicate names', [column('a'), column('a')]],
    ['the reserved _pk name', [column('_pk')]],
    ['a blank name', [column('  ')]],
  ])('rejects result columns with %s and keeps the previous rows', async (_label, columns) => {
    const f = await start()
    await f.view.loadFromServer()
    f.configureResult({columns})
    await expect(f.view.loadFromServer()).rejects.toThrow('DATA_VIEW_RESULT_COLUMNS: 结果列名无效或重复')
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.requestState).toBe(RequestState.Failed)
  })

  it('keeps the previous rows and total when the acceptance hook rejects a result', async () => {
    const f = await start()
    await f.view.loadFromServer()
    f.store([{id: '5', name: 'five'}])
    f.view.validateQueryResult = () => {throw new Error('references missing')}
    await expect(f.view.loadFromServer()).rejects.toThrow('references missing')
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.total).toBe(2)
    expect(f.view.requestState).toBe(RequestState.Failed)
  })

  it('rolls rows and total back when building the tree from the new rows throws during ingestion', async () => {
    const f = await start({rows: [{id: '1', name: 'a', parentId: null, rank: 1}, {id: '2', name: 'b', parentId: '1', rank: 2}]})
    f.view.setTreeConfig({idField: 'id', parentIdField: 'parentId', orderField: 'rank'})
    await f.view.loadFromServer()
    const retained = f.view.rows
    expect(ids(f.view)).toEqual(['1', '2'])

    f.store([{id: '5', name: 'bad', parentId: null, rank: 'not-a-number'}, {id: '6', name: 'worse', parentId: null, rank: 2}])
    f.configureResult({total: 40})
    await expect(f.view.loadFromServer()).rejects.toThrow('TREE_ORDER_FIELD')
    expect(f.view.rows).toBe(retained)
    expect(f.view.total).toBe(2)
    expect(f.view.requestState).toBe(RequestState.Failed)
  })

  it('restores explicit selection and value when ingestion rolls rows back', async () => {
    const f = await start({rows: [{id: '1', name: 'a', parentId: null, rank: 1}, {id: '2', name: 'b', parentId: '1', rank: 2}]})
    f.view.setTreeConfig({idField: 'id', parentIdField: 'parentId', orderField: 'rank'})
    await f.view.loadFromServer()
    f.view.setCurrentRowById('2')
    f.view.setSelectedRows([f.view.rows[1]!])
    expect(f.view.value).toBe('2')
    expect(f.view.selectionExplicit).toBe(true)

    f.store([{id: '5', name: 'bad', parentId: null, rank: 'not-a-number'}, {id: '6', name: 'worse', parentId: null, rank: 2}])
    f.configureResult({total: 40})
    await expect(f.view.loadFromServer()).rejects.toThrow('TREE_ORDER_FIELD')
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.currentRow?.['id']).toBe('2')
    expect(f.view.selectedRows.map(row => row['id'])).toEqual(['2'])
    expect(f.view.value).toBe('2')
    expect(f.view.selectionExplicit).toBe(true)
    expect(f.view.currentRowExplicit).toBe(true)
  })

  it('prunes keyless selection references after updateFromServer replaces row objects', async () => {
    const f = await start()
    f.configureResult({resultPrimaryKey: ''})
    await f.view.loadFromServer()
    const selected = f.view.rows[1]!
    f.view.setCurrentRow(selected)
    f.view.setSelectedRows([selected])
    expect(f.view.selectionExplicit).toBe(true)
    f.view.updateFromServer([{id: '9', name: 'nine'}])
    expect(f.view.rows.map(row => row['id'])).toEqual(['9'])
    expect(f.view.selectedRows).toEqual([])
    expect(f.view.currentRow).toBeNull()
    expect(f.view.selectionExplicit).toBe(false)
    expect(f.view.currentRowExplicit).toBe(false)
    expect(f.view._keylessSelectedRows).toEqual([])
    expect(f.view._keylessCurrentRow).toBeNull()
  })

  it('restores keyless explicit selection when ingestion rolls rows back', async () => {
    const f = await start()
    f.configureResult({resultPrimaryKey: ''})
    await f.view.loadFromServer()
    const selected = f.view.rows[1]!
    f.view.setCurrentRow(selected)
    f.view.setSelectedRows([selected])
    expect(f.view.currentRow).toBe(selected)
    expect(f.view.selectionExplicit).toBe(true)

    const replace = f.view.updateFromServer.bind(f.view)
    vi.spyOn(f.view, 'updateFromServer').mockImplementation(data => {
      replace(data)
      throw new Error('INGEST_AFTER_REPLACE')
    })
    f.store([{id: '9', name: 'nine'}])
    await expect(f.view.loadFromServer()).rejects.toThrow('INGEST_AFTER_REPLACE')
    expect(f.view.rows.map(row => row['id'])).toEqual(['1', '2'])
    expect(f.view.currentRow).toBe(selected)
    expect(f.view.selectedRows).toEqual([selected])
    expect(f.view.currentRowExplicit).toBe(true)
    expect(f.view.selectionExplicit).toBe(true)
  })
})

describe('tree-mode query parameters', () => {
  it('sends flat mode by default and the view tree mode otherwise, ignoring an explicit parameter', async () => {
    const f = await start()
    await f.view.loadFromServer()
    expect(f.queries[0]?.treeMode).toBe('flat')

    f.view.treeMode = 'nested'
    await f.view.loadFromServer()
    expect(f.queries[1]?.treeMode).toBe('nested')

    await f.view.loadFromServer({treeMode: 'flat'})
    expect(f.queries[2]?.treeMode).toBe('nested')
  })

  it('remotes only the declared tree fields: root values and order field are stripped from the view configuration', async () => {
    const f = await start({rows: [{id: '1', name: 'a', parentId: 'ROOT', rank: 1}]})
    f.view.setTreeConfig({idField: 'id', parentIdField: 'parentId', orderField: 'rank', rootParentValue: 'ROOT', textField: 'name', treeMode: 'nested'})
    await f.view.loadFromServer()
    expect(f.queries[0]?.viewConfig?.treeConfig).toEqual({idField: 'id', parentIdField: 'parentId', textField: 'name', treeMode: 'nested'})
    expect(f.view.treeConfig).toMatchObject({orderField: 'rank', rootParentValue: 'ROOT'})
  })

  it('sends no tree configuration in the view configuration when none is declared', async () => {
    const f = await start()
    await f.view.loadFromServer()
    expect(f.queries[0]?.viewConfig).not.toHaveProperty('treeConfig')
  })
})

describe('single record retrieval', () => {
  function compositeView() {
    const dataSet = DataSet.fromJson({dataSetName: 'Retrieve', tables: {T: {tableName: 'T',
      columns: [{name: 'a', type: 'string', isPrimaryKey: true}, {name: 'b', type: 'number', isPrimaryKey: true}, {name: 'name', type: 'string'}],
      api: {retrieve: {url: '/t', method: 'GET'}},
      views: {default: {rows: [{a: 'A', b: 1, name: 'old'}]}}}}})
    datasets.push(dataSet)
    const view = dataSet.getView('T')
    if (view === undefined) throw new Error('fixture view missing')
    return {view, retrieve: vi.spyOn(view.crud, 'retrieveRecord')}
  }
  const fresh = (row: DataRow) => async () => ({success: true as const, data: {...row}})

  it('builds the service key from the local row and replaces that row in place when it exists locally', async () => {
    const {view, retrieve} = compositeView()
    retrieve.mockImplementation(fresh({a: 'A', b: 1, name: 'fresh'}))
    const key = view.rows[0] ? view.getPkKey(view.rows[0]) : undefined
    expect(key).toBe('A+1')
    const result = await view.retrieveRecordById('A+1', {setCurrentRow: true})
    expect(result).toMatchObject({success: true, data: {name: 'fresh'}})
    expect(retrieve).toHaveBeenCalledExactlyOnceWith({a: 'A', b: 1})
    expect(view.rows).toHaveLength(1)
    expect(view.rows[0]).toMatchObject({a: 'A', b: 1, name: 'fresh'})
    expect(view.currentRow?.['name']).toBe('fresh')
  })

  it('falls back to a primary-key-field payload and appends the fetched row when the id is not local', async () => {
    const {view, retrieve} = compositeView()
    retrieve.mockImplementation(fresh({a: 'B', b: 2, name: 'remote'}))
    await view.retrieveRecordById('NOT-LOCAL')
    expect(retrieve).toHaveBeenCalledExactlyOnceWith({_pk: 'NOT-LOCAL'})
    expect(view.rows.map(row => row['a'])).toEqual(['A', 'B'])
    expect(view.rows[1]).toMatchObject({a: 'B', b: 2, name: 'remote'})
  })

  it('leaves the rows untouched when syncToRows is false but still selects an existing row on request', async () => {
    const {view, retrieve} = compositeView()
    retrieve.mockImplementation(fresh({a: 'A', b: 1, name: 'fresh'}))
    const result = await view.retrieveRecordById('A+1', {syncToRows: false, setCurrentRow: true})
    expect(result.success).toBe(true)
    expect(view.rows[0]?.['name']).toBe('old')
    expect(view.currentRow?.['name']).toBe('old')
  })

  it('returns a failed service result unchanged without touching the rows', async () => {
    const {view, retrieve} = compositeView()
    retrieve.mockResolvedValue({success: false, message: 'not found'})
    await expect(view.retrieveRecordById('A+1')).resolves.toEqual({success: false, message: 'not found'})
    expect(view.rows).toHaveLength(1)
    expect(view.rows[0]?.['name']).toBe('old')
  })

  it('appends rows retrieved by explicit payload when their key is not present and rejects on a destroyed view', async () => {
    const {view, retrieve} = compositeView()
    retrieve.mockImplementation(fresh({a: 'C', b: 3, name: 'third'}))
    await view.retrieveRecord({a: 'C', b: 3})
    expect(view.rows.map(row => row['a'])).toEqual(['A', 'C'])
    view.destroy()
    await expect(view.retrieveRecord({a: 'C', b: 3})).rejects.toThrow('DataView T:default has been destroyed')
    await expect(view.retrieveRecordById('A+1')).rejects.toThrow('DataView T:default has been destroyed')
    expect(retrieve).toHaveBeenCalledTimes(1)
  })
})
