/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-selection
 * 职责：目录页的行选择：切换数据库/表/视图/应用/关系前的可替换性校验、选择写入 DataView、选择代次与随后的字段/关系刷新。
 * 边界：选择只寻址当前已加载行（按原行身份比较）；不授予权限、不改写行键；表关系编辑期间或有未提交变更时取消切换并呈现原因。
 * AI用途：点击行无反应、提示“表关系编辑期间不能切换…”、选择后字段不刷新或迟到结果覆盖新选择时从这里入手。
 */
import {toRaw} from 'vue'
import type {RTableProps} from '@spark-appworks/spark-component'
import type {DataRow} from '@spark-appworks/spark-data'
import {databaseCatalogSyncCommandInput} from '@/platform-adapters/resources/database/catalog/db-view-ops'
import type {TableAndViewRefresh} from './use-table-and-view-refresh'
import type {TableAndViewState} from './use-table-and-view-state'

/** 选择簇输入：共享页面状态、刷新簇与页面存活读取（卸载后迟到结果不得再写入）。 */
export type TableAndViewSelectionOptions = Readonly<{
  state: TableAndViewState
  refresh: TableAndViewRefresh
  isActive: () => boolean
}>

/** 创建选择簇。 */
export function useTableAndViewSelection(options: TableAndViewSelectionOptions) {
  const {
    dataSet, dbView, tableView, viewView, fieldTableView, fieldViewView, relationView, appSystemView, relationSession,
    tableDesignOpen, busy, actionError, error, revision, generations,
  } = options.state
  const {refreshChildren, refreshFields, refreshTableRelations} = options.refresh
  const {isActive} = options
  function syncSelectedTableCurrentRow(): void {
    const tables = tableView.value
    if (tables?.getSelectedValues().length !== 1) return
    const id = tables.getSelectedValues()[0]
    const row = tables.rows.find(item => tables.getPkKey(item) === id)
    if (!row || tables.currentRow === row) return
    tables.setCurrentRow(row)
  }
  function assertDatabaseSelectionReplaceable(): void {
    if (relationSession.value) throw new Error('表关系编辑期间不能切换数据库或物理表')
    for (const view of [tableView.value, viewView.value, fieldTableView.value, fieldViewView.value, relationView.value]) {
      view?.assertResultReplacementAllowed()
    }
  }
  const guardCatalogCurrentChange: NonNullable<RTableProps['onCurrentChange']> = (_row, _previous, control) => {
    try {
      assertDatabaseSelectionReplaceable()
    } catch (cause) {
      control.cancel = true
      actionError.value = cause instanceof Error ? cause.message : String(cause)
    }
  }
  const chooseDatabase: NonNullable<RTableProps['onRowClick']> = async (...args: Parameters<NonNullable<RTableProps['onRowClick']>>) => {
    const [row, , , control] = args
    control.cancel = true
    if (busy.value) return
    const view = dbView.value
    const original = toRaw(row)
    if (!view?.rows.includes(original)) return
    const ds = dataSet.value
    const own = ++generations.selection
    const current = () => isActive() && own === generations.selection && dataSet.value === ds
    try {
      assertDatabaseSelectionReplaceable()
      tableView.value?.clearAll()
      viewView.value?.clearAll()
      fieldTableView.value?.clearAll()
      fieldViewView.value?.clearAll()
      view.setCurrentRow(original)
      view.setSelectedRows([original])
    } catch (cause) {
      actionError.value = cause instanceof Error ? cause.message : String(cause)
      return
    }
    actionError.value = ''
    revision.value++
    if (ds) databaseCatalogSyncCommandInput(ds, view)
    try {
      await refreshChildren()
    } catch (cause) {
      if (current()) actionError.value = cause instanceof Error ? cause.message : String(cause)
    }
  }
  function chooseApplication(row: DataRow): void {
    if (busy.value) return
    const apps = appSystemView.value
    const original = toRaw(row)
    if (apps?.rows.includes(original)) apps.setSelectedRows([original])
    revision.value++
  }
  function chooseRelation(row: DataRow): void {
    if (busy.value || relationSession.value) return
    const view = relationView.value
    const original = toRaw(row)
    if (view?.rows.includes(original)) view.setSelectedRows([original])
    revision.value++
  }
  const chooseTable: NonNullable<RTableProps['onRowClick']> = async (...args) => {
    const [row, , , control] = args
    if (busy.value || relationSession.value) {control.cancel = true; return}
    const view = tableView.value
    const original = toRaw(row)
    if (!view?.rows.includes(original)) {control.cancel = true; return}
    void guardCatalogCurrentChange(original, view.currentRow, control)
    if (control.cancel) return
    const ds = dataSet.value
    const own = ++generations.selection
    const current = () => isActive() && own === generations.selection && dataSet.value === ds
    viewView.value?.setSelectedRows([])
    view.setSelectedRows([original])
    syncSelectedTableCurrentRow()
    revision.value++
    try {
      await refreshFields()
      if (current() && tableDesignOpen.value) await refreshTableRelations()
    } catch (cause) {
      if (current()) error.value = cause instanceof Error ? cause.message : String(cause)
    }
  }
  const chooseView: NonNullable<RTableProps['onRowClick']> = async (...args) => {
    const [row, , , control] = args
    if (busy.value || relationSession.value) {control.cancel = true; return}
    const view = viewView.value
    const original = toRaw(row)
    if (!view?.rows.includes(original)) {control.cancel = true; return}
    void guardCatalogCurrentChange(original, view.currentRow, control)
    if (control.cancel) return
    const ds = dataSet.value
    const own = ++generations.selection
    const current = () => isActive() && own === generations.selection && dataSet.value === ds
    tableView.value?.setSelectedRows([])
    view.setSelectedRows([original])
    revision.value++
    try {
      await refreshFields()
    } catch (cause) {
      if (current()) error.value = cause instanceof Error ? cause.message : String(cause)
    }
  }
  return {
    syncSelectedTableCurrentRow, assertDatabaseSelectionReplaceable, guardCatalogCurrentChange, chooseDatabase, chooseApplication,
    chooseRelation, chooseTable, chooseView,
  }
}

/** 选择簇的返回形状。 */
export type TableAndViewSelection = ReturnType<typeof useTableAndViewSelection>
