/** 应用负责人候选的分页选择及原人员引用精确核验。候选使用既有 FB29 正式人员视图。 */
import {buildDataViewKey, type DataRow, type DataView} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'

export const PERSON_SCENARIO = 'FB291E325272007AEED8921C28B93CFD'
export const applicationOwnerPickerKey = buildDataViewKey('Base_UserInfo', 'applicationOwnerCandidates', PERSON_SCENARIO)
const lookupKey = buildDataViewKey('Base_UserInfo', 'applicationOwnerByKey', PERSON_SCENARIO)
const fields = ['rowid', 'UserName']

type Candidate = Readonly<{id: string | number; label: string; assertCurrent: () => void}>

function isKey(value: unknown): value is string | number {
  return typeof value === 'string' ? value.trim().length > 0 : typeof value === 'number' && Number.isFinite(value)
}

function readCandidate(view: DataView, row: Readonly<DataRow>): Candidate {
  const primaryKey = view.primaryKey, key = view.getPkKey(row)
  const assertCurrent = view.captureReadRow(row, [...new Set([...fields, primaryKey])])
  if (!isKey(key) || !Object.is(row[primaryKey], key)) throw Error('未能确认当前候选的正式行键')
  const id = row['rowid'], label = row['UserName']
  if (!isKey(id) || typeof label !== 'string' || !label.trim()) {
    throw Error('未能确认所选人员的身份与姓名')
  }
  return {id, label, assertCurrent}
}

/** 选择和保存只持有当次查询的证明，负责人字段仍由原关系视图保存。 */
export class ApplicationOwnerCandidates {
  private readonly picker: DataView
  private readonly lookup: DataView

  constructor(runtime: PageRuntime) {
    const picker = runtime.resolveView(applicationOwnerPickerKey), lookup = runtime.resolveView(lookupKey)
    if (!picker?.dataTable || lookup?.dataTable !== picker.dataTable) throw Error('应用负责人缺少同一正式人员模型的候选与核验视图')
    this.picker = picker
    this.lookup = lookup
  }

  async choose(row: Readonly<DataRow>): Promise<Candidate> {
    const selected = readCandidate(this.picker, row)
    const verified = await this.read(selected.id)
    selected.assertCurrent()
    return verified
  }

  async read(id: unknown): Promise<Candidate> {
    if (!isKey(id)) throw Error('负责人缺少正式人员引用')
    const view = this.lookup
    view.queryContext = {...view.queryContext, ownerCandidateId: id}
    const result = await view.requestRefresh({defer: false})
    const row = view.rows[0]
    if (result.refreshStatus !== 'read' || view.queryContext['ownerCandidateId'] !== id
      || row?.['rowid'] !== id || !view.countReported || view.total !== 1 || view.rows.length !== 1 || view.nextPageAvailable) {
      throw Error('未能按原键读取唯一可用的负责人')
    }
    return readCandidate(view, row)
  }
}

/** 仅已捕获的人员指派需要候选证明。同一表的删除与原批次核验仍按各自源视图执行。 */
const assignments = new WeakMap<DataView, () => void>()
function captureAssignment(view: DataView): () => void {
  const check = assignments.get(view)
  return () => {
    if (!check) return
    if (assignments.get(view) !== check) throw Error('原负责人指派已失效')
    check()
  }
}

export async function withApplicationOwnerAssignment<T>(view: DataView, check: () => void, save: () => Promise<T>): Promise<T> {
  const table = view.dataTable
  if (!table || assignments.has(view)) throw Error('原负责人指派正在办理或已失效')
  check()
  table.bindFormalSaveGuard(captureAssignment)
  assignments.set(view, check)
  try { return await save() } finally { assignments.delete(view) }
}
