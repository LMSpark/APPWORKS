/**
 * @module @/platform-adapters/api:request-input-shared
 * 职责：lowcode API 客户端共用的请求输入原语：必填文本参数校验，以及按会话令牌与请求头生成执行域指纹。
 * 边界：只校验或序列化调用方传入的参数与 DataSpaceRequestScope，不发请求、不保存会话，也不比较指纹以外的身份。
 * AI用途：排查 API 参数“不能为空”报错来源，或上传资源为何判定执行域已变化时，用本模块确认唯一规则。
 */
import type { DataSpaceRequestScope } from '@spark-appworks/spark-data'
import { LowcodeApiError } from './core/lowcode-api-error.js'

/** 校验必填文本参数并返回去空白值；为空时抛 LowcodeApiError(0)。 */
export function requiredText(value: string, name: string): string {
  const normalized = value.trim()
  if (!normalized) throw new LowcodeApiError(0, `${name} 不能为空`)
  return normalized
}

/** 生成执行域指纹：会话令牌与按名称排序的请求头序列化为 JSON 文本。 */
export function fingerprint(scope: DataSpaceRequestScope): string {
  return JSON.stringify([scope.token, Object.entries(scope.headers).sort(([a], [b]) => a.localeCompare(b))])
}
