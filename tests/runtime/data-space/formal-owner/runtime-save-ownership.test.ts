import { describe, expect, it } from 'vitest'
import { DataSpaceFixtureHttpClient, activeApi } from './runtime-api.fixture'

describe('DataSpace original query ownership during save and recovery', () => {
  const identity = { scenarioId: 'FORM-1', metaName: 'Payroll' }

  it.each([false, 'false', 1])('blocks a forged delete before dispatch when original d is %s', async d => {
    const http = new DataSpaceFixtureHttpClient()
    const {runtime} = activeApi(http).dataSpace
    http.queryResults.push({...http.result as Record<string, unknown>, data: {Items: [{rowid: 'ROW-1', salary: 120,
      lingma_sys_key: 'ROW-KEY', lingma_sys_params: {e: ['salary'], d}}], Count: 1}})
    const context = await runtime.query(identity)
    const deleted = [{rowid: 'ROW-1', lingma_sys_params: {d: true}}]
    await expect(runtime.save({changes: [{identity, context, changes: {deleted}}]})).rejects.toThrow('SPARK_DELETE_DENIED')
    expect(http.saveRequests).toHaveLength(0)
    expect(runtime.hasUnconfirmedSave(context)).toBe(false)
  })

  it('keeps each pending target on its own original query even for the same model', async () => {
    const http = new DataSpaceFixtureHttpClient()
    const {runtime} = activeApi(http).dataSpace
    const first = await runtime.query(identity)
    const second = await runtime.query(identity)
    expect(first).not.toBe(second)
    const changes = [first, second].map((context, index) => ({
      identity, context, changes: {added: [{rowid: `NEW-${index}`, salary: 110 + index}]},
    }))
    http.saveError = new Error('socket closed')
    await expect(runtime.save({changes})).rejects.toThrow('socket closed')
    const reads = http.queryRequests.length
    const swapped = changes.map((change, index) => ({...change, context: index === 0 ? second : first}))
    await expect(runtime.verifyPendingSave({changes: swapped})).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
    expect(http.queryRequests).toHaveLength(reads)
    expect(http.saveRequests).toHaveLength(1)
    expect(runtime.hasUnconfirmedSave(first)).toBe(true)
    expect(runtime.hasUnconfirmedSave(second)).toBe(true)
  })

  it('retains both pending groups when two distinct keys came from one query', async () => {
    const http = new DataSpaceFixtureHttpClient()
    const {runtime} = activeApi(http).dataSpace
    const context = await runtime.query(identity)
    const changes = ['NEW-A', 'NEW-B'].map(rowid => ({identity, context, changes: {added: [{rowid, salary: 110}]}}))
    http.saveError = new Error('socket closed')
    await expect(runtime.save({changes})).rejects.toThrow('socket closed')
    const reads = http.queryRequests.length
    await expect(runtime.verifyPendingSave({changes})).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
    expect(http.queryRequests.length).toBeGreaterThan(reads)
    expect(http.saveRequests).toHaveLength(1)
    expect(runtime.hasUnconfirmedSave(context)).toBe(true)
    http.saveError = undefined
    const beforeRecovery = http.queryRequests.length
    for (const rowid of ['NEW-A', 'NEW-B']) {
      http.queryResults.push({...http.result as Record<string, unknown>, data: {Items: [{rowid, salary: 110,
        lingma_sys_key: rowid, lingma_sys_params: {r: [], e: ['salary'], h: [], m: [], d: true}}], Count: 1}})
    }
    await expect(runtime.save({changes})).resolves.toMatchObject([
      {added: [{rowid: 'NEW-A'}]}, {added: [{rowid: 'NEW-B'}]},
    ])
    expect(http.queryRequests).toHaveLength(beforeRecovery + 2)
    expect(http.saveRequests).toHaveLength(1)
    expect(runtime.hasUnconfirmedSave(context)).toBe(false)
  })

  it('verifies reordered fields against the original create without writing twice', async () => {
    const http = new DataSpaceFixtureHttpClient()
    const {runtime} = activeApi(http).dataSpace
    const context = await runtime.query(identity)
    const row = context.prepareNewRowWithIdentity({SysId: 'APP-A', prowid: '000000', name: '新模块'}, {field: 'rowid', value: 'ROOT-NEW'})
    const save = (input: typeof row) => runtime.save({changes: [{identity, context, changes: {added: [input]}}]})
    http.saveError = new Error('socket closed')
    await expect(save(row)).rejects.toThrow('socket closed')
    http.saveError = undefined
    http.queryResults.push({...http.result as Record<string, unknown>, data: {Items: [{...row,
      lingma_sys_key: 'NEW-ROW-KEY', lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}}], Count: 1}})
    await expect(save(Object.fromEntries(Object.entries(row).reverse()))).resolves.toMatchObject([{added: [{rowid: 'ROOT-NEW'}]}])
    expect(http.saveRequests).toHaveLength(1)
    expect(http.queryRequests).toHaveLength(2)
    expect(runtime.hasUnconfirmedSave(context)).toBe(false)
  })

  it('refuses a nonfinite replacement for a pending null before any recovery read', async () => {
    const http = new DataSpaceFixtureHttpClient()
    const {runtime} = activeApi(http).dataSpace
    const context = await runtime.query(identity)
    const save = (salary: number | null) => runtime.save({changes: [{identity, context, changes: {changed: [{rowid: 'ROW-1', salary}]}}]})
    http.saveError = new Error('socket closed')
    await expect(save(null)).rejects.toThrow('socket closed')
    await expect(save(NaN)).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
    expect(http.saveRequests).toHaveLength(1)
    expect(http.queryRequests).toHaveLength(1)
    expect(runtime.hasUnconfirmedSave(context)).toBe(true)
  })
})
