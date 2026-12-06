/**
 * @module app:lowcode/application-access/lowcode-navigation
 * 职责：把正式蓝图记录与授权菜单装配为运行导航。
 * 边界：授权结果只经 DataView；导航不直接读取 wire。
 */
import type * as LowcodePlatform from '@/platform-adapters/api'
import { LOWCODE_APPLICATION_CATALOG_FORM_KEY } from '@/platform-adapters/api'
import type { RuntimeNavigation, RuntimeNavigationItem } from '@spark-appworks/spark-app'
import { NativePageRuntimeSession, SYSTEM_PAGE_NAVIGATION_ID_QUERY } from '@spark-appworks/spark-app'
import * as ProjectModel from '@spark-appworks/spark-project-model'
import { parseQuery } from 'vue-router'
import { matchesLegacyVueTarget, readVuePageTargetScope } from '@/registries/vue-page-registry'
import { buildConfigPageNavigationPath } from '@/platform-adapters/application-access/application-scope'
import { BLUEPRINT_NODE_FIELDS, projectBlueprintNodeRows, readSavedBlueprintNodeView } from '../project/blueprint-node-read'
import { loadLowcodeRuntimeScenario } from '../data-space/lowcode-data-space-runtime'
import { readLowcodeApplicationById, readLowcodeNavigationRootId } from './lowcode-application-catalog'
import { lowcodeApi } from '../lowcode-http'
import { isRootBlueprintParent, sortBlueprintRecords } from '../project/blueprint-record-tree'
import { isBlueprintNodeInMaintenance, matchesConfigPageGrant } from './blueprint-navigation-authorization'
import { readNavigationAuthorizationDataView } from '../resources/shared/navigation-authorization-resource'
import type { LowcodeNavigationAuthorizationEvidence, LowcodeNavigationAuthorizationItem, LowcodeNavigationTargetKind } from '../resources/shared/navigation-authorization-wire'
import { applicationDesignItems, lowcodeEnterpriseNavigation, withApplicationDesign } from './system-navigation'

/** 正式蓝图记录和后端授权证据，按节点身份投影宿主导航。 */
export type LowcodeRuntimeNavigationAssemblyInput = Readonly<{
  applicationName: string
  projectId: string
  navigationRootId: string
  records: readonly ProjectModel.ProjectBlueprintRecord[]
  authorization: LowcodeNavigationAuthorizationEvidence
}>

type RuntimeTargetProjection = Readonly<{
  targetKind: LowcodeNavigationTargetKind
  path?: string
  linkTarget?: 'new-tab'
}>

function flattenAuthorizationItems(
  items: readonly LowcodeNavigationAuthorizationItem[],
  target: Map<string, LowcodeNavigationAuthorizationItem>,
): void {
  for (const item of items) {
    target.set(item.id, item)
    flattenAuthorizationItems(item.children, target)
  }
}

