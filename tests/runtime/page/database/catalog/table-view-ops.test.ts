import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {DataSpaceModelNotFoundError} from '@/platform-adapters/api'
import {LowcodeDatabaseTableView} from '@/platform-adapters/resources/database/catalog/table-view'
import {attachTableRegisterCommandView} from '@/platform-adapters/resources/database/dataset-extensions'
import {
  databaseCatalogDbSelectedId,
  databaseCatalogQueryUnregisteredTableNames,
  databaseCatalogTableBeginCreate,
  databaseCatalogTableCanCreate,
  databaseCatalogTableCancelEdit,
  databaseCatalogTableSaveEdit,
  requireDatabaseCatalogDbViewForTable,
  requireDatabaseCatalogTableView,
} from '@/platform-adapters/resources/database/catalog/table/view-ops'
import {
  databaseCatalogQueryUnregisteredViewNames,
  databaseCatalogSyncTableMetadata,
} from '@/platform-adapters/resources/database/catalog/table/sync-view-ops'
import {requireDatabaseCatalogFieldView} from '@/platform-adapters/resources/database/catalog/table/field-view-ops'
import {
  databaseCatalogRegisterTables,
  databaseCatalogRegisterViews,
  databaseCatalogVerifyTableRegistration,
  databaseCatalogVerifyViewRegistration,
  databaseCatalogBeginRegistrationBatch,
  databaseCatalogDiscardPendingRegistration,
  requireDatabaseTableRegisterView,
  requireDatabaseViewRegisterView,
} from '@/platform-adapters/resources/database/catalog/table/register-view-ops'
import {
  databaseCatalogCanDeleteRow,
  databaseCatalogDeleteRow,
} from '@/platform-adapters/resources/database/catalog/object-view-ops'
import {databaseCatalogRelationRefreshForTable} from '@/platform-adapters/resources/database/catalog/relation/view-ops'
import {
  databaseCatalogBeginTableCopy,
  databaseCatalogCancelTableCopy,
  databaseCatalogCopyTable,
  databaseCatalogVerifyTableCopy,
} from '@/platform-adapters/resources/database/catalog/table/copy-view-ops'
import {
  DATABASE_CATALOG_FIELD_MODEL,
  DATABASE_CATALOG_FIELD_COPY_VIEW,
  DATABASE_CATALOG_FIELD_TABLE_VIEW,
  DATABASE_CATALOG_TABLE_MODEL,
  DATABASE_CATALOG_VIEW_MODEL,
  DATABASE_CATALOG_RELATION_MODEL,
  DATABASE_CATALOG_RELATION_TABLE_VIEW,
  DATABASE_CATALOG_COMMAND_INPUT_TABLE,
  DATABASE_CATALOG_COPY_INPUT_VIEW,
  DATABASE_VIEW_REGISTER_TABLE,
  DATABASE_TABLE_REGISTER_TABLE,
  DATABASE_TABLE_SYNC_META_TABLE,
} from '@/platform-adapters/resources/database/catalog/table-view'
import {
  DATABASE_TABLE_VIEW_SCENARIO_ID,
  DatabaseTableViewHttp,
  bootstrapDatabaseTableViewRuntime,
  databaseTableViewModels,
} from './table-view.fixture'

const service = vi.hoisted(() => ({readSpaceDefinition: vi.fn(), readModel: vi.fn(), readRequestScope: vi.fn()}))
let http: DatabaseTableViewHttp, runtime: DataSpaceRuntimeApi
vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return http},
  lowcodeApi: {readRequestScope: service.readRequestScope, application: {get: () => ({application: {id: 'APP'}})}, dataSpace: {design: service, get runtime() {return runtime}}},
}))

const sets: DataSet[] = []

beforeEach(() => {
  http = new DatabaseTableViewHttp()
  runtime = bootstrapDatabaseTableViewRuntime(http, service)
})

afterEach(() => {sets.splice(0).forEach(ds => ds.destroy()); vi.clearAllMocks()})

describe.each(['table', 'view'] as const)('physical %s registration receipt', kind => {
  async function openRegistration() {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const database = requireDatabaseCatalogDbViewForTable(ds)
    database.setSelectedRows([database.rows[0]!])
    const table = kind === 'table'
    const command = table ? requireDatabaseTableRegisterView(ds) : requireDatabaseViewRegisterView(ds)
    const register = (names: readonly string[]) => table
      ? databaseCatalogRegisterTables(ds, 'DB1', names.map(tableName => ({tableName, tableComment: '', addDefaultFields: false})))
      : databaseCatalogRegisterViews(ds, 'DB1', names.map(viewName => ({viewName, viewComment: ''})))
    const verify = () => table ? databaseCatalogVerifyTableRegistration(ds) : databaseCatalogVerifyViewRegistration(ds)
    const posts = () => http.requests.filter(request => request.url === (table ? '/api/Table/registerTable/DB1' : '/api/View/registerView/DB1'))
    const exists = (name: string) => http.rows[table ? DATABASE_CATALOG_TABLE_MODEL : DATABASE_CATALOG_VIEW_MODEL]!
      .some(row => row[table ? 'tblname' : 'vewname'] === name)
    return {ds, command, register, verify, posts, exists}
  }

  it.each([false, true])('requires a receipt before completing each registration (partial=%s)', async partial => {
    const {ds, command, register, posts, exists} = await openRegistration()
    const save = ds.saveChanges.bind(ds), intercept = vi.spyOn(ds, 'saveChanges')
    if (partial) intercept.mockImplementationOnce(save)
    intercept.mockImplementationOnce(async options => {
      const id = options?.views?.[0]?.ids?.[0]
      if (id === undefined) throw new Error('Missing original registration key')
      command.discardPendingChanges([id])
      return save(options)
    })
    const outcome = await register(partial ? ['FirstRegistration', 'MissingReceipt'] : ['MissingReceipt']).catch((cause: unknown) => cause)
    expect(posts()).toHaveLength(partial ? 1 : 0)
    expect(exists('FirstRegistration')).toBe(partial)
    expect(exists('MissingReceipt')).toBe(false)
    expect(outcome).toMatchObject({message: expect.stringContaining(partial ? '已确认注册 1 项' : '本次注册未取得原命令回执')})
  })

  it('keeps a confirmed registration distinct from the later directory read failure', async () => {
    const {ds, register, posts, exists} = await openRegistration()
    const save = ds.saveChanges.bind(ds)
    vi.spyOn(ds, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      http.failNextCatalogRead = true
      return result
    })
    const outcome = await register(['ConfirmedBeforeReadFailure']).catch((cause: unknown) => cause)
    expect(posts()).toHaveLength(1)
    expect(exists('ConfirmedBeforeReadFailure')).toBe(true)
    expect(outcome).toMatchObject({message: expect.stringContaining('注册已确认，目录回读失败')})
    await register(['ConfirmedBeforeReadFailure'])
    expect(posts()).toHaveLength(1)
  })

  it('retains the confirmed prefix when the same batch again rejects its remaining item', async () => {
    const {register, posts, exists, command} = await openRegistration()
    const result = {FirstAccepted: '注册成功', RejectAgain: kind === 'table' ? '表不存在' : '视图不存在'}
    if (kind === 'table') http.registerTableResult = result
    else http.registerViewResult = result
    const names = ['FirstAccepted', 'RejectAgain']

    await expect(register(names)).rejects.toThrow('已确认注册 1 项')
    expect(command.hasUnconfirmedSave).toBe(false)
    await expect(register(names)).rejects.toThrow('已确认注册 1 项')

    expect(posts().map(request => request.data)).toEqual([
      [expect.objectContaining({table_name: 'FirstAccepted'})],
      [expect.objectContaining({table_name: 'RejectAgain'})],
      [expect.objectContaining({table_name: 'RejectAgain'})],
    ])
    expect(exists('FirstAccepted')).toBe(true)
    expect(exists('RejectAgain')).toBe(false)
  })

  it.each(['timeout','null','string'])('does not turn a %s outcome into a retry or a directory confirmation',async mode=>{
    const {command,register,verify}=await openRegistration()
    const post=vi.spyOn(http,'post')
    try{
      if(mode==='timeout')post.mockRejectedValueOnce(Object.assign(new Error('timeout'),{name:'RequestError',status:408}))
      else post.mockResolvedValueOnce({Code:mode==='null'?null:'200',Result:{Orders:'注册成功',OrderView:'注册成功'}})
      await expect(register([kind==='table'?'Orders':'OrderView'])).rejects.toThrow()
      expect(command.hasUnconfirmedSave).toBe(true)
      await expect(verify()).rejects.toThrow('正式完成回执')
      expect(post).toHaveBeenCalledOnce()
    }finally{post.mockRestore()}
  })

  it.each([false,true])('keeps a lost receipt pending without ordinary save or replay (competitor=%s)', async competitor => {
    const {ds, command, register, verify, posts, exists} = await openRegistration()
    const lostAck = kind === 'table' ? http.applyThenFailRegisterTableNames : http.applyThenFailRegisterViewNames
    lostAck.add('LostRegistrationReceipt')
    await expect(register(['LostRegistrationReceipt'])).rejects.toThrow()
    expect(command.hasUnconfirmedSave).toBe(true)
    expect(exists('LostRegistrationReceipt')).toBe(true)
    const {batchId} = ds.saveJournal
    const save = vi.spyOn(ds, 'saveChanges')
    const directory=http.rows[kind==='table'?DATABASE_CATALOG_TABLE_MODEL:DATABASE_CATALOG_VIEW_MODEL]!
    if (competitor) directory[directory.length - 1]!['rowid'] = 'COMPETING-REGISTRATION'
    expect(posts()[0]?.retry).toBe(0)
    await expect(verify()).rejects.toThrow('正式完成回执')
    await expect(verify()).rejects.toThrow('正式完成回执')
    expect(save).not.toHaveBeenCalled()
    expect(ds.saveJournal.batchId).toBe(batchId)
    expect(command.hasUnconfirmedSave).toBe(true)
    await expect(register(['LostRegistrationReceipt'])).rejects.toThrow('先核验')
    expect(posts()).toHaveLength(1)
  })
})

