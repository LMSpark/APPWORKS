/**
 * @module @spark-appworks/spark-data:strategies/crud-tool/crud-tool-tables-delegate
 * 职责：DataSetCrudTool 数据表结构 CRUD 与表级重命名。
 * 边界：只操作所属数据集内的表结构，不执行远端数据库建表。
 * AI用途：核查表结构变更及重命名对引用的影响。
 */

import { deepClone } from '@spark-appworks/spark-utils'
import { ResourceRelationDefinition } from '../../query/resource-relation-definition'
import type { DataTable } from '../../data-table'
import type { DataView } from '../../data-view/data-view'
import type { DataSet } from '../../dataset/dataset'
import type { DataSetMetadata, TableMetadata, ViewMetadata } from '../../types'
import type {
  DataSetCrudToolCreateTableOptions,
  DataSetCrudToolRenameTableParams,
  DataSetCrudToolReplaceFromJsonOptions,
  DataSetCrudToolTableNameParams,
  DataSetCrudToolUpdateTableOptions,
  DataSetCrudToolUpdateTableParams,
} from '../../dataset/dataset-crud-tool-types'

/** 表操作委托宿主。 */
type CrudToolTablesHost = Readonly<{
  readonly getDataSet: () => DataSet
  readonly afterWrite: () => void
  readonly toJson: () => DataSetMetadata
  readonly replaceFromJson: (
    snapshot: DataSetMetadata | Record<string, unknown> | string,
    options?: DataSetCrudToolReplaceFromJsonOptions,
  ) => void
  readonly getTableOrThrow: (tableName: string) => DataTable
  readonly getViewOrThrow: (tableName: string, viewId?: string) => DataView
  readonly requireNonEmptyString: (value: string | undefined, label: string) => string
  readonly normalizeTableNameArg: (
    tableNameOrParams: string | DataSetCrudToolTableNameParams,
    methodName: string,
  ) => string
  readonly applyViewMetadata: (table: DataTable, view: DataView, metadata: Partial<ViewMetadata>) => void
}>

/** DataSetCrudTool 表 CRUD 委托。 */
export class CrudToolTablesDelegate {
  /** 限定表结构操作使用当前工具所属的数据集。 */
  constructor(private readonly host: CrudToolTablesHost) {}

  createTable(options: DataSetCrudToolCreateTableOptions): DataTable {
    const table = this.host.getDataSet().addTable(options.tableName, options.columns)

    this.applyTableSemanticMetadata(table, options)

    if (options.api !== undefined) {
      table.setApi(options.api)
    }
    if (options.crudConfig !== undefined) {
      table.setCrudConfig(options.crudConfig)
    }

    if (options.views) {
      for (const [viewId, viewConfig] of Object.entries(options.views)) {
        const view = viewId === 'default'
          ? this.host.getViewOrThrow(options.tableName, 'default')
          : table.addView(viewId)
        this.host.applyViewMetadata(table, view, viewConfig)
      }
    }

    this.host.afterWrite()
    return table
  }

  updateTable(params: DataSetCrudToolUpdateTableParams): DataTable {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'updateTable.tableName')
    const table = this.host.getTableOrThrow(tableName)

    // 结构变更优先执行，避免后续 rows / api / crudConfig 更新面对旧 schema。
    if (params.columnsToAdd?.length) {
      table.addColumns(params.columnsToAdd)
    }
    if (params.columnUpdates?.length) {
      for (const entry of params.columnUpdates) {
        table.updateColumn(entry.columnName, entry.updates)
      }
    }
    if (params.columnsToRemove?.length) {
      for (const columnName of params.columnsToRemove) {
        table.removeColumn(columnName)
      }
    }
    if (params.api !== undefined) {
      table.setApi(params.api)
    }
    if (params.crudConfig !== undefined) {
      if (params.crudConfig === null) {
        table.clearCrudConfig()
      } else {
        table.setCrudConfig(params.crudConfig)
      }
    }
    this.applyTableSemanticMetadata(table, params, true)
    if (params.defaultRows !== undefined) {
      table.rows = [...params.defaultRows]
      table.getView('default')?.replaceRows([...params.defaultRows])
    }

