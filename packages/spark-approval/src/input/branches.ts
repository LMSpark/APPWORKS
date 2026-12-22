/**
 * @module @spark-appworks/spark-approval:input/branches
 * 职责：将办理人对各分支的选择转换成一次提交和确认摘要。
 * 边界：服务只接收一个返回标志，不能扩大到未勾选返回的分支。人员范围另核。
 * AI用途：从原选项取节点身份、标题和方向，忽略未选分支的旧选择。
 */
import {assertFlowRunBranches, readFlowRunNextTargets} from '../flow-run-handle-options'

/** 本次参数视图每个节点的有效输入，节点键由宿主从原行取得。 */
type BranchInput = Readonly<{
  /** 原分支行键。 */
  nodeId: unknown
  /** 本次编辑行。 */
  value: Readonly<Record<string, unknown>>
}>

/** 核原节点全集，生成同一选择的确认内容、命令节点与统一返回标志。 */
export function captureFlowRunBranches(data: Record<string, unknown>, inputs: readonly BranchInput[]) {
  const targets = readFlowRunNextTargets(data)
  const remaining = new Map(targets.map(node => [node.id, node]))
  let returning: boolean | undefined
  const selected = inputs.flatMap(({nodeId, value}) => {
    const node = typeof nodeId === 'string' ? remaining.get(nodeId) : undefined
    if (!node || !remaining.delete(node.id)) throw Error('办理节点身份不符')
    if (value['selected'] !== true) return []
    const users = value['ExecUserList']
    if (!Array.isArray(users) || users.some((user: unknown) => typeof user !== 'string')) throw Error('办理人员选择无效')
    const checked = value['checkedReturn']
    if (typeof checked !== 'boolean') throw Error('返回原办理人选项无效')
    if (returning !== undefined && returning !== checked) {
      throw Error('一次提交只能使用一种“返回原办理人”选择，请核对已选分支')
    }
    returning = checked
    return [{nodeId:node.id, title:node.title, direction:node.direction, selectedUsers:users.map(String)}]
  })
  if (remaining.size) throw Error('办理节点参数与原选项不符')
  const nodes = selected.map(node => ({NodeId:node.nodeId, ExecUserList:node.selectedUsers}))
  const isReturn = returning === true
  assertFlowRunBranches(data, nodes, isReturn)
  return {selected, nodes, isReturn}
}

/** 按原节点核对所选分支和本人可见后继。步骤条数不代表接收人数或本次命令的执行结果。 */
export function compareFlowRunSuccessors(selected: readonly string[], visible: readonly string[]) {
  const counts = new Map<string, number>()
  for (const nodeId of visible) counts.set(nodeId, (counts.get(nodeId) ?? 0) + 1)
  const matched: Array<{nodeId: string; count: number}> = []
  const missing: string[] = []
  for (const nodeId of new Set(selected)) {
    const count = counts.get(nodeId)
    if (count) matched.push({nodeId,count})
    else missing.push(nodeId)
    counts.delete(nodeId)
  }
  const additional = Array.from(counts, ([nodeId,count]) => ({nodeId,count}))
  return {matched,missing,additional}
}
