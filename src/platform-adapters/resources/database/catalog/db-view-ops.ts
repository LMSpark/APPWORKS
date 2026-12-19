/**
 * @module app:lowcode/resources/database/catalog/db-view-ops
 * 职责：编排数据库目录行的新增、编辑、删除及未登记库名查询。
 * 边界：编辑使用原目录视图，已确认但回读失败时保留正式键，不重复提交。
 * AI用途：区分当前服务器、数据库草稿、原保存回执和目录回读状态。
 */
import {DataViewFilter, RequestState, withQueryView, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {
  DATABASE_CATALOG_COMMAND_INPUT_TABLE,
  DATABASE_CATALOG_DB_MODEL,
} from './table-view'
import {DATABASE_SERVER_MODEL} from '../server/resource'
import {singleSelectedStringId} from '../database-shared'

const createFields = ['serverId', 'Name', 'Type', 'ServerName', 'SchemaName', 'Remark'] as const
const existingEditFields = ['Name', 'SchemaName', 'Remark'] as const
/** 数据库目录单行编辑的原键、模式和行对象，保存确认后另记正式键以恢复回读。 */
export type DatabaseCatalogDbEditState = Readonly<{
  /** 在所属资源内定位本次操作的原始记录。 */
  id: string | number;
  /** 区分当前工作区使用的编辑或执行方式。 */
  mode: 'add' | 'edit';
  /** 保存原查询身份的目标记录。 */
  row: DataRow
}> & {
  /** 保存已确认、回读尚未完成时保留正式回执身份；后续只查询，不再次提交。 */
  savedId?: string | number
}

/** 向页面区分保存结果待核验与保存已确认但回读失败的数据库编辑状态。 */
export type DatabaseCatalogDbEditingUi = Readonly<{
  /** 在所属资源内定位本次操作的原始记录。 */
  id: string | number
  /** 区分当前工作区使用的编辑或执行方式。 */
  mode: 'add' | 'edit'
  /** 原提交尚未确认，继续前须先核验。 */
  unconfirmed: boolean
  /** 标记提交后的独立回读是否失败。 */
  readbackFailed: boolean
}>

function scalar(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (['string', 'number', 'boolean'].includes(typeof value)) return String(value).trim()
  throw new Error('数据库目录字段不是可呈现的标量值')
}

export function requireDatabaseCatalogDbView(dataSet: DataSet): DataView {
  const view = dataSet.getView(DATABASE_CATALOG_DB_MODEL, 'default')
  if (!view) throw new Error('数据库目录缺少正式视图')
  if (view.commitMode !== 'staged') throw new Error('数据库目录视图必须配置暂存提交')
  return view
}

export function requireDatabaseCatalogServerView(dataSet: DataSet): DataView {
  const view = dataSet.getView(DATABASE_SERVER_MODEL, 'default')
  if (!view) throw new Error('服务器目录缺少正式视图')
  return view
}

export function databaseCatalogServerSelectedId(view: DataView): string {
  return singleSelectedStringId(view)
}

export function databaseCatalogDbEditing(view: DataView, edit: DatabaseCatalogDbEditState | undefined): DatabaseCatalogDbEditingUi | undefined {
  if (!edit) return undefined
  const unconfirmed = view.hasUnconfirmedSave
  const pending = view.hasEditingChanges(edit.id) || view.dirtyTracking.hasPendingChanges()
  return {id: edit.savedId ?? edit.id, mode: edit.mode, unconfirmed,
    readbackFailed: !unconfirmed && (edit.savedId !== undefined || !pending && !!view.loadingError)}
}

function idleDb(view: DataView, edit: DatabaseCatalogDbEditState | undefined): boolean {
  return !edit && !view.mutating && view.requestState === RequestState.Loaded && !view.loadingError
    && !view.hasEditingChanges() && !view.dirtyTracking.hasPendingChanges()
}

function selectedServer(view: DataView): Readonly<{id: string; row: DataRow; name: string; type: string}> | undefined {
  if (view.requestState !== RequestState.Loaded || view.loadingError || view.mutating || view.hasUnconfirmedSave
    || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) return undefined
  const id = databaseCatalogServerSelectedId(view)
  const matches = id ? view.rows.filter(item => String(view.getPkKey(item) ?? '') === id) : []
  const serverRow = matches.length === 1 ? matches[0] : undefined
  if (!serverRow || view.fieldAccess(serverRow, 'ServerName').read !== 'visible' || view.fieldAccess(serverRow, 'Type').read !== 'visible') return undefined
  const name = scalar(serverRow['ServerName'])
  const type = scalar(serverRow['Type'])
  return name && type ? {id, row: serverRow, name, type} : undefined
}

export function databaseCatalogDbCanCreate(dbView: DataView, serverView: DataView, edit: DatabaseCatalogDbEditState | undefined): boolean {
  return !!selectedServer(serverView) && idleDb(dbView, edit) && dbView.addActionState() === 'enabled'
}

export async function databaseCatalogDbBeginCreate(dbView: DataView, serverView: DataView): Promise<DatabaseCatalogDbEditState> {
  if (!databaseCatalogDbCanCreate(dbView, serverView, undefined)) throw new Error('当前不能新增数据库')
  const server = selectedServer(serverView)
  if (!server) throw new Error('当前服务器查询结果或服务器字段权限不可用')
  const created = await dbView.addRow({
    serverId: server.id,
    Name: '',
    Type: server.type,
    ServerName: server.name,
    SchemaName: 'dbo',
    Remark: '',
  })
  const primaryKey = dbView.getPkKey(created)
  if (typeof primaryKey !== 'string' && typeof primaryKey !== 'number') throw new Error('新增数据库行的正式主键无效')
  const id = primaryKey
  const current = dbView.rows.find(item => dbView.getPkKey(item) === id)
  if (!current) throw new Error('新增数据库行未进入原视图')
  const currentServer = selectedServer(serverView)
  if (currentServer?.id !== server.id || currentServer.row !== server.row) {
    dbView.discardPendingChanges([id])
    throw new Error('服务器选择或查询结果已变化，已取消本次新增')
  }
  dbView.setCurrentRowById(id)
  dbView.setSelectedRows([current])
  return {id, mode: 'add', row: current}
}

function selectedDatabaseRow(view: DataView): DataRow | undefined {
  const values = view.getSelectedValues()
  if (values.length !== 1) return undefined
  const matches = view.rows.filter(row => view.getPkKey(row) === values[0])
  return matches.length === 1 ? matches[0] : undefined
}

export function databaseCatalogDbCanEdit(view: DataView, edit: DatabaseCatalogDbEditState | undefined): boolean {
  if (!idleDb(view, edit) || view.hasUnconfirmedSave) return false
  const target = selectedDatabaseRow(view)
  return !!target && view.editActionState(target) === 'enabled'
    && existingEditFields.some(field => {
      const access = view.fieldAccess(target, field)
      return access.read === 'visible' && access.write === 'allowed'
    })
}

function databaseRowById(view: DataView, id: string | number): DataRow | undefined {
  return view.rows.find(row => view.getPkKey(row) === id)
}

function saveResultIsUnconfirmed(view: DataView): boolean {
  return view.hasUnconfirmedSave
}

function currentLoadError(view: DataView): Error | null {
  return view.loadingError
}

export function databaseCatalogDbCanDelete(view: DataView, id: string | number | undefined): boolean {
  if ((typeof id !== 'string' && typeof id !== 'number') || !String(id).trim() || !idleDb(view, undefined)
    || view.hasUnconfirmedSave) return false
  const target = databaseRowById(view, id)
  return !!target && view.deleteActionState(target) === 'enabled'
}

/** 删除目录中的单条数据库登记记录；不删除物理数据库，也不扫描其引用。 */
export async function databaseCatalogDbDelete(dataSet: DataSet, view: DataView, id: string | number): Promise<void> {
  if (view.hasUnconfirmedSave) {
    let verification: Awaited<ReturnType<DataSet['saveChanges']>>
    try {
      verification = await dataSet.saveChanges({applyEditingRows: false,
        views: [{tableName: view.tableName, viewId: view.viewId, ids: [id]}]})
    } catch (cause) {
      if (saveResultIsUnconfirmed(view)) throw new Error('删除结果仍无法确认，原删除变更已保留；请稍后再次核验')
      view.discardPendingChanges([id])
      await view.refresh()
      const loadError = currentLoadError(view)
      if (loadError) throw loadError
      throw new Error(`已核验原删除未生效，目录记录仍保留；如仍要删除，请重新确认（${cause instanceof Error ? cause.message : String(cause)}）`)
    }
    if (saveResultIsUnconfirmed(view)) throw new Error('删除结果仍无法确认，原删除变更已保留；请稍后再次核验')
    if (!verification.success) {
      view.discardPendingChanges([id])
      await view.refresh()
      const loadError = currentLoadError(view)
      if (loadError) throw loadError
      throw new Error('已核验原删除未生效，目录记录仍保留；如仍要删除，请重新确认')
    }
    await view.refresh()
    const loadError = currentLoadError(view)
    if (loadError) throw loadError
    if (databaseRowById(view, id)) throw new Error(`原删除提交已核验，但目录仍返回该记录（${id}）；请检查当前目录结果后再决定`)
    return
  }
  if (view.requestState !== RequestState.Loaded || view.loadingError || view.mutating) {
    throw new Error('数据库目录尚未就绪，不能删除')
  }
  if (!databaseCatalogDbCanDelete(view, id)) throw new Error('当前不能删除此数据库目录记录')
  const target = databaseRowById(view, id)
  if (!target || view.getPkKey(target) !== id) throw new Error('数据库删除目标已变化')
  if (view.deleteActionState(target) !== 'enabled') throw new Error('数据库删除权限已变化')
  const removed = await view.removeRow(id)
  if (removed === false) throw new Error('数据库目录记录未能暂存删除')
  let result: Awaited<ReturnType<DataSet['saveChanges']>>
  try {
    result = await dataSet.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [id]}]})
  } catch (cause) {
    if (saveResultIsUnconfirmed(view)) throw new Error('删除结果尚未确认，请核验目录状态后再操作，不要重复删除')
    view.discardPendingChanges([id])
    throw cause
  }
  if (!result.success) {
    if (saveResultIsUnconfirmed(view)) throw new Error('删除结果尚未确认，请核验目录状态后再操作，不要重复删除')
    view.discardPendingChanges([id])
    throw new Error(result.message ?? '删除数据库目录记录失败')
  }
  await view.refresh()
  const loadError = currentLoadError(view)
  if (loadError) throw loadError
  if (databaseRowById(view, id)) throw new Error(`删除回执成功，但重新读取目录仍存在该记录（${id}）`)
}

