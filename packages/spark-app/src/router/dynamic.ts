/**
 * @module @spark-appworks/spark-app:router/dynamic
 * 职责：提供 spark-app 应用壳中的 dynamic 能力，连接路由、导航、认证、插件、页面 UI 或 AI 桥接。
 * 边界：负责应用层编排，不下沉实现底层数据模型，也不直接改写组件包的渲染协议。
 * AI用途：排查页面打开、导航状态、权限上下文或应用侧 AI 接线时，用本模块确认 app 层入口。
 */
/**
 * 动态路由注册器 - 支持 SPA 动态路由
 *
 * 动态路由属于应用引导层（spark-app），页面节点能力来自 spark-project-model。
 */

import { START_LOCATION, type Router, type RouteRecordRaw, type RouteLocationNormalizedLoaded } from 'vue-router'
import type { Component } from 'vue'
import type { Ref } from 'vue'
import {PlatformNavigationSession} from './platform-navigation-session'
import type {
  PageRuntime,
  PageFileReader,
} from '@spark-appworks/spark-project-model'
import type { DataSet } from '@spark-appworks/spark-data'
import { createLogger } from '../logger'
import { readProperty } from '@spark-appworks/spark-utils/internal'
import { CrossProjectRefPage, createCrossProjectRefRouteProps } from './cross-project-ref-page'
import { CROSS_PROJECT_REF_HOST_ROUTE_NAME, resolveCrossProjectRefUrl } from './cross-project-ref-route'
import { ExternalLinkFramePage } from './external-link-frame-page'
import { InvalidSystemPage } from './invalid-system-page'
import SystemPageRouteHost from './system-page-identity/system-page-route-host.vue'
import {
  SystemPageIdentityResolver,
  type SystemPageIdentityOwner,
  type SystemPageIdentityScope,
} from './system-page-identity/system-page-identity-resolver'
import type { SystemPageInstance } from './system-page-identity/system-page-identity-pool'
import { normalizeNavRuntimePath, resolveNavNodeRuntimeTarget } from '../navigation/runtime-target'
import type { RuntimeNavigation, RuntimeNavigationItem } from '../navigation/runtime-navigation'
import { PageRuntimePool, type PageRuntimePoolOptions, type RuntimeScenarioLoadCommand } from './page-runtime-pool'
import {verifyPublishedDelivery,type PublishedDelivery} from './published-delivery'

function isUnauthorizedError(error: unknown): boolean {
  return readProperty(error, 'status') === 401
    || readProperty(readProperty(error, 'response'), 'status') === 401
}

const routerLogger = createLogger('DynamicRouter')
export { CROSS_PROJECT_REF_HOST_ROUTE_NAME } from './cross-project-ref-route'
export type { RuntimeScenarioLoadCommand } from './page-runtime-pool'

/** 动态路由消费的系统页实例投影，按独立实例名缓存组件，关闭前读取原实例的未保存状态。 */
type SystemPageInstanceView = Pick<SystemPageInstance, 'instanceId' | 'componentName' | 'view' | 'isDirty'>

/** 宿主确认的应用及执行代次。scopeKey 不含凭据，且在同一身份续期时保持稳定。 */
type NavigationExecutionScope = Readonly<{
  /** 本次路由或页面实际所属的应用标识。 */ projectId: string;
  /** 区分导航加载与缓存所属的执行域。 */ scopeKey: string
}>

function sameNavigationScope(left: NavigationExecutionScope | undefined, right: NavigationExecutionScope | undefined): boolean {
  if (left === undefined || right === undefined) return false
  return left.projectId === right.projectId && left.scopeKey === right.scopeKey
}

function shouldLogDynamicRouteDetails(): boolean {
  if (typeof globalThis === 'undefined') return false
  const flag = readProperty(globalThis, '__SPARK_DEBUG_DYNAMIC_ROUTER__')
  return flag === true
}

/**
 * 动态路由注册选项
 */
export type DynamicRouterOptions = Pick<PageRuntimePoolOptions,
  'readPageFiles' | 'resolvePagePublication' | 'resolvePageNavigationReceipt' | 'preparePageCall' | 'createPublishedHost'> & {
  /** Vue Router 实例 */
  router: Router
  /** 工具三文件读取器，缺省时打开配置页会明确失败。 */
  readPageFile?: PageFileReader

  /**
   * 动态页面组件（必需）
   * 用于渲染配置化页面
   *
   * @example
   * ```typescript
   * import { PageRenderer } from '@spark-appworks/spark-component'
   * const options = { router, pageComponent: PageRenderer }
   * ```
   */
  pageComponent: Component

  /**
   * system-page 路径 → Vue 组件映射。
   * 导航节点 nodeKind='system-page' 时，使用此映射解析组件。
   */
  componentMap?: Record<string, Component>

  /**
   * 没有导航节点的系统页。只借用宿主路径上的节点身份，不把其它节点算作自己的身份。
   */
  systemPageIdentityCompanions?: readonly SystemPageIdentityCompanion[]

  /**
   * 应用路径前缀（如 '/apps/:projectId'）。
   * 设置后，config 页面路由自动加此前缀，使业务路由统一在应用 URL 下。
   * system-page 路由不受影响（DB 中已含完整路径）。
   */
  applicationPathPrefix?: string

  /**
   * 导航数据加载函数 — 导航树作为路由的唯一来源。
   *
   * 已认证时 `registerRoutes()` 使用此函数加载远程导航树并派生路由。
   * 返回的 ProjectBlueprintTreeData 对象同时用于 UI 渲染（侧栏/顶栏菜单）。
   * 正式菜单入口明确拒绝时，错误的 deniedNavigationProjectId 指明被拒的原应用。
   */
  loadNavigation?: (() => Promise<RuntimeNavigation>) | undefined

  /**
   * 平台工作台导航加载函数。
   *
   * 返回的节点 path 仍保持相对形态（如 /features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page），
   * 注册路由时统一映射到 platformPathPrefix 下（默认 /platform）。
   */
  loadPlatformNavigation?: (() => Promise<RuntimeNavigation>) | undefined

  /** 平台工作台路由前缀（默认 /platform）。 */
  platformPathPrefix?: string | undefined

  /** 宿主提供的平台入口开关。停用时不再提供已登记的平台页面。 */
  isPlatformNavigationEnabled?: (() => boolean) | undefined

  /**
   * 登录前本地导航树 — 未认证时使用的静态导航数据。
   *
   * 当 `registerRoutes()` 在未登录状态调用时（无法调用 loadNavigation），
   * 使用此本地导航树注册路由（如 / 和 /login）。
   * 登录后 `refreshRoutes()` 会用远程导航树替换。
   */
  preAuthNavTree?: RuntimeNavigation | undefined

  /**
   * 认证状态检查回调。
   *
   * `registerRoutes()` 在运行时通过此回调判断当前状态：
   * - 已登录 → 使用 `loadNavigation` 加载远程导航树
   * - 未登录 → 使用 `preAuthNavTree` 本地导航树
   */
  isAuthenticated?: (() => boolean) | undefined

  /** 证明当前执行域。只有与已提交作用域一致时，刷新失败才保留原页面。 */
  readNavigationScope?: (() => NavigationExecutionScope | undefined) | undefined
  /** 刷新前捕获宿主导航意图。仅当原应用的正式菜单明确拒绝并已释放实例时调用。 */
  captureDeniedNavigationRecovery?: () => ((projectId: string) => Promise<void>) | undefined

  /**
   * 场景 DataSet 装载器：由 PageRuntime 按显式调用场景逐个装配。
   * 后端提供正式定义，场景 pagedata.json 只提供视图与级联配置。
   */
  loadScenario?: (command: RuntimeScenarioLoadCommand) => Promise<DataSet>
}

