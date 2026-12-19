/**
 * @module @spark-appworks/spark-app:types
 * 职责：提供 spark-app 应用壳中的 types 能力，连接路由、导航、认证、插件、页面 UI 或 AI 桥接。
 * 边界：负责应用层编排，不下沉实现底层数据模型，也不直接改写组件包的渲染协议。
 * AI用途：排查页面打开、导航状态、权限上下文或应用侧 AI 接线时，用本模块确认 app 层入口。
 */
/**
 * SPARK Application Layer Types
 * 应用层类型定义
 */

/**
 * 日志级别（从 spark-utils 统一导入；本模块不 re-export）
 */
import type { LogLevel } from '@spark-appworks/spark-utils'
import type { App } from 'vue'
import type { Router } from 'vue-router'
import type { AppThemeCapability } from './shell/theme'

/**
 * 应用环境
 */
export type AppEnvironment = 'development' | 'production' | 'test'

/**
 * 用户信息
 */
export type UserInfo = {
    /** 当前用户的正式标识，用于区分同名用户。 */
userId: string
    /** 登录账户名称，展示名称由 displayName 单独提供。 */
username: string
    /** 界面向使用者展示的姓名或昵称。 */
displayName?: string
    /** 用户资料中的电子邮件地址。 */
email?: string
    /** 用户资料中用于展示头像的资源地址。 */
avatar?: string
    /** 宿主提供的用户权限标记，不能代替当前 DataView 查询的行和字段权限。 */
readonly permissions: string[]}

/**
 * 环境信息
 */
export type EnvironmentInfo = {
    /** 应用实际运行的环境模式，供宿主选择环境配置。 */
mode: AppEnvironment
    /** 当前环境访问接口时使用的基础地址。 */
apiBaseUrl: string
    /** 本次运行所用的应用版本号。 */
version: string
    /** 生成当前应用构建产物的时间。 */
buildTime?: string}

/**
 * 应用全局上下文接口
 *
 * 作用域：整个 SPA 应用
 * 生命周期：应用启动时创建，应用关闭时销毁（单例）
 *
 * 用途：
 * - 存储应用级全局信息（用户、环境）
 * - 提供跨页面共享的配置和状态
 * - 支持 SSR/CSR 环境检测
 *
 * 注意：
 * - 此 Context 是应用级单例，所有页面共享
 * - 不应存储页面级状态，避免内存泄漏
 * - 通过依赖注入（DI）在需要时注入到组件中
 *
 * 典型使用场景：
 * - 用户身份读取
 * - 环境判断（SSR vs CSR）
 * - 全局配置读取
 */
export type AppContext = {
  /** 用户信息 */
  user: UserInfo
  /** 环境信息 */
  env: EnvironmentInfo
  /** 全局配置 */
  config: Record<string, unknown>
  /** 初始化时间 */
  initializedAt: string}

/**
 * 应用配置
 */
export type AppConfig = {
  /** API 基础地址 */
  apiBaseUrl: string
  /** 日志级别 */
  logLevel?: LogLevel
  /** 是否启用 Mock */
  enableMock?: boolean
  /** 是否启用远程配置加载 */
  enableRemoteConfig?: boolean
  /** 应用版本 */
  version?: string
  /** 功能开关 */
  features?: {
    enableExport?: boolean
    enableOffline?: boolean
  }}

/** 应用宿主提供的认证上下文解析器。认证协议由宿主拥有，spark-app 不绑定后端端点。 */
export type BootstrapAuthenticate = (
  config: AppConfig,
) => AppContext | null | Promise<AppContext | null>

/**
 * Bootstrap Context - 扩展 AppContext，包含 Vue 应用实例和路由
 */
export type BootstrapContext = AppContext & {
  /** Vue 应用实例 */
    app: App
    /** Vue Router 实例 */
    router: Router
    /** 主题服务（仅在启用 theme 选项时存在） */
    theme?: AppThemeCapability}

/**
 * 初始化选项
 */
export type BootstrapOptions = {
  /** Vue 应用实例 */
  app: App
  /** Vue Router 实例 */
  router: Router
  /** 应用配置 */
  config: AppConfig
  /** 认证上下文解析器；生产环境必须由应用宿主显式提供。 */
  authenticate?: BootstrapAuthenticate
  /** 挂载目标元素选择器（默认 '#app'） */
  mountTarget?: string
  /** 主题服务实例（由 start() 创建并传入，或手动传入） */
  themeService?: AppThemeCapability
  /** 挂载前钩子 */
  beforeMount?: (context: BootstrapContext) => void | Promise<void>
  /** 挂载后钩子 */
  afterMount?: (context: BootstrapContext) => void | Promise<void>}

/**
 * 路由守卫选项
 */
export type RouterGuardOptions = {
  /** 自定义权限检查 */
  checkPermission?: (permissions: string[], required: string[]) => boolean}

/**
 * 错误处理选项
 */
export type ErrorHandlerOptions = {
  /** 错误回调 */
  onError?: (error: Error, context: ErrorContext) => void
  /** 自定义错误分类 */
  errorClassifier?: (error: Error) => ErrorType
  /** 错误类型处理回调（消费层实现 UI 交互） */
  onErrorByType?: (type: ErrorType, error: Error) => void}

/**
 * 错误上下文接口
 *
 * 作用域：单次错误发生时的临时上下文
 * 生命周期：错误捕获时创建，用于错误日志记录和上报
 *
 * 用途：
 * - 记录错误发生的位置和时间
 * - 为错误监控和追踪提供结构化信息
 * - 支持错误日志聚合和分析
 *
 * 典型使用场景：
 * - 组件渲染失败时记录 source
 * - API 请求错误时记录 info 和 timestamp
 * - 用户操作异常时进行错误上报
 */
export type ErrorContext = {
  /** 错误来源（组件名） */
  source?: string
  /** 组件文件路径（Vue SFC __file） */
  file?: string
  /** 错误信息 */
  info: string
  /** 时间戳 */
  timestamp: number}

/**
 * 错误类型
 */
export enum ErrorType {
    /** 当前身份认证失败或登录状态无效。 */
Auth = 'AUTH',
    /** 已识别身份但不具备本次操作所需的许可。 */
Permission = 'PERMISSION',
    /** 请求传输或网络连接失败，不能据此断定写入结果。 */
Network = 'NETWORK',
    /** 输入未通过校验，需依据原错误修正数据。 */
Validation = 'VALIDATION',
    /** 缺少明确分类的异常，保留原始错误供进一步定位。 */
Unknown = 'UNKNOWN'
}

