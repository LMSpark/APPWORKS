/**
 * @module @spark-appworks/spark-data:dataset-crud-tool
 * 职责：提供数据层 dataset-crud-tool 能力，围绕 DataSetCrudToolCreateTableOptions、DataSetCrudToolColumnUpdate、DataSetCrudToolUpdateTableOptions 等 33 个公开契约 描述 DataSet、DataTable、DataView、策略委托或数据绑定键。
 * 边界：保持框架无关，只处理数据模型、校验和本地策略，不依赖 Vue、路由或 Element Plus。
 * AI用途：生成页面数据绑定、DataViewKey 或数据策略调用时，用本模块确认 dataset-crud-tool 的数据语义。
 */
import { DataSet } from './dataset'
import { SnapshotHistory, isRecord } from '@spark-appworks/spark-utils'
import { CrudToolColumnsDelegate } from '../strategies/crud-tool/crud-tool-columns-delegate'
import { CrudToolRelationsDelegate } from '../strategies/crud-tool/crud-tool-relations-delegate'
import { CrudToolRowsDelegate } from '../strategies/crud-tool/crud-tool-rows-delegate'
import { CrudToolTablesDelegate } from '../strategies/crud-tool/crud-tool-tables-delegate'
import { CrudToolViewsDelegate } from '../strategies/crud-tool/crud-tool-views-delegate'
import type { DataTable } from '../data-table'
import type { DataView } from '../data-view/data-view'
import type {
  AggregateColumnConfig,
  BatchResult,
  CrudResult,
  DataColumn,
  DataSetMetadata,
  DataRow,
  ViewMetadata,
  DataResourceRelation,
  DataResourceRelationInput,
  DataViewCascade,
  DataViewCascadeSelector,
} from '../types'
import type {
  DataSetCrudToolAddAggregateParams,
  DataSetCrudToolAggregateSelectorParams,
  DataSetCrudToolCascadeFilter,
  DataSetCrudToolColumnSelectorParams,
  DataSetCrudToolCreateCascadeParams,
  DataSetCrudToolCreateColumnParams,
  DataSetCrudToolCreateRowParams,
  DataSetCrudToolCreateRowsParams,
  DataSetCrudToolCreateTableOptions,
  DataSetCrudToolCreateViewParams,
  DataSetCrudToolDeleteRowsParams,
  DataSetCrudToolDeleteViewParams,
  DataSetCrudToolRenameColumnParams,
  DataSetCrudToolRenameTableParams,
  DataSetCrudToolReplaceFromJsonOptions,
  DataSetCrudToolRowSelectorParams,
  DataSetCrudToolSetComputeExpressionParams,
  DataSetCrudToolTableNameParams,
  DataSetCrudToolUpdateAggregateParams,
  DataSetCrudToolUpdateCascadeParams,
  DataSetCrudToolUpdateColumnParams,
  DataSetCrudToolUpdateResourceRelationParams,
  DataSetCrudToolUpdateRowParams,
  DataSetCrudToolUpdateRowsParams,
  DataSetCrudToolUpdateTableParams,
  DataSetCrudToolUpdateViewParams,
  DataSetCrudToolViewSelectorParams,
  ResourceRelationSelector,
} from './dataset-crud-tool-types'

export type {
  DataSetCrudToolAddAggregateParams,
  DataSetCrudToolAggregateSelectorParams,
  DataSetCrudToolCascadeFilter,
  DataSetCrudToolColumnUpdate,
  DataSetCrudToolColumnSelectorParams,
  DataSetCrudToolCreateCascadeParams,
  DataSetCrudToolCreateColumnParams,
  DataSetCrudToolCreateRowParams,
  DataSetCrudToolCreateRowsParams,
  DataSetCrudToolCreateTableOptions,
  DataSetCrudToolCreateViewParams,
  DataSetCrudToolDeleteRowsParams,
  DataSetCrudToolDeleteViewParams,
  DataSetCrudToolRenameColumnParams,
  DataSetCrudToolRenameTableParams,
  DataSetCrudToolReplaceFromJsonOptions,
  DataSetCrudToolRowSelectorParams,
  DataSetCrudToolSetComputeExpressionParams,
  DataSetCrudToolTableNameParams,
  DataSetCrudToolUpdateAggregateParams,
  DataSetCrudToolUpdateCascadeParams,
  DataSetCrudToolUpdateColumnParams,
  DataSetCrudToolUpdateResourceRelationParams,
  DataSetCrudToolUpdateRowParams,
  DataSetCrudToolUpdateRowsItem,
  DataSetCrudToolUpdateRowsParams,
  DataSetCrudToolUpdateTableOptions,
  DataSetCrudToolUpdateTableParams,
  DataSetCrudToolUpdateViewParams,
  DataSetCrudToolViewSelectorParams,
  ResourceRelationSelector,
} from './dataset-crud-tool-types'

