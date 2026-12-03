import {afterEach, describe, expect, it} from 'vitest'
import type {DataViewFilterTree} from '../../query/filter/data-view-filter-contract'
import {RequestState} from '../../types'
import type {SortExpression} from '../../types'
import {createQueryFixture, type QueryFixture, type QueryFixtureOptions} from './query-characterization-fixture'

/**
 * Characterization of how persisted and applied view configuration reaches the query owner (page/sort defaults,
 * scope-filter merging, remote view configuration) and what applyViewConfig does to a loaded view. Recorded before
 * the request cluster of DataView moves into a delegate; expectations describe observed behavior only.
 */
const open: QueryFixture[] = []
async function start(options: QueryFixtureOptions = {}): Promise<QueryFixture> {
  const fixture = await createQueryFixture(options)
  open.push(fixture)
  return fixture
}
afterEach(() => {open.splice(0).forEach(fixture => fixture.dataSet.destroy())})

const SCOPE: DataViewFilterTree = {field: 'name', operator: 'ne', value: 'hidden'}
const USER: DataViewFilterTree = {field: 'name', operator: 'eq', value: 'one'}
const EXPLICIT: DataViewFilterTree = {field: 'id', operator: 'eq', value: '2'}
const BY_NAME_DESC: SortExpression = [{field: 'name', direction: 'desc'}]
const and = (...filters: DataViewFilterTree[]): DataViewFilterTree => ({logic: 'and', filters})

describe('persisted view configuration reaching the owner', () => {
  const persisted = {page: 2, pageSize: 7, sortExpression: BY_NAME_DESC, scopeFilter: SCOPE, filterExpression: USER, queryContext: {k: 'v'}}

  it('sends exactly the configured page, size, sort, merged filter, context and remote view configuration', async () => {
    const f = await start({viewConfig: persisted})
    expect(f.view.page).toBe(2)
    expect(f.view.pageSize).toBe(7)
    await f.view.refresh()
    expect(f.queries).toHaveLength(1)
    expect(f.queries[0]).toEqual({
      filter: and(SCOPE, USER), viewId: 'default', page: 2, pageSize: 7, sort: 'name:desc', projection: [], context: {k: 'v'}, treeMode: 'flat',
      viewConfig: {tableName: 'Items', viewId: 'default', page: 2, pageSize: 7, scopeFilter: SCOPE, filterExpression: USER, sortExpression: BY_NAME_DESC, queryContext: {k: 'v'}},
    })
  })

  it('keeps the configuration in the serialized view and holds no remote rows in it', async () => {
    const f = await start({viewConfig: persisted})
    await f.view.refresh()
    expect(f.view.toJson()).toMatchObject({...persisted, rows: []})
  })

  it('lets explicit load parameters win for page, size and sort, replaces the view filter but never the scope filter', async () => {
    const f = await start({viewConfig: persisted})
    await f.view.loadFromServer({page: 5, pageSize: 3, sort: 'id:asc', filter: EXPLICIT})
    expect(f.queries[0]).toMatchObject({page: 5, pageSize: 3, sort: 'id:asc', filter: and(SCOPE, EXPLICIT)})
    expect(f.queries[0]?.viewConfig).toMatchObject({page: 2, pageSize: 7, filterExpression: USER, sortExpression: BY_NAME_DESC})
  })

  it('sends a lone scope filter as is, and the scope survives clearing or changing the view filter', async () => {
    const f = await start({viewConfig: {scopeFilter: SCOPE}})
    await f.view.loadFromServer()
    expect(f.queries[0]?.filter).toEqual(SCOPE)
    await f.view.setFilter(USER)
    expect(f.queries[1]?.filter).toEqual(and(SCOPE, USER))
    await f.view.setFilter(undefined)
    expect(f.queries[2]?.filter).toEqual(SCOPE)
    expect(f.view.scopeFilter).toEqual(SCOPE)
  })

  it('remotes only non-default configuration members, in the view configuration', async () => {
    const f = await start()
    await f.view.loadFromServer()
    expect(f.queries[0]?.viewConfig).toEqual({tableName: 'Items', viewId: 'default', page: 1, pageSize: 20})
    expect(f.queries[0]).not.toHaveProperty('filter')
    expect(f.queries[0]).not.toHaveProperty('sort')

    f.view.applyViewConfig({valueField: 'id', labelField: 'name', selectionDelimiter: ';', queryConfig: {allPages: true}})
    await f.view.loadFromServer()
    expect(f.queries[1]?.viewConfig).toEqual({tableName: 'Items', viewId: 'default', page: 1, pageSize: 20,
      valueField: 'id', labelField: 'name', selectionDelimiter: ';', queryConfig: {allPages: true}})
    expect(f.queries[1]?.allPages).toBe(true)
  })

  it('serializes a multi-field sort and defaults a missing direction to ascending', async () => {
    const f = await start({viewConfig: {sortExpression: [{field: 'name', direction: 'desc'}, {field: 'id'}]}})
    await f.view.loadFromServer()
    expect(f.queries[0]?.sort).toBe('name:desc,id:asc')
  })
})

