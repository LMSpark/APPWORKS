import {describe, expect, it, vi} from 'vitest'
import { DataSpaceRuntimeApi, DataSet, buildRuntimeDataSetPlanText, compileRuntimeDataSetPlan, parseRuntimeDataSetPlanFile } from '@spark-appworks/spark-data'
import type { DataSpaceDesignApi } from '@/platform-adapters/api'
import {ProjectWorkspace} from '@spark-appworks/spark-project-model'
import {HttpClientBase, isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {LowcodeDataSpaceAssembler} from '../../../../src/platform-adapters/data-space/assembler'

type FormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>
const model: FormalModel = {id: 'MODEL', name: 'Orders', metaName: 'Orders', sourceName: 'PhysicalOrders',
  sourceId: 'DB', sourceType: 'table', primaryKey: 'id', businessMain: false, raw: {},
  fields: ['id', 'title'].map(name => ({id: `FIELD-${name}`, modelId: 'MODEL', name, canonicalName: name,
    type: 'string', primaryKey: name === 'id', description: name, output: true, computed: false,
    order: 0, orderType: '', raw: {}}))}

class SubmitHttp extends HttpClientBase {
  readonly requests: RequestConfig[] = []
  query: unknown = {primaryKeyField: 'id', allowAdd: false, data: {Items: [{id: 'A', title: 'Before',
    lingma_sys_key: 'SIGNED', lingma_sys_params: {r: ['id', 'title'], e: ['title'], d: true}}], Count: 1}}
  receipt: unknown = {maplistedit: [{PhysicalOrders: [{id: 'A', title: 'Accepted'}]}]}
  queryResponse?: (config: RequestConfig) => Promise<unknown>
  saveResponse?: () => Promise<unknown>
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requests.push(config)
    return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200,
      Result: Array.isArray(config.data) ? this.saveResponse ? await this.saveResponse() : this.receipt
        : this.queryResponse ? await this.queryResponse(config) : this.query}}
  }
}

type SubmitRuntime = Readonly<{http: SubmitHttp; runtime: DataSpaceRuntimeApi}>

function fixture(scenarioId = 'SPACE', descriptor = model) {
  let stored: string | null = null
  const workspace = () => new ProjectWorkspace({projectId: 'APP',
    blueprint: {},
    scenarioViews: {readScope: () => 'SCOPE', readText: async () => stored,
      writeText: async (_id, text) => {stored = text}},
  })
  const text = (configuration: Record<string, unknown> = {}) => JSON.stringify({scenarioId, tables: {
    Orders: {modelBinding: {modelId: descriptor.id, modelName: descriptor.metaName}, ...configuration,
      views: {default: {commitMode: 'staged'}, detail: {commitMode: 'staged'}}},
  }})
  const reopen = async (shared?: SubmitRuntime) => {
    const owner = workspace()
    const file = await owner.loadScenarioViews({scenarioId})
    const http = shared?.http ?? new SubmitHttp()
    const runtime = shared?.runtime ?? new DataSpaceRuntimeApi({http, readScope: () => ({token: 'SCOPE', headers: {'X-AppId': 'APP'}})})
    const {dataSet} = new LowcodeDataSpaceAssembler(runtime, http).assemble({config: file.value,
      space: {dataSpaceId: scenarioId, name: 'Orders space'}, models: [descriptor], relations: []})
    return {owner, file, http, runtime, dataSet, view: dataSet.getView('Orders', 'detail')!, table: dataSet.getTable('Orders')!}
  }
  const save = async (configuration: Record<string, unknown>, shared?: SubmitRuntime) => {
    const owner = workspace()
    const file = await owner.createScenarioViews({scenarioId, text: text(configuration)})
    await owner.saveScenarioViews({scenarioId})
    expect(file.isDirty).toBe(false)
    return reopen(shared)
  }
  return {save, reopen, text}
}

