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
