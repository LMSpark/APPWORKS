/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/command/handling-waiting
 * 职责：核对本人本次待办与原流程步骤，历史步骤可见性不授予办理资格。
 * 边界：仅收窄普通办理，不替代服务端的当前状态、动作许可和并发裁决。
 * AI用途：实际派发前独立重查原步骤、本人待办和原实例绑定，拒绝替换目标。
 */
import {withQueryView, type DataRow, type DataSet, type DataView} from '@spark-appworks/spark-data'
import {captureUniqueFlowStep} from '../../flow-step-identity'
import {captureFlowWorkbenchInstance, queryHandlingInstance} from '../flow-run-page-runtime'
import {readLowcodePrincipal} from '@/platform-adapters/lowcode-http'
import {FLOW_WORKBENCH_WAITING_META} from '../../flow-workbench/flow-workbench-filters'

function currentUser(): string {
  const id = readLowcodePrincipal()?.userId
  if (!id?.trim() || id.trim() !== id) throw Error('待办缺少当前登录人')
  return id
}

export async function queryHandlingWaiting(ds: DataSet, step: DataRow, modelId: string): Promise<() => void> {
  const view = ds.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting')
  if (!view) throw Error('办理缺少本人待办视图')
  const currentUserId = currentUser()
  view.queryContext = {wfid: step['WFOBJID'], stepId: step['rowid'], currentUserId}
  await view.refresh()
  if (view.loadingError) throw view.loadingError
  if (ds.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting') !== view || currentUser() !== currentUserId) throw Error('原待办查询已切换')
  return captureHandlingWaiting(ds, step, modelId)
}

export function captureHandlingWaiting(ds: DataSet, step: DataRow, modelId: unknown): () => void {
  const view = ds.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting')
  const row = view?.rows[0], userId = currentUser()
  const history = ds.getView('WFOBJ_FLOW_RELATIONLINE_STEP')
  if (!history || !view || view.loadingError || view.queryConfig.allPages !== true || view.queryConfig.maxRows !== undefined
    || !row || !view.isCompleteResult(1)) throw Error('当前步骤缺少本人唯一待办，请重新查询')
  const assertStep = history.captureReadRow(step, ['rowid', 'WFOBJID', 'ReceiveNodeModelId'])
  const fields = ['rowid','wfid','FlowID','StepID','NodeID','UserID']
  if (Object.hasOwn(row, 'WFOBJID')) fields.push('WFOBJID')
  if (fields.some(field => view.fieldAccess(row, field).read !== 'visible')) throw Error('待办身份不可读')
  const assertResult = view.captureReadResult(), assertRow = view.captureReadRow(row, fields)
  const wfid = step['WFOBJID'], stepId = step['rowid']
  if (fields.some(field => {
    const value = row[field]
    return typeof value !== 'string' || !value.trim() || value.trim() !== value
  })
    || row['UserID'] !== userId || row['wfid'] !== wfid || (fields.includes('WFOBJID') && row['WFOBJID'] !== wfid)
    || row['FlowID'] !== modelId || row['StepID'] !== stepId || row['NodeID'] !== step['ReceiveNodeModelId']) {
    throw Error('本人待办与原实例、模型或步骤不符')
  }
  const assertCurrent = () => {
    try {
      assertStep(); assertResult(); assertRow()
      if (currentUser() !== userId || ds.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting') !== view
        || view.queryContext['wfid'] !== wfid || view.queryContext['stepId'] !== stepId
        || view.queryContext['currentUserId'] !== userId) throw Error('办理来源已切换')
    } catch (cause) {throw Error('原待办已变化，请重新办理', {cause})}
  }
  assertCurrent()
  return assertCurrent
}

/** 办理参数与业务表单可能耗时。派发前独立重查同一人的原任务，不能用另一个待办替换。 */
export async function recheckHandlingWaiting(ds: DataSet | undefined, businessRowId: string): Promise<() => void> {
  const view = ds?.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting')
  const original = view?.rows[0], userId = currentUser()
  if (!ds || !view || !original || !view.isCompleteResult(1)) throw Error('缺少本人原待办')
  const fields = ['rowid','wfid','FlowID','StepID','NodeID','UserID','WFOBJID']
  const keys = fields.filter(key => key !== 'WFOBJID' || Object.hasOwn(original, key))
  const assertOriginal = view.captureReadRow(original, keys)
  if (original['UserID'] !== userId) throw Error('原待办办理人已变化')
  const assertQuery = view.captureReadResult()
  await recheckDecisionStep(ds, original)
  assertQuery(); assertOriginal()
  if (currentUser() !== userId) throw Error('原待办办理人已变化')
  await withQueryView(view,'approvalWaitingCheck',async fresh => {
    await fresh.refresh()
    assertQuery(); assertOriginal()
    if (fresh.loadingError) throw fresh.loadingError
    const row = fresh.rows[0]
    if (currentUser() !== userId || ds.getView(FLOW_WORKBENCH_WAITING_META,'handlingWaiting') !== view ||
      !row || !fresh.isCompleteResult(1) ||
      fresh.queryConfig.allPages !== true || fresh.queryConfig.maxRows !== undefined ||
      ['wfid','stepId','currentUserId'].some(key => fresh.queryContext[key] !== view.queryContext[key])) {
      throw Error('未查到本人唯一的原待办')
    }
    fresh.captureReadResult()()
    fresh.captureReadRow(row, keys)()
    if (fields.some(key => Object.hasOwn(row,key) !== Object.hasOwn(original,key) || row[key] !== original[key])) {
      throw Error('原待办身份已变化')
    }
  })
  const modelId = original['FlowID']
  if (typeof modelId !== 'string') throw Error('原待办缺少流程模型键')
  const binding = {objectId:original['wfid'], modelId, businessRowId}
  const proof = await queryHandlingInstance(ds, binding, () => {
    assertQuery()
    assertOriginal()
    if (currentUser() !== userId || ds.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting') !== view) {
      throw Error('原待办或办理人已变化')
    }
  })
  return proof.assertCurrent
}
const decisionFields = ['rowid','WFOBJID','WFMID','FlowID','StepState','STATUS','STEPTYPE','ReceiveNodeModelId','ReceiveUserId','LastStepID']

/** 固定本次决定对应的原步骤。状态仅用于比对，不能由状态码或接收人推导本人办理资格。 */
export function captureDecisionStep(view: DataView, step: DataRow, modelId: unknown): () => void {
  const models = ['FlowID','WFMID'].filter(key => Object.hasOwn(step,key))
  if (typeof modelId!=='string' || !modelId.trim() || models.some(key=>step[key]!==modelId)) throw Error('原审批步骤与正式流程模型不符')
  const check = captureUniqueFlowStep(view, step, decisionFields.filter(field=>!['FlowID','WFMID'].includes(field)||models.includes(field)))
  const state = step['StepState']
  if (!(typeof state === 'number' && Number.isFinite(state) || typeof state === 'string' && state.trim())) {
    throw Error('原步骤缺少可核对的正式状态')
  }
  // 步骤表只持有 WFOBJID。模型由命令所属的实例和本人待办共同证明。
  return check
}

/** 保留历史视图的执行范围和过滤条件，按原实例与步骤键复核，不刷新正在办理的历史列表。 */
async function recheckDecisionStep(ds: DataSet | undefined, waiting: DataRow): Promise<void> {
  const history = ds?.getView('WFOBJ_FLOW_RELATIONLINE_STEP')
  const wfid = waiting['wfid'], stepId = waiting['StepID']
  if (typeof wfid !== 'string' || typeof stepId !== 'string') throw Error('原待办步骤键无效')
  const step = history?.rows.find(item => item['rowid'] === stepId)
  if (!ds || !history || step?.['WFOBJID'] !== wfid || typeof waiting['FlowID']!=='string') throw Error('原待办步骤已变化')
  const instance=ds.getView('WFOBJ_FLOW')
  const verify=captureFlowWorkbenchInstance(instance,{objectId:wfid,modelId:waiting['FlowID']})
  const check = captureDecisionStep(history, step, waiting['FlowID'])
  await withQueryView(history, 'approvalDecisionCheck', async fresh => {
    const original = fresh.filterExpression
    fresh.filterExpression = {logic:'and', filters:[
      ...(original ? [original] : []),
      {field:'WFOBJID',operator:'eq',value:wfid},
      {field:'rowid',operator:'eq',value:stepId},
    ]}
    fresh.queryConfig = {...fresh.queryConfig, allPages:true}
    await fresh.refresh()
    verify()
    if (ds.getView('WFOBJ_FLOW')!==instance) throw Error('原办理实例已切换')
    check()
    if (fresh.loadingError) throw fresh.loadingError
    const current = fresh.rows[0]
    if (!current || !fresh.isCompleteResult(1) || ds.getView('WFOBJ_FLOW_RELATIONLINE_STEP') !== history)
      throw Error('未查到唯一的原审批步骤')
    captureDecisionStep(fresh, current, waiting['FlowID'])()
    if (decisionFields.some(key => Object.hasOwn(step,key) !== Object.hasOwn(current,key) || !Object.is(step[key],current[key])))
      throw Error('原审批步骤状态或办理对象已变化')
  })
}