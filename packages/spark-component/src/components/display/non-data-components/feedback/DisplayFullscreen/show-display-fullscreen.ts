/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayFullscreen/show-display-fullscreen
 * 职责：由标准全屏组件持有默认 requestFullscreen / exitFullscreen 实现，供页面服务默认路径调用。
 * 边界：只切换文档全屏，不处理宿主 toggleFullscreen，也不把失败收成成功。
 * AI用途：排查默认全屏是否仍绕过标准组件、由页面直调 Fullscreen API 时，用本模块确认唯一封装点。
 */

function attachFullscreenMarker(): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined
  const marker = document.createElement('span')
  marker.className = 'r-fullscreen'
  marker.hidden = true
  document.body.appendChild(marker)
  return marker
}

/** 通过标准全屏组件切换文档全屏。环境不支持或浏览器拒绝时抛出。 */
export async function toggleDisplayFullscreen(): Promise<void> {
  if (typeof document === 'undefined') throw new Error('当前环境不支持全屏切换')
  const marker = attachFullscreenMarker()
  try {
    if (document.fullscreenElement) {
      if (typeof document.exitFullscreen !== 'function') throw new Error('当前环境不支持全屏切换')
      await document.exitFullscreen()
      return
    }
    if (typeof document.documentElement.requestFullscreen !== 'function') {
      throw new Error('当前环境不支持全屏切换')
    }
    await document.documentElement.requestFullscreen()
  } finally {
    window.setTimeout(() => marker?.remove(), 1000)
  }
}
