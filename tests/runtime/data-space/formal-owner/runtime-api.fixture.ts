import { HttpClientBase, type HttpResponse, type RequestConfig } from '@spark-appworks/spark-utils'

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