describe('persisted DataTable submission configuration', () => {
  it('requires the original receipt after reopening the saved model strategy even when the value matches', async () => {
    const runtime = await fixture().save({crudConfig: {requireOriginalReceipt: true}})
    try {
      await runtime.view.loadFromServer()
      await runtime.view.editRowById('A', {title: 'Changed'})
      runtime.http.receipt = {}
      await expect(runtime.view.saveChanges()).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
      runtime.http.query = {primaryKeyField: 'id', data: {Count: 1, Items: [{id: 'A', title: 'Changed',
        lingma_sys_key: 'SIGNED', lingma_sys_params: {r: ['id', 'title'], e: ['title'], d: true}}]}}
      await expect(runtime.view.saveChanges()).rejects.toThrow('SPARK_SAVE_RECOVERY_OUTCOME_REQUIRED')
      expect(runtime.view.hasUnconfirmedSaveFor(['A'])).toBe(true)
      expect(runtime.http.requests.filter(request => Array.isArray(request.data))).toHaveLength(1)
      expect(runtime.http.requests.at(-1)?.data).toMatchObject({Table: [{Name: 'Orders',
        Filter: {Field: 'id', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['A']}}}]})
    } finally {runtime.dataSet.destroy()}
  })

  it('saves only the changed row from one page without querying unopened views or deleting unloaded rows', async () => {
    const f = await fixture().save({})
    try {
      f.http.query = {primaryKeyField: 'id', allowAdd: false, data: {Items: [
        {id: 'A', title: 'Before', lingma_sys_key: 'SIGNED', lingma_sys_params: {r: ['id', 'title'], e: ['title'], d: true}},
        {id: 'B', title: 'Untouched', lingma_sys_key: 'SIGNED-B', lingma_sys_params: {r: ['id', 'title'], e: ['title'], d: true}},
      ], Count: 100}}
      const unopened = f.dataSet.getView('Orders', 'default')!
      const unused = f.dataSet.addTable('UnopenedMetadata', [{name: 'id', type: 'string', isPrimaryKey: true}]).getOrCreateView('default')
      const unreadState = [unopened.requestState, unused.requestState]
      await f.view.loadFromServer({page: 1, pageSize: 2})
      expect(f.view.rows).toHaveLength(2)
      expect(f.view.total).toBe(100)
      f.view.updateEditingValue('A', 'title', 'Changed')

      await expect(f.dataSet.saveChanges()).resolves.toMatchObject({success: true,
        data: {createdCount: 0, savedCount: 1, deletedCount: 0, failedCount: 0}})
      expect(f.http.requests).toHaveLength(2)
      expect(f.http.requests[1]).toMatchObject({url: '/api/DataOperation/BatchTableOperateRequestByCRUD'})
      expect(f.http.requests[1]?.data).toEqual([{TableName: 'Orders', CrudModel: {
        Added: [], Changed: [{id: 'A', title: 'Changed', lingma_sys_key: 'SIGNED'}], Deleted: [],
      }}])
      expect(f.view.rows.find(row => row['id'] === 'B')?.['title']).toBe('Untouched')
      expect(f.view.rows.find(row => row['id'] === 'A')?.['title']).toBe('Accepted')
      expect(f.view.total).toBe(100)
      expect([unopened.requestState, unused.requestState]).toEqual(unreadState)
      expect(unopened.rows).toEqual([])
      expect(unused.rows).toEqual([])
      expect(f.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(f.file.isDirty).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it('applies the shared table timeout to the default formal query', async () => {
    const f = await fixture().save({crudConfig: {timeout: 1234}})
    try {
      await f.view.loadFromServer()
      expect(f.http.requests[0]).toMatchObject({url: '/api/DataOperation/GetData', timeout: 1234})
      expect(f.view.rows[0]?.['title']).toBe('Before')
    } finally {f.dataSet.destroy()}
  })

  it('saves and reopens the list endpoint then retains formal query permissions and signed submission', async () => {
    const f = await fixture().save({api: {list: {url: '/api/orders/list', method: 'POST',
      headers: {'X-Query-Profile': 'editor'}, params: {source: 'design'}}}, crudConfig: {timeout: 4321}})
    try {
      await f.view.loadFromServer()
      expect(f.http.requests[0]).toMatchObject({url: '/api/orders/list', method: 'POST', timeout: 4321,
        params: {source: 'design'}, headers: {'X-AppId': 'APP', 'x-FormKey': 'SPACE', 'x-query-profile': 'editor'},
        retry: 0, cache: false, data: {OutputFieldMode: 'REQUEST', Table: [{Name: 'Orders'}]}})
      expect(f.view.fieldAccess(f.view.rows[0]!, 'title').write).toBe('allowed')
      await f.view.editRowById('A', {title: 'Changed'})
      await expect(f.view.saveChanges()).resolves.toMatchObject({success: true, data: {savedCount: 1}})
      expect(f.http.requests.at(-1)).toMatchObject({url: '/api/DataOperation/BatchTableOperateRequestByCRUD',
        data: [{TableName: 'Orders', CrudModel: {Changed: [{id: 'A', title: 'Changed', lingma_sys_key: 'SIGNED'}]}}]})
      expect(f.view.rows[0]?.['title']).toBe('Accepted')
    } finally {f.dataSet.destroy()}
  })
  it('captures one list configuration for every page and applies later changes only to a new query', async () => {
    const f = await fixture().save({api: {list: {url: '/api/first', params: {revision: 1}}}, crudConfig: {timeout: 1000}})
    try {
      let page = 0
      f.http.queryResponse = async request => {
        page++
        const body = request.data
        expect(isRecord(body) && body['PageParam']).toBeTruthy()
        if (page === 1) {
          f.table.setApi({list: {url: '/api/next', params: {revision: 2}}})
          f.table.setCrudConfig({timeout: 2000})
        }
        return {primaryKeyField: 'id', allowAdd: false, data: {Items: [{id: String(page), title: `Page ${page}`,
          lingma_sys_key: `SIGNED-${page}`, lingma_sys_params: {e: ['title']}}], Count: 2}}
      }
      await f.view.loadFromServer({allPages: true, pageSize: 1})
      expect(f.view.rows.map(row => row['id'])).toEqual(['1', '2'])
      expect(f.http.requests).toHaveLength(2)
      for (const request of f.http.requests) {
        expect(request).toMatchObject({url: '/api/first', timeout: 1000, params: {revision: 1}})
      }
      expect(f.dataSet.getView('Orders', 'default')?.rows).toEqual([])
      delete f.http.queryResponse
      await f.view.loadFromServer()
      expect(f.http.requests.at(-1)).toMatchObject({url: '/api/next', timeout: 2000, params: {revision: 2}})
      expect(f.file.getText()).toContain('/api/first')
      expect(f.file.isDirty).toBe(false)
    } finally {f.dataSet.destroy()}
  })

  it.each(['equivalent', 'url', 'headers', 'params', 'timeout'] as const)('keys read-only in-flight queries by effective %s configuration', async difference => {
    const storage = fixture()
    const first = await storage.save({api: {list: {url: '/api/list', headers: {'X-Profile': 'one'},
      params: {a: 1, b: 2}}}, crudConfig: {timeout: 1000}})
    const second = await storage.reopen(first)
    const pending: Array<(value: unknown) => void> = []
    const loads: Promise<unknown>[] = []
    try {
      second.table.setApi({list: {url: difference === 'url' ? '/api/other' : '/api/list', method: 'POST',
        headers: {'x-profile': difference === 'headers' ? 'two' : 'one'},
        params: {b: 2, a: difference === 'params' ? 2 : 1}}})
      second.table.setCrudConfig({timeout: difference === 'timeout' ? 2000 : 1000})
      first.view.queryConfig = {outputType: 'Navigation'}
      second.view.queryConfig = {outputType: 'Navigation'}
      first.http.queryResponse = () => new Promise(resolve => {pending.push(resolve)})
      loads.push(first.view.loadFromServer(), second.view.loadFromServer())
      const count = difference === 'equivalent' ? 1 : 2
      await vi.waitFor(() => expect(pending).toHaveLength(count))
      pending.forEach((resolve, index) => resolve({primaryKeyField: 'id', allowAdd: false, data: {
        Items: [{id: 'A', title: `Result ${index}`, lingma_sys_key: `SIGNED-${index}`, lingma_sys_params: {e: ['title']}}], Count: 1}}))
      await Promise.all(loads)
      expect(first.http.requests).toHaveLength(count)
      expect(first.view.rows[0]?.['title']).toBe('Result 0')
      expect(second.view.rows[0]?.['title']).toBe(`Result ${count - 1}`)
      expect(first.view.rows[0]).not.toBe(second.view.rows[0])
      expect(first.view.editActionState(first.view.rows[0]!)).not.toBe('enabled')
      expect(second.view.editActionState(second.view.rows[0]!)).not.toBe('enabled')
    } finally {
      pending.forEach(resolve => resolve(first.http.query))
      await Promise.allSettled(loads)
      first.dataSet.destroy(); second.dataSet.destroy()
    }
  })

  it('keeps old results non-writable after a configured query failure and recovers through a fresh query', async () => {
    const f = await fixture().save({api: {list: {url: '/api/list'}}})
    try {
      await f.view.loadFromServer()
      const original = f.view.rows
      f.http.queryResponse = async () => {throw new Error('query failed')}
      await expect(f.view.loadFromServer()).rejects.toThrow('query failed')
      expect(f.http.requests).toHaveLength(2)
      expect(f.view.rows).toBe(original)
      expect(f.view.fieldAccess(original[0]!, 'title').write).toBe('denied')
      await expect(f.view.editRowById('A', {title: 'Forbidden'})).rejects.toThrow('DATA_VIEW_RESULT_STALE')
      delete f.http.queryResponse
      await f.view.loadFromServer()
      expect(f.view.fieldAccess(f.view.rows[0]!, 'title').write).toBe('allowed')
    } finally {f.dataSet.destroy()}
  })

  it('captures the query route before waiting for an in-flight save', async () => {
    const f = await fixture().save({api: {list: {url: '/api/before'}}})
    let release: ((value: unknown) => void) | undefined
    const operations: Promise<unknown>[] = []
    try {
      await f.view.loadFromServer()
      await f.view.editRowById('A', {title: 'Changed'})
      f.http.saveResponse = () => new Promise(resolve => {release = resolve})
      operations.push(f.view.saveChanges())
      await vi.waitFor(() => expect(release).toBeDefined())
      const other = f.dataSet.getView('Orders', 'default')!
      operations.push(other.loadFromServer())
      f.table.setApi({list: {url: '/api/after'}})
      release!(f.http.receipt)
      await Promise.all(operations)
      expect(f.http.requests.map(request => request.url)).toEqual([
        '/api/before', '/api/DataOperation/BatchTableOperateRequestByCRUD', '/api/before',
      ])
      await other.loadFromServer()
      expect(f.http.requests.at(-1)?.url).toBe('/api/after')
    } finally {
      release?.(f.http.receipt)
      await Promise.allSettled(operations)
      f.dataSet.destroy()
    }
  })

  it('retains returned field restrictions at a configured list endpoint', async () => {
    const f = await fixture().save({api: {list: {url: '/api/list'}}})
    try {
      f.http.query = {primaryKeyField: 'id', allowAdd: false, data: {Items: [{id: 'A', title: 'Hidden',
        lingma_sys_key: 'SIGNED', lingma_sys_params: {h: ['title'], e: []}}], Count: 1}}
      await f.view.loadFromServer()
      expect(f.view.fieldAccess(f.view.rows[0]!, 'title')).toMatchObject({read: 'invisible', write: 'denied'})
      expect(f.view.rows[0]).not.toHaveProperty('lingma_sys_key')
    } finally {f.dataSet.destroy()}
  })

  it('restores the default list route after removing configuration and reopening its file', async () => {
    const storage = fixture()
    const before = await storage.save({api: {list: {url: '/api/list'}}, crudConfig: {timeout: 1234}})
    try {
      before.file.setText(storage.text())
      await before.owner.saveScenarioViews({scenarioId: 'SPACE'})
      const after = await storage.reopen()
      try {
        await after.view.loadFromServer()
        expect(after.http.requests[0]?.url).toBe('/api/DataOperation/GetData')
        expect(after.http.requests[0]?.timeout).toBeUndefined()
        expect(before.table.api?.list?.url).toBe('/api/list')
      } finally {after.dataSet.destroy()}
    } finally {before.dataSet.destroy()}
  })

  it('rejects a runtime list header that collides with a current request header before I/O', async () => {
    const http = new SubmitHttp()
    const runtime = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'SCOPE', headers: {'X-Profile': 'runtime'}})})
    const storage = fixture()
    const created = await storage.save({})
    const f = await storage.reopen({http, runtime})
    try {
      f.table.setApi({list: {url: '/api/list', headers: {'x-profile': 'override'}}})
      await expect(f.view.loadFromServer()).rejects.toThrow('不能覆盖运行请求头')
      expect(http.requests).toHaveLength(0)
    } finally {created.dataSet.destroy(); f.dataSet.destroy()}
  })

  it('saves and reopens table configuration then uses it for an actual signed model update', async () => {
    const storage = fixture()
    const runtime = await storage.save({api: {update: {url: '/api/orders/save', method: 'POST',
      headers: {'X-Save-Profile': 'editor'}, params: {source: 'design'}}}, crudConfig: {timeout: 4321}})
    const other = await storage.reopen()
    try {
      expect(runtime.table.api?.update?.url).toBe('/api/orders/save')
      expect(runtime.view.dataTable).toBe(runtime.dataSet.getView('Orders', 'default')?.dataTable)
      expect(runtime.table.api).not.toBe(other.table.api)
      await runtime.view.loadFromServer()
      expect(await runtime.view.editRowById('A', {title: 'Changed'})).toBe(true)
      await expect(runtime.view.saveChanges()).resolves.toMatchObject({success: true, data: {savedCount: 1}})
      expect(runtime.http.requests.at(-1)).toMatchObject({url: '/api/orders/save', method: 'POST', timeout: 4321,
        params: {source: 'design'}, headers: {'X-AppId': 'APP', 'x-FormKey': 'SPACE', 'x-save-profile': 'editor'},
        retry: 0, cache: false,
        data: [{TableName: 'Orders', CrudModel: {Added: [], Changed: [{id: 'A', title: 'Changed', lingma_sys_key: 'SIGNED'}], Deleted: []}}]})
      expect(runtime.view.rows[0]?.['title']).toBe('Accepted')
      expect(runtime.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(other.table.api?.update?.url).toBe('/api/orders/save')
    } finally {runtime.dataSet.destroy(); other.dataSet.destroy()}
  })

  it.each(['create', 'delete'] as const)('uses the %s endpoint and its actual action receipt', async operation => {
    const runtime = await fixture().save({api: {[operation]: {url: `/api/orders/${operation}`, method: 'POST'}}})
    try {
      runtime.http.query = {primaryKeyField: 'id', allowAdd: true, lingma_sys_key: 'TABLE-SIGNED',
        data: {Items: [{id: 'A', title: 'Before', lingma_sys_key: 'SIGNED',
          lingma_sys_params: {r: ['id', 'title'], e: ['title'], d: true}}], Count: 1}}
      await runtime.view.loadFromServer()
      if (operation === 'create') {
        await runtime.view.addRowWithIdentity({field: 'id', value: 'B'}, {title: 'Created'})
        runtime.http.receipt = {maplistadd: [{PhysicalOrders: [{id: 'B', title: 'Created'}]}]}
        runtime.http.queryResponse = async () => ({primaryKeyField: 'id', data: {Items: [
          {id: 'B', title: 'Created', lingma_sys_key: 'CREATED-ROW-SIGNED', lingma_sys_params: {e: ['title'], d: true}},
        ], Count: 1}})
      } else {
        await runtime.view.removeRow('A')
        runtime.http.receipt = {maplistdelete: [{PhysicalOrders: [{id: 'A'}]}]}
      }
      await expect(runtime.dataSet.saveChanges()).resolves.toMatchObject({success: true,
        data: operation === 'create' ? {createdCount: 1} : {deletedCount: 1}})
      const writes = runtime.http.requests.filter(request => Array.isArray(request.data))
      expect(writes).toHaveLength(1)
      const request = writes[0]
      expect(request?.url).toBe(`/api/orders/${operation}`)
      expect(JSON.stringify(request?.data)).toContain(operation === 'create' ? 'TABLE-SIGNED' : 'SIGNED')
      expect(runtime.http.requests.map(request => request.url)).toEqual(operation === 'create'
        ? ['/api/DataOperation/GetData', '/api/orders/create', '/api/DataOperation/GetData']
        : ['/api/DataOperation/GetData', '/api/orders/delete'])
      if (operation === 'create') {
        expect(runtime.http.requests.at(-1)?.data).toMatchObject({Table: [{Name: 'Orders', Filter: {
          Field: 'id', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['B']},
        }}]})
        expect(runtime.view.hasPendingSavedRowPermissions).toBe(false)
        const created = runtime.view.rows.find(row => row['id'] === 'B')!
        expect(runtime.view.fieldAccess(created, 'title').write).toBe('allowed')
        expect(created).not.toHaveProperty('lingma_sys_key')
      }
      expect(runtime.view.dirtyTracking.hasPendingChanges()).toBe(false)
      expect(runtime.view.rows).toHaveLength(operation === 'create' ? 2 : 0)
    } finally {runtime.dataSet.destroy()}
  })

  it('rejects incompatible active routes before any write and retains all pending changes', async () => {
    const runtime = await fixture().save({api: {create: {url: '/api/create'}, update: {url: '/api/update'}}})
    try {
      runtime.http.query = {primaryKeyField: 'id', allowAdd: true, lingma_sys_key: 'TABLE-SIGNED',
        data: {Items: [{id: 'A', title: 'Before', lingma_sys_key: 'SIGNED', lingma_sys_params: {e: ['title']}}], Count: 1}}
      await runtime.view.loadFromServer()
      await runtime.view.addRowWithIdentity({field: 'id', value: 'B'}, {title: 'Created'})
      await runtime.view.editRowById('A', {title: 'Changed'})
      await expect(runtime.view.saveChanges()).rejects.toThrow('SPARK_SAVE_CONFIG_CONFLICT')
      expect(runtime.http.requests).toHaveLength(1)
      expect(runtime.view.dirtyTracking.isPendingCreate('B')).toBe(true)
      expect(runtime.view.dirtyTracking.isDirty('A')).toBe(true)
      runtime.table.setApi({create: {url: '/api/both'}, update: {url: '/api/both'}})
      runtime.http.receipt = {maplistadd: [{PhysicalOrders: [{id: 'B', title: 'Created'}]}],
        maplistedit: [{PhysicalOrders: [{id: 'A', title: 'Accepted'}]}]}
      runtime.http.queryResponse = async () => ({primaryKeyField: 'id', data: {Items: [
        {id: 'B', title: 'Created', lingma_sys_key: 'CREATED-ROW-SIGNED', lingma_sys_params: {e: ['title']}},
      ], Count: 1}})
      await expect(runtime.view.saveChanges()).resolves.toMatchObject({success: true, data: {createdCount: 1, savedCount: 1}})
      const writes = runtime.http.requests.filter(request => Array.isArray(request.data))
      expect(writes).toHaveLength(1)
      expect(writes[0]?.url).toBe('/api/both')
      expect(runtime.http.requests.map(request => request.url)).toEqual([
        '/api/DataOperation/GetData', '/api/both', '/api/DataOperation/GetData',
      ])
      expect(runtime.http.requests.at(-1)?.data).toMatchObject({Table: [{Name: 'Orders', Filter: {
        Field: 'id', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['B']},
      }}]})
      expect(runtime.view.hasPendingSavedRowPermissions).toBe(false)
      expect(runtime.view.rows.find(row => row['id'] === 'A')?.['title']).toBe('Accepted')
      expect(runtime.view.fieldAccess(runtime.view.rows.find(row => row['id'] === 'B')!, 'title').write).toBe('allowed')
    } finally {runtime.dataSet.destroy()}
  })

  it('uses each submitting table and its original query when both instances have the same list configuration', async () => {
    const storage = fixture()
    const first = await storage.save({api: {update: {url: '/api/first'}}})
    const second = await storage.reopen(first)
    try {
      second.table.setApi({update: {url: '/api/second'}})
      let queries = 0
      first.http.queryResponse = async () => {
        const index = ++queries
        return {primaryKeyField: 'id', allowAdd: false, data: {Items: [{id: `Order-${index}`, title: 'Before',
          lingma_sys_key: `SIGNED-${index}`, lingma_sys_params: {e: ['title']}}], Count: 1}}
      }
      await Promise.all([first.view.loadFromServer(), second.view.loadFromServer()])
      expect(first.http.requests.map(request => request.url)).toEqual([
        '/api/DataOperation/GetData', '/api/DataOperation/GetData',
      ])
      const orderedViews = [first.view, second.view]
      for (const [offset, view] of orderedViews.entries()) {
        const sequence = offset + 1
        const id = `Order-${sequence}`
        const title = `Changed-${sequence}`
        expect(view.rows[0]?.['id']).toBe(id)
        expect(view.rows[0]).not.toHaveProperty('lingma_sys_key')
        expect(await view.editRowById(id, {title})).toBe(true)
        first.http.receipt = {maplistedit: [{PhysicalOrders: [{id, title}]}]}
        await expect(view.saveChanges()).resolves.toMatchObject({success: true, data: {savedCount: 1}})
        expect(view.rows[0]?.['title']).toBe(title)
      }
      expect(first.http.requests.slice(2)).toMatchObject(['/api/first', '/api/second'].map((url, offset) => {
        const index = offset + 1
        return {url, data: [{CrudModel: {Changed: [{id: `Order-${index}`, title: `Changed-${index}`,
          lingma_sys_key: `SIGNED-${index}`}]}}]}
      }))
    } finally {first.dataSet.destroy(); second.dataSet.destroy()}
  })

  it('keeps the original capture after an invalid receipt even if a fresh query returns the old value', async () => {
    const storage = fixture()
    const runtime = await storage.save({api: {update: {url: '/api/orders/save'}}, crudConfig: {retryCount: 0, validateData: true}})
    try {
      await runtime.view.loadFromServer()
      await runtime.view.editRowById('A', {title: 'Changed'})
      runtime.http.receipt = {}
      await expect(runtime.view.saveChanges()).rejects.toThrow()
      expect(runtime.http.requests).toHaveLength(2)
      expect(runtime.view.dirtyTracking.isDirty('A')).toBe(true)
      expect(runtime.view.hasUnconfirmedSave).toBe(true)
      await expect(runtime.view.saveChanges()).rejects.toThrow('SPARK_SAVE_UNVERIFIABLE')
      expect(runtime.http.requests).toHaveLength(3)
      const fresh = await storage.reopen(runtime)
      try {
        expect((await fresh.view.loadFromServer()).success).toBe(true)
        expect(fresh.view.rows[0]).toMatchObject({id: 'A', title: 'Before'})
      } finally {fresh.dataSet.destroy()}
      expect(runtime.view.hasUnconfirmedSaveFor(['A'])).toBe(true)
      expect(runtime.view.dirtyTracking.isDirty('A')).toBe(true)
      expect(runtime.view.rows[0]).toMatchObject({id: 'A', title: 'Changed'})
      expect(runtime.http.requests.filter(request => request.url === '/api/orders/save')).toHaveLength(1)
    } finally {runtime.dataSet.destroy()}
  })

  it('uses the updated table route for the next edit after a confirmed receipt', async () => {
    const runtime = await fixture().save({api: {update: {url: '/api/orders/save'}}, crudConfig: {retryCount: 0, validateData: true}})
    try {
      await runtime.view.loadFromServer()
      await runtime.view.editRowById('A', {title: 'Changed'})
      runtime.http.receipt = {maplistedit: [{PhysicalOrders: [{id: 'A', title: 'Accepted'}]}]}
      await runtime.view.saveChanges()
      expect(runtime.http.requests.at(-1)?.url).toBe('/api/orders/save')
      expect(runtime.view.rows[0]?.['title']).toBe('Accepted')
      runtime.table.setApi({update: {url: '/api/next'}})
      await runtime.view.editRowById('A', {title: 'Next'})
      runtime.http.receipt = {maplistedit: [{PhysicalOrders: [{id: 'A', title: 'Next'}]}]}
      await runtime.view.saveChanges()
      expect(runtime.http.requests.at(-1)?.url).toBe('/api/next')
      expect(runtime.view.rows[0]?.['title']).toBe('Next')
    } finally {runtime.dataSet.destroy()}
  })

  it('removes persisted submission configuration and restores the default owner route on reopen', async () => {
    const storage = fixture()
    const previous = await storage.save({api: {update: {url: '/api/custom'}}, crudConfig: {timeout: 1234}})
    try {
      previous.file.setText(storage.text())
      await previous.owner.saveScenarioViews({scenarioId: 'SPACE'})
      const current = await storage.reopen()
      try {
        expect(current.table.api).toBeUndefined()
        expect(current.table.crudConfig).toBeUndefined()
        await current.view.loadFromServer()
        await current.view.editRowById('A', {title: 'Changed'})
        await current.view.saveChanges()
        expect(current.http.requests.at(-1)?.url).toBe('/api/DataOperation/BatchTableOperateRequestByCRUD')
        expect(previous.table.api?.update?.url).toBe('/api/custom')
      } finally {current.dataSet.destroy()}
    } finally {previous.dataSet.destroy()}
  })

  it('captures request configuration before the async save queue and rejects non-JSON runtime parameters', async () => {
    const runtime = await fixture().save({api: {update: {url: '/api/captured', params: {version: 1}}}})
    try {
      await runtime.view.loadFromServer()
      await runtime.view.editRowById('A', {title: 'Changed'})
      const saving = runtime.view.saveChanges()
      runtime.table.setApi({update: {url: '/api/later', params: {version: 2}}})
      await saving
      expect(runtime.http.requests.at(-1)).toMatchObject({url: '/api/captured', params: {version: 1}})
      await runtime.view.editRowById('A', {title: 'Later'})
      runtime.table.setApi({update: {url: '/api/later', params: {date: new Date(0)}}})
      await expect(runtime.view.saveChanges()).rejects.toThrow('JSON')
      expect(runtime.http.requests).toHaveLength(2)
      expect(runtime.view.dirtyTracking.isDirty('A')).toBe(true)
    } finally {runtime.dataSet.destroy()}
  })

  it.each([
    {api: {update: {url: 'https://external.invalid/save'}}},
    {api: {update: {url: '/api/save', method: 'DELETE'}}},
    {api: {update: {url: '/api/save', headers: {'x-AppId': 'OTHER'}}}},
    {api: {update: {url: '/api/save', headers: {Authorization: 'credential'}}}},
    {api: {list: {url: 'https://external.invalid/list'}}},
    {api: {list: {url: '/api/list', method: 'GET'}}},
    {api: {list: {url: '/api/{scenario}/list'}}},
    {api: {list: {url: '/api/list', headers: {'x-FormKey': 'OTHER'}}}},
    {api: {transaction: {url: '/api/save'}}},
    {crudConfig: {retryCount: 1}}, {crudConfig: {validateData: false}}, {crudConfig: {timeout: 0}},
    {crudConfig: {transformRequest: 'function-code'}},
  ])('rejects unsupported configuration without changing the file or runtime: %j', async invalid => {
    const storage = fixture()
    const runtime = await storage.save({})
    try {
      const original = runtime.file.getText()
      expect(() => runtime.file.setText(storage.text(invalid))).toThrow()
      expect(runtime.file.getText()).toBe(original)
      expect(runtime.file.isDirty).toBe(false)
      expect(runtime.http.requests).toHaveLength(0)
    } finally {runtime.dataSet.destroy()}
  })
})