/**
 * DataSet 级统一 CRUD facade。
 *
 * 设计目标：
 * 1. 构造时只要求 dataSetName，外部无需先手动拼装 DataSet。
 * 2. 统一收口表、列、视图、行、关系、依赖这几类对象的常用操作。
 * 3. 全部复用现有 DataSet/DataTable/DataView 能力，避免再造第二套状态模型。
 * 4. 所有公开方法统一使用单一对象参数，便于 LLM / 动态调度直接传 JSON object。
 *
 */
export class DataSetCrudTool {
  private static readonly HISTORY_LIMIT = 50

  /**
   * 当前工具类持有的 DataSet 实例。
   */
  private _dataSet: DataSet
  private _history!: SnapshotHistory<DataSetMetadata>
  private _columnsDelegate?: CrudToolColumnsDelegate | undefined
  private _tablesDelegate?: CrudToolTablesDelegate | undefined
  private _viewsDelegate?: CrudToolViewsDelegate | undefined
  private _rowsDelegate?: CrudToolRowsDelegate | undefined
  private _relationsDelegate?: CrudToolRelationsDelegate | undefined

  /**
   * 创建一个绑定到指定 dataSetName 的统一 CRUD 工具。
   *
   * @param dataSetName DataSet 名称。
   */
  constructor(dataSetName: string) {
    // 从最小空配置创建 DataSet，后续对象全部通过本工具类逐步补齐。
    this._dataSet = DataSet.fromJson({
      dataSetName,
      tables: {},
    })
    this.initializeHistory()
  }

  /**
   * 从已有 DataSet 实例或 JSON 快照创建工具类。
   */
  static fromDataSet(source: DataSet | Record<string, unknown> | string): DataSetCrudTool {
    if (source instanceof DataSet) {
      const tool = new DataSetCrudTool(source.dataSetName)
      tool._dataSet.destroy()
      tool._dataSet = source
      tool.initializeHistory()
      return tool
    }
    return DataSetCrudTool.fromJson(source)
  }

  /**
   * 从 JSON 元数据创建工具类。
   */
  static fromJson(json: DataSetMetadata | Record<string, unknown> | string): DataSetCrudTool {
    const ds = DataSet.fromJson(json)
    return DataSetCrudTool.fromDataSet(ds)
  }

  /**
   * 以模型层方式合并外部快照。
   * - 无当前工具时：创建新工具（历史从快照初始化）。
   * - preserveHistory=false：重建工具并重置历史。
   * - preserveHistory=true：在当前历史链中提交快照，支持 undo/redo。
   */
  static reconcileFromJson(
    snapshot: DataSetMetadata | Record<string, unknown> | string,
    current?: DataSetCrudTool,
    options?: { preserveHistory?: boolean },
  ): DataSetCrudTool {
    const candidate = DataSet.fromJson(snapshot)
    let normalizedSnapshot: DataSetMetadata
    try { normalizedSnapshot = candidate.toJson() } finally { candidate.destroy() }

    if (!current) {
      return DataSetCrudTool.fromJson(normalizedSnapshot)
    }

    if (options?.preserveHistory === false) {
      current.replaceFromJson(normalizedSnapshot, { commitHistory: false })
      return current
    }

    const currentJson = JSON.stringify(current.toJson())
    const nextJson = JSON.stringify(normalizedSnapshot)
    if (currentJson === nextJson) {
      return current
    }

    current.replaceFromJson(normalizedSnapshot, { commitHistory: true })
    return current
  }

  /**
   * 当前工具类持有的 DataSet 实例。
   */
  get dataSet(): DataSet {
    return this._dataSet
  }

  // ====================
  // DataSet 基础信息
  // ====================

  /**
   * 返回当前工具类绑定的 DataSet 名称。
   *
   * @returns DataSet 名称。
   */
  get dataSetName(): string {
    return this.dataSet.dataSetName
  }

