/**
 * @module @spark-appworks/spark-batch:excel-import/import-ledger
 * 职责：按 Excel 单文件日志核对本人可见的分表写入记录。
 * 边界：只解释原次登记。部分作废不会改整文件状态，不能据此计算现存量或允许重发。
 * AI用途：按正式批次和文件日志键追溯原写入，不能按同名工作簿或方案推断。
 */

/** 原文件批次投影。动态列值在使用前按单文件日志的服务合同核实。 */
type FileLog = Readonly<{
  /** 正式登记键，只取自日志行。 */
  rowid: unknown
  /** 单文件导入须与文件登记键相同。 */
  batch_id: unknown
  /** 仅接纳 Excel 文件登记。 */
  type: unknown
  /** 只能是成功或整文件已作废，不代表每行结果。 */
  import_status: unknown
  /** 原上传名。只有完整的原提交标记可用于检索候选。 */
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

/** 业务按钮明确指定被更新的业务行，原日志为空时也必须提供原值。 */
type TargetInput = Readonly<{
  /** 当前业务模型的正式名称。 */
  model: string
  /** 提交前显式选中的正式目标行键。 */
  key: string
  /** 本次原查询的日志外键，未导入过的行可为空。 */
  previousLogId: string | null
  /** 含原模板、映射、运行参数及工作簿内容的固定输入摘要。 */
  inputDigest:string
  /** 用户已选择的工作簿名称，不用它推断日志主键。 */
  workbook: string
}>

/** 重开只读取原业务留存的提交凭据。仅凭相同的文件、方案与目标无法区分多次导入。 */
type TargetReview = Readonly<{
  /** 含上传标记及已核日志键的原提交凭据，不授予权限。 */
  evidence:string
}>

function uploadIdentity(input: Omit<TargetInput,'previousLogId'>) {
  const model = identity(input.model), key = identity(input.key)
  const name = identity(input.workbook)
  const suffix = /\.xlsx?$/i.exec(name)?.[0]
  if (!suffix || /[\\/"\r\n]/.test(name)) throw Error('工作簿名不能用于原次复核')
  const digest=input.inputDigest
  if (!/^[a-f0-9]{64}$/.test(digest)) throw Error('导入输入摘要无效')
  const prefix=`${name.slice(0,-suffix.length)}-`
  const ending=`-${digest}${suffix}`
  const uploadName = prefix + crypto.randomUUID() + ending
  // ImportLedgerWriter 将上传名裁到 255 字符，禁止提交后才发现末尾标记无法核验。
  if (uploadName.length > 255) throw Error('工作簿名过长，请缩短后再确认导入')
  function verifyName(value:unknown) {
    if (typeof value!=='string' || !value.startsWith(prefix) || !value.endsWith(ending) ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value.slice(prefix.length,-ending.length))) {
      throw Error('工作簿、模板、映射、规则或运行参数已变化，无法匹配原次提交')
    }
    return value
  }
  return {model,key,digest,prefix,ending,uploadName,verifyName}
}

/** 参数行不是导入目标。按原次完整标记检索单文件登记，再以服务返回的日志键复核。 */
export function prepareExcelBatch(input: Omit<TargetInput,'previousLogId'>) {
  const {model,key,digest,uploadName,verifyName}=uploadIdentity(input)
  const receipt=(name:string,id:string|null)=>JSON.stringify(['batch',model,key,digest,name,id])
  const pendingEvidence=receipt(uploadName,null)
  return Object.freeze({
    uploadName,pendingEvidence,
    locate(mode:'submitted'|TargetReview) {
      const evidence=mode==='submitted'?pendingEvidence:mode.evidence
      const parsed:unknown=JSON.parse(evidence)
      if (!Array.isArray(parsed)) throw Error('无法匹配原次提交')
      const values:readonly unknown[]=parsed
      const uploadFileName=verifyName(values[4]), known=values[5]===null?null:identity(values[5])
      if (receipt(uploadFileName,known)!==evidence) throw Error('无法匹配原次提交')
      return Object.freeze({
        uploadFileName,
        read(file:FileLog) {
          const {id,status}=describeExcelImport(file,[])
          if (file.uploadFileName!==uploadFileName || (known!==null && id!==known)) throw Error('原批次日志不符')
          return Object.freeze({logId:id,status,evidence:receipt(uploadFileName,id),rowOutcome:'unknown',replayAllowed:false} as const)
        },
      })
    },
  })
}

/** 为本次上传附加随机标记。先从原目标行取得正式新外键，再比对日志和上传标记。 */
export function prepareExcelTarget(input: TargetInput) {
  const {model,key,digest,prefix,ending,uploadName,verifyName}=uploadIdentity(input)
  const previous = input.previousLogId === null ? null : identity(input.previousLogId)
  const receipt=(uploaded:string,id:string|null)=>JSON.stringify([model,key,digest,uploaded.slice(prefix.length,-ending.length),id])
  return Object.freeze({
    uploadName,
    pendingEvidence:receipt(uploadName,null),
    read(row:ImportTarget, file:FileLog, mode:'submitted'|TargetReview) {
      const actual=verifyName(file.uploadFileName)
      const evidence=receipt(actual,row.logId)
      const matches=mode==='submitted' ? row.logId!==previous && actual===uploadName :
        row.logId===previous && (mode.evidence===evidence || mode.evidence===receipt(actual,null))
      if (!matches || row.key !== key || identity(row.logId) !== file.rowid ||
        file.batch_id !== row.logId || file.type !== 'excel' ||
        (file.import_status !== 'success' && file.import_status !== 'voided')) throw Error('原行、日志外键或本次上传标记不符')
      return Object.freeze({model,key,logId:row.logId,evidence,inputDigest:digest,status:file.import_status,replayAllowed:false} as const)
    },
  })
}
