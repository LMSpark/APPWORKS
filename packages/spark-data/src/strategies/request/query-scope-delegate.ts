/**
 * @module @spark-appworks/spark-data:strategies/request/query-scope-delegate
 * 职责：计算查询刷新身份、捕获查询输入代次，并核对本次加载是否仍持有请求代次、结果能否被替换。
 * 边界：无状态；不持有请求代次与结果过期标志，只经 QueryRequestHost 读取，写入各走一个窄宿主方法。
 * AI用途：核对查询输入、筛选和分页变化是否使原请求或原结果失效。
 */

import { queryContextIdentity } from '../../data-view/data-view-query-replacement'
import { DataViewUnsavedChangesError } from '../../data-view/data-view-unsaved-changes-error'
import type { DataViewServerRowsPayload } from '../../data-view/data-view-public-types'
import { RequestState } from '../../types'
import type { QueryRequestHost } from './query-request-host'

/** 查询范围与结果替换守卫委托；不含状态。 */
export class QueryScopeDelegate {
  /** 绑定当前视图的请求宿主，调用时读取实时查询配置。 */
  constructor(private readonly host: QueryRequestHost) {}

  /** 视图查询输入与配置的稳定身份；autoQuery 只影响是否自动查询，不属于输入身份。 */
  refreshIdentity(responsePagination?: Pick<DataViewServerRowsPayload, 'page' | 'pageSize'>): string {
    const view = this.host.getView()
    const {autoQuery: _autoQuery, ...queryConfig} = view.queryConfig
    return JSON.stringify([this.host.getQueryExecutor() ? this.host.queryIdentity() : [view.dataSet?.scenarioId, view.tableName],
      view.viewId, queryContextIdentity(view.queryContext), queryConfig, view.newRowFields, view.scopeFilter, view.filterExpression, view.sortExpression, view.treeConfig,
      responsePagination?.page ?? view.page, responsePagination?.pageSize ?? view.pageSize])
  }

  /** 固定当前查询输入与过滤代次；返回的校验函数在输入变化、过滤变化或视图销毁后为 false。 */
  captureQueryScope(identity = this.refreshIdentity()): () => boolean {
    const revision = this.host.getFilterRevision()
    return () => {
      if (this.host.getView().destroyed || revision !== this.host.getFilterRevision()) return false
      try {return this.refreshIdentity() === identity}
      catch {return false}
    }
  }

  /** 刷新核对完整查询，独立回读仅复用查询来源，二者均不能跨越对应的配置代次。 */
  captureTarget(version: () => number, mode: 'refresh' | 'independent' = 'refresh'): () => boolean {
    const original = version()
    try {
      const current = mode === 'refresh' ? this.captureQueryScope() : this.captureSource()
      return () => original === version() && current()
    } catch {return () => false}
  }

  private captureSource(): () => boolean {
    const view = this.host.getView()
    const executor = this.host.getQueryExecutor()
    const table = view.dataTable
    const config = view.queryConfig
    const identity = () => JSON.stringify([this.host.queryIdentity(), queryContextIdentity(view.queryContext),
      view.scopeFilter, view.treeConfig, view.primaryKey, view.fieldProjection])
    if (!executor || !table || config.parentResult) return () => false
    const source = identity()
    return () => {
      try {
        return !view.destroyed && !this.host.isDisposing() && table.getView(view.viewId) === view
          && view.dataTable === table && executor === this.host.getQueryExecutor() && config === view.queryConfig
          && identity() === source
      } catch {return false}
    }
  }

  /** 只允许原代次失效自身。筛选等配置变更可以仅通知消费者，未必开启一笔查询。 */
  ownsLoadRequest(requestId: number, isScopeCurrent: () => boolean): boolean {
    if (this.host.getView().isDestroyed() || requestId !== this.host.getLoadRequestId()) return false
    if (isScopeCurrent()) return true
    this.host.advanceLoadRequestId()
    this.host.markResultStale()
    this.host.setRequestState(RequestState.Idle)
    return false
  }

  /** 自动定位与状态通知可同步切换查询。完成事件只属于经过这些通知后仍有效的原查询。 */
  completeLoadRequest(requestId: number, isScopeCurrent: () => boolean, beforeCompleted?: () => void): boolean {
    const canComplete = () => {
      if (!isScopeCurrent()) return false
      try {this.host.getView().dataSet?.formalQueryGuard?.(); return true} catch {return false}
    }
    if (!this.ownsLoadRequest(requestId, canComplete)) return false
    this.host.applyAutoFirst()
    if (!this.ownsLoadRequest(requestId, canComplete)) return false
    this.host.setRequestState(RequestState.Loaded)
    if (!this.ownsLoadRequest(requestId, canComplete) || this.host.getView().requestState !== RequestState.Loaded) return false
    if (beforeCompleted) {
      beforeCompleted()
      if (!this.ownsLoadRequest(requestId, canComplete) || this.host.getView().requestState !== RequestState.Loaded) return false
    }
    this.host.emitRequestCompleted()
    return true
  }

  /**
   * 核对本视图是否可替换查询结果；组合操作应在释放当前展示或读取其他来源前调用。
   * 编辑覆盖、待提交变更和未确认提交均以本DataView为准；本方法不查询、不取消、不保存。
   */
  assertResultReplacementAllowed(): void {
    const view = this.host.getView()
    this.host.checkDestroyed()
    if (this.host.isDisposing()) throw new Error('DATA_VIEW_DISPOSING: 视图正在释放')
    if (this.host.isRefreshingSavedRowPermissions()) throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_BUSY: 新增行权限正在回读')
    if (view.hasUnconfirmedSave) {
      throw new DataViewUnsavedChangesError(`DATA_VIEW_UNCONFIRMED_SAVE: ${view.tableName}@${view.viewId} 存在未确认提交，请先通过原保存入口核验`)
    }
    if (this.host.hasPendingTrackedChanges() || view.hasEditingChanges()) {
      throw new DataViewUnsavedChangesError(`DATA_VIEW_UNSAVED_CHANGES: ${view.tableName}@${view.viewId} 必须先保存或明确放弃修改`)
    }
  }

  /** 是否存在阻止立即刷新的操作：在途修改、查询、未确认提交或未保存修改。 */
  refreshBlocked(): boolean {
    return this.refreshOperationBlocked() || this.host.getView().hasEditingChanges() || this.host.hasPendingTrackedChanges() === true
  }

  /** 草稿之外的操作守卫，同源显式回读也不得越过。 */
  refreshOperationBlocked(): boolean {
    const view = this.host.getView()
    return view.mutating || view.requestState === RequestState.Loading || view.requestState === RequestState.Preparing
      || view.hasUnconfirmedSave
  }
}
