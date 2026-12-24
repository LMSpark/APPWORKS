import {expect, it, vi} from 'vitest'
import {executeActionDescriptor} from '../../../../packages/spark-component/src/page/actions/action-executor'
import {createPageService} from '../../../ui/component/zero-code-events.fixture'
import {LowcodeDataSpaceAssembler} from '../../../../src/platform-adapters/data-space/assembler'
import {LowcodeDataSpaceSourceCatalog} from '../../../../src/platform-adapters/data-space/model-source/source-catalog'
import {PageRuntime, ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import {DataViewFilter, SparkData, type DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import {isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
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
  receiptKey: unknown = 'K'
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
      const tables = isRecord(config.data) ? config.data['Table'] : undefined
      const filter = Array.isArray(tables) && isRecord(tables[0]) ? tables[0]['Filter'] : undefined
      const pending = isRecord(filter) && filter['Field'] === 'assignee'
      if (pending) expect(filter).toMatchObject({Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: ''}})
      const items = pending && row.assignee ? [] : [row]
      return this.response({primaryKeyField: 'rowid', data: {Count: items.length, Items: items}})
    }
    expect(config.url).toBe('/api/DataOperation/BatchTableOperateRequestByCRUD')
    this.saveRequests.push(config)
    expect(writable).toBe(true)
    expect(config.data).toMatchObject([{TableName: model.metaName, CrudModel: {Added: [], Deleted: [],
      Changed: [{rowid: 'K', assignee: 'worker', lingma_sys_key: 'fixture-b'}]}}])
    this.assigned = true
    this.saveStarted?.()
    await this.saveGate
    if (this.saveError) throw this.saveError
    return this.response({maplistedit: [{orders: [{rowid: this.receiptKey, assignee: 'worker'}]}]})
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
    enterSecondTenant(api)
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

function enterSecondTenant(api: ReturnType<typeof activeApi>, actor?: string) {
  const first = api.session.get()!
  api.session.save({...first, identity: {...first.identity, userId: actor ?? first.identity.userId,
    enterpriseId: 'B', enterpriseShortName: 'second'},
    enterprise: {...first.enterprise, id: 'B', shortName: 'second', name: 'B', code: 'B', shortCode: 'B'}})
}

it.each(['late', 'lost'])('keeps a %s dispatch receipt out of the next tenant and never replays it', async outcome => {
  const http = new TicketHttp()
  const api = activeApi(http)
  const first = api.session.get()!
  const runtime = api.dataSpace.runtime
  enterSecondTenant(api)
  const exact = {filter: DataViewFilter.condition({field: 'rowid', operator: 'eq', value: 'K'})}
  const context = await runtime.query(model, exact)
  const command = {changes: [{identity: model, context, changes: {changed: [{rowid: 'K', assignee: 'worker'}]}}]}
  let release = () => {}
  http.saveGate = new Promise<void>(resolve => {release = resolve})
  const started = new Promise<void>(resolve => {http.saveStarted = resolve})
  if (outcome === 'lost') http.saveError = new Error('fixture response lost after acceptance')
  const pending = Promise.allSettled([runtime.save(command)])
  try {
    await Promise.race([started, pending.then(() => {throw Error('expected dispatch')})])
    api.session.save(first)
    const a = await runtime.query(model, exact)
    expect(a.rows).toEqual([{rowid: 'K', assignee: ''}])
    release()
    expect((await pending)[0]).toMatchObject({status: 'rejected', reason: {name: 'DataSpaceSaveUnconfirmedError'}})
    await expect(runtime.verifyPendingSave(command)).rejects.toThrow('SPARK_SAVE_CONTEXT_OWNER')
    expect(a.rows).toEqual([{rowid: 'K', assignee: ''}])
    expect(http.queryRequests).toHaveLength(2)
    const receiver = activeApi(http)
    enterSecondTenant(receiver, 'worker')
    const received = await receiver.dataSpace.runtime.query(model, exact)
    expect(received.rows).toEqual([{rowid: 'K', assignee: 'worker'}])
    expect(http.queryRequests.map(request => request.headers?.['tenant-id'])).toEqual(['second', 'test', 'second'])
    for (const request of http.queryRequests) {
      expect(request.data).toMatchObject({Table: [{Name: model.metaName, Filter: {Field: 'rowid',
        Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'K'}}}]})
    }
    expect(http.saveRequests).toHaveLength(1)
  } finally {release(); await pending}
})

function ticketPageLoader(instances: Set<string>, device?:()=>Promise<DataSet>) {
  const key = 'SCENE@Orders@detail'
  const open = async (api: ReturnType<typeof activeApi>, orderKey = 'K') => {
    const page = new PageRuntime({
      pageId: 'order-detail', scenarioIds: device ? [model.scenarioId,'DEVICE'] : [model.scenarioId],
      ...(device ? {deferredScenarioIds:['DEVICE'],optionalViewKeys:['DEVICE@Device@edit','DEVICE@Device@detail']} : {}),
      nodeInputs: {declarations: {orderKey: {type: 'string', required: true, viewKey: key},
        ...(device ? {editKey:{type:'string' as const,fixed:orderKey,viewKey:'DEVICE@Device@edit'},
          active:{type:'boolean' as const,fixed:false,viewKey:'DEVICE@Device@detail'}} : {})}, args: {orderKey}},
      loadScenario: async scenarioId => {
        if (scenarioId==='DEVICE' && device) return device()
        const ds = SparkData.createDataSet({scenarioId, dataSetName: 'Orders', tables: {
          Orders: {tableName: 'Orders', modelBinding: {modelId: 'MODEL', modelName: model.metaName},
            columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'assignee', type: 'string'}],
            views: {default: {autoLoad: false}, detail: {autoLoad: false, commitMode: 'staged',
              filterExpression: {field: 'rowid', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'orderKey'}}}}},
        }})
        ds.getView('Orders', 'detail')!.bindQueryExecutor(api.dataSpace.runtime)
        return ds
      },
    })
    try {
      await page.load()
      instances.add(page.call.instanceId)
      const view = page.resolveView(key)!
      expect(page.resolveView('SCENE@Orders@default')!.queryContext).not.toHaveProperty('orderKey')
      await view.loadFromServer()
      expect(view.rows.map(row => view.getPkKey(row))).toEqual(['K'])
      return {page, view}
    } catch (error) {page.dispose(); throw error}
  }
  return open
}

