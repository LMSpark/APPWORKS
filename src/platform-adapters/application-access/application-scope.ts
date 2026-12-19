/**
 * @module app:platform-adapters/application-access/application-scope
 * 职责：解析应用路径和无应用目录的寻址范围。
 * 边界：租户来自认证会话，目录标识不能作为业务应用请求身份。
 * AI用途：核对直链、应用首页及返回平台目录时的项目定位。
 */
import { PageRuntime } from '@spark-appworks/spark-project-model'

/** 从应用路径提取的项目定位信息，租户与实际访问许可仍由本次认证会话确定。 */
export type ApplicationPathScope = {
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
}

/** 未选中具体应用时的应用目录作用域项目 ID。 */
export const APPLICATION_CATALOG_PROJECT_ID = 'homepage'

/** 平台级工作台路由前缀；平台页与企业级页面同样以目录作用域执行。 */
export const PLATFORM_PATH_PREFIX = '/platform'

const APP_SCOPE_PREFIX_RE = /^\/apps\/([^/]+)(?:\/|$)/
const APP_SCOPE_STRIP_RE = /^\/apps\/[^/]+/

export function parseApplicationPathScope(path: string): ApplicationPathScope | null {
  const match = APP_SCOPE_PREFIX_RE.exec(path)
  return match?.[1] ? { projectId: match[1] } : null
}

/** 路由对应的执行项目：应用路径取其应用，平台路径取目录作用域；其它路径没有执行项目。 */
export function resolveExecutionProjectId(path: string): string | undefined {
  if (path === PLATFORM_PATH_PREFIX || path.startsWith(`${PLATFORM_PATH_PREFIX}/`)) return APPLICATION_CATALOG_PROJECT_ID
  return parseApplicationPathScope(path)?.projectId
}

function normalizeRouteSubPath(path: string): string {
  const trimmed = path.trim()
  if (trimmed.length === 0) return '/'
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`
}

export function stripApplicationPath(path: string): string {
  return path.replace(APP_SCOPE_STRIP_RE, '') || ''
}

export function buildApplicationRootPath(scope: ApplicationPathScope): string {
  return `/apps/${scope.projectId}`
}

export function buildApplicationPath(scope: ApplicationPathScope, subPath: string): string {
  const normalized = normalizeRouteSubPath(subPath)
  if (parseApplicationPathScope(normalized) !== null) return normalized
  return `${buildApplicationRootPath(scope)}${normalized}`
}

/** 配置工具的显式调用声明存于蓝图导航地址，主空间仍由 conid 提供。 */
export function parseConfigPageScenarioCall(target: string, mainScenarioId?: string) {
  const separator = target.indexOf('?')
  const params = new URLSearchParams(separator === -1 ? '' : target.slice(separator + 1))
  const additionalIds = params.getAll('additionalScenarioIds').sort()
  const inputTexts = params.getAll('scenarioInputs')
  const inputText = inputTexts[0]
  if (additionalIds.some(id => id.length === 0 || id.trim() !== id || id === mainScenarioId)
    || new Set(additionalIds).size !== additionalIds.length || inputTexts.length > 1) {
    throw new Error('工具调用的附加场景为空、重复或与主场景冲突，或调用参数重复')
  }
  const scenarioIds = mainScenarioId ? [mainScenarioId, ...additionalIds] : additionalIds
  if (scenarioIds.some(id => id.includes('@') || id.startsWith('#') || id.trim() !== id)) {
    throw new Error('工具调用场景身份不能包含视图分隔符、跨页前缀或首尾空白')
  }
  const scenarioInputs = inputText === undefined ? undefined : PageRuntime.parseScenarioInputs(inputText)
  if (scenarioInputs && Object.keys(scenarioInputs).some(id => !scenarioIds.includes(id))) {
    throw new Error('工具调用参数引用了未声明的场景')
  }
  return {scenarioIds, additionalIds, scenarioInputs, inputText}
}

/**
 * 设计、预览和发布前核对可交付的场景调用。正式入口另按原声明返回缺场景回执。
 * @param target 原配置工具地址。
 * @param mainScenarioId 节点主场景，附加场景独立声明。
 * @returns 已校验的场景身份与原输入。
 */
export function readConfigPageScenarioCall(target: string, mainScenarioId?: string) {
  const call = parseConfigPageScenarioCall(target, mainScenarioId)
  if (!call.scenarioIds.length && call.inputText !== undefined) throw new Error('静态页面未声明业务场景，不能配置 scenarioInputs')
  return call
}

export function buildConfigPageNavigationPath(nodeId: string, scenarioId?: string, target = ''): string {
  const query = new URLSearchParams()
  if (scenarioId) query.set('scenarioId', scenarioId)
  const call = readConfigPageScenarioCall(target, scenarioId)
  for (const id of call.additionalIds) query.append('additionalScenarioIds', id)
  if (call.inputText !== undefined) query.set('scenarioInputs', call.inputText)
  const parameters = query.toString()
  return `/__page/${encodeURIComponent(nodeId)}${parameters ? `?${parameters}` : ''}`
}
