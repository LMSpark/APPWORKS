/**
 * @module app:lowcode/project/project-shell
 * 职责：App 层项目壳——committed ProjectWorkspace 缓存、项目蓝图工作区单例、运行菜单同步、项目切换 inject。
 * 边界：不进入 spark-project-model 内核；蓝图 编辑宿主与 committed 投影分离。
 * AI用途：切换项目、同步运行菜单或获取 committed ProjectWorkspace 单例时，用本模块定位壳层服务。
 */
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import type { RuntimeNavigation } from '@spark-appworks/spark-app'
import type { LowcodeApplicationSelectionReceipt } from '@/platform-adapters/api'
import { ProjectWorkspace } from '@spark-appworks/spark-project-model'
import { getDynamicRouter, getNavTree, refreshRoutes } from '@spark-appworks/spark-app'
import { lowcodeApi, readLowcodePrincipal } from '@/platform-adapters/lowcode-http'
import { createLowcodeProjectGateways } from '@/platform-adapters/project/project-gateways'
import { APPLICATION_CATALOG_PROJECT_ID, parseApplicationPathScope, stripApplicationPath } from '@/platform-adapters/application-access/application-scope'
import {loadLowcodeScenarioDefinitions} from '@/platform-adapters/data-space/runtime'

/** 确认路由已提交到目标应用的一条有效页面记录，供应用目录和登录落点确认导航结果。 */
export function isCommittedApplicationPage(route: RouteLocationNormalizedLoaded, projectId: string): boolean {
  return projectId !== APPLICATION_CATALOG_PROJECT_ID && readLowcodePrincipal()?.applicationId === projectId
    && matchesCommittedPage(route, projectId)
}

/** 目录有独立导航树，当前人须处于无业务应用的执行域。 */
export function isCommittedCatalogPage(route: RouteLocationNormalizedLoaded): boolean {
  return readLowcodePrincipal()?.applicationId === null && matchesCommittedPage(route, APPLICATION_CATALOG_PROJECT_ID)
}

function matchesCommittedPage(route: RouteLocationNormalizedLoaded, projectId: string): boolean {
  return getDynamicRouter()?.getApplicationNavTree()?.projectId === projectId
    && parseApplicationPathScope(route.path)?.projectId === projectId
    && stripApplicationPath(route.path).replace(/\//g, '') !== ''
    && route.matched.length > 0
    && route.meta['type'] !== 'invalid-config-page'
    && route.meta['type'] !== 'invalid-system-page'
    && route.meta['systemPageIdentityState'] !== 'error'
}

// --- project-workspace ---

/** 应用壳按项目 ID 定位当前工作区所用的范围，供项目切换与已提交的蓝图读取使用。 */
export type ProjectWorkspaceScope = {
  /** 应用 ID，标识 ProjectWorkspace 绑定的应用；未提供时回退到用户当前应用或 homepage。 */
  projectId: string
}

/** 项目工作区调用可传入的部分作用域字段。 */
type ProjectApiScope = Partial<ProjectWorkspaceScope>

const projectWorkspaces = new Map<string, ProjectWorkspace>()
const projectBlueprintWorkspaces = new Map<string, ProjectWorkspace>()
let workspaceSession: string | undefined

function resolveProjectScope(scope?: Partial<ProjectApiScope>): ProjectWorkspaceScope {
  const principal = readLowcodePrincipal()
  const scopedProjectId = scope?.projectId?.trim()
  const projectId = scopedProjectId && scopedProjectId.length > 0
    ? scopedProjectId
    : (principal?.applicationId ?? APPLICATION_CATALOG_PROJECT_ID)
  return { projectId }
}

function createScopedProjectWorkspace(scope: ProjectWorkspaceScope): ProjectWorkspace {
  const workspace = new ProjectWorkspace({
    projectId: scope.projectId,
    ...createLowcodeProjectGateways(scope.projectId),
    scenarioDefinitions: (owner, scenarioId, assertCurrent) => {
      const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
      return loadLowcodeScenarioDefinitions(owner, scenarioId, () => {
        assertCurrent()
        if (!authenticationIsCurrent()) throw new Error('SPARK_EXECUTION_SCOPE_STALE: 场景定义的认证操作已失效')
      })
    },
  })
  workspace.project.replaceProjectInfo({
    projectId: scope.projectId,
  })
  return workspace
}

function getScopedProjectWorkspace(cache: Map<string, ProjectWorkspace>, scope?: string | ProjectApiScope): ProjectWorkspace {
  const session = lowcodeApi.readAuthenticatedRequestScope().token
  if (workspaceSession !== session) {
    resetAppProjectWorkspace()
    workspaceSession = session
  }
  const resolvedScope = typeof scope === 'string'
    ? resolveProjectScope({ projectId: scope })
    : resolveProjectScope(scope)
  let workspace = cache.get(resolvedScope.projectId)
  if (workspace === undefined) {
    workspace = createScopedProjectWorkspace(resolvedScope)
    cache.set(resolvedScope.projectId, workspace)
  }
  return workspace
}

export function getAppProjectWorkspace(scope?: string | Partial<ProjectApiScope>): ProjectWorkspace {
  return getScopedProjectWorkspace(projectWorkspaces, scope)
}

export function getAppProjectBlueprintWorkspace(
  scope?: string | Partial<ProjectApiScope>,
): ProjectWorkspace {
  return getScopedProjectWorkspace(projectBlueprintWorkspaces, scope)
}

export function resetAppProjectWorkspace(): void {
  for (const workspace of new Set([...projectWorkspaces.values(), ...projectBlueprintWorkspaces.values()])) workspace.dispose()
  projectWorkspaces.clear()
  projectBlueprintWorkspaces.clear()
  workspaceSession = undefined
}

// --- navigation-sync ---

/** 接收应用壳当前运行导航树的回调，清除导航时接收 null。 */
export type ShellNavRootListener = (navData: RuntimeNavigation | null) => void

let shellNavRootListener: ShellNavRootListener | null = null

/** App.vue 注册：将已提交导航写入 _navRoot（驱动 useNavigation）。 */
export function registerShellNavRootListener(listener: ShellNavRootListener): () => void {
  shellNavRootListener = listener
  return () => {
    if (shellNavRootListener === listener) {
      shellNavRootListener = null
    }
  }
}

function applyShellNavRoot(navData: RuntimeNavigation | null): void {
  shellNavRootListener?.(navData)
}

/** 将后端授权后的运行导航同步到应用壳，不写入项目蓝图工作区。 */
export function syncCommittedNavigation(navData: RuntimeNavigation | null): void {
  applyShellNavRoot(navData)
}

/** 从路由缓存读取已提交导航并同步（无 HTTP）。 */
export function syncCommittedNavigationFromRouter(): void {
  syncCommittedNavigation(getNavTree())
}

/**
 * 刷新后端授权运行菜单（单次 HTTP GET）并同步应用壳。
 */
export async function reloadAndSyncNavigation(
  receipt?: LowcodeApplicationSelectionReceipt,
): Promise<RuntimeNavigation | null> {
  receipt?.assertCurrent()
  let navTree: RuntimeNavigation | null
  try {
    navTree = await refreshRoutes()
  } catch (error: unknown) {
    receipt?.assertCurrent()
    syncCommittedNavigationFromRouter()
    throw error
  }
  receipt?.assertCurrent()
  syncCommittedNavigation(navTree)
  return navTree
}
