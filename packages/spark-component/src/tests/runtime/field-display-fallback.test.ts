import { describe, expect, it, vi } from 'vitest'
import type { DataRow, DataView } from '@spark-appworks/spark-data'
import { resolveReadableDisplayFallback } from '../../components/fields/context/field-display-fallback'

import { resolveOptionLabel } from '../../components/fields/options/option-normalization'

it('keeps native references distinct and only coerces serialized option values', () => {
  const options = [{value: 17, label: '数字'}, {value: '17', label: '文本'}]
  expect(resolveOptionLabel(options, '17', 'native')).toBe('文本')
  expect(resolveOptionLabel(options, 17, 'native')).toBe('数字')
  expect(resolveOptionLabel(options.slice(0, 1), '17', 'native')).toBeUndefined()
  expect(resolveOptionLabel(options.slice(0, 1), '17', 'text')).toBe('数字')
})

describe('resolveReadableDisplayFallback', () => {
  it('returns the first non-empty visible field and skips hidden or masked values', () => {
    const row = { AppDesc: 'secret', AppName: 'catalog-key', rowid: 'app-7' } as DataRow
    const fieldAccess = vi.fn((_row: DataRow | null, field: string) => ({
      read: field === 'AppDesc' ? 'masked' : field === 'AppName' ? 'visible' : 'visible',
    }))

    expect(resolveReadableDisplayFallback({
      view: { fieldAccess } as unknown as DataView,
      row,
      fields: ['AppDesc', 'AppName', 'rowid'],
    })).toBe('catalog-key')
    expect(fieldAccess.mock.calls.map(([, field]) => field)).toEqual(['AppDesc', 'AppName'])
  })

  it('returns an empty string when no candidate is readable and non-empty', () => {
    const row = { AppDesc: 'hidden', AppName: '', rowid: 'app-7' } as DataRow
    const fieldAccess = vi.fn(() => ({ read: 'invisible' }))

    expect(resolveReadableDisplayFallback({
      view: { fieldAccess } as unknown as DataView,
      row,
      fields: ['AppDesc', 'AppName', 'rowid'],
    })).toBe('')
  })

  it('never reads a hidden candidate value', () => {
    const row = { rowid: 'app-7' } as DataRow
    Object.defineProperty(row, 'AppDesc', { get: () => { throw new Error('hidden value was read') } })
    const fieldAccess = vi.fn((_row: DataRow | null, field: string) => ({ read: field === 'rowid' ? 'visible' : 'invisible' }))

    expect(resolveReadableDisplayFallback({
      view: { fieldAccess } as unknown as DataView,
      row,
      fields: ['AppDesc', 'rowid'],
    })).toBe('app-7')
    expect(fieldAccess.mock.calls.map(([, field]) => field)).toEqual(['AppDesc', 'rowid'])
  })
})

it.each([0, false, '1'])('leaves ambiguous native option %s unresolved in either order', value => {
  const options = [{value, label: '甲'}, {value, label: '乙'}]
  expect(resolveOptionLabel(options, value, 'native')).toBeUndefined()
  expect(resolveOptionLabel(options.reverse(), value, 'native')).toBeUndefined()
  expect(resolveOptionLabel(options, value, 'text')).toBe('乙')
})

describe('JSON member display fallback', () => {
  const fields = ['cfg', 'cfg', 'label']
  const visible = {read: 'visible', write: 'denied', component: 'readonly', required: false, writeMode: 'readonly'} as const
  const view = {fieldAccess: () => visible}
  const member = {path: ['title']} as const

  it.each([0, false, '', null])('projects %j before checking the next candidate', title => {
    const row = {cfg: JSON.stringify({title, other: 'unused'}), label: 'backup'}
    const expected = title === '' || title === null ? 'backup' : String(title)
    expect(resolveReadableDisplayFallback({view, row, fields, member})).toBe(expected)
    expect(resolveReadableDisplayFallback({view, row: {...row, cfg: {title}}, fields,
      member: {...member, format: 'native'}})).toBe(expected)
  })

  it.each(['invisible', 'masked'] as const)('never reads the %s source to resolve a member', read => {
    const row = {label: 'backup'}
    const getter = vi.fn(() => '{"title":"restricted"}')
    Object.defineProperty(row, 'cfg', {get: getter})
    const restricted: Pick<DataView, 'fieldAccess'> = {
      fieldAccess: (_, field) => field === 'cfg' ? {...visible, read} : visible,
    }
    expect(resolveReadableDisplayFallback({view: restricted, row, fields, member})).toBe('backup')
    expect(getter).not.toHaveBeenCalled()
  })

  it('keeps malformed JSON distinct from a missing member', () => {
    const row = {cfg: '{bad', label: 'backup'}
    expect(resolveReadableDisplayFallback({view, row, fields, member})).toBeNull()
    expect(resolveReadableDisplayFallback({view, row: {...row, cfg: '{}'}, fields, member})).toBe('backup')
  })
})