it('同一工单页面在两企业独立装配，分派后接单人按原键重查且甲重开未变', async () => {
  const http = new TicketHttp()
  const instances = new Set<string>()
  const open = ticketPageLoader(instances)
  const a = await open(activeApi(http))
  try {
    expect(a.view.fieldAccess(a.view.rows[0]!, 'assignee').write).toBe('denied')
    expect(a.view.rows[0]?.['assignee']).toBe('')
    a.view.updateEditingValue('K', 'assignee', 'worker')
    await expect(a.page.getDataSet(model.scenarioId)!.saveRecord(a.view, 'K')).rejects.toThrow(/DATA_VIEW_SAVE_FIELD_DENIED/)
    expect(http.saveRequests).toHaveLength(0)
  } finally {a.page.dispose()}
  const bApi = activeApi(http)
  enterSecondTenant(bApi)
  const b = await open(bApi)
  try {
    expect(b.view.rows[0]?.['assignee']).toBe('')
    b.view.updateEditingValue('K', 'assignee', 'worker')
    expect(await b.page.getDataSet(model.scenarioId)!.saveRecord(b.view, 'K')).toMatchObject({
      savedCount: 1, failedCount: 0, createdCount: 0, deletedCount: 0,
      viewResults: [{tableName: 'Orders', viewId: 'detail', savedCount: 1, failedCount: 0}],
    })
    await b.view.loadFromServer()
    expect(b.view.rows[0]?.['assignee']).toBe('worker')
  } finally {b.page.dispose()}
  const worker = activeApi(http)
  enterSecondTenant(worker, 'worker')
  for (const api of [worker, activeApi(http)]) {
    const {page, view} = await open(api)
    try {expect(view.rows[0]?.['assignee']).toBe(api === worker ? 'worker' : '')}
    finally {page.dispose()}
  }
  const body = http.saveRequests[0]?.data
  expect(body).toHaveLength(1)
  const group = Array.isArray(body) ? body[0] : undefined
  const crud = isRecord(group) ? group['CrudModel'] : undefined
  expect(isRecord(crud) ? crud['Changed'] : undefined).toEqual([
    {rowid: 'K', assignee: 'worker', lingma_sys_key: 'fixture-b'},
  ])
  expect(instances.size).toBe(4)
  expect(http.saveRequests).toHaveLength(1)
  expect(http.queryRequests.map(request => request.headers?.['tenant-id'])).toEqual(['test','second','second','second','test'])
  for (const request of http.queryRequests) {
    expect(request.data).toMatchObject({Table: [{Name: model.metaName, Filter: {Field: 'rowid',
      Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'K'}}}]})
  }
})


it.each(['confirmed', 'lost', 'readback-error', 'refresh-error', 'switch', 'switch-lost'])(
  'B 分派后只在原键回读成功时刷新原待办，A 同键仍待办 (%s)', async outcome => {
  const http = new TicketHttp()
  const a = activeApi(http)
  const b = activeApi(http)
  enterSecondTenant(b)
  const list = (api: ReturnType<typeof activeApi>) => new PageRuntime({
    pageId: 'pending-orders', scenarioIds: [model.scenarioId],
    loadScenario: async scenarioId => {
      const ds = SparkData.createDataSet({scenarioId, dataSetName: 'Orders', tables: {
        Orders: {tableName: 'Orders', modelBinding: {modelId: 'MODEL', modelName: model.metaName},
          columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'assignee', type: 'string'}],
          views: {default: {autoLoad: false}, pending: {autoLoad: false, filterExpression: {field: 'assignee', operator: 'eq', value: ''}}}},
      }})
      ds.getView('Orders', 'pending')!.bindQueryExecutor(api.dataSpace.runtime)
      return ds
    },
  })
  const first = list(a)
  const second = list(b)
  try {
    await first.load()
    await second.load()
    const key = 'SCENE@Orders@pending'
    const left = first.resolveView(key)!
    const right = second.resolveView(key)!
    for (const view of [left, right]) {
      await view.loadFromServer()
      expect(view.rows.map(row => view.getPkKey(row))).toEqual(['K'])
    }
    const runtime = b.dataSpace.runtime
    const service = createPageService()
    const refresh = vi.spyOn(right, 'requestRefresh')
    const lost = outcome === 'lost' || outcome === 'switch-lost'
    if (lost) http.saveError = Error('fixture lost receipt')
    const failRead = () => {throw Error('fixture read failed')}
    const invokeHostCommand = vi.fn(async (name: string, input: unknown) => {
      if (name !== 'ticket.dispatch' || !isRecord(input) || typeof input['key'] !== 'string') throw Error('缺少工单键')
      const rowid = input['key']
      const exact = {filter: DataViewFilter.condition({field: 'rowid', operator: 'eq', value: rowid})}
      const context = await runtime.query(model, exact)
      const changes = {changed: [{rowid, assignee: 'worker'}]}
      const receipt = await runtime.save({changes: [{identity: model, context, changes}]})
      expect(receipt[0]?.context.rows).toEqual([{rowid, assignee: 'worker'}])
      if (outcome === 'readback-error') http.queryStarted = failRead
      expect((await runtime.query(model, exact)).rows).toEqual([{rowid, assignee: 'worker'}])
      expect(right.rows[0]?.['assignee']).toBe('')
      if (outcome === 'refresh-error') http.queryStarted = failRead
    })
    const dispatch = {
      action: 'host-command', command: 'ticket.dispatch', input: {key: {$rowKey: true}},
      errorMessage: '办理失败',
      then: {action: 'refresh', dataViewKey: key, then: {action: 'show-message', message: '待办已更新'}},
    } as const
    let active = second
    const switched = outcome === 'switch' || outcome === 'switch-lost'
    if (switched) http.saveStarted = () => {active = first}
    const context = {
      getDataSet: () => active.getDataSet(model.scenarioId) ?? null,
      getDataSource: () => active.resolveView(key) ?? null,
      resolveView: (binding: DataViewKey) => active.resolveView(binding) ?? null,
      getRouter: () => null, getPageService: () => service, invokeHostCommand,
    }
    if (outcome === 'confirmed') {
      const foreign = left.rows[0]!
      const restored: unknown = JSON.parse(JSON.stringify(foreign))
      if (!isRecord(restored)) throw Error('工单序列化丢失')
      expect(restored).toEqual(right.rows[0])
      right.setCurrentRow(right.rows[0]!)
      for (const row of [foreign, restored, {rowid:'K'}]) {
        await executeActionDescriptor(dispatch, context, {scope:{row}})
        expect(invokeHostCommand).not.toHaveBeenCalled()
      }
      vi.mocked(service.showConfirm).mockImplementationOnce(async () => {active = first; return true})
      await executeActionDescriptor({action:'confirm',message:'确认分派',onConfirm:dispatch},context,{scope:{row:right.rows[0]!}})
      expect(service.showConfirm).toHaveBeenCalledOnce()
      expect(invokeHostCommand).not.toHaveBeenCalled()
      expect(refresh).not.toHaveBeenCalled()
      expect(http.queryRequests).toHaveLength(2)
      expect(http.saveRequests).toHaveLength(0)
      expect(service.showMessage).not.toHaveBeenCalledWith('待办已更新', expect.anything())
      active = second
    }
    await executeActionDescriptor(dispatch, context, {scope:{row:right.rows[0]!}})
    http.queryStarted = undefined
    expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.dispatch', {key: 'K'})
    const attempted = outcome === 'confirmed' || outcome === 'refresh-error'
    const result = invokeHostCommand.mock.results[0]?.value
    if (lost) await expect(result).rejects.toMatchObject({name: 'DataSpaceSaveUnconfirmedError'})
    else if (outcome === 'readback-error') await expect(result).rejects.toThrow('fixture read failed')
    else await expect(result).resolves.toBeUndefined()
    expect(refresh).toHaveBeenCalledTimes(attempted ? 1 : 0)
    if (outcome === 'confirmed') {
      expect(service.showMessage).toHaveBeenCalledWith('待办已更新', expect.anything())
      expect(right.rows).toHaveLength(0)
    } else {
      expect(service.showMessage).not.toHaveBeenCalledWith('待办已更新', expect.anything())
      if (switched) expect(service.showMessage).not.toHaveBeenCalled()
      else if (outcome === 'lost') {
        expect(service.showMessage).toHaveBeenCalledExactlyOnceWith('提交结果尚未确认，请在原提交入口核验，请勿重复提交。', 'error')
      } else expect(service.showMessage).toHaveBeenCalledWith(expect.any(String), 'error')
      if (!attempted) expect(right.rows[0]?.['assignee']).toBe('')
    }
    expect(await left.requestRefresh({defer: false})).toMatchObject({refreshStatus: 'read', success: true})
    expect(left.rows.map(row => left.getPkKey(row))).toEqual(['K'])
    expect(http.saveRequests).toHaveLength(1)
    const reads = lost ? 2 : attempted ? 4 : 3
    expect(http.queryRequests.map(request => request.headers?.['tenant-id'])).toEqual(['test', ...Array(reads).fill('second'), 'test'])
    http.queryRequests.forEach((request, index) => {
      const detail = index === 2 || (index === 3 && !lost)
      expect(request.data).toMatchObject({Table: [{Name: model.metaName, Filter: {Field: detail ? 'rowid' : 'assignee',
        Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: detail ? 'K' : ''}}}]})
    })
  } finally {
    first.dispose()
    second.dispose()
  }
})

