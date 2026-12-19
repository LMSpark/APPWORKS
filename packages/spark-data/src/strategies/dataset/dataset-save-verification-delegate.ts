/**
 * @module @spark-appworks/spark-data:strategies/dataset-save-verification-delegate
 * 职责：未确认提交的核验与回执通知——原批次未知项的只读核验、核验后读取、已释放视图的派发结算、批次内外未确认保存的核验、放弃与丢弃重载。
 * 边界：只回读、不重放写入；日志与派发所有权由共享的 DataSetSaveState 持有；续办未完成阶段归 DataSetSaveExecutionDelegate。
 * AI用途：检查未知结果如何按原批只读核验，以及已释放视图的派发如何结算。
 */

import { captureDataViewReadbackScope, DataView, type DataSetSaveResolution } from '../../data-view/data-view'
import type { SaveChangesData } from '../crud/dirty-tracking-delegate'
import type {
  DataSetDiscardAndReloadOptions, DataSetSaveChangesViewResult, DataSetSaveJournal, DataSetSaveJournalReadOptions, DataSetSaveJournalReadResult,
} from '../../types'
import type {
  DataSetSaveExecution, DataSetSaveJournalRecord, DataSetSaveJournalViewRecord, DataSetSaveVerification,
} from '../../dataset/dataset-save-journal-types'
import { confirmedSaveRowCount, emptyDataSetSaveChangesResult, mergeViewResult } from '../../dataset/dataset-save-journal-support'
import { toError } from '@spark-appworks/spark-utils'
import type { DataSetSaveHost } from './dataset-save-host'
import type { DataSetSaveJournalDelegate } from './dataset-save-journal-delegate'
import type { DataSetSaveScopeDelegate } from './dataset-save-scope-delegate'
import type { DataSetSaveState } from './dataset-save-state'
import { hasDetachedCreateDrafts } from '../query-save/detached-create-drafts'

/** 构造核验委托所需的协作者。 */
export type DataSetSaveVerificationDelegateOptions = Readonly<{
  /** 为当前委托提供视图或空间操作的宿主。 */
  host: DataSetSaveHost
  /** 记录当前保存阶段的执行与核验状态。 */
  state: DataSetSaveState
  /** 追踪原批次各阶段执行与核验状态的保存日志。 */
  journal: DataSetSaveJournalDelegate
  /** 解析并约束本次请求的目标范围。 */
  scope: DataSetSaveScopeDelegate
}>

type RecoveryReceipts = Readonly<{
  originals: readonly DataSetSaveJournalViewRecord[]
  receipts: ReadonlyMap<DataView, SaveChangesData>
}>

/** 保存核验委托。 */
export class DataSetSaveVerificationDelegate {
  private readonly host: DataSetSaveHost
  private readonly state: DataSetSaveState
  private readonly journal: DataSetSaveJournalDelegate
  private readonly scope: DataSetSaveScopeDelegate

  /** 接入原批日志和回执处理入口，供核验与后续读取使用。 */
  constructor(options: DataSetSaveVerificationDelegateOptions) {
    this.host = options.host
    this.state = options.state
    this.journal = options.journal
    this.scope = options.scope
  }

  /** 消费资源层已确认的原派发对象。只结算已释放视图，不调来源或重发。 */
  settleConfirmedDetachedSaves(): DataSetSaveJournal {
    if (this.host.isDestroyed()) throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原 DataSet 已释放')
    const journal = this.state.journal
    if (!journal) return this.host.readSaveJournal()
    if (this.state.dispatchOwner) throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原保存仍在执行')
    for (const phase of journal.phases) {
      for (const record of phase.views) {
        if (record.state === 'unknown' && record.view.destroyed && record.dispatch?.outcome() === 'applied') {
          record.state = 'applied'
          record.confirmedCount = confirmedSaveRowCount(record.dispatch.receipt())
          delete record.dispatch
        }
      }
    }
    this.journal.refreshSaveJournalCompletion(journal)
    return this.host.readSaveJournal()
  }

  /** Verify only the original unknown captures and retain the first error for UI diagnosis. */
  async verifySaveJournal(): Promise<DataSetSaveJournal> {
    return (await this.verifyOriginalSaveJournal()).journal
  }

  private async verifyOriginalSaveJournal(requireOriginalReceipt = false): Promise<DataSetSaveVerification> {
    const settled=this.host.settleConfirmedDetachedSaves()
    const journal=this.state.journal
    if(!journal)return {journal: settled}
    const originals = this.originalJournalRecords(journal)
    if (originals.length === 0) return {journal: settled}

    const completion = this.state.completion
    this.state.setDispatchOwner(Symbol())
    this.state.beginInFlight()
    try {
      const receipts = new Map<DataView, SaveChangesData>()
      const resolution = await this.scope.withCascadeSuspended(() => DataView.resolveQuerySaves(
        originals.map(record => record.view), receipts, requireOriginalReceipt))
      this.settleJournalRecovery(journal, resolution, {originals, receipts})
      const confirmedViewResults = this.confirmedViewResults(originals, receipts)
      if (this.state.completion === completion) this.notifyRecoveredSave(journal, confirmedViewResults)
      const error = resolution.views.find(view => view.error !== undefined)?.error
      return {journal: this.host.readSaveJournal(), confirmedViewResults, ...(error === undefined ? {} : {error})}
    } finally {
      this.state.setDispatchOwner(undefined)
      this.state.endInFlight()
    }
  }

