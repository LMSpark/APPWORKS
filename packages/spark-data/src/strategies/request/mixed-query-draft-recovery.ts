/**
 * @module @spark-appworks/spark-data:strategies/request/mixed-query-draft-recovery
 * 职责：在同源显式回读时恢复仍可安全应用的编辑。
 * 边界：仅允许同源且原值与权限仍可核对的草稿恢复，不自动提交。
 * AI用途：核对旧值、正式权限和当前草稿，定位无法无损恢复的字段。
 */
import {captureDataViewReadbackScope, type DataView} from '../../data-view/data-view'
import {sameQueryReplacementValue} from '../../data-view/data-view-query-replacement'
import type {DataViewQueryResult, DataViewQueryRow} from '../../data-view/data-view-query-save-types'
import type {DataRow, QueryParams} from '../../types'
import {captureDetachedCreateOrigin} from '../query-save/detached-create-drafts'
import {mixedDraftError as recoveryError, MixedStructuralDrafts, rowPositions} from './mixed-structural-drafts'
import type {QueryRequestHost} from './query-request-host'
import {QueryCascadeProof} from './query-cascade-proof'
import {getQueryInputProof, type QueryInputProof} from './query-result-input'
import {isTreeReadback, matchOriginalTreeSelection, TreeDraftReadback} from './tree-draft-readback'

type RowId = string | number
type Draft = Readonly<{
  id: RowId
  row: DataRow
  source: DataViewQueryRow
  original: DataRow | undefined
  editingOriginal: DataRow | undefined
  editing: Partial<DataRow> | undefined
  staged: Partial<DataRow>
  values: unknown
}>
type PublishedDraft = Readonly<{
  id: RowId
  baseline: DataRow
  row: DataRow
  staged: Partial<DataRow>
  editing: Partial<DataRow>
}>
/** 编辑草稿恢复的候选行集及其应用和还原入口。 */
type DraftPublication = Readonly<{
  /** 本次操作涉及的行集，分页时只代表已取得的范围。 */
  rows: DataRow[];
  /** 将已准备的草稿合入目标结果。 */
  apply(): void;
  /** 恢复应用草稿前的行状态。 */
  restore(): void
}>
function stagedValues(view: DataView, {id, row}: Pick<Draft, 'id' | 'row'>): Partial<DataRow> {
  return Object.fromEntries(Object.entries(view.dirtyTracking.getDiff(id, row)).map(([name, value]) => [name, value.to]))
}

/** 只允许同一原查询显式回读时接纳无损重基的草稿。权限和原值来自正式结果。 */
export class MixedQueryDraftRecovery {
  private sourceInvalidated = false

  /** 保留原查询与捕获的编辑状态，供正式回读后核验和恢复。 */
  private constructor(
    private readonly host: QueryRequestHost,
    private readonly origin: Readonly<{
      proof: QueryInputProof; cascade: QueryCascadeProof | undefined; assert: (() => void) | undefined; isCurrent(): boolean
    }>,
    private readonly entries: Readonly<{updates: readonly Draft[]; structural: MixedStructuralDrafts}>,
  ) {}

