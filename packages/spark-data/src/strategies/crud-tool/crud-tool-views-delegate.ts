/**
 * @module @spark-appworks/spark-data:strategies/crud-tool/crud-tool-views-delegate
 * 职责：DataSetCrudTool 视图、聚合与计算列表达式操作。
 * 边界：视图配置和表达式不改变模型资源归属，也不授予查询权限。
 * AI用途：定位命名视图、聚合和计算列表达式的维护入口。
 */

import type { DataTable } from '../../data-table'
import type { DataView } from '../../data-view/data-view'
import type { DataSet } from '../../dataset/dataset'
import type { AggregateColumnConfig, DataColumn, ViewMetadata } from '../../types'
import type {
  DataSetCrudToolAddAggregateParams,
  DataSetCrudToolAggregateSelectorParams,
  DataSetCrudToolColumnSelectorParams,
  DataSetCrudToolCreateViewParams,
  DataSetCrudToolDeleteViewParams,
  DataSetCrudToolSetComputeExpressionParams,
  DataSetCrudToolTableNameParams,
  DataSetCrudToolUpdateAggregateParams,
  DataSetCrudToolUpdateColumnParams,
  DataSetCrudToolUpdateViewParams,
  DataSetCrudToolViewSelectorParams,
} from '../../dataset/dataset-crud-tool-types'

/** 视图操作委托宿主。 */
type CrudToolViewsHost = Readonly<{
  /** 取得当前工具操作所属的数据空间实例。 */
  readonly getDataSet: () => DataSet
  /** 在配置变更后同步相关状态。 */
  readonly afterWrite: () => void
  /** 按表键定位目标，缺失即中止操作。 */
  readonly getTableOrThrow: (tableName: string) => DataTable
  /** 按表与视图标识定位实例，找不到时显式报错。 */
  readonly getViewOrThrow: (tableName: string, viewId?: string) => DataView
  /** 拒绝缺失或空白的名称参数。 */
  readonly requireNonEmptyString: (value: string | undefined, label: string) => string
  /** 检查调用参数是否为对象。 */
  readonly requireObjectArg: <T extends object>(value: T, label: string) => T
  /** 规范化工具输入中的表定位参数。 */
  readonly normalizeTableNameArg: (
    tableNameOrParams: string | DataSetCrudToolTableNameParams,
    methodName: string,
  ) => string
  /** 将声明的视图配置应用到对应实例。 */
  readonly applyViewMetadata: (table: DataTable, view: DataView, metadata: Partial<ViewMetadata>) => void
  /** 按列名取得目标表的字段声明。 */
  readonly getColumn: (params: DataSetCrudToolColumnSelectorParams) => DataColumn | undefined
  /** 按定位参数修改表中列。 */
  readonly updateColumn: (params: DataSetCrudToolUpdateColumnParams) => DataTable
}>

/** DataSetCrudTool 视图 CRUD 委托。 */
export class CrudToolViewsDelegate {
  /** 从工具宿主取得视图和表达式操作所需的表。 */
  constructor(private readonly host: CrudToolViewsHost) {}

  /** 列出已声明的表内命名视图。 */
  listViews(tableNameOrParams: string | DataSetCrudToolTableNameParams): DataView[] {
    return Object.values(this.host.getTableOrThrow(this.host.normalizeTableNameArg(tableNameOrParams, 'listViews')).views)
  }

