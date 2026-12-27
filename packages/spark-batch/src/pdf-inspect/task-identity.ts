/**
 * @module @spark-appworks/spark-batch:pdf-inspect/task-identity
 * 职责：在一次核验工作区内核对原请求、任务与上传文件。
 * 边界：只保留已核对的请求、任务与规则键，不存文件内容或路径，不派发命令，不跨实例推断。
 * AI用途：判断初始化回执、原请求恢复和历史明细是否仍能交给同一批次。
 */
import {isRecord,sha256} from '@spark-appworks/spark-utils'

/** 当前实例派发前固定的清单。压缩包的展开成员需要独立的服务映射。 */
type OriginalBatch = Readonly<{
  /** 原始请求、规则和逐文件标识，来自同一次初始化输入。 */
  input: Readonly<{
    /** 原请求键，重查不得换号。 */
    requestId: string
    /** 原核验规则的正式键。 */
    configId: string
    /** 上传回执对应的原始文件，顺序可以与处理结果不同。 */
    files: ReadonlyArray<Readonly<{fileId: string}>>
  }>
  /** 含 ZIP 时不得用展开项数核对上传文件数。 */
  hasArchive: boolean
  /** 当前工作区按上传凭据识别的压缩包键。旧调用只有标志时仍保留待核提示。 */
  archiveIds?: readonly string[]
}>

/** 每个原命令视图独立持有。一次有效回读固定两个方向的对应关系，冲突不改旧值。 */
export class PdfInspectionTaskEvidence {
  private readonly jobs = new Map<string, string>()
  private readonly rules = new Map<string, string>()
  private readonly requests = new Map<string, string>()
  /** 仅固定完成时的文件、来源与规则位置。忽略返回顺序，不缓存原文或规则实测值。 */
  private readonly completed = new Map<string, string>()

  /** 接收已核验的初始化回执。同一请求可重读同一任务，其他请求不能占用该任务。 */
  confirm(requestId: unknown, inspectJobId: unknown): void {
    if (typeof requestId !== 'string' || !requestId.trim() || typeof inspectJobId !== 'string' || !inspectJobId.trim()) {
      throw Error('缺少原请求或任务编号')
    }
    const job = this.jobs.get(requestId)
    const request = this.requests.get(inspectJobId)
    if ((job !== undefined && job !== inspectJobId) || (request !== undefined && request !== requestId)) {
      throw Error('任务与原请求回执不匹配')
    }
    this.jobs.set(requestId, inspectJobId)
    this.requests.set(inspectJobId, requestId)
  }

  /** 原任务查询已通过视图校验。先核文件再记键，错误明细不能抢占原请求的任务号。 */
  checkResult(row: Readonly<Record<string, unknown>>, original?: OriginalBatch, history?: Readonly<Record<string, unknown>>): string {
    const snapshot = history ? historyBatch(row,history) : undefined
    if (snapshot && original) {
      const ids = new Set(snapshot.input.files.map(file => file.fileId))
      const archives = new Set(snapshot.archiveIds)
      if (original.input.configId !== snapshot.input.configId || original.input.requestId !== snapshot.input.requestId
        || original.hasArchive !== snapshot.hasArchive || original.input.files.length !== ids.size
        || original.input.files.some(file => !ids.delete(file.fileId))
        || (original.archiveIds && (original.archiveIds.length !== archives.size || original.archiveIds.some(id => !archives.delete(id))))) {
        throw Error('历史文件与原上传清单不一致')
      }
    }
    const batch = original?.archiveIds ? original : snapshot ?? original
    const evidence = batch ? checkFiles(row, batch) : '本次未保留原上传清单，仅展示服务返回的任务明细。'
    const request = row['requestId']
    if (typeof request !== 'string') throw Error('缺少原请求编号')
    // 历史行可提供任务明细中缺省的规则键。缺省不能清除上次明确读到的身份。
    const rule = row['configId'] ?? history?.['configId'] ?? batch?.input.configId
    const previous = this.rules.get(request)
    if (rule !== undefined && (typeof rule !== 'string' || !rule.trim() || previous !== undefined && previous !== rule)) {
      throw Error('任务与原核验规则不匹配')
    }
    const summary = describeResults(row['files'],batch)
    const signature = row['status']==='COMPLETED' ? completionEvidence(row['files']) : undefined
    const prior = this.completed.get(request)
    if (prior !== undefined && prior !== signature) throw Error('已完成任务的状态、文件或规则结果发生变化，请复核原任务')
    this.confirm(request, row['inspectJobId'])
    if (typeof rule === 'string') this.rules.set(request, rule)
    if (signature !== undefined) this.completed.set(request,signature)
    return evidence + summary
  }
}

