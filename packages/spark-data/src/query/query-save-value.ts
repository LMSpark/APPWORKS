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
    return JSON.stringify(left, finiteJsonValue) === JSON.stringify(right, finiteJsonValue)
  } catch {
    return false
  }
}

/** 比较时保留无效候选差异，让原批核验先决定是否允许新写入。 */
function finiteJsonValue(field: string, value: unknown): unknown {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`DATA_VIEW_SAVE_NON_FINITE: ${field} 包含不能提交的非有限数`)
  }
  return value
}

/** 保存前检查原生字段及嵌套 JSON，避免非有限数序列化成 null 后误清空或漏报变化。 */
export function assertFiniteSaveRow(row: Readonly<Record<string, unknown>>, viewKey?: string): void {
  const seen = new WeakSet<object>()
  const check = (value: unknown, field: string): void => {
    finiteJsonValue(field, value)
    if (value === null || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    for (const child of Object.values(value)) check(child, field)
  }
  for (const [field, value] of Object.entries(row)) {
    if (field !== '_pk' && !field.startsWith('lingma_sys_')) check(value, viewKey ? `${viewKey  }.${  field}` : field)
  }
}

/** 正式回执只接收非空文本或有限数值键，不能用数组等值的字符串表示匹配原行。 */
export function isSaveReceiptKey(value: unknown): value is string | number {
  return typeof value === 'string' && value.trim() !== '' || typeof value === 'number' && Number.isFinite(value)
}
