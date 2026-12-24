import {afterEach, describe, expect, it} from 'vitest'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter, type LocationQueryRaw} from 'vue-router'
import {flushPromises} from '@vue/test-utils'
import {PageRuntime, PageTool, ScenarioViewConfig} from '@spark-appworks/spark-project-model'
import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {HttpClientBase, isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import type {DataSet, DataViewKey} from '@spark-appworks/spark-data'
import {PageRuntimePool} from '../../../../packages/spark-app/src/router/page-runtime-pool'
import {executeActionDescriptor} from '../../../../packages/spark-component/src/page/actions/action-executor'
import {buildPageService} from '../../../../packages/spark-component/src/page/services/buildPageService'
import {buildPageRuntimeServices} from '../../../../packages/spark-component/src/page/services/providePageRuntimeServices'
import {LowcodeDataSpaceAssembler} from '../../../../src/platform-adapters/data-space/assembler'

const calls: PageRuntime[] = []
afterEach(() => {for (const call of calls.splice(0)) call.dispose()})
const filter = {field: 'id', operator: 'eq', value: {Type: 'GetInputParam', ParamName: 'formid'}}
const model = {id: 'MODEL', name: 'Records', metaName: 'Records', sourceName: 'PhysicalRecords',
  sourceId: 'DB', sourceType: 'table', primaryKey: 'id', businessMain: false, raw: {},
  fields: [{id: 'FIELD', modelId: 'MODEL', name: 'id', canonicalName: 'id', type: 'string',
    primaryKey: true, description: '', output: true, computed: false, order: 0, orderType: '', raw: {}}]}

function wire(request: RequestConfig | undefined): Record<string, unknown> {
  const body = request?.data
  if (!isRecord(body) || !Array.isArray(body['Table']) || !isRecord(body['Table'][0])) throw new Error('missing formal query')
  return body['Table'][0]
}
class InputHttp extends HttpClientBase {
  readonly requests: RequestConfig[] = []
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requests.push(config)
    if (config.url !== '/api/DataOperation/GetData') throw new Error('unexpected endpoint')
    const query = wire(config)
    const condition = query['Filter']
    if (!isRecord(condition) || !isRecord(condition['ValueFun'])) throw new Error('missing bound filter')
    const value = condition['ValueFun']['Value']
    return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
      primaryKeyField: 'id', allowAdd: false, data: {Count: 1, Items: [{id: String(value),
        lingma_sys_key: 'SIGNED', lingma_sys_params: {r: ['id'], e: []}}]},
    }}}
  }
}
function fixture() {
  const http = new InputHttp()
  const owner = new DataSpaceRuntimeApi({http, readScope: () => ({token: 'SCOPE', headers: {'X-AppId': 'APP'}})})
  const assembler = new LowcodeDataSpaceAssembler(owner, http)
  const files = new Map<string, string>()
  const load = async (scenarioId: string): Promise<DataSet> => {
    const text = JSON.stringify({scenarioId, tables: {Internal: {modelBinding: {modelId: 'MODEL', modelName: 'Records'},
      views: {default: {autoLoad: false, filterExpression: filter, queryContext: {fixed: 'default'}},
        detail: {autoLoad: false, filterExpression: filter, queryContext: {fixed: 'detail', formid: 'configured'}}},
    }}})
    files.set(scenarioId, text)
    return assembler.assemble({config: new ScenarioViewConfig(scenarioId, text),
      space: {dataSpaceId: scenarioId, name: scenarioId}, models: [model], relations: []}).dataSet
  }
  const page = defineComponent({render: () => h('div')})
  const router = createRouter({history: createMemoryHistory(), routes: [{path: '/apps/:projectId/__tool/:pageId',
    component: page, meta: {type: 'config-page', programmaticTool: true}}]})
  const pool = new PageRuntimePool({pageComponent: page, readNavTree: () => null, refreshRoutes: async () => undefined,
    readPageFile: async ({fileName}) => fileName === 'rule.json' ? '[]' : '', loadScenario: ({scenarioId}) => load(scenarioId)})
  const open = async (query: LocationQueryRaw) => {
    await router.push({path: '/apps/APP/__tool/shared', query})
    const call = pool.getPageRuntime(router.currentRoute.value)
    if (!call) throw new Error('missing runtime')
    calls.push(call)
    await call.load()
    return call
  }
  return {http, load, files, pool, router, open}
}
function programmatic(load: (id: string) => Promise<DataSet>, inputs: Record<string, Record<string, unknown>>) {
  const tool = new PageTool({pageId: 'shared'})
  tool.markLoaded()
  const call = new PageRuntime({tool, scenarioIds: ['META', 'LOOKUP'], scenarioInputs: inputs, loadScenario: load})
  calls.push(call)
  return call
}

