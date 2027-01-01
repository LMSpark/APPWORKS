/**
 * @module @spark-appworks/spark-app:router/page-runtime-pool
 * 职责：按路由调用身份创建并复用 PageRuntime，提供视图包装、关闭、脏检查与配置待刷新标记。
 * 边界：不注册路由、不加载导航；工具文件读取与场景装配由 DynamicRouter 注入。
 * AI用途：排查页面调用实例生命周期或多标签实例隔离时，用本模块定位。
 */
import type { PageCommandHost } from '@spark-appworks/spark-component'
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import type { RouteLocationNormalizedLoaded, LocationQuery, RouteParams } from 'vue-router'
import { parseQuery } from 'vue-router'
import { isRecord } from '@spark-appworks/spark-utils'
import { defineComponent, h, markRaw, ref, type Component, type ComponentPublicInstance } from 'vue'
import {
  PageRuntime,
  type PageRuntimeOptions,
  PageTool,
  PAGE_TOOL_FILE_NAMES,
  type PageFileReader,
  type PageRuntimeSource,
} from '@spark-appworks/spark-project-model'
import { parseRuntimeDataSetPlanFile, type DataSet } from '@spark-appworks/spark-data'
import type { RuntimeNavigation, RuntimeNavigationItem } from '../navigation/runtime-navigation'

/** 为一次页面调用装配指定应用中的一个场景；应用身份由请求层校验。 */
export type RuntimeScenarioLoadCommand = Readonly<{
  /** 本次路由或页面实际所属的应用标识。 */
  projectId: string
  /** 与本次场景装配或清单条目对应的场景标识。 */
  scenarioId: string
  /** 本次调用装配使用的内容来源。 */
  source: PageRuntimeSource
  /** 第一版清单使用的共享场景文件快照。 */
  pagedata?: RuntimePagePublicationPagedata
  /** 第二或第三版清单使用的数据集方案快照。 */
  dataset?: RuntimePagePublicationDataset
}>

/** 按场景 ID 定位的共享场景文件快照，携带原文、版本、来源修订和内容摘要。 */
export type RuntimePagePublicationPagedata = Readonly<{
  /** 与本次场景装配或清单条目对应的场景标识。 */
  scenarioId: string
  /** 清单指定的场景文件版本。 */
  version: number
  /** 与清单摘要逐项核对的文件名称。 */
  fileName: string
  /** 用于比对发布文件内容是否一致的摘要。 */
  sha256: string
  /** 装配前需与整组发布一致的来源修订。 */
  sourceRevision: string
  /** 按清单版本取得的共享场景原文。 */
  text: string
}>

/** 按场景 ID 定位的数据集方案快照，按清单版本核验模型绑定和执行规则摘要。 */
export type RuntimePagePublicationDataset = Readonly<{
  /** 与本次场景装配或清单条目对应的场景标识。 */
  scenarioId: string
  /** 与清单摘要逐项核对的文件名称。 */
  fileName: string
  /** 用于比对发布文件内容是否一致的摘要。 */
  sha256: string
  /** 装配前需与整组发布一致的来源修订。 */
  sourceRevision: string
  /** 正式模型绑定证明。显式版本 2 同时覆盖正式执行规则。 */
  modelBindingSha256?: string
  /** 决定模型绑定证明是否同时覆盖正式执行规则。 */
  modelBindingVersion?: 2
  /** 第三版发布清单交付的原 Plan 文本，由场景装配器核验并使用。 */
  text?: string
}>

/** 发布时捕获的应用、节点及主场景调用证明。 */
type RuntimePagePublicationCall = Readonly<{
  version: 1
  projectId: string
  nodeId: string
  mainScenarioId: string | null
  navigationSha256: string
}>

/** 页面工具、声明场景、整组来源修订与三文件版本摘要的公共发布合同。 */
type RuntimePagePublicationManifestCommon = Readonly<{
  /** 定位本次调用关联的页面工具标识。 */
  pageId: string
  /** 本次调用显式声明的场景集合。 */
  scenarioIds: readonly string[]
  /** 发布时捕获的应用、节点及主场景调用证明。 */
  call?: RuntimePagePublicationCall
  /** 装配前需与整组发布一致的来源修订。 */
  sourceRevision: string
  /** 页面三文件对应的版本与摘要。 */
  files: ReadonlyArray<Readonly<{
    fileName: 'rule.json' | 'script.js' | 'style.css'
    version: number
    sha256: string
  }>>
}>
/** 发布清单按版本选择场景来源。第一版读取共享场景文件，第二、三版读取数据集方案，两种来源互斥。 */
export type RuntimePagePublicationManifest = RuntimePagePublicationManifestCommon
  & Readonly<{
    /** 决定读取共享场景文件还是数据集方案的清单版本。 */
    schemaVersion: 1;
    /** 第一版清单使用的共享场景文件快照。 */
    pagedata: readonly RuntimePagePublicationPagedata[];
    /** 第二或第三版清单使用的数据集方案快照。 */
    dataset?: never
  }
    | {
      /** 决定读取共享场景文件还是数据集方案的清单版本。 */
      schemaVersion: 2 | 3;
      /** 第二或第三版清单使用的数据集方案快照。 */
      dataset: readonly RuntimePagePublicationDataset[];
      /** 第一版清单使用的共享场景文件快照。 */
      pagedata?: never
    }>

/** 从正式发布引用解析的清单与有效性检查。异步装载后仍须确认原身份和发布目标。 */
export type RuntimePagePublicationResolution = Readonly<{
  /** 指向本次正式发布的引用。 */
  publicationRef: string
  /** 按正式引用取得的整组发布清单。 */
  manifest: RuntimePagePublicationManifest
  /** 从正式指针解析的清单文件位置及本次登录身份。 */
  manifestFile?: Readonly<{version: number; canonicalPublicationRef: string; authenticationIsCurrent(): boolean}>
  /** 采纳装载结果前核对身份、入口和发布目标仍然有效。 */
  assertCurrent(): void
}>

/** 记录从蓝图候选到可装载页面的检查结果，区分未授权、缺清单、缺场景和身份冲突。 */
export type RuntimePageNavigationReceiptState =
  | 'BLUEPRINT_ONLY'
  | 'AUTH_MISSING'
  | 'MANIFEST_MISSING'
  | 'SCENARIO_MISSING'
  | 'IDENTITY_CONFLICT'
  | 'READY'

