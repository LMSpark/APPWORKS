/**
 * @module @spark-appworks/spark-data:strategies/request/mixed-structural-drafts
 * 职责：在回读候选行集中核对新增、删除及行键冲突。
 * 边界：不按同名字段或第一条记录推断行身份，冲突时拒绝合并。
 * AI用途：检查正式行键是否唯一，以及结构变更能否随回读结果一起接纳。
 */
import type {DataView} from '../../data-view/data-view'
import {sameQueryReplacementValue} from '../../data-view/data-view-query-replacement'
import type {DataViewChildCreateProof, DataViewQueryResult, DataViewQueryRow} from '../../data-view/data-view-query-save-types'
import {DataViewUnsavedChangesError} from '../../data-view/data-view-unsaved-changes-error'
import type {DataRow} from '../../types'
import {rebaseChildCreateProof} from '../query/new-row-delegate'
import type {QueryRequestHost} from './query-request-host'

/** 按原始类型区分的数字或字符串行键。 */
type RowId = string | number
type CreateDraft = Readonly<{
  id: RowId
  row: DataRow
  tracked: DataRow
  original: DataRow | undefined
  patch: Partial<DataRow> | undefined
  child: DataViewChildCreateProof | undefined
  explicit: boolean
  values: unknown
}>
type DeleteDraft = Readonly<{id: RowId; original: DataViewQueryRow; snapshot: DataRow; values: DataRow}>
/** 回读结果、候选行和按正式行键建立的位置索引。 */
type CandidateRows = Readonly<{
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult;
  /** 本次操作涉及的行集，分页时只代表已取得的范围。 */
  rows: DataRow[];
  /** 按行键记录目标记录在候选行集中的位置。 */
  positions: Map<RowId, number>
}>
/** 结构草稿合入后的候选行集和本地应用、还原操作。 */
type StructuralPublication = Readonly<{
  /** 本次操作涉及的行集，分页时只代表已取得的范围。 */
  rows: DataRow[];
  /** 将已准备的草稿合入目标结果。 */
  apply(): void;
  /** 恢复应用草稿前的行状态。 */
  restore(): void
}>

export function mixedDraftError(reason: string): DataViewUnsavedChangesError {
  return new DataViewUnsavedChangesError(`DATA_VIEW_MIXED_DRAFT: ${reason}，原草稿已保留`)
}

/** 重复键定位失败，不能选择第一个可见行办理。 */
export function rowPositions(view: DataView, rows: readonly DataViewQueryRow[]): Map<RowId, number> {
  const positions = new Map<RowId, number>()
  for (const [index, row] of rows.entries()) {
    const id = view.getPkKey(row)
    if (id !== undefined) positions.set(id, positions.has(id) ? -1 : index)
  }
  return positions
}

function businessValues(view: DataView, row: DataViewQueryRow): DataRow {
  return Object.fromEntries(Object.entries(row).filter(([field]) => field !== '_pk'
    && field !== 'lingma_sys_key' && field !== 'lingma_sys_params' && !view.computedColumnNames.has(field)))
}

