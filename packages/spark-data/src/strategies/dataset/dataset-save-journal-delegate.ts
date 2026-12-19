/**
 * @module @spark-appworks/spark-data:strategies/dataset-save-journal-delegate
 * 职责：DataSet 原保存批次日志——草稿捕获、批次创建/选择/预备、取消、放弃、释放、结算投影、保留与丢弃已证明未应用的草稿。
 * 边界：不派发保存、不核验未知提交；日志指针、批次序号与在途计数由共享的 DataSetSaveState 持有，只经其窄方法读写。
 * AI用途：追踪原批捕获和结算，核对取消、放弃与丢弃未应用草稿的不同前提。
 */

import { saveRecoveryDigest } from '../../core/save-recovery-evidence'
import type {
  CrudResult, DataSetSaveChangesOptions, DataSetSaveChangesResult, DataSetSaveJournal, DataSetSaveJournalPhase,
  DataSetSaveJournalView, DataSetSaveRecoverableAction,
} from '../../types'
import { captureDataViewSaveIntent, captureDataViewPendingDraft, type DataView } from '../../data-view/data-view'
import type {
  DataSetSaveExecution, DataSetSaveJournalRecord, DataSetSaveJournalViewRecord,
} from '../../dataset/dataset-save-journal-types'
import { DataSetSavePreflightError } from '../../dataset/dataset-save-journal-types'
import { confirmedSaveRowCount } from '../../dataset/dataset-save-journal-support'
import type { DataSetSaveHost } from './dataset-save-host'
import type { DataSetSaveScopeDelegate } from './dataset-save-scope-delegate'
import type { DataSetSaveState } from './dataset-save-state'

/** 保存日志委托。 */
export class DataSetSaveJournalDelegate {
  /**
   * @param host 本 DataSet 的窄宿主。
   * @param state 共享保存状态。
   * @param scope 保存范围委托；创建日志时解析目标视图。
   */
  constructor(
    private readonly host: DataSetSaveHost,
    private readonly state: DataSetSaveState,
    private readonly scope: DataSetSaveScopeDelegate,
  ) {}

  private saveJournalIds(view: DataView, selected?: Array<string | number>): Array<string | number> {
    if (selected !== undefined) return [...new Set(selected)]
    const ids = new Set<string | number>([
      ...view.dirtyTracking.pendingCreateIds,
      ...view.dirtyTracking.dirtyRowIds,
      ...view.dirtyTracking.pendingDeleteIds,
      ...view.editingRows.map(row => view.getPkKey(row)).filter((id): id is string | number => id !== undefined),
    ])
    return [...ids]
  }

  private saveJournalPendingSignature(view: DataView, ids: ReadonlyArray<string | number>, includeEditing = true): string {
    return saveRecoveryDigest(JSON.stringify(ids.map(id => ({
      id,
      row: view.rows.find(candidate => view.getPkKey(candidate) === id),
      ...(includeEditing ? {editing: view.getEditingRow(id)} : {}),
      dirty: view.getDirtyChanges(id),
      create: view.dirtyTracking.isPendingCreate(id),
      change: view.dirtyTracking.hasPendingChanges(id),
      delete: view.dirtyTracking.isPendingDelete(id),
    }))))
  }

  /** 捕获原始草稿以核对恢复后的差异。 */
  captureSaveJournalDraft(view: DataView, ids: ReadonlyArray<string | number>, includeEditing = true): (allowWithdrawn?: boolean) => boolean {
    const captures = ids.map(id => ({
      id,
      matches: view[captureDataViewPendingDraft](id, includeEditing),
      signature: this.saveJournalPendingSignature(view, [id], includeEditing),
    }))
    return (allowWithdrawn = false) => captures.every(({id, matches, signature}) => {
      if (allowWithdrawn && (!includeEditing || !view.hasEditingChanges(id)) && !view.dirtyTracking.hasPendingChanges(id)) return true
      return matches() && this.saveJournalPendingSignature(view, [id], includeEditing) === signature
    })
  }