it('双企业同时持有同键工单时，B 拒绝 A 的引用和混合批次，保留 B 原查询供独立办理', async () => {
  const http = new TicketHttp()
  const a = activeApi(http)
  const b = activeApi(http)
  enterSecondTenant(b)
  const left = a.dataSpace.runtime
  const right = b.dataSpace.runtime
  const original = await left.query(model)
  const current = await right.query(model)
  expect(original.rows).toEqual([{rowid: 'K', assignee: ''}])
  expect(current.rows).toEqual(original.rows)
  const changes = {changed: [{rowid: 'K', assignee: 'worker'}]}
  const valid = {identity: model, context: current, changes}
  const other = {identity: model, context: original, changes}
  await expect(right.query(foreign)).rejects.toThrow('SPARK_QUERY_CONTEXT_IDENTITY')
  await expect(right.save({changes: [{...valid, identity: foreign}]})).rejects.toThrow('SPARK_QUERY_CONTEXT_IDENTITY')
  for (const batch of [[other], [valid, other], [other, valid]]) {
    await expect(right.save({changes: batch})).rejects.toThrow('SPARK_SAVE_CONTEXT_OWNER')
  }
  expect(http.queryRequests).toHaveLength(2)
  expect(http.saveRequests).toHaveLength(0)
  const receipt = await right.save({changes: [valid]})
  expect(receipt[0]?.context.rows).toEqual([{rowid: 'K', assignee: 'worker'}])
  expect((await right.query(model)).rows).toEqual([{rowid: 'K', assignee: 'worker'}])
  expect((await left.query(model)).rows).toEqual([{rowid: 'K', assignee: ''}])
  expect(http.queryRequests.map(request => request.headers?.['tenant-id'])).toEqual(['test', 'second', 'second', 'test'])
  expect(http.saveRequests).toHaveLength(1)
})

