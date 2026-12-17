/**
 * @module app:lowcode/resources/system/workflow/manage/flow-workbench/flow-workbench-row
 * 职责：从工作台各页签行解析办理/详情路由参数。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {readLowcodePrincipal} from '@/platform-adapters/lowcode-http'
import {flowWorkbenchTabBinding, type FlowWorkbenchTab} from './flow-workbench-filters'

function identifier(row: DataRow, keys: readonly string[]): string {
  let result = ''
  for (const field of keys) {
    if (!Object.hasOwn(row, field)) continue
    const value = row[field]
    if (typeof value !== 'string' || !value.trim() || value.trim() !== value || (result && value !== result)) return ''
    result = value
  }
  return result
}

export type FlowWorkbenchRowRoute = Readonly<{
  wfid: string
  flowid: string
  stepId: string
}>

const instanceKeys = ['wfid', 'WFOBJID', 'WfObjId']
const modelKeys = ['FlowID', 'FLOWID', 'WFMID', 'flowid']
const primaryKeys = ['rowid', 'ROWID']

/** 待办记录的行键不是步骤键。已办与传阅使用原步骤行键，发起记录本身是实例。 */
export function readFlowWorkbenchRowRoute(row: DataRow, tab: FlowWorkbenchTab = 'pending'): FlowWorkbenchRowRoute | null {
  const wfid = identifier(row, tab === 'started' ? [...primaryKeys, ...instanceKeys] : instanceKeys)
  const flowid = identifier(row, modelKeys)
  if (!wfid || !flowid) return null
  if (tab === 'started') return {wfid, flowid, stepId:''}
  const stepId = identifier(row, tab === 'pending' ? ['StepID'] : [...primaryKeys, 'StepID'])
  if (!stepId && (tab !== 'pending' || Object.hasOwn(row, 'StepID'))) return null
  return {wfid, flowid, stepId}
}

/** 工作台只从当前人、当前页签的原始可读行提取寻址参数。目标页仍独立查询。 */
export function captureFlowWorkbenchRoute(view: DataView, row: DataRow, tab: FlowWorkbenchTab) {
  const binding = flowWorkbenchTabBinding(tab)
  const owner = {pending:'UserID', processed:'SendUserId', shared:'ReceiveUserId', started:'createuser'}[tab]
  const fields = [...primaryKeys, ...instanceKeys, ...modelKeys, 'StepID', owner].filter(field => Object.hasOwn(row, field))
  const assertRow = view.captureReadRow(row, fields)
  const assertResult = view.captureReadResult()
  const userId = readLowcodePrincipal()?.userId
  const assertCurrent = () => {
    assertResult(); assertRow()
    if (!userId?.trim() || userId.trim() !== userId || readLowcodePrincipal()?.userId !== userId
      || view.queryContext['currentUserId'] !== userId || row[owner] !== userId
      || view.dataSet?.getView(binding.modelName, binding.viewId) !== view || view.loadingError
      || !view.rows.includes(row) || fields.some(field => view.fieldAccess(row, field).read !== 'visible')) {
      throw Error('工作台原查询或当前办理人已变化')
    }
  }
  assertCurrent()
  const id = identifier(row, primaryKeys)
  const route = readFlowWorkbenchRowRoute(row, tab)
  if (!route || !id || view.getPkKey(row) !== id) throw Error('流程原行身份缺失或冲突')
  return {route, assertCurrent}
}
