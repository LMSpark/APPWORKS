/**
 * @module @spark-appworks/spark-report:report-deletion
 * 职责：整份报表删除确认后，核对本次授权下原报表及关联版本是否仍可见。
 * 边界：只读原执行域，不执行删除或裁定未确认提交，记录不可见也不证明物理清除。
 * AI用途：区分目录刷新、原键独立查询和版本归属核对，回读异常只重读原目标。
 */
import {queryRecordPresence, type DataView} from '@spark-appworks/spark-data'
import {reportReference} from './report-format'
import {reportPendingReason, reportSaveReadback} from './report-save'
import {assertReportVersionScope} from './version-scope'

/** 在删除前固定已由页面逐行核实的原生键和对应目录。 */
type DeletionTarget = Readonly<{
  /** 允许筛选、分页的报表头目录。 */
  directory: DataView
  /** 同一场景下不带额外筛选的版本总目录。 */
  reports: DataView
  /** 已确认删除的原报表键。 */
  id: string | number
  /** 同次确认的完整版本键集合，未启用过版本时可以为空。 */
  versionIds: ReadonlyArray<string | number>
}>

/** 捕获原查询来源。首次使用保存流程的两表刷新结果，重试只刷新原目录并复查原键。 */
export function captureReportDeletionReadback({directory, reports, id, versionIds}: DeletionTarget) {
  const owner = reportReference(id)
  const keys = new Set(versionIds)
  const headerCurrent = directory.captureIndependentQuerySource()
  const versionsCurrent = reports.captureIndependentQuerySource()
  const assertCurrent = () => {
    if (!owner || !directory.dataSet || directory.dataSet !== reports.dataSet || !headerCurrent() || !versionsCurrent()) {
      throw Error('原报表删除的查询来源已变化')
    }
  }
  assertCurrent()
  return async (mode: 'refreshed' | 'retry'): Promise<void> => {
    assertCurrent()
    if (mode === 'retry') {
      const issue = await reportSaveReadback([directory, reports], '目录')
      assertCurrent()
      if (issue) throw Error(issue)
    }
    const headerRead = directory.captureReadResult()
    const versionsRead = reports.captureReadResult()
    const visible = directory.rows.some(row => directory.getPkKey(row) === id)
      || await queryRecordPresence(directory, id, 'reportDeleteReadback')
    assertCurrent()
    headerRead()
    versionsRead()
    const reason = reportPendingReason([directory, reports])
    if (reason) throw Error(reason)
    if (visible) throw Error('原报表仍可见')
    assertReportVersionScope(reports, null)
    const fields = [...reports.effectivePkFields, 'RptID']
    for (const row of reports.rows) {
      if (fields.some(field => reports.fieldAccess(row, field).read !== 'visible')) throw Error('版本归属不可读')
      const key = reports.getPkKey(row), parent = reportReference(row['RptID'])
      if (key === undefined || !parent) throw Error('缺少正式版本键或版本归属')
      if (keys.has(key) || parent === owner) throw Error('原报表关联版本仍可见')
    }
  }
}
