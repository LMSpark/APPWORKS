import {expect, it} from 'vitest'
import {DataViewSelectionValue} from '../../strategies/selection/data-view-selection-value'

it('preserves the raw single string and never promotes other values or a current row', () => {
  for (const values of [[],[false],[0],['A','B']]) {
    expect(DataViewSelectionValue.singleString({getSelectedValues:()=>values})).toBe('')
  }
  expect(DataViewSelectionValue.singleString({getSelectedValues:()=>[' 0 ']})).toBe(' 0 ')
  expect(() => DataViewSelectionValue.singleString({getSelectedValues:()=>{throw Error('unreadable')}})).toThrow('unreadable')
})
