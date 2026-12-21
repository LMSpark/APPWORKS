/**
 * @module @spark-appworks/spark-report:version-scope
 * 职责：核对删除、版本维护与模型绑定所依赖的完整版本集合。
 * 边界：不改当前筛选，不查询或写入，单行归属和动作权限仍由原查询逐项证明。
 * AI用途：在依据目录判断唯一启用版本或全部关联版本之前先验证查询范围。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {reportReference} from './report-format'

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
