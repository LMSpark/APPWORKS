import { describe, expect, it, vi } from 'vitest'
import { DataSet, DataSetSavePreflightError } from '../../../dataset/dataset'
import { DataView } from '../../../data-view/data-view'
import type { DataRow } from '../../../types'
import { DataValidator } from '../../../validation/validation'
import { query, resourceOwners } from './query-save.fixture'

describe('formal query-save column validation', () => {
  it('preserves absent request policies so sources can apply their defaults', async () => {
    const f = await resourceOwners()
    try {
      f.items.updateEditingValue('1', 'title', 'Submitted')
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      const config = f.database.save.mock.calls[0]?.[0].changes[0]?.tableConfig
      expect(config).toBeDefined()
      expect(Object.hasOwn(config!, 'api')).toBe(false)
      expect(Object.hasOwn(config!, 'crudConfig')).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it.each(['not-array', 'not-string', 'sparse-outer', 'sparse-inner'] as const)('rejects malformed changedFields (%s) before accepting any sibling context', async fault => {
    const f = await resourceOwners(), persist = f.database.save.getMockImplementation()!
    let pending = false, verifies = 0
    let contexts: unknown[] = [], accepted: Awaited<ReturnType<typeof persist>> = []
    f.database.hasUnconfirmedSave.mockImplementation(() => pending)
    f.database.save.mockImplementation(async command => {
      if (!pending) {
        contexts = command.changes.map(change => change.context)
        accepted = await persist(command); pending = true
        const invalid = accepted.map(receipt => ({...receipt}))
        Reflect.set(invalid[1]!, 'changedFields', fault === 'not-array' ? [42] : fault === 'not-string' ? [['title', 42]]
          : fault === 'sparse-outer' ? new Array<string[]>(1) : [new Array<string>(1)])
        return invalid
      }
      verifies++
      command.changes.forEach((change, index) => expect(change.context).toBe(contexts[index]))
      pending = false
      return accepted
    })
    try {
      f.items.updateEditingValue('1', 'title', 'Item submitted'); f.orders.updateEditingValue('1', 'title', 'Order submitted')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_RECEIPT')
      expect(f.items.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(f.orders.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(f.items.hasUnconfirmedSave).toBe(true); expect(f.orders.hasUnconfirmedSave).toBe(true)
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(verifies).toBe(1)
      expect(f.batches).toEqual([['Items', 'Orders']])
    } finally {f.dataSet.destroy()}
  })

  it('does not probe a released source after successful acceptance or leave sibling views mutating', async () => {
    const f = await resourceOwners()
    let released = false, releasedProbes = 0
    Object.assign(f.database, {acknowledgeSave: () => {released = true; return undefined}})
    f.database.hasUnconfirmedSave.mockImplementation(() => {
      if (released) { releasedProbes++; throw new Error('accepted context released') }
      return false
    })
    try {
      f.items.updateEditingValue('1', 'title', 'Item submitted'); f.orders.updateEditingValue('1', 'title', 'Order submitted')
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(releasedProbes).toBe(0)
      expect(f.items.mutating).toBe(false); expect(f.orders.mutating).toBe(false)
      expect(f.items.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.orders.dirtyTracking.hasPendingChanges()).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it('retains each failed batch capture and ends mutating even when the source pending probe throws', async () => {
    const f = await resourceOwners(), persist = f.database.save.getMockImplementation()!
    let probeBroken = false
    f.database.hasUnconfirmedSave.mockImplementation(() => {
      if (probeBroken) throw new Error('pending probe failed')
      return false
    })
    f.database.save.mockImplementation(async command => {
      const receipts = await persist(command); probeBroken = true
      return receipts.slice(0, 1)
    })
    try {
      f.items.updateEditingValue('1', 'title', 'Item submitted'); f.orders.updateEditingValue('1', 'title', 'Order submitted')
      const failure: unknown = await f.dataSet.saveChanges().catch((error: unknown) => error)
      if (!(failure instanceof Error)) throw new Error('invalid receipt must fail')
      expect(failure.message).toContain('DATA_VIEW_SAVE_RECEIPT')
      expect(f.items.mutating).toBe(false); expect(f.orders.mutating).toBe(false)
      expect(f.items.hasUnconfirmedSaveFor(['1'], failure)).toBe(true)
      expect(f.orders.hasUnconfirmedSaveFor(['1'], failure)).toBe(true)
      await expect(f.dataSet.saveChanges()).rejects.toBe(failure)
      expect(f.database.save).toHaveBeenCalledOnce()
    } finally {f.dataSet.destroy()}
  })

  it('does not certify an existing unknown batch as not dispatched when recovery options fail preflight', async () => {
    const f = await resourceOwners(undefined, true)
    f.orderOwner.save.mockImplementation(async () => {throw new Error('receipt lost')})
    f.orderOwner.hasUnconfirmedSave.mockReturnValue(true)
    try {
      f.orders.updateEditingValue('1', 'title', 'Submitted')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('receipt lost')
      expect(f.orders.hasUnconfirmedSave).toBe(true)
      const error = await f.dataSet.saveChanges({mode: 'transaction'}).catch((cause: unknown) => cause)
      expect(error).toBeInstanceOf(Error);expect(error).not.toBeInstanceOf(DataSetSavePreflightError)
      expect(f.orders.hasUnconfirmedSave).toBe(true);expect(f.orderOwner.save).toHaveBeenCalledTimes(1)
    } finally {f.dataSet.destroy()}
  })
  it.each(['save', 'cancel'] as const)('recovers only an unknown source, then allows the undispatched draft to %s', async action => {
    const f = await resourceOwners(undefined, true), persist = f.orderOwner.save.getMockImplementation()!
    let receipt: Awaited<ReturnType<typeof persist>> | undefined
    f.orderOwner.save.mockImplementation(async command => {
      if (receipt) {const result = receipt; receipt = undefined; return result}
      receipt = await persist(command); throw new Error('receipt lost')
    })
    f.orderOwner.hasUnconfirmedSave.mockImplementation(() => receipt !== undefined)
    try {
      for (const view of [f.items, f.orders, f.file]) view.updateEditingValue('1', 'title', 'Submitted')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('receipt lost')
      expect([f.items.hasUnconfirmedSave, f.orders.hasUnconfirmedSave, f.file.hasUnconfirmedSave]).toEqual([false, true, false])
      f.orders.updateEditingValue('1', 'title', 'Later')
      expect(await f.dataSet.saveChanges()).toMatchObject({success: true, data: {savedCount: 1}})
      expect(f.batches).toEqual([['Items'], ['Orders']])
      expect(f.fileOwner.save).not.toHaveBeenCalled()
      expect(f.orders.getEditingRow('1')?.['title']).toBe('Later')
      expect(f.orders.hasUnconfirmedSave).toBe(false)
      if (action === 'cancel') f.file.discardPendingChanges()
      else expect((await f.dataSet.saveChanges({views: [{tableName: 'File', viewId: 'default'}]})).success).toBe(true)
      expect(f.stored.get('File')?.[0]?.title).toBe(action === 'cancel' ? 'Before' : 'Submitted')
      expect(f.database.save).toHaveBeenCalledOnce()
      expect(f.orders.getEditingRow('1')?.['title']).toBe('Later')
    } finally {f.dataSet.destroy()}
  })

  it.each(['replace', 'nested'] as const)('captures request configuration before awaiting another source: %s', async mode => {
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve}), f = await resourceOwners(() => gate)
    try {
      const transformRequest = (data: unknown) => data, transformResponse = (data: unknown) => data
      const endpoint = {url: '/original', headers: {'x-test': 'original'}, params: {values: ['original']}}
      const policy = {timeout: 1000, transformRequest, transformResponse}, table = f.file.dataTable!
      table.api = {update: endpoint}; table.crudConfig = policy
      f.items.updateEditingValue('1', 'title', 'Item submitted')
      f.file.updateEditingValue('1', 'title', 'File submitted')
      const pending = f.dataSet.saveChanges()
      await vi.waitFor(() => expect(f.database.save).toHaveBeenCalledTimes(1))
      if (mode === 'replace') {
        table.api = {update: {url: '/later', headers: {'x-test': 'later'}, params: {values: ['later']}}}
        table.crudConfig = {timeout: 2000}
      } else {
        endpoint.url = '/later'; endpoint.headers['x-test'] = 'later'; endpoint.params.values[0] = 'later'
        policy.timeout = 2000
      }
      release()
      expect((await pending).success).toBe(true)
      const config = f.fileOwner.save.mock.calls[0]?.[0].changes[0]?.tableConfig
      expect(config).toEqual({api: {update: {url: '/original', headers: {'x-test': 'original'}, params: {values: ['original']}}},
        crudConfig: {timeout: 1000, transformRequest, transformResponse}})
      expect(config?.crudConfig?.transformRequest).toBe(transformRequest)
      expect(config?.crudConfig?.transformResponse).toBe(transformResponse)
      f.file.updateEditingValue('1', 'title', 'Next submission')
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(f.fileOwner.save.mock.calls[1]?.[0].changes[0]?.tableConfig).toMatchObject({
        api: {update: {url: '/later', headers: {'x-test': 'later'}, params: {values: ['later']}}}, crudConfig: {timeout: 2000}})
    } finally {release(); f.dataSet.destroy()}
  })

  it.each([false, true])('keeps an undispatched file’s own error when a middle owner fails (previous failure: %s)', async previousFailure => {
    const f = await resourceOwners(undefined, true), failure = new Error('order receipt unknown')
    const fileError = previousFailure ? new Error('file write rejected') : null
    try {
      if (fileError) {
        f.file.updateEditingValue('1', 'title', 'Earlier file edit')
        f.fileOwner.save.mockRejectedValueOnce(fileError)
        await expect(f.dataSet.saveChanges()).rejects.toBe(fileError)
        expect(f.file.mutatingError).toBe(fileError)
      }
      f.orderOwner.save.mockRejectedValueOnce(failure)
      f.orderOwner.hasUnconfirmedSave.mockReturnValue(true)
      for (const view of [f.items, f.orders, f.file]) view.updateEditingValue('1', 'title', 'Submitted')
      await expect(f.dataSet.saveChanges()).rejects.toBe(failure)
      expect(f.database.save).toHaveBeenCalledTimes(1)
      expect(f.orderOwner.save).toHaveBeenCalledTimes(1)
      expect(f.fileOwner.save).toHaveBeenCalledTimes(previousFailure ? 1 : 0)
      expect(f.items.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.items.mutatingError).toBeNull()
      expect(f.stored.get('Items')).toEqual([{id: '1', title: 'Submitted'}])
      for (const view of [f.orders, f.file]) {
        expect(view.dirtyTracking.hasPendingChanges()).toBe(true)
        expect(view.mutating).toBe(false)
      }
      expect(f.orders.hasUnconfirmedSave).toBe(true)
      expect(f.orders.mutatingError).toBe(failure)
      expect(f.file.hasUnconfirmedSave).toBe(false)
      expect(f.file.mutatingError).toBe(fileError)
      expect(f.stored.get('File')).toEqual([{id: '1', title: 'Before'}])
      // A rejected batch has no aggregate success result; the owner must verify an unknown receipt before retrying.
    } finally {f.dataSet.destroy()}
  })

  it('captures all sources before dispatch, batches the same owner and retains later edits for the next submission', async () => {
    let release!: () => void
    const gate = new Promise<void>(resolve => {release = resolve})
    const f = await resourceOwners(() => gate)
    try {
      f.items.updateEditingValue('1', 'title', 'Item submitted')
      f.orders.updateEditingValue('1', 'title', 'Order submitted')
      f.file.updateEditingValue('1', 'title', 'File submitted')
      const pending = f.dataSet.saveChanges()
      await vi.waitFor(() => expect(f.file.mutating).toBe(true))
      expect(() => f.file.discardPendingChanges()).toThrow('DATA_VIEW_DISCARD_BUSY')
      f.file.updateEditingValue('1', 'title', 'File later')
      release()
      expect(await pending).toMatchObject({success: true, data: {savedCount: 3, failedCount: 0}})
      expect(f.batches).toEqual([['Items', 'Orders'], ['File']])
      expect(f.stored.get('File')).toEqual([{id: '1', title: 'File submitted'}])
      expect(f.file.getEditingRow('1')?.['title']).toBe('File later')
      expect(await f.dataSet.saveChanges()).toMatchObject({success: true, data: {savedCount: 1}})
      expect(f.stored.get('File')).toEqual([{id: '1', title: 'File later'}])
      expect(f.batches).toEqual([['Items', 'Orders'], ['File'], ['File']])
    } finally {release(); f.dataSet.destroy()}
  })

  it('preflights invalid file changes before submitting a valid database source', async () => {
    const f = await resourceOwners()
    try {
      f.items.updateEditingValue('1', 'title', 'Item submitted')
      f.file.updateEditingValue('1', 'title', '')
      await expect(f.dataSet.saveChanges()).rejects.toThrow('File@default.title')
      expect(f.batches).toEqual([])
      expect(f.stored.get('Items')).toEqual([{id: '1', title: 'Before'}])
      expect(f.items.getEditingPatch('1')).toEqual({title: 'Item submitted'})
      expect(f.file.getEditingPatch('1')).toEqual({title: ''})
    } finally {f.dataSet.destroy()}
  })

  it('rejects same-scenario views from different running instances before dispatching either owner', async () => {
    const first = await resourceOwners(), second = await resourceOwners()
    try {
      await first.items.editRowById('1', {title: 'Item submitted'})
      await second.file.editRowById('1', {title: 'File submitted'})
      await expect(DataView.saveQueryViews([{view: first.items}, {view: second.file}])).rejects.toThrow('DATA_VIEW_SAVE_OWNER')
      expect(first.batches).toEqual([]); expect(second.batches).toEqual([])
      expect(first.items.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(second.file.dirtyTracking.hasPendingChanges()).toBe(true)
    } finally {first.dataSet.destroy(); second.dataSet.destroy()}
  })

  it.each([false, true])('only submits an explicit undefined when the query owner declares clearing: %s', async clear => {
    const dataSet = DataSet.fromJson({scenarioId: 'SPACE', dataSetName: 'test', tables: {File: {
      resourceType: 'file', resourceId: 'config', columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'text', type: 'string'}], views: {default: {commitMode: 'staged'}},
    }}})
    try {
      const view = dataSet.getView('File')!
      const context = {...query('File', [{id: '1', text: 'before'}]), ...(clear ? {undefinedChanges: 'clear' as const} : {})}
      const save = vi.fn(async (command: Parameters<NonNullable<Parameters<DataView['bindQueryExecutor']>[0]['save']>>[0]) => {
        const changed = command.changes[0]!.changes.changed!
        expect(Object.hasOwn(changed[0]!, 'text')).toBe(true)
        expect(changed[0]?.['text']).toBeUndefined()
        return [{metaName: 'File', added: [], deleted: [], changed, changedFields: [['text']], context: {...context, rows: [{id: '1'}]}}]
      })
      view.bindQueryExecutor({executeQuery: async () => context, save}, {resource: {resourceType: 'file', resourceId: 'config'}})
      await view.refresh(); view.updateEditingValue('1', 'text', undefined)
      expect((await dataSet.saveChanges()).success).toBe(true)
      expect(save).toHaveBeenCalledTimes(clear ? 1 : 0)
      if (clear) expect(view.rows[0]?.['text']).toBeUndefined()
      else {await view.refresh(); expect(view.rows[0]?.['text']).toBe('before')}
    } finally {dataSet.destroy()}
  })

  it('validates results before acceptance and ignores a superseded asynchronous validation', async () => {
    const ds=DataSet.fromJson({scenarioId:'SPACE',dataSetName:'Acceptance',tables:{Items:{
      modelBinding:{modelId:'M',modelName:'Items'},columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{autoLoad:false}}}}})
    try {
      const view=ds.getView('Items')!, execute=vi.fn(async()=>query('Items',[{id:'first'}]))
      view.bindQueryExecutor({executeQuery:execute});await view.refresh()
      let release!:()=>void
      const pending=new Promise<void>(resolve=>{release=resolve})
      execute.mockImplementation(async()=>query('Items',[{id:'second'}]))
      view.validateQueryResult=async result=>{if(result.rows[0]?.['id']==='second'){await pending;throw new Error('obsolete validation')}}
      const old=view.refresh();await Promise.resolve();await Promise.resolve()
      execute.mockImplementation(async()=>query('Items',[{id:'third'}]))
      await view.refresh();release();await old
      expect(view.rows[0]?.['id']).toBe('third');expect(view.loadingError).toBeNull()
      view.validateQueryResult=()=>{throw new Error('invalid result')}
      await view.refresh()
      expect(view.loadingError?.message).toBe('invalid result');expect(view.rows[0]?.['id']).toBe('third')
      expect(view.toJson()).not.toHaveProperty('validateQueryResult')
      ds.destroy();expect(view.validateQueryResult).toBeUndefined()
    } finally {ds.destroy()}
  })
  it('saves explicitly bound file resources through the same DataSet change pipeline without a backend model', async () => {
    const dataSet = DataSet.fromJson({scenarioId: 'SPACE', dataSetName: 'files', tables: {
      File: {tableName: 'File', resourceType: 'file', resourceId: 'pagedata.json',
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'text', type: 'string'}], views: {default: {commitMode: 'staged'}}},
    }})
    try {
      const view = dataSet.getView('File')!
      const context = query('File', [{id: '1', text: 'before'}])
      const save = vi.fn(async (command: Parameters<NonNullable<Parameters<DataView['bindQueryExecutor']>[0]['save']>>[0]) => {
        expect(command.changes[0]?.identity).toMatchObject({scenarioId: 'SPACE', metaName: 'File',
          resource: {resourceType: 'file', resourceId: 'pagedata.json'}})
        const changed = command.changes[0]!.changes.changed!
        return [{metaName: 'File', added: [], deleted: [], changed, changedFields: [['text']], context: query('File', changed)}]
      })
      view.bindQueryExecutor({executeQuery: async () => context, save}, {
        resource: {resourceType: 'file', resourceId: 'pagedata.json'}, initialResult: context,
      })
      expect(view.dataTable?.modelBinding).toBeUndefined()
      expect(view.rows[0]?.['text']).toBe('before')
      view.updateEditingValue('1', 'text', 'after')
      const saved = await dataSet.saveChanges()
      expect(saved.success).toBe(true)
      expect(save).toHaveBeenCalledTimes(1)
      expect(view.rows[0]?.['text']).toBe('after')
      expect(view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()).toBe(false)
      await dataSet.saveChanges()
      expect(save).toHaveBeenCalledTimes(1)
    } finally {dataSet.destroy()}
  })

  it('does not infer resource save binding from metadata or permit changed resource identities', async () => {
    const dataSet = DataSet.fromJson({scenarioId: 'SPACE', dataSetName: 'files', tables: {
      File: {tableName: 'File', resourceType: 'file', resourceId: 'pagedata.json',
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'text', type: 'string'}], views: {default: {}}},
    }})
    try {
      const view = dataSet.getView('File')!, context = query('File', [{id: '1', text: 'before'}])
      const save = vi.fn(async () => {throw new Error('must not write')})
      const executor = {executeQuery: async () => context, save}
      expect(() => view.bindQueryExecutor(executor)).toThrow('DATA_VIEW_QUERY_IDENTITY')
      view.bindQueryExecutor(executor, {resource: {resourceType: 'file', resourceId: 'pagedata.json'}, initialResult: context})
      view.updateEditingValue('1', 'text', 'after')
      view.dataTable!.resourceId = 'other.json'
      await expect(dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_QUERY_IDENTITY')
      expect(save).not.toHaveBeenCalled()
    } finally {dataSet.destroy()}
  })

  it('rejects mixed model/resource identity and a wrong initial result before binding, then allows the valid owner', async () => {
    const dataSet = DataSet.fromJson({scenarioId: 'SPACE', dataSetName: 'files', tables: {
      Mixed: {tableName: 'Mixed', resourceType: 'file', resourceId: 'pagedata.json',
        modelBinding: {modelId: 'MODEL', modelName: 'Mixed'}, columns: [], views: {default: {}}},
      File: {tableName: 'File', resourceType: 'file', resourceId: 'pagedata.json',
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'text', type: 'string'}], views: {default: {}}},
    }})
    try {
      const view = dataSet.getView('File')!, context = query('File', [{id: '1', text: 'before'}])
      const executor = {executeQuery: vi.fn(async () => context)}
      const resource = {resourceType: 'file', resourceId: 'pagedata.json'}
      expect(() => dataSet.getView('Mixed')!.bindQueryExecutor(executor, {resource})).toThrow('DATA_VIEW_QUERY_IDENTITY')
      expect(() => view.bindQueryExecutor(executor, {resource, initialResult: query('Other', [])})).toThrow('identity mismatch')
      expect(view.rows).toEqual([])
      view.bindQueryExecutor(executor, {resource, initialResult: context})
      expect(view.rows[0]?.['text']).toBe('before')
      expect(executor.executeQuery).not.toHaveBeenCalled()
      expect(() => view.bindQueryExecutor(executor, {resource: {resourceId: 'pagedata.json', resourceType: 'file'}})).not.toThrow()
      expect(() => view.bindQueryExecutor(executor, {resource, initialResult: context})).toThrow('DATA_VIEW_QUERY_IDENTITY')
      const derived = view.createQueryView('derived')
      expect(derived.rows).toEqual([])
      expect((await derived.loadFromServer()).success).toBe(true)
      expect(derived.rows[0]?.['text']).toBe('before')
      expect(await view.queryOptionRows({fields: ['id', 'text']})).toEqual([{id: '1', text: 'before'}])
      expect(view.rows[0]?.['text']).toBe('before')
    } finally {dataSet.destroy()}
  })

  it('keeps the old whole-row callback in validate while column-only validation omits it', () => {
    const callback = vi.fn(() => [{ field: 'title', message: 'whole row', code: 'CUSTOM' }])
    const validator = new DataValidator({ columns: [{ name: 'title', type: 'string', required: true }], validate: callback })
    expect(validator.validateColumns({ title: 'Good' }).valid).toBe(true)
    expect(callback).not.toHaveBeenCalled()
    expect(validator.validate({ title: 'Good' }).errors.map(error => error.code)).toEqual(['CUSTOM'])
    expect(callback).toHaveBeenCalledTimes(1)
  })

  it('rejects a changed invalid configured field before the query save owner', async () => {
    const dataSet = DataSet.fromJson({ scenarioId: 'SPACE', dataSetName: 'SPACE', tables: {
      Orders: { tableName: 'Orders', modelBinding: { modelId: 'ORDER', modelName: 'Orders' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true },
          { name: 'title', type: 'string', required: true, minLength: 2 }], views: { default: {} } },
    } })
    const view = dataSet.getView('Orders')!
    const save = vi.fn(async () => { throw new Error('owner was called') })
    view.bindQueryExecutor({ executeQuery: async () => query('Orders', [{ id: '1', title: 'Before' }]), save })
    await view.loadFromServer()
    view.commitMode = 'staged'
    expect(await view.editRowById('1', { title: '' })).toBe(true)
    await expect(view.saveChanges()).rejects.toThrow('title')
    expect(save).not.toHaveBeenCalled()
    expect(view.rows[0]?.['title']).toBe('')
    dataSet.destroy()
  })

  it('preflights all selected views before applying a valid draft in another model', async () => {
    const dataSet = DataSet.fromJson({ scenarioId: 'SPACE', dataSetName: 'SPACE', tables: {
      Items: { tableName: 'Items', modelBinding: { modelId: 'ITEM', modelName: 'Items' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true }, { name: 'title', type: 'string', required: true }],
        views: { default: {} } },
      Orders: { tableName: 'Orders', modelBinding: { modelId: 'ORDER', modelName: 'Orders' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true }, { name: 'title', type: 'string', required: true }],
        views: { default: {} } },
    } })
    const items = dataSet.getView('Items')!
    const orders = dataSet.getView('Orders')!
    const save = vi.fn(async () => { throw new Error('owner was called') })
    const executor = { executeQuery: async (view: typeof items) => query(view.tableName, [{ id: '1', title: 'Before' }]), save }
    items.bindQueryExecutor(executor)
    orders.bindQueryExecutor(executor)
    await items.loadFromServer()
    await orders.loadFromServer()
    items.updateEditingValue('1', 'title', 'Valid')
    orders.updateEditingValue('1', 'title', '')
    await expect(dataSet.saveChanges()).rejects.toThrow('Orders@default.title')
    expect(save).not.toHaveBeenCalled()
    expect(items.getEditingPatch('1')).toEqual({ title: 'Valid' })
    expect(orders.getEditingPatch('1')).toEqual({ title: '' })
    expect(items.rows[0]?.['title']).toBe('Before')
    expect(orders.rows[0]?.['title']).toBe('Before')
    expect(items.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(orders.dirtyTracking.hasPendingChanges()).toBe(false)
    dataSet.destroy()
  })

  it('does not rebase an earlier reverted dirty row when a later query-save row fails validation', async () => {
    const dataSet = DataSet.fromJson({ scenarioId: 'SPACE', dataSetName: 'SPACE', tables: {
      Items: { tableName: 'Items', modelBinding: { modelId: 'ITEM', modelName: 'Items' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true }, { name: 'title', type: 'string', required: true }],
        views: { default: {} } },
      Orders: { tableName: 'Orders', modelBinding: { modelId: 'ORDER', modelName: 'Orders' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true }, { name: 'title', type: 'string', required: true }],
        views: { default: {} } },
    } })
    const items = dataSet.getView('Items')!
    const orders = dataSet.getView('Orders')!
    const save = vi.fn(async () => { throw new Error('owner was called') })
    const executor = { executeQuery: async (view: typeof items) => query(view.tableName, [{ id: '1', title: 'Before' }]), save }
    items.bindQueryExecutor(executor)
    orders.bindQueryExecutor(executor)
    await items.loadFromServer()
    await orders.loadFromServer()
    await items.editRowById('1', { title: 'Temporary' })
    await items.editRowById('1', { title: 'Before' })
    await orders.editRowById('1', { title: '' })
    expect(items.dirtyTracking.isDirty('1')).toBe(true)
    await expect(DataView.saveQueryViews([{ view: items }, { view: orders }])).rejects.toThrow('Orders@default.title')
    expect(items.dirtyTracking.isDirty('1')).toBe(true)
    expect(orders.dirtyTracking.isDirty('1')).toBe(true)
    expect(save).not.toHaveBeenCalled()
    dataSet.destroy()
  })

  it('checks all configured input columns for new rows and leaves deletion values alone', async () => {
    const dataSet = DataSet.fromJson({ scenarioId: 'SPACE', dataSetName: 'SPACE', tables: {
      Orders: { tableName: 'Orders', modelBinding: { modelId: 'ORDER', modelName: 'Orders' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true },
          { name: 'title', type: 'string', required: true, minLength: 2 },
          { name: 'amount', type: 'number', min: 0 }], views: { default: {} } },
    } })
    const view = dataSet.getView('Orders')!
    const save = vi.fn(async () => { throw new Error('owner reached') })
    view.bindQueryExecutor({ executeQuery: async () => query('Orders', [{ id: '1', title: '', amount: -1 }]), save })
    await view.loadFromServer()
    await view.addRow({ amount: -2 })
    await expect(view.saveChanges()).rejects.toThrow('Orders@default.title')
    expect(save).not.toHaveBeenCalled()
    expect(view.dirtyTracking.isPendingCreate('TEMP')).toBe(true)
    view.updateRowById('TEMP', { title: 'Good', amount: -2 })
    await expect(view.saveChanges()).rejects.toThrow('Orders@default.amount')
    expect(save).not.toHaveBeenCalled()
    view.updateRowById('TEMP', { amount: 0 })
    await view.removeRow('1')
    await expect(view.saveChanges()).rejects.toThrow('owner reached')
    expect(save).toHaveBeenCalledTimes(1)
    dataSet.destroy()
  })

  it('validates only the updated delta and accepts explicit new values despite a hidden old field', async () => {
    const dataSet = DataSet.fromJson({ scenarioId: 'SPACE', dataSetName: 'SPACE', tables: {
      Orders: { tableName: 'Orders', modelBinding: { modelId: 'ORDER', modelName: 'Orders' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true },
          { name: 'title', type: 'string', required: true, minLength: 2 },
          { name: 'amount', type: 'number', min: 0 }], views: { default: {} } },
    } })
    const view = dataSet.getView('Orders')!
    const save = vi.fn(async () => { throw new Error('owner reached') })
    const context = { ...query('Orders', [{ id: '1', title: '', amount: 2 }]),
      fieldAccess: (_key: unknown, field: string) => ({ read: field === 'title' ? 'invisible' as const : 'visible' as const,
        write: 'allowed' as const, component: field === 'title' ? 'hidden' as const : 'editable' as const,
        required: false, writeMode: 'editable' as const }),
      readFieldAccess: (_row: DataRow, field: string) => field === 'title' ? 'invisible' as const : 'visible' as const }
    view.bindQueryExecutor({ executeQuery: async () => context, save })
    await view.loadFromServer()
    expect(view.fieldAccess(view.rows[0] ?? null, 'title').read).toBe('invisible')
    await view.editRowById('1', { amount: 3 })
    await expect(view.saveChanges()).rejects.toThrow('owner reached')
    expect(save).toHaveBeenCalledTimes(1)
    await view.editRowById('1', { title: 'X' })
    await expect(view.saveChanges()).rejects.toThrow('Orders@default.title')
    expect(save).toHaveBeenCalledTimes(1)
    await view.editRowById('1', { title: 'New' })
    await expect(view.saveChanges()).rejects.toThrow('owner reached')
    expect(save).toHaveBeenCalledTimes(2)
    dataSet.destroy()
  })

  it('respects selected row ids and applyEditingRows false without reading an unselected invalid draft', async () => {
    const dataSet = DataSet.fromJson({ scenarioId: 'SPACE', dataSetName: 'SPACE', tables: {
      Orders: { tableName: 'Orders', modelBinding: { modelId: 'ORDER', modelName: 'Orders' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true },
          { name: 'title', type: 'string', required: true }], views: { default: {} } },
    } })
    const view = dataSet.getView('Orders')!
    const save = vi.fn(async () => { throw new Error('owner reached') })
    view.bindQueryExecutor({ executeQuery: async () => query('Orders', [
      { id: '1', title: 'Before' }, { id: '2', title: 'Before' },
    ]), save })
    await view.loadFromServer()
    view.updateEditingValue('1', 'title', '')
    await view.editRowById('2', { title: 'Valid' })
    await expect(dataSet.saveChanges({ views: [{ tableName: 'Orders', viewId: 'default', ids: ['2'] }] }))
      .rejects.toThrow('owner reached')
    expect(view.getEditingPatch('1')).toEqual({ title: '' })
    expect(view.rows[0]?.['title']).toBe('Before')
    await expect(dataSet.saveChanges({ applyEditingRows: false })).rejects.toThrow('owner reached')
    expect(save).toHaveBeenCalledTimes(2)
    await expect(dataSet.saveChanges({ views: [{ tableName: 'Orders', viewId: 'default', ids: [] }] }))
      .resolves.toMatchObject({ success: true, data: { savedCount: 0 } })
    expect(save).toHaveBeenCalledTimes(2)
    dataSet.destroy()
  })

  it('ignores computed values and rejects a duplicate original query identity before save', async () => {
    const dataSet = DataSet.fromJson({ scenarioId: 'SPACE', dataSetName: 'SPACE', tables: {
      Orders: { tableName: 'Orders', modelBinding: { modelId: 'ORDER', modelName: 'Orders' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true },
          { name: 'amount', type: 'number', min: 0 },
          { name: 'total', type: 'number', computeExpression: 'amount * 2', min: 100 }], views: { default: {} } },
    } })
    const view = dataSet.getView('Orders')!
    const payloads: string[] = []
    const save = vi.fn(async (command: unknown) => { payloads.push(JSON.stringify(command)); throw new Error('owner reached') })
    view.bindQueryExecutor({ executeQuery: async () => query('Orders', [{ id: '1', amount: 1 }]), save })
    await view.loadFromServer()
    await view.editRowById('1', { amount: 2 })
    await expect(view.saveChanges()).rejects.toThrow('owner reached')
    expect(payloads).toHaveLength(1)
    expect(payloads[0]).not.toContain('"total":4')
    dataSet.destroy()

    const duplicate = DataSet.fromJson({ scenarioId: 'SPACE', dataSetName: 'SPACE', tables: {
      Orders: { tableName: 'Orders', modelBinding: { modelId: 'ORDER', modelName: 'Orders' },
        columns: [{ name: 'id', type: 'string', isPrimaryKey: true },
          { name: 'amount', type: 'number', min: 0 }], views: { default: {} } },
    } })
    const duplicateView = duplicate.getView('Orders')!
    const duplicateSave = vi.fn(async () => { throw new Error('owner reached') })
    duplicateView.bindQueryExecutor({ executeQuery: async () => query('Orders', [
      { id: '1', amount: 1 }, { id: '1', amount: 1 },
    ]), save: duplicateSave })
    await duplicateView.loadFromServer()
    await duplicateView.editRowById('1', { amount: 2 })
    await expect(duplicateView.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_BASELINE')
    expect(duplicateSave).not.toHaveBeenCalled()
    duplicate.destroy()
  })
})


