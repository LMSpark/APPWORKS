import {describe, expect, it, vi} from 'vitest'
import {DataSet} from '../../dataset/dataset'
import {restrictPreviewDataSet} from '../../dataset/preview'
import {DataView} from '../../data-view/data-view'
import {RequestState} from '../../types'
import type {DataViewSourceHistoryStatus} from '../../query/data-view-source'

function fixture() {
  const ds = DataSet.fromJson({scenarioId: 'SPACE', dataSetName: 'sources', tables: {File: {
    resourceType: 'file', resourceId: 'config', columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'text', type: 'string'}],
    views: {default: {commitMode: 'staged'}, other: {commitMode: 'staged'}},
  }}})
  const view = ds.getView('File')!, other = ds.getView('File', 'other')!
  let remote = 'remote', text = 'before', gate: Promise<void> | undefined, fail = false
  let queryGate: Promise<void> | undefined, queryFailure = false
  const applied = vi.fn()
  const source = {
    views: () => view.dataTable!.viewList,
    preview: async () => {await gate; return {version: 1, content: remote}},
    adopt: async (_view: DataView, snapshot: {version: string | number | null; content: string | null}, hooks: {assertCurrent(): void; beforeApply(): void}) => {
      await gate
      if (fail) throw new Error('read failed')
      if (snapshot.content !== remote) throw new Error('remote changed')
      hooks.assertCurrent(); hooks.beforeApply(); text = remote; applied()
    },
  }
  const executor = {source, invalidateQueryCache:vi.fn(), executeQuery: vi.fn(async () => {
    await queryGate
    if (queryFailure) throw new Error('query failed')
    return {
    rows: [{id: '1', text}], total: 1,
    assertIdentity: () => undefined, rowKey: (row: Readonly<Record<string, unknown>>) => row['id'],
    fieldAccess: () => ({read: 'visible' as const, write: 'allowed' as const, component: 'editable' as const, required: false, writeMode: 'editable' as const}),
    readFieldAccess: () => 'visible' as const, addActionState: () => 'enabled' as const, editActionState: () => 'enabled' as const,
    deleteActionState: () => 'enabled' as const, createChildActionState: () => 'enabled' as const, viewActionState: () => 'enabled' as const,
  }})}
  for (const item of [view, other]) item.bindQueryExecutor(executor, {resource: {resourceType: 'file', resourceId: 'config'}})
  return {ds, view, other, source, applied, executor, stored: (value: string) => {text = value},
    holdQuery: (value?: Promise<void>) => {queryGate = value}, failQuery: (value: boolean) => {queryFailure = value},
    remote: (value: string) => {remote = value}, fail: () => {fail = true}, wait: (value: Promise<void>) => {gate = value}}
}

describe('query column ownership', () => {
  it('removes only the deleted row editing overlay and restores the query baseline on cancellation', async () => {
    const f=fixture()
    try{
      await Promise.all([f.view.refresh(),f.other.refresh()])
      f.view.updateEditingValue('1','text','deleted draft');f.other.updateEditingValue('1','text','other view draft')
      expect(await f.view.removeRow('1')).toBe(true)
      expect(f.view.hasEditingChanges('1')).toBe(false)
      expect(f.other.getEditingRow('1')?.['text']).toBe('other view draft')
      expect(f.view.dirtyTracking.pendingDeleteIds.has('1')).toBe(true)
      f.view.discardPendingChanges()
      expect(f.view.rows[0]?.['text']).toBe('before');expect(f.view.hasEditingChanges()).toBe(false)
      expect(f.other.getEditingRow('1')?.['text']).toBe('other view draft')
    }finally{f.ds.destroy()}
  })
  it('retains the editing overlay when staged deletion is denied',async()=>{
    const f=fixture()
    try{
      await f.view.refresh();f.view.updateEditingValue('1','text','retained draft');f.view.allowDelete=false
      await expect(f.view.removeRow('1')).rejects.toThrow('DATA_VIEW_DELETE_DISABLED')
      expect(f.view.getEditingRow('1')?.['text']).toBe('retained draft');expect(f.view.hasEditingChanges('1')).toBe(true)
    }finally{f.ds.destroy()}
  })
  it('uses the bound query catalogue for derived views without querying or persisting it', () => {
    const ds = DataSet.fromJson({scenarioId: 'SPACE', tables: {File: {resourceType: 'file', resourceId: 'config',
      columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'text', type: 'string'},
        {name: 'display', type: 'string', computeExpression: 'text + "!"'}], views: {default: {}}}}})
    const view = ds.getView('File')!, executeQuery = vi.fn(async () => {throw new Error('unexpected query')})
    const queryColumns = vi.fn((source: DataView) => source.dataTable!.columns.filter(column => column.name === 'text'))
    try {
      view.bindQueryExecutor({queryColumns, executeQuery}, {resource: {resourceType: 'file', resourceId: 'config'}})
      const derived = view.createQueryView('derived')
      for (const current of [view, derived]) {
        expect(current.queryColumns.map(column => column.name)).toEqual(['text'])
        expect(queryColumns).toHaveBeenLastCalledWith(current)
        expect(current.toJson()).not.toHaveProperty('queryColumns')
      }
      expect(view.dataTable!.columns.map(column => column.name)).toContain('id')
      expect(executeQuery).not.toHaveBeenCalled()
      derived.destroy(); expect(() => derived.queryColumns).toThrow()
    } finally {ds.destroy()}
  })

  it('retains ordinary source columns without treating computed columns as query inputs', () => {
    const f = fixture()
    try {
      f.view.dataTable!.addColumns([{name: 'display', type: 'string', computeExpression: 'text + "!"'}])
      expect(f.view.queryColumns.map(column => column.name)).toEqual(['id', 'text'])
      expect(f.executor.executeQuery).not.toHaveBeenCalled()
    } finally {f.ds.destroy()}
  })
})

