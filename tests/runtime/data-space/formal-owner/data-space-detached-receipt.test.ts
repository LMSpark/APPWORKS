import {hasDetachedCreateDrafts} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {describe, expect, it} from 'vitest'
import {DataSpaceFixtureHttpClient, connectedScenario, connectedView} from './runtime-api.fixture'

describe('formal save settlement after a query switch', () => {
  it.each([0, 1])('settles both original receipts if target %s becomes stale before acceptance', async staleIndex => {
    const http = new DataSpaceFixtureHttpClient(), {ds, view, second} = connectedScenario(http)
    const targets = [view, second]
    await Promise.all(targets.map(target => target.loadFromServer()))
    view.updateEditingValue('ROW-1', 'salary', 120)
    second.updateEditingValue('ROW-1', 'salary', 220)
    let release = () => {}
    http.saveGate = new Promise<void>(resolve => {release = resolve})
    const started = new Promise<void>(resolve => {http.saveStarted = resolve})
    const writing = Promise.allSettled([ds.saveChanges({views: targets.map(target => ({tableName: target.tableName, viewId: target.viewId}))})])
    try {
      await Promise.race([started, writing.then(([result]) => {
        if (result?.status === 'rejected') throw result.reason
        throw Error('Expected the original write to reach its owner')
      })])
      const stale = targets[staleIndex]!, live = targets[1 - staleIndex]!
      stale.queryContext = {...stale.queryContext, laterSelection: true}
      release()
      const [result] = await writing
      expect(result).toMatchObject({status: 'rejected', reason: expect.objectContaining({message: expect.stringContaining('原保存已确认')})})
      expect(ds.saveJournal.views).toMatchObject([{state: 'applied', confirmedCount: 1}, {state: 'applied', confirmedCount: 1}])
      expect(() => stale.captureReadResult()).toThrow()
      expect(() => live.captureReadResult()).not.toThrow()
      expect(live.rows[0]?.['salary']).toBe(staleIndex === 0 ? 220 : 120)
      expect(http.saveRequests).toHaveLength(1)
    } finally {release(); await writing; ds.destroy()}
  })

  it.each([
    {action: 'edit', finish: 'restore'}, {action: 'remove', finish: 'restore'},
    {action: 'edit', finish: 'discard'}, {action: 'remove', finish: 'discard'},
    {action: 'edit', finish: 'other application'},
  ] as const)('retains a later $action and can $finish it in the original workbench', async ({action, finish}) => {
    const http = new DataSpaceFixtureHttpClient(), {api, ds, view} = connectedView(http)
    const runtime = new PageRuntime({pageId: 'payroll', scenarioIds: ['FORM-1'], loadScenario: async () => ds})
    await runtime.load()
    await view.loadFromServer()
    const originalInput = view.queryContext
    const draft = await view.addRow({salary: 200})
    if ('success' in draft) throw Error('Expected staged row')
    const temporary = view.getPkKey(draft)
    if (temporary === undefined) throw Error('Expected temporary key')
    const formalId = 'ROW-2'
    http.saveResult = {maplistadd: [{physical: [{rowid: formalId, salary: 210}]}]}
    let release = () => {}
    http.saveGate = new Promise<void>(resolve => {release = resolve})
    const started = new Promise<void>(resolve => {http.saveStarted = resolve})
    const writing = Promise.allSettled([ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [temporary]}]})])
    try {
      await Promise.race([started, writing.then(([result]) => {
        if (result?.status === 'rejected') throw result.reason
        throw Error('Expected the original write to reach its owner')
      })])
      if (action === 'edit') await view.editRowById(temporary, {salary: 250})
      else await view.removeRow(temporary)
      view.queryContext = {...originalInput, laterSelection: true}
      release()
      await writing
      expect(ds.saveJournal.views).toMatchObject([{state: 'applied', confirmedCount: 1}])
      expect(view.dirtyTracking.isPendingCreate(temporary)).toBe(false)
      expect(() => view.captureReadResult()).toThrow()
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      expect(runtime.isDirty).toBe(true)
      expect(view.discardPendingChanges(['ROW-1'])).toBe(0)
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      const rows = (allowed: boolean) => ({primaryKeyField: 'rowid', data: {Count: 1, Items: [
        {rowid: formalId, salary: 210, lingma_sys_key: 'FRESH-ROW-KEY', lingma_sys_params: {e: allowed ? ['salary'] : [], d: allowed}},
      ]}})
      http.result = rows(true)
      expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
      expect(view.hasEditingChanges()).toBe(false)
      expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
      view.queryContext = originalInput
      http.result = rows(false)
      expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
      expect(view.hasEditingChanges()).toBe(false)
      expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(hasDetachedCreateDrafts(view)).toBe(true)
      http.result = rows(true)
      if (finish === 'discard') {
        await ds.discardAndReload({views: [{tableName: view.tableName, viewId: view.viewId}]})
        expect(view.rows.find(row => view.getPkKey(row) === formalId)?.['salary']).toBe(210)
        expect(runtime.isDirty).toBe(false)
        expect(http.saveRequests).toHaveLength(1)
        expect(ds.saveJournal.views).toMatchObject([{state: 'applied', confirmedCount: 1}])
        return
      }
      if (finish === 'other application') {
        api.application.save({application: {id: 'APP-B', code: 'B', name: 'B', description: '', enterpriseId: 'TENANT-1',
          enterpriseShortName: 'test', isDefault: false}, navigationRootId: 'ROOT-B'})
        expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
        expect(view.getEditingPatch(formalId)).toBeUndefined()
        expect(hasDetachedCreateDrafts(view)).toBe(true)
        expect(http.saveRequests).toHaveLength(1)
        return
      }
      expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
      expect(hasDetachedCreateDrafts(view)).toBe(false)
      expect(runtime.isDirty).toBe(true)
      expect(http.saveRequests).toHaveLength(1)
      if (action === 'edit') expect(view.getEditingPatch(formalId)).toMatchObject({salary: 250})
      else expect(view.dirtyTracking.isPendingDelete(formalId)).toBe(true)
      http.saveGate = undefined
      http.saveResult = action === 'edit' ? {maplistedit: [{physical: [{rowid: formalId, salary: 250}]}]}
        : {maplistdelete: [{physical: [{rowid: formalId}]}]}
      expect((await ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [formalId]}]})).success).toBe(true)
      expect(http.saveRequests).toHaveLength(2)
      expect(JSON.stringify(http.saveRequests[1]?.data)).toContain('FRESH-ROW-KEY')
    } finally {release(); await writing; runtime.dispose()}
  })
})
