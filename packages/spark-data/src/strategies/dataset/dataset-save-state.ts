/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-save-state
 * 职责：持有单个 DataSet 的原保存批次日志、批次序号、预检/派发在途计数、派发所有权令牌与唯一保存后续动作登记；由 DataSetSaveDelegate 家族共享。
 * 边界：只维护状态，不判断批次是否可取消、放弃或续办；字段为真私有，仅经下列窄方法读写。
 * AI用途：区分原批日志、预检计数与派发令牌，定位并发保存冲突。
 */

import type { DataSetSaveCompletionRegistration, DataSetSaveJournalRecord } from '../../dataset/dataset-save-journal-types'

/** DataSet 保存状态对象；日志指针、在途计数与派发所有权只能经显式方法改写。 */
export class DataSetSaveState {
  /** 当前原保存批次日志；后续草稿不得替换尚未结算的原批次。 */
  #journal: DataSetSaveJournalRecord | undefined
  #batchSequence = 0
  /** 预检、派发或结算中的保存调用数；大于 0 时拒绝新保存与取消。 */
  #inFlight = 0
  /** 已领取派发权的预检令牌；仅一个调用可同时持有。 */
  #dispatchOwner: symbol | undefined
  #completion: DataSetSaveCompletionRegistration | undefined

  /** 追踪原批次各阶段执行与核验状态的保存日志。 */
  get journal(): DataSetSaveJournalRecord | undefined { return this.#journal }

  /** 设置或清除当前日志指针。 */
  setJournal(journal: DataSetSaveJournalRecord | undefined): void { this.#journal = journal }

  /** 领取下一批次序号。 */
  nextBatchSequence(): number { return ++this.#batchSequence }

  /** 当前尚未结束的保存尝试。 */
  get inFlight(): number { return this.#inFlight }

  /** 登记在途保存以协调并发调用。 */
  beginInFlight(): void { this.#inFlight++ }

  /** 结束本次保存占用的在途状态。 */
  endInFlight(): void { this.#inFlight-- }

  /** 标记持有本次请求派发权的执行方。 */
  get dispatchOwner(): symbol | undefined { return this.#dispatchOwner }

  /** 更新当前批次的派发归属。 */
  setDispatchOwner(owner: symbol | undefined): void { this.#dispatchOwner = owner }

  /** 当前批次登记的完成通知。 */
  get completion(): DataSetSaveCompletionRegistration | undefined { return this.#completion }

  /** 登记或清除保存完成回调。 */
  setCompletion(completion: DataSetSaveCompletionRegistration | undefined): void { this.#completion = completion }
}