it('uses identical query and update requests from a saved scenario and its published plan', async () => {
  const source = fixture()
  const config = {
    api: {list: {url: '/api/orders/list', headers: {'X-Profile': 'orders'}, params: {scope: [0, false]}},
      update: {url: '/api/orders/save', params: {revision: 2}}},
    crudConfig: {timeout: 4600, retryCount: 0, validateData: true, requireOriginalReceipt: true},
  }
  const direct = await source.save(config)
  const plan = parseRuntimeDataSetPlanFile(buildRuntimeDataSetPlanText({
    scenarioId: 'SPACE', space: {rowid: 'SPACE', Name: 'Orders'},
    models: [{rowid: 'MODEL', Name: 'Orders', Type: '数据库表', PrimaryKeyFields: 'id'}],
    fields: ['id','title'].map(name => ({rowid: name, dataModelId: 'MODEL', type: 'dataModel',
      Name: name, FieldType: 'string', IsOutput: 1, IsPKey: name === 'id' ? 1 : 0})),
    relations: [], scenarioConfig: JSON.parse(source.text(config)),
  }))
  const published = DataSet.fromJson(compileRuntimeDataSetPlan(plan).metadata)
  try {
    const http = new SubmitHttp()
    const view = published.getView('Orders', 'detail')!
    view.bindQueryExecutor(new DataSpaceRuntimeApi({http, readScope: () => ({token:'SCOPE',headers:{'X-AppId':'APP'}})}))
    for (const target of [direct.view, view]) {
      await target.loadFromServer()
      await target.editRowById('A', {title:'Changed'})
      expect((await target.saveChanges()).success).toBe(true)
    }
    expect(http.requests).toMatchObject([
      {url:'/api/orders/list',timeout:4600,headers:{'x-profile':'orders'},params:{scope:[0,false]}},
      {url:'/api/orders/save',timeout:4600,params:{revision:2}},
    ])
    expect(http.requests.map(({url,method,headers,params,timeout})=>({url,method,headers,params,timeout})))
      .toEqual(direct.http.requests.map(({url,method,headers,params,timeout})=>({url,method,headers,params,timeout})))
    expect(http.requests[1]?.data).toEqual(direct.http.requests[1]?.data)
    expect(published.getTable('Orders')?.crudConfig).toEqual(config.crudConfig)
  } finally {published.destroy(); direct.dataSet.destroy()}
})