  /**
   * 将当前 DataSet 序列化为元数据对象。
   *
   * @returns 可用于持久化或传输的 DataSet 元数据。
   */
  toJson(): DataSetMetadata {
    return this.dataSet.toJson()
  }

  // ====================
  // Undo / Redo
  // ====================

  /** 当前历史位置之前是否还有可恢复版本。 */ get canUndo(): boolean {
    return this._history.canUndo
  }

  /** 当前历史位置之后是否还有可重做版本。 */ get canRedo(): boolean {
    return this._history.canRedo
  }

  /** 当前快照在撤销与重做历史中的位置。 */ get historyCursor(): number {
    return this._history.cursor
  }

  /**
   * 查询当前数据集历史是否可撤销。
   *
   */
  getCanUndo(): boolean {
    return this.canUndo
  }

  /**
   * 查询当前数据集历史是否可重做。
   *
   */
  getCanRedo(): boolean {
    return this.canRedo
  }

  /**
   * 查询当前数据集历史栈游标位置。
   *
   */
  getHistoryCursor(): number {
    return this.historyCursor
  }

  /**
   * 撤销最近一次结构写操作。
   * 成功时替换内部 DataSet 并返回 true；无可撤销时返回 false。
   *
   */
  undo(): boolean {
    const snapshot = this._history.undo()
    if (snapshot === null) return false
    this._dataSet.replaceFromJson(snapshot)
    return true
  }

  /**
   * 重做最近一次被撤销的操作。
   * 成功时替换内部 DataSet 并返回 true；无可重做时返回 false。
   *
   */
  redo(): boolean {
    const snapshot = this._history.redo()
    if (snapshot === null) return false
    this._dataSet.replaceFromJson(snapshot)
    return true
  }

  /**
   * 清空当前数据集的 undo/redo 历史，只保留当前快照作为新的历史起点。
   *
   */
  clearHistory(): void {
    const current = this._history.current
    this._history.clear()
    if (current !== null) {
      this._history.push(current)
    }
  }

  /**
   * 用外部快照替换当前 DataSet。
   * 默认会把替换结果压入历史栈，确保该替换可被撤销/重做。
   *
   * @param snapshot 外部 DataSet 元数据快照。
   * @param options 替换写入选项。
   */
  replaceFromJson(snapshot: DataSetMetadata | Record<string, unknown> | string, options?: DataSetCrudToolReplaceFromJsonOptions): void {
    const candidate = DataSet.fromJson(snapshot)
    let normalizedSnapshot: DataSetMetadata
    try { normalizedSnapshot = candidate.toJson() } finally { candidate.destroy() }
    this._dataSet.replaceFromJson(normalizedSnapshot)
    if (options?.commitHistory === false) {
      this.initializeHistory()
      return
    }
    this._history.push(this._dataSet.toJson())
  }

  /**
   * 每次结构写操作成功后调用，将当前状态推入历史栈。
   */
  private _afterWrite(): void {
    this._history.push(this._dataSet.toJson())
  }

  private initializeHistory(): void {
    this._history = new SnapshotHistory<DataSetMetadata>(DataSetCrudTool.HISTORY_LIMIT)
    this._history.push(this._dataSet.toJson())
  }

  private get columnsDelegate(): CrudToolColumnsDelegate {
    this._columnsDelegate ??= new CrudToolColumnsDelegate({
      getDataSet: () => this._dataSet,
      afterWrite: () => this._afterWrite(),
      toJson: () => this.toJson(),
      replaceFromJson: (snapshot, options) => this.replaceFromJson(snapshot, options),
      getTableOrThrow: (tableName) => this.getTableOrThrow(tableName),
      requireNonEmptyString: (value, label) => this.requireNonEmptyString(value, label),
      requireObjectArg: (value, label) => this.requireObjectArg(value, label),
      normalizeTableNameArg: (tableNameOrParams, methodName) => this.normalizeTableNameArg(tableNameOrParams, methodName),
    })
    return this._columnsDelegate
  }

