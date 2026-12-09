/**
 * @module app:lowcode/resources/structured-config/workflow-definition/workflow-definition-shared
 * 职责：工作流定义开始参数与查询输出等本地新增行共用的标识生成原语。
 * 边界：只生成本地新行的候选 32 位大写十六进制标识，不保证服务端唯一性，也不替代正式回执中的行键。
 * AI用途：排查开始参数或输出行的本地标识格式时，用本模块确认唯一生成规则。
 */

/** 生成去连字符的大写 UUID 作为本地新行标识。 */
export function id(): string {
  return crypto.randomUUID().replaceAll('-', '').toUpperCase()
}
