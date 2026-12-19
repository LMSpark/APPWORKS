/**
 * @module app:views/features/application/application-manager/model/application-database-selection
 * 职责：核对数据库候选、本次关系草稿以及回读后的关联目录。
 * 边界：首次派发前复核原选择，已确认的关系按原应用和关系键续查。
 * AI用途：区分数据库引用键与关系行键，核对完整目录和精确回读的结果。
 */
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

/** 单个运行视图内已确认但尚未完成两次读取的原关系。弹窗重开仍须按原应用核对。 */
export type DatabaseRelationReadback = Readonly<{
  /** 数据库关系所归属的应用身份。 */
  sysid: string
  /** 在原视图定位当前记录的正式键。 */
  id: string | number
  /** 定位目录中的目标数据库。 */
  databaseId?: string | number
  /** 区分本次数据库关系的变更动作。 */
  operation: '关联' | '删除' | '原关联提交'
}>

const pending = new WeakMap<DataView, Map<string, DatabaseRelationReadback>>()

export function relationReadbacks(view: DataView): Map<string, DatabaseRelationReadback> {
  const existing = pending.get(view)
  if (existing) return existing
  const entries = new Map<string, DatabaseRelationReadback>()
  pending.set(view, entries)
  return entries
}

/** 精确回读与目录查询必须共同证明同一关系的当前状态。 */
export function checkRelationDirectory(view: DataView, target: DatabaseRelationReadback): void {
  view.captureReadResult()()
  if (!view.isCompleteResult()) throw Error('原应用关联目录未读全')
  let matches = 0
  for (const row of view.rows) {
    view.captureReadRow(row, [view.primaryKey, 'sysid', 'type'])()
    if (row['sysid'] !== target.sysid || row['type'] !== 'database') throw Error('关联目录超出原应用范围')
    if (view.getPkKey(row) !== target.id) continue
    if (target.databaseId === undefined) throw Error('关联目录仍包含已删除的原关系')
    view.captureReadRow(row, ['conid', 'isRef'])()
    if (row[view.primaryKey] !== target.id || row['conid'] !== target.databaseId || !isDatabaseReference(row['isRef'])) {
      throw Error('关联目录与原数据库引用不一致')
    }
    matches++
  }
  if (target.databaseId !== undefined && matches !== 1) throw Error('关联目录未返回唯一原关系')
}

/** 只有明确的引用标记允许解除关联，禁止将其他值转换成 1。 */
export function isDatabaseReference(value: unknown): boolean {
  return value === 1 || value === '1'
}
