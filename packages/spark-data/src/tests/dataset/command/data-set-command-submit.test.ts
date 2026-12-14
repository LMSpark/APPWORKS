import {describe, expect, it, vi} from 'vitest'
import {DataSet} from '../../../dataset/dataset'
import {restrictPreviewDataSet} from '../../../dataset/preview'
import type {DataRow} from '../../../types'
import {bindFileResourceAdapter} from '../../../query/file-resource-adapter'
import {bindDataSetCommandSubmit, ensureDataSetResourceView, submitDataSetCommand, type BindCommandSubmitOptions} from '../../../data-set-command/data-set-command-view'

class TransportFailure extends Error {}

function setup(overrides: Partial<Pick<BindCommandSubmitOptions,'submit'|'verify'|'onPrepareInput'|'allowAbandonUnconfirmed'>> & {retainConfirmedOnRefresh?:boolean} = {}) {
  const dataSet = DataSet.fromJson({scenarioId: 'CMD', tables: {}})
  const view = ensureDataSetResourceView({
    dataSet,
    tableName: 'Register',
    resource: {resourceType: 'command', resourceId: 'register'},
    columns: [{name: 'rowid', primary: true}, {name: 'ServerName'}, {name: 'Password'}, {name: 'note'}],
  })
  const submit = vi.fn(overrides.submit ?? (async (row: DataRow) => ({rowid: row['rowid'], ServerName: row['ServerName']})))
  const verify = vi.fn(overrides.verify ?? (async (_row: DataRow): Promise<DataRow | undefined> => undefined))
  const guard = vi.fn()
  let next = 0
  const binding = vi.spyOn(view, 'bindQueryExecutor')
  const options: BindCommandSubmitOptions = {
    resource: {resourceType: 'command', resourceId: 'register'},
    guard,
    inputFields: ['ServerName', 'Password'],
    createKey: () => `K${++next}`,
    submit,
    verify,
    isUnconfirmed: error => error instanceof TransportFailure,
    ...(overrides.allowAbandonUnconfirmed===undefined?{}:{allowAbandonUnconfirmed:overrides.allowAbandonUnconfirmed}),
    ...(overrides.retainConfirmedOnRefresh===undefined?{}:{retainConfirmedOnRefresh:overrides.retainConfirmedOnRefresh}),
    ...(overrides.onPrepareInput?{onPrepareInput:overrides.onPrepareInput}:{}),
  }
  bindDataSetCommandSubmit(view, options)
  const executor = binding.mock.calls[0]![0]
  binding.mockRestore()
  const save = () => dataSet.saveChanges({views: [{tableName: view.tableName, viewId: view.viewId}]})
  const addDeclaredView = (viewId: string) => {
    const declared = view.dataTable!.getOrCreateView(viewId)
    bindDataSetCommandSubmit(declared, options)
    return declared
  }
  return {dataSet, view, submit, verify, guard, save, executor, addDeclaredView}
}

async function addInput(view: ReturnType<typeof setup>['view'], values: Record<string, string>): Promise<DataRow> {
  await view.refresh()
  const created = await view.addRow(values)
  if (!('rowid' in created)) throw new Error('addRow 未返回行')
  return created
}

