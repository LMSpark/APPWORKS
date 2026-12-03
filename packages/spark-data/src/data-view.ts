/**
 * @module @spark-appworks/spark-data:data-view
 * 职责：提供 spark-data 数据管线中的 data view 能力，支撑 DataSet、DataTable、DataView、树或 CRUD 状态协作。
 * 边界：保持框架无关，只维护数据模型和操作协议，不导入 Vue、Element Plus 或应用路由。
 * AI用途：处理页面数据绑定、DataViewKey、行状态、树结构或 CRUD 行为时，用本模块确认数据层语义。
 */
/**
 * DataView — 数据视图，SPARK 数据层的统一交互枢纽。
 * 引用链：DataView → DataTable → DataSet。
 * 级联加载：子订阅父，父不知子。
 * 请求编排：requestData(上行) / refresh(下行) / requestState(唯一状态源)。
 * 委托分工：CrudDelegate / CascadeDelegate / SelectionDelegate / etc.
 */

import { parseViewMetadataInput } from './metadata'
import {DataTreeField} from './core/tree-field'
import type {
  DataRow, ViewMetadata, SortExpression,
  QueryParams, DataColumn, DataViewQueryCascade,
  CrudResult, CrudOperationConfig, DataViewRefreshResult,
  DataSource,
  AggregateResultRow,
  FlatTreeNode, TreePath, NestedTreeSearchResult, NestedTreeNode,
  TreeConfig, AggregateColumnConfig, CrudApi,
  CommitMode, RetrieveRecordOptions,
  SparkEventEmitter,
  DataViewApplyEditingRowsResult,
  DataViewFieldProjection, DataViewQueryContext, DataColumnOptionsView,
} from './types'

import { DataViewFilter } from './query/filter/data-view-filter'
import {DataViewParentResult} from './query/data-view-parent-result'
import { DataViewQuery } from './query/data-view-query'
import type {
  DataViewSourceSnapshot, DataViewSourceAdoptOptions,
  DataViewSourceVersion, DataViewSourceHistoryStatus, DataViewSourceWriteAttemptStatus,
} from './query/data-view-source'
import {DataViewFilterLookup} from './query/filter/data-view-filter-lookup'
import { DataViewQueryCascadeInputs } from './strategies/cascade/query-cascade-inputs'
import { DataViewFilterLocal } from './query/filter/data-view-filter-local'
import type { DataViewFilterTree } from './query/filter/data-view-filter-contract'
import { RequestState } from './types'
import type { TreeManager } from './node-tree/tree-manager'
import type { DataTable } from './data-table'
import type { DataSet } from './dataset'
import type { CrudService } from './strategies/crud/crud-service'
import type { DataValidator } from './validation/validation'
import { Logger, toErrorMessage, toError } from '@spark-appworks/spark-utils'
import { createEventEmitter } from './core/event-emitter'
import type { DataFieldMemberEdit, DataFieldMemberRef } from './core/data-field-member'
import { isDataRow } from './core/data-row-guards'
import { assertNoSeparator } from './core/utils'
import { CrudDelegate } from './strategies/crud/crud-delegate'
import { CascadeDelegate } from './strategies/cascade/cascade-delegate'
import { SelectionDelegate } from './strategies/selection/selection-delegate'
import { LocalMutationDelegate } from './strategies/crud/local-mutation-delegate'
import { PrimaryKeyDelegate } from './strategies/primary-key-delegate'
import { ComputedColumnDelegate } from './strategies/computed-column-delegate'
import { DirtyTrackingDelegate } from './strategies/crud/dirty-tracking-delegate'
import { AggregateDelegate } from './strategies/aggregate-delegate'
import { SourceLifecycleDelegate } from './strategies/query/source-lifecycle-delegate'
import { OptionQueryDelegate } from './strategies/query/option-query-delegate'
import { LocalFilterDelegate } from './strategies/query/local-filter-delegate'
import { TreeDelegate } from './strategies/tree/tree-delegate'
import { EditingRowsDelegate } from './strategies/editing/editing-rows-delegate'
import { QueryFieldAccessDelegate } from './strategies/query/field-access-delegate'
import { QueryReadResultDelegate } from './strategies/query/read-result-delegate'
import { NewRowDelegate } from './strategies/query/new-row-delegate'
import { QuerySaveDelegate } from './strategies/query-save/query-save-delegate'
import { QuerySaveDispatchDelegate } from './strategies/query-save/query-save-dispatch-delegate'
import type { RowDiff, SaveChangesData } from './strategies/crud/dirty-tracking-delegate'

import type { DataViewActionState, DataViewFieldAccess } from './data-view-field-access'
import type { DataViewEventMap } from './data-view-events'
import type {
  DataViewDomainPreflight, DataViewDomainPreflightInput,
  DataViewOptionQueryOptions, DataViewQueryBindingOptions,
  DataViewQueryExecutor, DataViewQueryIdentity, DataViewQueryResult, DataViewQueryRow,
  DataViewQuerySaveTarget,
  DataViewQuerySaveValidationInput, DataViewRefreshRequest, DataViewResourceIdentity,
} from './data-view-query-save-types'
import { sameQueryReplacementValue } from './data-view-query-replacement'
import {
  dataRowFromPartial, dataViewRowFromRecord, normalizeServerRowsData, withoutPermissionWireFields,
} from './data-view-rows'
import { DataViewUnsavedChangesError } from './data-view-unsaved-changes-error'
import type { DataSetSaveResolution } from './data-view-save-resolution'
import type {
  DataViewChildRowInput, DataViewNewRowIdentity, DataViewRecomputeColumnsOptions, DataViewServerRowsPayload,
} from './data-view-public-types'

export type { DataViewSaveResolution, DataSetSaveResolution } from './data-view-save-resolution'
export type {
  DataViewRecomputeColumnsOptions, DataViewServerRowsPayload, DataViewNewRowIdentity, DataViewChildRowInput,
} from './data-view-public-types'
export type { DataViewSaveDispatchProof } from './data-view-query-save-types'

/** 来源已核验本次派发全部未生效；证明只绑定收到的change对象，不暴露内容或跨意图复用。 */
export class DataViewSaveNotAppliedError extends Error {
  #changes: ReadonlySet<object>
  /** @param changes 本次save实际收到的change对象，不能用克隆或旧请求代替。 @param message 来源明确核验未生效的说明。 */
  constructor(changes: readonly object[], message: string) {
    super(message)
    this.name = 'DataViewSaveNotAppliedError'
    this.#changes = new Set(changes)
  }
  /** @internal 仅供原保存链核对来源证明，不按异常文案或pending状态推断。 */
  appliesTo(change: object): boolean {return this.#changes.has(change)}
}

// ─────────────────────────────────────────────
// DataView 类
// ─────────────────────────────────────────────

/** @internal DataSet 原回执后置读取使用的视图范围捕获。 */
export const captureDataViewReadbackScope = Symbol('captureDataViewReadbackScope')
export const captureDataViewPendingDraft = Symbol('captureDataViewPendingDraft')
export const captureDataViewSaveIntent = Symbol('captureDataViewSaveIntent')

/**
 * DataView - 单个表视图的数据操作子模块。
 * 查询失败保留旧结果并暂停写入；重试成功才恢复，等待期间的编辑必须显式处理。
 *
 */
export class DataView implements DataSource {
  private _onRequestComplete = ''
  private readbackScopeRevision = 0

  /** 查询完成后的页面函数名；空字符串禁用。宿主消费requestCompleted，数据层不执行页面脚本。 */
  get onRequestComplete(): string {return this._onRequestComplete}
  set onRequestComplete(value: string) {
    const name = DataViewQuery.parseCompletionHandler(value)
    this.assertResultReplacementAllowed()
    if (name === this._onRequestComplete) return
    this._onRequestComplete = name
    this.emitConfigChanged()
  }

  private emitRequestCompleted(): void {
    if (this._isDestroyed || this.requestState !== RequestState.Loaded) return
    try {this.events.emit('requestCompleted')}
    catch (error) {this.logger.error(`requestCompleted [${this.tableName}@${this.viewId}]: ${toErrorMessage(error)}`)}
  }

  // ─────────────────────────────────────────────
  // DataTable 引用（运行时注入，由 DataTable 在 attach 时赋值）
  // ─────────────────────────────────────────────

  /** 内部存储的 DataTable 引用（运行时由 DataTable.attach 注入） */
  private _dataTable: DataTable | null = null

  /** 列名→列定义缓存 */
  private _columnMap?: Map<string, DataColumn>

  /** 所属 DataTable（赋值时自动重编译计算列）。未 attach 时返回 null，便于任意响应式代理安全读取。 */
  get dataTable(): DataTable | null {
    return this._dataTable
  }
  set dataTable(table: DataTable) {
    this._dataTable = table
    this._rebuildColumnMap()
    // 统一注册 _pk 计算列（单列 / 多列 / 默认 'id' 均覆盖）
    this._primaryKeyDelegate.ensurePkColumn()
    // 注入 _pk 列元数据（table.columns + _columnMap）
    this._ensurePkColumnMeta(table)
    this._computedDelegate.invalidateCache()
    this._computedDelegate.syncFromConfig()
    if (this.rows.length > 0) this.recomputeColumns()
    if (this._shouldApplyStaticLocalFilter() && (this.filterExpression !== undefined || this.scopeFilter !== undefined) && this.rows.length > 0) {
      this._syncStaticLocalFilterRows()
    }
    this.emitConfigChanged()
  }

    /** 数据表名。 */
tableName: string
    /** 视图标识。 */
viewId: string

  /** 当前模型视图对 DataTable 资源字段的稳定投影。 */
  fieldProjection: readonly DataViewFieldProjection[] = []

  private _queryContext: DataViewQueryContext = {}

  /** 每次查询的输入参数；整体替换通知配置消费者，不自动查询或清除编辑/未知提交。原地修改仍须显式刷新。 */
  get queryContext(): DataViewQueryContext {return this._queryContext}
  set queryContext(value: DataViewQueryContext) {
    if (value === this._queryContext) return
    let changed = true
    try {changed = JSON.stringify(value) !== JSON.stringify(this._queryContext)} catch { /* 非JSON输入仍保留原赋值语义，由查询入口校验。 */ }
    this._queryContext = value
    if (!changed) return
    if (this.currentLoadRequestId > 0 || this.requestState === RequestState.Preparing) {
      this.currentLoadRequestId++
      this._resultStale = true
      this.setRequestState(RequestState.Idle)
    }
    this.emitConfigChanged()
  }

  private _queryConfig: NonNullable<ViewMetadata['queryConfig']> = Object.freeze({})
  private _newRowFields: readonly string[] | undefined

  /** 普通新行的完整输入范围；不改变columns或既有行权限。配置改变使原查询失效，未保存/未知提交不能被替换。 */
  get newRowFields(): readonly string[] | undefined { return this._newRowFields }
  set newRowFields(value: readonly string[] | undefined) {
    this.assertResultReplacementAllowed()
    const candidate: unknown = value
    if (candidate !== undefined && (!Array.isArray(candidate) || candidate.some((field: unknown) => typeof field !== 'string' || field.length === 0
      || field.trim() !== field || field === '_pk' || field.startsWith('lingma_sys_')) || new Set(candidate).size !== candidate.length)) {
      throw new TypeError('DATA_VIEW_NEW_ROW_FIELDS: 新行范围须为不重复的普通字段名')
    }
    if (JSON.stringify(value) === JSON.stringify(this._newRowFields)) return
    this._newRowFields = value === undefined ? undefined : Object.freeze([...value])
    if (this.currentLoadRequestId > 0 || this.requestState === RequestState.Preparing) this.currentLoadRequestId++
    this._resultStale = true
    this.setRequestState(RequestState.Idle)
    this.emitConfigChanged()
  }