  private get tablesDelegate(): CrudToolTablesDelegate {
    this._tablesDelegate ??= new CrudToolTablesDelegate({
      getDataSet: () => this._dataSet,
      afterWrite: () => this._afterWrite(),
      toJson: () => this.toJson(),
      replaceFromJson: (snapshot, options) => this.replaceFromJson(snapshot, options),
      getTableOrThrow: (tableName) => this.getTableOrThrow(tableName),
      getViewOrThrow: (tableName, viewId) => this.getViewOrThrow(tableName, viewId),
      requireNonEmptyString: (value, label) => this.requireNonEmptyString(value, label),
      normalizeTableNameArg: (tableNameOrParams, methodName) => this.normalizeTableNameArg(tableNameOrParams, methodName),
      applyViewMetadata: (table, view, metadata) => this.applyViewMetadata(table, view, metadata),
    })
    return this._tablesDelegate
  }

  private get viewsDelegate(): CrudToolViewsDelegate {
    this._viewsDelegate ??= new CrudToolViewsDelegate({
      getDataSet: () => this._dataSet,
      afterWrite: () => this._afterWrite(),
      getTableOrThrow: (tableName) => this.getTableOrThrow(tableName),
      getViewOrThrow: (tableName, viewId) => this.getViewOrThrow(tableName, viewId),
      requireNonEmptyString: (value, label) => this.requireNonEmptyString(value, label),
      requireObjectArg: (value, label) => this.requireObjectArg(value, label),
      normalizeTableNameArg: (tableNameOrParams, methodName) => this.normalizeTableNameArg(tableNameOrParams, methodName),
      applyViewMetadata: (table, view, metadata) => this.applyViewMetadata(table, view, metadata),
      getColumn: (params) => this.getColumn(params),
      updateColumn: (params) => this.updateColumn(params),
    })
    return this._viewsDelegate
  }

  private get rowsDelegate(): CrudToolRowsDelegate {
    this._rowsDelegate ??= new CrudToolRowsDelegate({
      getTableOrThrow: (tableName) => this.getTableOrThrow(tableName),
      getViewOrThrow: (tableName, viewId) => this.getViewOrThrow(tableName, viewId),
      requireNonEmptyString: (value, label) => this.requireNonEmptyString(value, label),
      requireObjectArg: (value, label) => this.requireObjectArg(value, label),
      requireNonEmptyArray: (value, label) => this.requireNonEmptyArray(value, label),
    })
    return this._rowsDelegate
  }

  private get relationsDelegate(): CrudToolRelationsDelegate {
    this._relationsDelegate ??= new CrudToolRelationsDelegate({
      getDataSet: () => this._dataSet,
      afterWrite: () => this._afterWrite(),
      requireObjectArg: (value, label) => this.requireObjectArg(value, label),
    })
    return this._relationsDelegate
  }

  // ====================
  // 表与列结构 CRUD
  // ====================

  /**
   * 当前 DataSet 中的全部数据表。
   */
  get tables(): DataTable[] {
    return this.listTables()
  }

  /**
   * 列出当前 DataSet 中的全部数据表。
   *
   * @returns 数据表实例列表。
   */
  listTables(): DataTable[] {
    return Object.values(this.dataSet.tables)
  }

  /**
   * 获取指定数据表。
   *
   * @param tableNameOrParams 表名字符串或表名参数对象。
   * @param tableName 表名。
   * @returns 命中的 DataTable；不存在时返回 undefined。
   */
  getTable(tableNameOrParams: string | DataSetCrudToolTableNameParams): DataTable | undefined {
    return this.dataSet.getTable(this.normalizeTableNameArg(tableNameOrParams, 'getTable'))
  }

  /**
   * 列出指定数据表的全部列定义。
   *
   * @param tableNameOrParams 表名字符串或表名参数对象。
   * @param tableName 表名。
   * @returns 列定义副本列表。
   * @throws 当表不存在时抛错。
   */
  listColumns(tableNameOrParams: string | DataSetCrudToolTableNameParams): DataColumn[] {
    return this.columnsDelegate.listColumns(tableNameOrParams)
  }

  /**
   * 获取指定数据表中的单个列定义。
   *
   * @param params 字段定位参数。
   * @param tableName 表名。
   * @param columnName 列名。
   * @returns 命中的列定义；不存在时返回 undefined。
   * @throws 当表不存在时抛错。
   */
  getColumn(params: DataSetCrudToolColumnSelectorParams): DataColumn | undefined {
    return this.columnsDelegate.getColumn(params)
  }