/** 伴随页借用宿主路径上的导航节点，自身路径单独注册为系统页宿主。 */
export type SystemPageIdentityCompanion = Readonly<{
  /** 页面在所属执行域内的路由路径。 */ path: string
  /** 伴随页所依附的宿主路径。 */ hostPath: string
  /** 已登记的伴随页业务主场景；省略时消费原宿主已解析的正式场景。 */
  scenarioId?: string
}>

/** 当前切换的正式目标，供动态路由登记后交还原导航守卫提交。 */
type DynamicRouteSelection = Readonly<{
  /** 本次授权导航树必须属于的应用或无应用目录身份。 */
  projectId: string
  /** 核对原切换仍有效，失效时禁止登记或回退到公开导航。 */
  assertCurrent: () => void
}>

type RouteRegistrationOptions = {
  skipApplicationPrefix?: boolean
  routePathPrefix?: string
  routeNamePrefix?: string
  systemPageScope?: SystemPageIdentityScope
  systemPageProjectId?: string
  systemPageOwners?: SystemPageIdentityOwner[]
}

/**
 * 动态路由管理器
 */
export class DynamicRouter {
  private router: Router
  private pageComponent: Component
  private registeredRoutes: Set<string> = new Set()
  /** path → Component 映射（system-page 路由使用） */
  private staticComponentMap: Map<string, Component> = new Map()
  private identityCompanions: readonly SystemPageIdentityCompanion[] = []
  /** 应用路径前缀（如 '/apps/:projectId'），config 路由自动加此前缀 */
  private applicationPathPrefix: string
  /** applicationPathPrefix 的实体路径匹配（如 '^/apps/[^/]+'） */
  private applicationPathRegex: RegExp | null
  /** 导航数据加载函数（提供后从导航树派生路由） */
  private _loadNavigation: (() => Promise<RuntimeNavigation>) | undefined
  /** 平台工作台导航数据加载函数 */
  private _loadPlatformNavigation: (() => Promise<RuntimeNavigation>) | undefined
  private platformPathPrefix: string
  private _isPlatformNavigationEnabled: () => boolean
  /** 登录前本地导航树 */
  private _preAuthNavTree: RuntimeNavigation | null = null
  private _appNavTree: RuntimeNavigation | null = null
  private readonly platform: PlatformNavigationSession
  /** 认证状态检查回调 */
  private _isAuthenticated: () => boolean
  private readonly readNavigationScope: DynamicRouterOptions['readNavigationScope']
  private readonly captureDeniedNavigationRecovery: DynamicRouterOptions['captureDeniedNavigationRecovery']
  private committedNavigationScope: NavigationExecutionScope | undefined
  /** 已加载的导航树（UI 侧栏/顶栏共享此数据） */
  private _navTree: RuntimeNavigation | null = null
  /** ProjectBlueprintTreeNodeData → 注册路由路径追踪（弱引用，导航树刷新后自动 GC） */
  private _navRouteMap = new WeakMap<RuntimeNavigationItem, string>()
  private readonly runtimePool: PageRuntimePool
  private readonly systemPages: SystemPageIdentityResolver
  private registrationGeneration = 0