describe('DataSet command submit helper', () => {
  it('keeps preview commands local while an independent formal command dispatches once', async () => {
    const preview = setup(), formal = setup()
    try {
      restrictPreviewDataSet(preview.dataSet)
      await expect(submitDataSetCommand(preview.view, {ServerName:'preview'})).rejects.toThrow('DATASET_PREVIEW')
      expect(preview.submit).not.toHaveBeenCalled()
      await expect(submitDataSetCommand(formal.view, {ServerName:'formal'})).resolves.toMatchObject({rowid:'K1'})
      expect(formal.submit).toHaveBeenCalledOnce()
    } finally {preview.dataSet.destroy(); formal.dataSet.destroy()}
  })
  it.each(['page', 'source', 'release'])('stops a command after %s invalidation during proof preparation', async reason => {
    const f = setup()
    let current = true
    let enter = () => {}, release = () => {}
    const started = new Promise<void>(resolve => {enter = resolve})
    const hold = new Promise<void>(resolve => {release = resolve})
    const guard = () => {if (!current) throw Error('Original command invalidated')}
    if (reason === 'page') f.dataSet.bindFormalQueryGuard(guard)
    if (reason === 'source') f.view.dataTable!.bindFormalSaveGuard(() => guard)
    await addInput(f.view, {ServerName: 'Retained command'})
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    const pause = vi.spyOn(crypto.subtle, 'digest').mockImplementationOnce(async (algorithm, body) => {
      enter()
      await hold
      return digest(algorithm, body)
    })
    try {
      const saving = f.save()
      const rejected = expect(saving).rejects.toThrow(reason === 'release' ? 'DATA_VIEW_SAVE_STALE' : 'Original command invalidated')
      await started
      if (reason === 'release') f.dataSet.destroy()
      current = false
      release()
      await rejected
      expect(f.submit).not.toHaveBeenCalled()
      expect(f.verify).not.toHaveBeenCalled()
      expect(f.view.hasUnconfirmedSave).toBe(false)
    } finally {release(); pause.mockRestore(); f.dataSet.destroy()}
  })

  it('initializes the first bound command result before staging, then accepts the one original receipt', async () => {
    const f = setup()
    try {
      await expect(submitDataSetCommand(f.view, {ServerName: 'first command'}))
        .resolves.toMatchObject({rowid: 'K1', ServerName: 'first command'})
      expect(f.submit).toHaveBeenCalledTimes(1)
      expect(f.verify).not.toHaveBeenCalled()
      expect(f.dataSet.saveJournal).toMatchObject({completed: true})
    } finally {
      f.dataSet.destroy()
    }
  })

  it('clears only the original temporary command after a confirmed rejection', async () => {
    const f = setup()
    try {
      f.submit.mockRejectedValueOnce(Error('Command was rejected'))
      await expect(submitDataSetCommand(f.view, {ServerName: 'rejected command'})).rejects.toThrow('Command was rejected')
      expect(f.view.rows).toEqual([])
      expect(f.view.hasUnconfirmedSave).toBe(false)
      await expect(submitDataSetCommand(f.view, {ServerName: 'new command'})).resolves.toMatchObject({rowid: 'K2'})
      expect(f.submit).toHaveBeenCalledTimes(2)
    } finally {
      f.dataSet.destroy()
    }
  })

  it('rejects a concurrent command before staging while the original submit is in flight', async () => {
    let entered!: () => void, release!: () => void
    const started = new Promise<void>(resolve => {entered = resolve})
    const wait = new Promise<void>(resolve => {release = resolve})
    const f = setup({submit: async row => {entered(); await wait; return row}})
    try {
      await f.view.refresh()
      const original = submitDataSetCommand(f.view, {ServerName: 'original'})
      try {
        await started
        const controller = new AbortController()
        const competing = submitDataSetCommand(f.view, {ServerName: 'competing'}, {signal: controller.signal})
        controller.abort()
        await expect(competing).rejects.toThrow('DATA_SET_COMMAND_BUSY')
        expect([...f.view.dirtyTracking.pendingCreateIds]).toEqual(['K1'])
      } finally {release(); await original}
      expect(f.submit).toHaveBeenCalledOnce()
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it.each([false, true])('keeps a replacement under the same key outside the original attempt when cancelled=%s', async cancel => {
    const f = setup()
    const controller = new AbortController()
    try {
      await f.view.refresh()
      const attempt = submitDataSetCommand(f.view, {rowid: 'K', ServerName: 'original'}, {signal: controller.signal})
      const removed = f.view.removeRow('K')
      const replacement = f.view.addRow({rowid: 'K', ServerName: 'replacement'})
      if (cancel) controller.abort()
      await expect(attempt).rejects.toThrow(cancel ? /abort/i : 'DATA_SET_COMMAND_DRAFT_CHANGED')
      await Promise.all([removed, replacement])
      expect(f.submit).not.toHaveBeenCalled()
      expect(f.view.rows).toMatchObject([{rowid: 'K', ServerName: 'replacement'}])
      expect([...f.view.dirtyTracking.pendingCreateIds]).toEqual(['K'])
    } finally {f.dataSet.destroy()}
  })

  it('cancels after proof generation, clears the exact journal draft and permits a new command', async () => {
    const f = setup()
    const controller = new AbortController()
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    const proof = vi.spyOn(crypto.subtle, 'digest').mockImplementationOnce(async (algorithm, bytes) => {
      const result = await digest(algorithm, bytes)
      controller.abort(new Error('Cancelled while preparing command proof'))
      return result
    })
    try {
      const unrelated = await addInput(f.view, {ServerName: 'other draft'})
      await expect(submitDataSetCommand(f.view, {ServerName: 'cancelled'}, {signal: controller.signal}))
        .rejects.toThrow('Cancelled while preparing command proof')
      expect(f.submit).not.toHaveBeenCalled()
      expect(f.verify).not.toHaveBeenCalled()
      expect(f.view.hasUnconfirmedSave).toBe(false)
      expect(f.dataSet.saveJournal.completed).toBe(true)
      expect([...f.view.dirtyTracking.pendingCreateIds]).toEqual([unrelated['rowid']])
      await expect(submitDataSetCommand(f.view, {ServerName: 'next command'}))
        .resolves.toMatchObject({ServerName: 'next command'})
      expect(f.submit).toHaveBeenCalledOnce()
      expect([...f.view.dirtyTracking.pendingCreateIds]).toEqual([unrelated['rowid']])
    } finally {proof.mockRestore(); f.dataSet.destroy()}
  })

  it('notifies owner admission immediately before the original submit starts', async () => {
    const order: string[] = []
    const f = setup({submit: async row => {order.push('submit'); return row}})
    const admitted = vi.fn(() => {order.push('admitted')})
    try {
      await expect(submitDataSetCommand(f.view, {ServerName: 'admitted'}, {onOwnerAdmitted: admitted}))
        .resolves.toMatchObject({ServerName: 'admitted'})
      expect(admitted).toHaveBeenCalledOnce()
      expect(order).toEqual(['admitted', 'submit'])
    } finally {f.dataSet.destroy()}
  })

  it('does not admit the owner when cancellation happens while computing its proof', async () => {
    const controller = new AbortController()
    const f = setup()
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    const admitted = vi.fn()
    const proof = vi.spyOn(crypto.subtle, 'digest').mockImplementationOnce(async (algorithm, bytes) => {
      const result = await digest(algorithm, bytes)
      controller.abort()
      return result
    })
    try {
      await expect(submitDataSetCommand(f.view, {ServerName: 'cancelled'}, {
        signal: controller.signal,
        onOwnerAdmitted: admitted,
      })).rejects.toThrow()
      expect(admitted).not.toHaveBeenCalled()
      expect(f.submit).not.toHaveBeenCalled()
    } finally {proof.mockRestore(); f.dataSet.destroy()}
  })

  it('retains an admitted command as unknown after a lost transport receipt', async () => {
    const admitted = vi.fn()
    const f = setup({submit: async () => {throw new TransportFailure('Original receipt lost')}})
    try {
      await expect(submitDataSetCommand(f.view, {ServerName: 'unknown'}, {onOwnerAdmitted: admitted}))
        .rejects.toThrow('Original receipt lost')
      expect(admitted).toHaveBeenCalledOnce()
      expect(f.submit).toHaveBeenCalledOnce()
      expect(f.view.hasUnconfirmedSave).toBe(true)
    } finally {f.dataSet.destroy()}
  })

  it('keeps an already dispatched result unknown when cancellation accompanies a lost receipt', async () => {
    const controller = new AbortController()
    const f = setup({submit: async () => {controller.abort(); throw new TransportFailure('Original receipt lost')}})
    try {
      await f.view.refresh()
      await expect(submitDataSetCommand(f.view, {ServerName: 'original'}, {signal: controller.signal})).rejects.toThrow('Original receipt lost')
      expect(f.submit).toHaveBeenCalledOnce()
      expect(f.verify).not.toHaveBeenCalled()
      expect(f.view.hasUnconfirmedSave).toBe(true)
      expect(f.dataSet.saveJournal.currentRecoverableAction).toBe('verify-original-receipt')
      await expect(submitDataSetCommand(f.view, {ServerName: 'new'})).rejects.toThrow('DATA_SET_COMMAND_UNCONFIRMED')
      expect(f.verify).not.toHaveBeenCalled()
    } finally {f.dataSet.destroy()}
  })

  it('keeps the old draft intact when a new command collides with its key', async () => {
    const f = setup()
    try {
      await addInput(f.view, {rowid: 'K1', ServerName: 'old draft'})
      await expect(submitDataSetCommand(f.view, {ServerName: 'new'})).rejects.toThrow('命令键已存在')
      expect(f.view.rows).toMatchObject([{rowid: 'K1', ServerName: 'old draft'}])
      expect(f.submit).not.toHaveBeenCalled()
    } finally {f.dataSet.destroy()}
  })

  it('rejects a file document passed to the command binder without occupying its real file owner', async () => {
    const dataSet = DataSet.fromJson({scenarioId: 'CMD', tables: {}})
    try {
      const view = ensureDataSetResourceView({dataSet, tableName: 'Document', resource: {resourceType: 'file', resourceId: 'document'},
        columns: [{name: 'fileKey', primary: true}, {name: 'text'}]})
      const guard = vi.fn(), submit = vi.fn(async (row: DataRow) => row), verify = vi.fn(async () => undefined)
      expect(() => Reflect.apply(bindDataSetCommandSubmit, undefined, [view, {resource: {resourceType: 'file', resourceId: 'document'},
        guard, inputFields: ['text'], createKey: () => 'command', submit, verify}])).toThrow('DATA_SET_COMMAND_RESOURCE_TYPE')
      expect(guard).not.toHaveBeenCalled()
      expect(submit).not.toHaveBeenCalled()
      const read = vi.fn(async () => ({text: 'actual document', revision: null}))
      bindFileResourceAdapter(view, {resourceId: 'document', contentField: 'text', target: () => ({key: 'document', fields: {}}),
        transport: {read, write: async () => {}, isUnknown: () => false}})
      await view.refresh()
      expect(view.loadingError).toBeNull()
      expect(view.rows[0]?.['text']).toBe('actual document')
      expect(read).toHaveBeenCalledOnce()
    } finally {dataSet.destroy()}
  })

  it('calls the acceptance notification with its original executor receiver', async () => {
    const f = setup()
    const original = f.executor.acknowledgeSave!
    const receivers: unknown[] = []
    const notification = vi.spyOn(f.executor, 'acknowledgeSave').mockImplementation(function (this: typeof f.executor, context) {
      receivers.push(this)
      return original(context)
    })
    try {
      await addInput(f.view, {ServerName: 'original'})
      expect((await f.save()).success).toBe(true)
      expect(notification).toHaveBeenCalledOnce()
      expect(receivers).toEqual([f.executor])
      expect(f.view.hasUnconfirmedSave).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it('observes a JavaScript async notification rejection without rejecting an accepted save', async () => {
    const f = setup()
    const original = f.executor.acknowledgeSave!
    Reflect.set(f.executor, 'acknowledgeSave', (context: Parameters<typeof original>[0]) => {
      original(context)
      return Promise.reject(new Error('async notification failed'))
    })
    try {
      await addInput(f.view, {ServerName: 'original'})
      expect((await f.save()).success).toBe(true)
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.submit).toHaveBeenCalledTimes(1)
      await Promise.resolve()
    } finally {f.dataSet.destroy()}
  })

  it('does not turn an accepted save into a failure when the source notification throws', async () => {
    const f = setup()
    const original = f.executor.acknowledgeSave!
    vi.spyOn(f.executor, 'acknowledgeSave').mockImplementation(context => {
      original(context)
      throw new Error('notification failed')
    })
    try {
      await addInput(f.view, {ServerName: 'original'})
      expect((await f.save()).success).toBe(true)
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect((await f.save()).success).toBe(true)
      expect(f.submit).toHaveBeenCalledTimes(1)
    } finally {f.dataSet.destroy()}
  })

  it('does not restore a pending save capture on a destroyed view after an in-flight receipt', async () => {
    let release: (row: DataRow) => void = () => {throw new Error('submit not started')}
    const response = new Promise<DataRow>(resolve => {release = resolve})
    const f = setup({submit: async () => response})
    await addInput(f.view, {ServerName: 'original'})
    const save = f.save()
    const outcome = expect(save).rejects.toThrow()
    await vi.waitFor(() => expect(f.submit).toHaveBeenCalledTimes(1))
    f.dataSet.destroy()
    release({rowid: 'K1'})
    await outcome
    expect(f.view.destroyed).toBe(true)
    expect(f.view.hasUnconfirmedSave).toBe(false)
    expect(f.verify).not.toHaveBeenCalled()
  })

  it('stops before dispatching a second command view when the first command fails', async () => {
    const f = setup({submit: async row => {
      if (row['rowid'] === 'K1') throw new Error('first command rejected')
      return {...row}
    }})
    try {
      const second = f.addDeclaredView('second')
      await addInput(f.view, {ServerName: 'first'})
      await addInput(second, {ServerName: 'second'})
      await expect(f.dataSet.saveChanges()).rejects.toThrow('first command rejected')
      expect(f.submit).toHaveBeenCalledTimes(1)
      expect(second.dirtyTracking.pendingCreateIds.has('K2')).toBe(true)
      expect(second.hasUnconfirmedSave).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it('keeps the first view confirmed and only verifies the second unknown command', async () => {
    const f = setup({submit: async row => {
      if (row['rowid'] === 'K2') throw new TransportFailure('second command unknown')
      return {...row}
    }, verify: async row => ({...row})})
    try {
      const second = f.addDeclaredView('second')
      await addInput(f.view, {ServerName: 'first'})
      await addInput(second, {ServerName: 'second'})
      await expect(f.dataSet.saveChanges()).rejects.toThrow('second command unknown')
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.view.hasUnconfirmedSave).toBe(false)
      expect(second.hasUnconfirmedSaveFor(['K2'])).toBe(true)
      expect((await f.dataSet.saveChanges()).success).toBe(true)
      expect(f.submit).toHaveBeenCalledTimes(2)
      expect(f.verify).toHaveBeenCalledTimes(1)
      expect(f.verify.mock.calls[0]?.[0]).toMatchObject({rowid: 'K2'})
    } finally {f.dataSet.destroy()}
  })

  it('does not dispatch again when scope expires after the adapter receipt but before DataView acceptance', async () => {
    let arm = false, expired = false
    const f = setup({retainConfirmedOnRefresh: true, submit: async row => {arm = true; return {...row}}})
    try {
      await addInput(f.view, {ServerName: 'original'})
      f.guard.mockImplementation(() => {
        if (expired) throw new Error('late scope expiry')
        if (arm) {arm = false; queueMicrotask(() => {expired = true})}
      })
      await expect(f.save()).rejects.toThrow('late scope expiry')
      expect(f.view.hasUnconfirmedSaveFor(['K1'])).toBe(true)
      expired = false
      expect(f.view.abandonUnconfirmedSave()).toBe(false)
      expect((await f.save()).success).toBe(true)
      expect(f.submit).toHaveBeenCalledTimes(1)
      expect(f.verify).not.toHaveBeenCalled()
      await f.view.refresh()
      expect(f.view.rows).toMatchObject([{rowid: 'K1', ServerName: 'original'}])
    } finally {f.dataSet.destroy()}
  })

  it('isolates original command input from mutations by submit and every verification attempt', async () => {
    const f = setup({submit: async row => {row['rowid'] = 'mutated'; row['ServerName'] = 'mutated'; throw new TransportFailure('lost')},
      verify: async row => {row['rowid'] = 'mutated-again'; throw new TransportFailure('still unknown')},
    })
    try {
      await addInput(f.view, {ServerName: 'original'})
      await expect(f.save()).rejects.toThrow('lost')
      await expect(f.save()).rejects.toThrow('still unknown')
      f.verify.mockImplementation(async row => {
        expect(row).toMatchObject({rowid: 'K1', ServerName: 'original'})
        return {...row}
      })
      expect((await f.save()).success).toBe(true)
      expect(f.submit).toHaveBeenCalledTimes(1)
    } finally {f.dataSet.destroy()}
  })

  it('reuses one immutable requestKey/requestDigest proof after an unknown command response',async()=>{
    const submitProofs:unknown[]=[],verifyProofs:unknown[]=[]
    const f=setup({
      submit:async(row,proof)=>{submitProofs.push(proof);row['ServerName']='submit mutation';throw new TransportFailure('lost')},
      verify:async(row,proof)=>{verifyProofs.push(proof);return {...row,ServerName:'confirmed'}},
    })
    try{
      await addInput(f.view,{ServerName:'original',Password:'secret'})
      await expect(f.save()).rejects.toThrow('lost')
      await expect(f.save()).resolves.toMatchObject({success:true})
      const submitted=submitProofs[0],verified=verifyProofs[0]
      expect(submitted).toMatchObject({requestKey:'K1',requestDigest:expect.stringMatching(/^[0-9a-f]{64}$/)})
      expect(Object.isFrozen(submitted)).toBe(true)
      expect(verified).toBe(submitted)
      expect(f.verify.mock.calls[0]?.[0]).toMatchObject({rowid:'K1',ServerName:'original',Password:'secret'})
    }finally{f.dataSet.destroy()}
  })

  it('creates a different proof when an explicitly rejected input is edited before resubmit',async()=>{
    const f=setup({submit:async row=>({...row})})
    try{
      await addInput(f.view,{ServerName:'first'})
      f.submit.mockRejectedValueOnce(new Error('definite rejection'))
      await expect(f.save()).rejects.toThrow('definite rejection')
      f.view.updateEditingValue('K1','ServerName','second')
      await expect(f.save()).resolves.toMatchObject({success:true})
      const first=f.submit.mock.calls[0]?.[1],second=f.submit.mock.calls[1]?.[1]
      expect(first?.requestKey).toBe('K1');expect(second?.requestKey).toBe('K1')
      expect(second?.requestDigest).not.toBe(first?.requestDigest)
    }finally{f.dataSet.destroy()}
  })

  it('retains an independent confirmed receipt instead of sharing nested adapter state', async () => {
    const receipt = {rowid: 'K1', ServerName: {value: 'confirmed'}}
    const f = setup({retainConfirmedOnRefresh: true, submit: async () => receipt})
    try {
      await addInput(f.view, {ServerName: 'original'})
      await f.save()
      receipt.ServerName.value = 'changed outside'
      await f.view.refresh()
      expect(f.view.rows[0]?.['ServerName']).toEqual({value: 'confirmed'})
    } finally {f.dataSet.destroy()}
  })

  it('retains the original command when its scope expires while a receipt is in flight', async () => {
    let invalidate = () => {}
    const f = setup({retainConfirmedOnRefresh: true,
      submit: async row => {invalidate(); return {...row}},
      verify: async row => ({...row, ServerName: 'confirmed'}),
    })
    try {
      await addInput(f.view, {ServerName: 'original'})
      invalidate = () => {f.guard.mockImplementation(() => {throw new Error('scope expired')})}
      await expect(f.save()).rejects.toThrow('scope expired')
      expect(f.view.hasUnconfirmedSaveFor(['K1'])).toBe(true)
      f.guard.mockReset()
      expect((await f.save()).success).toBe(true)
      expect(f.submit).toHaveBeenCalledTimes(1)
      expect(f.verify).toHaveBeenCalledTimes(1)
      await f.view.refresh()
      expect(f.view.rows).toMatchObject([{rowid: 'K1', ServerName: 'confirmed'}])
    } finally {f.dataSet.destroy()}
  })

  it.each([undefined, 'K2'])('keeps a dispatched command unknown after an invalid receipt key %s', async key => {
    const f = setup({retainConfirmedOnRefresh: true,
      submit: async () => key === undefined ? {} : {rowid: key},
      verify: async row => ({rowid: row['rowid'], ServerName: 'confirmed'}),
    })
    try {
      await addInput(f.view, {ServerName: 'original'})
      await expect(f.save()).rejects.toThrow('DATA_SET_COMMAND_RECEIPT_IDENTITY')
      expect(f.view.hasUnconfirmedSaveFor(['K1'])).toBe(true)
      expect(f.view.rows.some(row => row['rowid'] === 'K2')).toBe(false)
      expect((await f.save()).success).toBe(true)
      expect(f.submit).toHaveBeenCalledTimes(1)
      expect(f.verify).toHaveBeenCalledTimes(1)
      expect(f.verify.mock.calls[0]?.[0]).toMatchObject({rowid: 'K1', ServerName: 'original'})
      await f.view.refresh()
      expect(f.view.rows).toMatchObject([{rowid: 'K1', ServerName: 'confirmed'}])
    } finally {f.dataSet.destroy()}
  })

  it.each([undefined, 'K2'])('preserves the original unknown capture after invalid verification key %s', async key => {
    const f = setup({retainConfirmedOnRefresh: true, submit: async () => {throw new TransportFailure('lost')},
      verify: async () => key === undefined ? {} : {rowid: key},
    })
    try {
      await addInput(f.view, {ServerName: 'original'})
      await expect(f.save()).rejects.toThrow('lost')
      await expect(f.save()).rejects.toThrow('DATA_SET_COMMAND_RECEIPT_IDENTITY')
      expect(f.view.hasUnconfirmedSaveFor(['K1'])).toBe(true)
      f.verify.mockResolvedValue({rowid: 'K1', ServerName: 'confirmed'})
      expect((await f.save()).success).toBe(true)
      expect(f.submit).toHaveBeenCalledTimes(1)
      expect(f.verify).toHaveBeenCalledTimes(2)
      await f.view.refresh()
      expect(f.view.rows).toMatchObject([{rowid: 'K1', ServerName: 'confirmed'}])
    } finally {f.dataSet.destroy()}
  })

  it('retains an acknowledged readonly receipt across refresh without submitting again when requested',async()=>{
    const f=setup({retainConfirmedOnRefresh:true});await addInput(f.view,{ServerName:'allocated-code'});await f.save();await f.view.refresh()
    expect(f.view.rows).toHaveLength(1);expect(f.view.rows[0]).toMatchObject({rowid:'K1',ServerName:'allocated-code'});expect(f.view.fieldAccess(f.view.rows[0]!,'ServerName').write).toBe('denied')
    await f.save();expect(f.submit).toHaveBeenCalledTimes(1);expect(f.verify).not.toHaveBeenCalled();expect(f.view.hasEditingChanges()).toBe(false)
    f.dataSet.destroy()
  })
  it('keeps explicit reset-on-refresh semantics for commands without retained receipts',async()=>{
    const f=setup();await addInput(f.view,{ServerName:'one-run'});await f.save();await f.view.refresh();expect(f.view.rows).toEqual([]);expect(f.submit).toHaveBeenCalledTimes(1);f.dataSet.destroy()
  })
  it('captures a readonly independent input after generating its local command id',async()=>{
    const capture=vi.fn((row:Readonly<DataRow>)=>{expect(row['rowid']).toBe('K1');expect(Reflect.set(row,'ServerName','changed')).toBe(false)})
    const {view,submit}=setup({onPrepareInput:capture})
    const row=await addInput(view,{ServerName:'S'})
    expect(capture).toHaveBeenCalledOnce();expect(row['ServerName']).toBe('S');expect(submit).not.toHaveBeenCalled()
  })
  it('rejects preparation before accepting any row or dispatching a command',async()=>{
    const {view,submit}=setup({onPrepareInput:()=>{throw Error('invalid intent')}});await view.refresh()
    await expect(view.addRow({ServerName:'S'})).rejects.toThrow('invalid intent')
    expect(view.rows).toEqual([]);expect(view.dirtyTracking.hasPendingChanges()).toBe(false);expect(submit).not.toHaveBeenCalled()
  })
  it('rejects asynchronous preparation instead of accepting a late capture',async()=>{
    const {view,submit}=setup({onPrepareInput:async()=>undefined});await view.refresh()
    await expect(view.addRow({ServerName:'S'})).rejects.toThrow('DATA_SET_COMMAND_PREPARE_SYNC')
    expect(view.rows).toEqual([]);expect(submit).not.toHaveBeenCalled()
  })
  it('checks the original lifecycle guard again after preparation',async()=>{
    let invalidate=()=>undefined
    const f=setup({onPrepareInput:()=>invalidate()});await f.view.refresh()
    invalidate=()=>{f.guard.mockImplementation(()=>{throw Error('expired scope')})}
    await expect(f.view.addRow({ServerName:'S'})).rejects.toThrow('expired scope');expect(f.view.rows).toEqual([])
  })
  it('submits one added input row and accepts the command receipt', async () => {
    const {view, submit, guard, save} = setup()
    await view.refresh()
    expect(view.rows).toEqual([])
    expect(view.addActionState()).toBe('enabled')
    const row = await addInput(view, {ServerName: 'S', Password: 'p'})
    expect(row['rowid']).toBe('K1')
    expect(view.fieldAccess(row, 'ServerName')).toMatchObject({write: 'allowed', component: 'editable'})
    expect(view.fieldAccess(row, 'Password').write).toBe('allowed')
    expect(view.fieldAccess(row, 'note').write).toBe('denied')

    const result = await save()
    expect(result.success).toBe(true)
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit.mock.calls[0]?.[0]).toMatchObject({rowid: 'K1', ServerName: 'S', Password: 'p'})
    expect(guard).toHaveBeenCalled()
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
    const accepted = view.rows[0]!
    expect(accepted['rowid']).toBe('K1')
    expect(view.fieldAccess(accepted, 'ServerName').write).toBe('denied')
  })

  it('keeps the input row when the command is definitely rejected', async () => {
    const {view, submit, save} = setup({submit: async () => { throw new Error('连接失败') }})
    await addInput(view, {ServerName: 'S'})
    await expect(save()).rejects.toThrow('连接失败')
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(view.dirtyTracking.hasPendingChanges()).toBe(true)
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('verifies an unconfirmed submit on the next save without replaying it', async () => {
    const {view, submit, verify, save} = setup({
      submit: async () => { throw new TransportFailure('timeout') },
      verify: async row => ({rowid: row['rowid'], ServerName: 'S'}),
    })
    await addInput(view, {ServerName: 'S'})
    await expect(save()).rejects.toThrow('timeout')
    expect(view.hasUnconfirmedSave).toBe(true)

    const result = await save()
    expect(result.success).toBe(true)
    expect(submit).toHaveBeenCalledTimes(1)
    expect(verify).toHaveBeenCalledTimes(1)
    expect(verify.mock.calls[0]?.[0]).toMatchObject({rowid: 'K1'})
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
  })

  it('reports a verified non-applied command and allows an explicit resubmit', async () => {
    let attempt = 0
    const {view, submit, verify, save} = setup({
      submit: async row => {
        attempt += 1
        if (attempt === 1) throw new TransportFailure('network')
        return {rowid: row['rowid'], ServerName: row['ServerName']}
      },
    })
    await addInput(view, {ServerName: 'S'})
    await expect(save()).rejects.toThrow('network')
    await expect(save()).rejects.toThrow('DATA_SET_COMMAND_NOT_APPLIED')
    expect(verify).toHaveBeenCalledTimes(1)
    expect(view.hasUnconfirmedSave).toBe(false)
    expect(view.dirtyTracking.hasPendingChanges()).toBe(true)

    expect((await save()).success).toBe(true)
    expect(submit).toHaveBeenCalledTimes(2)
  })

  it('reports source-proven not-applied through structured DataSet recovery without resubmitting',async()=>{
    const f=setup({submit:async()=>{throw new TransportFailure('lost')}})
    try{
      await addInput(f.view,{ServerName:'S'})
      await expect(f.save()).rejects.toThrow('lost')
      expect(f.dataSet.saveJournal).toMatchObject({currentRecoverableAction:'verify-original-receipt',
        views:[{tableName:'Register',resourceType:'command',owner:'command',state:'unknown'}]})
      expect(await f.dataSet.verifySaveJournal()).toMatchObject({currentRecoverableAction:'discard-not-applied',
        views:[{tableName:'Register',state:'not-applied'}]})
      expect(f.dataSet.saveJournal.currentRecoverableAction).toBe('discard-not-applied')
      expect(f.submit).toHaveBeenCalledOnce();expect(f.verify).toHaveBeenCalledOnce()
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(true)
    }finally{f.dataSet.destroy()}
  })

  it('rejects submitting more than one command row at once', async () => {
    const {view, submit, save} = setup()
    await addInput(view, {ServerName: 'A'})
    await view.addRow({ServerName: 'B'})
    await expect(save()).rejects.toThrow('DATA_SET_COMMAND_SINGLE_ROW')
    expect(submit).not.toHaveBeenCalled()
  })
  it('preserves an unconfirmable original command when abandonment is disabled',async()=>{
    const f=setup({allowAbandonUnconfirmed:false,submit:async()=>{throw new TransportFailure('lost')},verify:async()=>{throw new TransportFailure('still unknown')}})
    const row=await addInput(f.view,{ServerName:'S'})
    await expect(f.save()).rejects.toThrow('lost')
    expect(f.view.abandonUnconfirmedSave()).toBe(false)
    await expect(f.view.discardAndReload()).rejects.toThrow()
    expect(f.view.hasUnconfirmedSaveFor([String(row['rowid'])])).toBe(true)
    expect(f.view.dirtyTracking.pendingCreateIds.has(String(row['rowid']))).toBe(true)
    await expect(f.save()).rejects.toThrow('still unknown')
    expect(f.submit).toHaveBeenCalledTimes(1);expect(f.verify).toHaveBeenCalledTimes(1)
  })
  it('retains explicit abandonment for resources that provide that recovery contract',async()=>{
    const f=setup({submit:async()=>{throw new TransportFailure('lost')}})
    await addInput(f.view,{ServerName:'S'});await expect(f.save()).rejects.toThrow('lost')
    expect(f.view.abandonUnconfirmedSave()).toBe(true);expect(f.view.hasUnconfirmedSave).toBe(false)
    expect(f.submit).toHaveBeenCalledTimes(1)
  })

})
