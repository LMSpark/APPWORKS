/**
 * @module app:lowcode/resources/database/catalog/table/sync-view-ops
 * 职责：`POST /Table/SyncMetaData/{dbid}/{tableid}` 写命令与未登记视图只读查询编排。
 */
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import {
  DATABASE_CATALOG_COMMAND_INPUT_TABLE,
  DATABASE_CATALOG_DB_MODEL,
  DATABASE_CATALOG_FIELD_MODEL,
  DATABASE_CATALOG_FIELD_TABLE_VIEW,
  DATABASE_CATALOG_TABLE_MODEL,
  DATABASE_TABLE_SYNC_META_TABLE,
  DATABASE_UNREGISTERED_VIEW_NAMES_TABLE,
} from '../table-view'
import {scalar, singleSelectedStringId} from '../../database-shared'

export function requireDatabaseTableSyncMetaView(dataSet: DataSet): DataView {
  const view = dataSet.getView(DATABASE_TABLE_SYNC_META_TABLE, 'default')
  if (!view) throw new Error('同步元数据命令视图缺失')
  return view
}

export async function databaseCatalogQueryUnregisteredViewNames(dataSet: DataSet, dbId: string): Promise<readonly string[]> {
  const inputRow = dataSet.getTable(DATABASE_CATALOG_COMMAND_INPUT_TABLE)?.rows[0]
  if (!inputRow) throw new Error('目录命令输入未就绪')
  inputRow['dbId'] = dbId.trim()
  const view = dataSet.getView(DATABASE_UNREGISTERED_VIEW_NAMES_TABLE, 'default')
  if (!view) throw new Error('未登记视图查询视图缺失')
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  return view.rows.map(row => scalar(row['name'])).filter(Boolean)
}

async function commitSync(dataSet: DataSet, syncView: DataView, id: string): Promise<void> {
  const result = await dataSet.saveChanges({views: [{tableName: syncView.tableName, viewId: syncView.viewId, ids: [id]}]})
  if (!result.success) throw new Error(result.message ?? '同步元数据失败')
}

/**
 * 对选中物理表执行一次同步元数据写命令，成功后刷新字段目录视图。
 */
export type DatabaseCatalogSyncTableMetadataInput = Readonly<{
  dataSet: DataSet
  dbId: string
  tableId: string
  fieldView: DataView
}>

const activeSync = new WeakSet<DataView>()

export async function databaseCatalogSyncTableMetadata(input: DatabaseCatalogSyncTableMetadataInput): Promise<void> {
  const {dataSet, fieldView} = input
  const db = input.dbId.trim()
  const table = input.tableId.trim()
  if (!db || !table) throw new Error('同步元数据缺少数据库或表 ID')
  const syncView = requireDatabaseTableSyncMetaView(dataSet)
  if (syncView.hasUnconfirmedSave) throw new Error('上次同步结果尚未确认，请先核验')
  if (syncView.mutating || activeSync.has(syncView)) throw new Error('同步进行中')
  const databases = dataSet.getView(DATABASE_CATALOG_DB_MODEL, 'default')
  const tables = dataSet.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
  const selected = tables?.rows.find(row => tables.getPkKey(row) === table)
  if (!databases || !tables || !selected || scalar(selected['dbid']) !== db) throw new Error('同步目标与原数据库不符')
  const assertDatabase = databases.captureReadResult()
  const assertTable = tables.captureReadRow(selected, ['dbid'])
  const assertTarget = () => {
    assertDatabase()
    assertTable()
    if (input.dataSet !== dataSet || input.fieldView !== fieldView || input.dbId.trim() !== db || input.tableId.trim() !== table
      || dataSet.getView(DATABASE_CATALOG_FIELD_MODEL, DATABASE_CATALOG_FIELD_TABLE_VIEW) !== fieldView
      || requireDatabaseTableSyncMetaView(dataSet) !== syncView || singleSelectedStringId(databases) !== db
      || singleSelectedStringId(tables) !== table) throw new Error('同步目标已变化，请重新选择数据库和表')
  }
  assertTarget()
  activeSync.add(syncView)
  try {
    await synchronize({dataSet, db, table, fieldView, syncView, assertTarget})
  } finally {activeSync.delete(syncView)}
}

type SyncSelection = Readonly<{
  dataSet: DataSet; db: string; table: string; fieldView: DataView; syncView: DataView; assertTarget: () => void
}>

/** 已发命令归原目标结算，回执迟到不能改变当前选择。 */
async function synchronize({dataSet, db, table, fieldView, syncView, assertTarget}: SyncSelection): Promise<void> {
  if (syncView.dirtyTracking.hasPendingChanges() || syncView.hasEditingChanges()) syncView.discardPendingChanges()
  await syncView.refresh()
  if (syncView.loadingError) throw syncView.loadingError
  assertTarget()
  const created = await syncView.addRow({dbid: db, tableid: table})
  const id = syncView.getPkKey(created)
  if (typeof id !== 'string' || !id) throw new Error('同步元数据命令行身份无效')
  try {assertTarget()} catch (cause) {syncView.discardPendingChanges([id]); throw cause}
  try {
    await commitSync(dataSet, syncView, id)
  } catch (error) {
    if (syncView.hasUnconfirmedSave) {
      await commitSync(dataSet, syncView, id)
    } else {
      throw error
    }
  }
  try {
    assertTarget()
    const read = await fieldView.requestRefresh({defer: false})
    assertTarget()
    if (!read.success || read.refreshStatus !== 'read' || fieldView.loadingError
      || fieldView.rows.some(row => scalar(row['tblid']) !== table)) throw new Error('字段回读与同步目标不符')
  } catch (cause) {
    throw new Error('原表同步已确认，字段回读未确认，请重新选择原表刷新字段', {cause})
  }
}
