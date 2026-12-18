import {afterEach, describe, expect, it} from 'vitest'
import {captureDataViewReadbackScope, type DataView} from '../../data-view/data-view'
import {RequestState} from '../../types'
import type {DataViewFilterTree} from '../../query/filter/data-view-filter-contract'
import type {SortExpression} from '../../types'
import {createQueryFixture, flushMicrotasks, type QueryFixture, type QueryFixtureOptions} from './query-characterization-fixture'

/**
 * Characterization of the request/refresh scheduling cluster of DataView, recorded before the cluster is moved
 * into a delegate. Every expectation describes what the code did when this file was written; none is a design statement.
 */
const open: QueryFixture[] = []
async function start(options: QueryFixtureOptions = {}): Promise<QueryFixture> {
  const fixture = await createQueryFixture(options)
  open.push(fixture)
  return fixture
}
afterEach(() => {open.splice(0).forEach(fixture => fixture.dataSet.destroy())})

const ids = (view: DataView): unknown[] => view.rows.map(row => row['id'])
const SUPERSEDED = {success: false, message: 'Request superseded'}
const NAME_IS_TWO: DataViewFilterTree = {field: 'name', operator: 'eq', value: 'two'}
const BY_NAME_DESC: SortExpression = [{field: 'name', direction: 'desc'}]

describe('load request ordering', () => {
  it('rejects a second loadFromServer while one is loading without calling the owner again', async () => {
    const f = await start()
    const release = f.holdNext()
    const first = f.view.loadFromServer()
    expect(f.view.requestState).toBe(RequestState.Loading)
    await expect(f.view.loadFromServer()).resolves.toEqual({success: false, message: 'Already loading'})
    expect(f.queries).toHaveLength(1)
    release()
    await expect(first).resolves.toMatchObject({success: true})
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.requestState).toBe(RequestState.Loaded)
  })

  it('never lets an older response overwrite rows published by a newer refresh', async () => {
    const f = await start()
    const releaseOld = f.holdNext()
    const old = f.view.loadFromServer()
    f.store([{id: '9', name: 'newer'}])
    await f.view.refresh()
    expect(ids(f.view)).toEqual(['9'])
    releaseOld()
    await expect(old).resolves.toEqual(SUPERSEDED)
    expect(ids(f.view)).toEqual(['9'])
    expect(f.view.total).toBe(1)
    expect(f.view.requestState).toBe(RequestState.Loaded)
    expect(f.view.loadingError).toBeNull()
    expect(f.queries).toHaveLength(2)
  })

  it('keeps the view loading, with no rows, when the older response arrives before the newer one', async () => {
    const f = await start()
    const releaseOld = f.holdNext()
    const old = f.view.loadFromServer()
    const releaseNew = f.holdNext()
    f.store([{id: '9', name: 'newer'}])
    const newer = f.view.refresh()
    releaseOld()
    await expect(old).resolves.toEqual(SUPERSEDED)
    expect(f.view.rows).toEqual([])
    expect(f.view.requestState).toBe(RequestState.Loading)
    releaseNew()
    await newer
    expect(ids(f.view)).toEqual(['9'])
    expect(f.view.requestState).toBe(RequestState.Loaded)
  })

  const pagingCases: ReadonlyArray<Readonly<{
    name: string
    act: (view: DataView) => Promise<void>
    expected: Readonly<Record<string, unknown>>
  }>> = [
    {name: 'setPage', act: view => view.setPage(2), expected: {page: 2, pageSize: 20}},
    {name: 'setPageSize resets the page', act: view => view.setPageSize(5), expected: {page: 1, pageSize: 5}},
    {name: 'setSort keeps the page', act: view => view.setSort(BY_NAME_DESC), expected: {page: 3, pageSize: 20, sort: 'name:desc'}},
    {name: 'setFilter resets the page', act: view => view.setFilter(NAME_IS_TWO), expected: {page: 1, filter: NAME_IS_TWO}},
    {name: 'executeFilter with a changed filter', act: view => view.executeFilter(NAME_IS_TWO), expected: {page: 1, filter: NAME_IS_TWO}},
    {name: 'executeFilter with an unchanged filter keeps the page', act: view => view.executeFilter(undefined), expected: {page: 3}},
    {name: 'executeFilter(firstPage) with an unchanged filter', act: view => view.executeFilter(undefined, true), expected: {page: 1}},
  ]
  it.each(pagingCases)('discards the in-flight response when $name is called during the load', async ({act, expected}) => {
    const f = await start()
    f.view.page = 3
    const releaseOld = f.holdNext()
    const old = f.view.loadFromServer()
    f.store([{id: '3', name: 'two'}])
    await act(f.view)
    expect(f.queries).toHaveLength(2)
    expect(f.queries[1]).toMatchObject(expected)
    expect(ids(f.view)).toEqual(['3'])
    releaseOld()
    await expect(old).resolves.toEqual(SUPERSEDED)
    expect(ids(f.view)).toEqual(['3'])
    expect(f.view.requestState).toBe(RequestState.Loaded)
  })

  it('does not send the sort or filter query parameters when the filter is already current and the page is unchanged', async () => {
    const f = await start()
    await f.view.loadFromServer()
    await f.view.executeFilter(undefined)
    expect(f.queries).toHaveLength(2)
    expect(f.queries[1]).not.toHaveProperty('filter')
    expect(f.queries[1]).not.toHaveProperty('sort')
  })

  it.each([
    ['queryConfig', (view: DataView) => {view.queryConfig = {allPages: true}}],
    ['queryContext', (view: DataView) => {view.queryContext = {target: 'other'}}],
  ] as const)('drops the in-flight response and returns to Idle when %s is replaced during the load', async (_name, replace) => {
    const f = await start()
    const release = f.holdNext()
    const loading = f.view.loadFromServer()
    replace(f.view)
    expect(f.view.requestState).toBe(RequestState.Idle)
    release()
    await expect(loading).resolves.toEqual(SUPERSEDED)
    expect(f.view.rows).toEqual([])
    expect(f.view.requestState).toBe(RequestState.Idle)
    expect(f.view.loadingError).toBeNull()
  })

  it('ignores the response and keeps the view empty when the view is destroyed during the load', async () => {
    const f = await start()
    const release = f.holdNext()
    const loading = f.view.loadFromServer()
    f.view.destroy()
    release()
    await expect(loading).resolves.toEqual(SUPERSEDED)
    expect(f.view.isDestroyed()).toBe(true)
    expect(f.view.rows).toEqual([])
    expect(f.view.total).toBe(0)
    expect(f.queries).toHaveLength(1)
  })

  it('rejects every request entry point on a destroyed view with the destroyed-view diagnostic', async () => {
    const f = await start()
    f.view.destroy()
    const destroyed = 'DataView Items:default has been destroyed'
    await expect(f.view.loadFromServer()).rejects.toThrow(destroyed)
    await expect(f.view.refresh()).rejects.toThrow(destroyed)
    await expect(f.view.requestRefresh()).rejects.toThrow(destroyed)
    await expect(f.view.setPage(2)).rejects.toThrow(destroyed)
    expect(() => f.view.discardPendingChanges()).toThrow(destroyed)
    expect(f.queries).toHaveLength(0)
  })
})