describe('scenario call inputs reach the formal query owner', () => {
  it.each(['page', 'push', 'replace'] as const)('preserves multiple spaces through %s navigation and formal queries', async surface => {
    const {router, pool, http} = fixture()
    const path = '/apps/APP/__tool/shared'
    const inputs = JSON.stringify({META: {formid: 'TARGET-A', ids: [0, '2'], enabled: false},
      LOOKUP: {formid: 'LOOKUP-A'}, EXTRA: {formid: 'EXTRA-A'}})
    const query = {scenarioId: 'META', additionalScenarioIds: ['LOOKUP', 'EXTRA'], scenarioInputs: inputs}
    if (surface === 'page') {
      buildPageService(router).navigate(path, query)
      await flushPromises()
    } else {
      const services = buildPageRuntimeServices(router, {debug() {}, info() {}, warn() {}, error() {}})
      if (!services.router) throw new Error('missing page router')
      await services.router[surface]({path, query})
    }

    expect(router.currentRoute.value.query['additionalScenarioIds']).toEqual(['LOOKUP', 'EXTRA'])
    const call = pool.getPageRuntime(router.currentRoute.value)
    if (!call) throw new Error('missing runtime')
    calls.push(call)
    await call.load()
    expect(call.call.scenarioIds).toEqual(['META', 'EXTRA', 'LOOKUP'])
    for (const space of ['META', 'LOOKUP', 'EXTRA']) await call.resolveView(`#${space}@Records@detail`)!.loadFromServer()
    expect(http.requests.map(request => request.headers?.['x-FormKey'])).toEqual(['META', 'LOOKUP', 'EXTRA'])
    expect(http.requests.map(request => wire(request)['inputParams'])).toEqual([
      [{Name: 'fixed', Value: 'detail'}, {Name: 'formid', Value: 'TARGET-A'}, {Name: 'ids', Value: [0, '2']}, {Name: 'enabled', Value: false}],
      [{Name: 'fixed', Value: 'detail'}, {Name: 'formid', Value: 'LOOKUP-A'}],
      [{Name: 'fixed', Value: 'detail'}, {Name: 'formid', Value: 'EXTRA-A'}],
    ])
    expect(['META', 'LOOKUP', 'EXTRA'].map(space => call.resolveView(`#${space}@Records@detail`)!.rows[0]?.['id']))
      .toEqual(['TARGET-A', 'LOOKUP-A', 'EXTRA-A'])
  })

  it.each(['push', 'replace'] as const)('preserves primitive query values and rejects objects with %s', async method => {
    const {router} = fixture()
    const pageRouter = buildPageRuntimeServices(router, {debug() {}, info() {}, warn() {}, error() {}}).router
    if (!pageRouter) throw new Error('missing page router')
    const path = '/apps/APP/__tool/shared'
    await pageRouter[method]({path, query: {blank: '', zero: 0, enabled: false, bare: null, absent: undefined}})
    expect(router.currentRoute.value.query).toEqual({blank: '', zero: '0', enabled: 'false', bare: null})
    const before = router.currentRoute.value.fullPath
    await expect(pageRouter[method]({path, query: {scenarioInputs: {META: {formid: 'A'}}}}))
      .rejects.toThrow('页面调用参数必须是标量或标量数组')
    await expect(pageRouter[method]({path, query: {additionalScenarioIds: ['LOOKUP', {}]}}))
      .rejects.toThrow('页面调用参数必须是标量或标量数组')
    expect(router.currentRoute.value.fullPath).toBe(before)
    expect(() => buildPageService(router).navigate(path, {scenarioInputs: {META: {formid: 'A'}}}))
      .toThrow('页面调用参数必须是标量或标量数组')
  })

  it('does not split a scalar scenario identity containing a comma', async () => {
    const {router, pool} = fixture()
    const pageRouter = buildPageRuntimeServices(router, {debug() {}, info() {}, warn() {}, error() {}}).router
    if (!pageRouter) throw new Error('missing page router')
    await pageRouter.push({path: '/apps/APP/__tool/shared',
      query: {scenarioId: 'META', additionalScenarioIds: 'LOOKUP,EXTRA'}})
    const call = pool.getPageRuntime(router.currentRoute.value)
    if (!call) throw new Error('missing runtime')
    calls.push(call)
    await call.load()
    expect(call.call.scenarioIds).toEqual(['META', 'LOOKUP,EXTRA'])
    expect(call.getDataSet('LOOKUP,EXTRA')?.scenarioId).toBe('LOOKUP,EXTRA')
  })

  it('binds two URL spaces independently and keeps the target ID separate from the metadata identity', async () => {
    const {open, http, files} = fixture()
    const call = await open({scenarioId: 'META', additionalScenarioIds: 'LOOKUP', returnTo: '/elsewhere',
      scenarioInputs: JSON.stringify({META: {formid: 'TARGET-A', ids: [0, '2'], enabled: false}, LOOKUP: {formid: 'LOOKUP-A'}})})
    const before = [...files]
    for (const space of ['META', 'LOOKUP']) await call.resolveView(`#${space}@Records@detail`)!.loadFromServer()
    expect(http.requests.map(request => request.headers?.['x-FormKey'])).toEqual(['META', 'LOOKUP'])
    expect(wire(http.requests[0])).toMatchObject({Name: 'Records', Filter: {ValueFun: {Type: 'GetConstValue', Value: 'TARGET-A'}},
      inputParams: [{Name: 'fixed', Value: 'detail'}, {Name: 'formid', Value: 'TARGET-A'},
        {Name: 'ids', Value: [0, '2']}, {Name: 'enabled', Value: false}]})
    expect(wire(http.requests[1])['inputParams']).toEqual([{Name: 'fixed', Value: 'detail'}, {Name: 'formid', Value: 'LOOKUP-A'}])
    expect(call.resolveView('#META@Records@detail')!.rows[0]?.['id']).toBe('TARGET-A')
    expect(call.resolveView('#LOOKUP@Records@detail')!.rows[0]?.['id']).toBe('LOOKUP-A')
    expect(call.resolveView('#META@Records@detail')!.fieldAccess(call.resolveView('#META@Records@detail')!.rows[0]!, 'id').write).toBe('denied')
    expect([...files]).toEqual(before)
  })

  it.each([0, false, '', null, [0, '2'], []].map(value => ({value})))('preserves explicit JSON input $value in filter and wire parameters', async ({value}) => {
    const {open, http} = fixture()
    const call = await open({additionalScenarioIds: 'META', scenarioInputs: JSON.stringify({META: {formid: value}})})
    await call.resolveView('#META@Records@default')!.loadFromServer()
    expect(wire(http.requests[0])).toMatchObject({Filter: {ValueFun: {Type: 'GetConstValue', Value: value}},
      inputParams: [{Name: 'fixed', Value: 'default'}, {Name: 'formid', Value: value}]})
  })

  it('keeps ordinary route query out of the input bag and rejects missing filter input before IO', async () => {
    const {open, http} = fixture()
    const call = await open({scenarioId: 'META', formid: 'not-implicitly-an-input'})
    await expect(call.resolveView('Records@default')!.loadFromServer()).rejects.toThrow('GetInputParam')
    expect(http.requests).toHaveLength(0)
    await call.resolveView('Records@detail')!.loadFromServer()
    expect(wire(http.requests[0])['inputParams']).toEqual([{Name: 'fixed', Value: 'detail'}, {Name: 'formid', Value: 'configured'}])
  })

  it('creates another call for changed inputs while reusing an identical URL', async () => {
    const {open, pool, router, http} = fixture()
    const first = await open({scenarioId: 'META', scenarioInputs: JSON.stringify({META: {formid: 'A'}})})
    expect(pool.getPageRuntime(router.currentRoute.value)).toBe(first)
    const second = await open({scenarioId: 'META', scenarioInputs: JSON.stringify({META: {formid: 'B'}})})
    expect(first.instanceId).not.toBe(second.instanceId)
    await second.resolveView('Records@detail')!.loadFromServer()
    await first.resolveView('Records@detail')!.loadFromServer()
    expect(second.resolveView('Records@detail')!.rows[0]?.['id']).toBe('B')
    expect(first.resolveView('Records@detail')!.rows[0]?.['id']).toBe('A')
    first.dispose()
    await second.resolveView('Records@detail')!.loadFromServer()
    expect(wire(http.requests.at(-1))['inputParams']).toContainEqual({Name: 'formid', Value: 'B'})
  })

  it('snapshots programmatic inputs, isolates nested view values and reapplies the original snapshot on reload', async () => {
    const {load, http} = fixture()
    const inputs = {META: {formid: 'A', nested: {ids: [1, 2]}}}
    const call = programmatic(load, inputs)
    inputs.META.formid = 'mutated by caller'
    inputs.META.nested.ids.push(3)
    await call.load()
    const original = call.getDataSet('META')!
    const first = call.resolveView('#META@Records@default')!
    const second = call.resolveView('#META@Records@detail')!
    const nested = first.queryContext['nested']
    if (!isRecord(nested) || !Array.isArray(nested['ids'])) throw new Error('missing nested input')
    nested['ids'].push(4)
    expect(second.queryContext['nested']).toEqual({ids: [1, 2]})
    expect(call.call.scenarioInputs?.['META']).toEqual({formid: 'A', nested: {ids: [1, 2]}})
    expect(Object.isFrozen(call.call.scenarioInputs)).toBe(true)
    expect(Reflect.set(call.call.scenarioInputs!['META']!, 'formid', 'changed')).toBe(false)
    expect(call.call.scenarioInputs?.['META']?.['formid']).toBe('A')
    first.queryContext = {formid: 'local'}
    await call.reload()
    expect(original.destroyed).toBe(true)
    await call.resolveView('#META@Records@default')!.loadFromServer()
    expect(wire(http.requests[0])['inputParams']).toContainEqual({Name: 'formid', Value: 'A'})
    expect(call.resolveView('#META@Records@default')!.queryContext['nested']).toEqual({ids: [1, 2]})
    expect(call.resolveView('#LOOKUP@Records@detail')!.queryContext['formid']).toBe('configured')
  })

  it('rejects a late dataset after disposal before applying this call input', async () => {
    const {load} = fixture()
    let complete: (data: DataSet) => void = () => undefined
    const pending = new Promise<DataSet>(resolve => {complete = resolve})
    const call = programmatic(async id => id === 'META' ? pending : load(id), {META: {formid: 'A'}})
    const loading = call.load()
    const rejected = expect(loading).rejects.toThrow('DESTROYED')
    call.dispose()
    const late = await load('META')
    complete(late)
    await rejected
    expect(late.destroyed).toBe(true)
  })

  it.each([null, ['', '{}'], '', '{broken', 'null', '[]', '{"META":[]}', '{"META":null}',
    '{"UNKNOWN":{"formid":"A"}}', '{" META ":{}}', '{"META":{" ":1}}'].map(scenarioInputs => ({scenarioInputs})))('rejects malformed URL inputs $scenarioInputs before assembly', async ({scenarioInputs}) => {
    const {open, files, http, pool} = fixture()
    await expect(open({scenarioId: 'META', scenarioInputs})).rejects.toThrow(/scenarioInputs/)
    expect(files.size).toBe(0)
    expect(http.requests).toHaveLength(0)
    expect(pool.getPageRuntimeNames()).toEqual([])
  })

  it.each([undefined, Number.NaN, Number.POSITIVE_INFINITY, new Date(), new Map(), 1n, () => 0,
    Symbol('input'), new Array(2)].map(value => ({value})))('rejects non-JSON programmatic value $value before loading', ({value}) => {
    const {load, files} = fixture()
    expect(() => programmatic(load, {META: {formid: value}})).toThrow(/scenarioInputs/)
    expect(files.size).toBe(0)
  })

  it('rejects cycles and accessor inputs without evaluating them', () => {
    const {load} = fixture()
    const cycle: Record<string, unknown> = {}
    cycle['self'] = cycle
    expect(() => programmatic(load, {META: {cycle}})).toThrow(/scenarioInputs/)
    let evaluated = false
    const inputs = {META: {get formid() {evaluated = true; return 'A'}}}
    expect(() => programmatic(load, inputs)).toThrow(/scenarioInputs/)
    expect(evaluated).toBe(false)
  })

  it('loads every additionalScenarioId with the call and never records deferred URL identity', async () => {
    const {open, files} = fixture()
    const call = await open({scenarioId: 'META', additionalScenarioIds: ['LOOKUP', 'EXTRA']})
    expect([...files.keys()].sort()).toEqual(['EXTRA', 'LOOKUP', 'META'])
    expect(call.call.scenarioIds).toEqual(['META', 'EXTRA', 'LOOKUP'])
    expect(call.call.mainScenarioId).toBe('META')
    expect(call.call.deferredScenarioIds).toBeUndefined()
    expect(call.getDataSet('LOOKUP')?.scenarioId).toBe('LOOKUP')
    expect(call.getDataSet('EXTRA')?.scenarioId).toBe('EXTRA')
  })

  it.each(['LOOKUP', '', 'LOOKUP&deferredScenarioIds=EXTRA'].map(deferredScenarioIds => ({deferredScenarioIds})))(
    'rejects URL deferredScenarioIds $deferredScenarioIds before assembly', async ({deferredScenarioIds}) => {
      const {open, files, http, pool} = fixture()
      await expect(open({scenarioId: 'META', additionalScenarioIds: 'LOOKUP', deferredScenarioIds})).rejects.toThrow(/deferredScenarioIds/)
      expect(files.size).toBe(0)
      expect(http.requests).toHaveLength(0)
      expect(pool.getPageRuntimeNames()).toEqual([])
    })
})

