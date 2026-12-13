/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-host
 * 职责：声明查询保存委托从单个 DataView 取得所需入口的窄宿主合同。
 * 边界：只暴露具名读取入口与逐项写入入口；不暴露 `#private` 字段本身，也不提供通用 setter。
 * AI用途：确认保存流程能读取哪些原查询证据、能通过哪些入口更新视图。
 */

import type { DataView } from '../../data-view/data-view'
import type { DataTable } from '../../data-table'
import type { DataSet } from '../../dataset/dataset'
import type { DataValidator } from '../../validation/validation'
import type { DataViewFieldAccess } from '../../data-view/data-view-field-access'
import type {
  DataViewChildCreateProof, DataViewQueryExecutor, DataViewQueryIdentity, DataViewQueryResult,
} from '../../data-view/data-view-query-save-types'
import type { CrudResult, DataColumn, DataRow, DataViewQueryContext, ViewMetadata } from '../../types'
import type { DataViewFilterTree } from '../../query/filter/data-view-filter-contract'
import type { DirtyTrackingDelegate } from '../crud/dirty-tracking-delegate'
import type { EditingRowsDelegate } from '../editing/editing-rows-delegate'

/**
 * 查询保存宿主：由 DataView 的懒 getter 以闭包对象构造，每个视图一份。
 * 读取共享私有状态（查询 owner、结果、新增身份登记）只经具名 getter；
 * 写入共享私有状态各只有一个窄方法：acceptReceiptContext、forgetExplicitNewRowId、forgetChildCreateParent、
 * setCurrentRowId、setSelectedRowIds、setTotal。其余写入沿 DataView 既有公开/私有入口（行变更、编辑态、脏追踪）。
 */
export type QuerySaveHost = Readonly<{
  /** 视图自身；仅作跨视图保存批次中的身份与回调实参，委托不读取其私有状态。 */
  readonly getView: () => DataView
  readonly getTableName: () => string
  readonly getViewId: () => string
  /** 对应 DataView.destroyed（含正在释放）。 */
  readonly isDestroyed: () => boolean
  readonly logError: (message: string) => void
  readonly assertResultWritable: () => void

  readonly getMutating: () => boolean
  readonly getMutatingCount: () => number
  readonly getMutatingError: () => Error | null
  readonly trackMutating: (delta: 1 | -1, error?: Error | null) => void
  /** 已核原待确认捕获后登记忙碌。只读核验无须原结果可写。 */
  readonly startPendingSaveVerification: () => void

  /** 读取 `#queryExecutor`。 */
  readonly getQueryExecutor: () => DataViewQueryExecutor | undefined
  /** 读取 `#queryResult` 原值，不做身份复核。 */
  readonly getQueryResult: () => DataViewQueryResult | undefined
  readonly getQueryResultRefreshIdentity: () => string | undefined
  readonly getRefreshIdentity: () => string
  readonly isResultStale: () => boolean
  /** 复核身份后的当前结果；已销毁或身份不一致时抛错。 */
  readonly currentQueryResult: () => DataViewQueryResult | undefined
  readonly queryIdentity: () => DataViewQueryIdentity
  /** 读取 `#refreshingSavedRowPermissions`。 */
  readonly isRefreshingSavedRowPermissions: () => boolean
  /** 读取 `#explicitNewRowIds`。 */
  readonly hasExplicitNewRowId: (id: string | number) => boolean
  /** 读取 `#childCreateParents`。 */
  readonly getChildCreateParent: (id: string | number) => DataViewChildCreateProof | undefined

  /** 写入 `#queryResult`：仅用于接纳保存回执携带的新结果。 */
  readonly acceptReceiptContext: (context: DataViewQueryResult) => void
  /** 写入 `#explicitNewRowIds`：回执接纳后释放该新增行的显式身份登记。 */
  readonly forgetExplicitNewRowId: (id: string | number) => void
  /** 写入 `#childCreateParents`：回执接纳后释放该新增行的父身份证明。 */
  readonly forgetChildCreateParent: (id: string | number) => void
  /** 写入当前行标识：新增行被正式身份替换后重指向。 */
  readonly setCurrentRowId: (id: string | number | null) => void
  /** 写入选中行标识：新增行被正式身份替换后重指向。 */
  readonly setSelectedRowIds: (ids: Array<string | number>) => void
  /** 写入总数：接纳回执携带的新总数。 */
  readonly setTotal: (total: number) => void

  readonly getDataTable: () => DataTable | null
  /** 对应 DataView.dataSet：已销毁或未关联 DataTable 时抛错。 */
  readonly getDataSet: () => DataSet | undefined
  /** 对应 DataView.validator：已销毁或未关联 DataTable 时抛错。 */
  readonly getValidator: () => DataValidator | undefined
  readonly getQueryContext: () => DataViewQueryContext
  readonly getQueryConfig: () => NonNullable<ViewMetadata['queryConfig']>
  readonly getNewRowFields: () => readonly string[] | undefined
  readonly getAllowDelete: () => boolean
  readonly getScopeFilter: () => DataViewFilterTree | undefined
  readonly getFilterExpression: () => DataViewFilterTree | undefined
  readonly getPrimaryKey: () => string
  readonly getEffectivePkFields: () => string[]
  readonly getComputedColumnNames: () => ReadonlySet<string>
  readonly getColumns: () => readonly DataColumn[]
  readonly getRows: () => DataRow[]
  readonly getRowById: (id: string | number) => DataRow | null
  readonly getPkKey: (row: DataRow) => string | number | undefined
  readonly getCurrentRowId: () => string | number | null
  readonly getSelectedRowIds: () => Array<string | number>
  readonly fieldAccess: (row: DataRow | null, field: string) => DataViewFieldAccess
  readonly stripComputedColumns: (data: Partial<DataRow>) => Partial<DataRow>
  readonly applyComputedColumns: (rows: DataRow[]) => void
  readonly queryNewRowColumn: (context: DataViewQueryResult, field: string) => DataColumn | undefined
  readonly preflightNewRowFields: (context: DataViewQueryResult, data: Partial<DataRow>, parentKey?: unknown) => void

  readonly dirtyTracking: () => DirtyTrackingDelegate
  readonly editingRows: () => EditingRowsDelegate
  readonly updateEditingValue: (id: string | number, field: string, value: unknown) => DataRow
  readonly editRowById: (id: string | number, data: Partial<DataRow>) => Promise<boolean | CrudResult<DataRow>>
  readonly updateRowById: (id: string | number, data: Partial<DataRow>) => boolean
  readonly deleteRowById: (id: string | number) => boolean
  readonly appendRow: (row: DataRow) => void
  readonly rebuildColumnMap: () => void
  readonly emitRowsChanged: () => void
}>
