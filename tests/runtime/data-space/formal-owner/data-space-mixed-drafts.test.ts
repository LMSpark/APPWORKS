import {hasDetachedCreateDrafts, RequestState, type DataView, type QueryParams} from '@spark-appworks/spark-data'
import {describe, expect, it, vi} from 'vitest'
import {connectedView, DataSpaceFixtureHttpClient} from './runtime-api.fixture'

function gate() {
  let release = (): void => {}
  const pending = new Promise<void>(resolve => {release = resolve})
  return {pending, release}
}

async function prepareDrafts(
  kind: 'editing' | 'staged' | 'both' | 'none',
  originalQuery?: QueryParams,
  stageOtherDrafts?: (view: DataView) => Promise<void>,
) {
  const http = new DataSpaceFixtureHttpClient()
  const {ds, view} = connectedView(http)
  await view.loadFromServer(originalQuery)
  const input = view.queryContext
  const row = await view.addRow({salary: 200})
  if ('success' in row) throw Error('Expected staged row')
  const temporary = view.getPkKey(row)
  if (temporary === undefined) throw Error('Expected temporary key')
  http.saveResult = {maplistadd: [{physical: [{rowid: 'ROW-2', salary: 210}]}]}
  const save = gate(), started = gate()
  http.saveGate = save.pending
  http.saveStarted = started.release
  const writing = Promise.allSettled([ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [temporary]}]})])
  try {
    await Promise.race([started.pending, writing.then(() => {throw Error('Expected the write to reach its owner')})])
    await view.editRowById(temporary, {salary: 250})
    if (kind === 'both' || kind === 'staged') await view.editRowById('ROW-1', {salary: kind === 'both' ? 140 : 150})
    if (kind === 'both' || kind === 'editing') view.updateEditingValue('ROW-1', 'salary', 150)
    await stageOtherDrafts?.(view)
    view.queryContext = {...input, laterSelection: true}
    view.queryContext = input
    save.release()
    await writing
    expect(ds.saveJournal.views).toMatchObject([{state: 'applied', confirmedCount: 1}])
    expect(hasDetachedCreateDrafts(view)).toBe(true)
    http.saveGate = undefined
    return {http, ds, view, input}
  } catch (error) {
    save.release()
    await writing
    ds.destroy()
    throw error
  }
}

function freshRows(salary = 100, allow = true, allowDetached = true) {
  return {primaryKeyField: 'rowid', data: {Count: 2, Items: [
    {rowid: 'ROW-1', salary, lingma_sys_key: 'FRESH-1', lingma_sys_params: {r: ['salary'], e: allow ? ['salary'] : [], d: allow}},
    {rowid: 'ROW-2', salary: 210, lingma_sys_key: 'FRESH-2', lingma_sys_params: {r: ['salary'], e: allowDetached ? ['salary'] : []}},
  ]}}
}

async function getNewDraftId(view: DataView): Promise<string | number> {
  const row = await view.addRow({salary: 300})
  if ('success' in row) throw Error('Expected staged new row')
  const key = view.getPkKey(row)
  if (key === undefined) throw Error('Expected generated key')
  await view.editRowById(key, {salary: 310})
  view.updateEditingValue(key, 'salary', 320)
  return key
}

