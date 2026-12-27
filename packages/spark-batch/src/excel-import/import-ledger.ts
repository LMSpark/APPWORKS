/**
 * @module @spark-appworks/spark-batch:excel-import/import-ledger
 * 职责：按 Excel 单文件日志核对本人可见的分表写入记录。
 * 边界：只解释原次登记。部分作废不会改整文件状态，不能据此计算现存量或允许重发。
 * AI用途：按正式批次和文件日志键追溯原写入，不能按同名工作簿或方案推断。
 */

/** 原文件批次投影。动态列值在使用前按单文件日志的服务合同核实。 */
type FileLog = Readonly<{
  /** 原文件登记键，禁止用文件名定位。 */
  rowid: unknown
  /** 单文件导入须与文件登记键相同。 */
  batch_id: unknown
  /** 仅接纳 Excel 文件登记。 */
  type: unknown
  /** 只能是成功或整文件已作废，不代表每行结果。 */
  import_status: unknown
  /** 原上传名称，仅用于展示。 */
  uploadFileName: unknown
}>
/** 每次读取都必须交齐正式明细键、文件外键、目标表与数量。 */
type TableLog = Readonly<{
  /** 同一批内唯一的明细键。 */
  rowid: unknown
  /** 关联本次原文件登记，不能跨批。 */
  log_id: unknown
  /** 分表所属数据库的正式名称。 */
  db_name: unknown
  /** 与库名共同限定原写入表。 */
  table_name: unknown
  /** 原写入数量，限非负安全整数或其规范十进制文本。 */
  row_count: unknown
}>

function identity(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim() !== value) throw Error('导入日志标识不完整')
  return value
}

function count(value: unknown) {
  const rows = typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value) ? Number(value) : value
  if (typeof rows !== 'number' || !Number.isSafeInteger(rows) || rows < 0) throw Error('导入日志的分表写入数无效')
  return rows
}

/** 正式业务视图允许读取的主键及导入来源，不能用行序号或工作簿名替代。 */
type ImportTarget = Readonly<{
  /** DataView 按模型解析出的业务行键。 */
  key: string
  /** 当前行可见的原日志引用。 */
  logId: string
}>

/** 仅处理 Excel 单文件导入。服务按库表合并原写入数，前端不再次合计或推断未返回的目标。 */
export function describeExcelImport(file: FileLog, tables: readonly TableLog[]) {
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
    return Object.freeze({key,db,table,written:count(row['row_count'])})
  })
  const outcome = status === 'voided' ? '整文件已作废' : '原导入已登记，可能有部分作废'
  const lines = details.map(item => `${item.db}.${item.table} ${item.written} 行`)
  const text = `批次 ${id}（${name}）${outcome}。本人可见的原写入量不代表当前存量。\n${lines.join('\n') || '无可见分表记录'}`
  // 结果视图只投影可核的原写入记录，不按行数虚构逐行成功。
  const records = details.map(item=>Object.freeze({...item,logId:id,status,rowOutcome:'unknown',replayAllowed:false} as const))
  // 逐分表按原日志行键复核。响应可重排，数量相同也不能掩盖换表或换键。
  const verifyDetails = (next: readonly TableLog[]) => {
    const observed = new Map(details.map(item=>[item.key,item]))
    if(next.length!==observed.size) throw Error('导入分表记录可见范围已变化')
    for(const row of next){
      const key=identity(row['rowid']), item=observed.get(key)
      if(!item || row['log_id']!==id || row['db_name']!==item.db || row['table_name']!==item.table ||
        count(row['row_count'])!==item.written) throw Error('导入分表记录已变化，请重新核对原批次')
      observed.delete(key)
    }
  }
  const locate = (model:string, rows:readonly ImportTarget[])=>{
    const seen = new Set<string>()
    return Object.freeze(rows.map(row=>{
      const key = identity(row.key)
      if (seen.has(key) || row.logId!==id) throw Error('业务目标跨批或主键重复')
      seen.add(key)
      return Object.freeze({model:identity(model),key,logId:id,rowOutcome:'unknown',replayAllowed:false} as const)
    }))
  }
  return Object.freeze({id,status,verifyDetails,locate,details:Object.freeze(details),records:Object.freeze(records),text,
    visibility:details.length ? 'visible' as const : 'not-visible' as const,
    rowOutcome:'unknown', replayAllowed:false} as const)

}
