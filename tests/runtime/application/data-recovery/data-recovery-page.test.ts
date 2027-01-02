import {expect, it, vi} from 'vitest'
import {config, flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {SystemPageIdentityPool} from '../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import {createMemoryHistory, createRouter, RouterView, useRoute} from 'vue-router'
import ElementPlus from 'element-plus'
import {DataSet, DataSpaceRuntimeApi, bindDataSetReadonlyCommandQuery, getSparkNodeChildren, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {businessRowReader} from '@/views/features/system/data-recovery/ui/recovery-business-readback'
import {RendererTable, Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import * as scenarioLoader from '@/platform-adapters/data-space/runtime'
import DataRecoveryPage from '@/views/features/system/data-recovery/ui/data-recovery-page.vue'
import {DataRecoverySession} from '@/views/features/system/data-recovery/ui/data-recovery-session'
import {provideTestPageService} from '../../../support/helpers/page-service-host'

vi.mock('@/views/features/system/data-recovery/ui/tool/style.css?raw', async () => {
  const {readFileSync} = await import('node:fs')
  return {default: readFileSync('src/views/features/system/data-recovery/ui/tool/style.css', 'utf8')}
})

type RecoveryQueryResult = Awaited<ReturnType<Parameters<DataView['bindQueryExecutor']>[0]['executeQuery']>>

async function bindRecoveryRows(view: DataView, rows: readonly DataRow[], options: Readonly<{
  allowAdd?: boolean
  editableFields?: readonly string[]
  rejectSave?: boolean
  allowUnfilteredProbe?: boolean
  stored?: DataRow[]
  pkRead?: 'visible' | 'invisible' | 'masked'
  probeQuery?: 'deny' | 'incomplete'
  onProbe?: () => void
  onSaved?: (change: Readonly<{added: readonly DataRow[]; changed: readonly DataRow[]}>) => void
}> = {}) {
  const editable = new Set(options.editableFields ?? [])
  const pkRead = options.pkRead ?? 'visible'
  let next = 0
  const stored = options.stored ?? structuredClone([...rows])
  let pending = false
  type Save = NonNullable<Parameters<DataView['bindQueryExecutor']>[0]['save']>
  let lost: Awaited<ReturnType<Save>> | undefined
  let loseReceipt = false
  const writes = vi.fn()
  const verify = vi.fn()
  const probeRows = vi.fn((items: DataRow[]) => items)
  const query = (items = stored): RecoveryQueryResult => ({
    rows: structuredClone(items), total: items.length, resultPrimaryKey: 'rowid', countReported: true,
    assertIdentity: () => undefined,
    rowKey: row => row['rowid'],
    fieldAccess: (_key, field) => ({
      read: field === 'rowid' ? pkRead : 'visible' as const,
      write: editable.has(field) ? 'allowed' as const : 'denied' as const,
      component: field === 'rowid' && pkRead !== 'visible' ? 'hidden' as const
        : editable.has(field) ? 'editable' as const : 'readonly' as const,
      required: false,
      writeMode: editable.has(field) ? 'editable' as const : 'readonly' as const,
    }),
    readFieldAccess: (_row, field) => field === 'rowid' ? pkRead : 'visible' as const,
    newRowFieldAccess: field => ({read: 'visible' as const,
      write: options.allowAdd === true && field !== 'rowid' ? 'allowed' as const : 'denied' as const, required: false}),
    prepareNewRow: input => ({...input, rowid: `R${++next}`}),
    addActionState: available => options.allowAdd === true && available !== false ? 'enabled' as const : 'disabled' as const,
    editActionState: (_key, available) => editable.size > 0 && available !== false ? 'enabled' as const : 'disabled' as const,
    deleteActionState: () => 'disabled' as const,
    createChildActionState: () => 'disabled' as const,
    viewActionState: () => 'enabled' as const,
  })
  view.bindQueryExecutor({
    executeQuery: async probe => {
      if (probe === view) return query()
      options.onProbe?.()
      if (options.probeQuery === 'deny') throw Error('business query denied')
      if (options.allowUnfilteredProbe === true && probe.filterExpression === undefined) {
        const items = options.probeQuery === 'incomplete' ? stored.slice(0, Math.max(stored.length - 1, 0)) : stored
        return {...query(items), total: stored.length + (options.probeQuery === 'incomplete' ? 1 : 0)}
      }
      const filter = probe.filterExpression
      if (!filter || !('field' in filter) || filter.field !== 'rowid' || filter.operator !== 'eq') throw Error('expected exact registration filter')
      return query(probeRows(structuredClone(stored.filter(item => item['rowid'] === filter.value))))
    },
    ...(options.allowAdd ? {
      hasUnconfirmedSave: () => pending,
      verifyPendingSave: async command => {
        if (!pending || !lost) throw Error('missing original receipt')
        verify(command.changes[0])
        pending = false
        return lost
      },
      save: async command => {
        if (options.rejectSave) throw new Error('owner rejected undo')
        const change = command.changes[0]
        if (!change || command.changes.length !== 1) throw new Error('expected one recovery capture')
        const {added = [], changed = [], deleted = []} = change.changes
        if (pending) throw Error('unexpected replay')
        else {
          writes(change)
          stored.push(...structuredClone(added).map(row => ({status: 0, ...row})))
          for (const patch of changed) {
            const row = stored.find(item => item['rowid'] === patch['rowid'])
            if (!row) throw new Error('missing recovery row')
            Object.assign(row, patch)
          }
          options.onSaved?.({added, changed})
          if (loseReceipt) {
            loseReceipt = false
            lost = [{metaName: view.tableName, added, changed, deleted,
              changedFields: changed.map(row => Object.keys(row).filter(field => field !== 'rowid')), context: query()}]
            pending = true
            throw new Error('receipt lost')
          }
        }
        pending = false
        return [{metaName: view.tableName, added, changed, deleted,
          changedFields: changed.map(row => Object.keys(row).filter(field => field !== 'rowid')), context: query()}]
      },
    } : {}),
  })
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  return {writes, verify, probeRows, loseNextReceipt: () => {loseReceipt = true}}
}

async function recoverySessionFixture(
  confirm: (message:string)=>Promise<boolean> = async () => true,
  rejectTargetSave = false,
  {directory, syncLive = true, businessPkRead, businessQuery, onBusinessProbe, ...recoveredScope}: Readonly<Partial<Record<'sys_id' | 'db_id' | 'table_id', string>> & {
    data_id?: string | number
    status?: unknown
    directory?: DataRow[]
    syncLive?: boolean
    businessPkRead?: 'visible' | 'invisible' | 'masked'
    businessQuery?: 'deny' | 'incomplete'
    onBusinessProbe?: () => void
  }> = {},
) {
  const models = {
    Base_AppSystemList: ['rowid'],
    Base_AppAndSource_Relation: ['rowid', 'conid', 'conName'],
    _Base_TblList: ['rowid', 'tblname', 'dbid'],
    获取软删除的数据: ['rowid', 'data'],
    获取表数据: ['rowid', 'data'],
    Base_TableData_Recovery: ['rowid', 'sys_id', 'db_id', 'data_id', 'table_id', 'status'],
  }
  const dataSet = DataSet.fromJson({scenarioId: 'RECOVERY-SESSION', tables: Object.fromEntries(
    Object.entries(models).map(([modelName, columns]) => [modelName, {
      modelBinding: {modelId: modelName, modelName},
      columns: columns.map(name => ({name, type: name === 'status' ? 'number' : 'string', isPrimaryKey: name === 'rowid'})),
      views: {default: {autoLoad: false, autoCurrentFirst: false}},
    }]),
  )})
  const view = (model: string) => {
    const found = dataSet.getView(model)
    if (!found) throw new Error(`missing ${model}`)
    return found
  }
  const application = view('Base_AppSystemList')
  const database = view('Base_AppAndSource_Relation')
  const table = view('_Base_TblList')
  const source = view('获取软删除的数据')
  const business = view('获取表数据')
  const target = view('Base_TableData_Recovery')
  source.queryContext = {table: 'Example', dbname: 'Main', dbid: 'DB-1'}
  business.queryContext = {TbName: 'Example', DbId: 'DB-1'}
  const live: DataRow[] = [{rowid: recoveredScope.data_id ?? 'DATA-2', data: 'live'}]
  const [owner] = await Promise.all([
    bindRecoveryRows(target, [{rowid: 'REC-1', sys_id: 'APP-1', db_id: 'DB-1', data_id: 'DATA-2',
      table_id: 'T-1', status: 0, ...recoveredScope}], {allowAdd: true, editableFields: ['status'], rejectSave: rejectTargetSave,
      onSaved: ({added, changed}) => {
        if (!syncLive) return
        for (const row of added) {
          if (!live.some(item => item['rowid'] === row['data_id'])) live.push({rowid: row['data_id'], data: 'live'})
        }
        for (const patch of changed) {
          if (patch['status'] !== 1) continue
          const original = target.rows.find(item => item['rowid'] === patch['rowid']) ?? storedRecoveryDataId(target, patch['rowid'])
          const dataId = original?.['data_id'] ?? 'DATA-2'
          const index = live.findIndex(item => item['rowid'] === dataId)
          if (index >= 0) live.splice(index, 1)
        }
      }}),
    bindRecoveryRows(application, [{rowid: 'APP-1'}, {rowid: 'APP-2'}]),
    bindRecoveryRows(database, [{rowid: 'DB-ROW', conid: 'DB-1', conName: 'Main'}, {rowid: 'DB-ROW-2', conid: 'DB-2'}]),
    bindRecoveryRows(table, directory ?? [{rowid: 'T-1', tblname: 'Example', dbid: 'DB-1'}]),
    bindRecoveryRows(source, [{rowid: 'DATA-1', data: 'deleted'}], {editableFields: ['data']}),
    bindRecoveryRows(business, live, {stored: live, allowUnfilteredProbe: true,
      ...(businessPkRead === undefined ? {} : {pkRead: businessPkRead}),
      ...(businessQuery === undefined ? {} : {probeQuery: businessQuery}),
      ...(onBusinessProbe === undefined ? {} : {onProbe: onBusinessProbe})}),
  ])
  application.setCurrentRowById('APP-1')
  database.setCurrentRowById('DB-ROW')
  table.setCurrentRowById('T-1')
  const isCurrentTable = vi.fn((id: string) => id === 'T-1')
  const assertCurrent = vi.fn()
  const confirmation = vi.fn(confirm)
  const session = new DataRecoverySession({
    target, source, business, owners: {table, database, application}, confirm: confirmation,
    assertCurrent, assertOperationCurrent: assertCurrent, isCurrentTable,
  })
  return {dataSet, session, source, business, live, target, application, database, table, confirmation, owner}
}

function storedRecoveryDataId(target: DataView, id: unknown): DataRow | undefined {
  return target.rows.find(item => item['rowid'] === id)
}

it('isolates pending table fields and blocks navigation release until the original recovery receipt is verified', async () => {
  const scenarioId = '70D5D8FACCC201A822F64B16A441BE8F'
  const models = {
    Base_AppSystemList: ['rowid', 'AppDesc', 'AppName'],
    Base_AppAndSource_Relation: ['rowid', 'conName', 'conid'],
    _Base_TblList: ['rowid', 'tbldesc', 'tblname', 'dbid'],
    Base_TblField: ['rowid', 'tblid', 'enname', 'cnname'],
    获取软删除的数据: ['rowid', 'before', 'after'],
    获取表数据: ['rowid', 'before', 'after'],
    Base_TableData_Recovery: ['rowid', 'sys_id', 'db_id', 'data_id', 'status', 'recovery_date', 'table_id', 'recovery_userid'],
  }
  const directoryModels = new Set(['Base_TblField', '_Base_TblList', 'Base_AppAndSource_Relation'])
  const ds = DataSet.fromJson({scenarioId, tables: Object.fromEntries(Object.entries(models).map(([modelName, names]) => [modelName, {
    ...(directoryModels.has(modelName)
      ? {resourceType: 'logical-view', resourceId: modelName}
      : {modelBinding: {modelId: modelName, modelName}}),
    columns: names.map(name => ({name, type: 'string', isPrimaryKey: name === 'rowid'})),
    views: {default: {autoLoad: false, queryConfig: {pagination: 'none'}}},
  }]))})
  const tables = ds.getView('_Base_TblList')!, fields = ds.getView('Base_TblField')!
  const databases = ds.getView('Base_AppAndSource_Relation')!, all = ds.getView('获取表数据')!
  let fieldRows = [{rowid: 'F1', tblid: 'T1', enname: 'before', cnname: '原字段'}]
  let pendingFields: Promise<typeof fieldRows> | undefined
  let remainingFields = 0
  bindDataSetReadonlyCommandQuery(fields, {resource: {resourceType: 'logical-view', resourceId: fields.tableName}, guard: () => {},
    loadPage: async () => {
      const rows = await (pendingFields ?? fieldRows)
      return {rows, total: rows.length + remainingFields}
    },
  })
  bindDataSetReadonlyCommandQuery(databases, {resource: {resourceType: 'logical-view', resourceId: databases.tableName}, guard: () => {}, loadRows: async () => [{rowid: 'D', conid: 'DB1', conName: '原库'}]})
  bindDataSetReadonlyCommandQuery(tables, {resource: {resourceType: 'logical-view', resourceId: tables.tableName}, guard: () => {}, loadRows: async () => [{rowid: 'T1', tblname: 'First', dbid: 'DB1'}, {rowid: 'T2', tblname: 'Second', dbid: 'DB1'}]})
  await Promise.all([fields.refresh(), databases.refresh(), tables.refresh()])
  const apps = ds.getView('Base_AppSystemList')!
  await bindRecoveryRows(apps, [{rowid: 'APP'}])
  ds.getView('获取软删除的数据')!.queryContext = {table: 'Second', dbid: 'DB1', dbname: '原库'}
  await bindRecoveryRows(ds.getView('获取软删除的数据')!, [{rowid: 'DEL', after: '已删除'}])
  const live: DataRow[] = []
  const owner = await bindRecoveryRows(ds.getView('Base_TableData_Recovery')!, [], {allowAdd: true, onSaved: ({added, changed}) => {
    for (const row of added) live.push({rowid: row['data_id']})
    for (const patch of changed) {
      if (patch['status'] !== 1) continue
      const index = live.findIndex(item => item['rowid'] === 'DEL')
      if (index >= 0) live.splice(index, 1)
    }
  }})
  await bindRecoveryRows(all, live, {stored: live, allowUnfilteredProbe: true})
  databases.setCurrentRowById('D')
  tables.setCurrentRowById('T1')
  const loader = vi.spyOn(scenarioLoader, 'loadLowcodeRuntimeScenario').mockResolvedValue(ds)
  registerAllRenderers()
  const allRead = vi.spyOn(all, 'refresh').mockResolvedValue(undefined)
  const path = '/apps/APP/recovery'
  const pool = new SystemPageIdentityPool()
  const confirmation = vi.fn(async () => true)
  let originalId = ''
  const host = defineComponent({setup() {
    vi.spyOn(provideTestPageService(router), 'showConfirm').mockImplementation(confirmation)
    const route = useRoute()
    const instance = pool.get(route, {scope: 'application', path, nodeId: 'RECOVERY', title: '数据恢复',
      pageId: 'RECOVERY', explicitQuery: {}, component: DataRecoveryPage})
    originalId = instance.instanceId
    return () => h(instance.view)
  }})
  const router = createRouter({history: createMemoryHistory(), routes: [{path, component: host,
    meta: {nodeId: 'RECOVERY', blueprintScenarioId: scenarioId, systemPageIdentityState: 'resolved'}}]})
  await router.push(path)
  const originalStubs = config.global.stubs
  // 全局列替身只传空行，恢复动作必须消费真实表格给出的业务行。
  const stubs = {...originalStubs}
  for (const name of ['SparkComponentRenderer', 'spark-component-renderer', 'el-table', 'el-table-column', 'el-button']) delete stubs[name]
  config.global.stubs = stubs
  const wrapper = mount(RouterView, {global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  try {
    const columnsOf = (modelName: string) => {
      const table = wrapper.findAllComponents(RendererTable).find(item => item.props('dataViewKey') === `${scenarioId}@${modelName}@default`)
      return table ? getSparkNodeChildren(table.props('children')).map(node => node.props) : undefined
    }
    const deletedFields = () => columnsOf('获取软删除的数据')?.map(props => props?.['field'])
    await vi.waitFor(() => expect(deletedFields()).toEqual(['before']))
    tables.setCurrentRowById('T2')
    await flushPromises()
    const pageRoot = wrapper.get('.spark-page-container')
    const scope = `[data-page="${pageRoot.attributes('data-page')}"].spark-page-container`
    expect(wrapper.get('style').element.textContent).toContain(`${scope} .recovery-page__body`)
    expect(deletedFields()).toEqual([])
    fieldRows = [...fieldRows, {rowid: 'F2', tblid: 'T2', enname: 'after', cnname: '新字段'}]
    await fields.refresh()
    await vi.waitFor(() => expect(deletedFields()).toEqual(['after']))
    let resolveFields!: (rows: typeof fieldRows) => void
    pendingFields = new Promise(resolve => {resolveFields = resolve})
    const refreshing = fields.refresh()
    try {
      await flushPromises()
      expect(deletedFields()).toEqual([])
    } finally {
      resolveFields(fieldRows)
      await refreshing
      pendingFields = undefined
    }
    await vi.waitFor(() => expect(deletedFields()).toEqual(['after']))
    remainingFields = 1
    await fields.refresh()
    expect(fields.total).toBe(3)
    await vi.waitFor(() => expect(deletedFields()).toEqual([]))
    remainingFields = 0
    await fields.refresh()
    await vi.waitFor(() => expect(deletedFields()).toEqual(['after']))
    expect(allRead).not.toHaveBeenCalled()
    const selectTab = async (name: string) => {
      await wrapper.get(`[role="tab"]#tab-${name}`).trigger('click')
      await flushPromises()
    }
    all.queryContext = {TbName: 'First', DbId: 'DB1'}
    await selectTab('all')
    expect(allRead).not.toHaveBeenCalled()
    await selectTab('deleted')
    all.queryContext = {TbName: 'Second', DbId: 'DB1'}
    await selectTab('all')
    expect(allRead).toHaveBeenCalledTimes(1)
    expect(columnsOf('获取表数据')).toEqual([
      expect.objectContaining({field: 'after', label: '新字段', readonly: true, sortable: false}),
    ])
    await selectTab('deleted')
    apps.setCurrentRowById('APP')
    await flushPromises()
    owner.loseNextReceipt()
    const button = (label: string) => wrapper.findAll('button').find(item => item.text() === label)
    await button('恢复')!.trigger('click')
    await flushPromises()
    expect(confirmation).toHaveBeenCalledOnce()
    expect(owner.writes).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      changes: expect.objectContaining({added: [expect.objectContaining({
        sys_id: 'APP', db_id: 'DB1', table_id: 'T2', data_id: 'DEL',
      })]}),
    }))
    const {batchId} = ds.saveJournal
    expect(batchId).toEqual(expect.any(String))
    const verify = vi.spyOn(ds, 'verifySaveJournalAndRead')
    expect(() => pool.assertClean()).toThrow()
    expect(() => pool.close(originalId)).toThrow()
    expect(pool.getById(originalId, () => false)).toBeUndefined()
    expect(pool.getById(originalId, () => true)?.isDirty).toBe(true)
    expect(wrapper.text()).toContain('恢复登记结果待核验')
    expect(button('恢复')!.attributes('disabled')).toBeDefined()
    expect(owner.verify).not.toHaveBeenCalled()
    owner.probeRows.mockReturnValueOnce([])
    await button('核验原保存结果')!.trigger('click')
    await vi.waitFor(() => expect(owner.verify).toHaveBeenCalledOnce())
    await flushPromises()
    expect(owner.writes).toHaveBeenCalledOnce()
    expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      batchId, receiptViews: [ds.getView('Base_TableData_Recovery')],
    }))
    await vi.waitFor(() => expect(wrapper.text()).toContain('未读到原登记'))
    expect(button('恢复')!.attributes('disabled')).toBeDefined()
    tables.setCurrentRowById('T1')
    await flushPromises()
    expect(button('重新读取原登记')).toBeUndefined()
    expect(wrapper.text()).not.toContain('未读到原登记')
    tables.setCurrentRowById('T2')
    await vi.waitFor(() => expect(button('重新读取原登记')).toBeDefined())
    expect(button('恢复')!.attributes('disabled')).toBeDefined()
    await button('重新读取原登记')!.trigger('click')
    await vi.waitFor(() => expect(owner.probeRows).toHaveBeenCalledTimes(2))
    await flushPromises()
    expect(button('重新读取原登记')).toBeUndefined()
    expect(owner.writes).toHaveBeenCalledOnce()
    expect(owner.verify).toHaveBeenCalledOnce()
    expect(pool.getById(originalId, () => true)?.isDirty).toBe(false)
    expect(() => pool.assertClean()).not.toThrow()
    await selectTab('recovered')
    expect(columnsOf('Base_TableData_Recovery')?.map(props => props?.['field'])).toEqual(
      ['sys_id', 'db_id', 'data_id', 'recovery_date', 'table_id', 'recovery_userid'],
    )
    expect(pool.close(originalId)).toBe(true)
    expect(pool.getById(originalId, () => true)).toBeUndefined()
  } finally {
    wrapper.unmount()
    config.global.stubs = originalStubs
    loader.mockRestore()
    allRead.mockRestore()
  }
})