export function databaseCatalogDbBeginEdit(view: DataView, target?: DataRow): DatabaseCatalogDbEditState {
  if (!databaseCatalogDbCanEdit(view, undefined)) throw new Error('当前不能编辑此数据库')
  const selected = selectedDatabaseRow(view)
  if (!selected || target && selected !== target) throw new Error('数据库编辑目标或查询已变化')
  const id = view.getPkKey(selected)
  if (typeof id !== 'string' && typeof id !== 'number') throw new Error('数据库编辑目标缺少正式主键')
  view.setCurrentRowById(id)
  return {id, mode: 'edit', row: selected}
}

export function databaseCatalogDbCancelEdit(view: DataView, edit: DatabaseCatalogDbEditState): DatabaseCatalogDbEditState | undefined {
  if (view.hasUnconfirmedSave) throw new Error('请先核验未确认的保存结果')
  if (view.mutating) throw new Error('保存进行中，不能取消')
  const ui = databaseCatalogDbEditing(view, edit)
  if (ui?.readbackFailed) return undefined
  assertEditTarget(view, edit)
  view.discardPendingChanges([edit.id])
  return undefined
}

function assertEditTarget(view: DataView, edit: DatabaseCatalogDbEditState): DataRow {
  const target = view.rows.find(row => view.getPkKey(row) === edit.id)
  const current = view.currentRow
  if (!target || !current || view.getPkKey(current) !== edit.id) {
    throw new Error('数据库编辑目标或查询已变化')
  }
  return target
}

