/**
 * @module @spark-appworks/spark-numbering:node-type
 * 职责：按当前视图的类型字典解析分段类型与段号，供编辑、预览和初始化共用。
 * 边界：仅采用可读行，不按枚举序号猜类型。
 * AI用途：在原分段上下文识别固定字符串规则。
 */
import type {DataRow, DataSet} from '@spark-appworks/spark-data'

function integer(raw: unknown): number {
  return typeof raw === 'number' || typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : Number.NaN
}

/**
 * @param raw 节点的有效段号，保留已存规则允许的零起点。
 * @param used 本次设计内已核对的段号。仅在校验通过后加入。
 * @returns 可排序的安全整数。同一段号的不同写法仍算重复。
 */
export function takeCodeSegmentNumber(raw: unknown, used: Set<number>): number {
  const number = integer(raw)
  if (!Number.isSafeInteger(number) || number < 0) throw new Error('编码节点分段序号无效')
  if (used.has(number)) throw new Error('编码节点段号重复，请先纠正分段序号')
  used.add(number)
  return number
}

/** 当前字典中唯一可用的分段类型，供规则编译与控件共用。 */
type CodeNodeType = Readonly<{
  /** 由字典的数值投影匹配，沿用示例接口的数值类型。 */
  value: number
  /** 本次原查询获准读取的类型标题。 */
  label: string
  /** 此类节点的参数名称是否直接写入规则的固定文本。 */
  fixed: boolean
}>

/** @param dataSet 本次编码设计实例。 @param raw 节点类型值。 @returns 按控件同一个投影解析的唯一类型，字典未读全或存在歧义时不可用。 */
export function resolveCodeNodeType(dataSet: DataSet, raw: unknown): CodeNodeType | undefined {
  const types = dataSet.getView('Dict_CodeNodeType'), value = integer(raw)
  if (!Number.isSafeInteger(value) || !types || types.destroyed || types.valueField !== 'nodeTypeValue'
    || types.labelField !== 'txt' || !types.isCompleteResult()) return undefined
  let resolved: CodeNodeType | undefined
  for (const row of types.rows) {
    if (types.fieldAccess(row, 'val').read !== 'visible') return undefined
    if (row['nodeTypeValue'] !== value) continue
    if (resolved || integer(row['val']) !== value || types.fieldAccess(row, 'txt').read !== 'visible') return undefined
    const label = row['txt']
    if (typeof label !== 'string' || !label.trim()) return undefined
    resolved = {value, label: label.trim(), fixed: label.includes('固定字符串')}
  }
  return resolved
}

/** @param dataSet 本次编码设计实例。 @param value 节点类型值。 @returns 当前获准读取的类型标题，未解析时为空。 */
export function codeNodeTypeLabel(dataSet: DataSet, value: unknown): string {
  return resolveCodeNodeType(dataSet, value)?.label ?? ''
}
/** @param dataSet 本次编码设计实例。 @param row 当前节点。 @returns 是否为正式类型字典中的固定字符串节点。 */
export function isFixedCodeNode(dataSet: DataSet, row: Readonly<DataRow>): boolean {
  return resolveCodeNodeType(dataSet, row['NodeType'])?.fixed ?? false
}