describe.each([
  {tableName: DATABASE_CATALOG_TABLE_MODEL, viewId: 'default', id: 'T1'},
  {tableName: DATABASE_CATALOG_VIEW_MODEL, viewId: 'default', id: 'V1'},
  {tableName: DATABASE_CATALOG_RELATION_MODEL, viewId: DATABASE_CATALOG_RELATION_TABLE_VIEW, id: 'RL1'},
])('database directory deletion receipt for $tableName', ({tableName, viewId, id}) => {
  async function openTarget() {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const view = ds.getView(tableName, viewId)
    if (!view) throw new Error('Missing database catalog view')
    const database = requireDatabaseCatalogDbViewForTable(ds)
    database.setSelectedRows([database.rows[0]!])
    if (tableName === DATABASE_CATALOG_RELATION_MODEL) await databaseCatalogRelationRefreshForTable(view, 'T1')
    else await view.refresh()
    expect(databaseCatalogCanDeleteRow(view, id)).toBe(true)
    return {ds, view}
  }
  const writes = () => http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
  const targetExists = () => http.rows[tableName]!.some(row => row['rowid'] === id)

  it('does not confirm deletion when no change reached the owner', async () => {
    const {ds, view} = await openTarget()
    const save = ds.saveChanges.bind(ds)
    vi.spyOn(ds, 'saveChanges').mockImplementationOnce(async options => {
      view.discardPendingChanges([id])
      return save(options)
    })
    const outcome = await databaseCatalogDeleteRow(ds, view, id).catch((cause: unknown) => cause)
    expect(writes()).toHaveLength(0)
    expect(targetExists()).toBe(true)
    expect(outcome).toEqual(new Error('原记录没有已确认的保存回执'))
  })

  it('keeps the confirmed deletion distinct from directory read failure', async () => {
    const {ds, view} = await openTarget()
    const save = ds.saveChanges.bind(ds)
    vi.spyOn(ds, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      http.failNextCatalogRead = true
      return result
    })
    const outcome = await databaseCatalogDeleteRow(ds, view, id).catch((cause: unknown) => cause)
    expect(writes()).toHaveLength(1)
    expect(targetExists()).toBe(false)
    expect(outcome).toMatchObject({message: expect.stringContaining('删除已确认，目录回读失败')})
  })

  it('verifies a lost deletion receipt through the original batch without writing again', async () => {
    const {ds, view} = await openTarget()
    http.copySaveLostAck = true
    await expect(databaseCatalogDeleteRow(ds, view, id)).rejects.toThrow()
    expect(writes()).toHaveLength(1)
    expect(targetExists()).toBe(false)
    expect(view.hasUnconfirmedSave).toBe(true)
    expect(databaseCatalogCanDeleteRow(view, id)).toBe(false)
    const {batchId} = ds.saveJournal
    if (!batchId) throw new Error('Missing original deletion batch')
    const result = await ds.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: []})
    expect(result.settlement).toBe('confirmed')
    expect(writes()).toHaveLength(1)
  })
})

async function prepareTableCopy(dataSet: DataSet, name: string): Promise<Readonly<{
  input: ReturnType<DataSet['getView']>
  tableView: ReturnType<typeof requireDatabaseCatalogTableView>
  fieldView: ReturnType<typeof requireDatabaseCatalogFieldView>
}>> {
  const dbView = requireDatabaseCatalogDbViewForTable(dataSet)
  const tableView = requireDatabaseCatalogTableView(dataSet)
  dbView.setSelectedRows([dbView.rows[0]!])
  await tableView.refresh()
  if (tableView.loadingError) throw tableView.loadingError
  const source = tableView.rows.find(row => row['tblname'] === 'Orders')!
  const sourceId = tableView.getPkKey(source) as string
  tableView.setCurrentRow(source)
  tableView.setSelectedRows([source])
  const fieldView = requireDatabaseCatalogFieldView(dataSet, DATABASE_CATALOG_FIELD_TABLE_VIEW)
  await fieldView.refresh()
  if (fieldView.loadingError) throw fieldView.loadingError
  await databaseCatalogBeginTableCopy(dataSet, {sourceTableId: sourceId, dbId: 'DB1'})
  const input = dataSet.getView(DATABASE_CATALOG_COMMAND_INPUT_TABLE, DATABASE_CATALOG_COPY_INPUT_VIEW)
  if (!input?.rows[0]) throw new Error('复制输入缺失')
  const commandId = input.getPkKey(input.rows[0])
  if (typeof commandId !== 'string') throw new Error('复制输入身份无效')
  input.updateEditingValue(commandId, 'copyTableName', name)
  input.updateEditingValue(commandId, 'copyTableDesc', '复制回归')
  return {input, tableView, fieldView}
}