/** 本次导航检查的状态及原因。只有明确不可用的入口才允许自动落点继续尝试其他候选。 */
export type RuntimePageNavigationReceipt = Readonly<{
  /** 记录导航是否具备装载条件及缺失环节。 */
  state: RuntimePageNavigationReceiptState
  /** 向调用方解释入口无法进入的原因。 */
  reason?: string
  /** 读取或解析失败的原始原因，界面提示仍读取 reason。 */
  cause?: unknown
  /** 正式入口已撤下或没有可选的发布版本，自动落点可继续判断下一候选。 */
  unavailableForLanding?: true
  /** 本次导航检查已解析的正式发布信息。 */
  publication?: RuntimePagePublicationResolution
  /** 仅重读同一发布的原节点与个人入口，仍可交付时返回 undefined。 */
  recheck?: () => Promise<RuntimePageNavigationReceipt | undefined>
  /** 与当前发布版本配对的工具三文件正文。 */
  files?: ReadonlyArray<Readonly<{
    fileName: 'rule.json' | 'script.js' | 'style.css'
    version: number
    text: string
  }>>
  /** 采纳装载结果前核对身份、入口和发布目标仍然有效。 */
  assertCurrent(): void
}>

// 声明、命名视图输入和页面快照由宿主及 PageRuntime 生成，不能同时出现在路由查询中。
const hostInputKeys = ['nodeInputs', 'viewInputs', 'pageInputs'] as const

type RuntimeRouteEntry = { runtime: PageRuntime; view: Component; route: RouteLocationNormalizedLoaded; nodeId: string; key: string;
  assertCurrent?: () => void; isBindingAvailable?: () => boolean;
  onApplicationNavigation?: (tree: RuntimeNavigation) => void;
  verifyDelivery?: () => Promise<void>;
  checkPublication?: () => Promise<PublicationCheck> }

/** 已装载页面与当前发布来源的核对结果，区分同版、更新、不可用、冲突和未取得结论。 */
type PublicationCheck = 'current' | 'updated' | 'unavailable' | 'conflict' | undefined
type ManifestObservation = Readonly<{sourceRevision: string; conflict: boolean}>

/** 暂未登记的配置页。只有同一个导航成功提交后才能移交给运行池。 */
export type PreparedPageRuntime = Readonly<{
  /** 采纳装载结果前核对身份、入口和发布目标仍然有效。 */
  assertCurrent(route: RouteLocationNormalizedLoaded): void
  /** 装配后再核正式入口，返回本次独立实例的发布定位，不授予数据权。 */
  readDelivery(): Promise<Readonly<{
    /** 独立装配实例。 */
    instanceId:string
    /** 原节点当前使用的发布指针。 */
    publicationRef:string
    /** 文件与场景整组修订。 */
    sourceRevision:string
  }>>
  /** 将准备完毕的实例交给当前路由使用。 */
  adopt(): void
  /** 释放未继续使用的本次调用资源。 */
  dispose(): void
}>

/** 待路由提交后接收的实例或准备失败的原因，失败分支不能登记为可用页面。 */
type PageRuntimePreparation = PreparedPageRuntime | Readonly<{unavailable: Error}>

class PageNavigationReceiptError extends Error {
  constructor(readonly receipt: RuntimePageNavigationReceipt) {
    super(`PAGE_NAVIGATION_RECEIPT_${receipt.state}: ${receipt.reason ?? '页面发布导航收据未就绪'}`, {cause:receipt.cause})
  }
}

class PagePublicationSnapshotConflictError extends Error {
  constructor() {super('PAGE_PUBLICATION_SNAPSHOT_CONFLICT: 同一发布清单编号出现不同内容，请核对正式发布')}
}

function hasCompleteNavigationReceipt(receipt: RuntimePageNavigationReceipt | undefined): boolean {
  if (receipt?.state !== 'READY') return true
  const files = receipt.files ?? []
  if (files.length !== PAGE_TOOL_FILE_NAMES.length) return false
  return PAGE_TOOL_FILE_NAMES.every(fileName => {
    const matches = files.filter(file => file.fileName === fileName)
    const proof = receipt.publication?.manifest.files.find(file => file.fileName === fileName)
    return matches.length === 1 && proof !== undefined && matches[0]?.version === proof.version
  })
}

/** 发布页的命令入口。始终读取本次验明的原始规则，不从脚本、路由参数或编辑稿恢复声明。 */
export type PublishedPageCommandSource = Readonly<{
  /** 绑定的当前调用。 */
  runtime: PageRuntime
  /** 正式工具所属应用。 */
  projectId: string
  /** 通过个人入口核对的节点。 */
  nodeId: string
  /** 蓝图导航绑定的主场景。 */
  scenarioId: string
  /** 核发布证明与当前代次，返回本次核过摘要的规则。 */
  readRule(): string
  /** 对已打开页面重新查验原入口。当前菜单、功能标签和页面指针分别核验。 */
  verifyEntry(): Promise<void>
}>

