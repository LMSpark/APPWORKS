/**
 * @module @spark-appworks/spark-app:router/system-page-identity/system-page-identity-resolver
 * 职责：匹配原生系统页的导航归属、执行范围和路由参数，解析本次调用组件。
 * 边界：入口来自宿主登记，切域期间不沿用旧身份，路由参数不授予业务权限。
 * AI用途：排查同路径多节点或伴随页时，核对显式查询条件、宿主节点和场景来源。
 */
import type { Component } from 'vue'
import { shallowRef, type Ref } from 'vue'
import {
  parseQuery,
  type LocationQuery,
  type RouteLocationNormalized,
  type RouteLocationNormalizedLoaded,
  type Router,
} from 'vue-router'

import { SYSTEM_PAGE_NAVIGATION_ID_QUERY, type RuntimeNavigationItem } from '../../navigation/runtime-navigation'
import { SystemPageIdentityPool, type SystemPageInstance } from './system-page-identity-pool'

/** 路由解析器用于区分公开、应用和平台入口的匹配范围。 */
export type SystemPageIdentityScope = 'public' | 'application' | 'platform'

/** 系统页匹配完成后的导航归属、页面组件和显式参数，保留蓝图与伴随页各自的场景身份。 */
export type SystemPageIdentityOwner = Readonly<{
  /** 限定页面登记所属的执行域。 */
  scope: SystemPageIdentityScope
  /** 页面在所属执行域内的路由路径。 */
  path: string
  /** 本次路由或页面实际所属的应用标识。 */
  projectId?: string
  /** 在所属蓝图或系统登记中定位入口节点。 */
  nodeId: string
  /** 应用壳展示入口或页面时使用的标题。 */
  title: string
  /** 定位本次调用关联的页面工具标识。 */
  pageId: string
  /** 向用户解释该入口的用途。 */
  description?: string
  /** 应用壳展示时使用的图标。 */
  icon?: string
  /** 用于确定入口如何消费正式权限结果。 */
  permissionMode?: RuntimeNavigationItem['permissionMode']
  /** 本次系统页调用显式携带的路由参数。 */
  explicitQuery: LocationQuery
  /** 标记原生页来自个人蓝图入口，禁止切回同名系统登记复用。 */
  blueprintEntry?: true
  /** 蓝图节点所关联的场景标识。 */
  blueprintScenarioId?: string
  /** 已登记的伴随页主场景。正式宿主节点及蓝图场景仍由授权导航确定。 */
  companionScenarioId?: string
  /** 该入口使用的原生页面组件。 */
  component: Component
}>

/** 宿主登记的实际导航节点与原生组件，附带路径、执行范围和可选伴随页主场景。 */
export type SystemPageIdentityOwnerInput = Readonly<{
  /** 限定页面登记所属的执行域。 */
  scope: SystemPageIdentityScope
  /** 页面在所属执行域内的路由路径。 */
  path: string
  /** 本次路由或页面实际所属的应用标识。 */
  projectId?: string
  /** 登记系统页身份所依据的导航节点。 */
  node: RuntimeNavigationItem
  /** 定位本次调用关联的页面工具标识。 */
  pageId: string
  /** 从已匹配的伴随页登记传入，供页面装配核对实际请求的主场景。 */
  companionScenarioId?: string
  /** 该入口使用的原生页面组件。 */
  component: Component
}>

type ResolvedIdentity = Readonly<{
  owner: SystemPageIdentityOwner | null
  error: string | null
}>

function readExplicitQuery(path: string): LocationQuery {
  const hashIndex = path.indexOf('#')
  const target = path.slice(0, hashIndex < 0 ? undefined : hashIndex)
  const queryIndex = target.indexOf('?')
  return queryIndex < 0 ? {} : parseQuery(target.slice(queryIndex + 1))
}

function sameQueryValue(left: LocationQuery[string] | undefined, right: LocationQuery[string]): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right)
      && left.length === right.length
      && left.every((value, index) => value === right[index])
  }
  return left === right
}

function explicitQueryMatches(owner: SystemPageIdentityOwner, query: LocationQuery): boolean {
  return Object.entries(owner.explicitQuery).every(([key, expected]) => (
    Object.prototype.hasOwnProperty.call(query, key)
    && query[key] !== undefined
    && sameQueryValue(query[key], expected)
  ))
}

