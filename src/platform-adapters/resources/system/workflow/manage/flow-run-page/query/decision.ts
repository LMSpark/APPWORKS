/**
 * @module app:workflow/flow-run-page/query/decision
 * 职责：在本人获准的原步骤上，分别核实际执行人、指定接收人和完成状态。
 * 边界：汇合能结束其他人的步骤，不能认作其本人签收，也不结算未知命令。
 * AI用途：回读只交付执行事实，不携带意见原文或查询凭据。
 */
import {readApprovalStepCode,readStepDecision} from '@spark-appworks/spark-approval'
import type {DataRow,DataView} from '@spark-appworks/spark-data'
import {captureUniqueFlowStep} from '../../flow-step-identity'

const instanceDescriptions={
  running:'原流程实例仍在运行',ended:'原流程实例已结束',unverified:'原流程实例状态待核',
} as const

/** 只消费当前人对 WFOBJ_FLOW 的可见状态，不从后继数量推断整笔结束或业务表更新。 */
export function captureInstanceState(view:DataView|undefined) {
  const row=view?.rows[0]
  if (!view || !row || !Object.hasOwn(row,'status') || view.fieldAccess(row,'status').read!=='visible') {
    return Object.freeze({state:'unverified',description:instanceDescriptions.unverified,assertCurrent:undefined} as const)
  }
  const verify=view.captureReadRow(row,['status'])
  const code=row['status']
  const state=code===1 || code==='1' ? 'ended' : code===0 || code==='0' ? 'running' : 'unverified'
  const assertCurrent=()=>{
    verify()
    if (view.rows[0]!==row || row['status']!==code) throw Error('流程实例状态已变化，请重新查询')
  }
  assertCurrent()
  return Object.freeze({state,description:instanceDescriptions[state],assertCurrent} as const)
}

function decisionFields(view:DataView,row:DataRow) {
  const receiver=row['ReceiveUserId']
  if (typeof receiver!=='string' || !receiver.trim()) return null
  const readable=Object.hasOwn(row,'Executor') && view.fieldAccess(row,'Executor').read==='visible'
  const fields=['rowid','STATUS','StepState','ReceiveUserId',...(readable?['Executor']:[])]
  captureUniqueFlowStep(view,row,fields)()
  const person=readable?row['Executor']:null
  if (person!==null && person!==undefined && typeof person!=='string') throw Error('办理执行人无效')
  return Object.freeze({ReceiveUserId:receiver,Executor:person===''?null:person??null,
    StepState:readApprovalStepCode(row['StepState']),STATUS:readApprovalStepCode(row['STATUS'])})
}

/** 仅在查询授权允许读取时核实执行人，隐藏、空白与缺失均不可猜测。 */
export function describeStepDecision(view:DataView,row:DataRow) {
  const original=decisionFields(view,row)
  return original?describe(readStepDecision(original)):'本步未核到接收人'
}

function describe(result:ReturnType<typeof readStepDecision>) {
  switch(result.kind){
    case 'receiver': return `原步骤由指定接收人办理，执行人 ${result.executor}`
    case 'other': return `原步骤由其他执行人办理，执行人 ${result.executor}，不能认作接收人本人办理`
    case 'preempted': return `原步骤已被抢签，执行人 ${result.executor}，不能认作接收人本人办理`
    case 'revoked': return `原步骤已普通撤回，撤回执行人 ${result.executor}`
    case 'returned': return `原步骤已退回，执行人 ${result.executor}`
    case 'backward': return `原步骤已按向后连线退回，执行人 ${result.executor}`
    case 'forced-return': return `原步骤已强制退回，执行人 ${result.executor}`
    case 'forced-revoke': return `原步骤已强制撤回，执行人 ${result.executor}`
    case 'rejected': return `原步骤已驳回，执行人 ${result.executor}`
    case 'pending': return '原步骤仍为未办'
    case 'unverified': return '原步骤实际执行人待核'
  }
}

/** 只读原次办理目标。条件均取自原查询，不能由后继记录反推。 */
type DecisionTarget = Readonly<{
  /** 原流程实例。 */
  wfid:string
  /** 具体步骤，不能替换为同节点的另一条。 */
  stepId:string
  /** 受理时的接收人。 */
  currentUserId:string
  /** 接收节点正式键。 */
  nodeId:string
  /** 当前实例对应的正式流程模型。 */
  flowModelId:string
  /** 每次读取均需保有原实例和本人执行域。 */
  guard():void
}>

/** 不刷新原命令依赖的步骤与待办，使用独立命名视图重查原执行人。 */
export async function queryStepDecision(view:DataView, target:DecisionTarget) {
  const {wfid,stepId,currentUserId,nodeId,flowModelId,guard}=target
  guard()
  view.queryContext={wfid,stepId,currentUserId}
  const result=await view.requestRefresh({defer:false})
  guard()
  const row=view.rows[0]
  if (result.refreshStatus!=='read'||view.loadingError||!row||view.rows.length!==1||!view.isCompleteResult(1)||
    view.queryContext['wfid']!==wfid||view.queryContext['stepId']!==stepId||view.queryContext['currentUserId']!==currentUserId) {
    throw Error('未读到唯一原办理步骤')
  }
  const models=['FlowID','WFMID'].filter(field=>Object.hasOwn(row,field))
  const fields=['rowid','WFOBJID','ReceiveNodeModelId','ReceiveUserId','StepState','STATUS',...models]
  captureUniqueFlowStep(view,row,fields)()
  if (row['rowid']!==stepId || row['WFOBJID']!==wfid || row['ReceiveUserId']!==currentUserId ||
    row['ReceiveNodeModelId']!==nodeId || models.some(field=>row[field]!==flowModelId)) {
    throw Error('办理决定与原人、模型或步骤不符')
  }
  const original=decisionFields(view,row)
  if (!original) throw Error('原办理接收人不可读')
  if (Object.hasOwn(row,'Executor')&&view.fieldAccess(row,'Executor').read==='visible') fields.push('Executor')
  const assertCurrent=captureUniqueFlowStep(view,row,fields)
  return Object.freeze({...original,assertCurrent,description:describe(readStepDecision(original))})
}
