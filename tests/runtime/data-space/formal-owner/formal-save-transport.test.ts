import type { RequestConfig } from '@spark-appworks/spark-utils'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import { describe, expect, it, vi } from 'vitest'
import { DataSpaceFixtureHttpClient, activeApi, connectedScenario, connectedView } from './runtime-api.fixture'

const savePath = '/api/DataOperation/BatchTableOperateRequestByCRUD'

describe('formal database save transport ownership', () => {
  it.each([true, false])('protects the original attempt of a released instance (already sent=%s)', async sent => {
    const http = new DataSpaceFixtureHttpClient()
    const items = ['ROW-1', 'ROW-2'].map(rowid => ({
      rowid, salary: 100, lingma_sys_key: `proof-${rowid}`, lingma_sys_params: {r: ['salary'], e: ['salary'], d: true},
    }))
    http.result = {primaryKeyField: 'rowid', data: {Items: items, Count: items.length}}
    const first = connectedView(http), second = connectedView(http, false)
    let release = () => {}
    try {
      second.view.bindQueryExecutor(first.executor)
      await first.view.loadFromServer()
      await second.view.loadFromServer()
      first.view.updateEditingValue('ROW-1', 'salary', 120)
      second.view.updateEditingValue(sent ? 'ROW-1' : 'ROW-2', 'salary', 130)
      http.saveGate = new Promise<void>(resolve => {release = resolve})
      const started = new Promise<void>(resolve => {http.saveStarted = resolve})
      http.saveError = new Error('original response lost')
      const original = first.ds.saveChanges().catch(error => error)
      await started
      const queued = second.ds.saveChanges().catch(error => error)
      await vi.waitFor(() => expect(second.view.mutating).toBe(true))
      if (sent) first.ds.destroy()
      else second.ds.destroy()
      release()
      await original
      const failure = await queued
      expect(http.saveRequests).toHaveLength(1)
      expect(failure).toBeInstanceOf(Error)
      expect(failure).toMatchObject({message: expect.stringContaining(sent ? 'SPARK_SAVE_OTHER_RECEIPT_PENDING' : 'DATA_VIEW_SAVE_STALE')})
    } finally {
      release()
      first.ds.destroy()
      second.ds.destroy()
    }
  })

  it('keeps both staged records editable when same-domain automatic renewal rejects before batch transport', async () => {
    const http = new DataSpaceFixtureHttpClient()
    const {api, ds, view, second} = connectedScenario(http)
    try {
      await view.loadFromServer()
      await second.loadFromServer()
      await view.editRowById('ROW-1', {salary: 120})
      await second.editRowById('ROW-1', {salary: 220})
      const session = api.session.get()
      if (!session) throw new Error('fixture session missing')
      api.session.save({...session, accessExpiresAt: 0})
      http.refreshResult = null

      await expect(ds.saveChanges()).rejects.toThrow('刷新 Result 不是对象')

      expect(http.saveRequests).toHaveLength(0)
      expect(http.queryRequests).toHaveLength(2)
      expect(ds.saveJournal.views).toMatchObject([
        {tableName: 'Payroll', ids: ['ROW-1'], state: 'not-applied'},
        {tableName: 'Bonus', ids: ['ROW-1'], state: 'not-applied'},
      ])
      expect(view.hasUnconfirmedSave).toBe(false)
      expect(second.hasUnconfirmedSave).toBe(false)
      expect(view.dirtyTracking.hasPendingChanges('ROW-1')).toBe(true)
      expect(second.dirtyTracking.hasPendingChanges('ROW-1')).toBe(true)
      await ds.verifySaveJournal()
      expect(http.saveRequests).toHaveLength(0)
      expect(http.queryRequests).toHaveLength(2)

      api.session.save(session)
      await expect(ds.saveChanges()).resolves.toMatchObject({success: true, data: {savedCount: 2}})
      expect(http.saveRequests).toHaveLength(1)
      expect(view.rows[0]?.['salary']).toBe(120)
      expect(second.rows[0]?.['salary']).toBe(220)
    } finally {
      ds.destroy()
    }
  })

  it('remains unknown after the adapter enters the original write and only reads its receipt', async () => {
    const http = new DataSpaceFixtureHttpClient()
    const {ds, view} = connectedView(http)
    try {
      await view.loadFromServer()
      await view.editRowById('ROW-1', {salary: 120})
      http.saveError = new Error('lost after the original write entered transport')
      await expect(ds.saveChanges()).rejects.toThrow('lost after the original write entered transport')
      expect(http.saveRequests).toHaveLength(1)
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(ds.saveJournal.views).toMatchObject([{ids: ['ROW-1'], state: 'unknown'}])
      http.saveError = undefined
      http.result = {primaryKeyField: 'rowid', data: {Count: 1, Items: [
        {rowid: 'ROW-1', salary: 120, lingma_sys_key: 'NEW-ROW-PROOF', lingma_sys_params: {e: ['salary']}},
      ]}}

      await expect(ds.verifySaveJournal()).resolves.toMatchObject({completed: true})
      expect(view.rows[0]?.['salary']).toBe(120)
      expect(http.queryRequests).toHaveLength(2)
      expect(JSON.stringify(http.queryRequests[1]?.data)).toContain('ROW-1')
      expect(http.saveRequests).toHaveLength(1)
    } finally {
      ds.destroy()
    }
  })

  it('rechecks DataTable owner scope while HTTP is preparing the original write', async () => {
    const http = new DataSpaceFixtureHttpClient()
    const {ds, view} = connectedView(http, false)
    let token = 'page-owner-1'
    const owner = new DataSpaceRuntimeApi({http, readScope: () => ({token, headers: {'X-AppId': 'APP-A'}})})
    view.bindQueryExecutor(owner)
    const remove = http.interceptors.request.use({onRequest: config => {
      if (config.url === savePath) token = 'page-owner-2'
      return config
    }})
    try {
      await view.loadFromServer()
      await view.editRowById('ROW-1', {salary: 120})
      await expect(ds.saveChanges()).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')

      expect(http.saveRequests).toHaveLength(0)
      expect(view.hasUnconfirmedSave).toBe(false)
      expect(ds.saveJournal.views).toMatchObject([{ids: ['ROW-1'], state: 'not-applied'}])
      expect(view.dirtyTracking.hasPendingChanges('ROW-1')).toBe(true)
    } finally {
      remove()
      ds.destroy()
    }
  })

  it('keeps a cancellation at the final transport boundary outside the original-receipt flow', async () => {
    const http = new DataSpaceFixtureHttpClient(), owner = activeApi(http).dataSpace.runtime
    const identity = {scenarioId: 'FORM-1', metaName: 'Payroll'}
    const context = await owner.query(identity, {fields: ['rowid', 'salary']})
    const original = {changes: [{identity, context, changes: {changed: [{rowid: 'ROW-1', salary: 120}]}}]}
    const abort = new AbortController()
    const remove = http.interceptors.request.use({beforeDispatch: config => {
      if (config.url === savePath) abort.abort(new Error('original write cancelled before transport'))
    }})
    try {
      await expect(owner.save({...original, signal: abort.signal})).rejects.toThrow('original write cancelled before transport')
      expect(http.saveRequests).toHaveLength(0)
      expect(owner.hasUnconfirmedSave(context)).toBe(false)
    } finally {remove()}
    const receipts = await owner.save(original)
    expect(receipts[0]?.changed).toMatchObject([{rowid: 'ROW-1', salary: 120}])
    expect(http.saveRequests).toHaveLength(1)
  })

  it('stops the entire write when one original model context expires during transport preparation', async () => {
    const http = new DataSpaceFixtureHttpClient(), owner = activeApi(http).dataSpace.runtime
    const payroll = {scenarioId: 'FORM-1', metaName: 'Payroll'}, bonus = {scenarioId: 'FORM-1', metaName: 'Bonus'}
    const first = await owner.query(payroll, {fields: ['rowid', 'salary']})
    const second = await owner.query(bonus, {fields: ['rowid', 'salary']})
    const remove = http.interceptors.request.use({beforeDispatch: config => {
      if (config.url === savePath) second.invalidate()
    }})
    try {
      await expect(owner.save({changes: [
        {identity: payroll, context: first, changes: {changed: [{rowid: 'ROW-1', salary: 120}]}},
        {identity: bonus, context: second, changes: {changed: [{rowid: 'ROW-1', salary: 220}]}},
      ]})).rejects.toThrow('SPARK_QUERY_CONTEXT_STALE')
      expect(http.saveRequests).toHaveLength(0)
      expect([owner.hasUnconfirmedSave(first), owner.hasUnconfirmedSave(second)]).toEqual([false, false])
    } finally {remove()}
  })

  it.each([false, true])('keeps an unobserved failure unknown (adapter entered: %s)', async dispatched => {
    const http = new DataSpaceFixtureHttpClient(), {ds, view} = connectedView(http)
    const send = http.request.bind(http)
    vi.spyOn(http, 'request').mockImplementation(function sendWithoutObservation<T>(config: RequestConfig): Promise<T> {
      if (config.url !== savePath) return send<T>(config)
      const {onTransportAttempt: _observe, ...original} = config
      return dispatched ? send<T>(original) : Promise.reject(new Error('unobserved client failure'))
    })
    http.saveError = new Error('unobserved client failure')
    try {
      await view.loadFromServer()
      await view.editRowById('ROW-1', {salary: 120})
      await expect(ds.saveChanges()).rejects.toThrow('未取得可确认的保存响应: unobserved client failure')
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(ds.saveJournal.views).toMatchObject([{ids: ['ROW-1'], state: 'unknown'}])
      expect(http.saveRequests).toHaveLength(dispatched ? 1 : 0)
    } finally {ds.destroy()}
  })
})
