/**
 * @module @spark-appworks/spark-data:strategies/request/query-load-delegate
 * 职责：编排列表、独立树和本地级联的加载及结果接纳，核对请求代次与原展示行。
 * 边界：无状态；请求代次、结果与父结果守卫归 DataView，经 QueryRequestHost 读取，写入各走一个窄宿主方法。
 */

import { toError } from '@spark-appworks/spark-utils'
import type { DataView } from '../../data-view/data-view'
import { DataViewParentResult } from '../../query/data-view-parent-result'
import { DataViewQuery } from '../../query/data-view-query'
import { DataViewFilterLookup } from '../../query/filter/data-view-filter-lookup'
import { sameQueryReplacementValue } from '../../data-view/data-view-query-replacement'
import { dataViewRowFromRecord, normalizeServerRowsData } from '../../data-view/data-view-rows'
import { isDataRow } from '../../core/data-row-guards'
import type { FetchNestedInput } from '../../node-tree/tree-manager'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import { DataViewUnsavedChangesError } from '../../data-view/data-view-unsaved-changes-error'
import type { DataViewQueryResult } from '../../data-view/data-view-query-save-types'
import { restoreDetachedCreateDrafts } from '../query-save/detached-create-drafts'
import type { MixedQueryDraftRecovery } from './mixed-query-draft-recovery'
import { QueryCascadeProof } from './query-cascade-proof'
import { rememberQueryInput } from './query-result-input'
import { RequestState } from '../../types'
import type { CrudResult, DataRow, NestedTreeNode, QueryParams } from '../../types'
import type { QueryIngestDelegate } from './query-ingest-delegate'
import type { QueryRequestHost } from './query-request-host'
import type { QueryScopeDelegate } from './query-scope-delegate'

function queryChildren(row: DataRow): DataRow[] {
  const children = row['children']
  return Array.isArray(children) ? children.filter(isDataRow) : []
}

function sameDisplayedRows(current: readonly DataRow[], original: readonly DataRow[]): boolean {
  return current.length === original.length && original.every((row, index) => current[index] === row)
}

/** 查询加载委托；不含状态。 */
export class QueryLoadDelegate {
  constructor(
    private readonly host: QueryRequestHost,
    private readonly scope: QueryScopeDelegate,
    private readonly ingest: QueryIngestDelegate,
  ) {}

  private get view(): DataView { return this.host.getView() }

