/**
 * @module app:views/features/application/smart-bid/domain/identity-shared
 * 职责：智能投标领域与编写读取器共用的正式身份文本判定：非空且无首尾空白的字符串。
 * 边界：只做纯类型判定，不规范化、不补全身份，也不读取 DataView。
 * AI用途：排查内容修订、事实版本、编写目标或工序选择为何拒绝某个身份值时，用本模块确认唯一判定规则。
 */

/** 判定值为正式身份文本（非空字符串且无首尾空白）。 */
export function identity(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value
}
