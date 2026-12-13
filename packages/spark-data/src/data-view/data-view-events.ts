/**
 * @module @spark-appworks/spark-data:data-view/data-view-events
 * 职责：声明视图行集、选择、编辑及请求变化的事件载荷。
 * 边界：通知只表明本次视图状态发生变化，不能据此确认远端提交。
 * AI用途：选择与组件关注状态匹配的事件及其回调参数。
 */
import type { DataRow, DataViewEditingFieldChangeEvent, RequestState } from '../types'
import type { CrudLifecycleEvent } from '../strategies/crud/types'

/** DataView 事件映射 */
export type DataViewEventMap = Record<string, unknown[]> & {
  /** 移除订阅前通知释放，此时视图已不可再查询。 */
  disposing: []
  /** 当前行变化 */
    currentRowChanged: [currentRow: DataRow | null, originatorId?: string]
    /** 选中行变化 */
    selectedRowsChanged: [selectedRows: DataRow[], originatorId?: string]
    /** 行数据批量变化（防抖 16ms） */
    rowsChanged: []
    /** 编辑态字段变化 */
    editingFieldChanged: [event: DataViewEditingFieldChangeEvent]
    /** 编辑态 patch 集合变化 */
    editingChanged: []
    /** 显式取消编辑；undefined 表示全部行 */
    editingDiscarded: [ids: ReadonlyArray<string | number> | undefined]
    /** 数据已清空 */
    cleared: []
    /** 视图配置变化（分页、排序、过滤、主键、树、聚合等） */
    configChanged: []
    /** 请求状态变化（Idle→Loading→Loaded/Failed） */
    requestStateChanged: [requestState: RequestState]
    /** 查询结果已接纳并完成计算/自动指针；不包含初始灌入、普通编辑、失败或过期响应。 */
    requestCompleted: []
    /** CRUD 变更状态变化 */
    mutatingChanged: [mutating: boolean]
    /** aggregateResult 已重算 */
    summaryChanged: []
    /** selectionAggregateResult 已单独重算（仅选中行变更时触发，数据变更走 summaryChanged） */
    selectionSummaryChanged: []
    /** CRUD 提交前事件——业务脚本可调用 event.cancel() 取消操作 */
    'crud:before': [CrudLifecycleEvent]
    /** CRUD 提交后事件——业务脚本可根据 result 执行联动 */
    'crud:after': [CrudLifecycleEvent]}