describe('known mutation error after cancelling local changes', () => {
 it('clears a known mutation error after cancelling all staged changes and notifies bound consumers', async () => {
  const f=await resourceOwners(),failure=new Error('known save refusal')
  try {
   f.file.updateEditingValue('1','title','Rejected')
   f.fileOwner.save.mockRejectedValueOnce(failure)
   await expect(f.dataSet.saveChanges()).rejects.toBe(failure)
   expect(f.file.mutatingError).toBe(failure)
   const changed=vi.fn();f.file.events.on('mutatingChanged',changed)
   expect(f.file.discardPendingChanges()).toBe(1)
   expect(f.file.hasEditingChanges()).toBe(false)
   expect(f.file.dirtyTracking.hasPendingChanges()).toBe(false)
   expect(f.file.mutatingError).toBeNull()
   expect(f.file.mutating).toBe(false)
   expect(changed).toHaveBeenCalledExactlyOnceWith(false)
   expect(f.fileOwner.save).toHaveBeenCalledTimes(1)
  } finally {f.dataSet.destroy()}
 })
 it('retains the error for partial cancellation and clears it when the final pending row is cancelled', async () => {
  const f=await resourceOwners(),failure=new Error('known save refusal')
  try {
   f.stored.get('File')!.push({id:'2',title:'Second'});await f.file.refresh()
   for(const id of ['1','2'])f.file.updateEditingValue(id,'title','Rejected')
   f.fileOwner.save.mockRejectedValueOnce(failure)
   await expect(f.dataSet.saveChanges()).rejects.toBe(failure)
   f.file.discardPendingChanges(['1']);expect(f.file.mutatingError).toBe(failure)
   expect(f.file.dirtyTracking.hasPendingChanges()).toBe(true)
   expect(f.file.getEditingRow('2')?.['title']).toBe('Rejected')
   f.file.discardPendingChanges(['2']);expect(f.file.mutatingError).toBeNull()
  } finally {f.dataSet.destroy()}
 })
 it.each([undefined,[],['missing']])('keeps a prior command error when cancellation has no target (%j)', async ids => {
  const f=await resourceOwners(),failure=new Error('prior command failed')
  try {
   f.file.mutatingError=failure
   expect(f.file.discardPendingChanges(ids)).toBe(0)
   expect(f.file.mutatingError).toBe(failure)
  } finally {f.dataSet.destroy()}
 })
 it.each(['unknown','permissions'] as const)('retains a %s recovery responsibility after cancelling local edits', async recovery => {
  const f=await resourceOwners(),failure=new Error('save recovery remains')
  try {
   f.file.updateEditingValue('1','title','Rejected')
   f.fileOwner.save.mockImplementationOnce(async()=>{if(recovery==='unknown')f.fileOwner.hasUnconfirmedSave.mockReturnValue(true);throw failure})
   await expect(f.dataSet.saveChanges()).rejects.toBe(failure)
   if(recovery==='permissions')vi.spyOn(f.file,'hasPendingSavedRowPermissions','get').mockReturnValue(true)
   f.file.discardPendingChanges()
   expect(f.file.mutatingError).toBe(failure)
   expect(recovery==='unknown'?f.file.hasUnconfirmedSave:f.file.hasPendingSavedRowPermissions).toBe(true)
   expect(f.fileOwner.save).toHaveBeenCalledTimes(1)
  } finally {f.dataSet.destroy()}
 })
 it('retains the error when a discard subscriber creates a new local draft', async () => {
  const f=await resourceOwners(),failure=new Error('known save refusal')
  try {
   f.file.updateEditingValue('1','title','Rejected')
   f.fileOwner.save.mockRejectedValueOnce(failure)
   await expect(f.dataSet.saveChanges()).rejects.toBe(failure)
   f.file.events.on('editingDiscarded',()=>f.file.updateEditingValue('1','title','New draft'))
   f.file.discardPendingChanges()
   expect(f.file.getEditingRow('1')?.['title']).toBe('New draft')
   expect(f.file.mutatingError).toBe(failure)
  } finally {f.dataSet.destroy()}
 })
})