it('keeps restore and undo eligibility tied to their distinct SPARK Data permissions', async () => {
  const fixture = await recoverySessionFixture()
  try {
    const deleted = fixture.source.rows[0]!
    const restored = fixture.target.rows[0]!
    const add = vi.spyOn(fixture.target, 'addActionState')
    const edit = vi.spyOn(fixture.target, 'editActionState')
    add.mockReturnValue('disabled')
    edit.mockReturnValue('enabled')
    expect(fixture.session.canRestore(deleted)).toBe(false)
    expect(fixture.session.canUndo(restored)).toBe(true)
    add.mockReturnValue('enabled')
    edit.mockReturnValue('disabled')
    expect(fixture.session.canRestore(deleted)).toBe(true)
    expect(fixture.session.canUndo(restored)).toBe(false)
    expect(fixture.confirmation).not.toHaveBeenCalled()
  } finally {
    fixture.dataSet.destroy()
  }
})

it('captures the exact deleted row and selected owners before a confirmed restore', async () => {
  const fixture = await recoverySessionFixture()
  try {
    const deleted = fixture.source.rows[0]!
    const sourceCheck = vi.fn(), tableCheck = vi.fn(), databaseCheck = vi.fn(), applicationCheck = vi.fn()
    vi.spyOn(fixture.source, 'captureReadRow').mockReturnValue(sourceCheck)
    vi.spyOn(fixture.table, 'captureReadRow').mockReturnValue(tableCheck)
    vi.spyOn(fixture.database, 'captureReadRow').mockReturnValue(databaseCheck)
    vi.spyOn(fixture.application, 'captureReadRow').mockReturnValue(applicationCheck)
    const add = vi.spyOn(fixture.target, 'addRow')
    vi.spyOn(fixture.dataSet, 'saveChanges')
    const sourceRefresh = vi.spyOn(fixture.source, 'requestRefresh')
    const targetRefresh = vi.spyOn(fixture.target, 'requestRefresh')

    await fixture.session.restore(deleted)

    expect(sourceCheck.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(tableCheck.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(databaseCheck.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(applicationCheck.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(fixture.source.captureReadRow).toHaveBeenCalledWith(deleted, ['rowid'])
    expect(fixture.table.captureReadRow).toHaveBeenCalledWith(fixture.table.currentRow, ['rowid'])
    expect(fixture.database.captureReadRow).toHaveBeenCalledWith(fixture.database.currentRow, ['conid'])
    expect(fixture.application.captureReadRow).toHaveBeenCalledWith(fixture.application.currentRow, ['rowid'])
    expect(add).toHaveBeenCalledWith({
      data_id: 'DATA-1', table_id: 'T-1', db_id: 'DB-1', sys_id: 'APP-1',
    })
    expect(fixture.dataSet.saveChanges).toHaveBeenCalledTimes(1)
    expect(fixture.dataSet.saveChanges).toHaveBeenCalledWith({views: [{
      tableName: 'Base_TableData_Recovery', viewId: 'default', ids: [expect.any(String)],
    }]})
    expect(sourceRefresh).toHaveBeenCalledOnce()
    expect(targetRefresh).toHaveBeenCalledOnce()
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.target.rows).toContainEqual(expect.objectContaining({data_id: 'DATA-1', table_id: 'T-1'}))
    expect(fixture.session.notice).toBe('恢复登记已确认')
  } finally {
    fixture.dataSet.destroy()
  }
})

it('does not stage a restore when its confirmation is cancelled', async () => {
  const fixture = await recoverySessionFixture(async () => false)
  try {
    const add = vi.spyOn(fixture.target, 'addRow')
    const save = vi.spyOn(fixture.dataSet, 'saveChanges')
    await fixture.session.restore(fixture.source.rows[0]!)
    expect(fixture.confirmation).toHaveBeenCalledWith('确认恢复该条数据吗？')
    expect(add).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  } finally {
    fixture.dataSet.destroy()
  }
})

it.each(['restore', 'undo'] as const)('verifies a lost %s receipt without replay', async action => {
  const fixture = await recoverySessionFixture()
  try {
    fixture.owner.loseNextReceipt()
    const save = vi.spyOn(fixture.dataSet, 'saveChanges')
    const verify = vi.spyOn(fixture.dataSet, 'verifySaveJournalAndRead')
    const sourceRefresh = vi.spyOn(fixture.source, 'requestRefresh')
    const view = action === 'restore' ? fixture.source : fixture.target

    await fixture.session[action](view.rows[0]!)
    expect(fixture.session.message).toContain('receipt lost')
    expect(fixture.session.message).toContain(action === 'restore' ? '恢复登记结果待核验' : '撤销恢复登记结果待核验')
    expect(fixture.session.message).not.toContain('失败')
    const {batchId} = fixture.dataSet.saveJournal
    expect(batchId).toEqual(expect.any(String))
    expect(fixture.session.pendingVerification).toBe(true)
    expect(fixture.session.verification()).toEqual({visible: true, disabled: false})
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.owner.verify).not.toHaveBeenCalled()
    expect(sourceRefresh).not.toHaveBeenCalled()

    await fixture.session.verify()
    expect(save).toHaveBeenCalledOnce()
    expect(verify).toHaveBeenCalledExactlyOnceWith({
      batchId, receiptViews: [fixture.target], readbackViews: [], discardNotApplied: true, requireOriginalReceipt: true,
    })
    expect(fixture.owner.verify).toHaveBeenCalledOnce()
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.pendingVerification).toBe(false)
    expect(sourceRefresh).toHaveBeenCalledExactlyOnceWith({defer: false})
    expect(fixture.target.rows).toContainEqual(expect.objectContaining(action === 'restore'
      ? {data_id: 'DATA-1', table_id: 'T-1'} : {rowid: 'REC-1', status: 1}))
  } finally {
    fixture.dataSet.destroy()
  }
})

it.each(['restore', 'undo'] as const)('preserves the confirmed %s and both failed reads after verifying the original receipt', async action => {
  const fixture = await recoverySessionFixture()
  try {
    fixture.owner.loseNextReceipt()
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    const batchId = fixture.dataSet.saveJournal.batchId
    expect(batchId).toEqual(expect.any(String))
    expect(fixture.session.pendingVerification).toBe(true)

    const sourceRead = vi.spyOn(fixture.source, 'requestRefresh').mockRejectedValueOnce(new Error('source unavailable'))
    const targetRead = vi.spyOn(fixture.target, 'requestRefresh').mockResolvedValueOnce({
      success: false, refreshStatus: 'failed', message: 'registration unavailable',
    })
    await fixture.session.verify()

    expect(fixture.dataSet.saveJournal).toMatchObject({batchId, completed: true})
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.owner.verify).toHaveBeenCalledOnce()
    expect(fixture.session.pendingVerification).toBe(false)
    expect(sourceRead).toHaveBeenCalledExactlyOnceWith({defer: false})
    expect(targetRead).toHaveBeenCalledExactlyOnceWith({defer: false})
    expect(fixture.session.notice).toBe(action === 'restore' ? '恢复登记已确认' : '撤销恢复登记已确认')
    expect(fixture.session.message).toContain('待恢复数据（source unavailable）')
    expect(fixture.session.message).toContain('已恢复数据（registration unavailable）')
  } finally {
    fixture.dataSet.destroy()
  }
})