describe('database/catalog/table/view-ops', () => {
  it('does not register the workflow cascade when the optional workflow model is absent', async () => {
    service.readModel.mockImplementation(({metaName}: {metaName: string}) => {
      if (metaName === 'Base_WorkflowDefinition') {
        return Promise.reject(new DataSpaceModelNotFoundError(DATABASE_TABLE_VIEW_SCENARIO_ID, metaName))
      }
      const found = (databaseTableViewModels as Record<string, Awaited<ReturnType<typeof service.readModel>>>)[metaName]
      if (!found) throw new Error(`unexpected model ${metaName}`)
      return Promise.resolve(found)
    })
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    expect(ds.getView('Base_WorkflowDefinition', 'forTable')).toBeUndefined()
    expect(ds.viewCascades?.some(cascade => cascade.kind !== 'field'
      && cascade.childTable === 'Base_WorkflowDefinition' && cascade.childViewId === 'forTable')).toBe(false)
  })

  async function tableCreation() {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const db = requireDatabaseCatalogDbViewForTable(ds)
    const view = requireDatabaseCatalogTableView(ds)
    db.setSelectedRows([db.rows[0]!])
    await view.refresh()
    return {ds, db, view}
  }

  it.each(['masked', 'invisible'] as const)('不从 %s 的父库字段填入表架构名', async read => {
    const {db, view} = await tableCreation()
    const access = db.fieldAccess.bind(db)
    vi.spyOn(db, 'fieldAccess').mockImplementation((target, field) => field === 'SchemaName'
      ? {...access(target, field), read} : access(target, field))
    expect(databaseCatalogTableCanCreate(view, db, undefined)).toBe(false)
    await expect(databaseCatalogTableBeginCreate(view, db)).rejects.toThrow('当前不能注册数据表')
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
  })

  it('要求填入架构名时不把父库缺值当作 dbo', async () => {
    const db = http.rows['_base_dbInfo']![0]!
    db['SchemaName'] = ''
    const source = await tableCreation()
    expect(databaseCatalogTableCanCreate(source.view, source.db, undefined)).toBe(false)
    expect(source.view.dirtyTracking.hasPendingChanges()).toBe(false)
  })

  it('新增等待期间父库选择变化时只撤回本次暂存', async () => {
    const {db, view} = await tableCreation()
    const add = view.addRow.bind(view)
    vi.spyOn(view, 'addRow').mockImplementationOnce(async input => {
      const created = await add(input)
      db.setSelectedRows([])
      return created
    })
    await expect(databaseCatalogTableBeginCreate(view, db)).rejects.toThrow()
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
  })

  it.each(['rebind', 'refresh', 'schema'] as const)('新增表提交前复核原库和固定归属，异常时保留可取消草稿 (%s)', async mode => {
    const {ds, db, view} = await tableCreation()
    const edit = await databaseCatalogTableBeginCreate(view, db)
    expect(view.isIdleQueryResult()).toBe(false)
    view.updateEditingValue(edit.id, 'tblname', 'OriginalDatabaseOnly')
    const dispatch = vi.spyOn(ds, 'saveChanges')
    if (mode === 'rebind') view.updateEditingValue(edit.id, 'dbid', 'DB2')
    if (mode === 'refresh') {
      await db.refresh()
      db.setSelectedRows([db.rows[0]!])
    }
    if (mode === 'schema') db.rows[0]!['SchemaName'] = 'different'
    await expect(databaseCatalogTableSaveEdit(ds, view, edit)).rejects.toThrow()
    expect(dispatch).not.toHaveBeenCalled()
    expect(view.dirtyTracking.isPendingCreate(edit.id)).toBe(true)
    databaseCatalogTableCancelEdit(view, edit)
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
  })

  it('确认后父目录重查只核原表键，不能把回读结果塞进其他范围', async () => {
    const {ds, db, view} = await tableCreation()
    const edit = await databaseCatalogTableBeginCreate(view, db)
    view.updateEditingValue(edit.id, 'tblname', 'ConfirmedBeforeParentChange')
    const submit = vi.spyOn(ds, 'saveChanges')
    vi.spyOn(view, 'refresh').mockRejectedValueOnce(new Error('首次回读中断'))
    await expect(databaseCatalogTableSaveEdit(ds, view, edit)).rejects.toThrow('首次回读中断')
    expect(edit.savedId).toBeDefined()
    http.rows['_base_dbInfo']!.push({rowid: 'DB2', Id: 'DB2', serverId: 'S1', Name: '另一库', ServerName: '主库', SchemaName: 'dbo'})
    await db.refresh()
    expect(db.selectionExplicit).toBe(true)
    expect(db.selectedRows.map(row => db.getPkKey(row))).toEqual(['DB1'])
    const other = db.rows.find(row => db.getPkKey(row) === 'DB2')
    if (!other) throw new Error('DB2 missing')
    db.setSelectedRows([other])
    const before = http.requests.length
    await expect(databaseCatalogTableSaveEdit(ds, view, edit)).resolves.toBeUndefined()
    expect(submit).toHaveBeenCalledOnce()
    expect(http.requests.slice(before).some(request => request.url === '/api/DataOperation/GetData'
      && JSON.stringify(request.data).includes(String(edit.savedId)))).toBe(true)
    expect(view.rows.some(item => view.getPkKey(item) === edit.savedId)).toBe(false)
  })

  it.each(['withdrawn', 'missing-key', 'readback'] as const)('按原回执确认新增表，回读失败后只读不重提 (%s)', async mode => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const db = requireDatabaseCatalogDbViewForTable(ds)
    const view = requireDatabaseCatalogTableView(ds)
    db.setSelectedRows([db.rows[0]!])
    await view.refresh()
    const edit = await databaseCatalogTableBeginCreate(view, db)
    view.updateEditingValue(edit.id, 'tblname', 'ReceiptTable')
    const save = ds.saveChanges.bind(ds)
    const dispatch = vi.spyOn(ds, 'saveChanges').mockImplementationOnce(async options => {
      if (mode === 'withdrawn') view.discardPendingChanges([edit.id])
      const result = await save(options)
      if (mode === 'missing-key' && result.data) {
        return {...result, data: {...result.data, viewResults: result.data.viewResults.map(item => ({...item, createdIdentities: []}))}}
      }
      return result
    })
    if (mode === 'readback') {
      vi.spyOn(view, 'refresh').mockRejectedValueOnce(new Error('目录读取中断'))
      await expect(databaseCatalogTableSaveEdit(ds, view, edit)).rejects.toThrow('目录读取中断')
      await expect(databaseCatalogTableSaveEdit(ds, view, edit)).resolves.toBeUndefined()
      expect(view.rows.some(item => item['tblname'] === 'ReceiptTable')).toBe(true)
    } else {
      await expect(databaseCatalogTableSaveEdit(ds, view, edit)).rejects.toThrow('回执')
    }
    expect(dispatch).toHaveBeenCalledOnce()
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(mode === 'withdrawn' ? 0 : 1)
  })

  it('复制表收到多出的未知视图分项时不能接纳或再次提交', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await prepareTableCopy(ds, 'MismatchedCopy')
    const save = ds.saveChanges.bind(ds)
    const dispatch = vi.spyOn(ds, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      const data = result.data
      const header = data?.viewResults[0]
      if (!data || !header) throw Error('测试缺少原复制分项')
      const extra = {...header, viewId: 'unselected', createdCount: 0, createdIdentities: [], appliedEditingRows: 0}
      return {...result, data: {...data, viewCount: 3, viewResults: [...data.viewResults, extra]}}
    })
    await expect(databaseCatalogCopyTable(ds)).rejects.toThrow('部分复制已确认')
    await expect(databaseCatalogVerifyTableCopy(ds)).rejects.toThrow('复制原提交未完整确认')
    expect(dispatch).toHaveBeenCalledOnce()
  })

  it('registers a table row through saveChanges on _Base_TblList', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    const tableView = requireDatabaseCatalogTableView(ds)
    expect(dbView.rows.length).toBeGreaterThan(0)
    dbView.setSelectedRows([dbView.rows[0]!])
    await tableView.refresh()
    if (tableView.loadingError) throw tableView.loadingError
    const edit = await databaseCatalogTableBeginCreate(tableView, dbView)
    tableView.updateEditingValue(edit.id, 'tblname', 'Invoices')
    await databaseCatalogTableSaveEdit(ds, tableView, edit)
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
  })

  it('loads unregistered view names through command DataView', async () => {
    http.unregisteredViewsByDb = {DB1: ['RawView']}
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    const names = await databaseCatalogQueryUnregisteredViewNames(ds, dbId)
    expect(names).toEqual(['RawView'])
    expect(http.requests.some(request => request.url === `/api/View/getUnregisteredView/${dbId}`)).toBe(true)
  })

  it('registers physical tables through registerTable write command', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    await databaseCatalogRegisterTables(ds, dbId, [{
      tableName: 'StagingOrders',
      tableComment: 'staging',
      addDefaultFields: false,
    }])
    expect(http.requests.some(request => request.url === `/api/Table/registerTable/${dbId}`)).toBe(true)
    const tableView = requireDatabaseCatalogTableView(ds)
    expect(tableView.rows.some(row => row['tblname'] === 'StagingOrders')).toBe(true)
  })

  it('completes true default-field registration only after the exact per-item receipt and readback', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await expect(databaseCatalogRegisterTables(ds, 'DB1', [{tableName: 'DefaultFieldsConfirmed', tableComment: '', addDefaultFields: true}])).resolves.toBeUndefined()
    const request = http.requests.find(item => item.url === '/api/Table/registerTable/DB1')
    expect((request?.data as Array<{hasDefaultFields: number}>)[0]?.hasDefaultFields).toBe(1)
    expect(requireDatabaseTableRegisterView(ds).hasUnconfirmedSave).toBe(false)
    expect(http.rows[DATABASE_CATALOG_TABLE_MODEL]!.filter(row => row['dbid'] === 'DB1' && row['tblname'] === 'DefaultFieldsConfirmed')).toHaveLength(1)
  })

  it('settles the original command-input option after success without leaving the host dirty', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const input = ds.getView(DATABASE_CATALOG_COMMAND_INPUT_TABLE, 'default')!
    const inputRow = input.rows[0]!
    const inputId = input.getPkKey(inputRow)
    if (typeof inputId !== 'string') throw new Error('命令输入行身份无效')
    input.updateEditingValue(inputId, 'addDefaultFields', '0')
    expect(input.hasEditingChanges()).toBe(true)

    await databaseCatalogRegisterTables(ds, 'DB1', [{tableName: 'OptionSettled', tableComment: '', addDefaultFields: false}])

    expect(input.rows[0]?.['addDefaultFields']).toBe('0')
    expect(input.hasEditingChanges()).toBe(false)
    expect(input.dirtyTracking.hasPendingChanges()).toBe(false)
  })

  it('recovers an acknowledged object outside the current directory page by exact readback', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    for (let index = 0; index < 20; index += 1) {
      http.rows[DATABASE_CATALOG_TABLE_MODEL]!.push({rowid: `T-PAGE-${index}`, dbid: dbId, tblname: `Page${String(index).padStart(2, '0')}`, schemaName: 'dbo'})
    }
    http.failNextVerifyRead = true
    await expect(databaseCatalogRegisterTables(ds, dbId, [{tableName: 'LateRegistered', tableComment: '', addDefaultFields: false}])).rejects.toThrow()

    const commandView = requireDatabaseTableRegisterView(ds)
    expect(commandView.hasUnconfirmedSave).toBe(true)
    const postCount = http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}`).length
    const verified = await ds.saveChanges({views: [{tableName: commandView.tableName, viewId: commandView.viewId}]})
    expect(verified.success).toBe(true)
    expect(commandView.hasUnconfirmedSave).toBe(false)
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}`).length).toBe(postCount)
  })

  it('can retry a failed verification on the original command capture without posting again', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    http.failNextVerifyRead = true
    http.failNextCatalogRead = true
    await expect(databaseCatalogRegisterTables(ds, dbId, [{tableName: 'VerifyRetry', tableComment: '', addDefaultFields: false}])).rejects.toThrow()

    const commandView = requireDatabaseTableRegisterView(ds)
    expect(commandView.hasUnconfirmedSave).toBe(true)
    const postCount = http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}`).length
    await expect(ds.saveChanges({views: [{tableName: commandView.tableName, viewId: commandView.viewId}]})).rejects.toThrow()
    const result = await ds.saveChanges({views: [{tableName: commandView.tableName, viewId: commandView.viewId}]})
    expect(result.success).toBe(true)
    expect(commandView.hasUnconfirmedSave).toBe(false)
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}`).length).toBe(postCount)
  })

  it('keeps an unknown capture when exact directory readback is ambiguous', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    http.rows[DATABASE_CATALOG_TABLE_MODEL]!.push({rowid: 'T-AMBIGUOUS', dbid: dbId, tblname: 'AmbiguousName', schemaName: 'dbo'})
    http.applyThenFailRegisterTableNames.add('AmbiguousName')

    await expect(databaseCatalogRegisterTables(ds, dbId, [{tableName: 'AmbiguousName', tableComment: '', addDefaultFields: false}])).rejects.toThrow()
    expect(requireDatabaseTableRegisterView(ds).hasUnconfirmedSave).toBe(true)
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}`)).toHaveLength(1)
  })

  it('does not call default-field registration complete from directory readback alone', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    http.applyThenFailRegisterTableNames.add('DefaultFieldsUnknown')
    await expect(databaseCatalogRegisterTables(ds, dbId, [{tableName: 'DefaultFieldsUnknown', tableComment: '', addDefaultFields: true}])).rejects.toThrow()

    const commandView = requireDatabaseTableRegisterView(ds)
    expect(commandView.hasUnconfirmedSave).toBe(true)
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}`)).toHaveLength(1)
    expect(http.rows[DATABASE_CATALOG_TABLE_MODEL]!.some(row => row['dbid'] === dbId && row['tblname'] === 'DefaultFieldsUnknown')).toBe(true)
    expect(http.rows[DATABASE_CATALOG_FIELD_MODEL]!.some(row => row['tblname'] === 'DefaultFieldsUnknown')).toBe(false)
    await expect(databaseCatalogVerifyTableRegistration(ds)).rejects.toThrow('默认字段补齐尚无正式完成回执')
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}`)).toHaveLength(1)
  })

  it('keeps an unknown registration captured for DB A when the default catalog selection changes to DB B', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbIdA = databaseCatalogDbSelectedId(dbView)
    http.rows['_base_dbInfo']!.push({rowid: 'DB2', Id: 'DB2', serverId: 'S1', Name: '另一库', ServerName: '主库', SchemaName: 'dbo'})
    http.rows[DATABASE_CATALOG_TABLE_MODEL]!.push({rowid: 'T-B2', dbid: 'DB2', tblname: 'BOnly', schemaName: 'dbo'})
    http.failNextVerifyRead = true
    await expect(databaseCatalogRegisterTables(ds, dbIdA, [{tableName: 'CapturedInA', tableComment: '', addDefaultFields: false}])).rejects.toThrow()
    const commandView = requireDatabaseTableRegisterView(ds)
    expect(commandView.hasUnconfirmedSave).toBe(true)
    await dbView.refresh()
    dbView.setSelectedRows([dbView.rows.find(row => row['Id'] === 'DB2')!])

    const readsBeforeVerification = http.requests.length
    const verified = await ds.saveChanges({views: [{tableName: commandView.tableName, viewId: commandView.viewId}]})
    expect(verified.success).toBe(true)
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbIdA}`).length).toBe(1)
    expect(commandView.hasUnconfirmedSave).toBe(false)
    const verifyRead = http.requests.slice(readsBeforeVerification).filter(request => request.url === '/api/DataOperation/GetData'
      && (request.data as {Table?: Array<{Name?: string}>}).Table?.some(table => table.Name === DATABASE_CATALOG_TABLE_MODEL)).at(-1)
    const verifyFilter = JSON.stringify((verifyRead?.data as {Table: Array<{Filter?: unknown}>}).Table[0]?.Filter)
    expect(verifyFilter).toContain('DB1')
    expect(verifyFilter).not.toContain('DB2')
  })

  it('treats already-registered true as a definite default-field rejection even when exact readback fails', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    http.rows[DATABASE_CATALOG_TABLE_MODEL]!.push({rowid: 'T-ALREADY-DEFAULT', dbid: 'DB1', tblname: 'AlreadyDefaultFields', schemaName: 'dbo'})
    http.registerTableResult = {AlreadyDefaultFields: '表已注册'}
    http.failNextVerifyRead = true
    const batch = [{tableName: 'AlreadyDefaultFields', tableComment: '', addDefaultFields: true}]

    await expect(databaseCatalogRegisterTables(ds, 'DB1', batch)).rejects.toThrow('服务明确返回表已注册，本次默认字段补齐未执行')

    const commandView = requireDatabaseTableRegisterView(ds)
    expect(commandView.hasUnconfirmedSave).toBe(false)
    expect(commandView.dirtyTracking.hasPendingChanges()).toBe(true)
    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(1)

    const pending = commandView.rows.find(row => row['tableName'] === 'AlreadyDefaultFields')!
    const pendingId = commandView.getPkKey(pending)
    if (typeof pendingId !== 'string') throw new Error('未完成命令身份无效')
    expect(commandView.getEditingRow(pendingId)?.['registrationDisposition']).toBe('cancel-required')
    await expect(databaseCatalogRegisterTables(ds, 'DB1', batch)).rejects.toThrow('已明确未执行')
    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(1)

    await databaseCatalogDiscardPendingRegistration(ds, 'table')
    expect(commandView.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(commandView.rows.some(row => row['tableName'] === 'AlreadyDefaultFields')).toBe(false)
    await databaseCatalogBeginRegistrationBatch(ds)
    const input = ds.getView(DATABASE_CATALOG_COMMAND_INPUT_TABLE, 'default')
    if (!input || !input.rows[0]) throw new Error('命令输入视图缺失')
    const inputId = input.getPkKey(input.rows[0])
    if (typeof inputId !== 'string') throw new Error('命令输入行身份无效')
    input.updateEditingValue(inputId, 'addDefaultFields', '0')
    await expect(databaseCatalogRegisterTables(ds, 'DB1', [{...batch[0]!, addDefaultFields: false}])).resolves.toBeUndefined()
    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(2)
    expect((http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')[1]?.data as Array<{hasDefaultFields: number}>)[0]?.hasDefaultFields).toBe(0)
  })

  it('does not complete a registration when Code 200 contains an item failure', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    http.registerTableResult = {success: false, message: '该项未登记'}

    await expect(databaseCatalogRegisterTables(ds, dbId, [{tableName: 'BusinessFailure', tableComment: '', addDefaultFields: false}])).rejects.toThrow()
    expect(ds.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')!.rows.some(row => row['tblname'] === 'BusinessFailure')).toBe(false)
  })

  it('keeps a Code 500 write outcome unknown and never blind-reposts it', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    http.failRegisterTableNames.add('Code500Unknown')
    const batch = [{tableName: 'Code500Unknown', tableComment: '', addDefaultFields: false}]
    await expect(databaseCatalogRegisterTables(ds, 'DB1', batch)).rejects.toThrow('注册项被拒绝')
    expect(requireDatabaseTableRegisterView(ds).hasUnconfirmedSave).toBe(true)
    await expect(databaseCatalogRegisterTables(ds, 'DB1', batch)).rejects.toThrow('先核验')
    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(1)
  })

  it('recovers an acknowledged default-field registration after its exact readback failed', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    http.failNextVerifyRead = true
    const batch = [{tableName: 'DefaultFieldsAcked', tableComment: '', addDefaultFields: true}]
    await expect(databaseCatalogRegisterTables(ds, 'DB1', batch)).rejects.toThrow()
    const commandView = requireDatabaseTableRegisterView(ds)
    expect(commandView.hasUnconfirmedSave).toBe(true)
    const posts = http.requests.filter(request => request.url === '/api/Table/registerTable/DB1').length

    attachTableRegisterCommandView({dataSet: ds, http, register: DATABASE_TABLE_REGISTER_TABLE,
      catalogModel: DATABASE_CATALOG_TABLE_MODEL, assertScope: () => {throw new Error('replacement guard must not take over')}})
    await databaseCatalogVerifyTableRegistration(ds)

    expect(commandView.hasUnconfirmedSave).toBe(false)
    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(posts)
  })

  it('does not accept a precise row when its server count is omitted or identity fields are unreadable', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    http.failNextVerifyRead = true
    http.omitCountByModel.add(DATABASE_CATALOG_TABLE_MODEL)
    await expect(databaseCatalogRegisterTables(ds, 'DB1', [{tableName: 'NoCountReadback', tableComment: '', addDefaultFields: false}])).rejects.toThrow()
    expect(requireDatabaseTableRegisterView(ds).hasUnconfirmedSave).toBe(true)
    await expect(databaseCatalogVerifyTableRegistration(ds)).rejects.toThrow('后端总数')
    http.omitCountByModel.delete(DATABASE_CATALOG_TABLE_MODEL)

    const ds2 = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds2)
    http.hiddenFieldsByModel[DATABASE_CATALOG_TABLE_MODEL] = ['dbid']
    http.failNextVerifyRead = true
    await expect(databaseCatalogRegisterTables(ds2, 'DB1', [{tableName: 'UnreadableIdentity', tableComment: '', addDefaultFields: false}])).rejects.toThrow()
    expect(requireDatabaseTableRegisterView(ds2).hasUnconfirmedSave).toBe(true)
    await expect(databaseCatalogVerifyTableRegistration(ds2)).rejects.toThrow()
  })

  it('does not POST an already completed prefix again after a later batch item fails', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    http.definitelyRejectRegisterTableNames.add('RejectedLater')
    const batch = [
      {tableName: 'CompletedFirst', tableComment: '', addDefaultFields: false},
      {tableName: 'RejectedLater', tableComment: '', addDefaultFields: false},
    ] as const

    await expect(databaseCatalogRegisterTables(ds, dbId, batch)).rejects.toThrow()
    await expect(databaseCatalogRegisterTables(ds, dbId, batch)).rejects.toThrow()
    http.definitelyRejectRegisterTableNames.delete('RejectedLater')
    http.registerTableResult = undefined
    await expect(databaseCatalogRegisterTables(ds, dbId, batch)).resolves.toBeUndefined()
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}` && (request.data as Array<{table_name: string}>)[0]?.table_name === 'CompletedFirst')).toHaveLength(1)
    const commandView = requireDatabaseTableRegisterView(ds)
    expect(commandView.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(commandView.rows.filter(row => row['tableName'] === 'CompletedFirst')).toHaveLength(1)
    expect(commandView.rows.filter(row => row['tableName'] === 'RejectedLater')).toHaveLength(1)

    http.registerTableResult = {CompletedFirst: '表已注册'}
    await expect(databaseCatalogRegisterTables(ds, dbId, [{tableName: 'CompletedFirst', tableComment: '', addDefaultFields: false}])).resolves.toBeUndefined()
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}` && (request.data as Array<{table_name: string}>)[0]?.table_name === 'CompletedFirst')).toHaveLength(2)
  })

  it('rejects a changed selection while a definite-failure batch remains pending', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    http.registerTableResult = {PendingSignature: '表不存在'}
    const original = [{tableName: 'PendingSignature', tableComment: '', addDefaultFields: false}]
    await expect(databaseCatalogRegisterTables(ds, 'DB1', original)).rejects.toThrow('表不存在')
    const commandView = requireDatabaseTableRegisterView(ds)
    expect(commandView.hasUnconfirmedSave).toBe(false)
    expect(commandView.dirtyTracking.hasPendingChanges()).toBe(true)

    await expect(databaseCatalogRegisterTables(ds, 'DB1', [
      {tableName: 'AnotherSelection', tableComment: '', addDefaultFields: false},
    ])).rejects.toThrow('已有未完成注册批次')
    await expect(databaseCatalogRegisterTables(ds, 'DB1', [
      {tableName: 'PendingSignature', tableComment: '', addDefaultFields: true},
    ])).rejects.toThrow('已有未完成注册批次')
    expect(commandView.rows).toHaveLength(1)
    expect(http.requests.filter(request => request.url === '/api/Table/registerTable/DB1')).toHaveLength(1)
  })

  it('does not repost an acknowledged item when the final directory refresh fails', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    http.failNextDirectoryRead = true
    const batch = [{tableName: 'RefreshFailureAfterSuccess', tableComment: '', addDefaultFields: false}]

    await expect(databaseCatalogRegisterTables(ds, dbId, batch)).rejects.toThrow()
    await expect(databaseCatalogRegisterTables(ds, dbId, batch)).resolves.toBeUndefined()
    expect(http.requests.filter(request => request.url === `/api/Table/registerTable/${dbId}`)).toHaveLength(1)
  })

  it('registers physical views through registerView write command', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    await databaseCatalogRegisterViews(ds, dbId, [{viewName: 'SalesView', viewComment: ''}])
    expect(http.requests.some(request => request.url === `/api/View/registerView/${dbId}`)).toBe(true)
    const viewCatalog = ds.getView('_Base_ViewList', 'default')!
    expect(viewCatalog.rows.some(row => row['vewname'] === 'SalesView')).toBe(true)
  })

  it('keeps explicit view rejection retryable through the original command row', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    http.registerViewResult = {RetryableView: '视图不存在'}
    const batch = [{viewName: 'RetryableView', viewComment: ''}]

    await expect(databaseCatalogRegisterViews(ds, 'DB1', batch)).rejects.toThrow('视图不存在')
    const commandView = ds.getView(DATABASE_VIEW_REGISTER_TABLE, 'default')!
    const pending = commandView.rows.find(row => row['viewName'] === 'RetryableView')!
    const pendingId = commandView.getPkKey(pending)
    if (typeof pendingId !== 'string') throw new Error('未完成命令身份无效')
    expect(commandView.getEditingRow(pendingId)?.['registrationDisposition']).toBe('retryable')
    expect(commandView.dirtyTracking.hasPendingChanges()).toBe(true)

    http.registerViewResult = undefined
    await expect(databaseCatalogRegisterViews(ds, 'DB1', batch)).resolves.toBeUndefined()
    expect(http.requests.filter(request => request.url === '/api/View/registerView/DB1')).toHaveLength(2)
    expect(commandView.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(commandView.rows.filter(row => row['viewName'] === 'RetryableView')).toHaveLength(1)
  })

  it('explicitly verifies an unknown view on its exact named view without reposting', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    http.failNextVerifyRead = true
    const dbId = 'DB1'
    await expect(databaseCatalogRegisterViews(ds, dbId, [{viewName: 'UnknownView', viewComment: ''}])).rejects.toThrow()
    const commandView = ds.getView(DATABASE_VIEW_REGISTER_TABLE, 'default')!
    expect(commandView.hasUnconfirmedSave).toBe(true)
    const posts = http.requests.filter(request => request.url === `/api/View/registerView/${dbId}`).length

    await databaseCatalogVerifyViewRegistration(ds)

    expect(commandView.hasUnconfirmedSave).toBe(false)
    expect(http.requests.filter(request => request.url === `/api/View/registerView/${dbId}`)).toHaveLength(posts)
    const verifyRequest = http.requests.filter(request => request.url === '/api/DataOperation/GetData')
      .find(request => (request.data as {Table?: Array<{Name?: string; Filter?: unknown}>}).Table?.some(table => table.Name === DATABASE_CATALOG_VIEW_MODEL
        && JSON.stringify(table.Filter).includes('UnknownView')))
    expect(verifyRequest).toBeTruthy()
    const defaultView = ds.getView(DATABASE_CATALOG_VIEW_MODEL, 'default')!
    expect(defaultView.filterExpression).toBeUndefined()
  })

  it.each([undefined,true])('syncs table metadata through an explicit successful acknowledgement (%j) and refreshes fields', async response => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    const tableView = requireDatabaseCatalogTableView(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    await tableView.refresh()
    if (tableView.loadingError) throw tableView.loadingError
    tableView.setSelectedRows([tableView.rows[0]!])
    const fieldView = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW)!
    await fieldView.refresh()
    if (fieldView.loadingError) throw fieldView.loadingError
    const dbId = databaseCatalogDbSelectedId(dbView)
    const tableId = tableView.getSelectedValues()[0] as string
    http.syncMetadataResponseOverride=response
    await databaseCatalogSyncTableMetadata({dataSet: ds, dbId, tableId, fieldView})
    expect(http.requests.some(request => request.url === `/api/Table/SyncMetaData/${dbId}/${tableId}`)).toBe(true)
    expect(fieldView.rows.some(row => row['enname'] === 'SyncedCol')).toBe(true)
  })

  it.each([
    {mode:'timeout-before' as const,empty:false},
    {mode:'timeout-before' as const,empty:true},
    {mode:'timeout-after' as const,empty:false},
  ])('keeps an unconfirmed sync unknown without inferring from the field directory ($mode, empty=$empty)',async({mode,empty})=>{
    const ds=await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID);sets.push(ds)
    const databases=requireDatabaseCatalogDbViewForTable(ds),tables=requireDatabaseCatalogTableView(ds)
    databases.setSelectedRows([databases.rows[0]!]);await tables.refresh()
    const table=tables.rows.find(row=>row['rowid']==='T1')!;tables.setSelectedRows([table])
    if(empty)http.rows[DATABASE_CATALOG_FIELD_MODEL]=[]
    const fields=ds.getView(DATABASE_CATALOG_FIELD_MODEL,DATABASE_CATALOG_FIELD_TABLE_VIEW)!
    await fields.refresh();const before=structuredClone(fields.rows)
    http.syncMetadataMode=mode
    const failure:unknown=await databaseCatalogSyncTableMetadata({dataSet:ds,dbId:'DB1',tableId:'T1',fieldView:fields}).catch((error:unknown)=>error)
    const sync=ds.getView(DATABASE_TABLE_SYNC_META_TABLE)!
    expect(sync.hasUnconfirmedSave).toBe(true)
    expect(failure).toHaveProperty('message',expect.stringContaining('DATABASE_SYNC_UNVERIFIABLE'))
    const ids=[...sync.dirtyTracking.pendingCreateIds]
    expect(ids).toHaveLength(1)
    sync.updateEditingValue(ids[0]!,'tableid','T3')
    const count=http.requests.length
    expect(await ds.resolveUnconfirmedSaves()).toMatchObject({state:'unknown',views:[{tableName:DATABASE_TABLE_SYNC_META_TABLE,state:'unknown'}]})
    expect(http.requests).toHaveLength(count)
    expect(sync.hasUnconfirmedSaveFor(ids)).toBe(true)
    expect(sync.getEditingRow(ids[0]!)?.['tableid']).toBe('T3')
    expect(fields.rows).toEqual(before)
    await expect(databaseCatalogSyncTableMetadata({dataSet:ds,dbId:'DB1',tableId:'T3',fieldView:fields})).rejects.toThrow('上次同步结果尚未确认')
    expect(http.requests.filter(request=>request.url==='/api/Table/SyncMetaData/DB1/T1')).toHaveLength(1)
    expect(sync.abandonUnconfirmedSave()).toBe(false)
  })

  it.each([{Code:200,Result:false},{Code:200},{},false,{Code:null,Result:true},{Code:false,Result:true},
    {Code:'bad',Result:true},{Code:500,Message:'internal failure'}])('does not infer a sync acknowledgement from %j',async response=>{
    const ds=await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID);sets.push(ds)
    const databases=requireDatabaseCatalogDbViewForTable(ds),tables=requireDatabaseCatalogTableView(ds)
    databases.setSelectedRows([databases.rows[0]!]);await tables.refresh()
    tables.setSelectedRows([tables.rows.find(row=>row['rowid']==='T1')!])
    const fields=ds.getView(DATABASE_CATALOG_FIELD_MODEL,DATABASE_CATALOG_FIELD_TABLE_VIEW)!
    await fields.refresh();http.syncMetadataResponseOverride=response
    await databaseCatalogSyncTableMetadata({dataSet:ds,dbId:'DB1',tableId:'T1',fieldView:fields}).catch(()=>undefined)
    const sync=ds.getView(DATABASE_TABLE_SYNC_META_TABLE)!
    expect(sync.hasUnconfirmedSave).toBe(true)
    expect((await ds.resolveUnconfirmedSaves()).state).toBe('unknown')
    expect(sync.abandonUnconfirmedSave()).toBe(false)
    expect(http.requests.filter(request=>request.url==='/api/Table/SyncMetaData/DB1/T1')).toHaveLength(1)
  })

  it('preserves a proven pre-dispatch sync rejection and allows correcting that local input',async()=>{
    const ds=await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID);sets.push(ds)
    const sync=ds.getView(DATABASE_TABLE_SYNC_META_TABLE)!
    await sync.refresh()
    const created=await sync.addRow({dbid:'',tableid:'T1'}),id=sync.getPkKey(created)!
    const save=()=>ds.saveChanges({views:[{tableName:sync.tableName,viewId:sync.viewId,ids:[id]}]})
    await expect(save()).rejects.toThrow('同步元数据缺少数据库或表 ID')
    expect(sync.hasUnconfirmedSave).toBe(false)
    expect(http.requests.some(request=>request.url?.startsWith('/api/Table/SyncMetaData/'))).toBe(false)
    sync.updateEditingValue(id,'dbid','DB1')
    expect((await save()).success).toBe(true)
    expect(http.requests.filter(request=>request.url==='/api/Table/SyncMetaData/DB1/T1')).toHaveLength(1)
  })

  it('copies a table with fields through one saveChanges', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    const tableView = requireDatabaseCatalogTableView(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    await tableView.refresh()
    if (tableView.loadingError) throw tableView.loadingError
    const source = tableView.rows.find(row => row['tblname'] === 'Orders')
    expect(source).toBeTruthy()
    const sourceId = tableView.getPkKey(source!) as string
    const dbId = databaseCatalogDbSelectedId(dbView)
    tableView.setCurrentRow(source!)
    tableView.setSelectedRows([source!])
    const fieldView = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW)!
    await fieldView.refresh()
    if (fieldView.loadingError) throw fieldView.loadingError
    await databaseCatalogBeginTableCopy(ds, {sourceTableId: sourceId, dbId})
    const input = ds.getView(DATABASE_CATALOG_COMMAND_INPUT_TABLE, DATABASE_CATALOG_COPY_INPUT_VIEW)!
    const commandId = input.getPkKey(input.rows[0]!)
    if (typeof commandId !== 'string') throw new Error('copy command identity invalid')
    input.updateEditingValue(commandId, 'copyTableName', 'OrdersCopy')
    input.updateEditingValue(commandId, 'copyTableDesc', '复制订单')
    const newId = await databaseCatalogCopyTable(ds)
    expect(newId.length).toBeGreaterThan(0)
    const created = tableView.rows.find(row => tableView.getPkKey(row) === newId)
    expect(created).toBeTruthy()
    tableView.setSelectedRows([created!])
    await fieldView.refresh()
    if (fieldView.loadingError) throw fieldView.loadingError
    expect(fieldView.rows.filter(row => row['tblid'] === newId).length).toBeGreaterThan(0)
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
  })

  it('refuses a copy before staging the table when the formal field DataView denies new rows', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    const tableView = requireDatabaseCatalogTableView(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    await tableView.refresh()
    if (tableView.loadingError) throw tableView.loadingError
    const source = tableView.rows.find(row => row['tblname'] === 'Orders')
    expect(source).toBeTruthy()
    const sourceId = tableView.getPkKey(source!) as string
    const dbId = databaseCatalogDbSelectedId(dbView)
    tableView.setCurrentRow(source!)
    tableView.setSelectedRows([source!])
    const fieldView = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW)!
    await fieldView.refresh()
    if (fieldView.loadingError) throw fieldView.loadingError
    await databaseCatalogBeginTableCopy(ds, {sourceTableId: sourceId, dbId})
    const input = ds.getView(DATABASE_CATALOG_COMMAND_INPUT_TABLE, DATABASE_CATALOG_COPY_INPUT_VIEW)!
    const commandId = input.getPkKey(input.rows[0]!)
    if (typeof commandId !== 'string') throw new Error('copy command identity invalid')
    input.updateEditingValue(commandId, 'copyTableName', 'DeniedCopy')
    input.updateEditingValue(commandId, 'copyTableDesc', '权限拒绝')

    await expect(databaseCatalogCopyTable(ds)).rejects.toThrow('当前正式查询不允许新增字段 tblid')

    expect([...tableView.dirtyTracking.pendingCreateIds]).toEqual([])
    expect([...fieldView.dirtyTracking.pendingCreateIds]).toEqual([])
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(false)
  })

  it('captures the opened source and submits only exact staged copy ids', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    const tableView = requireDatabaseCatalogTableView(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    await tableView.refresh()
    if (tableView.loadingError) throw tableView.loadingError
    const source = tableView.rows.find(row => row['tblname'] === 'Orders')!
    const peer = tableView.rows.find(row => row['tblname'] === 'LineItems')!
    const sourceId = tableView.getPkKey(source) as string
    tableView.setCurrentRow(source)
    tableView.setSelectedRows([source])
    const fieldView = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW)!
    await fieldView.refresh()
    if (fieldView.loadingError) throw fieldView.loadingError
    await databaseCatalogBeginTableCopy(ds, {sourceTableId: sourceId, dbId: 'DB1'})
    tableView.setCurrentRow(peer)
    tableView.setSelectedRows([peer])
    tableView.updateEditingValue(sourceId, 'tbldesc', '不相关表头草稿')
    const input = ds.getView(DATABASE_CATALOG_COMMAND_INPUT_TABLE, DATABASE_CATALOG_COPY_INPUT_VIEW)!
    const commandId = input.getPkKey(input.rows[0]!)
    if (typeof commandId !== 'string') throw new Error('copy command identity invalid')
    input.updateEditingValue(commandId, 'copyTableName', 'CapturedOrdersCopy')
    input.updateEditingValue(commandId, 'copyTableDesc', '精确来源复制')

    const copiedId = await databaseCatalogCopyTable(ds)

    expect(tableView.hasEditingChanges(sourceId)).toBe(true)
    const requests = http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
    expect(requests).toHaveLength(1)
    const payload = requests[0]!.data as Array<{
      TableName?: string
      CrudModel?: {Added?: Record<string, unknown>[]; Changed?: Record<string, unknown>[]}
    }>
    const tableBatch = payload.find(item => item.TableName === DATABASE_CATALOG_TABLE_MODEL)!
    const fieldBatch = payload.find(item => item.TableName === DATABASE_CATALOG_FIELD_MODEL)!
    expect(tableBatch.CrudModel?.Added?.map(row => row['rowid'])).toEqual([copiedId])
    expect(tableBatch.CrudModel?.Changed ?? []).toEqual([])
    expect(fieldBatch.CrudModel?.Added?.every(row => row['tblid'] === copiedId)).toBe(true)
    expect(fieldBatch.CrudModel?.Changed ?? []).toEqual([])
    const verified = await tableView.queryOptionRows({
      fields: ['rowid', 'dbid', 'tblname', 'tbldesc'],
      filter: {field: 'rowid', operator: 'eq', value: copiedId},
    })
    expect(verified).toMatchObject([{rowid: copiedId, dbid: 'DB1', tblname: 'CapturedOrdersCopy', tbldesc: '精确来源复制'}])
  })

  it('copies every exact source field beyond the first 20-row page', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    http.rows[DATABASE_CATALOG_FIELD_MODEL] = [
      ...http.rows[DATABASE_CATALOG_FIELD_MODEL]!.filter(row => row['tblid'] !== 'T1'),
      ...Array.from({length: 25}, (_, index) => ({
        rowid: `F-ALL-${index}`, tblid: 'T1', tblname: 'Orders', enname: `Field${index}`,
        cnname: `字段${index}`, DataTypeName: '字符串型', DataType: 'NVARCHAR',
        DataLen: '50', IsNill: 1, IsPKey: index === 0 ? 1 : 0, IsUQ: 0,
        IsSys: 0, isGrowth: index === 0 ? 1 : 0, DefaultValue: null, AsName: `Alias${index}`,
        encryption_rule: `ENC-${index}`, DesenID: `MASK-${index}`, Memo: `字段说明${index}`, ordIdx: index + 1,
      })),
    ]
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await prepareTableCopy(ds, 'AllFieldsCopy')

    await expect(databaseCatalogCopyTable(ds)).resolves.toEqual(expect.any(String))
    const write = http.requests.find(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
    const payload = write?.data as Array<{TableName?: string; CrudModel?: {Added?: Record<string, unknown>[]}}>
    const added = payload.find(item => item.TableName === DATABASE_CATALOG_FIELD_MODEL)?.CrudModel?.Added
    expect(added).toHaveLength(25)
    expect(added?.[0]).toMatchObject({isGrowth:'1',AsName:'Alias0',encryption_rule:'ENC-0',DesenID:'MASK-0'})
  })

  it('revalidates the original complete field proof before staging a copy', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await prepareTableCopy(ds, 'StaleSourceCopy')
    const source = http.rows[DATABASE_CATALOG_FIELD_MODEL]!.find(row => row['tblid'] === 'T1')!
    source['cnname'] = '服务端已修改'

    await expect(databaseCatalogCopyTable(ds)).rejects.toThrow('复制来源字段已变化')
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
  })

  it('revalidates optional editable field metadata before staging a copy', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const {tableView}=await prepareTableCopy(ds,'OptionalMetadataCopy')
    const source=tableView.getSelectedValues()[0]
    expect(source).toBeDefined()
    const field=http.rows[DATABASE_CATALOG_FIELD_MODEL]!.find(row=>row['tblid']==='T1')!
    field['DesenID']='CHANGED-AFTER-CAPTURE'

    await expect(databaseCatalogCopyTable(ds)).rejects.toThrow('复制来源字段已变化')
    expect(http.requests.filter(request=>request.url==='/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(0)
  })

  it.each([false, true])('requires both copy receipts before reading the target (table only=%s)', async tableOnly => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const {tableView} = await prepareTableCopy(ds, 'IncompleteCopy')
    const stageFieldView = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_COPY_VIEW)!
    const save = ds.saveChanges.bind(ds)
    vi.spyOn(ds, 'saveChanges').mockImplementationOnce(async options => {
      const tableTarget = options?.views?.find(view => view.tableName === DATABASE_CATALOG_TABLE_MODEL)
      const fieldTarget = options?.views?.find(view => view.tableName === DATABASE_CATALOG_FIELD_MODEL)
      if (!tableTarget?.ids || !fieldTarget?.ids) throw new Error('Missing declared copy targets')
      if (!tableOnly) tableView.discardPendingChanges(tableTarget.ids)
      stageFieldView.discardPendingChanges(fieldTarget.ids)
      return save(options)
    })

    const outcome = await databaseCatalogCopyTable(ds).catch((cause: unknown) => cause)
    const writes = () => http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
    expect(writes()).toHaveLength(tableOnly ? 1 : 0)
    expect(http.rows[DATABASE_CATALOG_TABLE_MODEL]!.some(row => row['tblname'] === 'IncompleteCopy')).toBe(tableOnly)
    expect(http.rows[DATABASE_CATALOG_FIELD_MODEL]!.some(row => row['tblname'] === 'IncompleteCopy')).toBe(false)
    expect(outcome).toMatchObject({
      message: expect.stringContaining(tableOnly ? '部分复制已确认' : '本次复制未取得新增回执'),
    })
    const beforeVerification = http.requests.length
    await expect(databaseCatalogVerifyTableCopy(ds)).rejects.toThrow('复制原提交未完整确认')
    expect(http.requests).toHaveLength(beforeVerification)
  })

  it.each(['cancel','rename','source','selection','current'])('复制暂存后仅原目标可派发 %s', async mode => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const {tableView,input} = await prepareTableCopy(ds, 'DraftCopy')
    const stage = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_COPY_VIEW)!
    const add = stage.addRowWithIdentity.bind(stage)
    vi.spyOn(stage,'addRowWithIdentity').mockImplementationOnce(async (...args) => {
      const result = await add(...args)
      if (mode === 'cancel') databaseCatalogCancelTableCopy(ds)
      if (mode === 'source' && input) input.updateEditingValue(input.getPkKey(input.rows[0]!)!, 'copySourceTableId', 'Other')
      if (mode === 'selection') tableView.setSelectedRows([])
      if (mode === 'rename' && input) input.updateEditingValue(input.getPkKey(input.rows[0]!)!, 'copyTableName', 'NewDraft')
      return result
    })
    const save = vi.spyOn(ds,'saveChanges')
    const result = await databaseCatalogCopyTable(ds).catch((error:unknown) => error)
    expect(save).toHaveBeenCalledTimes(mode === 'current' || mode === 'selection' ? 1 : 0)
    if (mode === 'current' || mode === 'selection') expect(result).toEqual(expect.any(String))
    else {
      expect(result).toBeInstanceOf(Error)
      expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(false)
      if (mode === 'rename' && input) expect(input.getEditingRow(input.getPkKey(input.rows[0]!)!)?.['copyTableName']).toBe('NewDraft')
      expect(tableView.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(stage.dirtyTracking.hasPendingChanges()).toBe(false)
    }
  })

  it('recovers a lost table-copy ACK through original table and field captures', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    http.copySaveLostAck = true
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const {tableView} = await prepareTableCopy(ds, 'RecoveredCopy')
    const stageView = ds.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_COPY_VIEW)!

    await expect(databaseCatalogCopyTable(ds)).rejects.toThrow('复制保存回执中断')
    expect(tableView.hasUnconfirmedSave).toBe(true)
    expect(stageView.hasUnconfirmedSave).toBe(true)
    expect(() => databaseCatalogCancelTableCopy(ds)).toThrow('不能清除')
    const writes = http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD').length
    const save = vi.spyOn(ds, 'saveChanges')

    await expect(databaseCatalogVerifyTableCopy(ds)).resolves.toEqual(expect.any(String))
    expect(save).not.toHaveBeenCalled()
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(writes)
    expect(tableView.hasUnconfirmedSave).toBe(false)
    expect(stageView.hasUnconfirmedSave).toBe(false)
  })

  it('verifies only the original accepted copy after its readback fails', async () => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    http.copyFailReadbackAfterSaveModel = DATABASE_CATALOG_TABLE_MODEL
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await prepareTableCopy(ds, 'ReadbackCopy')

    await expect(databaseCatalogCopyTable(ds)).rejects.toThrow('复制已确认，回读失败：复制回读连接中断')
    const writes = http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD').length
    expect(() => databaseCatalogCancelTableCopy(ds)).toThrow('尚未读回完成')

    await expect(databaseCatalogVerifyTableCopy(ds)).resolves.toEqual(expect.any(String))
    expect(http.requests.filter(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toHaveLength(writes)
  })

  it.each([
    {header: 'HEADER-WRONG', fields: '', expected: '表 owner 返回的 rowid'},
    {header: '', fields: 'FIELD-WRONG', expected: '字段 owner 返回'},
  ])('rejects copy readback with a wrong explicit rowid $expected', async ({header, fields, expected}) => {
    http.allowAddByModel.add(DATABASE_CATALOG_FIELD_MODEL)
    http.copyWrongHeaderRowId = header
    http.copyWrongFieldRowId = fields
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    await prepareTableCopy(ds, 'WrongIdCopy')

    await expect(databaseCatalogCopyTable(ds)).rejects.toThrow(expected)
    expect(() => databaseCatalogCancelTableCopy(ds)).toThrow('尚未读回完成')
  })

  it('deletes a table row through saveChanges on _Base_TblList', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    const tableView = requireDatabaseCatalogTableView(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    await tableView.refresh()
    if (tableView.loadingError) throw tableView.loadingError
    const target = tableView.rows.find(row => row['tblname'] === 'Orders')
    expect(target).toBeTruthy()
    const id = tableView.getPkKey(target!)
    expect(typeof id).toBe('string')
    expect(databaseCatalogCanDeleteRow(tableView, id as string)).toBe(true)
    await databaseCatalogDeleteRow(ds, tableView, id as string)
    expect(tableView.rows.some(row => row['tblname'] === 'Orders')).toBe(false)
    expect(http.requests.some(request => request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')).toBe(true)
  })

  it('loads unregistered table names through command DataView', async () => {
    http.unregisteredByDb = {DB1: ['RawA', 'RawB']}
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    const dbId = databaseCatalogDbSelectedId(dbView)
    const names = await databaseCatalogQueryUnregisteredTableNames(ds, dbId)
    expect(names).toEqual(['RawA', 'RawB'])
    expect(http.requests.some(request => request.url === `/api/Db/getUnregisteredTable/${dbId}`)).toBe(true)
  })

  it('preserves the service diagnostic from HTTP 200 Code 500 while loading unregistered tables', async () => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const dbView = requireDatabaseCatalogDbViewForTable(ds)
    dbView.setSelectedRows([dbView.rows[0]!])
    http.unregisteredTableBody = {Code: 500, Message: "Unknown database 'sync_test'", Result: null}
    const dbId = databaseCatalogDbSelectedId(dbView)

    await expect(databaseCatalogQueryUnregisteredTableNames(ds, dbId)).rejects.toThrow("Unknown database 'sync_test'")
  })
})