/** 只用于拒绝会被保存 owner 视为相同键的歧义，接纳仍比较正式键的原始类型和值。 */
function formalKeyCounts(context: DataViewQueryResult): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of context.rows) {
    const value = context.rowKey(row)
    if (typeof value !== 'string' && typeof value !== 'number') continue
    const key = String(value).trim()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/** 原查询下尚未提交的新增与删除。验证整个集合后才和新行一起发布。 */
export class MixedStructuralDrafts {
  /** 保存待核对的结构变化与来源，供候选行集装配时复核。 */
  private constructor(
    private readonly host: QueryRequestHost,
    private readonly origin: DataViewQueryResult,
    private readonly drafts: Readonly<{creates: readonly CreateDraft[]; deletes: readonly DeleteDraft[]}>,
  ) {}

  /** 负责收集保存所需的目标与变更内容。 */
  static capture(host: QueryRequestHost, context: DataViewQueryResult): MixedStructuralDrafts {
    const view = host.getView(), tracking = view.dirtyTracking, editing = host.editingRows(), creator = host.newRows()
    if (!tracking.pendingCreateIds.size && !tracking.pendingDeleteIds.size) {
      return new MixedStructuralDrafts(host, context, {creates: [], deletes: []})
    }
    const sources = rowPositions(view, context.rows), local = rowPositions(view, view.rows)
    const keys = formalKeyCounts(context)
    const creates = [...tracking.pendingCreateIds].map(id => {
      const row = view.rows[local.get(id) ?? -1], tracked = tracking.getPendingCreateSnapshot(id)
      if (!row || !tracked || !Object.is(context.rowKey(row), id) || keys.has(String(id).trim())
        || tracking.dirtyRowIds.has(id) || tracking.pendingDeleteIds.has(id)) throw mixedDraftError('无法唯一定位原新增草稿')
      const patch = editing.getEditingPatchIdentity(id), original = editing.getEditingOriginalRow(id)
      return {id, row, tracked, patch, original, child: creator.getChildCreateParent(id), explicit: creator.hasExplicitNewRowId(id),
        values: structuredClone([businessValues(view, row), patch, original])}
    })
    const deletes = [...tracking.pendingDeleteIds].map(id => {
      const original = context.rows[sources.get(id) ?? -1], snapshot = tracking.getPendingDeleteSnapshot(id)
      if (!original || !snapshot || local.has(id) || keys.get(String(id).trim()) !== 1
        || !Object.is(context.rowKey(original), id) || !Object.is(context.rowKey(snapshot), id)
        || editing.hasEditingOverlay(id) || tracking.dirtyRowIds.has(id)) throw mixedDraftError('无法唯一定位原待删除行')
      return {id, original, snapshot, values: structuredClone(businessValues(view, snapshot))}
    })
    return new MixedStructuralDrafts(host, context, {creates, deletes})
  }

  /** 判断是否缺少待恢复的结构变更。 */
  get empty(): boolean {return this.drafts.creates.length === 0 && this.drafts.deletes.length === 0}

  /** 继续处理前核对执行域与请求仍然有效，失效即中止。 */
  assertCurrent(positions: Map<RowId, number>): void {
    const {creates, deletes} = this.drafts
    const view = this.host.getView(), tracking = view.dirtyTracking, editing = this.host.editingRows(), creator = this.host.newRows()
    if (creates.length !== tracking.pendingCreateIds.size || deletes.length !== tracking.pendingDeleteIds.size
      || creates.some(draft => tracking.getPendingCreateSnapshot(draft.id) !== draft.tracked
        || view.rows[positions.get(draft.id) ?? -1] !== draft.row || editing.getEditingPatchIdentity(draft.id) !== draft.patch
        || editing.getEditingOriginalRow(draft.id) !== draft.original || creator.getChildCreateParent(draft.id) !== draft.child
        || creator.hasExplicitNewRowId(draft.id) !== draft.explicit
        || !sameQueryReplacementValue([businessValues(view, draft.row), draft.patch, draft.original], draft.values))
      || deletes.some(draft => tracking.getPendingDeleteSnapshot(draft.id) !== draft.snapshot || positions.has(draft.id)
        || !sameQueryReplacementValue(businessValues(view, draft.snapshot), draft.values))) {
      throw mixedDraftError('回读期间待新增或待删除草稿已变化')
    }
  }

  /** 准备在新结果中恢复结构草稿。 */
  prepare({context, rows, positions}: CandidateRows): StructuralPublication {
    const view = this.host.getView(), tracking = view.dirtyTracking, editing = this.host.editingRows(), creator = this.host.newRows()
    const keys = formalKeyCounts(context), deleting = new Set(this.drafts.deletes.map(draft => draft.id))
    const removed = this.drafts.deletes.map(draft => {
      const index = positions.get(draft.id) ?? -1, original = context.rows[index], row = rows[index]
      if (!original || !row || !Object.is(context.rowKey(original), draft.id) || keys.get(String(draft.id).trim()) !== 1
        || !view.allowDelete || context.deleteActionState(draft.id, true) !== 'enabled') {
        throw mixedDraftError('新查询缺少唯一待删除原行或删除权限')
      }
      const before = businessValues(view, draft.original), after = businessValues(view, original)
      if (!sameQueryReplacementValue(before, after) || Object.keys(before).some(field =>
        this.origin.readFieldAccess(draft.original, field) !== 'visible' || context.readFieldAccess(original, field) !== 'visible')) {
        throw mixedDraftError('待删除原行的服务端值或可读范围已变化')
      }
      return {draft, row}
    })
    const created = this.drafts.creates.map(draft => {
      const key = String(draft.id).trim()
      if (keys.has(key)) throw mixedDraftError('新查询中已出现待新增草稿的正式键')
      keys.set(key, 1)
      const child = this.rebaseParent(draft, context, deleting)
      const row = creator.prepareQueryCreateDraft({id: draft.id, row: draft.row, patch: draft.patch, context, child})
      return {draft, row, child, patch: draft.patch && structuredClone(draft.patch)}
    })
    const removedRows = new Set(removed.map(item => item.row))
    return {
      rows: [...rows.filter(row => !removedRows.has(row)), ...created.map(item => item.row)],
      apply: () => {
        for (const {draft, row} of removed) tracking.replacePendingDeleteSnapshot(draft.id, row)
        for (const {draft, row, patch, child} of created) {
          tracking.trackCreate(draft.id, row)
          editing.replaceQueryDraft(draft.id, {original: draft.original && {...row}, patch})
          creator.replaceChildCreateParent(draft.id, child)
        }
      },
      restore: () => {
        for (const {draft} of removed) tracking.replacePendingDeleteSnapshot(draft.id, draft.snapshot)
        for (const {draft} of created) {
          tracking.trackCreate(draft.id, draft.tracked)
          editing.replaceQueryDraft(draft.id, {original: draft.original, patch: draft.patch})
          creator.replaceChildCreateParent(draft.id, draft.child)
        }
      },
    }
  }

  private rebaseParent(draft: CreateDraft, context: DataViewQueryResult, deleting: ReadonlySet<RowId>): DataViewChildCreateProof | undefined {
    const child = draft.child
    if (!child) return
    const fresh = rebaseChildCreateProof(child, {previous: this.origin, next: context, row: draft.row})
    if (deleting.has(child.parentKey) || !fresh) throw mixedDraftError('新增子行的正式父行、映射或读取权限已变化')
    return fresh
  }
}
