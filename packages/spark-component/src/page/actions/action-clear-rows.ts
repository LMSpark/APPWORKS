/**
 * @module @spark-appworks/spark-component:page/actions/action-clear-rows
 * 职责：确认后只清空原视图的本地行。
 * 边界：不派发远端删除，不以当前行代替列表。
 * AI用途：检查确认分支与按钮直接清空是否使用同一原列表。
 */
import { RequestState, type DataRow, type DataView } from '@spark-appworks/spark-data'
import type { ActionExecutionContext, ClearRowsAction } from './action-types'
import { confirmIfNeeded, createActionNotifier, resolveActionDataCapabilities } from './executor-helpers'
import { ensureView } from './action-data'

/** 清空作用于原列表，移动当前行不改变目标。确认后重核原查询、行和逐行许可。 */
export function captureClearTarget(desc: ClearRowsAction, view: DataView) {
  const binding = desc.dataViewKey, state = view.requestState
  const check = state === RequestState.Loaded ? view.captureReadResult() : undefined
  const fields = [...view.effectivePkFields]
  const roots = [...view.rows]
  const loadedRows = () => {
    const result: DataRow[] = []
    view.visitRowsDeep(row => result.push(row))
    return result
  }
  const rows = loadedRows().map(row => ({row, key:view.getPkKey(row), values:fields.map(field => row[field])}))
  return (current: DataView | null) => {
    if (current !== view || view.destroyed || desc.dataViewKey !== binding || view.requestState !== state) return false
    check?.()
    view.dataSet?.formalQueryGuard?.()
    const currentFields = view.effectivePkFields
    if (fields.length !== currentFields.length || fields.some((field,i) => currentFields[i] !== field)) return false
    if (roots.length !== view.rows.length || roots.some((root,i) => root !== view.rows[i])) return false
    const loaded = loadedRows()
    return rows.length === loaded.length && rows.every(({row,key,values}, index) =>
      loaded[index] === row && Object.is(view.getPkKey(row),key)
      && fields.every((field,i) => Object.is(row[field],values[i])) && view.deleteActionState(row) === 'enabled')
  }
}

/**
 * 执行清空行列表动作：替换为空数组，同步清除 currentRow 和 selectedRows。
 * 为本地操作，不发送远程删除请求；常用于"重新选择"等交互场景。
 */
export async function executeClearRows(
  desc: ClearRowsAction,
  ctx: ActionExecutionContext,
  confirmed?: (view: DataView | null) => boolean,
): Promise<boolean> {
  const notifier = createActionNotifier(ctx, desc)
  const view = ensureView(desc, ctx, notifier)
  if (!view) return false

  if (confirmed && !confirmed(view)) throw Error('清空目标已变化')
  const matches = captureClearTarget(desc,view)
  const allowed = await confirmIfNeeded(ctx, desc, {
    fallbackMessage: '确认清空当前列表吗？',
    fallbackTitle: desc.confirmTitle ?? '清空确认',
  })
  if (!allowed) return false

  if (ctx.isCurrent?.() === false) return false
  const current = resolveActionDataCapabilities(desc.dataViewKey,ctx).dataSource
  if (!matches(current)) throw Error('清空目标已变化')
  view.replaceRows([])
  view.selection.setCurrentRow(null)
  view.selection.clearSelectedRows()
  notifier.notify('success', desc.successMessage ?? '已清空当前列表')
  return true
}
