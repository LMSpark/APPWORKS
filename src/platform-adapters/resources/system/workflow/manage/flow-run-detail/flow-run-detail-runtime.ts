/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-detail-runtime
 * 职责：运行详情页聚合刷新步骤/待办与设计只读图，不发起办理写入。
 * 边界：按原实例及指定步骤核对查询结果，图形选中状态不授予办理资格。
 * AI用途：从运行详情进入办理前复核指定步骤的唯一身份和实例归属。
 */
import {buildDataViewKey, type DataViewKey, type DataRow, type DataView} from '@spark-appworks/spark-data'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import {FLOW_DESIGN_SCENARIO_ID} from '../flow-design-client'
import type {FlowDesignGraphLayout} from '../flow-design-graph-projection'
import {captureFlowWorkbenchInstance, captureStepHistory, type FlowHandoverSource} from '../flow-run-page/flow-run-page-runtime'
import {prepareFlowDesignViews} from '../flow-design-runtime'
import {
  projectFlowRunDesign,
  buildFlowRunGraphNodeBadges,
  FLOW_RUN_GRAPH_NODE_BADGE_FIELD,
  type FlowRunGraphNodeBadges,
} from './flow-run-detail-graph-projection'
import {FLOW_MONITOR_SCENARIO_ID, FLOW_WORKBENCH_SCENARIO_ID} from '../flow-runtime-client'
const MONITOR_SCENARIO_ID = FLOW_MONITOR_SCENARIO_ID
const STEP_MODEL = 'WFOBJ_FLOW_RELATIONLINE_STEP'
const WAITING_MODEL = 'WFOBJ_FLOW_Waiting'