it('undoes only the captured recovery status and refreshes after its readback', async () => {
  const fixture = await recoverySessionFixture()
  try {
    const recovered = fixture.target.rows[0]!
    const original = vi.fn()
    vi.spyOn(fixture.target, 'captureReadRow').mockReturnValue(original)
    const edit = vi.spyOn(fixture.target, 'updateEditingValue')
    vi.spyOn(fixture.dataSet, 'saveChanges')
    const sourceRefresh = vi.spyOn(fixture.source, 'requestRefresh')
    const targetRefresh = vi.spyOn(fixture.target, 'requestRefresh')

    await fixture.session.undo(recovered)
    expect(fixture.session.message).toBe('')

    expect(fixture.confirmation).toHaveBeenCalledWith('撤销恢复后，原数据将重新进入回收站。确认继续吗？')
    expect(fixture.target.captureReadRow).toHaveBeenCalledWith(recovered, ['rowid', 'data_id', 'table_id', 'db_id', 'sys_id', 'status'])
    expect(original).toHaveBeenCalledOnce()
    expect(edit).toHaveBeenCalledWith('REC-1', 'status', 1)
    expect(fixture.dataSet.saveChanges).toHaveBeenCalledWith({views: [{
      tableName: 'Base_TableData_Recovery', viewId: 'default', ids: ['REC-1'],
    }]})
    expect(sourceRefresh).toHaveBeenCalledOnce()
    expect(targetRefresh).toHaveBeenCalledOnce()
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('撤销恢复登记已确认')
  } finally {
    fixture.dataSet.destroy()
  }
})

