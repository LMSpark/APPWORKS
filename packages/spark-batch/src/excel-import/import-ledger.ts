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

/** 指向应用已登记的目标表。按原业务行核对时指定正式键，批次预览时显式传空。 */
export type ExcelTargetScope = Readonly<{
  /** 业务模型名，用于后继 DataView 定位。 */
  model:string
  /** 由正式应用与数据库关系取得的数据库名称。 */
  db:string
  /** 物理表名，不能用模型显示名代填。 */
  table:string
  /** 精确目标的原查询键。首屏预览无指定目标。 */
  key:string|null
}>

/** 正式业务视图允许读取的主键及导入来源，不能用行序号或工作簿名替代。 */
type ImportTarget = Readonly<{
  /** DataView 按模型解析出的业务行键。 */
  key: string
  /** 当前行可见的原日志引用。 */
  logId: string
}>

/** 来自服务的一条分表原写入记录。 */
type ExcelTableWrite = Readonly<{
  /** 文件下的分表日志主键，与业务主键不同。 */
  key:string
  /** 正式数据库名称。 */
  db:string
  /** 正式物理表名称。 */
  table:string
  /** 该次原写入量，不能解释为现存行数。 */
  written:number
}>

/** 文件和目标都不能代替原工作簿逐行结果。 */
type ExcelRowOutcome = Readonly<{
  /** 没有源行裁决时固定待核。 */
  rowOutcome:'unknown'
  /** 原批不允许自动重发。 */
  replayAllowed:false
}>

/** 能按业务键独立重读的目标，以及该目标所属的分表明细。 */
export type ExcelTargetReceipt = ImportTarget & ExcelRowOutcome & Omit<ExcelTargetScope,'key'> & Readonly<{
  /** 指定库表在本次文件日志下的明细主键。 */
  detailKey:string
}>

/** 分表日志的标准结果视图行。 */
type ExcelTableRecord = ExcelTableWrite & ExcelRowOutcome & Readonly<{
  /** 原文件键。 */
  logId:string
  /** 该文件的整批登记状态。 */
  status:'success'|'voided'
}>

/** 原文件状态及本人可见的写入记录。方法仅在本次核对期间使用，不交付视图权限。 */
export type ExcelImportLedger = ExcelRowOutcome & Readonly<{
  /** 单文件批次键，等同该文件日志主键。 */
  id:string
  /** 只描述整文件登记，部分作废仍可能为 success。 */
  status:'success'|'voided'
  /** 只对当前人已读全的分表记录作解释。 */
  visibility:'visible'|'not-visible'
  /** 可读的文件登记及原写入摘要。 */
  text:string
  /** 按正式分表键逐项保留，禁止在前端二次合计。 */
  details:readonly ExcelTableWrite[]
  /** 已带文件键和状态的本地结果视图行。 */
  records:readonly ExcelTableRecord[]
  /** 比对两次读取的分表登记及原写入量。 */
  verifyDetails(next:readonly TableLog[]):void
  /** 目标须同时属于原批与该物理库表。指定主键时只接受唯一命中。 */
  locate(scope:ExcelTargetScope,rows:readonly ImportTarget[]):readonly ExcelTargetReceipt[]
}>

/** 原件复查期间逐项核对已获准的分表登记。允许重排，不能混合两个可见范围。 */
export function verifyExcelImportRecords(original: readonly ExcelTableRecord[], current: readonly ExcelTableRecord[]): void {
  const pending = new Map(original.map(item => [item.key, item]))
  if (pending.size !== original.length || current.length !== original.length) throw Error('导入分表记录可见范围已变化')
  for (const row of current) {
    const item = pending.get(row.key)
    if (item?.logId !== row.logId || row.status !== item.status || row.db !== item.db ||
      row.table !== item.table || row.written !== item.written) throw Error('导入分表记录已变化，请重新核对原批次')
    pending.delete(row.key)
  }
}