it('routes named view inputs only to the selected list and preserves the original values on reload', async () => {
  const {load, router, http} = fixture()
  const list = {formid:'LIST', active:false, offset:0, note:'', optional:null}
  const pool = new PageRuntimePool({
    pageComponent:defineComponent({render:()=>h('div')}), readNavTree:()=>null, refreshRoutes:async()=>undefined,
    readPageFile:async ({fileName})=>fileName==='rule.json'?'[]':'', loadScenario:({scenarioId})=>load(scenarioId),
    preparePageCall:()=>({scenarioInputs:{META:{shared:'common'}},viewInputs:{'META@Records@default':list},assertCurrent:()=>{}}),
  })
  await router.push('/apps/APP/__tool/shared?scenarioId=META')
  const runtime=pool.getPageRuntime(router.currentRoute.value)!
  calls.push(runtime)
  list.formid='changed'
  await runtime.load()
  for (const pass of [1,2]) {
    if (pass===2) await runtime.reload()
    const target=runtime.resolveView('META@Records@default')!
    const detail=runtime.resolveView('META@Records@detail')!
    expect(target.queryContext).toEqual({fixed:'default',shared:'common',formid:'LIST',active:false,offset:0,note:'',optional:null})
    expect(detail.queryContext).toEqual({fixed:'detail',formid:'configured',shared:'common'})
    await target.loadFromServer()
    await detail.loadFromServer()
    expect(target.rows[0]?.['id']).toBe('LIST')
    expect(detail.rows[0]?.['id']).toBe('configured')
  }
  expect(http.requests).toHaveLength(4)
})