/** 详情页的节点、连线、步骤和待办视图键，以及图布局、状态标志和历史观察能力。 */
export type FlowRunDetailPreparedPage = Readonly<{
  /** 定位当前流程节点视图的地址。 */
  nodeViewKey: DataViewKey
  /** 定位流程连线视图的地址。 */
  edgeViewKey: DataViewKey
  /** 定位已办理步骤的视图地址。 */
  stepViewKey: DataViewKey
  /** 定位待办理记录的视图地址。 */
  waitingViewKey: DataViewKey
  /** 流程图所采用的节点位置和连线路径。 */
  graphLayout: FlowDesignGraphLayout
  /** 承载节点状态标记的字段名。 */
  nodeBadgeField: typeof FLOW_RUN_GRAPH_NODE_BADGE_FIELD
  /** 按流程节点索引办理状态。 */
  nodeBadges: FlowRunGraphNodeBadges
  /** 提示流程设计与运行记录的匹配情况。 */
  designNotice: string
  /** 控制是否展示尚待办理的步骤。 */
  showsWaitingStep: (detail: DataView, row: DataRow) => boolean
  /** 检查历史记录是否属于当前流程实例。 */
  assertHistory: () => void
  /** 订阅当前流程的历史记录变化。 */
  observeHistory: (invalidate: () => void) => () => void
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

/** 按实例和模型准备详情，可附带原步骤及其就绪和失效处理。 */
export type PrepareFlowRunDetailPageCommand = Readonly<{
  /** 本次实例用于装配视图或执行数据操作的运行环境。 */
  runtime: PageRuntime
  /** 从工作台入口传递的工作流标识。 */
  wfid: string
  /** 定位当前工作台关联的流程记录。 */
  flowid: string
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent?: () => void
  /** 关联本次办理或回读的原步骤标识。 */
  stepId?: string
  /** 只读交接独立于流程图和办理入口，仅使用原工作台已授权的步骤。 */
  onHistoryReady?: (source: FlowHandoverSource) => void
  /** 步骤记录完成装载后通知调用方。 */
  onStepReady?: (assertStep: () => void, observe: (invalidate: () => void) => () => void) => void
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
  const instanceView=requireView(workbench.getView('WFOBJ_FLOW','default'),'WFOBJ_FLOW')
  instanceView.queryContext={...instanceView.queryContext,rowid:wfid}
  stepView.queryContext = {...stepView.queryContext, WFOBJID: wfid}
  waitingView.queryContext = {...waitingView.queryContext, wfid}
  command.assertCurrent?.()
  await Promise.all([instanceView.refresh(),stepView.refresh(), waitingView.refresh(), stepStates?.refresh()])
  command.assertCurrent?.()
  const verifyInstance=captureFlowWorkbenchInstance(instanceView,{objectId:wfid,modelId:flowid})
  const assertInstance=()=>{
    verifyInstance()
    if (workbench.getView('WFOBJ_FLOW','default')!==instanceView||instanceView.queryContext['rowid']!==wfid) throw Error('流程实例查询已变化')
  }
  assertInstance()
  const assertSteps = captureHistory(stepView, '步骤')
  // 办理入口只依赖本次步骤查询，不等待设计图。重查或行归属变化后不可沿用。
  const stepId = command.stepId
  if (stepId) {
    const original = stepView.rows.find(row => row['rowid'] === stepId)
    if (original?.['WFOBJID'] !== wfid) throw Error('原步骤不属于当前实例，请重新读取')
    let assertRow: () => void
    try {
      assertRow = stepView.captureReadRow(original, ['rowid', 'WFOBJID', ...stepModels(stepView, original, flowid)])
    } catch {
      throw Error('原步骤不可读或已变化，请重新读取')
    }
    const assertStep = () => {
      assertInstance()
      assertRow(); stepModels(stepView, original, flowid)
      assertSteps()
      const matches = stepView.rows.filter(row => row['rowid'] === stepId)
      if (workbench.getView(STEP_MODEL, 'default') !== stepView || stepView.queryContext['WFOBJID'] !== wfid
        || matches.length !== 1 || matches[0] !== original) throw Error('原步骤不唯一或查询范围已变化，请重新读取')
    }
    assertStep()
    command.onStepReady?.(assertStep, invalidate => {
      const stopStep=observeQuery(stepView,assertStep,invalidate)
      const stopInstance=observeQuery(instanceView,assertStep,invalidate)
      return ()=>{stopStep();stopInstance()}
    })
  }
  const application=instanceView.rows[0]
  if (command.onHistoryReady && stepView.isCompleteResult() && application && instanceView.fieldAccess(application,'BusTblObjID').read==='visible') {
    const business=application['BusTblObjID']
    if (business===null || (typeof business==='string' && business.trim()===business)) {
      const busRowId=business??''
      const checkBusiness=captureFlowWorkbenchInstance(instanceView,{objectId:wfid,modelId:flowid,businessRowId:busRowId})
      const checkSteps=captureStepHistory(stepView,wfid,flowid)
      const assertHistoryCurrent=()=>{
        command.assertCurrent?.()
        assertInstance()
        checkBusiness()
        checkSteps()
        if (command.runtime.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)!==workbench || workbench.getView(STEP_MODEL)!==stepView) {
          throw Error('运行详情的原交接来源已变化')
        }
      }
      assertHistoryCurrent()
      command.onHistoryReady({flowObjectId:wfid,flowModelId:flowid,busRowId,assertHistoryCurrent})
    }
  }
  const assertWaiting = captureHistory(waitingView, '待办')
  const proofs = new WeakMap<DataRow, () => void>()
  const queries = new Map<DataView, () => void>([
    [instanceView,assertInstance],
    [stepView, captureHistoryRows(stepView, assertSteps, {proofs})],
    [waitingView, captureHistoryRows(waitingView, assertWaiting, {proofs, waitingInstance: wfid})],
  ])
  const design = await prepareFlowDesignViews(command.runtime, flowid, {
    captureGraphQuery(view) {
      const file = view.tableName === 'FlowDesignDocument'
      if (view.queryContext[file ? 'flowModelId' : 'FLOWID'] !== flowid) throw Error('流程图查询模型已变化')
      queries.set(view, file ? view.captureReadResult() : captureDesignHistory(view))
    },
    ...(command.assertCurrent ? {assertCurrent: command.assertCurrent} : {}),
  })
  command.assertCurrent?.()
  for (const check of queries.values()) check()
  if (stepView.queryContext['WFOBJID'] !== wfid || waitingView.queryContext['wfid'] !== wfid) {
    throw new Error('流程运行详情查询范围已变化')
  }
  // 钻取沿用完整步骤视图，任一行归属不明都不能交给下游。
  const receivers = new Map<string, unknown>()
  const badgeSteps = stepView.rows.map(row => {
    const visible = (field: string) => stepView.fieldAccess(row, field).read === 'visible' ? row[field] : undefined
    const id = visible('rowid')
    if (!identity(id) || receivers.has(id) || visible('WFOBJID') !== wfid) {
      throw new Error('流程步骤键不唯一、不可读或与当前实例不符')
    }
    stepModels(stepView, row, flowid)
    const receive = visible('ReceiveNodeModelId')
    receivers.set(id, receive)
    return {STATUS: visible('STATUS'), SendNodeModelId: visible('SendNodeModelId'), ReceiveNodeModelId: receive}
  })
  // 多人可各有同一步骤的待办。仅投影当前实例，不能用发送节点或同名节点补足接收身份。
  const badgeWaiting = waitingView.rows.filter(row => {
    const visible = (field: string) => waitingView.fieldAccess(row, field).read === 'visible' ? row[field] : undefined
    const instance = visible('wfid')
    if (!identity(instance)) throw new Error('流程待办归属不可读')
    if (instance !== wfid) return false
    const step = visible('StepID'), node = visible('NodeID')
    if ((Object.hasOwn(row, 'WFOBJID') && visible('WFOBJID') !== wfid) || visible('FlowID') !== flowid
      || !identity(step) || !identity(node) || receivers.get(step) !== node) {
      throw new Error('待办与原实例、模型、步骤或接收节点不符或不可读')
    }
    return true
  })
  const badges = buildFlowRunGraphNodeBadges(badgeSteps, badgeWaiting)
  const designSet = command.runtime.getDataSet(FLOW_DESIGN_SCENARIO_ID)
  const nodeView = requireView(designSet?.getView('WFM_FLOW_NODE', 'default'), 'WFM_FLOW_NODE')
  const edgeView = requireView(designSet?.getView('WFM_NODE_REALATION', 'default'), 'WFM_NODE_REALATION')
  if (!queries.has(nodeView) || !queries.has(edgeView)) throw Error('流程图来源已变化')
  const designNotice = projectFlowRunDesign(nodeView, flowid, {steps: badgeSteps, badges})
  return {
    nodeViewKey: design.nodeViewKey,
    edgeViewKey: design.edgeViewKey,
    stepViewKey: buildDataViewKey(STEP_MODEL, 'default', FLOW_WORKBENCH_SCENARIO_ID),
    waitingViewKey: buildDataViewKey(WAITING_MODEL, 'default', FLOW_WORKBENCH_SCENARIO_ID),
    graphLayout: design.graphLayout,
    nodeBadgeField: FLOW_RUN_GRAPH_NODE_BADGE_FIELD,
    nodeBadges: badges, designNotice,
    showsWaitingStep: captureWaitingMarkers(stepView, badgeWaiting, {proofs,flowid,assertInstance}),
    assertHistory() {
      command.assertCurrent?.()
      for (const check of queries.values()) check()
      if (command.runtime.resolveView(design.nodeViewKey) !== nodeView
        || command.runtime.resolveView(design.edgeViewKey) !== edgeView) throw Error('流程图来源已变化')
    },
    observeHistory(invalidate) {
      const stops = Array.from(queries, ([view, check]) => observeQuery(view, check, invalidate))
      return () => stops.forEach(stop => stop())
    },
  }
}

