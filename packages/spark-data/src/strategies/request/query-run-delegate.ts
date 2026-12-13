/**
 * @module @spark-appworks/spark-data:strategies/request/query-run-delegate
 * 职责：视图级加载编排：解析父依赖与级联输入、合并过滤，再经 loadFromServer 读取；独占进行中的 requestData Promise。
 * 边界：不持有请求代次、结果与查询 owner；这些经 QueryRequestHost 读取，写入各走一个窄宿主方法。
 * AI用途：追踪父依赖、级联输入与筛选条件进入加载请求的顺序。
 */

import { toErrorMessage } from '@spark-appworks/spark-utils'
import type { DataView } from '../../data-view/data-view'
import { DataViewFilter } from '../../query/filter/data-view-filter'
import { DataViewFilterLookup } from '../../query/filter/data-view-filter-lookup'
import { DataViewParentResult } from '../../query/data-view-parent-result'
import { DataViewQuery } from '../../query/data-view-query'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import { DataViewQueryCascadeInputs } from '../cascade/query-cascade-inputs'
import { RequestState } from '../../types'
import type { DataViewQueryCascade, QueryParams } from '../../types'
import type { MixedQueryDraftRecovery } from './mixed-query-draft-recovery'
import type { QueryLoadDelegate } from './query-load-delegate'
import type { QueryRequestHost } from './query-request-host'
import type { QueryScopeDelegate } from './query-scope-delegate'

/** 视图级加载编排委托；独占 requestData 进行中的 Promise。 */
export class QueryRunDelegate {
  /** requestData() 进行中的 Promise（用于并发调用复用，避免丢弃后续请求） */
  #pendingRequestData: Promise<number> | null = null

  /** 连接当前请求宿主与加载委托，供查询条件就绪后派发。 */
  constructor(
    private readonly host: QueryRequestHost,
    private readonly scope: QueryScopeDelegate,
    private readonly load: QueryLoadDelegate,
  ) {}