  /**
   * 按原批次核验指定实例持有的回执。批次结算后独立读取指定视图，不重发写入。
   * 读取失效、延期、失败或草稿清理失败均保留已取得的回执。
   */
  async verifySaveJournalAndRead(options: DataSetSaveJournalReadOptions): Promise<DataSetSaveJournalReadResult> {
    const {batchId, discardNotApplied} = options
    const permitted = new Set(options.receiptViews)
    const original = this.state.journal
    if (original?.batchId !== batchId || this.host.isDestroyed()
      || [...permitted].some(view => !this.scope.ownsSaveRecoveryView(view))) {
      throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原保存批次或回执视图已失效')
    }
    const unknown = original.phases.flatMap(phase => phase.views).filter(view => view.state === 'unknown')
    const active = new Set(this.originalJournalRecords(original))
    if (unknown.length === 0 || unknown.some(record =>
      !(permitted.has(record.view) && active.has(record))
      && !(record.view.destroyed && record.dispatch?.outcome() === 'applied'))) {
      throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原保存捕获不属于当前核验视图')
    }

    const readbackTargets = [...new Set(options.readbackViews)].map(view => ({
      view, isOriginalScope: view[captureDataViewReadbackScope](),
    }))
    const verification = await this.verifyOriginalSaveJournal(options.requireOriginalReceipt)
    let journal = verification.journal
    if (journal.batchId !== batchId) throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 原保存批次已变化')
    const states = new Set(journal.views.map(item => item.state))
    const settlement = states.has('unknown') ? 'unknown' : states.has('pending') ? 'pending'
      : states.has('not-applied') ? states.has('applied') ? 'partial' : 'not-applied' : 'confirmed'
    let draftCleanup: DataSetSaveJournalReadResult['draftCleanup'] = 'untouched'
    let cleanupError: Error | undefined
    let releaseError: Error | undefined
    let journalReleased = false
    if (discardNotApplied && journal.currentRecoverableAction === 'discard-not-applied' && this.state.journal === original) {
      try {
        journal = this.host.discardSaveJournalNotApplied()
        draftCleanup = 'discarded'
      } catch (cause) {
        cleanupError = toError(cause)
        draftCleanup = 'retained'
        if (!states.has('pending') && !states.has('unknown')) {
          try {
            this.host.releaseSettledSaveJournal(batchId)
            journalReleased = true
          } catch (releaseCause) {
            releaseError = toError(releaseCause)
          }
        }
      }
    }
    const readbacks = journal.currentRecoverableAction === 'none'
      ? await Promise.all(readbackTargets.map(async ({view, isOriginalScope}): Promise<DataSetSaveJournalReadResult['readbacks'][number]> => {
        const isCurrent = () => this.state.journal === original && this.scope.ownsSaveRecoveryView(view) && isOriginalScope()
        const invalidated = {view, success: false, refreshStatus: 'invalidated'} as const
        if (!isCurrent()) return invalidated
        try {
          const result = await view.requestRefresh()
          return isCurrent() ? {view, ...result} : invalidated
        } catch (cause) {
          if (!isCurrent()) return invalidated
          return {view, success: false, refreshStatus: 'failed', message: toError(cause).message}
        }
      })) : []
    return {journal, settlement, draftCleanup, journalReleased, readbacks,
      ...(verification.confirmedViewResults?.length ? {confirmedViewResults: verification.confirmedViewResults} : {}),
      ...(verification.error === undefined ? {} : {verificationError: verification.error}),
      ...(cleanupError === undefined ? {} : {cleanupError}), ...(releaseError === undefined ? {} : {releaseError})}
  }

  private originalJournalRecords(journal: DataSetSaveJournalRecord): DataSetSaveJournalViewRecord[] {
    return journal.phases.flatMap(phase => phase.views).filter(record =>
      record.state === 'unknown' && this.host.getView(record.tableName, record.viewId) === record.view
      && record.dispatch?.matchesUnconfirmed(record.view) === true)
  }

  private settleJournalRecovery(
    journal: DataSetSaveJournalRecord,
    resolution: DataSetSaveResolution,
    {originals, receipts}: RecoveryReceipts,
  ): void {
    for (const record of originals) {
      const outcome = resolution.views.find(view => view.tableName === record.tableName && view.viewId === record.viewId)
      if (!outcome || record.state !== 'unknown') continue
      record.state = outcome.state === 'confirmed' ? 'applied' : outcome.state === 'not-applied' ? 'not-applied' : 'unknown'
      if (record.state === 'applied') record.confirmedCount = confirmedSaveRowCount(receipts.get(record.view))
      if (record.state !== 'unknown') delete record.dispatch
      record.originalError ??= outcome.error
    }
    this.journal.refreshSaveJournalCompletion(journal)
  }