/** 历史的 fileCount 是展开后的数量，sourceFiles 只含快照去重的原件。老回执不按名称猜归属。 */
function historyBatch(row: Readonly<Record<string,unknown>>, history: Readonly<Record<string,unknown>>): OriginalBatch | undefined {
  const requestId = history['requestId'], configId = history['configId']
  if (typeof requestId !== 'string' || !requestId.trim() || requestId !== row['requestId'] || history['inspectJobId'] !== row['inspectJobId']
    || typeof configId !== 'string' || !configId.trim() || (row['configId'] !== undefined && row['configId'] !== null && configId !== row['configId'])) {
    throw Error('历史记录与原核验任务不符')
  }
  const count = history['fileCount'], sources = history['sourceFiles']
  const progress = isRecord(row['progress']) ? row['progress'] : row
  if (count !== undefined && count !== null && (typeof count !== 'number' || !Number.isSafeInteger(count) || count <= 0 || count !== progress['total'])) {
    throw Error('历史文件总数与原任务进度不符')
  }
  if (sources === undefined || sources === null) return undefined
  if (!Array.isArray(sources) || !sources.length || count === undefined || count === null) throw Error('历史原件清单不完整')
  const ids = new Set<string>(), archiveIds: string[] = []
  const files = sources.map(source => {
    const fileId = isRecord(source) && source['fileId'], format = isRecord(source) && source['format']
    if (typeof fileId !== 'string' || !fileId.trim() || fileId.trim() !== fileId || ids.has(fileId)
      || (format !== 'PDF' && format !== 'ZIP')) throw Error('历史原件标识重复或格式无效')
    ids.add(fileId)
    if (format === 'ZIP') archiveIds.push(fileId)
    return {fileId}
  })
  return {input:{requestId,configId,files},hasArchive:archiveIds.length > 0,archiveIds}
}

/** 普通 PDF 可以分次完成，完成态必须包含原清单中的每个文件且仅一次。 */
function checkFiles(row: Readonly<Record<string, unknown>>, original: OriginalBatch): string {
  const {input, hasArchive} = original
  if (row['requestId'] !== input.requestId || (row['configId'] !== null && row['configId'] !== undefined && row['configId'] !== input.configId)) {
    throw Error('任务与原请求回执不匹配')
  }
  if (hasArchive) return original.archiveIds ? checkArchives(row,original) : '本批含 ZIP，尚未核对展开成员与原上传清单的对应关系。'
  const files = row['files'], remaining = new Set(input.files.map(file => file.fileId))
  if (!Array.isArray(files)) throw Error('任务缺少文件明细')
  // 原命令核验读取任务进度，历史和恢复视图将进度投影为列。
  const progress = isRecord(row['progress']) ? row['progress'] : row
  if (progress['total'] !== undefined && progress['total'] !== input.files.length) {
    throw Error('核验文件总数与原上传清单不符')
  }
  if (progress['finished'] !== undefined && progress['finished'] !== files.length) throw Error('文件核验进度与明细不符')
  if (remaining.size!==input.files.length || [...remaining].some(id=>!id.trim() || id.trim()!==id)) throw Error('原文件键缺失或重复')
  for (const file of files) {
    if (!isRecord(file) || typeof file['fileId'] !== 'string' || (file['sourceFileId'] !== null && file['sourceFileId'] !== undefined && file['sourceFileId'] !== file['fileId'])
      || (file['entryName'] !== null && file['entryName'] !== undefined) || !remaining.delete(file['fileId'])) {
      throw Error('文件明细重复或不属于原上传清单')
    }
  }
  if (row['status'] === 'COMPLETED' && remaining.size) throw Error('已完成任务缺少原上传文件明细')
  const summary = `按原上传清单已核对 ${files.length} 项文件编号，剩余 ${remaining.size} 项。`
  if (!remaining.size) return summary
  const missing = input.files.flatMap(({fileId}, index) => remaining.has(fileId) ? [`第 ${index + 1} 件（${fileId}）`] : [])
  return `${summary}尚无明细：${missing.join('、')}。请按原请求复查。`
}

