import {expect,it} from 'vitest'
import {DictionarySchema} from '../index'

it('rejects a non-finite numeric entry even for a text dictionary',()=>{
  const definition={dictionaryType:'0'}
  for(const val of [Infinity,NaN,-Infinity])expect(()=>DictionarySchema.validateEntry({val,txt:'entry'},definition)).toThrow(/有限/)
  for(const val of [0,'0','001'])expect(()=>DictionarySchema.validateEntry({val,txt:'entry'},definition)).not.toThrow()
})

it('validates only changed fields when retaining a legacy entry',()=>{
  expect(()=>DictionarySchema.validateEntry({txt:'text',val:''},{dictionaryType:'1'},['txt'])).not.toThrow()
  expect(()=>DictionarySchema.validateEntry({txt:'text',val:''},{dictionaryType:'1'},['val'])).toThrow()
})

it('matches the key to the model output type without normalizing stored codes', () => {
  const value = ' 001.00 '
  expect(DictionarySchema.valueFieldType('1')).toBe('double')
  expect(DictionarySchema.comparisonKey(value, '1')).toBe(1)
  expect(DictionarySchema.comparisonKey('1e0', '1')).toBe(1)
  for (const encoding of ['0', null, '', ' 1 ']) {
    expect(DictionarySchema.valueFieldType(encoding)).toBe('varchar')
    expect(DictionarySchema.comparisonKey(value, encoding)).toBe('001.00')
    expect(DictionarySchema.comparisonKey(' Blue ', encoding)).toBe('blue')
  }
})

it('does not give historical blanks or non-decimal strings a valid numeric identity', () => {
  for (const val of [' ', null, undefined, NaN]) expect(DictionarySchema.comparisonKey(val, '1')).toBeUndefined()
  expect(DictionarySchema.comparisonKey('0x10', '1')).toBe('0x10')
  expect(DictionarySchema.comparisonKey('16', '1')).toBe(16)
  expect(() => DictionarySchema.validateEntry({val: '0x10', txt: 'old'}, {dictionaryType: '1'})).toThrow('十进制')
})
