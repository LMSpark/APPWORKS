/**
 * @module @spark-appworks/spark-data:strategies/query-save/query-save-delegate
 * 职责：单个 DataView 的查询保存协调者——独占 QuerySaveState，承担未确认提交状态机，并装配捕获、校验、回执三个子委托。
 * 边界：不跨视图派发（见 QuerySaveDispatchDelegate）；不拥有 DataView 的查询 owner、结果与新增身份登记，只经 QuerySaveHost 读写。
 * AI用途：从单视图保存入口追踪未确认结果如何限制下一次提交。
 */

import { captureDataViewReadbackScope } from '../../data-view/data-view'
import type { DataViewQuerySaveCapture, DataViewQuerySaveValidationInput, DataViewSaveIntent } from '../../data-view/data-view-query-save-types'
import { QuerySaveCaptureDelegate } from './query-save-capture-delegate'
import type { QuerySaveHost } from './query-save-host'
import { QuerySaveReceiptDelegate } from './query-save-receipt-delegate'
import { QuerySaveState } from './query-save-state'
import { QuerySaveValidationDelegate } from './query-save-validation-delegate'
import { discardDetachedCreateDrafts } from './detached-create-drafts'

/**
 * 单视图查询保存协调委托。
 * @property host 为当前委托提供视图或空间操作的宿主。
 */
export class QuerySaveDelegate {
  /** 本视图的未确认保存状态；跨视图派发经本委托读写，不绕过。 */
  readonly state = new QuerySaveState()
  /** 负责收集保存所需的目标与变更内容。 */
  readonly capture: QuerySaveCaptureDelegate
  /** 提交前核对待写列与变更范围。 */
  readonly validation: QuerySaveValidationDelegate
  /** 供逐项核对的服务回执。 */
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
    discardDetachedCreateDrafts(this.host.getView())
  }

  /** 原视图失效后保留原捕获。有效视图仍可沿来源正式接纳协议完成核验。 */
  hasUnconfirmedSave(): boolean {
    const capture = this.state.unconfirmed
    return capture !== undefined && (this.state.unverifiable
      || (this.host.isResultStale() && capture.executor.verifyPendingSave !== undefined)
      || this.querySavePendingState(capture) !== false)
  }

  /** 读取待提交及待核验记录的状态。 */
  querySavePendingState(capture: DataViewQuerySaveCapture): boolean | undefined {
    try {return capture.executor.hasUnconfirmedSave?.(capture.context) ?? false}
    catch {
      this.host.logError('DATA_VIEW_SAVE_PENDING: 原来源待核验状态无法读取')
      return undefined
    }
  }

  /** 原视图允许显式只读续核时，捕获本次输入代次并持续核对原 owner、结果和批次。 */
  capturePendingVerification(capture: DataViewQuerySaveCapture): () => void {
    const {host} = this, originalInput = capture.originalDraft.refreshIdentity
    const view = host.getView(), table = host.getDataTable(), dataSet = host.getDataSet()
    const sameInput = view[captureDataViewReadbackScope]()
    const assertCurrent = (): void => {
      if (!originalInput || !sameInput() || host.getRefreshIdentity() !== originalInput
        || host.isDestroyed() || host.isRefreshingSavedRowPermissions()
        || !table || host.getDataTable() !== table || table.getView(view.viewId) !== view || host.getDataSet() !== dataSet
        || host.getQueryExecutor() !== capture.executor || host.getQueryResult() !== capture.context
        || this.state.unconfirmed !== capture || this.querySavePendingState(capture) !== true) {
        throw new Error('DATA_VIEW_SAVE_RECOVERY: 原查询执行域或原待核验批次已失效')
      }
      if (host.currentQueryResult() !== capture.context) throw new Error('DATA_VIEW_SAVE_RECOVERY: 原查询结果已被替换')
    }
    assertCurrent()
    return assertCurrent
  }

  /** 来源回执仍归原 owner 和原查询，结果过期只限制视图接纳。 */
  receiptProjectionIsDetached(capture: DataViewQuerySaveCapture): boolean {
    // 已派发的批次仍须按原捕获校验回执。视图销毁后只结算原日志，禁止投影到界面。
    if (this.host.isDestroyed()) return true
    if (this.host.getQueryResult() !== capture.context || this.host.getQueryExecutor() !== capture.executor) {
      throw Error('DATA_VIEW_SAVE_OWNER: 保存期间查询身份已变化')
    }
    if (this.host.isResultStale()) return true
    this.host.assertResultWritable()
    return false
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

  /** 检查保存列是否属于可写范围。 */
  assertQuerySaveColumns(input: DataViewQuerySaveValidationInput): void {
    this.validation.assertQuerySaveColumns(input)
  }

  /** 取得本次保存涉及的行键。 */
  getQuerySaveRowKeys(input: DataViewQuerySaveValidationInput): readonly string[] {
    return this.capture.getQuerySaveRowKeys(input)
  }

  /** 保留提交前的编辑意图以便回填时核对。 */
  captureSaveIntent(input: DataViewQuerySaveValidationInput, completeScope?: () => boolean): DataViewSaveIntent {
    if (!completeScope) {
      const matches = this.capture.captureSaveIntent(input)
      return {matches: (includeEditingRows = input.includeEditingRows) => matches(includeEditingRows)}
    }
    const intent = this.capture.captureCompleteSaveIntent(input)
    return {matches: includeEditingRows => completeScope() && intent.matches(includeEditingRows),
      recordWriteback: write => {if (completeScope()) intent.recordWriteback(write)}}
  }

  /** 按当前查询归属提供新行初始值。 */
  queryOwnershipDefaults(): Record<string, unknown> {
    return this.validation.queryOwnershipDefaults()
  }

  /** 按保存合同判断字段值是否发生变化。 */
  sameQuerySaveValue(left: unknown, right: unknown): boolean {
    return this.capture.sameQuerySaveValue(left, right)
  }

  /** 按确认结果更新基线，保留后续修改。 */
  rebaseQuerySaveDirty(id: string | number, baseline: Readonly<Record<string, unknown>>): void {
    this.capture.rebaseQuerySaveDirty(id, baseline)
  }

  /** 判断该记录是否需要按原行恢复。 */
  get requiresQuerySaveRowRecovery(): boolean {
    return this.capture.requiresQuerySaveRowRecovery
  }
}
