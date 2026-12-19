/**
 * @module @spark-appworks/spark-data:strategies/request/saved-rows-delegate
 * 职责：恢复已确认新增行的正式行权限，并沿原查询 owner 按显式选择器增量装载行。
 * 边界：无状态；查询结果、原行登记与“正在回读新增行权限”标志归 DataView，只经 SavedRowsHost 读取，写入各走一个窄宿主方法。
 * AI用途：核对已确认新增行如何按原查询取得正式行权限。
 */

import type { DataView } from '../../data-view/data-view'
import { cloneQueryRow, dataViewRowFromRecord } from '../../data-view/data-view-rows'
import type { DataViewQueryExecutor, DataViewQueryIdentity, DataViewQueryResult, DataViewQueryRow } from '../../data-view/data-view-query-save-types'
import { DataViewQuery } from '../../query/data-view-query'
import type { DataViewFilter } from '../../query/filter/data-view-filter'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import { RequestState } from '../../types'
import type { DataRow, QueryParams } from '../../types'
import type { DirtyTrackingDelegate } from '../crud/dirty-tracking-delegate'
import type { EditingRowsDelegate } from '../editing/editing-rows-delegate'

/**
 * 已保存行宿主：由 DataView 的懒 getter 以闭包对象构造，每个视图一份。
 * 读取共享私有状态（查询 owner、结果、刷新身份、原行登记）只经具名 getter；
 * 写入共享私有状态各只有一个窄方法：beginSavedRowPermissionRefresh、endSavedRowPermissionRefresh、
 * acceptRefreshedQueryResult、acceptAppendedQueryResult。
 */
type SavedRowsHost = Readonly<{
  /** 视图自身；委托只经它访问公开成员（hasUnconfirmedSave、queryConfig、validateQueryResult 等）。 */
  readonly getView: () => DataView
  /** 核对视图生命周期，实例已释放则中止。 */
  readonly checkDestroyed: () => void
  /** 对应 `_isDisposing`。 */
  readonly isDisposing: () => boolean
  /** 对应 `_resultStale`。 */
  readonly isResultStale: () => boolean
  /** 对应 `currentLoadRequestId`。 */
  readonly getLoadRequestId: () => number
  /** 定位本次刷新所对应的查询范围。 */
  readonly refreshIdentity: () => string
  /** 对应 currentQueryResult：校验结果身份后返回当前结果。 */
  readonly currentQueryResult: () => DataViewQueryResult | undefined
  /** 定位本次查询的模型与执行上下文。 */
  readonly queryIdentity: () => DataViewQueryIdentity
  /** 读取 `#queryResult` 原值，不做身份复核。 */
  readonly getQueryResult: () => DataViewQueryResult | undefined
  /** 取得当前表为视图装配的查询执行器。 */
  readonly getQueryExecutor: () => DataViewQueryExecutor | undefined
  /** 取得结果生成时采用的刷新身份。 */
  readonly getQueryResultRefreshIdentity: () => string | undefined
  /** 读取 `#queryOriginalRows`。 */
  readonly getQueryOriginalRow: (row: DataRow) => DataViewQueryRow | undefined
  /** 对应 `#refreshingSavedRowPermissions`。 */
  readonly isRefreshingSavedRowPermissions: () => boolean
  /** `#refreshingSavedRowPermissions = true`。 */
  readonly beginSavedRowPermissionRefresh: () => void
  /** `#refreshingSavedRowPermissions = false`。 */
  readonly endSavedRowPermissionRefresh: () => void
  /** `#queryResult = refreshed`：只读恢复新增行权限后接纳新结果。 */
  readonly acceptRefreshedQueryResult: (result: DataViewQueryResult) => void
  /** `#queryResult = merged; #queryOriginalRows = originals`：增量装载后接纳合并结果与新的原行登记。 */
  readonly acceptAppendedQueryResult: (merged: DataViewQueryResult, originals: WeakMap<DataRow, DataViewQueryRow>) => void
  /** 更新写入进度与异常状态。 */
  readonly updateMutatingState: (delta: 1 | -1, error?: Error | null) => void
  /** 跟踪写入开始与结束，维护在途状态。 */
  readonly trackMutating: (delta: 1 | -1, error?: Error | null) => void
  /** 按原行键在当前结果内定位记录。 */
  readonly getRowById: (id: string | number) => DataRow | null
  /** 按保存合同判断字段值是否发生变化。 */
  readonly sameQuerySaveValue: (left: unknown, right: unknown) => boolean
  /** 应用底层返回的行更新。 */
  readonly applyNativeRowUpdate: (id: string | number, data: Partial<DataRow>) => boolean
  /** 保存尚在编辑的行及其补丁。 */
  readonly editingRows: () => EditingRowsDelegate
  /** 跟踪基线与当前修改间的差异。 */
  readonly dirtyTracking: () => DirtyTrackingDelegate
  /** 按确认结果更新基线，保留后续修改。 */
  readonly rebaseQuerySaveDirty: (id: string | number, baseline: DataViewQueryRow) => void
  /** 按当前列定义重建查找索引。 */
  readonly rebuildColumnMap: () => void
  /** 通知订阅方当前行集已变化。 */
  readonly emitRowsChanged: () => void
  /** 解析视图传入的筛选条件。 */
  readonly parseFilter: (input: unknown) => DataViewFilter
  /** 提交查询前检查远端过滤所引用的字段。 */
  readonly validateRemoteFilterFields: (tree: DataViewFilterTree) => void
  /** 按树模式构造查询参数。 */
  readonly buildTreeModeParams: (params: QueryParams) => QueryParams
  /** 合并表查询参数和视图默认值。 */
  readonly withViewQueryDefaults: (params: QueryParams) => QueryParams
  /** 将当前执行范围纳入查询过滤。 */
  readonly withScopeFilter: (params: QueryParams) => QueryParams
  /** 将新增的结果行追加到当前视图。 */
  readonly appendRows: (rows: DataRow[], total: number) => void
  /** 从当前行集同步树管理器。 */
  readonly syncTreeManagerFromRows: () => void
}>

