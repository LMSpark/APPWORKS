/**
 * @module @spark-appworks/spark-data:strategies/selection/data-view-selection-value
 * 职责：维护视图选中值与值绑定的字符串格式。
 * 边界：序列化格式只用于选中值读写，不决定主键或字段权限。
 * AI用途：确认选中值如何序列化，避免据此推断普通字段的多选语义。
 */
import type { DataRow } from '../../types'

/** DataView.value 与值绑定共用的既有字符串格式；不推断普通字段是否为多选。 */
export class DataViewSelectionValue {
  /** 按分隔符还原选择值序列。 */
  static split(value: string | null | undefined, delimiter: string): string[] {
    if (!value) return []
    return (delimiter ? value.split(delimiter) : [value]).map(token => token.trim()).filter(token => token !== '')
  }

  /** 按指定分隔符串联选择值。 */
  static join(values: readonly string[], delimiter: string): string {
    return delimiter ? values.join(delimiter) : (values[0] ?? '')
  }

  /** 按选定字段提取单行选择值。 */
  static token(row: DataRow, fields: string | readonly string[]): string | undefined {
    if (typeof fields === 'string') {
      const value = row[fields]
      return value === undefined || value === null ? undefined : String(value)
    }
    const parts = fields.map(field => {
      const value = row[field]
      return value === undefined || value === null ? '' : String(value)
    })
    return parts.some(part => part !== '') ? parts.join(':') : undefined
  }
}
