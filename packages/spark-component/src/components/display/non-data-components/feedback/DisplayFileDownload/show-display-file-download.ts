/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayFileDownload/show-display-file-download
 * 职责：由标准文件下载组件持有默认浏览器保存实现，供页面服务默认路径调用。
 * 边界：只把已核对字节交给浏览器下载，不处理宿主 downloadFile，也不提交 DataSet。
 * AI用途：排查默认下载是否仍绕过标准组件、由页面直接创建 a 标签时，用本模块确认唯一封装点。
 */
import type { PageDownloadFileOptions } from '../../../../../runtime/app-services.js'

function attachDownloadMarker(): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined
  const marker = document.createElement('span')
  marker.className = 'r-file-download'
  marker.hidden = true
  document.body.appendChild(marker)
  return marker
}

/** 通过标准文件下载组件保存字节。文件名、字节或下载环境缺失时抛出。 */
export async function downloadDisplayFile(options: PageDownloadFileOptions): Promise<void> {
  const fileName = options.fileName.trim()
  if (!fileName) throw new Error('文件下载缺少正式文件名')
  if (!(options.bytes instanceof Uint8Array) || options.bytes.byteLength === 0) {
    throw new Error('文件下载缺少正式字节')
  }
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('当前环境不支持文件下载')
  }
  const marker = attachDownloadMarker()
  const url = URL.createObjectURL(new Blob([options.bytes.slice()]))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    await Promise.resolve()
  } finally {
    window.setTimeout(() => {
      marker?.remove()
      URL.revokeObjectURL(url)
    }, 1000)
  }
}
