/**
 * @module @spark-appworks/spark-utils:http/ajax-result
 * 职责：严格解包 AjaxResult，并保留拒绝码。
 * 边界：不负责端点、认证或重试策略。
 * AI用途：复用旧 wire 合同，同时允许命令 owner 区分业务拒绝与未知 HTTP 结果。
 */
import { isRecord } from '../internal/guards.js'
import { isRequestError } from './guards.js'
import type { HttpClientBase } from './HttpClientBase.js'
import type { RequestConfig } from './types.js'

/**
 * `code` comes from AjaxResult.Code; zero denotes a local validation or protocol error.
 * @property code 服务返回的业务码，零表示本地校验或协议错误。
 */
export class AjaxResultError extends Error {
  /** 保留服务拒绝码与说明，零值表示本地校验或协议异常。 */
  public constructor(
    public readonly code: number,
    message: string,
  ) {
    super(message)
    this.name = 'AjaxResultError'
  }
}

/** 指定是否保留原始 HTTP 错误，以及业务拒绝使用的错误类型。 */
type AjaxResultRequestOptions = Readonly<{
  /** Keep the original HTTP RequestError instead of unwrapping its response body. */
  preserveHttpError?: boolean
  /** 声明后先取未转换的响应文本，再按接口的数字精度要求解析整个包。 */
  parseText?: (raw: string) => unknown
  /** Let an adapter classify malformed or rejected envelopes in its own domain. */
  errorType?: new (code: number, message: string) => Error
}>

/** Return AjaxResult.Result only for Code 200. Opting into a text parser disables transport JSON conversion. */
export async function requestAjaxResult(
  http: HttpClientBase,
  config: RequestConfig,
  options: AjaxResultRequestOptions = {},
): Promise<unknown> {
  let response: unknown
  try {
    response = await http.request<unknown>(options.parseText ? {...config, responseType:'text'} : config)
  } catch (error) {
    if (!isRequestError(error) || options.preserveHttpError === true || error.response === undefined) throw error
    response = error.response
  }

  const ErrorType = options.errorType ?? AjaxResultError
  if (options.parseText) {
    if (typeof response !== 'string') throw new ErrorType(0, '未取得 AjaxResult 原始响应文本')
    response = options.parseText(response)
  }
  if (!isRecord(response)) throw new ErrorType(0, 'lowcode 响应不是 AjaxResult 对象')
  const code = response['Code']
  if (typeof code !== 'number') throw new ErrorType(0, 'lowcode 响应缺少数字 Code')
  // JSON 数字溢出后仍是 number。协议异常不能作为已拒绝的凭据让提交方重发。
  if (!Number.isFinite(code)) throw new ErrorType(0, 'lowcode 响应 Code 不是有限数字')
  if (code !== 200) {
    const message = response['Message']
    throw new ErrorType(code, typeof message === 'string' && message.trim() !== '' ? message : 'lowcode 请求失败')
  }
  return response['Result']
}
