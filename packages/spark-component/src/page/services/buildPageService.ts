/**
 * @module @spark-appworks/spark-component:page/services/buildPageService
 * 职责：提供 build Page Service 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：承接页面宿主交互与默认文件传输；文件字段值仍由标准字段链写入 DataView，二进制传输不是 DataSet 文件保存。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * PAGE_SERVICE 能力构建工厂
 *
 * 构建 PageServiceCapability 实现，
 * 优先使用 props 注入的 UI 服务（测试或宿主覆盖），回退到标准消息、加载与消息框组件。
 */

import type { Router } from 'vue-router'
import { showDisplayMessage } from '../../components/display/non-data-components/feedback/DisplayMessage/show-display-message'
import { openDisplayLoading, type DisplayLoadingHandle } from '../../components/display/non-data-components/feedback/DisplayLoading/show-display-loading'
import {
  isDisplayMessageBoxCancel,
  openDisplayAlert,
  openDisplayConfirm,
  openDisplayDialog,
  openDisplayPrompt,
} from '../../components/display/non-data-components/feedback/DisplayMessageBox/show-display-message-box'
import type {
  PageBrowseFilesOptions,
  PageSelectorOption,
  PageSelectEntitiesOptions,
  PageServiceCapability,
  PageSelectedFile,
  PageUploadFilesOptions,
  PageUploadedFile,
} from '../../core/capability-keys.js'
import { createRequest, isRecord, isRequestError } from '@spark-appworks/spark-utils'
import { PageUploadError } from '../../runtime/app-services.js'
import { pageLogger } from './pageLogger'
import { stringifyPageRouteQuery } from './page-route-query'

/** 确认和取消均可触发业务动作，未知结果不能替用户选择任一分支。 */
function confirmationChoice(choice: unknown): boolean {
  if (typeof choice === 'boolean') return choice
  const action = isRecord(choice) ? choice['action'] : choice
  if (action === 'confirm') return true
  if (action === 'cancel' || action === 'close') return false
  throw Error('PAGE_CONFIRM_RESULT_INVALID: 未取得明确的确认或取消结果，操作已停止')
}

/** 可选的外部 UI 服务注入（测试或宿主覆盖用） */
export type PageServiceOverrides = {
    /** 按消息类型调用的宿主提示实现。 */
messageService?: {
    success: (msg: string) => void
    warning: (msg: string) => void
    error: (msg: string) => void
    info: (msg: string) => void
  } | undefined
    /** 宿主提供的确认、输入和警告弹窗服务。 */
confirmService?: {
    confirm: (msg: string, title?: string) => Promise<unknown>
    alert: (msg: string, title?: string) => Promise<unknown>
    prompt?: (msg: string, title?: string) => Promise<string | null>
  } | undefined
    /** 合并到页面默认服务中的宿主扩展。 */
pageService?: Partial<PageServiceCapability> | undefined}

function mapFile(file: File): PageSelectedFile {
  return {
    name: file.name,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
    file,
  }
}

function extractUploadedUrl(response: unknown): string | undefined {
  if (!isRecord(response)) return undefined
  const candidate = response['url'] ?? response['path'] ?? response['filePath'] ?? response['data']
  if (typeof candidate === 'string') return candidate
  if (isRecord(candidate)) {
    const nestedCandidate = candidate['url'] ?? candidate['path'] ?? candidate['filePath']
    return typeof nestedCandidate === 'string' ? nestedCandidate : undefined
  }
  return undefined
}

function createFilePicker(options?: PageBrowseFilesOptions): Promise<PageSelectedFile[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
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
    input.click()
  })
}

/** 按页面选项值合同统一整理初始键和提示框输入。 */
export function normalizePageSelectorKeys(value: PageSelectEntitiesOptions['currentValue'] | undefined): string[] {
  if (Array.isArray(value)) return value.map(item => String(item))
  if (typeof value === 'string') {
    if (!value.trim()) return []
    return value.split(',').map(item => item.trim()).filter(Boolean)
  }
  if (typeof value === 'number' || typeof value === 'boolean') return [String(value)]
  return []
}

function selectFallbackEntities(options: PageSelectEntitiesOptions): PageSelectorOption[] | null {
  const candidates = options.options?.filter(option => option.disabled !== true) ?? []
  if (candidates.length === 0) return null
  if (typeof window === 'undefined' || typeof window.prompt !== 'function') {
    throw new Error('PAGE_SERVICE_REQUIRED: 缺少实体选择能力，操作已阻止')
  }

  const title = options.title ?? `选择${options.entityName ?? '项目'}`
  const defaultValue = normalizePageSelectorKeys(options.currentValue).join(', ')
  const message = [
    title,
    candidates.map(option => `${option.label} (${String(option.value)})`).join('\n'),
    options.multiple ? '请输入 value，多个用逗号分隔' : '请输入 value',
  ].join('\n\n')

  const input = window.prompt(message, defaultValue)
  if (input === null) return null

  const selectedKeys = normalizePageSelectorKeys(input)
  const matched = candidates.filter(option => selectedKeys.includes(String(option.value)))
  if (options.multiple === true) return matched
  const firstMatch = matched[0]
  return firstMatch ? [firstMatch] : []
}

