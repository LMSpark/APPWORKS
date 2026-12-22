import {readFileSync} from 'node:fs'
import {expect, it} from 'vitest'
import {isRecord} from '@spark-appworks/spark-utils'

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