function runtimeTargetProjection(
  record: ProjectModel.ProjectBlueprintRecord,
): RuntimeTargetProjection {
  const target = (record.navigation?.target ?? '')
  if (target.startsWith('cfg:')) {
    if (!ProjectModel.parseConfigToolPageId(target)) throw new Error(`蓝图节点 ${record.nodeId} 的配置工具目标无效：${target}`)
    return { targetKind: 'route', path: buildConfigPageNavigationPath(record.nodeId, record.dataSpace?.scenarioId, target) }
  }
  const targetKind: LowcodeNavigationTargetKind = !target
    ? 'empty'
    : target.startsWith('vue:')
      ? 'vue'
      : /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)
        ? 'external'
        : 'route'
  if (targetKind === 'vue') {
    const routeTarget = target.slice(4).replace(/^\/+/, '')
    const resource = routeTarget.replace(/[?#].*$/, '')
    if (!resource || resource.endsWith('.vue') || resource.includes('\\') || resource.includes('//')) {
      throw new Error(`蓝图节点 ${record.nodeId} 的 Vue 目标无效：${target}`)
    }
    return {
      targetKind,
      path: `/${routeTarget}`,
    }
  }
  if (targetKind === 'route') {
    const path = target
    return {
      targetKind,
      path: path.startsWith('/') ? path : `/${path}`,
    }
  }
  if (targetKind === 'external') return { targetKind, path: target, linkTarget: 'new-tab' }
  return { targetKind }
}

function buildRuntimeNavigationItem(
  record: ProjectModel.ProjectBlueprintRecord,
  childrenByParent: ReadonlyMap<string, readonly ProjectModel.ProjectBlueprintRecord[]>,
): RuntimeNavigationItem {
  const children = sortBlueprintRecords(childrenByParent.get(record.nodeId) ?? [])
    .map(child => buildRuntimeNavigationItem(child, childrenByParent))
  const target = runtimeTargetProjection(record)
  const navigationTarget = record.navigation?.target
  const configPage = navigationTarget?.startsWith('cfg:') === true
  const itemKind: RuntimeNavigationItem['itemKind'] = target.targetKind === 'vue'
    ? 'system-page'
    : children.length > 0 && !configPage
      ? 'module'
      : target.targetKind === 'external'
        ? 'link'
        : target.targetKind === 'empty'
          ? 'system-action'
          : 'page'
  return {
    id: record.nodeId,
    title: (record.navigation?.title ?? record.capability.name),
    description: (record.capability.description ?? ''),
    itemKind,
    ...(target.path === undefined ? {} : { path: target.path }),
    ...(record.dataSpace?.scenarioId === undefined ? {} : { blueprintScenarioId: record.dataSpace.scenarioId }),
    ...(configPage ? { tool: {
      projectId: record.projectId, pageId: ProjectModel.parseConfigToolPageId(navigationTarget),
    } } : {}),
    ...(target.linkTarget === undefined ? {} : { linkTarget: target.linkTarget }),
    ...(record.navigation?.icon === undefined ? {} : { icon: record.navigation.icon }),
    order: (record.navigation?.order ?? 0),
    disabled: isBlueprintNodeInMaintenance(record),
    children,
  }
}

function* runtimePages(items: readonly RuntimeNavigationItem[]): Iterable<RuntimeNavigationItem> {
  for (const item of items) {
    if (item.disabled) continue
    if ((item.itemKind === 'page' || item.itemKind === 'system-page') && item.path !== undefined) yield item
    yield* runtimePages(item.children ?? [])
  }
}

function systemPageLandingPath(item: RuntimeNavigationItem): string {
  const path = item.path
  if (path === undefined || item.itemKind !== 'system-page') return path ?? ''
  const hashIndex = path.indexOf('#')
  const routeTarget = path.slice(0, hashIndex < 0 ? undefined : hashIndex)
  const hash = path.slice(hashIndex < 0 ? path.length : hashIndex)
  const queryIndex = routeTarget.indexOf('?')
  const query = queryIndex < 0 ? {} : parseQuery(routeTarget.slice(queryIndex + 1))
  if (Object.prototype.hasOwnProperty.call(query, SYSTEM_PAGE_NAVIGATION_ID_QUERY)) {
    throw new Error(`系统页面 landing target 使用保留身份参数：${item.id}`)
  }
  const separator = queryIndex < 0 ? '?' : '&'
  return `${routeTarget}${separator}${encodeURIComponent(SYSTEM_PAGE_NAVIGATION_ID_QUERY)}=${encodeURIComponent(item.id)}${hash}`
}

export type BusinessHomeCandidate = Readonly<{nodeId: string; path: string}>
const businessHomeNodes = new WeakMap<RuntimeNavigation, readonly RuntimeNavigationItem[]>()

/** 同一份正式导航给应用落点和工作台提供当前登录人可打开的业务入口。 */
export function* readLowcodeBusinessHomeCandidates(navigation: RuntimeNavigation): Iterable<BusinessHomeCandidate> {
  for (const item of businessHomeNodes.get(navigation) ?? []) {
    yield {nodeId: item.id, path: systemPageLandingPath(item)}
  }
}

/** 将 lowcode 记录和后端授权证据直接装配为应用壳唯一运行导航合同。 */
export function assembleLowcodeRuntimeNavigation(
  input: LowcodeRuntimeNavigationAssemblyInput,
): RuntimeNavigation {
  const authorizationById = new Map<string, LowcodeNavigationAuthorizationItem>()
  flattenAuthorizationItems(input.authorization.items, authorizationById)
  const candidates = input.records.filter(record => {
    const grant = authorizationById.get(record.nodeId)
    if (!record.navigation?.publishInMenu || !grant) return false
    const target = record.navigation.target
    const pageScope = target === undefined ? undefined : readVuePageTargetScope(target)
    if (pageScope !== undefined && pageScope !== 'app') return false
    const scenarioId = record.dataSpace?.scenarioId
    const legacy = matchesLegacyVueTarget({target, projectId: record.projectId, nodeId: record.nodeId, scenarioId})
    if (legacy !== undefined) {
      return legacy && record.projectId === input.projectId
        && grant.targetKind === 'vue' && grant.target === target && grant.formKey === scenarioId
    }
    if (!target?.startsWith('cfg:')) return true
    return scenarioId !== undefined && matchesConfigPageGrant(grant, target, scenarioId)
  })
  const candidateIds = new Set(candidates.map(record => record.nodeId))
  const childrenByParent = new Map<string, ProjectModel.ProjectBlueprintRecord[]>()
  for (const record of candidates) {
    const siblings = childrenByParent.get(record.parentNodeId) ?? []
    siblings.push(record)
    childrenByParent.set(record.parentNodeId, siblings)
  }
  const businessChildren = sortBlueprintRecords(
    candidates.filter(record => !candidateIds.has(record.parentNodeId)),
  ).map(record => buildRuntimeNavigationItem(record, childrenByParent))
  return applicationNavigation(input, businessChildren)
}

/** 系统设计页来自正式页面登记；业务菜单必须由授权后的投影传入。 */
function applicationNavigation(
  input: Pick<LowcodeRuntimeNavigationAssemblyInput, 'applicationName' | 'projectId' | 'navigationRootId'>,
  businessChildren: readonly RuntimeNavigationItem[],
): RuntimeNavigation {
  const navigationItems = withApplicationDesign(businessChildren)
  const candidates = Array.from(runtimePages(businessChildren))
  const [home] = candidates.length === 0 ? runtimePages(applicationDesignItems(navigationItems)) : candidates
  const homePath = home && systemPageLandingPath(home)
  const navigation: RuntimeNavigation = {
    id: input.navigationRootId,
    projectId: input.projectId,
    title: input.applicationName,
    childPlacement: 'header',
    ...(homePath === undefined ? {} : { homePath }),
    items: navigationItems,
  }
  businessHomeNodes.set(navigation, candidates)
  return navigation
}

export async function readLowcodeRuntimeNavigation(projectId?: string): Promise<RuntimeNavigation> {
  const explicitProjectId = projectId?.trim()
  const activeContext = lowcodeApi.application.get()
  if (!explicitProjectId && activeContext === null) return lowcodeEnterpriseNavigation()
  const executionScope = lowcodeApi.readRequestScope()
  const executionScopeToken = executionScope.token
  const executionProjectId = executionScope.headers['X-AppId']
  if (!executionProjectId) throw new Error('SPARK_EXECUTION_SCOPE_REQUIRED: lowcode 启动导航缺少请求应用身份')
  const assertExecutionScope = (): void => {
    let currentScopeToken: string
    try {
      currentScopeToken = lowcodeApi.readRequestScope().token
    } catch {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: lowcode 导航读取期间执行身份或应用上下文已变化')
    }
    if (!lowcodeApi.session.isAuthenticated()
      || currentScopeToken !== executionScopeToken
      || lowcodeApi.readRequestScope().headers['X-AppId'] !== executionProjectId
      || lowcodeApi.application.get()?.navigationRootId !== activeContext?.navigationRootId) {
      throw new Error('SPARK_EXECUTION_SCOPE_STALE: lowcode 导航读取期间执行身份或应用上下文已变化')
    }
  }
  const readWithinExecutionScope = async <T>(request: Promise<T>): Promise<T> => {
    try {
      const result = await request
      assertExecutionScope()
      return result
    } catch (error) {
      assertExecutionScope()
      throw error
    }
  }
  let application: Pick<LowcodePlatform.LowcodeApplication, 'id' | 'name'>
  let navigationRootId: string
  try {
    if (explicitProjectId && activeContext?.application.id !== explicitProjectId) {
      application = await readWithinExecutionScope(readLowcodeApplicationById(explicitProjectId, assertExecutionScope))
      navigationRootId = await readWithinExecutionScope(readLowcodeNavigationRootId(application.id, assertExecutionScope))
      assertExecutionScope()
    } else if (activeContext !== null) {
      application = activeContext.application
      navigationRootId = activeContext.navigationRootId
    } else {
      throw new Error('缺少 lowcode 应用上下文')
    }
    const runtimeSession = new NativePageRuntimeSession()
    const runtime = runtimeSession.acquire({
      pageId: 'lowcode-runtime-navigation',
      scenarioIds: [LOWCODE_APPLICATION_CATALOG_FORM_KEY],
      mainScenarioId: LOWCODE_APPLICATION_CATALOG_FORM_KEY,
      targetId: application.id,
      loadScenario: scenarioId => {
        assertExecutionScope()
        return loadLowcodeRuntimeScenario({projectId: executionProjectId, scenarioId})
      },
    })
    try {
      await readWithinExecutionScope(runtime.load())
      assertExecutionScope()
      const dataSet = runtime.getDataSet(LOWCODE_APPLICATION_CATALOG_FORM_KEY)
      if (!dataSet) throw new Error('启动导航运行时缺少正式蓝图 DataSet')
      const view = await readWithinExecutionScope(readSavedBlueprintNodeView(dataSet, {
        projectId: application.id, assertCurrent: assertExecutionScope, fields: BLUEPRINT_NODE_FIELDS,
      }))
      const outputs = new Set(view.queryColumns.map(column => column.name))
      const records = projectBlueprintNodeRows({view, projectId: application.id, hasOutput: field => outputs.has(field)})
      const identity = {applicationName: application.name, projectId: application.id, navigationRootId}
      const root = records.find(record => record.nodeId === navigationRootId)
      // 新应用只有无目标的容器根和未发布节点时，尚无业务菜单可授权。
      // 缺少正式根、根本身有目标或有已发布子项仍走原授权查询，不将读取错误解释为空应用。
      const rootTarget = root?.source['NavigationUrl']
      const designOnly = root?.kind === 'module' && isRootBlueprintParent(root.parentNodeId)
        && typeof rootTarget === 'string' && rootTarget.trim() === '' && records.every(record => {
          if (record.nodeId === navigationRootId) return true
          // source 已由原查询权限过滤；只接受正式未发布值，缺字段或未知值不推断为空菜单。
          const flag = record.source['IsShowAtNav']
          return flag === false || flag === 0 || flag === '0'
        })
      assertExecutionScope()
      if (designOnly) return applicationNavigation(identity, [])
      const authorization = await readWithinExecutionScope(readNavigationAuthorizationDataView({applicationId: application.id,
        navigationRootId, assertCurrent: assertExecutionScope}))
      assertExecutionScope()
      return assembleLowcodeRuntimeNavigation({
        ...identity, records, authorization,
      })
    } finally {
      runtimeSession.dispose()
    }
  } catch (error) {
    assertExecutionScope()
    throw error
  }
}