it.each(['confirmed','lost'])('禁用来源目录时同表双视图共享正式模型，详情分派及回读保留列表同键草稿 (%s)', async outcome => {
  const http = new TicketHttp()
  const unavailable = () => {throw Error('来源目录未启用')}
  const catalog = LowcodeDataSpaceSourceCatalog
  const pages = new Set<PageRuntime>()
  const views = {default: {autoLoad: false}, pending: {autoLoad: false, commitMode: 'staged', autoSelectFirst: false},
    detail: {autoLoad: false, commitMode: 'staged', autoSelectFirst: false}}
  const modelBinding = {modelId: 'MODEL', modelName: model.metaName}
  const config = new ScenarioViewConfig('SCENE', JSON.stringify({scenarioId: 'SCENE', tables: {Orders: {modelBinding, views}}}))
  const fields = ['rowid', 'assignee'].map((name, order) => ({id: name, name, canonicalName: name, modelId: 'MODEL',
    type: 'string', primaryKey: order === 0, description: '', output: true, computed: false, order, orderType: '', raw: {}}))
  const sourceA = {sourceName: 'orders_a', sourceId: 'DB-A'}
  const sourceB = {sourceName: 'physical_orders', sourceId: 'DB-B'}
  const open = async (api: ReturnType<typeof activeApi>, source: typeof sourceA) => {
    const formal = {id: 'MODEL', metaName: model.metaName, name: '工单', ...source,
      sourceType: '数据库表', primaryKey: 'rowid', businessMain: true, fields, raw: {}}
    const page = new PageRuntime({pageId: 'order-detail', scenarioIds: ['SCENE'],
      loadScenario: async () => new LowcodeDataSpaceAssembler(api.dataSpace.runtime, http).assemble({
        space: {dataSpaceId: 'SCENE', name: '工单'}, config, models: [formal], relations: [],
      }).dataSet})
    pages.add(page)
    await page.load()
    const pending = page.resolveView('SCENE@Orders@pending')!
    const detail = page.resolveView('SCENE@Orders@detail')!
    expect(pending.dataTable).toBe(detail.dataTable)
    expect(detail.dataTable).toMatchObject({modelBinding, resourceType: 'database-table', resourceId: source.sourceName})
    for (const view of [pending, detail]) {
      await view.loadFromServer()
      expect(view.rows.map(row => view.getPkKey(row))).toEqual(['K'])
      expect(view.selectedRows).toEqual([])
      expect(view.hasEditingChanges()).toBe(false)
    }
    return {page, pending, detail}
  }
  const spies = [vi.spyOn(catalog, 'config').mockImplementation(unavailable),
    vi.spyOn(catalog, 'source').mockImplementation(unavailable), vi.spyOn(catalog, 'selected').mockImplementation(unavailable)]
  try {
    const a = await open(activeApi(http), sourceA)
    const api = activeApi(http)
    enterSecondTenant(api)
    const b = await open(api, sourceB)
    expect(a.detail.dataTable).not.toBe(b.detail.dataTable)
    a.detail.setSelectedRows([a.detail.rows[0]!])
    b.pending.setSelectedRows([b.pending.rows[0]!])
    b.pending.updateEditingValue('K', 'assignee', 'draft')
    expect(b.detail.rows[0]?.['assignee']).toBe('')
    expect(b.detail.selectedRows).toEqual([])
    expect(a.pending.selectedRows).toEqual([])
    expect(a.pending.hasEditingChanges()).toBe(false)
    expect(a.detail.fieldAccess(a.detail.rows[0]!, 'assignee').write).toBe('denied')
    b.detail.updateEditingValue('K', 'assignee', 'worker')
    const ds = b.page.getDataSet('SCENE')!
    await expect(a.page.getDataSet('SCENE')!.saveRecord(b.detail,'K')).rejects.toThrow('DATA_SET_SAVE_IDENTITY')
    let release = () => {}
    http.saveGate = new Promise<void>(resolve => {release = resolve})
    const started = new Promise<void>(resolve => {http.saveStarted = resolve})
    if (outcome === 'lost') http.saveError = Error('lost detail receipt')
    const pending = Promise.allSettled([ds.saveRecord(b.detail,'K')])
    try {
      await Promise.race([started,pending.then(()=>{throw Error('未发出详情分派')})])
      const batchId = ds.saveJournal.batchId
      expect(batchId).toBeTruthy()
      await expect(ds.saveRecord(b.pending,'K')).rejects.toThrow('DATA_SET_SAVE_JOURNAL_ACTIVE')
      expect(ds.saveJournal.batchId).toBe(batchId)
      expect(b.pending.getEditingRow('K')?.['assignee']).toBe('draft')
      release()
      const [result] = await pending
      if (outcome === 'lost') {
        expect(result.status).toBe('rejected')
        expect(ds.saveJournal.views).toMatchObject([{viewId:'detail',state:'unknown'}])
        await expect(ds.saveRecord(b.pending,'K')).rejects.toThrow('DATA_SET_SAVE_JOURNAL_CONFLICT')
        expect(ds.saveJournal.batchId).toBe(batchId)
        expect(await ds.verifySaveJournal()).toMatchObject({batchId,completed:true})
      } else {
        expect(result).toMatchObject({status:'fulfilled',value:{savedCount:1,failedCount:0,
          viewResults:[{viewId:'detail',savedCount:1}]}})
      }
      expect(ds.saveJournal.views).toMatchObject([{viewId:'detail',confirmedCount:1}])
    } finally {release()}
    await b.detail.loadFromServer()
    expect(b.detail.rows[0]?.['assignee']).toBe('worker')
    expect(b.pending.getEditingRow('K')?.['assignee']).toBe('draft')
    expect(b.pending.selectedRows[0]).toBe(b.pending.rows[0])
    expect(a.detail.selectedRows[0]).toBe(a.detail.rows[0])
    expect(a.detail.rows[0]?.['assignee']).toBe('')
    b.page.dispose()
    a.page.dispose()
    const worker = activeApi(http)
    enterSecondTenant(worker, 'worker')
    const reopenedB = await open(worker, sourceB)
    const reopenedA = await open(activeApi(http), sourceA)
    for (const view of [reopenedB.pending, reopenedB.detail]) expect(view.rows[0]?.['assignee']).toBe('worker')
    for (const view of [reopenedA.pending, reopenedA.detail]) expect(view.rows[0]?.['assignee']).toBe('')
    expect(new Set([...pages].map(page => page.call.instanceId)).size).toBe(4)
    const reopened = reopenedB.page.getDataSet('SCENE')!
    reopenedB.detail.updateEditingValue('K', 'assignee', 'other')
    reopenedB.detail.dataTable!.resourceId = sourceA.sourceName
    await expect(reopened.saveRecord(reopenedB.detail, 'K')).rejects.toThrow('DATA_VIEW_QUERY_IDENTITY')
    expect(reopenedB.detail.getEditingPatch('K')).toEqual({assignee: 'other'})
    await expect(reopenedB.pending.loadFromServer()).rejects.toThrow('DATA_VIEW_QUERY_IDENTITY')
    expect(reopenedA.detail.rows[0]?.['assignee']).toBe('')
    expect(http.saveRequests).toHaveLength(1)
    expect(http.queryRequests.map(request => request.headers?.['tenant-id']))
      .toEqual(['test', 'test', ...Array(outcome === 'lost' ? 6 : 5).fill('second'), 'test', 'test'])
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  } finally {
    for (const spy of spies) spy.mockRestore()
    for (const page of pages) page.dispose()
  }
})