it.each([{sys_id: 'APP-2'}, {db_id: 'DB-2'}, {table_id: 'T-2'}])(
  'does not offer undo for a registration outside the selected target (%o)', async scope => {
    const fixture = await recoverySessionFixture(undefined, false, scope)
    try {
      const original = fixture.target.rows[0]!
      expect(fixture.session.canUndo(original)).toBe(false)
      await fixture.session.undo(original)
      expect(fixture.confirmation).not.toHaveBeenCalled()
      expect(fixture.owner.writes).not.toHaveBeenCalled()
      expect(fixture.target.hasEditingChanges()).toBe(false)
    } finally { fixture.dataSet.destroy() }
  },
)

it.each(['application', 'database', 'same-key table'] as const)(
  'does not stage the original undo after the confirmed %s changes', async changed => {
    let confirmUndo: (approved: boolean) => void = () => undefined
    const confirmation = new Promise<boolean>(resolve => {confirmUndo = resolve})
    const fixture = await recoverySessionFixture(() => confirmation)
    try {
      const edit = vi.spyOn(fixture.target, 'updateEditingValue')
      const waiting = fixture.session.undo(fixture.target.rows[0]!)
      expect(fixture.confirmation).toHaveBeenCalledOnce()
      if (changed === 'application') fixture.application.setCurrentRowById('APP-2')
      else if (changed === 'database') fixture.database.setCurrentRowById('DB-ROW-2')
      else {
        const oldTable = fixture.table.currentRow
        await fixture.table.refresh()
        fixture.table.setCurrentRowById('T-1')
        expect(fixture.table.currentRow).not.toBe(oldTable)
      }
      confirmUndo(true)
      await waiting
      expect(edit).not.toHaveBeenCalled()
      expect(fixture.owner.writes).not.toHaveBeenCalled()
      expect(fixture.target.rows[0]?.['status']).toBe(0)
    } finally { fixture.dataSet.destroy() }
  },
)

