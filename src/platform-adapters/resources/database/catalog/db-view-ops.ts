/**
 * @module app:lowcode/resources/database/catalog/db-view-ops
 * 职责：编排数据库目录行的新增、编辑、删除及未登记库名查询。
 * 边界：编辑使用原目录视图，已确认但回读失败时保留正式键，不重复提交。
 * AI用途：区分当前服务器、数据库草稿、原保存回执和目录回读状态。
 */
import {DataViewSelectionValue} from '@spark-appworks/spark-data'
import {RequestState, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {captureCatalogParent} from './catalog-parent'
import {databaseCatalogCanDeleteRow, databaseCatalogDeleteRow} from './object-view-ops'
import {confirmCatalogCreation, readSavedCatalogRow, saveCatalogUpdate} from './catalog-save'
import {
  DATABASE_CATALOG_COMMAND_INPUT_TABLE,
  DATABASE_CATALOG_DB_MODEL,
} from './table-view'
import {DATABASE_SERVER_MODEL} from '../server/resource'

const createFields = ['serverId', 'Name', 'Type', 'ServerName', 'SchemaName', 'Remark'] as const
const existingEditFields = ['Name', 'SchemaName', 'Remark'] as const
/** 数据库目录单行编辑的原键、模式和行对象，保存确认后另记正式键以恢复回读。 */
export type DatabaseCatalogDbEditState = Readonly<{
  /** 在所属资源内定位本次操作的原始记录。 */
  id: string | number;
  /** 保存原查询身份的目标记录。 */
  row: DataRow
}> & (
  | Readonly<{
    /** 编辑原库时不重新指定服务器。 */
    mode: 'edit'
  }>
  | Readonly<{
    /** 新增的服务器归属不可在表单中重绑。 */
    mode: 'add'
    /** 首次派发前核对服务器选择和三个固定字段。 */
    assertServer: (value: DataRow) => void
  }>
) & {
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
  return DataViewSelectionValue.singleString(view)
}

export function databaseCatalogDbEditing(view: DataView, edit: DatabaseCatalogDbEditState | undefined): DatabaseCatalogDbEditingUi | undefined {
  if (!edit) return undefined
  const unconfirmed = view.hasUnconfirmedSave
  return {id: edit.savedId ?? edit.id, mode: edit.mode, unconfirmed,
    readbackFailed: !unconfirmed && edit.savedId !== undefined}
}

function selectedServer(view: DataView) {
  const parent = captureCatalogParent(view, ['ServerName', 'Type'])
  if (!parent) return undefined
  const name = scalar(parent.row['ServerName'])
  const type = scalar(parent.row['Type'])
  return name && type ? {...parent, name, type} : undefined
}

function createSource(dbView: DataView, serverView: DataView) {
  if (!dbView.isIdleQueryResult() || dbView.dataSet !== serverView.dataSet || dbView.addActionState() !== 'enabled') return undefined
  return selectedServer(serverView)
}

export function databaseCatalogDbCanCreate(dbView: DataView, serverView: DataView, edit: DatabaseCatalogDbEditState | undefined): boolean {
  return !edit && !!createSource(dbView, serverView)
}

export async function databaseCatalogDbBeginCreate(dbView: DataView, serverView: DataView): Promise<DatabaseCatalogDbEditState> {
  const server = createSource(dbView, serverView)
  if (!server) throw new Error('当前不能新增数据库')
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
  try {
    server.assertCurrent()
  } catch (cause) {
    dbView.discardPendingChanges([id])
    throw new Error('服务器选择或查询结果已变化，已取消本次新增', {cause})
  }
  dbView.setCurrentRowById(id)
  dbView.setSelectedRows([current])
  return {id, mode: 'add', row: current, assertServer(value) {
    server.assertCurrent()
    if (value['serverId'] !== server.id || value['ServerName'] !== server.name || value['Type'] !== server.type) {
      throw Error('新增数据库不能更改所属服务器、服务器名称或类型')
    }
  }}
}

function selectedDatabaseRow(view: DataView): DataRow | undefined {
  const values = view.getSelectedValues()
  if (values.length !== 1) return undefined
  const matches = view.rows.filter(row => view.getPkKey(row) === values[0])
  return matches.length === 1 ? matches[0] : undefined
}

export function databaseCatalogDbCanEdit(view: DataView, edit: DatabaseCatalogDbEditState | undefined): boolean {
  if (edit || !view.isIdleQueryResult()) return false
  const target = selectedDatabaseRow(view)
  return !!target && view.editActionState(target) === 'enabled'
    && existingEditFields.some(field => {
      const access = view.fieldAccess(target, field)
      return access.read === 'visible' && access.write === 'allowed'
    })
}

export function databaseCatalogDbCanDelete(view: DataView, id: string | number | undefined): boolean {
  return id !== undefined && view.tableName === DATABASE_CATALOG_DB_MODEL && databaseCatalogCanDeleteRow(view, id)
}

/** 只允许在本场景的数据库目录办理登记删除，不删除物理数据库。 */
export async function databaseCatalogDbDelete(dataSet: DataSet, view: DataView, id: string | number): Promise<void> {
  if (requireDatabaseCatalogDbView(dataSet) !== view) throw Error('原数据库目录已变化')
  await databaseCatalogDeleteRow(dataSet, view, id)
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
  if (edit.mode === 'edit') return saveCatalogUpdate(dataSet, view, edit)
  const savedId = await confirmCatalogCreation(dataSet, view, edit)
  await readSavedCatalogRow(view, savedId, '数据库')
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
    edit.assertServer(value)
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
    const dbId = DataViewSelectionValue.singleString(dbView)
    if (dbId) inputRow['dbId'] = dbId
  }
}
