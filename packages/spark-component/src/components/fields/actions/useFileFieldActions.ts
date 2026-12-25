/**
 * @module @spark-appworks/spark-component:components/fields/actions/useFileFieldActions
 * 职责：解析文件浏览和上传能力，结合字段状态提供可用操作。
 * 边界：文件处理委托页面服务，字段可编辑条件另行核对。
 * AI用途：判断浏览或上传入口所需的服务方法。
 */
import { computed, onScopeDispose } from 'vue'
import type { ComputedRef } from 'vue'
import { Logger } from '@spark-appworks/spark-utils'
import type {
  PageBrowseFilesOptions,
  PageSelectedFile,
  PageServiceCapability,
  PageUploadFilesOptions,
  PageUploadedFile,
} from '../../internal'
import { PageUploadError } from '../../../runtime/app-services'
import { useFieldActionMode } from './useFieldActionMode'

const fileFieldLogger = Logger('file-field-actions')

/** 为文件字段操作提供页面服务和当前编辑许可状态，页面服务可能为空。 */
type UseFileFieldActionsOptions = {
    /** 本次页面提供的文件交互服务。 */
pageService: PageServiceCapability | null
    /** 当前字段是否允许执行会变更文件绑定的动作。 */
isEditable: ComputedRef<boolean>}

export function useFileFieldActions(options: UseFileFieldActionsOptions) {
  const { pageService, isEditable } = options
  const { chooseByMode } = useFieldActionMode({ isEditable })

  const hasBrowseCapability = computed(() => typeof pageService?.browseFiles === 'function')
  const hasUploadCapability = computed(() => typeof pageService?.uploadFiles === 'function')
  const primaryAction = chooseByMode<'upload' | 'browse'>('upload', 'browse')

  async function browseFiles(browseOptions?: PageBrowseFilesOptions): Promise<PageSelectedFile[]> {
    if (typeof pageService?.browseFiles !== 'function') {
      throw new Error('PAGE_SERVICE_REQUIRED: 缺少文件浏览服务，操作已阻止')
    }
    return await pageService.browseFiles(browseOptions)
  }

  async function uploadFiles(uploadOptions: PageUploadFilesOptions): Promise<PageUploadedFile[]> {
    if (typeof pageService?.uploadFiles !== 'function') {
      throw new Error('PAGE_SERVICE_REQUIRED: 缺少文件上传服务，操作已阻止')
    }
    return await pageService.uploadFiles(uploadOptions)
  }

  // 同一宿主可复用消息服务。释放字段后停止界面反馈，不取消上传或改变原回执。
  let disposed = false
  onScopeDispose(() => { disposed = true })
  function showError(error: unknown): void {
    if (disposed) return
    if (error instanceof PageUploadError) {
      const confirmedNames = error.confirmedFiles.map(file => file.name).join('、')
      const confirmed = confirmedNames.length > 0 ? `已确认：${confirmedNames}；` : ''
      const message = `${error.message}；${confirmed}未确认：${error.unconfirmedFile.name}`
      if (pageService) pageService.showMessage(message, 'error')
      else fileFieldLogger.error('PAGE_SERVICE 不可用，错误提示未展示')
      return
    }
    const message = error instanceof Error ? error.message : String(error)
    if (pageService) pageService.showMessage(message, 'error')
    else fileFieldLogger.error('PAGE_SERVICE 不可用，错误提示未展示')
  }

  return {
    hasBrowseCapability,
    hasUploadCapability,
    primaryAction,
    browseFiles,
    uploadFiles,
    showError,
  }
}
