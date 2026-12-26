/**
 * @module @spark-appworks/spark-component:runtime/index
 * 职责：导出页面运行服务、文件操作、弹窗与工具栏投影所需的接口。
 * 边界：只声明宿主可提供的服务，实际执行取决于当前运行环境。
 * AI用途：查找页面访问路由、文件或交互服务的入口。
 */
export {
  PAGE_RUNTIME_SERVICES,
} from './app-services'
export { PageUploadError } from './app-services'

export type {
  PageDialogOptions,
  PageDialogResult,
  PageMessageType,
  PageRouterService,
  PageRuntimeServicesCapability,
  PageServiceCapability,
} from './app-services'

export type {
  PageBrowseFilesOptions,
  PageDownloadFileOptions,
  PageSelectedFile,
  PageUploadFilesOptions,
  PageUploadedFile,
  PageDesktopNotificationOptions,
  PageDesktopNotificationPermission,
} from './app-services'

export type {
  PageSelectEntitiesOptions,
  PageSelectorOption,
} from './app-services'

export type {
  PageComponentAccessInScript,
  PageRoute,
  ScriptContext,
} from './script-context-types'

export { projectsToolbar, supportsToolbarSlot } from './toolbar-projection.js'