  /**
   * 从服务器拉取列表（带防重入 + 请求 ID 竞态保护）。
   * 等待查询及异步结果校验期间，原展示的行身份、非派生字段和值必须保持不变；变化时保留原展示并拒绝覆盖。
   * 计算列重算、选择、列顺序和标题变化不构成业务输入变化。
   *
   * @param params 查询参数；未提供的分页、排序、过滤及查询配置由当前视图生成，显式值只覆盖本次请求。
   */
  async loadFromServer(params?: QueryParams, recovery?: MixedQueryDraftRecovery): Promise<CrudResult> {
    const view = this.view
    if (recovery) recovery.assertCurrent()
    else view.assertResultReplacementAllowed()
    if (view.requestState === RequestState.Loading) return { success: false, message: 'Already loading' }
    const assertOriginalResult=this.captureQueryReplacementGuard()

    const requestId = this.host.advanceLoadRequestId()
    view.loadingError = null
    let isScopeCurrent = () => true

    try {
      const resultRefreshIdentity = this.scope.refreshIdentity()
      const matchesQuery = this.scope.captureQueryScope(resultRefreshIdentity)
      isScopeCurrent = recovery ? () => matchesQuery() && recovery.matchesReadbackScope() : matchesQuery
      this.host.setRequestState(RequestState.Loading)
      if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
      const loadParams = this.buildTreeModeParams({...DataViewQuery.capture(view.queryConfig), ...params})
      Object.assign(loadParams, DataViewQuery.capture(loadParams))
      this.host.withViewQueryDefaults(loadParams)
      this.host.withScopeFilter(loadParams)
      if (view.queryConfig.cacheType && view.queryConfig.cacheType !== 'none' && !this.host.getQueryExecutor()?.invalidateQueryCache) {
        throw new Error('DATA_VIEW_QUERY_CACHE_UNSUPPORTED: 当前数据资源未接入结果缓存')
      }
      let parentCapture: ReturnType<DataView['captureChildResult']> | undefined
      let assertParentInputs: (() => void) | undefined
      if (loadParams.parentResult || view.queryConfig.parentResult) {
        if (!this.host.getQueryExecutor()?.parentResults) throw new Error('DATA_VIEW_PARENT_UNSUPPORTED: 当前查询owner未承接父结果来源')
        if (JSON.stringify(loadParams.parentResult) !== JSON.stringify(view.queryConfig.parentResult)) throw new Error('DATA_VIEW_PARENT_QUERY: 父来源仅由视图配置声明')
        DataViewParentResult.validateRequest(view, loadParams)
        const projection = structuredClone(view.fieldProjection), table = view.dataTable, dataSet = view.dataSet
        assertParentInputs = () => {
          if (resultRefreshIdentity !== this.scope.refreshIdentity() || view.dataTable !== table || view.dataSet !== dataSet) throw new Error('DATA_VIEW_PARENT_QUERY: 子视图查询身份已变化')
          DataViewParentResult.validateRequest(view, {})
          DataViewParentResult.validateProjection(view, projection)
        }
      }
      let queryResult: DataViewQueryResult | undefined
      let result: CrudResult
      if (view.queryConfig.filterLookups?.length) {
        const filter = await DataViewFilterLookup.resolve(view, loadParams.filter ?? view.filterExpression)
        if (filter === undefined) delete loadParams.filter
        else loadParams.filter = filter
        if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
      }
      const executor = this.host.getQueryExecutor()
      let restoreDrafts: (() => void) | undefined
      let suppliedInput: QueryParams | undefined
      let cascade: QueryCascadeProof | undefined
      if (executor !== undefined) {
        view.dataSet?.formalQueryGuard?.()
        // 查询 owner 一次运行只绑定一次，释放只在 destroy；此处核对后若已释放则 ownsLoadRequest 返回 false，不会读取到释放后的 owner。
        if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
        const dispatchParams = recovery?.confirmDispatch(loadParams) ?? loadParams
        // An input that cannot be snapshotted remains readable, but cannot prove a later mixed-draft transfer.
        try {suppliedInput = structuredClone(dispatchParams)} catch { /* Ordinary reads have no mixed-draft proof requirement. */ }
        try {cascade = QueryCascadeProof.capture(view)} catch { /* Only original-source recovery requires this proof. */ }
        const parentRead = loadParams.parentResult ? this.observeParentRead(loadParams.parentResult.childModelName) : undefined
        try {queryResult = await executor.executeQuery(view, dispatchParams)}
        finally {parentRead?.release()}
        if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
        parentCapture = parentRead?.capture()
        parentCapture?.assertCurrent()
        if (parentCapture && parentCapture.result !== queryResult) throw new Error('DATA_VIEW_PARENT_SOURCE: owner返回了不同父结果')
        result = { success: true, data: { rows: queryResult.rows, total: queryResult.total } }
      } else {
        result = await this.host.crudList(loadParams)
        if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
      }

      if (result.success && result.data !== undefined) {
        let assertPublishedParent: (() => void) | undefined
        if (queryResult !== undefined) {
          queryResult.assertIdentity(this.host.queryIdentity())
          parentCapture?.assertCurrent()
          assertParentInputs?.()
          assertOriginalResult()
          if (view.validateQueryResult) await view.validateQueryResult(queryResult)
          if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
          view.dataSet?.formalQueryGuard?.()
          if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
          parentCapture?.assertCurrent()
          assertParentInputs?.()
          assertOriginalResult()
          if (parentCapture && parentCapture.result !== queryResult) throw new Error('DATA_VIEW_PARENT_SOURCE: owner返回了不同父结果')
          const previousGuard = this.host.getParentResultGuard()
          const captured = parentCapture
          assertPublishedParent = captured ? () => {assertParentInputs?.(); captured.assertCurrent()} : undefined
          this.host.replaceParentResultGuard(assertPublishedParent)
          try {this.ingest.ingestQueryResult(queryResult, resultRefreshIdentity, recovery)} catch (error) {this.host.replaceParentResultGuard(previousGuard); throw error}
          if (suppliedInput && this.scope.ownsLoadRequest(requestId, isScopeCurrent)) {
            rememberQueryInput(view, {result: queryResult, input: suppliedInput, ...(cascade?.isCurrent() ? {cascade: cascade.identity} : {})})
          }
          const context = queryResult
          restoreDrafts = () => restoreDetachedCreateDrafts({view, context, refreshIdentity: resultRefreshIdentity,
            queryInput: suppliedInput, editingRows: this.host.editingRows,
            removeRow: id => {if (view.mutation.deleteRowById(id) && !view.destroyed) this.host.syncTreeManagerFromRows()},
            isCurrent: () => this.scope.ownsLoadRequest(requestId, isScopeCurrent)
              && (!recovery || (!view.mutating && !view.hasUnconfirmedSave && this.host.captureQueryResultBaseline().context === context))})
          if (!recovery) restoreDrafts()
        } else {
          assertOriginalResult()
          const response = normalizeServerRowsData(result.data, `DataView.loadFromServer ${view.tableName}@${view.viewId}`)
          // 在写入行之前固定响应明确给出的分页，后续通知不能改变本次完成证明。
          const completionScope = Array.isArray(response) ? isScopeCurrent : this.scope.captureQueryScope(this.scope.refreshIdentity(response))
          view.updateFromServer(response)
          isScopeCurrent = completionScope
        }
        // 确保树形数据的所有子节点计算列已求值，再触发 autoFirst（会级联到子视图）
        this.host.applyComputedColumns(view.rows)
        const canComplete = () => {
          if (!isScopeCurrent()) return false
          try {assertPublishedParent?.(); return true} catch {return false}
        }
        if (!this.scope.completeLoadRequest(requestId, canComplete, recovery ? restoreDrafts : undefined)) return this.host.createRequestSupersededResult()
      } else {
        this.host.setRequestState(RequestState.Failed)
      }
      return result
    } catch (error) {
      if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) {
        this.host.logDebug(`loadFromServer 请求 ${requestId} 异常被忽略（已被新请求替代）`)
        return this.host.createRequestSupersededResult()
      }

      view.loadingError = toError(error)
      this.host.setRequestState(RequestState.Failed)
      throw error
    }
  }

  /** 记录父结果就绪时的来源。由 owner 先核正式子配置并发起必要的父读取。 */
  private observeParentRead(childModelName: string): Readonly<{
    capture: () => ReturnType<DataView['captureChildResult']>; release: () => void
  }> {
    const view = this.view, parent = DataViewParentResult.resolve(view)
    if (!parent) throw new Error('DATA_VIEW_PARENT_SOURCE: 父来源不存在')
    let capture: ReturnType<DataView['captureChildResult']> | undefined, error: Error | undefined
    const onReady = () => {
      if (capture || error || parent.requestState !== RequestState.Loaded) return
      try {capture = parent.captureChildResult(childModelName)} catch (cause) {error = toError(cause)}
    }
    const release = () => {
      parent.events.off('requestStateChanged', onReady)
      view.events.off('disposing', release)
    }
    parent.events.on('requestStateChanged', onReady)
    view.events.on('disposing', release)
    onReady()
    return {
      capture: () => {
        if (!capture) throw error ?? new Error('DATA_VIEW_PARENT_SOURCE: 本次读取缺少已就绪的父结果')
        return capture
      },
      release,
    }
  }

  /** Request-local proof only; does not create an editable row store or change dirty tracking. */
  captureQueryReplacementGuard():()=>void{
    const view = this.view
    view.assertResultReplacementAllowed()
    if (view.queryConfig.cacheType && view.queryConfig.cacheType !== 'none') {
      throw new Error('DATA_VIEW_QUERY_CACHE_UNSUPPORTED: 独立树API未接入结果缓存，请使用已支持的视图查询链')
    }
    if (view.requestState === RequestState.Loading) return {success: false, message: 'Already loading'}
    const assertOriginalResult = this.captureQueryReplacementGuard()
    const requestId = this.host.advanceLoadRequestId()
    const isScopeCurrent = this.scope.captureQueryScope()
    view.loadingError = null

    try {
      this.host.setRequestState(RequestState.Loading)
      if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
      const {rows, assertCurrent} = await this.host.fetchNestedTree({...input, treeMode: 'nested'})
      assertCurrent()
      if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) {
        this.host.logDebug(`loadTreeNested 请求 ${requestId} 被更新的请求 ${this.host.getLoadRequestId()} 替代，忽略响应`)
        return this.host.createRequestSupersededResult()
      }

      assertOriginalResult()
      view.updateFromServer(rows.map(dataViewRowFromRecord))
      this.host.applyComputedColumns(view.rows)
      if (!this.scope.completeLoadRequest(requestId, isScopeCurrent)) return this.host.createRequestSupersededResult()
      return {success: true, data: rows}
    } catch (error) {
      if (!this.scope.ownsLoadRequest(requestId, isScopeCurrent)) {
        this.host.logDebug(`loadTreeNested 请求 ${requestId} 异常被忽略（已被新请求替代）`)
        return this.host.createRequestSupersededResult()
      }
      view.loadingError = toError(error)
      this.host.setRequestState(RequestState.Failed)
      throw error
    }
  }

  /** 本地级联也在原查询范围内接纳结果、定位并发送完成事件。 */
  applyInMemoryCascade(filter: DataViewFilterTree | undefined): void {
    const rows = this.host.filterCascadeRows(filter)
    const requestId = this.host.getLoadRequestId()
    const isScopeCurrent = this.scope.captureQueryScope()
    this.view.updateFromServer(rows)
    this.scope.completeLoadRequest(requestId, isScopeCurrent)
  }

  /** 捕获原展示行及标准子关系，仅供本次查询接纳前复核。 */
  private captureQueryReplacementGuard(): () => void {
    const view = this.view
    const currentFields = () => view.columns.map(column => column.name)
      .filter(name => name !== '_pk' && !name.startsWith('lingma_sys_') && !view.computedColumnNames.has(name))
    const fields = currentFields()
    const roots = view.rows.slice()
    const rows = new Set(roots)
    const childrenByRow = new Map<DataRow, DataRow[]>()
    for (const row of rows) {
      const children = queryChildren(row)
      childrenByRow.set(row, children)
      for (const child of children) rows.add(child)
    }
    const displayedRows = [...childrenByRow]
    const values = structuredClone(displayedRows.map(([row]) => fields.map(field => row[field])))
    return () => {
      const current = new Set(currentFields())
      if (current.size !== fields.length || fields.some(field => !current.has(field))
        || !sameDisplayedRows(view.rows, roots)
        || displayedRows.some(([row, children], index) => !sameDisplayedRows(queryChildren(row), children)
          || !sameQueryReplacementValue(fields.map(field => row[field]), values[index]))) {
        throw new DataViewUnsavedChangesError(`DATA_VIEW_UNSAVED_CHANGES: ${view.tableName}@${view.viewId} 查询期间原数据已变化，保留修改并拒绝覆盖`)
      }
    }
  }

  buildTreeModeParams(params?: QueryParams, treeMode?: 'flat' | 'nested'): QueryParams {
    return {
      ...(params ?? {}),
      treeMode: treeMode ?? this.view.treeMode,
    }
  }
}
