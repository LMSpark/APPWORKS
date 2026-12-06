import {afterEach, describe, expect, it, vi} from 'vitest'
import type {DataView} from '../../data-view/data-view'
import type {DataViewFilterTree} from '../../query/filter/data-view-filter-contract'
import {RequestState} from '../../types'
import {buildResult, createQueryFixture, type FixtureExecutorExtras, type QueryFixture, type QueryFixtureOptions} from './query-characterization-fixture'

/**
 * Characterization of saved-row permission recovery and incremental row appending of DataView, recorded before
 * those clusters move into a delegate. Expectations describe observed behavior (guards, error codes, what a
 * recovery keeps or replaces), not design intent.
 */
const open: QueryFixture[] = []
async function start(options: QueryFixtureOptions = {}, pending: readonly unknown[] | undefined = undefined): Promise<QueryFixture> {
  const fixture = await createQueryFixture(options)
  open.push(fixture)
  if (pending !== undefined) fixture.configureResult({pendingSavedRowIds: pending})
  await fixture.view.refresh()
  return fixture
}
afterEach(() => {open.splice(0).forEach(fixture => fixture.dataSet.destroy())})

const ids = (view: DataView): unknown[] => view.rows.map(row => row['id'])
const ROWS_WITH_NEW = [{id: '1', name: 'one', parentId: 'P0'}, {id: 'N', name: 'created', parentId: 'P0'}]
const FORMAL_ROWS = [{id: '1', name: 'server-changed', parentId: 'PX'}, {id: 'N', name: 'formal', parentId: 'P1'}]
const SELECTOR: DataViewFilterTree = {field: 'id', operator: 'in', value: ['2', '3']}
/** Owner merge that keeps the base rows first and appends only rows whose key is not yet present. */
const ownerAppend: FixtureExecutorExtras = {
  appendQueryResult: (base, addition) => buildResult([
    ...base.rows, ...addition.rows.filter(row => !base.rows.some(existing => existing['id'] === row['id'])),
  ]),
}
/** Faulty owner merge that blindly concatenates, producing repeated identities. */
const naiveAppend: FixtureExecutorExtras = {appendQueryResult: (base, addition) => buildResult([...base.rows, ...addition.rows])}
describe('saved-row permission recovery', () => {
  const refreshed = () => vi.fn(async () => buildResult(FORMAL_ROWS))

  it('reports pending permissions only for a result that declares them, and refuses to be read on a destroyed view', async () => {
    const plain = await start({rows: ROWS_WITH_NEW})
    expect(plain.view.hasPendingSavedRowPermissions).toBe(false)
    const pending = await start({rows: ROWS_WITH_NEW}, ['N'])
    expect(pending.view.hasPendingSavedRowPermissions).toBe(true)
    pending.view.destroy()
    expect(() => pending.view.hasPendingSavedRowPermissions).toThrow('DataView Items:default has been destroyed')
  })

  it('does nothing and does not require an owner capability when no permission is pending', async () => {
    const f = await start({rows: ROWS_WITH_NEW})
    await expect(f.view.refreshSavedRowPermissions()).resolves.toBeUndefined()
    expect(f.queries).toHaveLength(1)
    expect(f.view.mutating).toBe(false)
  })

  it('fails when permissions are pending but the owner cannot read them again', async () => {
    const f = await start({rows: ROWS_WITH_NEW}, ['N'])
    await expect(f.view.refreshSavedRowPermissions()).rejects.toThrow('DATA_VIEW_SAVED_ROW_PERMISSIONS: 当前不能恢复新增行权限')
    expect(f.view.hasPendingSavedRowPermissions).toBe(true)
    expect(f.view.mutating).toBe(false)
  })

  it('fails without calling the owner while a query is loading', async () => {
    const refresh = refreshed()
    const f = await start({rows: ROWS_WITH_NEW, extras: {refreshSavedRowPermissions: refresh}}, ['N'])
    const release = f.holdNext()
    const loading = f.view.loadFromServer()
    await expect(f.view.refreshSavedRowPermissions()).rejects.toThrow('DATA_VIEW_SAVED_ROW_PERMISSIONS: 当前不能恢复新增行权限')
    expect(refresh).not.toHaveBeenCalled()
    release()
    await loading
  })

  it('fails with the stale code, before calling the owner, when the query identity changed after the result', async () => {
    const refresh = refreshed()
    const f = await start({rows: ROWS_WITH_NEW, extras: {refreshSavedRowPermissions: refresh}}, ['N'])
    f.view.page = 2
    await expect(f.view.refreshSavedRowPermissions()).rejects.toThrow('DATA_VIEW_SAVED_ROW_PERMISSIONS_STALE: 原查询身份已改变')
    expect(refresh).not.toHaveBeenCalled()
    expect(f.view.hasPendingSavedRowPermissions).toBe(true)
  })

  it('adopts formal permissions into untouched fields while keeping local edits and other rows, announcing the mutation window', async () => {
    const refresh = refreshed()
    const f = await start({rows: ROWS_WITH_NEW, extras: {refreshSavedRowPermissions: refresh}}, ['N'])
    const mutations: boolean[] = []
    f.view.events.on('mutatingChanged', value => {mutations.push(value)})
    await f.view.editRowById('N', {name: 'local'})
    f.view.updateEditingValue('1', 'name', 'overlay-1')

    f.configureResult({})
    await f.view.refreshSavedRowPermissions()
    expect(refresh).toHaveBeenCalledOnce()
    expect(f.view.hasPendingSavedRowPermissions).toBe(false)
    const created = f.view.rows.find(row => row['id'] === 'N')
    expect(created).toMatchObject({name: 'local', parentId: 'P1'})
    expect(f.view.dirtyTracking.isDirty('N')).toBe(true)
    expect(f.view.getEditingPatch('1')).toEqual({name: 'overlay-1'})
    expect(f.view.rows.find(row => row['id'] === '1')?.['name']).toBe('one')
    expect(ids(f.view)).toEqual(['1', 'N'])
    expect(f.view.total).toBe(2)
    expect(mutations).toEqual([true, false])
    expect(f.view.mutating).toBe(false)
    expect(f.queries).toHaveLength(1)
    expect(f.saveCalls()).toBe(0)
  })

  it('discards a refreshed result that returns after the query inputs changed and keeps the pending state', async () => {
    let release = (): void => undefined
    const gate = new Promise<void>(resolve => {release = resolve})
    const refresh = vi.fn(async () => {await gate; return buildResult(FORMAL_ROWS)})
    const f = await start({rows: ROWS_WITH_NEW, extras: {refreshSavedRowPermissions: refresh}}, ['N'])
    const recovering = f.view.refreshSavedRowPermissions()
    f.view.queryContext = {other: true}
    release()
    await expect(recovering).rejects.toThrow('DATA_VIEW_SAVED_ROW_PERMISSIONS_STALE: 原查询身份已改变')
    expect(f.view.hasPendingSavedRowPermissions).toBe(true)
    expect(f.view.rows.find(row => row['id'] === 'N')).toMatchObject({name: 'created', parentId: 'P0'})
    expect(f.view.mutating).toBe(false)
  })

  it('blocks every other read, save and append while the permission read is in flight', async () => {
    let release = (): void => undefined
    const gate = new Promise<void>(resolve => {release = resolve})
    const refresh = vi.fn(async () => {await gate; return buildResult(FORMAL_ROWS)})
    const f = await start({rows: ROWS_WITH_NEW, extras: {refreshSavedRowPermissions: refresh, ...ownerAppend}}, ['N'])
    const recovering = f.view.refreshSavedRowPermissions()
    expect(f.view.mutating).toBe(true)
    await expect(f.view.refresh()).rejects.toThrow('DATA_VIEW_SAVED_ROW_PERMISSIONS_BUSY: 新增行权限正在回读')
    await expect(f.view.loadFromServer()).rejects.toThrow('DATA_VIEW_SAVED_ROW_PERMISSIONS_BUSY')
    await expect(f.view.refreshSavedRowPermissions()).rejects.toThrow('DATA_VIEW_SAVED_ROW_PERMISSIONS: 当前不能恢复新增行权限')
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow(
      'DATA_VIEW_APPEND_STATE: Items@default 当前状态不能增量装载 (mutating,refreshing-saved-permissions,pending-saved-permissions)')
    expect(f.queries).toHaveLength(1)
    release()
    await recovering
    expect(f.view.hasPendingSavedRowPermissions).toBe(false)
    await f.view.refresh()
    expect(f.queries).toHaveLength(2)
  })

  it('fails with the row code when the refreshed result lacks a pending row, and releases the busy state', async () => {
    const refresh = vi.fn(async () => buildResult([{id: '1', name: 'one', parentId: 'P0'}]))
    const f = await start({rows: ROWS_WITH_NEW, extras: {refreshSavedRowPermissions: refresh}}, ['N'])
    await expect(f.view.refreshSavedRowPermissions()).rejects.toThrow('DATA_VIEW_SAVED_ROW_PERMISSIONS_ROW: 缺少正式新增行')
    expect(f.view.hasPendingSavedRowPermissions).toBe(true)
    expect(f.view.mutating).toBe(false)
    expect(f.view.mutatingError).toBeNull()
    expect(f.view.rows.find(row => row['id'] === 'N')?.['name']).toBe('created')
    f.configureResult({})
    await f.view.refresh()
    expect(f.view.requestState).toBe(RequestState.Loaded)
  })
})

