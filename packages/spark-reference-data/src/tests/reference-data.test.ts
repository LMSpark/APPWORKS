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