    /** 绑定宿主路由和导航装载器，按应用路径前缀解析页面。缺少页面渲染组件时抛错。 */
constructor(options: DynamicRouterOptions) {
    this.router = options.router
    this.systemPages = SystemPageIdentityResolver.forRouter(options.router, scope =>
      this.isNavigationScopeCurrent(this.committedNavigationScope)
      && (scope !== 'platform' || this.platform.current() !== null))

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- pageComponent 结构可缺失
    if (options.pageComponent === undefined || options.pageComponent === null) {
      throw new Error('DynamicRouter: pageComponent 是必需的，请提供有效的 Vue 组件')
    }

    this.pageComponent = options.pageComponent
    this.applicationPathPrefix = options.applicationPathPrefix ?? ''
    this.applicationPathRegex = this.applicationPathPrefix
      ? this.createApplicationPathRegex(this.applicationPathPrefix)
      : null

    // 导航加载函数（统一数据源）
    this._loadNavigation = options.loadNavigation
    this._loadPlatformNavigation = options.loadPlatformNavigation
    this.platformPathPrefix = normalizeNavRuntimePath(options.platformPathPrefix ?? '/platform')
    this._isPlatformNavigationEnabled = options.isPlatformNavigationEnabled ?? (() => false)
    this.platform = new PlatformNavigationSession(this._isPlatformNavigationEnabled, tree => {
      if (this._navTree === tree) this._navTree = null
      this.systemPages.retirePlatform()
    })
    this._preAuthNavTree = options.preAuthNavTree ?? null
    this._isAuthenticated = options.isAuthenticated ?? (() => true)
    this.readNavigationScope = options.readNavigationScope
    this.captureDeniedNavigationRecovery = options.captureDeniedNavigationRecovery

    // 构建 path → Component 映射
    if (options.componentMap) {
      for (const [path, comp] of Object.entries(options.componentMap)) {
        this.staticComponentMap.set(normalizeNavRuntimePath(path), comp)
      }
    }
    this.identityCompanions = this.readIdentityCompanions(options.systemPageIdentityCompanions)

    // 初始化页面实例池
    this.runtimePool = new PageRuntimePool({
      pageComponent: options.pageComponent,
      readPageFile: options.readPageFile,
      ...(options.readPageFiles ? {readPageFiles: options.readPageFiles} : {}),
      ...(options.resolvePagePublication ? {resolvePagePublication: options.resolvePagePublication} : {}),
      ...(options.resolvePageNavigationReceipt ? {resolvePageNavigationReceipt: options.resolvePageNavigationReceipt} : {}),
      ...(options.createPublishedHost ? {createPublishedHost: options.createPublishedHost} : {}),
      ...(options.preparePageCall ? {preparePageCall: options.preparePageCall} : {}),
      loadScenario: options.loadScenario,
      readNavTree: () => this._navTree,
      readApplicationNavTree: () => { this.assertPageScope(); return this._appNavTree },
      readCurrentRoute: () => { this.assertPageScope(); return this.router.currentRoute.value },
      refreshRoutes: () => this.refreshRoutes(),
    })
  }

  /** 导航刷新前，已持有的调用也不得在新会话读取旧页面。 */
  private assertPageScope(): void {
    if (!this.isNavigationScopeCurrent(this.committedNavigationScope)) throw Error('PAGE_RUNTIME_STALE: 页面所属登录或应用范围已失效')
  }
  /** 按当前路由查找已建立的页面运行实例。 */ getPageRuntime(route: RouteLocationNormalizedLoaded): PageRuntime | undefined {
    return this.isNavigationScopeCurrent(this.committedNavigationScope) ? this.runtimePool.getPageRuntime(route) : undefined
  }
  /** 在自动导航提交前装配此发布页，供同一次路由提交接收。 */ preparePageRuntime(route: RouteLocationNormalizedLoaded, assertPendingRoute: () => void) {
    return this.runtimePool.preparePageRuntime(route, assertPendingRoute)
  }

  /** 跟踪系统页身份集合变化的只读修订号。 */ get systemPageRevision(): Readonly<Ref<number>> { return this.systemPages.revision }

  /** 按路由解析当前系统页实例。 */ getSystemPageInstance(route: RouteLocationNormalizedLoaded): SystemPageInstanceView | undefined {
    return this.systemPages.getInstance(route)
  }

  /** 按调用标识查找已开启的系统页面。 */ getSystemPageInstanceById(instanceId: string): SystemPageInstanceView | undefined {
    return this.systemPages.getInstanceById(instanceId)
  }

  /** 标签操作仅复核候选系统页，其他实例的未结操作仍由各自的页面持有。 */
  assertSystemPageClean(instanceId: string): void {
    this.systemPages.assertClean(instanceId)
  }

  /** 按实例标识关闭指定系统页。 */ closeSystemPageInstance(instanceId: string): void {
    this.systemPages.closeInstance(instanceId)
  }

  /** 释放当前执行域内的系统页实例。 */ resetSystemPageInstances(): void {
    this.registrationGeneration += 1
    this.systemPages.resetInstances()
  }

  /** 取得承载该路由运行实例的视图组件。 */ getPageRuntimeView(route: RouteLocationNormalizedLoaded): Component | undefined {
    return this.isNavigationScopeCurrent(this.committedNavigationScope) ? this.runtimePool.getPageRuntimeView(route) : undefined
  }

  /** 列出当前持有的页面运行组件名称。 */ getPageRuntimeNames(): string[] {
    return this.isNavigationScopeCurrent(this.committedNavigationScope) ? this.runtimePool.getPageRuntimeNames() : []
  }

  /** 按调用标识查找独立页面实例。 */ getPageRuntimeById(instanceId: string): PageRuntime | undefined {
    return this.isNavigationScopeCurrent(this.committedNavigationScope) ? this.runtimePool.getPageRuntimeById(instanceId) : undefined
  }

  /** 关闭指定页面调用并释放相关资源。 */ closePageRuntime(instanceId: string): void {
    this.runtimePool.closePageRuntime(instanceId)
  }

  /** 离开执行域前检查是否存在未保存的页面内容。 */ assertPageRuntimesClean(): void {
    this.runtimePool.assertPageRuntimesClean()
    this.systemPages.assertClean()
  }

  /** 释放应用壳持有的页面运行实例。 */ disposePageRuntimes(): void {
    this.runtimePool.disposePageRuntimes()
  }
  /** 单独核对刚交付的版本，保留当前路由和已开的实例。 */
  verifyPublishedDelivery(input:PublishedDelivery) {
    return verifyPublishedDelivery(this.router,this,input)
  }
  /** 只核对当前正式调用，返回当次发布提示的可证结果。 */
  checkPublishedPageConfiguration(route: RouteLocationNormalizedLoaded, pageId: string) {
    if (!this.isNavigationScopeCurrent(this.committedNavigationScope)) return Promise.resolve(undefined)
    return this.runtimePool.checkPublishedPageConfiguration(route, pageId)
  }

