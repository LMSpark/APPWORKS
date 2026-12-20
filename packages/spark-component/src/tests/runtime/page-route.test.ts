import {expect, it} from 'vitest'
import {reactive} from 'vue'
import {capturePageRoute} from '../../runtime/page-route'

it('isolates repeated inputs, null query values and name symbols across calls', () => {
  const name = Symbol('same')
  const input = reactive({path:'/a', fullPath:'/a?k&k=b', name, hash:'',
    params:{ids:['0']}, query:{k:[null,'b'], empty:''}, meta:{internal:true}})
  const first = capturePageRoute(input)
  input.params.ids.push('1')
  input.query.k[1] = 'c'
  const second = capturePageRoute(input)
  expect(first).toEqual({path:'/a', fullPath:'/a?k&k=b', name, hash:'', params:{ids:['0']}, query:{k:[null,'b'], empty:''}})
  expect(second.params['ids']).toEqual(['0','1'])
  expect(second.query['k']).toEqual([null,'c'])
  expect(Object.isFrozen(first.query['k'])).toBe(true)
  expect(Object.isFrozen(first.params)).toBe(true)
  expect(Object.isFrozen(input.query.k)).toBe(false)
})

it('preserves key names in a null-prototype query and omits router metadata', () => {
  const query = Object.fromEntries([['__proto__', ['x']]])
  Object.setPrototypeOf(query, null)
  const route = capturePageRoute({path:'/', fullPath:'/', hash:'', params:{}, query})
  expect(route.name).toBeNull()
  expect(Object.hasOwn(route.query, '__proto__')).toBe(true)
  expect(route.query['__proto__']).toEqual(['x'])
})
