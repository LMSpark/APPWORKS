/**
 * @module @spark-appworks/spark-data:dataset
 * 职责：持有单场景或本地数据表、多视图、资源关系及输入级联，协调订阅和保存。
 * 边界：场景身份只读，场景保存使用既有查询 owner 且不保证事务，多空间由 PageRuntime 持有。
 * AI用途：解析视图、组织级联或保存场景内多个模型时确认数据集的不变量。
 */
import type { DataViewFilterTree } from '../query/filter/data-view-filter-contract'

import type {
  DataSetContract, DataSetMetadata, TableMetadata, DataResourceRelation, DataResourceRelationInput, DataViewCascade,
  DataViewQueryCascade, DataViewCascadeSelector, DataViewFieldCascadeAddress, DataViewFieldCascadeState, DataRow, DataColumn,
  ViewChangeHandlers, CrudResult,
  DataSetSaveChangesOptions, DataSetSaveChangesResult, DataSetSaveRecordOptions, DataSetPhasedSaveResult, DataSetDiscardAndReloadOptions,
  DataSetSaveChangesConfig,
  DataSetSaveJournal,
  DataSetSaveJournalReadOptions, DataSetSaveJournalReadResult,
  DataSetSaveCompletionHandler,
  DataSetViewSaveOutcome,
} from '../types'
import { RequestState } from '../types'
import type { DataSetAppServices } from '../types'
import type { DataView, DataSetSaveResolution } from '../data-view/data-view'
import type { HttpClientBase } from '@spark-appworks/spark-utils'
import { deepClone, Logger, isRecord, SparkAIModel } from '@spark-appworks/spark-utils'
import { DataSetSavePreflightError } from './dataset-save-journal-types'
export { DataSetSavePreflightError }
import type { DataSetSaveRecoveryHandler } from './dataset-save-journal-types'
import {
  dataRowFromRecord,
  dataRowFromValue,
  buildDataSetHistoryScope,
} from './dataset-save-journal-support'
import {
  buildCanonicalDataSetConfig,
  dataSetAsRecord,
  dataSetPickFirstString,
  inferColumnType,
  inferColumnsFromRecord,
  resolveRouteTemplateParams,
  type DataSetConfig,
} from './dataset-config-from-json'
import {
  commitDataSetSnapshot,
  getDataSetSnapshot,
  listDataSetSnapshots,
} from './dataset-history'
import type {
  DataSetCommitSnapshotOptions,
  DataSetHistorySnapshot,
  DataSetHistoryListOptions,
  DataSetSnapshotSelector,
} from './dataset-history'
import { DataTable } from '../data-table'
import { normalizeDataSetMetadata, normalizeScenarioId } from '../metadata'
import { assertNoSeparator } from '../core/utils'
import { buildDataViewKey, resolveDataViewKey } from '../core/data-view-key'
import { ResourceRelationDefinition } from '../query/resource-relation-definition'
import { DataSetLinkDelegate } from '../strategies/dataset/dataset-link-delegate'
import { DataSetSaveDelegate } from '../strategies/dataset/dataset-save-delegate'
import { DataSetSubscriptionDelegate } from '../strategies/dataset/dataset-subscription-delegate'
import { compileRuntimeDataSetPlan, type CompileRuntimeDataSetPlanOptions } from '../runtime-data-set-plan/compiler'
import { parseRuntimeDataSetPlanFile } from '../runtime-data-set-plan/parser'

const dsLogger = Logger('DataSet')

/** Data Set 的语义模型。 */
export class DataSet extends SparkAIModel implements DataSetContract {

  // ===== 属性定义 =====

  /** 数据集名称 */
  dataSetName: string

  /** 数据表集合 */
  tables: Record<string, DataTable> = {}

  /** 数据资源关系定义 */
  resourceRelations: DataResourceRelation[] | undefined

  /** DataView 输入级联定义 */
  viewCascades: DataViewCascade[] | undefined

  /** Schema 格式版本（默认 2），与数据集快照版本分别维护。 */
  schemaVersion = 2

  /** SPARK 场景身份只读；变更时重新装配运行 DataSet。本地数据集为 undefined。 */
  readonly scenarioId: string | undefined

  /** 数据集快照版本；commitSnapshot/restoreSnapshot 维护，不是后端数据写入的乐观锁。 */
  version: number | undefined

  /** 页面ID */
  pageId: string | undefined

  /** DataSet.saveChanges 的默认提交策略。 */
  saveChangesConfig: DataSetSaveChangesConfig | undefined

  /** 设计器布局信息（不参与运行时数据逻辑）。 */
  layout: DataSetMetadata['layout'] | undefined

  /**
    * M5: 共享 HTTP 客户端——所有 DataTable 的 CrudService 复用同一 HttpClientBase 实例。
   * 由外部通过 `setSharedHttpClient(client)` 注入。未设置时各 CrudService 各自 createRequest()。
   * @internal
   */
    _sharedHttpClient?: HttpClientBase | undefined

  /** @internal 页面运行时服务上下文（用于 URL 模板 tenant/project 占位参数解析） */
  _appServices?: DataSetAppServices | undefined

  /** @internal 页面路由快照（页面运行时服务缺失时的作用域兜底） */
  _pageRoute?: unknown

