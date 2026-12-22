import {expect, it} from 'vitest'
import {DimensionSourceCollections} from '../index'

function link(id: string, parent = '', name = id, binding = 'B') {
  return {id, binding_id: binding, parent_collection_id: parent, collection_name: name}
}

it('keeps sibling names local to their parent and follows keys in any order', () => {
  const rows = [link('c', '01', 'tax'), link('d', '1', 'tax'), link('1', '', 'bill'), link('01', '', 'invoice')]
  expect(() => DimensionSourceCollections.validate(rows, 'B')).not.toThrow()
  expect(rows.map(row => row.id)).toEqual(['c', 'd', '1', '01'])
})

it.each([
  {rows: [link('x', 'x')], problem: '存在环'},
  {rows: [link('ok'), link('item', 'x'), link('x', 'y'), link('y', 'x')], problem: '存在环'},
  {rows: [link('x', 'missing')], problem: '父集合不存在'},
  {rows: [link('x'), link('y', 'x', 'detail', 'other')], problem: '绑定归属'},
  {rows: [link('x'), link('x', '', 'other')], problem: '身份'},
  {rows: [link('x'), link('y', ' x')], problem: '父集合'},
  {rows: [link('x'), link('y', '', 'x')], problem: '同层来源集合名称重复'},
  {rows: [link('x', '', 'Constructor')], problem: '来源集合名称不能使用'},
])('rejects $problem in a single binding', ({rows, problem}) => {
  expect(() => DimensionSourceCollections.validate(rows, 'B')).toThrow(problem)
})

it('follows a long branch iteratively and checks its disconnected sibling', () => {
  const rows = Array.from({length: 12000}, (_, n) => link(String(n), n === 11999 ? '' : String(n + 1), 'line'))
  expect(() => DimensionSourceCollections.validate(rows, 'B')).not.toThrow()
  expect(() => DimensionSourceCollections.validate([...rows, link('bad', 'bad')], 'B')).toThrow('存在环')
})