  /** 负责收集保存所需的目标与变更内容。 */
  static capture(host: QueryRequestHost, identity: string): MixedQueryDraftRecovery | undefined {
    const view = host.getView(), {context, refreshIdentity} = host.captureQueryResultBaseline()
    const proof = context && getQueryInputProof(view, context)
    const executor = host.getQueryExecutor(), table = host.getDataTable()
    if (!context || !proof || refreshIdentity !== identity || !executor
      || (context.resultKind !== undefined && context.resultKind !== 'entity')
      || view.queryConfig.parentResult || view.queryConfig.filterLookups?.length || host.shouldApplyStaticLocalFilter()) return
    const cascade = QueryCascadeProof.capture(view)
    if (cascade ? !cascade.matches(proof.cascade) : proof.cascade !== undefined) return
    const assertOrigin = captureDetachedCreateOrigin(view, {identity, queryInput: proof.input})
    if (!assertOrigin && !cascade) return
    const tracking = view.dirtyTracking, editing = host.editingRows()
    const structural = MixedStructuralDrafts.capture(host, context)
    const ids = new Set([...tracking.dirtyRowIds, ...editing.getEditingPatchKeys(), ...editing.getEditingOriginalKeys()]
      .filter(id => !tracking.isPendingCreate(id)))
    if (!ids.size && structural.empty && (!assertOrigin || (proof.input.tree === undefined && !cascade))) return
    const sources = rowPositions(view, context.rows), positions = rowPositions(view, view.rows)
    const drafts = [...ids].map(id => {
      const source = context.rows[sources.get(id) ?? -1], row = view.rows[positions.get(id) ?? -1]
      if (!source || !row) throw recoveryError('无法按原行键唯一定位普通编辑')
      const patch = editing.getEditingPatchIdentity(id), original = tracking.getOriginal(id)
      const editingOriginal = editing.getEditingOriginalRow(id)
      const staged = stagedValues(view, {id, row})
      return {id, source, row, original, editingOriginal, editing: patch, staged,
        values: structuredClone([staged, original, editingOriginal, patch])}
    })
    const matchesInputs = view[captureDataViewReadbackScope]()
    const recovery = new MixedQueryDraftRecovery(host, {proof, cascade, assert: assertOrigin,
      isCurrent: () => matchesInputs() && host.getQueryExecutor() === executor && host.getDataTable() === table}, {updates: drafts, structural})
    recovery.assertCurrent()
    return recovery
  }

  /** 核对回读范围是否对应原草稿。 */
  matchesReadbackScope(): boolean {
    return !this.sourceInvalidated && this.origin.isCurrent() && (this.origin.cascade?.isCurrent() ?? true)
  }

  /** 跟踪恢复期间上游输入的变化。 */
  watchCascade(): (() => void) | undefined {
    return this.origin.cascade?.watch(() => {this.sourceInvalidated = true})
  }

  /** 继续处理前核对执行域与请求仍然有效，失效即中止。 */
  assertCurrent(): void {
    const host = this.host, view = host.getView(), tracking = view.dirtyTracking, editing = host.editingRows()
    if (!this.matchesReadbackScope() || host.captureQueryResultBaseline().context !== this.origin.proof.result
      || host.isDisposing() || view.mutating || view.hasUnconfirmedSave || host.isRefreshingSavedRowPermissions()) {
      throw recoveryError('原查询或操作状态已变化')
    }
    this.origin.assert?.()
    this.origin.proof.result.assertIdentity(host.queryIdentity())
    editing.assertEditingApplyIdle()
    const ids = new Set([...tracking.dirtyRowIds, ...editing.getEditingPatchKeys(), ...editing.getEditingOriginalKeys()]
      .filter(id => !tracking.isPendingCreate(id)))
    const rows = rowPositions(view, view.rows)
    this.entries.structural.assertCurrent(rows)
    if (ids.size !== this.entries.updates.length
      || this.entries.updates.some(draft => !ids.has(draft.id) || view.rows[rows.get(draft.id) ?? -1] !== draft.row
        || tracking.getOriginal(draft.id) !== draft.original || editing.getEditingOriginalRow(draft.id) !== draft.editingOriginal
        || editing.getEditingPatchIdentity(draft.id) !== draft.editing
        || !sameQueryReplacementValue([stagedValues(view, draft), draft.original, draft.editingOriginal, draft.editing], draft.values))) {
      throw recoveryError('查询期间普通行的草稿已变化')
    }
  }

  /** 确认本次恢复对应的派发阶段。 */
  confirmDispatch(input: QueryParams): QueryParams {
    this.assertCurrent()
    const matched = matchOriginalTreeSelection(this.origin.proof.input, input)
    if (!matched) throw recoveryError('无法重现原查询的实际参数')
    return matched
  }

