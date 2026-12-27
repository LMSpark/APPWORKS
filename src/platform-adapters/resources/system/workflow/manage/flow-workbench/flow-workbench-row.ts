/**
 * @module app:lowcode/resources/system/workflow/manage/flow-workbench/flow-workbench-row
 * 职责：从本人当前工作台页签提取实例、模型和适用步骤，复核原行及同页键唯一性。
 * 边界：仅传递原行身份，办理资格和动作权限由目标页独立查询。
 * AI用途：跳转前重核当前人、标识字段和同页键冲突，待办行键不能充当步骤键。
 */
import type {DataRow, DataView} from '@spark-appworks/spark-data'
import {readLowcodePrincipal} from '@/platform-adapters/lowcode-http'
import {captureFlowWorkbenchInstance} from '../flow-run-page/flow-run-page-runtime'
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

/** 工作台原行提供的实例、模型与适用步骤标识，发起记录不补造步骤。 */
export type FlowWorkbenchRowRoute = Readonly<{
  /** 从工作台入口传递的工作流标识。 */
  wfid: string
  /** 定位当前工作台关联的流程记录。 */
  flowid: string
  /** 关联本次办理或回读的原步骤标识。 */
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
function captureSource(view: DataView, row: DataRow, tab: FlowWorkbenchTab) {
  const binding = flowWorkbenchTabBinding(tab)
  const owner = {pending:'UserID', processed:'SendUserId', shared:'ReceiveUserId', started:'createuser'}[tab]
  const identityFields = [...primaryKeys, ...instanceKeys, ...modelKeys, 'StepID', owner]
  const fields = identityFields.filter(field => Object.hasOwn(row, field))
  const assertRow = view.captureReadRow(row, fields)
  const assertResult = view.captureReadResult()
  const userId = readLowcodePrincipal()?.userId
  const id = identifier(row, primaryKeys)
  const assertCurrent = () => {
    assertResult(); assertRow()
    // 原行证明只覆盖捕获时存在的字段。还须排除新增别名和同页其他行占用原键。
    if (!id || view.getPkKey(row) !== id || identityFields.some(field => Object.hasOwn(row, field) !== fields.includes(field))
      || view.rows.some(other => other !== row && (view.getPkKey(other) === id || primaryKeys.some(key => Object.hasOwn(other, key) && other[key] === id)))) {
      throw Error('流程原行身份已变化或不唯一')
    }
    if (!userId?.trim() || userId.trim() !== userId || readLowcodePrincipal()?.userId !== userId
      || view.queryContext['currentUserId'] !== userId || row[owner] !== userId
      || view.dataSet?.getView(binding.modelName, binding.viewId) !== view || view.loadingError
      || !view.rows.includes(row) || fields.some(field => view.fieldAccess(row, field).read !== 'visible')) {
      throw Error('工作台原查询或当前办理人已变化')
    }
  }
  assertCurrent()
  return {assertCurrent,id}
}

/** 待办和发起记录由本人查询直接提供模型身份。 */
export function captureFlowWorkbenchRoute(view: DataView, row: DataRow, tab: FlowWorkbenchTab) {
  const {assertCurrent}=captureSource(view,row,tab)
  const route = readFlowWorkbenchRowRoute(row, tab)
  if (!route) throw Error('流程原行身份缺失或冲突')
  return {route, assertCurrent}
}

/** 已办与传阅的步骤表只有实例外键。按该键独立读正式实例，不把步骤键或 URL 当模型。 */
export async function resolveFlowWorkbenchRoute(view:DataView,row:DataRow,tab:FlowWorkbenchTab) {
  if (tab!=='processed'&&tab!=='shared') return captureFlowWorkbenchRoute(view,row,tab)
  const {assertCurrent,id}=captureSource(view,row,tab)
  const wfid=identifier(row,instanceKeys)
  const instance=view.dataSet?.getView('WFOBJ_FLOW','default')
  if (!instance||!wfid||row['WFOBJID']!==wfid||identifier(row,[...primaryKeys,'StepID'])!==id) throw Error('原步骤或实例键不符')
  instance.queryContext={...instance.queryContext,rowid:wfid}
  const loaded=await instance.requestRefresh({defer:false})
  assertCurrent()
  if (loaded.refreshStatus!=='read') throw Error('未读取原流程实例')
  const verify=captureFlowWorkbenchInstance(instance,{objectId:wfid})
  const flowid=instance.rows[0]?.['WFMID']
  const check=()=>{
    assertCurrent()
    verify()
    if (view.dataSet?.getView('WFOBJ_FLOW','default')!==instance||instance.queryContext['rowid']!==wfid||
        modelKeys.some(field=>Object.hasOwn(row,field)&&row[field]!==flowid)) throw Error('原实例模型冲突或查询已变化')
  }
  check()
  if (typeof flowid!=='string'||flowid.trim()!==flowid) throw Error('原实例模型无效')
  return {route:{wfid,flowid,stepId:id},assertCurrent:check}
}
