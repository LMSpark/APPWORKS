import {readFileSync} from 'node:fs'
import {describe, expect, it, vi} from 'vitest'
import {defineComponent, h} from 'vue'
import {flushPromises, mount} from '@vue/test-utils'
import {DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import {connectedView,DataSpaceFixtureHttpClient} from '../data-space/formal-owner/runtime-api.fixture'
import {PageRuntime, ProjectWorkspace, ScenarioDefinitionResource} from '@spark-appworks/spark-project-model'
import {PAGE_RUNTIME, PAGE_SERVICE, RendererButton, Spark, useSparkComponent} from '@spark-appworks/spark-component'
import {executeSaveDataSet} from '../../../packages/spark-component/src/page/actions/action-data'
import {executeActionDescriptor} from '../../../packages/spark-component/src/page/actions/action-executor'
import type {ActionExecutionContext, SaveDataSetAction} from '../../../packages/spark-component/src/page/actions/action-types'

async function fixture() {
  const config = JSON.parse(readFileSync('config/pages/data-platform/data-space-design/pagedata.json', 'utf8'))
  const tables = Object.fromEntries(Object.entries(config.tables).filter(([, table]) =>
    (table as {resourceId?: string}).resourceId?.startsWith('pagedata:')))
  config.tables.DataViewDefinition.views.other = structuredClone(config.tables.DataViewDefinition.views.default)
  let stored = JSON.stringify({scenarioId: 'TARGET', schemaVersion: 2, tables: {
    Parents: {modelBinding: {modelId: 'P', modelName: 'Parents'}, views: {default: {}, one: {pageSize: 10}, two: {pageSize: 20}}},
  }})
  let lose = false
  let gate: Promise<void> | undefined
  const writes: string[] = []
  const workspace = new ProjectWorkspace({projectId: 'APP', blueprint: {},
    scenarioViews: {readScope: () => 'scope', readText: async () => stored, writeText: async (_id, text) => {
      writes.push(text); stored = text; await gate
      if (lose) {lose = false; throw new Error('lost receipt')}
    }}})
  const resource = new ScenarioDefinitionResource({workspace, metadataScenarioId: 'META', targetScenarioId: 'TARGET',
    validate: async () => undefined, assertCurrent: () => {}})
  const dataSet = DataSet.fromJson({scenarioId: 'META', dataSetName: 'Designer', tables})
  for (const table of Object.values(dataSet.tables)) for (const view of table.viewList) {
    view.queryContext = {...view.queryContext, dataSpaceId: 'TARGET'}
    view.bindQueryExecutor(resource, {resource: {resourceType: 'file', resourceId: table.resourceId!}})
  }
  const view = dataSet.getView('DataViewDefinition')!
  await view.refresh()
  const key = (name: string) => {
    const row = view.rows.find(item => item['tableName'] === 'Parents' && item['viewId'] === name)
    if (!row) throw new Error(`Missing definition ${name}`)
    const id = view.getPkKey(row)
    if (id === undefined) throw new Error(`Missing identity ${name}`)
    return id
  }
  const messages: Array<{type: string; message: string}> = []
  const pageService = {
    copyText: vi.fn(async () => {}),
    showMessage: (message: string, type = 'info') => {messages.push({message, type})},
    showConfirm: vi.fn(async () => true), showPrompt: vi.fn(async () => null),
    showAlert: vi.fn(async () => undefined), showDialog: vi.fn(async (): Promise<'cancel'> => 'cancel'),
    selectEntities: vi.fn(async () => []), browseFiles: vi.fn(async () => []), downloadFile: vi.fn(async () => {}), openUrl: vi.fn(async () => {}), assignUrl: vi.fn(async () => {}), replaceUrl: vi.fn(async () => {}), toggleFullscreen: vi.fn(async () => {}), readDesktopNotificationPermission: () => 'unsupported' as const, requestDesktopNotificationPermission: vi.fn(async () => 'unsupported' as const), showDesktopNotification: vi.fn(async () => {}), uploadFiles: vi.fn(async () => []),
    showLoading: vi.fn(), navigate: vi.fn(),
  }
  const ctx: ActionExecutionContext = {
    getDataSet: id => id === 'META' ? dataSet : null,
    resolveView: () => null, getRouter: () => null, getPageService: () => pageService,
  }
  const desc: SaveDataSetAction = {action: 'save-dataset', scenarioId: 'META',
    views: [{tableName: 'DataViewDefinition', ids: [key('one')]}], successMessage: '全部保存成功'}
  const saveAndContinue = (action: SaveDataSetAction = desc) => executeActionDescriptor({
    ...action,
    then: {action: 'show-message', message: 'confirmed-only'},
  }, ctx)
  return {dataSet, view, key, desc, ctx, messages, pageService, writes, saveAndContinue,
    read: () => JSON.parse(stored), loseResponse: () => {lose = true}, gate: (value: Promise<void>) => {gate = value},
    dispose: () => {dataSet.destroy(); workspace.dispose()},
    loseFirstSave: async () => {
      view.updateEditingValue(key('one'), 'pageSize', 43); lose = true
      await expect(dataSet.saveChanges({views: desc.views!})).rejects.toThrow('lost receipt')
      expect(view.hasUnconfirmedSave).toBe(true)
    },
  }
}

describe('save-dataset target completion after real source receipts', () => {
  it.each(['clean','later-edit','failed-read'])('recovers confirmed insert permissions without resubmitting: %s', async mode => {
    const http = new DataSpaceFixtureHttpClient(), {ds,view} = connectedView(http)
    const runtime = new PageRuntime({pageId:'permissions',scenarioIds:['FORM-1'],loadScenario:async()=>ds})
    const f = await fixture()
    const ctx = {...f.ctx,getDataSet:(id:string)=>id==='FORM-1'?ds:null}
    const save = () => executeActionDescriptor({action:'save-dataset',scenarioId:'FORM-1',
      views:[{tableName:'Payroll',viewId:'list'}],then:{action:'show-message',message:'continued'}},ctx)
    try {
      await runtime.load()
      await view.loadFromServer()
      await view.addRowWithIdentity({field:'rowid',value:'NEW'},{salary:200})
      http.saveResult = {maplistadd:[{physical:[{rowid:'NEW',salary:200}]}]}
      const empty = {primaryKeyField:'rowid',data:{Count:0,Items:[]}}
      http.queryResults = [empty]
      await save()
      expect(view.hasPendingSavedRowPermissions).toBe(true)
      expect(()=>runtime.assertCanLeave()).toThrow('新增行已保存')
      expect(f.messages).toEqual([{type:'warning',message:expect.stringContaining('新增行已保存')}])
      if(mode==='later-edit')view.updateEditingValue('ROW-1','salary',130)
      const target = {views:[{tableName:'Payroll',viewId:'list'}]}
      const matchesRecovery = ds.captureSaveTarget(target)
      expect(matchesRecovery(target)).toBe(true)
      const before = http.queryRequests.length
      const recovered = {primaryKeyField:'rowid',data:{Count:1,Items:[
        {rowid:'NEW',salary:201,lingma_sys_key:'FORMAL-NEW',lingma_sys_params:{e:['salary'],d:true}},
      ]}}
      if(mode==='failed-read'){
        http.queryResults = [empty]
        await save()
        expect(view.hasPendingSavedRowPermissions).toBe(true)
        expect(()=>runtime.assertCanLeave()).toThrow('新增行已保存')
        expect(f.messages.at(-1)).toMatchObject({type:'warning',message:expect.stringContaining('回读')})
      }
      http.queryResults = [recovered]
      await save()
      expect(http.queryRequests.length-before).toBe(mode==='failed-read'?2:1)
      expect(http.saveRequests).toHaveLength(1)
      expect(view.hasPendingSavedRowPermissions).toBe(false)
      expect(view.rows.find(row=>row['rowid']==='NEW')?.['salary']).toBe(201)
      expect(matchesRecovery(target)).toBe(false)
      expect(f.messages.some(item=>item.message==='continued')).toBe(false)
      if(mode==='later-edit'){
        expect(view.getEditingPatch('ROW-1')).toEqual({salary:130})
        expect(()=>runtime.assertCanLeave()).toThrow('未保存修改')
        view.discardEditingRows()
      }
      expect(()=>runtime.assertCanLeave()).not.toThrow()
    } finally {runtime.dispose();f.dispose()}
  })

  it('omits its success message when the original edit is withdrawn and nothing is dispatched', async () => {
    const f = await fixture()
    try {
      const id = f.key('one')
      f.view.updateEditingValue(id, 'pageSize', 43)
      const save = f.dataSet.saveChanges.bind(f.dataSet)
      vi.spyOn(f.dataSet, 'saveChanges').mockImplementationOnce(options => {
        f.view.discardPendingChanges([id])
        return save(options)
      })
      await f.saveAndContinue()
      expect(f.writes).toHaveLength(0)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(10)
      expect(f.messages).toEqual([{type: 'info', message: '本轮未提交更改'}])
    } finally {f.dispose()}
  })

  it('reports a later completion error without reversing the original confirmed write', async () => {
    const f = await fixture()
    try {
      f.dataSet.setSaveCompletionHandler(() => {throw new Error('Plan unavailable')})
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      await f.saveAndContinue()
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
      expect(f.messages).toEqual([{type: 'warning', message: '本轮保存已确认，后续处理失败：Plan unavailable'}])
    } finally {f.dispose()}
  })

  it('requires a receipt before reporting a successful result', async () => {
    const f = await fixture()
    try {
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      vi.spyOn(f.dataSet,'saveChanges').mockResolvedValueOnce({success:true,message:'OK'})
      await f.saveAndContinue()
      expect(f.messages).toEqual([{type:'warning',message:expect.stringMatching(/缺少.*回执.*核验原提交/)}])
    } finally {f.dispose()}
  })

  it('keeps an explicit failure distinct from an unconfirmed write', async () => {
    const f = await fixture()
    try {
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      vi.spyOn(f.dataSet,'saveChanges').mockResolvedValueOnce({success:false, message:'Rejected'})
      await f.saveAndContinue()
      expect(f.messages).toEqual([{type:'warning',message:'保存失败：Rejected'}])
      expect(f.writes).toHaveLength(0)
    } finally {f.dispose()}
  })

  it('keeps the original pending result visible when verification returns failure', async () => {
    const f = await fixture()
    try {
      await f.loseFirstSave()
      vi.spyOn(f.dataSet,'saveChanges').mockResolvedValueOnce({success:false, message:'Unavailable'})
      await f.saveAndContinue({...f.desc,failureMessage:'保存失败'})
      expect(f.messages).toEqual([{type:'warning',message:expect.stringMatching(/待核验.*原提交.*勿重复提交.*Unavailable/)}])
      expect(f.writes).toHaveLength(1)
      expect(f.view.hasUnconfirmedSave).toBe(true)
    } finally {f.dispose()}
  })

  it('reports the confirmed portion when another selected view cannot apply its edit', async () => {
    const f = await fixture()
    try {
      const other = f.dataSet.getView('DataViewDefinition', 'other')!
      await other.refresh()
      const secondId = f.key('two')
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      other.updateEditingValue(secondId, 'pageSize', 63)
      vi.spyOn(other, 'applyEditingRows').mockResolvedValueOnce({
        success: false, message: 'Fields were rejected',
        data: {appliedCount: 0, failedCount: 1, failedIds: [secondId],
          failedErrors: {[String(secondId)]: 'Fields were rejected'}},
      })
      await f.saveAndContinue({...f.desc, views: [
        {tableName: 'DataViewDefinition', ids: [f.key('one')]},
        {tableName: 'DataViewDefinition', viewId: 'other', ids: [secondId]},
      ]})
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views).toMatchObject({one: {pageSize: 43}, two: {pageSize: 20}})
      expect(other.getEditingRow(secondId)?.['pageSize']).toBe(63)
      expect(f.messages).toEqual([{type: 'warning', message: expect.stringMatching(/已确认 1 条变更.*编辑失败 1 行/)}])
    } finally {f.dispose()}
  })

  it.each(['editing', 'staged'] as const)('reports later %s changes as pending after verifying the original submission', async state => {
    const f = await fixture()
    try {
      await f.loseFirstSave()
      f.view.updateEditingValue(f.key('one'), 'pageSize', 58)
      if (state === 'staged') await f.view.applyEditingRows([f.key('one')])
      await f.saveAndContinue()
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
      expect(f.view.getEditingRow(f.key('one'))?.['pageSize']
        ?? f.view.rows.find(row => f.view.getPkKey(row) === f.key('one'))?.['pageSize']).toBe(58)
      expect(f.view.hasUnconfirmedSave).toBe(false)
      expect(f.messages).toEqual([{type: 'warning', message: expect.stringMatching(/待保存|剩余修改/)}])
      expect(f.messages[0]?.message).not.toContain('全部保存成功')
      await f.saveAndContinue()
      expect(f.writes).toHaveLength(2)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(58)
      expect(f.messages.slice(-2)).toEqual([
        {type: 'success', message: '全部保存成功'},
        {type: 'info', message: 'confirmed-only'},
      ])
    } finally {f.dispose()}
  })

  it.each(['editing', 'staged'] as const)('ignores unselected rows and non-default views with %s drafts', async state => {
    const f = await fixture()
    try {
      const other = f.dataSet.getView('DataViewDefinition', 'other')!
      await other.refresh()
      await f.loseFirstSave()
      f.view.updateEditingValue(f.key('two'), 'pageSize', 63)
      other.updateEditingValue(f.key('one'), 'pageSize', 74)
      if (state === 'staged') {
        await f.view.applyEditingRows([f.key('two')]); await other.applyEditingRows([f.key('one')])
      }
      await executeSaveDataSet(f.desc, f.ctx)
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
      expect(f.read().tables.Parents.views.two.pageSize).toBe(20)
      expect(f.view.hasEditingChanges(f.key('two')) || f.view.dirtyTracking.hasPendingChanges(f.key('two'))).toBe(true)
      expect(other.hasEditingChanges() || other.dirtyTracking.hasPendingChanges()).toBe(true)
      expect(f.messages).toEqual([{type: 'success', message: '全部保存成功'}])
    } finally {f.dispose()}
  })

  it('includes undispatched selected views when the save scope is the whole dataset', async () => {
    const f = await fixture()
    try {
      const layout = f.dataSet.getView('DataSpaceLayoutDefinition')!
      await layout.refresh()
      await f.loseFirstSave()
      layout.updateEditingValue('TARGET', 'modelPositions', {P: {x: 10, y: 20}})
      await executeSaveDataSet({action: 'save-dataset', scenarioId: 'META'}, f.ctx)
      expect(f.writes).toHaveLength(1)
      expect(f.read().layout).toBeUndefined()
      expect(layout.hasEditingChanges()).toBe(true)
      expect(f.messages).toEqual([{type: 'warning', message: expect.stringMatching(/待保存|剩余修改/)}])
    } finally {f.dispose()}
  })

  it('checks an explicitly named view without counting the default view draft', async () => {
    const f = await fixture()
    try {
      const other = f.dataSet.getView('DataViewDefinition', 'other')!
      await other.refresh()
      f.view.updateEditingValue(f.key('one'), 'pageSize', 63)
      other.updateEditingValue(f.key('one'), 'pageSize', 74)
      await executeSaveDataSet({...f.desc, views: [{tableName: 'DataViewDefinition', viewId: 'other', ids: [f.key('one')]}]}, f.ctx)
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(74)
      expect(f.view.getEditingRow(f.key('one'))?.['pageSize']).toBe(63)
      expect(f.messages).toEqual([{type: 'success', message: '全部保存成功'}])
    } finally {f.dispose()}
  })

  it('does not call unapplied target edits complete when applyEditingRows is false', async () => {
    const f = await fixture()
    try {
      f.view.updateEditingValue(f.key('one'), 'pageSize', 58)
      await executeSaveDataSet({...f.desc, applyEditingRows: false}, f.ctx)
      expect(f.writes).toHaveLength(0)
      expect(f.view.hasEditingChanges(f.key('one'))).toBe(true)
      expect(f.messages).toEqual([{type: 'warning', message: expect.stringMatching(/待保存|剩余修改/)}])
    } finally {f.dispose()}
  })

  it('retains edits made while a normal successful submission is pending', async () => {
    const f = await fixture()
    let release!: () => void
    f.gate(new Promise<void>(resolve => {release = resolve}))
    try {
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      const saving = executeSaveDataSet(f.desc, f.ctx)
      await vi.waitFor(() => expect(f.writes).toHaveLength(1))
      f.view.updateEditingValue(f.key('one'), 'pageSize', 58)
      release(); await saving
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
      expect(f.view.getEditingRow(f.key('one'))?.['pageSize']).toBe(58)
      expect(f.messages).toEqual([{type: 'warning', message: expect.stringMatching(/待保存|剩余修改/)}])
    } finally {release(); f.dispose()}
  })

  it('keeps the submitted row range when caller selection changes during the wait', async () => {
    const f = await fixture()
    let release!: () => void
    f.gate(new Promise<void>(resolve => {release = resolve}))
    try {
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      const saving = executeSaveDataSet(f.desc, f.ctx)
      await vi.waitFor(() => expect(f.writes).toHaveLength(1))
      f.view.updateEditingValue(f.key('two'), 'pageSize', 58)
      f.desc.views![0]!.ids!.splice(0, 1, f.key('two'))
      release(); await saving
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
      expect(f.read().tables.Parents.views.two.pageSize).toBe(20)
      expect(f.view.getEditingRow(f.key('two'))?.['pageSize']).toBe(58)
      expect(f.messages).toEqual([{type: 'success', message: '全部保存成功'}])
    } finally {release(); f.dispose()}
  })

  it.each(['confirmed', 'lost receipt'] as const)('keeps a %s result with the original DataSet after the action owner changes', async result => {
    const f = await fixture()
    const replacement = DataSet.fromJson({scenarioId: 'META', tables: {}})
    const getDataSet = vi.spyOn(f.ctx, 'getDataSet')
    let release = () => {}
    f.gate(new Promise<void>(resolve => {release = resolve}))
    try {
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      if (result === 'lost receipt') f.loseResponse()
      const pending = f.saveAndContinue()
      await vi.waitFor(() => expect(f.writes).toHaveLength(1))
      getDataSet.mockReturnValue(replacement)
      release()
      await pending

      expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
      expect(f.writes).toHaveLength(1)
      expect(f.view.hasUnconfirmedSave).toBe(result === 'lost receipt')
      expect(replacement.saveJournal.batchId).toBeNull()
      expect(f.messages).toEqual([])
    } finally {release(); replacement.destroy(); f.dispose()}
  })

  it.each([
    ['confirmed', 'unchanged'],
    ['confirmed', 'switched'],
    ['confirmed', 'restored'],
    ['confirmed', 'unselected'],
    ['lost receipt', 'unchanged'],
    ['lost receipt', 'switched'],
    ['lost receipt', 'restored'],
  ] as const)('keeps %s action feedback scoped when the query is %s', async (receipt, transition) => {
    const f = await fixture()
    let unblock = () => {}
    f.gate(new Promise<void>(resolve => {unblock = resolve}))
    const originalContext = f.view.queryContext
    const previous = f.key('one')
    f.view.updateEditingValue(previous, 'pageSize', 43)
    if (receipt === 'lost receipt') f.loseResponse()
    const action = f.saveAndContinue()
    try {
      await vi.waitFor(() => expect(f.writes).toHaveLength(1))
      if (transition === 'switched' || transition === 'restored') f.view.queryContext = {...originalContext, successor: true}
      if (transition === 'unselected') {
        const other = f.dataSet.getView('DataViewDefinition', 'other')!
        other.queryContext = {...other.queryContext, successor: true}
      }
      if (transition === 'restored') f.view.queryContext = originalContext
      unblock()
      await action
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
      if ((transition === 'unchanged' || transition === 'unselected') && receipt === 'confirmed') {
        expect(f.messages).toEqual([{type: 'success', message: '全部保存成功'}, {type: 'info', message: 'confirmed-only'}])
      } else if (transition === 'unchanged') {
        expect(f.messages).toEqual([{type: 'warning', message: expect.stringMatching(/待核验.*原提交.*勿重复提交.*lost receipt/)}])
      } else {
        expect(f.messages).toEqual([])
      }
    } finally {
      unblock()
      await action
      f.dispose()
    }
  })

  it('keeps the real standard button available after local discard and displays source errors before recovery', async () => {
    const f = await fixture()
    const runtime = new PageRuntime({pageId: 'save-recovery', scenarioIds: ['META'], loadScenario: async () => f.dataSet})
    await runtime.load()
    const Harness = defineComponent({setup() {
      const {sparkProvide} = useSparkComponent({type: 'save-action-test'})
      sparkProvide(PAGE_SERVICE, f.pageService)
      sparkProvide(PAGE_RUNTIME, runtime)
      return () => h(RendererButton, {action: 'save-dataset', scenarioId: 'META',
        dataViewKey: 'META@DataViewDefinition@default' as DataViewKey, views: f.desc.views, label: '保存'})
    }})
    const wrapper = mount(Harness, {global: {plugins: [Spark.createPlugin({registry: Spark.createRegistry()})]}})
    try {
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43); f.loseResponse()
      await flushPromises()
      expect(wrapper.get('button').attributes('disabled')).toBeUndefined()
      await wrapper.get('button').trigger('click'); await flushPromises()
      expect(f.messages).toEqual([{type: 'warning', message: expect.stringMatching(/待核验.*原提交.*勿重复提交.*lost receipt/)}])
      expect(f.view.hasUnconfirmedSave).toBe(true)
      f.view.discardPendingChanges(); await flushPromises()
      expect(f.view.hasEditingChanges()).toBe(false)
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.view.hasUnconfirmedSave).toBe(true)
      expect(wrapper.get('button').attributes('disabled')).toBeUndefined()
      await wrapper.get('button').trigger('click'); await flushPromises()
      expect(f.writes).toHaveLength(1)
      expect(f.view.hasUnconfirmedSave).toBe(false)
      expect(f.view.mutatingError).toBeNull()
      expect(f.messages.at(-1)).toMatchObject({type: 'warning', message: expect.stringMatching(/待保存|剩余修改/)})
    } finally {wrapper.unmount(); f.dispose()}
  })

  it.each(['before', 'during'] as const)('releases sibling views when a recovery target becomes stale %s entering the batch', async timing => {
    const f = await fixture()
    try {
      const other = f.dataSet.getView('DataViewDefinition', 'other')!
      await other.refresh()
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      other.updateEditingValue(f.key('two'), 'pageSize', 58)
      f.loseResponse()
      await expect(f.dataSet.saveChanges({views: [
        {tableName:'DataViewDefinition',viewId:'default',ids:[f.key('one')]},
        {tableName:'DataViewDefinition',viewId:'other',ids:[f.key('two')]},
      ]})).rejects.toThrow('lost receipt')
      const batchId = f.dataSet.saveJournal.batchId
      if (!batchId) throw new Error('Original batch missing')
      expect(f.view.mutating).toBe(false)
      expect(other.mutating).toBe(false)
      const switchOther = () => {other.queryContext = {...other.queryContext, successor: true}}
      if (timing === 'before') switchOther()
      else f.view.events.on('mutatingChanged', mutating => {if (mutating) switchOther()})
      const verification = await f.dataSet.verifySaveJournalAndRead({batchId, receiptViews:[f.view,other],readbackViews:[]})
      expect(verification.settlement).toBe('unknown')
      expect(f.writes).toHaveLength(1)
      expect(f.view.mutating).toBe(false)
      expect(other.mutating).toBe(false)
      expect(f.view.hasUnconfirmedSave).toBe(true)
      expect(other.hasUnconfirmedSave).toBe(true)
    } finally {f.dispose()}
  })
})