it.each(['shared', 'omitted', 'explicit'])('preserves named input scope with an optional declaration: %s', async mode => {
  const {load, router, http} = fixture()
  const pool = new PageRuntimePool({
    pageComponent:defineComponent({render:()=>h('div')}), readNavTree:()=>null, refreshRoutes:async()=>undefined,
    readPageFile:async ({fileName})=>fileName==='rule.json'?'[]':'', loadScenario:({scenarioId})=>load(scenarioId),
    preparePageCall:()=>({
      scenarioInputs:{META:mode === 'shared' ? {formid:'unscoped'} : {shared:false}},
      nodeInputs:{declarations:{formid:{type:'string', viewKey:'META@Records@detail'}},
        args:mode === 'explicit' ? {formid:'K'} : {}},
      assertCurrent:()=>{},
    }),
  })
  await router.push('/apps/APP/__tool/shared?scenarioId=META')
  const open = () => pool.getPageRuntime(router.currentRoute.value)!
  if (mode === 'shared') {
    expect(open).toThrow(/viewInputs/)
    expect(http.requests).toHaveLength(0)
    return
  }
  const runtime = open()
  calls.push(runtime)
  await runtime.load()
  const detail = runtime.resolveView('META@Records@detail')!
  expect(runtime.resolveView('META@Records@default')?.queryContext).toEqual({fixed:'default', shared:false})
  await detail.loadFromServer()
  expect(detail.rows[0]?.['id']).toBe(mode === 'explicit' ? 'K' : 'configured')
  expect(http.requests).toHaveLength(1)
})