describe('requested refresh gating', () => {
  const DEFERRED = {success: true, refreshStatus: 'deferred', message: '刷新已登记，等待当前修改或操作结束'}
  const BLOCKED = {success: false, refreshStatus: 'failed', message: '当前视图尚不能读取'}

  it('answers failed without registering anything when a query is loading and defer is disabled', async () => {
    const f = await start()
    const release = f.holdNext()
    const loading = f.view.loadFromServer()
    await expect(f.view.requestRefresh({defer: false})).resolves.toEqual(BLOCKED)
    expect(f.view.refreshPending).toBe(false)
    expect(f.queries).toHaveLength(1)
    release()
    await loading
    await flushMicrotasks()
    expect(f.queries).toHaveLength(1)
  })

  it('defers behind an unconfirmed save, refuses refresh(), and runs once after the local draft is discarded', async () => {
    const f = await start()
    await f.view.refresh()
    f.view.updateEditingValue('1', 'name', 'draft')
    await expect(f.dataSet.saveChanges()).rejects.toThrow('acknowledgement lost')
    expect(f.view.hasUnconfirmedSave).toBe(true)
    expect(f.saveCalls()).toBe(1)

    await expect(f.view.refresh()).rejects.toThrow('DATA_VIEW_UNCONFIRMED_SAVE')
    await expect(f.view.requestRefresh({defer: false})).resolves.toEqual(BLOCKED)
    expect(f.view.refreshPending).toBe(false)
    await expect(f.view.requestRefresh()).resolves.toEqual(DEFERRED)
    expect(f.view.refreshPending).toBe(true)
    expect(f.queries).toHaveLength(1)

    f.store([{id: '1', name: 'persisted'}, {id: '2', name: 'two'}])
    f.settleUnconfirmed()
    expect(f.view.discardPendingChanges()).toBe(1)
    await flushMicrotasks()
    expect(f.queries).toHaveLength(2)
    expect(f.view.refreshPending).toBe(false)
    expect(f.view.rows[0]?.['name']).toBe('persisted')
  })

  it('keeps a deferred refresh blocked while the owner still reports the save as unconfirmed even after drafts are discarded', async () => {
    const f = await start()
    await f.view.refresh()
    f.view.updateEditingValue('1', 'name', 'draft')
    await expect(f.dataSet.saveChanges()).rejects.toThrow('acknowledgement lost')
    await f.view.requestRefresh()
    expect(f.view.discardPendingChanges()).toBe(1)
    await flushMicrotasks()
    expect(f.view.hasUnconfirmedSave).toBe(true)
    expect(f.view.refreshPending).toBe(true)
    expect(f.queries).toHaveLength(1)
  })

  const identityChanges: ReadonlyArray<readonly [string, ((view: DataView) => void) | undefined]> = [
    ['page', view => {view.page = 2}],
    ['pageSize', view => {view.pageSize = 50}],
    ['sortExpression', view => {view.sortExpression = BY_NAME_DESC}],
    ['nothing (control)', undefined],
  ]
  it.each(identityChanges)('cancels a deferred refresh when the refresh identity changed through %s while it waited', async (_name, change) => {
    const f = await start()
    await f.view.refresh()
    f.view.updateEditingValue('1', 'name', 'draft')
    await expect(f.view.requestRefresh()).resolves.toMatchObject({refreshStatus: 'deferred'})
    change?.(f.view)
    f.view.discardEditingRows()
    await flushMicrotasks()
    expect(f.view.refreshPending).toBe(false)
    expect(f.queries).toHaveLength(change === undefined ? 2 : 1)
  })

  it('reports an invalidated result when the view is destroyed while a refresh is loading', async () => {
    const f = await start()
    await f.view.refresh()
    const release = f.holdNext()
    const refreshing = f.view.requestRefresh({defer: false})
    f.view.destroy()
    release()
    await expect(refreshing).resolves.toEqual({success: false, refreshStatus: 'invalidated', message: '刷新视图已失效'})
    expect(f.view.refreshPending).toBe(false)
  })
})