describe('requested refresh lifecycle', () => {

  it.each([
    [RequestState.Idle, false], [RequestState.Idle, true],
    [RequestState.Preparing, false], [RequestState.Preparing, true],
    [RequestState.Loading, false], [RequestState.Loading, true],
  ] as const)('rejects an original refresh before dispatch after a filter edit in %s (restored: %s)', async (stage, restored) => {
    const f = fixture()
    const switchFilter = (state: RequestState) => {
      if (state !== stage) return
      f.view.events.off('requestStateChanged', switchFilter)
      const previous = f.view.filterExpression
      f.view.filterExpression = {field: 'id', operator: 'eq', value: 'second'}
      if (restored) f.view.filterExpression = previous
    }
    try {
      await f.view.refresh()
      f.stored('later read')
      f.view.events.on('requestStateChanged', switchFilter)
      await expect(f.view.requestRefresh({defer: false})).resolves.toMatchObject({success: false, refreshStatus: 'invalidated'})
      expect(f.executor.executeQuery).toHaveBeenCalledOnce()
      expect(f.view.rows[0]?.['text']).toBe('before')
      expect(f.view.refreshPending).toBe(false)

      await expect(f.view.requestRefresh({defer: false})).resolves.toMatchObject({success: true, refreshStatus: 'read'})
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      expect(f.view.rows[0]?.['text']).toBe('later read')
    } finally {f.ds.destroy()}
  })

  it.each([false, true])('does not accept a held query after its filter changes (restored: %s)', async restored => {
    const f = fixture()
    let release: () => void = () => undefined
    const gate = new Promise<void>(resolve => {release = () => resolve()})
    try {
      await f.view.refresh()
      f.stored('obsolete result')
      f.holdQuery(gate)
      const original = f.view.requestRefresh({defer: false})
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      const previous = f.view.filterExpression
      f.view.filterExpression = {field: 'id', operator: 'eq', value: 'second'}
      if (restored) f.view.filterExpression = previous
      release()

      await expect(original).resolves.toMatchObject({success: false, refreshStatus: 'invalidated'})
      expect(f.view.rows[0]?.['text']).toBe('before')
      f.stored('later read')
      await expect(f.view.requestRefresh({defer: false})).resolves.toMatchObject({success: true, refreshStatus: 'read'})
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(3)
      expect(f.view.rows[0]?.['text']).toBe('later read')
    } finally {release(); f.ds.destroy()}
  })

  it.each([false, true])('does not confirm a refresh when its Loaded notification changes the filter (restored: %s)', async restored => {
    const f = fixture()
    const switchFilter = (state: RequestState) => {
      if (state !== RequestState.Loaded) return
      f.view.events.off('requestStateChanged', switchFilter)
      const previous = f.view.filterExpression
      f.view.filterExpression = {field: 'id', operator: 'eq', value: 'second'}
      if (restored) f.view.filterExpression = previous
    }
    try {
      await f.view.refresh()
      f.view.events.on('requestStateChanged', switchFilter)
      await expect(f.view.requestRefresh({defer: false})).resolves.toMatchObject({success: false, refreshStatus: 'invalidated'})
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      expect(() => f.view.readSnapshot()).toThrow('DATA_VIEW_READ_RESULT')
      await expect(f.view.requestRefresh({defer: false})).resolves.toMatchObject({success: true, refreshStatus: 'read'})
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(3)
    } finally {f.ds.destroy()}
  })

  it.each([false, true])('does not emit a file owner completion after Loaded changes scope (%s)', async restored => {
    const f = fixture(), completed = vi.fn()
    const switchFilter = (state: RequestState) => {
      if (state !== RequestState.Loaded) return
      f.view.events.off('requestStateChanged', switchFilter)
      const before = f.view.filterExpression
      f.view.filterExpression = {field: 'id', operator: 'eq', value: 'another scope'}
      if (restored) f.view.filterExpression = before
    }
    try {
      await f.view.refresh()
      f.view.events.on('requestCompleted', completed)
      f.view.events.on('requestStateChanged', switchFilter)
      await expect(f.view.requestRefresh({defer:false})).resolves.toMatchObject({success:false, refreshStatus:'invalidated'})
      expect(completed).not.toHaveBeenCalled()
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      await expect(f.view.requestRefresh({defer:false})).resolves.toMatchObject({success:true, refreshStatus:'read'})
      expect(completed).toHaveBeenCalledOnce()
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(3)
    } finally {f.ds.destroy()}
  })

  it.each([RequestState.Idle, RequestState.Preparing, RequestState.Loading] as const)(
    'keeps a same-key refresh started by the synchronous %s notification separate', async stage => {
      const f = fixture()
      let replacement: Promise<void> | undefined
      const supersede = (state: RequestState) => {
        if (state !== stage) return
        f.view.events.off('requestStateChanged', supersede)
        f.stored('successor')
        replacement = f.view.refresh()
      }
      try {
        await f.view.refresh()
        f.view.events.on('requestStateChanged', supersede)
        const original = f.view.requestRefresh({defer:false})
        expect(replacement).toBeDefined()
        await replacement
        await expect(original).resolves.toMatchObject({success:false,refreshStatus:'invalidated'})
        expect(f.view.rows[0]?.['text']).toBe('successor')
        expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
        expect(f.view.refreshPending).toBe(false)
      } finally {f.ds.destroy()}
    },
  )

  it('does not use a same-key replacement started synchronously by the query owner', async () => {
    const f = fixture()
    let replacement: Promise<void> | undefined
    try {
      await f.view.refresh()
      const execute = f.executor.executeQuery.getMockImplementation()
      if (!execute) throw Error('TEST_QUERY_EXECUTOR_REQUIRED')
      f.executor.executeQuery.mockImplementationOnce(async () => {
        f.stored('successor')
        replacement = f.view.refresh()
        await replacement
        return execute()
      })
      const original = f.view.requestRefresh({defer:false})
      expect(replacement).toBeDefined()
      await replacement
      await expect(original).resolves.toMatchObject({success:false,refreshStatus:'invalidated'})
      expect(f.view.rows[0]?.['text']).toBe('successor')
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(3)
      expect(f.view.refreshPending).toBe(false)
    } finally {f.ds.destroy()}
  })

  it.each(['empty','existing'] as const)('does not register or replace a deferred refresh with defer disabled (%s)', async pending => {
    const f = fixture()
    try {
      await f.view.refresh()
      f.view.updateEditingValue('1', 'text', 'draft')
      if (pending === 'existing') {
        expect(await f.view.requestRefresh()).toMatchObject({refreshStatus:'deferred'})
      }
      expect(await f.view.requestRefresh({defer:false})).toMatchObject({success:false,refreshStatus:'failed'})
      expect(f.view.refreshPending).toBe(pending === 'existing')
      expect(f.view.getEditingRow('1')?.['text']).toBe('draft')
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(1)
      f.stored('stored')
      f.view.discardEditingRows(['1'])
      if (pending === 'existing') {
        expect(f.view.refreshPending).toBe(true)
        const immediate = f.view.requestRefresh({defer:false})
        expect(await immediate).toMatchObject({success:false,refreshStatus:'failed'})
        await vi.waitFor(() => expect(f.view.rows[0]?.['text']).toBe('stored'))
        expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      } else {
        await new Promise<void>(resolve => {setTimeout(resolve,0)})
        expect(f.executor.executeQuery).toHaveBeenCalledTimes(1)
        expect(f.view.rows[0]?.['text']).toBe('before')
      }
    } finally { f.ds.destroy() }
  })

  it('lets an in-flight read finish when the next cache invalidation fails', async () => {
    const f=fixture()
    let release=()=>{}
    const gate=new Promise<void>(resolve=>{release=resolve})
    try {
      await f.view.refresh()
      f.stored('original');f.holdQuery(gate)
      const original=f.view.requestRefresh({defer:false})
      f.executor.invalidateQueryCache.mockImplementationOnce(()=>{throw Error('cache invalidation failed')})
      await expect(f.view.refresh()).rejects.toThrow('cache invalidation failed')
      expect(f.view.requestState).toBe(RequestState.Loading)
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      release()
      await expect(original).resolves.toMatchObject({success:true,refreshStatus:'read'})
      expect(f.view.rows[0]?.['text']).toBe('original')
    } finally {release();f.ds.destroy()}
  })

  it('preserves the successor started while the original rows are published', async () => {
    const f=fixture()
    let release=()=>{},replacement:Promise<void>|undefined
    const gate=new Promise<void>(resolve=>{release=resolve})
    const supersede=()=>{
      f.view.events.off('rowsChanged',supersede)
      f.stored('successor');f.holdQuery(gate)
      replacement=f.view.refresh()
    }
    try {
      await f.view.refresh()
      f.stored('original')
      f.view.events.on('rowsChanged',supersede)
      const original=f.view.requestRefresh({defer:false})
      await expect(original).resolves.toMatchObject({success:false,refreshStatus:'invalidated'})
      expect(replacement).toBeDefined()
      expect(f.view.requestState).toBe(RequestState.Loading)
      expect(f.view.rows[0]?.['text']).toBe('original')
      release();await replacement
      expect(f.view.rows[0]?.['text']).toBe('successor')
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(3)
    } finally {release();await replacement;f.ds.destroy()}
  })



  it('preserves a deferred refresh when query inputs are replaced with the same values', async () => {
    const f = fixture()
    try {
      await f.view.refresh(); f.view.updateEditingValue('1', 'text', 'draft')
      await f.view.requestRefresh()
      const sameInputs = {...f.view.queryContext}
      f.view.queryContext = sameInputs
      expect(f.view.queryContext).toBe(sameInputs)
      expect(f.view.refreshPending).toBe(true)
      f.stored('persisted'); f.view.discardPendingChanges()
      await vi.waitFor(() => expect(f.view.rows[0]?.['text']).toBe('persisted'))
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
    } finally {f.ds.destroy()}
  })
  it.each(['editing', 'staged'] as const)('coalesces refresh requests while %s changes remain and refreshes after cancellation', async mode => {
    const f = fixture()
    try {
      await f.view.refresh(); f.stored('persisted')
      if (mode === 'editing') f.view.updateEditingValue('1', 'text', 'draft')
      else await f.view.editRowById('1', {text: 'draft'})
      expect(await f.view.requestRefresh()).toMatchObject({success:true,refreshStatus:'deferred'})
      await f.view.requestRefresh()
      expect(f.view.refreshPending).toBe(true)
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(1)
      expect(f.view.getEditingRow('1')?.['text']).toBe('draft')
      expect(f.view.toJson()).not.toHaveProperty('refreshPending')
      f.view.discardPendingChanges()
      await vi.waitFor(() => expect(f.view.rows[0]?.['text']).toBe('persisted'))
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      expect(f.view.refreshPending).toBe(false)
    } finally {f.ds.destroy()}
  })

  it.each(['destroy', 'query-config', 'input'] as const)('cancels deferred work after %s changes', async kind => {
    const f = fixture()
    try {
      await f.view.refresh(); f.view.updateEditingValue('1', 'text', 'draft')
      await f.view.requestRefresh()
      if (kind === 'destroy') f.view.destroy()
      else {
        f.view.discardPendingChanges()
        if (kind === 'query-config') f.view.queryConfig = {allPages: true}
        else f.view.queryContext = {target: 'OTHER'}
      }
      await Promise.resolve(); await Promise.resolve()
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(1)
      expect(f.view.refreshPending).toBe(false)
    } finally {f.ds.destroy()}
  })

  it('waits for a submission to finish before refreshing the original view', async () => {
    const f = fixture()
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    try {
      await f.view.refresh()
      const context = await f.executor.executeQuery.mock.results[0]!.value
      const submit = vi.fn(async () => {
        await gate
        return [{metaName: 'File', added: [], deleted: [], changed: [{id: '1', text: 'persisted'}],
          changedFields: [['text']], context: {...context, rows: [{id: '1', text: 'persisted'}]}}]
      })
      Object.assign(f.executor, {save: submit})
      f.view.updateEditingValue('1', 'text', 'persisted')
      const saving = f.ds.saveChanges()
      await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
      f.stored('persisted')
      await f.view.requestRefresh()
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(1)
      release()
      expect((await saving).success).toBe(true)
      await vi.waitFor(() => expect(f.view.rows[0]?.['text']).toBe('persisted'))
    } finally {release(); f.ds.destroy()}
  })

  it('queues one fresh query after an in-flight query instead of restarting it', async () => {
    const f = fixture(); let release!: () => void
    try {
      await f.view.refresh(); f.holdQuery(new Promise(resolve => {release = resolve}))
      const loading = f.view.refresh()
      await f.view.requestRefresh(); await f.view.requestRefresh()
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      f.stored('persisted'); release(); await loading
      await vi.waitFor(() => expect(f.executor.executeQuery).toHaveBeenCalledTimes(3))
      expect(f.view.rows[0]?.['text']).toBe('persisted')
    } finally {release?.(); f.ds.destroy()}
  })

  it.each(['changed', 'restored'] as const)('rejects an original refresh superseded by a query with %s input', async kind => {
    const f = fixture()
    let release!: () => void
    try {
      f.view.queryContext = {target: 'original'}
      f.holdQuery(new Promise(resolve => {release = resolve}))
      const original = f.view.requestRefresh()
      expect(f.executor.executeQuery).toHaveBeenCalledOnce()
      f.holdQuery()
      f.view.queryContext = {target: 'different'}
      if (kind === 'restored') f.view.queryContext = {target: 'original'}
      f.stored('new result')
      expect(await f.view.requestRefresh()).toMatchObject({success:true,refreshStatus:'read'})
      release()
      expect(await original).toMatchObject({success:false,refreshStatus:'invalidated'})
      expect(f.view.rows[0]?.['text']).toBe('new result')
      expect(f.view.requestState).toBe(RequestState.Loaded)
    } finally {release?.(); f.ds.destroy()}
  })

  it('keeps a requested refresh while the original query waits for a parent view', async () => {
    const f = fixture(); let release!: () => void
    try {
      await f.other.refresh()
      f.ds.addCascade({parentTable: 'File', parentViewId: 'other', childTable: 'File', childViewId: 'default',
        filterBindings: [{sourceField: 'id', targetField: 'id'}]})
      await f.view.refresh()
      f.holdQuery(new Promise(resolve => {release = resolve}))
      const parent = f.other.refresh(), loading = f.view.refresh()
      expect(f.view.requestState).toBe(RequestState.Preparing)
      const queries = f.executor.executeQuery.mock.calls.length
      await f.view.requestRefresh()
      release(); await parent; await loading
      await vi.waitFor(() => expect(f.executor.executeQuery).toHaveBeenCalledTimes(queries + 2))
      expect(f.view.refreshPending).toBe(false)
      expect(f.view.requestState).toBe(RequestState.Loaded)
    } finally {release?.(); f.ds.destroy()}
  })

  it('exposes deferred query failure and retries only after another explicit request', async () => {
    const f = fixture()
    try {
      await f.view.refresh(); f.view.updateEditingValue('1', 'text', 'draft')
      await f.view.requestRefresh(); f.failQuery(true); f.view.discardPendingChanges()
      await vi.waitFor(() => expect(f.view.requestState).toBe(RequestState.Failed))
      expect(f.view.loadingError?.message).toBe('query failed'); expect(f.view.refreshPending).toBe(false)
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      expect(await f.view.requestRefresh()).toMatchObject({success:false,refreshStatus:'failed',message:'query failed'})
      f.failQuery(false); f.stored('retried')
      expect((await f.view.requestRefresh()).success).toBe(true)
      expect(f.view.rows[0]?.['text']).toBe('retried')
    } finally {f.ds.destroy()}
  })

  it('keeps a query failure visible when editing also begins during the query and does not retry on cancellation', async () => {
    const f = fixture(); let release!: () => void
    try {
      await f.view.refresh(); f.holdQuery(new Promise(resolve => {release = resolve}))
      const loading = f.view.requestRefresh()
      f.view.updateEditingValue('1', 'text', 'later'); f.failQuery(true); release()
      expect((await loading).success).toBe(false)
      expect(f.view.getEditingRow('1')?.['text']).toBe('later')
      expect(f.view.loadingError?.message).toBe('query failed')
      expect(f.view.refreshPending).toBe(false)
      f.view.discardPendingChanges()
      await Promise.resolve(); await Promise.resolve()
      expect(f.executor.executeQuery).toHaveBeenCalledTimes(2)
      expect(f.view.requestState).toBe(RequestState.Failed)
    } finally {release?.(); f.ds.destroy()}
  })

  it('preserves edits made while a requested refresh is loading and completes after cancellation', async () => {
    const f = fixture(); let release!: () => void
    try {
      await f.view.refresh(); f.holdQuery(new Promise(resolve => {release = resolve})); f.stored('persisted')
      const loading = f.view.requestRefresh()
      f.view.updateEditingValue('1', 'text', 'later'); release()
      expect((await loading).success).toBe(true)
      expect(f.view.getEditingRow('1')?.['text']).toBe('later'); expect(f.view.refreshPending).toBe(true)
      f.view.discardPendingChanges()
      await vi.waitFor(() => expect(f.view.rows[0]?.['text']).toBe('persisted'))
    } finally {release?.(); f.ds.destroy()}
  })
})