it('工单自动定位首行不触发分派，同键刷新后拒绝旧行，迟到查询不替换新选择', async () => {
  const http = new TicketHttp()
  const api = activeApi(http)
  enterSecondTenant(api)
  const ds = SparkData.createDataSet({scenarioId: 'SCENE', dataSetName: 'Orders', tables: {
    Orders: {tableName: 'Orders', modelBinding: {modelId: 'MODEL', modelName: 'Orders'},
      columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'assignee', type: 'string'}],
      views: {default: {autoLoad: false}, pending: {autoLoad: false, autoCurrentFirst: true, autoSelectFirst: false}}},
  }})
  const view = ds.getView('Orders', 'pending')!
  view.bindQueryExecutor(api.dataSpace.runtime)
  const service = createPageService()
  const invokeHostCommand = vi.fn(async () => undefined)
  const ctx = {getDataSet: () => ds, getDataSource: () => view, getRouter: () => null,
    resolveView: (binding: string) => binding === 'SCENE@Orders@pending' ? view : null,
    getPageService: () => service, invokeHostCommand}
  const action = {action: 'host-command', command: 'ticket.dispatch', input: {key: {$rowKey: true}}} as const
  let release = () => {}
  let pending: Promise<unknown> | undefined
  try {
    await view.loadFromServer()
    const old = view.rows[0]!
    expect(view.currentRow).toBe(old)
    expect(view.selectedRows).toEqual([])
    await executeActionDescriptor(action, ctx, {})
    expect(invokeHostCommand).not.toHaveBeenCalled()
    view.setSelectedRows([old])
    expect(view.selectedRows).toEqual([old])
    view.setSelectedRows([])
    await executeActionDescriptor(action, ctx, {})
    expect(invokeHostCommand).not.toHaveBeenCalled()
    http.queryGate = new Promise<void>(resolve => {release = resolve})
    const started = new Promise<void>(resolve => {http.queryStarted = resolve})
    pending = Promise.allSettled([view.loadFromServer()])
    await Promise.race([started, pending.then(() => {throw Error('旧查询未启动')})])
    http.queryGate = undefined
    await view.setFilter({field: 'rowid', operator: 'eq', value: 'K'})
    expect(http.queryRequests).toHaveLength(3)
    const fresh = view.rows[0]!
    expect(fresh).not.toBe(old)
    expect(view.getPkKey(fresh)).toBe('K')
    expect(view.selectedRows).toEqual([])
    view.setSelectedRows([fresh])
    release()
    await pending
    expect(view.rows[0]).toBe(fresh)
    expect(view.selectedRows[0]).toBe(fresh)
    await executeActionDescriptor(action, ctx, {scope: {row: old}})
    expect(invokeHostCommand).not.toHaveBeenCalled()
    await executeActionDescriptor(action, ctx, {scope: {row: fresh}})
    expect(invokeHostCommand).toHaveBeenCalledExactlyOnceWith('ticket.dispatch', {key: 'K'})
    expect(http.queryRequests).toHaveLength(3)
  } finally {release(); await pending; ds.destroy()}
})

it('同键工单只提交分派列，重查按新权限处理撤权和缺载荷，不推断未加载行删除', async () => {
  const http = new DataSpaceFixtureHttpClient()
  const api = activeApi(http)
  enterSecondTenant(api)
  const ds = SparkData.createDataSet({scenarioId: 'SCENE', dataSetName: 'Orders', tables: {
    Orders: {tableName: 'Orders', modelBinding: {modelId: 'MODEL', modelName: 'Orders'},
      columns: [{name: 'rowid', type: 'string', isPrimaryKey: true}, {name: 'assignee', type: 'string'},
        {name: 'status', type: 'string'}],
      views: {default: {autoLoad: false}, detail: {autoLoad: false, commitMode: 'staged', pageSize: 1}}},
  }})
  const view = ds.getView('Orders', 'detail')!
  view.bindQueryExecutor(api.dataSpace.runtime)
  const result = (assignee: string, permission: Record<string, unknown>) => ({primaryKeyField: 'rowid',
    data: {Count: 4, Items: [{rowid: 'K', status: 'open', assignee, ...permission}]}})
  http.queryResults = [
    result('', {lingma_sys_key: 'first', lingma_sys_params: {e: ['assignee'], d: false}}),
    result('worker', {}),
    result('worker', {lingma_sys_key: 'second', lingma_sys_params: {e: [], d: false}}),
  ]
  http.saveResult = {maplistedit: [{orders: [{rowid: 'K', assignee: 'worker'}]}]}
  try {
    await view.loadFromServer()
    expect(view.total).toBe(4)
    expect(view.rows).toHaveLength(1)
    expect(view.fieldAccess(view.rows[0]!, 'status').write).toBe('denied')
    view.updateEditingValue('K', 'assignee', 'worker')
    expect(await ds.saveRecord(view, 'K')).toMatchObject({savedCount: 1, failedCount: 0, deletedCount: 0})
    expect(http.saveRequests[0]?.data).toMatchObject([{TableName: 'Orders', CrudModel: {Added: [], Deleted: []}}])
    const body = http.saveRequests[0]?.data
    const table = Array.isArray(body) ? body[0] : undefined
    const crud = isRecord(table) ? table['CrudModel'] : undefined
    expect(isRecord(crud) ? crud['Changed'] : undefined).toEqual([{rowid: 'K', assignee: 'worker', lingma_sys_key: 'first'}])
    await view.loadFromServer()
    expect(view.rows[0]?.['assignee']).toBe('worker')
    // 仅记录普通实体当前兼容行为。缺载荷的服务语义待核，不执行写入。
    expect(view.fieldAccess(view.rows[0]!, 'assignee').write).toBe('allowed')
    await view.loadFromServer()
    expect(view.fieldAccess(view.rows[0]!, 'assignee').write).toBe('denied')
    view.updateEditingValue('K', 'assignee', 'other')
    await expect(ds.saveRecord(view, 'K')).rejects.toThrow('DATA_VIEW_SAVE_FIELD_DENIED')
    expect(http.queryRequests).toHaveLength(3)
    expect(http.saveRequests).toHaveLength(1)
  } finally {ds.destroy()}
})

