/**
 * @module @spark-appworks/spark-component:page/actions/move-dispatch
 * 职责：按原节点和父键发起一次移动，控制原调用的提示及后续动作。
 * 边界：树状态与执行结果仍由 DataView 管理。
 * AI用途：排查派发后切换节点或触发父行的迟到结果。
 */
import {toRaw} from 'vue'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {resolveReactiveRow} from '../../components/containers/support/scope/row-mirror-sync'
import type {ActionExecutionContext, ActionExecutionScope, MoveAction} from './action-types'

/** 移动会重建树行，回执后按原调用和触发行来源判断能否提示及续办，不要求旧对象仍在树中。 */
type MoveDispatch = Readonly<{
  view: DataView
  ctx: ActionExecutionContext
  desc: MoveAction
  scope: ActionExecutionScope | undefined
  row: DataRow
  id: string | number
  parent: Readonly<{id: string | number | null; index: number | undefined}>
}>

/** 过期结果不触发新目标的提示或后续动作，仍在原目标时保留失败原因。 */
export async function moveForOriginalTarget({view, ctx, desc, scope, row, id, parent}: MoveDispatch): Promise<boolean> {
  const {dataViewKey, target} = desc
  const trigger = toRaw(resolveReactiveRow(scope?.row))
  const live = (moved?: DataRow) => {
    if (ctx.isCurrent?.() === false || view.destroyed || desc.dataViewKey !== dataViewKey || desc.target !== target
      || toRaw(resolveReactiveRow(scope?.row)) !== trigger) return false
    const current = dataViewKey === undefined ? ctx.getDataSource?.() : ctx.resolveView(dataViewKey)
    return current === view && (target !== 'current' || view.currentRow === row || view.currentRow === moved)
  }
  try {
    const moved = await view.moveTreeNode(id, parent.id, parent.index)
    return !!moved && live(moved)
  } catch (error) {
    if (live()) throw error
    return false
  }
}
