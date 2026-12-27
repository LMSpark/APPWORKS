/**
 * @module @spark-appworks/spark-approval:input/branches
 * 职责：将办理人对各分支的选择转换成一次提交和确认摘要。
 * 边界：服务只接收一个返回标志，不能扩大到未勾选返回的分支。人员范围另核。
 * AI用途：从原选项取节点身份、标题和方向，忽略未选分支的旧选择。
 */
import {assertFlowRunBranches, readFlowRunNextTargets} from '../flow-run-handle-options'
import {handlingUserId} from './handling-people'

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
  const targetsForReadback = Object.freeze(nodes.map(node=>Object.freeze({
    nodeId:node.NodeId,userIds:Object.freeze(node.ExecUserList.map(handlingUserId)),
  })))
  return {selected, nodes, isReturn, targetsForReadback}
}

/** 已按原实例、发送人、父步骤和流程核验的单个后继。不可读的接收人不得参与人员配对。 */
type VisibleSuccessor = Readonly<{
  /** 后继节点键。 */
  nodeId: string
  /** 后继步骤键。 */
  step: string
  /** 本次可读的接收人键。不可读时显式传 null，禁止漏传。 */
  userId: string | null
}>

/** 按原节点和指定人逐个列出可见步骤。只交付所选顺序，不泄露其他办理人的身份或推断签收。 */
export function compareFlowRunSuccessors(selected: ReturnType<typeof captureFlowRunBranches>['targetsForReadback'], visible: readonly VisibleSuccessor[]) {
  const counts = new Map<string, number>()
  const seen = new Set<string>()
  const steps = new Map<string,string[]>()
  for (const {nodeId,step,userId} of visible) {
    if (!step.trim() || step.trim()!==step || seen.has(step)) throw Error('交接步骤键缺失或重复')
    seen.add(step)
    counts.set(nodeId, (counts.get(nodeId) ?? 0) + 1)
    if (!userId) continue
    const key = JSON.stringify([nodeId,userId])
    const list = steps.get(key) ?? []
    list.push(step)
    steps.set(key,list)
  }
  const recipients = selected.flatMap(({nodeId,userIds})=>userIds.map((id,index)=>({
    nodeId,ordinal:index+1,steps:steps.get(JSON.stringify([nodeId,id])) ?? [],
  })))
  const matched: Array<{nodeId: string; count: number}> = []
  const missing: string[] = []
  for (const {nodeId} of selected) {
    const count = counts.get(nodeId)
    if (count) matched.push({nodeId,count})
    else missing.push(nodeId)
    counts.delete(nodeId)
  }
  const additional = Array.from(counts, ([nodeId,count]) => ({nodeId,count}))
  const assigned = new Map(selected.filter(item=>item.userIds.length).map(item=>[item.nodeId,new Set(item.userIds)]))
  const unverified: string[] = [], otherRecipients: string[] = []
  for (const {nodeId,step,userId} of visible) {
    const expected = assigned.get(nodeId)
    if (!expected) continue
    if (!userId) unverified.push(step)
    else if (!expected.has(userId)) otherRecipients.push(step)
  }
  return {matched,missing,additional,recipients,unverified,otherRecipients}
}
