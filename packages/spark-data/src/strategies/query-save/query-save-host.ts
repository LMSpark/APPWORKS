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
  /** 读取所属表在数据空间内的名称。 */
  readonly getTableName: () => string
  /** 取得当前表内的视图标识。 */
  readonly getViewId: () => string
  /** 对应 DataView.destroyed（含正在释放）。 */
  readonly isDestroyed: () => boolean
  /** 向宿主记录本次处理异常。 */
  readonly logError: (message: string) => void
  /** 在编辑前确认结果仍有效且可写。 */
  readonly assertResultWritable: () => void

  /** 读取视图是否仍有在途写入。 */
  readonly getMutating: () => boolean
  /** 取得尚未结束的写操作数量。 */
  readonly getMutatingCount: () => number
  /** 读取写入期间记录的异常。 */
  readonly getMutatingError: () => Error | null
  /** 跟踪写入开始与结束，维护在途状态。 */
  readonly trackMutating: (delta: 1 | -1, error?: Error | null) => void
  /** 已核原待确认捕获后登记忙碌。只读核验无须原结果可写。 */
  readonly startPendingSaveVerification: () => void

  /** 读取 `#queryExecutor`。 */
  readonly getQueryExecutor: () => DataViewQueryExecutor | undefined
  /** 读取 `#queryResult` 原值，不做身份复核。 */
  readonly getQueryResult: () => DataViewQueryResult | undefined
  /** 取得结果生成时采用的刷新身份。 */
  readonly getQueryResultRefreshIdentity: () => string | undefined
  /** 取得当前刷新范围的身份。 */
  readonly getRefreshIdentity: () => string
  /** 判断已有结果是否仍适用于当前输入。 */
  readonly isResultStale: () => boolean
  /** 复核身份后的当前结果；已销毁或身份不一致时抛错。 */
  readonly currentQueryResult: () => DataViewQueryResult | undefined
  /** 定位本次查询的模型与执行上下文。 */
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

  /** 取得视图所属的表实例。 */
  readonly getDataTable: () => DataTable | null
  /** 对应 DataView.dataSet：已销毁或未关联 DataTable 时抛错。 */
  readonly getDataSet: () => DataSet | undefined
  /** 对应 DataView.validator：已销毁或未关联 DataTable 时抛错。 */
  readonly getValidator: () => DataValidator | undefined
  /** 获取当前查询的身份与运行上下文。 */
  readonly getQueryContext: () => DataViewQueryContext
  /** 读取本次视图采用的查询声明。 */
  readonly getQueryConfig: () => NonNullable<ViewMetadata['queryConfig']>
  /** 取得允许用于准备新行的字段。 */
  readonly getNewRowFields: () => readonly string[] | undefined
  /** 读取目标的删除许可。 */
  readonly getAllowDelete: () => boolean
  /** 获取执行范围施加的过滤条件。 */
  readonly getScopeFilter: () => DataViewFilterTree | undefined
  /** 读取视图用户筛选表达式。 */
  readonly getFilterExpression: () => DataViewFilterTree | undefined
  /** 取得表的主键定义。 */
  readonly getPrimaryKey: () => string
  /** 取得本次实际用于构造行键的字段序列。 */
  readonly getEffectivePkFields: () => string[]
  /** 列出由计算产生的列名。 */
  readonly getComputedColumnNames: () => ReadonlySet<string>
  /** 读取当前模型的列定义。 */
  readonly getColumns: () => readonly DataColumn[]
  /** 取得当前视图已装载的记录。 */
  readonly getRows: () => DataRow[]
  /** 按原行键在当前结果内定位记录。 */
  readonly getRowById: (id: string | number) => DataRow | null
  /** 按有效主键定义提取记录键。 */
  readonly getPkKey: (row: DataRow) => string | number | undefined
  /** 读取当前行指针对应的键。 */
  readonly getCurrentRowId: () => string | number | null
  /** 读取已选记录的行键集合。 */
  readonly getSelectedRowIds: () => Array<string | number>
  /** 读取当前查询对指定行和字段的访问约束。 */
  readonly fieldAccess: (row: DataRow | null, field: string) => DataViewFieldAccess
  /** 从提交内容中排除计算列。 */
  readonly stripComputedColumns: (data: Partial<DataRow>) => Partial<DataRow>
  /** 按列声明更新行内计算值。 */
  readonly applyComputedColumns: (rows: DataRow[]) => void
  /** 查找新增行所适用的字段声明。 */
  readonly queryNewRowColumn: (context: DataViewQueryResult, field: string) => DataColumn | undefined
  /** 写入前核验新行各字段的输入约束。 */
  readonly preflightNewRowFields: (context: DataViewQueryResult, data: Partial<DataRow>, parentKey?: unknown) => void

  /** 跟踪基线与当前修改间的差异。 */
  readonly dirtyTracking: () => DirtyTrackingDelegate
  /** 保存尚在编辑的行及其补丁。 */
  readonly editingRows: () => EditingRowsDelegate
  /** 更新本地编辑补丁中的单个值。 */
  readonly updateEditingValue: (id: string | number, field: string, value: unknown) => DataRow
  /** 按行键进入目标记录的编辑过程。 */
  readonly editRowById: (id: string | number, data: Partial<DataRow>) => Promise<boolean | CrudResult<DataRow>>
  /** 按行键应用本次字段变更。 */
  readonly updateRowById: (id: string | number, data: Partial<DataRow>) => boolean
  /** 按行键移除目标记录。 */
  readonly deleteRowById: (id: string | number) => boolean
  /** 向当前结果追加一行。 */
  readonly appendRow: (row: DataRow) => void
  /** 按当前列定义重建查找索引。 */
  readonly rebuildColumnMap: () => void
  /** 通知订阅方当前行集已变化。 */
  readonly emitRowsChanged: () => void
}>
