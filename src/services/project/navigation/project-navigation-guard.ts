/**
 * @module app:services/project/navigation/project-navigation-guard
 * 职责：协调应用访问、默认落点、导航提交与失败恢复。
 * 边界：路由仅用于寻址，入口许可取自当前登录人的正式查询。
 * AI用途：核对直链、默认应用与切域时如何保留已提交路由。
 */
import { getDynamicRouter, getNavHomePath, SYSTEM_PAGE_NAVIGATION_ID_QUERY, type RuntimeNavigation } from '@spark-appworks/spark-app'
import { isNavigationFailure, NavigationFailureType, START_LOCATION, type NavigationFailure, type RouteLocationNormalized, type NavigationGuardReturn, type RouteLocationPathRaw, type RouteLocationRaw, type Router } from 'vue-router'
import { hasLowcodeSession, lowcodeApi, readLowcodePrincipal } from '@/platform-adapters/lowcode-http'
import { activateLowcodeApplication, enterLowcodeApplicationCatalog } from '@/platform-adapters/application-access/lowcode-application-entry'
import { getDefaultApplicationStatusIssue, STOPPED_APPLICATION_STATUS } from '@/platform-adapters/application-access/lowcode-application-catalog'
import type { BusinessHomeCandidate } from '@/platform-adapters/application-access/lowcode-navigation'
import {
  APPLICATION_CATALOG_PROJECT_ID,
  buildApplicationPath,
  buildApplicationRootPath,
  parseApplicationPathScope,
  resolveExecutionProjectId,
  stripApplicationPath,
} from '@/platform-adapters/application-access/application-scope'
import { recoverCommittedHistoryEntry } from '@/services/application-entry/application-history-recovery'

/**
 * 导航守卫解析目标、检查当前路由和执行跳转所需的路由能力。
 * @property afterEach 登记路由切换完成后的处理。
 * @property currentRoute 读取当前已匹配的路由快照。
 * @property onError 登记导航异常处理。
 * @property options 路由实例装配时采用的配置。
 * @property push 打开目标路由并保留当前历史项。
 * @property replace 用目标路由替换当前历史项。
 * @property resolve 按路由配置解析目标地址。
 */
type NavigationRouter = Pick<Router, 'resolve' | 'options' | 'push' | 'replace' | 'currentRoute' | 'afterEach' | 'onError'>
/**
 * 进入默认落点时使用的当前路由读取与替换入口。
 * @property currentRoute 读取当前已匹配的路由快照。
 * @property replace 用目标路由替换当前历史项。
 */
type DefaultLandingRouter = Pick<NavigationRouter, 'replace' | 'currentRoute'>

/** 导航守卫使用的路由、公共入口、启动条件和恢复回调。 */
type ProjectNavigationGuardOptions = {
  /** 在当前路由注册表解析恢复目标，确认其仍有实际匹配记录。 */
  router: NavigationRouter
  /** 允许以公开页面方式进入的路径集合。 */
  publicPaths: ReadonlySet<string>
  /** 公开执行域的首页路径。 */
  publicHomePath: string
  /** 检查目标是否属于平台工作区。 */
  isPlatformWorkspacePath: (path: string) => boolean
  /** 损坏的启动会话已清除，首次进入根地址或受保护地址时直接显示登录。 */
  requiresStartupLogin?: boolean
  /** 按当前应用和用户入口读取首页候选。 */
  readBusinessHomeCandidates?: (navigation: RuntimeNavigation) => Iterable<BusinessHomeCandidate>
  /** 由仍有效的切换报告原始失败，供界面展示恢复原因。 */
  reportRecovery: (cause: unknown) => void
}

type DynamicRouter = NonNullable<ReturnType<typeof getDynamicRouter>>
type NavigationLocation = { location: RouteLocationRaw; assertCurrent: () => void; recovery?: { cause: unknown } }

type NavigationIntent = {
  signal: AbortSignal
  replaceHistoryEntry: boolean
  businessHomeOnly: boolean
  isCurrent: () => boolean
  assertCurrent: () => void
}
/** 恢复应用目录时保留已经确认的目录上下文及原切换失败。 */
type CatalogRecoveryInput = Readonly<{
  dynamic: DynamicRouter
  intent: NavigationIntent
  failures: [unknown, ...unknown[]]
  catalogCurrent?: (() => void) | undefined
}>
/** 跳转前再次检查企业配置的默认应用是否仍有效的函数。 */
type VerifyConfiguredDefault = () => void | Promise<void>
/** 打开个人业务首页时，由来源提供当前性检查和异步关系复核，应用选择提交前再次确认来源仍有效。 */
type RelationSource = Readonly<{
  /** 核对引用来源与当前执行域仍然一致。 */
  assertSourceCurrent: () => void;
  /** 按原关系身份核实入口引用。 */
  verifyRelation: () => Promise<void>
}>
type ProjectSelectionIntent = Readonly<{signal?: AbortSignal; verifyRelation?: RelationSource['verifyRelation']; verifyConfiguredDefault?: VerifyConfiguredDefault; assertCurrent(): void}>
/** 按目标应用标识及当前调用条件确定首页的参数。 */
type ApplicationHomeOptions = Readonly<{
  /** 定位本次业务所属的应用，不能替代认证租户。 */
  projectId: string
} & (
  ({
    /** 以新增历史项的方式进入应用首页。 */
    mode: 'push'; businessHomeOnly: true} & RelationSource) | {
    /** 以新增历史项的方式进入应用首页。 */
    mode: 'push'; businessHomeOnly: false; assertSourceCurrent: () => void} | {
    /** 以新增历史项的方式进入应用首页。 */
    mode: 'replace'; verifyConfiguredDefault: VerifyConfiguredDefault}
)>

