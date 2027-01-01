import { describe, it, expect, vi } from 'vitest'
import { SparkData, RequestState } from '@spark-appworks/spark-data'
import type { CrudResult, DataRow } from '@spark-appworks/spark-data'

async function values(hidden?: string, remote = true) {
  const ds = SparkData.fromJson({scenarioId: 'Values', dataSetName: 'Values', tables: {
    Parent: {modelBinding: {modelId: 'P', modelName: 'Parent'},
      columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'region', type: 'string'}],
      views: {default: {autoCurrentFirst: true}}},
    Child: {columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'region', type: 'string'}],
      ...(remote ? {api: {list: {url: '/test/child', method: 'GET'}}} : {}), views: {default: {}}},
  }})
  const source = ds.getView('Parent', 'default')!
  source.bindQueryExecutor({executeQuery: async () => ({
    rows: [{id: 1, region: 'A'}, {id: 2, region: 'A'}], total: 2,
    assertIdentity: identity => {
      if (identity.scenarioId !== 'Values' || identity.metaName !== 'Parent') throw new Error('query identity mismatch')
    }, rowKey: row => row['id'],
    fieldAccess: (_key, field) => ({read: hidden === field ? 'invisible' : 'visible', write: 'allowed',
      required: false, component: 'editable', writeMode: 'editable'}),
    readFieldAccess: (_row, field) => hidden === field ? 'invisible' : 'visible',
    addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
    createChildActionState: () => 'hidden', viewActionState: () => 'hidden',
  })})
  await source.loadFromServer()
  return ds
}

const fieldCascade = {parentTable: 'Parent', parentViewId: 'default', childTable: 'Child', childViewId: 'default',
  filterBindings: [{sourceField: 'region', targetField: 'region'}]}
const selectionCascade = {...fieldCascade, filterBindings: [{targetField: 'id'}]}

