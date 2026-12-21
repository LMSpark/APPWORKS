/**
 * @module app:lowcode/resources/database/catalog/relation/view-ops
 * 职责：按当前表作为主表或从表的两种情况查询关系，并处理选中关系的删除。
 * 边界：查询以两个表键的或条件限定，删除按原关系键核对可用状态。
 * AI用途：区分目录当前表与选中的关系记录，避免以表键删除关系。
 */
import {DataViewFilter, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {
  DATABASE_CATALOG_RELATION_MODEL,
  DATABASE_CATALOG_RELATION_TABLE_VIEW,
} from '../table-view'
import {catalogDeletePhase, databaseCatalogCanDeleteRow, databaseCatalogDeleteRow, pendingCatalogDeletion} from '../object-view-ops'

export function databaseCatalogHasRelationCatalog(dataSet: DataSet): boolean {
  return Boolean(dataSet.getView(DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW))
}

export function requireDatabaseCatalogRelationView(dataSet: DataSet): DataView {
  const view = dataSet.getView(DATABASE_CATALOG_RELATION_MODEL, DATABASE_CATALOG_RELATION_TABLE_VIEW)
  if (!view) throw new Error('表关系目录未装配（Base_TblRln）')
  if (view.commitMode !== 'staged') throw new Error('表关系视图必须配置暂存提交')
  return view
}

export async function databaseCatalogRelationRefreshForTable(view: DataView, tableId: string): Promise<void> {
  const id = tableId.trim()
  if (!id) throw new Error('缺少表 ID，无法查询表关系')
  const filter = DataViewFilter.group({
    logic: 'or',
    filters: [
      {field: 'pktbid', operator: 'eq', value: id},
      {field: 'fktbid', operator: 'eq', value: id},
    ],
  })
  await view.setFilter(filter.toJSON())
  await view.refresh()
  if (view.loadingError) throw view.loadingError
}

/** 关系页没有独立确认框，核验和回读从原办理键恢复，不重新认领当前选中项。 */
export function relationDeleteAction(view: DataView) {
  const id = pendingCatalogDeletion(view) ?? view.getSelectedValues()[0]
  if (typeof id !== 'string' || view.mutating) return undefined
  const phase = catalogDeletePhase(view, id)
  if (phase === 'delete' && !databaseCatalogCanDeleteRow(view, id)) return undefined
  if (phase === 'verify' && !view.dirtyTracking.isPendingDelete(id)) return undefined
  return {id, phase}
}

export async function databaseCatalogRelationDeleteSelected(dataSet: DataSet, view: DataView): Promise<void> {
  const action = relationDeleteAction(view)
  if (!action) throw new Error('请先选择要删除的关系')
  const {id} = action
  await databaseCatalogDeleteRow(dataSet, view, id)
  view.clearSelectedRows()
}