  /** 确认不占用批次。只校验本轮会提交的行，未选的编辑不阻断。 */
  captureSaveTarget(options: DataSetSaveChangesOptions) {
    const signature = this.saveJournalOptionSignature(options)
    const editing = options.applyEditingRows !== false
    const pending = (view: DataView, ids?: Array<string | number>) => this.saveJournalIds(view,ids)
      .filter(id => view.dirtyTracking.hasPendingChanges(id) || (editing && view.hasEditingChanges(id)))
    const targets = this.scope.resolveSaveChangesTargets(options).map(({view,ids}) => {
      const keys = pending(view,ids)
      const draft = this.captureSaveJournalDraft(view,keys,editing)
      const unconfirmed = view.hasUnconfirmedSave
      // 确认期间只读恢复与写入不能互换，即使待编辑行和值完全相同。
      const awaitingPermissions = view.hasPendingSavedRowPermissions
      const journal = unconfirmed ? this.state.journal : undefined
      return {view, matches: (selected?: Array<string | number>) =>
        this.scope.ownsSaveRecoveryView(view) && view.hasUnconfirmedSave === unconfirmed
        && view.hasPendingSavedRowPermissions === awaitingPermissions
        && (!unconfirmed || this.state.journal === journal) && pending(view,selected).length === keys.length && draft()}
    })
    return (current: DataSetSaveChangesOptions) => {
      if (this.host.isDestroyed() || signature !== this.saveJournalOptionSignature(current)) return false
      const actual = this.scope.resolveSaveChangesTargets(current)
      return actual.length === targets.length && actual.every(({view,ids},i) => {
        const original = targets[i]
        return original?.view === view && original.matches(ids)
      })
    }
  }

  /** 为新批次建立分阶段的保存日志。 */
  createSaveJournal(phases: readonly DataSetSaveChangesOptions[]): DataSetSaveJournalRecord {
    if (this.host.getScenarioId() === undefined && phases.some(options => options.requireCompletePhase)) {
      throw Error('DATA_SET_SAVE_JOURNAL_SCOPE: 整组预检需要正式场景保存')
    }
    const built = phases.map(options => ({
      options: {
        ...(options.views === undefined ? {} : {views: options.views.map(view => ({...view, ...(view.ids === undefined ? {} : {ids: [...view.ids]})}))}),
        ...(options.applyEditingRows === undefined ? {} : {applyEditingRows: options.applyEditingRows}),
        ...(options.requireCompletePhase === undefined ? {} : {requireCompletePhase: options.requireCompletePhase}),
        ...(options.mode === undefined ? {} : {mode: options.mode}),
        ...(options.transaction === undefined ? {} : {transaction: {...options.transaction}}),
      },
      views: this.scope.resolveSaveChangesTargets(options).flatMap(target => {
        const ids = this.saveJournalIds(target.view, target.ids)
        if (ids.length === 0 && !target.view.hasUnconfirmedSave) return []
        const table = target.view.dataTable
        if (this.host.getScenarioId() !== undefined && table?.dataSet !== this.host.getDataSet()) {
          throw new Error('DATA_SET_SAVE_IDENTITY: 保存视图不属于当前场景运行实例')
        }
        const owner: DataSetSaveJournalView['owner'] = table?.resourceType === 'command' ? 'command'
          : table?.resourceType === 'file'
            ? table.resourceId === 'pagedata.json' || table.resourceId?.startsWith('pagedata:') ? 'pagedata' : 'file'
            : 'database'
        return [{
          view: target.view, tableName: target.view.tableName, viewId: target.view.viewId, ids,
          resourceType: table?.modelBinding !== undefined && table.resourceType === undefined
            ? 'database-table' : table?.resourceType, owner, state: 'pending' as const, confirmedCount: 0,
          originalError: undefined, matchesPendingDraft: this.captureSaveJournalDraft(target.view, ids), draftDiscarded: false,
          ...(options.requireCompletePhase ? {completeIntent: target.view[captureDataViewSaveIntent]({ids,
            includeEditingRows: options.applyEditingRows ?? true}, true)} : {}),
          ...(options.applyEditingRows === false ? {matchesStagedDraft: this.captureSaveJournalDraft(target.view, ids, false)} : {}),
        }]
      }),
    }))
    return {
      batchId: `${this.host.getScenarioId() ?? this.host.getDataSetName()}:${this.state.nextBatchSequence()}`,
      phases: built, prepared: false, completedPhases: 0, completed: false, retainedDraft: false,
    }
  }

