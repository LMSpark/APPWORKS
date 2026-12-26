/**
 * @module @spark-appworks/spark-component:page/context/buildPageContext
 * 职责：提供 build Page Context 在 spark-component 渲染体系中的辅助能力，连接配置、上下文和组件运行时。
 * 边界：只服务 component-runtime，不绕过 DataViewKey/DataSet 管线，也不承担应用路由职责。
 * AI用途：排查组件配置、运行态上下文或渲染注册关系时，用本模块确认局部语义。
 */
/**
 * 脚本沙箱上下文（PageContext）构建工厂
 *
 * 构建传入 `with (__ctx)` 沙箱的完整上下文对象。
 * 数据与服务能力由当前页面调用持有，关闭后旧脚本失效。
 */

import { h, type Ref } from 'vue'
import type { PageServiceCapability, PageComponentRegistry, PageComponentApiEntry } from '../../core/capability-keys.js'
import type { ContextSnapshot } from '@spark-appworks/spark-utils'
import type { PageRoute } from '../../runtime'
import type { PageRuntime } from '@spark-appworks/spark-project-model'
import { SparkData, type DataViewKey } from '@spark-appworks/spark-data'
import type { PageContext } from './types'
import { pageLogger } from '../services/pageLogger'
function createScriptConsole(): Pick<Console, 'log' | 'info' | 'warn' | 'error' | 'debug'> {
  return {
    log: (...args: unknown[]) => { pageLogger.info('[script]', ...args) },
    info: (...args: unknown[]) => { pageLogger.info('[script]', ...args) },
    warn: (...args: unknown[]) => { pageLogger.warn('[script]', ...args) },
    error: (...args: unknown[]) => { pageLogger.error('[script]', ...args) },
    debug: (...args: unknown[]) => { pageLogger.debug('[script]', ...args) },
  }
}

// ─── 共享基础上下文（两条渲染线共用）────────────────────────────────────

/**
 * 本次页面调用的命令宿主。渲染器和应用运行池共用同一合同。
 * 缺少来源的命令不得派发，已装配的命令仍由原业务入口核验输入和权限。
 */
export type PageCommandHost = Readonly<{
  /** 命令归属的唯一页面实例。 */
  runtime: PageRuntime
  /** 核对发布来源、执行域和宿主是否仍属于本次调用。 */
  assertCurrent(): void
  /** 同步核对命令和固定动作标识。按钮传输入声明，派发传实际输入。不得执行查询或以此代替业务校验。 */
  supportsCommand?(name: string, input?: unknown): boolean
  /** 仅在当前实例派发，响应取消信号并保留原回执。 */
  invoke(name: string, input: unknown, signal: AbortSignal): unknown
}>

/** buildPageContext 所需的依赖引用 */
type PageContextDeps = {
  /** 当前页面调用及其场景数据 owner。 */
  pageRuntime: PageRuntime
  /** 页面运行时按实例注入的宿主能力。 */
  host?: PageCommandHost
  /** 关闭实例或切换查询时使用的取消信号。 */
  signal: AbortSignal
  /** 固定发起交互或宿主命令的标签激活期，停用或重载后丢弃原结果。 */
  captureInteraction?: () => () => void
  /** 仅用于可撤销的页面选择器。重新激活时按次获取新信号。 */
  getSelectionSignal?: () => AbortSignal | undefined
    /** 本次页面调用向脚本提供的路由信息。 */
pageRoute: PageRoute
    /** 承载当前页面内容的元素引用，尚未挂载时可为空。 */
pageContainer: Ref<HTMLElement | null>
    /** 宿主装配给本次页面的消息、交互和导航等服务。 */
pageService: PageServiceCapability
  /** 页面级组件注册中心 getter（可选） */
  getComponentRegistry?: () => PageComponentRegistry | null
  /** 构建时捕获当前调用的模块上下文快照。 */
  getModuleContext?: () => ContextSnapshot | null}