it('continues a later phase without sending a new edit to a completed phase', async () => {
  const f = await resourceOwners(undefined, true)
  const saveOrder = f.orderOwner.save.getMockImplementation()
  if (saveOrder === undefined) throw new Error('missing fixture transport')
  let pending = false
  f.orderOwner.hasUnconfirmedSave.mockImplementation(() => pending)
  let readbacks = 0
  f.orderOwner.save.mockImplementationOnce(async command => {
    const receipts = await saveOrder(command)
    pending = true
    f.orderOwner.save.mockImplementationOnce(async () => {
      readbacks += 1
      pending = false
      return receipts
    })
    throw new Error('lost order receipt')
  })
  try {
    f.items.updateEditingValue('1', 'title', 'Item original')
    f.orders.updateEditingValue('1', 'title', 'Order original')
    f.file.updateEditingValue('1', 'title', 'File original')
    const phases = ['Items', 'Orders', 'File'].map(tableName => ({
      views: [{ tableName, viewId: 'default', ids: ['1'] }],
    }))
    await expect(f.dataSet.saveChangesInPhases(phases)).rejects.toThrow('lost order receipt')
    expect(f.batches).toEqual([['Items'], ['Orders']])
    expect(await f.dataSet.verifySaveJournal()).toMatchObject({ completed: false, completedPhases: 2 })
    expect(readbacks).toBe(1)
    f.items.updateEditingValue('1', 'title', 'Item later draft')
    const continued = await f.dataSet.continueSaveJournal()
    expect(continued).toMatchObject({ success: true, completedPhases: 3 })
    expect(f.batches).toEqual([['Items'], ['Orders'], ['File']])
    expect(f.stored.get('Items')?.[0]?.['title']).toBe('Item original')
    expect(f.items.getEditingRow('1')?.['title']).toBe('Item later draft')
  } finally {
    f.dataSet.destroy()
  }
})

