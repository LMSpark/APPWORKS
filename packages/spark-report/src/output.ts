/**
 * @module @spark-appworks/spark-report:output
 * 职责：将正式业务行和已核对的启用模板绑定到本次出件，核原回执与内容摘要。
 * 边界：使用权及存储策略来自原业务调用，不从报表管理权限或目录推导。
 * AI用途：提交键为正式主记录，关联明细由服务读取，重新查看不重新生成。
 */
import type {DataView} from '@spark-appworks/spark-data'
import type {readReportOutputSource} from './output-source'

/** 交付给原业务调用的定位证据，只能用于同一对象的再次核对。 */
export type ReportFileEvidence = Readonly<{
  /** 出件时在业务目录下分配的本次文件夹，重新打开必须沿用。 */
  outputId:string
  /** 生成时的原企业标识，不是登录凭据。 */
  tenantId: string
  /** 原应用、模型、行、模板、版本、关联范围摘要和存储参数的精确组合。 */
  identity: string
  /** 原次独立读取的内容摘要。 */
  sha256: string
}>

/** 原业务调用提供的单次动作许可与存储范围，不能用目录参数替代。 */
export type ReportOutputOrder = Readonly<{
  /** 当前业务主表视图。 */
  business: DataView
  /** 授权的原业务主键。 */
  rowId: string
  /** 允许使用的模板。 */
  reportId: string
  /** 允许使用的启用版本。 */
  version: string
  /** 已有正式存储类型。 */
  saveType: string
  /** 本次出件使用的独立子目录键，只能是 UUID v4。 */
  outputId:string
  /** 原调用指定的获准相对目录。 */
  savePath: string
  /** 本次明确选择的文件格式。 */
  format: 'docx'|'pdf'|'html'|'txt'
  /** 复查原服务查询下当前人的使用或再读权限。 */
  assertCurrent(): void
  /** 仅在传输将开始时登记原次派发。 */
  claim(): void
  /** 原证据存在时只允许回读，不能派发。 */
  original?: ReportFileEvidence
  /** 将已核文件证据交回原业务方。 */
  receive(evidence:ReportFileEvidence):void
}>

function segment(value:string):boolean {
  return !!value && value.trim()===value && !/[\\/:%?#\u0000-\u001f]/.test(value) && !value.endsWith('.') && !value.includes('..')
}

/** 业务页和模板页必须同属当前应用，并持有同一正式数据空间的主模型。 */
export function captureReportOutput(order:ReportOutputOrder, source:Awaited<ReturnType<typeof readReportOutputSource>>, scope:VerifiedScope) {
  const {business:view,rowId,reportId,version,saveType,savePath,format,outputId} = order
  const row = view.currentRow
  if (!row || view.effectivePkFields.length !== 1 || view.effectivePkFields[0] !== scope.key ||
    view.dataTable?.resourceType !== 'database-table' || view.dataSet?.scenarioId !== source.model ||
    view.dataTable.modelBinding?.modelId !== scope.modelId || view.dataTable.modelBinding.modelName !== scope.model ||
    reportId !== source.id || !version || version !== source.version) throw Error('原业务模型、模板或版本不符')
  if (!segment(rowId) || !segment(saveType) || !savePath.split('/').every(segment) ||
    !['docx','pdf','html','txt'].includes(format)) throw Error('出件键、格式或存储范围无效')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(outputId) ||
      (order.original && order.original.outputId!==outputId)) throw Error('原出件目录标识无效')
  const expected = order.original && Object.freeze({...order.original})
  const original = view.captureReadRow(row,[scope.key])
  const check = () => {
    order.assertCurrent()
    original()
    if (view.destroyed || view.currentRow !== row || view.getPkKey(row) !== rowId || row[scope.key] !== rowId ||
      view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges() || view.hasUnconfirmedSave ||
      order.business !== view || order.rowId !== rowId || order.reportId !== reportId || order.version !== version ||
      order.outputId !== outputId || order.savePath !== savePath || order.saveType !== saveType || order.format !== format) throw Error('业务行或出件参数已变化')
  }
  check()
  const fileName = `${rowId}.${format}`
  const data = Object.freeze({rowid:rowId,reportid:reportId,saveType,savePath:`${savePath}/${outputId}`,format,isCrossEnt:false})
  if (!/^[0-9a-f]{64}$/.test(scope.scopeHash)) throw Error('模型及关联范围摘要无效')
  const identity = JSON.stringify([source.appId,source.model,scope.modelId,scope.key,version,scope.scopeHash,data])
  const matches = (proof:ReportFileEvidence|undefined, hash:string, tenantId:string) =>
    proof === undefined || (proof.outputId===outputId && proof.identity===identity && proof.tenantId===tenantId && proof.sha256===hash)
  return {
    check, data, fileName, identity,
    accept(result:Readonly<Record<string,unknown>>, tenant:string) {
      check()
      const prefix = saveType.toLowerCase()==='designfile' ? `DesignFilePaths_${tenant}` : tenant
      if (!segment(tenant) || result['state']!=='success' || result['fileName']!==fileName ||
        result['filePath']!==[prefix,data.savePath,fileName].join('/')) throw Error('文件回执与原业务行或获准目录不符')
      return fileName
    },
    /** 只交付本次的已验身份与摘要，不把查询凭据带入接收视图。 */
    record(evidence: ReportFileEvidence, tenantId:string) {
      check()
      if (!tenantId || !matches(evidence,evidence.sha256,tenantId) || !matches(expected,evidence.sha256,tenantId) || !/^[0-9a-f]{64}$/.test(evidence.sha256)) {
        throw Error('成果证据不属于原出件')
      }
      const receipt:ReportFileEvidence = {outputId,identity,tenantId,sha256:evidence.sha256}
      return Object.freeze({rowId,reportId,version,fileName,sha256:receipt.sha256,receipt:JSON.stringify(receipt)})
    },
    verify(hash:string, tenantId:string, previous?:ReportFileEvidence): ReportFileEvidence {
      check()
      if (!tenantId || !/^[0-9a-f]{64}$/.test(hash) || !matches(expected,hash,tenantId) || !matches(previous,hash,tenantId)) {
        throw Error('原报表文件、目录或内容已变化')
      }
      return Object.freeze({outputId,identity,tenantId,sha256:hash})
    },
  }
}

/** 已按本次可达模型及正式关系计算摘要的范围，不传递原始表达式。 */
type VerifiedScope = Readonly<{
  /** 与当前业务视图的正式模型键一致。 */
  modelId: string
  /** 已核对的主模型名称，只在同一数据空间内解释。 */
  model: string
  /** 唯一主键列名，出件按此列核对原单据行。 */
  key: string
  /** 确认界面列出的可达明细名称，不用显示名称匹配回执。 */
  details: readonly string[]
  /** 登记范围的 SHA-256，与文件内容摘要分别核验。 */
  scopeHash: string
}>
