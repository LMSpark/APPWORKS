import {expect, it, vi} from 'vitest'
import {freezeOwnData} from '../clone'

it('freezes even a shallow-frozen parent’s children without invoking getters', () => {
  const get = vi.fn()
  const item = {name:'A'}
  const graph = {items:[item], [Symbol('other')]:item}
  Object.defineProperties(graph, {parent:{value:graph}, selected:{get}})
  expect(freezeOwnData(Object.freeze(graph))).toBe(graph)
  expect(get).not.toHaveBeenCalled()
  expect(Reflect.set(item, 'name', 'B')).toBe(false)
  expect(Object.isFrozen(graph.items)).toBe(true)
})

it('handles deep planning data without recursive stack growth', () => {
  const leaf = {}
  let root: object = leaf
  for (let i = 0; i < 16000; i++) root = {child:root}
  freezeOwnData(root)
  expect(Object.isFrozen(leaf)).toBe(true)
})
