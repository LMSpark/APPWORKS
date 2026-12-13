/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-subscription-delegate
 * 职责：DataSet 级别的视图事件订阅（`onAnyViewChange`、`on('loadSuccess'|'loadError')`）及其对动态新建视图、视图销毁、整体替换定义的追踪。
 * 边界：只登记与释放订阅，不创建视图、不读写视图数据；活跃订阅登记为本委托的真私有字段，仅经下列窄方法读写。
 * AI用途：检查新建和移除视图时数据集事件监听如何跟随变化。
 */

import type { DataRow, ViewChangeHandlers } from '../../types'
import { RequestState } from '../../types'
import type { DataView } from '../../data-view/data-view'
import type { DataSetSubscriptionHost } from './dataset-subscription-host'

/** onAnyViewChange 的一次活跃订阅：处理器与每个视图的清理函数。 */
type DataSetViewSubscription = {
  handlers: ViewChangeHandlers
  unsubs: Map<DataView, Array<() => void>>
}

/** on('loadSuccess'|'loadError') 的一次活跃订阅。 */
type DataSetLoadSubscription = {
  event: 'loadSuccess' | 'loadError'
  handler: (payload: { tableName: string; viewId: string; error?: Error }) => void
  unsubs: Map<DataView, Array<() => void>>
}

/** 单 DataSet 视图订阅委托。 */
export class DataSetSubscriptionDelegate {
  /**
   * 活跃的 onAnyViewChange 订阅（handler + 每个视图的清理函数）。
   * 当 DataTable.getOrCreateView() 创建新视图时，subscribeNewView 自动为所有活跃订阅追加监听。
   */
  readonly #activeViewSubs: DataSetViewSubscription[] = []
  /** 活跃的 on('loadSuccess'|'loadError') 订阅追踪。 */
  readonly #activeOnSubs: DataSetLoadSubscription[] = []

  /** @param host 本 DataSet 的窄宿主。 */
  constructor(private readonly host: DataSetSubscriptionHost) {}

  /** 订阅数据集级别的加载事件（覆盖所有已注册表的所有视图）；返回取消订阅函数。 */
  on(
    event: 'loadSuccess' | 'loadError',
    handler: (payload: { tableName: string; viewId: string; error?: Error }) => void
  ): () => void {
    const entry: DataSetLoadSubscription = { event, handler, unsubs: new Map() }
    this.#activeOnSubs.push(entry)

    // 订阅当前已存在的所有视图
    for (const table of Object.values(this.host.getTables())) {
      table.forEachView(view => this.subscribeOnView(entry, view))
    }

    return () => {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
      const idx = this.#activeOnSubs.indexOf(entry)
      if (idx >= 0) this.#activeOnSubs.splice(idx, 1)
    }
  }

  /** 订阅此 DataSet 内任意视图的状态变化；后续动态创建的视图也会被订阅。 */
  onAnyViewChange(handlers: ViewChangeHandlers): () => void {
    const entry: DataSetViewSubscription = { handlers, unsubs: new Map() }
    this.#activeViewSubs.push(entry)

    // 订阅当前已存在的所有视图
    for (const table of Object.values(this.host.getTables())) {
      table.forEachView(view => this.subscribeViewChange(entry, view))
    }

    return () => {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
      const idx = this.#activeViewSubs.indexOf(entry)
      if (idx >= 0) this.#activeViewSubs.splice(idx, 1)
    }
  }

