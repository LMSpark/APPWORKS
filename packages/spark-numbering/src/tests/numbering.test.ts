import {expect,it} from 'vitest'
import {CodeSequenceRange, takeCodeSegmentNumber} from '../index'

it('never proposes an initialization predecessor outside the configured interval',()=>{
  expect(()=>new CodeSequenceRange('100-200',3).previous('101')).toThrow(/前驱/)
  expect(()=>new CodeSequenceRange('001-999',-2).previous('998')).toThrow(/前驱/)
  expect(()=>new CodeSequenceRange('A-Z',3).previous('B')).toThrow(/前驱/)
})

it('keeps zero use and long integer precision separate',()=>{
  expect(new CodeSequenceRange('001-999',2).previous('001')).toBeNull()
  expect(new CodeSequenceRange('1-9007199254740995',2).previous('9007199254740995')).toBe('9007199254740993')
})

it('reserves each normalized segment number once per design and keeps zero valid', () => {
  const used = new Set<number>()
  expect(takeCodeSegmentNumber('0', used)).toBe(0)
  expect(takeCodeSegmentNumber(' 02 ', used)).toBe(2)
  expect(() => takeCodeSegmentNumber(2, used)).toThrow(/重复/)
  expect(takeCodeSegmentNumber(2, new Set())).toBe(2)
})

it.each([null, undefined, false, '', ' ', -1, 1.2, Number.NaN, Infinity, '9007199254740992'])(
  'does not reserve invalid segment %j', value => {
    const used = new Set<number>()
    expect(() => takeCodeSegmentNumber(value, used)).toThrow(/序号/)
    expect(used.size).toBe(0)
  })
