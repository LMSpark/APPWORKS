/**
 * @module app:lowcode/resources/system/workflow/manage/flow-run-page/query/handling-readback
 * 职责：确认后按原办理人的待办和已办范围核对可见记录，不据此推断命令归属或实际接收。
 * 边界：只读本次获准的可见结果，不补写决定或代签接收。
 * AI用途：区分原办理人可见的待办与已办变化、命令回执及后继接收。
 */
import {queryStepDecision} from './decision'
import {compareFlowRunSuccessors} from '@spark-appworks/spark-approval'
import {captureUniqueFlowStep} from '../../flow-step-identity'
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import {readLowcodePrincipal} from '@/platform-adapters/lowcode-http'
import {captureHandlingWaiting} from '../command/handling-waiting'
import {FLOW_WORKBENCH_PROCESSED_META, FLOW_WORKBENCH_WAITING_META} from '../../flow-workbench/flow-workbench-filters'
import {captureFlowWorkbenchInstance,type FlowRunPreparedPage} from '../flow-run-page-runtime'

function key(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) throw Error('办理回读缺少正式键')
  return value
}

function matchesCode(value: unknown, allowed: readonly string[]): boolean {
  return (typeof value === 'string' || typeof value === 'number') && allowed.includes(String(value))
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
  selectedTargets: Parameters<typeof compareFlowRunSuccessors>[0]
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
  const verify=captureFlowWorkbenchInstance(instance,binding)
  return async (receipt:'confirmed'|'unknown') => {
    const decision=ds.getView(FLOW_WORKBENCH_PROCESSED_META,'handlingDecision')
    const processed = ds.getView(FLOW_WORKBENCH_PROCESSED_META, 'handlingProcessed')
    const history = ds.getView(FLOW_WORKBENCH_PROCESSED_META)
    const step = history?.rows.find(row => row['rowid'] === stepId)
    if (!processed || !history || !step || !decision) throw Error('缺少原步骤或已办回读视图')
    const assertStep = captureUniqueFlowStep(history, step, ['rowid','WFOBJID','ReceiveNodeModelId'])
    const guard = () => {
      verify()
      if (ds.getView('WFOBJ_FLOW')!==instance) throw Error('原办理实例已切换')
      captureFlowWorkbenchInstance(instance,binding)()
      assertStep()
      if (current() !== ds || ds.getView(FLOW_WORKBENCH_PROCESSED_META,'handlingDecision')!==decision || readLowcodePrincipal()?.userId !== currentUserId || step['WFOBJID'] !== wfid || step['ReceiveNodeModelId'] !== nodeId
        || ds.getView(FLOW_WORKBENCH_PROCESSED_META) !== history || ds.getView(FLOW_WORKBENCH_PROCESSED_META, 'handlingProcessed') !== processed
        || ds.getView(FLOW_WORKBENCH_WAITING_META, 'handlingWaiting') !== waiting) throw Error('原办理人、节点或回读视图已变化')
    }
    guard()
    const readActor=()=>queryStepDecision(decision,{...context,nodeId,flowModelId,guard})
    const actor=await readActor()
    processed.queryContext = {...context}
    if (receipt==='confirmed') {
      waiting.queryContext = {...context}
      await Promise.all([waiting.refresh(), processed.refresh()])
      guard()
      checkResult(waiting, context)
    } else await processed.refresh()
    guard()
    checkResult(processed, context)
    const stillCurrent=processed.captureReadResult()
    if (receipt==='confirmed' && waiting.rows.length) {
      captureHandlingWaiting(ds, step, flowModelId)()
      if (waiting.rows[0]?.['rowid'] !== waitingId) throw Error('同一步骤的待办键已变化')
    }
    const seen = new Set<string>()
    const visible: Array<Parameters<typeof compareFlowRunSuccessors>[1][number]> = []
    for (const row of processed.rows) {
      const models = ['FlowID','WFMID'].filter(field => Object.hasOwn(row, field))
      processed.captureReadRow(row, ['rowid','WFOBJID','LastStepID','SendUserId','SendNodeModelId','ReceiveNodeModelId','StepState','STEPTYPE', ...models])()
      const id = key(row['rowid'])
      const next = {nodeId:key(row['ReceiveNodeModelId']),step:id}
      if (Object.hasOwn(row,'ReceiveUserId') && processed.fieldAccess(row,'ReceiveUserId').read === 'visible'
        && row['ReceiveUserId'] !== null && row['ReceiveUserId'] !== undefined && row['ReceiveUserId'] !== '') {
        processed.captureReadRow(row,['ReceiveUserId'])()
        visible.push({...next,userId:key(row['ReceiveUserId'])})
      } else visible.push({...next,userId:null})
      if (seen.has(id) || id === stepId || row['WFOBJID'] !== wfid || row['LastStepID'] !== stepId
        || row['SendUserId'] !== currentUserId || row['SendNodeModelId'] !== nodeId
        || models.some(field => row[field] !== flowModelId)
        || !matchesCode(row['STEPTYPE'], ['0','3','9']) || !matchesCode(row['StepState'], ['0','1','9'])) {
        throw Error('本人已办与原流程步骤不符')
      }
      seen.add(id)
    }
    if (await readActor()!==actor) throw Error('原办理决定已变化，请复查原步骤')
    stillCurrent()
    guard()
    const pending = receipt==='unknown' ? '原命令结果仍待核验，禁止重发' : waiting.rows.length ? '本人原待办仍可见' : '本次未查到本人原待办'
    const sent = seen.size ? `本人已办中可见 ${seen.size} 条关联后继步骤` : '本次未查到关联已办'
    const lines = [actor,pending,sent]
    if (selectedTargets.length) {
      const {matched,missing,additional,recipients,unverified,otherRecipients} = compareFlowRunSuccessors(selectedTargets,visible)
      for (const {nodeId:branch,ordinal,steps} of recipients) {
        lines.push(`${branch} 所选第 ${ordinal} 人${steps.length ? `对应步骤 ${steps.join('、')}` : '暂无可核对的后继步骤'}`)
        if (steps.length>1) lines.push(`${branch} 同一接收人存在多条后继，不能确认本次决定的有效次数，禁止重发`)
      }
      if (otherRecipients.length) lines.push(`所选节点另有其他接收人的步骤 ${otherRecipients.join('、')}`)
      if (unverified.length) lines.push(`接收人无法核对的步骤 ${unverified.join('、')}`)
      const describe = (items: typeof matched) => items.map(item => `${item.nodeId}（${item.count} 条）`).join('、')
      if (matched.length) lines.push(`所选节点可见后继：${describe(matched)}`)
      if (missing.length) lines.push(`所选节点暂无可见后继：${missing.join('、')}`)
      if (additional.length) lines.push(`另有其他节点可见后继：${describe(additional)}`)
    }
    return `${lines.join('。')}。实际接收情况待核对。`
  }
}
