import { HttpClientBase, type HttpResponse, type RequestConfig } from '@spark-appworks/spark-utils'
import { SparkData } from '@spark-appworks/spark-data'
import { vi } from 'vitest'
import { LowcodeApi } from '../../../../src/platform-adapters/api/lowcode-api.js'

export class DataSpaceFixtureHttpClient extends HttpClientBase {
  public requestConfig: RequestConfig | null = null
  public queryRequests: RequestConfig[] = []
  public queryResults: unknown[] = []
  public queryGate: Promise<void> | undefined
  public queryStarted: (() => void) | undefined
  public refreshResult: unknown
  public saveRequests: RequestConfig[] = []
  public saveGate: Promise<void> | undefined
  public saveStarted: (() => void) | undefined
  public saveResult: unknown = { maplistedit: [{ physical: [{ rowid: 'ROW-1', salary: 120 }] }] }
  public saveError: Error | undefined
  public result: unknown = {
    primaryKeyField: 'rowid',
    data: {
      Items: [{
        rowid: 'ROW-1',
        salary: 100,
        lingma_sys_key: 'ROW-KEY',
        lingma_sys_params: {
          r: ['salary'],
          e: ['salary'],
          h: ['secret'],
          m: ['bankAccount'],
          d: true,
        },
      }],
      Count: 1,
    },
    allowAdd: true,
    lingma_sys_key: 'TABLE-KEY',
  }

  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requestConfig = config
    if (config.url === '/api/DataOperation/GetData') {
      this.queryRequests.push(config)
      this.queryStarted?.()
      await this.queryGate
    }
    if (config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD') {
      this.saveRequests.push(config)
      this.saveStarted?.()
      await this.saveGate
      if (this.saveError) throw this.saveError
    }
    return {
      data: { Code: 200, Result: config.url === '/api/DataOperation/BatchTableOperateRequestByCRUD' ? this.saveResult
        : config.url === '/api/LoginAuthority/refresh' && this.refreshResult !== undefined
        ? this.refreshResult : config.url === '/api/DataOperation/GetData' && this.queryResults.length > 0
          ? this.queryResults.shift() : this.result },
      status: 200,
      statusText: 'OK',
      headers: {},
    }
  }
}

export function activeApi(http: DataSpaceFixtureHttpClient): LowcodeApi {
  const values = new Map<string, string>()
  const api = new LowcodeApi({ http, sessionStorage: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
    removeItem: key => { values.delete(key) },
  } })
  api.session.save({ accessToken: 'access', refreshToken: 'refresh',
    accessExpiresAt: Date.now() + 60_000, refreshExpiresAt: Date.now() + 120_000,
    identity: { userId: 'USER-1', account: 'test', displayName: 'test',
      enterpriseId: 'TENANT-1', enterpriseShortName: 'test', role: null, raw: {} },
    enterprise: { id: 'TENANT-1', name: 'test', code: 'test', shortName: 'test',
      shortCode: 'test', raw: {} },
  })
  api.application.save({ application: { id: 'APP-A', code: 'A', name: 'A', description: '',
    enterpriseId: 'TENANT-1', enterpriseShortName: 'test', isDefault: false }, navigationRootId: 'ROOT-A' })
  return api
}

export function connectedView(http: DataSpaceFixtureHttpClient, bind = true) {
  const api = activeApi(http)
  const ds = SparkData.createDataSet({ dataSetName: 'Payroll', scenarioId: 'FORM-1', tables: {
    Payroll: { tableName: 'Payroll', modelBinding: { modelId: 'MODEL-1', modelName: 'Payroll' },
      columns: [{ name: 'rowid', type: 'string', isPrimaryKey: true }, { name: 'salary', type: 'number' }],
      views: { default: {}, list: { page: 1, pageSize: 20, queryContext: { enabled: false, offset: 0, text: '' } } } },
  } })
  const view = ds.getView('Payroll', 'list')
  if (!view) throw new Error('fixture view missing')
  const executeQuery = vi.spyOn(api.dataSpace.runtime, 'executeQuery')
  const executor = api.dataSpace.runtime
  if (bind) view.bindQueryExecutor(executor)
  return { api, ds, view, executeQuery, executor }
}

export function connectedScenario(http: DataSpaceFixtureHttpClient, separateOwner = false) {
  const api = activeApi(http)
  const ds = SparkData.createDataSet({ dataSetName: 'Payroll', scenarioId: 'FORM-1', tables: {
    Payroll: { tableName: 'Payroll', modelBinding: { modelId: 'MODEL-1', modelName: 'Payroll' },
      columns: [{ name: 'rowid', type: 'string', isPrimaryKey: true }, { name: 'salary', type: 'number' }],
      views: { default: {}, list: { page: 1, pageSize: 20 } } },
    Bonus: { tableName: 'Bonus', modelBinding: { modelId: 'MODEL-2', modelName: 'Bonus' },
      columns: [{ name: 'rowid', type: 'string', isPrimaryKey: true }, { name: 'salary', type: 'number' }],
      views: { default: {}, list: { page: 1, pageSize: 20 } } },
  } })
  const view = ds.getView('Payroll', 'list')
  const second = ds.getView('Bonus', 'list')
  if (!view || !second) throw new Error('fixture views missing')
  view.bindQueryExecutor(api.dataSpace.runtime)
  second.bindQueryExecutor(separateOwner ? activeApi(http).dataSpace.runtime : api.dataSpace.runtime)
  http.saveResult = { maplistedit: [{ physical: [{ rowid: 'ROW-1', salary: 120 }] },
    { physical: [{ rowid: 'ROW-1', salary: 220 }] }] }
  return { api, ds, view, second }
}