describe('DataView source lifecycle', () => {
  it('isolates preview edits and source writes from an independent same-name instance', async () => {
    const preview = fixture(), formal = fixture()
    const {ds, view} = preview
    const save = vi.fn(async () => { throw Error('unexpected save') })
    Object.assign(preview.executor, {save})
    try {
      restrictPreviewDataSet(ds)
      await view.refresh()
      const snapshot = await view.previewSource()
      expect(snapshot.content).toBe('remote')
      await expect(view.adoptSource(snapshot)).rejects.toThrow('DATASET_PREVIEW')
      await expect(view.createSourceVersion()).rejects.toThrow('DATASET_PREVIEW')
      await expect(view.retrySourceWriteAttempt()).rejects.toThrow('DATASET_PREVIEW')
      view.updateEditingValue('1','text','draft')
      await expect(ds.saveRecord(view,'1')).rejects.toThrow('DATASET_PREVIEW')
      await expect(ds.saveView(view)).rejects.toThrow('DATASET_PREVIEW')
      await expect(ds.saveChanges()).rejects.toThrow('DATASET_PREVIEW')
      await expect(ds.saveChangesInPhases([{}])).rejects.toThrow('DATASET_PREVIEW')
      await expect(view.saveChanges()).rejects.toThrow('DATASET_PREVIEW')
      await expect(DataView.saveQueryViews([{view}])).rejects.toThrow('DATASET_PREVIEW')
      expect(view.getEditingPatch('1')).toEqual({text:'draft'})
      expect(save).not.toHaveBeenCalled()
      expect(preview.applied).not.toHaveBeenCalled()
      await formal.view.refresh()
      await formal.view.adoptSource(await formal.view.previewSource())
      expect(formal.applied).toHaveBeenCalledOnce()
    } finally {ds.destroy(); formal.ds.destroy()}
  })
  it('reads source history without changing edits and rejects snapshots while any same-source view is dirty', async () => {
    const f = fixture()
    let status: DataViewSourceHistoryStatus = {state: 'idle', version: null as number | null, fileName: null as string | null, message: null as string | null}
    const create = vi.fn(async (_view: DataView, hooks: {assertCurrent(): void; onAttempt(attempt: {version: number; fileName: string}): void}) => {
      hooks.assertCurrent(); hooks.onAttempt({version: 2, fileName: '2__pagedata.json'})
      status = {state: 'confirmed', version: 2, fileName: '2__pagedata.json', message: 'confirmed'}
    })
    Object.assign(f.source, {history: {list: async () => [{version: 2, label: '2__config', lastModified: null}],
      preview: async (_view: DataView, version: string | number) => `version-${version}`,
      status: () => status,
      verify: async (_view: DataView, hooks: {assertCurrent(): void}) => {hooks.assertCurrent(); return status}, create}})
    try {
      await f.other.refresh(); f.other.updateEditingValue('1', 'text', 'draft')
      expect(await f.view.listSourceVersions()).toEqual([{version: 2, label: '2__config', lastModified: null}])
      expect(await f.view.previewSourceVersion(2)).toBe('version-2')
      expect(f.other.getEditingRow('1')?.['text']).toBe('draft')
      await expect(f.view.createSourceVersion()).rejects.toThrow('DIRTY')
      expect(create).not.toHaveBeenCalled()
      f.other.discardPendingChanges()
      await f.view.createSourceVersion()
      expect(create).toHaveBeenCalledOnce()
      expect(f.view.getSourceHistoryStatus().state).toBe('confirmed')
      expect(f.view.rows).toEqual([])
    } finally {f.ds.destroy()}
  })

  it('verifies the original snapshot attempt while retaining edits made after the write', async () => {
    const f = fixture()
    let status: DataViewSourceHistoryStatus = {state: 'unknown', version: 7, fileName: '7__pagedata.json', message: 'receipt lost'}
    let release!: () => void
    const pending = new Promise<void>(resolve => {release = resolve})
    Object.assign(f.source, {history: {list: async () => [], preview: async () => '', status: () => status,
      verify: async (_view: DataView, hooks: {assertCurrent(): void}) => {
        await pending; hooks.assertCurrent()
        status = {state: 'confirmed', version: 7, fileName: '7__pagedata.json', message: 'original file verified'}
        return status
      }, create: async (_view: DataView, hooks: {assertCurrent(): void; onAttempt(attempt: {version: number; fileName: string}): void}) => {
        hooks.assertCurrent(); hooks.onAttempt({version: 8, fileName: '8__pagedata.json'})
      }}})
    try {
      await f.view.refresh()
      const verification = f.view.verifySourceHistoryAttempt()
      f.view.updateEditingValue('1', 'text', 'later draft')
      release()
      expect(await verification).toMatchObject({state: 'confirmed', version: 7, fileName: '7__pagedata.json'})
      expect(f.view.getEditingRow('1')?.['text']).toBe('later draft')
      expect(f.view.getSourceHistoryStatus().state).toBe('confirmed')
    } finally {release(); f.ds.destroy()}
  })

  it.each(['edit-undo', 'query-input', 'destroy'] as const)('rejects history snapshot after asynchronous %s before the adapter writes', async change => {
    const f = fixture(); let release!: () => void
    const pending = new Promise<void>(resolve => {release = resolve})
    const written = vi.fn()
    let status: DataViewSourceHistoryStatus = {state: 'idle', version: null as number | null, fileName: null as string | null, message: null as string | null}
    Object.assign(f.source, {history: {list: async () => [], preview: async () => '', status: () => status,
      verify: async () => status,
      create: async (_view: DataView, hooks: {assertCurrent(): void; onAttempt(attempt: {version: number; fileName: string}): void}) => {
        await pending; hooks.assertCurrent(); hooks.onAttempt({version: 1, fileName: '1__pagedata.json'}); status = {state: 'pending', version: 1, fileName: '1__pagedata.json', message: null}; written()
      }}})
    try {
      await f.other.refresh()
      const creation = f.view.createSourceVersion()
      const rejected = expect(creation).rejects.toThrow()
      if (change === 'edit-undo') {f.other.updateEditingValue('1', 'text', 'draft'); f.other.discardPendingChanges()}
      else if (change === 'query-input') f.other.queryContext = {target: 'changed'}
      else f.ds.destroy()
      release(); await rejected
      expect(written).not.toHaveBeenCalled()
    } finally {release(); f.ds.destroy()}
  })

  it('rejects a late historical preview after its source input changes', async () => {
    const f = fixture(); let release!: (value: string) => void
    const status = {state: 'idle' as const, version: null, fileName: null, message: null}
    Object.assign(f.source, {history: {list: async () => [], preview: async () => new Promise<string>(resolve => {release = resolve}),
      status: () => status, verify: async () => status, create: async (_view: DataView, hooks: {assertCurrent(): void; onAttempt(attempt: {version: number; fileName: string}): void}) => {
        hooks.assertCurrent(); hooks.onAttempt({version: 1, fileName: '1__pagedata.json'})
      }}})
    try {
      const rejected = expect(f.view.previewSourceVersion(1)).rejects.toThrow('STALE')
      f.view.queryContext = {target: 'new'}; release('old')
      await rejected
      expect(f.view.rows).toEqual([])
    } finally {f.ds.destroy()}
  })

  it('previews without changing rows or edits and only discards approved views after successful adoption', async () => {
    const f = fixture()
    try {
      await f.view.refresh(); f.view.updateEditingValue('1', 'text', 'draft')
      const snapshot = await f.view.previewSource()
      expect(snapshot).toEqual({version: 1, content: 'remote'})
      expect(f.view.hasEditingChanges()).toBe(true); expect(f.view.rows[0]?.['text']).toBe('before')
      await f.view.adoptSource(snapshot, {discardViews: [f.view]})
      expect(f.applied).toHaveBeenCalledTimes(1); expect(f.view.hasEditingChanges()).toBe(false)
      await f.view.refresh(); expect(f.view.rows[0]?.['text']).toBe('remote')
      expect(f.other.rows).toEqual([])
    } finally {f.ds.destroy()}
  })

  it.each(['read', 'changed'] as const)('preserves edits when source validation fails: %s', async reason => {
    const f = fixture()
    try {
      await f.view.refresh(); f.view.updateEditingValue('1', 'text', 'draft')
      const snapshot = await f.view.previewSource()
      if (reason === 'read') f.fail(); else f.remote('newer')
      await expect(f.view.adoptSource(snapshot, {discardViews: [f.view]})).rejects.toThrow()
      expect(f.view.hasEditingChanges()).toBe(true); expect(f.applied).not.toHaveBeenCalled()
    } finally {f.ds.destroy()}
  })

  it('rejects unapproved edits and cancellation outside the source group', async () => {
    const f = fixture(), external = fixture()
    try {
      await f.other.refresh(); f.other.updateEditingValue('1', 'text', 'other draft')
      const snapshot = await f.view.previewSource()
      await expect(f.view.adoptSource(snapshot, {discardViews: [f.view]})).rejects.toThrow('File@other')
      await expect(f.view.adoptSource(snapshot, {discardViews: [f.other, external.view]})).rejects.toThrow('IDENTITY')
      expect(f.other.hasEditingChanges()).toBe(true); expect(f.applied).not.toHaveBeenCalled()
    } finally {f.ds.destroy(); external.ds.destroy()}
  })

  it.each(['edit', 'undo', 'query', 'refresh', 'dispose', 'identity', 'added-view'] as const)('rejects asynchronous %s before discarding', async change => {
    const f = fixture()
    try {
      await f.view.refresh(); f.view.updateEditingValue('1', 'text', 'draft')
      const snapshot = await f.view.previewSource()
      let release!: () => void
      f.wait(new Promise<void>(resolve => {release = resolve}))
      const rejection = expect(f.view.adoptSource(snapshot, {discardViews: [f.view]})).rejects.toThrow()
      if (change === 'edit' || change === 'undo') {
        f.view.updateEditingValue('1', 'text', 'new draft')
        if (change === 'undo') f.view.updateEditingValue('1', 'text', 'draft')
      } else if (change === 'query') f.other.queryContext = {target: 'other'}
      else if (change === 'refresh') await f.other.refresh()
      else if (change === 'dispose') f.ds.destroy()
      else if (change === 'identity') f.view.dataTable!.resourceId = 'other'
      else f.view.createQueryView('new')
      release(); await rejection
      expect(f.applied).not.toHaveBeenCalled()
      if (change !== 'dispose') expect(f.view.hasEditingChanges()).toBe(true)
    } finally {f.ds.destroy()}
  })

  it('rejects a stale preview without touching loaded rows', async () => {
    const f = fixture()
    try {
      let release!: () => void
      f.wait(new Promise<void>(resolve => {release = resolve}))
      const rejection = expect(f.view.previewSource()).rejects.toThrow()
      f.view.queryContext = {target: 'changed'}
      release(); await rejection
      expect(f.view.rows).toEqual([])
    } finally {f.ds.destroy()}
  })

  it('requires an explicitly supported source; ordinary query executors gain no implicit capability', async () => {
    const f = fixture()
    try {
      const view = f.ds.getTable('File')!.addView('plain')
      await expect(view.previewSource()).rejects.toThrow('UNSUPPORTED')
      await expect(view.adoptSource({version: 1, content: 'remote'})).rejects.toThrow('UNSUPPORTED')
      await expect(f.view.listSourceVersions()).rejects.toThrow('UNSUPPORTED')
      await expect(f.view.previewSourceVersion(1)).rejects.toThrow('UNSUPPORTED')
      await expect(f.view.createSourceVersion()).rejects.toThrow('UNSUPPORTED')
    } finally {f.ds.destroy()}
  })
})
