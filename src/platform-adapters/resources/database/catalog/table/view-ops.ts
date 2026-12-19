/**
 * @module app:lowcode/resources/database/catalog/table/view-ops
 * 职责：管理当前数据库下的表新增会话和未登记对象名单查询。
 * 边界：新增使用原表目录视图，查询名单前后复核原数据库的选择和读取身份。
 * AI用途：按表或视图选用对应名单，区分新增待确认与确认后回读失败。
 */
import {RequestState, type DataRow, type DataSet, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {
  DATABASE_CATALOG_COMMAND_INPUT_TABLE,
  DATABASE_CATALOG_DB_MODEL,
  DATABASE_CATALOG_TABLE_MODEL,
  DATABASE_UNREGISTERED_TABLE_NAMES_TABLE,
  type DATABASE_UNREGISTERED_VIEW_NAMES_TABLE,
} from '../table-view'
import {row, singleSelectedStringId} from '../../database-shared'

const createFields = ['dbid', 'tblname', 'tbldesc', 'schemaName', 'status'] as const
const optionalCreateFields = new Set<string>(['schemaName', 'status'])

function formalField(view: DataView, name: string): string | undefined {
  const wanted = name.toLowerCase()
  return view.columns.find(column => column.name.toLowerCase() === wanted)?.name
}

function rowScalar(record: DataRow, name: string): string {
  if (Object.hasOwn(record, name)) return scalar(record[name])
  const key = Object.keys(record).find(item => item.toLowerCase() === name.toLowerCase())
  return key ? scalar(record[key]) : ''
}

function boundCreateFields(view: DataView): readonly string[] {
  return createFields.flatMap(field => {
    const formal = formalField(view, field)
    if (formal) return [formal]
    if (optionalCreateFields.has(field)) return []
    throw new Error(`数据表目录缺少正式列 ${field}`)
  })
}

/** 新增表单只呈现同一命令接受的正式字段；数据库身份由选中目录固定，不开放改绑。 */
export function databaseCatalogTableCreateFormFields(view: DataView): SparkNode[] {
  return boundCreateFields(view).map(field => ({type: 'r-text', props: {
    field, label: view.getColumn(field)?.label ?? field, readonly: field.toLowerCase() === 'dbid',
  }}))
}

/** 表目录新增草稿的行键和行对象，模式固定为新增。 */
export type DatabaseCatalogTableEditState = Readonly<{
  /** 在所属资源内定位本次操作的原始记录。 */
  id: string;
  /** 区分当前工作区使用的编辑或执行方式。 */
  mode: 'add';
  /** 保存原查询身份的目标记录。 */
  row: DataRow
}>

/** 表新增界面使用的目标键及待核验、回读失败状态。 */
export type DatabaseCatalogTableEditingUi = Readonly<{
  /** 在所属资源内定位本次操作的原始记录。 */
  id: string
  /** 区分当前工作区使用的编辑或执行方式。 */
  mode: 'add'
  /** 原提交尚未确认，继续前须先核验。 */
  unconfirmed: boolean
  /** 标记提交后的独立回读是否失败。 */
  readbackFailed: boolean
}>

function scalar(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (['string', 'number', 'boolean'].includes(typeof value)) return String(value).trim()
  throw new Error('数据表目录字段不是可呈现的标量值')
}

export function requireDatabaseCatalogTableView(dataSet: DataSet): DataView {
  const view = dataSet.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
  if (!view) throw new Error('数据表目录缺少正式视图')
  if (view.commitMode !== 'staged') throw new Error('数据表目录视图必须配置暂存提交')
  return view
}

export function requireDatabaseCatalogDbViewForTable(dataSet: DataSet): DataView {
  const view = dataSet.getView(DATABASE_CATALOG_DB_MODEL, 'default')
  if (!view) throw new Error('数据库目录缺少正式视图')
  return view
}

export function databaseCatalogDbSelectedId(view: DataView): string {
  return singleSelectedStringId(view)
}

export function databaseCatalogTableEditing(view: DataView, edit: DatabaseCatalogTableEditState | undefined): DatabaseCatalogTableEditingUi | undefined {
  if (!edit) return undefined
  const unconfirmed = view.hasUnconfirmedSave
  const pending = view.hasEditingChanges(edit.id) || view.dirtyTracking.hasPendingChanges()
  return {id: edit.id, mode: 'add', unconfirmed, readbackFailed: !unconfirmed && !pending && !!view.loadingError}
}

function idleTable(view: DataView, edit: DatabaseCatalogTableEditState | undefined): boolean {
  return !edit && !view.mutating && view.requestState === RequestState.Loaded && !view.loadingError
    && !view.hasEditingChanges() && !view.dirtyTracking.hasPendingChanges()
}

export function databaseCatalogTableCanCreate(tableView: DataView, dbView: DataView, edit: DatabaseCatalogTableEditState | undefined): boolean {
  const dbId = databaseCatalogDbSelectedId(dbView)
  const dbRow = dbId ? row(dbView, dbId) : undefined
  return !!dbRow && idleTable(tableView, edit) && tableView.addActionState() === 'enabled'
}

export async function databaseCatalogTableBeginCreate(tableView: DataView, dbView: DataView): Promise<DatabaseCatalogTableEditState> {
  if (!databaseCatalogTableCanCreate(tableView, dbView, undefined)) throw new Error('当前不能注册数据表')
  const dbId = databaseCatalogDbSelectedId(dbView)
  const dbRow = dbId ? row(dbView, dbId) : undefined
  if (!dbRow) throw new Error('请先选择数据库')
  const payload: Record<string, string> = {}
  for (const field of boundCreateFields(tableView)) {
    if (field.toLowerCase() === 'dbid') payload[field] = dbId
    else if (field.toLowerCase() === 'schemaname') payload[field] = rowScalar(dbRow, 'SchemaName') || 'dbo'
    else if (field.toLowerCase() === 'status') payload[field] = '1'
    else payload[field] = ''
  }
  const created = await tableView.addRow(payload)
  if (!('rowid' in created) || typeof created['rowid'] !== 'string') throw new Error('新增数据表行的身份无效')
  const id = created['rowid']
  const current = row(tableView, id)
  if (!current) throw new Error('新增数据表行未进入原视图')
  tableView.setCurrentRowById(id)
  tableView.setSelectedRows([current])
  return {id, mode: 'add', row: current}
}

export function databaseCatalogTableCancelEdit(view: DataView, edit: DatabaseCatalogTableEditState): DatabaseCatalogTableEditState | undefined {
  if (view.hasUnconfirmedSave) throw new Error('请先核验未确认的保存结果')
  if (view.mutating) throw new Error('保存进行中，不能取消')
  const ui = databaseCatalogTableEditing(view, edit)
  if (ui?.readbackFailed) return undefined
  if (view.currentRow !== edit.row || !view.rows.includes(edit.row)) throw new Error('数据表编辑目标或查询已变化')
  view.discardPendingChanges([edit.id])
  return undefined
}

async function commit(dataSet: DataSet, view: DataView, id: string): Promise<void> {
  const result = await dataSet.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId, ids: [id]}]})
  if (!result.success) throw new Error(result.message ?? '数据表保存失败')
  await view.refresh()
  if (view.loadingError) throw view.loadingError
}