  private confirmedViewResults(
    originals: readonly DataSetSaveJournalViewRecord[],
    receipts: ReadonlyMap<DataView, SaveChangesData>,
  ): DataSetSaveChangesViewResult[] {
    return originals.flatMap(record => {
      const receipt = receipts.get(record.view)
      return record.state === 'applied' && receipt
        ? [{...receipt, tableName: record.tableName, viewId: record.viewId, appliedEditingRows: 0, failedEditingRows: 0}] : []
    })
  }

  /** 通知使用独立投影，回调不得改写核验调用方收到的原回执。 */
  private notifyRecoveredSave(journal: DataSetSaveJournalRecord, confirmed: readonly DataSetSaveChangesViewResult[]): void {
    const handler = this.state.completion?.onRecovered
    if (!handler || this.host.isDestroyed() || this.state.journal !== journal || confirmed.length === 0) return
    const result = emptyDataSetSaveChangesResult(confirmed.length)
    for (const view of confirmed) mergeViewResult(result, structuredClone(view))
    const owner = this.state.dispatchOwner
    if (this.state.dispatchOwner === undefined) this.state.setDispatchOwner(Symbol())
    try {
      handler(result)
    } catch (cause) {
      this.host.logError(`DATA_SET_SAVE_RECOVERY_HANDLER: ${toError(cause).message}`)
    } finally {
      this.state.setDispatchOwner(owner)
    }
  }

  /** 通知调用方哪些写入已确认，哪些尚未完成。 */
  notifyPartialSave(journal: DataSetSaveJournalRecord, execution: DataSetSaveExecution): void {
    if (!this.state.completion?.onRecovered) return
    const receipts = new Map<DataView, SaveChangesData>()
    for (const [view, dispatched] of execution.dispatched) {
      if (dispatched === true) continue
      const receipt = dispatched.receipt()
      if (receipt) receipts.set(view, receipt)
    }
    this.notifyRecoveredSave(journal, this.confirmedViewResults(execution.records, receipts))
  }

  /**
   * 经原保存入口核验本实例在选择范围内的未确认提交（执行器只回读、不重放）。
   * 按视图报告已接纳、来源证实未生效或仍未知，保留原批次；partial不能解释为整体未生效。
   * 未知结果携带原错误并保留捕获，新编辑和未派发来源不参与本次核验。
   * @param selected 由本 DataSet 持有的原视图实例。省略时核验本实例全部待核验视图。
   */
  async resolveUnconfirmedSaves(selected?: readonly DataView[]): Promise<DataSetSaveResolution> {
    const views: DataView[] = []
    if (selected === undefined) {
      for (const table of Object.values(this.host.getTables())) table.forEachView(view => {if (view.hasUnconfirmedSave) views.push(view)})
    } else {
      for (const view of new Set(selected)) {
        if (view.destroyed || view.dataSet !== this.host.getDataSet() || this.host.getView(view.tableName, view.viewId) !== view) {
          throw new Error('DATA_SET_SAVE_IDENTITY: 核验视图不属于当前场景运行实例')
        }
        if (view.hasUnconfirmedSave) views.push(view)
      }
    }
    if (views.length === 0) return { state: 'none', views: [] }
    const journal = this.state.journal
    const originals = journal ? this.originalJournalRecords(journal) : []
    const completion = this.state.completion
    const receipts = new Map<DataView, SaveChangesData>()
    const resolution = await this.scope.withCascadeSuspended(() => DataView.resolveQuerySaves(views, receipts))
    if (journal) {
      this.settleJournalRecovery(journal, resolution, {originals, receipts})
      if (this.state.completion === completion) this.notifyRecoveredSave(journal, this.confirmedViewResults(originals, receipts))
    }
    return resolution
  }

  /**
   * 调用方已自行回读比对时，明确放弃本实例未确认提交的核验；不撤销服务端写入，不丢弃草稿。
   * 执行器不支持放弃的视图（如文件资源）保持待核验，仍经原保存入口核验。
   */
  abandonUnconfirmedSaves(): void {
    for (const table of Object.values(this.host.getTables())) table.forEachView(view => {view.abandonUnconfirmedSave()})
  }

  /**
   * 明确丢弃指定视图的本地修改并放弃其未确认提交核验，再按给定顺序重新查询；不撤销服务端可能已生效的写入。
   * 查询级联子视图应一并列出，父视图在前。
   */
  async discardAndReload(options: DataSetDiscardAndReloadOptions): Promise<void> {
    const views = options.views.map(({tableName, viewId}) => {
      const view = this.host.getView(tableName, viewId)
      if (!view) throw new Error(`DATA_SET_DISCARD_VIEW: 视图不存在 ${tableName}@${viewId}`)
      return view
    })
    for (const view of views) {
      if (!view.abandonUnconfirmedSave()) throw new Error('DATA_VIEW_DISCARD_UNCONFIRMED: 未确认提交须经原保存入口核验')
    }
    for (const view of views) if (view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges() || hasDetachedCreateDrafts(view)) view.discardPendingChanges()
    for (const view of views) await view.refresh()
  }
}