it('binds two node input declarations to separate invocations of one tool', async () => {
  const {load} = fixture()
  const page = defineComponent({render:()=>h('div')})
  const router = createRouter({history:createMemoryHistory(), routes:['pending','all'].map(nodeId=>({
    path:`/${nodeId}`, component:page, meta:{type:'config-page',nodeId,blueprintScenarioId:'META',tool:{projectId:'APP',pageId:'shared'}},
  }))})
  const pool = new PageRuntimePool({
    pageComponent:page, readNavTree:()=>null, refreshRoutes:async()=>undefined,
    readPageFile:async ({fileName})=>fileName==='rule.json'?'[]':'', loadScenario:({scenarioId})=>load(scenarioId),
    preparePageCall:route=>({scenarioInputs:{},nodeInputs:{declarations:{
      formid:{type:'string',fixed:route.meta['nodeId'],viewKey:'META@Records@default'},
      expanded:{type:'boolean',defaultValue:false},
    },args:{}},assertCurrent:()=>{}}),
  })
  for (const mode of ['pending','all']) {
    await router.push(`/${mode}`)
    const runtime=pool.getPageRuntime(router.currentRoute.value)!
    calls.push(runtime)
    await runtime.load()
    expect(runtime.call.pageInputs).toEqual({expanded:false})
    const list=runtime.resolveView('META@Records@default')!
    await list.loadFromServer()
    expect(list.rows[0]?.['id']).toBe(mode)
    expect(runtime.resolveView('META@Records@detail')?.queryContext['formid']).toBe('configured')
  }
  expect(calls[0]?.call.instanceId).not.toBe(calls[1]?.call.instanceId)
  expect(calls[0]?.resolveView('META@Records@default')?.rows[0]?.['id']).toBe('pending')
})

