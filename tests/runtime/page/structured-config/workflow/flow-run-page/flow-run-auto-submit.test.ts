import {describe, expect, it} from 'vitest'
import {readCanAutoSubmitAfter} from '@spark-appworks/spark-approval'

describe('readCanAutoSubmitAfter', () => {
  it('reads boolean and common payload shapes', () => {
    expect(readCanAutoSubmitAfter(true,'legacy')).toBe(true)
    expect(readCanAutoSubmitAfter({canAutoSubmit: true},'legacy')).toBe(true)
    expect(readCanAutoSubmitAfter({CanAutoSubmit: false},'legacy')).toBe(false)
    expect(readCanAutoSubmitAfter('1','legacy')).toBe(true)
  })
})