/**
 * @module @spark-appworks/spark-app:router/native-page-runtime-session
 * 职责：原生 Vue 页共用的 PageRuntime 创建、提供、换目标失效与释放。
 * 边界：不注册路由、不换接领域页面；配置页继续走 PageRuntimePool。
 * AI用途：原生页需要同一调用身份复用实例、目标切换后停旧写入时，用本模块。
 */
import {PageRuntime, type PageRuntimeOptions} from '@spark-appworks/spark-project-model'

/** 原生页一次调用的固定身份；targetId 是业务目标，不是第二个场景身份。tool 与 pageId 二选一。 */
export type NativePageRuntimeIdentity = Readonly<{
  pageId?: string
  tool?: PageRuntimeOptions['tool']
  scenarioIds: readonly string[]
  mainScenarioId?: string
  deferredScenarioIds?: readonly string[]
  /** 由页面指定的可选视图完整键，缺失只阻断对应区块。 */
  optionalViewKeys?: readonly string[]
  targetId?: string
  scenarioInputs?: PageRuntimeOptions['scenarioInputs']
  /** 宿主核定的节点声明与实参，按声明分别交给页面和命名视图。 */
  nodeInputs?: PageRuntimeOptions['nodeInputs']
  source?: PageRuntimeOptions['source']
  resolveSource?: PageRuntimeOptions['resolveSource']
}>

/** 创建原生 PageRuntime 所需的调用身份与装配回调。 */
export type NativePageRuntimeAcquireInput = NativePageRuntimeIdentity & Readonly<{
  loadScenario: PageRuntimeOptions['loadScenario']
}>

/** 把当前实例提供给页面能力树；换目标或释放时先 remove。 */
export type NativePageRuntimeBinder = Readonly<{
  provide(runtime: PageRuntime): void
  remove(): void
}>

function identityKey(input: NativePageRuntimeIdentity, call?: PageRuntime['call']): string {
  return JSON.stringify([
    input.pageId,
    [...input.scenarioIds],
    input.mainScenarioId ?? null,
    input.deferredScenarioIds ? [...input.deferredScenarioIds] : null,
    call?.optionalViewKeys ?? null,
    input.targetId ?? null,
    call?.scenarioInputs ?? null,
    call?.pageInputs ?? null, call?.viewInputs ?? null,
    input.source ?? null,
  ])
}

/** 原生页 PageRuntime 会话：同一身份复用，换目标先释放旧实例。 */
export class NativePageRuntimeSession {
  #runtime: PageRuntime | undefined = undefined
  #key: string | undefined = undefined
  readonly #binder: NativePageRuntimeBinder | undefined

  /** 接收宿主可选的运行实例绑定函数，创建会话时尚未打开页面。 */
  constructor(binder?: NativePageRuntimeBinder) {
    this.#binder = binder
  }

  /** 当前仍由本会话持有的运行实例。 */
  get runtime(): PageRuntime | undefined { return this.#runtime }

  /**
   * 系统页按同一路由身份复用；三文件工具每次新建。
   * 身份变化或新工具先释放旧实例。tool 与 pageId 不能同时给出或同时缺失。
   */
  acquire(input: NativePageRuntimeAcquireInput): PageRuntime {
    const tool = input.tool
    const pageId = input.pageId
    if ((tool !== undefined) === (pageId !== undefined)) throw new Error('页面工具与系统页pageId必须二选一')
    const options = {
      ...(input.nodeInputs === undefined ? {} : {nodeInputs: input.nodeInputs}),
      scenarioIds: input.scenarioIds,
      ...(input.optionalViewKeys === undefined ? {} : {optionalViewKeys:input.optionalViewKeys}),
      loadScenario: input.loadScenario,
      ...(input.mainScenarioId === undefined ? {} : {mainScenarioId: input.mainScenarioId}),
      ...(input.deferredScenarioIds === undefined ? {} : {deferredScenarioIds: input.deferredScenarioIds}),
      ...(input.scenarioInputs === undefined ? {} : {scenarioInputs: input.scenarioInputs}),
      ...(input.source === undefined ? {} : {source: input.source}),
      ...(input.resolveSource === undefined ? {} : {resolveSource: input.resolveSource}),
    }
    const create = () => tool !== undefined
      ? new PageRuntime({...options, tool})
      : new PageRuntime({...options, pageId: pageId ?? ''})
    // 实参先由 PageRuntime 校验并冻结，非法覆盖不能借已有实例跳过校验。
    const checked = options.nodeInputs === undefined && options.scenarioInputs === undefined && options.optionalViewKeys === undefined ? undefined : create()
    // 只有来源固定的原生页可留下复用键，避免同名工具被下一次原生调用接收。
    const key = tool === undefined && input.resolveSource === undefined ? identityKey(input, checked?.call) : undefined
    const current = this.#runtime
    if (key !== undefined && current && !current.destroyed && this.#key === key) {
      checked?.dispose()
      return current
    }
    try { current?.assertCanLeave() } catch (error) { checked?.dispose(); throw error }
    const runtime = checked ?? create()
    try { this.release() } catch (error) { runtime.dispose(); throw error }
    this.#runtime = runtime
    this.#key = key
    try {
      this.#binder?.provide(runtime)
    } catch (error) {
      // 宿主可能已部分提供实例。先撤销本次绑定，不让重试命中失败的实例。
      if (this.#runtime === runtime) {
        try { this.release() } catch (cleanup) {
          throw new AggregateError([error, cleanup], '页面实例提供与撤销均失败')
        }
      }
      throw error
    }
    return runtime
  }

  /** 仅当该实例仍是本会话当前 owner 时为 true。 */
  isCurrent(runtime: PageRuntime): boolean {
    return this.#runtime === runtime && !runtime.destroyed
  }

  /** 释放当前实例并撤销提供；迟到装配由 PageRuntime 拒绝。 */
  dispose(): void { this.release() }

  private release(): void {
    const current = this.#runtime
    this.#runtime = undefined
    this.#key = undefined
    try { this.#binder?.remove() }
    finally { current?.dispose() }
  }
}
