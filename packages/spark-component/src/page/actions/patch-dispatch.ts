/**
 * @module @spark-appworks/spark-component:page/actions/patch-dispatch
 * 职责：核对单行编辑完成后的原视图、触发行和本次应用行。
 * 边界：编辑结果留在原 DataView，只决定当前动作能否继续。
 * AI用途：排查单行修改的迟到成功、失败提示及后续动作。
 */
import {toRaw} from 'vue'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {resolveDataViewRow, resolveReactiveRow} from '../../components/containers/support/scope/row-mirror-sync'
import type {ActionExecutionContext, ActionExecutionScope, PatchAction} from './action-types'

/** 已在确认后校验过的单行输入。 */
export type PatchDispatch = Readonly<{
  ctx: ActionExecutionContext
  scope: ActionExecutionScope | undefined
  row: DataRow
  decorator: PatchAction
  view: DataView
  id: string | number
  patch: Partial<DataRow>
}>

/** 编辑可能替换行对象，只认原行或本次编辑回调确认的新行。 */
export async function dispatchSinglePatch({view, id, patch, ctx, scope, row, decorator}: PatchDispatch) {
  const {target, dataViewKey} = decorator
  let applied: DataRow | undefined
  const live = () => {
    if (ctx.isCurrent?.() === false || view.destroyed || decorator.target !== target || decorator.dataViewKey !== dataViewKey) return false
    const current = dataViewKey === undefined ? ctx.getDataSource?.() : ctx.resolveView(dataViewKey)
    if (current !== view) return false
    const expected = applied ?? row
    const source = target === 'scope' ? resolveReactiveRow(scope?.row) : view.currentRow
    return (toRaw(source) === toRaw(row) || toRaw(source) === toRaw(expected))
      && resolveDataViewRow(view, expected) === expected
  }
  try {
    const result = await view.editRowById(id, patch, value => {applied = value})
    return live() ? result : undefined
  } catch (error) {
    if (live()) throw error
    return undefined
  }
}
