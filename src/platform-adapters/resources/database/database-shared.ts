/**
 * @module app:lowcode/resources/database/database-shared
 * 职责：Db 专题各视图操作（库目录、表、服务器与命令扩展）共用的无状态原语：标量文本归一化与按正式行键取当前行。
 * 边界：只读取调用方传入的值或 DataView 当前行，不查询、不保存，也不推断行键。
 * AI用途：排查 Db 专题视图操作为何把值读成空文本或找不到当前行时，用本模块确认唯一规则。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'

/** 把标量值归一化为去空白文本；null/undefined 与非标量值返回空串。 */
export function scalar(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value).trim()
  return ''
}

/** 在视图当前已加载行中按正式行键查找一行；未加载或不存在时返回 undefined。 */
export function row(view: DataView, id: string): DataRow | undefined {
  return view.rows.find(item => view.getPkKey(item) === id)
}

/** 唯一选中键为字符串时返回原值，其余选择返回空串。 */
export function singleSelectedStringId(view: DataView): string {
  const values = view.getSelectedValues()
  return values.length === 1 && typeof values[0] === 'string' ? values[0] : ''
}