it('preserves an unsent file and continues the original batch', async () => {
  const f = await resourceOwners()
  const persist = f.database.save.getMockImplementation()
  if (persist === undefined) throw new Error('missing fixture transport')
  let pending = false
  f.database.hasUnconfirmedSave.mockImplementation(() => pending)
  f.database.save.mockImplementationOnce(async command => {
    const receipts = await persist(command)
    pending = true
    f.database.save.mockImplementationOnce(async () => {
      pending = false
      return receipts
    })
    throw new Error('database receipt lost')
  })
  try {
    f.items.updateEditingValue('1', 'title', 'database first')
    f.file.updateEditingValue('1', 'title', 'file next')
    await expect(f.dataSet.saveChanges()).rejects.toThrow('database receipt lost')
    expect(f.fileOwner.save).not.toHaveBeenCalled()
    expect(f.dataSet.saveJournal.views).toMatchObject([
      { tableName: 'Items', state: 'unknown' }, { tableName: 'File', state: 'pending' },
    ])
    expect(await f.dataSet.verifySaveJournal()).toMatchObject({ completed: false, views: [
      { tableName: 'Items', state: 'applied' }, { tableName: 'File', state: 'pending' },
    ] })
    f.items.updateEditingValue('1', 'title', 'database later draft')
    const outcome = await f.dataSet.continueSaveJournal()
    expect(outcome).toMatchObject({ success: true, completedPhases: 1 })
    expect(f.dataSet.saveJournal.completed).toBe(true)
    expect(f.batches).toEqual([['Items'], ['File']])
    expect(f.stored.get('Items')?.[0]?.['title']).toBe('database first')
    expect(f.items.getEditingRow('1')?.['title']).toBe('database later draft')
  } finally {
    f.dataSet.destroy()
  }
})

