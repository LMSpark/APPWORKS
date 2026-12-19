/**
 * @module @spark-appworks/spark-utils:http/types
 * 职责：提供框架无关的 types 基础工具能力，支撑日志、HTTP、capability、克隆或快照等通用场景。
 * 边界：必须保持纯 TypeScript 基础层，不依赖 Vue、spark-data、spark-component 或应用运行时。
 * AI用途：需要复用底层工具或判断包边界是否被破坏时，用本模块确认最底层能力语义。
 */
/**
 * HTTP 模块类型定义
 * @packageDocumentation
 */

import type { HttpClientBase } from './HttpClientBase'

// ==================== 请求配置 ====================

/** 请求配置支持的五种 HTTP 方法，用于确定传输动作。 */
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/**
 * 请求配置
 */
export type RequestConfig = {
    /** 资源地址。 */
url: string
    /** 请求方法或动作方法。 */
method?: Method
    /** 请求头集合。 */
headers?: Record<string, string>
    /** 参数集合。 */
params?: Record<string, unknown>
    /** 业务数据载荷。 */
data?: unknown
    /** 超时时间。 */
timeout?: number
  /** 响应类型（默认 json） */
  responseType?: 'arraybuffer' | 'blob' | 'document' | 'json' | 'text' | 'formdata'
    /** 与相对请求路径组合的服务基地址。 */
baseURL?: string

  // 缓存（仅 GET）
    /** 本次请求是否启用本地响应缓存。 */
cache?: boolean
    /** 区分缓存记录的自定义键，供同一资源复用已缓存的响应。 */
cacheKey?: string
  /** 缓存过期（ms，默认 300000） */
  cacheExpiry?: number

  // 重试
  /** 重试次数（默认 0） */
  retry?: number
  /** 重试延迟（ms，默认 1000） */
  retryDelay?: number

  /** AbortSignal —— 用于取消请求（组件卸载时中止在途请求） */
  signal?: AbortSignal

  /** 跨域请求携带 cookie（对应 axios withCredentials / fetch credentials:'include'） */
  withCredentials?: boolean

  /** 观测本次调用是否进入传输适配器。开始准备时为 false，进入适配器时为 true。 */
  onTransportAttempt?: (started: boolean) => void

  /** 自定义元数据（透传给拦截器） */
  meta?: Record<string, unknown>

  /** fetch-only: 页面卸载时保持连接（日志传输场景） */
  keepalive?: boolean}

// ==================== 响应 ====================

/** HTTP 响应（不泄露 axios 实现） */
export type HttpResponse<T = unknown> = {
    /** 业务数据载荷。 */
data: T
    /** 当前状态。 */
status: number
    /** 传输层返回的 HTTP 状态说明，业务结果由响应正文另行判定。 */
statusText: string
    /** 请求头集合。 */
headers: Record<string, string>}

/** SPARK v4 API envelope。 */
export type ApiEnvelope<T = unknown> = {
    /** 标识响应信封所用的协议版本，当前声明固定为 4。 */
protocolVersion: 4
    /** 服务对本次请求给出的成功标记，分项结果需另行核对。 */
ok: boolean
    /** 业务数据载荷。 */
data?: T | null
    /** 错误对象或错误信息。 */
error?: ApiEnvelopeError | null
    /** 运行上下文。 */
context?: ApiEnvelopeContext
    /** 流式或事件响应所附的传输和顺序信息。 */
event?: ApiEnvelopeEvent}

/** 用错误码、消息和类别描述接口失败，可附加严重程度、重试策略和明细。 */
export type ApiEnvelopeError = {
    /** 稳定错误码或诊断码。 */
code: string
    /** 用户可读消息。 */
message: string
    /** 服务提供的错误分类，供调用方选择处理方式。 */
category: string
    /** 服务对本次错误影响程度的分级。 */
severity?: string
    /** 服务声明的重试建议，结果未明的写入仍需先核验原请求。 */
retryPolicy?: string
    /** 服务提供的结构化错误明细，供定位失败的对象和条件。 */
details?: Record<string, unknown>}