  /**
   * 向指定数据表追加一列。
   *
   * @param params 字段新增参数。
   * @param tableName 表名。
   * @param column 新列定义。
   * @returns 更新后的 DataTable。
   * @throws 当表不存在或列定义非法时抛错。
   */
  createColumn(params: DataSetCrudToolCreateColumnParams): DataTable {
    return this.columnsDelegate.createColumn(params)
  }

  /**
   * 更新指定列定义。
   *
   * @param params 字段更新参数。
   * @param tableName 表名。
   * @param columnName 列名。
   * @param updates 需要合并到现有列定义中的更新内容。
   * @returns 更新后的 DataTable。
   * @throws 当表或列不存在时抛错。
   */
  updateColumn(params: DataSetCrudToolUpdateColumnParams): DataTable {
    return this.columnsDelegate.updateColumn(params)
  }

  /**
   * 重命名指定字段，并迁移行数据、视图字段引用和表关系字段引用。
   *
   * @param params 字段重命名参数。
   * @returns 重命名后的 DataTable。
   */
  renameColumn(params: DataSetCrudToolRenameColumnParams): DataTable {
    return this.columnsDelegate.renameColumn(params)
  }

  /**
   * 删除指定列。
   *
   * @param params 字段定位参数。
   * @param tableName 表名。
   * @param columnName 列名。
   * @throws 当表或列不存在时抛错。
   */
  deleteColumn(params: DataSetCrudToolColumnSelectorParams): void {
    this.columnsDelegate.deleteColumn(params)
  }

  /**
   * 创建数据表并按需初始化资源语义、API、CRUD 配置和视图。
   *
   * @param options 建表参数。
   * @returns 新创建的数据表实例。
   * @throws 当表已存在或配置非法时抛错。
   */
  createTable(options: DataSetCrudToolCreateTableOptions): DataTable {
    return this.tablesDelegate.createTable(options)
  }

  /**
   * 更新数据表结构、资源语义及运行配置。
   *
   * @param params 表更新参数。
   * @param tableName 表名。
   * @param updates 更新内容。
   * @returns 更新后的 DataTable。
   * @throws 当表不存在或某项结构更新非法时抛错。
   */
  updateTable(params: DataSetCrudToolUpdateTableParams): DataTable {
    return this.tablesDelegate.updateTable(params)
  }

  /**
   * 重命名数据表，并迁移视图 tableName、关系、依赖和布局位置引用。
   *
   * @param params 表重命名参数。
   * @returns 重命名后的 DataTable。
   */
  renameTable(params: DataSetCrudToolRenameTableParams): DataTable {
    return this.tablesDelegate.renameTable(params)
  }

  /**
   * 删除指定数据表。
   *
   * @param tableNameOrParams 表名字符串或表名参数对象。
   * @param tableName 表名。
   * @throws 当表不存在，或仍被 resource relation / view cascade 引用时抛错。
   */
  deleteTable(tableNameOrParams: string | DataSetCrudToolTableNameParams): void {
    this.tablesDelegate.deleteTable(tableNameOrParams)
  }

  // ====================
  // 视图 CRUD
  // ====================

  /**
   * 列出某个数据表下的全部视图。
   *
   * @param tableNameOrParams 表名字符串或表名参数对象。
   * @param tableName 表名。
   * @returns 视图实例列表。
   * @throws 当表不存在时抛错。
   */
  listViews(tableNameOrParams: string | DataSetCrudToolTableNameParams): DataView[] {
    return this.viewsDelegate.listViews(tableNameOrParams)
  }

  /**
   * 获取指定视图。
   *
   * @param params 视图定位参数。
   * @param tableName 表名。
   * @param viewId 视图 ID，默认 default。
   * @returns 视图实例；不存在时返回 undefined。
   */
  getView(params: DataSetCrudToolViewSelectorParams): DataView | undefined {
    return this.viewsDelegate.getView(params)
  }

  /**
   * 创建一个非 default 视图。
   *
   * @param params 视图创建参数。
   * @param tableName 表名。
   * @param viewId 视图 ID。
   * @param config 视图初始配置。
   * @returns 新创建的视图实例。
   * @throws 当表不存在，或试图创建 default 视图时抛错。
   */
  createView(params: DataSetCrudToolCreateViewParams): DataView {
    return this.viewsDelegate.createView(params)
  }