async function commit(dataSet: DataSet, view: DataView, edit: DatabaseCatalogDbEditState): Promise<void> {
  if (edit.mode === 'edit' && view.hasUnconfirmedSave) {
    const {batchId, views} = dataSet.saveJournal
    const original = views.find(item => item.tableName === view.tableName && item.viewId === view.viewId && item.state === 'unknown')
    if (!batchId || original?.ids.length !== 1 || original.ids[0] !== edit.id) throw new Error('原数据库编辑批次或记录已变化')
    const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: []})
    if (result.settlement !== 'confirmed') throw result.verificationError ?? result.journal.originalError ?? new Error('原数据库编辑未确认')
    edit.savedId = edit.id
    if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges()) return
  }
  if (edit.savedId === undefined) {
    if (edit.mode === 'edit') {
      const receipt = await dataSet.saveRecord(view, edit.id)
      edit.savedId = edit.id
      if (receipt.followUpError) throw new Error(`编辑已确认，后续处理失败：${receipt.followUpError.message}`, {cause: receipt.followUpError})
    } else {
      const result = await dataSet.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [edit.id]}]})
      if (!result.success) throw new Error(result.message ?? '数据库保存失败')
      const receipt = result.data?.viewResults.find(item => item.tableName === view.tableName && item.viewId === view.viewId)
      edit.savedId = receipt?.createdIdentities?.find(item => item.submittedId === edit.id)?.savedId ?? edit.id
    }
  }
  try {
    await readSavedDatabase(view, edit.savedId)
  } catch (cause) {
    if (edit.mode === 'add') throw cause
    throw new Error(`编辑已确认，目录回读失败：${cause instanceof Error ? cause.message : String(cause)}`, {cause})
  }
}