describe('confirmed save-dataset scope', () => {
  it.each(['stable','sibling','other','value','rewrite','more','whole','ids','mode','request','apply','binding','cancel','nested','then'])(
    'dispatches only original drafts after %s', async change => {
      const f = await fixture(), replacement = await fixture()
      try {
        const action = f.desc, one = f.key('one'), two = f.key('two')
        f.view.updateEditingValue(one,'pageSize',43)
        if (change === 'whole') delete action.views
        if (change === 'more') action.views = [{tableName:'DataViewDefinition'}]
        const sibling = f.dataSet.getView('DataViewDefinition','other')!
        if (change === 'sibling') {
          await sibling.refresh()
          sibling.updateEditingValue(one,'pageSize',64)
          vi.spyOn(sibling,'editActionState').mockReturnValue('disabled')
          vi.spyOn(sibling,'fieldAccess').mockImplementation(() => {throw Error('未选视图不应参与保存')})
        }
        let active = f.dataSet
        const save = vi.spyOn(f.dataSet,'saveChanges'), otherSave = vi.spyOn(replacement.dataSet,'saveChanges')
        f.pageService.showConfirm.mockImplementation(async () => {
          if (change === 'binding') {
            replacement.view.updateEditingValue(replacement.key('one'),'pageSize',63)
            active = replacement.dataSet
          }
          if (change === 'rewrite') {
            f.view.discardPendingChanges([one])
            f.view.updateEditingValue(one,'pageSize',43)
          }
          if (['cancel','nested','then','value'].includes(change)) f.view.updateEditingValue(one,'pageSize',54)
          if (['other','whole','more','ids'].includes(change)) f.view.updateEditingValue(two,'pageSize',55)
          if (change === 'ids') action.views![0]!.ids!.push(two)
          if (change === 'request') action.requestId = 'different'
          if (change === 'apply') action.applyEditingRows = false
          if (change === 'mode') action.mode = 'transaction'
          return change !== 'cancel'
        })
        const branch = change === 'cancel' ? {onCancel:action} : change === 'then' ? {then:action}
          : change === 'nested' ? {onConfirm:{action:'confirm' as const,message:'again',onConfirm:action}} : {onConfirm:action}
        await executeActionDescriptor({action:'confirm',message:'save?',...branch},{...f.ctx,getDataSet:()=>active})
        const allowed = ['stable','sibling','other'].includes(change)
        expect(f.pageService.showConfirm).toHaveBeenCalled()
        expect(otherSave).not.toHaveBeenCalled()
        expect(save).toHaveBeenCalledTimes(allowed ? 1 : 0)
        expect(f.writes).toHaveLength(allowed ? 1 : 0)
        expect(f.read().tables.Parents.views.two.pageSize).toBe(20)
        expect(f.read().tables.Parents.views.one.pageSize).toBe(allowed ? 43 : 10)
        if (!allowed) expect(f.view.hasEditingChanges(one)).toBe(true)
      } finally {f.dispose();replacement.dispose()}
    })
})