  /** @internal 级联与资源关系协调委托（懒初始化）；索引、字段级联运行时与监听登记由其状态对象独占。 */
  private _linkDelegate: DataSetLinkDelegate | undefined
  /** @internal 保存协调委托（懒初始化）；保存日志、批次序号、在途计数、派发所有权与后续动作登记由其状态对象独占。 */
  private _saveDelegate: DataSetSaveDelegate | undefined

  // ===== 动态视图订阅追踪 =====

  /**
   * 视图订阅委托（懒初始化）：活跃的 onAnyViewChange / on('loadSuccess'|'loadError') 订阅登记由其独占。
   * 当 DataTable.getOrCreateView() 创建新视图时，DataSet._subscribeNewView() 经它为所有活跃订阅追加监听。
   * @internal
   */
  private _subscriptionDelegate: DataSetSubscriptionDelegate | undefined

  /** 获取视图订阅委托（懒初始化）；宿主即时读取 `tables`，不提供写入入口。 */
  private get subscriptionDelegate(): DataSetSubscriptionDelegate {
    this._subscriptionDelegate ??= new DataSetSubscriptionDelegate({
      getTables: () => this.tables,
    })
    return this._subscriptionDelegate
  }

  /** 获取级联与资源关系委托（懒初始化）；宿主读取均为即时读取，写入仅限 `resourceRelations`、`viewCascades`。 */
  private get linkDelegate(): DataSetLinkDelegate {
    this._linkDelegate ??= new DataSetLinkDelegate({
      getDataSet: () => this,
      assertNotDestroyed: () => this._assertNotDestroyed(),
      getTables: () => this.tables,
      getTable: (name) => this.getTable(name),
      getResourceRelations: () => this.resourceRelations,
      setResourceRelations: (relations) => { this.resourceRelations = relations },
      getViewCascades: () => this.viewCascades,
      setViewCascades: (cascades) => { this.viewCascades = cascades },
    })
    return this._linkDelegate
  }

  /** 获取保存协调委托（懒初始化）；宿主均为即时读取且不写入共享状态，saveChanges 经本类公开方法转入。 */
  private get saveDelegate(): DataSetSaveDelegate {
    this._saveDelegate ??= new DataSetSaveDelegate({
      getDataSet: () => this,
      getScenarioId: () => this.scenarioId,
      getDataSetName: () => this.dataSetName,
      isDestroyed: () => this.destroyed,
      getTables: () => this.tables,
      getView: (tableName, viewId) => this.getView(tableName, viewId),
      getResourceRelations: () => this.resourceRelations,
      getSaveChangesConfig: () => this.saveChangesConfig,
      getSharedHttpClient: () => this._sharedHttpClient,
      getRequestTemplateParams: () => this.getRequestTemplateParams(),
      logError: (message) => { dsLogger.error(message) },
      settleOptionFill: () => this.linkDelegate.index.settleOptionFill(),
      saveChanges: (options) => this.saveChanges(options),
      readSaveJournal: () => this.saveJournal,
      prepareSaveJournal: (options) => this.prepareSaveJournal(options),
      releaseSettledSaveJournal: (batchId) => this.releaseSettledSaveJournal(batchId),
      discardSaveJournalNotApplied: () => this.discardSaveJournalNotApplied(),
      settleConfirmedDetachedSaves: () => this.settleConfirmedDetachedSaves(),
    })
    return this._saveDelegate
  }

  // ===== 构造函数 =====

  /**
   * 创建数据集实例
   * @param config 数据集配置
   */
  constructor(config: DataSetConfig) {
    super({ dataSetName: config.dataSetName })
    assertNoSeparator(config.dataSetName, 'dataSetName')
    this.dataSetName = config.dataSetName
    this.scenarioId = normalizeScenarioId(config.scenarioId)
    Object.defineProperty(this, 'scenarioId', { writable: false, configurable: false })
    this._applyNormalizedMetadata({
      dataSetName: config.dataSetName,
      tables: config.tables,
      schemaVersion: config.schemaVersion ?? 2,
      ...(config.scenarioId !== undefined ? { scenarioId: config.scenarioId } : {}),
      ...(config.resourceRelations !== undefined ? { resourceRelations: config.resourceRelations.map(relation => ResourceRelationDefinition.normalize(relation, config.tables)) } : {}),
      ...(config.viewCascades !== undefined ? { viewCascades: config.viewCascades } : {}),
      ...(config.version !== undefined ? { version: config.version } : {}),
      ...(config.pageId !== undefined ? { pageId: config.pageId } : {}),
      ...(config.saveChanges !== undefined ? { saveChanges: config.saveChanges } : {}),
      ...(config.layout !== undefined ? { layout: config.layout } : {}),
    })
  }

  /**
   * 对所有表的 default 视图触发 autoCurrentFirst / autoSelectFirst 初始选中逻辑。
   *
   * 必须在页面脚本（__init__）完成事件订阅**之后**调用，确保订阅者能收到
   * `currentRowChanged` 事件。渲染层在组件 mounted 钩子中、
   * `__init__` 执行完毕后调用此方法。
   */
  initAutoSelection(): void {
    for (const table of Object.values(this.tables)) {
      for (const view of Object.values(table.views)) {
        view.initAutoSelection()
      }
    }
  }

  // ===== HTTP 客户端共享 =====

  #formalQueryGuard?: () => void

