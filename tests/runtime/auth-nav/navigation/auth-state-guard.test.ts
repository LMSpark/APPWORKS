import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DataSet } from '@spark-appworks/spark-data'
import type { HttpResponse, RequestConfig } from '@spark-appworks/spark-utils'
import appConfig from '../../../../config/pages/application/project-blueprint/pagedata.json'
import { DataSpaceDesignApi, LowcodePersistedSessionError } from '@/platform-adapters/api'
import { restoreEnterpriseSessionAtStartup } from '@/services/tenant/enterprise-session-startup'
import { loadLowcodeRuntimeScenario } from '@/platform-adapters/data-space/runtime'
import { createPageFileResourceView } from '../../../../src/platform-adapters/page-delivery/page-tool-file-dataview'
import { enterLowcodeApplicationCatalog } from '../../../../src/platform-adapters/application-access/lowcode-application-entry'
import * as runtime from '../../../../src/platform-adapters/lowcode-http'
import { formalModels, MY } from '../../application/enterprise-app-auth/enterprise-app-auth.fixture'
import { installRepositoryScenarioTestFetch } from '../../../support/helpers/authenticated-lowcode-session'

const { hasLowcodeSession, lowcodeApi, readLowcodePrincipal } = runtime

describe('lowcode session guard', () => {
  beforeEach(() => {
    lowcodeApi.application.clear()
    lowcodeApi.session.clear()
  })
  afterEach(() => {
    sessionStorage.removeItem('startup-fixture-tab')
    localStorage.removeItem('spark_lowcode_session')
    vi.restoreAllMocks()
  })

  it('returns false when the persisted session is absent', () => {
    expect(hasLowcodeSession()).toBe(false)
  })

  it('ignores the old localStorage slot', () => {
    localStorage.setItem('spark_lowcode_session', '{malformed')
    expect(hasLowcodeSession()).toBe(false)
  })

  it('rejects malformed data in the actual sessionStorage slot outside startup', () => {
    sessionStorage.setItem('spark_lowcode_session', '{malformed')
    expect(() => hasLowcodeSession()).toThrow(LowcodePersistedSessionError)
    expect(sessionStorage.getItem('spark_lowcode_session')).toBe('{malformed')
  })

  it.each(['invalid JSON', 'missing identity'] as const)('clears only the current tab session and application at startup for %s', kind => {
    const session = sessionFixture()
    const raw = kind === 'invalid JSON' ? '{malformed' : JSON.stringify({...session, identity:{...session.identity, userId:undefined}})
    sessionStorage.setItem('spark_lowcode_session', raw)
    selectApplicationFixture('APP-A')
    sessionStorage.setItem('startup-fixture-tab', 'preserved')
    localStorage.setItem('spark_lowcode_session', 'unowned legacy value')
    expect(restoreEnterpriseSessionAtStartup(lowcodeApi)).toEqual({session:null, loginNotice:expect.stringContaining('请重新登录')})
    expect(lowcodeApi.session.get()).toBeNull()
    expect(lowcodeApi.application.get()).toBeNull()
    expect(sessionStorage.getItem('spark_lowcode_session')).toBeNull()
    expect(sessionStorage.getItem('spark_lowcode_application')).toBeNull()
    expect(sessionStorage.getItem('startup-fixture-tab')).toBe('preserved')
    expect(localStorage.getItem('spark_lowcode_session')).toBe('unowned legacy value')
    expect(restoreEnterpriseSessionAtStartup(lowcodeApi)).toEqual({session:null})
  })

  it.each([true,false])('preserves a structurally valid session when the refresh deadline is expired=%s', expired => {
    const fixture = {...sessionFixture(), accessExpiresAt:Date.now() - 1000,
      refreshExpiresAt:Date.now() + (expired ? -1000 : 120_000)}
    sessionStorage.setItem('spark_lowcode_session', JSON.stringify(fixture))
    selectApplicationFixture('APP-A')
    expect(restoreEnterpriseSessionAtStartup(lowcodeApi)).toEqual({session:expired ? null : fixture})
    expect(lowcodeApi.session.get()).toEqual(fixture)
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-A')
  })

  it('lets storage faults propagate while preserving the session and selected project', () => {
    const raw = JSON.stringify(sessionFixture())
    sessionStorage.setItem('spark_lowcode_session', raw)
    selectApplicationFixture('APP-A')
    const denied = new DOMException('Storage unavailable', 'SecurityError')
    const realGet = sessionStorage.getItem
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
      if (this === sessionStorage && key === 'spark_lowcode_session') throw denied
      return realGet.call(this, key)
    })
    expect(() => restoreEnterpriseSessionAtStartup(lowcodeApi)).toThrow(denied)
    expect(realGet.call(sessionStorage, 'spark_lowcode_session')).toBe(raw)
    expect(lowcodeApi.application.get()?.application.id).toBe('APP-A')
  })

  it('returns true only for a complete lowcode token and identity session', () => {
    lowcodeApi.session.save({
      accessToken: 'access',
      refreshToken: 'refresh',
      accessExpiresAt: Date.now() + 60_000,
      refreshExpiresAt: Date.now() + 120_000,
      identity: {
        userId: 'U1', account: 'demo', displayName: 'Demo', enterpriseId: 'E1',
        enterpriseShortName: 'ENT', role: 'USER', raw: {},
      },
      enterprise: {
        id: 'E1', name: 'Enterprise', code: '企业', shortName: 'ENT', shortCode: '企', raw: {},
      },
    })
    expect(hasLowcodeSession()).toBe(true)
  })

  it('exposes the login identity without a frontend role model', () => {
    lowcodeApi.session.save({
      accessToken: 'access',
      refreshToken: 'refresh',
      accessExpiresAt: Date.now() + 60_000,
      refreshExpiresAt: Date.now() + 120_000,
      identity: {
        userId: 'U1', account: 'demo', displayName: 'Demo', enterpriseId: 'E1',
        enterpriseShortName: 'ENT', role: 'SUPER_ADMIN', raw: {},
      },
      enterprise: {
        id: 'E1', name: 'Enterprise', code: '企业', shortName: 'ENT', shortCode: '企', raw: {},
      },
    })
    const principal = readLowcodePrincipal()
    expect(principal).toEqual({
      userId: 'U1', username: 'demo', displayName: 'Demo', enterpriseName: 'ENT', applicationId: null,
    })
    expect(Object.keys(runtime)).not.toContain('isLowcodePlatformAdministrator')
  })

  it('keeps role fields out of app and shell user contracts', () => {
    const root = resolve(__dirname, '../../../..')
    for (const file of ['src/platform-adapters/lowcode-http.ts', 'src/platform-adapters/page-delivery/runtime-read.ts', 'src/platform-adapters/page-delivery/file-transport.ts', 'src/platform-adapters/project/project-gateways.ts', 'src/platform-adapters/project/blueprint-record-tree.ts', 'src/platform-adapters/project/scoped-file-read.ts', 'src/platform-adapters/application-access/lowcode-navigation.ts', 'src/platform-adapters/application-access/lowcode-application-entry.ts', 'src/main.ts', 'packages/spark-app/src/types.ts',
      'packages/spark-app/src/app/bootstrap.ts']) {
      const source = readFileSync(resolve(root, file), 'utf8')
      expect(source, file).not.toMatch(/\broles\b|SUPER_ADMIN/)
    }
  })
})

