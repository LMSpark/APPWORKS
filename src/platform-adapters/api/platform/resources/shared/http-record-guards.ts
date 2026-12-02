import { isRecord, requestAjaxResult, type HttpClientBase, type RequestConfig } from '@spark-appworks/spark-utils'
import { LowcodeApiError } from '../../../core/lowcode-api-error.js'

/**
 * @module @/platform-adapters/api:platform/resources/shared/http-record-guards
 * 设计资源 HTTP 响应解包与对象校验（无 type assertion）。
 */

/** 旧Ajax应答已明确拒绝写入，不能当作传输结果未知。 */
export class DesignResourceRejection extends Error {}

/**
 * 严格读取 AjaxResult.Result：只有 `Code === 200` 才是成功，缺少对象、缺少数字 Code 或缺少 Code 一律失败。
 * 服务明确返回的业务码（含携带 AjaxResult 体的 HTTP 错误）转为 `DesignResourceRejection`；
 * 协议错误（Code 0）与传输错误保持原样，写入方据此仍把结果视为未知。
 */
export async function requestDesignResult(http: HttpClientBase, config: RequestConfig): Promise<unknown> {
  try {
    return await requestAjaxResult(http, config, { errorType: LowcodeApiError })
  } catch (error) {
    if (error instanceof LowcodeApiError && error.code !== 0) throw new DesignResourceRejection(error.message)
    throw error
  }
}

export function requireRecord(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(message)
  return value
}