describe('read-back scope capture', () => {
  it('separates keyed readback from list state without reviving an earlier context', async () => {
    const {view} = await start()
    await view.refresh()
    const source = view.captureIndependentQuerySource()
    const list = view.captureRefreshTarget()
    view.page = 2
    view.pageSize = 30
    view.sortExpression = BY_NAME_DESC
    view.filterExpression = NAME_IS_TWO
    expect(list()).toBe(false)
    expect(source()).toBe(true)
    view.queryContext = {target: 'other'}
    view.queryContext = {}
    expect(source()).toBe(false)
    const next = view.captureIndependentQuerySource()
    expect(next()).toBe(true)
    view.destroy()
    expect(next()).toBe(false)
  })

  it('invalidates on any configuration notification, even when the value is restored, but not on a plain restored field', async () => {
    const f = await start()
    await f.view.refresh()
    const target = f.view.captureRefreshTarget()
    const beforeContext = f.view[captureDataViewReadbackScope]()
    expect(beforeContext()).toBe(true)
    f.view.queryContext = {target: 'a'}
    f.view.queryContext = {}
    expect(beforeContext()).toBe(false)
    expect(target()).toBe(false)
    expect(f.view.captureRefreshTarget()()).toBe(true)

    const beforePage = f.view[captureDataViewReadbackScope]()
    f.view.page = 2
    expect(beforePage()).toBe(false)
    f.view.page = 1
    expect(beforePage()).toBe(true)
    expect(f.view[captureDataViewReadbackScope]()()).toBe(true)
  })

  it('invalidates on a filter change even when the original filter is restored', async () => {
    const f = await start()
    await f.view.refresh()
    const scope = f.view[captureDataViewReadbackScope]()
    f.view.filterExpression = NAME_IS_TWO
    f.view.filterExpression = undefined
    expect(scope()).toBe(false)
  })
})