it.each(['restore', 'undo'] as const)(
  'settles the original %s without refreshing a new application scope with the same table', async action => {
    const fixture = await recoverySessionFixture()
    try {
      const sourceRefresh = vi.spyOn(fixture.source, 'requestRefresh')
      const targetRefresh = vi.spyOn(fixture.target, 'requestRefresh')
      fixture.owner.writes.mockImplementationOnce(() => fixture.application.setCurrentRowById('APP-2'))
      const view = action === 'restore' ? fixture.source : fixture.target
      await fixture.session[action](view.rows[0]!)
      expect(fixture.owner.writes).toHaveBeenCalledOnce()
      expect(fixture.dataSet.saveJournal.views).toMatchObject([{state: 'applied'}])
      expect(sourceRefresh).not.toHaveBeenCalled()
      expect(targetRefresh).not.toHaveBeenCalled()
      expect(fixture.session.notice).toBe('')
    } finally { fixture.dataSet.destroy() }
  },
)

it.each(['restore', 'undo'] as const)('does not submit %s if an application switch follows local staging', async action => {
  const fixture = await recoverySessionFixture()
  try {
    const switchApplication = () => fixture.application.setCurrentRowById('APP-2')
    fixture.target.events.on(action === 'restore' ? 'rowsChanged' : 'editingFieldChanged', switchApplication)
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    expect(fixture.application.currentRow?.['rowid']).toBe('APP-2')
    expect(fixture.owner.writes).not.toHaveBeenCalled()
    expect(fixture.target.hasEditingChanges()).toBe(false)
    expect(fixture.target.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(fixture.session.notice).toBe('')
  } finally { fixture.dataSet.destroy() }
})

it.each(['restore', 'undo'] as const)('stops the second %s read when the first read changes application', async action => {
  const fixture = await recoverySessionFixture()
  try {
    const sourceRefresh = vi.spyOn(fixture.source, 'requestRefresh').mockImplementationOnce(async () => {
      fixture.application.setCurrentRowById('APP-2')
      return {success: true, refreshStatus: 'read'}
    })
    const targetRefresh = vi.spyOn(fixture.target, 'requestRefresh')
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.dataSet.saveJournal.views).toMatchObject([{state: 'applied'}])
    expect(sourceRefresh).toHaveBeenCalledOnce()
    expect(targetRefresh).not.toHaveBeenCalled()
    expect(fixture.session.notice).toBe('')
  } finally { fixture.dataSet.destroy() }
})

it.each(['restore','undo'] as const)('does not confirm %s after the original edit is withdrawn', async action => {
  const fixture = await recoverySessionFixture()
  try {
    const save = fixture.dataSet.saveChanges.bind(fixture.dataSet)
    vi.spyOn(fixture.dataSet, 'saveChanges').mockImplementationOnce(selection => {
      const ids = selection?.views?.[0]?.ids
      if (!ids?.length) throw new Error('missing original recovery selection')
      fixture.target.discardPendingChanges(ids)
      return save(selection)
    })
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    expect(fixture.owner.writes).not.toHaveBeenCalled()
    expect(fixture.target.rows).toHaveLength(1)
    expect(fixture.target.rows[0]).toMatchObject({rowid: 'REC-1', status: 0})
    expect(fixture.session.notice).toBe('')
    expect(fixture.session.message).toContain('原记录没有已确认的保存回执')
  } finally {fixture.dataSet.destroy()}
})

