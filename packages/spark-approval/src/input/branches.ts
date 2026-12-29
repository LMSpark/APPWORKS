/**
 * @module @spark-appworks/spark-approval:input/branches
 * 职责：将办理人对各分支的选择转换成一次提交和确认摘要。
 * 边界：服务只接收一个返回标志，不能扩大到未勾选返回的分支。人员范围另核。
 * AI用途：从原选项取节点身份、标题和方向，忽略未选分支的旧选择。
 */
import {assertFlowRunBranches, readFlowRunNextTargets} from '../flow-run-handle-options'
import {readApprovalStepCode,readStepDecision} from '../step-handover'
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
    nodeId:node.NodeId,end:targets.some(target=>target.id===node.NodeId && target.end),userIds:Object.freeze(node.ExecUserList.map(handlingUserId)),
  })))
  return {selected, nodes, isReturn, targetsForReadback}
}

/** 原实例、本步、本人发送的可见后继。状态和执行人无读取权时显式传空。 */
export type ApprovalSuccessor = Readonly<{
  /** 后继接收节点键。 */
  nodeId:string
  /** 后继步骤正式键。 */
  step:string
  /** 原查询的 STEPTYPE，仅普通提交可核无人员结束记录。 */
  stepType:number|string
  /** 明确空串表示无人员，null 表示不可核对，不能用发送人替代。 */
  userId:string|null
  /** 步骤状态来自原表 StepState，已读不等于已办理。 */
  state:number|string
  /** 办理标志，原表 STATUS。 */
  status:number|string|null
  /** 原表 Executor，禁止从候选人或登录人补值。 */
  executor:string|null
}>

/** 逐步交付可核实的执行事实，不向页面传回人员身份。 */
export type ApprovalSuccessorOutcome = Readonly<{
  /** 直接后继的原步骤键。 */
  step:string
  /** 本次核实到的办理事实，不代表签收或并发提交的胜者。 */
  kind:ReturnType<typeof readStepDecision>['kind']
}>

function successorOutcome(row:ApprovalSuccessor):ApprovalSuccessorOutcome {
  const {userId,step,state,status,executor}=row
  const kind=!userId||status===null?'unverified':
    readStepDecision({ReceiveUserId:userId,StepState:state,STATUS:status,Executor:executor}).kind
  return Object.freeze({step,kind})
}

/** 按原分支和人员顺序分别列出办理结果。未指定人时只按节点交付，不推断签收或并发决定次数。 */
export function compareFlowRunSuccessors(selected: ReturnType<typeof captureFlowRunBranches>['targetsForReadback'], visible: readonly ApprovalSuccessor[], before:ReadonlySet<string>) {
  const ending=selected.find(item=>item.end)
  if (ending && (selected.length!==1 || ending.userIds.length)) throw Error('结束节点的原选择冲突')
  const counts = new Map<string, number>()
  const seen = new Set<string>()
  const priorSteps:string[]=[]
  let record:ApprovalSuccessor|undefined
  const steps = new Map<string,ApprovalSuccessorOutcome[]>()
  const assigned = new Map(selected.map(item=>[item.nodeId,new Set(item.userIds)]))
  const unverified: string[] = [], otherRecipients: string[] = []
  for (const row of visible) {
    const {nodeId,step,userId}=row
    if (!step.trim() || step.trim()!==step || seen.has(step)) throw Error('交接步骤键缺失或重复')
    seen.add(step)
    // 退回会恢复原步骤，早先的转交仍持有相同 LastStepID。只分出提交前已见的正式键。
    if (before.has(step)) {
      priorSteps.push(step)
      continue
    }
    record??=row
    counts.set(nodeId, (counts.get(nodeId) ?? 0) + 1)
    if (ending) continue
    const expected=assigned.get(nodeId)
    if (!expected) continue
    if (expected.size) {
      if (!userId) {unverified.push(step);continue}
      if (!expected.has(userId)) {otherRecipients.push(step);continue}
    }
    const key = JSON.stringify([nodeId,expected.size?userId:null])
    const list = steps.get(key) ?? []
    list.push(successorOutcome(row))
    steps.set(key,list)
  }
  const ordered=(nodeId:string,userId:string|null)=>Object.freeze(steps.get(JSON.stringify([nodeId,userId])) ?? [])
  const recipients = selected.flatMap(({nodeId,userIds})=>userIds.map((id,index)=>Object.freeze({
    nodeId,ordinal:index+1,steps:ordered(nodeId,id),
  })))
  const automatic=selected.flatMap(({nodeId,userIds})=>{
    if (userIds.length) return []
    const rows=ordered(nodeId,null)
    return rows.length?[Object.freeze({nodeId,steps:rows})]:[]
  })
  const matched: Array<Readonly<{nodeId: string; count: number}>> = []
  const missing: string[] = []
  for (const {nodeId} of selected) {
    const count = counts.get(nodeId)
    if (count) matched.push(Object.freeze({nodeId,count}))
    else missing.push(nodeId)
    counts.delete(nodeId)
  }
  const additional = Array.from(counts, ([nodeId,count]) => Object.freeze({nodeId,count}))
  // 指定节点、唯一的本人直连、显式无接收人和已处理标志缺一不可。实例终态由实例查询另核。
  const count=seen.size-priorSteps.length
  const endStep=ending && count===1 && record?.nodeId===ending.nodeId &&
    record.userId==='' && record.executor===null && readApprovalStepCode(record.stepType)==='0' &&
    record.status!==null && readApprovalStepCode(record.status)==='1' && readApprovalStepCode(record.state)==='1'
    ? record.step : null
  const alignment = !selected.length ? 'unselected' :
    additional.length || otherRecipients.length || recipients.some(item=>item.steps.length>1) ||
    (ending && count>1) ? 'conflict' :
    missing.length || unverified.length || recipients.some(item=>!item.steps.length) ||
    (ending ? !endStep : selected.some(item=>!item.userIds.length)) ? 'unverified' : 'matched'
  return Object.freeze({alignment,endStep,priorSteps:Object.freeze(priorSteps),matched:Object.freeze(matched),missing:Object.freeze(missing),additional:Object.freeze(additional),
    recipients:Object.freeze(recipients),automatic:Object.freeze(automatic),
    unverified:Object.freeze(unverified),otherRecipients:Object.freeze(otherRecipients)})
}
