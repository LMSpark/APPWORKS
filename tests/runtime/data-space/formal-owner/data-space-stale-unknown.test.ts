import {describe, expect, it} from 'vitest'
import {activeApi, connectedView, DataSpaceFixtureHttpClient} from './runtime-api.fixture'

function gate() {
  let release = (): void => {}
  const pending = new Promise<void>(resolve => {release = resolve})
  return {pending, release}
}

async function captureUnknown() {
  const http = new DataSpaceFixtureHttpClient()
  const {ds, view, api, executeQuery} = connectedView(http)
  await view.loadFromServer()
  const context = await executeQuery.mock.results[0]?.value
  if (!context) throw Error('Original query context missing')
  const input = view.queryContext
  view.updateEditingValue('ROW-1', 'salary', 120)
  const save = gate(), started = gate()
  http.saveGate = save.pending
  http.saveStarted = started.release
  http.saveError = new Error('original response lost')
  const writing = Promise.allSettled([ds.saveRecord(view, 'ROW-1')])
  try {
    await Promise.race([started.pending, writing.then(() => {throw Error('Expected original write to reach the owner')})])
    view.updateEditingValue('ROW-1', 'salary', 150)
    view.queryContext = {...input, target: 'successor'}
    save.release()
    const [outcome] = await writing
    expect(outcome?.status).toBe('rejected')
    expect(view.hasUnconfirmedSaveFor(['ROW-1'])).toBe(true)
    const batchId = ds.saveJournal.batchId
    if (!batchId) throw Error('Original batch missing')
    http.saveGate = undefined
    http.saveError = undefined
    const verify = () => ds.verifySaveJournalAndRead({batchId, receiptViews: [view], readbackViews: []})
    return {http, ds, view, input, verify, api, context}
  } catch (error) {
    save.release()
    await writing
    ds.destroy()
    throw error
  }
}

function resultAt(salary: number) {
  return {primaryKeyField: 'rowid', data: {Count: 1, Items: [{rowid: 'ROW-1', salary,
    lingma_sys_key: 'CURRENT', lingma_sys_params: {r: ['salary'], e: ['salary']}}]}}
}

describe('read-only evidence for the original unknown database request', () => {
  it.each([120, 130])('reads only the original key and does not settle the request from a row with salary %s', async salary => {
    const {http, ds, view, input, verify} = await captureUnknown()
    try {
      const before = http.queryRequests.length
      const blocked = await verify()
      expect(blocked.settlement).toBe('unknown')
      expect(http.queryRequests).toHaveLength(before)
      view.queryContext = input
      http.result = resultAt(salary)
      const result = await verify()
      expect(result).toMatchObject({settlement: 'unknown', journal: {views: [{state: 'unknown'}]}})
      expect(result.verificationError?.message).toContain(salary === 120 ? '原请求终态' : '原提交字段')
      expect(http.queryRequests).toHaveLength(before + 1)
      expect(JSON.stringify(http.queryRequests.at(-1)?.data)).toContain('ROW-1')
      expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
      expect(view.hasUnconfirmedSaveFor(['ROW-1'])).toBe(true)
      expect(() => view.captureReadResult()).toThrow()
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it('cannot verify or write from another application even when the input matches', async () => {
    const {http, ds, view, input, verify, api} = await captureUnknown()
    try {
      view.queryContext = input
      api.application.save({application: {id: 'APP-B', code: 'B', name: 'B', description: '', enterpriseId: 'TENANT-1',
        enterpriseShortName: 'test', isDefault: false}, navigationRootId: 'ROOT-B'})
      const before = http.queryRequests.length
      expect((await verify()).settlement).toBe('unknown')
      expect(http.queryRequests).toHaveLength(before)
      expect(http.saveRequests).toHaveLength(1)
    } finally {ds.destroy()}
  })

  it.each(['query returns to original input', 'owner drops the original attempt'] as const)(
    'keeps the original journal unknown when the %s during recovery', async change => {
      const {http, ds, view, input, verify, api, context} = await captureUnknown()
      view.queryContext = input
      http.result = resultAt(120)
      const read = gate(), started = gate()
      http.queryGate = read.pending
      http.queryStarted = started.release
      const reading = verify()
      try {
        await Promise.race([started.pending, reading.then(() => {throw Error('Expected original read to reach the owner')})])
        if (change === 'owner drops the original attempt') api.dataSpace.runtime.abandonUnconfirmedSave(context)
        else {
          view.queryContext = {...input, target: 'another'}
          view.queryContext = input
        }
        read.release()
        const result = await reading
        expect(result).toMatchObject({settlement: 'unknown', journal: {views: [{state: 'unknown'}]}})
        expect(result.verificationError?.message).toContain('已失效')
        expect(view.getEditingPatch('ROW-1')).toEqual({salary: 150})
        expect(view.hasUnconfirmedSaveFor(['ROW-1'])).toBe(true)
        const queryCount = http.queryRequests.length
        if (change === 'owner drops the original attempt') {
          expect((await verify()).settlement).toBe('unknown')
          expect(http.queryRequests).toHaveLength(queryCount)
        }
        expect(http.saveRequests).toHaveLength(1)
      } finally {read.release(); await reading; ds.destroy()}
    })

  it.each(['verifyPendingSave', 'save'] as const)('does not let a queued %s become a write after the original attempt disappears', async method => {
    const http = new DataSpaceFixtureHttpClient(), runtime = activeApi(http).dataSpace.runtime
    const identity = {scenarioId: 'FORM-1', metaName: 'Payroll'}
    const context = await runtime.query(identity)
    const command = {changes: [{identity, context, changes: {changed: [{rowid: 'ROW-1', salary: 120}]}}]}
    http.saveError = new Error('original response lost')
    await expect(runtime.save(command)).rejects.toThrow('original response lost')
    http.saveError = undefined
    const read = gate(), started = gate()
    http.queryGate = read.pending
    http.queryStarted = started.release
    const scheduledRead = runtime.query(identity)
    try {
      await Promise.race([started.pending, scheduledRead.then(() => {throw Error('Expected read to hold the queue')})])
      const before = http.queryRequests.length
      const retry = expect(runtime[method](command)).rejects.toThrow('原待核验批次已失效')
      runtime.abandonUnconfirmedSave(context)
      read.release()
      await retry
      expect(http.queryRequests).toHaveLength(before)
      expect(http.saveRequests).toHaveLength(1)
    } finally {read.release(); await scheduledRead}
  })
})
