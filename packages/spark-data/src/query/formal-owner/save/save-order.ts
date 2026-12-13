/**
 * @module @spark-appworks/spark-data:query/formal-owner/save/save-order
 * 职责：解析新增、修改、删除三种动作的执行顺序。
 * 边界：显式顺序需完整且无重复，不以动作名称推断跨表依赖。
 * AI用途：核对提交时采用的动作排列和非法配置。
 */
const actions = ['added', 'changed', 'deleted'] as const

/** 单次保存中可排序的新增、修改或删除动作。 */
export type DataSpaceSaveAction = typeof actions[number]

function isSaveAction(value: unknown): value is DataSpaceSaveAction {
  return value === 'added' || value === 'changed' || value === 'deleted'
}

export function snapshotDataSpaceSaveActionOrder(value: unknown): readonly DataSpaceSaveAction[] {
  if (!Array.isArray(value) || value.length !== actions.length) {
    throw new Error('SPARK API actionOrder 必须完整排列 added、changed、deleted 三种动作')
  }
  const order = value.filter(isSaveAction)
  if (order.length !== actions.length || new Set(order).size !== actions.length) {
    throw new Error('SPARK API actionOrder 必须是 added、changed、deleted 的无重复完整排列')
  }
  return Object.freeze(order)
}
