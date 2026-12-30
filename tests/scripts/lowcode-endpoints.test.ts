import {readFileSync} from 'node:fs'
import {expect, it} from 'vitest'
import {isRecord} from '@spark-appworks/spark-utils'
import {backendApiEndpoints} from '../../backend-api-contracts'

it('keeps both metadata sync mappings and advertises POST for new writes', () => {
  const path = '/api/Table/SyncMetaData/{db}/{table}'
  const source: unknown = JSON.parse(readFileSync('backend-api-contracts/lowcode-endpoint-ledger.json', 'utf8'))
  if (!isRecord(source) || !Array.isArray(source['endpoints'])) throw Error('Missing endpoint list')
  const methods = source['endpoints'].filter(isRecord)
    .filter(item => item['controller'] === 'TableFieldController' && item['path'] === path)
    .map(item => item['method'])
  expect(methods.sort()).toEqual(['GET', 'POST'])
  expect(backendApiEndpoints.find(entry => entry.id === 'table.syncMetadata')).toMatchObject({
    controller: 'TableFieldController', path, method: 'POST',
  })
})

it('indexes handlers behind long OpenAPI descriptions used by data, navigation and catalog views', () => {
  const data: unknown = JSON.parse(readFileSync('backend-api-contracts/lowcode-endpoint-ledger.json','utf8'))
  if (!isRecord(data) || typeof data['endpointCount'] !== 'number' || !Array.isArray(data['endpoints'])) throw Error('Missing endpoint list')
  const endpoints = data['endpoints'].filter(isRecord)
  expect(endpoints).toHaveLength(data['endpointCount'])
  for (const [path,handler] of [
    ['/api/DataOperation/GetData','GetData'],
    ['/api/FormDesign/GetNavigationMenus/{sysId}/{beginNodeId}','GetNavigationMenus'],
    ['/api/Table/registerTable/{dbId}','registerTable'],
    ['/api/View/getUnregisteredView/{dbId}','getUnregisteredView'],
    ['/api/View/registerView/{dbId}','registerView'],
    ['/api/ViewData/GetView','getView'],['/api/ViewData/SaveView','saveView'],
  ]) {
    expect(endpoints.filter(item => isRecord(item) && item['path'] === path),path).toEqual([expect.objectContaining({handler})])
  }
})

it('records encoded host and package references and follows actual PDF dispatch sites', () => {
  const data: unknown = JSON.parse(readFileSync('backend-api-contracts/appworks-consumer-ledger.json', 'utf8'))
  if (!isRecord(data) || typeof data['consumerCount'] !== 'number' || !Array.isArray(data['consumers'])) throw Error('Missing consumer list')
  const consumers = data['consumers'].filter(isRecord)
  expect(consumers).toHaveLength(data['consumerCount'])
  for (const [file, expression, scope] of [
    ['assignment-resource.ts', '/api/Codeing/GetCodeString/{dynamic}/{dynamic}', 'app-composition'],
    ['example-client.ts', '/api/Codeing/TestGetCodeString/{dynamic}', 'app-composition'],
    ['dataset-extensions.ts', '/api/View/getUnregisteredView/{dynamic}', 'app-composition'],
    ['dataset-extensions.ts', '/api/Table/registerTable/{dynamic}', 'app-composition'],
    ['dataset-extensions.ts', '/api/View/registerView/{dynamic}', 'app-composition'],
    ['dataset-extensions.ts', '/api/Db/testConnection', 'app-composition'],
    ['ai-turn-resource.ts', '/api/ai/v1/turns/{dynamic}', 'package'],
    ['ai-turn-resource.ts', '/api/ai/v1/turns/{dynamic}/cancel', 'package'],
    ['lowcode-realtime-api.ts', '/api/ai/sessions/{dynamic}/turn/append', 'package'],
  ] as const) {
    const matches = consumers.filter(row => isRecord(row) && row['expression'] === expression &&
      row['scope'] === scope && String(row['sourceFile']).endsWith(`/${file}`))
    expect(matches.length, expression).toBeGreaterThan(0)
  }
  expect(consumers.some(row => isRecord(row) && row['sourceFile'] === 'packages/spark-data/src/core/url-template.ts')).toBe(false)
  const pdf = consumers.find(row => isRecord(row) && row['expression'] === '/api/File/inspect/{dynamic}' &&
    row['scope'] === 'app-composition')
  if (!isRecord(pdf)) throw Error('Missing PDF template')
  expect(pdf['method']).toBe('POST')
  expect(consumers).toContainEqual(expect.objectContaining({
    expression: '/api/Table/SyncMetaData/{dynamic}/{dynamic}', scope: 'app-composition', pathCandidateCount: 2,
  }))
  expect(consumers).toContainEqual(expect.objectContaining({
    expression: '/api/ai/sessions/{dynamic}/turn/append', scope: 'package', pathCandidateCount: 2,
  }))
  expect(consumers).toContainEqual(expect.objectContaining({
    expression: '/api/ai/v1/files/{dynamic}', scope: 'app-composition', method: 'GET', pathCandidateCount: 2, methodCandidateCount: 1,
  }))
  expect(pdf['dispatches']).toEqual(['init', 'recover', 'result', 'history'].map(action =>
    expect.objectContaining({ expression: `/api/File/inspect/${action}`, sourceLine: expect.any(Number), methodCandidateCount: 1 })))
})
