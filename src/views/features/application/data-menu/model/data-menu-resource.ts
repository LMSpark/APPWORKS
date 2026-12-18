/**
 * @module app:views/features/application/data-menu/model/data-menu-resource
 * 职责：按导航宿主的空间及资源名定位唯一模型，为字段查询和首次保存保留原候选证明。
 * 边界：只消费当前模型视图，删除和原提交核验不重新选择资源。
 * AI用途：新增资源映射时区分注册名称与模型主键，换读后重新选择。
 */
import type {DataView} from '@spark-appworks/spark-data'

/** 候选按名称绑定，字段查询只接受该空间内唯一可读的模型原键。 */
export function captureMenuResource(models: DataView, space: string, name: string) {
  const problem = '无法确认原空间的唯一资源，请重新选择'
  const assertScope = () => {
    if (!space || !name || models.queryContext['dataSetId'] !== space || !models.isCompleteResult()) throw Error(problem)
  }
  assertScope()
  const candidates = models.rows.filter(item => {
    models.captureReadRow(item, ['dataSetId', 'Name'])()
    if (item['dataSetId'] !== space) throw Error(problem)
    return item['Name'] === name
  })
  const row = candidates[0]
  if (!row || candidates.length !== 1) throw Error(problem)
  const check = models.captureReadRow(row, ['rowid', 'dataSetId', 'Name', 'Type', 'DbName'])
  const id = row['rowid']
  if (typeof id !== 'string' || id.length === 0 || id.trim() !== id || models.getPkKey(row) !== id) throw Error(problem)
  return {row, id, assertCurrent() {
    assertScope()
    check()
    if (row['rowid'] !== id || row['Name'] !== name || row['dataSetId'] !== space) throw Error(problem)
  }}
}

const checks = new WeakMap<DataView, () => void>()

function captureDispatch(view: DataView): () => void {
  const check = checks.get(view)
  return () => {
    if (!check) return
    if (checks.get(view) !== check) throw Error('原导航宿主提交已失效')
    check()
  }
}

/** 仅包围本次表单保存，正式派发前复核原模型查询。 */
export async function saveMenuMapping(view: DataView, check: () => void, save: () => Promise<void>): Promise<void> {
  const table = view.dataTable
  if (!table || checks.has(view)) throw Error('导航宿主视图已失效或正在提交')
  check()
  table.bindFormalSaveGuard(captureDispatch)
  checks.set(view, check)
  try {await save()} finally {checks.delete(view)}
}