it.each([true,false])('isolates route object keys and re-queries the named target view (live route %s)', async live => {
  const {load,http} = fixture()
  const page = defineComponent({render:()=>h('div')})
  const router = createRouter({history:createMemoryHistory(),routes:[{
    path:'/apps/:projectId/detail/:formid',component:page,
    meta:{type:'config-page',nodeId:'detail',blueprintScenarioId:'TARGET',tool:{projectId:'APP',pageId:'shared'}},
  }]})
  const pool = new PageRuntimePool({
    pageComponent:page,readNavTree:()=>null,refreshRoutes:async()=>undefined,
    ...(live ? {readCurrentRoute:()=>router.currentRoute.value} : {}),
    readPageFile:async ({fileName})=>fileName==='rule.json'?'[]':'',loadScenario:({scenarioId})=>load(scenarioId),
    preparePageCall:route=>({scenarioInputs:{},nodeInputs:{
      declarations:{formid:{type:'string',required:true,viewKey:'TARGET@Records@detail'}},
      args:{formid:route.params['formid']},
    },assertCurrent:()=>{}}),
  })
  async function visit(key:string) {
    const origin = programmatic(load,{META:{formid:key}})
    await origin.load()
    const source = origin.resolveView('META@Records@default')!
    await source.loadFromServer()
    await executeActionDescriptor({action:'navigate',path:'/apps/APP/detail/{id}',dataViewKey:'META@Records@default' as DataViewKey},{
      getRouter:()=>router,getPageService:()=>null,getDataSet:id=>origin.getDataSet(id) ?? null,
      resolveView:binding=>origin.resolveView(binding) ?? null,
    },{eventArgs:[source.rows[0]]})
    const route = router.currentRoute.value
    expect(route.params).toEqual({projectId:'APP',formid:key})
    expect(route.query).toEqual({})
    const target = pool.getPageRuntime(route)!
    calls.push(target)
    expect(pool.getPageRuntime(route)).toBe(target)
    await target.load()
    const detail = target.resolveView('TARGET@Records@detail')!
    expect(target.resolveView('TARGET@Records@default')?.queryContext).toEqual({fixed:'default'})
    await detail.loadFromServer()
    const request = http.requests.at(-1)
    expect(request?.headers?.['x-FormKey']).toBe('TARGET')
    expect(wire(request)).toMatchObject({Name:'Records',Filter:{ValueFun:{Type:'GetConstValue',Value:key}},
      inputParams:[{Name:'fixed',Value:'detail'},{Name:'formid',Value:key}]})
    expect(detail.rows[0]?.['id']).toBe(key)
    expect(detail.rows[0]).not.toBe(source.rows[0])
    expect(detail.fieldAccess(detail.rows[0]!,'id').write).toBe('denied')
    return target
  }
  const first = await visit('A/B?#')
  const second = await visit('0')
  expect(first.instanceId).not.toBe(second.instanceId)
  expect(pool.getPageRuntimeNames()).toHaveLength(2)
  expect(first.resolveView('TARGET@Records@detail')?.rows[0]?.['id']).toBe('A/B?#')
  pool.closePageRuntime(first.instanceId)
  expect(first.destroyed).toBe(true)
  expect(second.destroyed).toBe(false)
  const reopened = await visit('A/B?#')
  expect(reopened.instanceId).not.toBe(first.instanceId)
  expect(http.requests).toHaveLength(6)
})

