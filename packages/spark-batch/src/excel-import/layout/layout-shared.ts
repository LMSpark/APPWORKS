/**
 * @module @spark-appworks/spark-batch:excel-import/layout/layout-shared
 * 职责：导出版式定义校验与引用校验共用的结构等值判定。
 * 边界：按 JSON 序列化文本比较，成员顺序不同视为不等；不规范化、不保存。
 * AI用途：排查版式定义或引用为何被判定为已变化时，用本模块确认唯一比较规则。
 */

/** 按 JSON 序列化文本判定两个值结构相同（成员顺序敏感）。 */
export function sameExcelLayoutValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
