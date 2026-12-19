/**
 * @module @spark-appworks/spark-data:strategies/crud-tool/crud-tool-columns-delegate
 * 职责：DataSetCrudTool 列结构读写与重命名/删除引用校验。
 * 边界：维护表列定义，不负责修改服务模型或替代行数据保存。
 * AI用途：检查列改名或移除前需要核对的引用。
 */

import { deepClone, isRecord } from '@spark-appworks/spark-utils'
import { ResourceRelationDefinition } from '../../query/resource-relation-definition'
import type { DataTable } from '../../data-table'
import type { DataSet } from '../../dataset/dataset'
import type {
  DataColumn,
  DataResourceRelation,
  DataSetMetadata,
  DataViewFieldCascade,
} from '../../types'
import type {
  DataSetCrudToolColumnSelectorParams,
  DataSetCrudToolCreateColumnParams,
  DataSetCrudToolRenameColumnParams,
  DataSetCrudToolReplaceFromJsonOptions,
  DataSetCrudToolTableNameParams,
  DataSetCrudToolUpdateColumnParams,
} from '../../dataset/dataset-crud-tool-types'

/** 列操作委托宿主。 */
type CrudToolColumnsHost = Readonly<{
  /** 取得当前工具操作所属的数据空间实例。 */
  readonly getDataSet: () => DataSet
  /** 在配置变更后同步相关状态。 */
  readonly afterWrite: () => void
  /** 导出当前空间的配置表示，供本地编辑与恢复。 */
  readonly toJson: () => DataSetMetadata
  /** 用给定配置重建当前编辑对象。 */
  readonly replaceFromJson: (
    snapshot: DataSetMetadata | Record<string, unknown> | string,
    options?: DataSetCrudToolReplaceFromJsonOptions,
  ) => void
  /** 按表键定位目标，缺失即中止操作。 */
  readonly getTableOrThrow: (tableName: string) => DataTable
  /** 拒绝缺失或空白的名称参数。 */
  readonly requireNonEmptyString: (value: string | undefined, label: string) => string
  /** 检查调用参数是否为对象。 */
  readonly requireObjectArg: <T extends object>(value: T, label: string) => T
  /** 规范化工具输入中的表定位参数。 */
  readonly normalizeTableNameArg: (
    tableNameOrParams: string | DataSetCrudToolTableNameParams,
    methodName: string,
  ) => string
}>

/** DataSetCrudTool 列 CRUD 委托。 */
export class CrudToolColumnsDelegate {
  /** 绑定可定位目标表和列引用的工具宿主。 */
  constructor(private readonly host: CrudToolColumnsHost) {}

  /** 列出已声明的表中列。 */
  listColumns(tableNameOrParams: string | DataSetCrudToolTableNameParams): DataColumn[] {
    return [...this.host.getTableOrThrow(this.host.normalizeTableNameArg(tableNameOrParams, 'listColumns')).columns]
  }