it('validates every selected recovery view before verifying and deduplicates the original capture', async () => {
  const original = await resourceOwners()
  const foreign = await resourceOwners()
  const persist = original.database.save.getMockImplementation()!
  let unconfirmed = false
  original.database.hasUnconfirmedSave.mockImplementation(() => unconfirmed)
  original.database.save.mockImplementation(async command => {
    if (!unconfirmed) {unconfirmed = true; throw new Error('original response lost')}
    const result = await persist(command)
    unconfirmed = false
    return result
  })
  try {
    original.items.updateEditingValue('1', 'title', 'original draft')
    await expect(original.dataSet.saveChanges()).rejects.toThrow('original response lost')
    const originalBatch = original.dataSet.saveJournal.batchId
    await expect(original.dataSet.resolveUnconfirmedSaves([original.items, foreign.items])).rejects.toThrow('DATA_SET_SAVE_IDENTITY')
    expect(original.database.save).toHaveBeenCalledTimes(1)
    expect(foreign.database.save).not.toHaveBeenCalled()
    expect(original.dataSet.saveJournal).toMatchObject({batchId: originalBatch, completed: false, views: [{state: 'unknown'}]})
    await expect(original.dataSet.resolveUnconfirmedSaves([original.items, original.items])).resolves.toMatchObject({
      state: 'confirmed', views: [{tableName: 'Items', viewId: 'default', state: 'confirmed'}],
    })
    expect(original.database.save).toHaveBeenCalledTimes(2)
    expect(original.dataSet.saveJournal).toMatchObject({batchId: originalBatch, completed: true, views: [{state: 'applied'}]})
  } finally {
    foreign.dataSet.destroy()
    original.dataSet.destroy()
  }
})