it('preserves the confirmed recovery registration when its list cannot be read', async () => {
  const fixture = await recoverySessionFixture()
  try {
    vi.spyOn(fixture.source, 'requestRefresh').mockResolvedValueOnce({
      success: false, refreshStatus: 'failed', message: 'source unavailable',
    })
    await fixture.session.restore(fixture.source.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('恢复登记已确认')
    expect(fixture.session.message).toBe('恢复记录已确认，列表回读失败：待恢复数据（source unavailable）')
  } finally {fixture.dataSet.destroy()}
})

it('clears a definitely rejected undo patch and leaves the recovery session usable',async()=>{
  const fixture=await recoverySessionFixture(undefined,true)
  try{
    const row=fixture.target.rows[0]!
    fixture.source.updateEditingValue('DATA-1','data','unrelated source draft')
    await fixture.session.undo(row)
    expect(fixture.session.message).toContain('owner rejected undo')
    expect(fixture.target.hasUnconfirmedSave).toBe(false)
    expect(fixture.target.hasEditingChanges('REC-1')).toBe(false)
    expect(fixture.target.dirtyTracking.hasPendingChanges('REC-1')).toBe(false)
    expect(fixture.session.pendingVerification).toBe(false)
    const current=fixture.target.rows.find(item=>fixture.target.getPkKey(item)==='REC-1')
    expect(fixture.session.canUndo(current)).toBe(true)
    expect(fixture.source.getEditingRow('DATA-1')?.['data']).toBe('unrelated source draft')
  }finally{fixture.dataSet.destroy()}
})

it('blocks undo when the same registration points to another data row during confirmation', async () => {
  const fixture = await recoverySessionFixture()
  try {
    const row = fixture.target.rows[0]!
    fixture.confirmation.mockImplementationOnce(async () => {
      row['data_id'] = 'DATA-OTHER'
      return true
    })
    await fixture.session.undo(row)
    expect(fixture.confirmation).toHaveBeenCalledOnce()
    expect(fixture.owner.writes).not.toHaveBeenCalled()
    expect(fixture.target.hasEditingChanges()).toBe(false)
    expect(fixture.session.message).toContain('撤销恢复失败')
  } finally { fixture.dataSet.destroy() }
})

it('does not offer undo without an identifiable original data row', async () => {
  const fixture = await recoverySessionFixture()
  try {
    const row = fixture.target.rows[0]!
    delete row['data_id']
    expect(fixture.session.canUndo(row)).toBe(false)
    await fixture.session.undo(row)
    expect(fixture.confirmation).not.toHaveBeenCalled()
    expect(fixture.owner.writes).not.toHaveBeenCalled()
  } finally { fixture.dataSet.destroy() }
})

it.each(['restore', 'undo'] as const)('guards %s after save starts and before dispatch', async action => {
  const fixture = await recoverySessionFixture()
  try {
    const view = action === 'restore' ? fixture.source : fixture.target
    const row = view.rows[0]!
    const save = fixture.dataSet.saveRecord.bind(fixture.dataSet)
    const started = vi.spyOn(fixture.dataSet, 'saveRecord').mockImplementationOnce((...args) => {
      row[action === 'restore' ? 'rowid' : 'data_id'] = 'CHANGED'
      return save(...args)
    })
    await fixture.session[action](row)
    expect(started).toHaveBeenCalledOnce()
    expect(fixture.owner.writes).not.toHaveBeenCalled()
    expect(fixture.target.hasEditingChanges()).toBe(false)
    expect(fixture.target.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(fixture.session.pendingVerification).toBe(false)
  } finally { fixture.dataSet.destroy() }
})

it.each(['restore', 'undo'] as const)('rejects a replaced %s draft before dispatch', async action => {
  const fixture = await recoverySessionFixture()
  try {
    const save = fixture.dataSet.saveRecord.bind(fixture.dataSet)
    const started = vi.spyOn(fixture.dataSet, 'saveRecord').mockImplementationOnce((...args) => {
      const [target, id] = args
      if (action === 'restore') target.updateEditingValue(id, 'data_id', 'OTHER')
      else target.updateEditingValue(id, 'status', 2)
      return save(...args)
    })
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    expect(started).toHaveBeenCalledOnce()
    expect(fixture.owner.writes).not.toHaveBeenCalled()
    expect(fixture.target.hasEditingChanges()).toBe(false)
    expect(fixture.target.dirtyTracking.hasPendingChanges()).toBe(false)
  } finally { fixture.dataSet.destroy() }
})

it.each(['restore', 'undo'] as const)('rechecks the selected application at %s dispatch', async action => {
  const fixture = await recoverySessionFixture()
  try {
    const save = fixture.dataSet.saveRecord.bind(fixture.dataSet)
    vi.spyOn(fixture.dataSet, 'saveRecord').mockImplementationOnce((...args) => {
      fixture.application.setCurrentRowById('APP-2')
      return save(...args)
    })
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    expect(fixture.application.currentRow?.['rowid']).toBe('APP-2')
    expect(fixture.owner.writes).not.toHaveBeenCalled()
    expect(fixture.target.hasEditingChanges()).toBe(false)
    expect(fixture.target.dirtyTracking.hasPendingChanges()).toBe(false)
  } finally { fixture.dataSet.destroy() }
})

it.each(['restore', 'undo'] as const)('keeps a lost %s receipt on the original scope when selection changes', async action => {
  const fixture = await recoverySessionFixture()
  try {
    fixture.owner.loseNextReceipt()
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    const {batchId} = fixture.dataSet.saveJournal
    fixture.application.setCurrentRowById('APP-2')
    expect(fixture.session.message).not.toContain('receipt lost')
    expect(fixture.session.message).toContain('原范围')
    expect(fixture.session.locked).toBe(true)
    const refresh = vi.spyOn(fixture.target, 'requestRefresh')
    await fixture.session[action](view.rows[0]!)
    await fixture.session.verify()
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.owner.verify).toHaveBeenCalledOnce()
    expect(fixture.dataSet.saveJournal).toMatchObject({batchId, completed: true})
    expect(refresh).not.toHaveBeenCalled()
    expect(fixture.session.notice).toBe('')
    expect(fixture.session.message).toBe('')
  } finally {fixture.dataSet.destroy()}
})

it('keeps confirmed recovery diagnostics in the original scope after a database switch', async () => {
  const fixture = await recoverySessionFixture()
  try {
    vi.spyOn(fixture.source, 'requestRefresh').mockRejectedValueOnce(Error('old database'))
    await fixture.session.undo(fixture.target.rows[0]!)
    expect(fixture.session.notice).toContain('已确认')
    expect(fixture.session.message).toContain('old database')
    fixture.database.setCurrentRowById('DB-ROW-2')
    expect(fixture.session.notice).toBe('')
    expect(fixture.session.message).toBe('')
  } finally {fixture.dataSet.destroy()}
})

it.each(['restore', 'undo'] as const)('rejects padded database selection before %s confirmation', async action => {
  const fixture = await recoverySessionFixture()
  try {
    fixture.database.currentRow!['conid'] = ' DB-1'
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    expect(fixture.owner.writes).not.toHaveBeenCalled()
    expect(fixture.confirmation).not.toHaveBeenCalled()
    expect(fixture.session.canRestore(fixture.source.rows[0])).toBe(false)
    expect(fixture.session.canUndo(fixture.target.rows[0])).toBe(false)
  } finally {fixture.dataSet.destroy()}
})

it.each(['DATA-2 ', Number.NaN, Number.POSITIVE_INFINITY])('rejects invalid original data identity %s for undo', async value => {
  const fixture = await recoverySessionFixture()
  try {
    const row = fixture.target.rows[0]!
    row['data_id'] = value
    await fixture.session.undo(row)
    expect(fixture.owner.writes).not.toHaveBeenCalled()
    expect(fixture.confirmation).not.toHaveBeenCalled()
    expect(fixture.session.canUndo(row)).toBe(false)
  } finally {fixture.dataSet.destroy()}
})

it.each([{db_id: 'DB-1 '}, {table_id: ' T-1'}, {sys_id: 'APP-1 '}, {data_id: ' DATA-2'}, {data_id: Infinity}])(
  'blocks invalid keys supplied directly by the recovery query %j', async fields => {
    const fixture = await recoverySessionFixture(undefined, false, fields)
    try {
      const row = fixture.target.rows[0]!
      expect(row).toMatchObject(fields)
      await fixture.session.undo(row)
      expect(fixture.owner.writes).not.toHaveBeenCalled()
      expect(fixture.confirmation).not.toHaveBeenCalled()
      expect(fixture.session.canUndo(row)).toBe(false)
    } finally {fixture.dataSet.destroy()}
  },
)

it('keeps numeric zero as a valid recovery data identity', async () => {
  const fixture = await recoverySessionFixture(undefined, false, {data_id: 0})
  try {
    await fixture.session.undo(fixture.target.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('撤销恢复登记已确认')
  } finally {fixture.dataSet.destroy()}
})

it.each(['restore', 'undo'] as const)('retains all follow-up failures after a confirmed %s without resubmitting', async action => {
  const fixture = await recoverySessionFixture()
  try {
    const followUp = vi.fn(() => {throw Error('completion unavailable')})
    fixture.dataSet.setSaveCompletionHandler(followUp)
    const source = vi.spyOn(fixture.source, 'requestRefresh').mockRejectedValueOnce(Error('source unavailable'))
    const target = vi.spyOn(fixture.target, 'requestRefresh').mockResolvedValueOnce({
      success: false, refreshStatus: 'failed', message: 'registration unavailable',
    })
    const view = action === 'restore' ? fixture.source : fixture.target
    await fixture.session[action](view.rows[0]!)
    expect(fixture.session.notice).toBe(action === 'restore' ? '恢复登记已确认' : '撤销恢复登记已确认')
    expect(fixture.session.message).toContain('待恢复数据（source unavailable）')
    expect(fixture.session.message).toContain('已恢复数据（registration unavailable）')
    expect(fixture.session.message).toContain('后续处理失败：completion unavailable')
    expect(fixture.session.pendingVerification).toBe(false)
    await fixture.session.verify()
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.owner.verify).not.toHaveBeenCalled()
    expect(followUp).toHaveBeenCalledOnce()
    expect(source).toHaveBeenCalledOnce()
    expect(target).toHaveBeenCalledOnce()
    fixture.application.setCurrentRowById('APP-2')
    expect(fixture.session.message).toBe('')
    expect(fixture.session.notice).toBe('')
  } finally {fixture.dataSet.destroy()}
})

it.each([{dbid: 'DB-2'}, {dbname: 'Other'}, {table: 'Other'}, {table: 'Example '}, {dbid: ''}])(
  'rejects a freshly loaded but unrelated soft-delete source %j before confirmation', async different => {
    const f = await recoverySessionFixture()
    try {
      f.source.queryContext = {...f.source.queryContext, ...different}
      await f.source.refresh()
      const row = f.source.rows[0]!
      expect(f.session.canRestore(row)).toBe(false)
      await f.session.restore(row)
      expect(f.confirmation).not.toHaveBeenCalled()
      expect(f.owner.writes).not.toHaveBeenCalled()
      expect(f.session.canUndo(f.target.rows[0])).toBe(true)
    } finally { f.dataSet.destroy() }
  },
)

it.each(['different database', 'duplicate table'])('rejects ambiguous recovery directory: %s', async mode => {
  const original = {rowid: 'T-1', tblname: 'Example', dbid: 'DB-1'}
  const directory = mode === 'duplicate table' ? [original, {...original, rowid: 'T-2'}] : [{...original, dbid: 'DB-2'}]
  const f = await recoverySessionFixture(undefined, false, {directory})
  try {
    await f.session.restore(f.source.rows[0]!)
    expect(f.confirmation).not.toHaveBeenCalled()
    expect(f.owner.writes).not.toHaveBeenCalled()
  } finally { f.dataSet.destroy() }
})

it.each([1, 2, null, false, '0', undefined])('does not offer or send undo for unconfirmed registration status %j', async status => {
  const f = await recoverySessionFixture(undefined, false, {status})
  try {
    const row = f.target.rows[0]!
    expect(f.session.canUndo(row)).toBe(false)
    await f.session.undo(row)
    expect(f.confirmation).not.toHaveBeenCalled()
    expect(f.owner.writes).not.toHaveBeenCalled()
  } finally { f.dataSet.destroy() }
})

it.each(['table', 'database'])('rejects changed %s name after restoration is staged', async kind => {
  const f = await recoverySessionFixture()
  try {
    const save = f.dataSet.saveRecord.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'saveRecord').mockImplementationOnce((...args) => {
      f[kind === 'table' ? 'table' : 'database'].currentRow![kind === 'table' ? 'tblname' : 'conName'] = 'Different'
      return save(...args)
    })
    await f.session.restore(f.source.rows[0]!)
    expect(f.confirmation).toHaveBeenCalledOnce()
    expect(f.owner.writes).not.toHaveBeenCalled()
    expect(f.target.dirtyTracking.hasPendingChanges()).toBe(false)
  } finally { f.dataSet.destroy() }
})

