/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-detail-runtime
 * 职责：运行详情页聚合刷新步骤/待办与设计只读图，不发起办理写入。
 */
import {buildDataViewKey, type DataView} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {FLOW_DESIGN_SCENARIO_ID} from '../flow-design-client'
import type {FlowDesignGraphLayout} from '../flow-design-graph-projection'
import {prepareFlowDesignViews} from '../flow-design-runtime'
import {
  applyFlowRunGraphNodeBadges,
  buildFlowRunGraphNodeBadges,
  FLOW_RUN_GRAPH_NODE_BADGE_FIELD,
  type FlowRunGraphNodeBadges,
} from './flow-run-detail-graph-projection'

import {FLOW_MONITOR_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID} from '../flow-runtime-client'

const MONITOR_SCENARIO_ID = FLOW_MONITOR_SCENARIO_ID
const STEP_MODEL = 'WFOBJ_FLOW_RELATIONLINE_STEP'
const WAITING_MODEL = 'WFOBJ_FLOW_Waiting'

export type FlowRunDetailPreparedPage = Readonly<{
  nodeViewKey: string
  edgeViewKey: string
  stepViewKey: string
  waitingViewKey: string
  graphLayout: FlowDesignGraphLayout
  nodeBadgeField: typeof FLOW_RUN_GRAPH_NODE_BADGE_FIELD
  nodeBadges: FlowRunGraphNodeBadges
}>

function requireView(view: DataView | undefined, modelName: string): DataView {
  if (!view || view.destroyed) throw new Error(`流程运行详情缺少正式 ${modelName} 视图`)
  return view
}

// 缺页时不能用当前页推断整个节点的状态。设计图异步装配后仍须使用原查询。
function captureHistory(view: DataView, label: string): () => void {
  if (view.loadingError) throw view.loadingError
  if (view.countReported === false || view.nextPageAvailable === true || view.total !== view.rows.length) {
    throw new Error(`流程${label}查询结果不完整，请重新读取`)
  }
  return view.captureReadResult()
}

export type PrepareFlowRunDetailPageCommand = Readonly<{
  runtime: PageRuntime
  wfid: string
  flowid: string
  assertCurrent?: () => void
  stepId?: string
  onStepReady?: (assertStep: () => void) => void
}>

/** 刷新监控场景步骤/待办，并装配伙伴设计场景只读图。 */
export async function prepareFlowRunDetailPage(
  command: PrepareFlowRunDetailPageCommand,
): Promise<FlowRunDetailPreparedPage> {
  const wfid = typeof command.wfid === 'string' ? command.wfid.trim() : ''
  const flowid = typeof command.flowid === 'string' ? command.flowid.trim() : ''
  if (!wfid) throw new Error('缺少流程实例标识 wfid')
  if (!flowid) throw new Error('缺少流程模型标识 flowid')
  command.assertCurrent?.()
  if (!command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)) {
    throw new Error('运行详情缺少流程设计伙伴场景，请确认 peerScenarioIds 已装配')
  }
  const monitor = command.runtime.getDataSet(MONITOR_SCENARIO_ID)
  if (!monitor) throw new Error('流程运行详情场景尚未装配')
  const workbench = command.runtime.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
  if (!workbench) throw new Error('运行详情缺少运行工作台伙伴场景')
  const stepStates = workbench.getView('AppendStepStates', 'default')
  const stepView = requireView(workbench.getView(STEP_MODEL, 'default'), STEP_MODEL)
  const waitingView = requireView(workbench.getView(WAITING_MODEL, 'default'), WAITING_MODEL)
  stepView.queryContext = {...stepView.queryContext, WFOBJID: wfid}
  waitingView.queryContext = {...waitingView.queryContext, wfid}
  command.assertCurrent?.()
  await Promise.all([stepView.refresh(), waitingView.refresh(), stepStates?.refresh()])
  command.assertCurrent?.()
  const assertSteps = captureHistory(stepView, '步骤')
  // 办理入口只依赖本次步骤查询，不等待设计图。重查或行归属变化后不可沿用。
  const stepId = command.stepId
  if (stepId) {
    const original = stepView.rows.find(row => row['rowid'] === stepId)
    if (original?.['WFOBJID'] !== wfid) throw Error('原步骤不属于当前实例，请重新读取')
    let assertRow: () => void
    try {
      assertRow = stepView.captureReadRow(original, ['rowid', 'WFOBJID'])
    } catch {
      throw Error('原步骤不可读或已变化，请重新读取')
    }
    const assertStep = () => {
      assertRow()
      assertSteps()
      const matches = stepView.rows.filter(row => row['rowid'] === stepId)
      if (workbench.getView(STEP_MODEL, 'default') !== stepView || stepView.queryContext['WFOBJID'] !== wfid
        || matches.length !== 1 || matches[0] !== original) throw Error('原步骤不唯一或查询范围已变化，请重新读取')
    }
    assertStep()
    command.onStepReady?.(assertStep)
  }
  const assertWaiting = captureHistory(waitingView, '待办')
  const design = await prepareFlowDesignViews(command.runtime, flowid, {
    ...(command.assertCurrent ? {assertCurrent: command.assertCurrent} : {}),
  })
  command.assertCurrent?.()
  assertSteps()
  assertWaiting()
  if (stepView.queryContext['WFOBJID'] !== wfid || waitingView.queryContext['wfid'] !== wfid) {
    throw new Error('流程运行详情查询范围已变化')
  }
  // 钻取沿用完整步骤视图，任一行归属不明都不能交给下游。
  const badgeSteps = stepView.rows.map(row => {
    if (stepView.fieldAccess(row, 'WFOBJID').read !== 'visible' || row['WFOBJID'] !== wfid) {
      throw new Error('流程步骤与当前实例不符或不可读')
    }
    const visible = (field: string) => stepView.fieldAccess(row, field).read === 'visible' ? row[field] : undefined
    return {STATUS: visible('STATUS'), SendNodeModelId: visible('SendNodeModelId'), ReceiveNodeModelId: visible('ReceiveNodeModelId')}
  })
  // 与步骤表的待办标记一样，节点状态只取当前实例，不能按同名节点跨实例合并。
  const hasIdentity = (value: unknown) => typeof value === 'string' ? value.trim().length > 0
    : typeof value === 'number' && Number.isFinite(value)
  const badgeWaiting = waitingView.rows.filter(row => {
    if (waitingView.fieldAccess(row, 'wfid').read !== 'visible' || !hasIdentity(row['wfid'])) throw new Error('流程待办归属不可读')
    if (row['wfid'] !== wfid) return false
    if (waitingView.fieldAccess(row, 'NodeID').read !== 'visible' || !hasIdentity(row['NodeID'])) throw new Error('流程待办节点不可读')
    return true
  })
  const badges = buildFlowRunGraphNodeBadges(badgeSteps, badgeWaiting)
  const designSet = command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)
  const nodeView = requireView(designSet?.getView('WFM_FLOW_NODE', 'default'), 'WFM_FLOW_NODE')
  applyFlowRunGraphNodeBadges(nodeView, badges)
  return {
    nodeViewKey: design.nodeViewKey,
    edgeViewKey: design.edgeViewKey,
    stepViewKey: buildDataViewKey(STEP_MODEL, 'default', FLOW_WORKBENCH_SCENARIO_ID),
    waitingViewKey: buildDataViewKey(WAITING_MODEL, 'default', FLOW_WORKBENCH_SCENARIO_ID),
    graphLayout: design.graphLayout,
    nodeBadgeField: FLOW_RUN_GRAPH_NODE_BADGE_FIELD,
    nodeBadges: badges,
  }
}