it('refuses a second unrelated source until the active dispatch settles', async () => {
  let release: () => void = () => undefined
  let entered: () => void = () => undefined
  const gate = new Promise<void>(done => { release = done })
  const began = new Promise<void>(done => { entered = done })
  const f = await resourceOwners(() => { entered(); return gate })
  let primary: ReturnType<DataSet['saveChanges']> | undefined
  try {
    f.items.updateEditingValue('1', 'title', 'database value')
    f.file.updateEditingValue('1', 'title', 'file value')
    primary = f.dataSet.saveChanges({ views: [{ tableName: 'Items' }] })
    await began
    const batchId = f.dataSet.saveJournal.batchId
    await expect(f.dataSet.saveChanges({ views: [{ tableName: 'File' }] })).rejects.toThrow('DATA_SET_SAVE_JOURNAL_ACTIVE')
    expect(f.fileOwner.save).not.toHaveBeenCalled()
    expect(f.dataSet.saveJournal.batchId).toBe(batchId)
    release()
    await expect(primary).resolves.toMatchObject({ success: true })
    await expect(f.dataSet.saveChanges({ views: [{ tableName: 'File' }] })).resolves.toMatchObject({ success: true })
    expect(f.batches).toEqual([['Items'], ['File']])
  } finally {
    release()
    await primary
    f.dataSet.destroy()
  }
})

