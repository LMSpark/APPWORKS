import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {activateLowcodeApplication} from '@/platform-adapters/application-access/lowcode-application-entry'
import {lowcodeApi, lowcodeCatalogDataSpace, lowcodeHttp} from '@/platform-adapters/lowcode-http'
import blueprint from '../../../../config/pages/application/project-blueprint/pagedata.json'
import {
  installAuthenticatedLowcodeTestSession, installRepositoryScenarioTestFetch, restoreLowcodeTestSession,
} from '../../../support/helpers/authenticated-lowcode-session'

/** 仅模拟外部元数据和两次目录读取。个人管理资格、正式绑定与委派均不能由目录推定。 */
function model(table: 'Base_AppSystemList' | 'Base_NavigationInfo', names: string[]) {
  const {modelId, modelName} = blueprint.tables[table].modelBinding
  return {
    id: modelId, name: modelName, metaName: modelName, sourceType: '数据库表', sourceId: 'DB',
    sourceName: modelName, primaryKey: 'rowid', businessMain: table === 'Base_NavigationInfo', raw: {},
    fields: names.map((name, order) => ({
      id: name, name, modelId, canonicalName: name, description: name, type: 'string',
      primaryKey: name === 'rowid', output: true, computed: false, order, orderType: '', raw: {},
    })),
  }
}

function response(row: Record<string, string>) {
  const item = {...row, lingma_sys_key: 'fixture-row', lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}}
  return {status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Result: {
    primaryKeyField: 'rowid', data: {Count: 1, Items: [item]}, allowAdd: false, lingma_sys_key: 'fixture-table',
  }}}
}

function directory(rootApp = 'APP-A') {
  return vi.spyOn(lowcodeHttp, 'request')
    .mockRejectedValue(new Error('unexpected request beyond the catalog'))
    .mockResolvedValueOnce(response({rowid: 'APP-A', AppDesc: 'A', EntId: 'catalog-enterprise', IsSys: '1', AppType: '1'}))
    .mockResolvedValueOnce(response({rowid: 'ROOT-A', SysId: rootApp, prowid: '000000'}))
}

beforeEach(() => {
  installAuthenticatedLowcodeTestSession({applicationId: 'PREVIOUS'})
  installRepositoryScenarioTestFetch()
  const design = lowcodeCatalogDataSpace.design
  vi.spyOn(design, 'readRelations').mockResolvedValue([])
  vi.spyOn(design, 'readSpaceDefinition').mockResolvedValue({dataSpaceId: blueprint.scenarioId, name: '应用目录'})
  vi.spyOn(design, 'readModelBatch')
    .mockResolvedValueOnce([model('Base_AppSystemList', ['rowid', 'AppDesc', 'AppName', 'EntId', 'IsSys', 'AppType'])])
    .mockResolvedValueOnce([model('Base_NavigationInfo', ['rowid', 'SysId', 'prowid', 'FunName', 'NavigationUrl'])])
})

afterEach(() => {
  vi.restoreAllMocks()
  restoreLowcodeTestSession()
})

it('keeps the authenticated enterprise when a catalog row names a different enterprise', async () => {
  const requests = directory()
  const receipt = await activateLowcodeApplication('APP-A')
  receipt.assertCurrent()
  expect(lowcodeApi.session.get()?.enterprise.id).toBe('test-enterprise')
  expect(lowcodeApi.application.get()).toMatchObject({
    application: {id: 'APP-A', enterpriseId: 'catalog-enterprise'}, navigationRootId: 'ROOT-A',
  })
  expect(requests).toHaveBeenCalledTimes(2)
  const [[app] = [], [root] = []] = requests.mock.calls
  expect(app?.data).toMatchObject({Table: [{Name: 'Base_AppSystemList', Filter: {
    Field: 'rowid', ValueFun: {Value: 'APP-A'},
  }}]})
  expect(root?.data).toMatchObject({Table: [{Name: 'Base_NavigationInfo', Filter: {
    Filters: [{Field: 'SysId', ValueFun: {Value: 'APP-A'}}, {Field: 'prowid', ValueFun: {Value: '000000'}}],
  }}]})
  for (const [request] of requests.mock.calls) {
    expect(request.url).toBe('/api/DataOperation/GetData')
    expect(request.headers?.['X-AppId']).toBeUndefined()
    expect(request.headers?.['tenant-id']).toBeUndefined()
  }
})

it('does not treat a visible system application as approval when the host check refuses it', async () => {
  directory()
  const previous = lowcodeApi.application.get()
  const revision = lowcodeApi.application.revision
  const refusal = new Error('未取得管理关系回读')
  await expect(activateLowcodeApplication('APP-A', undefined, async () => {throw refusal})).rejects.toBe(refusal)
  expect(lowcodeApi.application.get()).toEqual(previous)
  expect(lowcodeApi.application.revision).toBe(revision)
})

it('rejects a foreign navigation root before the host can commit the requested application', async () => {
  directory('OTHER-APP')
  const revision = lowcodeApi.application.revision
  await expect(activateLowcodeApplication('APP-A')).rejects.toThrow('身份不匹配的根节点')
  expect(lowcodeApi.application.revision).toBe(revision)
  expect(lowcodeApi.application.get()?.application.id).toBe('PREVIOUS')
})

it.each([false, true])('discards prior approval across tenant switch with new selection = %s', async selected => {
  directory()
  const session = lowcodeApi.session.get()
  if (!session) throw Error('test session missing')
  const result = activateLowcodeApplication('APP-A', undefined, async () => {
    await Promise.resolve()
    lowcodeApi.session.save({...session, identity: {...session.identity, enterpriseId: 'NEXT'},
      enterprise: {...session.enterprise, id: 'NEXT'}})
    if (selected) lowcodeApi.application.save({application: {id: 'APP-B', name: 'B'}, navigationRootId: 'ROOT-B'})
  })
  await expect(result).rejects.toThrow('LOWCODE_APPLICATION_SELECTION_STALE')
  expect(lowcodeApi.session.get()?.enterprise.id).toBe('NEXT')
  expect(lowcodeApi.application.get()?.application.id).not.toBe('APP-A')
  if (selected) expect(lowcodeApi.application.get()).toMatchObject({application: {id: 'APP-B'}, navigationRootId: 'ROOT-B'})
})