  /**
   * 更新指定视图的元数据配置。
   *
   * @param params 视图更新参数。
   * @param tableName 表名。
   * @param viewId 视图 ID。
   * @param updates 要应用的视图配置。
   * @returns 更新后的视图实例。
   * @throws 当表或视图不存在时抛错。
   */
  updateView(params: DataSetCrudToolUpdateViewParams): DataView {
    return this.viewsDelegate.updateView(params)
  }

  /**
   * 删除指定视图。
   *
   * @param params 视图删除参数。
   * @param tableName 表名。
   * @param viewId 视图 ID。
   * @throws 当表不存在，或试图删除 default 视图时抛错。
   */
  deleteView(params: DataSetCrudToolDeleteViewParams): void {
    this.viewsDelegate.deleteView(params)
  }

  /**
   * 列出指定视图的全部聚合配置。
   *
   * @param params 聚合查询参数。
   * @returns 聚合 key 到聚合配置的映射。
   */
  listAggregates(params: DataSetCrudToolViewSelectorParams): Record<string, AggregateColumnConfig> {
    return this.viewsDelegate.listAggregates(params)
  }

  /**
   * 读取指定视图中的单个聚合配置。
   *
   * @param params 聚合定位参数。
   * @returns 命中的聚合配置；不存在时返回 undefined。
   */
  getAggregate(params: DataSetCrudToolAggregateSelectorParams): AggregateColumnConfig | undefined {
    return this.viewsDelegate.getAggregate(params)
  }

  /**
   * 向指定视图新增一个聚合配置。
   *
   * @param params 聚合创建参数。
   */
  addAggregate(params: DataSetCrudToolAddAggregateParams): void {
    this.viewsDelegate.addAggregate(params)
  }

  /**
   * 更新指定视图中的聚合配置。
   *
   * @param params 聚合更新参数。
   */
  updateAggregate(
    params: DataSetCrudToolUpdateAggregateParams,
  ): void {
    this.viewsDelegate.updateAggregate(params)
  }

  /**
   * 删除指定视图中的聚合配置。
   *
   * @param params 聚合删除参数。
   */
  removeAggregate(params: DataSetCrudToolAggregateSelectorParams): void {
    this.viewsDelegate.removeAggregate(params)
  }

  /**
   * 读取指定字段的计算表达式。
   *
   * @param params 字段定位参数。
   * @returns 字段计算表达式；未设置时返回 undefined。
   */
  getComputeExpression(params: DataSetCrudToolColumnSelectorParams): string | undefined {
    return this.viewsDelegate.getComputeExpression(params)
  }

  /**
   * 设置指定字段的计算表达式。
   *
   * @param params 计算表达式设置参数。
   * @returns 更新后的 DataTable。
   */
  setComputeExpression(params: DataSetCrudToolSetComputeExpressionParams): DataTable {
    return this.viewsDelegate.setComputeExpression(params)
  }

  /**
   * 清除指定字段的计算表达式。
   *
   * @param params 字段定位参数。
   * @returns 更新后的 DataTable。
   */
  clearComputeExpression(params: DataSetCrudToolColumnSelectorParams): DataTable {
    return this.viewsDelegate.clearComputeExpression(params)
  }

  // ====================
  // 行数据 CRUD
  // ====================

  /**
   * 列出指定视图当前持有的全部行。
   *
   * @param params 视图定位参数。
   * @param tableName 表名。
   * @param viewId 视图 ID，默认 default。
   * @returns 行数组副本。
   * @throws 当表或视图不存在时抛错。
   */
  listRows(params: DataSetCrudToolViewSelectorParams): DataRow[] {
    return this.rowsDelegate.listRows(params)
  }

  /**
   * 通过主键查找一条行数据。
   *
   * @param params 行定位参数。
   * @param tableName 表名。
   * @param id 主键值。
   * @param viewId 视图 ID，默认 default。
   * @returns 命中的行；不存在时返回 undefined。
   * @throws 当表或视图不存在时抛错。
   */
  getRow(params: DataSetCrudToolRowSelectorParams): DataRow | undefined {
    return this.rowsDelegate.getRow(params)
  }

  /**
   * 在指定视图中创建一条新行。
   *
   * @param params 新增行参数。
   * @param tableName 表名。
   * @param data 新行数据。
   * @param viewId 视图 ID，默认 default。
   * @returns 本地模式下通常返回 DataRow；远端 CRUD 模式下可能返回 CrudResult。
   * @throws 当表或视图不存在，或创建失败时抛错。
   */
  async createRow(params: DataSetCrudToolCreateRowParams): Promise<DataRow | CrudResult<DataRow>> {
    return this.rowsDelegate.createRow(params)
  }

