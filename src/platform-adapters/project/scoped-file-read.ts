/**
 * @module app:lowcode/project/scoped-file-read
 * 职责：范围内文件读取在等待前后复核原请求身份。
 * 边界：切域或读取失败不得解释为文件缺失。
 * AI用途：读取场景文件时在异步返回后复核原项目，仅在原域确认文件不存在时使用空值。
 */
import { LowcodeApiError } from '@/platform-adapters/api'
import { lowcodeApi } from '../lowcode-http'

/** 文件读取操作、所属项目和执行域失效时的提示。 */
type ScopedRuntimeFileReadOptions = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
  /** 执行域变化导致读取失效时的提示。 */
  staleMessage: string
  /** 在原请求范围内读取文件内容。 */
  readText: () => Promise<string>
}>

/** 原执行域的文件不存在时返回 null，其他结果按原响应传播。 */
export async function readScopedRuntimeFile(options: ScopedRuntimeFileReadOptions): Promise<string | null> {
  const captured = lowcodeApi.readRequestScope()
  const assertCurrent = (): void => {
    const current = lowcodeApi.readRequestScope()
    if (current.token !== captured.token || current.headers['X-AppId'] !== options.projectId) {
      throw new Error(`SPARK_EXECUTION_SCOPE_STALE: ${options.staleMessage}`)
    }
  }
  assertCurrent()
  try {
    const text = await options.readText()
    assertCurrent()
    return text
  } catch (error) {
    assertCurrent()
    if (error instanceof LowcodeApiError && error.code === 404) return null
    throw error
  }
}