it.each(['confirmed', 'lost', 'wrong-key', 'empty-key', 'array-key'])('工单分派发出后释放页面，原批次独立结算且新企业同键不受影响 (%s)', async outcome => {
  const http = new TicketHttp()
  const instances = new Set<string>()
  const open = ticketPageLoader(instances)
  const b = activeApi(http)
  enterSecondTenant(b)
  const original = await open(b)
  const ds = original.page.getDataSet('SCENE')!
  original.view.updateEditingValue('K', 'assignee', 'worker')
  let release = () => {}
  http.saveGate = new Promise<void>(resolve => {release = resolve})
  const started = new Promise<void>(resolve => {http.saveStarted = resolve})
  if (outcome === 'lost') http.saveError = Error('fixture receipt lost')
  if (outcome === 'wrong-key') http.receiptKey = 'OTHER'
  if (outcome === 'empty-key') http.receiptKey = ' '
  if (outcome === 'array-key') http.receiptKey = ['K']
  const pending = Promise.allSettled([ds.saveRecord(original.view, 'K')])
  try {
    await Promise.race([started, pending.then(() => {throw Error('未发出分派')})])
    const batchId = ds.saveJournal.batchId
    expect(batchId).toBeTruthy()
    original.page.dispose()
    expect(ds.destroyed).toBe(true)
    const next = await open(activeApi(http))
    try {
      release()
      const [result] = await pending
      expect(ds.saveJournal.batchId).toBe(batchId)
      expect(ds.saveJournal.views).toMatchObject([outcome !== 'confirmed'
        ? {state: 'unknown', confirmedCount: 0} : {state: 'applied', confirmedCount: 1}])
      expect(result.status).toBe('rejected')
      if (outcome === 'confirmed') expect(result).toMatchObject({reason: {message: expect.stringContaining('DATA_VIEW_RESULT_STALE')}})
      expect(next.page.getDataSet('SCENE')!.saveJournal.views).toEqual([])
      expect(next.view.rows[0]?.['assignee']).toBe('')
      const receiver = activeApi(http)
      enterSecondTenant(receiver, 'worker')
      const received = await open(receiver)
      try {expect(received.view.rows[0]?.['assignee']).toBe('worker')}
      finally {received.page.dispose()}
      if (!batchId) throw Error('缺少原分派批次')
      await expect(ds.verifySaveJournalAndRead({
        batchId, receiptViews: [original.view], readbackViews: [next.view],
      })).rejects.toThrow('DATA_SET_SAVE_JOURNAL_SCOPE')
      if (outcome !== 'confirmed') {
        expect(() => ds.releaseSettledSaveJournal(batchId)).toThrow('DATA_SET_SAVE_JOURNAL_ACTIVE')
        await expect(ds.verifySaveJournal()).rejects.toThrow('DATA_SET_SAVE_JOURNAL_SCOPE')
        expect(ds.saveJournal).toMatchObject({batchId, completed: false,
          views: [{viewId: 'detail', state: 'unknown', confirmedCount: 0}]})
      } else {
        expect(ds.releaseSettledSaveJournal(batchId).views).toEqual([])
      }
      expect(next.page.getDataSet('SCENE')!.saveJournal.views).toEqual([])
      expect(next.view.rows[0]?.['assignee']).toBe('')
      expect(instances.size).toBe(3)
      expect(http.saveRequests).toHaveLength(1)
      expect(http.queryRequests.map(request => request.headers?.['tenant-id'])).toEqual(['second', 'test', 'second'])
    } finally {next.page.dispose()}
  } finally {release(); await pending; original.page.dispose()}
})

it('B 已选同键工单时，A 的行和副本均不能触发跳转或目标查询', async () => {
  const http = new TicketHttp()
  const instances = new Set<string>()
  const open = ticketPageLoader(instances)
  const api = activeApi(http)
  enterSecondTenant(api)
  const a = await open(activeApi(http))
  try {
    const b = await open(api)
    try {
      b.view.setCurrentRowById('K')
      const local = b.view.currentRow!
      const foreignRow = a.view.rows[0]!
      expect(local).toEqual(foreignRow)
      const service = createPageService()
      const router = {push: vi.fn(async (path: string) => {
        const target = await open(api, path.slice('/dispatch/'.length))
        target.page.dispose()
      })}
      const ctx = {
        getDataSet: () => b.page.getDataSet(model.scenarioId) ?? null,
        getDataSource: () => b.view,
        resolveView: (binding: DataViewKey) => b.page.resolveView(binding) ?? null,
        getRouter: () => router, getPageService: () => service,
      }
      const navigate = (row: unknown) => executeActionDescriptor({
        action: 'navigate', path: '/dispatch/{rowid}', dataViewKey: 'SCENE@Orders@detail' as DataViewKey,
      }, ctx, {eventArgs: [row]})
      for (const row of [foreignRow, {...foreignRow}]) {
        await navigate(row)
        expect(router.push).not.toHaveBeenCalled()
        expect(http.queryRequests).toHaveLength(2)
      }
      expect(service.showMessage).toHaveBeenCalledTimes(2)
      await navigate(local)
      expect(router.push).toHaveBeenCalledExactlyOnceWith('/dispatch/K')
      expect(instances.size).toBe(3)
      expect(http.queryRequests.map(request => request.headers?.['tenant-id'])).toEqual(['test', 'second', 'second'])
      expect(http.saveRequests).toHaveLength(0)
    } finally {b.page.dispose()}
  } finally {a.page.dispose()}
})

it.each(['other', ''])('分派发出后再修改同字段为 "%s"，回执只确认原值', async later => {
  const http = new TicketHttp()
  const api = activeApi(http)
  enterSecondTenant(api)
  const open = ticketPageLoader(new Set())
  const {page, view} = await open(api)
  const ds = page.getDataSet('SCENE')!
  let release!: () => void
  http.saveGate = new Promise<void>(resolve => {release = resolve})
  const started = new Promise<void>(resolve => {http.saveStarted = resolve})
  try {
    view.updateEditingValue('K', 'assignee', 'worker')
    const pending = ds.saveRecord(view, 'K')
    await Promise.race([started, pending.then(() => {throw Error('未发出分派')})])
    view.updateEditingValue('K', 'assignee', later)
    release()
    expect(await pending).toMatchObject({savedCount: 1, failedCount: 0})
    expect(view.getEditingPatch('K')).toEqual({assignee: later})
    const reopened = await open(api)
    try {expect(reopened.view.rows[0]?.['assignee']).toBe('worker')}
    finally {reopened.page.dispose()}
    expect(view.discardEditingRows(['K'])).toBe(1)
    expect(view.rows[0]?.['assignee']).toBe('worker')
    expect(http.saveRequests).toHaveLength(1)
  } finally {release(); page.dispose()}
})

