/**
 * @module @spark-appworks/spark-app:router/cross-project-ref-route
 * 职责：定义跨项目引用的固定路由名称，并解析正式导航声明中的跨项目目标。
 * 边界：只解析地址。导航授权和执行项目切换由应用壳处理。
 * AI用途：核对显式项目、引用路径和原参数，解析成功后仍须核对目标导航授权。
 */
import type { RuntimeNavigationItem } from '../navigation/runtime-navigation'
import { normalizeNavRuntimePath } from '../navigation/runtime-target'

export const CROSS_PROJECT_REF_HOST_ROUTE_NAME = 'spark-cross-project-ref-host'

/** 路由登记和实际装配共用显式项目优先规则。普通绝对路径由当前应用承接。 */
export function readReferenceTarget(node: RuntimeNavigationItem): {projectId?: string; path: string} | null {
  const refPath = typeof node.refPath === 'string' ? node.refPath.trim() : ''
  if (refPath === '') return null

  const match = /^@app:([^/]+)(\/.*)?$/.exec(refPath)
  if (match === null) return {path: refPath}

  const targetProjectId = typeof node.refProjectId === 'string' && node.refProjectId.trim() !== ''
    ? node.refProjectId.trim()
    : match[1]
  const targetPath = match[2]
  if (targetProjectId === undefined || targetPath === undefined || targetPath.trim() === '') return null

  return {projectId: targetProjectId, path: targetPath}
}

/** 保留显式项目优先和原路径参数，并用宿主配置的应用前缀生成引用目标。 */
export function resolveCrossProjectRefUrl(node: RuntimeNavigationItem, applicationPathPrefix: string): string | null {
  const target = readReferenceTarget(node)
  if (!target) return null
  const {projectId: targetProjectId, path: targetPath} = target
  if (targetProjectId === undefined) return normalizeNavRuntimePath(targetPath)
  const normalizedPath = normalizeNavRuntimePath(targetPath)
  if (!applicationPathPrefix) return normalizedPath
  const resolvedSegments = applicationPathPrefix.split('/').filter(Boolean)
    .map(segment => segment === ':projectId' ? targetProjectId : segment)
  return normalizeNavRuntimePath(`/${resolvedSegments.join('/')}${normalizedPath}`)
}