export async function databaseCatalogTableSaveEdit(
  dataSet: DataSet,
  view: DataView,
  edit: DatabaseCatalogTableEditState,
): Promise<DatabaseCatalogTableEditState | undefined> {
  if (view.mutating) throw new Error('当前编辑不能重复提交')
  const ui = databaseCatalogTableEditing(view, edit)
  if (view.hasUnconfirmedSave) {
    await commit(dataSet, view, edit.id)
    return undefined
  }
  if (ui?.readbackFailed) {
    await view.refresh()
    if (view.loadingError) throw view.loadingError
    return undefined
  }
  if (view.currentRow !== edit.row || !view.rows.includes(edit.row)) throw new Error('数据表编辑目标或查询已变化')
  const patch = view.getEditingPatch(edit.id) ?? {}
  const value = view.getEditingRow(edit.id)
  if (!value) throw new Error('数据表编辑记录已失效')
  const allowedFields = boundCreateFields(view)
  const allowedSet = new Set<string>(allowedFields)
  if (Object.keys(patch).some(field => !allowedSet.has(field))) throw new Error('数据表保存包含不允许修改的字段')
  if (view.addActionState() !== 'enabled') throw new Error('数据表保存权限已变化')
  for (const field of allowedFields) {
    if (!Object.hasOwn(patch, field) && field !== 'tblname') continue
    if (view.fieldAccess(edit.row, field).write !== 'allowed') continue
    const input = value[field]
    if (typeof input !== 'string' && typeof input !== 'number') throw new Error(`字段 ${field} 必须是文本或数字`)
    const text = scalar(input)
    if (field === 'tblname' && !text) throw new Error('请填写表名')
    if (text !== scalar(input)) view.updateEditingValue(edit.id, field, text)
  }
  if (!view.hasEditingChanges(edit.id)) return undefined
  await commit(dataSet, view, edit.id)
  return undefined
}

