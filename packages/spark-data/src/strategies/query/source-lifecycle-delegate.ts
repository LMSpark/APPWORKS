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
  /** 取得当前操作所绑定的命名视图。 */
  readonly getView: () => DataView
  /** 取得处理该视图来源的适配器。 */
  readonly getSourceAdapter: () => DataViewSourceAdapter | undefined
  /** 核对源操作仍指向发起时的视图与资源。 */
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

  /** 在采纳前读取来源内容。 */
  async preview(): Promise<DataViewSourceSnapshot> {
    return this.sourceLifecycle().preview()
  }

  /** 列出本资源可读取的历史版本。 */
  async listVersions(): Promise<readonly DataViewSourceVersion[]> {
    return this.sourceLifecycle().listVersions()
  }

  /** 预览指定历史版本的内容。 */
  async previewVersion(version: string | number): Promise<string> {
    return this.sourceLifecycle().previewVersion(version)
  }

  /** 查询最近一次历史版本操作的确认状态。 */
  historyStatus(): DataViewSourceHistoryStatus {
    return this.sourceLifecycle().historyStatus()
  }

  /** 核实原有版本操作是否生效。 */
  async verifyHistoryAttempt(): Promise<DataViewSourceHistoryStatus> {
    return this.sourceLifecycle().verifyHistoryAttempt()
  }

  /** 确认已处理历史版本操作的核验结果。 */
  acknowledgeHistoryAttempt(): void {
    this.sourceLifecycle().acknowledgeHistoryAttempt()
  }

  /** 核对结果未知的原写入，不重复派发。 */
  async verifyWriteAttempt(): Promise<DataViewSourceWriteAttemptStatus> {
    return this.sourceLifecycle().verifyWriteAttempt()
  }

  /** 在确认可重试后重新发起文件写入。 */
  async retryWriteAttempt(): Promise<DataViewSourceWriteAttemptStatus> {
    return this.sourceLifecycle().retryWriteAttempt()
  }

  /** 确认已处理本次写入的核验结果。 */
  acknowledgeWriteAttempt(): void {
    this.sourceLifecycle().acknowledgeWriteAttempt()
  }

  /** 为当前资源建立历史版本。 */
  async createVersion(onAttempt?: (attempt: DataViewSourceHistoryStatus) => void,
    assertDispatchCurrent?: () => void): Promise<DataViewSourceHistoryStatus> {
    return this.sourceLifecycle().createVersion(onAttempt, assertDispatchCurrent)
  }

  /** 将核对后的来源内容应用到视图。 */
  async adopt(snapshot: DataViewSourceSnapshot, options: DataViewSourceAdoptOptions = {}): Promise<void> {
    await this.sourceLifecycle().adopt(snapshot, options)
  }
}
