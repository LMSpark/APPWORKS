/**
 * @module @spark-appworks/spark-data:strategies/request/view-config-delegate
 * 职责：把视图配置应用到 DataView 实例，为远端查询补全视图默认参数与常驻范围，生成远端视图配置，并在 DataTable 执行配置变化时失效执行缓存。
 * 边界：无状态；查询 owner 与常驻范围过滤快照归 DataView，只经 ViewConfigHost 读取，写入常驻范围仅此一个窄方法。
 * AI用途：检查视图默认条件与常驻范围怎样进入远端查询。
 */

import type { DataView } from '../../data-view/data-view'
import type { DataViewQueryExecutor } from '../../data-view/data-view-query-save-types'
import { DataViewQuery } from '../../query/data-view-query'
import type { DataViewFilter } from '../../query/filter/data-view-filter'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import type { QueryParams, TreeConfig, ViewMetadata } from '../../types'

/**
 * 视图配置宿主：由 DataView 的懒 getter 以闭包对象构造，每个视图一份。
 * 读取共享私有状态（查询 owner、销毁标志）只经具名 getter；写入共享私有状态只有一个窄方法：setAppliedScopeFilter。
 * 经 `this.` 调用 DataView 公开成员之处（assertResultReplacementAllowed、queryConfig/filterExpression 等 setter），委托一律经 getView() 回到同一公开成员。
 */
type ViewConfigHost = Readonly<{
  /** 视图自身；委托只经它访问公开成员。 */
  readonly getView: () => DataView
  /** 对应 `_isDestroyed` 原始标志（不含正在释放）。 */
  readonly isDestroyedFlag: () => boolean
  /** 读取 `#queryExecutor`。 */
  readonly getQueryExecutor: () => DataViewQueryExecutor | undefined
  /** 写入 `appliedScopeFilter`：视图配置给出的常驻范围，不经 setFilter 替换。 */
  readonly setAppliedScopeFilter: (scope: DataViewFilter) => void
  /** 解析视图传入的筛选条件。 */
  readonly parseFilter: (input: unknown) => DataViewFilter
  /** 判断当前条件能否直接同步匹配。 */
  readonly shouldApplySynchronousLocalFilter: () => boolean
  /** 判断是否需要对静态本地记录筛选。 */
  readonly shouldApplyStaticLocalFilter: () => boolean
  /** 提交查询前检查远端过滤所引用的字段。 */
  readonly validateRemoteFilterFields: (tree: DataViewFilterTree) => void
  /** 在条件变化后同步静态筛选结果。 */
  readonly syncStaticLocalFilterRows: () => void
  /** 合并查询范围与当前视图的筛选条件。 */
  readonly mergeRemoteFilters: (cascade: DataViewFilterTree | undefined, user: DataViewFilterTree | undefined) => DataViewFilterTree | undefined
  /** 用新配置替换当前层级规则。 */
  readonly replaceTreeConfig: (treeConfig: TreeConfig) => void
  /** 按当前列定义重建查找索引。 */
  readonly rebuildColumnMap: () => void
  /** 通知视图配置已变化。 */
  readonly emitConfigChanged: () => void
}>

/** 视图配置委托；不含状态。 */
export class ViewConfigDelegate {
  /** 绑定接收配置并提供当前查询范围的视图宿主。 */
  constructor(private readonly host: ViewConfigHost) {}

  private get view(): DataView { return this.host.getView() }

  /** DataTable 接口或 CRUD 策略变化时，仅失效依赖表契约的执行缓存，不改变 owner、查询基线、权限或 unknown 捕获。 */
  onDataTableExecutionConfigChanged(): void {
    if (this.host.isDestroyedFlag()) return
    this.host.getQueryExecutor()?.invalidateQueryCache?.()
    this.view.treeManager = undefined
    this.host.emitConfigChanged()
  }

  /** 合并表查询参数和视图默认值。 */
  withViewQueryDefaults(params: QueryParams): QueryParams {
    const view = this.view
    params.viewId ??= view.viewId
    params.viewConfig ??= this.buildRemoteViewConfig()
    if (params.pagination === 'none') {
      if (params.page !== undefined || params.pageSize !== undefined) throw new TypeError('pagination none 与 page/pageSize 冲突')
    } else {
      params.page ??= view.page
      params.pageSize ??= view.pageSize
    }
    if (params.filter === undefined && view.filterExpression !== undefined) params.filter = view.filterExpression
    if (params.sort === undefined && view.sortExpression !== undefined) params.sort = DataViewQuery.serializeSort(view.sortExpression)
    if (this.host.getQueryExecutor() !== undefined || view.fieldProjection.length > 0 || Object.keys(view.queryContext).length > 0) {
      params.projection ??= view.fieldProjection
      params.context ??= view.queryContext
    }
    return params
  }

  /** 发出请求前合并一次常驻范围；调用方可已显式给出过滤，范围仍不能被替换。 */
  withScopeFilter(params: QueryParams): QueryParams {
    const filter = this.host.mergeRemoteFilters(this.view.scopeFilter, params.filter)
    if (filter !== undefined) params.filter = filter
    return params
  }