it.each(['switch','independent'])('同企业接单人重开同键工单与原分派批次独立核验 %s', async mode => {
  const http = new TicketHttp()
  const api = activeApi(http)
  const open = ticketPageLoader(new Set())
  enterSecondTenant(api)
  const sender = api.session.get()!
  const original = await open(api)
  const ds = original.page.getDataSet('SCENE')!
  try {
    original.view.updateEditingValue('K', 'assignee', 'worker')
    http.saveError = Error('fixture receipt lost')
    await expect(ds.saveRecord(original.view, 'K')).rejects.toThrow()
    const batchId = ds.saveJournal.batchId
    expect(batchId).toBeTruthy()
    expect(ds.saveJournal.views).toMatchObject([{state:'unknown', confirmedCount:0}])
    const receiver = mode === 'switch' ? api : activeApi(http)
    enterSecondTenant(receiver, 'worker')
    const received = await open(receiver)
    try {
      expect(received.view.rows[0]?.['assignee']).toBe('worker')
      expect(received.page.getDataSet('SCENE')!.saveJournal.views).toEqual([])
      expect(ds.saveJournal).toMatchObject({batchId, completed:false, views:[{state:'unknown', confirmedCount:0}]})
    } finally { received.page.dispose() }
    const reads = http.queryRequests.length
    if (mode === 'switch') {
      // 身份切回也不能恢复旧会话的原查询许可。
      for (const actor of ['worker', 'sender']) {
        if (actor === 'sender') api.session.save(sender)
        expect(await ds.verifySaveJournal()).toMatchObject({batchId, completed:false, views:[{state:'unknown', confirmedCount:0}]})
        expect(http.queryRequests).toHaveLength(reads)
      }
      const reopened = await open(api)
      try { expect(reopened.view.rows[0]?.['assignee']).toBe('worker') }
      finally { reopened.page.dispose() }
      expect(ds.saveJournal.completed).toBe(false)
    } else {
      expect(await ds.verifySaveJournal()).toMatchObject({batchId, completed:true, views:[{confirmedCount:1}]})
      expect(http.queryRequests.length).toBeGreaterThan(reads)
    }
    const a = await open(activeApi(http))
    try { expect(a.view.rows[0]?.['assignee']).toBe('') }
    finally { a.page.dispose() }
    expect(http.saveRequests).toHaveLength(1)
  } finally { original.page.dispose() }
})

it.each(['tenant','actor','null','undefined','removed','cleared','event-removed','current','original'])('核对同键工单的原调用和显式行范围 %s',async mode=>{
  const http = new TicketHttp()
  const api = activeApi(http)
  const first = api.session.get()!
  enterSecondTenant(api)
  const open = ticketPageLoader(new Set())
  const {page,view} = await open(api)
  try {
    view.setCurrentRowById('K')
    const row = view.currentRow!
    const scope = {row}
    const eventArgs = mode === 'event-removed' ? [row] : []
    if (mode === 'null' || mode === 'undefined') Reflect.set(scope,'row',mode === 'null' ? null : undefined)
    const service = createPageService()
    vi.mocked(service.showConfirm).mockImplementationOnce(async()=>{
      if (mode === 'tenant') api.session.save(first)
      if (mode === 'actor') enterSecondTenant(api,'another')
      if (mode === 'removed') Reflect.deleteProperty(scope,'row')
      if (mode === 'cleared') Reflect.set(scope,'row',null)
      if (mode === 'event-removed') eventArgs.length = 0
      return true
    })
    const router = {push:vi.fn(async (path:string)=>{
      const target = await open(api,path.slice('/dispatch/'.length))
      target.page.dispose()
    })}
    const action = {action:'navigate',path:'/dispatch/{rowid}',dataViewKey:'SCENE@Orders@detail' as DataViewKey} as const
    await executeActionDescriptor({action:'confirm',message:'打开工单',onConfirm:action},{
      getDataSet:()=>page.getDataSet(model.scenarioId) ?? null,getDataSource:()=>view,
      resolveView:binding=>page.resolveView(binding) ?? null,getRouter:()=>router,getPageService:()=>service,
    },mode === 'current' ? {} : {scope,eventArgs})
    if (mode === 'current' || mode === 'original') {
      expect(router.push).toHaveBeenCalledExactlyOnceWith('/dispatch/K')
      expect(http.queryRequests.map(request=>request.headers?.['tenant-id'])).toEqual(['second','second'])
    } else {
      expect(router.push).not.toHaveBeenCalled()
      expect(http.queryRequests).toHaveLength(1)
    }
    expect(http.saveRequests).toHaveLength(0)
  } finally {page.dispose()}
})

it('切企重开同键工单，缺设备编辑视图仍可用详情，旧装配迟到只释放自身',async()=>{
  const http=new TicketHttp(),api=activeApi(http)
  const device=()=>SparkData.createDataSet({scenarioId:'DEVICE',dataSetName:'Device',tables:{
    Device:{tableName:'Device',columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{},detail:{}}},
  }})
  const first=device(),second=device(),instances=new Set<string>()
  let start=()=>{},release=()=>{}
  const started=new Promise<void>(resolve=>{start=resolve})
  const pending=new Promise<void>(resolve=>{release=resolve})
  const load=vi.fn<()=>Promise<DataSet>>().mockImplementationOnce(async()=>{start();await pending;return first})
    .mockResolvedValueOnce(second)
  const open=ticketPageLoader(instances,load)
  const a=await open(api)
  const old=Promise.allSettled([a.page.ensureScenarioLoaded('DEVICE')])
  try{
    await started
    expect(a.view.fieldAccess(a.view.rows[0]!,'assignee').write).toBe('denied')
    a.page.dispose()
    enterSecondTenant(api)
    const b=await open(api)
    try{
      await b.page.ensureScenarioLoaded('DEVICE')
      const detail=b.page.resolveView('DEVICE@Device@detail')!
      expect(detail.queryContext).toEqual({active:false})
      expect(b.page.resolveView('DEVICE@Device@edit')).toBeUndefined()
      expect(b.view.queryContext).toEqual({orderKey:'K'})
      release()
      expect((await old)[0]?.status).toBe('rejected')
      expect(first.destroyed).toBe(true)
      expect(b.page.resolveView('DEVICE@Device@detail')).toBe(detail)
      expect(b.page.resolveView('SCENE@Orders@detail')).toBe(b.view)
      expect(b.view.getPkKey(b.view.rows[0]!)).toBe('K')
      expect(instances.size).toBe(2)
      expect(load).toHaveBeenCalledTimes(2)
      expect(http.queryRequests.map(r=>r.headers?.['tenant-id'])).toEqual(['test','second'])
      expect(http.saveRequests).toHaveLength(0)
    }finally{b.page.dispose()}
    expect(second.destroyed).toBe(true)
  }finally{release();await old;a.page.dispose()}
})

