/**
 * @module app:services/page-design/page-design-definition-drafts
 * 职责：管理一次页面设计中的原视图和定义草稿键。
 * 边界：只沿原数据集核对草稿，不复制业务行或跨实例续用检查函数。
 * AI用途：核查页面设计切换后旧草稿是否还能进入提交。
 */
/** 本次页面设计的定义草稿归属。只持有原视图、正式键和 DataSet 给出的校验函数。 */
import type { AiAgentToolCallOrigin } from '@spark-appworks/spark-ai/agent'
import type { DataSet, DataView } from '@spark-appworks/spark-data'
import { isRecord } from '@spark-appworks/spark-utils'

/** 定位原视图中定义草稿的字符串或数字行键。 */
type Key = string | number

/** 原视图的一次调用，首参由对应方法决定。 */
type DefinitionEdit = Readonly<{
  /** 通过操作域检查的定义编辑方法。 */
  method: string
  /** 新增行、原行键或要撤回的键列表。 */
  input: unknown
  /** 取得本次编辑门面的工具派发。 */
  toolCall: AiAgentToolCallOrigin | undefined
}>

/** 正文和调用来源使用同一份草稿校验。 */
type DefinitionDraft = Readonly<{
  /** 仅在原视图、原键和待提交版本一致时有效。 */
  matches: () => boolean
  /** 同次派发的多个字段编辑只记一次。 */
  calls: Set<AiAgentToolCallOrigin>
}>

/** 用于一次执行，不能在相同目标的后续请求之间共享。 */
export function createDefinitionDrafts(scene: DataSet) {
  const entries = new Map<DataView, Map<Key, DefinitionDraft>>()
  function begin(view: DataView, { method, input, toolCall }: DefinitionEdit) {
    if (view.dataSet !== scene || view.hasUnconfirmedSave) throw Error('场景定义原视图不可用或存在待核回执')
    const rows = entries.get(view) ?? new Map<Key, DefinitionDraft>()
    entries.set(view, rows)
    const adding = method === 'addRow'
    const discarding = method === 'discardEditingRows' || method === 'discardPendingChanges'
    if (discarding && (!Array.isArray(input) || !input.length)) throw Error('取消定义草稿必须指定本轮行键')
    const ids: Key[] = []
    for (const id of adding ? [] : discarding && Array.isArray(input) ? input : [input]) {
      if (typeof id !== 'string' && typeof id !== 'number') throw Error('缺少场景定义正式行键')
      const original = rows.get(id)
      if (original ? !original.matches() : discarding || view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id)) {
        throw Error('场景定义草稿不属于本次请求或已变化')
      }
      ids.push(id)
    }
    const existing = adding ? new Set(view.dirtyTracking.pendingCreateIds) : undefined
    // staged 方法在返回 Promise 前已同步暂存。回调只核对原稿，不能重新认领期间发生的编辑。
    return () => {
      if (existing) {
        for (const id of view.dirtyTracking.pendingCreateIds) if (!existing.has(id)) ids.push(id)
      }
      const drafts = ids.map(id => ({
        id,
        matches: view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id)
          ? scene.capturePendingRowDraft(view, id) : undefined,
      }))
      return (result: unknown) => {
        if (result === false) return
        if (adding && (!isRecord(result) || ids.length !== 1 || view.getPkKey(result) !== ids[0])) {
          throw Error('缺少本轮新增定义行键')
        }
        for (const { id, matches } of drafts) {
          if (!matches) rows.delete(id)
          else if (matches()) {
            const previous = rows.get(id)
            if (previous?.matches()) continue
            const calls = previous?.calls ?? new Set<AiAgentToolCallOrigin>()
            if (toolCall) calls.add(toolCall)
            rows.set(id, {matches, calls})
          }
        }
      }
    }
  }
  function select(views: readonly DataView[]) {
    return views.flatMap(view => {
      const selected = [...(entries.get(view) ?? [])].filter(([, draft]) => draft.matches())
      const ids = selected.map(([id]) => id)
      const rowCalls = selected.flatMap(([id, {calls}]) => calls.size
        ? [Object.freeze({id, toolCalls: Object.freeze([...calls])})] : [])
      return ids.length ? [{ tableName: view.tableName, viewId: view.viewId, ids, rowCalls }] : []
    })
  }
  return {
    /** 启动本轮场景定义草稿。 */
    begin,
    /** 按场景选取本轮草稿。 */
    select }
}

/** 本次页面设计持有的定义草稿管理入口，不能跨实例复用。 */
export type DefinitionDrafts = ReturnType<typeof createDefinitionDrafts>
