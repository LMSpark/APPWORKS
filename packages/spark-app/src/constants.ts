/**
 * @module @spark-appworks/spark-app:constants
 * 职责：提供 spark-app 应用壳中的 constants 能力，连接路由、导航、认证、插件、页面 UI 或 AI 桥接。
 * 边界：负责应用层编排，不下沉实现底层数据模型，也不直接改写组件包的渲染协议。
 * AI用途：排查页面打开、导航状态、权限上下文或应用侧 AI 接线时，用本模块确认 app 层入口。
 */
/**
 * 应用层符号常量表
 * L1 Application Layer Constants
 * 
 * 提供全局的 Symbol、枚举、错误码等常量定义
 */


/**
 * ============================================
 * 依赖注入 Symbol Keys（Injection Keys）
 * ============================================
 *
 * SPARK_REGISTRY_KEY SSOT：`@spark-appworks/spark-component`（禁止在此薄包转发）
 */

/**
 * ============================================
 * 错误码定义
 * ============================================
 */

export const ErrorCodes = {
  // 网络相关 (3xxx)
  NETWORK_ERROR: 3001,
  NETWORK_TIMEOUT: 3002,
  NETWORK_OFFLINE: 3003,
  NETWORK_REQUEST_FAILED: 3004,

  // 配置相关 (4xxx)
  CONFIG_LOAD_FAILED: 4001,
  CONFIG_INVALID: 4002,
  CONFIG_NOT_FOUND: 4003,

  // 路由相关 (5xxx)
  ROUTE_NOT_FOUND: 5001,
  ROUTE_INVALID: 5002,

  // 系统相关 (9xxx)
  UNKNOWN_ERROR: 9999,

  // 认证相关 (1xxx)
  AUTH_REQUIRED: 1001,
  AUTH_TOKEN_EXPIRED: 1002,
  AUTH_TOKEN_INVALID: 1003,
  AUTH_LOGIN_FAILED: 1004,
  
  // 权限相关 (2xxx)
  PERMISSION_DENIED: 2001,
  PERMISSION_INSUFFICIENT: 2002,
  PERMISSION_NOT_FOUND: 2003,
  
  // 路由相关 (5xxx) — 扩展共享码
  ROUTE_REDIRECT_FAILED: 5003,
  
  // 数据相关 (6xxx)
  DATA_LOAD_FAILED: 6001,
  DATA_SAVE_FAILED: 6002,
  DATA_VALIDATION_FAILED: 6003,
} as const

/** 从应用壳统一错误码表提取的允许值，供调用方按错误类别处理。 */
export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes]
