/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-delegate
 * 职责：单个 DataView 的查询保存协调者——独占 QuerySaveState，承担未确认提交状态机，并装配捕获、校验、回执三个子委托。
 * 边界：不跨视图派发（见 QuerySaveDispatchDelegate）；不拥有 DataView 的查询 owner、结果与新增身份登记，只经 QuerySaveHost 读写。
 */

import type { DataViewSaveIntent, DataViewQuerySaveCapture, DataViewQuerySaveValidationInput } from '../../data-view/data-view-query-save-types'
import { QuerySaveCaptureDelegate } from './query-save-capture-delegate'
import type { QuerySaveHost } from './query-save-host'
import { QuerySaveReceiptDelegate } from './query-save-receipt-delegate'
import { QuerySaveState } from './query-save-state'
import { QuerySaveValidationDelegate } from './query-save-validation-delegate'

/** 单视图查询保存协调委托。 */
export class QuerySaveDelegate {
  /** 本视图的未确认保存状态；跨视图派发经本委托读写，不绕过。 */
  readonly state = new QuerySaveState()
  readonly capture: QuerySaveCaptureDelegate
  readonly validation: QuerySaveValidationDelegate
  readonly receipt: QuerySaveReceiptDelegate

  /** @param host 本视图的窄宿主；跨视图派发通过它读取目标视图的生命周期、变更计数与查询身份。 */
  constructor(readonly host: QuerySaveHost) {
    this.capture = new QuerySaveCaptureDelegate(host)
    this.validation = new QuerySaveValidationDelegate({host, capture: this.capture, hasUnconfirmedSave: () => this.hasUnconfirmedSave()})
    this.receipt = new QuerySaveReceiptDelegate(host, this.capture)
  }

  /**
   * 明确放弃本视图未确认提交的核验，之后可重新读取实际结果；本地草稿保留，由调用方决定丢弃或重新提交。
   * 不撤销服务端可能已生效的写入。执行器未提供放弃能力时保持待核验并返回 false，仍须经原保存入口核验。
   */
  abandonUnconfirmedSave(): boolean {
    const capture = this.state.unconfirmed
    if (!capture) return true
    if (this.state.unverifiable) return false
    if (!capture.executor.abandonUnconfirmedSave) return false
    capture.executor.abandonUnconfirmedSave(capture.context)
    if (this.querySavePendingState(capture) !== false) return false
    this.state.clearUnconfirmed()
    return true
  }

  /** 视图销毁：丢弃未确认状态；引用预检版本保持单调。 */
  clearUnconfirmedSave(): void {
    this.state.clearUnconfirmed()
  }

  /** 原来源待核验，或已返回回执未接纳且无核验入口；保留原捕获，不代表来源必然支持恢复。 */
  hasUnconfirmedSave(): boolean {
    const capture = this.state.unconfirmed
    return capture !== undefined && (this.state.unverifiable || this.querySavePendingState(capture) !== false)
  }

  querySavePendingState(capture: DataViewQuerySaveCapture): boolean | undefined {
    try {return capture.executor.hasUnconfirmedSave?.(capture.context) ?? false}
    catch {
      this.host.logError('DATA_VIEW_SAVE_PENDING: 原来源待核验状态无法读取')
      return undefined
    }
  }

  /**
   * 只读判断当前未知捕获的全部原生ID是否与调用范围严格相同。
   * 提供本次失败对象时，还须由原保存链证明其对应当前捕获；不返回身份、凭据或新提交能力。
   */
  hasUnconfirmedSaveFor(ids:ReadonlyArray<string|number>,failure?:Error): boolean {
    const capture=this.state.unconfirmed
    if(!capture||!this.hasUnconfirmedSave()||failure!==undefined&&failure!==this.state.failure?.original&&failure!==this.state.failure?.latest)return false
    const expected=new Set([...capture.added,...capture.changed,...capture.deleted].map(row=>row.id)),selected=new Set(ids)
    return expected.size>0&&expected.size===selected.size&&[...selected].every(id=>expected.has(id))
  }

  /** 保存前按列声明写回；已有未确认提交或无查询上下文时不预备。 */
  prepareQuerySave(input: DataViewQuerySaveValidationInput): Promise<() => void> | undefined {
    return this.validation.prepareQuerySave(input)
  }

  assertQuerySaveColumns(input: DataViewQuerySaveValidationInput): void {
    this.validation.assertQuerySaveColumns(input)
  }

  getQuerySaveRowKeys(input: DataViewQuerySaveValidationInput): readonly string[] {
    return this.capture.getQuerySaveRowKeys(input)
  }

  captureSaveIntent(input: DataViewQuerySaveValidationInput, completeScope?: () => boolean): DataViewSaveIntent {
    if (!completeScope) {
      const matches = this.capture.captureSaveIntent(input)
      return {matches: (includeEditingRows = input.includeEditingRows) => matches(includeEditingRows)}
    }
    const intent = this.capture.captureCompleteSaveIntent(input)
    return {matches: includeEditingRows => completeScope() && intent.matches(includeEditingRows),
      recordWriteback: write => {if (completeScope()) intent.recordWriteback(write)}}
  }

  queryOwnershipDefaults(): Record<string, unknown> {
    return this.validation.queryOwnershipDefaults()
  }

  sameQuerySaveValue(left: unknown, right: unknown): boolean {
    return this.capture.sameQuerySaveValue(left, right)
  }

  rebaseQuerySaveDirty(id: string | number, baseline: Readonly<Record<string, unknown>>): void {
    this.capture.rebaseQuerySaveDirty(id, baseline)
  }

  get requiresQuerySaveRowRecovery(): boolean {
    return this.capture.requiresQuerySaveRowRecovery
  }
}
