/**
 * @module app:views/features/application/application-manager/model/application-owner-candidates
 * 职责：使用 FB29 人员视图分页选择应用负责人并按原人员引用核验。
 * 边界：候选和核验视图须属同一人员表，指派证明仅供本次提交使用。
 * AI用途：分开核对人员主键 ID 与关系保存的 rowid，引用改指时要求重选。
 */
import {buildDataViewKey, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {isKey} from '@/views/features/shared/runtime/use-creator-reference-lookup'

export const PERSON_SCENARIO = 'FB291E325272007AEED8921C28B93CFD'
export const applicationOwnerPickerKey = buildDataViewKey('Base_UserInfo', 'applicationOwnerCandidates', PERSON_SCENARIO)
const lookupKey = buildDataViewKey('Base_UserInfo', 'applicationOwnerByKey', PERSON_SCENARIO)
const fields = ['rowid', 'UserName']

/** personKey 是 Base_UserInfo.ID，id 是负责人关系保存的 rowid。 */
type Candidate = Readonly<{
  /** 在候选目录中定位人员的正式键。 */
  personKey: string | number;
  /** 在原视图定位当前记录的正式键。 */
  id: string | number;
  /** 界面显示的应用或人员名称。 */
  label: string;
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
}>

function readCandidate(view: DataView, row: Readonly<DataRow>): Candidate {
  const primaryKey = view.primaryKey, key = view.getPkKey(row)
  const assertCurrent = view.captureReadRow(row, [...new Set([...fields, primaryKey])])
  if (primaryKey !== 'ID' || !isKey(key) || !Object.is(row[primaryKey], key)) throw Error('未能确认当前候选的正式行键')
  const id = row['rowid'], label = row['UserName']
  if (!isKey(id) || typeof label !== 'string' || !label.trim()) {
    throw Error('未能确认所选人员的身份与姓名')
  }
  return {personKey: key, id, label, assertCurrent}
}

/** 选择和保存只持有当次查询的证明，负责人字段仍由原关系视图保存。 */
export class ApplicationOwnerCandidates {
  private readonly picker: DataView
  private readonly lookup: DataView

  /** 从页面运行实例解析同表的分页候选视图与按键核验视图。 */
  constructor(runtime: PageRuntime) {
    const picker = runtime.resolveView(applicationOwnerPickerKey), lookup = runtime.resolveView(lookupKey)
    if (!picker?.dataTable || lookup?.dataTable !== picker.dataTable) throw Error('应用负责人缺少同一正式人员模型的候选与核验视图')
    this.picker = picker
    this.lookup = lookup
  }

  /** 按选择键解析负责人候选。 */
  async choose(row: Readonly<DataRow>): Promise<Candidate> {
    const selected = readCandidate(this.picker, row)
    const verified = await this.read(selected.id, selected)
    selected.assertCurrent()
    return verified
  }

  /** 读取本次查询可用的人员候选。 */
  async read(id: unknown, expected?: Candidate): Promise<Candidate> {
    if (!isKey(id)) throw Error('负责人缺少正式人员引用')
    const view = this.lookup
    assertOwnerLookupScope(view)
    view.queryContext = {...view.queryContext, ownerCandidateId: id}
    const result = await view.requestRefresh({defer: false})
    assertOwnerLookupScope(view)
    const row = view.rows[0]
    if (!result.success || result.refreshStatus !== 'read' || view.queryContext['ownerCandidateId'] !== id
      || row?.['rowid'] !== id || !view.isCompleteResult(1)) {
      throw Error('未能按原键读取唯一可用的负责人')
    }
    const candidate = readCandidate(view, row)
    if (expected && Object.is(expected.id, id) && !Object.is(expected.personKey, candidate.personKey)) {
      throw Error('负责人引用已改指，请重新选择人员')
    }
    return candidate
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

/** 唯一性须按原人员引用核对，候选姓名等附加条件可能隐藏同引用的其他档案。 */
function assertOwnerLookupScope(view: DataView): void {
  const scope = view.scopeFilter
  if (view.filterExpression || !scope || !('field' in scope) || scope.field !== 'rowid' || scope.operator !== 'eq'
    || !isRecord(scope.value) || scope.value['Type'] !== 'GetInputParam' || scope.value['ParamName'] !== 'ownerCandidateId') {
    throw Error('负责人核验范围已变化，请重新打开应用管理')
  }
}