export async function databaseCatalogQueryUnregisteredTableNames(dataSet: DataSet, dbId: string): Promise<readonly string[]> {
  return queryRegistrationNames(dataSet, dbId, DATABASE_UNREGISTERED_TABLE_NAMES_TABLE)
}

/** 名单仅供原数据库查询内的登记使用，刷新失败后旧名单不能继续提交。 */
const registrationSources = new WeakMap<DataView, () => void>()

export function assertRegistrationSource(view: DataView): void {
  const check = registrationSources.get(view)
  if (!check) throw new Error('请刷新未登记名单')
  check()
}

/** 未登记名单的查询目标，仅允许表名或视图名对应的资源表。 */
type RegistrationTable = typeof DATABASE_UNREGISTERED_TABLE_NAMES_TABLE | typeof DATABASE_UNREGISTERED_VIEW_NAMES_TABLE

export async function queryRegistrationNames(dataSet: DataSet, dbId: string, table: RegistrationTable): Promise<readonly string[]> {
  const databases = requireDatabaseCatalogDbViewForTable(dataSet)
  const id = dbId.trim()
  const checkDatabase = databases.captureReadResult()
  const assertTarget = () => {
    checkDatabase()
    if (!id || databaseCatalogDbSelectedId(databases) !== id || requireDatabaseCatalogDbViewForTable(dataSet) !== databases) {
      throw new Error('数据库选择已变化，请刷新未登记名单')
    }
  }
  assertTarget()
  const inputRow = dataSet.getTable(DATABASE_CATALOG_COMMAND_INPUT_TABLE)?.rows[0]
  if (!inputRow) throw new Error('目录命令输入未就绪')
  const view = dataSet.getView(table, 'default')
  if (!view) throw new Error('未登记名单查询视图缺失')
  registrationSources.delete(view)
  inputRow['dbId'] = id
  const result = await view.requestRefresh({defer: false})
  assertTarget()
  if (view.loadingError) throw view.loadingError
  if (!result.success || result.refreshStatus !== 'read') throw new Error('未登记名单查询未完成，请刷新')
  const checkList = view.captureReadResult()
  const names = view.rows.map(item => {
    const name = item['name']
    if (typeof name !== 'string' || name.length === 0 || name.trim() !== name) throw new Error('未登记名单名称无效')
    return name
  })
  registrationSources.set(view, () => {
    assertTarget()
    checkList()
  })
  return names
}
