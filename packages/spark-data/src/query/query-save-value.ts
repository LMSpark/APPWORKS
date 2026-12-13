/**
 * @module @spark-appworks/spark-data:query/query-save-value
 * 职责：比较原查询基线与候选保存值，确定字段是否有变化。
 * 边界：先按原生同值判断，再比较序列化结果，不能用于核验整批回执身份。
 * AI用途：追踪正式保存如何筛出发生变化的字段。
 */
/** 按保存值的序列化顺序对账，保留正式对象的原字段顺序。 */
export function sameQuerySaveValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  try {
    return JSON.stringify(left) === JSON.stringify(right)
  } catch {
    return false
  }
}
