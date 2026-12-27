/**
 * @module app:views/features/workflow/flow-runtime/detail/ui/use-flow-run-detail-page
 * 职责：运行详情只读图加载与节点/连线步骤钻取弹窗状态。
 * 边界：按本次实例和模型定位，只读钻取不推进流程。
 * AI用途：追踪实例、模型与可选步骤参数到运行图的交接。
 */
import {flowRouteSignal} from '../../flow-monitor-inputs'
import {onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import type {GraphSelection} from '@spark-appworks/spark-component'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {DataViewKey} from '@spark-appworks/spark-data'
import {
  FLOW_RUN_GRAPH_NODE_BADGE_FIELD,
  prepareFlowRunDetailPage,
  captureFlowWorkbenchInstance,
  type FlowRunDetailPreparedPage,
} from '@/platform-adapters/resources/system/workflow/manage'
import type {FlowHandoverSource} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime'

/** 运行详情以实例和模型共同定位，可选步骤只限定钻取目标。 */
export type FlowRunDetailRouteQuery = Readonly<{
  /** 本次工作流入口使用的正式标识。 */
  wfid: string;
  /** 在当前运行域内定位流程记录。 */
  flowid: string;
  /** 路由中用于定位办理步骤的参数。 */
  stepid?: string
}>

const NODE_BADGE_RULES = [
  {field: FLOW_RUN_GRAPH_NODE_BADGE_FIELD, value: 'waiting', label: '待办', tone: 'warning' as const},
  {field: FLOW_RUN_GRAPH_NODE_BADGE_FIELD, value: 'completed', label: '已完成', tone: 'success' as const},
]

/** 摘要、运行图与办理入口共用首次查询的实例和模型证明。同键重查后须重新装配。 */
export function useFlowDetailSummary(source: () => PageRuntime | undefined, readQuery: () => FlowRunDetailRouteQuery, viewKey: () => DataViewKey) {
  const summaryError = ref('')
  const runtime = shallowRef<PageRuntime>()
  let check: (() => void) | undefined
  watch(source, (current, _, cleanup) => {
    runtime.value = undefined
    summaryError.value = ''
    if (!current) return
    try {
      const query = {...readQuery()}
      const view = current.resolveView(viewKey())
      if (!view) throw Error('缺少流程监控视图')
      const assertRow = captureFlowWorkbenchInstance(view, {objectId: query.wfid, modelId: query.flowid})
      const assertSummary = () => {
        const next = readQuery()
        if (source() !== current || current.resolveView(viewKey()) !== view
          || next.wfid !== query.wfid || next.flowid !== query.flowid || next.stepid !== query.stepid) throw Error('流程目标已变化')
        assertRow()
      }
      assertSummary()
      const invalidate = () => {currentRuntime()}
      const events = ['configChanged', 'requestStateChanged', 'rowsChanged', 'cleared'] as const
      for (const event of events) view.events.on(event, invalidate)
      cleanup(() => {
        check = undefined
        for (const event of events) view.events.off(event, invalidate)
      })
      check = assertSummary
      runtime.value = current
    } catch {
      summaryError.value = '流程摘要与当前实例、模型不符或不可读，请重新查询'
    }
  }, {immediate: true, flush: 'sync'})
  function currentRuntime(): PageRuntime | undefined {
    if (!runtime.value || !check) return undefined
    try {
      check()
      return runtime.value
    } catch {
      runtime.value = undefined
      summaryError.value = '流程摘要已失效，请重新读取'
      return undefined
    }
  }
  return {runtime, summaryError, currentRuntime}
}

export function useFlowRunDetailPage(routeQuery: () => FlowRunDetailRouteQuery, getRuntime: () => PageRuntime | undefined) {
  const prepared = shallowRef<FlowRunDetailPreparedPage>()
  const graphLoading = ref(false)
  const graphError = ref('')
  const graphReady = ref(false)
  const nodeDialogOpen = ref(false)
  const edgeDialogOpen = ref(false)
  const nodeShowVoided = ref(false)
  const edgeShowVoided = ref(false)
  const nodeDialogTitle = ref('')
  const edgeDialogTitle = ref('')
  const nodeActiveTab = ref<'received' | 'sent' | 'all'>('received')
  const edgeActiveTab = ref<'edge' | 'all'>('edge')
  const selectedNodeId = ref(''), edgeSourceId = ref(''), edgeTargetId = ref('')
  const historySource=shallowRef<FlowHandoverSource>()
  const stepCheck = shallowRef<StepBinding>()
  let generation = 0
  const withdraw = () => {generation++; historySource.value=undefined; stepCheck.value = undefined; prepared.value = undefined; graphReady.value = false; graphLoading.value = false; graphError.value = ''; nodeDialogOpen.value = false; edgeDialogOpen.value = false}

  async function loadGraph(): Promise<void> {
    const own = ++generation
    historySource.value=undefined
    stepCheck.value = undefined
    nodeDialogOpen.value = false; edgeDialogOpen.value = false
    graphReady.value = false
    graphLoading.value = true
    graphError.value = ''
    prepared.value = undefined
    try {
      const runtime = getRuntime()
      if (!runtime) throw new Error('运行详情场景尚未就绪')
      const query = routeQuery()
      const next = await prepareFlowRunDetailPage({
        runtime,
        wfid: query.wfid,
        flowid: query.flowid,
        onHistoryReady(source) {
          if (own===generation && getRuntime()===runtime) historySource.value=source
        },
        ...(query.stepid ? {stepId: query.stepid, onStepReady(check: () => void, observe: StepBinding['observe']) {
          if (own === generation && getRuntime() === runtime) stepCheck.value = {check, observe}
        }} : {}),
        assertCurrent: () => {const current = routeQuery(); if (own !== generation || current.wfid !== query.wfid || current.flowid !== query.flowid || current.stepid !== query.stepid || getRuntime() !== runtime) throw Error('原流程详情读取已失效')},
      })
      if (own !== generation) return
      prepared.value = next
      graphReady.value = true
    } catch (cause) {
      if (own === generation) graphError.value = cause instanceof Error ? cause.message : String(cause)
    } finally {
      if (own === generation) graphLoading.value = false
    }
  }

  function onGraphSelect(event: GraphSelection, graph: FlowRunDetailPreparedPage): void {
    const runtime = getRuntime()
    if (event.control.cancel || !runtime || prepared.value !== graph) {
      event.control.cancel = true
      return
    }
    try {
      graph.assertHistory()
      const model = routeQuery().flowid
      const resolve = (key: DataViewKey, id: unknown) => {
        const view = runtime.resolveView(key)
        if (!view || typeof id !== 'string' || !id.trim() || id.trim() !== id) throw Error('流程图标识无效')
        const matches = view.rows.filter(row => row['rowid'] === id)
        const row = matches[0]
        if (!row || matches.length !== 1 || view.fieldAccess(row, 'rowid').read !== 'visible'
          || view.fieldAccess(row, 'FLOWID').read !== 'visible' || row['FLOWID'] !== model) throw Error('流程图对象不唯一、不可读或模型不符')
        const read = (field: string) => view.fieldAccess(row, field).read === 'visible' ? row[field] : undefined
        return {id, read}
      }
      const node = (id: unknown) => {
        const target = resolve(graph.nodeViewKey, id)
        const title = target.read('TITLE')
        return {id: target.id, title: typeof title === 'string' && title.trim() ? title.trim() : target.id}
      }
      if (event.kind === 'node') {
        const target = node(event.id)
        nodeDialogTitle.value = `${target.title} - 步骤信息`
        selectedNodeId.value = target.id
        nodeActiveTab.value = 'received'
        nodeShowVoided.value = false
        nodeDialogOpen.value = true
        return
      }
      const edge = resolve(graph.edgeViewKey, event.id)
      const source = node(edge.read('UpNodeID')), target = node(edge.read('NextNodeID'))
      edgeDialogTitle.value = `${source.title} → ${target.title} - 步骤信息`
      edgeSourceId.value = source.id; edgeTargetId.value = target.id
      edgeActiveTab.value = 'edge'
      edgeShowVoided.value = false
      edgeDialogOpen.value = true
    } catch {
      event.control.cancel = true
      expireGraph(graph)
    }
  }

  function expireGraph(graph: FlowRunDetailPreparedPage): void {
    if (prepared.value !== graph) return
    prepared.value = undefined
    graphReady.value = false
    nodeDialogOpen.value = false
    edgeDialogOpen.value = false
    graphError.value = '流程设计、步骤或待办查询已变化，请重新读取流程图'
  }


  watch(() => [getRuntime(), flowRouteSignal(routeQuery)] as const, () => {
    if (getRuntime()) void loadGraph()
    else withdraw()
  }, {immediate: true})
  // 图失效后仍单独跟踪办理入口，直到原步骤重查、切换或释放。
  watch(stepCheck, (step, _, cleanup) => {
    if (!step) return
    cleanup(step.observe(() => {
      if (stepCheck.value === step) stepCheck.value = undefined
    }))
  })
  watch(prepared, (graph, _, cleanup) => {
    if (!graph) return
    cleanup(graph.observeHistory(() => expireGraph(graph)))
  })
  onBeforeUnmount(withdraw)

  return {
    prepared, historySource,
    canOpenRun: () => !routeQuery().stepid || !!stepCheck.value,
    assertRunStep() {
      if (!routeQuery().stepid) return
      try {
        if (!stepCheck.value) throw Error('原步骤未就绪')
        stepCheck.value.check()
      } catch {
        withdraw()
        graphError.value = '原步骤已失效，请重新读取'
        throw Error(graphError.value)
      }
    },
    graphLoading,
    graphError,
    graphReady,
    nodeBadgeRules: NODE_BADGE_RULES,
    nodeDialogOpen,
    edgeDialogOpen,
    nodeShowVoided,
    edgeShowVoided,
    nodeDialogTitle,
    edgeDialogTitle,
    nodeActiveTab,
    edgeActiveTab,
    selectedNodeId, edgeSourceId, edgeTargetId,
    onGraphSelect,
  }
}

type StepBinding = Readonly<{check: () => void; observe: (invalidate: () => void) => () => void}>
