// @vitest-environment node
import type { HttpResponse, RequestConfig } from '@spark-appworks/spark-utils'
import { HttpClientBase } from '@spark-appworks/spark-utils'
import { describe, expect, it, vi } from 'vitest'
import { LowcodeApi } from './lowcode-api.js'
import { LowcodePersistedSessionError } from './platform/lowcode-session-store.js'

class ScopeHttpClient extends HttpClientBase {
  protected override async executeRequest(_config: RequestConfig): Promise<HttpResponse<unknown>> {
    return {data: null, status: 200, statusText: 'OK', headers: {}}
  }
}

class ScopeStorage {
  readonly #values = new Map<string, string>()
  getItem(key: string): string | null {return this.#values.get(key) ?? null}
  setItem(key: string, value: string): void {this.#values.set(key, value)}
  removeItem(key: string): void {this.#values.delete(key)}
}

function createApi(): LowcodeApi {return new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: new ScopeStorage()})}

const session = (input: Readonly<{identity?: string; expiresAt?: number; accessToken?: string; refreshToken?: string}> = {}) => ({
  accessToken: input.accessToken ?? 'secret-access-token',
  refreshToken: input.refreshToken ?? 'secret-refresh-token',
  accessExpiresAt: Date.now() + 60_000,
  refreshExpiresAt: input.expiresAt ?? Date.now() + 120_000,
  identity: {userId: input.identity ?? 'user-1', account: 'user', displayName: 'User', enterpriseId: 'enterprise-1',
    enterpriseShortName: 'Enterprise', role: null, raw: {}},
  enterprise: {id: 'enterprise-1', name: 'Enterprise', code: 'E1', shortName: 'Enterprise', shortCode: 'E1', raw: {}},
})

describe('LowcodeApi request scopes', () => {
  it('keeps same-tab recovery through reload and refresh but expires it on logout and app change',()=>{
    const storage=new ScopeStorage()
    const onScopeChange=vi.fn()
    const open=()=>new LowcodeApi({http:new ScopeHttpClient(),sessionStorage:storage,onScopeChange})
    const first=open()
    first.session.save(session())
    const app={application:{id:'HOST',name:'Host'},navigationRootId:'N'}
    first.application.save(app)
    onScopeChange.mockClear()
    const second=open()
    second.readRequestScope()
    second.application.save(app)
    second.session.save({...second.session.get()!,accessToken:'renewed'})
    expect(onScopeChange).not.toHaveBeenCalled()
    second.application.save({...app,navigationRootId:'other'})
    second.session.clear()
    second.session.save(session())
    expect(onScopeChange).toHaveBeenCalledTimes(3)
  })

  it('provides an authenticated session scope without requiring or adding an application', () => {
    const api = createApi()
    api.session.save(session())

    const scope = api.readAuthenticatedRequestScope()

    expect(scope.headers).toEqual({})
    expect(scope.token).toContain('user-1')
    expect(scope.token).not.toContain('secret-access-token')
    expect(scope.token).not.toContain('secret-refresh-token')
    expect(scope.headers).not.toHaveProperty('Authorization')
    expect(() => api.readRequestScope()).toThrow('SPARK_EXECUTION_SCOPE_REQUIRED: 数据空间请求需要明确选中应用')
  })

  it('rejects a missing or expired authenticated session', () => {
    const missing = createApi()
    expect(() => missing.readAuthenticatedRequestScope()).toThrow('SPARK_EXECUTION_SCOPE_REQUIRED: 数据空间请求需要有效登录身份')

    const expired = createApi()
    expired.session.save(session({expiresAt: Date.now() - 1}))
    expect(() => expired.readAuthenticatedRequestScope()).toThrow('SPARK_EXECUTION_SCOPE_REQUIRED: 数据空间请求需要有效登录身份')
  })

  it('stays stable across application selection and changes with session identity or revision', () => {
    const api = createApi()
    api.session.save(session())
    const initial = api.readAuthenticatedRequestScope()

    api.application.save({application: {id: 'APP-1', code: 'APP', name: 'App', description: '',
      enterpriseId: 'enterprise-1', enterpriseShortName: 'Enterprise', isDefault: false}, navigationRootId: 'ROOT'})
    expect(api.readAuthenticatedRequestScope()).toEqual(initial)

    api.session.save(session())
    const changedRevision = api.readAuthenticatedRequestScope()
    expect(changedRevision.token).not.toBe(initial.token)

    api.session.save(session({identity: 'user-2'}))
    const changedIdentity = api.readAuthenticatedRequestScope()
    expect(changedIdentity.token).not.toBe(changedRevision.token)
    expect(changedIdentity.token).not.toContain('secret-access-token')

    api.session.clear()
    expect(() => api.readAuthenticatedRequestScope()).toThrow('SPARK_EXECUTION_SCOPE_REQUIRED: 数据空间请求需要有效登录身份')
    api.session.save(session({identity: 'user-3'}))
    expect(api.readAuthenticatedRequestScope().token).not.toBe(changedIdentity.token)
  })

  it('invalidates only the application scope when its navigation root changes and returns', () => {
    const api = createApi()
    api.session.save(session())
    const application = {id: 'APP-1', name: 'App'}
    api.application.save({application, navigationRootId: 'ROOT-A'})
    const original = api.readRequestScope()
    const login = api.readAuthenticatedRequestScope()
    const invalidate = vi.spyOn(api.dataSpace.runtime, 'invalidateQueryCache')
    api.application.save({application: {...application, name: 'Renamed'}, navigationRootId: 'ROOT-A'})
    expect(api.readRequestScope()).toEqual(original)
    expect(invalidate).not.toHaveBeenCalled()
    api.application.save({application, navigationRootId: 'ROOT-B'})
    const changed = api.readRequestScope()
    expect(changed.token).not.toBe(original.token)
    api.application.save({application, navigationRootId: 'ROOT-A'})
    const reopened = api.readRequestScope()
    expect(reopened.headers).toEqual(original.headers)
    expect(reopened.token).not.toBe(original.token)
    expect(reopened.token).not.toBe(changed.token)
    expect(api.readAuthenticatedRequestScope()).toEqual(login)
    expect(invalidate).toHaveBeenCalledTimes(2)
  })

  it.each(['switch', 'round-trip', 'reselect'])('invalidates a shared application selection after %s', change => {
    const storage = new ScopeStorage()
    const first = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: storage})
    const second = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: storage})
    const isolated = createApi()
    first.session.save(session())
    isolated.session.save(session())
    const application = {id: 'APP', name: 'First'}
    const original = {application, navigationRootId: 'ROOT'}
    first.application.save(original)
    isolated.application.save(original)
    const scope = first.readRequestScope()
    const independent = isolated.readRequestScope()
    const revision = first.application.revision
    const invalidate = vi.spyOn(first.dataSpace.runtime, 'invalidateQueryCache')
    second.application.save({...original, application: {...application, name: 'Renamed'}})
    expect(first.readRequestScope()).toEqual(scope)
    if (change === 'reselect') second.application.clear()
    else second.application.save({application, navigationRootId: 'OTHER'})
    if (change !== 'switch') second.application.save(original)
    expect(first.application.revision).toBeGreaterThan(revision)
    expect(first.readRequestScope().token).not.toBe(scope.token)
    expect(first.application.get()?.navigationRootId).toBe(change === 'switch' ? 'OTHER' : 'ROOT')
    expect(invalidate).toHaveBeenCalledOnce()
    expect(isolated.readRequestScope()).toEqual(independent)
  })

  it.each([
    'logout', 'replace', 'reopen', 'refresh', 'external', 'refresh-user', 'refresh-tenant',
    'refresh-twice', 'refresh-membership', 'refresh-invalid',
  ] as const)('observes shared session %s before accepting old work', change => {
    const storage = new ScopeStorage()
    const first = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: storage})
    const second = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: storage})
    const original = session()
    first.session.save(original)
    const current = first.platform.captureAuthenticationScope()
    const invalidate = vi.spyOn(first.dataSpace.runtime, 'invalidateQueryCache')
    const loaded = second.session.get()!
    if (change === 'logout' || change === 'reopen') second.session.clear()
    if (change === 'reopen') second.session.save(original)
    if (change === 'replace') second.session.save(session({identity: 'another-user'}))
    if (change === 'external') storage.setItem('spark_lowcode_session', JSON.stringify(session({identity: 'other'})))
    if (change.startsWith('refresh')) second.session.save({...loaded, accessExpiresAt: loaded.accessExpiresAt + 1000})
    if (change === 'refresh-user') storage.setItem('spark_lowcode_session', JSON.stringify(session({identity: 'other'})))
    if (change === 'refresh-tenant') storage.setItem('spark_lowcode_session', JSON.stringify({
      ...loaded, enterprise: {...loaded.enterprise, id: 'other'},
    }))
    if (change === 'refresh-membership') storage.setItem('spark_lowcode_session', JSON.stringify({
      ...loaded, identity: {...loaded.identity, enterpriseId: 'other'},
    }))
    if (change === 'refresh-twice') second.session.save({...loaded, accessExpiresAt: loaded.accessExpiresAt + 2000})
    const sameLogin = change === 'refresh' || change === 'refresh-twice'
    if (change === 'refresh-invalid') storage.setItem('spark_lowcode_session', '{')
    expect(current()).toBe(sameLogin)
    expect(current()).toBe(sameLogin)
    if (change === 'refresh-invalid') {
      expect(first.session.get.bind(first.session)).toThrow(/JSON/)
      expect(invalidate).toHaveBeenCalledOnce()
      return
    }
    if (change === 'refresh-tenant' || change === 'refresh-membership') {
      // 代次失效后两端都要拒绝不一致的企业资料，不能把同一份异常记录作为新的登录依据。
      for (const api of [first, second]) expect(() => api.session.get()).toThrow(LowcodePersistedSessionError)
      expect(invalidate).toHaveBeenCalledOnce()
      return
    }
    expect(first.session.get()?.enterprise.id).toBe(second.session.get()?.enterprise.id)
    expect(first.session.get()?.identity.enterpriseId).toBe(second.session.get()?.identity.enterpriseId)
    expect(first.session.get()?.identity.userId).toBe(second.session.get()?.identity.userId)
    expect(first.session.get()?.accessExpiresAt).toBe(second.session.get()?.accessExpiresAt)
    expect(invalidate).toHaveBeenCalledTimes(sameLogin ? 0 : 1)
  })

  it.each([
    {kind: 'missing', tenant: null, member: 'enterprise-1'},
    {kind: 'padded', tenant: ' enterprise-1 ', member: 'enterprise-1'},
    {kind: 'conflicting', tenant: 'enterprise-1', member: 'another'},
  ])('rejects $kind enterprise identity before restoring a directory scope', ({tenant, member}) => {
    const storage = new ScopeStorage()
    const original = session()
    const first = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: storage})
    const record = {...original, enterprise: {...original.enterprise, id: tenant},
      identity: {...original.identity, enterpriseId: member}}
    first.session.save(record)
    expect(() => first.readAuthenticatedRequestScope()).toThrow(/企业/)
    const restored = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: storage})
    expect(() => restored.session.get()).toThrow(LowcodePersistedSessionError)
    expect(() => restored.readAuthenticatedRequestScope()).toThrow(LowcodePersistedSessionError)
  })

  it('uses the formal enterprise key on restoration when membership is absent', () => {
    const storage = new ScopeStorage()
    const original = session()
    const first = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: storage})
    first.session.save({...original, identity: {...original.identity, enterpriseId: null}})
    const restored = new LowcodeApi({http: new ScopeHttpClient(), sessionStorage: storage})
    expect(restored.session.isAuthenticated()).toBe(true)
    expect(restored.readAuthenticatedRequestScope().headers).toEqual({})
  })

  it('preserves the existing selected-application scope contract', () => {
    const api = createApi()
    api.session.save(session())
    api.application.save({application: {id: 'APP-1', code: 'APP', name: 'App', description: '',
      enterpriseId: 'enterprise-1', enterpriseShortName: 'Enterprise', isDefault: false}, navigationRootId: 'ROOT'})

    expect(api.readRequestScope()).toEqual({
      token: JSON.stringify(['Enterprise', 'enterprise-1', 'user-1', 'enterprise-1', 'APP-1', 'enterprise-1', 'Enterprise',
        api.session.revision, api.application.revision]),
      headers: {'tenant-id': 'Enterprise', 'visit-tenant-id': 'Enterprise', 'x-FirstFolder': 'Enterprise', 'X-AppId': 'APP-1'},
    })
    const original=api.readRequestScope()
    api.application.save({application:{id:'APP-2',name:'Second'},navigationRootId:'ROOT-2'})
    expect(api.readRequestScope().headers['X-AppId']).toBe('APP-2')
    expect(api.readRequestScope().token).not.toBe(original.token)
  })
})