function identity(value: unknown): value is string {
  return typeof value === 'string' && !!value && value.trim() === value
}

/** 模型来自正式实例。步骤若另有模型字段则逐个核对，不允许隐藏或冲突的别名。 */
function stepModels(view: DataView, row: DataRow, modelId: string): string[] {
  const fields = ['FlowID', 'WFMID'].filter(field => Object.hasOwn(row, field))
  if (fields.some(field => view.fieldAccess(row, field).read !== 'visible' || row[field] !== modelId)) {
    throw Error('流程步骤模型不符或不可读')
  }
  return fields
}

/** 按接收、发送和是否显示作废记录限定本次步骤明细。 */
type StepDrilldown = Readonly<{
  /** 按接收方向读取的步骤信息。 */
  received: string | undefined;
  /** 按发出方向读取的步骤信息。 */
  sent: string | undefined;
  /** 控制是否显示已作废记录。 */
  showVoided: boolean | undefined
}>

/** 每次派生查询（含排序）均与原完整步骤核对，任一行不符即拒绝整批，不在浏览器补筛。 */
export function assertFlowStepDrilldown(source: DataView, detail: DataView, scope: StepDrilldown): () => void {
  const instance = source.queryContext['WFOBJID']
  if (!identity(instance) || detail.queryContext['WFOBJID'] !== instance || detail.dataTable !== source.dataTable
    || detail === source || source.primaryKey !== 'rowid' || detail.primaryKey !== 'rowid') throw Error('步骤查询来源不符')
  const instanceView=source.dataSet?.getView('WFOBJ_FLOW','default')
  const verify=captureFlowWorkbenchInstance(instanceView,{objectId:instance})
  const modelId=instanceView?.rows[0]?.['WFMID']
  const checkInstance=()=>{
    verify()
    if (instanceView?.queryContext['rowid']!==instance||source.dataSet?.getView('WFOBJ_FLOW','default')!==instanceView) throw Error('原审批实例已变化')
  }
  checkInstance()
  if (!identity(modelId)) throw Error('原实例模型不可读')
  const checkSource = captureHistory(source, '步骤')
  const checkDetail = captureHistory(detail, '步骤明细')
  checkSource(); checkDetail()
  const originals = new Map<string, DataRow>()
  const required = new Set<string>()
  const endpoints = [['ReceiveNodeModelId', scope.received], ['SendNodeModelId', scope.sent]] as const
  for (const row of source.rows) {
    const id = row['rowid']
    if (!identity(id) || originals.has(id) || source.fieldAccess(row, 'rowid').read !== 'visible'
      || source.fieldAccess(row, 'WFOBJID').read !== 'visible' || row['WFOBJID'] !== instance) throw Error('原步骤身份不唯一或归属不可读')
    originals.set(id, row)
    // 只用可读的原步骤证明缺行，不把原行补进派生结果，也不猜隐藏端点。
    if (endpoints.some(([field, expected]) => expected !== undefined &&
      (source.fieldAccess(row, field).read !== 'visible' || row[field] !== expected))) continue
    if (scope.showVoided || ['0', '1'].includes(stepState(source, row))) required.add(id)
  }
  const seen = new Set<string>()
  for (const row of detail.rows) {
    const visible = (field: string) => detail.fieldAccess(row, field).read === 'visible' ? row[field] : undefined
    const id = visible('rowid')
    if (!identity(id) || seen.has(id) || visible('WFOBJID') !== instance) throw Error('明细步骤身份或实例不符')
    seen.add(id)
    const original = originals.get(id)
    if (!original) throw Error('步骤不在原查询中，请刷新流程详情')
    stepModels(source, original, modelId)
    stepModels(detail, row, modelId)
    for (const [field, expected] of endpoints) {
      if (expected === undefined && source.fieldAccess(original, field).read === 'visible'
        && detail.fieldAccess(row, field).read === 'visible' && original[field] !== row[field]) {
        throw Error('步骤连线端点已变化，请刷新流程详情')
      }
      if (expected !== undefined && (!identity(expected) || source.fieldAccess(original, field).read !== 'visible'
        || original[field] !== expected || visible(field) !== expected)) throw Error('步骤连线端点不符')
    }
    const kind = visible('STEPTYPE')
    if (source.fieldAccess(original, 'STEPTYPE').read !== 'visible' || !(identity(kind) || Number.isSafeInteger(kind))
      || String(kind) === '12' || String(kind) !== String(original['STEPTYPE'])) throw Error('步骤类型已变化或超出查询范围')
    // 步骤摘要与图徽标必须来自一致的办理记录，不能按姓名推断参与人。
    for (const field of ['SendUserId', 'ReceiveUserId', 'STATUS']) {
      if (source.fieldAccess(original, field).read === 'visible' && detail.fieldAccess(row, field).read === 'visible'
        && original[field] !== row[field]) throw Error('步骤参与人或办理状态已变化，请刷新流程详情')
    }
    const state = stepState(detail, row)
    if (state !== stepState(source, original)) throw Error('步骤状态已变化，请刷新流程详情')
    required.delete(id)
    if (!scope.showVoided && state !== '0' && state !== '1') throw Error('步骤状态超出查询范围')
  }
  if (required.size) throw Error('步骤明细缺少原查询范围内的记录，请刷新流程详情')
  // 两边同时被改成相同值也不能替代两次各自的正式结果。
  const sourceRows = captureHistoryRows(source, checkSource)
  const detailRows = captureHistoryRows(detail, checkDetail)
  return () => {checkInstance(); sourceRows(); detailRows()}
}