describe('same-query readback with staged additions and deletions', () => {
  it('keeps both types of new identities and uses the fresh table and deleted-row permissions on explicit save', async () => {
    let generated: string | number | undefined
    const {http, ds, view} = await prepareDrafts('none', undefined, async original => {
      generated = await getNewDraftId(original)
      await original.addRowWithIdentity({field: 'rowid', value: 'FIXED'}, {salary: 400})
      await original.removeRow('ROW-1')
    })
    try {
      if (generated === undefined) throw Error('Generated test draft missing')
      http.result = {...freshRows(), allowAdd: true, lingma_sys_key: 'FRESH-TABLE'}
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      expect([...view.dirtyTracking.pendingCreateIds]).toEqual([generated, 'FIXED'])
      expect(view.hasEditingChanges(generated)).toBe(true)
      expect(view.getEditingPatch(generated)).toEqual({salary: 320})
      expect(view.rows.find(row => view.getPkKey(row) === generated)?.['salary']).toBe(310)
      expect(view.dirtyTracking.isPendingDelete('ROW-1')).toBe(true)
      expect(view.rows.map(row => view.getPkKey(row))).toEqual(['ROW-2', generated, 'FIXED'])
      expect(() => view.captureReadResult()()).not.toThrow()
      expect(hasDetachedCreateDrafts(view)).toBe(false)
      expect(http.saveRequests).toHaveLength(1)
      http.saveResult = {maplistadd: [{physical: [{rowid: 'GENERATED-FINAL', salary: 320}, {rowid: 'FIXED', salary: 400}]}],
        maplistedit: [{physical: [{rowid: 'ROW-2', salary: 250}]}], maplistdelete: [{physical: [{rowid: 'ROW-1'}]}]}
      const saved = await ds.saveChanges({views: [view]})
      expect(saved).toMatchObject({success: true, data: {createdCount: 2, savedCount: 1, deletedCount: 1}})
      expect(http.saveRequests).toHaveLength(2)
      expect(http.saveRequests[1]?.data).toEqual([{TableName: 'Payroll', CrudModel: {
        Added: [{rowid: generated, salary: 320, lingma_sys_key: 'FRESH-TABLE'}, {rowid: 'FIXED', salary: 400, lingma_sys_key: 'FRESH-TABLE'}],
        Changed: [{rowid: 'ROW-2', salary: 250, lingma_sys_key: 'FRESH-2'}],
        Deleted: [{rowid: 'ROW-1', salary: 100, lingma_sys_key: 'FRESH-1'}],
      }}])
    } finally {ds.destroy()}
  })

  it.each(['add denied', 'delete denied', 'delete changed', 'delete missing', 'new key already present'] as const)(
    'keeps all previous drafts when the new query shows %s', async scenario => {
      const {http, ds, view} = await prepareDrafts('none', undefined, async original => {
        await original.addRowWithIdentity({field: 'rowid', value: 'FIXED'}, {salary: 400})
        await original.removeRow('ROW-1')
      })
      try {
        const rows = freshRows(scenario === 'delete changed' ? 101 : 100, scenario !== 'delete denied')
        if (scenario === 'delete missing') rows.data.Items.shift()
        if (scenario === 'new key already present') rows.data.Items.push({rowid: 'FIXED', salary: 400,
          lingma_sys_key: 'SOMEONE-ELSE', lingma_sys_params: {r: ['salary'], e: [], d: false}})
        rows.data.Count = rows.data.Items.length
        http.result = {...rows, allowAdd: scenario !== 'add denied', lingma_sys_key: 'FRESH-TABLE'}
        const previousRows = view.rows, previousDelete = view.dirtyTracking.getPendingDeleteSnapshot('ROW-1')
        const queryCount = http.queryRequests.length
        expect(await view.requestRefresh({defer: false})).toMatchObject({success: false, refreshStatus: 'failed'})
        expect(http.queryRequests.length).toBeGreaterThan(queryCount)
        expect(view.rows).toBe(previousRows)
        expect(view.dirtyTracking.getPendingDeleteSnapshot('ROW-1')).toBe(previousDelete)
        expect(view.dirtyTracking.isPendingCreate('FIXED')).toBe(true)
        expect(hasDetachedCreateDrafts(view)).toBe(true)
        expect(http.saveRequests).toHaveLength(1)
      } finally {ds.destroy()}
    },
  )

  it('restores original draft objects if publication fails and can then undo from the fresh query', async () => {
    const {http, ds, view} = await prepareDrafts('none', undefined, async original => {
      await original.addRowWithIdentity({field: 'rowid', value: 'FIXED'}, {salary: 400})
      original.updateEditingValue('FIXED', 'salary', 410)
      await original.editRowById('ROW-1', {salary: 999})
      await original.removeRow('ROW-1')
    })
    try {
      http.result = {...freshRows(), allowAdd: true, lingma_sys_key: 'FRESH-TABLE'}
      const previousRows = view.rows
      const originalCreate = view.dirtyTracking.getPendingCreateSnapshot('FIXED')
      const originalDelete = view.dirtyTracking.getPendingDeleteSnapshot('ROW-1')
      expect(originalDelete?.['salary']).toBe(999)
      vi.spyOn(view.mutation, 'updateFromServer').mockImplementationOnce(() => {throw Error('synchronous publication failure')})
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: false, refreshStatus: 'failed'})
      expect(view.rows).toBe(previousRows)
      expect(view.dirtyTracking.getPendingCreateSnapshot('FIXED')).toBe(originalCreate)
      expect(view.dirtyTracking.getPendingDeleteSnapshot('ROW-1')).toBe(originalDelete)
      expect(view.getEditingPatch('FIXED')).toEqual({salary: 410})
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      expect(view.dirtyTracking.getPendingDeleteSnapshot('ROW-1')?.['salary']).toBe(100)
      expect(view.discardPendingChanges(['ROW-1', 'FIXED'])).toBe(2)
      expect(view.rows).toMatchObject([{rowid: 'ROW-1', salary: 100}, {rowid: 'ROW-2', salary: 210}])
      expect(view.getEditingPatch('ROW-2')).toEqual({salary: 250})
      expect(http.saveRequests).toHaveLength(1)
    } finally {vi.restoreAllMocks(); ds.destroy()}
  })

  it('does not reinstall editing input discarded from a new row while the read is in flight', async () => {
    const {http, ds, view} = await prepareDrafts('none', undefined, async original => {
      await original.addRowWithIdentity({field: 'rowid', value: 'FIXED'}, {salary: 400})
      original.updateEditingValue('FIXED', 'salary', 410)
    })
    const query = gate(), started = gate()
    http.result = {...freshRows(), allowAdd: true, lingma_sys_key: 'FRESH-TABLE'}
    http.queryGate = query.pending
    http.queryStarted = started.release
    const reading = view.requestRefresh({defer: false})
    try {
      await Promise.race([started.pending, reading.then(() => {throw Error('Expected the read to reach its owner')})])
      const oldRows = view.rows, oldDraft = view.dirtyTracking.getPendingCreateSnapshot('FIXED')
      expect(view.discardEditingRows(['FIXED'])).toBe(1)
      query.release()
      expect(await reading).toMatchObject({success: false, refreshStatus: 'failed', message: expect.stringContaining('草稿已变化')})
      expect(view.rows).toBe(oldRows)
      expect(view.dirtyTracking.getPendingCreateSnapshot('FIXED')).toBe(oldDraft)
      expect(view.getEditingPatch('FIXED')).toBeUndefined()
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(http.saveRequests).toHaveLength(1)
    } finally {query.release(); await reading; ds.destroy()}
  })

  it('uses the original query proof again after saving only a sibling row', async () => {
    const {http, ds, view} = await prepareDrafts('both', undefined, async original => {
      await original.addRowWithIdentity({field: 'rowid', value: 'FIXED'}, {salary: 400})
    })
    try {
      http.result = {...freshRows(100, true, false), allowAdd: true, lingma_sys_key: 'FRESH-TABLE'}
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      http.saveResult = {maplistedit: [{physical: [{rowid: 'ROW-1', salary: 150}]}]}
      expect((await ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: ['ROW-1']}]})).success).toBe(true)
      http.result = {...freshRows(150), allowAdd: true, lingma_sys_key: 'FRESHER-TABLE'}
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      expect(view.dirtyTracking.isPendingCreate('FIXED')).toBe(true)
      expect(view.getEditingPatch('ROW-2')).toEqual({salary: 250})
      expect(hasDetachedCreateDrafts(view)).toBe(false)
      expect(http.saveRequests).toHaveLength(2)
    } finally {ds.destroy()}
  })
})

