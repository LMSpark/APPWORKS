/**
 * @module app:lowcode/resources/system/workflow/manage/flow-step-identity
 * 职责：核对原查询行及其在本次步骤视图中的唯一性，不授予办理权限。
 * 边界：核对原行与当前步骤集合，权限仍由正式查询及动作结果确定。
 * AI用途：等待确认后重新检查步骤键唯一性和原查询字段。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'

/** 另一行也可能在等待期间取得相同键。每次使用时同时核对原行和当前集合。 */
export function captureUniqueFlowStep(view: DataView, step: DataRow, fields: readonly string[]): () => void {
  const assertRow = view.captureReadRow(step, fields)
  const id = step['rowid']
  const check = () => {
    assertRow()
    const matches = view.rows.filter(row => row['rowid'] === id)
    if (typeof id !== 'string' || !id.trim() || step['rowid'] !== id
      || matches.length !== 1 || matches[0] !== step) throw Error('原步骤键已变化或不唯一，请重新查询')
  }
  check()
  return check
}
