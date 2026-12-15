import {expect, it} from 'vitest'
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