const catalogHome = buildApplicationPath({ projectId: APPLICATION_CATALOG_PROJECT_ID }, '/app-list')
const defaultHomeIntentQuery = '_defaultHomeIntent'
const installedGuards = new WeakMap<DefaultLandingRouter, ProjectNavigationGuard>()
type PreparedRuntime = Exclude<Awaited<ReturnType<DynamicRouter['preparePageRuntime']>>, {unavailable: Error}>
type PreparedDefaultHome = {
  runtime?: PreparedRuntime
  fullPath: string
  assertCurrent: (route: RouteLocationNormalized) => void
  intent: NavigationIntent
  committedRoute?: RouteLocationNormalized
}
type DefaultHomeIntent = {
  mode: 'push' | 'replace'
  businessHomeOnly: boolean
  path: string
  token: string
  from: RouteLocationNormalized
  submission: RouteLocationPathRaw
  authenticationIsCurrent: () => boolean
  assertSourceCurrent?: () => void
  verifyRelation?: RelationSource['verifyRelation']
  verifyConfiguredDefault?: VerifyConfiguredDefault
  origin?: RouteLocationNormalized
  home?: PreparedDefaultHome
  recovery?: Promise<void>
}
type RouteSubmission = Readonly<{ generation: number; source: RouteLocationNormalized }>
type ExternalRouteSubmission = RouteSubmission & {recovery?: Promise<void>}
type HistoryTraversal = Readonly<{generation: number; target: string; delta: number}>
type PreparedApplicationSelection = RouteSubmission & Readonly<{
  origin: NonNullable<RouteLocationNormalized['redirectedFrom']>
  authenticationIsCurrent: () => boolean
  traversal: HistoryTraversal | undefined
}>
type FailedRoute = Readonly<{cause: unknown; replace: NavigationRouter['replace']}>

/** 自配置读取开始，有后发导航时旧登录落点失效。 */
export function captureEnterpriseLandingNavigation(router: DefaultLandingRouter, phase: 'reading' | 'catalog-replace' = 'reading'): () => boolean {
  const guard = installedGuards.get(router)
  if (!guard) throw new Error('默认应用导航缺少正式路由守卫')
  return guard.captureSubmission(phase)
}

/** 仅登录落点可注册一次自动首页跳转，实际导航仍走已安装的项目守卫。 */
export function replaceEnterpriseDefaultApplication(
  router: DefaultLandingRouter, projectId: string, verifyConfiguredDefault: VerifyConfiguredDefault,
): ReturnType<Router['replace']> {
  const guard = installedGuards.get(router)
  if (!guard) throw new Error('默认应用导航缺少正式路由守卫')
  return guard.navigateApplicationHome({projectId, mode:'replace', verifyConfiguredDefault})
}

/** 目录原行在实际提交项目会话前仍须有效，落点沿目标应用的登记首页。 */
export function pushApplicationHome(router: NavigationRouter, projectId: string, assertSourceCurrent: () => void): ReturnType<Router['push']> {
  const guard = installedGuards.get(router)
  if (!guard) throw new Error('应用入口缺少正式路由守卫')
  return guard.navigateApplicationHome({projectId, mode:'push', businessHomeOnly:false, assertSourceCurrent})
}

/** 显式打开个人业务首页。来源读取证明仅在应用选择提交前使用。 */
export function pushApplicationBusinessHome(router: NavigationRouter, projectId: string, source: RelationSource): ReturnType<Router['push']> {
  const guard = installedGuards.get(router)
  if (!guard) throw new Error('应用入口缺少正式路由守卫')
  return guard.navigateApplicationHome({projectId, mode:'push', businessHomeOnly:true, assertSourceCurrent: source.assertSourceCurrent, verifyRelation: source.verifyRelation})
}

/** 协调企业会话、应用入口与页面切换，保留已提交路由供失败恢复。 */
export class ProjectNavigationGuard {
  private activeNavigation: AbortController | null = null
  private resolvingNavigation: RouteSubmission | undefined
  private submissionInstalled = false
  private externalSubmission = 0
  private pendingExternalSubmission: ExternalRouteSubmission | undefined
  private defaultHomeIntent: DefaultHomeIntent | undefined
  private traversal: HistoryTraversal | undefined
  private selectedApplication: PreparedApplicationSelection | undefined
  private historyRecovery: Promise<void> | undefined
  private failureRecoveryController: AbortController | undefined
  private readonly deniedApplicationRoutes = new WeakSet<RouteLocationNormalized>()
  private readonly prepared = new WeakMap<RouteLocationNormalized, NavigationLocation & { isCurrent: () => boolean }>()