/** 只按服务返回的原文件键归组。一个 ZIP 可有多个同名成员，成员身份只能取 fileId。 */
function checkArchives(row: Readonly<Record<string,unknown>>, original: OriginalBatch): string {
  const files = row['files'], uploads = original.input.files
  if (!Array.isArray(files)) throw Error('任务缺少文件明细')
  const archives = new Set(original.archiveIds)
  const counts = new Map(uploads.map(file => [file.fileId, 0]))
  if (counts.size !== uploads.length || !archives.size || [...archives].some(id => !counts.has(id))) throw Error('原压缩包清单不完整')
  const progress = isRecord(row['progress']) ? row['progress'] : row
  const total = progress['total']
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < uploads.length || total < files.length
    || progress['finished'] !== files.length || (row['status'] === 'COMPLETED' && total !== files.length)) throw Error('压缩批次明细与进度不符')
  const members = new Set<string>()
  let unlinked = 0
  for (const file of files) {
    if (!isRecord(file)) throw Error('压缩批次缺少文件明细')
    const id = file['fileId'], source = file['sourceFileId']
    if (typeof id !== 'string' || !id.trim() || members.has(id)) throw Error('展开成员标识缺失或重复')
    members.add(id)
    if (source === undefined || source === null) {
      unlinked++
      continue
    }
    if (typeof source !== 'string' || !counts.has(source)) throw Error('展开来源不属于原上传清单')
    if (archives.has(source)) {
      if (counts.has(id) || typeof file['entryName'] !== 'string' || !file['entryName'].trim()) throw Error('ZIP 成员身份或来源不完整')
    } else if (source !== id || (file['entryName'] !== null && file['entryName'] !== undefined)) throw Error('普通文件与原上传键不符')
    counts.set(source, (counts.get(source) ?? 0) + 1)
  }
  const missing = [...counts.values()].filter(count => !count).length
  if (missing > total - files.length + unlinked) throw Error('展开明细缺少原上传来源')
  const list = uploads.map(({fileId},i) => `第 ${i+1} 件${archives.has(fileId) ? ' ZIP' : ' PDF'} 已对应 ${counts.get(fileId)} 项`)
  const pending = unlinked ? `另有 ${unlinked} 项缺少原文件键，来源待核。` : ''
  return `${list.join('、')}。展开后尚无明细 ${total-files.length} 项。${pending}`
}


/** 服务原样返回的矩形位置，不猜单位或按屏幕比例换算。 */
function evidenceRegion(evidence: unknown) {
  const box = isRecord(evidence) ? evidence['region'] : undefined
  if (box === null || box === undefined) return undefined
  if (!isRecord(box)) throw Error('核验问题区域无效')
  const coordinates = [box['x'],box['y'],box['width'],box['height']]
  if (coordinates.some((value,i)=>typeof value!=='number' || !Number.isFinite(value) || (i>=2 && value<0))) throw Error('核验问题区域无效')
  return coordinates
}

/** 仅按逐件正式结论汇总。问题位置来自服务页码及区域，不显示文件内容。 */
function describeResults(files: unknown, batch?: OriginalBatch): string {
  if (!Array.isArray(files) || !files.length) return ''
  const counts = {PASS:0, FAIL:0, REVIEW:0, ERROR:0, FAILED:0, unknown:0}
  const ordinals = new Map(batch?.input.files.map((item,index) => [item.fileId,index + 1]))
  const positions: string[] = []
  let problems = 0
  for (const [index,file] of files.entries()) {
    if (!isRecord(file)) throw Error('文件核验明细无效')
    const status = file['executionStatus'], conclusion = file['conclusion']
    if (status === 'FAILED') counts.FAILED++
    else if (status === 'COMPLETED' && (conclusion === 'PASS' || conclusion === 'FAIL' || conclusion === 'REVIEW' || conclusion === 'ERROR')) counts[conclusion]++
    else counts.unknown++
    if (!Array.isArray(file['rules'])) continue
    for (const rule of file['rules']) {
      if (!isRecord(rule) || (rule['status'] !== 'FAIL' && rule['status'] !== 'REVIEW' && rule['status'] !== 'ERROR')) continue
      problems++
      const evidence = rule['evidence'], id = rule['ruleId']
      const page = isRecord(evidence) ? evidence['page'] : undefined
      const at = typeof page === 'number' && Number.isSafeInteger(page) && page > 0 ? `第 ${page} 页` : '页码待核'
      const source = file['sourceFileId'] ?? (batch?.hasArchive ? undefined : file['fileId'])
      const ordinal = typeof source === 'string' ? ordinals.get(source) : undefined
      const member = ordinal !== undefined && typeof source === 'string' && batch?.archiveIds?.includes(source) === true
      const location = member ? `ZIP 成员 ${file['entryName']}（${file['fileId']}）` : 'PDF'
      const origin = ordinal ? `，原件 #${ordinal}（${source}），${location}` : '，原件待核'
      const region = evidenceRegion(evidence)
      positions.push(`结果 #${index+1}，规则 ${typeof id === 'string' && id.trim() ? id : '待核'}，${at}${origin}${region ? `，原区域（x, y, 宽, 高）${region.join(', ')}` : ''}`)
    }
  }
  const summary = `通过 ${counts.PASS}，不通过 ${counts.FAIL}，待复核 ${counts.REVIEW}，核验异常 ${counts.ERROR}，执行失败 ${counts.FAILED}，状态待核 ${counts.unknown}。`
  return problems ? `${summary}规则问题 ${problems} 项。${positions.join('、')}。仅定位服务记录，未核原件字节与版本。` : summary
}


