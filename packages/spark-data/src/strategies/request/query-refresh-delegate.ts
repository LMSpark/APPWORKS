/**
 * @module @spark-appworks/spark-data:strategies/request/query-refresh-delegate
 * 职责：沿原查询链刷新视图，并在有未保存修改、未确认提交或在途操作时合并延期、处理结束后自动执行一次；独占延期刷新登记。
 * 边界：不持有请求代次与结果；读取与窄写入均经 QueryRequestHost。刷新与读取沿 DataView 的公开成员，监视它们的调用方仍然生效。
 * AI用途：检查编辑或待核验提交期间的延期刷新何时恢复或失效。
 */

import { toError } from '@spark-appworks/spark-utils'
import type { DataView } from '../../data-view/data-view'
import type { DataViewRefreshRequest } from '../../data-view/data-view-query-save-types'
import { DataViewUnsavedChangesError } from '../../data-view/data-view-unsaved-changes-error'
import { hasDetachedCreateDrafts } from '../query-save/detached-create-drafts'
import { RequestState } from '../../types'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import type { DataViewRefreshResult, SortExpression } from '../../types'
import { MixedQueryDraftRecovery } from './mixed-query-draft-recovery'
import type { QueryRequestHost } from './query-request-host'
import type { QueryRunDelegate } from './query-run-delegate'
import type { QueryScopeDelegate } from './query-scope-delegate'

/** 延期刷新登记后需要监听的视图事件；任一事件触发即重新核对能否执行。 */
const refreshEvents = ['editingChanged', 'rowsChanged', 'mutatingChanged', 'requestStateChanged', 'cleared'] as const

/** 查询刷新调度委托；独占延期刷新登记与微任务排队标志。 */
export class QueryRefreshDelegate {
  #refreshRequest: DataViewRefreshRequest | undefined
  #refreshScheduled = false

  /** 连接视图请求状态与范围检查，供合并延期刷新时核对来源。 */
  constructor(
    private readonly host: QueryRequestHost,
    private readonly scope: QueryScopeDelegate,
    private readonly run: QueryRunDelegate,
  ) {}

  private get view(): DataView { return this.host.getView() }

  /**
   * 拒绝覆盖未保存变更或未确认提交的原查询；通过检查后置 Idle 并按当前视图输入重新查询。
   * 使用当前queryConfig，不在调用点维护另一份查询模式。
   */
  async refresh(): Promise<void> {
    this.prepareQueryReload(true)
    return this.host.requestData()
  }

  /** 按更新后的查询条件重新装载。 */
  async reloadQuery(): Promise<void> {
    this.prepareQueryReload()
    return this.host.requestData()
  }

  /** 切换查询页码。 */
  async setPage(page: number): Promise<void> {
    const view = this.view
    view.assertResultReplacementAllowed()
    view.page = page
    this.host.emitConfigChanged()
    if (!this.host.shouldApplySynchronousLocalFilter()) await this.reloadQuery()
  }

  /** 更新每页记录数。 */
  async setPageSize(pageSize: number): Promise<void> {
    const view = this.view
    view.assertResultReplacementAllowed()
    view.pageSize = pageSize
    view.page = 1
    this.host.emitConfigChanged()
    if (!this.host.shouldApplySynchronousLocalFilter()) await this.reloadQuery()
  }

  /** 设置查询的排序字段与方向。 */
  async setSort(sort: SortExpression | undefined): Promise<void> {
    const view = this.view
    if (!view.supportsQuerySorting) throw new Error('DATA_VIEW_PARENT_QUERY: 子结果排序须修改父查询计划')
    view.assertResultReplacementAllowed()
    if (sort === undefined) delete view.sortExpression
    else view.sortExpression = sort
    this.host.emitConfigChanged()
    if (!this.host.shouldApplySynchronousLocalFilter()) await this.reloadQuery()
  }

  /** 设置视图本次筛选条件。 */
  async setFilter(filter: DataViewFilterTree | undefined): Promise<void> {
    const view = this.view
    if (!view.supportsQueryFiltering) throw new Error('DATA_VIEW_PARENT_QUERY: 子结果过滤须修改父查询计划')
    if (this.host.isSameFilterExpression(view.filterExpression, filter)) return
    view.filterExpression = filter
    if (!this.host.shouldApplySynchronousLocalFilter()) await this.reloadQuery()
  }

  /** 按已设置的筛选条件更新结果。 */
  async executeFilter(filter: DataViewFilterTree | undefined, firstPage: boolean): Promise<void> {
    const view = this.view
    if (!view.supportsQueryFiltering) throw new Error('DATA_VIEW_PARENT_QUERY: 子结果过滤须修改父查询计划')
    if (!this.host.isSameFilterExpression(view.filterExpression, filter)) {
      await view.setFilter(filter)
      return
    }
    if (firstPage && view.page !== 1) {
      view.assertResultReplacementAllowed()
      view.page = 1
      this.host.emitConfigChanged()
    }
    if (this.host.shouldApplySynchronousLocalFilter()) {
      this.host.syncStaticLocalFilterRows()
      return
    }
    await view.refresh()
  }

  /** 刷新前准备查询输入与当前结果状态。 */
  prepareQueryReload(invalidateCache = false, recovery?: MixedQueryDraftRecovery): number {
    const view = this.view
    if (recovery) recovery.assertCurrent()
    else view.assertResultReplacementAllowed()
    const previousId = this.host.getLoadRequestId()
    if (invalidateCache && !view.queryConfig.parentResult) this.host.getQueryExecutor()?.invalidateQueryCache?.()
    if (view.isDestroyed() || previousId !== this.host.getLoadRequestId()) return previousId
    const requestId = this.host.advanceLoadRequestId()
    this.host.setRequestState(RequestState.Idle)
    return requestId
  }