    this.host.afterWrite()
    return table
  }

  renameTable(params: DataSetCrudToolRenameTableParams): DataTable {
    const tableName = params.tableName.trim()
    const newTableName = params.newTableName.trim()

    if (!tableName) throw new Error('renameTable: tableName 不能为空')
    if (!newTableName) throw new Error('renameTable: newTableName 不能为空')
    if (tableName === newTableName) return this.host.getTableOrThrow(tableName)

    const snapshot = deepClone(this.host.toJson())
    const table = snapshot.tables[tableName]
    if (!table) throw new Error(`renameTable: table ${tableName} 不存在`)
    if (snapshot.tables[newTableName]) {
      throw new Error(`renameTable: table ${newTableName} 已存在`)
    }

    const nextTables: Record<string, TableMetadata> = {}
    for (const [key, value] of Object.entries(snapshot.tables)) {
      if (key !== tableName) {
        nextTables[key] = value
        continue
      }

      const views: TableMetadata['views'] = {
        default: { ...value.views.default, tableName: newTableName },
      }
      for (const [viewId, view] of Object.entries(value.views)) {
        if (viewId === 'default') continue
        views[viewId] = { ...view, tableName: newTableName }
      }
      nextTables[newTableName] = {
        ...value,
        tableName: newTableName,
        views,
      }
    }
    snapshot.tables = nextTables

    if (snapshot.resourceRelations) {
      snapshot.resourceRelations = snapshot.resourceRelations.map(relation => {
        const filterExpression = ResourceRelationDefinition.renameTable({
          expression: relation.filterExpression, parentTable: relation.parentTable, childTable: relation.childTable,
          tableName, newTableName,
        })
        return {...relation,
          ...(relation.parentTable === tableName ? {parentTable: newTableName} : {}),
          ...(relation.childTable === tableName ? {childTable: newTableName} : {}),
          filterExpression,
        }
      })
    }

    if (snapshot.viewCascades) {
      snapshot.viewCascades = snapshot.viewCascades.map((cascade) => cascade.kind === 'field'
        ? { ...cascade,
          ...(cascade.tableName === tableName ? { tableName: newTableName } : {}),
          parents: cascade.parents.map(parent => parent.tableName === tableName ? { ...parent, tableName: newTableName } : parent),
          ...(cascade.optionsView.scope === undefined && cascade.optionsView.tableName === tableName ? {
            optionsView: { ...cascade.optionsView, tableName: newTableName },
          } : {}),
        }
        : { ...cascade,
          ...(cascade.parentTable === tableName ? { parentTable: newTableName } : {}),
          ...(cascade.childTable === tableName ? { childTable: newTableName } : {}),
        })
    }

    const currentTablePositions = snapshot.layout?.tablePositions
    const nextLayoutEntry = currentTablePositions?.[tableName]
    if (nextLayoutEntry !== undefined && currentTablePositions !== undefined) {
      const { [tableName]: _removedLayoutEntry, ...rest } = currentTablePositions
      snapshot.layout = {
        tablePositions: {
          ...rest,
          [newTableName]: nextLayoutEntry,
        },
      }
    }

    this.host.replaceFromJson(snapshot, { commitHistory: true })
    return this.host.getTableOrThrow(newTableName)
  }

  deleteTable(tableNameOrParams: string | DataSetCrudToolTableNameParams): void {
    this.host.getDataSet().removeTable(this.host.normalizeTableNameArg(tableNameOrParams, 'deleteTable'))
    this.host.afterWrite()
  }

  private applyTableSemanticMetadata(
    table: DataTable,
    metadata: Pick<DataSetCrudToolUpdateTableOptions, 'resourceType' | 'resourceId' | 'businessCategory'>,
    allowNull = false,
  ): void {
    if (metadata.resourceType !== undefined) {
      if (allowNull && metadata.resourceType === null) delete table.resourceType
      else if (metadata.resourceType !== null) table.resourceType = metadata.resourceType
    }
    if (metadata.resourceId !== undefined) {
      if (allowNull && metadata.resourceId === null) delete table.resourceId
      else if (metadata.resourceId !== null) table.resourceId = metadata.resourceId
    }
    if (metadata.businessCategory !== undefined) {
      if (allowNull && metadata.businessCategory === null) delete table.businessCategory
      else if (metadata.businessCategory !== null) table.businessCategory = metadata.businessCategory
    }
  }
}