/** 实例池依赖：页面渲染组件、工具文件读取、场景装配、当前导航树与路由刷新。 */
export type PageRuntimePoolOptions = Readonly<{
  /** 渲染页面调用实例的组件，接收 pageRuntime 与 routeSnapshot。 */
  pageComponent: Component
  /** 读取页面工具文件；未注入时页面加载显式失败。 */
  readPageFile: PageFileReader | undefined
  /** One scoped read session for the complete tool. Results correspond to the input order. */
  readPageFiles?: (commands: ReadonlyArray<Parameters<PageFileReader>[0]>) => Promise<readonly string[]>
  /** 按正式发布引用解析页面清单及场景来源。 */
  resolvePagePublication?: (command: Readonly<{
    projectId: string
    pageId: string
    nodeId?: string
    scenarioIds: readonly string[]
  }>) => Promise<RuntimePagePublicationResolution | undefined>
  /** 核对蓝图、个人入口与发布证明，返回本次导航检查结果。 */
  resolvePageNavigationReceipt?: (command: Readonly<{
    projectId: string
    pageId: string
    nodeId: string
    mainScenarioId?: string
    scenarioIds: readonly string[]
    scenarioInputText?: string
  }>) => Promise<RuntimePageNavigationReceipt>
  /** Reads the active route so retained tabs reject a route/call scope that is no longer current. */
  readCurrentRoute?: () => RouteLocationNormalizedLoaded
  /** 已提交的应用授权投影，独立于平台或公开导航的当前展示。 */
  readApplicationNavTree?: () => RuntimeNavigation | null
  /** 仅在发布页没有专属命令宿主时按正式来源装配。 */
  createPublishedHost?: (source: PublishedPageCommandSource) => PageCommandHost
  /** 按目标路由准备本次页面调用的显式输入。 */
  preparePageCall?: (route: RouteLocationNormalizedLoaded) => Readonly<{
    scenarioInputs: NonNullable<PageRuntimeOptions['scenarioInputs']>
    /** 仅由宿主按完整视图键提供的本次查询输入。 */
    viewInputs?: NonNullable<PageRuntimeOptions['viewInputs']>
    /** 宿主按本次蓝图节点提供声明和实参。 */
    nodeInputs?: NonNullable<PageRuntimeOptions['nodeInputs']>
    assertCurrent(): void
    /** 按实例装配宿主，保留该实例对各命令来源的判断。 */
    createHost?: (runtime: PageRuntime) => PageCommandHost
  }> | undefined
  /** 装配页面调用所需场景；未注入时场景加载显式失败。 */
  loadScenario: ((command: RuntimeScenarioLoadCommand) => Promise<DataSet>) | undefined
  /** 读取当前导航树，用于校验蓝图工具绑定是否已改变。 */
  readNavTree: () => RuntimeNavigation | null
  /** 刷新路由与导航，页面 reload 前调用。 */
  refreshRoutes: () => Promise<unknown>
}>

/** 页面调用实例池：按路由调用身份复用 PageRuntime，负责创建、视图包装、关闭与脏检查。 */
export class PageRuntimePool {
  private readonly pendingHomes = new Set<PageRuntime>()
  private readonly pageInstances = new Map<string, RuntimeRouteEntry>()
  private readonly manifestObservations = new Map<string, ManifestObservation>()
  private observationAuthentication: (() => boolean) | undefined
  /** 由 DynamicRouter 注入渲染、读取、场景与导航依赖。 */
  constructor(private readonly options: PageRuntimePoolOptions) {}

  /** 本次登录内记录已核验清单的摘要，独立于打开的页面及当前选择的应用。 */
  private observeManifest(projectId: string, pageId: string, publication: RuntimePagePublicationResolution): void {
    const file = publication.manifestFile
    if (!file) return
    if (!file.authenticationIsCurrent()) throw new Error('PAGE_RUNTIME_STALE: 原发布认证已失效')
    if (!this.observationAuthentication?.()) {
      this.manifestObservations.clear()
      this.observationAuthentication = () => file.authenticationIsCurrent()
    }
    const key = JSON.stringify([projectId, pageId, file.version]), previous = this.manifestObservations.get(key)
    const sourceRevision = publication.manifest.sourceRevision
    if (!previous) {this.manifestObservations.set(key, {sourceRevision, conflict: false}); return}
    if (!previous.conflict && previous.sourceRevision === sourceRevision) return
    this.manifestObservations.set(key, {...previous, conflict: true})
    throw new PagePublicationSnapshotConflictError()
  }

