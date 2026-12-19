/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-subscription-host
 * 职责：声明视图订阅委托从单个 DataSet 取得所需入口的窄宿主合同。
 * 边界：只读暴露当前 `tables`；不提供任何写入入口。
 * AI用途：确认订阅委托通过哪些数据集入口找到需要监听的视图。
 */

import type { DataTable } from '../../data-table'

/** 视图订阅宿主：由 DataSet 的懒 getter 以闭包对象构造；`tables` 会被整体替换，故每次调用即时读取。 */
export type DataSetSubscriptionHost = Readonly<{
  /** 列出当前空间中的表实例。 */
  readonly getTables: () => Record<string, DataTable>
}>