/** 正式状态允许整数与对应文本，不能用不可读或非标量结果推定状态。 */
function stepState(view: DataView, row: DataRow): string {
  if (view.fieldAccess(row, 'StepState').read !== 'visible') throw Error('步骤状态不可读')
  const value = row['StepState']
  if (!identity(value) && !Number.isSafeInteger(value)) throw Error('步骤状态无效')
  return String(value)
}

/** 补核图返回到界面订阅之间的空隙。只观察原查询，不刷新视图或转移办理权限。 */
function observeQuery(view: DataView, check: () => void, invalidate: () => void): () => void {
  let active = true
  const changed = () => {
    if (!active) return
    try {check()} catch {expired()}
  }
  const expired = () => {
    if (!active) return
    stop()
    invalidate()
  }
  const stop = () => {
    active = false
    view.events.off('configChanged', changed)
    view.events.off('rowsChanged', changed)
    view.events.off('requestStateChanged', changed)
    view.events.off('disposing', expired)
  }
  if (view.destroyed) {invalidate(); return () => {}}
  view.events.on('configChanged', changed)
  view.events.on('rowsChanged', changed)
  view.events.on('requestStateChanged', changed)
  view.events.on('disposing', expired)
  changed()
  return stop
}

/** 运行图和步骤明细共用原行核验。仅待办提供实例参数，其他实例的待办只核归属。 */
function captureHistoryRows(view: DataView, check: () => void, options: HistoryOptions = {}): () => void {
  const {waitingInstance} = options
  const steps = waitingInstance === undefined
  const fields = steps
    ? ['rowid', 'WFOBJID', 'FlowID', 'WFMID', 'STATUS', 'StepState', 'STEPTYPE', 'SendNodeModelId', 'ReceiveNodeModelId', 'SendUserId', 'ReceiveUserId']
    : ['rowid', 'wfid', 'WFOBJID', 'FlowID', 'StepID', 'NodeID', 'UserID']
  return captureVisibleRows(view, check, {fields, ...options})
}

