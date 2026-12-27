/**
 * @module app:workflow/flow-run-page/query/history-binding
 * 职责：用原步骤视图和当前登录人核对本人参与的转交、汇合或退回。
 * 边界：发送人与接收人分别查询。所有身份只收窄查询，不授予办理权，不代替决定。
 * AI用途：在办理历史中按正式键查证交接。
 */
import type {BindReadonlyCommandQueryOptions, DataSet, DataView} from '@spark-appworks/spark-data'
import {readStepHandover} from '@spark-appworks/spark-approval'
import {hasRegisteredFields} from '@/platform-adapters/data-space/registered-table'
import {captureUniqueFlowStep} from '../../flow-step-identity'
import {FLOW_WORKBENCH_PROCESSED_META} from '../../flow-workbench/flow-workbench-filters'
import type {FlowRunPageClient} from '../flow-run-page-client'

const table = 'ApprovalHistory'
/** 一次历史查证所依赖的原实例与当前人读取能力。 */
type HistoryInput = Readonly<{
  /** 本次办理实例中的只读交接视图。 */
  view: DataView
  /** 仅按正式步骤键取得当前人获准的历史图。 */
  client: Pick<FlowRunPageClient,'fetchStepHistory'>
  /** 随原查询复核本次登录人的身份。 */
  user(): string | undefined
  /** 切换执行域或销毁实例后中止查询。 */
  guard(): void
}>

/** 同时绑定历史查询和原行，切换人员或替换查询后不消费旧图。 */
export function createHistoryBinding({view,client,user,guard}: HistoryInput): BindReadonlyCommandQueryOptions {
  function capture() {
    guard()
    const ds = view.dataSet, source = ds?.getView(FLOW_WORKBENCH_PROCESSED_META)
    const person = user(), id = view.queryContext['stepId'], instance = view.queryContext['wfid']
    const row = source?.rows.find(item => item['rowid'] === id)
    if (!ds || !source || !row || !person?.trim() || typeof id !== 'string' || !id.trim() || id !== id.trim()
      || typeof instance !== 'string' || !instance.trim()) throw Error('查证缺少原实例、人员或步骤')
    const checkResult = source.captureReadResult()
    const fields = ['rowid','WFOBJID','LastStepID','SendUserId','ReceiveUserId','SendNodeModelId','ReceiveNodeModelId'] as const
    const states = ['StepState','STATUS'] as const
    const required = [...fields,...states] as const
    const checkRow = captureUniqueFlowStep(source, row, [...required])
    if (!hasRegisteredFields(row,required)) throw Error('原交接字段不全或人员、实例、步骤已变化')
    const codes = states.map(field=>row[field])
    const snapshot = fields.map(field => row[field])
    const sent = row['SendUserId'] === person, received = row['ReceiveUserId'] === person
    const check = () => {
      guard()
      checkResult()
      checkRow()
      if (ds.destroyed || view.destroyed || ds.getView(table) !== view || ds.getView(FLOW_WORKBENCH_PROCESSED_META) !== source
        || !source.isCompleteResult() || source.queryContext['WFOBJID'] !== instance || row['WFOBJID'] !== instance
        || view.queryContext['stepId'] !== id || view.queryContext['wfid'] !== instance || user() !== person
        || states.some((field,i)=>codes[i]!==row[field])
        || fields.some((field,i) => typeof snapshot[i] !== 'string' || !snapshot[i].trim() || snapshot[i] !== row[field])) {
        throw Error('原交接字段不全或人员、实例、步骤已变化')
      }
      if (!sent && !received) throw Error('只能核对本人发送或接收的步骤')
    }
    check()
    function visible(stepId:string) {
      check()
      const next = source?.rows.find(item=>item['rowid']===stepId)
      if (!source || !next || !hasRegisteredFields(next,required)
        || required.some(field=>source.fieldAccess(next,field).read!=='visible')) return undefined
      captureUniqueFlowStep(source,next,required)()
      return next
    }
    return {id, row, check, visible, direction: sent ? received ? '本人发送并接收' : '本人发送' : '本人接收'}
  }
  return {
    resource:{resourceType:'logical-view',resourceId:'workflow:approval-history'}, derivedQueries:'bound-view-only', guard,
    captureQueryInputs: () => capture().check,
    loadRows: async () => {
      const {id,row,check,visible,direction} = capture()
      const graph = await client.fetchStepHistory(id)
      check()
      const evidence = readStepHandover(graph,row,visible)
      const next = evidence.next.map(item=>`步骤 ${item.step}（节点 ${item.node}，接收人 ${item.receiver}，步骤状态码 ${item.state}）`)
      const continuation = next.length ? `已核直接后继记录：${next.join('、')}` : '未核到可见直接后继，不代表流程结束'
      return [{id:evidence.step,previous:evidence.previous,direction,relation:`${evidence.relation}。${continuation}`}]
    },
  }
}

/** 只核对本人点击的历史行，按本次查询结果展示前后键。 */
export async function queryStepHandover(ds: DataSet, wfid: string, stepId: string) {
  const view = ds.getView(table)
  if (!view || view.dataTable?.resourceId !== 'workflow:approval-history') throw Error('当前实例缺少步骤查证入口')
  view.queryContext = {wfid,stepId}
  const result = await view.requestRefresh({defer:false})
  if (result.refreshStatus !== 'read') throw view.loadingError ?? result.error ?? Error('本次步骤查证未完成')
  const rows = view.readSnapshot().rows, row = rows[0]
  if (rows.length !== 1 || row?.['id'] !== stepId || typeof row['previous'] !== 'string' || typeof row['direction'] !== 'string' || typeof row['relation'] !== 'string' || !row['relation']
    || view.queryContext['wfid'] !== wfid || view.queryContext['stepId'] !== stepId) throw Error('步骤查证与本次选择不符')
  return `${row['direction']}，步骤 ${row['previous']} → ${stepId}。${row['relation']}。仅核对交接关系，未确认审批决定。`
}