it('rejects invalid node fields before opening the shared tool and accepts a corrected call', async () => {
  const {load, router, http} = fixture()
  let args:Record<string,unknown> = {formid:'K', 'limit.value':'private-value'}
  let loads = 0
  const pool = new PageRuntimePool({
    pageComponent:defineComponent({render:()=>h('div')}), readNavTree:()=>null, refreshRoutes:async()=>undefined,
    readPageFile:async ({fileName})=>fileName==='rule.json'?'[]':'',
    loadScenario:({scenarioId})=>{loads++;return load(scenarioId)},
    preparePageCall:()=>({scenarioInputs:{},nodeInputs:{declarations:{
      formid:{type:'string',required:true,viewKey:'META@Records@detail'},
      limit:{type:'number',required:true,viewKey:'META@Records@detail'},
      enabled:{type:'boolean',defaultValue:true},note:{type:'string',nullable:true,defaultValue:'fallback'},
    },args},assertCurrent:()=>{}}),
  })
  await router.push('/apps/APP/__tool/shared?scenarioId=META')
  const open = () => pool.getPageRuntime(router.currentRoute.value)!
  expect(open).toThrow('nodeInputs.args["limit.value"]')
  args = {formid:'K',limit:false}
  expect(open).toThrow('nodeInputs.args["limit"]')
  expect(pool.getPageRuntimeNames()).toHaveLength(0)
  expect(loads).toBe(0)
  expect(http.requests).toHaveLength(0)
  args = {formid:'K',limit:0,enabled:false,note:null}
  const runtime = open()
  calls.push(runtime)
  await runtime.load()
  expect(runtime.call.pageInputs).toEqual({enabled:false,note:null})
  await runtime.resolveView('META@Records@detail')!.loadFromServer()
  expect(http.requests).toHaveLength(1)
  expect(wire(http.requests[0])['inputParams']).toContainEqual({Name:'limit',Value:0})
})

it('loads only the corrected nested configuration delivered by a validated action', async () => {
  const {executeAiApiAction} = await import('@spark-appworks/spark-ai/agent')
  const {paramsSchema} = await import('@spark-appworks/spark-json-document')
  const files:string[] = []
  const target = {accept:(rule:unknown)=>{files.push(JSON.stringify(rule))}}
  const action = {name:'accept',methodName:'accept',description:'Accept test configuration',takesContext:false,
    paramsSchema:paramsSchema({rule:{type:'array',items:{type:'object',properties:{
      props:{type:'object',properties:{
        '0':{type:'object',properties:{'limit.value':{type:'number'}},required:['limit.value']},
        enabled:{type:'boolean'},note:{type:['null','string']},optional:{type:'number',default:7},
      },required:['0','enabled','note']},
    },required:['props']}}},['rule'])}
  const submit = (limit:number|boolean) => executeAiApiAction({target,action,ctx:{segments:[]},args:{
    rule:[{id:'panel',type:'div',props:{'0':{'limit.value':limit},enabled:false,note:null}}],
  }})
  const invalid = await submit(false)
  expect(invalid.ok).toBe(false)
  expect(invalid.checks?.[0]?.message).toContain('$.rule[0].props["0"]["limit.value"]')
  expect(files).toHaveLength(0)
  expect((await submit(0)).ok).toBe(true)
  expect(files).toHaveLength(1)
  const tool = new PageTool({pageId:'panel'})
  tool.hydrateFileText('rule.json',files[0]!)
  tool.markLoaded()
  const runtime = new PageRuntime({tool,scenarioIds:[],loadScenario:async()=>{throw new Error('unexpected scenario')}})
  calls.push(runtime)
  await runtime.load()
  expect(runtime.materialize().rule[0]?.props).toStrictEqual({'0':{'limit.value':0},enabled:false,note:null})
})