  /** 按批次及目标选择对应的保存日志。 */
  selectSaveJournal(phases: readonly DataSetSaveChangesOptions[], prepare = false): DataSetSaveJournalRecord {
    const current = this.state.journal
    if (current && !current.completed) {
      if (this.saveJournalMatches(phases, current)) return current
      if (prepare || current.prepared) throw new Error('DATA_SET_SAVE_JOURNAL_CONFLICT: 原保存批次未结束或目标不匹配')
    }
    const journal = this.createSaveJournal(phases)
    if (!current || current.completed) this.state.setJournal(journal)
    return journal
  }

  /** Capture the view instances and row selection before any asynchronous preflight. */
  prepareSaveJournal(options: DataSetSaveChangesOptions = {}): DataSetSaveJournal {
    this.selectSaveJournal([options], true).prepared = true
    return this.host.readSaveJournal()
  }

  /** 返回仍可以首次派发的同一单阶段批次选项。调用者在同一同步段进入执行器。 */
  preparedSaveOptions(batchId: string): DataSetSaveChangesOptions {
    const current = this.state.journal, phase = current?.phases[0]
    if (!current?.prepared || current.batchId !== batchId || current.phases.length !== 1 || current.completed || !phase
      || phase.views.some(view => view.state !== 'pending' || view.draftDiscarded)
      || this.state.inFlight > 0 || this.state.dispatchOwner || this.host.isDestroyed()) {
      throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 原准备批次已变化、派发或结算')
    }
    return phase.options
  }

  /** Capture the ordered phases under the same journal. */
  prepareSaveJournalPhases(phases: readonly DataSetSaveChangesOptions[]): DataSetSaveJournal {
    if (phases.length === 0) throw new Error('DATA_SET_SAVE_JOURNAL_PHASE: 至少需要一个阶段')
    this.selectSaveJournal(phases, true).prepared = true
    return this.host.readSaveJournal()
  }

  /** 提取比较两次保存选项的签名。 */
  saveJournalOptionSignature(options:DataSetSaveChangesOptions):string{
    const canonical=(value:unknown):unknown=>{
      if(Array.isArray(value))return value.map(canonical)
      if(value!==null&&typeof value==='object')return Object.fromEntries(
        Object.entries(value).sort(([left],[right])=>left.localeCompare(right)).map(([key,item])=>[key,canonical(item)]))
      return value
    }
    const value={applyEditingRows:options.applyEditingRows,requireCompletePhase:options.requireCompletePhase,mode:options.mode,transaction:options.transaction,
      views:options.views===undefined?'all':options.views.map(view=>({tableName:view.tableName,viewId:view.viewId,ids:view.ids}))}
    return JSON.stringify(canonical(value))
  }

  private saveJournalMatches(
    phases: readonly DataSetSaveChangesOptions[],
    journal = this.state.journal,
  ): boolean {
    return journal?.phases.length === phases.length && phases.every((phase, index) => {
      const stored = journal.phases[index]
      return stored !== undefined && this.saveJournalOptionSignature(phase) === this.saveJournalOptionSignature(stored.options)
    })
  }

  /** 解析保存日志中指定视图的处理范围。 */
  journalViewOptions(
    options: DataSetSaveChangesOptions,
    records: readonly DataSetSaveJournalViewRecord[],
  ): DataSetSaveChangesOptions {
    return { ...options, views: records.map(({ tableName, viewId, ids }) => ({ tableName, viewId, ids: [...ids] })) }
  }

  /** 检查目标视图与日志登记是否一致。 */
  assertJournalViews(records: readonly DataSetSaveJournalViewRecord[], checkDraft: boolean): void {
    for (const record of records) {
      const view = this.host.getView(record.tableName, record.viewId)
      if (view !== record.view || view.destroyed
        || (checkDraft && record.state !== 'unknown' && !(record.completeIntent?.matches() ?? record.matchesPendingDraft()))) {
        throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原待派发范围的视图或草稿已变化')
      }
    }
  }

