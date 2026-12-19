/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-detail-graph-projection
 * 职责：按运行步骤/待办为设计图节点打上 in-memory 展示字段，供 RendererGraph 徽标规则消费。
 * 边界：徽标只用于展示，不改正式状态或待办权限。
 * AI用途：同一节点既有已完成步骤又有待办时优先显示待办。
 */
import type {DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
/** 用于识别完成状态及收发节点的运行步骤记录。 */
type FlowRunDetailStepRow = Readonly<Record<string, unknown>>
/** 按节点标识投影待办理状态的记录。 */
type FlowRunDetailWaitingRow = Readonly<Record<string, unknown>>

const NODE_BADGE_FIELD = 'runGraphBadge'

/** 运行图节点的完成或待办标志，待办优先展示。 */
export type FlowRunNodeBadge = 'completed' | 'waiting'
/** 从运行步骤及待办派生的节点标识到展示标志的映射。 */
export type FlowRunGraphNodeBadges = Readonly<Record<string, FlowRunNodeBadge>>

function normalizeText(value: unknown): string {
  return typeof value === 'string' && value.trim() === value ? value : ''
}

function rowId(row: FlowRunDetailStepRow | FlowRunDetailWaitingRow): string {
  return normalizeText(row['rowid'])
}

/** 推导节点已完成/待办集合，待办优先于已完成。 */
export function buildFlowRunGraphNodeBadges(
  steps: readonly FlowRunDetailStepRow[],
  waiting: readonly FlowRunDetailWaitingRow[],
): FlowRunGraphNodeBadges {
  const completed = new Set<string>()
  const waitingNodes = new Set<string>()
  for (const item of steps) {
    if (item['STATUS'] !== '1' && item['STATUS'] !== 1) continue
    const send = normalizeText(item['SendNodeModelId'])
    const receive = normalizeText(item['ReceiveNodeModelId'])
    if (send) completed.add(send)
    if (receive) completed.add(receive)
  }
  for (const item of waiting) {
    const nodeId = normalizeText(item['NodeID'])
    if (nodeId) waitingNodes.add(nodeId)
  }
  const badges = new Map<string, FlowRunNodeBadge>()
  for (const id of completed) {
    badges.set(id, 'completed')
  }
  for (const id of waitingNodes) badges.set(id, 'waiting')
  return Object.fromEntries(badges)
}

/** 将徽标字段写入节点行（仅内存展示，不提交）。 */
export function applyFlowRunGraphNodeBadges(nodeView: DataView, badges: FlowRunGraphNodeBadges, eligible?: ReadonlySet<string>): void {
  for (const row of nodeView.rows) {
    if (!isRecord(row)) continue
    const id = !eligible || nodeView.fieldAccess(row, 'rowid').read === 'visible' ? rowId(row) : ''
    const badge = id && (!eligible || eligible.has(id)) && Object.hasOwn(badges, id) ? badges[id] : undefined
    if (badge) row[NODE_BADGE_FIELD] = badge
    else Reflect.deleteProperty(row, NODE_BADGE_FIELD)
  }
}

export const FLOW_RUN_GRAPH_NODE_BADGE_FIELD = NODE_BADGE_FIELD

/** 仅向本模型唯一可读的节点投影徽标。只比较可读步骤端点，不据设计图补造历史路径。 */
export function projectFlowRunDesign(nodeView: DataView, modelId: string, input: FlowRunDesignInput): string {
  const eligible = new Set<string>(), seen = new Set<string>()
  for (const row of nodeView.rows) {
    if (nodeView.fieldAccess(row, 'rowid').read !== 'visible') continue
    const id = rowId(row)
    if (!id) continue
    if (seen.has(id)) eligible.delete(id)
    else if (nodeView.fieldAccess(row, 'FLOWID').read === 'visible' && row['FLOWID'] === modelId) eligible.add(id)
    seen.add(id)
  }
  applyFlowRunGraphNodeBadges(nodeView, input.badges, eligible)
  const unmatched = (value: unknown) => value !== undefined && value !== null && value !== '' && !eligible.has(normalizeText(value))
  const partial = input.steps.some(step => unmatched(step['SendNodeModelId']) || unmatched(step['ReceiveNodeModelId']))
  const notice = '当前设计图叠加本次可见的步骤和待办。历史执行路径尚未核实。'
  return partial ? `${notice}部分步骤节点无法与当前设计唯一对应，请核对步骤记录。` : notice
}

/** 仅将本次可见步骤及待办标记叠加到当前设计图，不能据此还原历史执行路径。 */
type FlowRunDesignInput = Readonly<{
  /** 按流程实例组织的处理步骤。 */
  steps: readonly FlowRunDetailStepRow[];
  /** 跟踪节点对应的状态标记。 */
  badges: FlowRunGraphNodeBadges
}>
