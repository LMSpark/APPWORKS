/**
 * @module @spark-appworks/spark-data:dataset-table-removal
 * 职责：对 DataSet 删表做完整无副作用预检，校验目标表未被 resourceRelations（含 filterExpression）及 viewCascades 引用。
 * 边界：只读入参，不删除表、不改关系或级联；调用方负责销毁表与更新 DataSet。
 * AI用途：确认 assertCanRemoveTable / removeTable 拒绝删除的引用判定范围时阅读本模块。
 */
import type { DataResourceRelation, DataViewCascade } from '../types'
import type { DataTable } from '../data-table'
import { ResourceRelationDefinition } from '../query/resource-relation-definition'

/** 删表预检入参；table 为 DataSet 中按 tableName 取到的实例（不存在时为 undefined）。 */
export type DataSetTableRemovalCheckOptions = Readonly<{
  tableName: string
  dataSetName: string
  table: DataTable | undefined
  resourceRelations: readonly DataResourceRelation[] | undefined
  viewCascades: readonly DataViewCascade[] | undefined
}>

/** 执行表删除的完整无副作用预检并返回通过校验的表实例。 */
export function assertDataSetTableRemovable(options: DataSetTableRemovalCheckOptions): DataTable {
  const { tableName, dataSetName, table, resourceRelations, viewCascades } = options
  if (!table) throw new Error(`Table "${tableName}" not found in DataSet "${dataSetName}"`)

  const relatedRelation = (resourceRelations ?? []).find(
    rel => rel.parentTable === tableName || rel.childTable === tableName
      || ResourceRelationDefinition.referencesTable(rel.filterExpression, tableName),
  )
  if (relatedRelation) {
    throw new Error(`Table "${tableName}" is referenced by resourceRelations, remove resource relation first`)
  }

  const relatedCascade = (viewCascades ?? []).find(
    dep => dep.kind === 'field'
      ? dep.tableName === tableName || (dep.optionsView.scope === undefined && dep.optionsView.tableName === tableName)
        || dep.parents.some(parent => parent.tableName === tableName)
      : dep.parentTable === tableName || dep.childTable === tableName,
  )
  if (relatedCascade) {
    throw new Error(`Table "${tableName}" is referenced by viewCascades, remove cascade first`)
  }
  return table
}