async function readSavedDatabase(view: DataView, id: string | number): Promise<void> {
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  if (view.rows.some(row => view.getPkKey(row) === id)) return
  const keyFields = view.effectivePkFields
  const [keyField] = keyFields
  if (keyField && keyFields.length === 1 && view.dataTable) {
    const found = await withQueryView(view, 'databaseSaveReadback', async verification => {
      verification.configure({filterExpression: DataViewFilter.condition({field: keyField, operator: 'eq', value: id}).toJSON()})
      await verification.refresh()
      if (verification.loadingError) throw verification.loadingError
      return verification.rows.some(row => verification.getPkKey(row) === id)
    })
    if (found) return
  }
  throw new Error(`数据库保存回执成功，但重新读取目录未见该记录（${id}），请勿重复提交`)
}

export async function databaseCatalogDbSaveEdit(
  dataSet: DataSet,
  view: DataView,
  edit: DatabaseCatalogDbEditState,
): Promise<DatabaseCatalogDbEditState | undefined> {
  if (view.mutating) throw new Error('当前编辑不能重复提交')
  const ui = databaseCatalogDbEditing(view, edit)
  if (view.hasUnconfirmedSave) {
    await commit(dataSet, view, edit)
    return undefined
  }
  if (ui?.readbackFailed) {
    await commit(dataSet, view, edit)
    return undefined
  }
  if (view.requestState !== RequestState.Loaded || view.loadingError) throw new Error('数据库目录尚未加载完成，不能保存')
  const target = assertEditTarget(view, edit)
  const patch = view.getEditingPatch(edit.id) ?? {}
  const value = view.getEditingRow(edit.id)
  if (!value) throw new Error('数据库编辑记录已失效')
  const allowedSet = new Set<string>(edit.mode === 'add' ? createFields : existingEditFields)
  if (Object.keys(patch).some(field => !allowedSet.has(field))) throw new Error('数据库保存包含不允许修改的字段')
  if (edit.mode === 'add') {
    if (view.addActionState() !== 'enabled') throw new Error('数据库保存权限已变化')
    if (view.fieldAccess(target, 'Name').write !== 'allowed') throw new Error('数据库名称字段当前不可写，不能新增')
  } else {
    if (view.editActionState(target) !== 'enabled') throw new Error('数据库保存权限或目标查询已变化')
  }
  const editableFields = edit.mode === 'add' ? createFields : existingEditFields
  for (const field of editableFields) {
    if (!Object.hasOwn(patch, field) && field !== 'Name') continue
    if (view.fieldAccess(target, field).write !== 'allowed') {
      if (Object.hasOwn(patch, field)) throw new Error(`数据库字段 ${field} 当前不可写，不能保存`)
      continue
    }
    if (edit.mode === 'edit' && Object.hasOwn(patch, field) && view.fieldAccess(target, field).read !== 'visible') {
      throw new Error(`数据库字段 ${field} 当前不可读，不能保存`)
    }
    const input = value[field]
    if (typeof input !== 'string' && typeof input !== 'number') throw new Error(`字段 ${field} 必须是文本或数字`)
    const text = scalar(input)
    if (field === 'Name' && !text) throw new Error('请填写数据库名称')
    if (text !== scalar(input)) view.updateEditingValue(edit.id, field, text)
  }
  if (!view.hasEditingChanges(edit.id)) return undefined
  await commit(dataSet, view, edit)
  return undefined
}

export async function databaseCatalogQueryUnregisteredDbNames(
  dataSet: DataSet,
  serverId: string,
  tables: Readonly<{commandInput: string; unregisteredDbNames: string}>,
): Promise<readonly string[]> {
  const inputRow = dataSet.getTable(tables.commandInput)?.rows[0]
  if (!inputRow) throw new Error('目录命令输入未就绪')
  inputRow['serverId'] = serverId.trim()
  const view = dataSet.getView(tables.unregisteredDbNames, 'default')
  if (!view) throw new Error('未登记库查询视图缺失')
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  return view.rows.map(item => scalar(item['name'])).filter(Boolean)
}

/** 同步命令视图输入与当前选中数据库；不隐式选择服务器或数据库。 */
export function databaseCatalogSyncCommandInput(dataSet: DataSet, dbView?: DataView): void {
  const inputRow = dataSet.getTable(DATABASE_CATALOG_COMMAND_INPUT_TABLE)?.rows[0]
  if (!inputRow) return
  if (dbView) {
    const selected = dbView.getSelectedValues()
    const selectedRow = selected.length === 1
      ? dbView.rows.find(item => dbView.getPkKey(item) === selected[0])
      : undefined
    const serverId = selectedRow?.['serverId']
    if (typeof serverId === 'string' && serverId.trim()) inputRow['serverId'] = serverId.trim()
    const dbId = singleSelectedStringId(dbView)
    if (dbId) inputRow['dbId'] = dbId
  }
}
