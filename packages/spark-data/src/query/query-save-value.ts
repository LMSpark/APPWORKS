/** 按保存值的序列化顺序对账，保留正式对象的原字段顺序。 */
export function sameQuerySaveValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  try {
    return JSON.stringify(left) === JSON.stringify(right)
  } catch {
    return false
  }
}