it.each(['original','later-edit','switch-back'])('keeps the original receipt pending when a same-value row is read back (%s)',async mode=>{
  const later = mode !== 'original'
  const http = new DataSpaceFixtureHttpClient()
  const {ds,view,api} = connectedView(http)
  const f = await fixture()
  const ctx = {...f.ctx,getDataSet:(id:string)=>id==='FORM-1'?ds:null}
  const save = () => executeActionDescriptor({action:'save-dataset',scenarioId:'FORM-1',
    views:[{tableName:'Payroll',viewId:'list'}],then:{action:'show-message',message:'continued'}},ctx)
  try {
    ds.tables['Payroll']!.crudConfig = {requireOriginalReceipt:true}
    await view.loadFromServer()
    view.updateEditingValue('ROW-1','salary',120)
    http.saveError = Error('lost receipt')
    await save()
    expect(view.hasUnconfirmedSave).toBe(true)
    const original = ds.saveJournal.batchId
    expect(original).toBeTruthy()
    if(later)view.updateEditingValue('ROW-1','salary',150)
    http.saveError = undefined
    http.result = {primaryKeyField:'rowid',data:{Count:1,Items:[{rowid:'ROW-1',salary:120,
      lingma_sys_key:'ROW-KEY',lingma_sys_params:{e:['salary'],d:true}}]}}
    const before = http.queryRequests.length
    if(mode==='switch-back'){
      const originalSession = api.session.get()!
      api.session.save({...originalSession, identity:{...originalSession.identity, enterpriseId:'B',enterpriseShortName:'second'},
        enterprise:{...originalSession.enterprise,id:'B',shortName:'second',name:'B',code:'B',shortCode:'B'}})
      await save()
      expect(http.queryRequests).toHaveLength(before)
      expect(http.saveRequests).toHaveLength(1)
      expect(ds.saveJournal.batchId).toBe(original)
      api.session.save(originalSession)
      await save()
      expect(http.queryRequests).toHaveLength(before)
      expect(http.saveRequests).toHaveLength(1)
      expect(ds.saveJournal.batchId).toBe(original)
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(view.getEditingPatch('ROW-1')).toEqual({salary:150})
      expect(f.messages.some(item=>item.message==='continued')).toBe(false)
      return
    }
    await save()
    expect(http.saveRequests).toHaveLength(1)
    expect(http.queryRequests).toHaveLength(before+1)
    expect(http.queryRequests.at(-1)).toMatchObject({headers:{'tenant-id':'test'},data:{Table:[{
      Name:'Payroll',Filter:{Field:'rowid',Operator:'in',ValueFun:{Type:'GetConstValue',Value:['ROW-1']}},
    }]}})
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(ds.saveJournal.batchId).toBe(original)
    expect(f.messages.at(-1)?.message).toContain('原请求终态')
    expect(f.messages.some(item=>item.message==='continued')).toBe(false)
    if(later)expect(view.getEditingPatch('ROW-1')).toEqual({salary:150})
  } finally {ds.destroy();f.dispose()}
})

