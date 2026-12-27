<!--
@module app:views/features/workflow/flow-runtime/detail/ui/flow-run-detail-page
职责：流程运行详情：实例摘要、只读运行图与节点/连线步骤钻取弹窗。
边界：消费监控场景与伙伴设计场景；不含强退与办理写入。
AI用途：追踪运行图到步骤明细的只读入口。
-->
<template>
  <SparkPageRenderer v-if="runtime && host" :page-runtime="runtime" :host="host" :route-snapshot="routeSnapshot" :auto-load="false" />
  <RendererSection v-else title="流程运行详情" :bordered="false" :status="loading ? '正在读取运行详情…' : ''"
    :error="error || summaryError" :retryable="!loading" @retry="loadCurrentRoute" />
</template>

<script setup lang="ts">
import {capturePageRoute} from '@spark-appworks/spark-component'
import {computed} from 'vue'
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {useRoute, useRouter} from 'vue-router'
import {useFlowStepHandover} from '../../use-flow-step-handover'
import {PageTool} from '@spark-appworks/spark-project-model'
import rule from './tool/rule.json?raw'
import script from './tool/script.js?raw'
import style from './tool/style.css?raw'
import * as SparkComponent from '@spark-appworks/spark-component'

const {
  SparkComponentRenderer,
  RendererDialog,
  RendererSection,
  RendererTabPane,
  SparkPageRenderer,
  RendererTabs,
  consumeRequiredPageService,
  useSparkComponent,
} = SparkComponent
import {
  FLOW_DESIGN_SCENARIO_ID,
  FLOW_MONITOR_SCENARIO_ID,
  FLOW_RELATION_EDGE_MARKERS,
  FLOW_WORKBENCH_SCENARIO_ID,
  buildFlowRunPageRoute,
  readFlowRuntimeRouteQuery,
} from '@/platform-adapters/resources/system/workflow/manage'
import {flowMonitorInputs} from '../../flow-monitor-inputs'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {parseApplicationPathScope} from '@/platform-adapters/application-access/application-scope'
import FlowRunDetailStepTable from './flow-run-detail-step-table.vue'
import {useFlowDetailSummary, useFlowRunDetailPage} from './use-flow-run-detail-page'

const scenarioId = FLOW_MONITOR_SCENARIO_ID
const route = useRoute()
const router = useRouter()
const routeSnapshot = computed(() => capturePageRoute(route))
const {sparkConsume} = useSparkComponent({type: 'flow-run-detail-page'})
const pageService = consumeRequiredPageService(sparkConsume, 'flow-run-detail-page')
const routeQuery = computed(() => readFlowRuntimeRouteQuery(route.query))
function openRunPage(): void {
  try {
    if (!currentRuntime()) return
    assertRunStep()
    const scope = parseApplicationPathScope(route.path)
    if (!scope) throw new Error('流程办理缺少应用路径作用域')
    void router.push(buildFlowRunPageRoute(route.query, scope))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    void pageService.showMessage(message, 'warning')
  }
}
const {session, ready, loading, error, loadCurrentRoute, viewKey} = useFeaturePageRuntime({
  scenarioId,
  tool: pageId => PageTool.fromBundledFiles(pageId, {rule, script, style}),
  navigationId: FLOW_MONITOR_SCENARIO_ID,
  modelName: 'View_FlowObjList',
  componentType: 'flow-run-detail-page',
  title: '流程运行详情',
  optionModels: ['Dict_state'],
  peerScenarioIds: [FLOW_DESIGN_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID],
  nodeInputs: () => flowMonitorInputs(routeQuery.value, 'model'),
})
const {runtime, summaryError, currentRuntime} = useFlowDetailSummary(
  () => ready.value ? session.runtime : undefined, () => readFlowRuntimeRouteQuery(route.query), () => viewKey.value,
)
const {
  canOpenRun, assertRunStep, prepared, historySource, graphLoading, graphError, graphReady, nodeBadgeRules, nodeDialogOpen, edgeDialogOpen,
  nodeShowVoided, edgeShowVoided, nodeDialogTitle, edgeDialogTitle, nodeActiveTab, edgeActiveTab,
  selectedNodeId, edgeSourceId, edgeTargetId, onGraphSelect,
} = useFlowRunDetailPage(() => routeQuery.value, currentRuntime)

const history=useFlowStepHandover(()=>runtime.value,()=>historySource.value)
const host = computed(() => {
  const current = runtime.value
  if (!current) return undefined
  const assertCurrent = () => {
    if (runtime.value !== current || !session.isCurrent(current)) throw Error('流程运行详情实例已失效')
  }
  return {runtime: current, assertCurrent, invoke(command: string, input:unknown) {
    assertCurrent()
    if (command === 'workflow.openRun') {
      openRunPage()
      return undefined
    }
    if (command === 'workflow.retryDetail') return loadCurrentRoute()
    if (command === 'workflow.history') return history.verifyHandover(input)
    if (command === 'workflow.connectDetail') return {
      historyStatus:history.historyStatus, handover:history.handover,
      controls: {dialog: RendererDialog, render: SparkComponentRenderer, tabs: RendererTabs, tabPane: RendererTabPane, stepTable: FlowRunDetailStepTable},
      status: () => ({loading: loading.value || graphLoading.value, error: error.value || graphError.value, ready: graphReady.value, designNotice: prepared.value?.designNotice}),
      identity: () => `实例 ${routeQuery.value.wfid} · 模型 ${routeQuery.value.flowid}`,
      canOpenRun: () => runtime.value === current && canOpenRun(),
      showsWaitingStep: (view: DataView, row: DataRow) =>
        runtime.value === current && prepared.value?.showsWaitingStep(view, row) === true,
      graph: () => {
        const graph = graphReady.value ? prepared.value : undefined
        if (!graph) return undefined
        return {dataViewKey: graph.nodeViewKey, edgeDataViewKey: graph.edgeViewKey,
          nodePositions: graph.graphLayout.nodePositions, edgePaths: graph.graphLayout.edgePaths,
          edgeMarkers: FLOW_RELATION_EDGE_MARKERS, nodeBadgeRules, onSelect: (event: SparkComponent.GraphSelection) => onGraphSelect(event, graph)}
      },
      drilldown: () => ({
        node: {
          open: nodeDialogOpen.value, title: nodeDialogTitle.value, showVoided: nodeShowVoided.value,
          viewKey: prepared.value?.stepViewKey, tab: nodeActiveTab.value,
          setOpen: (open: boolean) => {nodeDialogOpen.value = open},
          setShowVoided: (show: boolean) => {nodeShowVoided.value = show},
          setTab: (tab: typeof nodeActiveTab.value) => {nodeActiveTab.value = tab},
          filters: (tab: string) => tab === 'received' ? {receivedNodeId: selectedNodeId.value}
            : tab === 'sent' ? {sentNodeId: selectedNodeId.value} : {},
        },
        edge: {
          open: edgeDialogOpen.value, title: edgeDialogTitle.value, showVoided: edgeShowVoided.value,
          viewKey: prepared.value?.stepViewKey, tab: edgeActiveTab.value,
          setOpen: (open: boolean) => {edgeDialogOpen.value = open},
          setShowVoided: (show: boolean) => {edgeShowVoided.value = show},
          setTab: (tab: typeof edgeActiveTab.value) => {edgeActiveTab.value = tab},
          filters: (tab: string) => tab === 'edge' ? {sentNodeId: edgeSourceId.value, receivedNodeId: edgeTargetId.value} : {},
        },
      }),
    }
    throw Error(`流程运行详情不支持命令 ${command}`)
  }}
})
</script>
