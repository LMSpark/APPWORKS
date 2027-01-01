/**
 * @module app:views/features/shared/runtime/use-feature-page-runtime
 * 职责：按导航身份装配功能页的正式运行实例并加载主视图；可在同一实例内一并装配伙伴数据空间。
 * 边界：校验导航身份并释放过期实例，不承载页面字段或业务数据副本；主场景始终是 scenarioId。
 * AI用途：原生功能页以一个主模型视图为入口时复用；navigationId 允许页面以独立导航身份消费其他空间。
 */
import {computed, onBeforeUnmount, ref, shallowRef, toValue, watch, type MaybeRefOrGetter, type Ref} from 'vue'
import {useRoute} from 'vue-router'
import {type PageRuntime, PageTool} from '@spark-appworks/spark-project-model'
import {NativePageRuntimeSession, useSystemPageDirtySource, type NativePageRuntimeIdentity} from '@spark-appworks/spark-app'
import {deepClone, isRecord} from '@spark-appworks/spark-utils'
import {buildDataViewKey, parseDataViewKey, RequestState, sameQueryReplacementValue, type DataView, type DataViewKey} from '@spark-appworks/spark-data'
import {PAGE_RUNTIME, useSparkComponent} from '@spark-appworks/spark-component'
import {loadLowcodeRuntimeScenario} from '@/platform-adapters/data-space/runtime'
import {buildApplicationPath, resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'

/** 一个原生功能页的正式数据身份及组件上下文。 */
type FeaturePageRuntimeOptions = Readonly<{
  /** 本页消费的正式数据空间身份。 */
  scenarioId: string
  /** 正式工具定义；与主场景共用同一运行实例。 */
  tool?: PageTool | ((navigationId: string) => PageTool)
  /** 需要指定旧入口时校验此节点键；省略时使用本次已解析的正式导航节点。 */
  navigationId?: string
  /** 主视图所属的正式模型名称，而非物理来源别名。 */
  modelName: MaybeRefOrGetter<string>
  /** 主视图命名键；默认 default。 */
  viewId?: MaybeRefOrGetter<string>
  /** 本页能力树节点类型，不作为数据身份。 */
  componentType: string
  /** 用于入口及主视图诊断的页面名称。 */
  title: string
  /** 与主视图同批读取 default 视图的选项模型；任一失败即入口失败，不使用旧候选。 */
  optionModels?: readonly string[]
  /** 同一运行实例一并装配的其他正式数据空间，组件以完整视图键消费；不改变主场景。 */
  peerScenarioIds?: readonly string[]
  /** 与主视图同批读取的完整视图键（可属伙伴空间）；任一失败即入口失败。 */
  optionViews?: readonly DataViewKey[]
  /** 独立区块的完整视图键，仅供这些区块使用的空间按需装配，失败不阻断主区。 */
  optionalViews?: readonly DataViewKey[]
  /** 已明确为并列的数据区分别呈现 DataView 查询状态。复合入口默认要求所有视图成功。 */
  independentInitialReads?: boolean
  /** 主视图及各选项视图首次查询前写入的查询参数；每次装配时取值，抛错即入口失败。 */
  queryContext?: () => SharedQueryContext
  /** 每次装配由宿主按正式入口提供节点声明与输入，不从地址推断。 */
  nodeInputs?: () => NonNullable<NativePageRuntimeIdentity['nodeInputs']>
  /** 明确选用本次原生导航的已验证工作 Plan。 */
  workingPlanRoute?: string
  /** 列表和详情可在首次读取前为自己的主视图声明投影或正式键过滤。 */
  prepareView?: (view: DataView) => void
  /** 当前实例仍持有未完成的业务操作时，暂停替换运行实例。 */
  preserveRuntime?: () => boolean
}>

/** 复合入口等候伙伴视图时保留每次首读的归属，包括同值重读和查询输入往返。 */
function observeRequiredInitialRead(view: DataView, title: string) {
  const key = buildDataViewKey(view.dataTable?.modelBinding?.modelName ?? view.tableName, view.viewId, view.getDataSet()?.scenarioId)
  let loaded = false, replaced = false
  let assertOriginalResult: (() => void) | undefined
  const invalidated = (cause?: unknown) => new Error(`${title}视图 ${key} 查询未完成（原查询已失效）`, {cause})
  const assertCurrent = () => {
    if (replaced || !loaded || view.destroyed || view.requestState !== RequestState.Loaded) throw invalidated()
    try {assertOriginalResult?.()} catch (cause) {throw invalidated(cause)}
  }
  const onState = (state: RequestState) => {
    if (loaded) {replaced = true; return}
    if (state !== RequestState.Loaded) return
    loaded = true
    try {
      if (view.resultKind !== undefined) assertOriginalResult = view.captureReadResult()
    } catch {replaced = true}
  }
  const onConfig = () => {
    if (!loaded || replaced) return
    // 正式结果可用自身证明判断查询身份；本地或空级联结果依赖本次配置与状态通知。
    if (!assertOriginalResult) {replaced = true; return}
    try {assertCurrent()} catch {replaced = true}
  }
  view.events.on('requestStateChanged', onState)
  view.events.on('configChanged', onConfig)
  return {
    async read() {
      const result = await view.requestRefresh({defer: false})
      if (replaced || result.refreshStatus === 'invalidated') throw invalidated()
      if (!result.success || result.refreshStatus !== 'read') {
        throw view.loadingError ?? new Error(`${title}视图 ${key} 查询未完成${result.message ? `：${result.message}` : ''}`)
      }
      assertCurrent()
    },
    assertCurrent,
    disconnect() {
      view.events.off('requestStateChanged', onState)
      view.events.off('configChanged', onConfig)
    },
  }
}

/** 在路由的执行作用域（应用或目录）内加载主视图，切换或卸载时撤销原实例。 */
export function useFeaturePageRuntime(options: FeaturePageRuntimeOptions) {
  const {scenarioId, componentType, title} = options
  const resolveViewKey = () => buildDataViewKey(
    toValue(options.modelName),
    toValue(options.viewId ?? 'default'),
    scenarioId,
  )
  const viewKey: Ref<DataViewKey> = ref(resolveViewKey())

  const route = useRoute()
  const {sparkProvide, sparkRemove} = useSparkComponent({type: componentType})
  const session = new NativePageRuntimeSession({
    provide: () => undefined,
    remove: () => sparkRemove(PAGE_RUNTIME),
  })
  const mustRetain = () => session.runtime !== undefined && (session.runtime.isDirty || options.preserveRuntime?.() === true)
  useSystemPageDirtySource({
    get isDirty() {return mustRetain()},
    assertCanLeave: () => session.runtime?.assertCanLeave(),
  }, false)
  const ready = ref(false), loading = ref(false), error = ref('')
  const reloadBlocked = ref(false)
  const optionalResults = shallowRef<ReadonlyMap<DataViewKey, DataView | Error>>(new Map())
  const readTarget = () => ({
    projectId: resolveExecutionProjectId(route.path),
    scenario: route.meta['blueprintScenarioId'],
    companionScenario: route.meta['companionScenarioId'],
    workingPlanPath: options.workingPlanRoute ? route.path : undefined,
    nodeId: route.meta['nodeId'],
    state: route.meta['systemPageIdentityState'],
    request: route.fullPath.split('#', 1)[0],
  })
  type RuntimeTarget = ReturnType<typeof readTarget>
  const sameNavigation = (left: RuntimeTarget, right: RuntimeTarget) =>
    left.projectId === right.projectId && left.nodeId === right.nodeId && left.state === right.state
    && left.scenario === right.scenario && left.companionScenario === right.companionScenario
  const target = computed<RuntimeTarget>(previous => {
    const next = readTarget()
    return previous && previous.request === next.request && sameNavigation(previous, next) ? previous : next
  })
  let active = true, generation = 0
  let currentBinding: typeof target.value | undefined
  const isCurrent = (runtime: ReturnType<NativePageRuntimeSession['acquire']>, own: number) =>
    active && own === generation && session.isCurrent(runtime)

  async function loadCurrentRoute(): Promise<void> {
    const binding = target.value
    const {projectId, nodeId: nodeIdRaw, state, scenario, companionScenario} = binding
    if (mustRetain()) {
      const sameBinding = currentBinding !== undefined && sameNavigation(currentBinding, binding)
      if (!sameBinding) {
        generation++
        ready.value = false
        loading.value = false
        optionalResults.value = new Map()
        sparkRemove(PAGE_RUNTIME)
      }
      reloadBlocked.value = true
      return
    }
    reloadBlocked.value = false
    const nodeId = typeof nodeIdRaw === 'string' ? nodeIdRaw.trim() : ''
    const own = ++generation
    ready.value = false; loading.value = true; error.value = ''; session.dispose(); currentBinding = undefined
    optionalResults.value = new Map()
    let current: ReturnType<NativePageRuntimeSession['acquire']> | undefined
    try {
      const navigationId = options.navigationId ?? nodeId
      if (!projectId || !nodeId || nodeId !== navigationId || state !== 'resolved') {
        throw new Error(`${title}入口缺少正式导航身份或数据空间绑定`)
      }
      const actualScenario = companionScenario ?? scenario
      if (typeof actualScenario !== 'string' || actualScenario !== scenarioId) {
        throw new Error(`${title}主场景与正式导航入口不符：${nodeId} 需要 ${scenarioId}`)
      }
      const {prepareView, independentInitialReads} = options
      const {peers, optionModels, optionViews, modelName, viewId} = captureRequiredViews(options, scenarioId)
      if (peers.some(peer => !peer || peer === scenarioId) || new Set(peers).size !== peers.length) {
        throw new Error(`${title}伙伴数据空间身份无效或重复`)
      }
      const optional = (options.optionalViews ?? []).map(key => {
        const descriptor = parseDataViewKey(key)
        if (!descriptor?.scope || descriptor.crossPage) throw new Error(`可选视图必须声明完整键：${key}`)
        return {key, scope: descriptor.scope}
      })
      const deferred = [...new Set(optional.map(item => item.scope))].filter(id => id !== scenarioId && !peers.includes(id))
      const workingPlanRoute = options.workingPlanRoute
      if (workingPlanRoute && (companionScenario !== undefined || scenario !== scenarioId ||
        binding.workingPlanPath !== buildApplicationPath({projectId}, workingPlanRoute))) {
        throw new Error('工作 Plan 与当前原生入口不一致')
      }
      // 主视图与延后装配的可选视图共用本次校验的字符串参数，宿主可在下一次调用复用原对象。
      const context = readSharedQueryContext(options)
      const tool = readPageTool(options, nodeId)
      const nodeInputs = readNodeInputs(options)
      if (nodeInputs && context && Object.keys(context).some(name => Object.hasOwn(nodeInputs.declarations, name))) {
        throw new Error('共有查询参数不能覆盖节点声明')
      }
      const reserved = Object.keys(nodeInputs?.declarations ?? {})
      current = session.acquire({
        ...(tool ? {tool} : {pageId:nodeId}),
        scenarioIds: [scenarioId, ...peers, ...deferred],
        ...(optional.length ? {optionalViewKeys:optional.map(item=>item.key)} : {}),
        ...(deferred.length ? {deferredScenarioIds: deferred} : {}),
        ...(nodeInputs === undefined ? {} : {nodeInputs}),
        ...(peers.length + deferred.length > 0 ? {mainScenarioId: scenarioId} : {}),
        targetId: `${projectId}:${nodeId}`,
        loadScenario: id => loadLowcodeRuntimeScenario({projectId, scenarioId: id,
          ...(workingPlanRoute ? {workingSource: {nodeId, routePath: workingPlanRoute, assertCurrent() {
            if (!active || own !== generation || target.value !== binding) throw new Error('工作 Plan 原实例已失效')
          }}} : {})}),
      })
      currentBinding = binding
      await current.load()
      if (!isCurrent(current, own)) return
      // 仅解析本次装配前声明的视图，宿主复用数组不改变当前入口。

      const view = current.resolveView(buildDataViewKey(modelName, viewId, scenarioId))
      if (!view) throw new Error(`${title}缺少正式${modelName}@${viewId}视图`)
      const runtime = current
      const requiredOptions = () => [ ...optionModels.map(name => {
        const option = runtime.resolveView(buildDataViewKey(name, 'default', scenarioId))
        if (!option) throw new Error(`${title}缺少正式${name}选项视图`)
        return option
      }), ...optionViews.map(key => {
        const option = runtime.resolveView(key)
        if (!option) throw new Error(`${title}缺少正式选项视图 ${key}`)
        return option
      })]
      const required = requiredOptions()
      // 装配后即固定可选区块的视图。缺失或重名只影响该区块，延后场景在首次装配后定位。
      const optionalView = (key: DataViewKey) => {
        try { return runtime.resolveView(key) ?? new Error(`${title}缺少可选视图 ${key}`) }
        catch (cause) { return cause instanceof Error ? cause : new Error(String(cause)) }
      }
      const originalViews = new Map(optional.filter(({scope}) => !deferred.includes(scope))
        .map(({key}) => [key, optionalView(key)]))
      const views = [...new Set([view, ...required])]
      const original = captureViewInputs(current, reserved)
      const requiredInputs = views.map(item => ({item, inputs: original.filter(input => input.target === item)}))
      // 在页面可见前登记，按需场景装配后立即固定原视图和声明值。
      const stopCapture = deferred.length ? runtime.onDeferredScenarioLoaded(ds => {
        for (const {key, scope} of optional) {
          if (scope !== ds.scenarioId) continue
          const item = optionalView(key)
          if (!(item instanceof Error)) original.push(...captureInputs(item, reserved))
          originalViews.set(key, item)
        }
      }) : undefined
      // 视图自身的读取状态不能证明同名键仍解析到本次装配的对象。
      const assertRequiredViews = (stage: 'prepared' | 'reading') => {
        for (const {item, inputs} of requiredInputs) {
          if (stage === 'reading') assertSharedInputs(item, context)
          assertViewInputs(inputs)
        }
        if (runtime.resolveView(buildDataViewKey(modelName, viewId, scenarioId)) !== view
          || requiredOptions().some((item,index) => item !== required[index])) {
          throw new Error(`${title}必需视图已变化，请重新加载`)
        }
      }
      if (prepareView) {
        prepareView(view)
        assertRequiredViews('prepared')
        // 准备期间只改坏可选区的声明值时，保留该区的错误，不能连带撤销独立详情。
        const optionalOnly = new Set<DataView>()
        for (const [key, item] of originalViews) {
          if (item instanceof Error || views.includes(item)) continue
          optionalOnly.add(item)
          try {assertViewInputs(original.filter(input => input.target === item))}
          catch (cause) {originalViews.set(key, cause instanceof Error ? cause : new Error(String(cause)))}
        }
        assertViewInputs(original.filter(input => !optionalOnly.has(input.target)))
      }
      if (context) for (const item of views) item.queryContext = {...item.queryContext, ...context}
      const live = () => isCurrent(runtime, own) && target.value === binding && ready.value
      async function readOptional({key, scope}: typeof optional[number]) {
        try {
          if (deferred.includes(scope)) await runtime.ensureScenarioLoaded(scope)
          if (!live()) return
          const item = originalViews.get(key)
          if (!item) throw new Error(`${title}可选视图未完成装配：${key}`)
          if (item instanceof Error) throw item
          if (optionalView(key) !== item) throw new Error(`${title}可选视图已变化：${key}`)
          if (!views.includes(item) && context) item.queryContext = {...item.queryContext, ...context}
          const inputs = original.filter(input => input.target === item)
          assertSharedInputs(item, context)
          assertViewInputs(inputs)
          optionalResults.value = new Map(optionalResults.value).set(key, item)
          if (!views.includes(item) && live()) {
            // 交付给同步监听器后，派发前再次核对原实例和声明值。
            if (optionalView(key) !== item) throw new Error(`${title}可选视图已变化：${key}`)
            assertSharedInputs(item, context)
            assertViewInputs(inputs)
            await item.refresh()
          }
        } catch (cause) {
          if (!live()) return
          const result = optionalResults.value.get(key)
          if (result && !(result instanceof Error) && result.requestState === RequestState.Failed) return
          optionalResults.value = new Map(optionalResults.value).set(key, cause instanceof Error ? cause : new Error(String(cause)))
        } finally {
          // 原视图在首读期间释放时，不把其加载态或重试入口留给同名后继。
          const result = optionalResults.value.get(key)
          if (live() && result && !(result instanceof Error)) {
            try {
              if (optionalView(key) !== result) throw new Error(`${title}可选视图已变化：${key}`)
              assertSharedInputs(result, context)
              assertViewInputs(original.filter(input => input.target === result))
            } catch (cause) {
              optionalResults.value = new Map(optionalResults.value).set(key, cause instanceof Error ? cause : new Error(String(cause)))
            }
          }
        }
      }
      const startOptionalReads = () => {
        void Promise.all(optional.map(readOptional)).finally(stopCapture)
      }
      if (independentInitialReads) {
        assertRequiredViews('reading')
        const reads = Promise.all(views.map(async item => {
          assertRequiredViews('reading')
          await item.refresh()
          // 其他区块可能仍在等待，已返回的区块不能继续展示失效绑定。
          if (live()) assertRequiredViews('reading')
        }))
        try {
          assertRequiredViews('reading')
        } catch (cause) {
          // 末个必需视图派发时可能同步改变绑定，已发出的读取仍须接收拒绝。
          void reads.catch(() => undefined)
          stopCapture?.()
          throw cause
        }
        sparkProvide(PAGE_RUNTIME, current)
        ready.value = true
        loading.value = false
        startOptionalReads()
        await reads
        return
      }
      const originalReads = views.map(item => observeRequiredInitialRead(item, title))
      try {
        await Promise.all(originalReads.map(async ({read}) => {
          assertRequiredViews('reading')
          await read()
        }))
        if (!isCurrent(current, own) || target.value !== binding) return
        for (const reading of originalReads) reading.assertCurrent()
        assertRequiredViews('reading')
      } finally {
        for (const reading of originalReads) reading.disconnect()
      }
      sparkProvide(PAGE_RUNTIME, current)
      ready.value = true
      startOptionalReads()
    } catch (cause) {
      if (current && isCurrent(current, own)) {
        // 独立首读期间页面已可编辑，失效只撤下界面，待核事项仍由原实例持有。
        const retain = ready.value && mustRetain()
        ready.value = false
        optionalResults.value = new Map()
        if (retain) {
          reloadBlocked.value = true
          sparkRemove(PAGE_RUNTIME)
        } else session.dispose()
      }
      if (active && own === generation) error.value = cause instanceof Error ? cause.message : String(cause)
    } finally {
      if (active && own === generation) loading.value = false
    }
  }

  watch(target, loadCurrentRoute, {immediate: true})
  watch(
    () => [toValue(options.modelName), toValue(options.viewId ?? 'default')] as const,
    (next, prev) => {
      viewKey.value = buildDataViewKey(next[0], next[1], scenarioId)
      if (prev[0] !== next[0] || prev[1] !== next[1]) void loadCurrentRoute()
    },
  )
  onBeforeUnmount(() => {active = false; generation++; optionalResults.value = new Map(); session.dispose()})
  return {viewKey, session, optionalResults, ready, loading, error, reloadBlocked, loadCurrentRoute}
}

/** 固定一次调用所需的主视图、伙伴空间与选项，延后加载的可选空间不能替代必需来源。 */
function captureRequiredViews(options: FeaturePageRuntimeOptions, scenarioId: string) {
  const peers = [...(options.peerScenarioIds ?? [])]
  const optionModels = [...(options.optionModels ?? [])]
  const optionViews = [...(options.optionViews ?? [])]
  for (const key of optionViews) {
    const descriptor = parseDataViewKey(key)
    if (!descriptor?.scope || descriptor.crossPage || (descriptor.scope !== scenarioId && !peers.includes(descriptor.scope))) {
      throw new Error(`必需选项视图必须使用主场景或已声明伙伴场景的完整键：${key}`)
    }
  }
  return {peers, optionModels, optionViews, modelName:toValue(options.modelName), viewId:toValue(options.viewId ?? 'default')}
}

/** 准备函数可访问同次调用的其他视图。只记录已装配视图的声明键，不加载延后场景或复制业务行。 */
function captureViewInputs(runtime: PageRuntime, reserved: readonly string[]) {
  if (!reserved.length) return []
  return runtime.call.scenarioIds.flatMap(id => {
    const dataSet = runtime.getDataSet(id)
    if (!dataSet) return []
    return Object.values(dataSet.tables).flatMap(table => table.viewList.flatMap(target => captureInputs(target, reserved)))
  })
}

function captureInputs(target: DataView, reserved: readonly string[]) {
  return reserved.map(name => ({
    target, name, present: Object.hasOwn(target.queryContext, name), value: deepClone(target.queryContext[name]),
  }))
}

/** 允许追加独立筛选，声明值与缺失状态必须和装配时一致。 */
function assertViewInputs(original: ReturnType<typeof captureInputs>) {
  for (const {target, name, present, value} of original) {
    const field = Object.getOwnPropertyDescriptor(target.queryContext, name)
    if (present ? !field?.enumerable || !Object.hasOwn(field, 'value') || !sameQueryReplacementValue(field.value, value) : field !== undefined) {
      throw new Error(`nodeInputs 不允许页面准备视图时覆盖参数：${name}`)
    }
  }
}

/** 只有未选用节点输入的页面可省略合同。声明内部的空值、类型与固定值仍由 PageRuntime 校验。 */
function readNodeInputs(options: FeaturePageRuntimeOptions) {
  const provider = options.nodeInputs
  if (provider === undefined) return undefined
  if (typeof provider !== 'function') throw new Error('nodeInputs 必须由本次入口提供')
  const input = provider.call(options)
  if (!isRecord(input) || !isRecord(input.declarations) || !isRecord(input.args)) {
    throw new Error('nodeInputs 必须提供本次声明和实参对象')
  }
  return input
}

/** 未配置工具的原生页以节点寻址。已选用工具时，来源失效不能改开同名原生页。 */
function readPageTool(options: FeaturePageRuntimeOptions, nodeId: string) {
  const source = options.tool
  if (source === undefined) return undefined
  const tool = typeof source === 'function' ? source.call(options, nodeId) : source
  if (!(tool instanceof PageTool)) throw new Error('当前入口未取得声明的页面工具')
  return tool
}

/** 每次装配固定一组共有字符串参数。节点类型值和可选筛选由各视图自行持有。 */
type SharedQueryContext = Readonly<Record<string, string>>

/** 本次入口交给视图的共有参数须保持原值。允许业务另外追加筛选，不能替换本人办理范围。 */
function assertSharedInputs(view: DataView, context: SharedQueryContext | undefined): void {
  if (!context) return
  for (const [name, value] of Object.entries(context)) {
    const field = Object.getOwnPropertyDescriptor(view.queryContext, name)
    if (!field?.enumerable || field.value !== value) {
      throw Error(`共有查询参数已变化：${name}`)
    }
  }
}

/** 宿主必须显式返回具名字符串参数。缺失或无效的查询范围不能按空条件继续读取。 */
function readSharedQueryContext(options: FeaturePageRuntimeOptions): SharedQueryContext | undefined {
  const provider = options.queryContext
  if (provider === undefined) return undefined
  if (typeof provider !== 'function') throw new Error('共有查询参数必须由本次入口提供')
  const input = provider.call(options)
  if (!isRecord(input) || (Object.getPrototypeOf(input) !== Object.prototype && Object.getPrototypeOf(input) !== null)) {
    throw new Error('共有查询参数必须是普通对象')
  }
  return Object.fromEntries(Reflect.ownKeys(input).map(key => {
    const field = Object.getOwnPropertyDescriptor(input, key)
    if (typeof key !== 'string' || !key.trim() || !field?.enumerable || typeof field.value !== 'string') {
      throw new Error('共有查询参数必须是具名的字符串值')
    }
    return [key, field.value]
  }))
}