  /** 只读暴露进行中的加载，供子视图级联等待父视图；不提供写入入口。 */
  get pendingRequestData(): Promise<number> | null { return this.#pendingRequestData }

  private get view(): DataView { return this.host.getView() }

  /** 返回本次加载实际持有的代次，供调用方排除被后继查询替代的结果。 */
  async runRequestData(recovery?: MixedQueryDraftRecovery): Promise<number> {
    const view = this.view
    if (recovery) recovery.assertCurrent()
    else view.assertResultReplacementAllowed()
    if (view.queryConfig.parentResult) {
      DataViewParentResult.resolve(view)
      DataViewParentResult.validateRequest(view, DataViewQuery.capture(view.queryConfig))
    }
    let requestId = this.host.getLoadRequestId()
    if (view.requestState !== RequestState.Idle) {
      if (this.#pendingRequestData) return this.#pendingRequestData
      this.host.logDebug(`requestData 跳过（当前状态: ${view.requestState}），请使用 refresh() 强制刷新`)
      return requestId
    }

    // 没有输入依赖的本地视图可直接完成；其余视图走同一输入编排。
    if (this.host.shouldApplyStaticLocalFilter() && !view.queryConfig.parentResult && !view.queryConfig.filterLookups?.length
      && !view.dataSet?.getParentCascades(view.tableName, view.viewId).length) {
      const isScopeCurrent = this.scope.captureQueryScope()
      try {view.dataSet?.formalQueryGuard?.()} catch (error) {
        view.rejectCascade(error)
        return requestId
      }
      this.host.syncStaticLocalFilterRows()
      this.scope.completeLoadRequest(requestId, isScopeCurrent)
      return requestId
    }

    const run = async (): Promise<number> => {
      const trackScope = () => {
        const isCurrent = this.scope.captureQueryScope()
        return () => isCurrent() && (!recovery || recovery.matchesReadbackScope())
      }
      let isScopeCurrent = trackScope()
      this.host.setRequestState(RequestState.Preparing)
      if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return requestId

      // 逐个父视图检查依赖是否满足
      const ds = view.dataSet
      const parents = ds ? ds.getParentCascades(view.tableName, view.viewId) : []

      const cascadeFilters: DataViewFilterTree[] = []
      try {
        for (const rel of parents) {
          ds?.formalQueryGuard?.()
          await this.requestCascadeSource(rel)
          if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return requestId
        }
        ds?.formalQueryGuard?.()
        for (const rel of parents) {
          const cascadeFilter = ds?.resolveCascadeFilter(rel)
          if (cascadeFilter === null) {
            this.host.setRequestState(RequestState.Failed)
            return requestId
          }
          if (cascadeFilter !== undefined) cascadeFilters.push(cascadeFilter)
        }
        const pendingBeforeCascade = this.#pendingRequestData
        if (!this.host.applyCascadeInputs()) {
          view.rejectCascade(new Error('QUERY_CASCADE_INPUT: 父输入尚未就绪'))
          return requestId
        }
        // 采用本次级联写入的配置。若通知已启动另一笔读取，保留后继查询。
        if (view.isDestroyed() || this.#pendingRequestData !== pendingBeforeCascade
          || (view.requestState !== RequestState.Idle && view.requestState !== RequestState.Preparing)) return requestId
        requestId = this.host.getLoadRequestId()
        isScopeCurrent = trackScope()
        this.host.setRequestState(RequestState.Preparing)
        if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return requestId
        ds?.formalQueryGuard?.()
      } catch (error) {
        if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return requestId
        view.rejectCascade(error)
        return requestId
      }

      const params: QueryParams = {...DataViewQuery.capture(view.queryConfig)}
      const cascadeFilter = cascadeFilters.length === 0
        ? undefined
        : cascadeFilters.length === 1
          ? cascadeFilters[0]
          : DataViewFilter.group({ logic: 'and', filters: cascadeFilters }).toJSON()
      const mergedFilter = this.host.mergeRemoteFilters(cascadeFilter, view.filterExpression)
      if (mergedFilter !== undefined) params.filter = mergedFilter

      if (this.host.shouldApplyStaticLocalFilter() && !view.queryConfig.parentResult) {
        try {
          const filter = await DataViewFilterLookup.resolve(view, mergedFilter)
          if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return requestId
          view.loadingError = null
          view.applyInMemoryCascade(filter)
        } catch (error) {if (this.scope.ownsLoadRequest(requestId, isScopeCurrent)) view.rejectCascade(error)}
        return requestId
      }

      // 父视图未选中任何行时级联得到 in []：结果必为空，不发请求，也不沿用旧查询的新增许可。
      if (QueryRunDelegate.hasEmptyInClause(mergedFilter)) {
        if (recovery) view.assertResultReplacementAllowed()
        view.loadingError = null
        this.host.clearQueryResult()
        this.host.rebuildColumnMap()
        this.host.ensurePrimaryKeyColumn()
        view.updateFromServer([])
        this.scope.completeLoadRequest(requestId, isScopeCurrent)
        return requestId
      }

      try {
        const beforeLoad = this.host.getLoadRequestId()
        const input = this.host.withViewQueryDefaults(params)
        const loading = recovery ? this.load.loadFromServer(input, recovery) : view.loadFromServer(input)
        // loadFromServer 先登记自己的代次，再同步通知状态并调用 owner。
        if (this.host.getLoadRequestId() !== beforeLoad) requestId = beforeLoad + 1
        await loading
      } catch (error: unknown) {
        if (requestId !== this.host.getLoadRequestId()) return requestId
        // 不再静默吞异常：记录错误、设置失败状态、通知订阅方
        this.host.logError(`requestData 失败 [${view.tableName}@${view.viewId}]: ${toErrorMessage(error)}`)
        view.loadingError = error instanceof Error ? error : new Error(toErrorMessage(error))
        this.host.setRequestState(RequestState.Failed)
      }

      // 子视图级联由 rowsChanged 等父视图事件驱动，无需主动推
      return requestId
    }

    const pending = run()
    if (!view.isDestroyed() && requestId === this.host.getLoadRequestId()) this.#pendingRequestData = pending
    try {
      return await pending
    } finally {
      if (this.#pendingRequestData === pending) this.#pendingRequestData = null
    }
  }

  private static hasEmptyInClause(node: DataViewFilterTree | undefined): boolean {
    if (node === undefined) return false
    if ('logic' in node) return node.logic === 'and' && node.filters.some(child => QueryRunDelegate.hasEmptyInClause(child))
    return node.operator === 'in' && Array.isArray(node.value) && node.value.length === 0
  }

  private async requestCascadeSource(rel: DataViewQueryCascade): Promise<void> {
    const ds = this.view.dataSet
    if (!ds) return
    const parentView = ds.getView(rel.parentTable, rel.parentViewId)
    if (parentView && this.host.pendingRequestOf(parentView)) {
      await this.host.pendingRequestOf(parentView)
    } else if (parentView?.requestState === RequestState.Idle
      && (ds.resolveCascadeFilter(rel) === null || DataViewQueryCascadeInputs.read(ds, rel) === null)) {
      await parentView.requestData()
    }
  }
}