  /** 是否存在等待本视图编辑、提交或查询结束的刷新请求；仅为运行状态，不序列化。 */
  get refreshPending(): boolean {return this.#refreshRequest !== undefined}

  /**
   * 请求沿当前视图的原查询链刷新；有未保存修改、未确认提交或在途操作时合并延期，处理结束后自动执行一次。
   * 延期请求在配置、输入、模型身份变化或销毁后取消；不取消用户编辑、不重放写入，查询失败不自动重试。
   * defer=false 可核验原查询下等待后来意图的普通行草稿；其余受阻情形立即失败，保留已有延期请求。
   * @returns 本次刷新已读、延期、失败或失效。延期登记返回 success=true，后续异步失败由 requestState 和 loadingError 报告。
   */
  async requestRefresh({defer = true}: Readonly<{defer?: boolean}> = {}): Promise<DataViewRefreshResult> {
    const view = this.view
    this.host.checkDestroyed()
    const identity = this.scope.refreshIdentity(), table = this.host.getDataTable()
    const blocked = this.scope.refreshBlocked()
    let recovery: MixedQueryDraftRecovery | undefined
    if (!defer && !view.refreshPending && !this.scope.refreshOperationBlocked() && (blocked || hasDetachedCreateDrafts(view))) {
      try {recovery = MixedQueryDraftRecovery.capture(this.host, identity)}
      catch (error) {return {success: false, refreshStatus: 'failed', message: toError(error).message}}
    }
    if (!defer && !recovery && (blocked || view.refreshPending)) {
      return {success: false, refreshStatus: 'failed', message: '当前视图尚不能读取'}
    }
    if (blocked && !recovery) {
      this.#refreshRequest = {identity, table}
      for (const event of refreshEvents) view.events.on(event, this.scheduleRefresh)
      view.events.on('configChanged', this.clearRefreshRequest)
      return {success: true, refreshStatus: 'deferred', message: '刷新已登记，等待当前修改或操作结束'}
    }
    const unwatchCascade = recovery?.watchCascade()
    try {return await this.performRefresh({defer, identity, table, recovery})}
    finally {unwatchCascade?.()}
  }

  private async performRefresh({defer, identity, table, recovery}: Readonly<{
    defer: boolean; identity: string; table: ReturnType<QueryRequestHost['getDataTable']>; recovery: MixedQueryDraftRecovery | undefined
  }>): Promise<DataViewRefreshResult> {
    const view = this.view
    this.clearRefreshRequest()
    const filterRevision = this.host.getFilterRevision()
    const isScopeCurrent = this.scope.captureQueryScope(identity)
    const preparedId = this.prepareQueryReload(true, recovery)
    const preparedState = view.requestState
    if (!this.scope.ownsLoadRequest(preparedId, () => isScopeCurrent() && (!recovery || recovery.matchesReadbackScope()))
      || preparedState !== RequestState.Idle) {
      return {...this.host.createRequestSupersededResult(), refreshStatus: 'invalidated'}
    }
    let requestId: number
    try {requestId = await (recovery ? this.run.runRequestData(recovery) : this.host.runRequestData())}
    catch (error) {
      if (!recovery) throw error
      return {success: false, refreshStatus: 'failed', message: toError(error).message}
    }
    if (view.isDestroyed() || table !== this.host.getDataTable()) {
      return {success: false, refreshStatus: 'invalidated', message: '刷新视图已失效'}
    }
    // 加载完成的通知也可以修改筛选。级联已在加载中核对自己的输入。
    if (!this.scope.ownsLoadRequest(requestId, () => filterRevision === this.host.getFilterRevision()
      && (!recovery || recovery.matchesReadbackScope()))) {
      return {...this.host.createRequestSupersededResult(), refreshStatus: 'invalidated'}
    }
    // 请求发出后也可能产生编辑；接纳守卫会保留草稿，此时继续等待而不是丢掉刷新意图。
    if (defer && view.loadingError instanceof DataViewUnsavedChangesError
      && (view.hasUnconfirmedSave || view.hasEditingChanges() || this.host.hasPendingTrackedChanges()) && identity === this.scope.refreshIdentity()) {
      return view.requestRefresh()
    }
    return view.requestState === RequestState.Loaded ? {success: true, refreshStatus: 'read', message: '视图已刷新'}
      : {success: false, refreshStatus: 'failed', message: view.loadingError?.message ?? '视图刷新未完成'}
  }

  /** 取消延期刷新登记并解除全部事件监听；视图销毁时由 DataView.destroy 调用。 */
  readonly clearRefreshRequest = (): void => {
    this.#refreshRequest = undefined
    for (const event of refreshEvents) this.view.events.off(event, this.scheduleRefresh)
    this.view.events.off('configChanged', this.clearRefreshRequest)
  }

  private readonly scheduleRefresh = (): void => {
    if (!this.#refreshRequest || this.#refreshScheduled) return
    this.#refreshScheduled = true
    queueMicrotask(() => {
      this.#refreshScheduled = false
      const request = this.#refreshRequest
      if (!request) return
      const view = this.view
      try {
        if (this.host.isDestroyedFlag() || request.table !== this.host.getDataTable()
          || request.identity !== this.scope.refreshIdentity()) {this.clearRefreshRequest(); return}
        if (this.scope.refreshBlocked()) return
        this.clearRefreshRequest()
        void view.requestRefresh().catch(cause => {
          if (!this.host.isDestroyedFlag()) {view.loadingError = toError(cause); this.host.setRequestState(RequestState.Failed)}
        })
      } catch (cause) {
        this.clearRefreshRequest()
        if (!this.host.isDestroyedFlag()) {view.loadingError = toError(cause); this.host.setRequestState(RequestState.Failed)}
      }
    })
  }
}
