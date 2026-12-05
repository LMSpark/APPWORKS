/**
 * @module app:lowcode/project/scoped-file-read
 * 职责：范围内文件读取在等待前后复核原请求身份。
 */
import { LowcodeApiError } from '@/platform-adapters/api'
import { lowcodeApi } from '../lowcode-http'

type ScopedRuntimeFileReadOptions = Readonly<{
  projectId: string
  staleMessage: string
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
