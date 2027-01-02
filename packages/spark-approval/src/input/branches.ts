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

/** 原实例、本步、本人发送的可见后继。状态和执行人无读取权时不得认作已办。 */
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
  /** 原表 Executor。缺列或不可见时没有值，只有可见时才可核实为空。 */
  executor:Readonly<{read:'unavailable'}|{read:'visible';value:string|null}>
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
  const kind=!userId||status===null||executor.read==='unavailable'?'unverified':
    readStepDecision({ReceiveUserId:userId,StepState:state,STATUS:status,Executor:executor.value}).kind
  return Object.freeze({step,kind})
}

/** 仅接收本次确认的分支、结束标记和有序人员选择。 */
type SelectedTargets=ReturnType<typeof captureFlowRunBranches>['targetsForReadback']

/** 只比较本次可见的办理结果。未指定人时只按节点交付，不推断签收或并发决定次数。 */
function compareSuccessors(selected:SelectedTargets, visible:readonly ApprovalSuccessor[], before:ReadonlySet<string>) {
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
  const end=ending && count===1 && record?.nodeId===ending.nodeId &&
    record.userId==='' && readApprovalStepCode(record.stepType)==='0' &&
    record.status!==null && readApprovalStepCode(record.status)==='1' ? record : null
  const endStep=end?.executor.read==='visible' && end.executor.value===null && readApprovalStepCode(end.state)==='1' ? end.step : null
  // 普通撤回也会关闭无人员结束步骤，不能再把该步作为结束证据。
  const revokedEndStep=end?.executor.read==='visible' && end.executor.value?.trim() &&
    end.executor.value===end.executor.value.trim() && readApprovalStepCode(end.state)==='2' ? end.step : null
  const alignment = !selected.length ? 'unselected' :
    additional.length || otherRecipients.length || recipients.some(item=>item.steps.length>1) ||
    (ending && count>1) ? 'conflict' :
    missing.length || unverified.length || recipients.some(item=>!item.steps.length) ||
    (ending ? !endStep : selected.some(item=>!item.userIds.length)) ? 'unverified' : 'matched'
  return Object.freeze({alignment,endStep,revokedEndStep,priorSteps:Object.freeze(priorSteps),matched:Object.freeze(matched),missing:Object.freeze(missing),additional:Object.freeze(additional),
    recipients:Object.freeze(recipients),automatic:Object.freeze(automatic),
    unverified:Object.freeze(unverified),otherRecipients:Object.freeze(otherRecipients)})
}

/** 每笔命令建立一次，供首次回读和原次复核共用。只有当次查询权限和原决定核准后才能调用。
 * 同一后继可以推进状态，不能改挂节点、改配所选人或由另一条记录替代。仅保存键和原选择序号。 */
export function captureFlowRunSuccessors(selected:SelectedTargets, prior:ReadonlySet<string>) {
  const before=new Set(prior)
  const targets=selected.map(({nodeId,userIds,end})=>({nodeId,userIds:[...userIds],end}))
  const ending=targets.find(item=>item.end)
  const conflicts=new Set<string>()
  let known=new Map<string,string>()
  return (visible:readonly ApprovalSuccessor[])=>{
    const result=compareSuccessors(targets,visible,before)
    const current=new Map<string,string>()
    for (const {nodeId,ordinal,steps} of result.recipients) {
      for (const {step} of steps) current.set(step,JSON.stringify([nodeId,ordinal]))
    }
    for (const {nodeId,steps} of result.automatic) {
      for (const {step} of steps) current.set(step,JSON.stringify([nodeId]))
    }
    if (ending) {
      for (const {nodeId,step} of visible) {
        if (nodeId===ending.nodeId&&!before.has(step)) current.set(step,JSON.stringify([nodeId]))
      }
    }
    for (const [step,position] of known) {
      if (current.get(step)!==position) throw Error('原后继缺失或归属已变化，请复核原办理记录')
    }
    // 已明确属于其他节点或人员的步骤，即使中途不可见，也不能再作为原选择的证据。
    for (const step of current.keys()) {
      if (conflicts.has(step)) throw Error('原后继归属与先前记录冲突，请复核原办理记录')
    }
    const additional=new Set(result.additional.map(item=>item.nodeId))
    for (const {step,nodeId} of visible) {
      if (!before.has(step) && additional.has(nodeId)) conflicts.add(step)
    }
    for (const step of result.otherRecipients) conflicts.add(step)
    known=current
    return result
  }
}