  /** 接入当前路由器及登录、目标解析和失败恢复策略。 */
  public constructor(private readonly options: ProjectNavigationGuardOptions) {}

  /**
   * 在途切换再次提交当前历史条目时，于 Vue Router 的重复判定前用 replace 重入守卫。
   * 提交保持到路由器完成守卫、重定向和挂载前的决议。空闲的同址提交仍沿路由器的重复语义。
   */
  public installRouteSubmission(): void {
    if (this.submissionInstalled) return
    this.submissionInstalled = true
    const router = this.options.router
    installedGuards.set(router, this)
    const originalPush = router.push.bind(router)
    const originalReplace = router.replace.bind(router)
    router.afterEach((to, from, failure) => {
      const home = this.defaultHomeIntent?.home
      if (failure === undefined && home?.committedRoute === to && home.intent.isCurrent()) home.runtime?.adopt()
      this.settleSelectedApplication(to, from, isNavigationFailure(failure, NavigationFailureType.aborted)
        ? {cause: failure, replace: originalReplace} : undefined)
    })
    router.onError((cause, to, from) => this.settleSelectedApplication(to, from, {cause, replace: originalReplace}))
    router.options.history.listen((target, _from, {delta}) => {
      this.cancelDefaultLanding()
      this.pendingExternalSubmission = undefined
      this.traversal = {generation: this.externalSubmission, target, delta}
    })
    const submit = async (to: RouteLocationRaw, original: NavigationRouter['push']): Promise<NavigationFailure | void> => {
      if (to === this.defaultHomeIntent?.submission) return original(to)
      const source = router.currentRoute.value
      const pending = this.defaultHomeIntent?.from === source || [this.pendingExternalSubmission, this.resolvingNavigation]
        .some(candidate => candidate?.generation === this.externalSubmission && candidate.source === source)
      this.cancelDefaultLanding()
      const submission: ExternalRouteSubmission = {generation: this.externalSubmission, source}
      this.pendingExternalSubmission = submission
      try {
        if (this.historyRecovery) {
          await this.waitForHistoryRecovery(submission)
          if (this.pendingExternalSubmission !== submission) return
        }
        if (pending || this.hasExecutionScopeMismatch(source.path)) {
          const resolved = router.resolve(to)
          if (resolved.fullPath === router.options.history.location) {
            const state = typeof to === 'string' ? undefined : to.state
            const reentry = { path: resolved.path, query: resolved.query, hash: resolved.hash, force: true, ...(state === undefined ? {} : {state}) }
            return await originalReplace(reentry)
          }
        }
        return await original(to)
      } finally {
        await submission.recovery
        if (this.pendingExternalSubmission === submission) this.pendingExternalSubmission = undefined
      }
    }
    router.push = (to) => submit(to, originalPush)
    router.replace = (to) => submit(to, originalReplace)
  }

  /** 浏览器撤回失败的历史移动时，排队的提交沿复位后的条目继续。 */
  private async waitForHistoryRecovery(submission: RouteSubmission): Promise<void> {
    if (!this.historyRecovery) return
    await this.historyRecovery
    if (submission.generation !== this.externalSubmission) return
    if (this.options.router.options.history.location !== submission.source.fullPath) {
      throw new Error('浏览器历史条目未恢复，不能在其它条目办理当前导航')
    }
  }

  /** 后续路由守卫取消提交后，点击原地址仍可恢复该正式作用域与页面实例。 */
  private hasExecutionScopeMismatch(path: string): boolean {
    const projectId = resolveExecutionProjectId(path)
    if (projectId === undefined) return false
    const principal = readLowcodePrincipal()
    const dynamic = getDynamicRouter()
    return principal !== null && dynamic !== null && ((principal.applicationId ?? APPLICATION_CATALOG_PROJECT_ID) !== projectId
      || dynamic.getApplicationNavTree()?.projectId !== projectId)
  }

  /** 目录 replace 同步登记一次外部提交，默认应用内部跳转则沿用当前代次。 */
  captureSubmission(phase: 'reading' | 'catalog-replace' = 'reading'): () => boolean {
    const submission = this.externalSubmission + (phase === 'catalog-replace' ? 1 : 0)
    const router = this.options.router
    const available = this.pendingExternalSubmission === undefined && router.options.history.location === router.currentRoute.value.fullPath
    return () => available && this.externalSubmission === submission
  }