it('keeps the released pending key blocked across endpoint changes without blocking another key', async () => {
  const storage = fixture()
  const first = await storage.save({api: {update: {url: '/api/original'}}, crudConfig: {requireOriginalReceipt: true}})
  const {http} = first
  try {
    await first.view.loadFromServer()
    await first.view.editRowById('A', {title: 'Original'})
    http.receipt = {}
    await expect(first.view.saveChanges()).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
  } finally {first.dataSet.destroy()}
  for (const id of ['B', 'A']) {
    const next = await storage.reopen(first)
    try {
      next.table.setApi({update: {url: '/api/next'}})
      http.query = {primaryKeyField: 'id', data: {Count: 1, Items: [{id, title: 'Before',
        lingma_sys_key: `SIGNED-${id}`, lingma_sys_params: {r: ['id', 'title'], e: ['title']}}]}}
      await next.view.loadFromServer()
      expect(await next.view.editRowById(id, {title: 'Next'})).toBe(true)
      http.receipt = {maplistedit: [{PhysicalOrders: [{id, title: 'Next'}]}]}
      if (id === 'B') await expect(next.view.saveChanges()).resolves.toMatchObject({success: true, data: {savedCount: 1}})
      else await expect(next.view.saveChanges()).rejects.toThrow('SPARK_SAVE_OTHER_RECEIPT_PENDING')
    } finally {next.dataSet.destroy()}
  }
  expect(http.requests.filter(request => Array.isArray(request.data))).toMatchObject([
    {url: '/api/original', data: [{CrudModel: {Changed: [{id: 'A', title: 'Original'}]}}]},
    {url: '/api/next', data: [{CrudModel: {Changed: [{id: 'B', title: 'Next', lingma_sys_key: 'SIGNED-B'}]}}]},
  ])
})

