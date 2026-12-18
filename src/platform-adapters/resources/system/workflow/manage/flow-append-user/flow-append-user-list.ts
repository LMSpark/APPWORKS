/**
 * @module app:lowcode/resources/system/workflow/manage/flow-append-user/flow-append-user-list
 * 职责：从宿主原步骤查询定位追加参与人的正式命名视图。
 * 边界：由同一查询owner执行关系过滤；不替换历史视图、不复制列表或授予写权限。
 * AI用途：从原步骤打开追加列表，保留历史视图筛选和选择。
 */
import {captureUniqueFlowStep} from '../flow-step-identity'
import {buildDataViewKey, resolveDataViewKey, type DataView} from '@spark-appworks/spark-data'
import {canRevokeFlowAppendRecord, normalizeFlowAppendUserContext, type FlowAppendUserContext} from './flow-append-user-records'

/** 捕获宿主原步骤及关系的只读证明；查询和命令共用，不复制权限或可编辑数据。 */
export function captureFlowAppendStep(source: DataView, input: Partial<FlowAppendUserContext>): () => void {
  const context = normalizeFlowAppendUserContext(input), dataSet = source.dataSet, table = source.dataTable
  if (!context.rowid || !context.WFOBJID || !context.SendNodeModelId || !context.ReceiveNodeModelId
    || !dataSet || dataSet.destroyed || source.destroyed || !table || dataSet.getView(source.tableName, source.viewId) !== source) throw Error('追加参与人缺少原步骤查询身份')
  if (!dataSet.scenarioId || resolveDataViewKey(buildDataViewKey('WFOBJ_FLOW_RELATIONLINE_STEP', source.viewId, dataSet.scenarioId), dataSet) !== source) throw Error('追加参与人原视图不是正式步骤模型')
  const matches = source.rows.filter(row => row['rowid'] === context.rowid), row = matches[0]
  const fields = ['rowid', 'WFOBJID', 'SendNodeModelId', 'ReceiveNodeModelId', 'LastStepID'] as const
  if (matches.length !== 1 || !row) throw Error('追加参与人缺少唯一原步骤')
  const assertSource = captureUniqueFlowStep(source, row, fields)
  if (fields.some(field => row[field] !== context[field])) throw Error('追加参与人上下文与原步骤不符')
  return () => {
    assertSource()
    if (source.dataSet !== dataSet || resolveDataViewKey(buildDataViewKey('WFOBJ_FLOW_RELATIONLINE_STEP', source.viewId, dataSet.scenarioId), dataSet) !== source) throw Error('原追加参与人步骤实例已变化')
  }
}

export async function queryFlowAppendParticipants(source: DataView, input: Partial<FlowAppendUserContext>, assertCurrent: () => void): Promise<DataView> {
  assertCurrent()
  const context = normalizeFlowAppendUserContext(input), assertSource = captureFlowAppendStep(source, context), table = source.dataTable
  if (!table) throw Error('追加参与人原步骤模型已释放')
  const view = table.getView('appendParticipants')
  if (!view || view === source) throw Error('追加参与人正式列表视图未装配')
  view.queryContext = Object.fromEntries((['WFOBJID', 'SendNodeModelId', 'ReceiveNodeModelId', 'LastStepID'] as const).map(field => [field, context[field]]))
  await view.refresh(); assertCurrent(); assertSource()
  if (view.destroyed || table.getView('appendParticipants') !== view || source.dataTable !== table) throw Error('追加参与人列表实例已变化')
  if (view.loadingError) throw view.loadingError
  view.captureReadResult()()
  return view
}

/** 只描述本次可见名单。步骤过滤可排除终态行，不能用行消失判定撤回生效。 */
export function describeParticipantReadback(view: DataView, target: readonly string[] | string): string {
  const rows = view.rows
  if (view.queryConfig.allPages !== true || view.queryConfig.maxRows !== undefined || view.nextPageAvailable === true
    || (view.countReported === true && view.total !== rows.length)) return '名单不完整，请核对原步骤，勿重复提交'
  if (typeof target !== 'string') {
    const visible = new Set(rows.filter(row => view.fieldAccess(row, 'ReceiveUserId').read === 'visible').map(row => row['ReceiveUserId']))
    return target.every(id => visible.has(id)) ? '当前名单已显示全部所选人员' : '当前名单尚未显示全部所选人员，请核对原步骤，勿重复提交'
  }
  if (rows.some(row => view.fieldAccess(row, 'rowid').read !== 'visible')) return '无法核对原步骤，请核对办理结果，勿重复提交'
  const matches = rows.filter(row => row['rowid'] === target)
  if (matches.length > 1) return '原步骤键不唯一，无法核对办理结果，勿重复提交'
  const original = matches[0]
  if (!original) return '当前名单未显示原步骤，请核对办理结果'
  if (['STATUS', 'StepState'].some(field => view.fieldAccess(original, field).read !== 'visible')) return '原步骤状态不可读，请核对办理结果，勿重复提交'
  return canRevokeFlowAppendRecord({STATUS: original['STATUS'], StepState: original['StepState']})
    ? '当前名单仍显示原步骤待办理，请核对办理结果，勿重复提交'
    : '当前名单仍显示原步骤，请核对办理结果'
}