  private createApplicationPathRegex(prefix: string): RegExp {
    const escaped = prefix
      .split('/')
      .filter(Boolean)
      .map(segment => segment.startsWith(':') ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('/')
    return new RegExp(`^/${escaped}(?=/|$)`)
  }

  private addApplicationPrefix(path: string): string {
    const normalizedPath = normalizeNavRuntimePath(path)
    if (!this.applicationPathPrefix) return normalizedPath
    if (normalizedPath.startsWith(this.applicationPathPrefix)) return normalizedPath
    if (this.applicationPathRegex?.test(normalizedPath)) return normalizedPath
    const prefixParams = new Set([...this.applicationPathPrefix.matchAll(/:([A-Za-z0-9_]+)/g)].map(match => match[1]))
    const scopedPath = normalizedPath.replace(/:([A-Za-z0-9_]+)/g, (segment, name: string) =>
      prefixParams.has(name) ? `:business${name[0]?.toUpperCase() ?? ''}${name.slice(1)}` : segment)
    return normalizeNavRuntimePath(`${this.applicationPathPrefix}${scopedPath}`)
  }

  private addRoutePathPrefix(prefix: string, path: string): string {
    const normalizedPrefix = normalizeNavRuntimePath(prefix)
    const normalizedPath = normalizeNavRuntimePath(path)
    if (normalizedPath === '/') return normalizedPrefix
    if (normalizedPath.startsWith(`${normalizedPrefix}/`) || normalizedPath === normalizedPrefix) {
      return normalizedPath
    }
    return normalizeNavRuntimePath(`${normalizedPrefix}${normalizedPath}`)
  }

  private isCurrentPlatformRoute(): boolean {
    const currentPath = normalizeNavRuntimePath(this.router.currentRoute.value.path || (typeof window !== 'undefined' ? window.location.pathname : '/'))
    return currentPath === this.platformPathPrefix || currentPath.startsWith(`${this.platformPathPrefix}/`)
  }

  private registerCrossProjectRefHostRoute(skipApplicationPrefix = false): void {
    if (skipApplicationPrefix) return

    const routePath = this.addApplicationPrefix('/__ref/:refNodeId')
    const existing = this.router.getRoutes().find(route => route.name === CROSS_PROJECT_REF_HOST_ROUTE_NAME)
    const existingDefaultProps = readProperty(existing?.props, 'default')
    if (existing?.meta['crossProjectRefHost'] === true && typeof existingDefaultProps === 'function') {
      this.registeredRoutes.add(routePath)
      return
    }
    if (existing?.name !== undefined) {
      this.router.removeRoute(existing.name)
      this.registeredRoutes.delete(existing.path)
      if (shouldLogDynamicRouteDetails()) {
        routerLogger.debug('移除旧跨项目引用 host 路由', {
          path: existing.path,
          previousType: existing.meta['type'],
        })
      }
    }

    this.router.addRoute({
      path: routePath,
      name: CROSS_PROJECT_REF_HOST_ROUTE_NAME,
      component: CrossProjectRefPage,
      props: createCrossProjectRefRouteProps(),
      meta: {
        type: 'cross-project-ref',
        crossProjectRefHost: true,
      },
    })
    this.registeredRoutes.add(routePath)
  }

  /** 注册所有路由（从导航树派生） */
  async registerRoutes(): Promise<void> {
    routerLogger.info('开始注册动态路由')
    await this.loadAndCommitRoutes(false)
  }

  private isCurrentRouteManaged():boolean{
    return this.router.currentRoute.value.matched.some(record=>this.registeredRoutes.has(record.path))
  }

  private async rematchCommittedCurrentRoute(currentWasManaged:boolean): Promise<void> {
    if(currentWasManaged)return
    const current=this.router.currentRoute.value
    if(current===START_LOCATION||current.meta['systemPageIdentityState']==='error')return
    const resolved=this.router.resolve(current.fullPath)
    const managed=resolved.matched.some(record=>this.registeredRoutes.has(record.path))
    const sameRecords=current.matched.length===resolved.matched.length
      &&current.matched.every((record,index)=>record===resolved.matched[index])
    if(managed&&!sameRecords)await this.router.replace(current.fullPath)
  }

  private activeNavigationScope(): NavigationExecutionScope | undefined {
    return this._isAuthenticated() ? this.readNavigationScope?.() : undefined
  }

  private isNavigationScopeCurrent(scope: NavigationExecutionScope | undefined): boolean {
    return this.readNavigationScope === undefined || sameNavigationScope(scope, this.activeNavigationScope())
  }

  private async publishPublicNavigation(): Promise<void> {
    const currentWasManaged = this.isCurrentRouteManaged()
    this.commitNavigation(null, null, this._preAuthNavTree)
    this.committedNavigationScope = undefined
    if (this.readNavigationScope !== undefined) this.runtimePool.invalidatePageRuntimes()
    await this.rematchCommittedCurrentRoute(currentWasManaged)
  }

  private async loadAndCommitRoutes(refresh: boolean, selection?: DynamicRouteSelection): Promise<void> {
    selection?.assertCurrent()
    const generation = ++this.registrationGeneration
    const assertSelectionCurrent = (): void => selection?.assertCurrent()
    const authenticated = this._isAuthenticated()
    if (!authenticated || !this._loadNavigation) {
      if (selection !== undefined) throw new Error('应用导航需要有效的登录和导航读取器')
      if (this._preAuthNavTree || this.readNavigationScope) await this.publishPublicNavigation()
      routerLogger.info('动态路由注册完成', { count: this.registeredRoutes.size })
      return
    }

    const scope = this.activeNavigationScope()
    const scoped = this.readNavigationScope !== undefined
    const recoverDeniedNavigation = refresh && selection === undefined && sameNavigationScope(scope, this.committedNavigationScope)
      ? this.captureDeniedNavigationRecovery?.() : undefined
    const stage = {readingApplicationMenus: false}
    const verifyScope = (): void => {
      if (!this.isNavigationScopeCurrent(scope)) throw new Error('导航读取所属的登录或应用范围已失效')
    }
    try {
      if (scoped && selection === undefined && this.committedNavigationScope !== undefined
        && !sameNavigationScope(this.committedNavigationScope, scope)) {
        await this.publishPublicNavigation()
        if (generation !== this.registrationGeneration) return
      }
      verifyScope()
      stage.readingApplicationMenus = true
      const appNavTree = await this._loadNavigation()
      stage.readingApplicationMenus = false
      assertSelectionCurrent()
      if (generation !== this.registrationGeneration) return
      verifyScope()
      const expectedProjectId = selection?.projectId ?? scope?.projectId
      if (expectedProjectId !== undefined && appNavTree.projectId !== expectedProjectId) {
        throw new Error('正式导航和应用选择的归属不一致')
      }
      let platformNavTree: RuntimeNavigation | null = null
      if (this._loadPlatformNavigation && this._isPlatformNavigationEnabled()) {
        platformNavTree = await this.platform.read(this._loadPlatformNavigation)
      }
      assertSelectionCurrent()
      if (generation !== this.registrationGeneration) return
      verifyScope()
      const currentWasManaged = this.isCurrentRouteManaged()
      if (this.committedNavigationScope !== undefined && !sameNavigationScope(this.committedNavigationScope, scope)) {
        this.systemPages.resetInstances()
        this.runtimePool.invalidatePageRuntimes()
      }
      // 平台入口可独立于应用范围失效，异步返回的菜单不能恢复已停用的路由。
      if (platformNavTree !== null && !this._isPlatformNavigationEnabled()) platformNavTree = null
      this.commitNavigation(appNavTree, platformNavTree, null)
      this.committedNavigationScope = scope
      if (selection === undefined) await this.rematchCommittedCurrentRoute(currentWasManaged)
    } catch (error: unknown) {
      assertSelectionCurrent()
      const latest = generation === this.registrationGeneration
      if (latest && selection === undefined) {
        if (scoped) {
          const denied = stage.readingApplicationMenus && scope !== undefined && readProperty(error, 'deniedNavigationProjectId') === scope.projectId
          if (denied || !this.isNavigationScopeCurrent(this.committedNavigationScope)) await this.publishPublicNavigation()
          if (denied && recoverDeniedNavigation && generation === this.registrationGeneration && this.isNavigationScopeCurrent(scope)) {
            try {await recoverDeniedNavigation(scope.projectId)} catch (recovery) {
              throw new AggregateError([error, recovery], '当前应用的正式导航入口不可用，且无法打开企业应用目录')
            }
          }
        } else if (this._preAuthNavTree !== null && (isUnauthorizedError(error) || refresh)) {
          await this.publishPublicNavigation()
          if (isUnauthorizedError(error)) return
        }
      }
      if (latest) {
        routerLogger.error('路由注册失败', { error: String(error) })
      }
      throw error
    }

    routerLogger.info('动态路由注册完成', { count: this.registeredRoutes.size })
  }

  private readIdentityCompanions(companions: readonly SystemPageIdentityCompanion[] | undefined): readonly SystemPageIdentityCompanion[] {
    if (companions === undefined) return []
    const seen = new Set<string>()
    return companions.map(companion => {
      const path = this.requireCompanionPath(companion.path, '伴随页')
      const hostPath = this.requireCompanionPath(companion.hostPath, '伴随页宿主')
      if (path === hostPath) throw new Error(`伴随页不能把自身当作宿主：${path}`)
      if (seen.has(path)) throw new Error(`伴随页路径重复：${path}`)
      seen.add(path)
      if (!this.staticComponentMap.has(path)) throw new Error(`伴随页缺少组件：${path}`)
      if (!this.staticComponentMap.has(hostPath)) throw new Error(`伴随页宿主缺少组件：${hostPath}`)
      const scenarioId = companion.scenarioId?.trim()
      if (scenarioId === '') throw new Error(`伴随页主场景无效：${path}`)
      return {path, hostPath, ...(scenarioId === undefined ? {} : {scenarioId})}
    })
  }

  private requireCompanionPath(path: string, label: string): string {
    const normalized = normalizeNavRuntimePath(path.split(/[?#]/, 1)[0] ?? '')
    if (normalized === '/' || path.includes('?') || path.includes('#')) throw new Error(`${label}路径无效：${path}`)
    return normalized
  }

  private findIdentityHostNodes(items: readonly RuntimeNavigationItem[], hostPath: string, matches: RuntimeNavigationItem[] = []): RuntimeNavigationItem[] {
    for (const item of items) {
      if (item.disabled) continue
      const target = resolveNavNodeRuntimeTarget(item)
      if (target.kind === 'route' && target.routeKind === 'page') {
        const relativePath = normalizeNavRuntimePath(target.path.split(/[?#]/, 1)[0] ?? '')
        if (relativePath === hostPath && this.staticComponentMap.has(relativePath)) matches.push(item)
      }
      if (item.children?.length) this.findIdentityHostNodes(item.children, hostPath, matches)
    }
    return matches
  }

  private registerIdentityCompanions(tree: RuntimeNavigation, owners: SystemPageIdentityOwner[]): void {
    for (const companion of this.identityCompanions) {
      const component = this.staticComponentMap.get(companion.path)
      if (component === undefined) throw new Error(`伴随页缺少组件：${companion.path}`)
      const routePath = this.addApplicationPrefix(companion.path)
      if (this.registeredRoutes.has(routePath)) throw new Error(`伴随页路径已被导航占用：${routePath}`)
      const hosts = this.findIdentityHostNodes(tree.items, companion.hostPath)
      const seenIds = new Set<string>()
      for (const node of hosts) {
        if (seenIds.has(node.id)) throw new Error(`伴随页宿主节点重复：${node.id}`)
        seenIds.add(node.id)
        owners.push(this.systemPages.createOwner({
          scope: 'application',
          path: routePath,
          ...(tree.projectId === undefined ? {} : {projectId: tree.projectId}),
          node,
          pageId: companion.path,
          ...(companion.scenarioId === undefined ? {} : {companionScenarioId: companion.scenarioId}),
          component,
        }))
      }
      this.router.addRoute({
        path: routePath,
        name: this.systemPages.hostRouteName('application', routePath),
        component: SystemPageRouteHost,
        meta: this.systemPages.hostRouteMeta('application', routePath),
      })
      this.registeredRoutes.add(routePath)
    }
  }

  private mapNavigationRoutePath(relativePath: string, options: RouteRegistrationOptions): string {
    return options.routePathPrefix !== undefined
      ? this.addRoutePathPrefix(options.routePathPrefix, relativePath)
      : options.skipApplicationPrefix === true
        ? relativePath
        : this.addApplicationPrefix(relativePath)
  }

  private commitNavigation(appNavTree: RuntimeNavigation | null, platformNavTree: RuntimeNavigation | null, publicNavTree: RuntimeNavigation | null): void {
    const previousRoutes = new Set(this.registeredRoutes)
    const previousAppNavTree = this._appNavTree
    const previousNavTree = this._navTree
    const previousNavRouteMap = this._navRouteMap
    const previousRouteSnapshots = this.snapshotManagedRoutes(previousRoutes)
    const nextSystemPageOwners: SystemPageIdentityOwner[] = []
    try {
      this.registeredRoutes.clear()
      this._appNavTree = appNavTree
      this._navTree = publicNavTree ?? (this.isCurrentPlatformRoute() ? platformNavTree : appNavTree)
      this._navRouteMap = new WeakMap()

      if (publicNavTree !== null) {
        this.registerRoutesFromNav(publicNavTree.items, { skipApplicationPrefix: true, routeNamePrefix: 'public',
          systemPageScope: 'public', systemPageOwners: nextSystemPageOwners })
      } else {
        if (appNavTree !== null) {
          this.registerRoutesFromNav(appNavTree.items, {
            systemPageScope: 'application',
            ...(appNavTree.projectId === undefined ? {} : { systemPageProjectId: appNavTree.projectId }),
            systemPageOwners: nextSystemPageOwners,
          })
          this.registerIdentityCompanions(appNavTree, nextSystemPageOwners)
          routerLogger.info('运行导航路由注册完成', { nodeCount: appNavTree.items.length })
        }
        if (platformNavTree !== null) {
          this.registerRoutesFromNav(platformNavTree.items, {
            routePathPrefix: this.platformPathPrefix,
            routeNamePrefix: 'platform',
            systemPageScope: 'platform',
            systemPageOwners: nextSystemPageOwners,
          })
          routerLogger.info('平台导航树路由注册完成', {
            nodeCount: platformNavTree.items.length,
            prefix: this.platformPathPrefix,
          })
        }
      }

      for (const path of previousRoutes) {
        if (this.registeredRoutes.has(path)) continue
        const route = this.router.getRoutes().find(item => item.path === path)
        if (route?.name !== undefined) this.router.removeRoute(route.name)
      }
      this.systemPages.replaceOwners(nextSystemPageOwners)
      this.platform.commit(platformNavTree)
      if (publicNavTree === null && appNavTree !== null) this.runtimePool.acceptApplicationNavigation(appNavTree)
    } catch (error: unknown) {
      const affectedRoutes = new Set([...previousRoutes, ...this.registeredRoutes])
      for (const path of affectedRoutes) {
        const route = this.router.getRoutes().find(item => item.path === path)
        if (route?.name !== undefined) this.router.removeRoute(route.name)
      }
      for (const route of previousRouteSnapshots) this.router.addRoute(route)
      this.registeredRoutes.clear()
      for (const path of previousRoutes) this.registeredRoutes.add(path)
      this._appNavTree = previousAppNavTree
      this._navTree = previousNavTree
      this._navRouteMap = previousNavRouteMap
      throw error
    }
  }

  private snapshotManagedRoutes(paths: Set<string>): RouteRecordRaw[] {
    const snapshots: RouteRecordRaw[] = []
    for (const path of paths) {
      const route = this.router.getRoutes().find(item => item.path === path)
      if (!route) continue
      if (route.name === undefined || route.components === undefined || route.components === null) {
        throw new Error(`无法快照受管路由 ${path}`)
      }
      snapshots.push({ path: route.path, name: route.name, components: route.components, props: route.props, meta: route.meta })
    }
    return snapshots
  }

  /**
   * 从导航节点树递归注册路由
   * - nodeKind='link' + linkTarget='iframe' → 内嵌 iframe 路由（path 为外部 URL）
   * - nodeKind='link' + linkTarget='new-tab' → 不注册路由（点击时 window.open）
   * - nodeKind='system-action' → 不注册路由（动作按钮，由 AppHeader 处理）
   * - nodeKind='system-page' 或路径命中 componentMap → 静态组件路由
   * - 其他页面类节点 → pageComponent (PageRenderer)
   * @param options 路由注册作用域；public 跳过应用前缀，platform 使用 /platform 前缀
   */
  private registerRoutesFromNav(nodes: RuntimeNavigationItem[], options: RouteRegistrationOptions = {}): void {
    const skipApplicationPrefix = options.skipApplicationPrefix === true
    const routePathPrefix = options.routePathPrefix
    this.registerCrossProjectRefHostRoute(skipApplicationPrefix || routePathPrefix !== undefined)
    if (!skipApplicationPrefix && routePathPrefix === undefined) {
      const toolPath = this.addApplicationPrefix('/__tool/:pageId')
      if (!this.registeredRoutes.has(toolPath)) {
        this.router.addRoute({ path: toolPath, name: 'spark-page-tool-call', component: this.pageComponent,
          props: resolvedRoute => ({ pageRuntime: this.getPageRuntime(resolvedRoute), routeSnapshot: resolvedRoute }),
          meta: { type: 'config-page', title: '页面工具', programmaticTool: true } })
        this.registeredRoutes.add(toolPath)
      }
    }

    for (const node of nodes) {
      if (node.disabled) continue
      const target = resolveNavNodeRuntimeTarget(node)

      // external / action / container 节点不注册路由；hidden 只控制菜单可见性。
      if (target.kind !== 'route') {
        // 仍然递归子节点
        if (node.children?.length) {
          this.registerRoutesFromNav(node.children, options)
        }
        continue
      }

      const rawNodePath = target.path
      const isIframeNode = target.routeKind === 'external-link'
      const isCrossProjectRefNode = target.routeKind === 'cross-project-ref'
      const crossProjectRefUrl = isCrossProjectRefNode ? resolveCrossProjectRefUrl(node, this.applicationPathPrefix) : null
      const nodePath = typeof node.path === 'string' ? node.path.trim() : ''
      const relativePath = normalizeNavRuntimePath(rawNodePath.split(/[?#]/, 1)[0] ?? '')
      // 缺少工具目标的配置节点只让该节点显示错误页，不推断路径，也不拖垮整棵应用导航。
      const untargetedConfigPage = node.itemKind === 'page' && node.tool === undefined
      const component = untargetedConfigPage ? undefined : this.staticComponentMap.get(relativePath)
      const useStaticComponent = target.routeKind === 'page' && (node.itemKind === 'system-page' || component !== undefined)
      const pageId = node.tool?.pageId ?? node.id
      // 平台级路由（preAuth）不加前缀，应用导航树路由统一加应用前缀
      const routePath = this.mapNavigationRoutePath(relativePath, options)
      const isIdentityHost = target.routeKind === 'page' && component !== undefined
      if (isIdentityHost) {
        if (options.systemPageScope === undefined || options.systemPageOwners === undefined) {
          throw new Error('system-page host 缺少导航身份作用域')
        }
        options.systemPageOwners.push(this.systemPages.createOwner({
          scope: options.systemPageScope,
          path: routePath,
          ...(options.systemPageProjectId === undefined ? {} : { projectId: options.systemPageProjectId }),
          node,
          pageId,
          component,
        }))
      }
      const routeName = isIdentityHost && options.systemPageScope !== undefined
        ? this.systemPages.hostRouteName(options.systemPageScope, routePath)
        : options.routeNamePrefix !== undefined
        ? `nav-${options.routeNamePrefix}-${node.id}`
        : `nav-${node.id}`
      const expectedRouteType = isIframeNode
        ? 'external-link'
        : isCrossProjectRefNode
          ? 'cross-project-ref'
          : useStaticComponent && component !== undefined
            ? 'system-page'
            : node.itemKind === 'system-page'
              ? 'invalid-system-page'
              : untargetedConfigPage
                ? 'invalid-config-page'
                : 'config-page'

      if (!this.registeredRoutes.has(routePath)) {
        const staleRoute = this.router.getRoutes().find(route => route.path === routePath)
        if (
          staleRoute?.name !== undefined &&
          (staleRoute.meta['type'] !== expectedRouteType || staleRoute.name !== routeName)
        ) {
          this.router.removeRoute(staleRoute.name)
          if (shouldLogDynamicRouteDetails()) {
            routerLogger.debug(`移除同路径旧类型路由: ${routePath}`, {
              previousName: staleRoute.name,
              previousType: staleRoute.meta['type'],
              nextName: routeName,
              nextType: expectedRouteType,
            })
          }
        }
      }

      if (this.registeredRoutes.has(routePath)) {
        const existingRoute = this.router.getRoutes().find(route => route.path === routePath)
        const existingRouteName = existingRoute?.name
        const existingRouteType = existingRoute?.meta['type']
        const shouldReplaceWithCrossProjectRef =
          isCrossProjectRefNode &&
          existingRouteName !== undefined &&
          existingRouteType !== 'cross-project-ref'

        if (shouldReplaceWithCrossProjectRef) {
          this.router.removeRoute(existingRouteName)
          this.registeredRoutes.delete(routePath)
          if (shouldLogDynamicRouteDetails()) {
            routerLogger.debug(`跨项目引用路由覆盖同路径普通路由: ${routePath}`)
          }
        } else {
          if (shouldLogDynamicRouteDetails()) {
            routerLogger.debug(`路由已注册，跳过: ${routePath}`)
          }
          if (node.children?.length) {
            this.registerRoutesFromNav(node.children, options)
          }
          continue
        }
      }

      if (isIframeNode || isCrossProjectRefNode) {
        const linkUrl = isIframeNode
          ? nodePath
          : crossProjectRefUrl
        if (isIframeNode && linkUrl === '') {
          if (node.children?.length) {
            this.registerRoutesFromNav(node.children, options)
          }
          continue
        }
        const route: RouteRecordRaw = isCrossProjectRefNode
          ? {
              path: routePath,
              name: routeName,
              component: CrossProjectRefPage,
              props: createCrossProjectRefRouteProps(),
              meta: {
                type: 'cross-project-ref',
                pageId,
                title: node.title,
                ...(node.description !== undefined && { description: node.description }),
                refPath: node.refPath,
                nodeId: node.id,
                ...(node.refProjectId !== undefined && { refProjectId: node.refProjectId }),
                ...(node.icon !== undefined && { icon: node.icon }),
                ...(node.permissionMode !== undefined && { permissionMode: node.permissionMode }),
              },
            }
          : {
              path: routePath,
              name: routeName,
              component: ExternalLinkFramePage,
              meta: {
                type: 'external-link',
                pageId,
                title: node.title,
                ...(node.description !== undefined && { description: node.description }),
                linkUrl,
                ...(node.icon !== undefined && { icon: node.icon }),
                ...(node.permissionMode !== undefined && { permissionMode: node.permissionMode }),
              },
            }
        this.router.addRoute(route)
        this.registeredRoutes.add(routePath)
        if (shouldLogDynamicRouteDetails()) {
          routerLogger.debug(`${isCrossProjectRefNode ? '跨项目引用' : '链接 iframe'} 路由已注册(nav): ${routePath}`)
        }
      } else if (useStaticComponent && component !== undefined) {
          const route = isIdentityHost && options.systemPageScope !== undefined
            ? {
                path: routePath,
                name: routeName,
                component: SystemPageRouteHost,
                meta: this.systemPages.hostRouteMeta(options.systemPageScope, routePath),
              }
            : {
                path: routePath,
                name: routeName,
                component,
                meta: {
                  type: 'system-page',
                  pageId,
                  title: node.title,
                  ...(node.description !== undefined && { description: node.description }),
                  ...(node.icon !== undefined && { icon: node.icon }),
                  ...(node.permissionMode !== undefined && { permissionMode: node.permissionMode }),
                },
              }
          this.router.addRoute(route)
          this.registeredRoutes.add(routePath)
          if (shouldLogDynamicRouteDetails()) {
            routerLogger.debug(`Vue 组件路由已注册(nav): ${routePath}`)
          }
      } else if (node.itemKind === 'system-page') {
        routerLogger.warn('system-page 节点未在 componentMap / Vue 页面注册表中声明，使用显式错误页', {
          path: node.path,
          nodeId: node.id,
          pageId,
        })
        const route: RouteRecordRaw = {
          path: routePath,
          name: routeName,
          component: InvalidSystemPage,
          meta: {
            type: 'invalid-system-page',
            pageId,
            title: node.title,
            ...(node.description !== undefined && { description: node.description }),
            ...(node.icon !== undefined && { icon: node.icon }),
            ...(node.permissionMode !== undefined && { permissionMode: node.permissionMode }),
          },
        }
        this.router.addRoute(route)
        this.registeredRoutes.add(routePath)
        if (shouldLogDynamicRouteDetails()) {
          routerLogger.debug(`无效 system-page 路由已注册(nav): ${routePath}`, { pageId })
        }
      } else if (untargetedConfigPage) {
        routerLogger.warn('配置节点缺少明确工具目标，使用显式错误页', { path: rawNodePath, nodeId: node.id })
        this.router.addRoute({
          path: routePath,
          name: routeName,
          component: InvalidSystemPage,
          meta: {
            type: 'invalid-config-page',
            pageId,
            nodeId: node.id,
            title: node.title,
            ...(node.icon !== undefined && { icon: node.icon }),
            ...(node.permissionMode !== undefined && { permissionMode: node.permissionMode }),
          },
        })
        this.registeredRoutes.add(routePath)
      } else {
        // config 页面 → PageRenderer
        const route: RouteRecordRaw = {
          path: routePath,
          name: routeName,
          component: this.pageComponent,
          props: resolvedRoute => ({ pageRuntime: this.getPageRuntime(resolvedRoute), routeSnapshot: resolvedRoute }),
          meta: {
            type: 'config-page',
            pageId,
            tool: node.tool,
            nodeId: node.id,
            title: node.title,
            ...(node.blueprintScenarioId !== undefined && { blueprintScenarioId: node.blueprintScenarioId }),
            ...(node.description !== undefined && { description: node.description }),
            ...(node.icon !== undefined && { icon: node.icon }),
            ...(node.permissionMode !== undefined && { permissionMode: node.permissionMode }),
          },
        }
        this.router.addRoute(route)
        this.registeredRoutes.add(routePath)
        if (shouldLogDynamicRouteDetails()) {
          routerLogger.debug(`配置页面路由已注册(nav): ${routePath}`, { pageId })
        }
      }

      // WeakMap 追踪：导航节点 → 路由路径
      this._navRouteMap.set(node, routePath)

      // 递归子节点
      if (node.children?.length) {
        this.registerRoutesFromNav(node.children, options)
      }
    }
  }

  /** 移除路由 */
  removeRoute(name: string): void {
    const route = this.router.getRoutes().find(r => r.name === name)
    if (route) this.registeredRoutes.delete(route.path)
    this.router.removeRoute(name)
    if (shouldLogDynamicRouteDetails()) {
      routerLogger.debug('路由已移除', { name })
    }
  }

  /** 刷新路由。应用切换由调用者验明当前意图并负责最终路由提交。 */
  async refreshRoutes(selection?: DynamicRouteSelection): Promise<RuntimeNavigation | null> {
    routerLogger.info('刷新动态路由')
    await this.loadAndCommitRoutes(true, selection)
    routerLogger.info('路由刷新完成')
    return this._navTree
  }

  /** 获取已加载的导航树（导航模式下可用） */
  getNavTree(): RuntimeNavigation | null {
    if (!this.isNavigationScopeCurrent(this.committedNavigationScope)) return this._preAuthNavTree
    this._navTree = this.isCurrentPlatformRoute() ? this.platform.current() : this._appNavTree ?? this._preAuthNavTree
    return this._navTree
  }

  /** 获取已提交的应用导航树；不随当前路由切换到平台导航，供跨工作台的应用归属判断。 */
  getApplicationNavTree(): RuntimeNavigation | null {
    return this.isNavigationScopeCurrent(this.committedNavigationScope) ? this._appNavTree : null
  }

  /** 获取已注册路由列表 */
  getRegisteredRoutes(): string[] {
    return Array.from(this.registeredRoutes)
  }
}

/** 创建动态路由管理器 */
export function createDynamicRouter(options: DynamicRouterOptions): DynamicRouter {
  return new DynamicRouter(options)
}
