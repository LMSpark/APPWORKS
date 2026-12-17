/**
 * @module @spark-appworks/spark-component:components/fields/context/field-display-fallback
 * 职责：按 DataView 当前行字段读取权限解析只读文本的候选值。
 * 边界：只读取已绑定行的显式候选字段，不查询、不编辑、不保存，也不推导模型字段。
 * AI用途：需要字段展示回退时，从本模块确认每个候选值都经过当次 DataView 可读权限。
 */
import { DataFieldMember, type DataFieldMemberRef, type DataRow, type DataView } from '@spark-appworks/spark-data'

/** 依次读取可见的非空候选。成员解析失败返回 null，不能用备用值掩盖绑定错误。 */
export function resolveReadableDisplayFallback(input: {
  view: Pick<DataView, 'fieldAccess'> | null | undefined
  row: DataRow
  fields: readonly string[]
  /** 首字段绑定的成员路径和格式，同名候选也只能读取该成员。 */
  member?: Omit<DataFieldMemberRef, 'field'> | undefined
}): string | null {
  const { view, row, fields } = input
  if (!view) return ''
  for (const field of fields) {
    if (!field || view.fieldAccess(row, field).read !== 'visible') continue
    let value = row[field]
    if (field === fields[0] && input.member) {
      try { value = DataFieldMember.read(value, input.member) }
      catch { return null }
    }
    if (value === null || value === undefined || value === '') continue
    return String(value)
  }
  return ''
}
