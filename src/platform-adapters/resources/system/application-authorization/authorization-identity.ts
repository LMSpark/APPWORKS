/**
 * @module app:platform-adapters/resources/system/application-authorization/authorization-identity
 * 职责：应用使用申请、直授及模块授权共用原生标识校验。
 * 边界：只核标识格式，不推导授权或把应用主键与关系键互换。
 * AI用途：核对申请、直授和模块授权时保留原键类型，关系键允许有限数字。
 */
/** 应用与企业标识按正式字符串原值匹配，不沿用显示文本的格式化规则。 */
export function isAppAuthTextKey(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.trim() === value
}

/** 授权关系主键也允许原生数字，禁止在两种类型之间转换。 */
export function isAppAuthRelationId(value: unknown): value is string | number {
  return isAppAuthTextKey(value) || (typeof value === 'number' && Number.isFinite(value))
}