/** 脚本可以保存或解构组件方法。按本次登记包装，保留原接收者，不修改组件提供的只读对象。 */
function scriptApi(api: unknown, check: () => void): unknown {
  const methods = new WeakMap<object, (...args: unknown[]) => unknown>()
  const guard = (value: unknown): unknown => {
    if (typeof value !== 'function') return value
    const previous = methods.get(value)
    if (previous) return previous
    const invoke = (...args: unknown[]): unknown => {
      check()
      const result: unknown = Reflect.apply(value, api, args)
      return result
    }
    methods.set(value, invoke)
    return invoke
  }
  if (api === null || typeof api !== 'object') return guard(api)
  const exposed = {}
  for (const key of Reflect.ownKeys(api)) {
    Object.defineProperty(exposed, key, {
      enumerable: Reflect.getOwnPropertyDescriptor(api, key)?.enumerable === true,
      get() { check(); return guard(Reflect.get(api, key)) },
    })
  }
  return exposed
}

function createComponentAccess(getRegistry: () => PageComponentRegistry | null): PageContext['$components'] {
  const handles = new WeakMap<PageComponentApiEntry, unknown>()
  function expose(registry: PageComponentRegistry, entry: PageComponentApiEntry) {
    if (!handles.has(entry)) {
      const check = () => {
        if (getRegistry() !== registry || !registry.listApis(entry.type).includes(entry)) {
          throw Error('PAGE_RUNTIME_STALE: 组件登记已失效')
        }
      }
      handles.set(entry, scriptApi(entry.api, check))
    }
    return handles.get(entry)
  }
  function getApi<T = unknown>(id: string): T | null
  function getApi(id: string): unknown {
    const registry = getRegistry()
    const entry = registry?.listApis().find(item => item.id === id)
    return registry && entry ? expose(registry, entry) ?? null : null
  }
  function getApisByType<T = unknown>(type: string): T[]
  function getApisByType(type: string): unknown[] {
    const registry = getRegistry()
    return registry ? registry.listApis(type).map(entry => expose(registry, entry)) : []
  }
  return {
    get: id => getRegistry()?.getInstance(id) ?? null,
    list: type => getRegistry()?.listInstances(type) ?? [],
    getApi,
    getApisByType,
  }
}

/**
 * 构建脚本沙箱上下文
 */