it.each(['original','other'])('verifies a changed create receipt through the page action: %s', async mode => {
  const http = new DataSpaceFixtureHttpClient(), {ds,view} = connectedView(http)
  const f = await fixture()
  const ctx = {...f.ctx,getDataSet:(id:string)=>id==='FORM-1'?ds:null}
  const save = () => executeActionDescriptor({action:'save-dataset',scenarioId:'FORM-1',
    views:[{tableName:'Payroll',viewId:'list'}],then:{action:'show-message',message:'continued'}},ctx)
  try {
    await view.loadFromServer()
    await view.addRowWithIdentity({field:'rowid',value:'NEW'},{salary:200})
    http.saveResult = {maplistadd:[{physical:[{rowid:'OTHER',salary:200}]}]}
    await save()
    expect(f.messages).toEqual([{type:'warning',message:expect.stringContaining('待核验')}])
    expect(view.hasUnconfirmedSave).toBe(true)
    http.queryResults = [{primaryKeyField:'rowid',data:{Count:1,Items:[
      {rowid:mode==='original'?'NEW':'OTHER',salary:200,lingma_sys_key:'FRESH',lingma_sys_params:{e:['salary']}},
    ]}}]
    f.messages.length = 0
    await save()
    expect(http.saveRequests).toHaveLength(1)
    expect(view.hasUnconfirmedSave).toBe(mode==='other')
    if (mode==='other') {
      expect(f.messages).toEqual([{type:'warning',message:expect.stringContaining('待核验')}])
      expect(view.dirtyTracking.isPendingCreate('NEW')).toBe(true)
    } else {
      expect(f.messages.map(item=>item.message)).toEqual(['已核验原提交，本次未重复提交','continued'])
      expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
    }
  } finally {ds.destroy();f.dispose()}
})