  /** 为单个视图订阅独立事件（onAnyViewChange 用）。 */
  private subscribeViewChange(entry: DataSetViewSubscription, view: DataView): void {
    if (view.isDestroyed() || entry.unsubs.has(view)) return
    const unsubs: Array<() => void> = []
    entry.unsubs.set(view, unsubs)
    const tn = view.tableName
    const vid = view.viewId
    const h = entry.handlers

    if (h.currentRowChanged !== undefined) {
      const fn = (currentRow: DataRow | null, originatorId?: string) => h.currentRowChanged?.(tn, vid, currentRow, originatorId)
      view.events.on('currentRowChanged', fn)
      unsubs.push(() => view.events.off('currentRowChanged', fn))
    }
    if (h.selectedRowsChanged !== undefined) {
      const fn = (selectedRows: DataRow[], originatorId?: string) => h.selectedRowsChanged?.(tn, vid, selectedRows, originatorId)
      view.events.on('selectedRowsChanged', fn)
      unsubs.push(() => view.events.off('selectedRowsChanged', fn))
    }
    if (h.rowsChanged !== undefined) {
      const fn = () => h.rowsChanged?.(tn, vid)
      view.events.on('rowsChanged', fn)
      unsubs.push(() => view.events.off('rowsChanged', fn))
    }
    if (h.editingFieldChanged !== undefined) {
      const fn = (event: Parameters<NonNullable<ViewChangeHandlers['editingFieldChanged']>>[2]) => h.editingFieldChanged?.(tn, vid, event)
      view.events.on('editingFieldChanged', fn)
      unsubs.push(() => view.events.off('editingFieldChanged', fn))
    }
    if (h.editingChanged !== undefined) {
      const fn = () => h.editingChanged?.(tn, vid)
      view.events.on('editingChanged', fn)
      unsubs.push(() => view.events.off('editingChanged', fn))
    }
    if (h.editingDiscarded !== undefined) {
      const fn = (ids: ReadonlyArray<string | number> | undefined) => h.editingDiscarded?.(tn, vid, ids)
      view.events.on('editingDiscarded', fn)
      unsubs.push(() => view.events.off('editingDiscarded', fn))
    }
    if (h.cleared !== undefined) {
      const fn = () => h.cleared?.(tn, vid)
      view.events.on('cleared', fn)
      unsubs.push(() => view.events.off('cleared', fn))
    }
    if (h.configChanged !== undefined) {
      const fn = () => h.configChanged?.(tn, vid)
      view.events.on('configChanged', fn)
      unsubs.push(() => view.events.off('configChanged', fn))
    }
    if (h.requestStateChanged !== undefined) {
      const fn = (requestState: RequestState) => h.requestStateChanged?.(tn, vid, requestState)
      view.events.on('requestStateChanged', fn)
      unsubs.push(() => view.events.off('requestStateChanged', fn))
    }
    if (h.requestCompleted !== undefined) {
      const fn = () => h.requestCompleted?.(tn, vid)
      view.events.on('requestCompleted', fn)
      unsubs.push(() => view.events.off('requestCompleted', fn))
    }
    if (h.mutatingChanged !== undefined) {
      const fn = (mutating: boolean) => h.mutatingChanged?.(tn, vid, mutating)
      view.events.on('mutatingChanged', fn)
      unsubs.push(() => view.events.off('mutatingChanged', fn))
    }
    if (h.summaryChanged !== undefined) {
      const fn = () => h.summaryChanged?.(tn, vid)
      view.events.on('summaryChanged', fn)
      unsubs.push(() => view.events.off('summaryChanged', fn))
    }
    if (h.selectionSummaryChanged !== undefined) {
      const fn = () => h.selectionSummaryChanged?.(tn, vid)
      view.events.on('selectionSummaryChanged', fn)
      unsubs.push(() => view.events.off('selectionSummaryChanged', fn))
    }
  }

  /** 为单个视图订阅 loadSuccess/loadError（on() 用）。 */
  private subscribeOnView(entry: DataSetLoadSubscription, view: DataView): void {
    if (view.isDestroyed() || entry.unsubs.has(view)) return
    const unsubs: Array<() => void> = []
    entry.unsubs.set(view, unsubs)
    const h = (requestState: RequestState) => {
      if (entry.event === 'loadSuccess' && requestState === RequestState.Loaded) {
        entry.handler({ tableName: view.tableName, viewId: view.viewId })
      } else if (entry.event === 'loadError'
        && requestState === RequestState.Failed
        && view.loadingError !== null) {
        entry.handler({ tableName: view.tableName, viewId: view.viewId, error: view.loadingError })
      }
    }
    view.events.on('requestStateChanged', h)
    unsubs.push(() => view.events.off('requestStateChanged', h))
  }

  /** 将动态创建的视图注册到所有活跃订阅中；由 DataTable.getOrCreateView() 在创建新视图时经 DataSet 调用。 */
  subscribeNewView(view: DataView): void {
    for (const entry of this.#activeViewSubs) {
      this.subscribeViewChange(entry, view)
    }
    for (const entry of this.#activeOnSubs) {
      this.subscribeOnView(entry, view)
    }
  }

  /** 视图销毁时立即释放其订阅闭包，保留其他视图的原订阅。 */
  unsubscribeView(view: DataView): void {
    for (const entry of [...this.#activeViewSubs, ...this.#activeOnSubs]) {
      const callbacks = entry.unsubs.get(view)
      if (!callbacks) continue
      entry.unsubs.delete(view)
      for (const unsubscribe of callbacks) unsubscribe()
    }
  }

  /** 整体替换定义后，为新结构重绑活跃订阅。 */
  rebindActiveSubscriptions(): void {
    for (const entry of this.#activeViewSubs) {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
      for (const table of Object.values(this.host.getTables())) {
        table.forEachView(view => this.subscribeViewChange(entry, view))
      }
    }

    for (const entry of this.#activeOnSubs) {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
      for (const table of Object.values(this.host.getTables())) {
        table.forEachView(view => this.subscribeOnView(entry, view))
      }
    }
  }

  /** DataSet 释放：清理全部 DataSet 级别订阅并清空登记。 */
  releaseAll(): void {
    for (const entry of this.#activeViewSubs) {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
    }
    this.#activeViewSubs.length = 0

    for (const entry of this.#activeOnSubs) {
      for (const callbacks of entry.unsubs.values()) for (const unsubscribe of callbacks) unsubscribe()
      entry.unsubs.clear()
    }
    this.#activeOnSubs.length = 0
  }
}
