/**
 * @module @spark-appworks/spark-data:strategies/query-save/detached-create-drafts
 * 职责：按原视图暂存新增确认后的修改意图，在匹配的正式回读中恢复草稿。
 * 边界：不重发新增请求，不跨查询借用行权限。
 * AI用途：区分已确认的新增与仍需等待原查询回读的后续编辑或删除。
 */
import type {DataView} from '../../data-view/data-view'
import type {DataViewQueryResult, DataViewQuerySaveCapture} from '../../data-view/data-view-query-save-types'
import {sameQueryReplacementValue} from '../../data-view/data-view-query-replacement'
import type {DataRow, QueryParams} from '../../types'
import type {EditingRowsDelegate} from '../editing/editing-rows-delegate'
import {isTreeReadback, TreeDraftReadback} from '../request/tree-draft-readback'

/** 原行键、来源校验与尚未应用的编辑或删除意图。 */
type DetachedCreateDraft = Readonly<{
  /** 在本次操作范围内关联原行的键。 */
  id: string | number
  /** 定位本次刷新所对应的查询范围。 */
  refreshIdentity: string
  /** 供新增草稿重新定位的原回读依据。 */
  readback?: DataViewQuerySaveCapture['originalDraft']['readback']
  /** 恢复前核对草稿仍来自原提交。 */
  assertOrigin: () => void
  /** 当前草稿对应的变更项。 */
  change: Readonly<{action: 'edit'; patch: Partial<DataRow>}> | Readonly<{action: 'remove'}>
}>
const detached = new WeakMap<DataView, Set<DetachedCreateDraft>>()

/** 已确认新增后仍等待原正式查询和权限的本地编辑或删除意图。 */
export function hasDetachedCreateDrafts(view: DataView): boolean {
  return !view.destroyed && (detached.get(view)?.size ?? 0) > 0
}

/** 整表撤销还包括新增已确认后暂离视图的编辑意图，按原对象核对。 */
export function captureDetachedCreateDrafts(view: DataView): () => boolean {
  const original = [...(detached.get(view) ?? [])]
  return () => {
    const current = detached.get(view)
    return (current?.size ?? 0) === original.length && original.every(item => current?.has(item))
  }
}

export function rememberDetachedCreateDraft(view: DataView, draft: DetachedCreateDraft): void {
  const drafts = detached.get(view) ?? new Set<DetachedCreateDraft>()
  drafts.add(draft)
  detached.set(view, drafts)
}

function matchesReadback(draft: DetachedCreateDraft, input: QueryParams | undefined): boolean {
  if (!draft.readback) return true
  const {input: original, matchesCascade} = draft.readback
  return original !== undefined && sameQueryReplacementValue(original, input) && (matchesCascade?.() ?? true)
}

/** 捕获指定原查询仍待恢复的意图。读取与接纳前均核对原 owner 和所捕获的意图。 */
export function captureDetachedCreateOrigin(view: DataView, {identity, queryInput}: Readonly<{identity: string; queryInput: QueryParams}>): (() => void) | undefined {
  const matching = () => [...(detached.get(view) ?? [])].filter(draft => draft.refreshIdentity === identity && matchesReadback(draft, queryInput))
  const original = matching()
  if (!original.length) return
  return () => {
    const current = matching()
    if (current.length !== original.length || original.some(draft => !current.includes(draft))) {
      throw new Error('DATA_VIEW_MIXED_DRAFT_CHANGED: 回读期间后来草稿已变化')
    }
    for (const draft of original) draft.assertOrigin()
  }
}

/** 显式取消整个所选视图；以当前行执行的取消不会误清另一查询的正式键。 */
export function discardDetachedCreateDrafts(view: DataView): number {
  const count = detached.get(view)?.size ?? 0
  detached.delete(view)
  return count
}

/** 回读装入后、结果发布前用于核对来源并恢复本地草稿的上下文。 */
type DraftRestoreInput = Readonly<{
  /** 持有本次查询与编辑状态的目标视图。 */
  view: DataView
  /** 保留本次结果的查询上下文，用于核对行身份与权限。 */
  context: DataViewQueryResult
  /** 定位本次刷新所对应的查询范围。 */
  refreshIdentity: string
  /** 重新定位结果所用的原查询输入。 */
  queryInput: QueryParams | undefined
  /** 保存尚在编辑的行及其补丁。 */
  editingRows: () => EditingRowsDelegate
  /** 按行键移除指定记录。 */
  removeRow: (id: string | number) => void
  /** 检查调用是否仍有效，防止迟到结果覆盖新输入。 */
  isCurrent: () => boolean
}>

/** 仅在正式原查询已装入行、但尚未发布读取完成时把意图转成普通本地草稿。 */
export function restoreDetachedCreateDrafts(input: DraftRestoreInput): void {
  const {view, context, refreshIdentity, queryInput, editingRows, removeRow, isCurrent} = input
  const drafts = detached.get(view)
  if (!drafts || context.resultPrimaryKey === '') return
  for (const draft of drafts) {
    if (!isCurrent()) return
    if (draft.refreshIdentity !== refreshIdentity) continue
    if (!matchesReadback(draft, queryInput)) continue
    try {draft.assertOrigin()} catch {continue}
    const originals = context.rows.filter(row => view.getPkKey(row) === draft.id)
    const rows = view.rows.filter(row => view.getPkKey(row) === draft.id)
    const original = originals[0], row = rows[0]
    if (originals.length !== 1 || rows.length !== 1 || !original || !row || view.hasEditingChanges(draft.id)
      || view.dirtyTracking.hasPendingChanges(draft.id)) continue
    const key = context.rowKey(original)
    if (key === undefined || key === null || String(key) === '' || view.effectivePkFields.length === 0
      || view.effectivePkFields.some(field => context.readFieldAccess(original, field) !== 'visible')) continue
    if (draft.change.action === 'edit') {
      const patch = draft.change.patch
      if (draft.readback && isTreeReadback(view, queryInput) && !new TreeDraftReadback(view, queryInput).retainsTopology(row, patch)) continue
      if (context.editActionState(key) !== 'enabled' || Object.keys(patch).some(field => !Object.hasOwn(original, field)
        || context.readFieldAccess(original, field) !== 'visible' || context.fieldAccess(key, field).write !== 'allowed')) continue
      editingRows().restoreDetachedPatch(draft.id, {row, patch})
      drafts.delete(draft)
    } else if (view.allowDelete && context.deleteActionState(key) === 'enabled') {
      view.dirtyTracking.trackDelete(draft.id, row)
      drafts.delete(draft)
      removeRow(draft.id)
    }
  }
}
