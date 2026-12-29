/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/query/handling-readback
 * 职责：按原办理人和步骤核对直接后继及各自执行事实，不据此推断命令归属或实际接收。
 * 边界：只读本次获准的可见结果，不补写决定或代签接收。
 * AI用途：区分原办理人可见的待办与已办变化、命令回执及后继接收。
 */
import {captureInstanceState,queryStepDecision} from './decision'
import {captureFlowRunSuccessors,readApprovalStepCode,type ApprovalSuccessor,type ApprovalSuccessorOutcome} from '@spark-appworks/spark-approval'
import {captureUniqueFlowStep} from '../../flow-step-identity'
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import {readLowcodePrincipal} from '@/platform-adapters/lowcode-http'
import {captureHandlingWaiting} from '../command/handling-waiting'
import {FLOW_WORKBENCH_PROCESSED_META, FLOW_WORKBENCH_WAITING_META} from '../../flow-workbench/flow-workbench-filters'
import {captureFlowWorkbenchInstance,captureStepHistory,type FlowRunPreparedPage} from '../flow-run-page-runtime'

function key(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) throw Error('办理回读缺少正式键')
  return value
}

const outcomes={
  receiver:'指定接收人已办理',other:'其他执行人已办理',pending:'尚未办结',preempted:'被抢签',
  revoked:'已普通撤回',returned:'已退回',backward:'已按向后连线退回','forced-return':'已强制退回','forced-revoke':'已强制撤回',rejected:'已驳回',unverified:'执行情况待核',
} as const satisfies Record<ApprovalSuccessorOutcome['kind'],string>

function describeSteps(steps:readonly ApprovalSuccessorOutcome[]) {
  return steps.map(({step,kind})=>`${step}（${outcomes[kind]}）`).join('、')
}

async function readEndingInstance(ds:DataSet,binding:Parameters<typeof captureFlowWorkbenchInstance>[1],guard:()=>void) {
  const view=ds.getView('WFOBJ_FLOW','handlingInstance')
  if (!view || typeof binding.objectId!=='string') throw Error('缺少结束分支的实例复查视图')
  guard()
  view.queryContext={rowid:binding.objectId}
  const result=await view.requestRefresh({defer:false})
  guard()
  if (result.refreshStatus!=='read') throw Error('原实例状态复查失败')
  const original=captureFlowWorkbenchInstance(view,binding)
  const status=captureInstanceState(view)
  const assertCurrent=()=>{
    original()
    status.assertCurrent?.()
    if (ds.getView('WFOBJ_FLOW','handlingInstance')!==view || view.queryContext['rowid']!==binding.objectId)
      throw Error('结束分支的原实例已变化')
  }
  assertCurrent()
  return Object.freeze({state:status.state,description:status.description,assertCurrent})
}

function checkResult(view: DataView, context: Record<string,string>): void {
  if (view.loadingError) throw view.loadingError
  view.captureReadResult()()
  if (Object.entries(context).some(([field, value]) => view.queryContext[field] !== value)
    || view.queryConfig.allPages !== true || view.queryConfig.maxRows !== undefined
    || !view.isCompleteResult()) throw Error('办理回读范围已变化或结果不完整')
}

/** 将本次办理选中的分支与原页面实例绑定，回读失败时仍核同一范围。 */
type HandlingTarget = Readonly<{
  /** 提交确认时的原分支，不从回读结果反推。 */
  selectedTargets: Parameters<typeof captureFlowRunSuccessors>[0]
  /** 页面仍在使用的原数据空间。 */
  current(): DataSet | undefined
}>

