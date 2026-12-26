/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayFilePicker/show-display-file-picker
 * 职责：由标准文件选择组件持有默认文件浏览实现，供页面服务默认路径调用。
 * 边界：只打开文件选择并返回所选文件，不处理宿主 browseFiles，也不把失败收成取消。
 * AI用途：排查默认文件浏览是否仍绕过标准组件、由页面服务直接创建 input 时，用本模块确认唯一封装点。
 */
import type { PageSelectedFile } from '../../../../../runtime/app-services.js'

/** 打开标准文件选择框的输入。可选字段允许显式 undefined，便于页面组件透传 props。 */
export type DisplayFilePickerOpenOptions = {
  accept?: string | undefined
  multiple?: boolean | undefined
}

function mapFile(file: File): PageSelectedFile {
  return {
    name: file.name,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
    file,
  }
}

/** 打开标准文件选择框。用户取消返回空数组，选择器不可用或点击失败时抛出。 */
export function openDisplayFilePicker(options?: DisplayFilePickerOpenOptions): Promise<PageSelectedFile[]> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.className = 'r-file-picker'
    input.style.display = 'none'
    input.accept = options?.accept ?? ''
    input.multiple = options?.multiple === true
    input.onchange = () => {
      const files = Array.from(input.files ?? []).map(mapFile)
      input.remove()
      resolve(files)
    }
    input.oncancel = () => {
      input.remove()
      resolve([])
    }
    document.body.appendChild(input)
    try {
      input.click()
    } catch (error) {
      input.remove()
      reject(error)
    }
  })
}