it.each(['editing','staged'])('keeps a selected sibling %s draft separate from read-only verification', async state => {
  const f = await fixture()
  try {
    const other = f.dataSet.getView('DataViewDefinition','other')!
    await other.refresh()
    await f.loseFirstSave()
    const id = f.key('two')
    other.updateEditingValue(id,'pageSize',74)
    if (state === 'staged') await other.applyEditingRows([id])
    const action = {...f.desc,views:[{tableName:'DataViewDefinition',viewId:'other',ids:[id]},
      {tableName:'DataViewDefinition',ids:[f.key('one')]}]}
    await f.saveAndContinue(action)
    expect(f.writes).toHaveLength(1)
    expect(f.view.hasUnconfirmedSave).toBe(false)
    expect(f.read().tables.Parents.views.two.pageSize).toBe(20)
    expect(other.hasEditingChanges(id) || other.dirtyTracking.hasPendingChanges(id)).toBe(true)
    expect(f.messages).toEqual([{type:'warning',message:'本次只核验了原提交，新修改仍待保存'}])
    await f.saveAndContinue(action)
    expect(f.writes).toHaveLength(2)
    expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
    expect(f.read().tables.Parents.views.two.pageSize).toBe(74)
    expect(f.messages.slice(1).map(item=>item.message)).toEqual(['全部保存成功','confirmed-only'])
  } finally {f.dispose()}
})

