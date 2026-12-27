/**
 * @module app:lowcode/resources/structured-config/workflow-definition/trigger/cron-assistance
 * 职责：沿原 DataSet 生成时间表达式候选，明确采用时只更新已捕获的定义草稿。
 * 边界：不保存定义、不调度执行、不从候选推断权限。原定义行、触发类型或草稿已变更时拒绝采用。
 * AI用途：在工作流定义中从调度说明取得候选，经用户确认后写入当次打开的 timeExp 字段。
 */
import type {DataSet, DataView} from '@spark-appworks/spark-data'
import type {AiTurnDraftRunner} from '@spark-appworks/spark-ai/agent'
import {AiDataEntryHost} from '@/platform-adapters/resources/shared/ai-data-entry-host'
import {parseWorkflowCronCandidate} from './cron-candidate'

const runners = new WeakMap<DataSet, AiTurnDraftRunner>()

function cronRunner(dataSet:DataSet) {
  let runner = runners.get(dataSet)
  if (!runner) {
    runner = new AiDataEntryHost({dataSet}).createDraftRunner()
    runners.set(dataSet, runner)
  }
  return runner
}

/** 已打开的原轮次优先，重开后只接收明确的 V1 会话和轮次，不将回读结果写入定义。 */
export async function inspectCronTools(dataSet:DataSet,ask:(label:string)=>Promise<string|null>,signal:AbortSignal) {
  const runner=cronRunner(dataSet)
  const pending=runner.pendingRead
  const conversationId=pending?.conversationId ?? await ask('输入原 V1 会话 ID')
  if (conversationId===null) return ''
  signal.throwIfAborted()
  const turnId=pending?.turnId ?? await ask('输入该会话的原 V1 轮次 ID')
  if (turnId===null) return ''
  const report=await runner.inspectTools({turnId,conversationId},signal)
  signal.throwIfAborted()
  const labels={WAITING_APPROVAL:'等待审批',WAITING_CLIENT:'等待客户端结果',APPROVED:'已批准待执行',RUNNING:'执行中',
    SUCCESS:'执行成功',ERROR:'执行失败',REJECTED:'已拒绝',CANCELLED:'已取消'}
  const entries=report.items.map(item=>`${item.toolName}（${item.toolCallId}）${labels[item.state]}`)
  return `会话 ${conversationId}，轮次 ${turnId}（${report.status}）。${entries.join('。')||'未读到工具分项'}。仅核对执行记录，未重新调用工具或修改定义。`
}

/** 仅发送调度需求，候选结果仍须由用户确认。 */
export async function requestWorkflowCronCandidate(dataSet: DataSet, requirement: string, signal: AbortSignal): Promise<string> {
  const description = requirement.trim()
  if (!description || description.length > 1000) throw Error('请输入 1 至 1000 个字符的调度说明')
  signal.throwIfAborted()
  const runner=cronRunner(dataSet)
  const draft = await runner.run([
    '根据调度说明生成一条六段 Quartz Cron 表达式，依次为秒、分、时、日、月、周。',
    '仅输出表达式，使用数字、英文月份或星期、星号、列表、范围、步长。日和周中恰好一项用问号。不要输出多行、Markdown 或解释。',
    description,
  ].join('\n'), signal)
  signal.throwIfAborted()
  return parseWorkflowCronCandidate(draft)
}

/** 只为当前运行器已经收到正式回执的草稿提供原轮次复查。关闭定义后不能把结果转交给另一份草稿。 */
export function captureCronReadback(dataSet:DataSet) {
  const runner=runners.get(dataSet), target=runner?.pendingRead
  if (!runner || !target) return undefined
  return async (signal:AbortSignal)=>{
    const result=await runner.resume(target,signal)
    signal.throwIfAborted()
    return parseWorkflowCronCandidate(result.draft)
  }
}

/** 草稿确认需要同一正式查询、同一原行及未变更的触发字段。 */
export function captureWorkflowCronTarget(view: DataView, definitionId: string) {
  const row = view.currentRow
  if (!row || view.rows.length !== 1 || view.getPkKey(row) !== definitionId
    || view.dataTable?.modelBinding?.modelName !== 'Base_WorkflowDefinition') {
    throw Error('缺少当前工作流的正式定义')
  }
  const fields = ['activeType', 'timeExp']
  const assertRead = view.captureReadRow(row, fields)
  const initial = (view.getEditingRow(definitionId) ?? row)['timeExp']
  const assertCurrent = () => {
    assertRead()
    const draft = view.getEditingRow(definitionId) ?? row
    if (view.currentRow !== row || view.queryContext['definitionId'] !== definitionId
      || view.hasUnconfirmedSave || view.mutating || draft['activeType'] !== 'time'
      || draft['timeExp'] !== initial) throw Error('时间触发定义已变化，请重新生成候选')
    if (view.fieldAccess(row, 'timeExp').write !== 'allowed') throw Error('当前时间表达式不可编辑')
  }
  assertCurrent()
  return {assertCurrent, apply(candidate: string) {
    assertCurrent()
    view.updateEditingValue(definitionId, 'timeExp', candidate)
  }}
}
