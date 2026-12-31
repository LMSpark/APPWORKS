import {expect, vi} from 'vitest'
import type {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'

/** 延迟返回夹具原保存产生的回执。核验时仅原上下文、目标及变更可取回一次，拒绝重复保存。 */
export function delayOriginalSaveReceipt(api: DataSpaceRuntimeApi) {
  const save = api.save.bind(api)
  const existing = api.hasUnconfirmedSave.bind(api)
  type Command = Parameters<typeof save>[0]
  let original: Command['changes'][number] | undefined
  let receipt: Awaited<ReturnType<typeof save>> | undefined
  vi.spyOn(api, 'hasUnconfirmedSave').mockImplementation(context =>
    (receipt !== undefined && original?.context === context) || existing(context))
  vi.spyOn(api, 'save').mockImplementation(async command => {
    if (original) throw new Error('原提交不得再次派发')
    expect(command.changes).toHaveLength(1)
    original = command.changes[0]
    receipt = await save(command)
    throw new Error('原保存回执延迟')
  })
  vi.spyOn(api, 'verifyPendingSave').mockImplementationOnce(async command => {
    const [target] = command.changes
    if (!receipt || !target || !original || command.changes.length !== 1 || target.context !== original.context) {
      throw new Error('原保存查询上下文不一致')
    }
    expect(target.identity).toEqual(original.identity)
    expect(target.changes).toEqual(original.changes)
    const result = receipt
    receipt = undefined
    return result
  })
}