export function buildPageContext(deps: PageContextDeps): PageContext {
  const { pageRuntime, pageRoute, pageContainer, pageService } = deps
  const timeouts = new Set<number>()
  const intervals = new Set<number>()
  const generation = pageRuntime.generation
  const moduleContext = deps.getModuleContext?.() ?? null
  const assertCurrent = () => { if (deps.signal.aborted || pageRuntime.destroyed || pageRuntime.generation !== generation) throw new Error("PAGE_RUNTIME_STALE: 页面脚本已失效") }
  deps.signal.addEventListener("abort", () => {
    for (const id of timeouts) window.clearTimeout(id)
    for (const id of intervals) window.clearInterval(id)
    timeouts.clear(); intervals.clear()
  }, { once: true })
  async function interact<T>(open: () => Promise<T>): Promise<T> {
    const checkActivation = deps.captureInteraction?.()
    const check = () => { checkActivation?.(); assertCurrent() }
    check()
    try {
      return await open()
    } finally {
      check()
    }
  }
  const inputs = pageRuntime.call.pageInputs ?? Object.freeze({})
  const scriptConsole = createScriptConsole()
  // 重载可复用登记表和容器，脚本保存的查询函数每次使用时都要核原调用。
  const componentAccess = createComponentAccess(() => {
    assertCurrent()
    deps.captureInteraction?.()()
    return deps.getComponentRegistry?.() ?? null
  })
  const currentContainer = () => {
    assertCurrent()
    return pageContainer.value
  }

  return {
    get $moduleContext() { assertCurrent(); return moduleContext },
    $components: componentAccess,

    $route:       pageRoute,
    $el:          currentContainer,
    $query:       (selector: string) => currentContainer()?.querySelector(selector) ?? null,
    $queryAll:    (selector: string) => {
      return currentContainer()?.querySelectorAll(selector)
        ?? document.createDocumentFragment().querySelectorAll(selector)
    },

    $page: {
      get inputs() { assertCurrent(); return inputs },
      copyText(text) { return interact(() => pageService.copyText(text)) },
      showMessage(...args) { assertCurrent(); pageService.showMessage(...args) },
      showConfirm(...args) { return interact(() => pageService.showConfirm(...args)) },
      showPrompt(...args) { return interact(() => pageService.showPrompt(...args)) },
      showAlert(...args) { return interact(() => pageService.showAlert(...args)) },
      showDialog(...args) { return interact(() => pageService.showDialog(...args)) },
      selectEntities(options) {
        return interact(async () => {
          const signals = [deps.signal]
          const activation = deps.getSelectionSignal?.()
          if (activation) signals.push(activation)
          if (options.signal) signals.push(options.signal)
          const signal = AbortSignal.any(signals)
          // 宿主可能忽略取消信号。异步返回时重新读取，不沿用派发前的状态。
          const cancelled = () => signal.aborted
          if (cancelled()) return null
          try {
            const result = await pageService.selectEntities({...options, signal})
            return cancelled() ? null : result
          } catch (error) {
            if (cancelled()) return null
            throw error
          }
        })
      },
      browseFiles(...args) { return interact(() => pageService.browseFiles(...args)) },
      downloadFile(...args) { return interact(() => pageService.downloadFile(...args)) },
      uploadFiles(...args) { return interact(() => pageService.uploadFiles(...args)) },
      showLoading(...args) { assertCurrent(); pageService.showLoading(...args) },
      navigate(...args) { assertCurrent(); return pageService.navigate(...args) },
      openUrl(...args) { return interact(() => pageService.openUrl(...args)) },
      assignUrl(...args) { return interact(() => pageService.assignUrl(...args)) },
      replaceUrl(...args) { return interact(() => pageService.replaceUrl(...args)) },
      toggleFullscreen() { return interact(() => pageService.toggleFullscreen()) },
      readDesktopNotificationPermission() { assertCurrent(); return pageService.readDesktopNotificationPermission() },
      requestDesktopNotificationPermission() { return interact(() => pageService.requestDesktopNotificationPermission()) },
      showDesktopNotification(...args) { return interact(() => pageService.showDesktopNotification(...args)) },
      getDataSet(scenarioId: string) { assertCurrent(); return pageRuntime.getDataSet(scenarioId) },
      resolveView(binding: DataViewKey) { assertCurrent(); return pageRuntime.resolveView(binding) },
      async invokeHostCommand(name, input) {
        const host = deps.host
        const checkActivation = deps.captureInteraction?.()
        const assertHost = () => {
          checkActivation?.()
          assertCurrent()
          if (host?.runtime !== pageRuntime || pageRuntime.source.mode === 'preview') throw new Error('PAGE_HOST_COMMAND_UNAVAILABLE')
          host.assertCurrent()
          return host
        }
        const current = assertHost()
        if (current.supportsCommand && !current.supportsCommand(name, input)) throw new Error('PAGE_HOST_COMMAND_UNAVAILABLE')
        try {
          return await current.invoke(name, input, deps.signal)
        } finally {
          // 已发操作仍归宿主，停用的页面不再消费成功或失败结果。
          assertHost()
        }
      },
    },
    console: scriptConsole,
    SparkData,
    h,

    // Timer APIs — safe wrappers delegating to global timers
    setTimeout: (handler: (...args: unknown[]) => void, timeout?: number) => {
      assertCurrent()
      const id = window.setTimeout(() => { timeouts.delete(id); if (!deps.signal.aborted && !pageRuntime.destroyed && pageRuntime.generation === generation) handler() }, timeout)
      timeouts.add(id); return id
    },
    clearTimeout: (id?: number) => { window.clearTimeout(id); if (id !== undefined) timeouts.delete(id) },
    setInterval: (handler: (...args: unknown[]) => void, timeout?: number) => {
      assertCurrent()
      const id = window.setInterval(() => { if (!deps.signal.aborted && !pageRuntime.destroyed && pageRuntime.generation === generation) handler() }, timeout)
      intervals.add(id); return id
    },
    clearInterval: (id?: number) => { window.clearInterval(id); if (id !== undefined) intervals.delete(id) },
  }
}


