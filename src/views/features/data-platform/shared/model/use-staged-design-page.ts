/**
 * @module app:views/features/data-platform/shared/model/use-staged-design-page
 * 职责：按正式场景和设计目标装配页面会话，协调文件视图及伴随视图的刷新、保存与核验。
 * 边界：保存和核验限定在原实例及原目标，待处理草稿或发布意图阻止切换。
 * AI用途：用原始目标键构造运行输入，拒绝首尾空白，刷新设计时保留同目标参数及其提交状态。
 */
import {computed, onBeforeUnmount, ref, shallowRef, watch, type ComputedRef} from 'vue'
import type {DataSet, DataView, DataViewKey} from '@spark-appworks/spark-data'
import type {PageRuntime, PageRuntimeOptions} from '@spark-appworks/spark-project-model'
import {PAGE_RUNTIME, useSparkComponent} from '@spark-appworks/spark-component'
import {NativePageRuntimeSession, useSystemPageDirtySource} from '@spark-appworks/spark-app'

/** 设计页宿主的场景、目标键、文件视图和装配回调，支持领域查询和未决意图检查。 */
export type StagedDesignPageConfig = Readonly<{
  /** 标识本次操作涉及的页面工具，独立于运行实例标识。 */
  pageId: string
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: ComputedRef<string>
  /** 本次设计所限定的目标标识。 */
  scopeId: ComputedRef<string | undefined>
  /** 设计视图 queryContext 中的目标字段。 */
  scopeField: string
  /** 承载设计声明的元数据表。 */
  designViewTable: string
  /** 本次正式场景、输入和装配回调；唯一PageRuntime由公共会话创建并释放。 */
  runtimeOptions: (input: Readonly<{scenarioId: string; scopeId: string}>) => PageRuntimeOptions
  /** 输入注入后、读取设计前的必要领域查询，不预装配其它工作区。 */
  prepareRuntime?: (runtime: PageRuntime) => Promise<void>
  /** 原视图已干净但领域提交意图尚未结束时，保留原运行实例及目标。 */
  hasPendingIntent?: () => boolean
  /** 缺少必要目标身份时展示的提示。 */
  missingScopeMessage: string
}>