  /** 绑定原页面调用的有效性检查。正式查询、保存派发和新增回读均沿该原调用。 */
  bindFormalQueryGuard(guard: () => void): void {
    if (this.destroyed || this.#formalQueryGuard) throw new Error('DATA_SET_QUERY_GUARD: 原查询检查不可替换')
    this.#formalQueryGuard = guard
  }

  /** 正式查询 owner 在派发、缓存复用及接纳时使用同一检查。 */
  get formalQueryGuard(): (() => void) | undefined {
    return this.#formalQueryGuard
  }

  /**
   * 注入共享 HTTP 客户端（M5）——所有 DataTable 的 CrudService 将复用该实例。
   *
   * 调用时机：DataSet 构建完成后、首次数据请求之前。
  * 已创建的 CrudService 实例不受影响（它们保留初始化时的 HttpClientBase）。
   *
   * @param client  HttpClientBase 实例（通常由应用层 auth 模块创建，带统一拦截器）
   */
  setSharedHttpClient(client: HttpClientBase): void {
    this._sharedHttpClient = client
  }

    /** 设置 App Services。 */
setAppServices(appServices: DataSetAppServices): void {
    this._appServices = appServices
  }

    /** 设置 Page Route。 */
setPageRoute(route: unknown): void {
    this._pageRoute = route
  }

    /** 读取 Request Template Params。 */
getRequestTemplateParams(): Record<string, unknown> {
    const result: Record<string, unknown> = {}
    const appServices = this._appServices
    const tenantFromService = dataSetPickFirstString(appServices?.tenant?.tenantId)
    if (tenantFromService !== undefined) result['tenantId'] = tenantFromService

    const routeFromServices = resolveRouteTemplateParams(appServices?.router?.currentRoute)
    const routeFromPage = resolveRouteTemplateParams(this._pageRoute)

    const tenantFromRoute = routeFromServices.tenantId ?? routeFromPage.tenantId
    const projectFromRoute = routeFromServices.projectId ?? routeFromPage.projectId

    if (tenantFromRoute !== undefined) result['tenantId'] = tenantFromRoute
    if (projectFromRoute !== undefined) result['projectId'] = projectFromRoute
    return result
  }

  // ===== 数据集级别事件订阅（页面脚本便捷 API） =====

  /**
   * 订阅数据集级别的加载事件（覆盖所有已注册表的所有视图）
   *
   * - `'loadSuccess'`：任一视图从服务器成功加载数据后触发
   * - `'loadError'`：任一视图加载失败后触发（payload.error 含错误对象）
   *
   * @returns 取消订阅函数（页面卸载时调用以防内存泄漏）
   *
   * @example
   * ```js
   * const off = dataSet.on('loadSuccess', ({ tableName }) => {
   *   ElMessage.success(`${tableName} 加载完成`)
   * })
   * // 资源释放时: off()
   * ```
   */
  on(
    event: 'loadSuccess' | 'loadError',
    handler: (payload: { tableName: string; viewId: string; error?: Error }) => void
  ): () => void {
    return this.subscriptionDelegate.on(event, handler)
  }

  /**
   * 订阅此 DataSet 内任意视图的状态变化（替代全局 event-bus）。
   *
   * 接收 ViewChangeHandlers 映射，按需注册感兴趣的事件类型。
   * 自动追踪：后续通过 getOrCreateView() 动态创建的视图也会被订阅。
   * 作用域严格限定于本实例，不同页面的 DataSet 相互隔离。
   *
   * @example
   * ```ts
   * const off = dataSet.onAnyViewChange({
   *   currentRowChanged(tableName, viewId, currentRow) { ... },
   *   selectedRowsChanged(tableName, viewId, selectedRows) { ... },
   *   cleared(tableName, viewId) { ... },
   * })
   * ```
   */
  onAnyViewChange(handlers: ViewChangeHandlers): () => void {
    return this.subscriptionDelegate.onAnyViewChange(handlers)
  }

  // ===== 动态视图订阅内部方法 =====

  /**
   * 将动态创建的视图注册到所有活跃订阅中。
   * 由 DataTable.getOrCreateView() 在创建新视图时调用。
   * @internal
   */
  _subscribeNewView(view: DataView): void {
    this.subscriptionDelegate.subscribeNewView(view)
  }

  /** @internal 视图销毁时立即释放其订阅闭包，保留其他视图的原订阅。 */
  _unsubscribeView(view: DataView): void {
    this.subscriptionDelegate.unsubscribeView(view)
  }

  /**
   * 触发所有标记了 `autoLoad: true` 的视图自动加载。
   *
   * 页面调用渲染层在构建 DataSet 后调用此方法；
   * 业务脚本不再需要在 `__init__` 中手动写 `view.loadFromServer()`。
   *
   * 父视图依赖与在途请求复用由各视图的 requestData 编排。
   */
  triggerAutoLoad(): void {
    for (const table of Object.values(this.tables)) {
      for (const view of table.viewList) {
        if (view.autoLoad && view.requestState === RequestState.Idle) {
          view.requestData().catch((err: unknown) => {
            dsLogger.warn(`autoLoad 请求失败: ${table.tableName}@${view.viewId}`, err)
          })
        }
      }
    }
  }

  // ===== 关系图查询（网状关系，非树形） =====

  /**
   * 查询以指定 DataView 为源的目标级联（视图级索引）
   * @param parentTable 父表名
   * @param parentViewId 父视图ID
   */
  getChildCascades(parentTable: string, parentViewId: string): DataViewQueryCascade[] {
    return this.linkDelegate.index.getChildCascades(parentTable, parentViewId)
  }

  /**
   * 查询以指定 DataView 为目标的源级联（视图级索引）
   * @param childTable 子表名
   * @param childViewId 子视图ID
   */
  getParentCascades(childTable: string, childViewId: string): DataViewQueryCascade[] {
    return this.linkDelegate.index.getParentCascades(childTable, childViewId)
  }

  /** 将 DataView 输入级联解析为目标视图过滤表达式。 */
  resolveCascadeFilter(rel: DataViewQueryCascade): DataViewFilterTree | undefined | null {
    return this.linkDelegate.index.resolveCascadeFilter(rel)
  }

  /**
   * 查询以指定资源为父的所有资源关系（聚合函数消费）
   */
  getResourceChildRelations(parentTable: string): DataResourceRelation[] {
    return this.linkDelegate.index.getResourceChildRelations(parentTable)
  }

  /**
   * 查询以指定资源为子的所有资源关系
   */
  getResourceParentRelations(childTable: string): DataResourceRelation[] {
    return this.linkDelegate.index.getResourceParentRelations(childTable)
  }

  private _createTablesFromMetadata(tableDefs: Record<string, TableMetadata>): void {
    this.tables = {}
    for (const [name, td] of Object.entries(tableDefs)) {
      const table = DataTable.fromJson(td)
      table.setDataSet(this)
      this.tables[name] = table
    }
  }

  private _applyNormalizedMetadata(normalized: DataSetMetadata): void {
    this.linkDelegate.index.releaseForReplace()
    this.dataSetName = normalized.dataSetName
    this.schemaVersion = normalized.schemaVersion ?? 2
    this.resourceRelations = undefined
    this.viewCascades = normalized.viewCascades
    this.version = normalized.version
    this.pageId = normalized.pageId
    this.saveChangesConfig = normalized.saveChanges
    this.layout = normalized.layout
    this.linkDelegate.index.clearCascadeIndex()
    this._createTablesFromMetadata(normalized.tables)
    this.resourceRelations = normalized.resourceRelations?.map(relation => ResourceRelationDefinition.normalize(relation, this.tables))
    this.linkDelegate.index.rebuildDataLinks()
  }

    /** 执行 replace From Json 操作。 */
replaceFromJson(json: DataSetMetadata | Record<string, unknown> | string): void {
    this._assertNotDestroyed()
    const candidate = DataSet.fromJson(json)
    let normalized: DataSetMetadata
    try { normalized = normalizeDataSetMetadata(candidate.toJson()) } finally { candidate.destroy() }
    if (normalized.scenarioId !== this.scenarioId) {
      throw new Error('DataSet.replaceFromJson: 场景身份不可变更，请重新装配运行 DataSet')
    }

    for (const table of Object.values(this.tables)) {
      table.destroy()
      table.dataSet = undefined
    }

    this._applyNormalizedMetadata(normalized)
    this.subscriptionDelegate.rebindActiveSubscriptions()
  }

    /** 执行 list Snapshots 操作。 */
listSnapshots(options?: DataSetHistoryListOptions): DataSetHistorySnapshot[] {
    return listDataSetSnapshots(buildDataSetHistoryScope(this, options), options)
  }

    /** 读取 Snapshot。 */
getSnapshot(selector: DataSetSnapshotSelector, options?: DataSetHistoryListOptions): DataSetHistorySnapshot | null {
    return getDataSetSnapshot(buildDataSetHistoryScope(this, options), selector, options)
  }

    /** 执行 commit Snapshot 操作。 */
commitSnapshot(options?: DataSetCommitSnapshotOptions): DataSetHistorySnapshot {
    const latestHistoryVersion = this.listSnapshots(options)[0]?.version ?? 0
    const timestamp = options?.timestamp ?? Date.now()
    const nextVersion = options?.bumpVersion === false
      ? Math.max(this.version ?? 0, latestHistoryVersion)
      : Math.max(this.version ?? 0, latestHistoryVersion) + 1

    this.version = nextVersion

    const committed = commitDataSetSnapshot(this, {
      ...options,
      dataSetName: this.dataSetName,
      ...(options?.pageId !== undefined
        ? { pageId: options.pageId }
        : this.pageId !== undefined
          ? { pageId: this.pageId }
          : {}),
      version: nextVersion,
      timestamp,
    })

    if (committed) {
      return committed
    }

    return {
      id: `${nextVersion}-${timestamp}`,
      version: nextVersion,
      timestamp,
      dataSetName: this.dataSetName,
      ...(this.pageId !== undefined ? { pageId: this.pageId } : {}),
      ...(options?.label ? { label: options.label } : {}),
      ...(options?.summary ? { summary: options.summary } : {}),
      snapshot: this.toJson(),
      ...(options?.sourceData ? { sourceData: deepClone(options.sourceData) } : {}),
    }
  }

    /** 执行 restore Snapshot 操作。 */
restoreSnapshot(selector: DataSetSnapshotSelector, options?: DataSetHistoryListOptions): DataSetHistorySnapshot | null {
    const entry = this.getSnapshot(selector, options)
    if (!entry) return null
    this.replaceFromJson(entry.snapshot)
    this.version = entry.version
    return entry
  }

  // ===== 结构变更 =====

  /**
   * 动态添加一张表（含 default 视图）。
   * @returns 新建的 DataTable 实例
   * @throws 空间已释放或表名已存在时抛 Error
   */
  addTable(tableName: string, columns: DataColumn[]): DataTable {
    this._assertNotDestroyed()
    if (this.tables[tableName]) {
      throw new Error(`Table "${tableName}" already exists in DataSet "${this.dataSetName}"`)
    }

    const table = new DataTable(tableName, columns)
    return this._attachNewTable(table)
  }

  /**
   * 按需将原生表定义加入当前空间，保留模型绑定、资源、字段及命名视图配置。
   * 不替换已有表/视图/草稿，不查询数据、不授予权限、不绑定查询或保存owner；调用方继续绑定该资源的正式owner。
   * 新视图进入当前DataSet的订阅和释放链；重复表名、无效定义或已释放空间明确报错。
   */
  addTableFromJson(metadata: TableMetadata | Record<string, unknown>): DataTable {
    this._assertNotDestroyed()
    const table = DataTable.fromJson(metadata)
    try {return this._attachNewTable(table)}
    catch (cause) {table.destroy();throw cause}
  }

  private _assertNotDestroyed(): void {
    if (this.destroyed) throw new Error(`DataSet "${this.dataSetName}" has been destroyed`)
  }

  private _attachNewTable(table: DataTable): DataTable {
    if (this.tables[table.tableName]) throw new Error(`Table "${table.tableName}" already exists in DataSet "${this.dataSetName}"`)
    this.tables[table.tableName] = table
    table.setDataSet(this)
    table.forEachView(view => this._subscribeNewView(view))
    return table
  }

  /**
   * 检查指定表能否删除，不改变 DataSet。
   * 与 removeTable 共用完整 resourceRelations（含 filterExpression）及 viewCascades 引用校验。
   * @throws 表不存在或仍被关系/级联引用时抛 Error。
   */
  assertCanRemoveTable(tableName: string): void {
    this.assertRemovableTable(tableName)
  }

  /**
   * 删除未被数据资源关系或 DataView 输入级联引用的数据表。
   * fail-fast：若仍被 resourceRelations / viewCascades 引用，则拒绝删除。
   */
  removeTable(tableName: string): void {
    this._assertNotDestroyed()
    const table = this.assertRemovableTable(tableName)

    table.destroy()
    table.dataSet = undefined
    const { [tableName]: _removed, ...rest } = this.tables
    this.tables = rest
  }

  /** 执行表删除的完整无副作用预检并返回通过校验的表实例。 */
  private assertRemovableTable(tableName: string): DataTable {
    const table = this.tables[tableName]
    if (!table) throw new Error(`Table "${tableName}" not found in DataSet "${this.dataSetName}"`)

    const relatedRelation = (this.resourceRelations ?? []).find(
      rel => rel.parentTable === tableName || rel.childTable === tableName || this._relationReferencesTable(rel, tableName),
    )
    if (relatedRelation) {
      throw new Error(`Table "${tableName}" is referenced by resourceRelations, remove resource relation first`)
    }

    const relatedCascade = (this.viewCascades ?? []).find(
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

  private _relationReferencesTable(relation: DataResourceRelation, tableName: string): boolean {
    return ResourceRelationDefinition.referencesTable(relation.filterExpression, tableName)
  }

  /** 按唯一身份读取级联；旧 query 也可使用完整端点，歧义会报错。 */
  getCascade(selector: DataViewCascadeSelector): DataViewCascade | undefined {
    return this.linkDelegate.definition.getCascade(selector)
  }

  /**
   * 添加 DataResourceRelation（数据资源字段关系）。
   * @throws 引用的表/字段不存在或关系已重复时抛 Error
   */
  addResourceRelation(params: DataResourceRelationInput): DataResourceRelation {
    return this.linkDelegate.definition.addResourceRelation(params)
  }

  /**
   * 更新 DataResourceRelation。
   * 若存在多个同 parentTable→childTable 的关系，必须显式指定 parentField/childField 消歧。
   */
  updateResourceRelation(
    selector: {
      parentTable: string
      childTable: string
      relationId?: string
      parentField?: string
      childField?: string
    },
    updates: Partial<DataResourceRelation>,
  ): DataResourceRelation {
    return this.linkDelegate.definition.updateResourceRelation(selector, updates)
  }

  /**
   * 删除 DataResourceRelation。
   * @throws 关系不存在时抛 Error
   */
  removeResourceRelation(selector: {
    parentTable: string
    childTable: string
    relationId?: string
    parentField?: string
    childField?: string
  }): void
  removeResourceRelation(selector: {
    parentTable: string
    childTable: string
    relationId?: string
    parentField?: string
    childField?: string
  }): void {
    this.linkDelegate.definition.removeResourceRelation(selector)
  }

  /**
   * 添加 DataViewCascade（DataView 输入级联）。
   * @throws 级联引用非法或重复时抛 Error
   */
  addCascade(cascade: DataViewCascade): DataViewCascade {
    return this.linkDelegate.definition.addCascade(cascade)
  }

  /**
   * 更新 DataViewCascade。
   * 资源关系与输入级联独立；这里只校验 DataView 端点和字段绑定。
   */
  updateCascade(
    selector: DataViewCascadeSelector,
    updates: Partial<DataViewCascade>,
  ): DataViewCascade {
    return this.linkDelegate.definition.updateCascade(selector, updates)
  }

  /**
   * 删除 DataViewCascade。
   * @throws 级联不存在时抛 Error
   */
  removeCascade(selector: DataViewCascadeSelector): void {
    this.linkDelegate.definition.removeCascade(selector)
  }

  getFieldCascadeState(address: DataViewFieldCascadeAddress): DataViewFieldCascadeState {
    return this.linkDelegate.index.getFieldCascadeState(address)
  }

  refreshFieldCascade(address: DataViewFieldCascadeAddress): Promise<DataViewFieldCascadeState> {
    return this.linkDelegate.index.refreshFieldCascade(address)
  }

  onFieldCascadeChange(listener: (address: DataViewFieldCascadeAddress, state: DataViewFieldCascadeState) => void): () => void {
    return this.linkDelegate.index.onFieldCascadeChange(listener)
  }

  // ===== 数据访问 =====

  /**
   * 销毁 DataSet 及其所有 DataTable/DataView 的资源。
   *
   * 调用后：
   * - 所有 `onAnyViewChange` / `on('loadSuccess'|'loadError')` 订阅被清理
   * - 所有 DataView 的 destroy() 被调用（清理级联、CRUD、计算列、脏追踪等委托）
   * - 共享 HTTP 客户端引用被释放
   * - 标记为已销毁；结构注册和替换拒绝，重复释放不执行
   *
   * 使用场景：页面调用 dispose 时释放其拥有的 DataSet。
   */
  destroy(): void {
    if (this._destroyed) return
    this._destroyed = true
    this.linkDelegate.index.releaseForDestroy()

    // 1. 清理 DataSet 级别的事件订阅
    this.subscriptionDelegate.releaseAll()

    // 2. 销毁所有 DataTable 下的 DataView
    for (const table of Object.values(this.tables)) {
      table.forEachView(view => view.destroy())
    }

    // 3. 释放共享 HTTP 客户端引用
    this._sharedHttpClient = undefined
    this._appServices = undefined
    this._pageRoute = undefined
  }

  /** @internal 是否已销毁 */
  private _destroyed = false

  /** 数据集是否已被销毁 */
  get destroyed(): boolean {
    return this._destroyed
  }

  /**
   * 获取数据表
   * @param name 表名
   * @returns 数据表实例
   */
  getTable(name: string): DataTable | undefined {
    return this.tables[name]
  }

  /**
   * 获取已存在的数据视图（不会创建新视图）
   */
  getView(tableName: string, viewId = 'default'): DataView | undefined {
    const t = this.getTable(tableName)
    if (!t) return undefined
    return t.getView(viewId)
  }

  private _peerResolver: ((scenarioId: string) => DataSet | undefined) | undefined

  /**
   * 绑定同一页面运行实例中的同伴 DataSet 解析器；选项来源声明 scope 时经此解析，不推导首空间或同名表。
   * @returns 解除本次绑定。
   */
  bindPeerDataSets(resolver: (scenarioId: string) => DataSet | undefined): () => void {
    this._peerResolver = resolver
    return () => { if (this._peerResolver === resolver) this._peerResolver = undefined }
  }

  /**
   * 解析选项来源视图：无 scope 时 tableName 为本 DataSet 表键；有 scope 时为同伴 DataSet 的正式模型名称，scope 不得指向自身。
   * 同伴未绑定、未装配或已销毁时抛错；模型名称不唯一由完整视图键解析拒绝。
   */
  resolveOptionView(source: Readonly<{ scope?: string; tableName: string; viewId?: string }>): DataView | undefined {
    const viewId = source.viewId ?? 'default'
    if (source.scope === undefined) return this.getView(source.tableName, viewId)
    if (source.scope === this.scenarioId) throw new Error(`OPTION_SOURCE_SCOPE: 本空间选项来源不声明 scope ${source.tableName}@${viewId}`)
    const peer = this._peerResolver?.(source.scope)
    if (!peer || peer.destroyed) throw new Error(`OPTION_SOURCE_SCOPE: 选项来源空间未装配 ${source.scope}`)
    return resolveDataViewKey(buildDataViewKey(source.tableName, viewId, source.scope), peer)
  }

  // ===== 保存日志与保存执行 =====

  /** Capture the view instances and row selection before any asynchronous preflight. */
  prepareSaveJournal(options: DataSetSaveChangesOptions = {}): DataSetSaveJournal {
    return this.saveDelegate.journal.prepareSaveJournal(options)
  }

  /** 仅首次派发该实例尚未开始的原单阶段批次；批次替换、已派发或待核验时拒绝创建新提交。 */
  savePreparedChanges(batchId: string): Promise<CrudResult<DataSetSaveChangesResult>> {
    return this.saveChanges(this.saveDelegate.journal.preparedSaveOptions(batchId))
  }

  /** Capture the ordered phases under the same journal. */
  prepareSaveJournalPhases(phases: readonly DataSetSaveChangesOptions[]): DataSetSaveJournal {
    return this.saveDelegate.journal.prepareSaveJournalPhases(phases)
  }

  /** Cancel an explicitly prepared, never-dispatched save journal without touching view drafts. */
  cancelPreparedSaveJournal(options:DataSetSaveChangesOptions={},batchId?:string|null):DataSetSaveJournal{
    return this.saveDelegate.journal.cancelPreparedSaveJournal(options, batchId)
  }

  /** Explicitly abandon an unresolved journal after the owner has abandoned its source attempts. */
  abandonPreparedSaveJournal(batchId:string):DataSetSaveJournal{
    return this.saveDelegate.journal.abandonPreparedSaveJournal(batchId)
  }

  /** Release a fully settled journal while preserving edits made after its original capture. */
  releaseSettledSaveJournal(batchId:string):DataSetSaveJournal{
    return this.saveDelegate.journal.releaseSettledSaveJournal(batchId)
  }

  /** Current immutable projection of the original save batch; later drafts never replace an unresolved journal. */
  get saveJournal(): DataSetSaveJournal {
    return this.saveDelegate.journal.projectSaveJournal()
  }

  /** 消费资源层已确认的原派发对象。只结算已释放视图，不调来源或重发。 */
  settleConfirmedDetachedSaves(): DataSetSaveJournal {
    return this.saveDelegate.verification.settleConfirmedDetachedSaves()
  }

  /** Verify only the original unknown captures and retain the first error for UI diagnosis. */
  verifySaveJournal(): Promise<DataSetSaveJournal> {
    return this.saveDelegate.verification.verifySaveJournal()
  }

  /**
   * 按原批次核验指定实例持有的回执。批次结算后独立读取指定视图，不重发写入。
   * 读取失效、延期、失败或草稿清理失败均保留已取得的回执。
   */
  verifySaveJournalAndRead(options: DataSetSaveJournalReadOptions): Promise<DataSetSaveJournalReadResult> {
    return this.saveDelegate.verification.verifySaveJournalAndRead(options)
  }

  /** Resume only unfinished targets resolved by the original batch. */
  continueSaveJournal(): Promise<DataSetPhasedSaveResult> {
    return this.saveDelegate.execution.continueSaveJournal()
  }

  /** Retain the original draft and journal without cancelling, replaying, or replacing it. */
  retainSaveJournalDraft(): DataSetSaveJournal {
    return this.saveDelegate.journal.retainSaveJournalDraft()
  }

  /** Discard only a still-identical draft proven not applied; late edits force retention instead. */
  discardSaveJournalNotApplied(): DataSetSaveJournal {
    return this.saveDelegate.journal.discardSaveJournalNotApplied()
  }

  /** 保存当前实例的一条记录。原批次尚未结算时保留原状态、原草稿，拒绝新的独立保存。 */
  saveRecord(view: DataView, id: string | number, options?: DataSetSaveRecordOptions): Promise<DataSetSaveChangesResult> {
    return this.saveDelegate.execution.saveRecord(view, id, options)
  }

  /** 提交本实例单视图的变更，按实际回执结算。未确认提交只经原批次核验。 */
  saveView(view: DataView): Promise<DataSetViewSaveOutcome> {
    return this.saveDelegate.execution.saveView(view)
  }

  /**
   * 保存 DataSet 范围内的编辑态和 staged 变更。
   *
   * 默认保存所有有变更视图；如果传入 views，则只保存指定视图/行。
   * 场景视图先捕获请求配置与变更，再按原查询 owner 串行分组保存；各来源独立确认，不提供跨来源事务。
   * 中途抛错时已确认视图保留接纳结果，未确认视图保留变更，不返回汇总成功结果；本地 CRUD 视图按资源关系顺序提交。
   * 来源明确持有未知提交时，本轮仅核验所选视图的原捕获，不应用新编辑或派发其他视图；剩余修改须随后显式保存。
   */
  saveChanges(options: DataSetSaveChangesOptions = {}): Promise<CrudResult<DataSetSaveChangesResult>> {
    return this.saveDelegate.execution.saveChanges(options)
  }

  /**
   * 注册数据集保存的唯一后续动作。可选结算通知同步接收恢复或中断批次中实际确认的分项，
   * 只登记后续工作，不在原核验期间执行写入。取消函数同时释放两个回调。
   */
  setSaveCompletionHandler(
    handler?: DataSetSaveCompletionHandler,
    onRecovered?: DataSetSaveRecoveryHandler,
  ): () => void {
    return this.saveDelegate.execution.setSaveCompletionHandler(handler, onRecovered)
  }

  /**
   * 按阶段顺序提交跨来源变更（如先数据库正式记录、再文件引用）；不提供事务。
   * 每阶段必须显式列出视图；前一阶段的视图全部确认且无待提交变更后才进入下一阶段。
   * 失败或结果未确认时停止并返回已执行阶段的回执；再次调用从首个仍有未确认或待提交变更的阶段继续，
   * 未确认提交交原执行器核验，不重放已完成阶段。
   */
  saveChangesInPhases(phases: readonly DataSetSaveChangesOptions[]): Promise<DataSetPhasedSaveResult> {
    return this.saveDelegate.execution.saveChangesInPhases(phases)
  }

  /**
   * 经原保存入口核验本实例在选择范围内的未确认提交（执行器只回读、不重放）。
   * 按视图报告已接纳、来源证实未生效或仍未知，保留原批次；partial不能解释为整体未生效。
   * 未知结果携带原错误并保留捕获，新编辑和未派发来源不参与本次核验。
   * @param selected 由本 DataSet 持有的原视图实例。省略时核验本实例全部待核验视图。
   */
  resolveUnconfirmedSaves(selected?: readonly DataView[]): Promise<DataSetSaveResolution> {
    return this.saveDelegate.verification.resolveUnconfirmedSaves(selected)
  }

  /**
   * 调用方已自行回读比对时，明确放弃本实例未确认提交的核验；不撤销服务端写入，不丢弃草稿。
   * 执行器不支持放弃的视图（如文件资源）保持待核验，仍经原保存入口核验。
   */
  abandonUnconfirmedSaves(): void {
    this.saveDelegate.verification.abandonUnconfirmedSaves()
  }

  /**
   * 明确丢弃指定视图的本地修改并放弃其未确认提交核验，再按给定顺序重新查询；不撤销服务端可能已生效的写入。
   * 查询级联子视图应一并列出，父视图在前。
   */
  discardAndReload(options: DataSetDiscardAndReloadOptions): Promise<void> {
    return this.saveDelegate.verification.discardAndReload(options)
  }

  // ===== 序列化 =====

  /**
   * 序列化为 JSON 友好的元数据对象
   * @returns 数据集元数据
   */
  toJson(): DataSetMetadata {
    const tables: Record<string, TableMetadata> = {}
    for (const [n, t] of Object.entries(this.tables)) {
      tables[n] = t.toJson()
    }
    const result: DataSetMetadata = {
      schemaVersion: this.schemaVersion,
      dataSetName: this.dataSetName,
      tables,
    }
    if (this.scenarioId !== undefined) result.scenarioId = this.scenarioId
    if (this.resourceRelations !== undefined) result.resourceRelations = this.resourceRelations
    if (this.viewCascades !== undefined) result.viewCascades = this.viewCascades
    if (this.version !== undefined) result.version = this.version
    if (this.pageId !== undefined) result.pageId = this.pageId
    if (this.saveChangesConfig !== undefined) result.saveChanges = this.saveChangesConfig
    if (this.layout !== undefined) result.layout = this.layout
    return result
  }

  // ===== 反序列化工厂方法 =====

  /**
   * 从 JSON 对象或 JSON 字符串创建数据集实例。
   *
   * 支持：
   * 1. canonical DataSet 元数据对象
   * 2. pagedata.json 原始对象（任意 key-value）
   * 3. 上述两种结构的 JSON 字符串
   *
   * 明确拒绝历史 `{ dataset: ... }` 包裹结构，避免模型层同时维护两套顶层事实源。
   *
   * @param json 数据集元数据对象、pagedata 原始对象或 JSON 字符串
   * @returns 数据集实例
   */
  static fromJson(json: DataSetMetadata | Record<string, unknown> | string): DataSet {
    if (typeof json === 'string') {
      let parsed: unknown
      try {
        parsed = JSON.parse(json)
      } catch {
        throw new Error('DataSet.fromJson: 无效的 JSON 数据')
      }

      if (!isRecord(parsed)) {
        return DataSet.fromJson({ value: parsed })
      }

      return DataSet.fromJson(parsed)
    }

    const rawJson: Record<string, unknown> = { ...json }

    const wrappedDataSetCandidate = dataSetAsRecord(rawJson['dataset'])
    if (
      !('tables' in rawJson)
      && wrappedDataSetCandidate
      && ('tables' in wrappedDataSetCandidate || 'dataSetName' in wrappedDataSetCandidate)
    ) {
      throw new Error('DataSet.fromJson: 不再支持 dataset 包裹结构，请传入 canonical DataSetMetadata')
    }

    const directDataSetCandidate = 'tables' in rawJson ? rawJson : null
    const canonicalCandidate = directDataSetCandidate

    // 情形 1：直接根级 DataSet → 规范化后透传
    if (canonicalCandidate) {
      return new DataSet(buildCanonicalDataSetConfig(canonicalCandidate))
    }

    const rawPageData = rawJson

    // 情形 2：将整个 pagedata 的每个 key 归一化为一张表
    const tables: Record<string, Omit<TableMetadata, 'tableName'> & { tableName: string }> = {}

    for (const [key, val] of Object.entries(rawPageData)) {
      // 数组 → 表格行
      if (Array.isArray(val)) {
        const rows: DataRow[] = []
        let columns: DataColumn[] = []

        if (val.length === 0) {
          columns = []
        } else if (isRecord(val[0])) {
          // 对象数组：以第一个元素的键推断列
          const sample = dataRowFromRecord(val[0])
          columns = inferColumnsFromRecord(sample)
          for (const r of val) {
            if (isRecord(r)) rows.push(dataRowFromRecord(r))
          }
        } else {
          // 基础类型数组：单列 value
          columns = [{ name: 'value', type: inferColumnType(val[0]), label: 'value' }]
          for (const r of val) rows.push(dataRowFromValue(r))
        }

        tables[key] = { tableName: key, columns, views: { default: { rows } } }
        continue
      }

      // 对象 → 单行表
      const obj = dataSetAsRecord(val)
      if (obj !== null) {
        const columns = inferColumnsFromRecord(obj)
        const row = dataRowFromRecord(obj)
        tables[key] = { tableName: key, columns, views: { default: { rows: [row] } } }
        continue
      }

      // 基础类型 → 单列单行表
      tables[key] = {
        tableName: key,
        columns: [{ name: 'value', type: inferColumnType(val), label: 'value' }],
        views: { default: { rows: [dataRowFromValue(val)] } },
      }
    }

    // 构造函数会自动设置单行表的 currentRow
    return new DataSet({ dataSetName: 'PageDataSet', tables })
  }

  /** Parse the backend-owned independent Dataset Plan and materialize a native DataSet. */
  static fromRuntimeDataSetPlan(raw: string, options: CompileRuntimeDataSetPlanOptions & Readonly<{expectedScenarioId?: string}> = {}): DataSet {
    const plan = parseRuntimeDataSetPlanFile(raw, options.expectedScenarioId)
    return new DataSet(buildCanonicalDataSetConfig(compileRuntimeDataSetPlan(plan, options).metadata))
  }
}