  /** 仅续办原应用和原浏览器条目收到的正式拒绝，较晚的导航保有控制权。 */
  captureDeniedApplicationRecovery(): (projectId: string) => Promise<void> {
    const {router} = this.options
    const source = router.currentRoute.value
    const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
    const submissionIsCurrent = this.captureSubmission()
    const idle = !this.defaultHomeIntent && !this.historyRecovery && !this.resolvingNavigation
    const isCurrent = () => idle && authenticationIsCurrent() && submissionIsCurrent()
      && router.currentRoute.value === source && router.options.history.location === source.fullPath
    return async projectId => {
      if (!authenticationIsCurrent() || router.currentRoute.value !== source || projectId === APPLICATION_CATALOG_PROJECT_ID
        || parseApplicationPathScope(source.path)?.projectId !== projectId || readLowcodePrincipal()?.applicationId !== projectId) return
      this.deniedApplicationRoutes.add(source)
      if (!isCurrent()) return
      const dynamic = getDynamicRouter()
      if (!dynamic) throw new Error('缺少企业应用目录的动态路由宿主')
      try {
        const assertCatalog = await this.restoreProject(APPLICATION_CATALOG_PROJECT_ID, dynamic, {assertCurrent() {
          if (!isCurrent()) throw new Error('企业应用目录恢复已失效')
        }})
        assertCatalog()
        if (!this.isManagedLocation(catalogHome, dynamic)) throw new Error('企业应用目录入口未登记')
      } catch (cause) {
        if (isCurrent()) throw cause
        return
      }
      const expectedSubmission = this.externalSubmission + 1
      const stillRecovering = () => authenticationIsCurrent() && this.externalSubmission === expectedSubmission
      try {
        const failure = await router.replace(catalogHome)
        if (stillRecovering() && (failure || router.currentRoute.value.path !== catalogHome)) {
          throw failure ?? new Error('企业应用目录未完成导航')
        }
      } catch (cause) {
        if (stillRecovering()) throw cause
      }
    }
  }

  private cancelDefaultLanding(): void {
    this.externalSubmission++
    this.failureRecoveryController?.abort()
    this.selectedApplication = undefined
    this.defaultHomeIntent?.home?.runtime?.dispose()
    this.defaultHomeIntent = undefined
  }

  /** 按已核对的业务入口进入应用首页。 */
  async navigateApplicationHome(options: ApplicationHomeOptions): Promise<NavigationFailure | void> {
    const {projectId, mode} = options
    const router = this.options.router
    const path = buildApplicationRootPath({projectId})
    const from = router.currentRoute.value
    if (mode === 'push') {
      if (!projectId || projectId === APPLICATION_CATALOG_PROJECT_ID || router.resolve(path).path !== path
        || resolveExecutionProjectId(path) !== projectId || stripApplicationPath(path)) throw Error('原应用键无法用于正式导航')
      this.cancelDefaultLanding()
      const generation = this.externalSubmission
      await this.waitForHistoryRecovery({generation, source:from})
      if (generation !== this.externalSubmission || router.currentRoute.value !== from) return
      options.assertSourceCurrent()
    } else if (this.defaultHomeIntent !== undefined) this.cancelDefaultLanding()
    const token = crypto.randomUUID()
    const submission = {path, query:{[defaultHomeIntentQuery]:token}}
    const request: DefaultHomeIntent = {path, token, from, submission, mode, businessHomeOnly:mode === 'replace' || options.businessHomeOnly,
      ...(options.mode === 'push' && options.businessHomeOnly ? {verifyRelation: options.verifyRelation} : {}),
      ...(options.mode === 'push' ? {assertSourceCurrent: options.assertSourceCurrent} : {verifyConfiguredDefault: options.verifyConfiguredDefault}),
      authenticationIsCurrent:lowcodeApi.platform.captureAuthenticationScope()}
    this.defaultHomeIntent = request
    try {
      return await router[mode](submission)
    } finally {
      await request.recovery
      request.home?.runtime?.dispose()
      if (this.defaultHomeIntent === request) this.defaultHomeIntent = undefined
    }
  }

  private settleSelectedApplication(to: RouteLocationNormalized, from: RouteLocationNormalized, failure?: FailedRoute): void {
    const selection = this.selectedApplication
    if (selection?.source !== from || selection.origin !== (to.redirectedFrom ?? to)) return
    this.selectedApplication = undefined
    const router = this.options.router
    if (!failure || selection.generation !== this.externalSubmission || !selection.authenticationIsCurrent()
      || router.currentRoute.value !== from) return

    const request = this.defaultHomeIntent
    if (request?.origin === selection.origin) {
      request.home?.runtime?.dispose()
      delete request.home
    }
    const controller = new AbortController()
    this.failureRecoveryController = controller
    const isLatest = () => !controller.signal.aborted && selection.generation === this.externalSubmission && selection.authenticationIsCurrent()
    const history = router.options.history
    const traversal = selection.traversal
    const historyReady = history.location !== from.fullPath && traversal !== undefined
      ? recoverCommittedHistoryEntry(history, from.fullPath,
        to.redirectedFrom && history.location === traversal.target ? -traversal.delta : undefined)
      : undefined
    if (historyReady) {
      const settling = historyReady.catch(() => undefined)
      this.historyRecovery = settling
      void settling.then(() => {if (this.historyRecovery === settling) this.historyRecovery = undefined})
    }
    const recovery = Promise.resolve(historyReady).then(async () => {
      if (!isLatest() || router.currentRoute.value !== from) return
      if (history.location !== from.fullPath) throw new Error('浏览器历史与原应用地址不一致')
      await this.restoreAfterTerminalFailure({source: from, failure, signal:controller.signal, isLatest})
    }).catch((cause: unknown) => {
      if (isLatest()) this.options.reportRecovery(new AggregateError([failure.cause, cause], '应用切换失败，且未能恢复原页面'))
    }).finally(() => {
      if (this.failureRecoveryController === controller) this.failureRecoveryController = undefined
    })
    const submission = this.pendingExternalSubmission
    if (submission?.generation === selection.generation && submission.source === from) submission.recovery = recovery
    if (request?.origin === selection.origin) request.recovery = recovery
  }