const transport = vi.hoisted(() => vi.fn<(config: RequestConfig) => Promise<HttpResponse<unknown>>>())
vi.mock('@spark-appworks/spark-utils', async importOriginal => {
  const original = await importOriginal<typeof import('@spark-appworks/spark-utils')>()
  class FixtureRequest extends original.Request {
    protected override executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
      return transport(config)
    }
  }
  return { ...original, createRequest: (defaults?: Partial<RequestConfig>) => new FixtureRequest(defaults) }
})

function sessionFixture() {
  return {
    accessToken: 'fixture-access', refreshToken: 'fixture-refresh',
    accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
    identity: {
      userId: 'U1', account: 'fixture', displayName: 'Fixture', enterpriseId: 'E1',
      enterpriseShortName: 'ENT', role: null, raw: {},
    },
    enterprise: { id: 'E1', name: 'Enterprise', code: 'enterprise', shortName: 'ENT', shortCode: 'ent', raw: {} },
  }
}

function selectApplicationFixture(id: string): void {
  lowcodeApi.application.save({
    application: { id, code: id, name: id, description: '', enterpriseId: 'E1', enterpriseShortName: 'ENT', isDefault: false },
    navigationRootId: 'ROOT',
  })
}

function deferredFixture<T>() {
  let resolveValue: (value: T) => void = () => undefined
  const promise = new Promise<T>(resolve => { resolveValue = resolve })
  return { promise, resolve: resolveValue }
}

