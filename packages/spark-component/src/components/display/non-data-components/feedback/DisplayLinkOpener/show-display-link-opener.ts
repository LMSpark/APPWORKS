/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayLinkOpener/show-display-link-opener
 * 职责：由标准链接打开组件持有默认 window.open 实现，供页面服务默认路径调用。
 * 边界：只打开已核对地址，不处理宿主 openUrl，也不把拦截收成成功。
 * AI用途：排查默认打开链接是否仍绕过标准组件、由页面直调 window.open 时，用本模块确认唯一封装点。
 */

function attachLinkOpenerMarker(): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined
  const marker = document.createElement('span')
  marker.className = 'r-link-opener'
  marker.hidden = true
  document.body.appendChild(marker)
  return marker
}

function resolveOpenUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) throw new Error('打开链接缺少正式地址')
  const base = typeof window === 'undefined' ? undefined : window.location.origin
  let parsed: URL
  try {
    parsed = base === undefined ? new URL(trimmed) : new URL(trimmed, base)
  } catch {
    throw new Error('打开链接地址无效')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('打开链接地址无效')
  }
  return parsed.href
}

/** 通过标准链接打开组件打开地址。地址无效、环境不支持或弹窗被拦截时抛出。 */
export async function openDisplayLink(url: string): Promise<void> {
  const href = resolveOpenUrl(url)
  if (typeof window === 'undefined' || typeof window.open !== 'function') {
    throw new Error('当前环境不支持打开链接')
  }
  const marker = attachLinkOpenerMarker()
  try {
    const opened = window.open(href, '_blank', 'noopener,noreferrer')
    if (opened === null) throw new Error('浏览器拦截了打开链接')
    await Promise.resolve()
  } finally {
    window.setTimeout(() => marker?.remove(), 1000)
  }
}