it.each(['shared','view','independent'])('protects fixed page-only inputs before a configured query (%s)',async mode=>{
  const {load,router,http}=fixture()
  let reads=0
  const pool=new PageRuntimePool({
    pageComponent:defineComponent({render:()=>h('div')}),readNavTree:()=>null,refreshRoutes:async()=>undefined,
    readPageFile:async ({fileName})=>{reads++;return fileName==='rule.json'?'[]':''},
    loadScenario:({scenarioId})=>load(scenarioId),
    preparePageCall:()=>({
      scenarioInputs:{META:mode==='shared'?{expanded:true}:{limit:0}},
      viewInputs:{'META@Records@detail':mode==='view'?{expanded:true}:{formid:'K'}},
      nodeInputs:{declarations:{expanded:{type:'boolean',fixed:false}},args:{}},
      assertCurrent:()=>{},
    }),
  })
  await router.push('/apps/APP/__tool/shared?scenarioId=META')
  const open=()=>pool.getPageRuntime(router.currentRoute.value)!
  try{
    if(mode!=='independent'){
      expect(open).toThrow('nodeInputs.declarations["expanded"]')
      expect(reads).toBe(0)
      expect(http.requests).toHaveLength(0)
      return
    }
    const runtime=open()
    await runtime.load()
    expect(runtime.call.pageInputs).toEqual({expanded:false})
    const detail=runtime.resolveView('META@Records@detail')!
    expect(detail.queryContext).toEqual({fixed:'detail',formid:'K',limit:0})
    await detail.loadFromServer()
    expect(detail.rows[0]?.['id']).toBe('K')
    expect(http.requests).toHaveLength(1)
  }finally{pool.invalidatePageRuntimes()}
})

it('validates the first host delivery before caching either invocation of the shared tool',async()=>{
  const {load,http}=fixture()
  const page=defineComponent({render:()=>h('div')})
  const router=createRouter({history:createMemoryHistory(),routes:['pending','all'].map(nodeId=>({
    path:`/${nodeId}`,component:page,meta:{type:'config-page',nodeId,blueprintScenarioId:'META',tool:{projectId:'APP',pageId:'shared'}},
  }))})
  let invalid=true, loads=0
  const pool=new PageRuntimePool({
    pageComponent:page,readNavTree:()=>null,refreshRoutes:async()=>undefined,
    readPageFile:async ({fileName})=>fileName==='rule.json'?'[]':'',
    loadScenario:({scenarioId})=>{loads++;return load(scenarioId)},
    preparePageCall:route=>{
      const node=route.meta['nodeId']
      let nodes=0,views=0
      return {scenarioInputs:{},assertCurrent(){},
        get viewInputs(){return {'META@Records@detail':{limit:++views===1?0:9}}},
        get nodeInputs(){
          const first=++nodes===1
          return {declarations:{formid:{type:'string' as const,viewKey:'META@Records@default' as const}},
            args:{formid:first ? (node==='all'&&invalid?false:node) : 'replacement'}}
        },
      }
    },
  })
  const open=()=>pool.getPageRuntime(router.currentRoute.value)!
  try {
    for(const node of ['pending','all']){
      await router.push(`/${node}`)
      if(node==='all'){
        expect(open).toThrow('nodeInputs.args["formid"]')
        expect(pool.getPageRuntimeNames()).toHaveLength(1)
        expect(loads).toBe(1)
        expect(http.requests).toHaveLength(1)
        invalid=false
      }
      const runtime=open()
      await runtime.load()
      const list=runtime.resolveView('META@Records@default')!
      await list.loadFromServer()
      expect(list.rows[0]?.['id']).toBe(node)
      expect(runtime.resolveView('META@Records@detail')?.queryContext['limit']).toBe(0)
    }
    await router.push('/pending')
    expect(open().resolveView('META@Records@default')?.rows[0]?.['id']).toBe('pending')
    expect(http.requests).toHaveLength(2)
  } finally {pool.invalidatePageRuntimes()}
})