  private async restoreAfterTerminalFailure(input: Readonly<{
    source: RouteLocationNormalized; failure: FailedRoute; signal: AbortSignal; isLatest(): boolean
  }>): Promise<void> {
    const {source, failure, signal, isLatest} = input
    const router = this.options.router
    const dynamic = getDynamicRouter()
    if (dynamic === null) throw new Error('当前应用路由缺少动态路由宿主，无法恢复原应用')
    const isCurrent = () => isLatest() && router.currentRoute.value === source && router.options.history.location === source.fullPath
    const assertCurrent = () => {if (!isCurrent()) throw new Error('应用恢复目标已变化')}
    const intent: NavigationIntent = {signal, isCurrent, assertCurrent, replaceHistoryEntry: true, businessHomeOnly: false}
    const replace = async (location: RouteLocationRaw, assertTarget: () => void) => {
      assertTarget()
      const target = router.resolve(location)
      const rejected = await failure.replace({path:target.path, query:target.query, hash:target.hash, force:true})
      if (isLatest() && (rejected || router.currentRoute.value.fullPath !== target.fullPath)) {
        throw rejected ?? new Error('恢复页面未提交原地址')
      }
    }
    const errors: [unknown, ...unknown[]] = [failure.cause]
    const projectId = this.deniedApplicationRoutes.has(source) ? undefined : resolveExecutionProjectId(source.path)
    let catalogCurrent: (() => void) | undefined
    if (projectId !== undefined) {
      try {
        const assertTarget = await this.restoreProject(projectId, dynamic, intent)
        if (projectId === APPLICATION_CATALOG_PROJECT_ID) catalogCurrent = assertTarget
        if (!this.isManagedLocation(source.fullPath, dynamic)) throw new Error('原页面未在当前人的正式导航中登记')
        await replace(source.fullPath, assertTarget)
        if (isLatest()) this.options.reportRecovery(failure.cause)
        return
      } catch (cause) {
        if (!isLatest()) return
        if (!isCurrent() || source.path === catalogHome) throw cause
        errors.push(cause)
      }
    }
    const catalog = await this.recoverCatalog({dynamic, intent, failures: errors, catalogCurrent})
    await replace(catalog.location, catalog.assertCurrent)
    if (isLatest()) this.options.reportRecovery(failure.cause)
  }

  /** Runs only after Vue Router has checked that earlier navigation steps were not superseded. */
  public async commit(to: RouteLocationNormalized): Promise<NavigationGuardReturn> {
    const request = this.defaultHomeIntent
    if (request?.home && request.origin === to.redirectedFrom) {
      const {home} = request
      if (!home.intent.isCurrent()) return false
      try {
        home.assertCurrent(to)
        // 登录默认项可能在业务首页装配期间改绑。手动选择不受企业默认项影响。
        if (request.verifyConfiguredDefault) {
          await request.verifyConfiguredDefault()
          if (!home.intent.isCurrent()) return false
          home.assertCurrent(to)
        }
        home.committedRoute = to
        return undefined
      } catch (cause) {
        home.runtime?.dispose()
        delete request.home
        if (!home.intent.isCurrent()) return false
        if (request.mode === 'push') throw cause
        const dynamic = getDynamicRouter()
        if (dynamic === null) throw cause
        try {
          const recovery = await this.recoverCatalog({dynamic, intent: home.intent, failures: [cause]})
          if (!home.intent.isCurrent()) return false
          recovery.assertCurrent()
          this.options.reportRecovery(cause)
          return recovery.location
        } catch (recoveryError) {
          if (!home.intent.isCurrent()) return false
          throw recoveryError
        }
      }
    }
    const prepared = this.prepared.get(to)
    if (prepared === undefined) return undefined
    this.prepared.delete(to)
    if (!prepared.isCurrent()) return false
    prepared.assertCurrent()
    if (prepared.recovery !== undefined) this.options.reportRecovery(prepared.recovery.cause)
    return prepared.location
  }

  /** 按目标地址和当前执行域解析导航去向。 */
  public async resolve(to: RouteLocationNormalized, from: RouteLocationNormalized): Promise<NavigationGuardReturn> {
    const resolution = {generation:this.externalSubmission, source:from}
    this.resolvingNavigation = resolution
    try {
      return await this.resolveCurrent(to, from)
    } finally {
      if (this.resolvingNavigation === resolution) this.resolvingNavigation = undefined
    }
  }

