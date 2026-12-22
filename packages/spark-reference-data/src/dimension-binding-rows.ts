/**
 * @module @spark-appworks/spark-reference-data:dimension-binding-rows
 * 职责：核来源映射和子集合的同绑定查询范围，逐行检查当次可见性与归属。
 * 边界：只核本次 DataView 结果，不代替正式服务查权限或做写入。
 * AI用途：同一套判断用于打开、提交前的独立复查及回读，禁止以附加筛选结果表示整组。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'

/** 绑定主表只允许按 id 查询，所属映射和集合按 binding_id 查询。 */
export function hasBindingScope(view: DataView, bindingId: string, model: string): boolean {
  const key = model === 'Bil_Dimension_Source_Binding' ? 'id' : 'binding_id'
  const filter = view.filterExpression
  if (!filter || !('field' in filter) || filter.field !== key || filter.operator !== 'eq') return false
  const param = filter.value
  return param !== null && typeof param === 'object' && 'Type' in param && param['Type'] === 'GetInputParam'
    && param['ParamName'] === 'bindingId' && Object.keys(param).length === 2 && !view.scopeFilter
    && view.queryContext['bindingId'] === bindingId && view.dataTable?.modelBinding?.modelName === model && view.primaryKey === 'id'
}

/** 本次绑定下由调用方指定的正式子表及必须读取的列，防止在另一个子表上核验同名字段。 */
type BoundSelection = Readonly<{
  /** 仅限来源绑定下按 id 定位的明细表。 */
  model: 'Bil_Dimension_Source_Mapping' | 'Bil_Dimension_Source_Collection'
  /** 下游必须能够读取的正式列。 */
  fields: readonly string[]
}>

/** 核对正式视图或同表复查视图的过滤、完整性、主键和本次可读列。 */
export function readBindingRows(view: DataView, bindingId: string, {model, fields}: BoundSelection): Map<string | number, DataRow> {
  const label = model === 'Bil_Dimension_Source_Mapping' ? '来源映射' : '来源集合'
  if (!bindingId || !hasBindingScope(view, bindingId, model) || !view.isIdleQueryResult() || !view.isCompleteResult()) {
    throw Error(`${label}查询范围不符或未读全`)
  }
  const rows = new Map<string | number, DataRow>()
  for (const row of view.rows) {
    view.captureReadRow(row, fields)
    const key = view.getPkKey(row)
    if (key === undefined || row['id'] !== key || rows.has(key)) throw Error(`${label}身份不唯一`)
    if (row['binding_id'] !== bindingId) throw Error(`${label}绑定归属不符`)
    rows.set(key, row)
  }
  return rows
}
