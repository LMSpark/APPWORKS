/**
 * @module @spark-appworks/spark-numbering:node-type
 * 职责：按当前视图的类型字典解析分段类型，供编辑、预览和初始化共用。
 * 边界：仅采用可读行，不按枚举序号猜类型。
 * AI用途：在原分段上下文识别固定字符串规则。
 */
import type {DataRow, DataSet} from '@spark-appworks/spark-data'

const text = (value: unknown): string => String(value ?? '').trim()

/** @param dataSet 本次编码设计实例。 @param value 节点类型值。 @returns 当前获准读取的类型标题，未解析时为空。 */
export function codeNodeTypeLabel(dataSet: DataSet, value: unknown): string {
  const types = dataSet.getView('Dict_CodeNodeType')
  const row = types?.rows.find(item => types.fieldAccess(item, 'val').read === 'visible' && text(item['val']) === text(value))
  return row && types?.fieldAccess(row, 'txt').read === 'visible' ? text(row['txt']) : ''
}
/** @param dataSet 本次编码设计实例。 @param row 当前节点。 @returns 是否为正式类型字典中的固定字符串节点。 */
export function isFixedCodeNode(dataSet: DataSet, row: Readonly<DataRow>): boolean {
  return codeNodeTypeLabel(dataSet, row['NodeType']).includes('固定字符串')
}
