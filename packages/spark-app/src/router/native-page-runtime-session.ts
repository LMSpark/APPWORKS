/**
 * @module @spark-appworks/spark-app:router/native-page-runtime-session
 * 职责：原生 Vue 页共用的 PageRuntime 创建、提供、换目标失效与释放。
 * 边界：不注册路由、不换接领域页面；配置页继续走 PageRuntimePool。
 * AI用途：原生页需要同一调用身份复用实例、目标切换后停旧写入时，用本模块。
 */
import type {DataViewKey} from '@spark-appworks/spark-data'
import {capturePageRuntimeCall, PageRuntime, type PageRuntimeOptions} from '@spark-appworks/spark-project-model'

/** 原生页一次调用的固定身份；targetId 是业务目标，不是第二个场景身份。tool 与 pageId 二选一。 */
export type NativePageRuntimeIdentity = Readonly<{
  /** 定位本次调用关联的页面工具标识。 */
  pageId?: string
  /** 原生页面实例使用的页面工具身份。 */
  tool?: PageRuntimeOptions['tool']
  /** 本次调用显式声明的场景集合。 */
  scenarioIds: readonly string[]
  /** 允许使用短绑定的主场景标识。 */
  mainScenarioId?: string
  /** 本次调用声明但推迟加载的场景。 */
  deferredScenarioIds?: readonly string[]
  /** 由页面指定的可选视图完整键，缺失只阻断对应区块。 */
  optionalViewKeys?: readonly DataViewKey[]
  /** 本次原生页面处理的业务目标标识，独立于场景身份。 */
  targetId?: string
  /** 分别传给已声明场景的装载输入。 */
  scenarioInputs?: PageRuntimeOptions['scenarioInputs']
  /** 宿主核定的节点声明与实参，按声明分别交给页面和命名视图。 */
  nodeInputs?: PageRuntimeOptions['nodeInputs']
  /** 本次调用装配使用的内容来源。 */
  source?: PageRuntimeOptions['source']
  /** 装配前解析当前调用的真实来源。 */
  resolveSource?: PageRuntimeOptions['resolveSource']
}>

/** 创建原生 PageRuntime 所需的调用身份与装配回调。 */
export type NativePageRuntimeAcquireInput = NativePageRuntimeIdentity & Readonly<{
  /** 为指定场景创建本次调用独有的数据空间。 */
  loadScenario: PageRuntimeOptions['loadScenario']
}>

/** 把当前实例提供给页面能力树；换目标或释放时先 remove。 */
export type NativePageRuntimeBinder = Readonly<{
  /** 向当前原生页面提供已装配的运行实例。 */
  provide(runtime: PageRuntime): void
  /** 解绑原生页面先前持有的运行实例。 */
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

/** 已登记的内部页引用。节点、页面与场景分别核对，打开方式只控制布局。 */
export type NativeChildReference = Readonly<{
  /** 当前功能的正式子节点键。 */
  nodeId: string
  /** 原生页面登记路径。 */
  pageId: string
  /** 子页加载的数据空间。 */
  scenarioId: string
  /** 仅在发起页内交付，不创建路由。 */
  mode: 'embedded' | 'modal'
}>

/** 同一发起入口的授权读取和同步执行域检查。 */
type NativeChildRequest = Readonly<{
  /** 读取原入口、子节点和当前人的适用引用。 */
  resolve: () => Promise<NativeChildReference>
  /** 检查原路由、当前人及执行域。 */
  assertCurrent: () => void
}>

/** 父页面的一次内部调用。各次关闭与复查互相独立。 */
export type NativeChildCall = Readonly<{
  /** 首次获准的准确目标。 */
  reference: NativeChildReference
  /** 请求派发及接收前同步检查发起实例、代次和执行域。 */
  assertCurrent: () => void
  /** 加载、提交和回传时重读当前人许可与原引用。 */
  verify: () => Promise<void>
  /** 取消或完成后永久关闭，原页面的其他调用不受影响。 */
  release: () => void
}>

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

  /** 从已经加载的发起实例捕获内部调用。旧检查迟回或引用变化均不得向新实例回传。 */
  async openChild(input: NativeChildRequest): Promise<NativeChildCall> {
    const parent = this.#runtime
    if (!parent?.isLoaded) throw Error('发起页尚未加载')
    const live = capturePageRuntimeCall(parent)
    let released = false
    const release = (): void => { released = true }
    const assertCurrent = (): void => {
      if (released || !live() || !this.isCurrent(parent)) throw Error('子页面原调用已失效')
      try { input.assertCurrent() } catch (cause) { release(); throw cause }
    }
    const read = async (): Promise<NativeChildReference> => {
      assertCurrent()
      const next = await input.resolve()
      assertCurrent()
      if (![next.pageId, next.nodeId, next.scenarioId].every(id => typeof id === 'string' && id.length > 0 && id.trim() === id)
        || !['modal','embedded'].includes(next.mode)) throw Error('内部页面引用不完整')
      return Object.freeze({...next})
    }
    const reference = await read()
    const verify = async (): Promise<void> => {
      try {
        const current = await read()
        if (current.pageId !== reference.pageId || current.nodeId !== reference.nodeId
          || current.scenarioId !== reference.scenarioId || current.mode !== reference.mode) throw Error('子页面引用已改变，请重新打开')
      } catch (cause) { release(); throw cause }
    }
    return Object.freeze({reference, assertCurrent, verify, release})
  }

  /** 仅当该实例仍是本会话当前 owner 时为 true。 */
  isCurrent(runtime: PageRuntime): boolean {
    return this.#runtime === runtime && !runtime.destroyed
  }

  /** 释放当前实例并撤销提供；迟到装配由 PageRuntime 拒绝。 */
  dispose(): void { this.release() }

  private release(): void {
    const current = this.#runtime
    if (!current) return
    this.#runtime = undefined
    this.#key = undefined
    try { this.#binder?.remove() }
    finally { current.dispose() }
  }
}