  /**
   * 在指定视图中批量创建多条新行。
   *
   * - immediate + API 模式：优先走 view.crud.batchCreateRecords
   * - 其余模式：逐条复用 view.addRow，并统一收口为 BatchResult
   *
   * @param params 批量新增行参数。
   */
  async createRows(params: DataSetCrudToolCreateRowsParams): Promise<CrudResult<BatchResult>> {
    return this.rowsDelegate.createRows(params)
  }

  /**
   * 更新指定主键的行数据。
   *
   * @param params 更新行参数。
   * @param tableName 表名。
   * @param id 主键值。
   * @param data 要合并的字段更新。
   * @param viewId 视图 ID，默认 default。
   * @returns 本地模式下通常返回 boolean；远端 CRUD 模式下可能返回 CrudResult。
   * @throws 当表或视图不存在，或更新失败时抛错。
   */
  async updateRow(params: DataSetCrudToolUpdateRowParams): Promise<boolean | CrudResult<DataRow>> {
    return this.rowsDelegate.updateRow(params)
  }

  /**
   * 批量更新多条行数据。
   *
   * 对话侧统一传 id + data，底层再按视图主键字段拼装 batchUpdate payload。
   *
   * @param params 批量更新行参数。
   */
  async updateRows(params: DataSetCrudToolUpdateRowsParams): Promise<CrudResult<BatchResult>> {
    return this.rowsDelegate.updateRows(params)
  }

  /**
   * 删除指定主键的行数据。
   *
   * @param params 删除行参数。
   * @param tableName 表名。
   * @param id 主键值。
   * @param viewId 视图 ID，默认 default。
   * @returns 本地模式下通常返回 boolean；远端 CRUD 模式下可能返回 CrudResult。
   * @throws 当表或视图不存在，或删除失败时抛错。
   */
  async deleteRow(params: DataSetCrudToolRowSelectorParams): Promise<boolean | CrudResult<boolean>> {
    return this.rowsDelegate.deleteRow(params)
  }

  /**
   * 批量删除多条行数据。
   *
   * @param params 批量删除行参数。
   */
  async deleteRows(params: DataSetCrudToolDeleteRowsParams): Promise<CrudResult<BatchResult>> {
    return this.rowsDelegate.deleteRows(params)
  }

  // ====================
  // 关系 CRUD
  // ====================

  /**
   * 列出 DataSet 中的表关系。
   *
   * @param filter 可选过滤条件，仅支持按 parentTable / childTable 过滤。
   * @returns 关系列表。
   */
  listResourceRelations(filter?: Partial<Pick<DataResourceRelation, 'parentTable' | 'childTable'>>): DataResourceRelation[] {
    return this.relationsDelegate.listResourceRelations(filter)
  }

  /**
   * 获取单条表关系。
   *
   * @param selector 关系选择器。
   * @returns 命中的表关系；不存在时返回 undefined。
   * @throws 当 selector 命中多条关系且未通过 relationId 消歧时抛错。
   */
  getResourceRelation(selector: ResourceRelationSelector): DataResourceRelation | undefined {
    return this.relationsDelegate.getResourceRelation(selector)
  }

  /**
   * 创建一条表关系。
   *
   * @param params 关系参数。
   * @returns 新创建的表关系。
   * @throws 当父表、子表、字段不存在或关系重复时抛错。
   */
  createResourceRelation(params: DataResourceRelationInput): DataResourceRelation {
    return this.relationsDelegate.createResourceRelation(params)
  }

  /**
   * 更新一条表关系。
   *
   * @param params 关系更新参数。
   * @param selector 用于定位原关系的选择器。
   * @param updates 关系更新内容。
   * @returns 更新后的表关系。
   * @throws 当关系不存在、选择器不唯一或更新后关系非法时抛错。
   */
  updateResourceRelation(params: DataSetCrudToolUpdateResourceRelationParams): DataResourceRelation {
    return this.relationsDelegate.updateResourceRelation(params)
  }

  /**
   * 删除一条表关系。
   *
   * @param selector 关系选择器。
   * @throws 当关系不存在，或定位到多条关系时抛错。
   */
  deleteResourceRelation(selector: ResourceRelationSelector): void {
    this.relationsDelegate.deleteResourceRelation(selector)
  }

