/**
 * @module @spark-appworks/spark-component:runtime/app-services
 * 职责：提供 app services 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：承接页面宿主交互与默认文件传输；文件字段值仍由标准字段链写入 DataView，二进制传输不是 DataSet 文件保存。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * 页面运行时服务类型定义。
 *
 * 描述页面在运行时可调用的宿主能力：消息提示、对话框、文件选择/上传、
 * 实体选择器、路由导航等。
 *
 * ┌──────────────────────────────────────────────────────┐
 * │  类型分组（按页面运行时交互流程）                      │
 * │                                                      │
 * │  1. 枚举联合：PageMessageType / PageDialogResult      │
 * │  2. 消息/对话框：PageDialogOptions                    │
 * │  3. 文件操作：  PageBrowseFilesOptions                │
 * │                PageSelectedFile                       │
 * │                PageUploadFilesOptions                 │
 * │                PageUploadedFile                       │
 * │  4. 实体选择器：PageSelectorOption                    │
 * │                PageSelectEntitiesOptions              │
 * │                PageSelectorOption                     │
 * │  5. 服务契约：  PageServiceCapability                 │
 * │                PageRouterService                      │
 * │                PageRuntimeServicesCapability          │
 * │  6. 能力注册：  PAGE_RUNTIME_SERVICES                 │
 * └──────────────────────────────────────────────────────┘
 */

import { defineCapability, type LoggerApi, type Method } from '@spark-appworks/spark-utils'
import { isRecord } from '@spark-appworks/spark-utils'

// ═══════════════════════════════════════════════════════
// 1. 枚举联合
// ═══════════════════════════════════════════════════════

/** 消息类型：成功 / 错误 / 警告 / 信息 */
export type PageMessageType = 'success' | 'error' | 'warning' | 'info'

/** 对话框操作结果：确认 / 取消 / 关闭 */
export type PageDialogResult = 'confirm' | 'cancel' | 'close'
// 这里不再为 JS 基础类型保留导出别名，直接使用原生联合类型。

// ═══════════════════════════════════════════════════════
// 2. 消息 / 对话框
//
// 页面与用户交互的提示类能力。
// ═══════════════════════════════════════════════════════

/** 对话框配置选项 */
export type PageDialogOptions = {
  /** 对话框标题 */
  title?: string
  /** 对话框正文内容（纯文本） */
  message?: string
  /** 自定义内容（HTML 字符串，需配合 dangerouslyUseHTMLString） */
  content?: string
  /** 确认按钮文案 */
  confirmText?: string
  /** 取消按钮文案 */
  cancelText?: string
  /** 是否显示取消按钮 */
  showCancelButton?: boolean
  /** 是否允许渲染 HTML 字符串 */
  dangerouslyUseHTMLString?: boolean
  /** 消息类型（影响图标和配色） */
  type?: PageMessageType
  /** 对话框宽度 */
  width?: string
}

// ═══════════════════════════════════════════════════════
// 3. 文件操作
//
// 页面在运行时触发的文件浏览和上传能力。
// ═══════════════════════════════════════════════════════

/** 文件浏览配置 */
export type PageBrowseFilesOptions = {
  /** 浏览对话框标题 */
  title?: string
  /** 接受的文件类型（如 '.jpg,.png' 或 'image/*'） */
  accept?: string
  /** 是否允许多选 */
  multiple?: boolean
  /** 当前已选值（用于回显） */
  currentValue?: string
}

/** 把已核对字节保存到浏览器的输入。 */
export type PageDownloadFileOptions = {
  /** 下载文件名 */
  fileName: string
  /** 已核对的文件字节 */
  bytes: Uint8Array
}

/** 已选择的文件信息 */
export type PageSelectedFile = {
  /** 文件名 */
  name: string
  /** 文件大小（字节） */
  size: number
  /** MIME 类型 */
  type: string
  /** 最后修改时间戳 */
  lastModified: number
  /** 原始 File 对象 */
  file: File
}

/** 文件上传配置（在浏览选项基础上增加上传端点信息） */
export type PageUploadFilesOptions = PageBrowseFilesOptions & {
  /** 上传目标 URL */
  action: string
  /** HTTP 方法 */
  method?: Extract<Method, 'POST' | 'PUT' | 'PATCH'>
  /** 文件字段名 */
  fieldName?: string
  /** 附加请求头 */
  headers?: Record<string, string>
  /** 附加表单数据 */
  data?: Record<string, string | Blob>
  /** 是否携带 Cookie / 认证信息 */
  withCredentials?: boolean
  /** 待上传的文件列表 */
  files?: File[]
}

