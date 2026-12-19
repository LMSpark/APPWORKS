/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-refresh
 * 职责：目录页各命名 DataView 的刷新入口：子目录（表/视图）、字段、表关系、表工作流、表/视图数据预览与设计页字段刷新。
 * 边界：只调用正式 DataView/platform-adapters 刷新与读取能力；读取失败抛出原错误而不显示为空结果；预览失败仅呈现固定提示并清空预览行。
 * AI用途：刷新后列表为空/不更新、预览提示“加载数据预览失败”或“请先选择物理表”时从这里入手。
 */
import {
  databaseCatalogRelationRefreshForTable,
} from '@/platform-adapters/resources/database/catalog/relation/view-ops'
import {
  applyDatabaseCatalogPreviewColumns,
  databaseCatalogPreviewColumns,
  databaseCatalogPreviewRefresh,
  PreviewSupersededError,
  databaseCatalogViewPreviewRefresh,
} from '@/platform-adapters/resources/database/catalog/table/preview-view-ops'
import {databaseCatalogWorkflowRefreshForTable} from '@/platform-adapters/resources/database/catalog/workflow/view-ops'
import type {TableAndViewAction} from './use-table-and-view-action'
import type {TableAndViewProjection} from './use-table-and-view-projection'
import type {TableAndViewState} from './use-table-and-view-state'

/** 刷新簇输入：共享页面状态、操作包装与投影。 */
export type TableAndViewRefreshOptions = Readonly<{
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
  /** 基于当前选择执行的目录操作。 */
  action: TableAndViewAction
  /** 把已读目录状态映射为页面展示内容。 */
  projection: TableAndViewProjection
}>

/** 创建刷新簇。 */
export function useTableAndViewRefresh(options: TableAndViewRefreshOptions) {
  const {
    dataSet, tableView, viewView, relationView, previewView, viewPreviewView, workflowView, previewFailure,
  } = options.state
  const {act} = options.action
  const {activeFieldView, activeFieldParentSelected} = options.projection
  async function refreshTableWorkflows(): Promise<void> {
    const workflows = workflowView.value
    const tables = tableView.value
    if (!workflows || !tables) return
    const tableId = tables.getSelectedValues()[0]
    if (typeof tableId !== 'string') throw new Error('请先选择物理表')
    workflows.clearSelectedRows()
    await databaseCatalogWorkflowRefreshForTable(workflows, tableId)
  }
  async function refreshViewPreview(): Promise<void> {
    const ds = dataSet.value
    const preview = viewPreviewView.value
    const views = viewView.value
    if (!ds || !preview || !views) return
    const viewId = views.getSelectedValues()[0]
    if (typeof viewId !== 'string') throw new Error('请先选择视图')
    const row = views.rows.find(item => views.getPkKey(item) === viewId)
    const dbId = typeof row?.['dbid'] === 'string' ? row['dbid'] : ''
    const viewName = typeof row?.['vewname'] === 'string' ? row['vewname'] : ''
    if (!dbId || !viewName) throw new Error('当前视图缺少 dbid 或视图名，无法预览数据')
    try {
      await databaseCatalogViewPreviewRefresh(ds, preview, {dbId, viewName, pageIndex: preview.page, pageSize: preview.pageSize})
    } catch (cause) {
      if (!(cause instanceof PreviewSupersededError)) throw cause
    }
  }
  async function refreshTablePreview(): Promise<void> {
    const ds = dataSet.value
    const preview = previewView.value
    const tables = tableView.value
    if (!ds || !preview || !tables) return
    const tableId = tables.getSelectedValues()[0]
    if (typeof tableId !== 'string') throw new Error('请先选择物理表')
    const row = tables.rows.find(item => tables.getPkKey(item) === tableId)
    const dbId = typeof row?.['dbid'] === 'string' ? row['dbid'] : ''
    const tableName = typeof row?.['tblname'] === 'string' ? row['tblname'] : ''
    if (!dbId || !tableName) throw new Error('当前表缺少 dbid 或表名，无法预览数据')
    const columns = databaseCatalogPreviewColumns(ds, tableId)
    applyDatabaseCatalogPreviewColumns(preview, columns)
    previewFailure.value = ''
    try {
      await databaseCatalogPreviewRefresh(ds, preview, {
        dbId,
        tableName,
        tblid: tableId,
        pageIndex: preview.page,
        pageSize: preview.pageSize,
      })
    } catch (cause) {
      if (cause instanceof PreviewSupersededError || ds !== dataSet.value || preview !== previewView.value) return
      previewFailure.value = '加载数据预览失败'
      preview.loadingError = null
      preview.replaceRows([])
    }
  }
  async function refreshTableRelations(): Promise<void> {
    const relations = relationView.value
    const tables = tableView.value
    if (!relations || !tables) return
    const tableId = tables.getSelectedValues()[0]
    if (typeof tableId !== 'string') throw new Error('请先选择物理表')
    await databaseCatalogRelationRefreshForTable(relations, tableId)
  }
  async function refreshChildren(): Promise<void> {
    const tables = tableView.value
    const views = viewView.value
    if (!tables || !views) return
    await Promise.all([tables.refresh(), views.refresh()])
    if (tables.loadingError) throw tables.loadingError
    if (views.loadingError) throw views.loadingError
  }
  async function refreshFields(): Promise<void> {
    const fields = activeFieldView.value
    if (!fields || !activeFieldParentSelected.value) return
    await fields.refresh()
    if (fields.loadingError) throw fields.loadingError
  }
  async function refreshDesignFields(): Promise<void> {
    await act(async () => {
      await refreshFields()
    })
  }
  return {
    /** 刷新所选表绑定的流程定义。 */
    refreshTableWorkflows,
      /** 按所选数据库视图重新读取预览。 */
      refreshViewPreview,
      /** 读取所选数据表的预览行。 */
      refreshTablePreview,
      /** 重新读取所选表的资源关系。 */
      refreshTableRelations,
      /** 按当前父项刷新其下级目录。 */
      refreshChildren,
      /** 按当前选中的表或视图重读字段。 */
      refreshFields,
    /** 刷新目标定义的可编辑字段。 */
    refreshDesignFields,
  }
}

/** 刷新簇的返回形状。 */
export type TableAndViewRefresh = ReturnType<typeof useTableAndViewRefresh>
