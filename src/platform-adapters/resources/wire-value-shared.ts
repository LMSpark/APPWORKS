/**
 * @module app:lowcode/resources/wire-value-shared
 * 职责：资源适配层读取配置行 wire 值的共享原语：判定空值、读取去空白字符串，供逻辑视图、工作流定义、Excel 模板与流程运行页共用。
 * 边界：只做值形态判定与字符串归一化，不做类型转换、不校验必填，也不保存。
 * AI用途：排查资源配置字段为何被视为空或非字符串值为何读成空文本时，用本模块确认唯一规则。
 */

/** 判定 wire 值为空（undefined、null 或空串）。 */
export function empty(value: unknown): boolean {
  return value === undefined || value === null || value === ''
}

/** 读取字符串 wire 值并去首尾空白；非字符串返回空串。 */
export function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
