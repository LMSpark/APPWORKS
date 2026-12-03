import {mount} from '@vue/test-utils'
import {isRecord} from '@spark-appworks/spark-utils'
import {dataSpacePageFixture} from '../data-space-page.fixture'

export const fixtures: ReturnType<typeof dataSpacePageFixture>[] = []
export const wrappers: ReturnType<typeof mount>[] = []

export function fixture() {
  const f = dataSpacePageFixture({businessRows: {Orders: [1, 2, 3].map(n => ({rowid: `R${n}`, parentId: ''}))}})
  fixtures.push(f)
  return f
}
export function queries(f: ReturnType<typeof dataSpacePageFixture>) {
  return f.requests.filter(r => isRecord(r.data) && Array.isArray(r.data['Table']) && isRecord(r.data['Table'][0]) && r.data['Table'][0]['Name'] === 'Orders')
}
