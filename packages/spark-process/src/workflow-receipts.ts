/**
 * @module @spark-appworks/spark-process:workflow-receipts
 * 职责：按派发前的图和本次返回的节点标识核对试跑结果，保留可定位的差异。
 * 边界：不读取业务行，不求值条件。不把缺少回执解释为步骤未执行。
 * AI用途：重开原命令时区分明确失败、必经缺项、断开的回执路径和计数差异。
 */
import type {WorkflowLink} from './workflow-graph'

/** 由宿主按原命令校验归属后投影，不携带输出内容。 */
type StepReceipt = Readonly<{
  /** 原节点键。 */
  nodeId: string
  /** 仅服务明确返回失败时为真。 */
  failed: boolean
  /** 服务报告的数量。 */
  count: number
  /** 可见输出行数，无输出数据时保留空值。 */
  visibleCount: number | null
}>

/** 本次试跑范围。单节点不套用整图的必经条件。 */
type ReceiptCheck = Readonly<{
  /** 服务返回的已核节点。 */
  steps: readonly StepReceipt[]
  /** 调用方提交的正式测试模式。 */
  mode: 'node' | 'workflow'
  /** 原图由本次运行上下文认定，不从回执补造。 */
  graph?: Readonly<{
    nodeIds: readonly string[]
    requiredNodeIds: readonly string[]
    conditional: boolean
    route?: Readonly<{start: string; links: readonly WorkflowLink[]}>
  }>
}>

/** 只沿本次有回执的端点推进。分支汇合允许替代路径，返回次序不作为执行顺序。 */
function reachable(start: string, links: readonly WorkflowLink[], received: ReadonlySet<string>): Set<string> {
  const reached = new Set<string>()
  if (!received.has(start)) return reached
  reached.add(start)
  const children = new Map<string, string[]>()
  for (const {source, target} of links) {
    if (!received.has(source) || !received.has(target)) continue
    const next = children.get(source)
    if (next) next.push(target)
    else children.set(source, [target])
  }
  for (const id of reached) for (const target of children.get(id) ?? []) reached.add(target)
  return reached
}

/** 回执缺项与执行失败独立结算。即使条件图的所有节点都有回执，也不能证明实际命中路径。 */
export function reconcileWorkflowReceipts(input: ReceiptCheck) {
  const {steps, mode} = input
  const graph = mode === 'workflow' ? input.graph : undefined
  const received = new Set(steps.map(step => step.nodeId))
  const failed = steps.filter(step => step.failed).map(step => step.nodeId)
  const countGaps = steps.filter(step => step.count !== step.visibleCount).map(step => step.nodeId)
  const route = graph?.route
  const missing = graph?.requiredNodeIds.filter(id => !received.has(id)) ?? []
  const disconnected: string[] = []
  if (route) {
    if (!received.has(route.start) && !missing.includes(route.start)) missing.unshift(route.start)
    const reached = reachable(route.start, route.links, received)
    for (const id of received) if (!reached.has(id)) disconnected.push(id)
  }
  const covered = mode === 'node' || graph?.conditional === false && graph.nodeIds.every(id => received.has(id))
  const completeness = missing.length || disconnected.length ? 'partial'
    : covered && !countGaps.length ? 'complete' : 'unverified'
  const outcome = failed.length ? 'failed' : completeness === 'complete' ? 'success' : completeness
  return {outcome, completeness, failed, missing, disconnected, countGaps}
}