  /** Cancel an explicitly prepared, never-dispatched save journal without touching view drafts. */
  cancelPreparedSaveJournal(options:DataSetSaveChangesOptions={},batchId?:string|null):DataSetSaveJournal{
    const journal=this.state.journal
    if(!journal||batchId!==undefined&&journal.batchId!==batchId||!this.saveJournalMatches([options]))return this.host.readSaveJournal()
    if(journal.phases.some(phase=>phase.dispatched === true || phase.views.some(view=>view.state!=='pending'
      &&!(view.state==='not-applied'&&view.originalError instanceof DataSetSavePreflightError)))){
      throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 已派发或目标不匹配的保存不能取消')
    }
    if(journal.phases.some(phase=>phase.views.some(record=>{
      const view=this.host.getView(record.tableName,record.viewId)
      return view?.mutating===true||view?.hasUnconfirmedSave===true
    })))throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存已派发，不能取消')
    if(this.state.inFlight>0)throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存预检仍在执行，不能取消')
    this.state.setJournal(undefined)
    return this.host.readSaveJournal()
  }

  /** Explicitly abandon an unresolved journal after the owner has abandoned its source attempts. */
  abandonPreparedSaveJournal(batchId:string):DataSetSaveJournal{
    const journal=this.state.journal
    if(!journal)return this.host.readSaveJournal()
    if(journal.batchId!==batchId)throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 原保存批次已变化')
    if(journal.completed)throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 已完成批次不能放弃')
    if(this.state.inFlight>0)throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 保存仍在执行，不能放弃')
    if(journal.phases.some(phase=>phase.views.some(record=>record.state==='unknown'
      &&this.host.getView(record.tableName,record.viewId)?.hasUnconfirmedSave===true))){
      throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原来源仍持有未核验提交，不能放弃')
    }
    this.state.setJournal(undefined)
    return this.host.readSaveJournal()
  }

  /** Release a fully settled journal while preserving edits made after its original capture. */
  releaseSettledSaveJournal(batchId:string):DataSetSaveJournal{
    const journal=this.state.journal
    if(!journal)return this.host.readSaveJournal()
    if(journal.batchId!==batchId)throw new Error('DATA_SET_SAVE_JOURNAL_BATCH: 原保存批次已变化')
    if(this.state.inFlight>0)throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原保存仍在执行')
    const views=journal.phases.flatMap(phase=>phase.views)
    if(views.some(view=>view.state==='pending'||view.state==='unknown')){
      throw new Error('DATA_SET_SAVE_JOURNAL_ACTIVE: 原保存仍有未结算来源')
    }
    if(!views.some(view=>view.state==='not-applied'||view.state==='applied'))return this.host.readSaveJournal()
    this.state.setJournal(undefined)
    return this.host.readSaveJournal()
  }

  /** 按实际回执核定批次的处理结果。 */
  settleSaveJournal(
    execution: DataSetSaveExecution,
    error?: unknown,
    result?: CrudResult<DataSetSaveChangesResult>,
  ): void {
    const failure = error === undefined ? undefined : error instanceof Error ? error : new Error(String(error))
    for (const record of execution.records) {
      if (record.state === 'applied' || record.draftDiscarded) continue
      const dispatched = execution.dispatched.get(record.view)
      const receipt = result?.data?.viewResults.find(view => view.tableName === record.tableName && view.viewId === record.viewId)
      if (dispatched !== undefined && dispatched !== true) {
        record.state = dispatched.outcome()
        if (record.state === 'unknown') record.dispatch = dispatched
        else delete record.dispatch
      } else if (record.state === 'unknown') {
        continue
      } else {
        if (receipt && receipt.failedCount + receipt.failedEditingRows > 0) {
          record.state = 'not-applied'
        } else if (confirmedSaveRowCount(receipt) > 0) {
          record.state = 'applied'
        } else if (dispatched === true || failure instanceof DataSetSavePreflightError) {
          record.state = 'not-applied'
        } else if (result && !record.view.destroyed
          && !record.ids.some(id => record.view.dirtyTracking.hasPendingChanges(id) || record.view.hasEditingChanges(id))) {
          record.state = 'not-applied'
          record.draftDiscarded = true
        }
      }
      if (record.state === 'applied') {
        record.confirmedCount = confirmedSaveRowCount(dispatched === true ? receipt : dispatched?.receipt() ?? receipt)
      }
      if (record.state === 'unknown' || record.state === 'not-applied' && !record.draftDiscarded) {
        record.originalError ??= failure ?? result?.error ?? (result?.success === false ? new Error(result.message ?? '保存未完成') : undefined)
      }
    }
  }

