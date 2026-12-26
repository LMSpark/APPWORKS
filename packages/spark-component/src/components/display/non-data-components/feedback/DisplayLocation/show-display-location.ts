/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayLocation/show-display-location
 * 职责：由标准同窗口跳转组件持有默认 location.assign / location.replace / location.reload 实现，供页面服务和宿主错误恢复调用。
 * 边界：只跳转已核对地址或重新加载当前窗口，不处理宿主 assignUrl / replaceUrl，也不改走新标签打开。
 * AI用途：排查默认同窗口跳转或重新加载是否仍绕过标准组件、由页面直调 location 时，用本模块确认唯一封装点。
 */

function attachLocationMarker(): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined
  const marker = document.createElement('span')
  marker.className = 'r-location'
  marker.hidden = true
  document.body.appendChild(marker)
  return marker
}

function resolveLocationUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) throw new Error('同窗口跳转缺少正式地址')
  const base = typeof window === 'undefined' ? undefined : window.location.origin
  let parsed: URL
  try {
    parsed = base === undefined ? new URL(trimmed) : new URL(trimmed, base)
  } catch {
    throw new Error('同窗口跳转地址无效')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('同窗口跳转地址无效')
  }
  return parsed.href
}

async function navigateDisplayLocation(url: string, mode: 'assign' | 'replace'): Promise<void> {
  const href = resolveLocationUrl(url)
  if (typeof window === 'undefined' || typeof window.location[mode] !== 'function') {
    throw new Error('当前环境不支持同窗口跳转')
  }
  const marker = attachLocationMarker()
  try {
    window.location[mode](href)
    await Promise.resolve()
  } finally {
    window.setTimeout(() => marker?.remove(), 1000)
  }
}

/** 通过标准同窗口跳转组件打开地址。地址无效或环境不支持时抛出。 */
export async function assignDisplayLocation(url: string): Promise<void> {
  await navigateDisplayLocation(url, 'assign')
}

/** 通过标准同窗口跳转组件替换当前地址。地址无效或环境不支持时抛出。 */
export async function replaceDisplayLocation(url: string): Promise<void> {
  await navigateDisplayLocation(url, 'replace')
}

/** 通过标准同窗口跳转组件重新加载当前窗口。环境不支持时抛出。重新加载不确认此前业务提交结果。 */
export async function reloadDisplayLocation(): Promise<void> {
  if (typeof window === 'undefined' || typeof window.location.reload !== 'function') {
    throw new Error('当前环境不支持重新加载')
  }
  const marker = attachLocationMarker()
  try {
    window.location.reload()
    await Promise.resolve()
  } finally {
    window.setTimeout(() => marker?.remove(), 1000)
  }
}