it('reports a completion failure after verification without claiming a new write', async () => {
  const f = await fixture()
  try {
    await f.loseFirstSave()
    f.dataSet.setSaveCompletionHandler(() => {throw new Error('Plan unavailable')})
    await f.saveAndContinue()
    expect(f.writes).toHaveLength(1)
    expect(f.view.hasUnconfirmedSave).toBe(false)
    expect(f.messages).toEqual([{type:'warning',message:'已核验原提交，后续处理失败：Plan unavailable'}])
  } finally {f.dispose()}
})

it.each(['receipt','unknown','return','retired','active'])('isolates feedback when the enterprise changes during a save: %s', async mode => {
  const http = new DataSpaceFixtureHttpClient(), {ds,view,api} = connectedView(http)
  const f = await fixture()
  const session = api.session.get()!
  let generation = 0
  ds.bindFormalQueryGuard(() => {if (generation !== 0) throw Error('retired generation')})
  const ctx = {...f.ctx,getDataSet:(id:string)=>id==='FORM-1'?ds:null}
  let release = () => {}
  http.saveGate = new Promise<void>(resolve => {release = resolve})
  try {
    ds.tables['Payroll']!.crudConfig = {requireOriginalReceipt:true}
    await view.loadFromServer()
    view.updateEditingValue('ROW-1','salary',120)
    if (mode === 'unknown') http.saveError = Error('lost receipt')
    const action = executeActionDescriptor({action:'save-dataset',scenarioId:'FORM-1',
      views:[{tableName:'Payroll',viewId:'list'}],then:{action:'show-message',message:'continued'}},ctx)
    await vi.waitFor(() => expect(http.saveRequests).toHaveLength(1))
    if (mode !== 'active') generation++
    if (mode !== 'retired' && mode !== 'active') {
      api.session.save({...session,identity:{...session.identity,enterpriseId:'B',enterpriseShortName:'second'},
        enterprise:{...session.enterprise,id:'B',shortName:'second',name:'B',code:'B',shortCode:'B'}})
      if (mode === 'return') api.session.save(session)
    }
    release()
    await action
    expect(http.saveRequests).toHaveLength(1)
    expect(http.saveRequests[0]?.headers).toMatchObject({'tenant-id':'test'})
    expect(ds.saveJournal.batchId).toBeTruthy()
    expect(view.hasUnconfirmedSave).toBe(mode !== 'retired' && mode !== 'active')
    if (mode === 'active') expect(f.messages.at(-1)?.message).toBe('continued')
    else expect(f.messages).toEqual([])
  } finally {release();ds.destroy();f.dispose()}
})