  /** 准备回读结果与本地草稿的合并内容。 */
  preparePublication(context: DataViewQueryResult, rows: DataRow[]): DraftPublication {
    this.assertCurrent()
    const view = this.host.getView(), tracking = view.dirtyTracking, editing = this.host.editingRows()
    const old = this.origin.proof.result, primary = view.effectivePkFields
    if (!primary.length || context.resultPrimaryKey === '' || old.resultPrimaryKey !== context.resultPrimaryKey
      || context.resultKind !== old.resultKind) throw recoveryError('正式行身份已变化')
    const positions = rowPositions(view, context.rows)
    const tree = isTreeReadback(view, this.origin.proof.input) ? new TreeDraftReadback(view, this.origin.proof.input) : undefined
    tree?.assertFlatRows(new Set(old.rows))
    const prepared = this.entries.updates.map(draft => {
      const index = positions.get(draft.id) ?? -1, fresh = context.rows[index], row = rows[index]
      if (!fresh || !row) throw recoveryError('新查询没有唯一匹配的原行')
      if (tree) {
        tree.assertSameNode({context: old, row: draft.source}, {context, row: fresh})
        if (!tree.retainsTopology(draft.source, {...draft.staged, ...draft.editing})) {
          throw recoveryError('本地草稿已更改原树节点键或父节点')
        }
      }
      return this.rebaseRow(draft, {context, fresh, row, primary})
    })
    const structural = this.entries.structural.prepare({context, rows, positions})
    tree?.assertFlatRows(new Set([...rows, ...structural.rows]))
    this.assertCurrent()
    return {
      rows: structural.rows,
      apply: () => {
        structural.apply()
        for (const item of prepared) {
          tracking.clearDirty(item.id)
          if (Object.keys(item.staged).length) {
            tracking.markDirty(item.id, item.baseline)
            Object.assign(item.row, item.staged)
          }
          const patch = Object.keys(item.editing).length ? item.editing : undefined
          editing.replaceQueryDraft(item.id, {original: patch && {...item.row}, patch})
        }
      },
      restore: () => {
        structural.restore()
        for (const draft of this.entries.updates) {
          tracking.clearDirty(draft.id)
          if (draft.original) tracking.restoreUpdateSnapshot(draft.id, draft.original)
          editing.replaceQueryDraft(draft.id, {original: draft.editingOriginal, patch: draft.editing})
        }
      },
    }
  }

  private rebaseRow(draft: Draft, input: Readonly<{
    context: DataViewQueryResult; fresh: DataViewQueryRow; row: DataRow; primary: readonly string[]
  }>): PublishedDraft {
    const {context, fresh, row, primary} = input
    const view = this.host.getView(), source = this.origin.proof.result, key = context.rowKey(fresh)
    if ((typeof key !== 'string' && typeof key !== 'number') || key === '' || !Object.is(source.rowKey(draft.source), key)
      || primary.some(field => source.readFieldAccess(draft.source, field) !== 'visible' || context.readFieldAccess(fresh, field) !== 'visible'
        || !sameQueryReplacementValue(fresh[field], draft.source[field]))) throw recoveryError('正式行键或读取权限已变化')
    const patch = draft.editing ?? {}
    const fields = new Set([...Object.keys(draft.staged), ...Object.keys(patch)])
    const staged: Partial<DataRow> = {}, editing: Partial<DataRow> = {}
    for (const field of fields) {
      if (field === '_pk' || field.startsWith('lingma_sys_') || primary.includes(field) || view.computedColumnNames.has(field)
        || !Object.hasOwn(fresh, field) || !Object.hasOwn(draft.source, field)
        || source.readFieldAccess(draft.source, field) !== 'visible' || context.readFieldAccess(fresh, field) !== 'visible'
        || context.fieldAccess(key, field).write !== 'allowed' || context.editActionState(key) !== 'enabled') {
        throw recoveryError('新查询未授权继续编辑原草稿字段')
      }
      const server = fresh[field], before = draft.source[field]
      const hasStage = Object.hasOwn(draft.staged, field), hasEdit = Object.hasOwn(patch, field)
      const base = hasStage ? draft.staged[field] : server
      if (!sameQueryReplacementValue(server, before) && !(hasStage && sameQueryReplacementValue(server, base))
        && !(!hasStage && hasEdit && sameQueryReplacementValue(server, patch[field]))) {
        throw recoveryError('原草稿字段的服务端值已改变')
      }
      if (hasStage && !sameQueryReplacementValue(server, base)) staged[field] = structuredClone(base)
      if (hasEdit && !sameQueryReplacementValue(base, patch[field])) editing[field] = structuredClone(patch[field])
    }
    return {id: draft.id, baseline: {...row}, row, staged, editing}
  }
}
