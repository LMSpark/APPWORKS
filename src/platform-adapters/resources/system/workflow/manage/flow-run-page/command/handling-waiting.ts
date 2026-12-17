/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/command/handling-waiting
 * 职责：核对本人本次待办与原流程步骤，历史步骤可见性不授予办理资格。
 * 边界：仅收窄普通办理，不替代服务端的当前状态、动作许可和并发裁决。
 */
import type {DataRow, DataSet} from '@spark-appworks/spark-data'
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
    || !row || view.rows.length !== 1 || view.total !== 1 || view.nextPageAvailable === true) throw Error('当前步骤缺少本人唯一待办，请重新查询')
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
