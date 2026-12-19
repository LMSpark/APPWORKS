/**
 * @module app:views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-action
 * 职责：目录页单次操作的统一包装：忙碌互斥、操作代次校验、错误与成功提示、完成后使 revision 失效。
 * 边界：只包装调用方传入的操作；不决定保存语义、不重试、不吞掉迟到结果之外的错误；换空间或换库后丢弃旧操作的提示。
 * AI用途：按钮点击无反应（忙碌/未就绪）、成功提示不出现或错误提示串到新目录时从这里入手。
 */
import type {TableAndViewState} from './use-table-and-view-state'

/** 操作包装输入：共享页面状态。 */
export type TableAndViewActionOptions = Readonly<{
  /** 数据库目录与当前编辑目标共享的页面状态。 */
  state: TableAndViewState
}>

/** 创建操作包装簇。 */
export function useTableAndViewAction(options: TableAndViewActionOptions) {
  const {dataSet, dbView, busy, actionError, message, revision, generations} = options.state
  async function act(operation: () => void | Promise<void>, success = ''): Promise<void> {
    const ds = dataSet.value
    const db = dbView.value
    if (!ds || !db || busy.value) return
    const action = ++generations.action
    const current = () => dataSet.value === ds && dbView.value === db && action === generations.action
    busy.value = true; actionError.value = ''; message.value = ''
    try {await operation(); if (current()) message.value = success}
    catch (cause) {if (current()) actionError.value = cause instanceof Error ? cause.message : String(cause)}
    finally {if (current()) {busy.value = false; revision.value++}}
  }
  return {
    /** 按操作类型调用当前工作区的动作。 */
    act}
}

/** 操作包装簇的返回形状。 */
export type TableAndViewAction = ReturnType<typeof useTableAndViewAction>