describe('query cascade native values', () => {
  it('retires a filter-only result without dispatch when autoLoad is disabled', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!, source = ds.getView('Parent', 'default')!
    const list = vi.spyOn(child.crud, 'list').mockResolvedValueOnce({success: true, data: {rows: [{id: 10, region: 'A'}], total: 1}})
    try {
      ds.addCascade({...fieldCascade, autoLoad: false})
      await child.requestData()
      expect(child.rows).toHaveLength(1)
      child.setCurrentRow(child.rows[0]!)
      child.setSelectedRows(child.rows)
      source.updateEditingValue(1, 'region', 'B')
      expect(child.requestState).toBe(RequestState.Idle)
      expect([child.rows, child.total, child.currentRow, child.selectedRows]).toEqual([[], 0, null, []])
      expect(list).toHaveBeenCalledOnce()
      list.mockResolvedValueOnce({success: true, data: {rows: [{id: 20, region: 'B'}], total: 1}})
      await child.requestData()
      expect(list.mock.calls[1]?.[0]?.filter).toEqual({field: 'region', operator: 'eq', value: 'B'})
      expect(child.rows[0]?.['region']).toBe('B')
    } finally {list.mockRestore(); ds.destroy()}
  })

  it.each([{omitEmpty: true}, {emptyValueMode: 'omit'}, {emptyValueMode: 'asNull'}] as const)(
    'keeps empty selection restrictive despite scalar policy %j', async policy => {
      const ds = await values()
      const child = ds.getView('Child', 'default')!
      const list = vi.spyOn(child.crud, 'list').mockResolvedValue({success: true, data: []})
      try {
        ds.getView('Parent', 'default')!.setSelectedRows([])
        ds.addCascade({...selectionCascade, filterBindings: [{targetField: 'id', ...policy}]})
        await child.requestData()
        expect(list).not.toHaveBeenCalled()
        expect(child.requestState).toBe(RequestState.Loaded)
        expect(child.rows).toEqual([])
      } finally {list.mockRestore(); ds.destroy()}
    })

  it('treats discarding an untouched lazy child as a no-op after its parent cleared the old query baseline', async () => {
    const ds = await values()
    try {
      const child = ds.getView('Child', 'default')!
      child.resetState()
      expect(() => child.discardPendingChanges()).not.toThrow()
      expect(child.discardPendingChanges()).toBe(0)
      expect(child.requestState).toBe(RequestState.Idle)
      expect(child.rows).toEqual([])
    } finally {ds.destroy()}
  })

  it('clears the previous parent result before an automatic query and keeps it empty when that query fails', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!, source = ds.getView('Parent', 'default')!
    const list = vi.spyOn(child.crud, 'list').mockResolvedValueOnce({success: true, data: {rows: [{id: 10, region: 'A'}], total: 1}})
    try {
      ds.addCascade(fieldCascade)
      await child.requestData()
      child.setCurrentRow(child.rows[0]!); child.setSelectedRows(child.rows)
      let reject!: (error: Error) => void
      list.mockImplementationOnce(() => new Promise((_resolve, fail) => {reject = fail}))
      source.updateEditingValue(1, 'region', 'B')
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2))
      const pending = {rows: [...child.rows], total: child.total, current: child.currentRow, selected: [...child.selectedRows]}
      reject(new Error('upstream unavailable'))
      await vi.waitFor(() => expect(child.requestState).toBe(RequestState.Failed))
      expect(pending).toEqual({rows: [], total: 0, current: null, selected: []})
      expect(child.rows).toEqual([])
      expect(child.loadingError?.message).toBe('upstream unavailable')
      list.mockResolvedValueOnce({success: true, data: {rows: [{id: 20, region: 'B'}], total: 1}})
      await child.refresh()
      expect(child.rows.map(row => row['region'])).toEqual(['B'])
      expect(child.loadingError).toBeNull()
    } finally {list.mockRestore(); ds.destroy()}
  })

  it('resolves the edited field value without collecting parent rows', async () => {
    const ds = await values()
    try {
      ds.getView('Parent', 'default')!.updateEditingValue(1, 'region', 'B')
      expect(ds.resolveCascadeFilter(fieldCascade)).toEqual({field: 'region', operator: 'eq', value: 'B'})
    } finally { ds.destroy() }
  })

  it('resolves selected primary-key arrays including an explicit empty selection', async () => {
    const ds = await values()
    try {
      const source = ds.getView('Parent', 'default')!
      source.setSelectedRows(source.rows)
      expect(ds.resolveCascadeFilter(selectionCascade)).toEqual({field: 'id', operator: 'in', value: [1, 2]})
      source.setSelectedRows([])
      expect(ds.resolveCascadeFilter(selectionCascade)).toEqual({field: 'id', operator: 'in', value: []})
    } finally { ds.destroy() }
  })

  it('does not dispatch a selection cascade from an automatic first row', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!
    const source = ds.getView('Parent', 'default')!
    const list = vi.spyOn(child.crud, 'list').mockResolvedValue({success: true, data: []})
    try {
      ds.addCascade(selectionCascade)
      expect(source.selectedRows.map(row => row['id'])).toEqual([1])
      expect(source.selectionExplicit).toBe(false)
      await child.requestData()
      expect(list).not.toHaveBeenCalled()
      expect(child.rows).toEqual([])
      source.setSelectedRows([source.rows[1]!])
      await vi.waitFor(() => expect(list).toHaveBeenCalledOnce())
      expect(list.mock.calls[0]?.[0]?.filter).toEqual({field: 'id', operator: 'in', value: [2]})
    } finally {list.mockRestore(); ds.destroy()}
  })

  it('allows an explicitly declared automatic first row to feed a selection cascade', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!
    const source = ds.getView('Parent', 'default')!
    const list = vi.spyOn(child.crud, 'list').mockResolvedValue({success: true, data: []})
    try {
      source.configure({autoSelectFirst: true})
      ds.addCascade(selectionCascade)
      await child.requestData()
      expect(list).toHaveBeenCalledOnce()
      expect(list.mock.calls[0]?.[0]?.filter).toEqual({field: 'id', operator: 'in', value: [1]})
    } finally {list.mockRestore(); ds.destroy()}
  })

  it('rejects unreadable input and obsolete row dependency configurations', async () => {
    const ds = await values('region')
    try {
      expect(() => ds.resolveCascadeFilter(fieldCascade)).toThrow('DATA_VIEW_VALUE_READ')
      for (const dependencyType of ['currentRow', 'selectedRows', 'allRows', 'pagedRows']) {
        const obsoleteCascade = {...fieldCascade, dependencyType}
        expect(() => ds.addCascade(obsoleteCascade)).toThrow('QUERY_CASCADE_CONFIG')
        expect(() => SparkData.fromJson({...ds.toJson(), viewCascades: [obsoleteCascade]})).toThrow('viewCascades')
      }
      expect(ds.viewCascades).toBeUndefined()
    } finally { ds.destroy() }
  })

  it('does not requery on equal pointer or selection changes but does on an edited value', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!
    const list = vi.spyOn(child.crud, 'list').mockResolvedValue({success: true, data: []})
    try {
      ds.addCascade(fieldCascade)
      await child.requestData()
      expect(list).toHaveBeenCalledOnce()
      const source = ds.getView('Parent', 'default')!
      source.setCurrentRow(source.rows[1]!)
      source.setSelectedRows(source.rows)
      await Promise.resolve()
      expect(list).toHaveBeenCalledOnce()
      source.updateEditingValue(2, 'region', 'B')
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2))
      expect(list.mock.calls[1]?.[0]?.filter).toEqual({field: 'region', operator: 'eq', value: 'B'})
    } finally { list.mockRestore(); ds.destroy() }
  })

  it('queries array values, resolves an empty array to no rows without a request, and ignores unrelated pointer changes', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!
    const list = vi.spyOn(child.crud, 'list').mockResolvedValue({success: true, data: []})
    try {
      ds.addCascade(selectionCascade)
      const source = ds.getView('Parent', 'default')!
      source.setSelectedRows(source.rows)
      await vi.waitFor(() => expect(list).toHaveBeenCalledOnce())
      expect(list.mock.calls[0]?.[0]?.filter).toEqual({field: 'id', operator: 'in', value: [1, 2]})
      source.setCurrentRow(source.rows[1]!)
      await Promise.resolve()
      expect(list).toHaveBeenCalledOnce()
      source.setSelectedRows([])
      await vi.waitFor(() => expect(child.requestState).toBe(RequestState.Loaded))
      expect(list).toHaveBeenCalledOnce()
      expect(child.rows).toEqual([])
    } finally { list.mockRestore(); ds.destroy() }
  })

  it('merges all input constraints and the child filter for static results', async () => {
    const ds = await values(undefined, false)
    try {
      ds.getTable('Child')!.rows = [{id: 1, region: 'A'}, {id: 2, region: 'A'}, {id: 3, region: 'B'}]
      ds.getView('Parent', 'default')!.setSelectedRows(ds.getView('Parent', 'default')!.rows)
      ds.addCascade({...fieldCascade, autoLoad: false})
      ds.addCascade({...selectionCascade, autoLoad: false})
      const child = ds.getView('Child', 'default')!
      child.configure({filterExpression: {field: 'id', operator: 'gte', value: 2}})
      await child.requestData()
      expect(child.rows).toMatchObject([{id: 2, region: 'A'}])
      ds.getView('Parent', 'default')!.updateEditingValue(1, 'region', 'B')
      await child.refresh()
      expect(child.rows).toEqual([])
    } finally { ds.destroy() }
  })

  it('reads every input again after waiting for another parent query', async () => {
    const ds = await values()
    const slow = ds.getTable('Parent')!.addView('slow')
    slow.configure({autoCurrentFirst: true})
    let finish: (() => void) | undefined
    const gate = new Promise<void>(resolve => {finish = resolve})
    const query = vi.fn(async () => {
      await gate
      return {
        rows: [{id: 9, region: 'X'}], total: 1,
        assertIdentity: () => {}, rowKey: (row: DataRow) => row['id'],
        fieldAccess: () => ({read: 'visible' as const, write: 'denied' as const,
          required: false, component: 'readonly' as const, writeMode: 'readonly' as const}),
        readFieldAccess: () => 'visible' as const,
        addActionState: () => 'hidden' as const, editActionState: () => 'hidden' as const,
        deleteActionState: () => 'hidden' as const, createChildActionState: () => 'hidden' as const,
        viewActionState: () => 'hidden' as const,
      }
    })
    slow.bindQueryExecutor({executeQuery: query})
    const child = ds.getView('Child', 'default')!
    const list = vi.spyOn(child.crud, 'list').mockResolvedValue({success: true, data: []})
    try {
      ds.addCascade(fieldCascade)
      ds.addCascade({...selectionCascade, parentViewId: 'slow', filterBindings: [{sourceField: 'id', targetField: 'id'}]})
      const pending = child.requestData()
      await vi.waitFor(() => expect(query).toHaveBeenCalledOnce())
      ds.getView('Parent', 'default')!.updateEditingValue(1, 'region', 'B')
      finish?.()
      await pending
      expect(list).toHaveBeenCalledOnce()
      expect(list.mock.calls[0]?.[0]?.filter).toEqual({logic: 'and', filters: [
        {field: 'region', operator: 'eq', value: 'B'}, {field: 'id', operator: 'eq', value: 9},
      ]})
    } finally { finish?.(); list.mockRestore(); ds.destroy() }
  })

  it('keeps the newest input result when earlier responses arrive last', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!
    let first: ((result: CrudResult<DataRow[]>) => void) | undefined
    let second: ((result: CrudResult<DataRow[]>) => void) | undefined
    const list = vi.spyOn(child.crud, 'list')
      .mockReturnValueOnce(new Promise(resolve => {first = resolve}))
      .mockReturnValueOnce(new Promise(resolve => {second = resolve}))
    try {
      ds.addCascade(fieldCascade)
      const source = ds.getView('Parent', 'default')!
      source.updateEditingValue(1, 'region', 'B')
      await vi.waitFor(() => expect(list).toHaveBeenCalledOnce())
      source.updateEditingValue(1, 'region', 'C')
      await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2))
      second?.({success: true, data: [{id: 2, region: 'C'}]})
      await vi.waitFor(() => expect(child.rows[0]?.['region']).toBe('C'))
      first?.({success: true, data: [{id: 1, region: 'B'}]})
      await Promise.resolve(); await Promise.resolve()
      expect(child.rows[0]?.['region']).toBe('C')
    } finally { list.mockRestore(); ds.destroy() }
  })

  it('invalidates a pending response when its input becomes unavailable', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!
    let finish: ((result: CrudResult<DataRow[]>) => void) | undefined
    const list = vi.spyOn(child.crud, 'list').mockReturnValue(new Promise(resolve => {finish = resolve}))
    try {
      ds.addCascade(fieldCascade)
      const source = ds.getView('Parent', 'default')!
      source.updateEditingValue(1, 'region', 'B')
      await vi.waitFor(() => expect(list).toHaveBeenCalledOnce())
      source.setCurrentRow(null)
      finish?.({success: true, data: [{id: 1, region: 'B'}]})
      await Promise.resolve(); await Promise.resolve()
      expect(child.rows).toEqual([])
      expect(child.requestState).toBe(RequestState.Idle)
    } finally { list.mockRestore(); ds.destroy() }
  })

  it('does not create a child row when the parent cascade value cannot be read', async () => {
    const ds = SparkData.fromJson({scenarioId: 'Values', dataSetName: 'Values', tables: {
      Parent: {modelBinding: {modelId: 'P', modelName: 'Parent'},
        columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'region', type: 'string'}],
        views: {default: {autoCurrentFirst: true}}},
      Child: {modelBinding: {modelId: 'C', modelName: 'Child'},
        columns: [{name: 'id', type: 'number', isPrimaryKey: true}, {name: 'region', type: 'string'}],
        views: {default: {}}},
    }})
    const source = ds.getView('Parent', 'default')!
    source.bindQueryExecutor({executeQuery: async () => ({
      rows: [{id: 1, region: 'A'}], total: 1, rowKey: row => row['id'],
      assertIdentity: identity => {
        if (identity.scenarioId !== 'Values' || identity.metaName !== 'Parent') throw new Error('query identity mismatch')
      },
      fieldAccess: (_key, field) => ({read: field === 'region' ? 'invisible' : 'visible', write: 'allowed',
        required: false, component: 'editable', writeMode: 'editable'}),
      readFieldAccess: (_row, field) => field === 'region' ? 'invisible' : 'visible',
      addActionState: () => 'hidden', editActionState: () => 'hidden', deleteActionState: () => 'hidden',
      createChildActionState: () => 'hidden', viewActionState: () => 'hidden',
    })})
    await source.loadFromServer()
    const child = ds.getView('Child', 'default')!
    child.bindQueryExecutor({executeQuery: async () => ({
      rows: [], total: 0, rowKey: row => row['id'],
      assertIdentity: identity => {
        if (identity.scenarioId !== 'Values' || identity.metaName !== 'Child') throw new Error('query identity mismatch')
      },
      prepareNewRow: row => ({...row, id: 10}),
      addActionState: () => 'enabled', editActionState: () => 'enabled', deleteActionState: () => 'enabled',
      createChildActionState: () => 'hidden', viewActionState: () => 'enabled',
      fieldAccess: () => ({read: 'visible', write: 'allowed', required: false, component: 'editable', writeMode: 'editable'}),
      readFieldAccess: () => 'visible',
    })})
    try {
      ds.addCascade({...fieldCascade, autoLoad: false})
      await child.loadFromServer()
      await expect(child.addRow({})).rejects.toThrow('DATA_VIEW_VALUE_READ')
      expect(child.rows).toEqual([])
    } finally { ds.destroy() }
  })

  it('preserves unsaved child edits when a parent value requests replacement', async () => {
    const ds = await values()
    const child = ds.getView('Child', 'default')!
    const list = vi.spyOn(child.crud, 'list').mockResolvedValue({success: true, data: [{id: 1, region: 'A'}]})
    try {
      ds.addCascade(fieldCascade)
      await child.requestData()
      child.updateEditingValue(1, 'region', 'draft')
      ds.getView('Parent', 'default')!.updateEditingValue(1, 'region', 'B')
      await vi.waitFor(() => expect(child.loadingError?.message).toContain('DATA_VIEW_UNSAVED_CHANGES'))
      expect(list).toHaveBeenCalledOnce()
      expect(child.getEditingPatch(1)).toEqual({region: 'draft'})
      expect(child.rows[0]?.['region']).toBe('A')
      expect(child.requestState).toBe(RequestState.Loaded)
    } finally { list.mockRestore(); ds.destroy() }
  })
})
