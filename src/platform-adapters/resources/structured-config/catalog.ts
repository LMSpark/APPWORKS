/**
 * @module app:lowcode/resources/structured-config/catalog
 * 职责：捕获结构化配置请求的登录会话和应用，返回本次范围检查函数。
 * 边界：缺少应用即拒绝，检查范围不产生数据权限。
 * AI用途：异步返回后复核原范围，阻止旧登录或旧应用的结果写回当前页面。
 */
import {lowcodeApi} from '../../lowcode-http'

export function readStructuredConfigScope(errorLabel: string): Readonly<{assertCurrent: () => void}> {
  const scope = lowcodeApi.readRequestScope()
  const applicationId = scope.headers['X-AppId']
  if (!applicationId) throw new Error('请先选择应用')
  return {assertCurrent: () => {
    const current=lowcodeApi.readRequestScope()
    if (current.token !== scope.token || current.headers['X-AppId'] !== applicationId) throw new Error(`${errorLabel}请求所属应用或登录身份已变化`)
  }}
}