function resolveOwner(
  candidates: readonly SystemPageIdentityOwner[],
  query: LocationQuery,
): ResolvedIdentity {
  const hasMarker = Object.prototype.hasOwnProperty.call(query, SYSTEM_PAGE_NAVIGATION_ID_QUERY)
  if (hasMarker) {
    const marker = query[SYSTEM_PAGE_NAVIGATION_ID_QUERY]
    if (typeof marker !== 'string' || marker.trim() === '') {
      return { owner: null, error: '页面身份标记无效，请从导航菜单重新选择。' }
    }
    const matches = candidates.filter(owner => owner.nodeId === marker)
    if (matches.length !== 1) return { owner: null, error: '页面身份标记未命中当前导航，请从导航菜单重新选择。' }
    const owner = matches[0]
    if (!owner) return { owner: null, error: '页面身份标记未命中当前导航，请从导航菜单重新选择。' }
    return explicitQueryMatches(owner, query)
      ? { owner, error: null }
      : { owner: null, error: '页面身份与显式目标参数冲突，请从导航菜单重新选择。' }
  }

  const scored = candidates.flatMap(owner => {
    const configuredEntries = Object.entries(owner.explicitQuery)
      .filter(([key]) => key !== SYSTEM_PAGE_NAVIGATION_ID_QUERY)
    if (!explicitQueryMatches(owner, query)) return []
    return [{ owner, score: configuredEntries.reduce((count, [, value]) => count + (Array.isArray(value) ? value.length : 1), 0) }]
  })
  if (scored.length === 0) return { owner: null, error: '当前路径没有可用的导航身份，请从导航菜单重新选择。' }
  const highestScore = Math.max(...scored.map(candidate => candidate.score))
  const winners = scored.filter(candidate => candidate.score === highestScore)
  return winners.length === 1
    ? { owner: winners[0]?.owner ?? null, error: null }
    : { owner: null, error: '当前路径对应多个导航项，请从导航菜单重新选择。' }
}

function applyResolvedOwner(route: RouteLocationNormalizedLoaded, result: ResolvedIdentity): void {
  if (result.owner === null) {
    route.meta['systemPageIdentityState'] = 'error'
    route.meta['systemPageIdentityError'] = result.error
    delete route.meta['nodeId']
    delete route.meta['title']
    delete route.meta['pageId']
    delete route.meta['description']
    delete route.meta['icon']
    delete route.meta['permissionMode']
    delete route.meta['blueprintEntry']
    delete route.meta['blueprintScenarioId']
    delete route.meta['companionScenarioId']
    return
  }
  route.meta['systemPageIdentityState'] = 'resolved'
  route.meta['systemPageIdentityError'] = null
  route.meta['nodeId'] = result.owner.nodeId
  route.meta['title'] = result.owner.title
  route.meta['pageId'] = result.owner.pageId
  route.meta['description'] = result.owner.description
  route.meta['icon'] = result.owner.icon
  route.meta['permissionMode'] = result.owner.permissionMode
  route.meta['blueprintEntry'] = result.owner.blueprintEntry
  route.meta['blueprintScenarioId'] = result.owner.blueprintScenarioId
  route.meta['companionScenarioId'] = result.owner.companionScenarioId
}

/** 每个 Router 独立维护系统页归属、切换锁和调用实例池，按当前路由选择唯一组件。 */
export class SystemPageIdentityResolver {
  static readonly #instances = new WeakMap<Router, SystemPageIdentityResolver>()

  #owners: readonly SystemPageIdentityOwner[] = []
  #revision = shallowRef(0)
  #pool = new SystemPageIdentityPool()
  #locked = false
  // 入口表可先就绪。原系统页只显示切换提示，直至路由确认、取消或失败。
  #switching = false
  #pendingOrigin: RouteLocationNormalized['redirectedFrom']
  #isProtectedNavigationCurrent: (scope: SystemPageIdentityScope) => boolean = () => true
  #router: Router