it('rejects an original registration that changed status after confirmation but before save', async () => {
  const f = await recoverySessionFixture()
  try {
    const row = f.target.rows[0]!
    const save = f.dataSet.saveRecord.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'saveRecord').mockImplementationOnce((...args) => {
      row['status'] = 2
      return save(...args)
    })
    await f.session.undo(row)
    expect(f.confirmation).toHaveBeenCalledOnce()
    expect(f.owner.writes).not.toHaveBeenCalled()
    expect(f.target.dirtyTracking.hasPendingChanges()).toBe(false)
  } finally { f.dataSet.destroy() }
})

it.each(['restore', 'undo'] as const)('reads the exact %s registration independently and retries reads only', async action => {
  const f = await recoverySessionFixture()
  try {
    const row = action === 'restore' ? f.source.rows[0]! : f.target.rows[0]!
    f.owner.probeRows.mockReturnValueOnce([])
    await f.session[action](row)
    expect(f.session.notice).toContain('已确认')
    expect(f.session.message).toContain('未读到原登记')
    expect(f.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
    await f.session[action](row)
    expect(f.confirmation).toHaveBeenCalledOnce()
    await Promise.all([f.session.verify(), f.session.verify()])
    expect(f.owner.probeRows).toHaveBeenCalledTimes(2)
    expect(f.owner.probeRows.mock.calls[1]?.[0]).toEqual([expect.objectContaining(action === 'restore'
      ? {rowid: 'R1', data_id: 'DATA-1', status: 0} : {rowid: 'REC-1', data_id: 'DATA-2', status: 1})])
    expect(f.session.message).toBe('')
    expect(f.session.verification().visible).toBe(false)
    expect(f.owner.writes).toHaveBeenCalledOnce()
  } finally { f.dataSet.destroy() }
})

it.each([{status: 0}, {status: '1'}, {data_id: 'OTHER'}, {db_id: 'DB-2'}, {table_id: 'T-2'}, {sys_id: 'APP-2'}, {rowid: 'REC-2'}])(
  'rejects the wrong registration after undo %j even if both lists refresh', async patch => {
    const f = await recoverySessionFixture()
    try {
      f.owner.probeRows.mockImplementationOnce(rows => rows.map(row => ({...row, ...patch})))
      await f.session.undo(f.target.rows[0]!)
      expect(f.session.message).toContain('原登记')
      expect(f.owner.writes).toHaveBeenCalledOnce()
      f.application.setCurrentRowById('APP-2')
      await f.session.verify()
      expect(f.owner.probeRows).toHaveBeenCalledOnce()
      expect(f.session.message).toBe('')
    } finally { f.dataSet.destroy() }
  },
)

it('keeps the original request pending when the owner has matching data but cannot verify the receipt', async () => {
  const f = await recoverySessionFixture()
  try {
    f.owner.loseNextReceipt()
    await f.session.undo(f.target.rows[0]!)
    f.owner.verify.mockImplementationOnce(() => { throw Error('原请求终态不可用') })
    await f.session.verify()
    expect(f.session.message).toContain('原请求终态不可用')
    expect(f.session.pendingVerification).toBe(true)
    expect(f.session.notice).toBe('')
    expect(f.owner.probeRows).not.toHaveBeenCalled()
    await f.session.verify()
    expect(f.session.pendingVerification).toBe(false)
    expect(f.owner.probeRows).toHaveBeenCalledOnce()
    expect(f.owner.writes).toHaveBeenCalledOnce()
  } finally { f.dataSet.destroy() }
})

it('uses the returned registration key instead of a draft key', async () => {
  const f = await recoverySessionFixture()
  try {
    const save = f.dataSet.saveRecord.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
      const result = await save(...args)
      const view = result.viewResults[0]!
      return {...result, viewResults: [{...view, createdIdentities: [{submittedId: args[1], savedId: 'SERVER'}]}]}
    })
    await f.session.restore(f.source.rows[0]!)
    expect(f.owner.probeRows).toHaveBeenCalledWith([])
    expect(f.session.message).toContain('未读到原登记')
    expect(f.owner.writes).toHaveBeenCalledOnce()
  } finally { f.dataSet.destroy() }
})

it('does not guess a registration key or offer a futile reread without the create mapping', async () => {
  const f = await recoverySessionFixture()
  try {
    const save = f.dataSet.saveRecord.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
      const result = await save(...args)
      return {...result, viewResults: [{...result.viewResults[0]!, createdIdentities: []}]}
    })
    await f.session.restore(f.source.rows[0]!)
    expect(f.session.message).toContain('原登记回执缺少唯一正式键')
    expect(f.session.verification().visible).toBe(false)
    await f.session.verify()
    await f.session.restore(f.source.rows[0]!)
    expect(f.owner.probeRows).not.toHaveBeenCalled()
    expect(f.owner.writes).toHaveBeenCalledOnce()
  } finally { f.dataSet.destroy() }
})

