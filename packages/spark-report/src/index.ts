/**
 * @module @spark-appworks/spark-report:index
 * 职责：报表目录、版本和模型绑定的保存与回读。
 * 边界：只处理调用方提交的视图和原批次。缺少正式生成合同，不能用当前页代算或生成报告。
 * AI用途：准备修改后核对分项，结果未知只查原次。
 */
export {readReportOutputSource, readReportVersionLink} from './output-source'
export {captureReportDeletionReadback} from './report-deletion'
export {assertReportVersionScope, readReportVersionSet} from './version-scope'
export {reportFieldText, formatReportDay, isReportFlagOn, syncReportAppName, reportReference, isReportVersionActive} from './report-format'
export {REPORT_UNCONFIRMED_HINT, reportPendingReason, stageReportUpdate, commitReportChanges, commitReportChangesAndRead, reportSaveReadback} from './report-save'

export {describeReportScope} from './output-scope'