/** 已上传的文件：在选择文件基础上增加服务端响应 */
export type PageUploadedFile = PageSelectedFile & {
  /** 服务端返回的响应体 */
  response: unknown
  /** 上传后可访问的文件 URL */
  url?: string
}

/**
 * 默认上传未确认当前文件时拒绝整个调用，并保留此前确认成功的文件及本次未确认文件。
 * 这不是回滚或重试凭据；调用方须按文件逐项处理已确认和未确认结果。
 */
export class PageUploadError extends Error {
  /** 当前调用中已有明确服务端地址回执的文件。 */
  readonly confirmedFiles: readonly PageUploadedFile[]
  /** 当前请求已发出但没有得到明确成功地址的文件。 */
  readonly unconfirmedFile: PageSelectedFile
  /** 对应失败或未确认响应；传输异常时保留服务层提供的响应/错误。 */
  readonly response?: unknown

  /**
   * 构造保留部分确认事实的上传错误；message 用于页面提示，response 可保留原始服务响应或传输错误。
   */
  constructor(input: Readonly<{
    message: string
    confirmedFiles: readonly PageUploadedFile[]
    unconfirmedFile: PageSelectedFile
    response?: unknown
  }>) {
    super(input.message)
    this.name = 'PageUploadError'
    this.confirmedFiles = input.confirmedFiles
    this.unconfirmedFile = input.unconfirmedFile
    if (input.response !== undefined) this.response = input.response
  }
}

// ═══════════════════════════════════════════════════════
// 4. 实体选择器
//
// 页面在运行时从候选列表中选择业务实体（如字典项、用户等）。
// ═══════════════════════════════════════════════════════

/** 选择器候选项 */
export type PageSelectorOption = {
  /** 展示文本 */
  label: string
  /** 选中值 */
  value: string | number | boolean
  /** 描述信息 */
  description?: string
  /** 是否禁用 */
  disabled?: boolean
  /** 原始数据（未加工的选项数据） */
  raw?: unknown
}

/** 实体选择器配置 */
export type PageSelectEntitiesOptions = {
  /** 原调用生命周期结束时撤销本次选择。 */
  signal?: AbortSignal
  /** 选择器标题 */
  title?: string
  /** 实体名称（用于空状态提示等） */
  entityName?: string
  /** 搜索框占位符 */
  placeholder?: string
  /** 是否允许多选 */
  multiple?: boolean
  /** 是否可搜索 */
  searchable?: boolean
  /** 确认按钮文案 */
  confirmText?: string
  /** 取消按钮文案 */
  cancelText?: string
  /** 空状态文案 */
  emptyText?: string
  /** 当前已选值 */
  currentValue?: string | number | boolean | Array<string | number | boolean>
  /** 静态选项列表（不传则动态加载） */
  options?: PageSelectorOption[]
}

/** 已选中的实体项与候选项同形（统一用 PageSelectorOption，禁止 PageSelectedEntity 别名） */

// ═══════════════════════════════════════════════════════
// 5. 服务契约
//
// 页面运行时可调用的宿主服务接口。
// ═══════════════════════════════════════════════════════

/**
 * 页面服务：消息提示、对话框、文件操作、实体选择、导航等。
 *
 * 所有方法由宿主（如 Vue Router、Element Plus 等）实现，
 * 页面通过 ScriptContext 调用。
 */