it('permits a new file save in a confirmed database completion callback', async () => {
  const f = await resourceOwners()
  const stop = f.dataSet.setSaveCompletionHandler(async (_result, options) => {
    if (options?.views?.some(view => view.tableName === 'Items')) {
      expect(f.dataSet.saveJournal.views).toMatchObject([{ tableName: 'Items', state: 'applied' }])
      expect((await f.dataSet.saveChanges({ views: [{ tableName: 'File' }] })).success).toBe(true)
    }
  })
  try {
    f.items.updateEditingValue('1', 'title', 'database value')
    f.file.updateEditingValue('1', 'title', 'file view')
    await expect(f.dataSet.saveChanges({ views: [{ tableName: 'Items' }] })).resolves.toMatchObject({ success: true })
    expect(f.batches).toEqual([['Items'], ['File']])
  } finally {
    stop()
    f.dataSet.destroy()
  }
})

it('returns the confirmed source receipt separately from a failed completion save', async () => {
  const f = await resourceOwners()
  const failure = new Error('Plan file rejected after the source was saved')
  const complete = vi.fn(async () => {
    await f.dataSet.saveChanges({views: [{tableName: 'File'}]})
  })
  f.fileOwner.save.mockRejectedValueOnce(failure)
  const release = f.dataSet.setSaveCompletionHandler(complete)
  try {
    f.items.updateEditingValue('1', 'title', 'confirmed database value')
    f.file.updateEditingValue('1', 'title', 'derived file')
    const result = await f.dataSet.saveChanges({views: [{tableName: 'Items'}]})
    expect(result).toMatchObject({success: true, data: {
      savedCount: 1, failedCount: 0, viewResults: [{tableName: 'Items', savedCount: 1}], followUpError: failure,
    }})
    expect(f.items.rows[0]?.['title']).toBe('confirmed database value')
    expect(f.database.save).toHaveBeenCalledOnce()
    expect(f.fileOwner.save).toHaveBeenCalledOnce()
    expect(complete).toHaveBeenCalledOnce()
  } finally {release(); f.dataSet.destroy()}
})

it('keeps a failed source save on the original path without running the completion handler', async () => {
  const f = await resourceOwners()
  const complete = vi.fn()
  const failure = new Error('original source rejected')
  f.database.save.mockRejectedValueOnce(failure)
  const release = f.dataSet.setSaveCompletionHandler(complete)
  try {
    f.items.updateEditingValue('1', 'title', 'unconfirmed database value')
    await expect(f.dataSet.saveChanges({views: [{tableName: 'Items'}]})).rejects.toBe(failure)
    expect(complete).not.toHaveBeenCalled()
    expect(f.fileOwner.save).not.toHaveBeenCalled()
  } finally {release(); f.dataSet.destroy()}
})

it('keeps a recovery receipt with the registration that began the original verification', async () => {
  const f = await resourceOwners()
  const persist = f.database.save.getMockImplementation()!
  let pending = false
  let settle = () => {}
  let entered = () => {}
  const ready = new Promise<void>(resolve => {entered = resolve})
  const wait = new Promise<void>(resolve => {settle = resolve})
  f.database.hasUnconfirmedSave.mockImplementation(() => pending)
  f.database.save.mockImplementationOnce(async command => {
    const receipt = await persist(command)
    pending = true
    f.database.save.mockImplementationOnce(async () => {
      entered()
      await wait
      pending = false
      return receipt
    })
    throw new Error('original result lost')
  })
  const first = vi.fn(() => undefined), replacement = vi.fn(() => undefined)
  const stop = f.dataSet.setSaveCompletionHandler(() => undefined, first)
  try {
    f.items.updateEditingValue('1', 'title', 'Original metadata')
    await expect(f.dataSet.saveChanges({views: [{tableName: 'Items'}]})).rejects.toThrow('original result lost')
    const checking = f.dataSet.verifySaveJournal()
    await ready
    stop()
    const stopReplacement = f.dataSet.setSaveCompletionHandler(() => undefined, replacement)
    try {
      settle()
      await expect(checking).resolves.toMatchObject({completed: true})
      expect(first).not.toHaveBeenCalled()
      expect(replacement).not.toHaveBeenCalled()
      expect(f.batches).toEqual([['Items']])
    } finally {stopReplacement()}
  } finally {settle();stop();f.dataSet.destroy()}
})

it('cannot continue a pending source against a new view with the same identity text', async () => {
  const f = await resourceOwners()
  const persist = f.database.save.getMockImplementation()
  if (persist === undefined) throw new Error('missing fixture transport')
  let pending = false
  f.database.hasUnconfirmedSave.mockImplementation(() => pending)
  f.database.save.mockImplementationOnce(async command => {
    const receipts = await persist(command)
    pending = true
    f.database.save.mockImplementationOnce(async () => {
      pending = false
      return receipts
    })
    throw new Error('database receipt lost')
  })
  try {
    f.items.updateEditingValue('1', 'title', 'database original')
    f.file.updateEditingValue('1', 'title', 'file original')
    await expect(f.dataSet.saveChanges()).rejects.toThrow('database receipt lost')
    await f.dataSet.verifySaveJournal()
    const table = f.file.dataTable
    if (!table) throw new Error('missing original table')
    table.destroyView('default')
    const replacement = table.getOrCreateView('default')
    replacement.commitMode = 'staged'
    replacement.bindQueryExecutor(f.fileOwner, { resource: { resourceType: 'file', resourceId: 'config' } })
    await replacement.refresh()
    await replacement.editRowById('1', { title: 'file original' })
    await expect(f.dataSet.continueSaveJournal()).rejects.toThrow('DATA_SET_SAVE_JOURNAL_CHANGED')
    expect(f.fileOwner.save).not.toHaveBeenCalled()
    expect(replacement.dirtyTracking.hasPendingChanges('1')).toBe(true)
  } finally {
    f.dataSet.destroy()
  }
})

