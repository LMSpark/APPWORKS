import { HttpClientBase, type HttpResponse, type RequestConfig } from '@spark-appworks/spark-utils'
import { LowcodeApi } from '@/platform-adapters/api'

class ScopeHttpClient extends HttpClientBase {
  protected override async executeRequest(_config: RequestConfig): Promise<HttpResponse<unknown>> {
    return { data: null, status: 200, statusText: 'OK', headers: {} }
  }
}

class ScopeStorage {
  readonly #values = new Map<string, string>()
  getItem(key: string): string | null { return this.#values.get(key) ?? null }
  setItem(key: string, value: string): void { this.#values.set(key, value) }
  removeItem(key: string): void { this.#values.delete(key) }
}

// 单个守卫套件独享内存会话，选择应用时同步测试中的当前主体。
export function createNavigationScope(select: (applicationId: string) => void) {
  const scopeApi = new LowcodeApi({ http: new ScopeHttpClient(), sessionStorage: new ScopeStorage() })

  function rememberSession(): void {
    scopeApi.session.save({
      accessToken: 'fixture-access', refreshToken: 'fixture-refresh',
      accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
      identity: { userId: 'USER-1', account: 'fixture', displayName: 'fixture', enterpriseId: 'TENANT-1',
        enterpriseShortName: 'acme', role: null, raw: {} },
      enterprise: { id: 'TENANT-1', name: 'acme', code: 'acme', shortName: 'acme', shortCode: 'acme', raw: {} },
    })
  }

  function rememberApplication(applicationId: string): void {
    select(applicationId)
    scopeApi.application.save({
      application: { id: applicationId, code: applicationId, name: applicationId, description: '',
        enterpriseId: 'OWNER-1', enterpriseShortName: 'owner', isDefault: false },
      navigationRootId: `ROOT-${applicationId}`,
    })
  }

  return {scopeApi, rememberSession, rememberApplication}
}
