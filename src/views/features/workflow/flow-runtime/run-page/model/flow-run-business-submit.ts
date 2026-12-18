/**
 * @module app:views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit
 * 职责：按业务页生命周期编排提交，区分服务提交与成功后的页面回调错误。
 * 边界：要求前置保存的表单必须核实原次结果，审批结果未知时不执行明确失败回调。
 * AI用途：核对审批派发前的表单核验及成功回调异常恢复。
 */
import type {FlowRunBusinessPageExpose} from './flow-run-business-tab'

export async function submitFlowBusinessPage({page, payload, submit, assertCurrent, isUnconfirmed}: Readonly<{page: FlowRunBusinessPageExpose | null; payload: unknown; submit: (assertReady: () => void) => Promise<void>; assertCurrent: () => void; isUnconfirmed: () => boolean}>): Promise<boolean> {
  assertCurrent()
  if (page?.flowSaveRequired && !page.flowSubmitEnd) throw Error('缺少必需的表单保存回调，审批未发送')
  const gate = await page?.flowSubmit?.()
  assertCurrent()
  if (!canProceed(gate)) return false
  const end = await page?.flowSubmitEnd?.(structuredClone(payload))
  assertCurrent()
  if (typeof end !== 'function' && !canProceed(end)) return false
  const assertReady = () => {
    assertCurrent()
    if (typeof end === 'function') {
      if (end() !== true) throw Error('表单保存未确认或原对象已变化，审批未发送')
      assertCurrent()
    } else if (page?.flowSaveRequired) throw Error('缺少本次表单保存的核验依据，审批未发送')
  }
  assertReady()
  try {
    await submit(assertReady)
  } catch (cause) {
    if (isUnconfirmed()) throw cause
    assertCurrent()
    try {
      await page?.flowSubmitFailed?.(structuredClone(payload))
    } catch (callbackError) {
      assertCurrent()
      const message = cause instanceof Error ? cause.message : '审批提交失败'
      throw new AggregateError([cause, callbackError], `${message}，业务页面失败回调异常，请核对表单状态`, {cause})
    }
    assertCurrent()
    throw cause
  }
  assertCurrent()
  try {
    await page?.flowSubmitSucceeded?.(structuredClone(payload))
  } catch (cause) {
    throw new Error('审批提交已确认，但业务页面成功回调失败；请核对页面结果，不重复办理', {cause})
  }
  assertCurrent()
  return true
}

/** 可选钩子可以没有返回值。取消直接保留办理参数，其他未约定结果不能授权派发。 */
function canProceed(value: unknown): boolean {
  if (value === false || (typeof value === 'string' && value.trim().toLowerCase() === 'cancel')) return false
  if (value === undefined || value === true) return true
  throw Error('表单保存或校验结果无法确认，审批未发送')
}