  private buildRemoteViewConfig(): ViewMetadata {
    const view = this.view
    const config: ViewMetadata = {
      tableName: view.tableName,
      viewId: view.viewId,
      page: view.page,
      pageSize: view.pageSize,
    }
    if (view.scopeFilter !== undefined) config.scopeFilter = view.scopeFilter
    if (view.filterExpression !== undefined) config.filterExpression = view.filterExpression
    if (view.sortExpression !== undefined) config.sortExpression = view.sortExpression
    if (view.treeConfig !== undefined) {
      const remoteTreeConfig = { ...view.treeConfig }
      delete remoteTreeConfig.rootParentValue
      delete remoteTreeConfig.rootParentValues
      delete remoteTreeConfig.orderField
      if (typeof remoteTreeConfig.parentIdField === 'object') delete remoteTreeConfig.parentIdField
      if (typeof view.treeConfig.parentIdField !== 'object' && Object.keys(remoteTreeConfig).length > 0) config.treeConfig = remoteTreeConfig
    }
    if (view.valueField !== undefined) config.valueField = view.valueField
    if (view.labelField !== undefined) config.labelField = view.labelField
    if (view.selectionDelimiter !== ',') config.selectionDelimiter = view.selectionDelimiter
    if (Object.keys(view.aggregates).length > 0) config.aggregates = view.aggregates
    if (view.fieldProjection.length > 0) config.fieldProjection = view.fieldProjection
    if (Object.keys(view.queryContext).length > 0) config.queryContext = view.queryContext
    if (Object.keys(view.queryConfig).length > 0) config.queryConfig = view.queryConfig
    return config
  }

  /**
   * 将 ViewMetadata 配置字段应用到当前视图实例（不创建新实例，不处理 rows）。
   * 未传入的分页成员保持当前值；新实例的初始分页由原生字段默认值提供。
   *
   * @param vc 要应用的视图配置片段。
   */
  applyViewConfig(vc: Partial<ViewMetadata>): void {
    const view = this.view
    view.assertResultReplacementAllowed()
    if (vc.onRequestComplete !== undefined) view.onRequestComplete = vc.onRequestComplete
    if (vc.queryConfig !== undefined) view.queryConfig = vc.queryConfig
    if (vc.newRowFields !== undefined) view.newRowFields = vc.newRowFields
    if (vc.queryContext !== undefined) view.queryContext = { ...vc.queryContext }
    if (vc.scopeFilter !== undefined) {
      const scope = this.host.parseFilter(vc.scopeFilter)
      if (!this.host.shouldApplySynchronousLocalFilter()) this.host.validateRemoteFilterFields(scope.toJSON())
      this.host.setAppliedScopeFilter(scope)
    }
    if (vc.filterExpression !== undefined) {
      view.filterExpression = vc.filterExpression
    }
    if (vc.sortExpression !== undefined) view.sortExpression = vc.sortExpression
    if (vc.autoCurrentFirst !== undefined) view.autoCurrentFirst = vc.autoCurrentFirst
    if (vc.autoSelectFirst !== undefined) {
      view.autoSelectFirst = vc.autoSelectFirst
      view.autoSelectFirstConfigured = true
    }
    if (vc.treeConfig !== undefined) {
      this.host.replaceTreeConfig(vc.treeConfig)
    }
    if (vc.autoLoad !== undefined) {
      view.autoLoad = vc.autoLoad
      view.autoLoadConfigured = true
    }
    if (vc.commitMode !== undefined) view.commitMode = vc.commitMode
    if (vc.allowDelete !== undefined) view.allowDelete = vc.allowDelete
    if (vc.lockCurrentWhilePending !== undefined) view.lockCurrentWhilePending = vc.lockCurrentWhilePending
    if (vc.fieldOptions !== undefined) view.fieldOptions = structuredClone(vc.fieldOptions)
    if (vc.valueField !== undefined) view.valueField = vc.valueField
    if (vc.labelField !== undefined) view.labelField = vc.labelField
    if (vc.selectionDelimiter !== undefined) view.selectionDelimiter = vc.selectionDelimiter
    if (vc.fieldProjection !== undefined) view.fieldProjection = vc.fieldProjection.map((field) => ({ ...field }))
    if (vc.aggregates !== undefined) {
      for (const key of Object.keys(view.aggregates)) {
        Reflect.deleteProperty(view.aggregates, key)
      }
      Object.assign(view.aggregates, vc.aggregates)
    }
    if (vc.page !== undefined) view.page = vc.page
    if (vc.pageSize !== undefined) view.pageSize = vc.pageSize
    this.host.rebuildColumnMap()
    if ((vc.filterExpression !== undefined || vc.scopeFilter !== undefined) && this.host.shouldApplyStaticLocalFilter()) {
      this.host.syncStaticLocalFilterRows()
    }
    this.host.emitConfigChanged()
  }
}