async function uploadSelectedFiles(options: PageUploadFilesOptions): Promise<PageUploadedFile[]> {
  const selectedFiles = options.files ?? (await createFilePicker(options)).map(item => item.file)
  if (selectedFiles.length === 0) return []

  const results: PageUploadedFile[] = []
  for (const file of selectedFiles) {
    const formData = new FormData()
    formData.append(options.fieldName ?? 'file', file)
    const extraData = options.data ?? {}
    for (const [key, value] of Object.entries(extraData)) {
      formData.append(key, value)
    }

    const client = createRequest()
    const headers: Record<string, string> = {}
    if (options.headers !== undefined) {
      Object.assign(headers, options.headers)
    }

    let responseData: unknown
    try {
      responseData = await client.post(options.action, formData, {
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        ...(options.withCredentials === true ? { withCredentials: true } : {}),
      })
    } catch (err) {
      const response = isRequestError(err) ? err.response : err
      throw new PageUploadError({
        message: `文件上传未确认: ${file.name}`,
        confirmedFiles: results,
        unconfirmedFile: mapFile(file),
        response,
      })
    }
    const uploadedUrl = extractUploadedUrl(responseData)?.trim()
    if (!uploadedUrl) {
      throw new PageUploadError({
        message: `文件上传未返回有效地址: ${file.name}`,
        confirmedFiles: results,
        unconfirmedFile: mapFile(file),
        response: responseData,
      })
    }
    results.push({
      ...mapFile(file),
      response: responseData,
      url: uploadedUrl,
    })
  }

  return results
}

/**
 * 构建 PAGE_SERVICE 能力实现
 *
 * @param router    Vue Router 实例（navigate 需要）
 * @param overrides 可选的外部 UI 服务（测试或宿主注入）
 */
export function buildPageService(
  router: Router,
  overrides?: PageServiceOverrides
): PageServiceCapability {
  const extension = overrides?.pageService
  let loadingCount = 0
  let loadingHandle: DisplayLoadingHandle | undefined

  return {
    copyText: async (text) => {
      if (typeof extension?.copyText === 'function') {
        await extension.copyText(text)
        return
      }
      const clipboard = typeof navigator === 'undefined' ? undefined : Reflect.get(navigator, 'clipboard')
      if (!isRecord(clipboard) || typeof clipboard['writeText'] !== 'function') {
        throw new Error('当前环境不支持剪贴板写入')
      }
      await Reflect.apply(clipboard['writeText'], clipboard, [text])
    },

    showMessage: (message, type = 'info') => {
      const fn = overrides?.messageService?.[type]
      if (typeof fn === 'function') {
        fn(message)
        return
      }
      showDisplayMessage(message, type)
    },

    showConfirm: async (
      message: string,
      title?: string,
      options?: { confirmText?: string; cancelText?: string; type?: 'warning' | 'info' | 'error' | 'success' }
    ) => {
      try {
        if (overrides?.confirmService) {
          const choice = await overrides.confirmService.confirm(message, title)
          return confirmationChoice(choice)
        }
        const choice = await openDisplayConfirm({
          message,
          title,
          confirmText: options?.confirmText,
          cancelText: options?.cancelText,
          type: options?.type,
        })
        return confirmationChoice(choice)
      } catch (e) {
        if (isDisplayMessageBoxCancel(e)) return false
        pageLogger.warn('showConfirm 异常', { error: e })
        throw e
      }
    },

    showPrompt: async (
      message: string,
      title?: string,
      options?: { placeholder?: string; defaultValue?: string }
    ) => {
      try {
        if (overrides?.confirmService?.prompt) {
          return await overrides.confirmService.prompt(message, title)
        }
        const result = await openDisplayPrompt({
          message,
          title,
          placeholder: options?.placeholder,
          defaultValue: options?.defaultValue,
        })
        return isRecord(result) && typeof result['value'] === 'string'
          ? result['value']
          : null
      } catch (e) {
        if (isDisplayMessageBoxCancel(e)) return null
        pageLogger.warn('showPrompt 异常', { error: e })
        throw e
      }
    },

    showAlert: async (
      message: string,
      title?: string,
      options?: { type?: 'warning' | 'info' | 'error' | 'success' }
    ) => {
      const alertType = options?.type ?? 'info'
      try {
        if (overrides?.confirmService) {
          await overrides.confirmService.alert(message, title)
          return
        }
        await openDisplayAlert({
          message,
          title,
          type: alertType,
        })
      } catch (e) {
        if (isDisplayMessageBoxCancel(e)) return
        pageLogger.warn('showAlert 异常', { error: e })
        throw e
      }
    },

    showDialog: async (options) => {
      if (typeof extension?.showDialog === 'function') {
        return await extension.showDialog(options)
      }
      return await openDisplayDialog(options)
    },

    selectEntities: async (options) => {
      if (options.signal?.aborted) return null
      if (typeof extension?.selectEntities === 'function') {
        return await extension.selectEntities(options)
      }
      return selectFallbackEntities(options)
    },

    browseFiles: async (options) => {
      if (typeof extension?.browseFiles === 'function') {
        return await extension.browseFiles(options)
      }
      return await createFilePicker(options)
    },

    uploadFiles: async (options) => {
      if (typeof extension?.uploadFiles === 'function') {
        return await extension.uploadFiles(options)
      }
      return await uploadSelectedFiles(options)
    },

    showLoading: (show, text) => {
      if (typeof extension?.showLoading === 'function') {
        extension.showLoading(show, text)
        return
      }
      if (show) {
        loadingCount += 1
        if (loadingCount === 1) loadingHandle = openDisplayLoading(text)
        return
      }
      if (loadingCount === 0) return
      loadingCount -= 1
      if (loadingCount === 0) {
        loadingHandle?.close()
        loadingHandle = undefined
      }
    },

    navigate: (path, params) => router.push(params ? { path, query: stringifyPageRouteQuery(params) } : path),
  }
}
