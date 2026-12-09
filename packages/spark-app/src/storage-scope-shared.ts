/**
 * @module @spark-appworks/spark-app:storage-scope-shared
 * 职责：提供应用壳本地存储作用域键的共享归一化，供主题模式与配色方案的 localStorage 作用域切换共用。
 * 边界：只做作用域键文本归一化，不读写 localStorage，也不决定存储键前缀或持久化时机。
 * AI用途：排查主题或配色在切换租户/应用作用域后为何回落到默认存储键时，用本模块确认空作用域判定规则。
 */

/** 归一化存储作用域键：非字符串或去空白后为空时返回 null（表示默认无作用域键）。 */
export function normalizeScopeKey(scopeKey: string | null | undefined): string | null {
  if (typeof scopeKey !== 'string') return null
  const trimmed = scopeKey.trim()
  return trimmed.length > 0 ? trimmed : null
}