it.each([
  {space: 'OTHER', registration: 'Orders'},
  {space: 'SPACE', registration: 'Returns'},
])('isolates a pending row from the same key in $space / $registration', async ({space, registration}) => {
  const original = fixture()
  const config = {api: {update: {url: '/api/save'}}, crudConfig: {requireOriginalReceipt: true}}
  const first = await original.save(config)
  const {http} = first
  try {
    await first.view.loadFromServer()
    expect(await first.view.editRowById('A', {title: 'Original'})).toBe(true)
    http.receipt = {}
    await expect(first.view.saveChanges()).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
  } finally {first.dataSet.destroy()}

  const other = fixture(space, {...model, id: 'OTHER-MODEL', name: registration, metaName: registration,
    sourceName: 'OtherSource', sourceId: 'OTHER-DB',
    fields: model.fields.map(field => ({...field, id: `OTHER-${field.id}`, modelId: 'OTHER-MODEL'}))})
  const second = await other.save(config, first)
  const before = http.query
  try {
    http.query = {primaryKeyField: 'id', data: {Count: 1, Items: [{id: 'A', title: 'Independent',
      lingma_sys_key: 'OTHER-SIGNED', lingma_sys_params: {r: ['id', 'title'], e: ['title']}}]}}
    await second.view.loadFromServer()
    expect(await second.view.editRowById('A', {title: 'Updated'})).toBe(true)
    http.receipt = {maplistedit: [{OtherSource: [{id: 'A', title: 'Confirmed'}]}]}
    await expect(second.view.saveChanges()).resolves.toMatchObject({success: true, data: {savedCount: 1}})
    expect(second.view.rows[0]).toMatchObject({id: 'A', title: 'Confirmed'})
  } finally {second.dataSet.destroy()}

  const independent = await other.reopen(first)
  try {
    http.query = {primaryKeyField: 'id', data: {Count: 1, Items: [{id: 'A', title: 'Confirmed'}]}}
    await independent.view.loadFromServer()
    expect(independent.view.rows[0]).toMatchObject({id: 'A', title: 'Confirmed'})
    expect(http.requests.at(-1)).toMatchObject({headers: {'x-FormKey': space}, data: {Table: [{Name: registration}]}})
  } finally {independent.dataSet.destroy()}

  http.query = before
  const again = await original.reopen(first)
  try {
    await again.view.loadFromServer()
    expect(again.view.rows[0]).toMatchObject({id: 'A', title: 'Before'})
    expect(http.requests.at(-1)).toMatchObject({headers: {'x-FormKey': 'SPACE'}, data: {Table: [{Name: 'Orders'}]}})
    expect(await again.view.editRowById('A', {title: 'Retry'})).toBe(true)
    await expect(again.view.saveChanges()).rejects.toThrow('SPARK_SAVE_OTHER_RECEIPT_PENDING')
  } finally {again.dataSet.destroy()}
  expect(http.requests.filter(request => Array.isArray(request.data))).toMatchObject([
    {url: '/api/save', headers: {'x-FormKey': 'SPACE'}, data: [{TableName: 'Orders',
      CrudModel: {Changed: [{id: 'A', title: 'Original', lingma_sys_key: 'SIGNED'}]}}]},
    {url: '/api/save', headers: {'x-FormKey': space}, data: [{TableName: registration,
      CrudModel: {Changed: [{id: 'A', title: 'Updated', lingma_sys_key: 'OTHER-SIGNED'}]}}]},
  ])
})