/** 同一任务重开时比较可核的终态字段，不能用同号替换的报告解释原问题。 */
function completionEvidence(files: unknown, mode:'identity'|'report'='identity'): string {
  if (!Array.isArray(files) || !files.length) throw Error('已完成任务缺少文件明细')
  const ids = new Set<string>()
  const members = files.map(file=>{
    if (!isRecord(file)) throw Error('文件核验明细无效')
    const id = file['fileId']
    if (typeof id!=='string' || !id.trim() || id.trim()!==id || ids.has(id)) throw Error('文件核验明细键缺失或重复')
    ids.add(id)
    const rules = file['rules'] ?? []
    if (!Array.isArray(rules)) throw Error('规则核验明细无效')
    const positions = rules.map(rule=>{
      if (!isRecord(rule)) throw Error('规则核验明细无效')
      const evidence = rule['evidence']
      // 原始值仅在计算报告摘要时短暂使用。实例的同步身份记录不保留正文或实测值。
      const detail = mode==='report' ? [rule['actualRaw'],rule['actual'],rule['expected'],rule['sealCount'],rule['ruleName'],
        rule['statusText'],rule['reasonMessage'],rule['suggestion']] : null
      return JSON.stringify([detail,rule['ruleId'],rule['type'],rule['status'],rule['matched'],rule['reasonCode'],rule['reasonSource'],
        isRecord(evidence)?[evidence['page'],evidence['method'],evidenceRegion(evidence),evidence['confidence']]:null])
    }).sort()
    return JSON.stringify([id,file['fileName'],file['sourceFileId'],file['sourceFileName'],file['reasonCode'],file['entryName'],file['executionStatus'],file['conclusion'],positions])
  })
  return JSON.stringify(members.sort())
}

/** 核验任务的完整结果投影。恢复定位和单独一行文件都不足以生成复核清单。 */
type ReviewResult = Readonly<{
  /** 结果对应的任务号。 */
  inspectJobId: unknown
  /** 任务初始化原请求。 */
  requestId: unknown
  /** 原规则编号，结果允许为空，此时由历史行补证。 */
  configId: unknown
  /** 只有已完成任务有可交接的终态摘要。 */
  status: unknown
  /** 展开后的总件数。 */
  total: unknown
  /** 处理完成件数。 */
  finished: unknown
  /** 由正式服务返回的逐件结论。 */
  files: unknown
}>

/** 复核方从本次历史查询取得的原件和任务身份。 */
type ReviewHistory = Pick<ReviewResult,'inspectJobId'|'requestId'|'configId'|'status'> & Readonly<{
  /** 原任务展开后的文件数。 */
  fileCount: unknown
  /** 服务去重后的原件键和格式。 */
  sourceFiles: unknown
}>

/** 本地复核清单比对当前正式结果与用户持有的原件。清单不授予下载权，也不证明服务端规则版本。 */
export async function prepareInspectionReview(row: ReviewResult, history: ReviewHistory) {
  const batch = historyBatch(row,history)
  if (!batch || row.status !== 'COMPLETED' || history.status !== 'COMPLETED') return undefined
  const files = row.files, job = row.inspectJobId
  if (typeof job !== 'string' || !job.trim() || !Array.isArray(files) || files.length !== row.total || row.total !== row.finished) {
    throw Error('原任务结果尚未齐全')
  }
  checkFiles(row,batch)
  const archives = new Set(batch.archiveIds)
  const sources = batch.input.files.map(({fileId})=>JSON.stringify([fileId,archives.has(fileId)])).sort()
  const report = completionEvidence(files,'report')
  const targets = files.map(file=>{
    if (!isRecord(file) || typeof file['fileId']!=='string') throw Error('原结果缺少文件编号')
    const source = file['sourceFileId'] ?? (batch.hasArchive ? undefined : file['fileId'])
    if (typeof source !== 'string') return undefined
    const format = archives.has(source) ? 'ZIP' : 'PDF'
    return Object.freeze({fileId:file['fileId'],source,format})
  })
  const {requestId,configId} = batch.input
  const reportDigest = await sha256(JSON.stringify([job,requestId,configId,sources,report]))
  return Object.freeze({
    reportDigest,targets:Object.freeze(targets),
    async manifest(index:number, bytes:Uint8Array) {
      const target = targets[index]
      if (!target || !bytes.length) throw Error('未定位到该项原件')
      const originalDigest = await sha256(bytes)
      return JSON.stringify({inspectJobId:job,requestId,configId,...target,reportDigest,originalDigest})
    },
  })
}
