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
import { SparkData } from '@spark-appworks/spark-data'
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

/** buildPageContext 所需的依赖引用 */
type PageContextDeps = {
  /** 当前页面调用及其场景数据 owner。 */
  pageRuntime: PageRuntime
  host?: Readonly<{
    runtime: PageRuntime
    assertCurrent(): void
    invoke(name: string, input: unknown, signal: AbortSignal): unknown
  }>
  signal: AbortSignal
  /** 固定发起交互或宿主命令的标签激活期，停用或重载后丢弃原结果。 */
  captureInteraction?: () => () => void
  /** 仅用于可撤销的页面选择器。重新激活时按次获取新信号。 */
  getSelectionSignal?: () => AbortSignal | undefined
    /** page Route 字段。 */
pageRoute: PageRoute
    /** page Container 字段。 */
pageContainer: Ref<HTMLElement | null>
    /** page Service 字段。 */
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
      async copyText(text) { assertCurrent(); await pageService.copyText(text); assertCurrent() },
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
      async uploadFiles(...args) { assertCurrent(); const value = await pageService.uploadFiles(...args); assertCurrent(); return value },
      showLoading(...args) { assertCurrent(); pageService.showLoading(...args) },
      navigate(...args) { assertCurrent(); pageService.navigate(...args) },
      getDataSet(scenarioId: string) { assertCurrent(); return pageRuntime.getDataSet(scenarioId) },
      resolveView(binding: string) { assertCurrent(); return pageRuntime.resolveView(binding) },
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