function tableWrites(id: string, tables: readonly TableLog[]) {
  const keys = new Set<string>(), targets = new Set<string>()
  return tables.map(row => {
    const key = identity(row['rowid'])
    const db = identity(row['db_name']), table = identity(row['table_name'])
    const target = JSON.stringify([db,table])
    if (row['log_id'] !== id || keys.has(key) || targets.has(target)) throw Error('导入分表记录跨批或重复')
    keys.add(key)
    targets.add(target)
    return Object.freeze({key,db,table,written:count(row['row_count'])})
  })
}

/** 仅处理 Excel 单文件导入。服务按库表合并原写入数，前端不再次合计或推断未返回的目标。 */
export function describeExcelImport(file: FileLog, tables: readonly TableLog[]):ExcelImportLedger {
  const id = identity(file['rowid'])
  const status = file['import_status']
  const name = file['uploadFileName']
  if (file['type'] !== 'excel' || file['batch_id'] !== id || typeof name !== 'string' || !name.trim()
    || (status !== 'success' && status !== 'voided')) throw Error('无法核对 Excel 单文件批次或状态')
  const details = tableWrites(id,tables)
  const outcome = status === 'voided' ? '整文件已作废' : '原导入已登记，可能有部分作废'
  const lines = details.map(item => `${item.db}.${item.table} ${item.written} 行`)
  const text = `批次 ${id}（${name}）${outcome}。本人可见的原写入量不代表当前存量。\n${lines.join('\n') || '无可见分表记录'}`
  // 结果视图只投影可核的原写入记录，不按行数虚构逐行成功。
  const toRecords = (rows:readonly ExcelTableWrite[])=>rows.map(item=>Object.freeze({
    ...item,logId:id,status,rowOutcome:'unknown',replayAllowed:false,
  } as const))
  const records = toRecords(details)
  const verifyDetails = (next: readonly TableLog[]) => verifyExcelImportRecords(records,toRecords(tableWrites(id,next)))
  const locate = (source:ExcelTargetScope, rows:readonly ImportTarget[])=>{
    const model=identity(source.model), db=identity(source.db), table=identity(source.table)
    const detail=details.find(item=>item.db===db && item.table===table)
    if (!detail) throw Error('未取得原目标库表对应的导入分表记录')
    if (source.key!==null && (rows.length!==1 || rows[0]?.key!==identity(source.key))) throw Error('未核到指定的原目标行')
    if (rows.length && (status==='voided'||!detail.written)) throw Error('可见目标与分表写入或整文件作废状态冲突')
    const seen = new Set<string>()
    return Object.freeze(rows.map(row=>{
      const key = identity(row.key)
      if (seen.has(key) || row.logId!==id) throw Error('业务目标跨批或主键重复')
      seen.add(key)
      return Object.freeze({model,db,table,detailKey:detail.key,key,logId:id,rowOutcome:'unknown',replayAllowed:false} as const)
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

/** 原行和参数行使用同一份标记解析规则。凭据明确区分两种用途，不携带读取权限。 */
function uploadIdentity(input: Omit<TargetInput,'previousLogId'>, kind:'target'|'batch') {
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
  // 原行留存本次随机标记，参数行留存完整上传名。两种正式凭据各自核对，不互换。
  const receipt=(uploaded:string,id:string|null)=>JSON.stringify(kind==='target'
    ? [model,key,digest,uploaded.slice(prefix.length,-ending.length),id]
    : ['batch',model,key,digest,uploaded,id])
  const pendingEvidence=receipt(uploadName,null)
  function locate(mode:'submitted'|TargetReview) {
    const evidence=mode==='submitted'?pendingEvidence:mode.evidence
    const parsed:unknown=JSON.parse(evidence)
    if (!Array.isArray(parsed)) throw Error('无法匹配原次提交')
    const values:readonly unknown[]=parsed
    const stored=kind==='target'?values[3]:values[4]
    const rawId=kind==='target'?values[4]:values[5]
    if (typeof stored!=='string') throw Error('无法匹配原次提交')
    const token=kind==='target'?stored:stored.slice(prefix.length,-ending.length)
    const known=rawId===null?null:identity(rawId)
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token)) {
      throw Error('无法匹配原次提交')
    }
    const uploadFileName=prefix+token+ending
    if (receipt(uploadFileName,known)!==evidence) throw Error('工作簿、模板、映射、规则或运行参数已变化，无法匹配原次提交')
    return Object.freeze({
      uploadFileName,
      read(file:FileLog):RegisteredBatch {
        const {id,status}=describeExcelImport(file,[])
        if (file.uploadFileName!==uploadFileName || (known!==null && id!==known)) throw Error('原批次日志不符')
        return Object.freeze({logId:id,status,evidence:receipt(uploadFileName,id),rowOutcome:'unknown',replayAllowed:false} as const)
      },
    })
  }
  return {uploadName,pendingEvidence,locate}
}

/** 参数行的原凭据只证明文件来源。另行指定的正式业务键必须独立复查。 */
type SeparateTargetReview = TargetReview & Readonly<{
  /** 由本次有权读取的参数字段提供，不能使用参数行主键代替。 */
  targetKey:string
}>

/** 文件身份已由上传标记及正式日志键核定，不包含目标查询或权限。 */
type RegisteredBatch = ExcelRowOutcome & Readonly<{
  /** 经完整上传标记复核的文件日志键。 */
  logId:string
  /** 只描述整文件，不表示逐项执行结果。 */
  status:ExcelImportLedger['status']
  /** 含文件键的原提交凭据，用于下一次独立复核。 */
  evidence:string
}>

/** 目标换批只解释本次可见关系，不交付其他批次的身份。 */
function matchBatchTarget(batch:RegisteredBatch,current:string|null) {
  if (current!==batch.logId) {
    const reason=current===null?'no-log':'different-log'
    return Object.freeze({targetScope:'file-only',reason,target:null,batch} as const)
  }
  if (batch.status==='voided') throw Error('原行仍关联整文件已作废的批次')
  const verified=Object.freeze({...batch,status:batch.status})
  return Object.freeze({targetScope:'exact',target:null,batch:verified} as const)
}

/** 参数行不能作为导入目标。只有独立重开并给出目标键时才允许核对此键的日志关系。 */
export function prepareExcelBatch(input: Omit<TargetInput,'previousLogId'>) {
  const batch=uploadIdentity(input,'batch')
  return Object.freeze({
    ...batch,
    reviewTarget({evidence,targetKey}:SeparateTargetReview) {
      const key=identity(targetKey)
      const marker=batch.locate({evidence})
      return Object.freeze({
        ...marker,
        reconcile(row:CurrentTarget,file:FileLog) {
          if (row.key!==key) throw Error('指定目标行已变化')
          return matchBatchTarget(marker.read(file),row.logId===null?null:identity(row.logId))
        },
      })
    },
  })
}

/** 已经按原主键获得本人可读的业务行。空外键必须来自明确可见的列。 */
type CurrentTarget = Readonly<{
  /** 本次复查使用的正式业务键。 */
  key:string
  /** 本次独立查询的日志键，缺列或拒读不得以空值代替。 */
  logId:string|null
}>

/** 新提交必须读到新外键。独立重开时若原行已属其他批次，只能交付原文件登记。 */
export function prepareExcelTarget(input: TargetInput) {
  const {model,key,inputDigest}=input
  const {uploadName,pendingEvidence,locate}=uploadIdentity(input,'target')
  const previous=input.previousLogId===null?null:identity(input.previousLogId)
  return Object.freeze({
    uploadName,pendingEvidence,
    locate(mode:'submitted'|TargetReview) {
      const marker=locate(mode)
      return Object.freeze({
        ...marker,
        reconcile(row:CurrentTarget,file:FileLog) {
          const batch=marker.read(file)
          const current=row.logId===null?null:identity(row.logId)
          if (row.key!==key || (mode==='submitted' ? current===previous || current!==batch.logId : current!==previous)) {
            throw Error('原行或日志外键在核对中变化')
          }
          const match=matchBatchTarget(batch,current)
          if (match.targetScope==='file-only') return match
          const target=Object.freeze({model,key,logId:batch.logId,evidence:batch.evidence,inputDigest,
            status:match.batch.status,replayAllowed:false} as const)
          return Object.freeze({targetScope:'exact',target,batch:null} as const)
        },
      })
    },
  })
}
