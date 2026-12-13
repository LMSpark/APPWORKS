/**
 * @module @/platform-adapters/api:platform/resources/shared/http-record-guards
 * 职责：校验宿主服务返回的记录形状并提取正式响应。
 * 边界：只判定协议结构，不推断业务保存是否成功。
 * AI用途：定位非对象响应和字段类型异常。
 */
import { isRecord, requestAjaxResult, type HttpClientBase, type RequestConfig } from '@spark-appworks/spark-utils'
import { LowcodeApiError } from '../../../core/lowcode-api-error.js'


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