function captureDesignHistory(view: DataView): () => void {
  const check = captureHistory(view, '设计图')
  if (view.tableName === 'WFM_FLOW_NODE') return captureVisibleRows(view, check, {fields: ['rowid', 'FLOWID', 'TITLE']})
  if (view.tableName === 'WFM_NODE_REALATION') return captureVisibleRows(view, check, {fields: ['rowid', 'FLOWID', 'UpNodeID', 'NextNodeID']})
  return check
}

type HistoryOptions = Readonly<{waitingInstance?: string; proofs?: WeakMap<DataRow, () => void>}>
type HistoryFields = HistoryOptions & Readonly<{fields: readonly string[]}>

/** 只追踪当前可读的正式字段，运行图写入的内存徽标不属于原查询。 */
function captureVisibleRows(view: DataView, check: () => void, options: HistoryFields): () => void {
  const {fields, waitingInstance} = options
  const checks = view.rows.map(row => {
    const visible = (field: string) => Object.hasOwn(row, field) && view.fieldAccess(row, field).read === 'visible'
    const scope = waitingInstance === undefined || (visible('wfid') && row['wfid'] === waitingInstance) ? fields : ['wfid']
    const present = scope.filter(field => Object.hasOwn(row, field))
    const readable = present.filter(visible)
    const verify = readable.length ? view.captureReadRow(row, readable) : undefined
    const verifyRow = () => {
      verify?.()
      if (scope.some(field => Object.hasOwn(row, field) !== present.includes(field)
        || visible(field) !== readable.includes(field))) throw Error('流程记录字段或可见范围已变化')
    }
    options.proofs?.set(row, verifyRow)
    return verifyRow
  })
  return () => {
    check()
    if (checks.length !== view.rows.length) throw Error('流程记录范围已变化')
    for (const verify of checks) verify()
  }
}

/** 同一步骤可有多人待办。只使用原图已核对的待办行，不按新值重分配标记，也不授予办理权。 */
type MarkerSource=Readonly<{proofs:WeakMap<DataRow,()=>void>;flowid:string;assertInstance():void}>
function captureWaitingMarkers(steps: DataView, matches: readonly DataRow[], source:MarkerSource): FlowRunDetailPreparedPage['showsWaitingStep'] {
  const {proofs,flowid,assertInstance}=source
  const originals = new Map(steps.rows.map(row => [row['rowid'], row]))
  const markers = new Map<string, Array<() => void>>()
  for (const item of matches) {
    const key = item['StepID'], original = originals.get(key)
    const verifyStep = original && proofs.get(original), verifyWaiting = proofs.get(item)
    if (!identity(key) || !verifyStep || !verifyWaiting) throw Error('缺少原步骤或待办查询依据')
    const checks = markers.get(key) ?? [verifyStep]
    checks.push(verifyWaiting)
    markers.set(key, checks)
  }
  return (detail, row) => {
    if (detail === steps || detail.dataTable !== steps.dataTable || detail.dataSet !== steps.dataSet) return false
    try {
      detail.captureReadRow(row, ['rowid', 'WFOBJID', 'ReceiveNodeModelId'])()
      const key = row['rowid'], original = originals.get(key)
      if (!identity(key)) return false
      const checks = markers.get(key)
      if (!original || !checks) return false
      for (const check of checks) check()
      assertInstance()
      if (row['WFOBJID'] !== original['WFOBJID'] || detail.queryContext['WFOBJID'] !== row['WFOBJID']
        || row['ReceiveNodeModelId'] !== original['ReceiveNodeModelId']) return false
      const aliases=stepModels(detail,row,flowid)
      if (aliases.length) detail.captureReadRow(row,aliases)()
      return true
    } catch {return false}
  }
}