  /** 取得当前操作所绑定的命名视图。 */
  getView(params: DataSetCrudToolViewSelectorParams): DataView | undefined {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'getView.tableName')
    return this.host.getDataSet().getView(tableName, params.viewId ?? 'default')
  }

  /** 按配置创建表内命名视图。 */
  createView(params: DataSetCrudToolCreateViewParams): DataView {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'createView.tableName')
    const viewId = this.host.requireNonEmptyString(params.viewId, 'createView.viewId')
    // default 视图在建表时就存在，单独创建会破坏约定，因此强制改走 updateView。
    if (viewId === 'default') {
      throw new Error('Default view already exists, use updateView instead')
    }
    const table = this.host.getTableOrThrow(tableName)
    const view = table.addView(viewId)
    if (params.config) {
      this.host.applyViewMetadata(table, view, params.config)
    }
    this.host.afterWrite()
    return view
  }

  /** 按定位参数修改表内命名视图。 */
  updateView(params: DataSetCrudToolUpdateViewParams): DataView {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'updateView.tableName')
    const viewId = params.viewId ?? 'default'
    const updates = this.host.requireObjectArg(params.updates, 'updateView.updates')
    const table = this.host.getTableOrThrow(tableName)
    const view = this.host.getViewOrThrow(tableName, viewId)
    this.host.applyViewMetadata(table, view, updates)
    this.host.afterWrite()
    return view
  }

  /** 按定位参数删除表内命名视图。 */
  deleteView(params: DataSetCrudToolDeleteViewParams): void {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'deleteView.tableName')
    const viewId = this.host.requireNonEmptyString(params.viewId, 'deleteView.viewId')
    // default 视图是 DataTable 基础组成部分，不允许删除。
    if (viewId === 'default') {
      throw new Error('Default view cannot be deleted')
    }
    if ((this.host.getDataSet().viewCascades ?? []).some(cascade => cascade.kind === 'field'
      && ((cascade.tableName === tableName && cascade.viewId === viewId)
        || (cascade.optionsView.scope === undefined && cascade.optionsView.tableName === tableName && cascade.optionsView.viewId === viewId)
        || cascade.parents.some(parent => parent.tableName === tableName && parent.viewId === viewId)))) {
      throw new Error(`deleteView: ${tableName}@${viewId} is referenced by viewCascades`)
    }
    this.host.getTableOrThrow(tableName).destroyView(viewId)
    this.host.afterWrite()
  }

  /** 列出已声明的视图聚合规则。 */
  listAggregates(params: DataSetCrudToolViewSelectorParams): Record<string, AggregateColumnConfig> {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'listAggregates.tableName')
    const view = this.host.getViewOrThrow(tableName, params.viewId ?? 'default')
    return { ...view.aggregates }
  }

  /** 按标识查找指定的视图聚合规则。 */
  getAggregate(params: DataSetCrudToolAggregateSelectorParams): AggregateColumnConfig | undefined {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'getAggregate.tableName')
    const key = this.host.requireNonEmptyString(params.key, 'getAggregate.key')
    const view = this.host.getViewOrThrow(tableName, params.viewId ?? 'default')
    return view.aggregates[key]
  }

  /** 在当前视图追加视图聚合规则。 */
  addAggregate(params: DataSetCrudToolAddAggregateParams): void {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'addAggregate.tableName')
    const key = this.host.requireNonEmptyString(params.key, 'addAggregate.key')
    const config = this.host.requireObjectArg(params.config, 'addAggregate.config')
    const view = this.host.getViewOrThrow(tableName, params.viewId ?? 'default')
    if (view.aggregates[key] !== undefined) {
      throw new Error(`Aggregate key "${key}" already exists`)
    }
    view.setAggregates({ ...view.aggregates, [key]: config })
    this.host.afterWrite()
  }

  /** 按定位参数修改视图聚合规则。 */
  updateAggregate(params: DataSetCrudToolUpdateAggregateParams): void {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'updateAggregate.tableName')
    const key = this.host.requireNonEmptyString(params.key, 'updateAggregate.key')
    const updates = this.host.requireObjectArg(params.updates, 'updateAggregate.updates')
    const view = this.host.getViewOrThrow(tableName, params.viewId ?? 'default')
    const current = view.aggregates[key]
    if (current === undefined) {
      throw new Error(`Aggregate key "${key}" not found`)
    }
    view.setAggregates({
      ...view.aggregates,
      [key]: {
        ...current,
        ...updates,
      },
    })
    this.host.afterWrite()
  }

  /** 移除选定的视图聚合规则。 */
  removeAggregate(params: DataSetCrudToolAggregateSelectorParams): void {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'removeAggregate.tableName')
    const key = this.host.requireNonEmptyString(params.key, 'removeAggregate.key')
    const view = this.host.getViewOrThrow(tableName, params.viewId ?? 'default')
    if (view.aggregates[key] === undefined) {
      throw new Error(`Aggregate key "${key}" not found`)
    }
    const { [key]: _removedAggregate, ...nextAggregates } = view.aggregates
    view.setAggregates(nextAggregates)
    this.host.afterWrite()
  }

  /** 读取目标列声明的计算表达式。 */
  getComputeExpression(params: DataSetCrudToolColumnSelectorParams): string | undefined {
    return this.host.getColumn(params)?.computeExpression
  }

  /** 为指定列设置计算表达式。 */
  setComputeExpression(params: DataSetCrudToolSetComputeExpressionParams): DataTable {
    const expression = this.host.requireNonEmptyString(params.expression, 'setComputeExpression.expression')
    return this.host.updateColumn({
      tableName: params.tableName,
      columnName: params.columnName,
      updates: { computeExpression: expression },
    })
  }

  /** 清除目标列的计算规则。 */
  clearComputeExpression(params: DataSetCrudToolColumnSelectorParams): DataTable {
    const tableName = this.host.requireNonEmptyString(params.tableName, 'clearComputeExpression.tableName')
    const columnName = this.host.requireNonEmptyString(params.columnName, 'clearComputeExpression.columnName')
    const table = this.host.getTableOrThrow(tableName)
    const column = this.host.getColumn({ tableName, columnName })
    if (!column) {
      throw new Error(`Column "${columnName}" not found in table "${tableName}"`)
    }

    const { computeExpression: _removedComputeExpression, ...nextColumn } = column
    table.updateColumn(columnName, nextColumn)
    this.host.afterWrite()
    return table
  }
}