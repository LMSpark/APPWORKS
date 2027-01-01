/**
 * @module @spark-appworks/spark-data:strategies/dataset-save-execution-delegate
 * 职责：DataSet 保存的执行入口——单记录/单视图/整体保存、分阶段保存、续办、日志内派发与预检、保存后续动作登记。
 * 边界：事务提交归 DataSetSaveTransactionDelegate；核验与回执通知归 DataSetSaveVerificationDelegate；日志、保存状态经共享委托读写，不自行改写其私有字段。
 * AI用途：核对单行、单视图和分阶段保存如何选取原批次并执行预检。
 */

import { toError } from '@spark-appworks/spark-utils'
import {
  captureDataViewSaveIntent, DataView, type DataViewSaveDispatchProof,
} from '../../data-view/data-view'
import { observeSaveWritebacks } from '../../data-view/data-view-save-writeback'
import type {
  CrudResult, DataSetPhasedSaveResult, DataSetSaveChangesOptions, DataSetSaveChangesResult, DataSetSaveChangesViewResult,
  DataSetSaveCompletionHandler, DataSetSaveRecordOptions, DataSetViewSaveOutcome,
} from '../../types'
import type {
  DataSetSaveExecution, DataSetSaveJournalPhaseRecord, DataSetSaveJournalRecord, DataSetSaveRecoveryHandler,
  DataSetScenarioSavePlan,
} from '../../dataset/dataset-save-journal-types'
import { DataSetSavePreflightError } from '../../dataset/dataset-save-journal-types'
import { emptyDataSetSaveChangesResult, hasConsistentSaveTotals, hasEditingChanges, hasPendingChanges, matchesSingleRecordReceipt, mergeViewResult, readSingleViewSaveReceipt } from '../../dataset/dataset-save-journal-support'
import type { DataSetSaveHost } from './dataset-save-host'
import type { DataSetSaveJournalDelegate } from './dataset-save-journal-delegate'
import type { DataSetSaveScopeDelegate } from './dataset-save-scope-delegate'
import type { DataSetSaveState } from './dataset-save-state'
import type { DataSetSaveTransactionDelegate } from './dataset-save-transaction-delegate'
import type { DataSetSaveVerificationDelegate } from './dataset-save-verification-delegate'

/** 构造执行委托所需的协作者。 */
export type DataSetSaveExecutionDelegateOptions = Readonly<{
  /** 为当前委托提供视图或空间操作的宿主。 */
  host: DataSetSaveHost
  /** 记录当前保存阶段的执行与核验状态。 */
  state: DataSetSaveState
  /** 追踪原批次各阶段执行与核验状态的保存日志。 */
  journal: DataSetSaveJournalDelegate
  /** 解析并约束本次请求的目标范围。 */
  scope: DataSetSaveScopeDelegate
  /** 核验原批次的提交结果与保存日志。 */
  verification: DataSetSaveVerificationDelegate
  /** 负责组织同一事务范围内的保存操作。 */
  transaction: DataSetSaveTransactionDelegate
}>

/** 保存执行委托。 */
export class DataSetSaveExecutionDelegate {
  private readonly host: DataSetSaveHost
  private readonly state: DataSetSaveState
  private readonly journal: DataSetSaveJournalDelegate
  private readonly scope: DataSetSaveScopeDelegate
  private readonly verification: DataSetSaveVerificationDelegate
  private readonly transaction: DataSetSaveTransactionDelegate

  /** 连接同一数据集的范围、日志和核验能力，供新批派发与原批续办使用。 */
  constructor(options: DataSetSaveExecutionDelegateOptions) {
    this.host = options.host
    this.state = options.state
    this.journal = options.journal
    this.scope = options.scope
    this.verification = options.verification
    this.transaction = options.transaction
  }

