/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-state
 * 职责：持有单个 DataView 的未确认查询保存状态与引用预检版本；由 QuerySaveDelegate 独占。
 * 边界：只维护状态，不判断来源是否仍待核验、不派发保存；字段为真私有，仅经下列窄方法读写。
 * AI用途：追踪引用预检版本和待核验提交的生命周期，避免用新批覆盖原批。
 */

import type { DataView } from '../../data-view/data-view'
import type { DataViewQuerySaveCapture } from '../../data-view/data-view-query-save-types'

/** 原始实际派发批中的一个视图及其捕获；保留上下文集合及次序。 */
export type QuerySaveBatchEntry = Readonly<{
  /** 持有本次查询与编辑状态的目标视图。 */
  view: DataView;
  /** 该视图实际参与本次提交的变更快照。 */
  capture: DataViewQuerySaveCapture
}>

/** 将首次提交失败和最近核验诊断归到同一原捕获。 */
export type QuerySaveUnconfirmedFailure = Readonly<{
  /** 首次提交结果不明时记录的异常。 */
  original: Error;
  /** 最近一次核验产生的异常。 */
  latest: Error
}>

/** 一次 `replaceUnconfirmed` 所写入的伴随状态。 */
export type QuerySaveUnconfirmedUpdate = Readonly<{
  /** 标记现有证据是否不足以核验结果。 */
  unverifiable: boolean
  /** 保留原写入或后续核验的失败信息。 */
  failure: QuerySaveUnconfirmedFailure | undefined
}>

/** 未确认保存状态对象；清除与替换沿固定四元组语义，派发批仅由显式方法改写。 */
export class QuerySaveState {
  /** 后发的同视图引用预检使旧票据失效，不能同时派发相同变更。 */
  #domainSaveRevision = 0
  #unconfirmedQuerySave: DataViewQuerySaveCapture | undefined
  #unconfirmedQuerySaveFailure: QuerySaveUnconfirmedFailure | undefined
  /** 已返回回执但未接纳，且来源未提供原提交核验；只阻止重放，不推断远端未应用。 */
  #unconfirmedQuerySaveUnverifiable = false
  /** 原始实际派发批，保留上下文集合及次序；不同调用即使共用错误对象也不合批。 */
  #unconfirmedQuerySaveBatch: readonly QuerySaveBatchEntry[] | undefined

  /** 区分不同保存轮次的修订号。 */
  get domainSaveRevision(): number { return this.#domainSaveRevision }

  /** 登记一次新的引用预检并返回其版本号。 */
  nextDomainSaveRevision(): number { return ++this.#domainSaveRevision }

  /** 保留结果未知的原提交内容。 */
  get unconfirmed(): DataViewQuerySaveCapture | undefined { return this.#unconfirmedQuerySave }

  /** 保留原写入或后续核验的失败信息。 */
  get failure(): QuerySaveUnconfirmedFailure | undefined { return this.#unconfirmedQuerySaveFailure }

  /** 标记现有证据是否不足以核验结果。 */
  get unverifiable(): boolean { return this.#unconfirmedQuerySaveUnverifiable }

  /** 关联本次共同提交的视图记录。 */
  get batch(): readonly QuerySaveBatchEntry[] | undefined { return this.#unconfirmedQuerySaveBatch }

  /** 记录本次实际派发批；仅非恢复派发使用。 */
  recordBatch(batch: readonly QuerySaveBatchEntry[]): void { this.#unconfirmedQuerySaveBatch = batch }

  /** 仅清除派发批；来源明确证明未生效时使用。 */
  clearBatch(): void { this.#unconfirmedQuerySaveBatch = undefined }

  /** 原提交已接纳、已放弃或视图销毁：清除捕获、失败、不可核验标记与派发批。 */
  clearUnconfirmed(): void {
    this.#unconfirmedQuerySave = undefined
    this.#unconfirmedQuerySaveFailure = undefined
    this.#unconfirmedQuerySaveUnverifiable = false
    this.#unconfirmedQuerySaveBatch = undefined
  }

  /** 派发失败后重新判定未确认捕获；不改写派发批。 */
  replaceUnconfirmed(capture: DataViewQuerySaveCapture | undefined, update: QuerySaveUnconfirmedUpdate): void {
    this.#unconfirmedQuerySave = capture
    this.#unconfirmedQuerySaveUnverifiable = update.unverifiable
    this.#unconfirmedQuerySaveFailure = update.failure
  }
}
