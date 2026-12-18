/**
 * @module app:platform-adapters/resources/database/catalog/workflow/view-ops
 * 职责：核对工作流目录到当前表的查询级联并刷新定义列表。
 * 边界：必须存在指向当前表键的等值级联，用户过滤不能替代该约束。
 * AI用途：工作流列表刷新失败时检查父视图、目标字段和实际解析的表键。
 */
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import {text} from '@/platform-adapters/wire-text-shared'
import {
  DATABASE_CATALOG_TABLE_MODEL,
  DATABASE_CATALOG_WORKFLOW_MODEL,
  DATABASE_CATALOG_WORKFLOW_TABLE_VIEW,
} from '../table-view'

export function databaseCatalogHasWorkflowCatalog(dataSet: DataSet): boolean {
  return Boolean(dataSet.getView(DATABASE_CATALOG_WORKFLOW_MODEL, DATABASE_CATALOG_WORKFLOW_TABLE_VIEW))
}

export function requireDatabaseCatalogWorkflowView(dataSet: DataSet): DataView {
  const view = dataSet.getView(DATABASE_CATALOG_WORKFLOW_MODEL, DATABASE_CATALOG_WORKFLOW_TABLE_VIEW)
  if (!view) throw new Error('工作流定义未装配（Base_WorkflowDefinition）')
  return view
}

export async function databaseCatalogWorkflowRefreshForTable(view: DataView, tableId: string): Promise<void> {
  const id = tableId.trim()
  if (!id) throw new Error('缺少表 ID，无法查询工作流')
  const dataSet = view.dataSet
  if (!dataSet) throw new Error('工作流 DataView 缺少数据空间 owner')
  const tableView = dataSet.getView(DATABASE_CATALOG_TABLE_MODEL, 'default')
  const selected=tableView?.getSelectedValues()
  if(!tableView||selected?.length!==1||text(selected[0])!==id){
    throw new Error('工作流查询的表级来源已变化，请重新选择表')
  }
  const cascade = dataSet.getParentCascades(view.tableName, view.viewId).find(item =>
    item.parentTable === DATABASE_CATALOG_TABLE_MODEL && item.parentViewId === 'default'
    && item.filterBindings.length === 1 && item.filterBindings[0]?.targetField === 'tblid'
    && (item.filterBindings[0].operator ?? 'eq') === 'eq')
  if (!cascade) {
    throw new Error('工作流查询缺少有效 tblid 表级约束')
  }
  const resolved = dataSet.resolveCascadeFilter(cascade)
  if (!resolved||'logic' in resolved || resolved.field !== 'tblid' || resolved.operator !== 'eq'
    || text(resolved.value) !== id) {
    throw new Error('工作流查询 tblid 约束与当前表不一致')
  }
  await view.refresh()
  if (view.loadingError) throw view.loadingError
}
