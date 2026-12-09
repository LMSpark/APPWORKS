/**
 * @module app:lowcode/wire-text-shared
 * 职责：平台适配层把 wire 值归一化为去首尾空白文本的共享原语，供 API、数据空间与资源适配共用。
 * 边界：只做文本归一化（undefined/null 视为空文本，其余值 String 后 trim），不校验必填、不解析业务含义。
 * AI用途：排查 wire 字段为何被读成空文本或数字为何以文本比较时，用本模块确认唯一归一化规则。
 */

/** 把 wire 值归一化为去首尾空白文本；undefined/null 返回空串。 */
export function text(value: unknown): string {
  return value === undefined || value === null ? '' : String(value).trim()
}
