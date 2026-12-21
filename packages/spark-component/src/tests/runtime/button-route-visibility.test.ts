import { expect, it } from 'vitest'
import { matchesButtonRoute } from '../../components/containers/layout/action/RendererButton/button-route-visibility'

it.each([undefined, null, '', false, 0, 'value', ['a', 'b']])('treats an explicit %j as a present route key', value => {
  expect(matchesButtonRoute({routeQueryAbsent: ['a', 'b']}, {b: value})).toBe(false)
})

it('requires a query provider and combines absent, required, any and exact conditions', () => {
  const props = {routeQueryAbsent: ['receipt'], routeQueryRequired: ['id'], routeQueryAny: ['a', 'b'], routeQueryMatches: {flag: false}}
  const query = {id: 'key', a: 0, flag: false}
  expect(matchesButtonRoute({}, undefined)).toBe(true)
  expect(matchesButtonRoute({routeQueryAbsent: ['receipt']}, undefined)).toBe(false)
  expect(matchesButtonRoute(props, query)).toBe(true)
  expect(matchesButtonRoute(props, {...query, receipt: ''})).toBe(false)
  expect(matchesButtonRoute(props, {...query, id: ''})).toBe(false)
  expect(matchesButtonRoute(props, {...query, a: null})).toBe(false)
  expect(matchesButtonRoute(props, {...query, flag: 'false'})).toBe(false)
})

it('keeps repeated route values out of single-value button conditions', () => {
  const query = {requestKey: ['K', 'K'], attempt: ['A', 'B'], valid: 'S'}
  expect(matchesButtonRoute({routeQueryRequired: ['requestKey']}, query)).toBe(false)
  expect(matchesButtonRoute({routeQueryAny: ['requestKey', 'attempt']}, query)).toBe(false)
  expect(matchesButtonRoute({routeQueryAny: ['attempt', 'valid']}, query)).toBe(true)
  expect(matchesButtonRoute({routeQueryAbsent: ['requestKey']}, query)).toBe(false)
})
