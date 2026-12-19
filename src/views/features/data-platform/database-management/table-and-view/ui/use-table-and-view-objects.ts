/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-objects
 * 职责：单个表/视图对象的新增登记、复制与删除：新增表草稿的开始/取消/保存、未登记物理表名提示、复制表对话框与删除确认。
 * 边界：保存、复制与删除均经 platform-adapters 的正式 DataView 操作；删除成功后清除选择并刷新字段，失败保留确认框与错误；不自行判定删除许可。
 * AI用途：新增表保存无反应、复制对话框状态异常或删除确认后目录未更新时从这里入手。
 */
import {
  databaseCatalogBeginTableCopy,
  databaseCatalogCancelTableCopy,
  databaseCatalogCopyTable,
} from '@/platform-adapters/resources/database/catalog/table/copy-view-ops'
import {databaseCatalogDeleteRow} from '@/platform-adapters/resources/database/catalog/object-view-ops'
import {
  databaseCatalogDbSelectedId,
  databaseCatalogQueryUnregisteredTableNames,
  databaseCatalogTableBeginCreate,
  databaseCatalogTableCancelEdit,
  databaseCatalogTableSaveEdit,
} from '@/platform-adapters/resources/database/catalog/table/view-ops'
import type {TableAndViewAction} from './use-table-and-view-action'
import type {TableAndViewProjection} from './use-table-and-view-projection'
import type {TableAndViewRefresh} from './use-table-and-view-refresh'
import type {TableAndViewState} from './use-table-and-view-state'

/** 对象簇输入：共享页面状态、操作包装、投影与刷新簇。 */
export type TableAndViewObjectsOptions = Readonly<{
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
  /** 基于当前选择执行的目录操作。 */
  action: TableAndViewAction
  /** 把已读目录状态映射为页面展示内容。 */
  projection: TableAndViewProjection
  /** 按当前选择重新装载目录。 */
  refresh: TableAndViewRefresh
}>

/** 创建对象簇。 */
export function useTableAndViewObjects(options: TableAndViewObjectsOptions) {
  const {
    dataSet, dbView, tableView, viewView, tableEdit, tableDesignOpen, viewDesignOpen, objectRegisterOpen, copyTableOpen,
    deleteTarget, unregisteredTableHint, actionError,
  } = options.state
  const {act} = options.action
  const {selectedTableLabel, selectedViewLabel} = options.projection
  const {refreshFields} = options.refresh
  function openDeleteSelectedTable(): void {
    const tables = tableView.value
    if (!tables) return
    const id = tables.getSelectedValues()[0]
    if (typeof id !== 'string') return
    deleteTarget.value = {kind: 'table', id, label: selectedTableLabel.value || id}
  }
  function openDeleteSelectedView(): void {
    const views = viewView.value
    if (!views) return
    const id = views.getSelectedValues()[0]
    if (typeof id !== 'string') return
    deleteTarget.value = {kind: 'view', id, label: selectedViewLabel.value || id}
  }
  async function confirmObjectDelete(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const target = deleteTarget.value
      if (!ds || !target) return
      const view = target.kind === 'table' ? tableView.value : viewView.value
      if (!view) return
      await databaseCatalogDeleteRow(ds, view, target.id)
      if (target.kind === 'table') tableView.value?.setSelectedRows([])
      else viewView.value?.setSelectedRows([])
      await refreshFields()
      deleteTarget.value = undefined
    }, '已删除')
  }
  async function openCopyTable(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const db = dbView.value
      const tables = tableView.value
      if (!ds || !db || !tables) return
      const sourceId = tables.getSelectedValues()[0]
      const dbId = databaseCatalogDbSelectedId(db)
      if (typeof sourceId !== 'string') throw new Error('请先选择要复制的表')
      await databaseCatalogBeginTableCopy(ds, {sourceTableId: sourceId, dbId})
      tableDesignOpen.value = false
      viewDesignOpen.value = false
      copyTableOpen.value = true
    })
  }
  async function cancelCopyTable(): Promise<void> {
    await act(() => {
      const ds = dataSet.value
      if (ds) databaseCatalogCancelTableCopy(ds)
      copyTableOpen.value = false
    })
  }
  async function saveCopyTable(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const tables = tableView.value
      if (!ds || !tables) return
      const newId = await databaseCatalogCopyTable(ds)
      copyTableOpen.value = false
      const created = tables.rows.find(row => tables.getPkKey(row) === newId)
      if (created) tables.setSelectedRows([created])
    }, '表已复制')
  }
  async function beginTableRegister(): Promise<void> {
    await act(async () => {
      const tables = tableView.value
      const db = dbView.value
      if (!tables || !db) return
      unregisteredTableHint.value = ''
      tableDesignOpen.value = false
      viewDesignOpen.value = false
      objectRegisterOpen.value = false
      if (dataSet.value) {
        try { databaseCatalogCancelTableCopy(dataSet.value) }
        catch (cause) { actionError.value = cause instanceof Error ? cause.message : String(cause) }
      }
      copyTableOpen.value = false
      tableEdit.value = await databaseCatalogTableBeginCreate(tables, db)
    })
  }
  async function cancelTableRegister(): Promise<void> {
    await act(() => {
      const tables = tableView.value
      const current = tableEdit.value
      if (!tables || !current) return
      tableEdit.value = databaseCatalogTableCancelEdit(tables, current)
      unregisteredTableHint.value = ''
    })
  }
  async function saveTableRegister(): Promise<void> {
    await act(async () => {
      const ds = dataSet.value
      const tables = tableView.value
      const current = tableEdit.value
      if (!ds || !tables || !current) return
      tableEdit.value = await databaseCatalogTableSaveEdit(ds, tables, current) ?? undefined
      if (!tableEdit.value) unregisteredTableHint.value = ''
    }, '数据表已新增')
  }
  async function loadUnregisteredTableNames(): Promise<void> {
    await act(async () => {
      const db = dbView.value
      if (!db) return
      const id = databaseCatalogDbSelectedId(db)
      if (!id) throw new Error('请先选择数据库')
      const ds = dataSet.value
      if (!ds) return
      const names = await databaseCatalogQueryUnregisteredTableNames(ds, id)
      unregisteredTableHint.value = names.length
        ? `未登记物理表（可填到「tblname」）：${names.join('、')}`
        : '该数据库下没有未登记的物理表名'
    })
  }
  return {
    /** 打开所选数据表的删除确认。 */
    openDeleteSelectedTable,
      /** 打开所选数据库视图的删除确认。 */
      openDeleteSelectedView,
      /** 核对选定对象后执行删除。 */
      confirmObjectDelete,
      /** 以选中的表初始化复制输入。 */
      openCopyTable,
      /** 取消本次表复制输入。 */
      cancelCopyTable,
      /** 提交已核对的表复制参数。 */
      saveCopyTable,
    /** 准备登记已存在的物理表。 */
    beginTableRegister,
      /** 撤销尚未提交的表登记。 */
      cancelTableRegister,
      /** 按物理表身份提交目录登记。 */
      saveTableRegister,
      /** 读取当前库中尚未登记的物理表名。 */
      loadUnregisteredTableNames,
  }
}

/** 对象簇的返回形状。 */
export type TableAndViewObjects = ReturnType<typeof useTableAndViewObjects>
