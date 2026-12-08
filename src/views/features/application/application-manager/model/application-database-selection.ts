/** 当前数据库选择在正式首派前仍须匹配原读和本次待新增关系。 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'

/** 数据库正式引用键保留原值及类型。 */
export function databaseReferenceId(value: unknown): string | number {
  if ((typeof value === 'string' && value.trim()) || (typeof value === 'number' && Number.isFinite(value))) return value
  throw new Error('所选数据库缺少有效身份')
}

function databaseText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === null || value === undefined) return ''
  throw new Error('所选数据库的名称或描述不是文本')
}

/** 数据库名称和描述按关系模型的文本字段保存。 */
export function databaseRelationValues(row: Readonly<DataRow>) {
  return {conid: databaseReferenceId(row['Id']), conName: databaseText(row['Name']), cnName: databaseText(row['Remark'])}
}

/** 将待提交行与本次选择的字段逐项核对。 */
export function matchesDatabaseDraft(row: DataRow | null, values: Readonly<Partial<DataRow>>): boolean {
  return row !== null && Object.entries(values).every(([field, value]) => Object.is(row[field], value))
}

const assignments = new WeakMap<DataView, () => void>()

function captureAssignment(view: DataView): () => void {
  const check = assignments.get(view)
  return () => {
    if (!check) return
    if (assignments.get(view) !== check) throw new Error('原数据库选择已失效')
    check()
  }
}

/** 只给本次正式派发绑定候选证明，原回执核验不重新选择数据库。 */
export async function withApplicationDatabaseSelection<T>(view: DataView, check: () => void, save: () => Promise<T>): Promise<T> {
  const table = view.dataTable
  if (!table || assignments.has(view)) throw new Error('原数据库选择正在办理或已失效')
  check()
  table.bindFormalSaveGuard(captureAssignment)
  assignments.set(view, check)
  try {return await save()} finally {assignments.delete(view)}
}
