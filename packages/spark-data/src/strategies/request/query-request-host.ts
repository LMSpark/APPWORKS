/**
 * @module @spark-appworks/spark-data:strategies/request/query-request-host
 * 职责：声明请求执行、结果摄取与刷新调度委托从单个 DataView 取得所需入口的窄宿主合同。
 * 边界：只暴露具名读取入口与逐项窄写入入口；不暴露 `#private` 字段本身，也不提供通用 setter。
 * AI用途：确认请求委托可读取的视图状态和允许更新的结果入口。
 */

import type { DataView } from '../../data-view/data-view'
import type { DataViewServerRowsPayload } from '../../data-view/data-view-public-types'
import type { DataTable } from '../../data-table'
import type {
  DataViewQueryExecutor, DataViewQueryIdentity, DataViewQueryResult, DataViewQueryRow,
} from '../../data-view/data-view-query-save-types'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import type { TreeDelegate } from '../tree/tree-delegate'
import type { CrudResult, DataRow, QueryParams, RequestState, RetrieveRecordOptions } from '../../types'
import type { EditingRowsDelegate } from '../editing/editing-rows-delegate'
import type { NewRowDelegate } from '../query/new-row-delegate'

/** 接纳新查询结果之前的状态备忘：仅供摄取失败时原样恢复，委托不读取其中的值。 */
export type QueryResultIngestBaseline = Readonly<{
  context: DataViewQueryResult | undefined
  refreshIdentity: string | undefined
  computedToken: object | undefined
  originalRows: WeakMap<DataRow, DataViewQueryRow>
}>

/**
 * 请求宿主：由 DataView 的懒 getter 以闭包对象构造，每个视图一份。
 * 共享私有状态（查询 owner、结果、父结果守卫、结果过期标志、请求代次）只经具名 getter 读取；
 * 写入共享私有状态各只有一个窄方法：
 * - `#queryResult`/`#queryResultRefreshIdentity`/`#computedQueryToken`/`#queryOriginalRows`/`#ingestingQueryResult`：
 *   installQueryResult、restoreQueryResult、finishQueryResultIngest、clearQueryResult；
 * - `#parentResultGuard`：replaceParentResultGuard；
 * - `currentLoadRequestId`：advanceLoadRequestId；`_resultStale`：markResultStale。
 * 经 `this.` 调用 DataView 公开成员之处（loadFromServer、requestData、updateFromServer、hasUnconfirmedSave 等），委托一律经 getView() 回到同一公开成员，
 * 保证外部对这些成员的替换与监视仍然生效。
 */
