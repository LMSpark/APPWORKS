/**
 * @module @spark-appworks/spark-batch:pdf-inspect/task-identity
 * 职责：在一次核验工作区内核对原请求、任务与上传文件。
 * 边界：只保留已核对的键对，不存文件内容或路径，不派发命令，不跨实例推断。
 * AI用途：判断初始化回执、原请求恢复和历史明细是否仍能交给同一批次。
 */
import {isRecord} from '@spark-appworks/spark-utils'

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
}>

/** 每个原命令视图独立持有。一次有效回读固定两个方向的对应关系，冲突不改旧值。 */
export class PdfInspectionTaskEvidence {
  private readonly jobs = new Map<string, string>()
  private readonly requests = new Map<string, string>()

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
  checkResult(row: Readonly<Record<string, unknown>>, original?: OriginalBatch): string {
    const evidence = original ? checkFiles(row, original) : '本次未保留原上传清单，仅展示服务返回的任务明细。'
    this.confirm(row['requestId'], row['inspectJobId'])
    return evidence
  }
}

/** 普通 PDF 可以分次完成，完成态必须包含原清单中的每个文件且仅一次。 */
function checkFiles(row: Readonly<Record<string, unknown>>, {input, hasArchive}: OriginalBatch): string {
  if (row['requestId'] !== input.requestId || (row['configId'] !== null && row['configId'] !== undefined && row['configId'] !== input.configId)) {
    throw Error('任务与原请求回执不匹配')
  }
  if (hasArchive) return '本批含 ZIP，尚未核对展开成员与原上传清单的对应关系。'
  const files = row['files'], remaining = new Set(input.files.map(file => file.fileId))
  if (!Array.isArray(files)) throw Error('任务缺少文件明细')
  for (const file of files) {
    if (!isRecord(file) || typeof file['fileId'] !== 'string' || !remaining.delete(file['fileId'])) {
      throw Error('文件明细重复或不属于原上传清单')
    }
  }
  if (row['status'] === 'COMPLETED' && remaining.size) throw Error('已完成任务缺少原上传文件明细')
  return `按原上传清单已核对 ${files.length} 项文件编号，剩余 ${remaining.size} 项。`
}
