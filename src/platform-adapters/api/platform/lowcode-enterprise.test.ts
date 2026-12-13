// @vitest-environment node
import {expect,it} from 'vitest'
import {normalizeEnterpriseCatalog} from './lowcode-enterprise.js'

const enterprise = {rowid: 'E1', ShortName: 'ent', ShortCName: '企业'}

it('merges identical records and preserves different enterprises with the same display name', () => {
  expect(normalizeEnterpriseCatalog({Data: {items: [
    enterprise, {...enterprise, ShortName: ' ent '}, {ROWID: 'E2', ShortName: 'other', ShortCName: '企业'},
  ]}})).toEqual([
    {id: 'E1', name: '企业', shortName: 'ent', shortCode: '企业'},
    {id: 'E2', name: '企业', shortName: 'other', shortCode: '企业'},
  ])
  expect(normalizeEnterpriseCatalog({Items: []})).toEqual([])
})

it.each([
  {...enterprise, rowid: 'E2'}, {...enterprise, ShortName: 'other'}, {...enterprise, ShortCName: '重复'},
  {...enterprise, ROWID: 'E2'},
])('rejects conflicting catalog identities in either order %j', other => {
  for (const items of [[enterprise, other], [other, enterprise]]) {
    expect(() => normalizeEnterpriseCatalog({Data: {items}})).toThrow(/企业目录/)
  }
})

it.each(['invalid', {ShortName: 'ent'}, {rowid: 'E1'}, {...enterprise, rowid: {}}, {...enterprise, ShortName: ['ent']}])(
  'does not invent a catalog identity for %j', item => {
    expect(() => normalizeEnterpriseCatalog({Items: [item]})).toThrow(/企业目录/)
  },
)