it.each(['database','table','fields','before','after','concurrent'] as const)('keeps metadata sync with the original catalog selection (%s)',async mode=>{
  const ds=await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
  sets.push(ds)
  const databases=requireDatabaseCatalogDbViewForTable(ds),tables=requireDatabaseCatalogTableView(ds)
  databases.setSelectedRows([databases.rows[0]!])
  await tables.refresh()
  const select=(key:string)=>tables.setSelectedRows([tables.rows.find(row=>row['rowid']===key)!])
  select('T1')
  const fields=ds.getView(DATABASE_CATALOG_FIELD_MODEL,DATABASE_CATALOG_FIELD_TABLE_VIEW)!
  await fields.refresh()
  if(mode==='after'){
    const save=ds.saveChanges.bind(ds)
    vi.spyOn(ds,'saveChanges').mockImplementationOnce(async options=>{
      const result=await save(options)
      select('T3')
      return result
    })
  }
  const sync=databaseCatalogSyncTableMetadata({dataSet:ds,dbId:mode==='database'?'DB2':'DB1',
    tableId:mode==='table'?'T3':'T1',fieldView:mode==='fields'?tables:fields})
  if(mode==='concurrent'){
    await expect(databaseCatalogSyncTableMetadata({dataSet:ds,dbId:'DB1',tableId:'T1',fieldView:fields}))
      .rejects.toThrow('同步进行中')
    await sync
    expect(http.requests.filter(item=>item.url==='/api/Table/SyncMetaData/DB1/T1')).toHaveLength(1)
    return
  }
  if(mode==='before')select('T3')
  await expect.soft(sync).rejects.toThrow(mode==='after'?'同步已确认':'同步目标')
  expect.soft(tables.getSelectedValues()).toEqual([mode==='after'||mode==='before'?'T3':'T1'])
  expect(http.requests.filter(item=>item.url?.startsWith('/api/Table/SyncMetaData/'))).toHaveLength(mode==='after'?1:0)
})

it.each([databaseCatalogQueryUnregisteredTableNames, databaseCatalogQueryUnregisteredViewNames])(
  'rejects unregistered names outside the selected database (%s)', async query => {
    const ds = await LowcodeDatabaseTableView.loadCatalog(DATABASE_TABLE_VIEW_SCENARIO_ID)
    sets.push(ds)
    const databases = requireDatabaseCatalogDbViewForTable(ds)
    databases.setSelectedRows([databases.rows[0]!])
    await expect(query(ds, 'DB2')).rejects.toThrow('数据库')
    const pending = query(ds, 'DB1')
    databases.clearSelectedRows()
    await expect(pending).rejects.toThrow('数据库')
  },
)
