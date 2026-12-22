/**
 * @module @spark-appworks/spark-report:version-scope
 * 职责：核对删除、版本维护与模型绑定所依赖的完整版本集合。
 * 边界：不改当前筛选，不查询或写入，单行归属和动作权限仍由原查询逐项证明。
 * AI用途：在依据目录判断唯一启用版本或全部关联版本之前先验证查询范围。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {isReportVersionActive, reportReference} from './report-format'

/** null 表示未筛选的版本总目录。单份报表只能使用场景声明的常驻 RptID 条件。 */
export function assertReportVersionScope(view: DataView, reportId: string | number | null): void {
  const scope = view.scopeFilter
  if (view.filterExpression !== undefined || view.queryConfig.allPages !== true || view.queryConfig.maxRows !== undefined
    || view.countReported !== true || view.nextPageAvailable === true || view.total !== view.rows.length || !view.isCompleteResult()) {
    throw Error('报表版本未完整读取，请恢复原查询范围')
  }
  if (reportId === null) {
    if (scope !== undefined) throw Error('报表版本未完整读取，目录范围已变化')
    return
  }
  const key = reportReference(reportId)
  if (!key || view.queryContext['reportId'] !== key || !scope || !('field' in scope)
    || scope.field !== 'RptID' || scope.operator !== 'eq' || scope.value === null || typeof scope.value !== 'object'
    || !('Type' in scope.value) || scope.value['Type'] !== 'GetInputParam' || scope.value['ParamName'] !== 'reportId') {
    throw Error('报表版本未完整读取，原报表范围已变化')
  }
}

/** 从总目录或当前报表的完整查询获取原版本集合。可无启用行，不能猜测缺失状态或任选一条。 */
export function readReportVersionSet(view: DataView, reportId: string | number, scope: 'all' | 'report') {
  view.captureReadResult()()
  const target = reportReference(reportId)
  if (!target) throw Error('缺少原报表身份')
  assertReportVersionScope(view, scope === 'all' ? null : reportId)
  const keys = new Set<string>()
  let active: DataRow | undefined
  for (const row of view.rows) {
    view.captureReadRow(row, [...view.effectivePkFields, 'RptID'])()
    const owner = reportReference(row['RptID'])
    if (owner !== target) {
      if (scope === 'all' && owner) continue
      throw Error('版本与当前报表不一致')
    }
    const key = reportReference(view.getPkKey(row))
    if (!key || keys.has(key)) throw Error('报表版本键缺失或重复')
    keys.add(key)
    view.captureReadRow(row, ['State'])()
    if (!isReportVersionActive(row['State'])) continue
    if (active) throw Error('报表头与启用版本不一致，存在多个启用版本')
    active = row
  }
  return {keys,active}
}
