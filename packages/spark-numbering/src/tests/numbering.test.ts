import {expect,it} from 'vitest'
import {CodeSequenceRange} from '../index'

it('never proposes an initialization predecessor outside the configured interval',()=>{
  expect(()=>new CodeSequenceRange('100-200',3).previous('101')).toThrow(/前驱/)
  expect(()=>new CodeSequenceRange('001-999',-2).previous('998')).toThrow(/前驱/)
  expect(()=>new CodeSequenceRange('A-Z',3).previous('B')).toThrow(/前驱/)
})

it('keeps zero use and long integer precision separate',()=>{
  expect(new CodeSequenceRange('001-999',2).previous('001')).toBeNull()
  expect(new CodeSequenceRange('1-9007199254740995',2).previous('9007199254740995')).toBe('9007199254740993')
})