  /** 保存当前实例的一条记录。原批次尚未结算时保留原状态、原草稿，拒绝新的独立保存。 */
  async saveRecord(view: DataView, id: string | number, options?: DataSetSaveRecordOptions): Promise<DataSetSaveChangesResult> {
    if (!this.scope.ownsSaveRecoveryView(view)) throw Error('DATA_SET_SAVE_IDENTITY: 保存视图不属于当前实例')
    if (view.hasUnconfirmedSave) throw Error('DATA_SET_SAVE_UNCONFIRMED: 请核验原保存结果')
    if (this.state.inFlight > 0) throw Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存正在派发或结算')
    if (this.state.journal && !this.state.journal.completed) {
      throw Error('DATA_SET_SAVE_JOURNAL_CONFLICT: 原保存批次尚未结算')
    }
    const selection = {views: [{tableName:view.tableName, viewId:view.viewId, ids:[id]}]}
    const deleting = view.dirtyTracking.isPendingDelete(id)
    const creating = !deleting && view.dirtyTracking.isPendingCreate(id)
    const prepared = this.host.prepareSaveJournal(selection)
    try {
      const result = await this.host.saveChanges(selection)
      const resultError = result.success === false ? result.error : undefined
      const batch = result.data
      const detail = batch?.viewResults[0]
      if (result.success === false || detail?.failedCount || detail?.failedEditingRows) {
        throw Error(detail?.failedErrors[String(id)] ?? result.message ?? resultError?.message ?? '原记录保存失败')
      }
      const receipt = readSingleViewSaveReceipt(batch, view)
      if (!Object.is(result.success, true) || !batch || !receipt
        || !matchesSingleRecordReceipt(receipt, id)
        || receipt.deletedCount !== (deleting ? 1 : 0) || receipt.createdCount !== (creating ? 1 : 0)
        || receipt.savedCount !== (deleting || creating ? 0 : 1)) {
        throw Error('原记录没有已确认的保存回执')
      }
      return batch
    } catch (cause) {
      const current = this.host.readSaveJournal()
      if (prepared.batchId && current.batchId === prepared.batchId) {
        if (current.currentRecoverableAction === 'discard-not-applied') {
          if (options?.discardNotApplied) this.discardRejectedRecordDraft()
          if (this.host.readSaveJournal().batchId === prepared.batchId) this.host.releaseSettledSaveJournal(prepared.batchId)
        } else if (options?.discardNotApplied && current.views.every(item => item.state === 'pending')) {
          this.journal.cancelPreparedSaveJournal(selection, prepared.batchId)
        }
      }
      throw cause
    }
  }

  /** 单记录保存的调用者选择清理时，旧批次仍持有本次草稿的匹配证明。 */
  private discardRejectedRecordDraft(): void {
    const record = this.state.journal?.phases[0]?.views[0]
    if (record?.state !== 'not-applied' || !this.scope.ownsSaveRecoveryView(record.view)) return
    this.state.setDispatchOwner(Symbol())
    this.state.beginInFlight()
    try {
      if (record.matchesPendingDraft()) this.host.discardSaveJournalNotApplied()
    } catch (cause) {
      this.host.logError(`DATA_SET_SAVE_DRAFT_RETAINED: ${toError(cause).message}`)
    } finally {
      this.state.setDispatchOwner(undefined)
      this.state.endInFlight()
    }
  }