export function useStagedDesignPage(config: StagedDesignPageConfig) {
  const {sparkProvide, sparkRemove} = useSparkComponent({type: config.pageId})
  const runtimeSession = new NativePageRuntimeSession({
    provide: () => undefined,
    remove: () => sparkRemove(PAGE_RUNTIME),
  })
  const runtime = shallowRef<PageRuntime>()
  const loading = ref(false), ready = ref(false), busy = ref(false), error = ref('')
  let generation = 0, active = true
  const loadedScenario = ref(''), boundScope = ref('')
  const isCurrent = (own: number): boolean => active && own === generation

  // 路由变化后仍可能保留原实例及其参数草稿，刷新不能将同一实例改绑到另一个目标。
  function matchesTarget(): boolean {
    return loadedScenario.value === config.scenarioId.value && !!boundScope.value && boundScope.value === config.scopeId.value
  }

  function currentDataSet(): DataSet | undefined {
    const scenario = loadedScenario.value
    return scenario ? runtime.value?.getDataSet(scenario) : undefined
  }

  const ownedView = (): DataView | undefined => currentDataSet()?.getView(config.designViewTable, 'default')
  const designView = computed(() => {
    if (!ready.value || loading.value || !matchesTarget()) return undefined
    const view = ownedView()
    return view?.loadingError ? undefined : view
  })
  const designError = computed(() => {loading.value; ready.value; return ownedView()?.loadingError?.message ?? ''})

  function hasPending(): boolean {
    const current = runtime.value
    return !!current && (config.hasPendingIntent?.() === true || current.isDirty || current.call.scenarioIds.some(id => {
      const ds = current.getDataSet(id)
      return ds && Object.values(ds.tables).some(table => Object.values(table.views).some(view => view.hasUnconfirmedSave || view.mutating))
    }))
  }
  useSystemPageDirtySource({get isDirty() {return loading.value || busy.value || hasPending()}})

  async function refreshDesign(options: Readonly<{discardChanges?: boolean}> = {}): Promise<void> {
    const scope = config.scopeId.value
    const ds = currentDataSet()
    if (!active || !ds || !scope || !matchesTarget() || loading.value || busy.value) {
      error.value = !scope ? config.missingScopeMessage : '设计目标已变化或操作尚未完成'
      return
    }
    if (config.hasPendingIntent?.()) {error.value = '原发布意图尚未结束，请先处理原提交'; return}
    if (options.discardChanges) {
      try {
        const view = designView.value
        if (!view) throw new Error('设计目标已变化或尚未读取完成')
        if (view.hasUnconfirmedSave) throw new Error('设计保存结果尚未确认，请通过原保存入口核验')
        view.discardPendingChanges()
      } catch (cause) {error.value = cause instanceof Error ? cause.message : String(cause); return}
    }
    const own = ++generation
    loading.value = true; ready.value = false; error.value = ''
    try {await readDesign({dataSet: ds, scope, generation: own}); if (isCurrent(own)) ready.value = true}
    catch (cause) {if (isCurrent(own)) {
      error.value = cause instanceof Error ? cause.message : String(cause)
      ready.value = boundScope.value === scope && (hasPending() || !!ownedView()?.loadingError)
    }}
    finally {if (isCurrent(own)) loading.value = false}
  }

  async function readDesign(input: {dataSet: DataSet; scope: string; generation: number}): Promise<void> {
    const view = input.dataSet.getView(config.designViewTable, 'default')
    if (!view) throw new Error('设计视图缺失')
    view.assertResultReplacementAllowed()
    view.queryContext = {...view.queryContext, [config.scopeField]: input.scope}
    boundScope.value = input.scope
    await view.refresh()
    if (!isCurrent(input.generation)) return
    if (view.loadingError) throw view.loadingError
  }

  watch([config.scenarioId, config.scopeId], async ([scenario, requestedScope]) => {
    const own = ++generation
    ready.value = false; loading.value = true; error.value = ''
    try {
      if (!scenario) throw new Error('缺少导航绑定的数据空间ID')
      const scope = requestedScope
      if (!scope?.trim()) throw new Error(config.missingScopeMessage)
      if (scope !== scope.trim()) throw new Error('设计目标标识不能包含首尾空白')
      if (busy.value) throw new Error('设计保存尚未完成，请返回原目标核验')
      if (loadedScenario.value !== scenario || !runtime.value || boundScope.value !== scope && !hasPending()) {
        if (hasPending()) throw new Error('原设计仍有未保存修改或待核验提交，请返回原目标处理')
        runtime.value = undefined
        loadedScenario.value = ''; boundScope.value = ''
        runtimeSession.dispose()
        const options = config.runtimeOptions({scenarioId: scenario, scopeId: scope})
        let current: PageRuntime | undefined
        try {
          current = runtimeSession.acquire({
            pageId: config.pageId,
            scenarioIds: options.scenarioIds,
            targetId: scope,
            loadScenario: options.loadScenario,
            ...(options.mainScenarioId === undefined ? {} : {mainScenarioId: options.mainScenarioId}),
            ...(options.deferredScenarioIds === undefined ? {} : {deferredScenarioIds: options.deferredScenarioIds}),
            ...(options.scenarioInputs === undefined ? {} : {scenarioInputs: options.scenarioInputs}),
          })
          await current.load()
          if (!isCurrent(own) || !runtimeSession.isCurrent(current)) return
          if (!current.getDataSet(scenario)) throw new Error('设计工作区缺少主空间')
          await config.prepareRuntime?.(current)
          if (!isCurrent(own) || !runtimeSession.isCurrent(current)) return
        } catch (cause) {
          if (current && runtimeSession.isCurrent(current)) runtimeSession.dispose()
          throw cause
        }
        runtime.value = current; loadedScenario.value = scenario
        sparkProvide(PAGE_RUNTIME, current)
      }
      if (hasPending()) {
        if (boundScope.value !== scope) throw new Error('原设计仍有未保存修改或待核验提交，请返回原目标处理')
      } else {
        const ds = currentDataSet()
        if (!ds) throw new Error('设计数据空间缺失')
        await readDesign({dataSet: ds, scope, generation: own})
      }
      if (isCurrent(own)) ready.value = true
    } catch (cause) {
      if (isCurrent(own)) {
        error.value = cause instanceof Error ? cause.message : String(cause)
        ready.value = matchesTarget() && !!ownedView()?.loadingError
      }
    } finally {
      if (isCurrent(own)) loading.value = false
    }
  }, {immediate: true})

  onBeforeUnmount(() => {
    active = false; generation++
    runtime.value = undefined; runtimeSession.dispose()
  })

  async function saveChanges(options: Readonly<{viewKey?: DataViewKey; ids?: ReadonlyArray<string | number>}> = {}): Promise<void> {
    const view = options.viewKey ? runtime.value?.resolveView(options.viewKey) : designView.value
    const ds = view?.dataSet
    if (!active || !ds || !ready.value || loading.value || !matchesTarget() || busy.value) return
    const own = generation
    busy.value = true; error.value = ''
    try {
      const result = await ds.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId,
        ...(options.ids ? {ids: [...options.ids]} : {})}]})
      if (!result.success) throw new Error(result.message ?? '保存失败')
    } catch (cause) {if (isCurrent(own)) error.value = cause instanceof Error ? cause.message : String(cause)}
    finally {busy.value = false}
  }

  async function verifyOriginalSave(viewKey: DataViewKey): Promise<void> {
    const view = runtime.value?.resolveView(viewKey)
    const dataSet = view?.dataSet
    if (!active || !view?.hasUnconfirmedSave || !dataSet || !ready.value || loading.value
      || !matchesTarget() || busy.value) return
    const own = generation
    busy.value = true; error.value = ''
    try {
      const {batchId} = dataSet.saveJournal
      if (!batchId) throw new Error('缺少原保存批次')
      const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: []})
      if (result.settlement !== 'confirmed') throw result.verificationError ?? result.journal.originalError ?? new Error('原保存未完整确认')
    } catch (cause) {if (isCurrent(own)) error.value = cause instanceof Error ? cause.message : String(cause)}
    finally {busy.value = false}
  }

  function updateDesignField(view: DataView | undefined, field: string, value: unknown): void {
    if (!active || !view || view !== designView.value || busy.value) {error.value = '设计目标已变化或尚未读取完成'; return}
    const row = view.rows[0]
    const pk = view.primaryKey
    if (!row || !pk) return
    const rowId = row[pk]
    if (typeof rowId !== 'string' && typeof rowId !== 'number') return
    void view.editRowById(rowId, {[field]: value})
  }

  return {runtime, designView, designError, loading, ready, busy, error, saveChanges, verifyOriginalSave, refreshDesign, updateDesignField}
}
