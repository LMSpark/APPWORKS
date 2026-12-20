/**
 * @module @spark-appworks/spark-utils:sha256
 * 职责：计算 UTF-8 文本 SHA-256 小写十六进制摘要的共享原语，供导航发布证明与页面工具发布核验共用。
 * 边界：只对传入文本做浏览器 WebCrypto 摘要，不规范化文本、不缓存结果，也不决定摘要用于何种证明。
 * AI用途：排查发布证明或工具文件摘要为何不一致时，按文本原值确认摘要编码规则（UTF-8 → SHA-256 → 小写 hex）。
 */

/** 计算文本 UTF-8 编码的 SHA-256 摘要，返回小写十六进制字符串。 */
export async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}
