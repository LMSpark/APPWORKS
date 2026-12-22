import {expect, it} from 'vitest'
import {DimensionSourceMappings} from '../index'

it.each([0, -1, '1.3', '1e3', '0x10', false, null, undefined, '9007199254740992'])(
  'rejects an invalid mapping version %s', value => {
    expect(() => DimensionSourceMappings.validateDraft({version_no: value, mapping_kind: 'direct'})).toThrow('映射版本')
  })

it.each([1, '2', '3.0', '004'])('allows exact whole versions %s without using the definition version', value => {
  const row = {version_no: value, mapping_kind: 'direct'}
  DimensionSourceMappings.validateDraft(row)
  expect(row.version_no).toBe(value)
})

it('keeps constant values distinct from missing values', () => {
  const constant = {mapping_kind: 'constant', version_no: 1}
  for (const value of [null, undefined, '  ']) {
    expect(() => DimensionSourceMappings.validateDraft({...constant, mapping_value: value})).toThrow('常量映射缺少映射值')
  }
  DimensionSourceMappings.validateDraft({...constant, mapping_value: '0'})
})
