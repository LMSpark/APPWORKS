import {expect, it} from 'vitest'
import {DataSpaceQueryContext, DataSpaceQueryTable} from '@spark-appworks/spark-data'
import {assertMasterDataRelationPage} from '@/views/features/shared/runtime/master-data-relationship-page'

function check(page: number, size: number, total?: number, next?: boolean) {
  const table = new DataSpaceQueryTable({scenarioId: 'S', metaName: 'Appointments'})
  const Items = Array.from({length: size}, (_, index) => ({name: String(index)}))
  const result = new DataSpaceQueryContext({
    identity: table.identity, scope: 'department', readScope: () => 'department',
    snapshot: table.applyResult({Result: {data: {Items, Count: total}}}),
    ...(next === undefined ? {} : {nextPageAvailable: next}),
  })
  assertMasterDataRelationPage({view: {page, pageSize: 2}, primaryKey: null, result, title: '任职',
    scopeFields: [], matchesScope: () => true, invalidRowMessage: '行不匹配'})
}

it('checks the reported total against both the row count and the explicit next page', () => {
  expect(() => check(1, 2, 3, true)).not.toThrow()
  expect(() => check(2, 1, 3, false)).not.toThrow()
  expect(() => check(3, 0, 3)).not.toThrow()
  expect.soft(() => check(1, 2, 3, false)).toThrow('无法确认任职的分页结果')
  expect.soft(() => check(2, 1, 3, true)).toThrow('无法确认任职的分页结果')
})

it('requires a confirmed page boundary for a projection without a total', () => {
  expect(() => check(1, 2, undefined, true)).not.toThrow()
  expect(() => check(2, 1, undefined, false)).not.toThrow()
  expect(() => check(3, 0, undefined, false)).not.toThrow()
  expect.soft(() => check(1, 3, undefined, false)).toThrow('无法确认任职的分页结果')
  expect.soft(() => check(1, 1, undefined, true)).toThrow('无法确认任职的分页结果')
  expect.soft(() => check(1, 2)).toThrow('无法确认任职的分页结果')
})
