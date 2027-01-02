import { expect, it } from 'vitest'
import { HttpClientBase, type HttpResponse, type RequestConfig } from '@spark-appworks/spark-utils'
import type { FormalModelDescriptor } from '@spark-appworks/spark-data'
import { createDataSdk, openRuntimeSpace, type OpenRuntimeSpace } from '@spark-appworks/spark-data-sdk'

class RuntimeHttp extends HttpClientBase {
  readonly urls: string[] = []
  afterRead = (): void => {}
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.urls.push(config.url ?? '')
    if (config.url !== '/api/DataOperation/GetData') throw new Error('lost response')
    this.afterRead()
    return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
      primaryKeyField: 'id', allowAdd: false, data: {Count: 1, Items: [
        {id: 'A', title: 'before', lingma_sys_key: 'ROW', lingma_sys_params: {e: ['title']}},
      ]},
    }}}
  }
}

function fixture(resourceId = 'Physical', extra: Pick<OpenRuntimeSpace, 'queryGuard' | 'attach'> = {}) {
  const http = new RuntimeHttp({retry: 0})
  const state = {active: true, generation: 1}
  const model: FormalModelDescriptor = {id: 'M', metaName: 'Orders', name: 'Orders', sourceName: 'Physical',
    sourceId: 'R', sourceType: '数据库表', primaryKey: 'id', businessMain: true, raw: {},
    fields: ['id', 'title'].map((name, order) => ({id: name, modelId: 'M', name, canonicalName: name,
      type: 'string', primaryKey: order === 0, description: '', output: true, computed: false, order, orderType: '', raw: {}}))}
  const handle = openRuntimeSpace({
    sdk: createDataSdk({currentContext: () => ({principalId: 'U', tenantId: 'T', projectId: null, generation: state.generation})}),
    models: {Orders: model},
    port: {http, readScope: () => ({token: 'scope', headers: {}})},
    assertAuthorized() {if (!state.active) throw new Error('revoked')},
    config: {scenarioId: 'S', dataSetName: 'Space', tables: {Orders: {
      tableName: 'Orders', resourceType: 'database-table', resourceId, modelBinding: {modelId: 'M', modelName: 'Orders'},
      columns: [{name: 'id', type: 'string', isPrimaryKey: true}, {name: 'title', type: 'string'}],
      views: {default: {}, detail: {}},
    }}},
    ...extra,
  })
  const view = handle.dataSet.getView('Orders', 'detail')!
  view.commitMode = 'staged'
  return {handle, state, http, view}
}

it('同名模型不能改绑另一物理来源', () => {
  expect(() => fixture('Other')).toThrow('来源不匹配')
})

it('装配后绑定原查询守卫，撤权后拒绝派发并释放', async () => {
  const {handle, state, http, view} = fixture()
  try {
    expect(handle.dataSet.formalQueryGuard).toEqual(expect.any(Function))
    state.active = false
    expect(() => handle.dataSet.formalQueryGuard?.()).toThrow('revoked')
    expect(view.destroyed).toBe(true)
    expect(http.urls).toHaveLength(0)
  } finally {handle.release()}
})

it('附加查询守卫失败时不派发并释放实例', async () => {
  const publication = {current: true}
  const {handle, http, view} = fixture('Physical', {
    queryGuard() {if (!publication.current) throw new Error('publication stale')},
  })
  try {
    publication.current = false
    await view.requestRefresh()
    expect(http.urls).toHaveLength(0)
    expect(view.destroyed).toBe(true)
    expect(view.rows).toHaveLength(0)
  } finally {handle.release()}
})

it('宿主挂接失败时释放已装配实例', () => {
  expect(() => fixture('Physical', {attach() {throw new Error('host attach failed')}})).toThrow('host attach failed')
})

it.each(['generation', 'permission', 'late'])('正式视图在 %s 失效后不交付行', async mode => {
  const {handle, state, http, view} = fixture()
  if (mode === 'late') http.afterRead = () => {state.active = false}
  else if (mode === 'permission') state.active = false
  else state.generation++
  try {
    await view.requestRefresh()
    expect(http.urls).toHaveLength(mode === 'late' ? 1 : 0)
    expect(view.destroyed).toBe(true)
    expect(view.rows).toHaveLength(0)
  } finally {handle.release()}
})

it('已派发失联后再次保存只核原次，不重发业务变更', async () => {
  const {handle, http, view} = fixture()
  try {
    await view.loadFromServer()
    expect(view.rows).toMatchObject([{id: 'A', title: 'before'}])
    expect(await view.editRowById('A', {title: 'after'})).toBe(true)
    await expect(view.saveChanges()).rejects.toThrow('SPARK_SAVE_UNCONFIRMED')
    await expect(view.saveChanges()).rejects.toThrow()
    expect(http.urls).toEqual(['/api/DataOperation/GetData', '/api/DataOperation/BatchTableOperateRequestByCRUD',
      '/api/DataOperation/GetData'])
  } finally {handle.release()}
})