  /** 按列名取得目标表的字段声明。 */
  getColumn(params: DataSetCrudToolColumnSelectorParams): DataColumn | undefined {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'getColumn.tableName')
    const columnName = this.host.requireNonEmptyString(params.columnName, 'getColumn.columnName')
    return this.host.getTableOrThrow(tableName).columns.find(column => column.name === columnName)
  }

  /** 按配置创建表中列。 */
  createColumn(params: DataSetCrudToolCreateColumnParams): DataTable {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'createColumn.tableName')
    const column = this.host.requireObjectArg(params.column, 'createColumn.column')
    const table = this.host.getTableOrThrow(tableName)
    // 必须走 DataTable.addColumns，不能直接改 metadata，否则 validator / view 列缓存会失效。
    table.addColumns([column])
    this.host.afterWrite()
    return table
  }

  /** 按定位参数修改表中列。 */
  updateColumn(params: DataSetCrudToolUpdateColumnParams): DataTable {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'updateColumn.tableName')
    const columnName = this.host.requireNonEmptyString(params.columnName, 'updateColumn.columnName')
    const updates = this.host.requireObjectArg(params.updates, 'updateColumn.updates')
    const table = this.host.getTableOrThrow(tableName)
    // 列更新后会触发 DataTable 内部运行时刷新链，保证 DataView.getColumn 与 schema 保持一致。
    table.updateColumn(columnName, updates)
    this.host.afterWrite()
    return table
  }

  /** 更名并同步关联的表中列。 */
  renameColumn(params: DataSetCrudToolRenameColumnParams): DataTable {
    const tableName = params.tableName.trim()
    const columnName = params.columnName.trim()
    const newColumnName = params.newColumnName.trim()

    if (!tableName) throw new Error('renameColumn: tableName 不能为空')
    if (!columnName) throw new Error('renameColumn: columnName 不能为空')
    if (!newColumnName) throw new Error('renameColumn: newColumnName 不能为空')
    if (columnName === newColumnName) return this.host.getTableOrThrow(tableName)

    const snapshot = deepClone(this.host.toJson())
    const table = snapshot.tables[tableName]
    if (!table) throw new Error(`renameColumn: table ${tableName} 不存在`)
    if (table.columns.some((column) => column.name === newColumnName)) {
      throw new Error(`renameColumn: 列 ${newColumnName} 已存在于表 ${tableName}`)
    }

    const column = table.columns.find((entry) => entry.name === columnName)
    if (!column) throw new Error(`renameColumn: column ${columnName} 不存在于表 ${tableName}`)
    column.name = newColumnName

    const renameRowField = (row: Record<string, unknown>): Record<string, unknown> => {
      if (!Object.prototype.hasOwnProperty.call(row, columnName)) return row
      const nextRow: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(row)) {
        nextRow[key === columnName ? newColumnName : key] = value
      }
      return nextRow
    }

    const renameFieldRefsInPlace = (value: unknown): void => {
      if (Array.isArray(value)) {
        for (const item of value) renameFieldRefsInPlace(item)
        return
      }
      if (!isRecord(value)) return

      for (const [key, child] of Object.entries(value)) {
        if (key === 'field' && child === columnName) {
          value[key] = newColumnName
          continue
        }
        if (key === 'valueField') {
          if (child === columnName) {
            value[key] = newColumnName
            continue
          }
          if (Array.isArray(child)) {
            value[key] = child.map((item: unknown): unknown => item === columnName ? newColumnName : item)
            continue
          }
        }
        if (key === 'labelField' && child === columnName) {
          value[key] = newColumnName
          continue
        }
        if ((key === 'sourceField' || key === 'targetField' || key === 'matchField') && child === columnName) {
          value[key] = newColumnName
          continue
        }
        if ((key === 'resourceField' || key === 'viewField') && child === columnName) {
          value[key] = newColumnName
          continue
        }
        renameFieldRefsInPlace(child)
      }
    }

    for (const view of Object.values(table.views)) {
      renameFieldRefsInPlace(view)
      if (Array.isArray(view.rows)) {
        view.rows = view.rows.map(row => renameRowField(row))
      }
    }

    if (snapshot.resourceRelations) {
      snapshot.resourceRelations = snapshot.resourceRelations.map(relation => {
        try {
          return {...relation, filterExpression: ResourceRelationDefinition.renameField({
            expression: relation.filterExpression, parentTable: relation.parentTable, childTable: relation.childTable,
            tableName, fieldName: columnName, newFieldName: newColumnName,
          })}
        } catch (error) {
          throw new Error(`renameColumn: ${error instanceof Error ? error.message : String(error)}`)
        }
      })
    }

    if (snapshot.viewCascades) {
      snapshot.viewCascades = snapshot.viewCascades.map((cascade) => cascade.kind === 'field' ? ({
        ...cascade,
        ...(cascade.tableName === tableName ? {
          targetField: cascade.targetField === columnName ? newColumnName : cascade.targetField,
        } : {}),
        parents: cascade.parents.map(parent => parent.tableName === tableName && parent.field === columnName
          ? { ...parent, field: newColumnName } : parent),
      }) : ({ ...cascade,
        ...(cascade.when ? {when: cascade.when.map(condition => cascade.parentTable === tableName && condition.field === columnName
          ? {...condition, field: newColumnName} : condition)} : {}),
        ...(cascade.inputBindings ? {inputBindings: cascade.inputBindings.map(binding => ({...binding,
          ...(cascade.parentTable === tableName && binding.sourceField === columnName ? {sourceField: newColumnName} : {}),
          ...(cascade.parentTable === tableName && binding.when?.field === columnName
            ? {when: {...binding.when, field: newColumnName}} : {}),
        }))} : {}),
        filterBindings: cascade.filterBindings.map((binding) => ({
          ...binding,
          ...(binding.sourceField === undefined ? {} : {sourceField: cascade.parentTable === tableName && binding.sourceField === columnName
            ? newColumnName
            : binding.sourceField}),
          targetField: cascade.childTable === tableName && binding.targetField === columnName
            ? newColumnName
            : binding.targetField,
        })),
      }))
    }

    this.host.replaceFromJson(snapshot, { commitHistory: true })
    return this.host.getTableOrThrow(tableName)
  }

  /** 按定位参数删除表中列。 */
  deleteColumn(params: DataSetCrudToolColumnSelectorParams): void {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'deleteColumn.tableName')
    const columnName = this.host.requireNonEmptyString(params.columnName, 'deleteColumn.columnName')
    const dataSet = this.host.getDataSet()
    const resourceRelation = (dataSet.resourceRelations ?? []).find((relation) => (
      this.relationReferencesField(relation, tableName, columnName)
    ))
    if (resourceRelation !== undefined) {
      throw new Error(`deleteColumn: ${tableName}.${columnName} is referenced by resourceRelations`)
    }
    const viewCascade = (dataSet.viewCascades ?? []).find((cascade) => (
      cascade.kind === 'field'
        ? (cascade.tableName === tableName && cascade.targetField === columnName)
          || cascade.parents.some(parent => parent.tableName === tableName && (parent.field === columnName
            || (parent.field === undefined && dataSet.getView(parent.tableName, parent.viewId)?.effectivePkFields.includes(columnName))))
          || (cascade.optionsView.scope === undefined && cascade.optionsView.tableName === tableName && this.cascadeOptionsReferenceField(cascade, columnName))
        : (cascade.parentTable === tableName && cascade.when?.some(condition => condition.field === columnName) === true)
          || (cascade.parentTable === tableName
          && cascade.inputBindings?.some(binding => binding.sourceField === columnName || binding.when?.field === columnName
            || (binding.sourceField === undefined && dataSet.getView(cascade.parentTable, cascade.parentViewId)?.effectivePkFields.includes(columnName))) === true)
          || (cascade.parentTable === tableName
          && cascade.filterBindings.some(binding => binding.sourceField === columnName
            || (binding.sourceField === undefined && dataSet.getView(cascade.parentTable, cascade.parentViewId)?.effectivePkFields.includes(columnName))))
          || (cascade.childTable === tableName
            && cascade.filterBindings.some(binding => binding.targetField === columnName))
    ))
    if (viewCascade !== undefined) {
      throw new Error(`deleteColumn: ${tableName}.${columnName} is referenced by viewCascades`)
    }
    this.host.getTableOrThrow(tableName).removeColumn(columnName)
    this.host.afterWrite()
  }

  private cascadeOptionsReferenceField(cascade: DataViewFieldCascade, field: string): boolean {
    const view = this.host.getDataSet().getView(cascade.optionsView.tableName, cascade.optionsView.viewId)
    if (!view) throw new Error('FIELD_CASCADE_VIEW: 选项视图不存在')
    const values = view.valueField ?? view.effectivePkFields
    return view.labelField === field || (typeof values === 'string' ? values === field : values.includes(field))
  }

  private relationReferencesField(relation: DataResourceRelation, tableName: string, fieldName: string): boolean {
    return ResourceRelationDefinition.referencesField({
      expression: relation.filterExpression, parentTable: relation.parentTable, childTable: relation.childTable, tableName, fieldName,
    })
  }
}