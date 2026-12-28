/**
 * @module app:workflow/flow-runtime/use-flow-step-handover
 * 职责：申请人、办理人和工作台详情共用同一条只读交接查询。
 * 边界：结果限当前实例与原查询。不能把历史状态当作写入许可或签收回执。
 * AI用途：任一原视图变化即撤回展示，迟回不得替换新页面的结果。
 */
import {shallowRef, watch} from 'vue'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {FlowHandoverSource} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime'
import {FLOW_WORKBENCH_SCENARIO_ID} from '@/platform-adapters/resources/system/workflow/manage'
import {queryStepHandover} from '@/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding'

/** 一次查证的展示状态，业务结果始终来自 ApprovalHistory。 */
type Status=Readonly<{
  /** 查证期间不重复派发。 */
  busy:boolean
  /** 只读结果或未核实原因。 */
  message:string
}>

/** 页面脚本只接收可展示的查证状态和只读动作，禁止从核对结果推导可办理权限。 */
type FlowStepHandover=Readonly<{
  /** 只按本次原行携带的步骤键发起查询。 */
  verifyHandover(id:unknown):Promise<void>
  /** 办理历史显示当前取证进度或结果。 */
  handover():Status|undefined
  /** 只读详情在原步骤查询有效期间展示。 */
  historyStatus():Readonly<{
    /** 本次交接表是否仍可用。 */
    visible:boolean
    /** 原步骤及前后关联行的本次查证说明。 */
    status:string
  }>
}>

/** 页面释放、原视图重查或交接字段失权后撤回本次查证。 */
export function useFlowStepHandover(runtime:()=>PageRuntime|undefined, read:()=>FlowHandoverSource|undefined):FlowStepHandover {
  const status=shallowRef<Status>()
  const available=shallowRef(false)
  let generation=0
  let assertReceipt:(()=>void)|undefined
  watch([runtime,read],([page,source],_,cleanup)=>{
    if (!source || !page || page.destroyed) return
    const ds=page.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
    const instance=ds?.getView('WFOBJ_FLOW'),steps=ds?.getView('WFOBJ_FLOW_RELATIONLINE_STEP')
    const history=ds?.getView('ApprovalHistory')
    if (!ds || !instance || !steps || !history) return
    const evidence=[instance,steps,history]
    const invalidate=()=>{
      generation++
      assertReceipt=undefined
      available.value=false
      status.value=undefined
    }
    const verify=()=>{
      try {source.assertHistoryCurrent(); assertReceipt?.()} catch {invalidate()}
    }
    const events=['configChanged','rowsChanged','requestStateChanged','cleared'] as const
    for (const view of evidence) {
      for (const event of events) view.events.on(event,verify)
      view.events.on('disposing',invalidate)
    }
    available.value=true
    verify()
    cleanup(()=>{
      invalidate()
      for (const view of evidence) {
        for (const event of events) view.events.off(event,verify)
        view.events.off('disposing',invalidate)
      }
    })
  },{immediate:true,flush:'sync'})

  async function verifyHandover(id:unknown) {
    const page=runtime(),source=read()
    if (!page || page.destroyed || !source || !available.value || status.value?.busy || typeof id!=='string') return
    const ds=page.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
    if (!ds) return
    assertReceipt=undefined
    const own=++generation
    const current=()=>generation===own && !page.destroyed && page===runtime() && source===read() && ds===page.getDataSet(FLOW_WORKBENCH_SCENARIO_ID)
    status.value={busy:true,message:'正在核对交接步骤'}
    try {
      source.assertHistoryCurrent()
      const result=await queryStepHandover(ds,{
        flowObjectId:source.flowObjectId,flowModelId:source.flowModelId,busRowId:source.busRowId,stepId:id,
      })
      if (!current()) return
      source.assertHistoryCurrent()
      result.assertCurrent()
      assertReceipt=result.assertCurrent
      status.value={busy:false,message:result.message}
    } catch (reason) {
      if (current()) status.value={busy:false,message:reason instanceof Error?reason.message:'本次交接未核实'}
    }
  }
  return {verifyHandover, handover:()=>status.value, historyStatus:()=>({visible:available.value,status:status.value?.message??''})}
}