it.each(['missing','foreign','duplicate','failed-view','failed-row','editing','count','invalid','valid'])(
  'checks individual receipts before continuing a successful batch (%s)', async mode => {
    const f = await fixture()
    try {
      f.view.updateEditingValue(f.key('one'), 'pageSize', 43)
      const save = f.dataSet.saveChanges.bind(f.dataSet)
      vi.spyOn(f.dataSet,'saveChanges').mockImplementationOnce(async options => {
        const result = await save(options)
        const receipt = result.data!
        const row = receipt.viewResults[0]!
        if (mode === 'missing') receipt.viewResults = []
        if (mode === 'foreign') row.viewId = 'other'
        if (mode === 'duplicate') {
          receipt.viewResults.push({...row})
          receipt.viewCount++
          receipt.savedCount += row.savedCount
          receipt.appliedEditingRows += row.appliedEditingRows
        }
        if (mode === 'failed-view') receipt.failedViews.push({tableName:row.tableName,viewId:row.viewId})
        if (mode === 'failed-row') row.failedIds.push(f.key('one'))
        if (mode === 'editing') row.failedEditingRows++
        if (mode === 'count') receipt.savedCount++
        if (mode === 'invalid') receipt.savedCount = row.savedCount = -1
        return result
      })
      await f.saveAndContinue()
      expect(f.writes).toHaveLength(1)
      expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
      if (mode === 'valid') expect(f.messages.map(item=>item.message)).toEqual(['全部保存成功','confirmed-only'])
      else expect(f.messages).toEqual([{type:'warning',message:expect.stringMatching(/回执.*核验原提交/)}])
    } finally {f.dispose()}
  },
)