/** 为接口消息关联请求、租户、项目及可选的会话和对话轮次信息。 */
export type ApiEnvelopeContext = {
    /** 关联原始服务请求和本次响应的标识。 */
requestId?: string
    /** 服务返回的本次请求所属租户标识。 */
tenantId?: string
    /** 服务返回的当前应用标识，供核对本次执行域。 */
projectId?: string
    /** 服务回传的登录账户名，不能用于推断操作许可。 */
username?: string
    /** 业务作用域。 */
scope?: {
    moduleId?: string
    moduleInstanceId?: string
    instanceId?: string
    runtimeInstanceId?: string
  }
    /** 与本次响应关联的会话信息。 */
session?: { sessionId?: string }
    /** 定位本次会话中对应轮次的上下文。 */
turn?: {
    turnId?: string
    turnKey?: string
    seq?: number
    baseRevision?: number
  }
    /** 定位同一响应流及相关消息的上下文。 */
stream?: {
    streamId?: string
    streamKey?: string
  }
}

/** 标记接口消息的传输方式、事件名、序号以及是否为终止事件。 */
export type ApiEnvelopeEvent = {
    /** 本次事件通过普通 HTTP 还是服务端事件流交付。 */
transport?: 'http' | 'sse'
    /** 显示或业务名称。 */
name?: string
    /** 标明本事件是否为该响应流的最后一项。 */
terminal?: boolean
    /** 事件在本次响应流中的次序，供接收方核对顺序。 */
sequence?: number
}

// ==================== 错误 ====================

/** 保留请求失败时的请求配置，可附带错误码、响应状态和原始响应。 */
export type RequestError = Error & {
    /** 配置对象。 */
config: RequestConfig
        /** 稳定错误码或诊断码。 */
code?: string
        /** 当前状态。 */
status?: number
        /** 响应对象。 */
response?: unknown}

// ==================== 拦截器 ====================

/** 在请求准备或每次实际发送前检查配置并处理请求阶段的异常，允许异步返回新配置。 */
export type RequestInterceptor = {
    /** 显示或业务名称。 */
name?: string
    /** 在发送前接收请求配置并返回继续执行所用的配置。 */
onRequest?: (config: RequestConfig) => RequestConfig | Promise<RequestConfig>
    /** 在所有异步请求准备完成后、调用传输适配器前同步复核最终配置。抛错时本次未进入适配器。 */
beforeDispatch?: (config: RequestConfig) => undefined
  /**
   * 请求阶段错误回调。
   *
   * 当前版本中，此回调在**同一拦截器**的 `onRequest` 抛出异常时被调用，
   * 允许拦截器自行记录或处理自身引发的错误。异常仍会向上传播。
   */
  onRequestError?: (error: RequestError) => void | Promise<void>}

/** 在传输返回后处理完整响应或响应异常，保留调用方声明的响应体类型。 */
export type ResponseInterceptor = {
    /** 显示或业务名称。 */
name?: string
    /** 接收完整响应并返回交给后续处理器的响应。 */
onResponse?: <T>(response: HttpResponse<T>) => HttpResponse<T> | Promise<HttpResponse<T>>
  /** 错误回调。第二参数是交给传输适配器的当次配置，派发前失败时为空。 */
  onResponseError?: (error: RequestError, dispatchedConfig?: RequestConfig) => RequestError | Promise<RequestError>
}

/** createHttpClient 工厂参数 */
export type HttpClientFactoryOptions = Partial<RequestConfig>

// ==================== 文件加载器 / 缓存层 ====================

/** 缓存过期策略级别定义 */
export type CacheExpirationTier = {
  /** 级别编号 */
  level: number
  /** 最大闲置时间（毫秒），Infinity 表示永不过期 */
  maxAge: number
  /** 级别说明 */
  description?: string}