  /** 绑定路由器并注册导航确认前的身份解析，在执行范围切换期间阻止旧归属继续生效。 */
  private constructor(router: Router) {
    this.#router = router
    // 守卫重定向沿用同一来源。旧导航迟到的终态不得结束后一次切换。
    router.beforeEach(to => { this.#pendingOrigin = to.redirectedFrom ?? to })
    const settle = (to: RouteLocationNormalized): void => {
      if (this.#pendingOrigin !== (to.redirectedFrom ?? to)) return
      this.#pendingOrigin = undefined
      if (!this.#switching) return
      this.#switching = false
      this.#revision.value++
    }
    router.afterEach(settle)
    router.onError((_error, to) => settle(to))
    router.beforeResolve((to) => {
      if (to.meta['systemPageIdentityHost'] !== true) return
      if (this.#locked) {
        applyResolvedOwner(to, { owner: null, error: '应用范围正在切换，请等待新页面身份提交后重新选择。' })
        return
      }
      const scope = to.meta['systemPageIdentityScope']
      const path = to.meta['systemPageIdentityPath']
      if ((scope !== 'public' && scope !== 'application' && scope !== 'platform') || typeof path !== 'string') {
        applyResolvedOwner(to, { owner: null, error: '页面身份范围无效，请从导航菜单重新选择。' })
        return
      }
      if (scope !== 'public' && !this.#isProtectedNavigationCurrent(scope)) {
        applyResolvedOwner(to, {owner: null, error: '当前页面的登录或应用范围已失效，请重新选择。'})
        return
      }
      const routeProjectId = to.params['projectId']
      const candidates = this.#owners.filter(owner => (
        owner.scope === scope
        && owner.path === path
        && (scope !== 'application' || owner.projectId === undefined || typeof routeProjectId !== 'string' || owner.projectId === routeProjectId)
      ))
      applyResolvedOwner(to, resolveOwner(candidates, to.query))
    })
  }

  /** 路由器在装配时提供当前导航范围检查，页面宿主读取同一个受保护的实例池。 */
  static forRouter(router: Router, isProtectedNavigationCurrent?: (scope: SystemPageIdentityScope) => boolean): SystemPageIdentityResolver {
    let resolver = this.#instances.get(router)
    if (!resolver) {
      resolver = new SystemPageIdentityResolver(router)
      this.#instances.set(router, resolver)
    }
    if (isProtectedNavigationCurrent) resolver.#isProtectedNavigationCurrent = isProtectedNavigationCurrent
    return resolver
  }

  /** 按最新入口登记替换页面身份来源。 */
  replaceOwners(owners: readonly SystemPageIdentityOwner[]): void {
    const previousOwners = this.#owners
    this.#owners = owners
    this.#locked = false
    if (!this.#pendingOrigin) this.#switching = false
    this.#pool.reconcile(owners)
    const current = this.#router.currentRoute.value
    if (current.meta['systemPageIdentityHost'] === true) {
      const scope = current.meta['systemPageIdentityScope']
      const path = current.meta['systemPageIdentityPath']
      const nodeId = current.meta['nodeId']
      if (typeof scope === 'string' && typeof path === 'string' && typeof nodeId === 'string') {
        const previous = previousOwners.find(owner => owner.scope === scope && owner.path === path && owner.nodeId === nodeId)
        const candidate = this.#resolveExisting(current)
        const owner = candidate && previous && sameOwnerBinding(previous, candidate) ? candidate : null
        applyResolvedOwner(current, owner ? { owner, error: null } : { owner: null, error: '原页面身份已失效，请从导航菜单重新选择。' })
      } else {
        applyResolvedOwner(current, { owner: null, error: '原页面身份已失效，请从导航菜单重新选择。' })
      }
    }
    this.#revision.value++
  }

  /** 平台工作台独立停用时只撤销该范围，不解除正在切换应用的锁。 */
  retirePlatform(): void {
    if (!this.#locked) this.replaceOwners(this.#owners.filter(owner => owner.scope !== 'platform'))
  }

  /** 反映页面身份登记或实例变化的修订值。 */
  get revision(): Readonly<Ref<number>> { return this.#revision }

  /** 旧页面已释放，仍在等待入口登记或本次导航提交。只用于过渡提示，不授予页面访问权。 */
  get switching(): boolean { return this.#switching }

  /** 按匹配路由解析系统页面实例。 */
  getInstance(route: RouteLocationNormalizedLoaded): SystemPageInstance | undefined {
    if (this.#locked || route.meta['systemPageIdentityState'] !== 'resolved') return undefined
    const scope = route.meta['systemPageIdentityScope']
    const path = route.meta['systemPageIdentityPath']
    const nodeId = route.meta['nodeId']
    if ((scope !== 'application' && scope !== 'platform' && scope !== 'public') || typeof path !== 'string' || typeof nodeId !== 'string') return undefined
    if (scope !== 'public' && !this.#isProtectedNavigationCurrent(scope)) return undefined
    const owner = this.#resolveExisting(route)
    return owner ? this.#pool.get(route, owner) : undefined
  }

  /** 导航刷新可能新增同路径候选。只有当前参数仍唯一指向原节点才可继续使用。 */
  #resolveExisting(route: RouteLocationNormalizedLoaded): SystemPageIdentityOwner | undefined {
    const candidates = this.#owners.filter(owner => (
      owner.scope === route.meta['systemPageIdentityScope'] && owner.path === route.meta['systemPageIdentityPath']
      && (owner.scope !== 'application' || owner.projectId === undefined || route.params['projectId'] === owner.projectId)
    ))
    const { owner } = resolveOwner(candidates, route.query)
    return owner && owner.nodeId === route.meta['nodeId'] ? owner : undefined
  }

  /** 按实例标识查找系统页面。 */
  getInstanceById(instanceId: string): SystemPageInstance | undefined {
    return this.#locked ? undefined : this.#pool.getById(instanceId, this.#isProtectedNavigationCurrent)
  }

  /** 结束指定系统页面的调用。 */
  closeInstance(instanceId: string): void {
    if (this.#pool.close(instanceId)) this.#revision.value++
  }

  /** 主动切换应用前检查所有系统页的原owner状态；不影响强制失效。 */
  assertClean(instanceId?: string): void { this.#pool.assertClean(instanceId) }

  /** 释放当前解析器管理的系统页面。 */
  resetInstances(): void {
    this.#locked = true
    this.#switching = true
    this.#pool.reset()
    const current = this.#router.currentRoute.value
    if (current.meta['systemPageIdentityHost'] === true) {
      applyResolvedOwner(current, { owner: null, error: '应用范围已切换，请重新选择页面。' })
    }
    this.#revision.value++
  }

  /** 按登记节点与执行域构造页面身份。 */
  createOwner(input: SystemPageIdentityOwnerInput): SystemPageIdentityOwner {
    const explicitQuery = readExplicitQuery(input.node.path ?? input.path)
    if (Object.prototype.hasOwnProperty.call(explicitQuery, SYSTEM_PAGE_NAVIGATION_ID_QUERY)) {
      throw new Error(`系统页面目标使用保留身份参数：${input.node.id}`)
    }
    return {
      scope: input.scope,
      path: input.path,
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      nodeId: input.node.id,
      title: input.node.title,
      pageId: input.pageId,
      ...(input.node.description === undefined ? {} : { description: input.node.description }),
      ...(input.node.icon === undefined ? {} : { icon: input.node.icon }),
      ...(input.node.blueprintEntry ? {blueprintEntry:true} : {}),
      ...(input.node.permissionMode === undefined ? {} : { permissionMode: input.node.permissionMode }),
      explicitQuery,
      ...(input.node.blueprintScenarioId === undefined ? {} : { blueprintScenarioId: input.node.blueprintScenarioId }),
      ...(input.companionScenarioId === undefined ? {} : {companionScenarioId: input.companionScenarioId}),
      component: input.component,
    }
  }

  /** 解析系统页宿主使用的路由名称。 */
  hostRouteName(scope: SystemPageIdentityScope, path: string): string {
    return `spark-system-page-host:${scope}:${path}`
  }

  /** 取得当前系统页宿主的路由元数据。 */
  hostRouteMeta(scope: SystemPageIdentityScope, path: string): Record<string, unknown> {
    return {
      type: 'system-page',
      systemPageIdentityHost: true,
      systemPageIdentityScope: scope,
      systemPageIdentityPath: path,
    }
  }

  /** 按已登记的页面身份定位对应组件。 */
  resolveComponent(route: RouteLocationNormalizedLoaded): Component | undefined {
    return this.getInstance(route)?.view
  }
}

function sameOwnerBinding(left: SystemPageIdentityOwner, right: SystemPageIdentityOwner): boolean {
  return left.scope === right.scope && left.path === right.path && left.projectId === right.projectId
    && left.nodeId === right.nodeId && left.pageId === right.pageId && left.component === right.component
    && left.permissionMode === right.permissionMode && left.blueprintScenarioId === right.blueprintScenarioId
    && left.blueprintEntry === right.blueprintEntry
    && left.companionScenarioId === right.companionScenarioId
    && sameExplicitQuery(left.explicitQuery, right.explicitQuery)
}

function sameExplicitQuery(left: LocationQuery, right: LocationQuery): boolean {
  const leftKeys = Object.keys(left).sort()
  const rightKeys = Object.keys(right).sort()
  return leftKeys.length === rightKeys.length && leftKeys.every((key, index) => {
    const rightValue = right[key]
    return key === rightKeys[index] && rightValue !== undefined && sameQueryValue(left[key], rightValue)
  })
}