it.each(['erased','misdirected','inflated','extra','valid','empty'])('checks selected views with the same row key (%s)', async mode => {
  const f = await fixture()
  try {
    const other = f.dataSet.getView('DataViewDefinition','other')!
    await other.refresh()
    const id = f.key('one')
    if (mode !== 'empty') f.view.updateEditingValue(id,'pageSize',43)
    other.updateEditingValue(f.key('two'),'pageSize',77)
    const save = f.dataSet.saveChanges.bind(f.dataSet)
    vi.spyOn(f.dataSet,'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      const receipt = result.data!
      if (mode === 'erased') {
        receipt.viewResults = []
        receipt.savedCount = receipt.appliedEditingRows = 0
      }
      if (mode === 'extra') {
        receipt.viewResults.push({...receipt.viewResults[0]!,viewId:'other'})
        receipt.savedCount *= 2
        receipt.appliedEditingRows *= 2
      }
      if (mode === 'inflated') receipt.savedCount = receipt.viewResults[0]!.savedCount = 2
      if (mode === 'misdirected') receipt.viewResults[0]!.viewId = 'other'
      return result
    })
    await f.saveAndContinue({...f.desc,views:[
      {tableName:'DataViewDefinition',ids:[id]},
      {tableName:'DataViewDefinition',viewId:'other',ids:[id]},
    ]})
    expect(f.writes).toHaveLength(mode === 'empty' ? 0 : 1)
    expect(f.read().tables.Parents.views).toMatchObject({one:{pageSize:mode === 'empty' ? 10 : 43},two:{pageSize:20}})
    expect(other.getEditingRow(f.key('two'))?.['pageSize']).toBe(77)
    if (mode === 'valid') expect(f.messages.map(item=>item.message)).toEqual(['全部保存成功','confirmed-only'])
    else if (mode === 'empty') expect(f.messages).toEqual([{type:'info',message:'本轮未提交更改'}])
    else expect(f.messages).toEqual([{type:'warning',message:expect.stringMatching(/回执.*核验原提交/)}])
  } finally {f.dispose()}
})

it.each(['direct','confirm','during-confirm','current'])('retains later edits until the original receipt is checked (%s)',async mode=>{
  const f=await fixture()
  try {
    const id=f.key('one')
    const lose=async()=>{
      await f.loseFirstSave()
      f.view.updateEditingValue(id,'pageSize',58)
      f.view.setCurrentRowById(id)
      return f.dataSet.saveJournal.batchId
    }
    let batch:string|null=null
    if(mode==='during-confirm'){
      f.view.updateEditingValue(id,'pageSize',43)
      f.pageService.showConfirm.mockImplementationOnce(async()=>{batch=await lose();return true})
    }else batch=await lose()
    const ctx={...f.ctx,getDataSource:()=>f.view}
    await executeActionDescriptor({action:'discard-changes',target:mode==='current'?'current':'all',
      ...(mode.includes('confirm')?{confirmMessage:'取消本地修改？'}:{}),
      then:{action:'show-message',message:'discarded'}},ctx)
    expect(f.pageService.showConfirm).toHaveBeenCalledTimes(mode==='during-confirm'?1:0)
    expect(f.view.getEditingPatch(id)).toEqual({pageSize:58})
    expect(f.view.hasUnconfirmedSave).toBe(true)
    expect(f.dataSet.saveJournal.batchId).toBe(batch)
    expect(f.messages).toEqual([{type:'warning',message:expect.stringMatching(/核验原提交/)}])
    await f.saveAndContinue()
    expect(f.writes).toHaveLength(1)
    expect(f.view.hasUnconfirmedSave).toBe(false)
    expect(f.view.getEditingPatch(id)).toEqual({pageSize:58})
  } finally {f.dispose()}
})

it('blocks discard while saving, then allows cancellation of only the remaining local edit',async()=>{
  const f=await fixture()
  const id=f.key('one')
  let release!:()=>void
  f.gate(new Promise<void>(resolve=>{release=resolve}))
  const discard=()=>executeActionDescriptor({action:'discard-changes',target:'all',confirmMessage:'取消本地修改？'},
    {...f.ctx,getDataSource:()=>f.view})
  try {
    f.view.updateEditingValue(id,'pageSize',43)
    const saving=executeSaveDataSet(f.desc,f.ctx)
    await vi.waitFor(()=>expect(f.writes).toHaveLength(1))
    f.view.updateEditingValue(id,'pageSize',58)
    await discard()
    expect(f.pageService.showConfirm).not.toHaveBeenCalled()
    expect(f.messages).toEqual([{type:'warning',message:expect.stringContaining('正在保存')}])
    expect(f.view.getEditingPatch(id)).toEqual({pageSize:58})
    release()
    await saving
    await discard()
    expect(f.pageService.showConfirm).toHaveBeenCalledOnce()
    expect(f.view.hasEditingChanges()).toBe(false)
    expect(f.view.getEditingRow(id)?.['pageSize']).toBe(43)
    expect(f.read().tables.Parents.views.one.pageSize).toBe(43)
    expect(f.writes).toHaveLength(1)
  } finally {release();f.dispose()}
})