it('工单原查询拒绝无法原样传输的分派值，修正后仅派发一次', async () => {
  const http = new TicketHttp()
  const api = activeApi(http)
  enterSecondTenant(api)
  const runtime = api.dataSpace.runtime
  const context = await runtime.query(model)
  const assign = (assignee: unknown) => runtime.save({changes: [{identity: model, context,
    changes: {changed: [{rowid: 'K', assignee}]}}]})
  expect(() => context.buildSaveRequest({added: [{assignee: [NaN]}]})).toThrow('DATA_VIEW_SAVE_NON_FINITE')
  expect(context.prepareSaveChanges({changed: [{rowid: 'K', assignee: null}]}).changed).toEqual([{rowid: 'K', assignee: null}])
  expect(context.prepareSaveChanges({added: [{amount: 0, active: false}]}).added).toEqual([{amount: 0, active: false}])
  await expect(assign(Infinity)).rejects.toThrow('DATA_VIEW_SAVE_NON_FINITE')
  await expect(assign({ids: [-Infinity]})).rejects.toThrow('DATA_VIEW_SAVE_NON_FINITE')
  expect(http.saveRequests).toHaveLength(0)
  const receipts = await assign('worker')
  expect(receipts[0]?.context.rows).toEqual([{rowid: 'K', assignee: 'worker'}])
  expect(http.saveRequests).toHaveLength(1)
})

it('原值为 null 时不丢弃嵌套溢出差异，也不夹带同笔有效更新', async () => {
  const http = new DataSpaceFixtureHttpClient()
  const runtime = activeApi(http).dataSpace.runtime
  http.queryResults = [{primaryKeyField: 'rowid', data: {Count: 1, Items: [{rowid: 'K', amount: [null], status: 'open',
    lingma_sys_key: 'fixture', lingma_sys_params: {e: ['amount', 'status'], d: false}}]}}]
  const context = await runtime.query(model)
  const changes = {changed: [{rowid: 'K', amount: [NaN], status: 'closed'}]}
  await expect(runtime.save({changes: [{identity: model, context, changes}]})).rejects.toThrow('DATA_VIEW_SAVE_NON_FINITE')
  expect(http.saveRequests).toHaveLength(0)
  expect(runtime.hasUnconfirmedSave(context)).toBe(false)
})

it('两行工单回执缺少原键时不按返回位置配对', async () => {
  const http = new DataSpaceFixtureHttpClient()
  const runtime = activeApi(http).dataSpace.runtime
  const changed = ['A', 'B'].map(rowid => ({rowid, assignee: `worker-${rowid}`}))
  http.queryResults = [{primaryKeyField: 'rowid', data: {Count: 2, Items: changed.map(({rowid}) => ({
    rowid, assignee: '', lingma_sys_key: `fixture-${rowid}`, lingma_sys_params: {e: ['assignee'], d: false},
  }))}}]
  const context = await runtime.query(model)
  http.saveResult = {maplistedit: [{orders: [{assignee: 'worker-B'}, {assignee: 'worker-A'}]}]}
  await expect(runtime.save({changes: [{identity: model, context, changes: {changed}}]})).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
  expect(runtime.hasUnconfirmedSave(context)).toBe(true)
  expect(http.saveRequests).toHaveLength(1)
})

it('企业和调用之间的同键工单不能借行对象切换选择或取消本次选择', async () => {
  const http = new TicketHttp(), instances = new Set<string>()
  const open = ticketPageLoader(instances)
  const api = activeApi(http)
  enterSecondTenant(api)
  const a = await open(activeApi(http))
  const previous = await open(api)
  const old = previous.view.rows[0]!
  previous.page.dispose()
  const b = await open(api)
  try {
    const stale = b.view.rows[0]!
    await b.view.loadFromServer()
    const local = b.view.rows[0]!
    expect(local).not.toBe(stale)
    const other = b.page.resolveView('SCENE@Orders@default')!
    other.bindQueryExecutor(api.dataSpace.runtime)
    await other.loadFromServer()
    b.view.setCurrentRow(null)
    b.view.clearSelectedRows()
    b.view.updateEditingValue('K', 'assignee', 'draft')
    for (const row of [a.view.rows[0]!, {...a.view.rows[0]!}, old, stale, other.rows[0]!]) {
      b.view.setCurrentRow(row)
      expect(b.view.currentRow).toBeNull()
      b.view.setSelectedRows([local, row])
      expect(b.view.selectedRows).toEqual([])
      expect(b.view.addSelectedRows([row])).toBe(0)
      b.view.setSelectedRows([local])
      expect(b.view.removeSelectedRows([row])).toBe(0)
      expect(b.view.selectedRows[0]).toBe(local)
      b.view.clearSelectedRows()
    }
    expect(b.view.setCurrentRowById('K')).toBe(true)
    expect(b.view.currentRow).toBe(local)
    expect(b.view.getEditingPatch('K')).toEqual({assignee: 'draft'})
    expect(a.view.hasEditingChanges()).toBe(false)
    expect(other.hasEditingChanges()).toBe(false)
    expect(http.saveRequests).toHaveLength(0)
    expect(instances.size).toBe(3)
  } finally {a.page.dispose(); b.page.dispose()}
})