  private async resolveCurrent(to: RouteLocationNormalized, from: RouteLocationNormalized): Promise<NavigationGuardReturn> {
    const token = to.query[defaultHomeIntentQuery]
    const request = this.defaultHomeIntent
    if (request?.home && request.origin === to.redirectedFrom) {
      return request.from === from && request.home.fullPath === to.fullPath && request.home.intent.isCurrent() ? undefined : false
    }
    let defaultLanding: DefaultHomeIntent | undefined
    if (token !== undefined) {
      if (request?.token !== token || request.origin !== undefined || request.path !== to.path || request.from !== from
        || !request.authenticationIsCurrent()) return false
      request.origin = to
      defaultLanding = request
    }
    const businessHomeOnly = defaultLanding?.businessHomeOnly === true
    this.activeNavigation?.abort()
    const controller = new AbortController()
    this.activeNavigation = controller
    lowcodeApi.platform.cancelPendingApplicationSelection()

    const { publicPaths, publicHomePath, isPlatformWorkspacePath } = this.options
    const isPublicPath = publicPaths.has(to.path)
    if (!hasLowcodeSession()) {
      if (from === START_LOCATION && this.options.requiresStartupLogin === true && to.path !== '/login'
        && (!isPublicPath || to.path === publicHomePath)) return '/login'
      if (to.path.startsWith('/apps/') || isPlatformWorkspacePath(to.path)) return publicHomePath
      return isPublicPath ? undefined : publicHomePath
    }

    const principal = readLowcodePrincipal()
    if (!principal) return '/login'
    if (isPublicPath && to.path !== publicHomePath && to.path !== '/login') return undefined

    const authenticationIsCurrent = lowcodeApi.platform.captureAuthenticationScope()
    const submission = this.externalSubmission
    const isCurrent = (): boolean => !controller.signal.aborted && authenticationIsCurrent()
      && (defaultLanding === undefined || this.externalSubmission === submission)
    // A history traversal moves the browser entry before the guard runs. Re-resolve that entry in place.
    const historyLocation = this.options.router.options.history.location
    const replaceHistoryEntry = from !== START_LOCATION && to.fullPath !== from.fullPath && historyLocation === to.fullPath
    const intent: NavigationIntent = {
      signal: controller.signal,
      replaceHistoryEntry,
      businessHomeOnly,
      isCurrent,
      assertCurrent() {
        if (!isCurrent()) throw new Error('应用导航意图已失效')
      },
    }
    const selectedProject = principal.applicationId ?? APPLICATION_CATALOG_PROJECT_ID
    const projectId = resolveExecutionProjectId(to.path)
    if (projectId === undefined) return buildApplicationRootPath({ projectId: selectedProject })
    const dynamic = getDynamicRouter()
    if (dynamic === null) throw new Error('当前应用路由缺少动态路由宿主，无法装配目标应用。')

    try {
      // 显式重选同一应用也要按当前目录和原来源重新确认。普通页内导航继续复用已装配的应用。
      if (defaultLanding !== undefined || selectedProject !== projectId || dynamic.getApplicationNavTree()?.projectId !== projectId) {
        const prepared = await this.select(to, from, { projectId, dynamic, intent, defaultLanding })
        if (!isCurrent()) return false
        if (this.failureRecoveryController?.signal.aborted !== false) {
          this.selectedApplication = {generation:submission, source:from, origin:to.redirectedFrom ?? to, authenticationIsCurrent,
            traversal:this.traversal?.generation === submission ? this.traversal : undefined}
        }
        this.prepared.set(to, { ...prepared, isCurrent })
        return undefined
      }
      const home = this.applicationHome(to, {projectId, dynamic})
      return home && replaceHistoryEntry ? {...home, replace: true} : home
    } catch (cause: unknown) {
      if (!isCurrent()) return false
      throw cause
    }
  }