/** 只保留原次正式键。重试复用同一目标，不能从当前待办或工作台页码另选。 */
export function captureHandlingReadback(ds: DataSet, page: FlowRunPreparedPage, target: HandlingTarget) {
  const {current,selectedTargets} = target
  const waiting = ds.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting')
  const original = waiting?.rows[0]
  if (!waiting || !original) throw Error('缺少原待办')
  waiting.captureReadRow(original, ['rowid','UserID','NodeID'])()
  const waitingId = key(original['rowid']), currentUserId = key(original['UserID']), nodeId = key(original['NodeID'])
  const {flowObjectId:wfid, stepId, flowModelId} = page
  const context = {wfid, stepId, currentUserId}
  const instance=ds.getView('WFOBJ_FLOW')
  const binding={objectId:wfid,modelId:flowModelId,businessRowId:page.busRowId}
  const originalInstance=captureFlowWorkbenchInstance(instance,binding)
  // 在已确认的页面重读步骤表之前固定原查询里的键。核对时仅交付新查询仍有权读取的交集。
  const prior=ds.getView(FLOW_WORKBENCH_PROCESSED_META)
  if (!prior) throw Error('缺少原步骤列表，不能区分前次交接')
  captureStepHistory(prior,wfid,flowModelId)
  const review=captureFlowRunSuccessors(selectedTargets,new Set(prior.rows.map(row=>key(row['rowid']))))
  return async (receipt:'confirmed'|'unknown') => {
    // 已确认后办理页会重读实例，须按同一模型和业务行重新取证。失联流程仍绑定派发前查询。
    const verify=receipt==='confirmed'?captureFlowWorkbenchInstance(instance,binding):originalInstance
    const decision=ds.getView(FLOW_WORKBENCH_PROCESSED_META,'handlingDecision')
    const successors = ds.getView(FLOW_WORKBENCH_PROCESSED_META, 'handlingSuccessors')
    const history = ds.getView(FLOW_WORKBENCH_PROCESSED_META)
    const step = history?.rows.find(row => row['rowid'] === stepId)
    if (!successors || !history || !step || !decision) throw Error('缺少原步骤或后继回读视图')
    const assertStep = captureUniqueFlowStep(history, step, ['rowid','WFOBJID','ReceiveNodeModelId'])
    const guard = () => {
      verify()
      if (ds.getView('WFOBJ_FLOW')!==instance) throw Error('原办理实例已切换')
      captureFlowWorkbenchInstance(instance,binding)()
      assertStep()
      if (current() !== ds || ds.getView(FLOW_WORKBENCH_PROCESSED_META,'handlingDecision')!==decision || readLowcodePrincipal()?.userId !== currentUserId || step['WFOBJID'] !== wfid || step['ReceiveNodeModelId'] !== nodeId
        || ds.getView(FLOW_WORKBENCH_PROCESSED_META) !== history || ds.getView(FLOW_WORKBENCH_PROCESSED_META, 'handlingSuccessors') !== successors
        || ds.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting') !== waiting) throw Error('原办理人、节点或回读视图已变化')
    }
    guard()
    const readActor=()=>queryStepDecision(decision,{...context,nodeId,flowModelId,guard})
    const actor=await readActor()
    successors.queryContext = {...context}
    if (receipt==='confirmed') {
      waiting.queryContext = {...context}
      await Promise.all([waiting.refresh(), successors.refresh()])
      guard()
      checkResult(waiting, context)
    } else await successors.refresh()
    guard()
    checkResult(successors, context)
    const stillCurrent=successors.captureReadResult()
    const stillWaiting=receipt==='confirmed'?waiting.captureReadResult():undefined
    if (receipt==='confirmed' && waiting.rows.length) {
      captureHandlingWaiting(ds, step, flowModelId)()
      if (waiting.rows[0]?.['rowid'] !== waitingId) throw Error('同一步骤的待办键已变化')
    }
    const visible:ApprovalSuccessor[]=[]
    const guards:Array<()=>void>=[]
    for (const row of successors.rows) {
      const models=['FlowID','WFMID'].filter(field=>Object.hasOwn(row,field))
      const readable=(field:string)=>Object.hasOwn(row,field)&&successors.fieldAccess(row,field).read==='visible'
      const optional=['ReceiveUserId','Executor','STATUS'].filter(readable)
      const fields=['rowid','WFOBJID','LastStepID','SendUserId','SendNodeModelId','ReceiveNodeModelId','StepState','STEPTYPE',...models,...optional]
      const currentRow=successors.captureReadRow(row,fields)
      currentRow()
      guards.push(currentRow)
      const id=key(row['rowid'])
      if (id===stepId||row['WFOBJID']!==wfid||row['LastStepID']!==stepId||
          row['SendUserId']!==currentUserId||row['SendNodeModelId']!==nodeId||
          models.some(field=>row[field]!==flowModelId)||!['0','3','9'].includes(readApprovalStepCode(row['STEPTYPE']))) {
        throw Error('本人发送的后继与原流程步骤不符')
      }
      const person=(field:string)=>{
        const value=optional.includes(field)?row[field]:null
        return value===null||value===undefined||value===''?null:key(value)
      }
      const unassigned=optional.includes('ReceiveUserId') && row['ReceiveUserId']===''
      visible.push({nodeId:key(row['ReceiveNodeModelId']),step:id,stepType:readApprovalStepCode(row['STEPTYPE']),
        userId:unassigned?'':person('ReceiveUserId'),
        executor:optional.includes('Executor')&&row['Executor']!==undefined?{read:'visible',value:person('Executor')}:{read:'unavailable'},
        state:readApprovalStepCode(row['StepState']),
        status:optional.includes('STATUS')&&row['STATUS']!==undefined&&row['STATUS']!==null?readApprovalStepCode(row['STATUS']):null})
    }
    const ending=selectedTargets.some(item=>item.end)
    const instanceResult=ending ? await readEndingInstance(ds,binding,guard) : undefined
    const currentActor=await readActor()
    if (actor.STATUS!==currentActor.STATUS || actor.StepState!==currentActor.StepState || actor.Executor!==currentActor.Executor) {
      throw Error('原办理决定已变化，请复查原步骤')
    }
    const assertCurrent=()=>{
      guard()
      stillWaiting?.()
      stillCurrent()
      currentActor.assertCurrent()
      instanceResult?.assertCurrent()
      for (const check of guards) check()
    }
    assertCurrent()
    const comparison=review(visible)
    const pending = receipt==='unknown' ? '原命令结果仍待核验，禁止重发' : waiting.rows.length ? '本人原待办仍可见' : '本次未查到本人原待办'
    const sent = visible.length ? `本人发送的直接后继可见 ${visible.length} 条` : '本次未查到关联后继'
    const lines = [actor.description,pending,sent]
    if (comparison.priorSteps.length) {
      lines.push(`提交前已可见的后继 ${comparison.priorSteps.join('、')}，不计入本次选择`)
    }
    if (instanceResult) {
      lines.push(comparison.revokedEndStep ? `结束步骤 ${comparison.revokedEndStep} 已普通撤回` :
        comparison.endStep ? `已核结束步骤 ${comparison.endStep}` : '结束记录缺失、冲突或无法核对')
      lines.push(instanceResult.description)
    }
    if (comparison.alignment==='conflict') lines.push('可见后继与原选择冲突，请复查原决定，禁止重发')
    const {matched,missing,additional,recipients,automatic,unverified,otherRecipients}=comparison
    if (selectedTargets.length) {
      for (const {nodeId:branch,steps} of automatic) {
        lines.push(`${branch} 未指定人员的分支可见步骤 ${describeSteps(steps)}`)
      }
      for (const {nodeId:branch,ordinal,steps} of recipients) {
        lines.push(`${branch} 所选第 ${ordinal} 人${steps.length ? `对应步骤 ${describeSteps(steps)}` : '暂无可核对的后继步骤'}`)
        if (steps.length>1) lines.push(`${branch} 同一接收人存在多条后继，不能确认本次决定的有效次数，禁止重发`)
      }
      if (otherRecipients.length) lines.push(`所选节点另有其他接收人的步骤 ${otherRecipients.join('、')}`)
      if (unverified.length) lines.push(`接收人无法核对的步骤 ${unverified.join('、')}`)
      const describe = (items: typeof matched) => items.map(item => `${item.nodeId}（${item.count} 条）`).join('、')
      if (matched.length) lines.push(`所选节点可见后继：${describe(matched)}`)
      if (missing.length) lines.push(`所选节点暂无可见后继：${missing.join('、')}`)
      if (additional.length) lines.push(`另有其他节点可见后继：${describe(additional)}`)
    }
    return Object.freeze({receipt,instanceId:wfid,stepId,comparison,instanceState:instanceResult?.state??null,assertCurrent,
      message:`${lines.join('。')}。办理记录不能单独证明签收或本次提交生效次数。`})
  }
}