it.each(['receipt', 'read', 'retry', 'verified'] as const)('resumes the original registration after switching away during %s', async step => {
  const f = await recoverySessionFixture()
  try {
    const leave = () => {
      f.application.setCurrentRowById('APP-2')
      f.session.clearMessage()
    }
    if (step === 'receipt') f.owner.writes.mockImplementationOnce(leave)
    if (step === 'read') f.owner.probeRows.mockImplementationOnce(rows => { leave(); return rows })
    if (step === 'retry') f.owner.probeRows.mockReturnValueOnce([])
    if (step === 'verified') f.owner.loseNextReceipt()
    await f.session.restore(f.source.rows[0]!)
    if (step === 'retry' || step === 'verified') leave()
    if (step === 'verified') await f.session.verify()
    expect(f.session.message).toBe('')
    expect(f.session.notice).toBe('')
    expect(f.session.verification().visible).toBe(false)
    const reads = f.owner.probeRows.mock.calls.length
    await f.session.verify()
    expect(f.owner.probeRows).toHaveBeenCalledTimes(reads)
    f.application.setCurrentRowById('APP-1')
    f.session.clearMessage()
    expect(f.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
    expect(f.session.notice).toContain('恢复登记已确认')
    await f.session.restore(f.source.rows[0]!)
    expect(f.owner.writes).toHaveBeenCalledOnce()
    await f.session.verify()
    expect(f.owner.probeRows).toHaveBeenCalledTimes(reads + 1)
    expect(f.owner.probeRows.mock.calls.at(-1)?.[0]).toMatchObject([{rowid: 'R1', sys_id: 'APP-1'}])
    expect(f.session.verification().visible).toBe(false)
    expect(f.session.message).toBe('')
  } finally { f.dataSet.destroy() }
})

it('resumes two pending registration reads independently even for identical directory and business keys', async () => {
  const f = await recoverySessionFixture()
  try {
    for (const app of ['APP-1', 'APP-2']) {
      f.application.setCurrentRowById(app)
      f.owner.probeRows.mockReturnValueOnce([])
      await f.session.restore(f.source.rows[0]!)
      expect(f.session.message).toContain('未读到原登记')
    }
    expect(f.owner.writes).toHaveBeenCalledTimes(2)
    for (const [app, id] of [['APP-1', 'R1'], ['APP-2', 'R2']] as const) {
      f.application.setCurrentRowById(app)
      expect(f.session.verification().visible).toBe(true)
      await f.session.verify()
      expect(f.owner.probeRows.mock.calls.at(-1)?.[0]).toMatchObject([{rowid: id, sys_id: app}])
      expect(f.session.verification().visible).toBe(false)
    }
    expect(f.owner.writes).toHaveBeenCalledTimes(2)
  } finally { f.dataSet.destroy() }
})

it('keeps a fresh read pending after the selected database switches away and back during the response', async () => {
  const f = await recoverySessionFixture()
  try {
    f.owner.probeRows.mockImplementationOnce(rows => {
      f.database.setCurrentRowById('DB-ROW-2')
      f.database.setCurrentRowById('DB-ROW')
      return rows
    })
    await f.session.undo(f.target.rows[0]!)
    expect(f.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
    expect(f.session.message).toContain('原登记范围已变化')
    await f.session.verify()
    expect(f.owner.probeRows).toHaveBeenCalledTimes(2)
    expect(f.session.verification().visible).toBe(false)
    expect(f.owner.writes).toHaveBeenCalledOnce()
  } finally { f.dataSet.destroy() }
})

it('does not treat a confirmed restore as business recovery when the original row is absent', async () => {
  const fixture = await recoverySessionFixture(undefined, false, {syncLive: false})
  try {
    fixture.live.splice(0, fixture.live.length)
    await fixture.session.restore(fixture.source.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('恢复登记已确认')
    expect(fixture.session.message).toContain('原业务行')
    expect(fixture.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
    fixture.live.push({rowid: 'DATA-1', data: 'live'})
    await fixture.session.verify()
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.verification().visible).toBe(false)
  } finally { fixture.dataSet.destroy() }
})

it('does not treat a confirmed undo as business re-delete when the original row is still live', async () => {
  const fixture = await recoverySessionFixture(undefined, false, {syncLive: false})
  try {
    await fixture.session.undo(fixture.target.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('撤销恢复登记已确认')
    expect(fixture.session.message).toContain('原业务行')
    expect(fixture.live.some(row => row['rowid'] === 'DATA-2')).toBe(true)
  } finally { fixture.dataSet.destroy() }
})

it.each(['invisible', 'masked'] as const)('does not treat an undo as business absence when the live row key is %s', async pkRead => {
  const fixture = await recoverySessionFixture(undefined, false, {syncLive: false, businessPkRead: pkRead})
  try {
    await fixture.session.undo(fixture.target.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('撤销恢复登记已确认')
    expect(fixture.session.message).toMatch(/原业务行|主键/)
    expect(fixture.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
    expect(fixture.live.some(row => row['rowid'] === 'DATA-2')).toBe(true)
  } finally { fixture.dataSet.destroy() }
})

it('does not treat an undo as business absence when the live dump is incomplete', async () => {
  const fixture = await recoverySessionFixture(undefined, false, {syncLive: false, businessQuery: 'incomplete'})
  try {
    await fixture.session.undo(fixture.target.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('撤销恢复登记已确认')
    expect(fixture.session.message).toMatch(/原业务行|未完成/)
    expect(fixture.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
  } finally { fixture.dataSet.destroy() }
})

it('keeps restore pending when the restored row key cannot be read', async () => {
  const fixture = await recoverySessionFixture(undefined, false, {syncLive: false, businessPkRead: 'invisible'})
  try {
    fixture.live.push({rowid: 'DATA-1', data: 'live'})
    await fixture.session.restore(fixture.source.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('恢复登记已确认')
    expect(fixture.session.message).toMatch(/原业务行|主键/)
    expect(fixture.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
  } finally { fixture.dataSet.destroy() }
})

it('keeps business readback pending when the live query is denied', async () => {
  const fixture = await recoverySessionFixture(undefined, false, {syncLive: false, businessQuery: 'deny'})
  try {
    await fixture.session.undo(fixture.target.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    expect(fixture.session.notice).toBe('撤销恢复登记已确认')
    expect(fixture.session.message).toMatch(/原业务行|读取失败|denied/)
    expect(fixture.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
    expect(fixture.live.some(row => row['rowid'] === 'DATA-2')).toBe(true)
  } finally { fixture.dataSet.destroy() }
})

it('does not accept business absence after the selected table changes during the live dump', async () => {
  const held: {current?: Awaited<ReturnType<typeof recoverySessionFixture>>} = {}
  held.current = await recoverySessionFixture(undefined, false, {
    directory: [{rowid: 'T-1', tblname: 'Example', dbid: 'DB-1'}, {rowid: 'T-2', tblname: 'Other', dbid: 'DB-1'}],
    onBusinessProbe: () => { held.current?.table.setCurrentRowById('T-2') },
  })
  const fixture = held.current
  try {
    await fixture.session.undo(fixture.target.rows[0]!)
    expect(fixture.owner.writes).toHaveBeenCalledOnce()
    fixture.table.setCurrentRowById('T-1')
    expect(fixture.session.message).toMatch(/原范围|原登记|原业务行/)
    expect(fixture.session.verification()).toMatchObject({visible: true, label: '重新读取原登记'})
  } finally { fixture.dataSet.destroy() }
})

class RecoveryBusinessHttp extends HttpClientBase {
  constructor(private readonly items: readonly DataRow[], private readonly beforeReturn?: () => void) { super() }
  protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
    if (request.url !== '/api/DataOperation/GetData') throw Error('未声明的查询入口')
    this.beforeReturn?.()
    return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
      primaryKeyField: 'rowid', allowAdd: false, data: {Count: this.items.length, Items: this.items.map(item => ({
        ...item, lingma_sys_params: {r: [], e: [], h: [], m: [], d: false},
      }))},
    }}}
  }
}

async function recoveryBusinessRuntime(items: readonly DataRow[], switchToken: boolean) {
  let token = 'user-a'
  const dataSet = DataSet.fromJson({scenarioId: 'RECOVERY-SCOPE', tables: {'获取表数据': {
    modelBinding: {modelId: 'ALL', modelName: '获取表数据'},
    columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'data', type: 'string'}],
    views: {default: {autoLoad: false, queryConfig: {pagination: 'none', cacheType: 'none', sourceInputMode: 'direct'}}},
  }}})
  const view = dataSet.getView('获取表数据')
  if (!view) throw Error('missing 获取表数据')
  view.queryContext = {TbName: 'Example', DbId: 'DB-1'}
  const http = new RecoveryBusinessHttp(items, switchToken ? () => { token = 'user-b' } : undefined)
  const runtime = new DataSpaceRuntimeApi({http, readScope: () => ({token, headers: {'X-AppId': 'APP'}})})
  runtime.bindModelView(view, {
    id: 'ALL', metaName: '获取表数据', name: '获取表数据', sourceName: 'GetAll', sourceId: 'PROVIDER', sourceType: '接口',
    primaryKey: 'rowid', businessMain: false, raw: {},
    sourceInputBindings: ['TbName', 'DbId'].map(name => ({id: name, name})),
    fields: ['rowid', 'data'].map(name => ({
      id: name, modelId: 'ALL', name, canonicalName: name, type: 'varchar', primaryKey: name === 'rowid',
      description: name, output: true, computed: false, order: 0, orderType: '', raw: {},
    })),
  })
  return {dataSet, view}
}

it('confirms original-row absence only after a complete dump under the original login scope', async () => {
  const fixture = await recoveryBusinessRuntime([], false)
  try {
    await expect(businessRowReader(fixture.view, {
      dataId: 'DATA-2', tableName: 'Example', dbId: 'DB-1', expect: 'absent',
    })(() => undefined)).resolves.toBeUndefined()
  } finally { fixture.dataSet.destroy() }
})

it.each([
  {label: 'empty dump', items: [] as DataRow[]},
  {label: 'live row dump', items: [{rowid: 'DATA-2', data: 'live'}]},
])('does not treat $label as original-row absence after the login scope changes', async ({items}) => {
  const fixture = await recoveryBusinessRuntime(items, true)
  try {
    await expect(businessRowReader(fixture.view, {
      dataId: 'DATA-2', tableName: 'Example', dbId: 'DB-1', expect: 'absent',
    })(() => undefined)).rejects.toThrow(/原业务行读取失败/)
    expect(fixture.view.rows).toHaveLength(0)
  } finally { fixture.dataSet.destroy() }
})