/** 配置文件读取的基础地址、请求方式及缓存位置，可指定过期和读取失败后的回退策略。 */
export type FileLoadOptions = {
  /** API 基础路径（文件 HTTP 加载使用） */
  baseUrl: string
  /** 缓存存储方式 */
  storage?: 'localStorage' | 'sessionStorage' | 'memory'
  /** 缓存键前缀 */
  cachePrefix?: string
  /** 自定义 HTTP client；用于复用上层认证、租户作用域或 URL 重写能力 */
  request?: HttpClientBase
  /** 超时（ms） */
  timeout?: number
  /** 自定义请求头（静态） */
  headers?: Record<string, string>
  /** 动态请求头回调（每次请求时调用，优先级高于 headers） */
  getHeaders?: () => Record<string, string>
  /** 网络失败时降级到缓存 */
  fallbackToCache?: boolean
  /**
   * 过期策略级别定义（默认：0=永不过期, 1=3天, 2=7天, 3=15天, 4=30天）
   * 可自定义级别定义
   */
  expirationTiers?: CacheExpirationTier[]
  /** 默认过期级别（默认 3 = 15天），对应 expirationTiers 中的 level */
  defaultExpirationLevel?: number
  /** 最大缓存条目数（默认 100），超过按 LRU 清理 */
  maxCacheSize?: number
  /** 当前 cachePrefix 在 Web Storage 中最多占用的估算字节数，超过按 LRU 清理 */
  maxStorageBytes?: number
  /** Web Storage 总占用的估算字节上限；只驱逐当前缓存前缀下的条目 */
  maxStorageTotalBytes?: number
  /** 单个 Web Storage 缓存项最大估算字节数，超过则跳过持久化 */
  maxEntryStorageBytes?: number}

/**
 * 通用缓存条目（泛型）
 * - 文件内容：T = string
 * - DataSet、编译后脚本、编译后规则等计算结果：T = 具体类型
 */
export type CacheEntry<T = string> = {
  /** 缓存的数据（文件原始内容或任意计算结果） */
  data: T
  /**
   * 来源时间戳（来自文件服务器的 mtime、版本号或任意标识）
   * 对比此字段判断缓存是否仍有效。
   */
  sourceTimestamp: string
  /** 缓存创建时间（毫秒时间戳，用于兜底） */
  cachedAt: number
  /** 最后访问时间（毫秒时间戳，用于滑动过期 + LRU 清理） */
  lastAccess: number
  /** 过期级别（0=永不过期, 1=3天, 2=7天, 3=15天, 4=30天） */
  expirationLevel: number}

/** 区分文件加载成功与失败，保留数据来源、缓存命中情况、更新时间和失败原因。 */
export type FileLoadResult<T = unknown> = {
    /** 文件装载是否成功，失败时需结合错误或缺失情况处理。 */
success: boolean
    /** 业务数据载荷。 */
data?: T
  /** 来源时间戳 */
  timestamp?: string
    /** 本次文件内容是否取自缓存。 */
fromCache: boolean
    /** 错误对象或错误信息。 */
error?: string
    /** 服务是否确认文件自上次读取后未修改。 */
notModified?: boolean
  /** 失败状态码（如 404） */
  status?: number
  /** 失败原因（用于上游订阅消费，不再依赖字符串匹配） */
  reason?: 'not-found' | 'network' | 'invalid-response' | 'parse' | 'unknown'}

/** FileLoader 事件映射（用于全链路订阅消费） */
export type FileLoaderEventMap = {
    /** 文件装载完成后通知资源及其缓存状态。 */
'file-loaded': {
    fileName: string
    fromCache: boolean
    timestamp?: string
    notModified?: boolean
  }
    /** 请求的文件不存在时通知调用方处理缺失。 */
'file-missing': {
    fileName: string
    status?: number
    reason: 'not-found'
  }
    /** 文件读取异常时向监听方传递失败信息。 */
'file-error': {
    fileName: string
    status?: number
    error: string
    reason: 'network' | 'invalid-response' | 'parse' | 'unknown'
  }}
