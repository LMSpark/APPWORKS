/**
 * @module @spark-appworks/spark-batch:excel-import/import-ledger
 * 职责：按 Excel 单文件日志核对本人可见的分表写入记录。
 * 边界：只解释原次登记。部分作废不会改整文件状态，不能据此计算现存量或允许重发。
 * AI用途：按正式批次和文件日志键追溯原写入，不能按同名工作簿或方案推断。
 */

/** 已由查询方核过字段读取许可的文件或明细日志行。 */
type LogRow = Readonly<Record<string, unknown>>

function identity(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim() !== value) throw Error('导入日志标识不完整')
  return value
}

function count(value: unknown) {
  const rows = typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value) ? Number(value) : value
  if (typeof rows !== 'number' || !Number.isSafeInteger(rows) || rows < 0) throw Error('导入日志的分表写入数无效')
  return rows
}

/** 仅处理 Excel 单文件导入。服务按库表合并原写入数，前端不再次合计或推断未返回的目标。 */
export function describeExcelImport(file: LogRow, tables: readonly LogRow[]) {
  const id = identity(file['rowid'])
  const status = file['import_status']
  const name = file['uploadFileName']
  if (file['type'] !== 'excel' || file['batch_id'] !== id || typeof name !== 'string' || !name.trim()
    || (status !== 'success' && status !== 'voided')) throw Error('无法核对 Excel 单文件批次或状态')
  const keys = new Set<string>(), targets = new Set<string>()
  const details = tables.map(row => {
    const key = identity(row['rowid'])
    const db = identity(row['db_name']), table = identity(row['table_name'])
    const target = JSON.stringify([db,table])
    if (row['log_id'] !== id || keys.has(key) || targets.has(target)) throw Error('导入分表记录跨批或重复')
    keys.add(key)
    targets.add(target)
    return `${db}.${table} ${count(row['row_count'])} 行`
  })
  const outcome = status === 'voided' ? '整文件已作废' : '原导入已登记，可能有部分作废'
  return `批次 ${id}（${name}）${outcome}。本人可见的原写入量不代表当前存量。\n${details.join('\n') || '无可见分表记录'}`
}
