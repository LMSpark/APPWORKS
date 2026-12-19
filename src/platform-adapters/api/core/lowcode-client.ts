/**
 * @module app:platform-adapters/api/core/lowcode-client
 * 职责：通过注入的传输客户端解包低代码服务响应。
 * 边界：保留可解析的业务错误和未能解包的传输异常，不判定业务回读结果。
 * AI用途：核查 HTTP 错误响应中业务码的处理。
 */
/**
 * lowcode HTTP 薄封装：发起请求并强制解包 `AjaxResult`。
 * HTTP 4xx/5xx 若仍携带 AjaxResult 体则按业务码处理；非 AjaxResult 或 `Code !== 200` 一律抛 `LowcodeApiError`。
 */
import { requestAjaxResult, type HttpClientBase, type Method, type RequestConfig } from '@spark-appworks/spark-utils'

import { LowcodeApiError } from './lowcode-api-error.js'

/** 面向 lowcode 后端的通用请求客户端，返回值仅为 AjaxResult.Result 载荷。 */
export class LowcodeClient {
  /** 通过宿主提供的客户端发送请求并按低代码协议解包结果。 */
  public constructor(private readonly http: HttpClientBase) {}

  /** 执行单次 lowcode 请求；`authenticated: false` 时跳过根门面注入的 Bearer（如登录接口）。 */
  public async requestResult(command: LowcodeClientCommand): Promise<unknown> {
    const config: RequestConfig = {
      url: command.path,
      method: command.method,
      ...(command.data === undefined ? {} : { data: command.data }),
      ...(command.params === undefined ? {} : { params: { ...command.params } }),
      ...(command.headers === undefined ? {} : { headers: { ...command.headers } }),
      ...(command.retry === undefined ? {} : {retry: command.retry}),
      ...(command.onTransportAttempt === undefined ? {} : {onTransportAttempt: command.onTransportAttempt}),
      ...(command.authenticated === false ? { meta: { lowcodeSkipAuth: true } } : {}),
    }

    return await requestAjaxResult(this.http, config, {
      errorType: LowcodeApiError,
      preserveHttpError: command.preserveHttpError === true,
    })
  }
}

/** 单次 lowcode 请求描述；path 为相对 API 路径，method 受底层 HttpClient 约束。 */
export type LowcodeClientCommand = Readonly<{
  /** 本次命令访问的服务路径。 */
  path: string
  /** 发送本次请求采用的方法。 */
  method: Method
  /** 随命令提交的请求正文。 */
  data?: unknown
  /** 附加到本次请求的查询参数。 */
  params?: Readonly<Record<string, unknown>>
  /** 传给本次调用的请求头。 */
  headers?: Readonly<Record<string, string>>
  /** 标记该调用是否需要使用认证会话。 */
  authenticated?: boolean
  /** Override HttpClientBase retry defaults for this request only. */
  retry?: number
  /** Preserve HTTP RequestError status/response instead of unwrapping an AjaxResult error body. */
  preserveHttpError?: boolean
  /** Observe the transport boundary after request interceptors have completed. */
  onTransportAttempt?: RequestConfig['onTransportAttempt']
}>
