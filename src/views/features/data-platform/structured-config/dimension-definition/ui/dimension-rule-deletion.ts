/**
 * @module app:views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-deletion
 * 职责：按原规则及两组子项分阶段删除，处理核验、续办和原键回读。
 * 边界：只接受完整的按规则查询，原批次已生效的子项不得重复删除。
 * AI用途：按子项和主规则的回执决定下一步，续办前重读已清空的子项。
 */
import {DataViewSaveNotAppliedError, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {isRecord, toErrorMessage} from '@spark-appworks/spark-utils'
import {readFormalRecordAbsence} from '@/platform-adapters/data-space/formal-record-absence'

/** 维度规则、条件或结果记录的原生行键，保留数字与字符串的区别。 */
type Id = string | number
/** 保留同一次规则删除所用的视图、原键、查询及暂存快照。 */
type Target = Readonly<{
  /** 规则或一组子项的原视图。 */
  view: DataView
  /** 本次选定的正式行键，空子项也保留视图。 */
  ids: readonly Id[]
  /** 删除准备时的查询参数。 */
  context: string
  /** 本次暂存的删除快照，用来拒绝同键重建的草稿。 */
  drafts: Map<Id, object>
  /** 校验准备阶段读取的正式结果是否仍有效。 */
  assertRead: () => void
}>
/** 一次删除的规则主视图、按条件与结果排序的子视图和目标规则键。 */
type DeleteCommand = Readonly<{
  /** 本次移除的维度规则原记录。 */
  rule: DataView;
  /** 当前目标下需要一并核对的下级记录。 */
  children: readonly DataView[];
  /** 用于操作及回读本次原记录的正式行键。 */
  id: Id
}>

/** 跨子项及主规则的删除进度，保存原批次和失败信息以支持核验、明确续办或仅回读。 */
export type DimensionRuleDeletion = {
  /** 用于操作及回读本次原记录的正式行键。 */
  id: Id
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet: DataSet
  /** 本次提交明确包含的目标记录。 */
  targets: readonly Target[]
  /** 区分本轮删除的提交与恢复阶段。 */
  phase: 'continue' | 'pending' | 'verify' | 'settle' | 'reload' | 'broken' | 'done'
  /** 保存原提交或回读未完成的依据。 */
  failure?: Error | undefined
  /** 向调用方说明当前处理结果或阻断原因。 */
  message: string
  /** 在保存日志中定位本次提交的批次。 */
  batchId?:string
}

function assertCurrent(state: DimensionRuleDeletion): void {
  if (state.dataSet.destroyed || state.targets.some(target => target.view.dataSet !== state.dataSet
    || state.dataSet.getView(target.view.tableName, target.view.viewId) !== target.view
    || JSON.stringify(target.view.queryContext) !== target.context)) {
    throw new Error('规则删除的原查询身份已变化')
  }
}
function selectors(targets: readonly Target[]) {
  return targets.map(target => ({tableName: target.view.tableName, viewId: target.view.viewId, ids: [...target.ids]}))
}
function pending(state: DimensionRuleDeletion): Target[] {
  return state.targets.filter(target => target.view.hasUnconfirmedSave)
}
function assertOwned(state: DimensionRuleDeletion): void {
  assertCurrent(state)
  for (const target of state.targets) {
    const tracking = target.view.dirtyTracking
    for (const [id, original] of target.drafts) {
      if (tracking.isPendingDelete(id) && tracking.getPendingDeleteSnapshot(id) !== original) {
        throw new Error('规则删除草稿已变化，请重新确认，原命令不能接管')
      }
    }
    if (target.view.hasEditingChanges() || tracking.pendingCreateIds.size || tracking.dirtyRowIds.size
      || [...tracking.pendingDeleteIds].some(id => !target.ids.includes(id))) {
      throw new Error('规则删除视图还有其他待处理修改，不能自动丢弃')
    }
  }
}

/** 只接受登记的按规则键查询，额外筛选后的空集无法证明没有子项。 */
function coversRule(view: DataView): boolean {
  const filter = view.filterExpression
  return !view.scopeFilter && !!filter && 'field' in filter && filter.field === 'rule_id' && filter.operator === 'eq'
    && isRecord(filter.value) && filter.value['Type'] === 'GetInputParam' && filter.value['ParamName'] === 'ruleId'
}

export async function stageRuleDeletion({rule, children, id}: DeleteCommand): Promise<DimensionRuleDeletion> {
  const dataSet = rule.dataSet
  if (!dataSet || children.some(child => child.dataSet !== dataSet)) throw new Error('规则删除缺少同一DataSet')
  const header = rule.rows.find(row => rule.getPkKey(row) === id)
  if (!header || dataSet.getView('Bil_Dimension_Rule', 'default') !== rule) throw new Error('规则原目标已失效')
  const account = header['account_set_id']
  if (typeof account !== 'string' || !account.trim()) throw new Error('规则账套不可确认')
  rule.captureReadRow(header, [rule.primaryKey, 'account_set_id'])()
  const sources = ['Bil_Dimension_Rule_Condition', 'Bil_Dimension_Rule_Result'].map(model => dataSet.getView(model, 'byRule'))
  if (children.length !== sources.length || children.some((child, index) =>
    sources[index] !== child || child.queryContext['ruleId'] !== String(id)
    || !coversRule(child) || !child.isCompleteResult())) throw new Error('规则子项来源错误或未完整读取')
  const targets: Target[] = children.map(view => ({view, assertRead: view.captureReadResult(), drafts: new Map(), ids: view.rows.map(row => {
    view.captureReadRow(row, [view.primaryKey, 'rule_id', 'account_set_id'])()
    if (row['account_set_id'] !== account) throw new Error('规则子项账套不匹配')
    const childId = view.getPkKey(row)
    if (childId === undefined || String(row['rule_id'] ?? '') !== String(id)) throw new Error('规则子项缺少原生身份或归属不匹配')
    return childId
  }), context: JSON.stringify(view.queryContext)}))
  targets.push({view: rule, assertRead: rule.captureReadResult(), drafts: new Map(), ids: [id], context: JSON.stringify(rule.queryContext)})
  if (targets.some(target => new Set(target.ids).size !== target.ids.length)) throw new Error('规则删除目标身份不唯一')

  const state: DimensionRuleDeletion = {id, dataSet, targets, phase: 'continue', message: ''}
  for (const target of targets) target.view.assertResultReplacementAllowed()
  try {
    for (const target of targets) for (const rowId of target.ids) {
      for (const source of targets) source.assertRead()
      assertCurrent(state)
      if (await target.view.removeRow(rowId) !== true) throw new Error(`记录 ${String(rowId)} 删除准备失败`)
      const draft = target.view.dirtyTracking.getPendingDeleteSnapshot(rowId)
      if (!draft) throw new Error('规则删除缺少原暂存身份')
      target.drafts.set(rowId, draft)
    }
    assertCurrent(state)
    return state
  } catch (cause) {
    assertCurrent(state)
    for (const target of targets) {
      for (const [rowId, original] of target.drafts) {
        if (target.view.dirtyTracking.getPendingDeleteSnapshot(rowId) === original) target.view.discardPendingChanges([rowId])
      }
    }
    throw cause
  }
}

async function reload(state: DimensionRuleDeletion, requireDeleted: boolean): Promise<void> {
  state.phase = 'reload'
  const reads: Array<() => void> = []
  for (const target of state.targets) {
    assertCurrent(state)
    if (requireDeleted && target !== state.targets.at(-1) && !coversRule(target.view)) throw new Error('规则子项查询范围已变化')
    const result = await target.view.requestRefresh({defer: false})
    if (result.refreshStatus !== 'read') throw new Error(result.message ?? '删除回读未完成')
    reads.push(target.view.captureReadResult())
    if (requireDeleted && target.ids.length) {
      await readFormalRecordAbsence({view: target.view, ids: target.ids, queryContext: {...target.view.queryContext},
        assertCurrent: () => assertCurrent(state)})
    }
  }
  assertCurrent(state)
  for (const check of reads) check()
  if (requireDeleted) {
    const rule = state.targets.at(-1)
    if (!rule || rule.view.rows.some(row => rule.view.getPkKey(row) === state.id)
      || state.targets.slice(0, -1).some(target => !target.view.isCompleteResult(0))) {
      throw new Error('正式回读未确认规则和全部子项已删除')
    }
  }
  state.phase = 'done'
  state.message = requireDeleted ? '规则已删除并回读确认' : `已放弃未保存的本地删除，请核对规则 ${String(state.id)} 的实际结果`
}

function fail(state: DimensionRuleDeletion, cause: unknown): void {
  const unresolved = pending(state)
  if (unresolved.length) {
    if (cause instanceof Error && unresolved.every(target => target.view.hasUnconfirmedSaveFor(target.ids, cause))) {
      state.failure = cause
      state.phase = 'verify'
      state.message = `${toErrorMessage(cause)}；请核验原删除结果，勿重复提交`
    } else {
      state.phase = 'broken'
      state.message = '待核验删除不属于本次操作，请保留原状态并核对'
    }
  } else {
    state.phase = 'settle'
    state.message = `${toErrorMessage(cause)}；部分删除可能已生效，请放弃剩余本地修改并回读`
  }
}

function assertDeletionTargets(state: DimensionRuleDeletion): void {
  const original = state.dataSet.saveJournal
  const applied = original.batchId === state.batchId ? original.views.filter(view => view.state === 'applied') : []
  for (const target of state.targets) {
    const confirmed = applied.find(view => view.tableName === target.view.tableName && view.viewId === target.view.viewId)
    if (target.ids.some(id => !target.view.dirtyTracking.isPendingDelete(id) && !confirmed?.ids.includes(id))) {
      throw new Error('规则删除的原目标已撤回，本次未提交')
    }
  }
}

export async function submitRuleDeletion(state: DimensionRuleDeletion): Promise<void> {
  if (state.phase !== 'continue') throw new Error('当前不能提交规则删除')
  assertOwned(state)
  const children = state.targets.slice(0, -1).filter(target => target.ids.length)
  const rule = state.targets.at(-1)
  if (!rule) throw new Error('规则删除缺少规则目标')
  const phases = [...(children.length ? [{views: selectors(children)}] : []), {views: selectors([rule])}]
  state.phase = 'pending'
  try {
    const checks: Array<() => void> = []
    assertDeletionTargets(state)
    // 续办时重读已确认和原为空的子项，不能接管后来新增的记录。
    for (const target of state.targets) {
      const view = target.view
      if (target !== rule && !coversRule(view)) throw new Error('规则子项查询范围已变化')
      if (target !== rule && state.batchId && target.ids.every(id => !view.dirtyTracking.isPendingDelete(id))) {
        assertCurrent(state)
        const result = await view.requestRefresh({defer: false})
        if (result.refreshStatus !== 'read' || !view.isCompleteResult(0)) throw new Error('规则子项未能回读为空')
        checks.push(view.captureReadResult())
      } else checks.push(target.assertRead)
    }
    assertOwned(state)
    assertDeletionTargets(state)
    for (const check of checks) check()
    const prepared = state.dataSet.prepareSaveJournalPhases(phases)
    if (!prepared.batchId) throw new Error('规则删除没有有效保存批次')
    state.batchId=prepared.batchId
    const response = await state.dataSet.saveChangesInPhases(phases)
    assertCurrent(state)
    if (!response.success) throw new Error('规则删除未全部确认')
  } catch (cause) {
    fail(state, cause)
    return
  }
  try {await reload(state, true)}
  catch (cause) {state.message = `删除已提交，但回读失败：${toErrorMessage(cause)}；勿重复删除`}
}

export async function verifyRuleDeletion(state: DimensionRuleDeletion): Promise<void> {
  if (state.phase !== 'verify' || !state.failure) throw new Error('没有本次待核验删除')
  assertCurrent(state)
  const unresolved = pending(state)
  if (!unresolved.length || unresolved.some(target => !target.view.hasUnconfirmedSaveFor(target.ids, state.failure))) {
    state.phase = 'broken'
    throw new Error('原删除捕获已变化，不能接管')
  }
  state.phase = 'pending'
  try {
    if (!state.batchId) throw new Error('规则删除缺少原保存批次')
    const result = await state.dataSet.verifySaveJournalAndRead({
      batchId: state.batchId, receiptViews: unresolved.map(target => target.view), readbackViews: [],
    })
    assertCurrent(state)
    if (result.settlement === 'unknown') throw result.verificationError ?? state.failure
    state.failure = undefined
    if (result.settlement === 'not-applied' || result.settlement === 'partial') {
      state.phase = 'continue'
      state.message = '原删除尚有未生效目标，可继续删除或放弃本地修改'
      return
    }
    if (result.settlement === 'pending'
      || state.targets.some(target => target.ids.some(id => target.view.dirtyTracking.hasPendingChanges(id)))) {
      state.phase = 'continue'
      state.message = '原删除阶段已确认，剩余删除须由用户明确继续'
      return
    }
  } catch (cause) {
    if (cause instanceof DataViewSaveNotAppliedError && !pending(state).length) {
      state.failure = undefined
      state.phase = 'continue'
      state.message = '原删除未生效；可明确继续删除或放弃本地修改'
      return
    }
    fail(state, cause)
    return
  }
  try {await reload(state, true)}
  catch (cause) {state.message = `删除已提交，但回读失败：${toErrorMessage(cause)}；勿重复删除`}
}

export async function settleRuleDeletion(state: DimensionRuleDeletion): Promise<void> {
  if (state.phase !== 'settle' && state.phase !== 'continue') throw new Error('当前不能放弃本地删除')
  assertOwned(state)
  if (pending(state).length) throw new Error('原删除结果未确认，不能直接丢弃')
  for (const target of state.targets) target.view.discardPendingChanges(target.ids)
  if(state.batchId)state.dataSet.abandonPreparedSaveJournal(state.batchId)
  try {await reload(state, false)}
  catch (cause) {state.phase = 'settle'; state.message = `本地删除已放弃，但回读失败：${toErrorMessage(cause)}`}
}

export async function abandonRuleDeletion(state: DimensionRuleDeletion): Promise<void> {
  if (state.phase !== 'verify' || !state.failure) throw new Error('没有本次待核验删除')
  assertOwned(state)
  const unresolved = pending(state)
  if (!unresolved.length || unresolved.some(target => !target.view.hasUnconfirmedSaveFor(target.ids, state.failure))) {
    throw new Error('原删除捕获已变化，不能放弃核验')
  }
  let abandoned = false
  try {
    for (const target of unresolved) {
      if (!target.view.abandonUnconfirmedSave()) throw new Error('原来源不支持放弃核验')
      abandoned = true
    }
    if(state.batchId)state.dataSet.abandonPreparedSaveJournal(state.batchId)
    state.failure = undefined
    state.phase = 'settle'
    await settleRuleDeletion(state)
  } catch (cause) {
    if (abandoned) state.phase = 'broken'
    throw cause
  }
}

export async function retryRuleDeletionReadback(state: DimensionRuleDeletion): Promise<void> {
  if (state.phase !== 'reload') throw new Error('当前没有待回读的规则删除')
  try {await reload(state, true)}
  catch (cause) {state.message = `删除已提交，但回读失败：${toErrorMessage(cause)}；勿重复删除`}
}