export type PageServiceCapability = {
  /** 写入剪贴板文本；仅在宿主确认写入成功后完成。 */
  copyText(text: string): Promise<void>
  /** 显示提示消息；宿主或默认标准消息组件失败时向调用方抛出。 */
  showMessage(message: string, type?: PageMessageType): void
  /** 显示确认对话框，返回用户操作结果；用户取消或关闭为 false，对话框自身异常向调用方抛出。 */
  showConfirm(message: string, title?: string, options?: { confirmText?: string; cancelText?: string; type?: PageMessageType }): Promise<boolean>
  /** 显示输入弹窗；用户取消或关闭为 null，对话框自身异常向调用方抛出。 */
  showPrompt(message: string, title?: string, options?: { placeholder?: string; defaultValue?: string }): Promise<string | null>
  /** 显示提示框（无取消操作）；用户关闭正常完成，对话框自身异常向调用方抛出。 */
  showAlert(message: string, title?: string, options?: { type?: PageMessageType }): Promise<void>
  /** 显示自定义对话框；用户取消或关闭返回对应结果，对话框自身异常向调用方抛出。 */
  showDialog(options: PageDialogOptions): Promise<PageDialogResult>
  /** 返回确认的实体项，空数组表示确认空选择，取消或关闭返回 null。缺选择能力时抛出，不把失败收成取消。 */
  selectEntities(options: PageSelectEntitiesOptions): Promise<PageSelectorOption[] | null>
  /** 打开文件浏览对话框 */
  browseFiles(options?: PageBrowseFilesOptions): Promise<PageSelectedFile[]>
  /** 把已核对的文件字节保存到浏览器；宿主或默认标准下载组件失败时向调用方抛出。下载本身不提交 DataSet。 */
  downloadFile(options: PageDownloadFileOptions): Promise<void>
  /**
   * 通过宿主文件传输能力上传文件。默认实现要求每个成功项返回非空 URL，传输失败或回执缺失时以 PageUploadError 拒绝并保留已确认/未确认文件；宿主覆盖可返回正式的非 URL 引用。
   * 字段组件随后仍通过原 DataView 字段写入该引用，上传服务本身不提交 DataSet。
   */
  uploadFiles(options: PageUploadFilesOptions): Promise<PageUploadedFile[]>
  /** 显示 / 隐藏全局 Loading；宿主或默认标准加载组件失败时向调用方抛出。 */
  showLoading(show: boolean, text?: string): void
  /** 路由跳转；参数为标量或标量数组，复杂对象须先显式序列化。失败向调用方抛出。 */
  navigate(path: string, params?: Record<string, unknown>): void | Promise<unknown>
  /** 打开已核对的 http/https 地址；宿主或默认标准链接打开组件失败时向调用方抛出。 */
  openUrl(url: string): Promise<void>
  /** 在当前窗口打开已核对的 http/https 地址；宿主或默认标准同窗口跳转组件失败时向调用方抛出。 */
  assignUrl(url: string): Promise<void>
  /** 在当前窗口替换为已核对的 http/https 地址；宿主或默认标准同窗口跳转组件失败时向调用方抛出。 */
  replaceUrl(url: string): Promise<void>
  /** 切换文档全屏；宿主或默认标准全屏组件失败时向调用方抛出。 */
  toggleFullscreen(): Promise<void>
  /** 读取桌面通知授权；环境不支持时返回 unsupported。 */
  readDesktopNotificationPermission(): PageDesktopNotificationPermission
  /** 申请桌面通知授权；宿主或默认标准桌面通知组件失败时向调用方抛出。环境不支持时返回 unsupported。 */
  requestDesktopNotificationPermission(): Promise<PageDesktopNotificationPermission>
  /** 弹出已核对的桌面通知；宿主或默认标准桌面通知组件失败时向调用方抛出。 */
  showDesktopNotification(options: PageDesktopNotificationOptions): Promise<void>
}

/** 浏览器系统通知授权状态；unsupported 表示当前环境没有 Notification API。 */
export type PageDesktopNotificationPermission = NotificationPermission | 'unsupported'

/** 弹出桌面通知的已核对输入。 */
export type PageDesktopNotificationOptions = {
  /** 通知标题 */
  title: string
  /** 通知正文 */
  body: string
  /** 同一业务键合并通知 */
  tag?: string
  /** 用户点击通知后回送 */
  onClick?: () => void
}

/** 路由服务：query 与页面服务一致，保留标量数组；复杂对象须先显式序列化。 */
export type PageRouterService = {
  /** 导航到目标（字符串路径或路由对象）；无效 query 以 Promise 拒绝。 */
  push(to: string | { path: string; query?: Record<string, unknown> }): Promise<unknown>
  /** 替换当前路由；无效 query 以 Promise 拒绝。 */
  replace(to: string | { path: string; query?: Record<string, unknown> }): Promise<unknown>
  /** 后退 */
  back(): void
  /** 当前路由信息 */
  currentRoute: unknown
}

/**
 * 页面运行时能力集合。
 *
 * 由宿主环境提供，ScriptContext 中通过 capability 查询获取。
 * 各字段均为可选，由消费方在使用前判断是否存在。
 */
export type PageRuntimeServicesCapability = {
  /** 路由服务 */
  router?: PageRouterService
  /** 日志 API */
  logger?: LoggerApi
  /** 租户上下文 */
  tenant?: { tenantId: string; tenantName?: string; [key: string]: unknown }
  /** 认证服务 */
  authService?: unknown
  /** 页面服务（部分实现） */
  pageService?: Partial<PageServiceCapability>
}

// ═══════════════════════════════════════════════════════
// 6. 能力注册
//
// 将 PageRuntimeServicesCapability 注册到全局 capability 系统。
// ═══════════════════════════════════════════════════════

function isPageRuntimeServicesCapability(value: unknown): value is PageRuntimeServicesCapability {
  return isRecord(value)
}

/** 页面运行时服务能力定义符 */
export const PAGE_RUNTIME_SERVICES = defineCapability<PageRuntimeServicesCapability>(
  'spark:capability:page-runtime-services',
  isPageRuntimeServicesCapability,
)