  // ====================
  // DataView 输入级联 CRUD
  // ====================

  /**
   * 列出 DataSet 中的 DataView 输入级联。
   *
   * @param filter 按类型、父输入表或子选项表过滤；省略时包含全部级联。
   * @returns 级联列表。
   */
  listCascades(filter?: DataSetCrudToolCascadeFilter): DataViewCascade[] {
    return this.relationsDelegate.listCascades(filter)
  }

  /**
   * 获取一条 DataView 输入级联。
   *
   * @param params 级联定位参数。
   * @returns 命中的级联；不存在时返回 undefined。
   */
  getCascade(params: DataViewCascadeSelector): DataViewCascade | undefined {
    return this.relationsDelegate.getCascade(params)
  }

  /**
   * 创建一条 DataView 输入级联。
   *
   * @param params 级联参数。
   * @returns 新创建的级联。
   * @throws 当级联引用非法时抛错。
   */
  createCascade(params: DataSetCrudToolCreateCascadeParams): DataViewCascade {
    return this.relationsDelegate.createCascade(params)
  }

  /**
   * 更新一条 DataView 输入级联。
   *
   * @param params 级联更新参数。
   * @returns 更新后的级联。
   * @throws 当级联不存在或更新目标非法时抛错。
   */
  updateCascade(params: DataSetCrudToolUpdateCascadeParams): DataViewCascade {
    return this.relationsDelegate.updateCascade(params)
  }

  /**
   * 删除一条 DataView 输入级联。
   *
   * @param params 级联定位参数。
   * @throws 当级联不存在时抛错。
   */
  deleteCascade(params: DataViewCascadeSelector): void {
    this.relationsDelegate.deleteCascade(params)
  }

  // ====================
  // 内部辅助方法
  // ====================

  /**
   * 获取数据表；不存在时直接抛错。
   *
   * @param tableName 表名。
   * @returns 数据表实例。
   * @throws 当表不存在时抛错。
   */
  private getTableOrThrow(tableName: string): DataTable {
    const table = this.dataSet.getTable(tableName)
    if (!table) {
      throw new Error(`Table "${tableName}" not found in DataSet "${this.dataSetName}"`)
    }
    return table
  }

  private requireNonEmptyString(value: string | undefined, label: string): string {
    if (typeof value !== 'string' || value.length === 0) {
      throw new Error(`${label} must be a non-empty string`)
    }
    return value
  }

  private requireObjectArg<T extends object>(value: T, label: string): T {
    if (!isRecord(value)) {
      throw new Error(`${label} must be an object`)
    }
    return value
  }

  private requireNonEmptyArray<T>(value: T[] | undefined, label: string): T[] {
    if (!Array.isArray(value) || value.length === 0) {
      throw new Error(`${label} must be a non-empty array`)
    }
    return value
  }

  private normalizeTableNameArg(
    tableNameOrParams: string | { tableName: string },
    methodName: string,
  ): string {
    return typeof tableNameOrParams === 'string'
      ? this.requireNonEmptyString(tableNameOrParams, `${methodName}.tableName`)
      : this.requireNonEmptyString(tableNameOrParams.tableName, `${methodName}.tableName`)
  }

  /**
   * 获取视图；不存在时直接抛错。
   *
   * @param tableName 表名。
   * @param viewId 视图 ID。
   * @returns 视图实例。
   * @throws 当视图不存在时抛错。
   */
  private getViewOrThrow(tableName: string, viewId = 'default'): DataView {
    const view = this.dataSet.getView(tableName, viewId)
    if (!view) {
      throw new Error(`View "${tableName}:${viewId}" not found in DataSet "${this.dataSetName}"`)
    }
    return view
  }

  /**
   * 将视图元数据应用到指定视图实例。
   *
   * @param table 视图所属数据表。
   * @param view 目标视图。
   * @param metadata 需要应用的视图元数据。
   */
  private applyViewMetadata(table: DataTable, view: DataView, metadata: Partial<ViewMetadata>): void {
    const rows = metadata.rows
    if (rows !== undefined) {
      // rows 先落到 DataView，再补齐内联 default view 的 DataTable.rows，保证视图和源数据一致。
      view.replaceRows([...rows])
      if (view.viewId === 'default' && table.api === undefined) {
        table.rows = [...rows]
      }
    }
    view.applyViewConfig(metadata)
  }
}