describe('pagination mode none', () => {
  it('sends no page parameters and rejects an explicit page as a failed load with the conflict error', async () => {
    const f = await start()
    f.view.queryConfig = {pagination: 'none'}
    await f.view.loadFromServer()
    expect(f.queries[0]).not.toHaveProperty('page')
    expect(f.queries[0]).not.toHaveProperty('pageSize')
    expect(f.queries[0]).toMatchObject({pagination: 'none'})

    await expect(f.view.loadFromServer({page: 2})).rejects.toThrow('pagination none 与 page/pageSize 冲突')
    expect(f.queries).toHaveLength(1)
    expect(f.view.requestState).toBe(RequestState.Failed)
    expect(f.view.loadingError).toBeInstanceOf(TypeError)
  })
})

describe('applyViewConfig effects on a view', () => {
  it('leaves unmentioned members alone, resets the page when a filter is applied unless a page is given', async () => {
    const f = await start()
    f.view.page = 3
    f.view.applyViewConfig({pageSize: 5})
    expect([f.view.page, f.view.pageSize]).toEqual([3, 5])
    f.view.applyViewConfig({filterExpression: USER})
    expect(f.view.page).toBe(1)
    f.view.page = 3
    f.view.applyViewConfig({filterExpression: EXPLICIT, page: 4})
    expect([f.view.page, f.view.filterExpression]).toEqual([4, EXPLICIT])
  })

  it('refuses any application, even an empty one, while a draft is pending and changes nothing', async () => {
    const f = await start()
    await f.view.refresh()
    f.view.updateEditingValue('1', 'name', 'draft')
    for (const config of [{page: 4}, {}]) {
      expect(() => f.view.applyViewConfig(config)).toThrow('DATA_VIEW_UNSAVED_CHANGES: Items@default 必须先保存或明确放弃修改')
    }
    expect(f.view.page).toBe(1)
    expect(f.view.getEditingPatch('1')).toEqual({name: 'draft'})
  })

  it('applies members in order, so a rejected scope filter leaves earlier members applied', async () => {
    const f = await start()
    expect(() => f.view.applyViewConfig({queryContext: {a: 1}, page: 9, scopeFilter: {field: 'nope', operator: 'eq', value: 1}}))
      .toThrow('过滤表达式引用了不存在的字段 "nope"')
    expect(f.view.queryContext).toEqual({a: 1})
    expect(f.view.scopeFilter).toBeUndefined()
    expect(f.view.page).toBe(1)
  })

  it('invalidates a loaded result when the query configuration changes, and only a new load restores writing', async () => {
    const f = await start()
    await f.view.refresh()
    expect(f.view.requestState).toBe(RequestState.Loaded)
    f.view.applyViewConfig({queryConfig: {allPages: true}})
    expect(f.view.requestState).toBe(RequestState.Idle)
    expect(f.view.fieldAccess(f.view.rows[0] ?? null, 'name').write).toBe('denied')
    expect(() => f.view.readSnapshot()).toThrow('DATA_VIEW_READ_RESULT')
    expect(f.view.rows.map(row => row['id'])).toEqual(['1', '2'])
    expect(f.queries).toHaveLength(1)

    await f.view.refresh()
    expect(f.queries[1]?.allPages).toBe(true)
    expect(f.view.requestState).toBe(RequestState.Loaded)
    expect(f.view.fieldAccess(f.view.rows[0] ?? null, 'name').write).toBe('allowed')
    expect(f.view.toJson().queryConfig).toEqual({allPages: true})
  })

  it('keeps a loaded result valid when only the autoQuery flag of the query configuration changes', async () => {
    const f = await start()
    await f.view.refresh()
    f.view.applyViewConfig({queryConfig: {autoQuery: false}})
    expect(f.view.queryConfig).toEqual({autoQuery: false})
    expect(f.view.requestState).toBe(RequestState.Loaded)
    expect(f.view.fieldAccess(f.view.rows[0] ?? null, 'name').write).toBe('allowed')
    expect(f.queries).toHaveLength(1)
  })
})