  /** 持久查询配置，所有刷新入口复用；整体赋值，空对象恢复默认。变更使旧结果及在途请求失效，不自动查询。 */
  get queryConfig(): NonNullable<ViewMetadata['queryConfig']> { return this._queryConfig }
  set queryConfig(value: NonNullable<ViewMetadata['queryConfig']>) {
    const config = DataViewQuery.parse(value)
    this.assertResultReplacementAllowed()
    if (JSON.stringify(config) === JSON.stringify(this._queryConfig)) return
    const parentChanged = JSON.stringify(config.parentResult) !== JSON.stringify(this._queryConfig.parentResult)
    if (parentChanged && config.parentResult && this._dataTable?.dataSet) DataViewParentResult.resolve(this, config)
    const autoQueryOnly = DataViewQuery.differsOnlyInAutoQuery(config, this._queryConfig)
    if (this._queryConfig.cacheType && this._queryConfig.cacheType !== 'none' && config.cacheType !== this._queryConfig.cacheType) {
      this.#queryExecutor?.invalidateQueryCache?.()
    }
    this._queryConfig = config
    if (autoQueryOnly) {
      this.emitConfigChanged()
      return
    }
    if (this.currentLoadRequestId > 0 || this.requestState === RequestState.Preparing) this.currentLoadRequestId++
    this._resultStale = true
    this.setRequestState(RequestState.Idle)
    this.emitConfigChanged()
    if (parentChanged && this._dataTable?.dataSet) {
      if (this.currentLoadRequestId > 0 || this.#queryResult || this.rows.length > 0) this.resetState()
      this.cascade.setupCascade()
    }
  }

    /** 行数据集合。 */
rows: DataRow[] = []

  /** 与当前 rows 同一次查询登记的后端最终权限事实。 */

  #queryExecutor: DataViewQueryExecutor | undefined
  /**
   * 本次查询结果接纳前的业务校验，可异步补查必要关联；不替换查询owner、结果或权限。
   * 抛错使本次请求失败并保留旧结果；校验期间若被新查询替代，旧结果及错误均不接纳。
   * 仅属于运行实例，不写入视图配置；不适用于保存回执或本地行替换。
   */
  validateQueryResult: ((result: DataViewQueryResult) => void | Promise<void>) | undefined
  #resourceIdentity: DataViewResourceIdentity | undefined
  #parentResultGuard: (() => void) | undefined
  #queryResult: DataViewQueryResult | undefined
  #refreshingSavedRowPermissions = false
  #queryResultRefreshIdentity: string | undefined
  #computedQueryToken: object | undefined
  #queryOriginalRows = new WeakMap<DataRow, DataViewQueryRow>()
  #ingestingQueryResult = false

  /**
   * 仅预检当前实例能否绑定此查询/保存责任方及候选资源身份，不绑定、不查询、不改状态或发事件。
   * 初始结果的内容、接纳回调及计算仍在正式绑定执行；预检通过不保留位置，正式绑定会重验。
   */
  assertCanBindQueryExecutor(executor: DataViewQueryExecutor, options?: DataViewQueryBindingOptions): void {
    this.checkDestroyed()
    if (this.#queryExecutor === executor) {
      if (options?.resource.resourceType !== this.#resourceIdentity?.resourceType
        || options?.resource.resourceId !== this.#resourceIdentity?.resourceId || options?.initialResult) {
        throw new Error('DATA_VIEW_QUERY_IDENTITY: 查询 owner 不可改绑或覆盖结果')
      }
      this.queryIdentity()
      return
    }
    if (this.#queryExecutor !== undefined || this.currentLoadRequestId !== 0) {
      throw new Error('DATA_VIEW_QUERY_IDENTITY: 查询 owner 不可改绑，请重新装配运行 DataSet')
    }
    this.assertResultReplacementAllowed()
    this.queryIdentity(options?.resource)
  }

  /** 一次运行只绑定一个查询/保存 owner；非后端资源须显式绑定资源身份，初始结果由同一 owner 提供。改绑须重新装配。 */
  bindQueryExecutor(executor: DataViewQueryExecutor, options?: DataViewQueryBindingOptions): void {
    this.assertCanBindQueryExecutor(executor, options)
    if (this.#queryExecutor === executor) return
    this.#resourceIdentity = options ? {...options.resource} : undefined
    try {
      this.queryIdentity()
      this.#queryExecutor = executor
      if (options?.initialResult) {
        this.ingestQueryResult(options.initialResult, this.refreshIdentity())
        this.setRequestState(RequestState.Loaded)
      }
      if (this.rows.length) this.recomputeColumns()
      this.emitConfigChanged()
    } catch (error) {this.#resourceIdentity = undefined; this.#queryExecutor = undefined; throw error}
  }

  /** 当前视图是否已由 DataTable owner adapter 装配；派生视图不得重复改绑到源视图的实例。 */
  hasQueryExecutorBinding(): boolean {
    return this.#queryExecutor !== undefined
  }

  private assertDerivedQueryAllowed(use: 'named-view' | 'options'): void {
    if (this.#queryExecutor?.derivedQueries === 'bound-view-only') {
      throw new Error(`DATA_VIEW_DERIVED_QUERY_UNSUPPORTED: 本绑定来源不支持派生查询 ${use}`)
    }
  }

  /**
   * 在同一DataTable创建独立命名查询视图，复用查询owner和查询配置，不复制行、选择、草稿或权限。
   * 辅助查询不继承页面完成函数；确需完成动作的消费者须显式配置onRequestComplete。
   * @param viewId 新视图身份，须在所属模型内唯一。
   * @returns 由DataTable持有的视图；使用方释放时调用dataTable.destroyView。
   * @throws 源已释放、无所属表、视图身份重复或来源只允许原绑定实例时拒绝创建。
   */
  createQueryView(viewId: string): DataView {
    this.checkDestroyed()
    this.assertDerivedQueryAllowed('named-view')
    const table = this.dataTable
    if (!table || table.dataSet?.destroyed || table.getView(this.viewId) !== this) throw new Error('DATA_VIEW_QUERY_IDENTITY: 源视图未注册')
    if (!viewId.trim() || viewId.includes('@')) throw new Error('DATA_VIEW_QUERY_IDENTITY: 视图名称无效')
    const view = table.addView(viewId)
    try {
      if (view.primaryKey !== this.primaryKey) view.primaryKey = this.primaryKey
      view.configure({...structuredClone(this.toJson()), page: 1, onRequestComplete: ''})
      if (this.#queryExecutor && !view.hasQueryExecutorBinding()) view.bindQueryExecutor(this.#queryExecutor,
        this.#resourceIdentity ? {resource: this.#resourceIdentity} : undefined)
      return view
    } catch (error) {table.destroyView(viewId); throw error}
  }

  /**
   * 预览绑定资源的远端来源，不替换查询结果或未提交修改。
   * @returns 原文及本地基线版本；不存在的远端以content:null表达。
   * @throws 无显式来源适配、身份失效或远端读取失败时拒绝。
   */
  async previewSource(): Promise<DataViewSourceSnapshot> { return this.sourceLifecycleDelegate.preview() }

  /** 列出原查询来源的真实历史版本，不读取业务行或改变当前草稿；来源须显式提供历史能力。 */
  async listSourceVersions(): Promise<readonly DataViewSourceVersion[]> { return this.sourceLifecycleDelegate.listVersions() }

  /** 按存储版本身份预览历史原文；内容不替代当前查询结果，恢复须转为定义视图的变更再保存。 */
  async previewSourceVersion(version: string | number): Promise<string> { return this.sourceLifecycleDelegate.previewVersion(version) }

  /** 读取原来源适配器持有的快照提交状态；scope、文本和文件适配器状态不暴露给页面。 */
  getSourceHistoryStatus(): DataViewSourceHistoryStatus { return this.sourceLifecycleDelegate.historyStatus() }

  /** 只读核验来源适配器捕获的原快照attempt；不提交、清理或覆盖当前DataView草稿。 */
  async verifySourceHistoryAttempt(): Promise<DataViewSourceHistoryStatus> {
    return this.sourceLifecycleDelegate.verifyHistoryAttempt()
  }

  /** 历史回执已被页面业务接收后清除适配器待交付标记；不影响来源版本本身。 */
  acknowledgeSourceHistoryAttempt(): void { this.sourceLifecycleDelegate.acknowledgeHistoryAttempt() }

  /** 核验由同一DataSet文件来源适配器持有的正文保存attempt；不会重放原上传。 */
  async verifySourceWriteAttempt(): Promise<DataViewSourceWriteAttemptStatus> { return this.sourceLifecycleDelegate.verifyWriteAttempt() }

  /** 用户显式执行来源声明支持的同目标同正文补偿；未核实 attempt 或非working replacement会拒绝。 */
  async retrySourceWriteAttempt(): Promise<DataViewSourceWriteAttemptStatus> { return this.sourceLifecycleDelegate.retryWriteAttempt() }

  /** 领域结果交付完成后消费已核验的正文保存适配器attempt。 */
  acknowledgeSourceWriteAttempt(): void { this.sourceLifecycleDelegate.acknowledgeWriteAttempt() }

  /** 为已保存且同源视图均干净的资源创建快照并返回适配器回执；异步编辑、来源切换或释放均拒绝旧操作。 */
  async createSourceVersion(onAttempt?: (attempt: DataViewSourceHistoryStatus) => void): Promise<DataViewSourceHistoryStatus> {
    return this.sourceLifecycleDelegate.createVersion(onAttempt)
  }

  /**
   * 再核对已预览的来源并接纳；只在存储核验成功后取消明确指定视图的修改。
   * @param snapshot 已展示的原文及版本，资源适配核对当前存储后才能应用。
   * @param options 允许放弃的同源视图；其余草稿及在途新修改会阻止采用。
   * @returns 来源已应用；查询结果由调用流程按需refresh，不隐式加载其他工作区。
   * @throws 远端变化、读取失败、其他草稿、身份或异步状态改变时保留本地修改并拒绝。
   */
  async adoptSource(snapshot: DataViewSourceSnapshot, options: DataViewSourceAdoptOptions = {}): Promise<void> {
    await this.sourceLifecycleDelegate.adopt(snapshot, options)
  }

  /**
   * Query one complete option set without replacing this view's rows or query permission.
   * @throws 来源声明只允许原绑定实例时在捕获输入及查询前拒绝；选项结果不完整或不可读时拒绝。
   */
  async queryOptionRows(options: DataViewOptionQueryOptions): Promise<DataRow[]> {
    return this.optionQueryDelegate.queryOptionRows(options)
  }

  /**
   * 读取尚未加入视图的新行字段访问合同，不读业务值、不创建行、不查询或保存。
   * 仅沿当前正式查询上下文呈现已有新增字段权限；不会授予额外权限。
   * 查询输入变化、结果失效或视图销毁后拒绝旧权限；addRow/save 仍独立执行原守卫。
   * @param field 正式 DataTable 中待输入的字段名。
   * @returns 该字段对当前查询新行的只读呈现/写入合同；未知或不可写字段返回拒绝结果。
   */
  newRowFieldAccess(field: string): DataViewFieldAccess {
    return this.queryFieldAccessDelegate.newRowFieldAccess(field)
  }


  /** 当前有效查询owner是否明确支持独立正式身份新增；本地配置/数组视图返回 false。 */
  get supportsExplicitIdentityCreate(): boolean {
    return this.queryFieldAccessDelegate.supportsExplicitIdentityCreate()
  }

  /** 当前正式查询是否声明了结果主键；显式主键不得绕过 DataView identity API 或由外层批量 CRUD 直写。 */
  get requiresExplicitIdentitySubmission(): boolean {
    return this.queryFieldAccessDelegate.requiresExplicitIdentitySubmission()
  }

  /** 返回字段双通道呈现；本视图新增草稿按当次新增可用性编辑声明字段，既有行仍消费原字段权限。查询失效暂停写入。 */
  fieldAccess(row: DataRow | null, field: string): DataViewFieldAccess {
    return this.queryFieldAccessDelegate.fieldAccess(row, field)
  }

  private queryNewRowColumn(context: DataViewQueryResult, field: string): DataColumn | undefined {
    return this.queryFieldAccessDelegate.queryNewRowColumn(context, field)
  }

  /** @internal Configured calculations consume only fields visible in this view's current query. */
  computedInputIsVisible(row: DataRow, field: string): boolean {
    return this.queryFieldAccessDelegate.computedInputIsVisible(row, field)
  }

  /** @internal Independent generation token for computed reads; never exposes the query owner context. */
  computedQueryToken(): object | undefined { return this.#computedQueryToken }

  /** 新增呈现来自原查询模型权限，旧结果期间只保留展示。 */
  addActionState(available = true): DataViewActionState {
    return this.queryFieldAccessDelegate.addActionState(available)
  }

  /** 本视图待新增草稿沿同次A，其余记录沿E；只控制呈现，不授予保存权限。 */
  editActionState(row: DataRow | null, available = true): DataViewActionState {
    return this.queryFieldAccessDelegate.editActionState(row, available)
  }

  /** 删除呈现消费后端行权限。 */
  deleteActionState(row: DataRow | null, available = true): DataViewActionState {
    return this.queryFieldAccessDelegate.deleteActionState(row, available)
  }

  /** 树行新增子行呈现消费后端 c，不由模型新增权限推测。 */
  createChildActionState(row: DataRow | null, available = true): DataViewActionState {
    return this.queryFieldAccessDelegate.createChildActionState(row, available)
  }

  /** 查看只消费已登记返回行的身份。 */
  viewActionState(row: DataRow | null, available = true): DataViewActionState {
    return this.queryFieldAccessDelegate.viewActionState(row, available)
  }

  private queryIdentity(resource: DataViewResourceIdentity | undefined = this.#resourceIdentity): DataViewQueryIdentity {
    return this.queryReadResultDelegate.queryIdentity(resource)
  }

  private currentQueryResult(): DataViewQueryResult | undefined {
    return this.queryReadResultDelegate.currentQueryResult()
  }

  /** 从本次已加载结果读取当前父行的正式子结果；不按业务主键回找，不发起第二次查询。 */
  readChildResult(modelName: string): DataViewQueryResult {
    return this.queryReadResultDelegate.readChildResult(modelName)
  }

  /** 捕获当前父行与原结果代次；仅保存引用和校验器，不复制业务行或权限。 */
  captureChildResult(modelName: string): Readonly<{
    /** 原owner提供的直接子结果。 */
    result: DataViewQueryResult
    /** 本次公开父行引用，null表示未选父行。 */
    parentRow: DataRow | null
    /** 原父查询请求代次，同键刷新也必须重新捕获。 */
    version: number
    /** 复核当前父行、查询代次、结果与执行域仍然一致。 */
    assertCurrent: () => void
  }> {
    return this.queryReadResultDelegate.captureChildResult(modelName)
  }

  /** 当前查询结果的语义；未查询的视图不声明结果种类。 */
  get resultKind(): DataViewQueryResult['resultKind'] { return this.queryReadResultDelegate.resultKind() }
  /** 来源是否明确报告总数；false表示未知，undefined表示结果未声明此能力。 */
  get countReported(): boolean | undefined { return this.queryReadResultDelegate.countReported() }
  /** 当次原查询结果已确认的下一页状态，不另外维护分页真源。 */
  get nextPageAvailable(): boolean | undefined { return this.queryReadResultDelegate.nextPageAvailable() }
  /** 来源报告的实际键，仅作结果信息，不授予实体操作身份。 */
  get reportedPrimaryKey(): string | undefined { return this.queryReadResultDelegate.reportedPrimaryKey() }

  /**
   * 捕获当前已加载的正式查询结果身份，包含空结果；不复制行、权限或查询凭据。
   * @returns 复核原结果、请求代次、查询输入及所属实例的函数；同值刷新也使原证明失效。
   * @remarks 仅证明查询身份，字段读取仍须消费fieldAccess或captureReadRow。
   */
  captureReadResult(): () => void {
    return this.queryReadResultDelegate.captureReadResult()
  }

  /**
   * 捕获已加载原查询行的指定正式可读字段证明；不公开权限凭据或复制整页。
   * @param row 本视图rows中的原生行；不接纳同值副本、编辑覆盖或外部行。
   * @param fields 非空且不重复的字段名；不接受隐藏、脱敏、框架控制或本地计算字段。
   * @returns 同步复核原查询/行/字段的函数，查询、作用域或原值变化时拒绝。
   */
  captureReadRow(row: DataRow, fields: readonly string[]): () => void {
    return this.queryReadResultDelegate.captureReadRow(row, fields)
  }

  /**
   * 读取当前结果的独立展示快照。仅输出已声明字段，隐藏值省略、脱敏值替换为掩码，排除内部主键与查询凭据。
   * 不包含未提交编辑；分页信息来自同一视图。正式查询未完成、失败或已被查询链标记失效时拒绝读取旧结果。
   * 本地配置视图可以直接读取；此方法不授予保存权限，也不执行查询或序列化设计配置。
   */
  readSnapshot(): {fields: string[]; rows: DataRow[]; total: number; page: number; pageSize: number; countReported?: boolean; nextPageAvailable?: boolean} {
    return this.queryReadResultDelegate.readSnapshot()
  }

  // ─────────────────────────────────────────────
  // 主键（全部委托给 _primaryKeyDelegate）
  // ─────────────────────────────────────────────

  /** 主键字段名 getter/setter（委托给 _primaryKeyDelegate） */
  get primaryKey(): string { return this._primaryKeyDelegate.primaryKey }
  set primaryKey(value: string) {
    this._primaryKeyDelegate.primaryKey = value
    // 重新注册 _pk 计算列（基于新的覆盖字段）
    this._primaryKeyDelegate.ensurePkColumn()
    if (this._dataTable) this._ensurePkColumnMeta(this._dataTable)
    if (this.rows.length > 0) this._applyComputedColumns(this.rows)
    this.emitConfigChanged()
  }

  /** 清除显式覆盖，恢复从 DataTable 列定义自动推导主键 */
  resetPrimaryKey(): void {
    this._primaryKeyDelegate.resetPrimaryKey()
    // 重新注册 _pk 计算列（基于列定义推导）
    this._primaryKeyDelegate.ensurePkColumn()
    if (this._dataTable) this._ensurePkColumnMeta(this._dataTable)
    if (this.rows.length > 0) this._applyComputedColumns(this.rows)
    this.emitConfigChanged()
  }

  // ─────────────────────────────────────────────
  // 选中状态（主键定位；无主键结果保留本次原始行引用）
  // ─────────────────────────────────────────────

  /** 当前行主键值（null 表示未选中）。通过 currentRow getter 取对应行对象 */
  _currentRowId: string | number | null = null
  /** @internal 无主键查询的只读当前行指针；不产生主键选择集合或写入身份。 */
  _keylessCurrentRow: DataRow | null = null
  /** @internal 无主键结果的原始选择行，只在本次查询有效；选择值由显式valueField定义。 */
  _keylessSelectedRows: DataRow[] = []
  /** 多选行主键值列表。通过 selectedRows getter 取对应行对象数组 */
  _selectedRowIds: Array<string | number> = []

  // ─────────────────────────────────────────────
  // 选中值序列化配置（单选 / 多选通用）
  // ─────────────────────────────────────────────

  /** 值字段名（用于 value getter/setter 序列化），未指定时回退到主键字段 */
  valueField?: string | string[]
  /** 标签显示字段名（用于 labels/label getter），未指定时回退到主键值字符串 */
  labelField?: string
  /** 值序列化分隔符（默认 ','）。非空=多选，空字符串=单选 */
  selectionDelimiter = ','

  /** 是否为多选模式（selectionDelimiter 非空时为多选） */
  get isMultiSelect(): boolean { return this.selectionDelimiter !== '' }

  /** 当前行：有主键时按键定位；无主键时只引用本次查询中的原始行，查询替换即失效。 */
  get currentRow(): DataRow | null {
    if (this.primaryKey === '') return this._keylessCurrentRow && this.rows.includes(this._keylessCurrentRow) ? this._keylessCurrentRow : null
    if (this._currentRowId === null) return null
    const c = this._crCache
    if (c.id === this._currentRowId && c.ver === this._rowsVersion) return c.row
    const row = this.getRowById(this._currentRowId)
    this._crCache = { id: this._currentRowId, ver: this._rowsVersion, row }
    return row
  }

  /** 选择行数组：有主键按键定位，无主键只返回本次结果中的原始选择行；不会以当前行替代选择。 */
  get selectedRows(): DataRow[] {
    if (this.primaryKey === '') return this._keylessSelectedRows.filter(row => this.rows.includes(row))
    if (this._selectedRowIds.length === 0) return []
    const c = this._srCache
    if (c.selVer === this._selectionIdsVersion && c.rowsVer === this._rowsVersion) return c.rows
    const rowById = this.getRowByIdMap()
    const rows = this._selectedRowIds
      .map(id => rowById.get(id) ?? null)
      .filter((row): row is DataRow => row !== null)
    this._srCache = { selVer: this._selectionIdsVersion, rowsVer: this._rowsVersion, rows }
    return rows
  }

  // ─────────────────────────────────────────────
  // 值序列化层（委托给 SelectionDelegate）
  // ─────────────────────────────────────────────

  /** 选中行的序列化字符串（供 v-model / API 传值） */
  get value(): string { return this.selectionDelegate.value }
  set value(v: string | null | undefined) { this.selectionDelegate.value = v }

  /** 列表组件及级联共用的原生选择值数组；有主键取主键，无主键须显式valueField，逐字段核当次读取权限。单选也返回数组，空选择为[]；不产生写入身份。 */
  getSelectedValues(): Array<string | number | boolean> { return this.selectionDelegate.getValues() }

  /** 选中行的显示标签数组（供渲染 tag 使用） */
  get labels(): string[] { return this.selectionDelegate.labels }

  /** 当前行的显示标签，无当前行时返回 null */
  get label(): string | null { return this.selectionDelegate.label }

  // ─────────────────────────────────────────────
  // 选中状态操作（委托给 SelectionDelegate）
  // ─────────────────────────────────────────────

  /**
   * 设置当前行；有主键时按键定位，无主键时只接受本次 rows 的原始行作为只读指针，null 清除。
   * 单选同步选择值；无主键以显式valueField提供值，不产生写入身份，重查后失效。
   *
   * @param row 要设为当前行的行对象；null 表示清除当前行。
   * @param originatorId 可选变更来源标识，用于级联订阅方避免回环。
   */
  setCurrentRow(row: DataRow | null, originatorId?: string): void {
    this.assertSelectionUnlocked(row === null ? [] : [row])
    this.selectionDelegate.setCurrentRow(row, originatorId)
  }

  /**
   * 通过主键设置当前行（行不存在时返回 false）。
   *
   * @param id 目标行主键值；null 表示清除当前行。
   * @param originatorId 可选变更来源标识，用于级联订阅方避免回环。
   */
  setCurrentRowById(id: string | number | null, originatorId?: string): boolean {
    const row = id === null ? null : this.getRowById(id)
    if (id === null || row !== null) this.assertSelectionUnlocked(row === null ? [] : [row])
    return this.selectionDelegate.setCurrentRowById(id, originatorId)
  }

  /**
   * 设置多选行（覆盖式）。
   *
   * @param rows 新的选中行列表。
   * @param originatorId 可选变更来源标识，用于级联订阅方避免回环。
   */
  setSelectedRows(rows: DataRow[], originatorId?: string): void {
    if (Array.isArray(rows)) {
      const selected = this.selectedRows
      const same = selected.length === rows.length && rows.every(row => selected.includes(row))
      if (!same) this.assertSelectionUnlocked(rows)
    }
    this.selectionDelegate.setSelectedRows(rows, originatorId)
  }

  /**
   * 追加多选行（返回实际新增数量）。
   *
   * @param rows 要追加到选中集的行列表。
   */
  addSelectedRows(rows: DataRow[]): number {
    return this.selectionDelegate.addSelectedRows(rows)
  }

  /**
   * 移除多选行（返回实际移除数量）。
   *
   * @param rows 要从选中集中移除的行列表。
   */
  removeSelectedRows(rows: DataRow[]): number {
    return this.selectionDelegate.removeSelectedRows(rows)
  }

  /**
   * 通过主键批量移除多选行（返回实际移除数量）。
   *
   * @param ids 要从选中集中移除的行主键值列表。
   */
  removeSelectedRowsById(ids: Array<string | number>): number {
    return this.selectionDelegate.removeSelectedRowsById(ids)
  }

  /** 清空多选行 */
  clearSelectedRows(): void {
    this.selectionDelegate.clearSelectedRows()
  }

  // ─────────────────────────────────────────────
  // 分页 & 加载状态
  // ─────────────────────────────────────────────

    /** 总记录数。 */
total = 0
    /** 当前页码。 */
page = 1
    /** 分页大小。 */
pageSize = 20

    /** loading Error 错误信息。 */
loadingError: Error | null = null
  /** 请求状态机，见 {@link RequestState}。唯一状态源，勿另设布尔标志。 */
  requestState: RequestState = RequestState.Idle
  /** 增删改批网络请求进行中（与 requestState 独立，可同时为 true） */
  mutating = false
  /** 最近一次增删改批操作的错误；成功或未发起时为 null */
  mutatingError: Error | null = null

  // ─────────────────────────────────────────────
  // 视图配置
  // ─────────────────────────────────────────────

  /** 当前视图是否可独立设置查询排序；父结果子视图须修改父查询计划。 */
  get supportsQuerySorting(): boolean { return this.queryConfig.parentResult === undefined }

  /** 当前视图是否可独立设置查询过滤；与行写权限及只读结果类型无关。 */
  get supportsQueryFiltering(): boolean { return this.queryConfig.parentResult === undefined }

  private appliedFilter: DataViewFilter | undefined
  private appliedScopeFilter: DataViewFilter | undefined
  /** 过滤可独立修改，切回原表达式仍会使在途读取失效。 */
  private filterRevision = 0

  /** 视图常驻范围，只经视图配置设定；查询及本地过滤与当前过滤 AND 合并，setFilter 不能替换或放宽。 */
  get scopeFilter(): DataViewFilterTree | undefined { return this.appliedScopeFilter?.toJSON() }

  /** SPARK 公开过滤树；所有入口解析为私有不可变快照，修改前保护未保存数据。 */
  get filterExpression(): DataViewFilterTree | undefined { return this.appliedFilter?.toJSON() }
  set filterExpression(input: DataViewFilterTree | undefined) {
    if (input !== undefined && !this.supportsQueryFiltering) throw new Error('DATA_VIEW_PARENT_QUERY: 子结果过滤须修改父查询计划')
    const next = input === undefined ? undefined : this._parseFilter(input)
    if (this.appliedFilter?.serialize() === next?.serialize()) return
    this.assertResultReplacementAllowed()
    const localRows = this._shouldApplySynchronousLocalFilter() ? this._filteredLocalRows(next) : undefined
    if (next !== undefined && localRows === undefined) this._validateRemoteFilterFields(next.toJSON())
    this.appliedFilter = next
    this.filterRevision++
    this.page = 1
    if (localRows !== undefined) this._replaceLocalFilterRows(localRows)
    this.emitConfigChanged()
  }
    /** sort Expression 字段。 */
sortExpression?: SortExpression
  /** 请求成功后是否自动 currentRow = rows[0]（默认 true） */
  autoCurrentFirst = true
  /** 请求成功后是否自动 selectedRows = [rows[0]]（默认 true） */
  autoSelectFirst = true
  /** 树结构字段配置 */
  treeConfig?: TreeConfig

  /** DataSet 初始化后是否自动加载数据（默认 false） */
  autoLoad = false
  /** autoLoad 是否来自显式视图配置，而不是类默认值。 */
  autoLoadConfigured = false

  private _shouldApplyStaticLocalFilter(): boolean { return this.localFilterDelegate.shouldApplyStaticLocalFilter() }

  private _shouldApplySynchronousLocalFilter(): boolean { return this.localFilterDelegate.shouldApplySynchronousLocalFilter() }

  /** Local configuration has no remote model, query owner or CRUD route; it grants no backend permission. */
  private _isLocalConfiguration(): boolean { return this.localFilterDelegate.isLocalConfiguration() }

  /** 远端数据来源的行是查询结果，不属于配置，序列化时不写出。 */
  private _holdsRemoteRows(): boolean { return this.localFilterDelegate.holdsRemoteRows() }

  private _getAvailableLocalFilterFields(): ReadonlySet<string> { return this.localFilterDelegate.getAvailableLocalFilterFields() }

  private _parseFilter(input: unknown): DataViewFilter { return this.localFilterDelegate.parseFilter(input) }

  private _validateRemoteFilterFields(tree: DataViewFilterTree): void { this.localFilterDelegate.validateRemoteFilterFields(tree) }

  private _isSameFilterExpression(left: DataViewFilterTree | undefined, right: DataViewFilterTree | undefined): boolean {
    return this.localFilterDelegate.isSameFilterExpression(left, right)
  }

  private _createRequestSupersededResult<T = unknown>(): CrudResult<T> { return this.localFilterDelegate.createRequestSupersededResult() }

  private _mergeRemoteFilters(cascadeFilter: DataViewFilterTree | undefined, userFilter: DataViewFilterTree | undefined): DataViewFilterTree | undefined {
    return this.localFilterDelegate.mergeRemoteFilters(cascadeFilter, userFilter)
  }

  private _filteredLocalRows(input: DataViewFilter | undefined, context = this.queryContext): DataRow[] {
    return this.localFilterDelegate.filteredLocalRows(input, context)
  }

  private _replaceLocalFilterRows(rows: DataRow[]): void { this.localFilterDelegate.replaceLocalFilterRows(rows) }

  private _syncStaticLocalFilterRows(): void { this.localFilterDelegate.syncStaticLocalFilterRows() }

  /**
   * 增删改提交模式（默认 `'immediate'`）。
   *
   * - `'immediate'`：每次 addRow/editRowById/removeRow 立即调用网络 CRUD（如已配置 API）
   * - `'staged'`：仅修改内存并标脏，调用 saveChanges() 批量提交
   */
  commitMode: CommitMode = 'immediate'

  /** false 时禁止删除既有记录；通过 applyViewConfig 配置。 */
  allowDelete = true

  /** 本视图或查询级联子视图有未提交修改时锁定当前行与选中行；通过 applyViewConfig 配置。 */
  lockCurrentWhilePending = false

  /** 本视图替换表级列 optionsView 的选项来源；通过 applyViewConfig 配置，经 columns 生效。 */
  fieldOptions: Readonly<Record<string, DataColumnOptionsView>> = {}

  /** 视图级本地汇总配置；按来源能力执行，远程禁止时保留原文并由aggregateError诊断。通过applyViewConfig配置。 */
  readonly aggregates: Record<string, AggregateColumnConfig> = {}

  /** 树视图模式，代理到 treeConfig.treeMode（默认 'flat'） */
  get treeMode(): 'flat' | 'nested' { return this.treeConfig?.treeMode ?? 'flat' }
  set treeMode(v: 'flat' | 'nested') {
    if (v === 'flat' && this.treeConfig === undefined) return
    (this.treeConfig ??= {}).treeMode = v
    this.emitConfigChanged()
  }

  // ─────────────────────────────────────────────
  // 计算列
  // ─────────────────────────────────────────────

  /**
   * 设置计算列共享上下文（表达式中通过 ctx 引用），重新编译并对现有 rows 求值。
   *
   * @param ctx 计算列表达式可通过 ctx 读取的共享上下文。
   */
  setComputedContext(ctx: Record<string, unknown>): void {
    this._computedDelegate.setContext(ctx)
    this._applyComputedColumns(this.rows)
    this.aggregateDelegate.recompute(this.rows, this.selectedRows)
    this.emitRowsChanged()
  }

  /**
   * 手动触发全量计算列重新求值 + 聚合重算。常规行操作已自动触发，仅用于特殊场景。
   *
   * @param options 重算通知选项。
   */
  recomputeColumns(options?: DataViewRecomputeColumnsOptions): void {
    this._applyComputedColumns(this.rows)
    const aggregateOptions = options?.emit === undefined ? undefined : { emit: options.emit }
    this.aggregateDelegate.recompute(this.rows, this.selectedRows, aggregateOptions)
    if (options?.emit !== false) this.emitRowsChanged()
  }

  /** @internal 已注册的计算列名集合（CrudDelegate 用于提交前剥离） */
  get computedColumnNames(): ReadonlySet<string> {
    return this._computedDelegate.names
  }

  /** 当前来源是否允许按本地行计算跨行汇总；正式远程查询为false，不由行数或加载完成推断。 */
  get supportsLocalAggregates(): boolean { return this.#queryExecutor?.localAggregates !== false }

  /** 子表公式因远程聚合边界停算时的配置诊断；普通明细查询和本行计算继续，不写入配置或业务字段。 */
  get computedAggregateError(): Error | null { return this._computedDelegate.aggregateError }

  /** 指定计算字段的远程聚合诊断；只说明配置不可执行，不授予字段读取或写入权限。 */
  computedColumnError(field: string): Error | null { return this._computedDelegate.aggregateFieldError(field) }

  /** @internal 从数据对象中移除计算列字段，返回浅拷贝；无计算列时返回原对象。 */
  stripComputedColumns(data: Partial<DataRow>): Partial<DataRow> {
    return this._computedDelegate.strip(data)
  }

  private getCrudApiConfig(): CrudApi | undefined {
    return this._dataTable?.api
  }

  private shouldDirectCommitCrud(operation: 'create' | 'update' | 'delete'): boolean {
    if (this.#queryExecutor !== undefined) return false
    if (this.commitMode === 'staged') return false
    const api = this.getCrudApiConfig()
    if (!api) return false
    return api[operation] !== undefined
  }

  /** @internal DataSet 资源关系与视图级联索引完成后由 DataTable 调用——重挂级联订阅并重编译计算列（含聚合 resolver） */
  onDataSetStructureReady(): void {
    // DataTable.setDataSet() 发生在 DataSet 展开视图级关系之前，
    // 关系图就绪后需要重新挂载一次 cascade 订阅，确保 currentRow 联动真正生效。
    this.cascade.setupCascade()

    const hasComputedCols = this._computedDelegate.names.size > 0
    const hasAgg = Object.keys(this.aggregates).length > 0
    if (hasComputedCols) {
      // 失效缓存 → 重编译（含完整 DataSet 聚合 resolver）
      this._computedDelegate.invalidateCache()
      this._computedDelegate.syncFromConfig()
    }
    if (hasComputedCols || hasAgg) {
      this.recomputeColumns({ emit: false })
    }
  }

  /** 对行集合及其嵌套子节点执行计算列求值（就地写入）——供 DataView 内部调用。 */
  private _applyComputedColumns(rows: DataRow[]): void {
    const allRows: DataRow[] = []
    const stack = [...rows]
    while (stack.length > 0) {
      const row = stack.shift()
      if (row === undefined) continue
      allRows.push(row)
      const children = row['children']
      if (Array.isArray(children) && children.length > 0) {
        stack.unshift(...children.filter(isDataRow))
      }
    }
    this._computedDelegate.apply(allRows)
  }

  // ─────────────────────────────────────────────
  // 表元数据暴露（DataSource.columns 实现）
  // ─────────────────────────────────────────────

  /**
   * 当前视图可渲染的列定义；优先本次查询的正式结果列，否则由模型与字段投影派生。
   *
   * UI 组件通过此属性获取列名、标题、类型、可见性、可编辑性等元数据，
   * 无需直接访问 DataTable。
   *
   * @returns 本结果或模型的列定义；没有结果列且未关联模型时返回空数组。
   */
  get columns(): readonly DataColumn[] {
    const columns = this.baseColumns()
    const overrides = this.fieldOptions
    if (Object.keys(overrides).length === 0) return columns
    return columns.map(column => {
      const optionsView = overrides[column.name]
      return optionsView === undefined ? column : { ...column, optionsView }
    })
  }

  private baseColumns(): readonly DataColumn[] {
    if (this.#queryResult?.columns !== undefined) return this.#queryResult.columns
    const table = this._dataTable
    if (table === null || this.fieldProjection.length === 0) return table?.columns ?? []
    const projected = this.fieldProjection
      .filter((field) => field.output)
      .map((field) => {
        const resourceColumn = table.columns.find((column) => column.name === field.resourceField)
        return {
          ...(resourceColumn ?? {}),
          name: field.viewField,
          type: field.type,
          label: field.label
            ? field.label
            : resourceColumn?.label ?? field.viewField,
          isPrimaryKey: field.primaryKey,
        }
      })
    const localColumns = table.columns.filter(column =>
      (column.name === '_pk' || Boolean(column.computeExpression))
      && !projected.some(field => field.name === column.name))
    return [...projected, ...localColumns]
  }

  /**
   * 当前查询来源接受的字段目录，用于查询配置、参数及函数候选。
   * 绑定适配器可按正式来源收窄；未提供时沿用DataTable普通字段，排除本地计算与框架主键。
   * 与columns的显示投影、fieldAccess的当次数据权限分开；不查询、不缓存、不序列化。
   * @returns 当前来源可查询字段；可包含本视图未选择输出的正式字段。
   * @throws 视图销毁、绑定身份或来源作用域失效时拒绝旧目录。
   */
  get queryColumns(): readonly DataColumn[] {
    this.checkDestroyed()
    if (this.#queryExecutor) this.queryIdentity()
    const columns = this.#queryExecutor?.queryColumns?.(this) ?? this._dataTable?.columns ?? []
    return columns.filter(column => column.name !== '_pk' && !column.isComputed && !column.computeExpression)
  }

  /**
   * 按名称获取单个列定义
   *
   * @param name 列名（精确匹配）
   * @returns 对应的列定义，不存在时返回 undefined
   *
   * @example
   * ```ts
   * const col = view.getColumn('price')
   * if (col) {
   *   console.log(col.label)   // '单价'
   *   console.log(col.type)    // 'number'
   * }
   * ```
   */
  getColumn(name: string): DataColumn | undefined {
    return this._columnMap?.get(name)
  }

  /** @internal 返回 DataSet 实例 */
  getDataSet() { return this._dataTable?.dataSet }

  /**
   * 确保 `_pk` 列元数据存在于 `table.columns` 和 `_columnMap` 中。
   *
   * - 已存在时替换（PK 配置可能变化导致 type 不同）
  * - `table.columns` 保证运行时元数据完整；`toJson()` 通过 `isComputed` 过滤排除
   */
  private _ensurePkColumnMeta(table: DataTable): void {
    const meta = this._primaryKeyDelegate.getPkColumnMeta()
    const idx = table.columns.findIndex(c => c.name === '_pk')
    if (idx >= 0) {
      table.columns = table.columns.map((c, i) => i === idx ? meta : c)
    } else {
      table.columns = [...table.columns, meta]
    }
    this._columnMap?.set('_pk', meta)
  }

  private _rebuildColumnMap(): void {
    this._columnMap = new Map(this.columns.map((column) => [column.name, column]))
  }

  // ─────────────────────────────────────────────
  // 视图聚合（aggregateResult / selectionAggregateResult）
  // ─────────────────────────────────────────────

  /** 旧汇总不可执行或其目标计算字段已停算时的只读诊断；不影响明细查询/编辑，不修改配置，也不代表后端迁移完成。 */
  get aggregateError(): Error | null {
    if (!this.supportsLocalAggregates && Object.keys(this.aggregates).length > 0) {
      return new Error('DATA_VIEW_REMOTE_AGGREGATE: 旧汇总尚未迁移到服务端，已停止本地统计；原配置已保留，请在视图设计中处理旧汇总配置。')
    }
    for (const config of Object.values(this.aggregates)) {
      const error = config.field ? this.computedColumnError(config.field) : null
      if (error) return error
    }
    return null
  }

  /** 本地视图汇总输出行；远程owner禁止旧算法时抛出aggregateError，不返回当前页数值或伪造空结果。 */
  get aggregateResult(): Readonly<AggregateResultRow> {
    const error = this.aggregateError
    if (error) throw error
    if (Object.keys(this.aggregates).length === 0) return {}
    return this._aggregateDelegate?.aggregateResult ?? {}
  }

  /** 本地选中行汇总；与aggregateResult遵循同一来源边界，远程旧配置抛出aggregateError。 */
  get selectionAggregateResult(): Readonly<AggregateResultRow> {
    const error = this.aggregateError
    if (error) throw error
    if (Object.keys(this.aggregates).length === 0) return {}
    return this._aggregateDelegate?.selectionAggregateResult ?? {}
  }

    /** tree Manager 字段。 */
treeManager?: TreeManager | undefined

  // ─────────────────────────────────────────────
  // 私有状态
  // ─────────────────────────────────────────────

  /** 行数据版本号——每次 postMutation 后自增，用于 currentRow / selectedRows 缓存失效 */
  private _rowsVersion = 0
  /** 选中 ID 版本号——每次 emitSelectedRowsChanged 后自增 */
  private _selectionIdsVersion = 0
  /** currentRow getter 缓存 */
  private _crCache: { id: string | number | null; ver: number; row: DataRow | null } = { id: null, ver: -1, row: null }
  /** selectedRows getter 缓存 */
  private _srCache: { selVer: number; rowsVer: number; rows: DataRow[] } = { selVer: -1, rowsVer: -1, rows: [] }
  /** 整棵 rows 树的 ID → row 缓存（含 nested children） */
  private _rowByIdCache: { ver: number; rows: Map<string | number, DataRow> } = { ver: -1, rows: new Map() }


  /** 当前 loadFromServer 请求 ID（用于防止竞态） */
  private currentLoadRequestId = 0
  /** 并发 CRUD 请求计数器（支持多操作同时在途） */
  private _mutatingCount = 0
  /** 销毁状态标记 */
  private _isDisposing = false
  private _isDestroyed = false
  /** 失败后保留的结果基线在重试期间也不可写；只有成功登记新结果才恢复。 */
  private _resultStale = false
  /** requestData() 进行中的 Promise（用于并发调用复用，避免丢弃后续请求） */
  private _pendingRequestData: Promise<number> | null = null
  private _refreshRequest: DataViewRefreshRequest | undefined
  private _refreshScheduled = false
  private static readonly refreshEvents = ['editingChanged', 'rowsChanged', 'mutatingChanged', 'requestStateChanged', 'cleared'] as const
  /** 行索引缓存（用于加速 updateRowById 行对象替换）——由 LocalMutationDelegate 管理，内部状态勿直接操作 */
  rowIndexMap?: Map<DataRow, number> | undefined
  /** rowsChanged 事件微任务合并标记 */
  private rowsChangedDebouncer = false
  /** rowsChanged 防抖窗口内是否需要补发 selection/currentRow 领域事件 */
  private pendingRowsSelectionChanged = false

  private emitEditingChanged(): void {
    this.events.emit('editingChanged')
  }

  private setRequestState(nextState: RequestState): void {
    const previousState = this.requestState
    if (nextState === RequestState.Failed) this._resultStale = true
    else if (nextState === RequestState.Loaded) this._resultStale = false
    this.requestState = nextState
    if (previousState !== nextState) {
      this.events.emit('requestStateChanged', this.requestState)
    }
  }

  /**
   * 遍历当前已加载的原行及标准children，不发查询，也不按主键认领其它对象。
   * @param visitor 接收原生行的同步只读访问函数；读取字段仍须消费fieldAccess，本方法不授予写权限。
   */
  visitRowsDeep(visitor: (row: DataRow) => void): void {
    const stack = [...this.rows]
    while (stack.length > 0) {
      const row = stack.shift()
      if (!row) continue
      visitor(row)
      const children = row['children']
      if (Array.isArray(children) && children.length > 0) {
        stack.unshift(...children.filter(isDataRow))
      }
    }
  }

  /** 获取整棵 rows 树的 ID → row 映射（rowsVersion 缓存） */
  private getRowByIdMap(): Map<string | number, DataRow> {
    if (this._rowByIdCache.ver === this._rowsVersion) return this._rowByIdCache.rows
    const rows = new Map<string | number, DataRow>()
    this.visitRowsDeep(row => {
      const pk = this.getPkKey(row)
      if (pk !== undefined) rows.set(pk, row)
    })
    this._rowByIdCache = { ver: this._rowsVersion, rows }
    return rows
  }

  /** 按 ID 从整棵 rows 树查找节点 */
  private getRowById(id: string | number): DataRow | null {
    return this.getRowByIdMap().get(id) ?? null
  }

  private _syncRetrievedRow(
    row: DataRow,
    options?: RetrieveRecordOptions,
    fallbackId?: string | number,
  ): void {
    if (options?.syncToRows === false) {
      if (options.setCurrentRow) {
        const resolvedPk = this.getPkKey(row) ?? fallbackId
        if (resolvedPk !== undefined) this.setCurrentRowById(resolvedPk)
      }
      return
    }

    const resolvedPk = this.getPkKey(row) ?? fallbackId
    let syncedPk = resolvedPk

    if (resolvedPk !== undefined) {
      const updated = this.updateRowById(resolvedPk, row)
      if (!updated) {
        this.appendRow(row)
        syncedPk = this.getPkKey(row) ?? resolvedPk
      }
    } else {
      this.appendRow(row)
      syncedPk = this.getPkKey(row)
    }

    if (options?.setCurrentRow && syncedPk !== undefined) {
      this.setCurrentRowById(syncedPk)
    }
  }

  private syncTreeManagerFromRows(): void { this.treeDelegate.syncTreeManagerFromRows() }

  private replaceTreeConfig(treeConfig: TreeConfig): void { this.treeDelegate.replaceTreeConfig(treeConfig) }

  // ─────────────────────────────────────────────
  // 委托实例
  // ─────────────────────────────────────────────

  /** 计算列委托（立即初始化，因 dataTable setter 可能在第一次懒访问之前触发） */
  private _computedDelegate: ComputedColumnDelegate = new ComputedColumnDelegate(this)
  /** 主键委托（立即初始化，因 dataTable setter 在首次懒访问前就可能触发主键列更新） */
  private _primaryKeyDelegate: PrimaryKeyDelegate = new PrimaryKeyDelegate({
    getColumns: () => this._dataTable?.columns ?? [],
    getColumnMap: () => this._columnMap,
    getRows: () => this.rows,
    registerComputed: (name, fn) => this._computedDelegate.register(name, fn),
    getResultPrimaryKey: () => this.#queryResult?.resultPrimaryKey,
  })
  /** CRUD 操作委托（懒初始化） */
  private _crudDelegate?: CrudDelegate | undefined
  /** 级联订阅委托（懒初始化） */
  private _cascadeDelegate?: CascadeDelegate | undefined
  /** 选中状态委托（懒初始化） */
  private _selectionDelegate?: SelectionDelegate | undefined
  /** 本地内存变更委托（懒初始化） */
  private _localMutationDelegate?: LocalMutationDelegate | undefined
  /** 手工编辑追踪委托（懒初始化） */
  private _dirtyTrackingDelegate?: DirtyTrackingDelegate | undefined
  /** 聚合委托（懒初始化） */
  private _aggregateDelegate?: AggregateDelegate | undefined
  /** 来源生命周期委托（懒初始化） */
  private _sourceLifecycleDelegate?: SourceLifecycleDelegate | undefined
  /** 选项查询委托（懒初始化） */
  private _optionQueryDelegate?: OptionQueryDelegate | undefined
  /** 本地过滤委托（懒初始化） */
  private _localFilterDelegate?: LocalFilterDelegate | undefined
  /** 树操作委托（懒初始化） */
  private _treeDelegate?: TreeDelegate | undefined
  /** 编辑行委托（懒初始化） */
  private _editingRowsDelegate?: EditingRowsDelegate | undefined
  /** 查询保存委托（懒初始化）；独占未确认提交状态与引用预检版本。 */
  private _querySaveDelegate?: QuerySaveDelegate | undefined
  /** 查询字段访问与动作状态委托（懒初始化）；不含状态。 */
  private _queryFieldAccessDelegate?: QueryFieldAccessDelegate | undefined
  /** 查询结果身份与读取证明委托（懒初始化）；不含状态。 */
  private _queryReadResultDelegate?: QueryReadResultDelegate | undefined
  /** 新行创建委托（懒初始化）；独占显式身份与子行父身份登记。 */
  private _newRowDelegate?: NewRowDelegate | undefined

  /** 获取新行创建委托（懒初始化） */
  private get newRowDelegate(): NewRowDelegate {
    this._newRowDelegate ??= new NewRowDelegate({
      getTableName: () => this.tableName,
      getViewId: () => this.viewId,
      assertResultWritable: () => this.assertResultWritable(),
      queryParentPendingCreate: () => this.queryParentPendingCreate(),
      hasQueryExecutor: () => this.#queryExecutor !== undefined,
      getQueryResult: () => this.#queryResult,
      currentQueryResult: () => this.currentQueryResult(),
      queryIdentity: () => this.queryIdentity(),
      queryOwnershipDefaults: () => this.queryOwnershipDefaults(),
      sameQuerySaveValue: (left, right) => this.sameQuerySaveValue(left, right),
      requiresQuerySaveRowRecovery: () => this.requiresQuerySaveRowRecovery,
      shouldDirectCommitCrud: (operation) => this.shouldDirectCommitCrud(operation),
      createRecord: (row) => this.crudDelegate.createRecord(row),
      deleteRecord: (id) => this.crudDelegate.deleteRecord(id),
      ensurePrimaryKey: (data) => this._primaryKeyDelegate.ensurePrimaryKey(data),
      getPrimaryKey: () => this.primaryKey,
      getEffectivePkFields: () => this.effectivePkFields,
      getColumn: (name) => this.getColumn(name),
      getColumns: () => this.columns,
      getRows: () => this.rows,
      getPkKey: (row) => this.getPkKey(row),
      getNewRowFields: () => this.newRowFields,
      getAllowDelete: () => this.allowDelete,
      isComputedConfigured: (field) => this._computedDelegate.isConfigured(field),
      addActionState: () => this.addActionState(),
      createChildActionState: (row) => this.createChildActionState(row),
      newRowFieldAccess: (field) => this.newRowFieldAccess(field),
      queryNewRowColumn: (context, field) => this.queryNewRowColumn(context, field),
      appendRow: (row) => this.appendRow(row),
      deleteRowById: (id) => this.deleteRowById(id),
      isPendingCreate: (id) => this.dirtyTrackingDelegate.pendingCreateIds.has(id),
      trackCreate: (id, row) => this.dirtyTrackingDelegate.trackCreate(id, row),
      trackDelete: (id, snapshot) => this.dirtyTrackingDelegate.trackDelete(id, snapshot),
      hasUnconfirmedSave: () => this.hasUnconfirmedSave,
      discardEditingRows: (ids) => this.discardEditingRows(ids),
    })
    return this._newRowDelegate
  }

  /** 获取查询字段访问委托（懒初始化） */
  private get queryFieldAccessDelegate(): QueryFieldAccessDelegate {
    this._queryFieldAccessDelegate ??= new QueryFieldAccessDelegate({
      currentQueryResult: () => this.currentQueryResult(),
      isResultStale: () => this._resultStale,
      queryParentPendingCreate: () => this.queryParentPendingCreate(),
      getEffectivePkFields: () => this.effectivePkFields,
      isLocalConfiguration: () => this._isLocalConfiguration(),
      getCommitMode: () => this.commitMode,
      getColumn: (name) => this.getColumn(name),
      getColumns: () => this.columns,
      getDataTable: () => this._dataTable,
      getNewRowFields: () => this.newRowFields,
      getPrimaryKey: () => this.primaryKey,
      getRows: () => this.rows,
      getPkKey: (row) => this.getPkKey(row),
      getRowById: (id) => this.getRowById(id),
      getEditingRow: (id) => this.getEditingRow(id),
      isPendingCreate: (id) => this.dirtyTrackingDelegate.pendingCreateIds.has(id),
      getAllowDelete: () => this.allowDelete,
      getChildCreateParent: (id) => this.newRowDelegate.getChildCreateParent(id),
      getQueryOriginalRow: (row) => this.#queryOriginalRows.get(row),
      getComputedQueryToken: () => this.#computedQueryToken,
      isComputedConfigured: (field) => this._computedDelegate.isConfigured(field),
      configuredReadAccess: (row, field, token) => this._computedDelegate.configuredReadAccess(row, field, token),
      getQueryResultRefreshIdentity: () => this.#queryResultRefreshIdentity,
      refreshIdentity: () => this.refreshIdentity(),
    })
    return this._queryFieldAccessDelegate
  }

  /** 获取查询结果读取委托（懒初始化） */
  private get queryReadResultDelegate(): QueryReadResultDelegate {
    this._queryReadResultDelegate ??= new QueryReadResultDelegate({
      getView: () => this,
      getViewId: () => this.viewId,
      checkDestroyed: () => this.checkDestroyed(),
      isDestroyed: () => this.destroyed,
      getDataSet: () => this.dataSet,
      getDataTable: () => this._dataTable,
      getResourceIdentity: () => this.#resourceIdentity,
      runParentResultGuard: () => { this.#parentResultGuard?.() },
      getQueryResult: () => this.#queryResult,
      getQueryResultRefreshIdentity: () => this.#queryResultRefreshIdentity,
      getQueryOriginalRow: (row) => this.#queryOriginalRows.get(row),
      refreshIdentity: () => this.refreshIdentity(),
      isResultStale: () => this._resultStale,
      getRequestState: () => this.requestState,
      getCurrentLoadRequestId: () => this.currentLoadRequestId,
      getCurrentRow: () => this.currentRow,
      isLocalConfiguration: () => this._isLocalConfiguration(),
      getRows: () => this.rows,
      getColumns: () => this.columns,
      getColumn: (name) => this.getColumn(name),
      getComputedColumnNames: () => this.computedColumnNames,
      fieldAccess: (row, field) => this.fieldAccess(row, field),
      getTotal: () => this.total,
      getPage: () => this.page,
      getPageSize: () => this.pageSize,
    })
    return this._queryReadResultDelegate
  }

  /** 获取查询保存委托（懒初始化） */
  private get querySaveDelegate(): QuerySaveDelegate {
    this._querySaveDelegate ??= new QuerySaveDelegate({
      getView: () => this,
      getTableName: () => this.tableName,
      getViewId: () => this.viewId,
      isDestroyed: () => this.destroyed,
      logError: (message) => { this.logger.error(message) },
      assertResultWritable: () => this.assertResultWritable(),
      getMutating: () => this.mutating,
      getMutatingCount: () => this._mutatingCount,
      getMutatingError: () => this.mutatingError,
      trackMutating: (delta, error) => this._trackMutating(delta, error),
      getQueryExecutor: () => this.#queryExecutor,
      getQueryResult: () => this.#queryResult,
      currentQueryResult: () => this.currentQueryResult(),
      queryIdentity: () => this.queryIdentity(),
      isRefreshingSavedRowPermissions: () => this.#refreshingSavedRowPermissions,
      hasExplicitNewRowId: (id) => this.newRowDelegate.hasExplicitNewRowId(id),
      getChildCreateParent: (id) => this.newRowDelegate.getChildCreateParent(id),
      acceptReceiptContext: (context) => { this.#queryResult = context },
      forgetExplicitNewRowId: (id) => { this.newRowDelegate.forgetExplicitNewRowId(id) },
      forgetChildCreateParent: (id) => { this.newRowDelegate.forgetChildCreateParent(id) },
      setCurrentRowId: (id) => { this._currentRowId = id },
      setSelectedRowIds: (ids) => { this._selectedRowIds = ids },
      setTotal: (total) => { this.total = total },
      getDataTable: () => this._dataTable,
      getDataSet: () => this.dataSet,
      getValidator: () => this.validator,
      getQueryContext: () => this.queryContext,
      getQueryConfig: () => this.queryConfig,
      getNewRowFields: () => this.newRowFields,
      getAllowDelete: () => this.allowDelete,
      getScopeFilter: () => this.scopeFilter,
      getFilterExpression: () => this.filterExpression,
      getPrimaryKey: () => this.primaryKey,
      getEffectivePkFields: () => this.effectivePkFields,
      getComputedColumnNames: () => this.computedColumnNames,
      getColumns: () => this.columns,
      getColumn: (name) => this.getColumn(name),
      getRows: () => this.rows,
      getRowById: (id) => this.getRowById(id),
      getPkKey: (row) => this.getPkKey(row),
      getCurrentRowId: () => this._currentRowId,
      getSelectedRowIds: () => this._selectedRowIds,
      fieldAccess: (row, field) => this.fieldAccess(row, field),
      stripComputedColumns: (data) => this.stripComputedColumns(data),
      applyComputedColumns: (rows) => this._applyComputedColumns(rows),
      queryNewRowColumn: (context, field) => this.queryNewRowColumn(context, field),
      preflightNewRowFields: (context, data, parentKey) => this.preflightNewRowFields(context, data, parentKey),
      dirtyTracking: () => this.dirtyTrackingDelegate,
      editingRows: () => this.editingRowsDelegate,
      hasEditingChanges: () => this.hasEditingChanges(),
      getEditingRow: (id) => this.getEditingRow(id),
      updateEditingValue: (id, field, value) => this.updateEditingValue(id, field, value),
      editRowById: (id, data) => this.editRowById(id, data),
      updateRowById: (id, data) => this.updateRowById(id, data),
      deleteRowById: (id) => this.deleteRowById(id),
      appendRow: (row) => this.appendRow(row),
      rebuildColumnMap: () => this._rebuildColumnMap(),
      emitRowsChanged: () => this.emitRowsChanged(),
    })
    return this._querySaveDelegate
  }

  /** 获取编辑行委托（懒初始化） */
  private get editingRowsDelegate(): EditingRowsDelegate {
    this._editingRowsDelegate ??= new EditingRowsDelegate({
      checkDestroyed: () => this.checkDestroyed(),
      assertResultWritable: () => this.assertResultWritable(),
      getTableName: () => this.tableName,
      getViewId: () => this.viewId,
      getRowById: (id) => this.getRowById(id),
      getEffectivePkFields: () => this.effectivePkFields,
      getColumns: () => this.columns,
      currentQueryResult: () => this.currentQueryResult(),
      getQueryContext: () => this.queryContext,
      isMutating: () => this.mutating,
      getRequestState: () => this.requestState,
      isPendingCreate: (id) => this.dirtyTracking.isPendingCreate(id),
      hasDirtyPendingChanges: (id) => this.dirtyTracking.hasPendingChanges(id),
      pendingDeleteHas: (id) => this.dirtyTracking.pendingDeleteIds.has(id),
      applyComputedColumns: (rows) => this._applyComputedColumns(rows),
      emitEditingFieldChanged: (event) => { this.events.emit('editingFieldChanged', event) },
      emitEditingChanged: () => { this.events.emit('editingChanged') },
      emitEditingDiscarded: (ids) => { this.events.emit('editingDiscarded', ids) },
      editRowById: (id, patch) => this.editRowById(id, patch),
      isDestroyed: () => this._isDestroyed,
      isDisposing: () => this._isDisposing,
      getRows: () => this.rows,
      getPkKey: (row) => this.getPkKey(row),
    })
    return this._editingRowsDelegate
  }

  /** 获取树委托（懒初始化） */
  private get treeDelegate(): TreeDelegate {
    this._treeDelegate ??= new TreeDelegate({
      isDestroyed: () => this.destroyed,
      getTreeManager: () => this.treeManager,
      setTreeManager: (manager) => { this.treeManager = manager },
      getTreeConfig: () => this.treeConfig,
      setTreeConfig: (config) => { this.treeConfig = config },
      rollbackTreeConfig: (previous) => {
        if (previous === undefined) delete this.treeConfig
        else this.treeConfig = previous
      },
      getRowsLength: () => this.rows.length,
      visitRowsDeep: (visit) => this.visitRowsDeep(visit),
      fieldAccess: (row, field) => this.fieldAccess(row, field),
      hasQueryResult: () => this.currentQueryResult() !== undefined,
      getDataTable: () => this._dataTable,
      replaceRows: (rows) => this.replaceRows(rows),
      getRowById: (id) => this.getRowById(id),
      assertResultWritable: () => this.assertResultWritable(),
    })
    return this._treeDelegate
  }

  /** 获取本地过滤委托（懒初始化） */
  private get localFilterDelegate(): LocalFilterDelegate {
    this._localFilterDelegate ??= new LocalFilterDelegate({
      getDataTable: () => this._dataTable,
      hasQueryExecutor: () => this.#queryExecutor !== undefined,
      getViewRows: () => this.rows,
      getTableRows: () => this._dataTable?.rows ?? [],
      hasFilterLookups: () => (this.queryConfig.filterLookups?.length ?? 0) > 0,
      isDestroyed: () => this.destroyed,
      isDataSetAlive: () => this._dataTable?.dataSet?.destroyed === false,
      hasQueryResult: () => this.#queryResult !== undefined,
      getColumnMap: () => this._columnMap,
      applyComputedColumns: (rows) => this._applyComputedColumns(rows),
      getColumn: (name) => this.getColumn(name),
      getFieldProjection: () => this.fieldProjection,
      getAppliedScopeFilter: () => this.appliedScopeFilter,
      getQueryContext: () => this.queryContext,
      getAppliedFilter: () => this.appliedFilter,
      replaceRows: (rows) => this.localMutationDelegate.replaceRows(rows),
      syncTreeFromRows: () => this.syncTreeManagerFromRows(),
      setTotal: (total) => { this.total = total },
      assertResultReplacementAllowed: () => this.assertResultReplacementAllowed(),
    })
    return this._localFilterDelegate
  }

  /** 获取选项查询委托（懒初始化） */
  private get optionQueryDelegate(): OptionQueryDelegate {
    this._optionQueryDelegate ??= new OptionQueryDelegate({
      getView: () => this,
      checkDestroyed: () => this.checkDestroyed(),
      assertDerivedQueryAllowed: (kind: 'options' | 'named-view') => this.assertDerivedQueryAllowed(kind),
      getCurrentLoadRequestId: () => this.currentLoadRequestId,
      getDataTable: () => this._dataTable,
      getQueryExecutor: () => this.#queryExecutor,
      isLocalConfiguration: () => this._isLocalConfiguration(),
      queryIdentity: () => this.queryIdentity(),
      mergeRemoteFilters: (cascade, user) => this._mergeRemoteFilters(cascade, user),
      getComputedContext: () => this._computedDelegate.context,
      applyTemporaryComputedContext: (view) => view._computedDelegate.setContext(structuredClone(this._computedDelegate.context)),
      getResourceIdentity: () => this.#resourceIdentity,
      attachOptionQueryTableOn: (view, table, primaryKey) => view.optionQueryDelegate.attachOptionQueryTable(table, primaryKey),
      replaceLocalFilterRowsOn: (view, rows) => view._replaceLocalFilterRows(rows),
      filteredLocalRowsOn: (view, filter, context) => view._filteredLocalRows(filter, context),
      createTemporaryView: (config, tableName, viewId) => DataView.fromJson(config, tableName, viewId),
      bindQueryExecutorOn: (temporary, executor, resource) => {
        temporary.bindQueryExecutor({
          localAggregates: executor.localAggregates !== false,
          executeQuery: (_view, params) => executor.executeQuery(this, params),
        }, resource === undefined ? undefined : { resource })
      },
      bindOptionQueryTable: (table, primaryKey) => {
        this._dataTable = table
        this._rebuildColumnMap()
        if (primaryKey !== '_pk') this._primaryKeyDelegate.primaryKey = primaryKey
        this._primaryKeyDelegate.ensurePkColumn()
        this._computedDelegate.invalidateCache()
        this._computedDelegate.syncFromConfig()
      },
    })
    return this._optionQueryDelegate
  }

  /** 获取来源生命周期委托（懒初始化） */
  private get sourceLifecycleDelegate(): SourceLifecycleDelegate {
    this._sourceLifecycleDelegate ??= new SourceLifecycleDelegate({
      getView: () => this,
      getSourceAdapter: () => this.#queryExecutor?.source,
      assertViewSourceIdentity: (view, adapter) => {
        view.checkDestroyed()
        view.queryIdentity()
        if (this.#queryExecutor?.source !== adapter) throw new Error('DATA_VIEW_SOURCE_IDENTITY: 视图来源适配不一致')
      },
    })
    return this._sourceLifecycleDelegate
  }

  /** 获取 CRUD 委托（懒初始化） */
  private get crudDelegate(): CrudDelegate {
    this._crudDelegate ??= new CrudDelegate(
      this,
      (event) => this.events.emit(
        event.phase === 'before' ? 'crud:before' : 'crud:after',
        event,
      ),
      (delta, error) => this._trackMutating(delta, error),
    )
    return this._crudDelegate
  }

  /** 获取级联委托（懒初始化） */
  private get cascadeDelegate(): CascadeDelegate {
    this._cascadeDelegate ??= new CascadeDelegate(this)
    return this._cascadeDelegate
  }

  /** 获取选中状态委托（懒初始化） */
  private get selectionDelegate(): SelectionDelegate {
    this._selectionDelegate ??= new SelectionDelegate(
      this,
      (originatorId?) => this.emitCurrentRowChanged(originatorId),
      (originatorId?) => this.emitSelectedRowsChanged(originatorId),
    )
    return this._selectionDelegate
  }

  /** 获取本地变更委托（懒初始化） */
  private get localMutationDelegate(): LocalMutationDelegate {
    this._localMutationDelegate ??= new LocalMutationDelegate(
      this,
      (kinds) => this.emitRowsChanged(kinds),
      (affectedRows) => {
        this._rowsVersion++
        if (affectedRows === 'all') {
          this._applyComputedColumns(this.rows)
        } else if (affectedRows !== null) {
          this._applyComputedColumns(affectedRows)
        }
        this.aggregateDelegate.recompute(this.rows, this.selectedRows)
      },
    )
    return this._localMutationDelegate
  }

  /** 获取手工编辑追踪委托（懒初始化） */
  private get dirtyTrackingDelegate(): DirtyTrackingDelegate {
    this._dirtyTrackingDelegate ??= new DirtyTrackingDelegate(
      () => this._dataTable?.columns,
      () => this._computedDelegate.names,
      () => this.effectivePkFields,
    )
    return this._dirtyTrackingDelegate
  }

  /** 获取聚合委托（懒初始化） */
  private get aggregateDelegate(): AggregateDelegate {
    this._aggregateDelegate ??= new AggregateDelegate({
      getAggregates: () => this.aggregateError ? {} : this.aggregates,
      emitSummaryChanged: () => this.emitSummaryChanged(),
      emitSelectionSummaryChanged: () => this.emitSelectionSummaryChanged(),
    })
    return this._aggregateDelegate
  }

  // ─────────────────────────────────────────────
  // 公共委托访问器
  // ─────────────────────────────────────────────

  /** 选中状态委托 */
  get selection(): SelectionDelegate { return this.selectionDelegate }

  /** 本地内存变更委托 */
  get mutation(): LocalMutationDelegate { return this.localMutationDelegate }

  /** 网络 CRUD 委托 */
  get crud(): CrudDelegate { return this.crudDelegate }

  /** 手工编辑追踪委托 */
  get dirtyTracking(): DirtyTrackingDelegate { return this.dirtyTrackingDelegate }

  /** Reuse the row's existing edit and staged snapshots as its in-memory draft identity. */
  [captureDataViewPendingDraft](id: string | number, includeEditing = true): () => boolean {
    const tracking = this.dirtyTrackingDelegate
    const delegate = this.editingRowsDelegate
    const editing = includeEditing ? delegate.getEditingPatchIdentity(id) : undefined
    const changed = tracking.getOriginal(id)
    const deleted = tracking.getPendingDeleteSnapshot(id)
    const created = tracking.isPendingCreate(id) ? this.getRowById(id) : undefined
    return () => (!includeEditing || delegate.getEditingPatchIdentity(id) === editing)
      && tracking.getOriginal(id) === changed
      && tracking.getPendingDeleteSnapshot(id) === deleted
      && (tracking.isPendingCreate(id) ? this.getRowById(id) : undefined) === created
  }

  /** 当前编辑态行集合（按 rows 顺序返回 overlay 后的浅拷贝，含重新求值的计算列）。 */
  get editingRows(): DataRow[] {
    return this.editingRowsDelegate.buildEditingRowsList()
  }

  /** 事件总线——独立事件模型（currentRowChanged / selectedRowsChanged / rowsChanged / cleared / configChanged / requestStateChanged / mutatingChanged） */
  readonly events: SparkEventEmitter<DataViewEventMap> = createEventEmitter()

    /** 诊断日志接口。 */
protected logger = Logger('DataView')

  /**
   * 创建数据视图实例。
   *
   * @param tableName 视图所属表名。
   * @param viewId 视图 ID，默认 `default` 表示主数据视图。
   */
  constructor(tableName: string, viewId = 'default') {
    assertNoSeparator(tableName, 'tableName')
    assertNoSeparator(viewId, 'viewId')
    this.tableName = tableName
    this.viewId = viewId
  }

  /** 视图是否已销毁 */
  get destroyed(): boolean {
    return this._isDestroyed || this._isDisposing
  }

  // ─────────────────────────────────────────────
  // 委托所需的 DataTable 派生能力
  // ─────────────────────────────────────────────

  /** 向上访问 DataSet（独立 DataTable 未关联 DataSet 时返回 undefined） */
  get dataSet(): DataSet | undefined {
    this.checkDestroyed()
    return this.checkDataTableAttached().dataSet
  }

  /** CrudService 实例 */
  get crudService(): CrudService | undefined { this.checkDestroyed(); return this.checkDataTableAttached().crudService }
  /** CRUD 操作配置 */
  get crudConfig(): CrudOperationConfig | undefined { this.checkDestroyed(); return this.checkDataTableAttached().crudConfig }
  /** 数据校验器 */
  get validator(): DataValidator | undefined { this.checkDestroyed(); return this.checkDataTableAttached().validator }

  // ─────────────────────────────────────────────
  // 主键（委托访问器 + 公共访问器）
  // ─────────────────────────────────────────────

  /** 主键委托访问器（setPrimaryKeyGenerator / generatePrimaryKey 等通过 view.pk.xxx 访问） */
  get pk(): PrimaryKeyDelegate { return this._primaryKeyDelegate }

  /** 实际生效的主键字段名列表（不含合成列 `_pk`） */
  get effectivePkFields(): string[] { return this._primaryKeyDelegate.effectivePkFields }

  /**
   * 获取行的主键值（标量）。
   *
   * @param row 目标行。
   */
  getPkKey(row: DataRow): string | number | undefined { return this._primaryKeyDelegate.getPkKey(row) }

  /**
   * 从行数据构建服务端 PK payload。
   *
   * @param row 目标行。
   */
  buildServerPk(row: DataRow): Record<string, unknown> { return this._primaryKeyDelegate.buildServerPk(row) }

  // ─────────────────────────────────────────────
  // 请求流
  // ─────────────────────────────────────────────

  // ── 上行：父依赖解析 → 加载自身 ──────────────

  /**
   * 视图级加载编排器（幂等：requestState≠Idle 时直接返回）。外部应使用 refresh() 或 loadFromServer()。
   * 查询模式和读取范围来自queryConfig，父依赖使用各自视图的配置。
   */
  async requestData(): Promise<void> {
    await this.runRequestData()
  }

  /** 返回本次加载实际持有的代次，供调用方排除被后继查询替代的结果。 */
  private async runRequestData(): Promise<number> {
    this.assertResultReplacementAllowed()
    if (this.queryConfig.parentResult) {
      DataViewParentResult.resolve(this)
      DataViewParentResult.validateRequest(this, DataViewQuery.capture(this.queryConfig))
    }
    let requestId = this.currentLoadRequestId
    if (this.requestState !== RequestState.Idle) {
      if (this._pendingRequestData) return this._pendingRequestData
      this.logger.debug(`requestData 跳过（当前状态: ${this.requestState}），请使用 refresh() 强制刷新`)
      return requestId
    }

    // 没有输入依赖的本地视图可直接完成；其余视图走同一输入编排。
    if (this._shouldApplyStaticLocalFilter() && !this.queryConfig.parentResult && !this.queryConfig.filterLookups?.length
      && !this.dataSet?.getParentCascades(this.tableName, this.viewId).length) {
      this._syncStaticLocalFilterRows()
      this.selectionDelegate.applyAutoFirst()
      this.setRequestState(RequestState.Loaded)
      this.emitRequestCompleted()
      return requestId
    }

    const run = async (): Promise<number> => {
      let isScopeCurrent = this.captureQueryScope()
      this.setRequestState(RequestState.Preparing)
      if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return requestId

      // 逐个父视图检查依赖是否满足
      const ds = this.dataSet
      const parents = ds ? ds.getParentCascades(this.tableName, this.viewId) : []

      const cascadeFilters: DataViewFilterTree[] = []
      try {
        for (const rel of parents) {
          await this.requestCascadeSource(rel)
          if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return requestId
        }
        for (const rel of parents) {
          const cascadeFilter = ds?.resolveCascadeFilter(rel)
          if (cascadeFilter === null) {
            this.setRequestState(RequestState.Failed)
            return requestId
          }
          if (cascadeFilter !== undefined) cascadeFilters.push(cascadeFilter)
        }
        const pendingBeforeCascade = this._pendingRequestData
        if (!this.cascadeDelegate.applyInputs()) {
          this.rejectCascade(new Error('QUERY_CASCADE_INPUT: 父输入尚未就绪'))
          return requestId
        }
        // 采用本次级联写入的配置。若通知已启动另一笔读取，保留后继查询。
        if (this.isDestroyed() || this._pendingRequestData !== pendingBeforeCascade
          || (this.requestState !== RequestState.Idle && this.requestState !== RequestState.Preparing)) return requestId
        requestId = this.currentLoadRequestId
        isScopeCurrent = this.captureQueryScope()
        this.setRequestState(RequestState.Preparing)
        if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return requestId
      } catch (error) {
        if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return requestId
        this.rejectCascade(error)
        return requestId
      }

      const params: QueryParams = {...DataViewQuery.capture(this.queryConfig)}
      const cascadeFilter = cascadeFilters.length === 0
        ? undefined
        : cascadeFilters.length === 1
          ? cascadeFilters[0]
          : DataViewFilter.group({ logic: 'and', filters: cascadeFilters }).toJSON()
      const mergedFilter = this._mergeRemoteFilters(cascadeFilter, this.filterExpression)
      if (mergedFilter !== undefined) params.filter = mergedFilter

      if (this._shouldApplyStaticLocalFilter() && !this.queryConfig.parentResult) {
        try {
          const filter = await DataViewFilterLookup.resolve(this, mergedFilter)
          if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return requestId
          this.loadingError = null
          this.applyInMemoryCascade(filter)
        } catch (error) {if (this.ownsLoadRequest(requestId, isScopeCurrent)) this.rejectCascade(error)}
        return requestId
      }

      // 父视图未选中任何行时级联得到 in []：结果必为空，不发请求，也不沿用旧查询的新增许可。
      if (DataView.hasEmptyInClause(mergedFilter)) {
        this.loadingError = null
        this.#queryResult = undefined
        this._rebuildColumnMap()
        this._primaryKeyDelegate.ensurePkColumn()
        this.updateFromServer([])
        this.selectionDelegate.applyAutoFirst()
        this.setRequestState(RequestState.Loaded)
        this.emitRequestCompleted()
        return requestId
      }

      try {
        const beforeLoad = this.currentLoadRequestId
        const loading = this.loadFromServer(this.withViewQueryDefaults(params))
        // loadFromServer 先登记自己的代次，再同步通知状态并调用 owner。
        if (this.currentLoadRequestId !== beforeLoad) requestId = beforeLoad + 1
        await loading
      } catch (error: unknown) {
        if (requestId !== this.currentLoadRequestId) return requestId
        // 不再静默吞异常：记录错误、设置失败状态、通知订阅方
        this.logger.error(`requestData 失败 [${this.tableName}@${this.viewId}]: ${toErrorMessage(error)}`)
        this.loadingError = error instanceof Error ? error : new Error(toErrorMessage(error))
        this.setRequestState(RequestState.Failed)
      }

      // 子视图级联由 rowsChanged 等父视图事件驱动，无需主动推
      return requestId
    }

    const pending = run()
    if (!this.isDestroyed() && requestId === this.currentLoadRequestId) this._pendingRequestData = pending
    try {
      return await pending
    } finally {
      if (this._pendingRequestData === pending) this._pendingRequestData = null
    }
  }

  private static hasEmptyInClause(node: DataViewFilterTree | undefined): boolean {
    if (node === undefined) return false
    if ('logic' in node) return node.logic === 'and' && node.filters.some(child => DataView.hasEmptyInClause(child))
    return node.operator === 'in' && Array.isArray(node.value) && node.value.length === 0
  }

  private async requestCascadeSource(rel: DataViewQueryCascade): Promise<void> {
    const ds = this.dataSet
    if (!ds) return
    const parentView = ds.getView(rel.parentTable, rel.parentViewId)
    if (parentView?._pendingRequestData) {
      await parentView._pendingRequestData
    } else if (parentView?.requestState === RequestState.Idle
      && (ds.resolveCascadeFilter(rel) === null || DataViewQueryCascadeInputs.read(ds, rel) === null)) {
      await parentView.requestData()
    }
  }

  /** 只允许原代次失效自身。筛选等配置变更可以仅通知消费者，未必开启一笔查询。 */
  private ownsLoadRequest(requestId: number, isScopeCurrent: () => boolean): boolean {
    if (this.isDestroyed() || requestId !== this.currentLoadRequestId) return false
    if (isScopeCurrent()) return true
    this.currentLoadRequestId++
    this._resultStale = true
    this.setRequestState(RequestState.Idle)
    return false
  }

  /**
   * 从服务器拉取列表（带防重入 + 请求 ID 竞态保护）。
   * 等待查询及异步结果校验期间，原展示的行身份、非派生字段和值必须保持不变；变化时保留原展示并拒绝覆盖。
   * 计算列重算、选择、列顺序和标题变化不构成业务输入变化。
   *
   * @param params 查询参数；未提供的分页、排序、过滤及查询配置由当前视图生成，显式值只覆盖本次请求。
   */
  async loadFromServer(params?: QueryParams): Promise<CrudResult> {
    this.assertResultReplacementAllowed()
    if (this.requestState === RequestState.Loading) return { success: false, message: 'Already loading' }
    const assertOriginalResult=this.captureQueryReplacementGuard()

    const requestId = ++this.currentLoadRequestId
    this.loadingError = null
    let isScopeCurrent = () => true

    try {
      const resultRefreshIdentity = this.refreshIdentity()
      isScopeCurrent = this.captureQueryScope(resultRefreshIdentity)
      this.setRequestState(RequestState.Loading)
      if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return this._createRequestSupersededResult()
      const loadParams = this.buildTreeModeParams({...DataViewQuery.capture(this.queryConfig), ...params})
      Object.assign(loadParams, DataViewQuery.capture(loadParams))
      this.withViewQueryDefaults(loadParams)
      this.withScopeFilter(loadParams)
      if (this.queryConfig.cacheType && this.queryConfig.cacheType !== 'none' && !this.#queryExecutor?.invalidateQueryCache) {
        throw new Error('DATA_VIEW_QUERY_CACHE_UNSUPPORTED: 当前数据资源未接入结果缓存')
      }
      let parentCapture: ReturnType<DataView['captureChildResult']> | undefined
      let assertParentInputs: (() => void) | undefined
      if (loadParams.parentResult || this.queryConfig.parentResult) {
        if (!this.#queryExecutor?.parentResults) throw new Error('DATA_VIEW_PARENT_UNSUPPORTED: 当前查询owner未承接父结果来源')
        if (JSON.stringify(loadParams.parentResult) !== JSON.stringify(this.queryConfig.parentResult)) throw new Error('DATA_VIEW_PARENT_QUERY: 父来源仅由视图配置声明')
        DataViewParentResult.validateRequest(this, loadParams)
        const projection = structuredClone(this.fieldProjection), table = this.dataTable, dataSet = this.dataSet
        assertParentInputs = () => {
          if (resultRefreshIdentity !== this.refreshIdentity() || this.dataTable !== table || this.dataSet !== dataSet) throw new Error('DATA_VIEW_PARENT_QUERY: 子视图查询身份已变化')
          DataViewParentResult.validateRequest(this, {})
          DataViewParentResult.validateProjection(this, projection)
        }
      }
      let queryResult: DataViewQueryResult | undefined
      let result: CrudResult
      if (this.queryConfig.filterLookups?.length) {
        const filter = await DataViewFilterLookup.resolve(this, loadParams.filter ?? this.filterExpression)
        if (filter === undefined) delete loadParams.filter
        else loadParams.filter = filter
        if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return this._createRequestSupersededResult()
      }
      if (this.#queryExecutor !== undefined) {
        this.dataSet?.formalQueryGuard?.()
        if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return this._createRequestSupersededResult()
        queryResult = await this.#queryExecutor.executeQuery(this, loadParams)
        if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return this._createRequestSupersededResult()
        if (loadParams.parentResult) {
          const parent = DataViewParentResult.resolve(this)
          if (!parent) throw new Error('DATA_VIEW_PARENT_SOURCE: 父来源不存在')
          parentCapture = parent.captureChildResult(loadParams.parentResult.childModelName)
          if (parentCapture.result !== queryResult) throw new Error('DATA_VIEW_PARENT_SOURCE: owner返回了不同父结果')
        }
        result = { success: true, data: { rows: queryResult.rows, total: queryResult.total } }
      } else {
        result = await this.crudDelegate.list(loadParams)
        if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return this._createRequestSupersededResult()
      }

      if (result.success && result.data !== undefined) {
        if (queryResult !== undefined) {
          queryResult.assertIdentity(this.queryIdentity())
          parentCapture?.assertCurrent()
          assertParentInputs?.()
          assertOriginalResult()
          if (this.validateQueryResult) await this.validateQueryResult(queryResult)
          if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return this._createRequestSupersededResult()
          this.dataSet?.formalQueryGuard?.()
          if (!this.ownsLoadRequest(requestId, isScopeCurrent)) return this._createRequestSupersededResult()
          parentCapture?.assertCurrent()
          assertParentInputs?.()
          assertOriginalResult()
          if (parentCapture && parentCapture.result !== queryResult) throw new Error('DATA_VIEW_PARENT_SOURCE: owner返回了不同父结果')
          const previousGuard = this.#parentResultGuard
          const captured = parentCapture
          this.#parentResultGuard = captured ? () => {assertParentInputs?.(); captured.assertCurrent()} : undefined
          try {this.ingestQueryResult(queryResult, resultRefreshIdentity)} catch (error) {this.#parentResultGuard = previousGuard; throw error}
        } else {
          assertOriginalResult()
          this.updateFromServer(normalizeServerRowsData(result.data, `DataView.loadFromServer ${this.tableName}@${this.viewId}`))
        }
        // 确保树形数据的所有子节点计算列已求值，再触发 autoFirst（会级联到子视图）
        this._applyComputedColumns(this.rows)
        this.selectionDelegate.applyAutoFirst()
        this.setRequestState(RequestState.Loaded)
        if (requestId === this.currentLoadRequestId) this.emitRequestCompleted()
      } else {
        this.setRequestState(RequestState.Failed)
      }
      return result
    } catch (error) {
      if (!this.ownsLoadRequest(requestId, isScopeCurrent)) {
        this.logger.debug(`loadFromServer 请求 ${requestId} 异常被忽略（已被新请求替代）`)
        return this._createRequestSupersededResult()
      }

      this.loadingError = toError(error)
      this.setRequestState(RequestState.Failed)
      throw error
    }
  }

  /** Request-local proof only; does not create an editable row store or change dirty tracking. */
  private captureQueryReplacementGuard():()=>void{
    const currentFields=()=>this.columns.map(column=>column.name).filter(name=>name!=='_pk'&&!name.startsWith('lingma_sys_')&&!this.computedColumnNames.has(name))
    const fields=currentFields()
    const rows=this.rows.slice(),values=structuredClone(rows.map(row=>fields.map(field=>row[field])))
    return()=>{
      const current=new Set(currentFields())
      if(current.size!==fields.length||fields.some(field=>!current.has(field))||this.rows.length!==rows.length||rows.some((row,index)=>this.rows[index]!==row
        ||!sameQueryReplacementValue(fields.map(field=>row[field]),values[index]))){
        throw new DataViewUnsavedChangesError(`DATA_VIEW_UNSAVED_CHANGES: ${this.tableName}@${this.viewId} 查询期间原数据已变化，保留修改并拒绝覆盖`)
      }
    }
  }

  private ingestQueryResult(context: DataViewQueryResult, refreshIdentity: string): void {
    context.assertIdentity(this.queryIdentity())
    this.assertResultReplacementAllowed()
    if (context.nextPageAvailable !== undefined && typeof context.nextPageAvailable !== 'boolean') throw new Error('DATA_VIEW_NEXT_PAGE: 下一页状态必须是布尔值或未确认')
    if (context.resultKind === 'join' && context.resultPrimaryKey !== '') throw new Error('DATA_VIEW_JOIN_IDENTITY: 连接投影不能声明可写实体键')
    if (context.columns !== undefined) {
      const names = new Set<string>()
      for (const column of context.columns) {
        if (typeof column.name !== 'string' || !column.name.trim() || column.name === '_pk' || names.has(column.name)) throw new Error('DATA_VIEW_RESULT_COLUMNS: 结果列名无效或重复')
        names.add(column.name)
      }
    }
    const originalRows = new WeakMap<DataRow, DataViewQueryRow>()
    const rows = context.rows.map(row => {
      const clone = structuredClone(row)
      originalRows.set(clone, row)
      return clone
    })
    const total = context.total
    const previousContext = this.#queryResult
    const previousRefreshIdentity = this.#queryResultRefreshIdentity
    const previousComputedToken = this.#computedQueryToken
    const previousOriginalRows = this.#queryOriginalRows
    const previousRows = this.rows
    const previousTotal = this.total
    try {
      this.#queryResult = context
      this.#queryResultRefreshIdentity = refreshIdentity
      this._rebuildColumnMap()
      this._primaryKeyDelegate.ensurePkColumn()
      this.#computedQueryToken = {}
      this.#queryOriginalRows = originalRows
      this.#ingestingQueryResult = true
      this.updateFromServer({ rows, total })
    } catch (error) {
      this.#queryResult = previousContext
      this.#queryResultRefreshIdentity = previousRefreshIdentity
      this._rebuildColumnMap()
      this._primaryKeyDelegate.ensurePkColumn()
      this.#computedQueryToken = previousComputedToken
      this.#queryOriginalRows = previousOriginalRows
      this.rows = previousRows
      this.total = previousTotal
      throw error
    } finally {
      this.#ingestingQueryResult = false
    }
  }

  /**
   * 按服务端 PK 拉取单条记录。
   * 默认会将结果同步回本地 rows；可选设为当前行。
   *
   * @param pk 服务端主键 payload。
   * @param options 单条记录拉取后的同步选项。
   */
  async retrieveRecord(
    pk: Record<string, unknown>,
    options?: RetrieveRecordOptions,
  ): Promise<CrudResult<DataRow>> {
    this.checkDestroyed()
    const result = await this.crudDelegate.retrieveRecord(pk)
    if (result.success && result.data) {
      this._syncRetrievedRow(result.data, options)
    }
    return result
  }

  /**
   * 按本地主键值拉取单条记录。
   * 若本地已存在该行，会优先构造真实服务端 PK；否则回退到 `{ [primaryKey]: id }`。
   *
   * @param id 本地主键值。
   * @param options 单条记录拉取后的同步选项。
   */
  async retrieveRecordById(
    id: string | number,
    options?: RetrieveRecordOptions,
  ): Promise<CrudResult<DataRow>> {
    this.checkDestroyed()
    const localRow = this.getRowById(id)
    const serverPk = localRow
      ? this.buildServerPk(localRow)
      : { [this.primaryKey]: id }
    const result = await this.crudDelegate.retrieveRecord(serverPk)
    if (result.success && result.data) {
      this._syncRetrievedRow(result.data, options, id)
    }
    return result
  }

  private buildTreeModeParams(params?: QueryParams, treeMode?: 'flat' | 'nested'): QueryParams {
    return {
      ...(params ?? {}),
      treeMode: treeMode ?? this.treeMode,
    }
  }

    /** 无未保存修改时加载嵌套树；拒绝发生在请求前，不改变原查询状态。 */
async loadTreeNested(rootId?: string | number | null, limit?: number, depthLimit?: number): Promise<CrudResult<NestedTreeNode[]>> {
    this.assertResultReplacementAllowed()
    if (this.queryConfig.cacheType && this.queryConfig.cacheType !== 'none') {
      throw new Error('DATA_VIEW_QUERY_CACHE_UNSUPPORTED: 独立树API未接入结果缓存，请使用已支持的视图查询链')
    }
    if (this.requestState === RequestState.Loading) return { success: false, message: 'Already loading' }

    this.loadingError = null
    this.setRequestState(RequestState.Loading)

    const requestId = ++this.currentLoadRequestId

    try {
      const treeManager: TreeManager = this._ensureTreeManager()
      const rows = await treeManager.fetchNested({ rootId, limit, depthLimit, treeMode: 'nested' })
      this.assertTreeManagerCurrent(treeManager)

      if (requestId !== this.currentLoadRequestId) {
        this.logger.debug(`loadTreeNested 请求 ${requestId} 被更新的请求 ${this.currentLoadRequestId} 替代，忽略响应`)
        return this._createRequestSupersededResult()
      }

      this.updateFromServer(rows.map(dataViewRowFromRecord))
      // 确保树形数据的所有子节点计算列已求值，再触发 autoFirst（会级联到子视图）
      this._applyComputedColumns(this.rows)
      this.selectionDelegate.applyAutoFirst()
      this.setRequestState(RequestState.Loaded)
      if (requestId === this.currentLoadRequestId) this.emitRequestCompleted()
      return { success: true, data: rows }
    } catch (error) {
      if (requestId !== this.currentLoadRequestId) {
        this.logger.debug(`loadTreeNested 请求 ${requestId} 异常被忽略（已被新请求替代）`)
        return this._createRequestSupersededResult()
      }

      this.loadingError = toError(error)
      this.setRequestState(RequestState.Failed)
      throw error
    }
  }

  /**
   * 拒绝覆盖未保存变更或未确认提交的原查询；通过检查后置 Idle 并按当前视图输入重新查询。
   * 使用当前queryConfig，不在调用点维护另一份查询模式。
   */
  async refresh(): Promise<void> {
    this.prepareQueryReload(true)
    return this.requestData()
  }

  private async reloadQuery(): Promise<void> {
    this.prepareQueryReload()
    return this.requestData()
  }

  private prepareQueryReload(invalidateCache = false): number {
    this.assertResultReplacementAllowed()
    const previousId = this.currentLoadRequestId
    if (invalidateCache && !this.queryConfig.parentResult) this.#queryExecutor?.invalidateQueryCache?.()
    if (this.isDestroyed() || previousId !== this.currentLoadRequestId) return previousId
    const requestId = ++this.currentLoadRequestId
    this.setRequestState(RequestState.Idle)
    return requestId
  }

  /** 是否存在等待本视图编辑、提交或查询结束的刷新请求；仅为运行状态，不序列化。 */
  get refreshPending(): boolean {return this._refreshRequest !== undefined}

  /**
   * 请求沿当前视图的原查询链刷新；有未保存修改、未确认提交或在途操作时合并延期，处理结束后自动执行一次。
   * 延期请求在配置、输入、模型身份变化或销毁后取消；不取消用户编辑、不重放写入，查询失败不自动重试。
   * 显式证据读取可传 defer=false。受阻时立即失败，保留已有延期请求，不登记本次请求。
   * @returns 本次刷新已读、延期、失败或失效。延期登记返回 success=true，后续异步失败由 requestState 和 loadingError 报告。
   */
  async requestRefresh({defer = true}: Readonly<{defer?: boolean}> = {}): Promise<DataViewRefreshResult> {
    this.checkDestroyed()
    const identity = this.refreshIdentity(), table = this._dataTable
    const blocked = this.refreshBlocked()
    if (!defer && (blocked || this.refreshPending)) {
      return {success: false, refreshStatus: 'failed', message: '当前视图尚不能读取'}
    }
    if (blocked) {
      this._refreshRequest = {identity, table}
      for (const event of DataView.refreshEvents) this.events.on(event, this.scheduleRefresh)
      this.events.on('configChanged', this.clearRefreshRequest)
      return {success: true, refreshStatus: 'deferred', message: '刷新已登记，等待当前修改或操作结束'}
    }
    this.clearRefreshRequest()
    const filterRevision = this.filterRevision
    const isScopeCurrent = this.captureQueryScope(identity)
    const preparedId = this.prepareQueryReload(true)
    const preparedState = this.requestState
    if (!this.ownsLoadRequest(preparedId, isScopeCurrent) || preparedState !== RequestState.Idle) {
      return {...this._createRequestSupersededResult(), refreshStatus: 'invalidated'}
    }
    const requestId = await this.runRequestData()
    if (this.isDestroyed() || table !== this._dataTable) {
      return {success: false, refreshStatus: 'invalidated', message: '刷新视图已失效'}
    }
    // 加载完成的通知也可以修改筛选。级联已在加载中核对自己的输入。
    if (!this.ownsLoadRequest(requestId, () => filterRevision === this.filterRevision)) {
      return {...this._createRequestSupersededResult(), refreshStatus: 'invalidated'}
    }
    // 请求发出后也可能产生编辑；接纳守卫会保留草稿，此时继续等待而不是丢掉刷新意图。
    if (defer && this.loadingError instanceof DataViewUnsavedChangesError
      && (this.hasUnconfirmedSave || this.hasEditingChanges() || this._dirtyTrackingDelegate?.hasPendingChanges()) && identity === this.refreshIdentity()) {
      return this.requestRefresh()
    }
    return this.requestState === RequestState.Loaded ? {success: true, refreshStatus: 'read', message: '视图已刷新'}
      : {success: false, refreshStatus: 'failed', message: this.loadingError?.message ?? '视图刷新未完成'}
  }

  private refreshBlocked(): boolean {
    return this.mutating || this.requestState === RequestState.Loading || this.requestState === RequestState.Preparing
      || this.hasUnconfirmedSave || this.hasEditingChanges() || this._dirtyTrackingDelegate?.hasPendingChanges() === true
  }

  /** @internal 固定查询输入与配置代次，切换后恢复原值也需重新发起读取。 */
  [captureDataViewReadbackScope](): () => boolean {
    const revision = this.readbackScopeRevision
    try {
      const isScopeCurrent = this.captureQueryScope()
      return () => revision === this.readbackScopeRevision && isScopeCurrent()
    }
    catch {return () => false}
  }

  private captureQueryScope(identity = this.refreshIdentity()): () => boolean {
    const revision = this.filterRevision
    return () => {
      if (this.destroyed || revision !== this.filterRevision) return false
      try {return this.refreshIdentity() === identity}
      catch {return false}
    }
  }

  private refreshIdentity(): string {
    const {autoQuery: _autoQuery, ...queryConfig} = this.queryConfig
    return JSON.stringify([this.#queryExecutor ? this.queryIdentity() : [this.dataSet?.scenarioId, this.tableName],
      this.viewId, this.queryContext, queryConfig, this.newRowFields, this.scopeFilter, this.filterExpression, this.sortExpression, this.page, this.pageSize])
  }

  private readonly clearRefreshRequest = (): void => {
    this._refreshRequest = undefined
    for (const event of DataView.refreshEvents) this.events.off(event, this.scheduleRefresh)
    this.events.off('configChanged', this.clearRefreshRequest)
  }

  private readonly scheduleRefresh = (): void => {
    if (!this._refreshRequest || this._refreshScheduled) return
    this._refreshScheduled = true
    queueMicrotask(() => {
      this._refreshScheduled = false
      const request = this._refreshRequest
      if (!request) return
      try {
        if (this._isDestroyed || request.table !== this._dataTable
          || request.identity !== this.refreshIdentity()) {this.clearRefreshRequest(); return}
        if (this.refreshBlocked()) return
        this.clearRefreshRequest()
        void this.requestRefresh().catch(cause => {
          if (!this._isDestroyed) {this.loadingError = toError(cause); this.setRequestState(RequestState.Failed)}
        })
      } catch (cause) {
        this.clearRefreshRequest()
        if (!this._isDestroyed) {this.loadingError = toError(cause); this.setRequestState(RequestState.Failed)}
      }
    })
  }

  /**
   * 核对本视图是否可替换查询结果；组合操作应在释放当前展示或读取其他来源前调用。
   * 编辑覆盖、待提交变更和未确认提交均以本DataView为准；本方法不查询、不取消、不保存。
   */
  assertResultReplacementAllowed(): void {
    this.checkDestroyed()
    if (this._isDisposing) throw new Error('DATA_VIEW_DISPOSING: 视图正在释放')
    if (this.#refreshingSavedRowPermissions) throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_BUSY: 新增行权限正在回读')
    if (this.hasUnconfirmedSave) {
      throw new DataViewUnsavedChangesError(`DATA_VIEW_UNCONFIRMED_SAVE: ${this.tableName}@${this.viewId} 存在未确认提交，请先通过原保存入口核验`)
    }
    if (this._dirtyTrackingDelegate?.hasPendingChanges() || this.hasEditingChanges()) {
      throw new DataViewUnsavedChangesError(`DATA_VIEW_UNSAVED_CHANGES: ${this.tableName}@${this.viewId} 必须先保存或明确放弃修改`)
    }
  }

  private assertResultWritable(): void {
    this.checkDestroyed()
    if (this._isDisposing) throw new Error('DATA_VIEW_DISPOSING: 视图正在释放')
    this.#queryResult?.assertIdentity(this.queryIdentity())
    if (this.#queryResult?.resultPrimaryKey === '') {
      throw new Error(`DATA_VIEW_KEYLESS_READONLY: ${this.tableName}@${this.viewId} 无可写记录身份的查询结果不可修改`)
    }
    if (this._resultStale) {
      throw new Error(`DATA_VIEW_RESULT_STALE: ${this.tableName}@${this.viewId} 查询结果已过期，重新查询成功后才能修改`)
    }
  }

  /** 级联输入失败使在途结果失效；未保存编辑或未确认提交仍保留原查询上下文供显式处理。 */
  rejectCascade(error: unknown): void {
    this.currentLoadRequestId++
    this.loadingError = toError(error)
    if (!this.hasUnconfirmedSave && !this.hasEditingChanges() && !this._dirtyTrackingDelegate?.hasPendingChanges()) {
      this.setRequestState(RequestState.Failed)
    }
  }

  /**
   * 无 API 时的内存级联过滤（从 DataTable.rows 按依赖过滤条件写入视图）。
   *
   * @param filter 已合并所有输入值与视图自身条件的过滤表达式。
   */
  applyInMemoryCascade(filter: DataViewFilterTree | undefined): void {
    // 从 DataTable.rows 读取全量静态源数据（可在多次父行切换中反复过滤）
    const srcRows: DataRow[] = this._dataTable?.rows ?? []
    let filteredRows = srcRows.slice()

    if (filter !== undefined) {
      const local = new DataViewFilterLocal(this._parseFilter(filter))
      local.validateFields(this._getAvailableLocalFilterFields())
      filteredRows = srcRows.filter(row => local.matches(row))
    }

    this.updateFromServer(filteredRows)
    this.selectionDelegate.applyAutoFirst()
    // 内存级联不走网络，requestState 直接 Loaded。
    this.setRequestState(RequestState.Loaded)
    this.emitRequestCompleted()
  }

  // ─────────────────────────────────────────────
  // 本地 CRUD（内存同步，不触发网络请求）
  // ─────────────────────────────────────────────

  /**
   * 将服务端响应同步到本地字段（rows / total / page / pageSize）——splice 保持数组引用稳定。
   *
   * @param data 服务端返回的行数组或行数据响应载荷。
   */
  updateFromServer(data: DataViewServerRowsPayload | DataRow[]): void {
    this.assertResultReplacementAllowed()
    this.localMutationDelegate.updateFromServer(data)
    if (!this.#ingestingQueryResult) this.#queryOriginalRows = new WeakMap<DataRow, DataViewQueryRow>()
    this.syncTreeManagerFromRows()
    this.emitRowsChanged()
  }

  /**
   * 本地追加一行，触发计算列求值 + 聚合重算 + rowsChanged。
   *
   * @param row 要追加的行。
   */
  appendRow(row: DataRow): void {
    this.assertResultWritable()
    this.localMutationDelegate.appendRow(row)
    this.syncTreeManagerFromRows()
  }

  /**
   * 本地按主键部分更新一行；返回是否成功（行不存在时 false）。
   *
   * @param id 目标行主键值。
   * @param data 要合并到目标行上的字段更新。
   */
  updateRowById(id: string | number, data: Partial<DataRow>): boolean {
    return this.updateNativeRow(id, data)
  }

  private updateNativeRow(id: string | number, data: Partial<DataRow>, onApplied?: (row: DataRow) => void): boolean {
    this.assertResultWritable()
    return this.applyNativeRowUpdate(id, data, onApplied)
  }

  private applyNativeRowUpdate(id: string | number, data: Partial<DataRow>, onApplied?: (row: DataRow) => void): boolean {
    const updated = this.localMutationDelegate.updateRowById(id, data, onApplied)
    if (updated) this.syncTreeManagerFromRows()
    return updated
  }

  /**
   * 本地按主键删除一行，清理选中引用；返回是否成功（行不存在时 false）。
   *
   * @param id 目标行主键值。
   */
  deleteRowById(id: string | number): boolean {
    this.assertResultWritable()
    const deleted = this.localMutationDelegate.deleteRowById(id)
    if (deleted) {
      this.syncTreeManagerFromRows()
    }
    return deleted
  }

  /**
   * 无未保存变更时整批替换行，并清理无效选中引用。
   *
   * @param rows 新的完整行列表。
   */
  replaceRows(rows: DataRow[]): void {
    this.assertResultReplacementAllowed()
    this.localMutationDelegate.replaceRows(rows)
    this.syncTreeManagerFromRows()
  }

  // ─────────────────────────────────────────────
  // 编辑态缓冲（UI 字段编辑 → apply → 手工编辑/脏追踪）
  // ─────────────────────────────────────────────

  /**
   * 是否存在编辑态变更。
   *
   * @param id 可选行主键值；省略时检查是否存在任意编辑态变更。
   */
  hasEditingChanges(id?: string | number): boolean {
    return this.editingRowsDelegate.hasEditingChanges(id)
  }

  /**
   * 获取指定行当前编辑态 patch。
   *
   * @param id 目标行主键值。
   */
  getEditingPatch(id: string | number): Partial<DataRow> | undefined {
    return this.editingRowsDelegate.getEditingPatch(id)
  }

  /**
   * 获取指定行的编辑态 overlay；未编辑时返回当前 DataView 行。
   *
   * @param id 目标行主键值。
   */
  getEditingRow(id: string | number): DataRow | null {
    return this.editingRowsDelegate.getEditingRow(id)
  }

  /**
   * 捕获一行指定字段的编辑检查点，供局部弹窗确认/取消；值仍由本DataView持有。
   * @param id 当前视图内的行主键，不移动当前行或选择。
   * @param fields 本次交互负责的已声明字段；不能为空，也不能包含主键字段。
   * @returns restore一次性恢复打开前的编辑覆盖，保留范围外修改，并在整体恢复后通知值变化；release仅释放检查点，保留编辑，不保存数据。
   * @remarks 支持稳定的待新增行，取消仅恢复编辑覆盖，保留新增。不能回滚已应用或已提交数据，也不授予权限；查询身份、原行、待提交状态变化或视图销毁后不能恢复；不参与序列化。
   */
  createEditingCheckpoint(id: string | number, fields: readonly string[]): {restore(): void; release(): void} {
    return this.editingRowsDelegate.createEditingCheckpoint(id, fields)
  }

  /**
   * 将 UI 字段值写入编辑态，不直接污染 rows。
   *
   * @param id 目标行主键值。
   * @param field 要编辑的字段名。
   * @param value 新字段值。
   */
  updateEditingValue(id: string | number, field: string, value: unknown): DataRow {
    return this.editingRowsDelegate.updateEditingValue(id, field, value)
  }

  /**
   * 读取行内 JSON 源字段的一个成员；源字段为空时成员视为缺失。
   *
   * @param row 当前视图行或编辑态行。
   * @param member 源字段、成员路径与存储格式。
   * @returns 成员值；缺失的对象成员返回 undefined。
   * @throws 源字段不是 JSON 容器或路径父级不存在时失败，不吞掉畸形原值。
   * @remarks 只读取已返回的源字段值，不判断读取权限；隐藏或脱敏由调用方按源字段的 fieldAccess 处理。
   */
  readFieldMember(row: Readonly<DataRow>, member: DataFieldMemberRef): unknown {
    return this.editingRowsDelegate.readFieldMember(row, member)
  }

  /**
   * 将一个 JSON 成员的修改合并回源字段的编辑态，保留源字段其它成员。
   *
   * @param id 目标行主键值。
   * @param edit 源字段、成员路径、存储格式与新值；value 为 undefined 时移除对象成员。
   * @returns 合并后的编辑态行。
   * @remarks 合并结果经 updateEditingValue 写入，编辑追踪、取消、字段权限与保存差异均沿源字段；不检查写权限，调用方须先核对源字段 fieldAccess。
   */
  updateEditingMember(id: string | number, edit: DataFieldMemberEdit): DataRow {
    return this.editingRowsDelegate.updateEditingMember(id, edit)
  }

  /**
   * 丢弃指定行或全部编辑态变更。
   *
   * @param ids 可选行主键值列表；省略时丢弃全部编辑态变更。
   * @throws 正在应用的目标不能取消；混合范围在任何修改前整体拒绝。
   */
  discardEditingRows(ids?: Array<string | number>): number {
    return this.editingRowsDelegate.discardEditingRows(ids)
  }

  /**
   * 丢弃 query-backed 视图的待提交本地状态；无变更的懒加载视图无需查询基线。
   * 实际取消完全部本地变更且无未知保存或新增权限恢复责任时，清理已知变更错误；空操作不清理错误。
   * 后续重新查询由调用方显式发起。
   */
  discardPendingChanges(ids?: ReadonlyArray<string | number>): number {
    this.checkDestroyed()
    const editingDelegate = this.editingRowsDelegate
    editingDelegate.assertEditingApplyIdle(ids)
    if (ids?.length === 0) return 0
    if (this.mutating || this.requestState === RequestState.Loading) {
      throw new Error('DATA_VIEW_DISCARD_BUSY: 保存或查询期间不能丢弃待处理变更')
    }
    if (!this.hasUnconfirmedSave && !this.hasEditingChanges() && !this._dirtyTrackingDelegate?.hasPendingChanges()) {
      this.events.emit('editingDiscarded', ids === undefined ? undefined : [...new Set(ids)])
      return 0
    }
    const executor = this.#queryExecutor
    const context = this.currentQueryResult()
    if (executor === undefined || context === undefined) {
      throw new Error('DATA_VIEW_DISCARD_OWNER: 丢弃需要原查询 owner 与强查询基线')
    }

    const tracking = this.dirtyTrackingDelegate
    const pendingIds = new Set<string | number>([
      ...tracking.pendingCreateIds,
      ...tracking.dirtyRowIds,
      ...tracking.pendingDeleteIds,
      ...editingDelegate.getEditingPatchKeys(),
      ...editingDelegate.getEditingOriginalKeys(),
    ])
    const targets = ids === undefined
      ? [...pendingIds]
      : [...new Set(ids)].filter(id => pendingIds.has(id))
    if (targets.length === 0) {
      this.events.emit('editingDiscarded', ids === undefined ? undefined : [...new Set(ids)])
      return 0
    }
    const targetIds = new Set(targets)

    const baselineByOwnerKey = new Map<unknown, DataViewQueryRow[]>()
    const baselineRows = context.rows.map(row => {
      const ownerKey = context.rowKey(row)
      const dataRow = dataViewRowFromRecord(structuredClone(row))
      this._applyComputedColumns([dataRow])
      const id = this.getPkKey(dataRow)
      if (ownerKey === undefined || ownerKey === null || id === undefined) {
        throw new Error('DATA_VIEW_DISCARD_BASELINE: 查询基线缺少唯一行身份')
      }
      const matches = baselineByOwnerKey.get(ownerKey) ?? []
      matches.push(row)
      baselineByOwnerKey.set(ownerKey, matches)
      return { id, ownerKey, row: dataRow }
    })
    const baselineById = new Map<string | number, typeof baselineRows>()
    for (const item of baselineRows) {
      const matches = baselineById.get(item.id) ?? []
      matches.push(item)
      baselineById.set(item.id, matches)
    }
    const currentById = new Map<string | number, DataRow[]>()
    for (const row of this.rows) {
      const id = this.getPkKey(row)
      if (id === undefined) continue
      const matches = currentById.get(id) ?? []
      matches.push(row)
      currentById.set(id, matches)
    }

    const restoreRows = new Map<string | number, DataRow>()
    const createIds = new Set(tracking.pendingCreateIds)
    for (const id of targets) {
      const pendingCreate = createIds.has(id)
      const pendingDelete = tracking.pendingDeleteIds.has(id)
      const currentRows = currentById.get(id) ?? []
      const deletedSnapshot = tracking.getPendingDeleteSnapshot(id)
      const targetRow = currentRows[0] ?? deletedSnapshot
      if (currentRows.length > 1 || (pendingCreate && currentRows.length !== 1)
        || (pendingDelete && currentRows.length !== 0)) {
        throw new Error(`DATA_VIEW_DISCARD_ROW: 待丢弃行 ${String(id)} 不能唯一定位`)
      }
      if (targetRow === undefined) {
        const editingOriginal = editingDelegate.getEditingOriginalRow(id)
        const hasEditingOverlay = editingDelegate.hasEditingOverlay(id)
        const hasPendingRowState = pendingCreate || pendingDelete || tracking.dirtyRowIds.has(id)
        const editingOwnerKey = editingOriginal === undefined ? undefined : context.rowKey(editingOriginal)
        const baselineHasEditingIdentity = editingOwnerKey === undefined || editingOwnerKey === null
          || baselineByOwnerKey.has(editingOwnerKey) || (baselineById.get(id)?.length ?? 0) > 0
        if (!hasEditingOverlay || hasPendingRowState || editingOriginal === undefined || baselineHasEditingIdentity) {
          throw new Error(`DATA_VIEW_DISCARD_ROW: 待丢弃行 ${String(id)} 缺少本地行身份`)
        }
        continue
      }
      const ownerKey = context.rowKey(targetRow)
      const originals = ownerKey === undefined || ownerKey === null ? [] : baselineByOwnerKey.get(ownerKey) ?? []
      if (pendingCreate) {
        if (originals.length > 0) throw new Error(`DATA_VIEW_DISCARD_BASELINE: 新增行 ${String(id)} 与查询基线身份冲突`)
        continue
      }
      if (originals.length !== 1) throw new Error(`DATA_VIEW_DISCARD_BASELINE: 行 ${String(id)} 缺少唯一查询基线`)
      const originalMatches = baselineById.get(id) ?? []
      const original = originalMatches[0]
      if (originalMatches.length !== 1 || original === undefined || original.ownerKey !== ownerKey) {
        throw new Error(`DATA_VIEW_DISCARD_BASELINE: 行 ${String(id)} 的查询基线身份不匹配`)
      }
      restoreRows.set(id, original.row)
    }

    const nextRows = this.rows.flatMap(row => {
      const id = this.getPkKey(row)
      if (id === undefined || !targetIds.has(id)) return [row]
      if (createIds.has(id)) return []
      const restored = restoreRows.get(id)
      return restored === undefined ? [row] : [restored]
    })
    const nextRowIds = new Set(nextRows.flatMap(row => {
      const id = this.getPkKey(row)
      return id === undefined ? [] : [id]
    }))
    const pendingDeleteIds = new Set([...tracking.pendingDeleteIds].filter(id => targetIds.has(id)))
    const rowsBefore = new Map<string | number, DataRow[]>()
    const rowsAfter = new Map<string | number, DataRow[]>()
    let pendingBeforeNextSurvivor: DataRow[] = []
    let previousSurvivorId: string | number | undefined
    for (const item of baselineRows) {
      if (pendingDeleteIds.has(item.id)) {
        pendingBeforeNextSurvivor.push(item.row)
      } else if (nextRowIds.has(item.id)) {
        if (pendingBeforeNextSurvivor.length > 0) {
          rowsBefore.set(item.id, pendingBeforeNextSurvivor)
          pendingBeforeNextSurvivor = []
        }
        previousSurvivorId = item.id
      }
    }
    let rowsAtStart: DataRow[] = []
    if (pendingBeforeNextSurvivor.length > 0) {
      if (previousSurvivorId === undefined) {
        rowsAtStart = pendingBeforeNextSurvivor
      } else {
        rowsAfter.set(previousSurvivorId, pendingBeforeNextSurvivor)
      }
    }
    const orderedRows: DataRow[] = [...rowsAtStart]
    for (const row of nextRows) {
      const id = this.getPkKey(row)
      if (id !== undefined) orderedRows.push(...(rowsBefore.get(id) ?? []))
      orderedRows.push(row)
      if (id !== undefined) orderedRows.push(...(rowsAfter.get(id) ?? []))
    }

    let editingChanged = false
    for (const id of targets) {
      tracking.cancelCreate(id)
      tracking.clearDirty(id)
      tracking.cancelDelete(id)
      this.newRowDelegate.forgetExplicitNewRowId(id)
      if (!this.hasUnconfirmedSave) this.newRowDelegate.forgetChildCreateParent(id)
      editingChanged = editingDelegate.removeEditingStateForId(id) || editingChanged
    }
    this.mutation.replaceRows(orderedRows)
    this.syncTreeManagerFromRows()
    this.events.emit('editingDiscarded', ids === undefined ? undefined : [...new Set(ids)])
    if (editingChanged) this.emitEditingChanged()
    // 同步取消事件可能启动新操作，因此重新核对实际并发计数。
    if (!this.destroyed && this.mutatingError !== null && this._mutatingCount === 0
      && !this.hasUnconfirmedSave && !this.hasPendingSavedRowPermissions
      && !this.hasEditingChanges() && !tracking.hasPendingChanges()) {
      this.mutatingError = null
      this.events.emit('mutatingChanged', false)
    }
    return targets.length
  }

  /**
   * 将编辑态 patch 应用到现有 editRowById 管线。
   *
   * @param ids 可选行主键值列表；省略时应用全部编辑态变更。
   * @remarks 首轮同步捕获全部目标的覆盖与查询身份；等待期间的新输入留在原编辑域，不加入本次应用。
   * 仅消费本次原生修改产生的行中已应用的字段；部分失败不回滚已修改行，同目标重复应用及取消在修改前拒绝。
   */
  async applyEditingRows(ids?: Array<string | number>): Promise<CrudResult<DataViewApplyEditingRowsResult>> {
    return this.editingRowsDelegate.applyEditingRows(ids)
  }

  // ─────────────────────────────────────────────
  // 手工编辑（带脏追踪）
  // ─────────────────────────────────────────────

  /**
   * 本地新增行。commitMode='staged' 时标记为 pending-create（saveChanges 统一提交）；
   * commitMode='immediate' 且已配置 API 时立即调用 crud.createRecord。
   *
   * @param data 新行数据。
   */
  addRow(data: Partial<DataRow>): Promise<DataRow | CrudResult<DataRow>> {
    return this.newRowDelegate.addRow(data)
  }

  /**
   * 通过原查询owner独立提交正式主键身份与普通新增字段。
   * 仅当当前结果报告相同 resultPrimaryKey、owner声明prepareNewRowWithIdentity，且表级新增获准时使用。
   * 普通字段在任何行进入DataView前逐项预检正式列、计算规则与新行写权限；owner返回身份须与请求完全一致。
   * @param identity 与当前结果主键完全一致的正式身份字段和值。
   * @param data 待写入的新行普通字段，不包含身份字段。
   * @returns 被同一DataView接受并进入新增脏追踪的完整行。
   */
  addRowWithIdentity(
    identity: DataViewNewRowIdentity,
    data: Partial<DataRow>,
  ): Promise<DataRow | CrudResult<DataRow>> {
    return this.newRowDelegate.addRowWithIdentity(identity, data)
  }

  /**
   * Adds a child through the current DataView query owner, using its generated identity unless one is explicitly supplied.
   * @param input Explicit parent identity mapping, optional child identity, and ordinary child values.
   * @returns The staged child row accepted by this DataView.
   */
  addChildRow(input: DataViewChildRowInput): Promise<DataRow | CrudResult<DataRow>> {
    return this.newRowDelegate.addChildRow(input)
  }

  private preflightNewRowFields(context: DataViewQueryResult, data: Partial<DataRow>, parentKey?: unknown): void {
    this.newRowDelegate.preflightNewRowFields(context, data, parentKey)
  }

  /**
   * 本地删除行。commitMode='staged' 时标记为 pending-delete（saveChanges 统一提交），成功后清除此行编辑覆盖；取消恢复原查询基线。
   * commitMode='immediate' 且已配置 API 时立即调用 crud.deleteRecord。
   *
   * @param id 目标行主键值。
   */
  removeRow(id: string | number): Promise<boolean | CrudResult<boolean>> {
    return this.newRowDelegate.removeRow(id)
  }

  /**
   * 手工编辑指定行（标脏）。commitMode='staged' 时仅更新内存并标脏；
   * commitMode='immediate' 且已配置 API 时立即调用 crud.updateRecord。
   * 连续编辑同一行只保留首次编辑前的快照。
   *
   * @param id 目标行主键值。
   * @param data 要合并到目标行上的字段更新。
   */
  async editRowById(
    id: string | number,
    data: Partial<DataRow>,
  ): Promise<boolean | CrudResult<DataRow>> {
    this.assertResultWritable()
    const editingDelegate = this.editingRowsDelegate
    const recordApplied = (row: DataRow): void => {
      editingDelegate.noteApplyingAppliedRow(id, data, row)
    }
    if (this.shouldDirectCommitCrud('update')) {
      if (!editingDelegate.isApplyingPatchMatch(id, data)) return this.crudDelegate.updateRecord(id, data)
      return this.crudDelegate.updateRecord(id, data, {applyRecord: row => {this.updateNativeRow(id, row, recordApplied)}})
    }
    // 先获取编辑前快照（updateRowById 会替换行对象，必须在之前取）
    const original = this.rows.find(r => this.getPkKey(r) === id)
    if (!original) return false

    const result = editingDelegate.isApplyingPatchMatch(id, data) ? this.updateNativeRow(id, data, recordApplied) : this.updateRowById(id, data)
    if (result) {
      this.dirtyTrackingDelegate.markDirty(id, original)
    }
    return result
  }

  // ─────────────────────────────────────────────
  // 手工编辑查询（dirtyRows / getDirtyChanges 需要行引用，保留在 DataView）
  // ─────────────────────────────────────────────

  /** 当前所有脏行的行对象数组（按 rows 顺序） */
  get dirtyRows(): DataRow[] {
    const ids = this.dirtyTrackingDelegate.dirtyRowIds
    if (ids.size === 0) return []
    return this.rows.filter(r => {
      const pk = this._primaryKeyDelegate.getPkKey(r)
      return pk !== undefined && ids.has(pk)
    })
  }

  /**
   * 获取指定行的字段级变更明细（行不脏时返回 {}）。
   *
   * @param id 目标行主键值。
   */
  getDirtyChanges(id: string | number): RowDiff {
    const current = this.rows.find(r => this._primaryKeyDelegate.getPkKey(r) === id)
    if (!current) return {}
    return this.dirtyTrackingDelegate.getDiff(id, current)
  }

  /**
   * 原查询视图由统一 owner 保存并按真实字段回执接纳；本地 CRUD 视图沿用逐行提交。
   *
   * @param ids 可选行主键值列表；省略时保存全部脏行。
   */
  async saveChanges(ids?: Array<string | number>): Promise<CrudResult<SaveChangesData>> {
    this.assertResultWritable()
    if (this.#queryExecutor !== undefined) {
      const preparation = this.prepareQuerySave({ ...(ids === undefined ? {} : { ids }), includeEditingRows: false })
      if (preparation !== undefined) (await preparation)()
      const results = await DataView.saveQueryViews([{ view: this, ...(ids === undefined ? {} : { ids }) }])
      const result = results[0]
      if (result === undefined) throw new Error('DATA_VIEW_SAVE_RECEIPT: 缺少视图保存结果')
      return result
    }
    return this.dirtyTrackingDelegate.executeChanges(this, this.crudDelegate, ids)
  }

  /**
   * 明确放弃本视图未确认提交的核验，之后可重新读取实际结果；本地草稿保留，由调用方决定丢弃或重新提交。
   * 不撤销服务端可能已生效的写入。执行器未提供放弃能力时保持待核验并返回 false，仍须经原保存入口核验。
   */
  abandonUnconfirmedSave(): boolean {
    return this._querySaveDelegate?.abandonUnconfirmedSave() ?? true
  }

  /** 原来源待核验，或已返回回执未接纳且无核验入口；保留原捕获，不代表来源必然支持恢复。 */
  get hasUnconfirmedSave(): boolean {
    // 未创建委托的视图从未登记过未确认提交；热路径查询不为此装配保存委托。
    return this._querySaveDelegate?.hasUnconfirmedSave() ?? false
  }

  /**
   * 只读判断当前未知捕获的全部原生ID是否与调用范围严格相同。
   * 提供本次失败对象时，还须由原保存链证明其对应当前捕获；不返回身份、凭据或新提交能力。
   */
  hasUnconfirmedSaveFor(ids:ReadonlyArray<string|number>,failure?:Error): boolean {
    return this._querySaveDelegate?.hasUnconfirmedSaveFor(ids,failure) ?? false
  }

  /** 已确认新增行正在等待原查询的行权限；与保存结果未知分别处理。 */
  get hasPendingSavedRowPermissions(): boolean {
    this.checkDestroyed()
    return this.#queryResult?.hasPendingSavedRowPermissions === true
  }

  /** 只读恢复已确认新增行的正式权限，保留其他行、选择及读取期间产生的本地编辑。 */
  async refreshSavedRowPermissions(): Promise<void> {
    this.checkDestroyed()
    const context = this.currentQueryResult(), executor = this.#queryExecutor
    if (!context?.hasPendingSavedRowPermissions) return
    if (this.mutating || this.requestState === RequestState.Loading || !executor?.refreshSavedRowPermissions) {
      throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS: 当前不能恢复新增行权限')
    }
    const identity = this.refreshIdentity()
    if (this.#queryResultRefreshIdentity !== identity) {
      throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_STALE: 原查询身份已改变')
    }
    const requestId = this.currentLoadRequestId
    this.#refreshingSavedRowPermissions = true
    try {
      this.updateMutatingState(1)
      const refreshed = await executor.refreshSavedRowPermissions(context)
      this.checkDestroyed()
      if (this.#queryResult !== context || this.#queryExecutor !== executor || identity !== this.refreshIdentity()
        || requestId !== this.currentLoadRequestId) {
        throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_STALE: 原查询身份已改变')
      }
      const pending = new Set(context.pendingSavedRowIds ?? [])
      for (const baseline of context.rows) {
        const key = context.rowKey(baseline)
        if (!pending.has(key)) continue
        const accepted = refreshed.rows.find(row => Object.is(refreshed.rowKey(row), key))
        if (!accepted) throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_ROW: 缺少正式新增行')
        const id = this.getPkKey(dataViewRowFromRecord(structuredClone(baseline)))
        if (id === undefined) throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_ROW: 缺少本地身份')
        const current = this.getRowById(id)
        if (!current) continue
        const patch: DataRow = {}
        for (const field of new Set([...Object.keys(baseline), ...Object.keys(accepted)])) {
          if (field === '_pk' || this.effectivePkFields.includes(field) || this.computedColumnNames.has(field)) continue
          if (this.sameQuerySaveValue(current[field], baseline[field])) patch[field] = accepted[field]
        }
        this.applyNativeRowUpdate(id, structuredClone(patch))
        if (this.editingRowsDelegate.hasEditingPatch(id)) {
          this.editingRowsDelegate.setEditingOriginalRow(id, structuredClone(accepted))
        }
        this.rebaseQuerySaveDirty(id, accepted)
      }
      this.#queryResult = refreshed
      this._rebuildColumnMap()
      this.emitRowsChanged()
    } finally {
      this.#refreshingSavedRowPermissions = false
      this._trackMutating(-1)
    }
  }

  /**
   * 沿原查询owner按显式选择器增量装载完整行集并入当前结果（例如按父节点读取直接子行）。
   * 选择器只用于本次请求并替代视图过滤；视图持久查询配置和刷新身份不变，refresh仍按原过滤重读。
   * 已有行对象、编辑覆盖、已暂存修改与选择保持不变；同键行跳过，追加行消费增量查询返回的正式行权限。
   * 要求已加载的可写实体结果，且无在途操作、未确认提交、待确认新增行权限、待新增/删除草稿、父结果来源、过滤查找或父级联。
   * @param options.filter 本次增量读取的完整远端过滤树。
   * @returns 实际追加到视图的新行。
   */
  async appendQueryRows(options: Readonly<{filter: DataViewFilterTree}>): Promise<readonly DataRow[]> {
    this.checkDestroyed()
    const executor = this.#queryExecutor, base = this.currentQueryResult()
    const identity = this.refreshIdentity(), requestId = this.currentLoadRequestId
    const keyField = base?.resultPrimaryKey
    if (!executor?.appendQueryResult || !base || !keyField || (base.resultKind !== undefined && base.resultKind !== 'entity')
      || !this.effectivePkFields.includes(keyField)) {
      throw new Error(`DATA_VIEW_APPEND_UNSUPPORTED: ${this.tableName}@${this.viewId} 当前结果不支持增量装载`)
    }
    const blockers = [
      this._isDisposing ? 'disposing' : '',
      this._resultStale ? 'stale-result' : '',
      this.requestState !== RequestState.Loaded ? `request:${this.requestState}` : '',
      this.mutating ? 'mutating' : '',
      this.#refreshingSavedRowPermissions ? 'refreshing-saved-permissions' : '',
      this.hasUnconfirmedSave ? 'unconfirmed-save' : '',
      base.hasPendingSavedRowPermissions === true ? 'pending-saved-permissions' : '',
      this.dirtyTrackingDelegate.pendingCreateIds.size > 0 ? 'pending-create' : '',
      this.dirtyTrackingDelegate.pendingDeleteIds.size > 0 ? 'pending-delete' : '',
      this.#queryResultRefreshIdentity !== identity ? 'stale-query-identity' : '',
    ].filter(Boolean)
    if (blockers.length > 0) {
      throw new Error(`DATA_VIEW_APPEND_STATE: ${this.tableName}@${this.viewId} 当前状态不能增量装载 (${blockers.join(',')})`)
    }
    if (this.queryConfig.parentResult || this.queryConfig.filterLookups?.length || (this.queryConfig.cacheType && this.queryConfig.cacheType !== 'none')
      || this.dataSet?.getParentCascades(this.tableName, this.viewId).length) {
      throw new Error(`DATA_VIEW_APPEND_UNSUPPORTED: ${this.tableName}@${this.viewId} 父来源、过滤查找、结果缓存或级联视图不支持增量装载`)
    }
    const filter = this._parseFilter(options.filter).toJSON()
    this._validateRemoteFilterFields(filter)
    const params: QueryParams = {...DataViewQuery.capture(this.queryConfig), filter, allPages: true}
    Object.assign(params, DataViewQuery.capture(params))
    const request = this.withScopeFilter(this.withViewQueryDefaults(this.buildTreeModeParams(params)))
    const assertCurrent = (): void => {
      this.checkDestroyed()
      this.dataSet?.formalQueryGuard?.()
      if (this.#queryResult !== base || this.#queryExecutor !== executor || this.refreshIdentity() !== identity
        || this.currentLoadRequestId !== requestId || this._resultStale || this.hasUnconfirmedSave
        || this.dirtyTrackingDelegate.pendingCreateIds.size > 0 || this.dirtyTrackingDelegate.pendingDeleteIds.size > 0) {
        throw new Error(`DATA_VIEW_APPEND_STALE: ${this.tableName}@${this.viewId} 增量装载期间原查询身份已改变`)
      }
    }
    this._trackMutating(1)
    try {
      assertCurrent()
      const addition = await executor.executeQuery(this, request)
      assertCurrent()
      addition.assertIdentity(this.queryIdentity())
      if (addition.total !== addition.rows.length) throw new Error('DATA_VIEW_APPEND_INCOMPLETE: 增量查询结果不完整')
      if (this.validateQueryResult) await this.validateQueryResult(addition)
      assertCurrent()
      const merged = executor.appendQueryResult(base, addition)
      merged.assertIdentity(this.queryIdentity())
      if (merged.resultPrimaryKey !== keyField) throw new Error('DATA_VIEW_APPEND_IDENTITY: 合并结果主键已改变')
      const byKey = new Map<string, DataViewQueryRow>()
      for (const row of merged.rows) {
        const key = String(merged.rowKey(row) ?? '')
        if (!key || byKey.has(key)) throw new Error('DATA_VIEW_APPEND_IDENTITY: 合并结果行身份缺失或重复')
        byKey.set(key, row)
      }
      const originals = new WeakMap<DataRow, DataViewQueryRow>(), existing = new Set<string>()
      for (const row of this.rows) {
        const id = this.getPkKey(row)
        if (id !== undefined) existing.add(String(id))
        const previous = this.#queryOriginalRows.get(row)
        if (previous === undefined) continue
        const next = byKey.get(String(base.rowKey(previous) ?? ''))
        if (!next) throw new Error('DATA_VIEW_APPEND_IDENTITY: 合并结果缺少原查询行')
        originals.set(row, next)
      }
      const appended: DataRow[] = []
      for (const row of merged.rows.slice(base.rows.length)) {
        const clone = dataViewRowFromRecord(structuredClone(row))
        const id = this.getPkKey(clone)
        if (id === undefined || existing.has(String(id))) throw new Error('DATA_VIEW_APPEND_IDENTITY: 增量行与当前视图行身份冲突')
        existing.add(String(id))
        originals.set(clone, row)
        appended.push(clone)
      }
      this.#queryResult = merged
      this.#queryOriginalRows = originals
      this._rebuildColumnMap()
      this.localMutationDelegate.appendRows(appended, merged.total)
      this.syncTreeManagerFromRows()
      return appended
    } finally {
      this._trackMutating(-1)
    }
  }

  /** 跨视图保存派发委托；仅经各视图自己的懒委托读写其保存状态，静态入口不读取其他实例的 `#private`。 */
  private static readonly querySaveDispatch = new QuerySaveDispatchDelegate({
    resolve: view => view.querySaveDelegate,
    notAppliedProof: (failure, change) => failure instanceof DataViewSaveNotAppliedError && failure.appliesTo(change) ? failure : undefined,
  })

  /** 同一运行实例先捕获请求配置并校验全部变更，再按原查询owner串行提交；有未知提交时本轮仅核验原捕获，各来源独立确认。 */
  static saveQueryViews(targets: readonly DataViewQuerySaveTarget[]): Promise<Array<CrudResult<SaveChangesData>>> {
    return DataView.querySaveDispatch.saveQueryViews(targets)
  }

  /** @internal 按原派发批核验已有捕获；不提交后来编辑，不将来源失去pending当作未生效证明。 */
  static resolveQuerySaves(views: readonly DataView[], receipts?: Map<DataView, SaveChangesData>): Promise<DataSetSaveResolution> {
    return DataView.querySaveDispatch.resolveQuerySaves(views, receipts)
  }

  /** @internal 在首次应用编辑之前按DataTable合并只读引用预检；恢复原捕获不重跑。 */
  static prepareQuerySaveDomainReferences(input: DataViewDomainPreflightInput): Promise<DataViewDomainPreflight> | undefined {
    return DataView.querySaveDispatch.prepareQuerySaveDomainReferences(input)
  }

  private get requiresQuerySaveRowRecovery(): boolean {
    return this.querySaveDelegate.requiresQuerySaveRowRecovery
  }

  /** @internal 保留预检后本次捕获的实际变化，后置编辑覆盖不进入已有暂存派发。 */
  [captureDataViewSaveIntent](input: DataViewQuerySaveValidationInput): (includeEditingRows: boolean) => boolean {
    return this.querySaveDelegate.captureSaveIntent(input)
  }

  /**
   * @internal 保存前按列声明写回：normalize 去除首尾空白，optionsView.fill 同步匹配选项字段。
   * 写入沿编辑覆盖或脏追踪通道并核当次字段写权限；随后的预检与捕获照常校验全部规则。
   * @param input 限定选中行及写回目标是否为编辑覆盖。
   */
  prepareQuerySave(input: DataViewQuerySaveValidationInput): Promise<() => void> | undefined {
    return this.querySaveDelegate.prepareQuerySave(input)
  }

  /** 视图范围唯一确定的非主键字段值：常驻范围、自身过滤与查询级联中 AND 连接的 eq（或单值 in）条件；GetInputParam 取本视图 queryContext。 */
  private queryOwnershipDefaults(): Record<string, unknown> {
    return this.querySaveDelegate.queryOwnershipDefaults()
  }

  /** 查询级联父视图的选中行仍是本地新增时，子视图不能新增依附记录。 */
  private queryParentPendingCreate(): boolean {
    const ds = this.dataSet
    if (!ds) return false
    return ds.getParentCascades(this.tableName, this.viewId).some(rel => {
      const parent = ds.getView(rel.parentTable, rel.parentViewId)
      if (!parent) return false
      const current = parent.currentRow
      const rows = parent.selectedRows.length > 0 ? parent.selectedRows : current ? [current] : []
      return rows.some(row => {
        const key = parent.getPkKey(row)
        return key !== undefined && parent.dirtyTrackingDelegate.pendingCreateIds.has(key)
      })
    })
  }

  /** 本视图或其查询级联子视图存在本地修改。 */
  private pendingWithQueryChildren(): boolean {
    const pending = (view: DataView): boolean => view.hasEditingChanges() || view.dirtyTrackingDelegate.hasPendingChanges()
    if (pending(this)) return true
    const ds = this.dataSet
    return ds?.getChildCascades(this.tableName, this.viewId).some(rel => {
      const child = ds.getView(rel.childTable, rel.childViewId)
      return child !== undefined && pending(child)
    }) ?? false
  }

  /** lockCurrentWhilePending 时拒绝切离当前行；选择本视图本地新增行仍允许。 */
  private assertSelectionUnlocked(rows: readonly DataRow[]): void {
    if (!this.lockCurrentWhilePending) return
    const current = this.currentRow
    const same = rows.length === 0 ? current === null : rows.every(row => row === current)
    if (same || rows.length > 0 && rows.every(row => {
      const key = this.getPkKey(row)
      return key !== undefined && this.dirtyTrackingDelegate.pendingCreateIds.has(key)
    })) return
    if (this.pendingWithQueryChildren()) throw new Error('DATA_VIEW_SELECTION_LOCKED: 请先保存或放弃当前修改')
  }

  /**
   * 明确丢弃本视图全部本地修改，放弃未确认提交的核验后按当前输入重新查询。
   * 不撤销服务端可能已生效的写入；执行器不支持放弃未确认提交时抛错，须经原保存入口核验。
   */
  async discardAndReload(): Promise<void> {
    this.checkDestroyed()
    if (!this.abandonUnconfirmedSave()) throw new Error('DATA_VIEW_DISCARD_UNCONFIRMED: 未确认提交须经原保存入口核验')
    if (this.#queryExecutor !== undefined && this.currentQueryResult() !== undefined) this.discardPendingChanges()
    await this.refresh()
  }

  /**
   * @internal DataSet批次预检使用原查询主键；本地行键只用于无查询上下文的视图。
   * @param input 限定选中行及是否包含编辑覆盖，不应用任何修改。
   * @returns 待提交记录的规范化身份，不包含查询权限或行数据；无正式主键的新增不参与跨视图重复判定。
   */
  getQuerySaveRowKeys(input: DataViewQuerySaveValidationInput): readonly string[] {
    return this.querySaveDelegate.getQuerySaveRowKeys(input)
  }

  /** @internal DataSet 在应用任何编辑缓冲前复用原查询列校验，不改变保存状态。 */
  assertQuerySaveColumns(input: DataViewQuerySaveValidationInput): void {
    this.querySaveDelegate.assertQuerySaveColumns(input)
  }

  private sameQuerySaveValue(left: unknown, right: unknown): boolean {
    return this.querySaveDelegate.sameQuerySaveValue(left, right)
  }

  private rebaseQuerySaveDirty(id: string | number, baseline: DataViewQueryRow): void {
    this.querySaveDelegate.rebaseQuerySaveDirty(id, baseline)
  }


  // ─────────────────────────────────────────────
  // 状态重置
  // ─────────────────────────────────────────────

  /** 无未保存变更时清空状态并发射 cleared 事件。 */
  clearAll(): void {
    this.assertResultReplacementAllowed()
    const had = this.rows.length > 0
      || this.total !== 0
      || this.currentRow !== null
      || this.selectedRows.length > 0
      || this.requestState !== RequestState.Idle
      || this.hasEditingChanges()
    this.resetStateInternal({ emitEvents: true })
    if (had) {
      this.emitClearedChanged()
    }
  }

  /**
   * 重置行数据和选中状态，并将 requestState 重置为 Idle。
   * 有未保存变更时拒绝重置；显式保存或放弃由调用方先行处理。
   * 通过领域事件通知订阅者刷新 rows / selection / request / aggregate / editing。
   */
  resetState(): void {
    this.assertResultReplacementAllowed()
    this.resetStateInternal({ emitEvents: true })
  }

  private resetStateInternal(options: { emitEvents: boolean }): void {
    this.currentLoadRequestId++
    this.#parentResultGuard = undefined
    this.#queryResult = undefined
    this.#queryResultRefreshIdentity = undefined
    this._rebuildColumnMap()
    this._primaryKeyDelegate.ensurePkColumn()
    this.#computedQueryToken = undefined
    this.#queryOriginalRows = new WeakMap<DataRow, DataViewQueryRow>()
    this._newRowDelegate?.clearRegistrations()
    const selectionChanged = this._currentRowId !== null || this._keylessCurrentRow !== null || this._selectedRowIds.length > 0 || this._keylessSelectedRows.length > 0
    this.rows = []
    this.total = 0
    this._rowsVersion++
    this._currentRowId = null
    this._keylessCurrentRow = null
    this._keylessSelectedRows = []
    this._selectedRowIds = []
    this.rowIndexMap = undefined   // 行集合已清空，索引缓存失效
    this.loadingError = null
    this.setRequestState(RequestState.Idle)
    this._dirtyTrackingDelegate?.clearAll()
    const editingCleared = this.editingRowsDelegate.clearEditingState()
    this.aggregateDelegate.recompute(this.rows, this.selectedRows, { emit: options.emitEvents })
    if (options.emitEvents) {
      if (editingCleared) this.emitEditingChanged()
      this.emitRowsChanged({ selectionChanged })
    }
  }

  /** 清理已不在 rows 中的选中状态，返回是否发生了清理（委托给 SelectionDelegate） */
  cleanupInvalidSelections(): boolean {
    return this.selectionDelegate.cleanupInvalidSelections()
  }

  // ─────────────────────────────────────────────
  // 树操作（委托给 TreeManager）
  // ─────────────────────────────────────────────

  /** 懒初始化 TreeManager（传入 treeConfig 字段映射 + DataTable 的 api 和 HTTP 客户端） */
  private _ensureTreeManager(): TreeManager { return this.treeDelegate.ensureTreeManager() }

  private assertTreeManagerCurrent(manager: TreeManager): void { this.treeDelegate.assertTreeManagerCurrent(manager) }

  /**
   * 拉取直接子节点并写入缓存（对应 /tree/children）。
   *
   * @param parentId 父节点 ID；null 表示根级节点。
   * @param limit 最大返回子节点数。
   */
  loadTreeChildren(parentId: string | number | null, limit?: number): Promise<FlatTreeNode[]> {
    return this.treeDelegate.loadTreeChildren(parentId, limit)
  }

  /**
   * 获取节点祖先链 ID（对应 /tree/path）。
   *
   * @param id 目标节点 ID。
   */
  loadTreePath(id: string | number): Promise<TreePath> { return this.treeDelegate.loadTreePath(id) }

  /**
   * 展开到目标节点，差量补齐缓存（对应 /tree/path + /tree/subtree）。
   *
   * @param targetId 目标节点 ID。
   */
  expandTreeToNode(targetId: string | number): Promise<void> { return this.treeDelegate.expandTreeToNode(targetId) }

  // 内部树缓存写入入口；当前 ClassModel action 面不暴露该方法，避免和 SparkNodeTree.moveNode 混淆。
  /** 执行 move Tree Node 操作。 */
  async moveTreeNode(nodeId: string | number, newParentId: string | number | null, index?: number): Promise<DataRow | null> {
    return this.treeDelegate.moveTreeNode(nodeId, newParentId, index)
  }

  /**
   * 嵌套模式远端搜索（对应 /tree/nested/search）。
   *
   * @param keyword 搜索关键字。
   * @param limit 最大返回匹配节点数。
   */
  searchTreeNested(keyword: string, limit?: number): Promise<NestedTreeSearchResult[]> {
    return this.treeDelegate.searchTreeNested(keyword, limit)
  }

  // ─────────────────────────────────────────────
  // 事件通知（独立事件模型）
  // ─────────────────────────────────────────────

  /** 发射 cleared 事件（通知 UI 和子视图） */
  private emitClearedChanged(): void {
    this.events.emit('cleared')
  }

  /** 发射 currentRowChanged 事件（立即） */
  private emitCurrentRowChanged(originatorId?: string): void {
    this.events.emit('currentRowChanged', this.currentRow, originatorId)
  }

  /** 发射 selectedRowsChanged 事件（立即） */
  private emitSelectedRowsChanged(originatorId?: string): void {
    this._selectionIdsVersion++
    this.aggregateDelegate.recomputeSelection(this.selectedRows)
    this.events.emit('selectedRowsChanged', this.selectedRows, originatorId)
  }

  /** 发射 aggregateResult 重算事件（立即） */
  private emitSummaryChanged(): void {
    this.events.emit('summaryChanged')
  }

  /** 发射 selectionAggregateResult 重算事件（立即） */
  private emitSelectionSummaryChanged(): void {
    this.events.emit('selectionSummaryChanged')
  }

  private emitConfigChanged(): void {
    this.readbackScopeRevision++
    this.events.emit('configChanged')
  }

  /** DataTable 接口或 CRUD 策略变化时，仅失效依赖表契约的执行缓存，不改变 owner、查询基线、权限或 unknown 捕获。 */
  onDataTableExecutionConfigChanged(): void {
    if (this._isDestroyed) return
    this.#queryExecutor?.invalidateQueryCache?.()
    this.treeManager = undefined
    this.emitConfigChanged()
  }

  /** 发射 rowsChanged 事件（微任务合并批量更新） */
  private emitRowsChanged(options?: { selectionChanged?: boolean }): void {
    this.pendingRowsSelectionChanged ||= options?.selectionChanged === true

    if (this.rowsChangedDebouncer) {
      return
    }
    this.rowsChangedDebouncer = true
    queueMicrotask(() => {
      if (this._isDestroyed) return
      const selectionChanged = this.pendingRowsSelectionChanged
      this.pendingRowsSelectionChanged = false
      this.events.emit('rowsChanged')
      if (selectionChanged) {
        this.events.emit('currentRowChanged', this.currentRow)
        this._selectionIdsVersion++
        this.events.emit('selectedRowsChanged', this.selectedRows)
      }
      this.rowsChangedDebouncer = false
    })
  }

  private withViewQueryDefaults(params: QueryParams): QueryParams {
    params.viewId ??= this.viewId
    params.viewConfig ??= this._buildRemoteViewConfig()
    if (params.pagination === 'none') {
      if (params.page !== undefined || params.pageSize !== undefined) throw new TypeError('pagination none 与 page/pageSize 冲突')
    } else {
      params.page ??= this.page
      params.pageSize ??= this.pageSize
    }
    if (params.filter === undefined && this.filterExpression !== undefined) params.filter = this.filterExpression
    if (params.sort === undefined && this.sortExpression !== undefined) params.sort = DataViewQuery.serializeSort(this.sortExpression)
    if (this.#queryExecutor !== undefined || this.fieldProjection.length > 0 || Object.keys(this.queryContext).length > 0) {
      params.projection ??= this.fieldProjection
      params.context ??= this.queryContext
    }
    return params
  }

  /** 发出请求前合并一次常驻范围；调用方可已显式给出过滤，范围仍不能被替换。 */
  private withScopeFilter(params: QueryParams): QueryParams {
    const filter = this._mergeRemoteFilters(this.scopeFilter, params.filter)
    if (filter !== undefined) params.filter = filter
    return params
  }

  private _buildRemoteViewConfig(): ViewMetadata {
    const config: ViewMetadata = {
      tableName: this.tableName,
      viewId: this.viewId,
      page: this.page,
      pageSize: this.pageSize,
    }
    if (this.scopeFilter !== undefined) config.scopeFilter = this.scopeFilter
    if (this.filterExpression !== undefined) config.filterExpression = this.filterExpression
    if (this.sortExpression !== undefined) config.sortExpression = this.sortExpression
    if (this.treeConfig !== undefined) {
      const remoteTreeConfig = { ...this.treeConfig }
      delete remoteTreeConfig.rootParentValue
      delete remoteTreeConfig.rootParentValues
      delete remoteTreeConfig.orderField
      if (typeof remoteTreeConfig.parentIdField === 'object') delete remoteTreeConfig.parentIdField
      if (typeof this.treeConfig.parentIdField !== 'object' && Object.keys(remoteTreeConfig).length > 0) config.treeConfig = remoteTreeConfig
    }
    if (this.valueField !== undefined) config.valueField = this.valueField
    if (this.labelField !== undefined) config.labelField = this.labelField
    if (this.selectionDelimiter !== ',') config.selectionDelimiter = this.selectionDelimiter
    if (Object.keys(this.aggregates).length > 0) config.aggregates = this.aggregates
    if (this.fieldProjection.length > 0) config.fieldProjection = this.fieldProjection
    if (Object.keys(this.queryContext).length > 0) config.queryContext = this.queryContext
    if (Object.keys(this.queryConfig).length > 0) config.queryConfig = this.queryConfig
    return config
  }

  /**
   * 设置当前页；远端视图自动重新查询。
   *
   * @param page 新页码。
   */
  async setPage(page: number): Promise<void> {
    this.assertResultReplacementAllowed()
    this.page = page
    this.emitConfigChanged()
    if (!this._shouldApplySynchronousLocalFilter()) await this.reloadQuery()
  }

  /**
   * 设置每页条数并重置页码为 1；远端视图自动重新查询。
   *
   * @param pageSize 新每页行数。
   */
  async setPageSize(pageSize: number): Promise<void> {
    this.assertResultReplacementAllowed()
    this.pageSize = pageSize
    this.page = 1
    this.emitConfigChanged()
    if (!this._shouldApplySynchronousLocalFilter()) await this.reloadQuery()
  }

  /**
   * 设置排序表达式；远端视图自动重新查询。
   *
   * @param sort 新排序表达式；undefined 表示清除排序。
   */
  async setSort(sort: SortExpression | undefined): Promise<void> {
    if (!this.supportsQuerySorting) throw new Error('DATA_VIEW_PARENT_QUERY: 子结果排序须修改父查询计划')
    this.assertResultReplacementAllowed()
    if (sort === undefined) {
      delete this.sortExpression
    } else {
      this.sortExpression = sort
    }
    this.emitConfigChanged()
    if (!this._shouldApplySynchronousLocalFilter()) await this.reloadQuery()
  }

  /**
   * 设置过滤表达式并重置页码为 1；表达式变更后由数据层自动处理数据。
   *
   * @param filter 新过滤表达式；undefined 表示清除过滤。
   */
  async setFilter(filter: DataViewFilterTree | undefined): Promise<void> {
    if (!this.supportsQueryFiltering) throw new Error('DATA_VIEW_PARENT_QUERY: 子结果过滤须修改父查询计划')
    if (this._isSameFilterExpression(this.filterExpression, filter)) return
    this.filterExpression = filter
    if (!this._shouldApplySynchronousLocalFilter()) await this.reloadQuery()
  }

  /**
   * 显式执行过滤：即使表达式未变化也会处理数据（用于“查询”按钮语义）。
   *
   * @param filter 要执行的过滤表达式；undefined 表示清除过滤。
   * @param firstPage 显式查询时从第一页开始；默认沿用当前页。
   */
  async executeFilter(filter: DataViewFilterTree | undefined, firstPage = false): Promise<void> {
    if (!this.supportsQueryFiltering) throw new Error('DATA_VIEW_PARENT_QUERY: 子结果过滤须修改父查询计划')
    const unchanged = this._isSameFilterExpression(this.filterExpression, filter)
    if (!unchanged) {
      await this.setFilter(filter)
      return
    }

    if (firstPage && this.page !== 1) {
      this.assertResultReplacementAllowed()
      this.page = 1
      this.emitConfigChanged()
    }

    if (this._shouldApplySynchronousLocalFilter()) {
      this._syncStaticLocalFilterRows()
      return
    }

    await this.refresh()
  }

  /** 级联委托（setupCascade / teardownCascade） */
  get cascade(): CascadeDelegate { return this.cascadeDelegate }

  // ─────────────────────────────────────────────
  // 生命周期（销毁与内存管理）
  // ─────────────────────────────────────────────

  /**
   * 销毁视图，释放所有订阅、委托和外部引用
   *
   * 应在资源释放时调用，防止内存泄漏。
   * 销毁顺序：DataSet订阅 → 级联/CRUD委托 → 待处理事件 → 事件总线/行数据 → 计算与编辑委托 → TreeManager。
   * DataTable引用保留以提供明确的销毁后诊断；DataSet不再通过订阅闭包持有本视图。
   */
  destroy(): void {
    if (this._isDestroyed || this._isDisposing) return
    this._isDisposing = true
    this.events.emit('disposing')
    if (!this.queryConfig.parentResult) this.#queryExecutor?.releaseQueryCache?.(this.dataSet ?? this)
    this.clearRefreshRequest()
    this._dataTable?.dataSet?._unsubscribeView(this)
    this.currentLoadRequestId++
    this.validateQueryResult = undefined
    this.#queryExecutor = undefined
    this._querySaveDelegate?.clearUnconfirmedSave()
    this.#resourceIdentity = undefined

    this.logger.debug(`销毁 DataView: ${this.tableName}:${this.viewId}`)

    // 1. 销毁级联委托（清理订阅 + 取消待处理请求）
    this._cascadeDelegate?.destroy()
    this._cascadeDelegate = undefined

    // 2. 销毁 CRUD 委托（释放 CrudService）
    this._crudDelegate?.destroy()
    this._crudDelegate = undefined

    // 3. 清除 rowsChanged 微任务合并状态；已排队微任务会通过 _isDestroyed 退出。
    this.rowsChangedDebouncer = false
    this.pendingRowsSelectionChanged = false

    // 4. 清理事件监听器（Batch 2 已扩展 SparkEventEmitter.removeAllListeners）
    this.events.removeAllListeners()

    // 5. 清空数据
    this.resetStateInternal({ emitEvents: true })

    // 6. 清除计算列委托（内部清理跨表订阅 + 缓存 + 上下文）
    this._computedDelegate.destroy()

    // 7. 清除脏追踪委托
    this._dirtyTrackingDelegate?.destroy()
    this._dirtyTrackingDelegate = undefined

    // 8. 清除聚合委托
    this._aggregateDelegate = undefined

    // 9. 清除 TreeManager 引用（_treeHttp 随 DataView GC 自动释放，无需显式清除）
    this.treeManager = undefined

    // 10. 保留 DataTable 引用（现代 JS GC 能正确处理循环引用）。
    // Phase 4 M6: 不再 undefined dataTable，避免销毁后访问 getter（dataSet/crudService 等）
    // 抛出不明确的 "Cannot read property of undefined" 而非清晰的 "已销毁" 错误。

    // 11. 标记为已销毁
    this._isDestroyed = true
    this._isDisposing = false
  }

  /** 检查视图是否已销毁 */
  isDestroyed(): boolean {
    return this._isDestroyed
  }

  /** @private 检查销毁状态，已销毁则抛出异常 */
  private checkDestroyed(): void {
    if (this._isDestroyed) {
      throw new Error(`DataView ${this.tableName}:${this.viewId} has been destroyed`)
    }
  }

  /** @private 检查 DataTable 是否已绑定，未绑定则抛出描述性异常 */
  private checkDataTableAttached(): DataTable {
    if (!this._dataTable) {
      throw new Error(
        `DataView ${this.tableName}:${this.viewId} 尚未关联 DataTable，` +
        `请通过 DataTable.getOrCreateView() 或 DataSet.fromJson() 创建视图。`
      )
    }
    return this._dataTable
  }

  /** CrudDelegate 回调：追踪并发 CRUD 请求数，维护 mutating / mutatingError */
  private _trackMutating(delta: 1 | -1, error?: Error | null): void {
    if (delta === 1 && this.#refreshingSavedRowPermissions) throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_BUSY: 新增行权限正在回读')
    if (delta === 1) this.assertResultWritable()
    this.updateMutatingState(delta, error)
  }

  private updateMutatingState(delta: 1 | -1, error?: Error | null): void {
    this._mutatingCount = Math.max(0, this._mutatingCount + delta)
    this.mutating = this._mutatingCount > 0
    if (delta === 1) {
      this.mutatingError = null
    } else {
      if (error) this.mutatingError = error
    }
    this.events.emit('mutatingChanged', this.mutating)
  }

  // ─────────────────────────────────────────────
  // 序列化 / 反序列化
  // ─────────────────────────────────────────────

  /** 将 ViewMetadata 配置字段应用到当前视图实例（不创建新实例，不处理 rows）。 */
  /**
   * 将 ViewMetadata 配置字段应用到当前视图实例（不创建新实例，不处理 rows）。
   * 未传入的分页成员保持当前值；新实例的初始分页由原生字段默认值提供。
   *
   * @param vc 要应用的视图配置片段。
   */
  applyViewConfig(vc: Partial<ViewMetadata>): void {
    this.assertResultReplacementAllowed()
    if (vc.onRequestComplete !== undefined) this.onRequestComplete = vc.onRequestComplete
    if (vc.queryConfig !== undefined) this.queryConfig = vc.queryConfig
    if (vc.newRowFields !== undefined) this.newRowFields = vc.newRowFields
    if (vc.queryContext !== undefined) this.queryContext = { ...vc.queryContext }
    if (vc.scopeFilter !== undefined) {
      const scope = this._parseFilter(vc.scopeFilter)
      if (!this._shouldApplySynchronousLocalFilter()) this._validateRemoteFilterFields(scope.toJSON())
      this.appliedScopeFilter = scope
    }
    if (vc.filterExpression !== undefined) {
      this.filterExpression = vc.filterExpression
    }
    if (vc.sortExpression !== undefined) this.sortExpression = vc.sortExpression
    if (vc.autoCurrentFirst !== undefined) this.autoCurrentFirst = vc.autoCurrentFirst
    if (vc.autoSelectFirst !== undefined) this.autoSelectFirst = vc.autoSelectFirst
    if (vc.treeConfig !== undefined) {
      this.replaceTreeConfig(vc.treeConfig)
    }
    if (vc.autoLoad !== undefined) {
      this.autoLoad = vc.autoLoad
      this.autoLoadConfigured = true
    }
    if (vc.commitMode !== undefined) this.commitMode = vc.commitMode
    if (vc.allowDelete !== undefined) this.allowDelete = vc.allowDelete
    if (vc.lockCurrentWhilePending !== undefined) this.lockCurrentWhilePending = vc.lockCurrentWhilePending
    if (vc.fieldOptions !== undefined) this.fieldOptions = structuredClone(vc.fieldOptions)
    if (vc.valueField !== undefined) this.valueField = vc.valueField
    if (vc.labelField !== undefined) this.labelField = vc.labelField
    if (vc.selectionDelimiter !== undefined) this.selectionDelimiter = vc.selectionDelimiter
    if (vc.fieldProjection !== undefined) this.fieldProjection = vc.fieldProjection.map((field) => ({ ...field }))
    if (vc.aggregates !== undefined) {
      for (const key of Object.keys(this.aggregates)) {
        Reflect.deleteProperty(this.aggregates, key)
      }
      Object.assign(this.aggregates, vc.aggregates)
    }
    if (vc.page !== undefined) this.page = vc.page
    if (vc.pageSize !== undefined) this.pageSize = vc.pageSize
    this._rebuildColumnMap()
    if ((vc.filterExpression !== undefined || vc.scopeFilter !== undefined) && this._shouldApplyStaticLocalFilter()) {
      this._syncStaticLocalFilterRows()
    }
    this.emitConfigChanged()
  }

    /** 执行 configure 操作。 */
configure(config: Partial<ViewMetadata>): void {
    this.applyViewConfig(config)
  }

    /** 设置 Aggregates。 */
setAggregates(aggregates: Record<string, AggregateColumnConfig>): void {
    const table = this.checkDataTableAttached()
    const columnNames = new Set(table.columns.map((column) => column.name))
    const missingFields = Object.entries(aggregates)
      .map(([key, config]) => config.field ?? key)
      .filter((field) => !columnNames.has(field))

    if (missingFields.length > 0) {
      throw new Error(`Aggregate fields not found: ${missingFields.join(', ')}`)
    }

    this.applyViewConfig({ aggregates })
  }

    /** set Tree Config 配置。 */
setTreeConfig(treeConfig: TreeConfig): void {
    const table = this.checkDataTableAttached()
    const columnNames = new Set(table.columns.map((column) => column.name))
    const { idField, parentIdField } = treeConfig
    if (parentIdField !== undefined) DataTreeField.parse(parentIdField)
    if (treeConfig.orderField !== undefined) {
      const source = DataTreeField.source(DataTreeField.parse(treeConfig.orderField))
      if (!columnNames.has(source)) throw new Error(`Tree orderField "${source}" not found`)
    }

    if (idField === undefined || !columnNames.has(idField)) {
      throw new Error(`Tree idField "${idField ?? ''}" not found`)
    }
    if (parentIdField === undefined || !columnNames.has(DataTreeField.source(parentIdField))) {
      throw new Error(`Tree parentIdField "${parentIdField ?? ''}" not found`)
    }

    this.replaceTreeConfig(treeConfig)
    this.emitConfigChanged()
  }

  /** 对已有 rows 应用 autoCurrentFirst / autoSelectFirst 初始化选中状态（静态数据路径用） */
  initAutoSelection(): void {
    this.selectionDelegate.applyAutoFirst()
  }

    /** 执行 to Json 操作。 */
toJson(): ViewMetadata {
    const serializedRows = this._holdsRemoteRows()
      ? []
      : this.rows.map((row) => dataRowFromPartial(withoutPermissionWireFields(this.stripComputedColumns(row))))

    const result: ViewMetadata = {
      tableName: this.tableName,
      viewId: this.viewId,
      page: this.page,
      pageSize: this.pageSize,
      rows: serializedRows,
    }
    if (this.scopeFilter !== undefined) result.scopeFilter = this.scopeFilter
    if (this.filterExpression !== undefined) result.filterExpression = this.filterExpression
    if (this.sortExpression !== undefined) result.sortExpression = this.sortExpression
    // 布尔必须显式写出：省略 false 会在重新加载后回到默认 true
    result.autoCurrentFirst = this.autoCurrentFirst
    result.autoSelectFirst = this.autoSelectFirst
    if (this.treeConfig !== undefined) result.treeConfig = this.treeConfig
    if (this.autoLoad !== false) result.autoLoad = this.autoLoad
    if (this.onRequestComplete) result.onRequestComplete = this.onRequestComplete
    if (this.commitMode !== 'immediate') result.commitMode = this.commitMode
    if (this.newRowFields !== undefined) result.newRowFields = [...this.newRowFields]
    if (!this.allowDelete) result.allowDelete = false
    if (this.lockCurrentWhilePending) result.lockCurrentWhilePending = true
    if (Object.keys(this.fieldOptions).length > 0) result.fieldOptions = structuredClone(this.fieldOptions)
    if (this.valueField !== undefined) result.valueField = this.valueField
    if (this.labelField !== undefined) result.labelField = this.labelField
    if (this.selectionDelimiter !== ',') result.selectionDelimiter = this.selectionDelimiter
    if (Object.keys(this.aggregates).length > 0) result.aggregates = this.aggregates
    if (this.fieldProjection.length > 0) result.fieldProjection = this.fieldProjection
    if (Object.keys(this.queryContext).length > 0) result.queryContext = this.queryContext
    if (Object.keys(this.queryConfig).length > 0) result.queryConfig = this.queryConfig
    return result
  }

    /** 执行 from Json 操作。 */
static fromJson(
    data: ViewMetadata | Record<string, unknown> | string,
    tableName: string,
    viewId: string,
  ): DataView {
    const metadata = parseViewMetadataInput(data, tableName, viewId)
    const v = new DataView(tableName, viewId)
    if (metadata.rows !== undefined) v.rows = [...metadata.rows]
    v.applyViewConfig(metadata)
    return v
  }
}