  private applicationHome(to: RouteLocationNormalized, input: Readonly<{
    projectId: string
    dynamic: DynamicRouter
  }>): RouteLocationPathRaw | undefined {
    if (!parseApplicationPathScope(to.path) || stripApplicationPath(to.path).replace(/\//g, '') !== '') return undefined
    const {projectId, dynamic} = input
    const path = dynamic.getApplicationNavTree()?.homePath ?? getNavHomePath()
    const home = this.options.router.resolve(buildApplicationPath({ projectId }, path))
    if (home.path === to.path || resolveExecutionProjectId(home.path) !== projectId || !this.isManagedLocation(home, dynamic)) {
      throw new Error('当前应用没有已登记的可用首页')
    }
    const {[defaultHomeIntentQuery]:_intentToken, ...query} = to.query
    return { path: home.path, query: {...query, ...home.query}, hash: home.hash || to.hash }
  }

  /** 按正式业务菜单顺序核对候选。只有明确不可用的节点可继续检查下一项。 */
  private async businessApplicationHome(to: RouteLocationNormalized, input: Readonly<{
    dynamic: DynamicRouter
    intent: NavigationIntent
    request: DefaultHomeIntent
    assertTargetCurrent: () => void
  }>): Promise<RouteLocationPathRaw> {
    const {dynamic, intent, request, assertTargetCurrent} = input
    const tree = dynamic.getApplicationNavTree()
    if (tree?.projectId === undefined) throw new Error('目标应用缺少正式导航')
    const candidates = this.options.readBusinessHomeCandidates?.(tree)
    if (candidates === undefined) throw new Error('目标应用缺少正式业务首页来源')
    const {projectId} = tree
    const assertPendingRoute = () => {
      assertTargetCurrent()
      if (dynamic.getApplicationNavTree() !== tree) throw new Error('配置首页的正式导航已改变')
    }
    const {[defaultHomeIntentQuery]:_intentToken, ...query} = to.query
    const unavailable: Error[] = []
    for (const candidate of candidates) {
      assertPendingRoute()
      const candidateRoute = this.options.router.resolve(buildApplicationPath({projectId}, candidate.path))
      const location = {path: candidateRoute.path, query: {...query, ...candidateRoute.query}, hash: candidateRoute.hash || to.hash}
      const target = this.options.router.resolve(location)
      const type = target.meta['type']
      const matchesNode = type === 'system-page'
        ? target.query[SYSTEM_PAGE_NAVIGATION_ID_QUERY] === candidate.nodeId
        : type === 'config-page' && target.meta['nodeId'] === candidate.nodeId
      if (target.path === to.path || resolveExecutionProjectId(target.path) !== projectId
        || !matchesNode || !this.isManagedLocation(target, dynamic)) {
        unavailable.push(new Error(`业务首页 ${candidate.nodeId} 没有匹配的正式页面路由`))
        continue
      }
      const assertRoute = (route: RouteLocationNormalized): void => {
        assertPendingRoute()
        if (route.fullPath !== target.fullPath || route.meta['type'] !== type || route.meta['nodeId'] !== candidate.nodeId
          || (type === 'system-page' && route.meta['systemPageIdentityState'] !== 'resolved')
          || !this.isManagedLocation(route.fullPath, dynamic)) throw Error('目标业务首页与本次授权入口不一致')
      }
      if (type !== 'config-page') {
        request.home = {fullPath:target.fullPath, intent, assertCurrent:assertRoute}
        return location
      }
      const runtime = await dynamic.preparePageRuntime({...target, name:target.name ?? undefined}, assertPendingRoute)
      if ('unavailable' in runtime) {
        unavailable.push(runtime.unavailable)
        continue
      }
      // Retain ownership before rechecking intent so cancellation can also release a late result.
      request.home = {fullPath:target.fullPath, runtime, intent, assertCurrent(route) {
        assertRoute(route)
        runtime.assertCurrent(route)
      }}
      assertPendingRoute()
      return location
    }
    const message = request.mode === 'push' ? '目标应用没有当前用户获准的业务首页' : '企业默认应用没有当前用户获准的业务首页，请从应用列表选择'
    throw new AggregateError(unavailable, unavailable.length === 1 ? `${message}。${unavailable[0]?.message}` : message)
  }

  private chooseProject(projectId: string, dynamic: DynamicRouter, intent: ProjectSelectionIntent) {
    const assertSelection = (): void => {
      intent.assertCurrent()
      dynamic.assertPageRuntimesClean()
    }
    assertSelection()
    if (projectId === APPLICATION_CATALOG_PROJECT_ID) return enterLowcodeApplicationCatalog()
    return activateLowcodeApplication(projectId, intent.signal, application => {
      assertSelection()
      // 已停用的目标不能通过显式入口或关系复核重新选中。默认入口保留专用恢复提示。
      if (!intent.verifyConfiguredDefault && application.appType === STOPPED_APPLICATION_STATUS) throw Error('目标应用已停用')
      if (intent.verifyRelation) return intent.verifyRelation().then(assertSelection)
      if (!intent.verifyConfiguredDefault) return
      const issue = getDefaultApplicationStatusIssue(application)
      if (issue) throw Error(issue.landing)
      return intent.verifyConfiguredDefault()?.then(assertSelection)
    })
  }

  private async registerProject(projectId: string, dynamic: DynamicRouter, assertCurrent: () => void): Promise<void> {
    assertCurrent()
    dynamic.assertPageRuntimesClean()
    dynamic.resetSystemPageInstances()
    dynamic.disposePageRuntimes()
    await dynamic.refreshRoutes({ projectId, assertCurrent })
    assertCurrent()
    if (dynamic.getApplicationNavTree()?.projectId !== projectId) throw new Error('正式导航和应用选择的归属不一致')
  }

  private isManagedLocation(location: RouteLocationRaw, dynamic: DynamicRouter): boolean {
    const target = this.options.router.resolve(location)
    return target.matched.some(record => dynamic.getRegisteredRoutes().includes(record.path))
      && target.meta['type'] !== 'invalid-system-page' && target.meta['type'] !== 'invalid-config-page'
  }

  private async select(
    to: RouteLocationNormalized,
    from: RouteLocationNormalized,
    input: { projectId: string; dynamic: DynamicRouter; intent: NavigationIntent; defaultLanding: DefaultHomeIntent | undefined },
  ): Promise<NavigationLocation> {
    const { projectId, dynamic, intent, defaultLanding } = input
    const starting = from === START_LOCATION && dynamic.getApplicationNavTree() === null
    let assertTargetCurrent: (() => void) | undefined
    try {
      const selection: ProjectSelectionIntent = {
        signal: intent.signal,
        ...(defaultLanding?.verifyRelation ? {verifyRelation: defaultLanding.verifyRelation} : {}),
        ...(defaultLanding?.verifyConfiguredDefault ? {verifyConfiguredDefault: defaultLanding.verifyConfiguredDefault} : {}),
        assertCurrent() {intent.assertCurrent(); defaultLanding?.assertSourceCurrent?.()},
      }
      const receipt = await this.chooseProject(projectId, dynamic, selection)
      assertTargetCurrent = (): void => {
        intent.assertCurrent()
        receipt.assertCurrent()
      }
      await this.registerProject(projectId, dynamic, assertTargetCurrent)
      const destination = defaultLanding?.businessHomeOnly
        ? await this.businessApplicationHome(to, {dynamic, intent, request:defaultLanding, assertTargetCurrent})
        : this.applicationHome(to, {projectId, dynamic}) ?? { path: to.path, query: to.query, hash: to.hash }
      const target = intent.replaceHistoryEntry ? {...destination, replace: true} : destination
      if (!this.isManagedLocation(target, dynamic)) throw new Error('目标页面未在当前人的正式导航中登记')
      return { location: target, assertCurrent: assertTargetCurrent }
    } catch (cause: unknown) {
      if (defaultLanding?.home) {
        defaultLanding.home.runtime?.dispose()
        delete defaultLanding.home
      }
      intent.assertCurrent()
      const sourceProject = resolveExecutionProjectId(from.path)
      const recoverSource = !this.deniedApplicationRoutes.has(from) && (!intent.businessHomeOnly || defaultLanding?.mode === 'push')
      if (recoverSource && assertTargetCurrent === undefined && !starting) {
        const principal = readLowcodePrincipal()
        // A superseded intent can select another application before replacing the source route.
        const sourceIsCurrent = principal !== null
          && (principal.applicationId ?? APPLICATION_CATALOG_PROJECT_ID) === sourceProject
          && dynamic.getApplicationNavTree()?.projectId === sourceProject
        if (sourceProject === undefined || sourceIsCurrent) throw cause
      }
      assertTargetCurrent?.()
      const failures: [unknown, ...unknown[]] = [cause]
      if (recoverSource && sourceProject !== undefined && from.matched.length > 0) {
        try {
          const assertCurrent = await this.restoreProject(sourceProject, dynamic, intent)
          const source = this.options.router.resolve(from.fullPath)
          if (this.isManagedLocation(source, dynamic) && source.matched.some((record, index) => record !== from.matched[index])) {
            return { location: { path: source.path, query: source.query, hash: source.hash, replace: true }, assertCurrent, recovery: { cause } }
          }
        } catch (sourceFailure: unknown) {
          intent.assertCurrent()
          failures.push(sourceFailure)
        }
      }
      const catalogLoaded = projectId === APPLICATION_CATALOG_PROJECT_ID && dynamic.getApplicationNavTree()?.projectId === projectId
      if (starting && projectId === APPLICATION_CATALOG_PROJECT_ID && !catalogLoaded) throw cause
      return this.recoverCatalog({dynamic, intent, failures, catalogCurrent: catalogLoaded ? assertTargetCurrent : undefined})
    }
  }

  private async recoverCatalog(input: CatalogRecoveryInput): Promise<NavigationLocation> {
    const {dynamic, intent, failures, catalogCurrent} = input
    const [cause] = failures
    try {
      const assertCurrent = catalogCurrent ?? await this.restoreProject(APPLICATION_CATALOG_PROJECT_ID, dynamic, intent)
      if (!this.isManagedLocation(catalogHome, dynamic)) throw new Error('应用目录入口未登记')
      return { location: { path: catalogHome, replace: true }, assertCurrent, recovery: { cause } }
    } catch (recovery: unknown) {
      intent.assertCurrent()
      const originalError = cause instanceof Error ? cause.message : String(cause)
      throw new AggregateError([...failures, recovery], `${originalError}，且无法重新装配应用目录`)
    }
  }

  private async restoreProject(projectId: string, dynamic: DynamicRouter, intent: ProjectSelectionIntent): Promise<() => void> {
    const receipt = await this.chooseProject(projectId, dynamic, intent)
    const assertCurrent = (): void => {
      intent.assertCurrent()
      receipt.assertCurrent()
    }
    await this.registerProject(projectId, dynamic, assertCurrent)
    return assertCurrent
  }
}
