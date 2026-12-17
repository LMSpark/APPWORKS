import {expect, it, vi} from 'vitest'
import {submitFlowBusinessPage} from '@/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit'

it('keeps confirmed submission distinct from a failed success callback', async () => {
  const submit = vi.fn(async () => undefined)
  const failed = vi.fn()
  const succeeded = vi.fn(async () => {throw Error('refresh failed')})
  const end = vi.fn(async () => true)
  await expect(submitFlowBusinessPage({page: {flowSubmitEnd: end, flowSubmitFailed: failed, flowSubmitSucceeded: succeeded}, payload: {action: {name: '提交'}}, submit, assertCurrent: () => {}, isUnconfirmed: () => false})).rejects.toThrow('已确认')
  expect(submit).toHaveBeenCalledTimes(1)
  expect(failed).not.toHaveBeenCalled()
  expect(end).toHaveBeenCalledTimes(1)
})

it('does not dispatch when the business form cancels its pre-submit work', async () => {
  const submit = vi.fn(async () => undefined)
  expect(await submitFlowBusinessPage({page: {flowSubmitEnd: () => false}, payload: {}, submit, assertCurrent: () => {}, isUnconfirmed: () => false})).toBe(false)
  expect(submit).not.toHaveBeenCalled()
})

it('does not call the business failure callback for an unconfirmed original command', async () => {
  const failed = vi.fn()
  await expect(submitFlowBusinessPage({page: {flowSubmitFailed: failed}, payload: {}, submit: async () => {throw Error('unknown receipt')}, assertCurrent: () => {}, isUnconfirmed: () => true})).rejects.toThrow('unknown receipt')
  expect(failed).not.toHaveBeenCalled()
})

it.each(['cancel', 'CANCEL', 'Cancel'])('honors cancellation token %s before dispatch', async token => {
  const submit = vi.fn(async () => undefined)
  expect(await submitFlowBusinessPage({page: {flowSubmitEnd: () => token}, payload: {}, submit, assertCurrent: () => {}, isUnconfirmed: () => false})).toBe(false)
  expect(submit).not.toHaveBeenCalled()
})

it.each(['confirmed','failed'])('isolates callback edits from the original %s opinion and recipients', async outcome => {
  const payload = {opinionText:'  同意  ', action:{nodes:[{nodeId:'N1', selectedUsers:['U1']}]}}
  const original = structuredClone(payload)
  const notify = vi.fn()
  const page = {
    flowSubmitEnd(value: unknown) {
      if (typeof value !== 'object' || value === null) throw Error('missing payload')
      Reflect.set(value, 'opinionText', '改写')
      const action = Reflect.get(value, 'action')
      action.nodes[0].selectedUsers.push('U2')
      return true
    },
    flowSubmitSucceeded: notify, flowSubmitFailed: notify,
  }
  const submit = vi.fn(async () => {if (outcome === 'failed') throw Error('not applied')})
  const pending = submitFlowBusinessPage({page, payload, submit, assertCurrent:() => {}, isUnconfirmed:() => false})
  if (outcome === 'confirmed') await expect(pending).resolves.toBe(true)
  else await expect(pending).rejects.toThrow('not applied')
  expect(submit).toHaveBeenCalledOnce()
  expect(notify).toHaveBeenCalledExactlyOnceWith(original)
  expect(payload).toEqual(original)
})

it.each(['sync', 'async'])('preserves the original error when the %s failure callback fails', async mode => {
  const original = Error('审批提交被拦截')
  const secondary = Error('恢复表单失败')
  const failed = vi.fn(() => {
    if (mode === 'sync') throw secondary
    return Promise.reject(secondary)
  })
  const submit = vi.fn(async () => {throw original})
  const result = submitFlowBusinessPage({page:{flowSubmitFailed:failed}, payload:{}, submit, assertCurrent:() => {}, isUnconfirmed:() => false})
  await expect(result).rejects.toMatchObject({cause:original, errors:[original, secondary], message:expect.stringMatching(/审批提交被拦截.*业务页面失败回调异常/)})
  expect(submit).toHaveBeenCalledOnce()
  expect(failed).toHaveBeenCalledOnce()
})

it('rechecks the original form after the failure callback settles', async () => {
  let current = true
  const page = {flowSubmitFailed:async () => {await Promise.resolve(); current = false}}
  const result = submitFlowBusinessPage({page, payload:{}, submit:async () => {throw Error('未派发')},
    assertCurrent:() => {if (!current) throw Error('表单已切换')}, isUnconfirmed:() => false})
  await expect(result).rejects.toThrow('表单已切换')
})

it.each(['gate','end'])('P17 rejects ambiguous %s results and honors padded cancellations',async phase=>{
  const submit=vi.fn(async()=>undefined)
  const run=(result:string)=>submitFlowBusinessPage({page:phase==='gate'?{flowSubmit:()=>result}:{flowSubmitEnd:()=>result},
    payload:{},submit,assertCurrent:()=>{},isUnconfirmed:()=>false})
  expect(await run('  Cancel  ')).toBe(false)
  await expect(run('unknown')).rejects.toThrow('表单')
  expect(submit).not.toHaveBeenCalled()
})
it.each([true,undefined,'unknown',false,'cancel'])('P17 requires proof instead of a bare pre-save result %s',async result=>{
  const submit=vi.fn(async()=>undefined)
  const request=submitFlowBusinessPage({page:{flowSaveRequired:true,flowSubmitEnd:()=>result},payload:{},submit,assertCurrent:()=>{},isUnconfirmed:()=>false})
  if(result===false||result==='cancel')await expect(request).resolves.toBe(false)
  else await expect(request).rejects.toThrow('表单保存')
  expect(submit).not.toHaveBeenCalled()
})