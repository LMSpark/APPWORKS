import {expect, it} from 'vitest'
import type {HttpResponse, RequestConfig} from '@spark-appworks/spark-utils'
import {activeApi, DataSpaceFixtureHttpClient} from './runtime-api.fixture'

const model = {scenarioId: 'SCENE', metaName: 'Orders'}
const foreign = {...model, resource: {resourceType: 'service-query', resourceId: 'A'}}

it('does not query a same-name formal model for an explicit resource', async () => {
  const http = new DataSpaceFixtureHttpClient()
  const api = activeApi(http)
  await expect(api.dataSpace.runtime.query(foreign)).rejects.toThrow('SPARK_QUERY_CONTEXT_IDENTITY')
  expect(http.queryRequests).toHaveLength(0)
})

it('does not reuse a formal result for the same key under an explicit resource', async () => {
  const http = new DataSpaceFixtureHttpClient()
  const api = activeApi(http)
  const context = await api.dataSpace.runtime.query(model)
  expect(() => context.assertIdentity(foreign)).toThrow('SPARK_QUERY_CONTEXT_IDENTITY')
  expect(() => context.assertIdentity(model)).not.toThrow()
  expect(http.queryRequests).toHaveLength(1)
})

it('does not submit a model row against a different source with the same name', async () => {
  const http = new DataSpaceFixtureHttpClient()
  const api = activeApi(http)
  const context = await api.dataSpace.runtime.query(model)
  const changes = {changed: [{rowid: 'ROW-1', salary: 121}]}
  await expect(api.dataSpace.runtime.save({changes: [{identity: foreign, context, changes}]}))
    .rejects.toThrow('SPARK_QUERY_CONTEXT_IDENTITY')
  expect(http.saveRequests).toHaveLength(0)
})

/** 按实际请求头隔离两份同键业务行。仅在收到 B 的精确变更后更新 B。 */
class TicketHttp extends DataSpaceFixtureHttpClient {
  private assigned = false

  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    const tenant = config.headers?.['tenant-id']
    expect(config.headers).toMatchObject({'X-AppId': 'APP-A', 'visit-tenant-id': tenant, 'x-FormKey': model.scenarioId})
    expect(['test', 'second']).toContain(tenant)
    const writable = tenant === 'second'
    if (config.url === '/api/DataOperation/GetData') {
      this.queryRequests.push(config)
      const row = {rowid: 'K', assignee: writable && this.assigned ? 'worker' : '',
        lingma_sys_key: writable ? 'fixture-b' : 'fixture-a', lingma_sys_params: {e: writable ? ['assignee'] : [], d: false}}
      this.queryStarted?.()
      await this.queryGate
      return this.response({primaryKeyField: 'rowid', data: {Count: 1, Items: [row]}})
    }
    expect(config.url).toBe('/api/DataOperation/BatchTableOperateRequestByCRUD')
    this.saveRequests.push(config)
    expect(writable).toBe(true)
    expect(config.data).toMatchObject([{TableName: model.metaName, CrudModel: {Added: [], Deleted: [],
      Changed: [{rowid: 'K', assignee: 'worker', lingma_sys_key: 'fixture-b'}]}}])
    this.assigned = true
    return this.response({maplistedit: [{orders: [{rowid: 'K', assignee: 'worker'}]}]})
  }

  private response(result: unknown): HttpResponse<unknown> {
    return {data: {Code: 200, Result: result}, status: 200, statusText: 'OK', headers: {}}
  }
}

it('isolates same-key work orders across a tenant switch and a late first-tenant query', async () => {
  const http = new TicketHttp()
  const api = activeApi(http)
  const runtime = api.dataSpace.runtime
  const first = api.session.get()!
  const a = await runtime.query(model)
  const changes = {changed: [{rowid: 'K', assignee: 'worker'}]}
  const original = {changes: [{identity: model, context: a, changes}]}
  expect(a.fieldAccess('K', 'assignee').write).toBe('denied')
  await expect(runtime.save(original)).rejects.toThrow('SPARK_UPDATE_DENIED')
  expect(http.saveRequests).toHaveLength(0)
  let release = () => {}
  http.queryGate = new Promise<void>(resolve => {release = resolve})
  const started = new Promise<void>(resolve => {http.queryStarted = resolve})
  const late = Promise.allSettled([runtime.query(model)])
  try {
    await Promise.race([started, late.then(() => {throw Error('expected pending query')})])
    http.queryGate = undefined
    api.session.save({...first, identity: {...first.identity, enterpriseId: 'B', enterpriseShortName: 'second'},
      enterprise: {...first.enterprise, id: 'B', shortName: 'second', name: 'B', code: 'B', shortCode: 'B'}})
    await expect(runtime.save(original)).rejects.toThrow('SPARK_SAVE_CONTEXT_OWNER')
    expect(http.saveRequests).toHaveLength(0)
    const b = await runtime.query(model)
    expect(b.rows).toEqual([{rowid: 'K', assignee: ''}])
    const mixed = {changed: [{rowid: 'K', assignee: 'worker', status: 'closed'}]}
    await expect(runtime.save({changes: [{identity: model, context: b, changes: mixed}]})).rejects.toThrow('SPARK_UPDATE_DENIED')
    expect(http.saveRequests).toHaveLength(0)
    const receipt = await runtime.save({changes: [{identity: model, context: b, changes}]})
    expect(receipt[0]?.context.rows).toEqual([{rowid: 'K', assignee: 'worker'}])
    release()
    expect((await late)[0]).toMatchObject({status: 'rejected', reason: expect.objectContaining({
      message: expect.stringContaining('SCOPE_STALE')})})
    expect((await runtime.query(model)).rows).toEqual([{rowid: 'K', assignee: 'worker'}])
    api.session.save(first)
    expect((await runtime.query(model)).rows).toEqual([{rowid: 'K', assignee: ''}])
    expect(http.saveRequests).toHaveLength(1)
    expect(http.queryRequests.map(request => request.headers?.['tenant-id'])).toEqual(['test', 'test', 'second', 'second', 'test'])
  } finally {release(); await late}
})