  private async proofText(text: string, expected: string, label: string): Promise<void> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    if (actual !== expected) throw new Error(`PAGE_PUBLICATION_PROOF_CONFLICT: ${label} sha256 不一致`)
  }

  private scenarioCall(query: LocationQuery, blueprintScenarioId: unknown): Readonly<{ ids: readonly string[]; main?: string }> {
    for (const key of hostInputKeys) {
      if (Object.hasOwn(query, key)) throw new Error(`配置页 ${key} 只能由宿主提供`)
    }
    if (query['deferredScenarioIds'] !== undefined) throw new Error('配置页不能把 deferredScenarioIds 当作调用身份')
    if (blueprintScenarioId !== undefined && query['scenarioId'] !== undefined && query['scenarioId'] !== blueprintScenarioId) {
      throw new Error('scenarioId 与蓝图节点声明的主场景不一致')
    }
    const main = blueprintScenarioId === undefined ? query['scenarioId'] : blueprintScenarioId
    if (main !== undefined && (typeof main !== 'string' || !main.trim() || main !== main.trim())) throw new Error('scenarioId 必须是单个非空场景ID')
    const additional = query['additionalScenarioIds']
    const ids = additional === undefined ? [] : Array.isArray(additional) ? [...additional] : [additional]
    if (ids.some(id => typeof id !== 'string' || !id.trim() || id !== id.trim()) || new Set(ids).size !== ids.length || (main !== undefined && ids.includes(main))) throw new Error('additionalScenarioIds 包含空值、重复或主场景')
    const strings = ids.filter((id): id is string => typeof id === 'string').sort()
    return { ids: main === undefined ? strings : [main, ...strings], ...(main === undefined ? {} : { main }) }
  }

  private assertParsedCallQuery(route: RouteLocationNormalizedLoaded): void {
    const path = route.fullPath.split('#', 1)[0] ?? ''
    const separator = path.indexOf('?')
    if (separator < 0) return
    const raw = new URLSearchParams(path.slice(separator + 1))
    for (const key of ['scenarioId', 'additionalScenarioIds', 'deferredScenarioIds', ...hostInputKeys]) {
      if (raw.has(key) && (route.query[key] === undefined || route.query[key] === null)) {
        throw new Error(`${key} 必须具有可解析的参数值`)
      }
    }
  }

  private resolveBinding(route: RouteLocationNormalizedLoaded) {
    const programmatic = route.meta['programmaticTool'] === true
    const tool = programmatic
      ? { pageId: route.params['pageId'], projectId: route.params['projectId'] }
      : route.meta['tool']
    if (typeof tool !== 'object' || tool === null || !('pageId' in tool) || typeof tool.pageId !== 'string'
      || !('projectId' in tool) || typeof tool.projectId !== 'string') throw new Error('配置页缺少正式工具目标')
    const projectId = tool.projectId
    if (route.params['projectId'] !== undefined && route.params['projectId'] !== projectId) throw new Error('页面工具所属项目与调用路径不一致')
    this.assertParsedCallQuery(route)
    const call = this.scenarioCall(route.query, route.meta['blueprintScenarioId'])
    const query = Object.fromEntries(Object.keys(route.query).sort().map(key => [key, key === 'additionalScenarioIds' ? call.ids.filter(id => id !== call.main).sort() : route.query[key]]))
    const published = !programmatic
      && (this.options.resolvePagePublication !== undefined || this.options.resolvePageNavigationReceipt !== undefined)
    // 同节点同工具可按路径参数打开不同对象。保留参数名称和数组顺序，避免复用首次装配的视图输入。
    const params = Object.keys(route.params).sort().map(name => [name, route.params[name]])
    const key = JSON.stringify([published ? 'published' : 'design', projectId, route.meta['nodeId'],
      tool.pageId, route.meta['blueprintScenarioId'], route.path, params, query, route.hash])
    return {key, projectId, pageId: tool.pageId, call, published, programmatic}
  }

  /** 按路由调用身份获取或创建页面实例；非配置页返回 undefined，目标非法时抛错。 */
  getPageRuntime(route: RouteLocationNormalizedLoaded): PageRuntime | undefined {
    if (route.meta['type'] !== 'config-page') return undefined
    const binding = this.resolveBinding(route)
    const {key} = binding
    const existing = this.pageInstances.get(key)
    if (existing && !existing.runtime.destroyed) {
      if (existing.isBindingAvailable?.() === false) return undefined
      existing.assertCurrent?.()
      return existing.runtime
    }
    const entry = this.createEntry(route, binding)
    if (entry.isBindingAvailable?.() === false) {
      entry.runtime.dispose()
      return undefined
    }
    this.pageInstances.set(key, entry)
    return entry.runtime
  }

  /** 沿正式发布读取装配配置首页，挂载之前不登记标签、运行脚本或发起业务查询。 */
  async preparePageRuntime(route: RouteLocationNormalizedLoaded, assertPendingRoute: () => void): Promise<PageRuntimePreparation> {
    if (route.meta['type'] !== 'config-page' || !this.options.resolvePageNavigationReceipt) {
      throw new Error('配置首页缺少正式发布导航收据')
    }
    const binding = this.resolveBinding(route)
    if (!binding.published) throw new Error('配置首页必须是已登记的发布入口')
    let adopted = false
    const entry = this.createEntry(route, binding, () => {
      if (adopted) return false
      assertPendingRoute()
      return true
    })
    this.pendingHomes.add(entry.runtime)
    const discard = () => {
      if (this.pendingHomes.delete(entry.runtime)) entry.runtime.dispose()
    }
    try {
      await entry.runtime.load()
      entry.assertCurrent?.()
      entry.runtime.materialize()
    } catch (cause) {
      if (!this.pendingHomes.has(entry.runtime)) throw new Error('PAGE_RUNTIME_STALE: 配置首页执行域已失效')
      discard()
      assertPendingRoute()
      if (cause instanceof PageNavigationReceiptError && cause.receipt.unavailableForLanding === true) {
        return {unavailable: cause}
      }
      throw cause
    }
    return {
      assertCurrent: (target) => {
        if (entry.runtime.destroyed || target.fullPath !== route.fullPath
          || target.matched.at(-1) !== route.matched.at(-1) || this.resolveBinding(target).key !== binding.key
          || this.pageInstances.has(binding.key)) {
          throw new Error('PAGE_RUNTIME_STALE: 配置首页调用在提交前已改变')
        }
        entry.assertCurrent?.()
      },
      readDelivery:async()=>{
        const {runtime,verifyDelivery}=entry
        if (!verifyDelivery || !this.pendingHomes.has(runtime)) throw Error('发布核对实例已失效')
        await verifyDelivery()
        entry.assertCurrent?.()
        const {source}=runtime
        if (!this.pendingHomes.has(runtime) || runtime.destroyed || !runtime.isLoaded ||
          source.mode!=='published' || !source.publicationRef || !source.sourceRevision) throw Error('未取得原发布装载证明')
        return Object.freeze({instanceId:runtime.instanceId,publicationRef:source.publicationRef,sourceRevision:source.sourceRevision})
      },
      adopt: () => {
        if (!this.pendingHomes.has(entry.runtime)) return
        if (entry.runtime.destroyed || this.pageInstances.has(binding.key)) {
          discard()
          return
        }
        this.pendingHomes.delete(entry.runtime)
        adopted = true
        this.pageInstances.set(binding.key, entry)
      },
      dispose: discard,
    }
  }

  private createEntry(
    sourceRoute: RouteLocationNormalizedLoaded,
    binding: ReturnType<PageRuntimePool['resolveBinding']>,
    checkPendingRoute?: () => boolean,
  ): RuntimeRouteEntry {
    const {key, projectId, pageId, call, published, programmatic} = binding
    const route = captureCallRoute(sourceRoute)
    const prepared = this.options.preparePageCall?.(route)
    prepared?.assertCurrent()
    const inputText = route.query['scenarioInputs']
    if (prepared && inputText !== undefined) throw new Error('此页面调用参数由宿主提供')
    if (inputText !== undefined && (typeof inputText !== 'string' || !inputText.trim())) throw new Error('scenarioInputs 必须是单个非空 JSON 参数')
    const {scenarioInputs, viewInputs, nodeInputs} = prepared ?? {scenarioInputs: inputText === undefined ? undefined : PageRuntime.parseScenarioInputs(inputText)}
    const page = new PageTool({ pageId })
    const reader = this.options.readPageFile
    let pagedata = new Map<string, RuntimePagePublicationPagedata>()
    let dataset = new Map<string, RuntimePagePublicationDataset>()
    let publication: RuntimePagePublicationResolution | undefined
    let receipt: RuntimePageNavigationReceipt | undefined
    let verifiedRule: Readonly<{generation:number; text:string}> | undefined
    let publishedBindingInvalidated = false
    let unavailableGeneration: number | undefined
    let conflictGeneration: number | undefined
    const findNode = (nodes: readonly RuntimeNavigationItem[]): RuntimeNavigationItem | undefined => {
      // 禁用只决定能否进入，不消除同一节点身份的歧义。不同节点仍可复用同一工具。
      let found: RuntimeNavigationItem | undefined
      let count = 0
      const visit = (items: readonly RuntimeNavigationItem[], blocked: boolean): void => {
        for (const item of items) {
          const disabled = blocked || item.disabled === true
          if (item.id === route.meta['nodeId']) {
            count++
            if (!disabled) found = item
          }
          if (item.children) visit(item.children, disabled)
          if (count > 1) return
        }
      }
      visit(nodes, false)
      return count === 1 ? found : undefined
    }
    const assertBindingCurrent = (): void => {
      const currentRoute = this.options.readCurrentRoute?.() ?? sourceRoute
      assertRegisteredNodeCurrent()
      if (checkPendingRoute?.() !== true
        && (currentRoute.fullPath !== route.fullPath || currentRoute.meta['type'] !== 'config-page'
          || this.resolveBinding(currentRoute).key !== key)) {
        throw new Error('PAGE_RUNTIME_STALE: 路由或调用身份已改变，必须重新打开页面')
      }
    }
    const isBindingAvailable = (): boolean => {
      if (programmatic) return true
      if (unavailableGeneration === runtime.generation) return false
      // 宿主已提供应用授权投影时，投影缺失不能退回展示菜单或复用旧调用。
      const navTree = published && this.options.readApplicationNavTree
        ? this.options.readApplicationNavTree()
        : this.options.readNavTree()
      const missingProjection = published && this.options.readApplicationNavTree !== undefined
      if (publishedBindingInvalidated || (navTree === null ? missingProjection : !matchesRegisteredNode(navTree))) {
        if (published) publishedBindingInvalidated = true
        return false
      }
      return true
    }
    const assertRegisteredNodeCurrent = (): void => {
      if (!isBindingAvailable()) throw new Error('PAGE_RUNTIME_STALE: 蓝图工具绑定已改变，必须重新打开页面')
    }
    // 旧清单入口可由清单限定场景。已用节点地址声明的场景不能在刷新后退回清单推断。
    let usesRegisteredScenarios = Boolean(this.options.resolvePageNavigationReceipt)
    const matchesRegisteredNode = (tree: RuntimeNavigation): boolean => {
      if (published && tree.projectId !== undefined && tree.projectId !== projectId) return false
      const node = findNode(tree.items)
      const registeredTool = node?.tool
      if (!node || registeredTool?.pageId !== page.pageId || registeredTool.projectId !== projectId
        || node.blueprintScenarioId !== route.meta['blueprintScenarioId']) return false
      if (!published) return true
      try {
        const path = node.path?.split('#', 1)[0] ?? ''
        const query = parseQuery(path.includes('?') ? path.slice(path.indexOf('?') + 1) : '')
        if (query['scenarioInputs'] !== inputText) return false
        const registered = this.scenarioCall(query, node.blueprintScenarioId)
        if (query['scenarioId'] !== undefined || query['additionalScenarioIds'] !== undefined) usesRegisteredScenarios = true
        if (!usesRegisteredScenarios) return true
        return registered.main === call.main && registered.ids.length === call.ids.length
          && registered.ids.every((id, index) => id === call.ids[index])
      } catch { return false }
    }
    const assertCallCurrent = (): void => {
      assertBindingCurrent()
      prepared?.assertCurrent()
    }
    const assertSourceCurrent = (): void => {
      assertCallCurrent()
      receipt?.assertCurrent()
      publication?.assertCurrent()
    }
    const isGenerationCurrent = (generation: number) => !runtime.destroyed && runtime.generation === generation
    const assertGenerationCurrent = (generation: number): void => {
      if (!isGenerationCurrent(generation)) throw new Error('PAGE_RUNTIME_STALE: 页面装配已失效')
    }
    const readPublishedProof = async () => {
      assertCallCurrent()
      const nodeId = route.meta['nodeId']
      if (!this.options.resolvePageNavigationReceipt) {
        const result = await this.options.resolvePagePublication?.({
          projectId, pageId: page.pageId, scenarioIds: call.ids, ...(typeof nodeId === 'string' ? {nodeId} : {}),
        })
        return {publication: result, receipt: undefined}
      }
      if (typeof nodeId !== 'string' || nodeId.trim() === '') {
        throw new Error('PAGE_NAVIGATION_RECEIPT_IDENTITY_CONFLICT: 导航节点身份缺失')
      }
      const result = await this.options.resolvePageNavigationReceipt({
        projectId, pageId: page.pageId, nodeId, scenarioIds: call.ids,
        ...(call.main === undefined ? {} : {mainScenarioId: call.main}),
        ...(inputText === undefined ? {} : {scenarioInputText: inputText}),
      })
      return {publication: result.publication, receipt: result}
    }

    type PublishedProof = Awaited<ReturnType<typeof readPublishedProof>>
    let reloadProof: PublishedProof | undefined
    const acceptPublishedProof = (proof: PublishedProof, generation: number) => {
      assertGenerationCurrent(generation)
      assertCallCurrent()
      proof.receipt?.assertCurrent()
      if (proof.receipt && proof.receipt.state !== 'READY') throw new PageNavigationReceiptError(proof.receipt)
      if (!hasCompleteNavigationReceipt(proof.receipt)) {
        throw new Error('PAGE_NAVIGATION_RECEIPT_IDENTITY_CONFLICT: READY 收据缺少完整工具文件 proof')
      }
      if (!proof.publication?.manifest || !proof.publication.publicationRef.trim()) {
        throw new Error('PAGE_RUNTIME_PUBLICATION_REQUIRED: 发布运行必须读取 publication manifest')
      }
      proof.publication.assertCurrent()
      const {manifest} = proof.publication
      if (manifest.pageId !== page.pageId) throw new Error('PAGE_PUBLICATION_MANIFEST_CONFLICT: manifest pageId 不一致')
      if (manifest.call !== undefined
        && (manifest.call.projectId !== projectId || manifest.call.nodeId !== route.meta['nodeId']
          || manifest.call.mainScenarioId !== (call.main ?? null))) {
        throw new Error('PAGE_PUBLICATION_MANIFEST_CONFLICT: manifest 调用证明与当前入口不一致')
      }
      if (manifest.scenarioIds.length !== call.ids.length
        || new Set(manifest.scenarioIds).size !== call.ids.length
        || manifest.scenarioIds.some(id => !call.ids.includes(id))) {
        throw new Error('PAGE_PUBLICATION_MANIFEST_CONFLICT: manifest 场景集合不一致')
      }
      this.observeManifest(projectId, pageId, proof.publication)
      return proof.publication
    }

    async function checkLatestPublication(): Promise<Exclude<PublicationCheck, 'updated'> | PublishedProof> {
      if (runtime.destroyed || !runtime.isLoaded) return undefined
      const generation = runtime.generation
      try {
        assertSourceCurrent()
        const source = runtime.source
        const originalFile = publication?.manifestFile
        const proof = await readPublishedProof()
        const latest = acceptPublishedProof(proof, generation)
        if (latest.publicationRef === source.publicationRef || (originalFile !== undefined
          && latest.manifestFile?.canonicalPublicationRef === originalFile.canonicalPublicationRef)) {
          if (latest.manifest.sourceRevision !== source.sourceRevision) throw new PagePublicationSnapshotConflictError()
          return conflictGeneration === generation ? 'conflict' : 'current'
        }
        runtime.markConfigPending()
        return proof
      } catch (cause) {
        if (!isGenerationCurrent(generation)) return undefined
        if (cause instanceof PageNavigationReceiptError && cause.receipt.unavailableForLanding) {
          unavailableGeneration = generation
          return 'unavailable'
        }
        if (cause instanceof PagePublicationSnapshotConflictError) {
          conflictGeneration = generation
          return 'conflict'
        }
        return undefined
      }
    }

    // 同次装配的提示合并检查，重载后无需等待旧回执，也不共用其结果。
    let publicationCheck: {generation: number; requested: boolean; result: Promise<PublicationCheck>} | undefined
    function checkPublication(): Promise<PublicationCheck> {
      const generation = runtime.generation
      if (publicationCheck?.generation === generation) {
        publicationCheck.requested = true
        return publicationCheck.result
      }
      const check = {generation, requested: true, result: Promise.resolve().then(async (): Promise<PublicationCheck> => {
        let result: PublicationCheck
        try {
          while (check.requested && isGenerationCurrent(generation)) {
            check.requested = false
            const latest = await checkLatestPublication()
            result = typeof latest === 'object' ? 'updated' : latest ?? result
          }
          return isGenerationCurrent(generation) ? result : undefined
        } finally {
          if (publicationCheck === check) publicationCheck = undefined
        }
      })}
      publicationCheck = check
      return check.result
    }

    const verifyEntry = async (required:boolean) => {
      const recheck = receipt?.recheck
      const generation = runtime.generation
      assertSourceCurrent()
      if (!recheck) {
        if (required) throw new Error('PAGE_NAVIGATION_RECEIPT_REQUIRED: 缺少原页面入口复核')
        return
      }
      const rejection = await recheck()
      assertGenerationCurrent(generation)
      assertSourceCurrent()
      if (rejection) {
        if (rejection.unavailableForLanding) unavailableGeneration = generation
        throw new PageNavigationReceiptError(rejection)
      }
    }

    const runtime: PageRuntime = markRaw(new PageRuntime({
      tool: page, scenarioIds: call.ids, ...(call.main === undefined ? {} : { mainScenarioId: call.main }),
      ...(scenarioInputs === undefined ? {} : { scenarioInputs }),
      ...(viewInputs === undefined ? {} : {viewInputs}),
      ...(nodeInputs === undefined ? {} : {nodeInputs}),
      ...(published ? {verifyLoad: async () => {
        const original = publication
        await verifyEntry(false)
        if (original) this.observeManifest(projectId, pageId, original)
      }} : {}),
      ...(published ? {resolveSource: async (): Promise<PageRuntimeSource> => {
        const generation = runtime.generation
        const proof = reloadProof ?? await readPublishedProof()
        reloadProof = undefined
        publication = acceptPublishedProof(proof, generation)
        receipt = proof.receipt
        return {
          mode: 'published' as const,
          sourceRevision: publication.manifest.sourceRevision,
          publicationRef: publication.publicationRef,
          scenarioIds: call.ids,
        }
      }} : {resolveSource: (): Promise<PageRuntimeSource> => {
        assertCallCurrent()
        return Promise.resolve({
          mode: 'design' as const,
          sourceRevision: `working:${projectId}:${page.pageId}:${runtime.instanceId}:${runtime.generation}`,
          publicationRef: null,
          scenarioIds: call.ids,
        })
      }}),
      loadTool: async () => {
        assertSourceCurrent()
        const currentPublication = publication
        const currentReceipt = receipt
        const batchReader = this.options.readPageFiles
        if (!reader && !batchReader && currentReceipt?.state !== 'READY') throw new Error('未注入工具文件读取器')
        const generation = runtime.generation
        // 场景核验、批读和逐文件摘要均会让出执行权。先固定本次发布的文件证明和回执正文。
        const fileProofs = new Map(currentPublication?.manifest.files.map(file => [file.fileName, file.sha256]))
        const receiptFiles = new Map(currentReceipt?.state === 'READY'
          ? (currentReceipt.files ?? []).map(file => [file.fileName, file.text])
          : [])
        const nextPagedata = new Map<string, RuntimePagePublicationPagedata>()
        const nextDataset = new Map<string, RuntimePagePublicationDataset>()
        if (currentPublication) {
          const manifest = currentPublication.manifest
          if (runtime.source.mode !== 'published'
            || manifest.sourceRevision !== runtime.source.sourceRevision
            || currentPublication.publicationRef !== runtime.source.publicationRef) {
            throw new Error('PAGE_PUBLICATION_SCOPE_STALE: 运行来源与 manifest 不一致')
          }
          for (const file of PAGE_TOOL_FILE_NAMES) {
            const matches = manifest.files.filter(item => item.fileName === file)
            if (matches.length !== 1) throw new Error(`PAGE_PUBLICATION_MANIFEST_MISSING: manifest 缺少 ${file}`)
          }
          const usesDataset = manifest.schemaVersion !== 1
          const scenarioSnapshots = usesDataset ? manifest.dataset : manifest.pagedata
          const hasIncompatibleProof = usesDataset
            ? Object.hasOwn(manifest, 'pagedata')
            : Object.hasOwn(manifest, 'dataset')
          if (manifest.files.length !== PAGE_TOOL_FILE_NAMES.length
            || scenarioSnapshots.length !== call.ids.length
            || new Set(scenarioSnapshots.map(item => item.scenarioId)).size !== scenarioSnapshots.length
            || hasIncompatibleProof) {
            throw new Error('PAGE_PUBLICATION_MANIFEST_CONFLICT: manifest 文件快照不完整')
          }
          for (const scenarioId of call.ids) {
            if (usesDataset) {
              const snapshot = manifest.dataset.find(item => item.scenarioId === scenarioId)
              if (!snapshot) throw new Error(`PAGE_PUBLICATION_MANIFEST_MISSING: manifest 缺少 ${scenarioId} Dataset proof`)
              if ((manifest.schemaVersion === 3) !== (typeof snapshot.text === 'string')) {
                throw new Error('PAGE_PUBLICATION_MANIFEST_CONFLICT: Dataset 原文与发布清单版本不一致')
              }
              const captured = Object.freeze({...snapshot})
              if (manifest.schemaVersion === 3 && (captured.fileName !== `${scenarioId}.dataset.json`
                || captured.modelBindingVersion !== 2 || typeof captured.modelBindingSha256 !== 'string'
                || !/^[a-f0-9]{64}$/.test(captured.modelBindingSha256))) {
                throw new Error(`PAGE_PUBLICATION_MANIFEST_CONFLICT: ${scenarioId} Dataset 文件身份或执行证明无效`)
              }
              nextDataset.set(scenarioId, captured)
            } else {
              const snapshot = manifest.pagedata.find(item => item.scenarioId === scenarioId)
              if (!snapshot) throw new Error(`PAGE_PUBLICATION_MANIFEST_MISSING: manifest 缺少 ${scenarioId} pagedata proof`)
              nextPagedata.set(scenarioId, Object.freeze({...snapshot}))
            }
          }
          // 第一版清单同样先核对整组正文与场景归属，装配器只收到本次已校验的快照。
          for (const snapshot of nextPagedata.values()) {
            const {scenarioId, text, version, sourceRevision} = snapshot
            if (!Number.isSafeInteger(version) || version < 0 || snapshot.fileName !== `${version}__pagedata.json`
              || typeof sourceRevision !== 'string' || sourceRevision.length === 0 || sourceRevision.trim() !== sourceRevision || typeof text !== 'string') {
              throw new Error(`PAGE_PUBLICATION_MANIFEST_CONFLICT: ${scenarioId} pagedata 快照版本无效`)
            }
            await this.proofText(text, snapshot.sha256, `${scenarioId}/pagedata.json`)
            try {
              // 表内模型与视图由宿主装配器验证，发布入口只认共享场景身份和表集合。
              const definition: unknown = parseJsonValue(text)
              if (!isRecord(definition) || definition['scenarioId'] !== scenarioId || !isRecord(definition['tables'])) {
                throw new Error('场景身份或表集合不符')
              }
            } catch (cause) {
              throw new Error(`PAGE_PUBLICATION_PROOF_CONFLICT: ${scenarioId}/pagedata.json 场景定义无效`, {cause})
            }
          }
          // 伴随场景也须先通过正文校验，避免其他场景提前查询正式资源。
          for (const snapshot of nextDataset.values()) {
            if (snapshot.text === undefined) continue
            await this.proofText(snapshot.text, snapshot.sha256, snapshot.fileName)
            if (parseRuntimeDataSetPlanFile(snapshot.text, snapshot.scenarioId).contentHash !== snapshot.sourceRevision) {
              throw new Error(`PAGE_PUBLICATION_PROOF_CONFLICT: ${snapshot.fileName} 来源修订不一致`)
            }
          }
        }
        assertGenerationCurrent(generation)
        assertSourceCurrent()
        const commands = PAGE_TOOL_FILE_NAMES.map(fileName => ({
          projectId, pageId: page.pageId, fileName,
          ...(currentPublication ? {versionId: currentPublication.publicationRef} : {}),
        }))
        const texts: readonly unknown[] = currentReceipt?.state === 'READY'
          ? commands.map(command => receiptFiles.get(command.fileName))
          : batchReader ? [...await batchReader(commands)] : reader ? await Promise.all(commands.map(reader)) : []
        assertGenerationCurrent(generation)
        assertSourceCurrent()
        if (texts.length !== commands.length) throw new Error('工具文件读取结果数量不符')
        for (const [index, command] of commands.entries()) {
          const text = texts[index]
          if (typeof text !== 'string') throw new Error('工具文件读取结果缺少文本')
          const proof = fileProofs.get(command.fileName)
          if (currentPublication && !proof) throw new Error(`PAGE_PUBLICATION_MANIFEST_MISSING: manifest 缺少 ${command.fileName}`)
          if (proof) await this.proofText(text, proof, command.fileName)
        }
        assertGenerationCurrent(generation)
        assertSourceCurrent()
        for (const [index, command] of commands.entries()) {
          const text = texts[index]
          if (typeof text !== 'string') throw new Error('工具文件读取结果缺少文本')
          page.hydrateFileText(command.fileName, text)
          if (currentPublication && command.fileName === 'rule.json') verifiedRule = {generation, text}
        }
        page.markLoaded()
        pagedata = nextPagedata
        dataset = nextDataset
        return page
      },
      loadScenario: async scenarioId => {
        assertSourceCurrent()
        if (!this.options.loadScenario) throw new Error('未注入场景运行装配器')
        const snapshot = pagedata.get(scenarioId)
        const datasetSnapshot = dataset.get(scenarioId)
        return this.options.loadScenario({
          projectId, scenarioId, source: runtime.source,
          ...(datasetSnapshot ? {dataset: datasetSnapshot} : snapshot ? {pagedata: snapshot} : {}),
        })
      },
      bindScenarioGuard(dataSet, generation) {
        assertGenerationCurrent(generation)
        assertSourceCurrent()
        if (published) dataSet.bindFormalQueryGuard(() => {
          assertGenerationCurrent(generation)
          assertRegisteredNodeCurrent()
          prepared?.assertCurrent()
          receipt?.assertCurrent()
          publication?.assertCurrent()
        })
      },
    }))
    const view = markRaw(defineComponent({ name: `PageCall_${runtime.instanceId.replaceAll('-', '_')}`,
      setup: (_props, { expose }) => {
        const renderer = ref<ComponentPublicInstance>()
        expose({ reload: async () => {
          runtime.assertCanLeave()
          const generation = runtime.generation
          await this.options.refreshRoutes()
          assertGenerationCurrent(generation)
          if (published) assertCallCurrent()
          // 刷新路由期间正式指针可能回退，销毁原数据集前再核实冲突是否解除。
          if (conflictGeneration === generation) {
            const latest = await checkLatestPublication()
            assertGenerationCurrent(generation)
            if (typeof latest !== 'object') throw new PagePublicationSnapshotConflictError()
            // 本次重载同步进入 resolveSource，沿用刚核验的清单及回执，避免再读指针切换版本。
            acceptPublishedProof(latest, generation)
            reloadProof = latest
          }
          try {await runtime.reload()} finally {reloadProof = undefined}
          const reload: unknown = renderer.value === undefined ? undefined : Reflect.get(renderer.value, 'reload')
          if (typeof reload !== 'function') throw new Error('页面渲染器缺少 reload 能力')
          await Reflect.apply(reload, renderer.value, [])
        } })
        const nodeId = route.meta['nodeId'], scenarioId = route.meta['blueprintScenarioId']
        const capability = prepared?.createHost?.(runtime) ?? (published && !prepared
          && typeof nodeId === 'string' && nodeId.trim() && typeof scenarioId === 'string' && scenarioId === call.main
          ? this.options.createPublishedHost?.({
            runtime, projectId, nodeId, scenarioId,
            verifyEntry:()=>verifyEntry(true),
            readRule() {
              assertSourceCurrent()
              if (!runtime.isLoaded || runtime.source.mode !== 'published' || !publication
                || verifiedRule?.generation !== runtime.generation || page.isDirty()
                || page.getFileText('rule.json') !== verifiedRule.text) throw Error('PAGE_HOST_SOURCE_STALE')
              return verifiedRule.text
            },
          }) : undefined)
        if (capability && capability.runtime !== runtime) throw new Error('PAGE_HOST_RUNTIME_MISMATCH')
        const host = capability && {
          runtime,
          ...(capability.supportsCommand ? {supportsCommand: capability.supportsCommand.bind(capability)} : {}),
          assertCurrent() {
            assertSourceCurrent()
            capability.assertCurrent()
          },
          invoke: (name: string, input: unknown, signal: AbortSignal) => capability.invoke(name, input, signal),
        }
        return () => h(this.options.pageComponent, {
          ref: renderer, pageRuntime: runtime, routeSnapshot: route,
          ...(host ? {host} : {}),
        })
      } }))
    return { runtime, view, route, nodeId: String(route.meta['nodeId']), key,
      ...(published ? {checkPublication, verifyDelivery:()=>verifyEntry(true), isBindingAvailable, onApplicationNavigation(tree: RuntimeNavigation) {
        if (tree.projectId === projectId && !matchesRegisteredNode(tree)) publishedBindingInvalidated = true
      }} : {}),
      ...(prepared || published ? {assertCurrent: assertSourceCurrent} : {}) }
  }

  /** 记录已提交的同应用授权投影，后台实例也不能借之后恢复的投影继续旧读取。 */
  acceptApplicationNavigation(tree: RuntimeNavigation): void {
    for (const entry of this.pageInstances.values()) entry.onApplicationNavigation?.(tree)
  }

  /** 返回该路由页面实例对应的包装视图组件。 */
  getPageRuntimeView(route: RouteLocationNormalizedLoaded): Component | undefined {
    const runtime = this.getPageRuntime(route)
    return runtime === undefined ? undefined : [...this.pageInstances.values()].find(entry => entry.runtime === runtime)?.view
  }

  /** 列出已打开实例的视图组件名。 */
  getPageRuntimeNames(): string[] { return [...this.pageInstances.values()].map(entry => entry.view.name ?? '') }
  /** 按实例 ID 查找已打开的页面实例。 */
  getPageRuntimeById(instanceId: string): PageRuntime | undefined { return [...this.pageInstances.values()].find(entry => entry.runtime.instanceId === instanceId)?.runtime }

  /** 关闭并释放实例；有未保存修改时抛错。 */
  closePageRuntime(instanceId: string): void {
    const entry = [...this.pageInstances.values()].find(item => item.runtime.instanceId === instanceId)
    if (!entry) return
    entry.runtime.assertCanLeave()
    entry.runtime.dispose()
    this.pageInstances.delete(entry.key)
  }

  /** 任一实例有未保存修改时抛错。 */
  assertPageRuntimesClean(): void {
    for (const entry of this.pageInstances.values()) entry.runtime.assertCanLeave()
  }

  /** 确认全部干净后释放所有实例。 */
  disposePageRuntimes(): void {
    this.assertPageRuntimesClean()
    this.invalidatePageRuntimes()
  }

  /** 正式执行域失效后释放原调用，旧草稿和回执不能进入新的身份。 */
  invalidatePageRuntimes(): void {
    // 首页在路由提交前尚未进入实例表，切域时也必须释放其加载和移交资格。
    const pending = [...this.pendingHomes]
    this.pendingHomes.clear()
    for (const runtime of pending) runtime.dispose()
    for (const entry of this.pageInstances.values()) entry.runtime.dispose()
    this.pageInstances.clear()
  }

  /** 无来源保证的文件提示只能核验当前已打开的发布调用。 */
  async checkPublishedPageConfiguration(route: RouteLocationNormalizedLoaded, pageId: string) {
    if (route.meta['type'] !== 'config-page') return undefined
    try {
      const binding = this.resolveBinding(route)
      if (binding.pageId !== pageId) return undefined
      return await this.pageInstances.get(binding.key)?.checkPublication?.()
    } catch {return undefined}
  }
}

/** 同工具多节点可以复用路由对象。宿主、发布回读、后台查询和渲染须使用原调用的身份。 */
function captureCallRoute(route: RouteLocationNormalizedLoaded): RouteLocationNormalizedLoaded {
  const meta = {...route.meta}
  const tool: unknown = meta['tool']
  if (tool !== null && typeof tool === 'object') meta['tool'] = Object.freeze({...tool})
  const querySnapshot: LocationQuery = {}
  for (const [name, value] of Object.entries(route.query)) {
    const copied = Array.isArray(value) ? [...value] : value
    if (Array.isArray(copied)) Object.freeze(copied)
    querySnapshot[name] = copied
  }
  const paramsSnapshot: RouteParams = {}
  for (const [name, value] of Object.entries(route.params)) {
    const copied = Array.isArray(value) ? [...value] : value
    if (Array.isArray(copied)) Object.freeze(copied)
    paramsSnapshot[name] = copied
  }
  return Object.freeze({ ...route, params: Object.freeze(paramsSnapshot),
    query: Object.freeze(querySnapshot), meta: Object.freeze(meta) })
}
