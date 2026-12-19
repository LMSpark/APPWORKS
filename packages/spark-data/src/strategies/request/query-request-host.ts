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
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult | undefined
  /** 定位本次刷新所对应的查询范围。 */
  refreshIdentity: string | undefined
  /** 识别本次结果使用的计算上下文。 */
  computedToken: object | undefined
  /** 装入新结果前保留的原始行集。 */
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
  /** 核对视图生命周期，实例已释放则中止。 */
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
  /** 更新视图请求的执行状态。 */
  readonly setRequestState: (state: RequestState) => void
  /** 向订阅方发布请求结束通知。 */
  readonly emitRequestCompleted: () => void
  /** 对应 `_dirtyTrackingDelegate?.hasPendingChanges()`：委托未创建时为 undefined，不为此装配委托。 */
  readonly hasPendingTrackedChanges: () => boolean | undefined
  /** 读取 `#queryExecutor`。 */
  readonly getQueryExecutor: () => DataViewQueryExecutor | undefined
  /** 读取 `#parentResultGuard`。 */
  readonly getParentResultGuard: () => (() => void) | undefined
  /** 写入 `#parentResultGuard`：安装本次结果的守卫，或在摄取失败时恢复原守卫。 */
  readonly replaceParentResultGuard: (guard: (() => void) | undefined) => void
  /** 定位本次查询的模型与执行上下文。 */
  readonly queryIdentity: () => DataViewQueryIdentity
  /** 标记请求已被新输入取代，阻止旧结果生效。 */
  readonly createRequestSupersededResult: <T = unknown>() => CrudResult<T>
  /** 保存尚在编辑的行及其补丁。 */
  readonly editingRows: () => EditingRowsDelegate
  /** 当前查询范围内尚待处理的新增行。 */
  readonly newRows: () => NewRowDelegate
  /** 将查询诊断信息交给宿主记录。 */
  readonly logDebug: (message: string) => void
  /** 向宿主记录本次处理异常。 */
  readonly logError: (message: string) => void
  /** 通知视图配置已变化。 */
  readonly emitConfigChanged: () => void
  /** 判断是否需要对静态本地记录筛选。 */
  readonly shouldApplyStaticLocalFilter: () => boolean
  /** 判断当前条件能否直接同步匹配。 */
  readonly shouldApplySynchronousLocalFilter: () => boolean
  /** 在条件变化后同步静态筛选结果。 */
  readonly syncStaticLocalFilterRows: () => void
  /** 比较两次筛选表达式是否等价。 */
  readonly isSameFilterExpression: (left: DataViewFilterTree | undefined, right: DataViewFilterTree | undefined) => boolean
  /** 按当前级联输入限定匹配的行。 */
  readonly filterCascadeRows: (filter: DataViewFilterTree | undefined) => DataRow[]
  /** 按声明加载带有子级的树结果。 */
  readonly fetchNestedTree: TreeDelegate['fetchNestedTree']
  /** 合并查询范围与当前视图的筛选条件。 */
  readonly mergeRemoteFilters: (cascade: DataViewFilterTree | undefined, user: DataViewFilterTree | undefined) => DataViewFilterTree | undefined
  /** 对应 selectionDelegate.applyAutoFirst。 */
  readonly applyAutoFirst: () => void
  /** 对应 cascadeDelegate.applyInputs。 */
  readonly applyCascadeInputs: () => boolean
  /** 按列声明更新行内计算值。 */
  readonly applyComputedColumns: (rows: DataRow[]) => void
  /** 从当前行集同步树管理器。 */
  readonly syncTreeManagerFromRows: () => void
  /** 按当前列定义重建查找索引。 */
  readonly rebuildColumnMap: () => void
  /** 核对结果包含定位行所需的主键列。 */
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
  /** 合并表查询参数和视图默认值。 */
  readonly withViewQueryDefaults: (params: QueryParams) => QueryParams
  /** 将当前执行范围纳入查询过滤。 */
  readonly withScopeFilter: (params: QueryParams) => QueryParams
  /** 对应 crudDelegate.list。 */
  readonly crudList: (params: QueryParams) => Promise<CrudResult>
  /** 对应 crudDelegate.retrieveRecord。 */
  readonly crudRetrieveRecord: (pk: Record<string, unknown>) => Promise<CrudResult<DataRow>>
  /** 对应 getRowById（DataView 内私有）。 */
  readonly getRowById: (id: string | number) => DataRow | null
  /** 把回读的目标行同步到当前视图。 */
  readonly syncRetrievedRow: (row: DataRow, options?: RetrieveRecordOptions, fallbackId?: string | number) => void
  /** 对应 requestData 公开方法。 */
  readonly requestData: () => Promise<void>
  /** 对应 runRequestData（DataView 内私有转发）。 */
  readonly runRequestData: () => Promise<number>
  /** 读取另一视图（父视图）正在进行的 requestData，用于级联等待；不修改它。 */
  readonly pendingRequestOf: (view: DataView) => Promise<number> | null
}>
