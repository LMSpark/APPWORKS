/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayClipboard/show-display-clipboard
 * 职责：由标准剪贴板组件持有默认浏览器写入实现，供页面服务默认路径调用。
 * 边界：只写入剪贴板，不处理宿主 copyText，也不把失败收成成功。
 * AI用途：排查默认复制是否仍绕过标准组件、由页面服务直接调用 navigator.clipboard 时，用本模块确认唯一封装点。
 */
import { isRecord } from '@spark-appworks/spark-utils'

function attachClipboardMarker(): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined
  const marker = document.createElement('span')
  marker.className = 'r-clipboard'
  marker.hidden = true
  document.body.appendChild(marker)
  return marker
}

/** 通过标准剪贴板组件写入文本。剪贴板不可用或写入失败时抛出。 */
export async function copyDisplayClipboard(text: string): Promise<void> {
  const marker = attachClipboardMarker()
  try {
    const clipboard = typeof navigator === 'undefined' ? undefined : Reflect.get(navigator, 'clipboard')
    if (!isRecord(clipboard) || typeof clipboard['writeText'] !== 'function') {
      throw new Error('当前环境不支持剪贴板写入')
    }
    await Reflect.apply(clipboard['writeText'], clipboard, [text])
  } finally {
    marker?.remove()
  }
}