  /** 提交本实例单视图的变更，按实际回执结算。未确认提交只经原批次核验。 */
  async saveView(view: DataView): Promise<DataSetViewSaveOutcome> {
    if (!this.scope.ownsSaveRecoveryView(view)) throw Error('DATA_SET_SAVE_IDENTITY: 保存视图不属于当前实例')
    const hasUnconfirmedSave = () => view.hasUnconfirmedSave
    if (hasUnconfirmedSave()) return {state: 'unknown', error: Error('保存结果未知，请核验原提交')}

    let result: CrudResult<DataSetSaveChangesResult>
    try {
      result = await this.host.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId}]})
    } catch (cause) {
      const error = toError(cause)
      const originalUnknown = this.state.journal?.phases.some(phase => phase.views.some(record =>
        record.view === view && record.state === 'unknown' && record.originalError === error))
      const state = hasUnconfirmedSave() || originalUnknown || error instanceof DataSetSaveReceiptError ? 'unknown' : 'failed'
      return {state, error}
    }
    const receipt = result.data
    const resultError = result.success === false ? result.error : undefined
    if (!receipt) return {state: 'failed', error: resultError ?? Error(result.message ?? '缺少保存回执')}

    const confirmed = receipt.createdCount + receipt.savedCount + receipt.deletedCount
    if (!result.success || receipt.failedCount > 0 || receipt.failedEditingRows > 0) {
      const error = resultError ?? Error(result.message ?? '部分或全部变更保存失败')
      return confirmed > 0 ? {state: 'partial', receipt, error} : {state: 'failed', error}
    }
    const empty = confirmed === 0 && receipt.viewCount <= 1 && hasConsistentSaveTotals(receipt)
      && receipt.viewResults.length === 0
    if (!Object.is(result.success, true) || (!empty && !readSingleViewSaveReceipt(receipt, view))) {
      return {state: 'unknown', error: Error('原视图保存回执不一致，请核验原提交')}
    }
    if (confirmed === 0) return {state: 'not-submitted'}
    if (receipt.followUpError) return {state: 'follow-up-failed', receipt, error: receipt.followUpError}
    return {state: 'confirmed', receipt}
  }

  /**
   * 保存 DataSet 范围内的编辑态和 staged 变更。
   *
   * 默认保存所有有变更视图；如果传入 views，则只保存指定视图/行。
   * 场景视图先捕获请求配置与变更，再按原查询 owner 串行分组保存；各来源独立确认，不提供跨来源事务。
   * 中途抛错时已确认视图保留接纳结果，未确认视图保留变更，不返回汇总成功结果；本地 CRUD 视图按资源关系顺序提交。
   * 来源明确持有未知提交时，本轮仅核验所选视图的原捕获，不应用新编辑或派发其他视图；剩余修改须随后显式保存。
   */
  async saveChanges(options: DataSetSaveChangesOptions = {}): Promise<CrudResult<DataSetSaveChangesResult>> {
    if (this.state.dispatchOwner) throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存正在派发或结算')
    const current = this.state.journal
    const currentPhase = current && !current.completed ? current.phases[current.completedPhases] : undefined
    let journal = current && currentPhase
      && this.journal.saveJournalOptionSignature(currentPhase.options) === this.journal.saveJournalOptionSignature(options)
      ? current : this.journal.selectSaveJournal([options])
    if (journal === current && !journal.prepared && journal.phases.length === 1 && this.state.inFlight === 0
      && currentPhase?.views.every(record => record.state === 'not-applied')) {
      journal = this.journal.createSaveJournal([options])
      this.state.setJournal(journal)
    }
    const phase = journal.phases[journal.completedPhases]
    if (!phase) throw new Error('DATA_SET_SAVE_JOURNAL_PHASE: 原保存阶段缺失')
    const records = phase.views.filter(record => record.state !== 'applied' && !record.draftDiscarded)
    if (journal === current && (journal.completedPhases > 0 || records.length < phase.views.length)
      && !records.some(record => record.state === 'unknown' || record.view.hasUnconfirmedSave)) {
      this.journal.assertJournalViews(records.filter(record => record.state === 'pending'), true)
    }
    const effective = journal.prepared || records.length !== phase.views.length
      ? this.journal.journalViewOptions(phase.options, records) : phase.options
    return this.saveWithJournal(journal, phase, effective)
  }

  private async saveWithJournal(
    journal: DataSetSaveJournalRecord,
    phase: DataSetSaveJournalPhaseRecord,
    options: DataSetSaveChangesOptions,
  ): Promise<CrudResult<DataSetSaveChangesResult>> {
    const completion = this.state.completion
    const preflight = Symbol()
    const records = phase.views.filter(record => record.state !== 'applied' && !record.draftDiscarded)
    const includeEditing = options.applyEditingRows ?? true
    const completePhase = options.requireCompletePhase === true && !phase.dispatched
      && !records.some(record => record.view.hasUnconfirmedSave || record.state === 'unknown')
    const releaseWritebacks: Array<() => void> = []
    const stopWritebacks = () => {for (const release of releaseWritebacks.splice(0)) release()}
    const assertCompletePhase: DataSetSaveExecution['assertCompletePhase'] = completePhase ? checkpoint => {
      this.journal.assertJournalViews(records, false)
      if (this.state.journal !== journal || phase.preflight !== preflight || records.length !== phase.views.length || records.some(record =>
        !record.completeIntent?.matches() || (checkpoint !== undefined && !record.completeIntent.matches(false)))) {
        throw Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原整组待派发记录已变化，请重新确认保存')
      }
      if (checkpoint === 'dispatch') stopWritebacks()
    } : undefined
    const dispatchDraftMatches = new Map(records.map(record => {
      const matches = journal.prepared ? record.matchesStagedDraft ?? record.matchesPendingDraft
        : this.journal.captureSaveJournalDraft(record.view, record.ids, includeEditing)
      return [record.view, () => matches(true)] as const
    }))
    phase.preflight = preflight
    this.state.beginInFlight()
    const execution: DataSetSaveExecution = {
      options,
      records,
      dispatchDraftMatches,
      ...(assertCompletePhase === undefined ? {} : {assertCompletePhase}),
      dispatched: new Map(),
      recordDispatch: (view, proof) => {
        phase.dispatched = true
        execution.dispatched.set(view, proof)
      },
      claimDispatch: () => {
        if (phase.preflight !== preflight || this.state.dispatchOwner) {
          throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存正在派发或结算，或预检已失效')
        }
        this.journal.assertJournalViews(execution.records, false)
        assertCompletePhase?.()
        if (!this.state.journal || this.state.journal.completed) this.state.setJournal(journal)
        this.state.setDispatchOwner(preflight)
      },
    }
    let result: CrudResult<DataSetSaveChangesResult>
    try {
      this.journal.assertJournalViews(execution.records, false)
      if (assertCompletePhase) {
        assertCompletePhase()
        for (const record of records) if (record.completeIntent?.recordWriteback) {
          releaseWritebacks.push(observeSaveWritebacks(record.view, record.completeIntent.recordWriteback))
        }
      }
      result = await this.executeSaveChanges(execution)
      this.journal.settleSaveJournal(execution, undefined, result)
      this.journal.refreshSaveJournalCompletion(journal)
    } catch (caught) {
      const error = completePhase && execution.dispatched.size === 0 && !(caught instanceof DataSetSavePreflightError)
        ? new DataSetSavePreflightError(caught) : caught
      if (this.state.dispatchOwner === preflight || phase.preflight === preflight && !this.state.dispatchOwner) {
        this.journal.settleSaveJournal(execution, error)
        this.journal.refreshSaveJournalCompletion(journal)
        if (this.state.completion === completion && !(error instanceof DataSetSaveReceiptError)) {
          this.verification.notifyPartialSave(journal, execution)
        }
      }
      throw error
    } finally {
      stopWritebacks()
      if (this.state.dispatchOwner === preflight) this.state.setDispatchOwner(undefined)
      this.state.endInFlight()
    }
    // 先按原派发证明结算日志。批次矛盾不能触发完成回调，也不能据此重发已落地的写入。
    if (result.success && (!Object.is(result.success, true) || !result.data || !hasConsistentSaveTotals(result.data))) {
      throw new DataSetSaveReceiptError('DATA_SET_SAVE_RECEIPT: 保存批次与视图统计不一致，请核验原提交')
    }
    if (this.state.completion !== completion || !completion) return result
    if (result.success && result.data) {
      try {
        await completion.handler(result, options)
      } catch (error) {
        return { ...result, data: { ...result.data, followUpError: toError(error) } }
      }
    } else this.verification.notifyPartialSave(journal, execution)
    return result
  }

  /**
   * 注册数据集保存的唯一后续动作。可选结算通知同步接收恢复或中断批次中实际确认的分项，
   * 只登记后续工作，不在原核验期间执行写入。取消函数同时释放两个回调。
   */
  setSaveCompletionHandler(
    handler?: DataSetSaveCompletionHandler,
    onRecovered?: DataSetSaveRecoveryHandler,
  ): () => void {
    const previous = this.state.completion
    if ((!handler && onRecovered) || (previous && (previous.handler !== handler || previous.onRecovered !== onRecovered))) {
      throw new Error('DATA_SET_SAVE_COMPLETION_HANDLER: 已存在其他保存后续动作')
    }
    const registration = previous ?? (handler ? {handler, onRecovered} : undefined)
    this.state.setCompletion(registration)
    return () => {
      if (this.state.completion === registration) this.state.setCompletion(undefined)
    }
  }

  private async executeSaveChanges(execution: DataSetSaveExecution): Promise<CrudResult<DataSetSaveChangesResult>> {
    let { options } = execution
    const requested = this.scope.resolveSaveChangesTargets(options).map(target => {
      if (target.ids !== undefined) return target
      const original = execution.records.find(record => record.view === target.view)
      return { view: target.view, ids: original?.ids ?? [] }
    })
    const optionFillSettling = this.host.settleOptionFill()
    if (optionFillSettling !== undefined) await optionFillSettling
    const recovering = requested.some(target => target.view.hasUnconfirmedSave)
    const targets = recovering ? requested.filter(target => target.view.hasUnconfirmedSave) : requested
    if (recovering) options = {...options, applyEditingRows: false}
    const mode = options.mode ?? this.host.getSaveChangesConfig()?.mode ?? 'perView'
    let referenceCheck: Awaited<ReturnType<typeof DataView.prepareQuerySaveDomainReferences>>
    const preparedWrites = new Set<DataView>()
    const saveIntents = new Map<DataView, (includeEditing: boolean) => boolean>()
    const assertDraftMatches = (matches: boolean | undefined): void => {
      if (matches === false) {
        throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原待派发草稿已变化，请重新确认保存')
      }
    }
    try {
      this.scope.assertScenarioSaveTargets(targets, mode, options)
      execution.assertCompletePhase?.()
      if (this.host.getScenarioId() !== undefined) {
        const active = recovering ? [] : targets.filter(target => hasPendingChanges(target.view, target.ids)
          || ((options.applyEditingRows ?? true) && hasEditingChanges(target.view, target.ids)))
        const assertPrepared: Array<() => void> = []
        for (const target of active) {
          execution.assertCompletePhase?.()
          const preparation = target.view.prepareQuerySave({ ...(target.ids === undefined ? {} : { ids: target.ids }),
            includeEditingRows: options.applyEditingRows ?? true })
          if (preparation !== undefined) {
            preparedWrites.add(target.view)
            assertPrepared.push(await preparation)
          }
        }
        for (const check of assertPrepared) check()
        for (const target of active) {
          target.view.assertQuerySaveColumns({ ...(target.ids === undefined ? {} : { ids: target.ids }),
            includeEditingRows: options.applyEditingRows ?? true })
        }
        const checking=DataView.prepareQuerySaveDomainReferences({targets,includeEditingRows:options.applyEditingRows??true})
        if (checking !== undefined) referenceCheck = await checking
        else if (!execution.assertCompletePhase) for (const {view, ids} of active) {
          if (!preparedWrites.has(view)) assertDraftMatches(execution.dispatchDraftMatches.get(view)?.())
          saveIntents.set(view, view[captureDataViewSaveIntent]({
            ...(ids === undefined ? {} : {ids}),
            includeEditingRows: options.applyEditingRows ?? true,
          }).matches)
        }
      }
    } catch (cause) {
      // A failed recovery preflight cannot certify the earlier unknown submission.
      if (recovering) throw cause
      throw new DataSetSavePreflightError(cause)
    }
    execution.claimDispatch()
    if (mode === 'transaction') {
      return this.scope.withCascadeSuspended(() => this.transaction.saveChangesInTransaction(targets, options))
    }

    return this.scope.withCascadeSuspended(async () => {
      referenceCheck?.assertCurrent()
      const result = emptyDataSetSaveChangesResult(targets.length)
      const shouldApplyEditingRows = options.applyEditingRows ?? true
      const querySaves: DataSetScenarioSavePlan[] = []

      for (const target of targets) {
        execution.assertCompletePhase?.()
        const view = target.view
        const shouldApply = shouldApplyEditingRows && hasEditingChanges(view, target.ids)
        const shouldSave = view.hasUnconfirmedSave || hasPendingChanges(view, target.ids)
        if (!shouldApply && !shouldSave) continue
        if (saveIntents.size > 0) {
          try {
            assertDraftMatches(saveIntents.get(view)?.(shouldApplyEditingRows))
          } catch (error) {
            throw new DataSetSavePreflightError(error)
          }
        }

        const viewResult: DataSetSaveChangesViewResult = {
          tableName: view.tableName,
          viewId: view.viewId,
          appliedEditingRows: 0,
          failedEditingRows: 0,
          createdCount: 0,
          savedCount: 0,
          deletedCount: 0,
          failedCount: 0,
          failedIds: [],
          failedErrors: {},
        }

        if (shouldApply) {
          const applyResult = await view.applyEditingRows(target.ids)
          const applyData = applyResult.data
          viewResult.appliedEditingRows = applyData?.appliedCount ?? 0
          viewResult.failedEditingRows = applyData?.failedCount ?? 0
          if (applyData) {
            viewResult.failedIds.push(...applyData.failedIds)
            Object.assign(viewResult.failedErrors, applyData.failedErrors)
          }
        }

        if (viewResult.failedEditingRows === 0 && (shouldSave || viewResult.appliedEditingRows > 0)) {
          if (this.host.getScenarioId() !== undefined) querySaves.push({ target, viewResult })
          else {
            execution.recordDispatch(view, true)
            const record = execution.records.find(item => item.view === view)
            if (record) record.matchesPendingDraft = this.journal.captureSaveJournalDraft(view, record.ids)
            const saveResult = await view.saveChanges(target.ids)
            const saveData = saveResult.data
            if (saveData) {
              viewResult.createdCount = saveData.createdCount
              viewResult.savedCount = saveData.savedCount
              viewResult.deletedCount = saveData.deletedCount
              viewResult.failedCount = saveData.failedCount
              viewResult.failedIds.push(...saveData.failedIds)
              for (const [id, message] of Object.entries(saveData.failedErrors)) {
                viewResult.failedErrors[id] = message
              }
            } else if (!saveResult.success) {
              viewResult.failedCount = 1
              viewResult.failedErrors['*'] = saveResult.message ?? saveResult.error?.message ?? '保存失败'
            }
          }
        }

        mergeViewResult(result, viewResult)
      }

      if (execution.assertCompletePhase) {
        execution.assertCompletePhase('staged')
        if (querySaves.length !== execution.records.length) throw Error('DATA_SET_SAVE_JOURNAL_CHANGED: 暂存未覆盖原整组记录')
      }

      if (querySaves.length > 0) {
        try {
          for (const {target} of querySaves) assertDraftMatches(saveIntents.get(target.view)?.(false))
        } catch (error) {
          throw new DataSetSavePreflightError(error)
        }
        const selected = querySaves.map(({ target }) => {
          const record = execution.records.find(item => item.view === target.view)
          if (!record || recovering && record.state === 'unknown' && record.dispatch?.matchesUnconfirmed(target.view) !== true) return target
          if (!recovering) record.matchesPendingDraft = this.journal.captureSaveJournalDraft(target.view, record.ids)
          return { ...target, ...(execution.assertCompletePhase === undefined ? {} : {
            assertFirstDispatch: () => execution.assertCompletePhase?.('dispatch'),
          }), recordDispatch: (proof: DataViewSaveDispatchProof) => {
            execution.recordDispatch(target.view, proof)
          } }
        })
        const saved = await (referenceCheck===undefined?DataView.saveQueryViews(selected):referenceCheck.save(selected))
        if (saved.length !== querySaves.length) throw new DataSetSaveReceiptError('DATA_SET_SAVE_RECEIPT: 视图保存统计数量不符')
        querySaves.forEach((plan, index) => {
          const item = saved[index]
          const saveData = item?.data
          if (saveData === undefined || (item?.success !== true && !(item?.success === false && saveData.failedCount > 0))) {
            throw new DataSetSaveReceiptError('DATA_SET_SAVE_RECEIPT: 缺少有效的视图保存统计')
          }
          Object.assign(plan.viewResult, saveData)
          if (plan.viewResult.tableName !== plan.target.view.tableName || plan.viewResult.viewId !== plan.target.view.viewId) {
            throw new DataSetSaveReceiptError('DATA_SET_SAVE_RECEIPT: 保存统计与原视图不符')
          }
          result.createdCount += saveData.createdCount
          result.savedCount += saveData.savedCount
          result.deletedCount += saveData.deletedCount
          result.failedCount += saveData.failedCount
          if (saveData.failedCount > 0) result.failedViews.push({ tableName: plan.target.view.tableName, viewId: plan.target.view.viewId })
        })
      }

      const success = result.failedCount === 0 && result.failedEditingRows === 0
      const message = success
        ? `保存 ${result.viewResults.length} 个视图：新增 ${result.createdCount}，更新 ${result.savedCount}，删除 ${result.deletedCount}`
        : `保存 ${result.viewResults.length} 个视图存在失败：编辑态失败 ${result.failedEditingRows}，提交失败 ${result.failedCount}`
      return success ? { success: true, message, data: result } : { success: false, message, data: result }
    })
  }

  /**
   * 按阶段顺序提交跨来源变更（如先数据库正式记录、再文件引用）；不提供事务。
   * 每阶段必须显式列出视图；前一阶段的视图全部确认且无待提交变更后才进入下一阶段。
   * 失败或结果未确认时停止并返回已执行阶段的回执；再次调用从首个仍有未确认或待提交变更的阶段继续，
   * 未确认提交交原执行器核验，不重放已完成阶段。
   */
  async saveChangesInPhases(phases: readonly DataSetSaveChangesOptions[]): Promise<DataSetPhasedSaveResult> {
    if (this.state.dispatchOwner) throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存正在派发或结算')
    if (phases.length === 0) throw new Error('DATA_SET_PHASED_SAVE: 至少需要一个阶段')
    for (const [index, phase] of phases.entries()) {
      if (!phase.views?.length) throw new Error(`DATA_SET_PHASED_SAVE: 第 ${index + 1} 阶段必须显式列出视图`)
      if (phase.mode === 'transaction') throw new Error('DATA_SET_PHASED_SAVE: 分阶段提交不提供事务')
    }
    return this.runSaveJournalPhases(this.journal.selectSaveJournal(phases))
  }

  private async runSaveJournalPhases(journal: DataSetSaveJournalRecord): Promise<DataSetPhasedSaveResult> {
    const visible = this.state.journal === journal
    const results: Array<CrudResult<DataSetSaveChangesResult>> = []
    for (const phase of journal.phases.slice(journal.completedPhases)) {
      if (visible && this.state.journal !== journal) {
        throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原批次已退出')
      }
      const records = phase.views.filter(record => record.state !== 'applied' && !record.draftDiscarded)
      if (records.length === 0) continue
      this.journal.assertJournalViews(records, true)
      const result = await this.saveWithJournal(journal, phase, this.journal.journalViewOptions(phase.options, records))
      results.push(result)
      if (!result.success || records.some(record => record.state !== 'applied' && !record.draftDiscarded)) break
    }
    this.journal.refreshSaveJournalCompletion(journal)
    return { success: journal.completed, completedPhases: journal.completedPhases, results }
  }

  /** Resume only unfinished targets resolved by the original batch. */
  async continueSaveJournal(): Promise<DataSetPhasedSaveResult> {
    const journal = this.state.journal
    if (!journal) return {success: true, completedPhases: 0, results: []}
    if (this.host.isDestroyed()) throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原 DataSet 已释放')
    if (journal.phases.some(phase => phase.views.some(view =>
      view.state === 'unknown' || view.state === 'not-applied' && !view.draftDiscarded))) {
      throw new Error('DATA_SET_SAVE_JOURNAL_RECOVERY: 请先核验未知提交并显式丢弃已证明未应用的草稿')
    }
    if (this.state.dispatchOwner) throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原保存仍在执行')
    return this.runSaveJournalPhases(journal)
  }
}

/** 汇总异常不等于原写入被拒绝。调用方须按原批次核验，不得自动重发。 */
class DataSetSaveReceiptError extends Error {}