describe('authenticated catalog runtime application generation', () => {
  const command = { projectId: 'homepage', scenarioId: MY }
  const dataSets: DataSet[] = []
  const queryResponse = (label: string): HttpResponse<unknown> => ({
    status: 200, statusText: 'OK', headers: {}, data: { Code: 200, Result: {
      primaryKeyField: 'rowid',
      data: { Items: [{ rowid: 'S0', val: 'PENDING', txt: label, ordIdx: 0 }], Count: 1 },
    } },
  })

  async function openStatusView() {
    const dataSet = await loadLowcodeRuntimeScenario(command)
    dataSets.push(dataSet)
    const view = dataSet.getView('app_auth_status', 'default')
    if (view === undefined) throw new Error('status view missing from the registered scenario')
    return view
  }

  beforeEach(() => {
    transport.mockReset()
    lowcodeApi.application.clear()
    lowcodeApi.session.clear()
    lowcodeApi.session.save(sessionFixture())
    installRepositoryScenarioTestFetch()
    vi.spyOn(DataSpaceDesignApi.prototype, 'readSpaceDefinition')
      .mockImplementation(async input => ({ dataSpaceId: input.dataSpaceId, name: 'status fixture' }))
    vi.spyOn(DataSpaceDesignApi.prototype, 'readModelBatch')
      .mockImplementation(async input => formalModels(input.dataSpaceId))
    transport.mockImplementation(async config => {
      if (config.url !== '/api/DataOperation/GetData') throw new Error('unexpected catalog transport')
      expect(config.headers).toMatchObject({ 'x-FormKey': MY, Authorization: expect.stringMatching(/^Bearer /u) })
      expect(config.headers).not.toHaveProperty('X-AppId')
      return queryResponse('待审批')
    })
  })

  afterEach(() => {
    for (const dataSet of dataSets.splice(0)) dataSet.destroy()
    lowcodeApi.application.clear()
    lowcodeApi.session.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('rejects old queries before dispatch both in an application and on returning to the catalog', async () => {
    const previous = await openStatusView()
    expect(await previous.requestRefresh()).toMatchObject({ success: true })
    expect(previous.rows.map(row => row['txt'])).toEqual(['待审批'])
    transport.mockClear()

    selectApplicationFixture('APP-A')
    await expect(loadLowcodeRuntimeScenario(command)).rejects.toThrow('SPARK_EXECUTION_SCOPE_STALE')
    expect(await previous.requestRefresh()).toMatchObject({ success: false })
    enterLowcodeApplicationCatalog()
    expect(await previous.requestRefresh()).toMatchObject({ success: false })
    expect(transport).toHaveBeenCalledTimes(0)

    const reopened = await openStatusView()
    expect(reopened).not.toBe(previous)
    expect(await reopened.requestRefresh()).toMatchObject({ success: true })
    expect(reopened.rows.map(row => row['txt'])).toEqual(['待审批'])
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('rejects an already dispatched query after selecting and leaving an application', async () => {
    const view = await openStatusView()
    const dispatched = deferredFixture<void>()
    const response = deferredFixture<HttpResponse<unknown>>()
    transport.mockImplementationOnce(() => {
      dispatched.resolve()
      return response.promise
    })
    const reading = view.requestRefresh()
    await dispatched.promise
    selectApplicationFixture('APP-A')
    enterLowcodeApplicationCatalog()
    response.resolve(queryResponse('迟到结果'))

    expect(await reading).toMatchObject({ success: false })
    expect(view.rows).toHaveLength(0)
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('rejects a suspended assembly after selecting and leaving an application', async () => {
    const started = deferredFixture<void>()
    const metadata = deferredFixture<ReturnType<typeof formalModels>>()
    vi.spyOn(DataSpaceDesignApi.prototype, 'readModelBatch').mockImplementationOnce(() => {
      started.resolve()
      return metadata.promise
    })
    const assembly = openStatusView()
    const settled = assembly.then(() => ({accepted: true}), (reason: unknown) => ({accepted: false, reason}))
    await started.promise
    selectApplicationFixture('APP-A')
    enterLowcodeApplicationCatalog()
    metadata.resolve(formalModels(MY))

    expect(await settled).toMatchObject({
      accepted: false, reason: expect.objectContaining({message: expect.stringContaining('SPARK_EXECUTION_SCOPE_STALE')}),
    })
    expect(transport).toHaveBeenCalledTimes(0)
  })

  it('keeps a catalog view valid through renewal and invalidates it for a new login identity', async () => {
    const view = await openStatusView()
    const wire = pauseTransport()
    const renewed = lowcodeApi.platform.refreshSession()
    expect(await wire.started).toMatchObject({ url: '/api/LoginAuthority/refresh' })
    wire.refreshed()
    await renewed
    expect(await view.requestRefresh()).toMatchObject({ success: true })
    expect(transport).toHaveBeenLastCalledWith(expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer renewed-access' }),
    }))
    transport.mockClear()
    const session = sessionFixture()
    lowcodeApi.session.save({ ...session, identity: { ...session.identity, userId: 'U2' } })

    expect(await view.requestRefresh()).toMatchObject({ success: false })
    expect(transport).toHaveBeenCalledTimes(0)
  })

  it('drops a query waiting for renewal when an application is selected before transport', async () => {
    const view = await openStatusView()
    const session = lowcodeApi.session.get()
    if (session === null) throw new Error('missing fixture session')
    lowcodeApi.session.save({...session, accessExpiresAt: 0})
    const wire = pauseTransport()
    const reading = view.requestRefresh()
    expect(await wire.started).toMatchObject({url: '/api/LoginAuthority/refresh'})
    selectApplicationFixture('APP-A')
    enterLowcodeApplicationCatalog()
    wire.refreshed()

    expect(await reading).toMatchObject({success: false})
    expect(view.rows).toHaveLength(0)
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it.each(['before-save', 'during-renewal', 'after-dispatch'] as const)('does not replay a catalog save after a scope change (%s)', async stage => {
    const dataSet = await loadLowcodeRuntimeScenario(command)
    dataSets.push(dataSet)
    const view = dataSet.getView('enterprise_app_auth', 'default')
    if (view === undefined) throw new Error('application request view missing')
    const baseline = {id: 'REQ1', enterprise_id: 'E1', ent_shortname: 'ENT', app_id: 'APP-R', source_ent: 'OTHER',
      request_type: 'REQUEST', auth_status: 'PENDING', review_comment: '原说明'}
    transport.mockResolvedValueOnce({status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
      primaryKeyField: 'id', lingma_sys_key: 'table-proof', data: {Count: 1, Items: [{...baseline,
        lingma_sys_key: 'row-proof', lingma_sys_params: {r: [], e: ['review_comment'], h: [], m: [], d: false}}]},
    }}})
    view.queryContext = {enterpriseId: 'E1', entShortName: 'ENT'}
    expect(await view.requestRefresh()).toMatchObject({success: true})
    await view.editRowById('REQ1', {review_comment: '新说明'})
    transport.mockClear()
    const save = {views: [{tableName: 'enterprise_app_auth', viewId: 'default', ids: ['REQ1']}]}
    const leaveAndReturn = () => {
      selectApplicationFixture('APP-A')
      enterLowcodeApplicationCatalog()
    }

    if (stage === 'before-save') {
      leaveAndReturn()
      await expect(dataSet.saveChanges(save)).rejects.toThrow('SPARK_QUERY_CONTEXT_STALE')
      expect(view.hasUnconfirmedSave).toBe(false)
      expect(view.dirtyTracking.hasPendingChanges('REQ1')).toBe(true)
      expect(transport).toHaveBeenCalledTimes(0)
    } else if (stage === 'during-renewal') {
      const session = lowcodeApi.session.get()
      if (session === null) throw new Error('missing fixture session')
      lowcodeApi.session.save({...session, accessExpiresAt: 0})
      const wire = pauseTransport()
      const saving = dataSet.saveChanges(save).then(result => ({result}), (reason: unknown) => ({reason}))
      expect(await wire.started).toMatchObject({url: '/api/LoginAuthority/refresh'})
      leaveAndReturn()
      wire.refreshed()
      expect(await saving).toHaveProperty('reason')
      expect(transport.mock.calls.map(([config]) => config.url)).toEqual(['/api/LoginAuthority/refresh'])
      expect(dataSet.saveJournal.views).toMatchObject([{state: 'not-applied', ids: ['REQ1']}])
      expect(view.hasUnconfirmedSave).toBe(false)
      expect(view.dirtyTracking.hasPendingChanges('REQ1')).toBe(true)
      await dataSet.verifySaveJournal()
      expect(transport).toHaveBeenCalledOnce()
    } else {
      const wire = pauseTransport()
      const saving = dataSet.saveChanges(save).then(result => ({result}), (reason: unknown) => ({reason}))
      const dispatched = await wire.started
      expect(dispatched.url).toBe('/api/DataOperation/BatchTableOperateRequestByCRUD')
      expect(dispatched.headers).not.toHaveProperty('X-AppId')
      leaveAndReturn()
      wire.respond({Code: 200, Result: {maplistedit: [{enterprise_app_auth: [{...baseline, review_comment: '新说明'}]}]}})

      expect(await saving).toHaveProperty('reason')
      expect(view.hasUnconfirmedSave).toBe(true)
      expect(dataSet.saveJournal.views).toMatchObject([{state: 'unknown', ids: ['REQ1']}])
      expect(await dataSet.verifySaveJournal()).toMatchObject({views: [{state: 'unknown'}]})
      await expect(dataSet.saveChanges(save)).rejects.toThrow()
      expect(transport).toHaveBeenCalledTimes(1)
    }
  })
})

function pauseTransport() {
  let resolveStarted: (config: RequestConfig) => void = () => undefined
  let settleResponse: ((result: HttpResponse<unknown>) => void) | undefined
  let rejectResponse: ((error: Error) => void) | undefined
  const started = new Promise<RequestConfig>(resolve => { resolveStarted = resolve })
  transport.mockImplementationOnce(config => new Promise((resolve, reject) => {
    resolveStarted(config)
    settleResponse = resolve
    rejectResponse = reject
  }))
  return {
    started,
    respond(data: unknown) {
      settleResponse?.({status: 200, statusText: 'OK', headers: {}, data})
    },
    unauthorized(config: RequestConfig) {
      const wireConfig = { url: config.url, method: config.method, headers: config.headers }
      rejectResponse?.(Object.assign(new Error('fixture unauthorized'), {
        isAxiosError: true,
        config: wireConfig,
        response: { status: 401, data: { Code: 401, Message: 'fixture unauthorized', Result: null } },
      }))
    },
    refreshed() {
      settleResponse?.({
        status: 200, statusText: 'OK', headers: {},
        data: { Code: 200, Result: {
          token: 'renewed-access', refreshToken: 'renewed-refresh',
          expire: Date.now() + 60_000, refreshExpire: Date.now() + 120_000,
        } },
      })
    },
  }
}

describe('actual host request ownership', () => {
  beforeEach(() => {
    transport.mockReset()
    transport.mockRejectedValue(new Error('unexpected offline transport request'))
    lowcodeApi.session.clear()
    lowcodeApi.application.clear()
  })

  it.each(['login', 'logout', 'refresh'] as const)('does not dispatch superseded %s before a newer login', async operation => {
    lowcodeApi.session.save(sessionFixture())
    selectApplicationFixture('APP-A')
    transport.mockResolvedValue({
      status: 200, statusText: 'OK', headers: {}, data: { Code: 200, Result: {
        token: 'next-access', refreshToken: 'next-refresh',
        expire: Date.now() + 60_000, refreshExpire: Date.now() + 120_000,
        userinfo: { ROWID: 'U2', LoginName: 'next', EntId: 'E2', EntShortName: 'NEXT' },
        entinfo: { rowid: 'E2', ShortName: 'NEXT' },
      } },
    })
    const credentials = {enterpriseName: 'NEXT', account: 'next', password: 'fixture-password'}
    const previous = operation === 'login'
      ? lowcodeApi.platform.login({ ...credentials, account: 'previous' })
      : operation === 'logout' ? lowcodeApi.platform.logout() : lowcodeApi.platform.refreshSession()
    const previousSettlement = previous.then(() => 'resolved', () => 'rejected')
    const next = await lowcodeApi.platform.login(credentials)

    expect(transport.mock.calls.map(([config]) => ({ url: config.url, data: config.data }))).toEqual([
      { url: '/api/LoginAuthority/UserLoginByEnt', data: { strUser: 'next', strPwd: 'fixture-password', entName: 'NEXT' } },
    ])
    expect(await previousSettlement).toBe('rejected')
    expect(lowcodeApi.session.get()).toBe(next)
    expect(next.identity.userId).toBe('U2')
    expect(lowcodeApi.application.get()).toBeNull()
  })

  it.each(['current', 'new-login', 'renewed', 'new-app', 'public', 'logout', 'current-logout', 'refresh', 'current-refresh'] as const)('settles unauthorized response for %s',async mode=>{
    const session = sessionFixture()
    lowcodeApi.session.save(session)
    selectApplicationFixture('APP-A')
    const wire = pauseTransport()
    const task = mode === 'logout' || mode === 'current-logout'
      ? lowcodeApi.platform.logout()
      : mode === 'refresh' || mode === 'current-refresh'
        ? lowcodeApi.platform.refreshSession()
        : runtime.lowcodeHttp.get('/api/fixture', undefined, mode === 'public'
          ? { meta: { lowcodeSkipAuth: true } }
          : { headers: lowcodeApi.readRequestScope().headers })
    const settled = task.then(() => null, (error: unknown) => error)
    const config = await wire.started
    if (mode === 'new-login' || mode === 'logout' || mode === 'refresh') {
      lowcodeApi.session.save({ ...sessionFixture(), accessToken: 'another-login' })
    }
    if (mode === 'renewed') lowcodeApi.session.save({ ...session, accessToken: 'renewed-access' })
    if (mode === 'new-app') selectApplicationFixture('APP-B')
    const current = lowcodeApi.session.get()
    const application = lowcodeApi.application.get()
    wire.unauthorized(config)
    expect(await settled).toMatchObject({ message: 'fixture unauthorized' })
    const mustClear = mode === 'current' || mode === 'current-logout' || mode === 'current-refresh'
    expect(lowcodeApi.session.get()).toBe(mustClear ? null : current)
    expect(lowcodeApi.application.get()).toEqual(mustClear ? null : application)
    expect(transport).toHaveBeenCalledOnce()
  })

  it('returns home through the standard location component after a current unauthorized response', async () => {
    const session = sessionFixture()
    lowcodeApi.session.save(session)
    selectApplicationFixture('APP-A')
    window.history.replaceState({}, '', '/apps/APP-A')
    const assigned: string[] = []
    const original = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        origin: original.origin,
        pathname: '/apps/APP-A',
        assign: (url: string) => { assigned.push(url) },
        replace: () => {},
      },
    })
    const wire = pauseTransport()
    const task = runtime.lowcodeHttp.get('/api/fixture', undefined, { headers: lowcodeApi.readRequestScope().headers })
    const settled = task.then(() => null, (error: unknown) => error)
    const config = await wire.started
    wire.unauthorized(config)
    expect(await settled).toMatchObject({ message: 'fixture unauthorized' })
    expect(document.querySelector('.r-location')).not.toBeNull()
    expect(assigned).toEqual([`${original.origin}/`])
    Object.defineProperty(window, 'location', {configurable: true, value: original})
    document.querySelectorAll('.r-location').forEach(node => node.remove())
    window.history.replaceState({}, '', '/')
  })

  it.each(['current', 'new-app', 'catalog'] as const)('checks execution scope after renewal: %s', async mode => {
    const session = sessionFixture()
    lowcodeApi.session.save({ ...session, accessExpiresAt: 0 })
    selectApplicationFixture('APP-A')
    const wire = pauseTransport()
    transport.mockResolvedValue({ status: 200, statusText: 'OK', headers: {}, data: 'file' })
    const read = runtime.lowcodeHttp.get('/api/fixture', undefined, { headers: lowcodeApi.readRequestScope().headers })
    const settled = read.then(value => ({ ok: true, value }), (error: unknown) => ({ ok: false, error }))
    expect(await wire.started).toMatchObject({ url: '/api/LoginAuthority/refresh' })
    if (mode === 'new-app') selectApplicationFixture('APP-B')
    if (mode === 'catalog') lowcodeApi.application.clear()
    wire.refreshed()
    expect(await settled).toMatchObject(mode === 'current' ? { ok: true, value: 'file' } : { ok: false })
    expect(transport).toHaveBeenCalledTimes(mode === 'current' ? 2 : 1)
    if (mode === 'current') {
      expect(transport).toHaveBeenNthCalledWith(2, expect.objectContaining({
        url: '/api/fixture',
        headers: expect.objectContaining({ Authorization: 'Bearer renewed-access', 'X-AppId': 'APP-A' }),
      }))
    }
  })
})

describe('ProjectToolFile saves through the host transport', () => {
  beforeEach(() => {
    transport.mockReset()
    lowcodeApi.session.clear()
    lowcodeApi.application.clear()
  })

  it.each(['before-dispatch', 'after-dispatch'] as const)('preserves the original draft and upload outcome: %s', async stage => {
    const session = sessionFixture()
    lowcodeApi.session.save(session)
    selectApplicationFixture('APP-A')
    const token = lowcodeApi.readRequestScope().token
    const assertCurrent = () => {
      if (lowcodeApi.readRequestScope().token !== token) throw new Error('fixture scope changed')
    }
    let fileText = 'baseline'
    let uploads = 0
    let saving = false
    const response = (data: unknown): HttpResponse<unknown> => ({ data, status: 200, statusText: 'OK', headers: {} })
    transport.mockImplementation(async ({ url }) => {
      switch (url) {
        case '/api/File/content/text':
          if (saving && stage === 'before-dispatch') lowcodeApi.session.save({ ...session, accessExpiresAt: 0 })
          return response({ Code: 200, Result: fileText })
        case '/api/LoginAuthority/refresh':
          return response({ Code: 503, Message: 'fixture renewal unavailable', Result: null })
        case '/api/File/v2/UploadFile':
          uploads += 1
          fileText = 'edited'
          throw new Error('fixture upload acknowledgment lost')
        default:
          throw new Error(`unexpected offline request ${url}`)
      }
    })
    const dataSet = DataSet.fromJson({
      scenarioId: appConfig.scenarioId, tables: { ProjectToolFile: appConfig.tables.ProjectToolFile },
    })
    const target = { dataSet, appId: 'APP-A', pageId: `page-${stage}`, fileName: 'script.js' as const, assertCurrent }
    try {
      const view = createPageFileResourceView(target)
      await view.refresh()
      const [row] = view.rows
      if (row === undefined) throw new Error('fixture file missing')
      const id = view.getPkKey(row)
      if (id === undefined) throw new Error('fixture file identity missing')
      await view.editRowById(id, { text: 'edited' })
      transport.mockClear()
      saving = true
      const save = { views: [{ tableName: 'ProjectToolFile', viewId: view.viewId, ids: [id] }] }
      await expect(dataSet.saveChanges(save)).rejects.toThrow(stage === 'before-dispatch'
        ? 'fixture renewal unavailable'
        : 'fixture upload acknowledgment lost')

      if (stage === 'before-dispatch') {
        expect(transport.mock.calls.map(([config]) => config.url)).toEqual(['/api/File/content/text', '/api/LoginAuthority/refresh'])
        expect(uploads).toBe(0)
        expect(dataSet.saveJournal.views).toMatchObject([{ state: 'not-applied', ids: [id] }])
        expect(view.hasUnconfirmedSave).toBe(false)
        expect(view.dirtyTracking.hasPendingChanges(id)).toBe(true)
        await view.editRowById(id, { text: 'another draft' })
        view.discardPendingChanges([id])
        expect(view.rows[0]?.['text']).toBe('baseline')
      } else {
        expect(transport.mock.calls.map(([config]) => config.url)).toEqual(['/api/File/content/text', '/api/File/v2/UploadFile'])
        expect(view.hasUnconfirmedSave).toBe(true)
        expect(dataSet.saveJournal.views).toMatchObject([{ state: 'unknown', ids: [id] }])
        expect(await dataSet.verifySaveJournal()).toMatchObject({ completed: true, views: [{ state: 'applied', ids: [id] }] })
        expect(view.hasUnconfirmedSave).toBe(false)
        expect(view.rows[0]?.['text']).toBe('edited')
        expect(uploads).toBe(1)
      }
    } finally {
      dataSet.destroy()
    }
  })
})

it('rejects an old application request when another renewal consumer enters the catalog before transport', async () => {
  transport.mockReset()
  lowcodeApi.session.clear()
  lowcodeApi.application.clear()
  lowcodeApi.session.save({ ...sessionFixture(), accessExpiresAt: 0 })
  selectApplicationFixture('APP-A')
  const wire = pauseTransport()
  transport.mockResolvedValue({ status: 200, statusText: 'OK', headers: {}, data: 'too late' })
  const reading = runtime.lowcodeHttp.get('/api/fixture', undefined, { headers: lowcodeApi.readRequestScope().headers })
  const readState = reading.then(value => ({ ok: true, value }), (error: unknown) => ({ ok: false, error }))
  expect(await wire.started).toMatchObject({ url: '/api/LoginAuthority/refresh' })
  const followingRenewal = lowcodeApi.platform.refreshSession().then(() => {
    enterLowcodeApplicationCatalog()
  })
  wire.refreshed()
  await followingRenewal
  expect(await readState).toMatchObject({ ok: false })
  expect(transport).toHaveBeenCalledOnce()
})

it('lets an explicit renewal finish when only the selected application changes before transport', async () => {
  transport.mockReset()
  lowcodeApi.session.clear()
  lowcodeApi.application.clear()
  lowcodeApi.session.save(sessionFixture())
  selectApplicationFixture('APP-A')
  const wire = pauseTransport()
  const renewal = lowcodeApi.platform.refreshSession()
  selectApplicationFixture('APP-B')
  expect(await wire.started).toMatchObject({ url: '/api/LoginAuthority/refresh' })
  wire.refreshed()
  await expect(renewal).resolves.toMatchObject({ accessToken: 'renewed-access' })
  expect(lowcodeApi.application.get()?.application.id).toBe('APP-B')
  expect(transport).toHaveBeenCalledOnce()
})
