/**
 * @module @spark-appworks/spark-data:data-set-command/data-set-command-status
 * 职责：将命令前置、提交和回读结果映射为可展示状态。
 * 边界：命令已提交不代表下游已读到结果，状态推导不派发请求。
 * AI用途：区分提交失败、待核验和回读异常。
 */
import type {DataView} from '../data-view/data-view'

/** 当前定义命令的前置、提交与回读状态。调用方可附加自身的交付阶段。 */
export type DataSetCommandStatus = 'idle' | 'previewing' | 'ready' | 'saving' | 'unknown' | 'readback' | 'different'

/** 待发送命令先服从原视图的待确认保存。其他阶段保留调用方已取得的结论。 */
export function resolveDataSetCommandStatus<Status extends string>(
  status: Status,
  views: ReadonlyArray<Pick<DataView, 'hasUnconfirmedSave'>>,
): Status | 'unknown' {
  return (status === 'ready' || status === 'staged') && views.some(view => view.hasUnconfirmedSave)
    ? 'unknown'
    : status
}