  /** 重新检查各项确认状态并更新批次进度。 */
  refreshSaveJournalCompletion(journal = this.state.journal): void {
    if (!journal) return
    let completed = 0
    for (const phase of journal.phases) {
      if (phase.views.every(view => view.state === 'applied' || view.draftDiscarded)) completed++
      else break
    }
    journal.completedPhases = completed
    journal.completed = completed === journal.phases.length
  }

  /** Current immutable projection of the original save batch; later drafts never replace an unresolved journal. */
  projectSaveJournal(): DataSetSaveJournal {
    const journal = this.state.journal
    if (!journal) return Object.freeze({
      batchId: null, completed: false, completedPhases: 0, originalError: undefined,
      currentRecoverableAction: 'none', retainedDraft: false, phases: Object.freeze([]), views: Object.freeze([]),
    })
    const project = (record: DataSetSaveJournalViewRecord): DataSetSaveJournalView => Object.freeze({
      tableName: record.tableName, viewId: record.viewId, ids: Object.freeze([...record.ids]),
      resourceType: record.resourceType, owner: record.owner,
      completed: record.state === 'applied' || record.draftDiscarded,
      state: record.state, confirmedCount: record.confirmedCount, originalError: record.originalError,
    })
    const phases: DataSetSaveJournalPhase[] = journal.phases.map((phase, index) => {
      const views = phase.views.map(project)
      const state: DataSetSaveJournalPhase['state'] = views.every(view => view.completed) ? 'completed'
        : views.some(view => view.state === 'unknown') ? 'unknown'
          : views.some(view => view.state === 'not-applied') ? 'not-applied' : 'pending'
      return Object.freeze({index, completed: state === 'completed', state, views: Object.freeze(views),
        ...(phase.dispatched === undefined ? {} : {dispatched: phase.dispatched})})
    })
    const views = Object.freeze(phases.flatMap(phase => phase.views))
    const originalError = views.find(view => view.originalError)?.originalError
    const hasUnknown = views.some(view => view.state === 'unknown')
    const hasNotApplied = views.some(view => view.state === 'not-applied' && !view.completed)
    const action: DataSetSaveRecoverableAction = journal.completed ? 'none'
      : hasUnknown ? 'verify-original-receipt'
        : hasNotApplied ? 'discard-not-applied'
          : journal.retainedDraft ? 'retain-draft' : 'continue-phase'
    return Object.freeze({
      batchId: journal.batchId, completed: journal.completed, completedPhases: journal.completedPhases,
      originalError, currentRecoverableAction: action, retainedDraft: journal.retainedDraft,
      phases: Object.freeze(phases), views,
    })
  }

  /** Retain the original draft and journal without cancelling, replaying, or replacing it. */
  retainSaveJournalDraft(): DataSetSaveJournal {
    if (this.state.journal) this.state.journal.retainedDraft = true
    return this.host.readSaveJournal()
  }

  /** Discard only a still-identical draft proven not applied; late edits force retention instead. */
  discardSaveJournalNotApplied(): DataSetSaveJournal {
    if (this.host.isDestroyed()) throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原 DataSet 已释放')
    const journal = this.state.journal
    if (!journal || journal.phases.some(phase => phase.views.some(view => view.state === 'unknown'))) {
      throw new Error('DATA_SET_SAVE_JOURNAL_UNKNOWN: 未确认提交不能丢弃')
    }
    const selected = journal.phases.flatMap(phase => phase.views)
      .filter(view => view.state === 'not-applied' && !view.draftDiscarded)
    if (selected.length === 0) return this.host.readSaveJournal()
    for (const record of selected) {
      const view = this.host.getView(record.tableName, record.viewId)
      if (!view || view !== record.view || view.hasUnconfirmedSave
        || !record.matchesPendingDraft()) {
        throw new Error('DATA_SET_SAVE_JOURNAL_CHANGED: 原未应用草稿已变化，请保留而非覆盖或丢弃')
      }
    }
    for (const record of selected) {
      const view = this.host.getView(record.tableName, record.viewId)
      if (!view) throw new Error('DATA_SET_SAVE_JOURNAL_SCOPE: 原视图已释放')
      view.discardPendingChanges(record.ids)
      record.draftDiscarded = true
    }
    journal.retainedDraft = false
    this.refreshSaveJournalCompletion()
    return this.host.readSaveJournal()
  }
}
