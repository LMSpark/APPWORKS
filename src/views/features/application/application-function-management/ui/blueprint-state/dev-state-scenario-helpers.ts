/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-scenario-helpers
 * 职责：定位场景定义和同源历史视图，比较视图身份与编辑基线。
 * 边界：核对数据集、资源、查询上下文和未结编辑，不执行历史写入。
 * AI用途：历史操作失效时检查视图替换、释放或预览期间的变更。
 */
import type { DataView } from '@spark-appworks/spark-data'
import * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'

export function definitionViews(document: ProjectBlueprintDomain.ScenarioDefinitionDocument): DataView[] {
  return document.viewSelectors.map(item => {
    const view = document.dataSet.getView(item.tableName, item.viewId)
    if (!view) throw new Error('SCENARIO_DOCUMENT_IDENTITY: 定义视图已释放')
    return view
  })
}

export function scenarioHistoryViews(document: ProjectBlueprintDomain.ScenarioDefinitionDocument): DataView[] {
  if (document.dataSet.destroyed) return []
  const resources = new Set<string>(Object.values(ProjectBlueprintDomain.ScenarioDefinitionRecords.resources))
  return Object.values(document.dataSet.tables).filter(table => table.resourceType === 'file'
    && typeof table.resourceId === 'string' && resources.has(table.resourceId))
    .flatMap(table => table.viewList.filter(view => view.queryContext['dataSpaceId'] === document.scenarioId))
}

export function scenarioHistoryViewsFingerprint(views: readonly DataView[]): string {
  return JSON.stringify(views.map(view => ({ tableName: view.tableName, viewId: view.viewId,
    resourceId: view.dataTable?.resourceId, queryContext: view.queryContext, definition: view.toJson(),
    rows: view.rows.map(row => { const key = view.getPkKey(row); return [key, key === undefined ? row : view.getEditingRow(key) ?? row] }),
    pending: { unconfirmed: view.hasUnconfirmedSave, editing: view.hasEditingChanges(),
      creates: [...view.dirtyTracking.pendingCreateIds], deletes: [...view.dirtyTracking.pendingDeleteIds] } })))
}

export function assertScenarioHistoryViewsCurrent(document: ProjectBlueprintDomain.ScenarioDefinitionDocument,
  views: readonly DataView[], baseline?: string): void {
  const current = scenarioHistoryViews(document)
  if (document.dataSet.destroyed || current.length !== views.length || current.some((view, index) => view !== views[index]
    || view.destroyed || view.dataSet !== document.dataSet || view.queryContext['dataSpaceId'] !== document.scenarioId)) {
    throw new Error('SCENARIO_VIEW_SCOPE_STALE: 原定义DataView身份已改变')
  }
  if (baseline !== undefined && scenarioHistoryViewsFingerprint(current) !== baseline) {
    throw new Error('SCENARIO_VIEW_UNSAVED: 同源定义在历史操作期间已变化')
  }
}