it.each([
  {mode: 'editing', entry: 'continue'},
  {mode: 'staged', entry: 'continue'},
  {mode: 'staged', entry: 'save'},
])('does not $entry with a same-value replacement $mode draft', async ({ mode, entry }) => {
  const f = await resourceOwners()
  const persist = f.database.save.getMockImplementation()
  if (persist === undefined) throw new Error('missing fixture transport')
  let pending = false
  f.database.hasUnconfirmedSave.mockImplementation(() => pending)
  f.database.save.mockImplementationOnce(async command => {
    const receipts = await persist(command)
    pending = true
    f.database.save.mockImplementationOnce(async () => {
      pending = false
      return receipts
    })
    throw new Error('database receipt lost')
  })
  const editFile = async () => {
    f.file.updateEditingValue('1', 'title', 'file draft')
    if (mode === 'staged') await f.file.applyEditingRows(['1'])
  }
  try {
    f.items.updateEditingValue('1', 'title', 'database draft')
    await editFile()
    await expect(f.dataSet.saveChanges()).rejects.toThrow('database receipt lost')
    await f.dataSet.verifySaveJournal()
    const original = f.file.getEditingRow('1')
    f.file.discardPendingChanges(['1'])
    await editFile()
    expect(f.file.getEditingRow('1')).toEqual(original)
    const resume = entry === 'save' ? f.dataSet.saveChanges() : f.dataSet.continueSaveJournal()
    await expect(resume).rejects.toThrow('DATA_SET_SAVE_JOURNAL_CHANGED')
    expect(f.batches).toEqual([['Items']])
    expect(f.fileOwner.save).not.toHaveBeenCalled()
    expect(f.file.getEditingRow('1')).toEqual(original)
  } finally {
    f.dataSet.destroy()
  }
})

it('phase save entry only resumes unexecuted phases of an existing journal', async () => {
  const f = await resourceOwners(undefined, true)
  const saveOrder = f.orderOwner.save.getMockImplementation()
  if (saveOrder === undefined) throw new Error('missing fixture transport')
  let pending = false
  f.orderOwner.hasUnconfirmedSave.mockImplementation(() => pending)
  let readbacks = 0
  f.orderOwner.save.mockImplementationOnce(async command => {
    const receipts = await saveOrder(command)
    pending = true
    f.orderOwner.save.mockImplementationOnce(async () => {
      readbacks += 1
      pending = false
      return receipts
    })
    throw new Error('lost order receipt')
  })
  try {
    f.items.updateEditingValue('1', 'title', 'Item original')
    f.orders.updateEditingValue('1', 'title', 'Order original')
    f.file.updateEditingValue('1', 'title', 'File original')
    const phases = ['Items', 'Orders', 'File'].map(tableName => ({
      views: [{ tableName, viewId: 'default', ids: ['1'] }],
    }))
    await expect(f.dataSet.saveChangesInPhases(phases)).rejects.toThrow('lost order receipt')
    expect(f.batches).toEqual([['Items'], ['Orders']])
    expect(await f.dataSet.verifySaveJournal()).toMatchObject({ completed: false, completedPhases: 2 })
    expect(readbacks).toBe(1)
    f.items.updateEditingValue('1', 'title', 'Item later draft')
    const continued = await f.dataSet.saveChangesInPhases(phases)
    expect(continued).toMatchObject({ success: true, completedPhases: 3 })
    expect(f.batches).toEqual([['Items'], ['Orders'], ['File']])
    expect(f.stored.get('Items')?.[0]?.['title']).toBe('Item original')
    expect(f.items.getEditingRow('1')?.['title']).toBe('Item later draft')
  } finally {
    f.dataSet.destroy()
  }
})

it('ordinary receipt verification keeps the unsent branch pending', async () => {
  const f = await resourceOwners()
  const persist = f.database.save.getMockImplementation()
  if (persist === undefined) throw new Error('missing fixture transport')
  let pending = false
  f.database.hasUnconfirmedSave.mockImplementation(() => pending)
  f.database.save.mockImplementationOnce(async command => {
    const receipts = await persist(command)
    pending = true
    f.database.save.mockImplementationOnce(async () => {
      pending = false
      return receipts
    })
    throw new Error('database receipt lost')
  })
  try {
    f.items.updateEditingValue('1', 'title', 'database first')
    f.file.updateEditingValue('1', 'title', 'file next')
    await expect(f.dataSet.saveChanges()).rejects.toThrow('database receipt lost')
    expect(f.fileOwner.save).not.toHaveBeenCalled()
    expect(f.dataSet.saveJournal.views).toMatchObject([
      { tableName: 'Items', state: 'unknown' }, { tableName: 'File', state: 'pending' },
    ])
    expect((await f.dataSet.saveChanges()).success).toBe(true)
    expect(f.dataSet.saveJournal).toMatchObject({ completed: false, views: [
      { tableName: 'Items', state: 'applied' }, { tableName: 'File', state: 'pending' },
    ] })
    f.items.updateEditingValue('1', 'title', 'database later draft')
    const outcome = await f.dataSet.continueSaveJournal()
    expect(outcome).toMatchObject({ success: true, completedPhases: 1 })
    expect(f.dataSet.saveJournal.completed).toBe(true)
    expect(f.batches).toEqual([['Items'], ['File']])
    expect(f.stored.get('Items')?.[0]?.['title']).toBe('database first')
    expect(f.items.getEditingRow('1')?.['title']).toBe('database later draft')
  } finally {
    f.dataSet.destroy()
  }
})

it('rejects non-finite edits before either owner writes and retains the batch for correction', async () => {
  const f = await resourceOwners(undefined, true)
  try {
    f.items.updateEditingValue('1', 'title', 'first')
    f.orders.dataTable!.columns.find(column => column.name === 'title')!.type = 'json'
    f.orders.updateEditingValue('1', 'title', {amounts: [0, Number.NaN]})
    await expect(f.dataSet.saveChanges()).rejects.toThrow('DATA_VIEW_SAVE_NON_FINITE')
    expect(f.batches).toEqual([])
    expect(f.items.getEditingRow('1')?.['title']).toBe('first')
    expect(f.orders.getEditingRow('1')?.['title']).toEqual({amounts: [0, Number.NaN]})
    f.orders.updateEditingValue('1', 'title', 'corrected')
    expect((await f.dataSet.saveChanges()).success).toBe(true)
    expect(f.batches).toEqual([['Items'], ['Orders']])
  } finally {f.dataSet.destroy()}
})