export type QueryRequestHost = Readonly<{
  /** 视图自身；委托只经它访问公开成员，不读取其私有状态。 */
  readonly getView: () => DataView
  readonly checkDestroyed: () => void
  /** 对应 `_isDisposing`。 */
  readonly isDisposing: () => boolean
  /** 对应 `_isDestroyed` 原始标志（不含正在释放）。 */
  readonly isDestroyedFlag: () => boolean
  /** 对应 `#refreshingSavedRowPermissions`。 */
  readonly isRefreshingSavedRowPermissions: () => boolean
  /** 对应 `_dataTable` 原始引用（不经 dataTable 公开 getter）。 */
  readonly getDataTable: () => DataTable | null
  /** 对应 `filterRevision`。 */
  readonly getFilterRevision: () => number
  /** 对应 `currentLoadRequestId`。 */
  readonly getLoadRequestId: () => number
  /** `++currentLoadRequestId`，返回自增后的代次。 */
  readonly advanceLoadRequestId: () => number
  /** `_resultStale = true`。 */
  readonly markResultStale: () => void
  readonly setRequestState: (state: RequestState) => void
  readonly emitRequestCompleted: () => void
  /** 对应 `_dirtyTrackingDelegate?.hasPendingChanges()`：委托未创建时为 undefined，不为此装配委托。 */
  readonly hasPendingTrackedChanges: () => boolean | undefined
  /** 读取 `#queryExecutor`。 */
  readonly getQueryExecutor: () => DataViewQueryExecutor | undefined
  /** 读取 `#parentResultGuard`。 */
  readonly getParentResultGuard: () => (() => void) | undefined
  /** 写入 `#parentResultGuard`：安装本次结果的守卫，或在摄取失败时恢复原守卫。 */
  readonly replaceParentResultGuard: (guard: (() => void) | undefined) => void
  readonly queryIdentity: () => DataViewQueryIdentity
  readonly createRequestSupersededResult: <T = unknown>() => CrudResult<T>
  readonly editingRows: () => EditingRowsDelegate
  readonly newRows: () => NewRowDelegate
  readonly logDebug: (message: string) => void
  readonly logError: (message: string) => void
  readonly emitConfigChanged: () => void
  readonly shouldApplyStaticLocalFilter: () => boolean
  readonly shouldApplySynchronousLocalFilter: () => boolean
  readonly syncStaticLocalFilterRows: () => void
  readonly isSameFilterExpression: (left: DataViewFilterTree | undefined, right: DataViewFilterTree | undefined) => boolean
  readonly filterCascadeRows: (filter: DataViewFilterTree | undefined) => DataRow[]
  readonly fetchNestedTree: TreeDelegate['fetchNestedTree']
  readonly mergeRemoteFilters: (cascade: DataViewFilterTree | undefined, user: DataViewFilterTree | undefined) => DataViewFilterTree | undefined
  /** 对应 selectionDelegate.applyAutoFirst。 */
  readonly applyAutoFirst: () => void
  /** 对应 cascadeDelegate.applyInputs。 */
  readonly applyCascadeInputs: () => boolean
  readonly applyComputedColumns: (rows: DataRow[]) => void
  readonly syncTreeManagerFromRows: () => void
  readonly rebuildColumnMap: () => void
  readonly ensurePrimaryKeyColumn: () => void
  /** `#queryResult = undefined`：父视图无选中行时的空结果路径。 */
  readonly clearQueryResult: () => void
  /** 捕获 `#queryResult` 等四个字段的当前值，供摄取失败时恢复。 */
  readonly captureQueryResultBaseline: () => QueryResultIngestBaseline
  /** 依次接纳结果、刷新身份、列映射、主键列、计算令牌与原行登记，并标记摄取中。 */
  readonly installQueryResult: (input: Readonly<{
    context: DataViewQueryResult
    refreshIdentity: string
    originalRows: WeakMap<DataRow, DataViewQueryRow>
  }>) => void
  /** 摄取失败：按备忘恢复结果、刷新身份、列映射、主键列、计算令牌与原行登记。 */
  readonly restoreQueryResult: (baseline: QueryResultIngestBaseline) => void
  /** `#ingestingQueryResult = false`。 */
  readonly finishQueryResultIngest: () => void
  /** 仅在正式原查询已校验并装入全部保留草稿时发布行。 */
  readonly publishRebasedServerRows: (data: DataViewServerRowsPayload) => void
  readonly withViewQueryDefaults: (params: QueryParams) => QueryParams
  readonly withScopeFilter: (params: QueryParams) => QueryParams
  /** 对应 crudDelegate.list。 */
  readonly crudList: (params: QueryParams) => Promise<CrudResult>
  /** 对应 crudDelegate.retrieveRecord。 */
  readonly crudRetrieveRecord: (pk: Record<string, unknown>) => Promise<CrudResult<DataRow>>
  /** 对应 getRowById（DataView 内私有）。 */
  readonly getRowById: (id: string | number) => DataRow | null
  readonly syncRetrievedRow: (row: DataRow, options?: RetrieveRecordOptions, fallbackId?: string | number) => void
  /** 对应 requestData 公开方法。 */
  readonly requestData: () => Promise<void>
  /** 对应 runRequestData（DataView 内私有转发）。 */
  readonly runRequestData: () => Promise<number>
  /** 读取另一视图（父视图）正在进行的 requestData，用于级联等待；不修改它。 */
  readonly pendingRequestOf: (view: DataView) => Promise<number> | null
}>