describe('original readback with mixed local drafts', () => {
  it.each(['editing', 'staged', 'both'] as const)('retains both rows and the original $0 edit layers', async kind => {
    const {http, ds, view} = await prepareDrafts(kind)
    try {
      http.result = freshRows()
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      expect(hasDetachedCreateDrafts(view)).toBe(false)
      expect(view.getEditingPatch('ROW-2')).toEqual({salary: 250})
      if (kind !== 'editing') expect(view.getDirtyChanges('ROW-1')).toMatchObject({salary: {from: 100, to: kind === 'both' ? 140 : 150}})
      if (kind !== 'staged') expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
      expect(http.saveRequests).toHaveLength(1)
      http.saveResult = {maplistedit: [{physical: [{rowid: 'ROW-1', salary: 150}, {rowid: 'ROW-2', salary: 250}]}]}
      expect((await ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId}]})).success).toBe(true)
      expect(http.saveRequests).toHaveLength(2)
      expect(JSON.stringify(http.saveRequests[1]?.data)).toContain('FRESH-1')
      expect(JSON.stringify(http.saveRequests[1]?.data)).toContain('FRESH-2')
    } finally {ds.destroy()}
  })

  it.each([{salary: 101, allow: true}, {salary: 100, allow: false}])('retains original drafts on changed values or permission (%o)', async ({salary, allow}) => {
    const {http, ds, view} = await prepareDrafts('both')
    try {
      const originalRows = view.rows
      http.result = freshRows(salary, allow)
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: false, refreshStatus: 'failed', message: expect.stringContaining('草稿')})
      expect(view.rows).toBe(originalRows)
      expect(view.getDirtyChanges('ROW-1')).toMatchObject({salary: {from: 100, to: 140}})
      expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it('does not move the detached draft onto a query changed by the Loaded notification', async () => {
    const {http, ds, view, input} = await prepareDrafts('both')
    try {
      http.result = freshRows()
      view.events.on('requestStateChanged', state => {
        if (state !== RequestState.Loaded) return
        expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
        expect(view.getDirtyChanges('ROW-1')).toMatchObject({salary: {from: 100, to: 140}})
        view.queryContext = {...input, anotherSelection: true}
      })
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: false, refreshStatus: 'invalidated'})
      expect(view.getEditingPatch('ROW-2')).toBeUndefined()
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it('refuses a read that would drop a one-time parameter of the original query', async () => {
    const {http, ds, view} = await prepareDrafts('both', {pageSize: 7})
    try {
      const before = http.queryRequests.length
      http.result = freshRows()
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: false, refreshStatus: 'failed',
        message: expect.stringContaining('原查询的实际参数')})
      expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(http.queryRequests).toHaveLength(before)
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it.each(['discard', 'change and restore scope'] as const)('retains the latest state when the user can %s while reading', async action => {
    const {http, ds, view, input} = await prepareDrafts('both')
    const query = gate(), started = gate()
    http.queryGate = query.pending
    http.queryStarted = started.release
    http.result = freshRows()
    const reading = view.requestRefresh({defer: false})
    try {
      await Promise.race([started.pending, reading.then(() => {throw Error('Expected the read to reach its owner')})])
      const originalRows = view.rows
      if (action === 'discard') expect(view.discardEditingRows(['ROW-1'])).toBe(1)
      else {
        view.queryContext = {...input, laterSelection: true}
        view.queryContext = input
      }
      query.release()
      expect(await reading).toMatchObject({success: false, refreshStatus: action === 'discard' ? 'failed' : 'invalidated'})
      expect(view.rows).toBe(originalRows)
      expect(view.getEditingPatch('ROW-1')).toEqual(action === 'discard' ? undefined : {salary: 150})
      expect(view.getDirtyChanges('ROW-1')).toMatchObject({salary: {from: 100, to: 140}})
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(http.saveRequests).toHaveLength(1)
    } finally {query.release(); await reading; ds.destroy()}
  })

  it('retries the original read after the detached row regains write permission', async () => {
    const {http, ds, view} = await prepareDrafts('both')
    try {
      http.result = freshRows(100, true, false)
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      expect(view.getEditingPatch('ROW-2')).toBeUndefined()
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      http.result = freshRows()
      expect(await view.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
      expect(view.getEditingPatch('ROW-2')).toEqual({salary: 250})
      expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
      expect(hasDetachedCreateDrafts(view)).toBe(false)
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })
})
