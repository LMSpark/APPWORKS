/**
 * @module @spark-appworks/spark-data:strategies/query/source-lifecycle-delegate
 * 职责：封装查询资源来源生命周期入口，委托 DataViewSource 执行预览、历史与采用。
 * 边界：不持有视图草稿，不替代查询结果；身份校验由宿主提供。
 * AI用途：追踪来源预览、历史查询与采用操作如何由视图转交资源来源。
 */

import type { DataView } from '../../data-view/data-view'
import {
  DataViewSource,
  type DataViewSourceAdapter,
  type DataViewSourceAdoptOptions,
  type DataViewSourceHistoryStatus,
  type DataViewSourceSnapshot,
  type DataViewSourceVersion,
  type DataViewSourceWriteAttemptStatus,
} from '../../query/data-view-source'

/** 来源生命周期宿主：仅暴露适配器绑定与身份核对所需入口。 */
type SourceLifecycleHost = Readonly<{
  readonly getView: () => DataView
  readonly getSourceAdapter: () => DataViewSourceAdapter | undefined
  readonly assertViewSourceIdentity: (view: DataView, adapter: DataViewSourceAdapter) => void
}>

/** 查询资源来源生命周期委托。 */
export class SourceLifecycleDelegate {
  /** 使用宿主提供的来源身份与生命周期入口，避免在委托内另存来源版本。 */
  constructor(private readonly host: SourceLifecycleHost) {}

  private sourceLifecycle(): DataViewSource {
    const adapter = this.host.getSourceAdapter()
    if (!adapter) throw new Error('DATA_VIEW_SOURCE_UNSUPPORTED: 查询资源未提供来源生命周期')
    const view = this.host.getView()
    return new DataViewSource(view, adapter, current => {
      this.host.assertViewSourceIdentity(current, adapter)
    })
  }

  async preview(): Promise<DataViewSourceSnapshot> {
    return this.sourceLifecycle().preview()
  }

  async listVersions(): Promise<readonly DataViewSourceVersion[]> {
    return this.sourceLifecycle().listVersions()
  }

  async previewVersion(version: string | number): Promise<string> {
    return this.sourceLifecycle().previewVersion(version)
  }

  historyStatus(): DataViewSourceHistoryStatus {
    return this.sourceLifecycle().historyStatus()
  }

  async verifyHistoryAttempt(): Promise<DataViewSourceHistoryStatus> {
    return this.sourceLifecycle().verifyHistoryAttempt()
  }

  acknowledgeHistoryAttempt(): void {
    this.sourceLifecycle().acknowledgeHistoryAttempt()
  }

  async verifyWriteAttempt(): Promise<DataViewSourceWriteAttemptStatus> {
    return this.sourceLifecycle().verifyWriteAttempt()
  }

  async retryWriteAttempt(): Promise<DataViewSourceWriteAttemptStatus> {
    return this.sourceLifecycle().retryWriteAttempt()
  }

  acknowledgeWriteAttempt(): void {
    this.sourceLifecycle().acknowledgeWriteAttempt()
  }

  async createVersion(onAttempt?: (attempt: DataViewSourceHistoryStatus) => void,
    assertDispatchCurrent?: () => void): Promise<DataViewSourceHistoryStatus> {
    return this.sourceLifecycle().createVersion(onAttempt, assertDispatchCurrent)
  }

  async adopt(snapshot: DataViewSourceSnapshot, options: DataViewSourceAdoptOptions = {}): Promise<void> {
    await this.sourceLifecycle().adopt(snapshot, options)
  }
}