describe('incremental row appending', () => {
  const THREE = [{id: '1', name: 'one'}, {id: '2', name: 'two'}, {id: '3', name: 'three'}]
  const unsupported = 'DATA_VIEW_APPEND_UNSUPPORTED: Items@default 当前结果不支持增量装载'

  it('appends only rows absent from the view, keeps row objects, drafts and the persistent filter, and sends one complete read', async () => {
    const f = await start({extras: ownerAppend})
    const before = f.view.rows.slice()
    f.view.updateEditingValue('1', 'name', 'draft')
    f.store(THREE)
    const appended = await f.view.appendQueryRows({filter: SELECTOR})
    expect(appended.map(row => row['id'])).toEqual(['3'])
    expect(ids(f.view)).toEqual(['1', '2', '3'])
    expect(f.view.total).toBe(3)
    before.forEach((row, index) => expect(f.view.rows[index]).toBe(row))
    expect(f.view.getEditingPatch('1')).toEqual({name: 'draft'})
    expect(f.view.filterExpression).toBeUndefined()
    expect(f.view.mutating).toBe(false)
    expect(f.queries).toHaveLength(2)
    expect(f.queries[1]).toMatchObject({allPages: true, filter: SELECTOR, page: 1, pageSize: 20, treeMode: 'flat'})
    f.view.discardEditingRows()
    await f.view.refresh()
    expect(f.queries).toHaveLength(3)
  })

  it('merges the persistent scope filter into the append request', async () => {
    const scope: DataViewFilterTree = {field: 'name', operator: 'ne', value: 'hidden'}
    const f = await start({extras: ownerAppend, viewConfig: {scopeFilter: scope}})
    f.store(THREE)
    await f.view.appendQueryRows({filter: SELECTOR})
    expect(f.queries[1]?.filter).toEqual({logic: 'and', filters: [scope, SELECTOR]})
  })

  it.each([
    ['the owner lacks the append capability', {}, {}],
    ['the result is keyless', {extras: ownerAppend}, {resultPrimaryKey: ''}],
    ['the result is a join projection', {extras: ownerAppend}, {resultKind: 'join' as const, resultPrimaryKey: ''}],
  ])('rejects appending when %s and does not query', async (_label, options, result) => {
    const f = await start(options)
    f.configureResult(result)
    await f.view.refresh()
    const queries = f.queries.length
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow(unsupported)
    expect(f.queries).toHaveLength(queries)
  })

  it('rejects appending before any result has been loaded', async () => {
    const f = await createQueryFixture({extras: ownerAppend})
    open.push(f)
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow(unsupported)
    expect(f.queries).toHaveLength(0)
  })

  const blockerCases: ReadonlyArray<readonly [string, (f: QueryFixture) => Promise<void>, string]> = [
    ['a pending create', async f => {await f.view.addRowWithIdentity({field: 'id', value: 'N'}, {name: 'new'})}, 'pending-create'],
    ['a pending delete', async f => {await f.view.removeRow('2')}, 'pending-delete'],
    ['a changed query identity', async f => {f.view.page = 2}, 'stale-query-identity'],
    ['an unconfirmed save', async f => {
      f.view.updateEditingValue('1', 'name', 'draft')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('acknowledgement lost')
    }, 'unconfirmed-save'],
    ['a failed query', async f => {
      f.failWith(new Error('owner down'))
      await f.view.loadFromServer().catch(() => undefined)
    }, 'stale-result,request:4'],
  ]
  it.each(blockerCases)('names the blocking state when %s and sends no request', async (_label, arrange, blocker) => {
    const f = await start({extras: ownerAppend})
    await arrange(f)
    const queries = f.queries.length
    const rows = f.view.rows.slice()
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow(`DATA_VIEW_APPEND_STATE: Items@default 当前状态不能增量装载 (${blocker})`)
    expect(f.queries).toHaveLength(queries)
    expect(f.view.rows).toHaveLength(rows.length)
  })

  it('names pending saved-row permissions as a blocker', async () => {
    const f = await start({rows: ROWS_WITH_NEW, extras: ownerAppend}, ['N'])
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow('(pending-saved-permissions)')
  })

  it('rejects an unknown filter field before querying', async () => {
    const f = await start({extras: ownerAppend})
    await expect(f.view.appendQueryRows({filter: {field: 'nope', operator: 'eq', value: 1}})).rejects.toThrow('过滤表达式引用了不存在的字段 "nope"')
    expect(f.queries).toHaveLength(1)
    expect(f.view.mutating).toBe(false)
  })

  it('rejects an incomplete addition and leaves the view and mutation flag untouched', async () => {
    const f = await start({extras: ownerAppend})
    f.store(THREE)
    f.configureResult({total: 9})
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow('DATA_VIEW_APPEND_INCOMPLETE: 增量查询结果不完整')
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.mutating).toBe(false)
  })

  it('rejects a merge whose rows repeat an identity', async () => {
    const f = await start({extras: naiveAppend})
    f.store(THREE)
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow('DATA_VIEW_APPEND_IDENTITY: 合并结果行身份缺失或重复')
    expect(ids(f.view)).toEqual(['1', '2'])
  })

  it('rejects a merge that changes the entity key', async () => {
    const rekey = {appendQueryResult: (base: ReturnType<typeof buildResult>) => buildResult(base.rows, {resultPrimaryKey: 'name'})}
    const f = await start({extras: rekey})
    f.store(THREE)
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow('DATA_VIEW_APPEND_IDENTITY: 合并结果主键已改变')
    expect(ids(f.view)).toEqual(['1', '2'])
  })

  it('applies the acceptance hook to the addition and keeps the view when it rejects', async () => {
    const f = await start({extras: ownerAppend})
    f.store(THREE)
    f.view.validateQueryResult = result => {
      if (result.rows.length === 3) throw new Error('addition refused')
    }
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow('addition refused')
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.mutating).toBe(false)
  })

  it('discards an addition that returns after the query inputs changed', async () => {
    const f = await start({extras: ownerAppend})
    f.store(THREE)
    const release = f.holdNext()
    const appending = f.view.appendQueryRows({filter: SELECTOR})
    expect(f.view.mutating).toBe(true)
    f.view.queryContext = {other: true}
    release()
    await expect(appending).rejects.toThrow('DATA_VIEW_APPEND_STALE: Items@default 增量装载期间原查询身份已改变')
    expect(ids(f.view)).toEqual(['1', '2'])
    expect(f.view.mutating).toBe(false)
  })

  it('rejects on a destroyed view', async () => {
    const f = await start({extras: ownerAppend})
    f.view.destroy()
    await expect(f.view.appendQueryRows({filter: SELECTOR})).rejects.toThrow('DataView Items:default has been destroyed')
  })
})
