import {expect, it} from 'vitest'
import {createMemoryHistory, createRouter, isNavigationFailure, NavigationFailureType} from 'vue-router'
import {SystemPageIdentityResolver} from '../../router/system-page-identity/system-page-identity-resolver'

function gate() {
  let release = () => {}
  const promise = new Promise<void>(resolve => {release = resolve})
  return {release, promise}
}

async function fixture() {
  const router = createRouter({history:createMemoryHistory(), routes:[]})
  const resolver = SystemPageIdentityResolver.forRouter(router)
  const path = '/screen'
  router.addRoute({path:'/apps/:projectId/screen', component:{}, meta:resolver.hostRouteMeta('application', path)})
  const register = (projectId: string) => resolver.replaceOwners([resolver.createOwner({
    scope:'application', path, projectId, component:{}, pageId:'screen',
    node:{id:'screen', title:'Screen', path, itemKind:'system-page'},
  })])
  register('A')
  await router.push('/apps/A/screen')
  const source = router.currentRoute.value
  const original = resolver.getInstance(source)
  if (!original) throw Error('Expected original page')
  router.beforeEach(to => {
    resolver.resetInstances()
    register(String(to.params['projectId']))
  })
  return {router, resolver, source, original}
}

it.each(['abort','error','commit'])('waits for the actual route outcome after owner registration: %s', async outcome => {
  const {router, resolver, source, original} = await fixture()
  const entered = gate(), hold = gate()
  router.beforeResolve(async () => {
    entered.release()
    await hold.promise
    if (outcome === 'error') throw Error('commit failed')
    return outcome === 'commit'
  })
  const change = router.push('/apps/B/screen')
  await entered.promise
  const pending = resolver.switching
  hold.release()
  if (outcome === 'error') await expect(change).rejects.toThrow('commit failed')
  else if (outcome === 'abort') expect(isNavigationFailure(await change, NavigationFailureType.aborted)).toBe(true)
  else await change
  expect(pending).toBe(true)
  expect(resolver.switching).toBe(false)
  expect(resolver.getInstanceById(original.instanceId)).toBeUndefined()
  if (outcome === 'commit') {
    expect(router.currentRoute.value.params['projectId']).toBe('B')
    expect(resolver.getInstance(router.currentRoute.value)).toBeDefined()
  } else {
    expect(router.currentRoute.value).toBe(source)
    expect(resolver.getInstance(source)).toBeUndefined()
    expect(source.meta['systemPageIdentityState']).toBe('error')
  }
})

it('does not end a newer switch when the preceding navigation is cancelled late', async () => {
  const {router, resolver, source} = await fixture()
  const b = gate(), c = gate(), releaseB = gate(), releaseC = gate()
  router.beforeResolve(async to => {
    if (to.params['projectId'] === 'B') {b.release(); await releaseB.promise}
    else {c.release(); await releaseC.promise}
  })
  const first = router.push('/apps/B/screen')
  await b.promise
  const latest = router.push('/apps/C/screen')
  await c.promise
  releaseB.release()
  try {
    expect(isNavigationFailure(await first, NavigationFailureType.cancelled)).toBe(true)
    expect(resolver.switching).toBe(true)
    expect(resolver.getInstance(source)).toBeUndefined()
  } finally {
    releaseC.release()
    await latest
  }
  expect(resolver.switching).toBe(false)
  expect(router.currentRoute.value.params['projectId']).toBe('C')
  expect(resolver.getInstance(router.currentRoute.value)).toBeDefined()
})