/** 已保存行权限恢复与增量装载委托；不含状态。 */
export class SavedRowsDelegate {
  /** 使用所属视图的原查询执行器与行登记入口恢复已保存行。 */
  constructor(private readonly host: SavedRowsHost) {}

  private get view(): DataView { return this.host.getView() }

  /** 已确认新增行正在等待原查询的行权限；与保存结果未知分别处理。 */
  get hasPendingSavedRowPermissions(): boolean {
    this.host.checkDestroyed()
    return this.host.getQueryResult()?.hasPendingSavedRowPermissions === true
  }

  /** 只读恢复已确认新增行的正式权限，保留其他行、选择及读取期间产生的本地编辑。 */
  async refreshSavedRowPermissions(): Promise<void> {
    const view = this.view
    this.host.checkDestroyed()
    const context = this.host.currentQueryResult(), executor = this.host.getQueryExecutor()
    if (!context?.hasPendingSavedRowPermissions) return
    if (view.mutating || view.requestState === RequestState.Loading || !executor?.refreshSavedRowPermissions) {
      throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS: 当前不能恢复新增行权限')
    }
    const identity = this.host.refreshIdentity()
    if (this.host.getQueryResultRefreshIdentity() !== identity) {
      throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_STALE: 原查询身份已改变')
    }
    const requestId = this.host.getLoadRequestId()
    this.host.beginSavedRowPermissionRefresh()
    try {
      this.host.updateMutatingState(1)
      const refreshed = await executor.refreshSavedRowPermissions(context)
      this.host.checkDestroyed()
      if (this.host.getQueryResult() !== context || this.host.getQueryExecutor() !== executor || identity !== this.host.refreshIdentity()
        || requestId !== this.host.getLoadRequestId()) {
        throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_STALE: 原查询身份已改变')
      }
      const pending = new Set(context.pendingSavedRowIds ?? [])
      for (const baseline of context.rows) {
        const key = context.rowKey(baseline)
        if (!pending.has(key)) continue
        const accepted = refreshed.rows.find(row => Object.is(refreshed.rowKey(row), key))
        if (!accepted) throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_ROW: 缺少正式新增行')
        const id = view.getPkKey(dataViewRowFromRecord(structuredClone(baseline)))
        if (id === undefined) throw new Error('DATA_VIEW_SAVED_ROW_PERMISSIONS_ROW: 缺少本地身份')
        const current = this.host.getRowById(id)
        if (!current) continue
        const patch: DataRow = {}
        for (const field of new Set([...Object.keys(baseline), ...Object.keys(accepted)])) {
          if (field === '_pk' || view.effectivePkFields.includes(field) || view.computedColumnNames.has(field)) continue
          if (this.host.sameQuerySaveValue(current[field], baseline[field])) patch[field] = accepted[field]
        }
        this.host.applyNativeRowUpdate(id, structuredClone(patch))
        if (this.host.editingRows().hasEditingPatch(id)) {
          this.host.editingRows().setEditingOriginalRow(id, structuredClone(accepted))
        }
        this.host.rebaseQuerySaveDirty(id, accepted)
      }
      this.host.acceptRefreshedQueryResult(refreshed)
      this.host.rebuildColumnMap()
      this.host.emitRowsChanged()
    } finally {
      this.host.endSavedRowPermissionRefresh()
      this.host.trackMutating(-1)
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
    const view = this.view
    this.host.checkDestroyed()
    const executor = this.host.getQueryExecutor(), base = this.host.currentQueryResult()
    const identity = this.host.refreshIdentity(), requestId = this.host.getLoadRequestId()
    const keyField = base?.resultPrimaryKey
    if (!executor?.appendQueryResult || !base || !keyField || (base.resultKind !== undefined && base.resultKind !== 'entity')
      || !view.effectivePkFields.includes(keyField)) {
      throw new Error(`DATA_VIEW_APPEND_UNSUPPORTED: ${view.tableName}@${view.viewId} 当前结果不支持增量装载`)
    }
    const blockers = [
      this.host.isDisposing() ? 'disposing' : '',
      this.host.isResultStale() ? 'stale-result' : '',
      view.requestState !== RequestState.Loaded ? `request:${view.requestState}` : '',
      view.mutating ? 'mutating' : '',
      this.host.isRefreshingSavedRowPermissions() ? 'refreshing-saved-permissions' : '',
      view.hasUnconfirmedSave ? 'unconfirmed-save' : '',
      base.hasPendingSavedRowPermissions === true ? 'pending-saved-permissions' : '',
      this.host.dirtyTracking().pendingCreateIds.size > 0 ? 'pending-create' : '',
      this.host.dirtyTracking().pendingDeleteIds.size > 0 ? 'pending-delete' : '',
      this.host.getQueryResultRefreshIdentity() !== identity ? 'stale-query-identity' : '',
    ].filter(Boolean)
    if (blockers.length > 0) {
      throw new Error(`DATA_VIEW_APPEND_STATE: ${view.tableName}@${view.viewId} 当前状态不能增量装载 (${blockers.join(',')})`)
    }
    if (view.queryConfig.parentResult || view.queryConfig.filterLookups?.length || (view.queryConfig.cacheType && view.queryConfig.cacheType !== 'none')
      || view.dataSet?.getParentCascades(view.tableName, view.viewId).length) {
      throw new Error(`DATA_VIEW_APPEND_UNSUPPORTED: ${view.tableName}@${view.viewId} 父来源、过滤查找、结果缓存或级联视图不支持增量装载`)
    }
    const filter = this.host.parseFilter(options.filter).toJSON()
    this.host.validateRemoteFilterFields(filter)
    const params: QueryParams = {...DataViewQuery.capture(view.queryConfig), filter, allPages: true}
    Object.assign(params, DataViewQuery.capture(params))
    const request = this.host.withScopeFilter(this.host.withViewQueryDefaults(this.host.buildTreeModeParams(params)))
    const assertCurrent = (): void => {
      this.host.checkDestroyed()
      view.dataSet?.formalQueryGuard?.()
      if (this.host.getQueryResult() !== base || this.host.getQueryExecutor() !== executor || this.host.refreshIdentity() !== identity
        || this.host.getLoadRequestId() !== requestId || this.host.isResultStale() || view.hasUnconfirmedSave
        || this.host.dirtyTracking().pendingCreateIds.size > 0 || this.host.dirtyTracking().pendingDeleteIds.size > 0) {
        throw new Error(`DATA_VIEW_APPEND_STALE: ${view.tableName}@${view.viewId} 增量装载期间原查询身份已改变`)
      }
    }
    this.host.trackMutating(1)
    try {
      assertCurrent()
      const addition = await executor.executeQuery(view, request)
      assertCurrent()
      addition.assertIdentity(this.host.queryIdentity())
      if (addition.total !== addition.rows.length) throw new Error('DATA_VIEW_APPEND_INCOMPLETE: 增量查询结果不完整')
      if (view.validateQueryResult) await view.validateQueryResult(addition)
      assertCurrent()
      const merged = executor.appendQueryResult(base, addition)
      merged.assertIdentity(this.host.queryIdentity())
      if (merged.resultPrimaryKey !== keyField) throw new Error('DATA_VIEW_APPEND_IDENTITY: 合并结果主键已改变')
      const byKey = new Map<string, DataViewQueryRow>()
      for (const row of merged.rows) {
        const key = String(merged.rowKey(row) ?? '')
        if (!key || byKey.has(key)) throw new Error('DATA_VIEW_APPEND_IDENTITY: 合并结果行身份缺失或重复')
        byKey.set(key, row)
      }
      const originals = new WeakMap<DataRow, DataViewQueryRow>(), existing = new Set<string>()
      for (const row of view.rows) {
        const id = view.getPkKey(row)
        if (id !== undefined) existing.add(String(id))
        const previous = this.host.getQueryOriginalRow(row)
        if (previous === undefined) continue
        const next = byKey.get(String(base.rowKey(previous) ?? ''))
        if (!next) throw new Error('DATA_VIEW_APPEND_IDENTITY: 合并结果缺少原查询行')
        originals.set(row, next)
      }
      const appended: DataRow[] = []
      for (const row of merged.rows.slice(base.rows.length)) {
        const clone = cloneQueryRow(row)
        const id = view.getPkKey(clone)
        if (id === undefined || existing.has(String(id))) throw new Error('DATA_VIEW_APPEND_IDENTITY: 增量行与当前视图行身份冲突')
        existing.add(String(id))
        originals.set(clone, row)
        appended.push(clone)
      }
      this.host.acceptAppendedQueryResult(merged, originals)
      this.host.rebuildColumnMap()
      this.host.appendRows(appended, merged.total)
      this.host.syncTreeManagerFromRows()
      return appended
    } finally {
      this.host.trackMutating(-1)
    }
  }
}
