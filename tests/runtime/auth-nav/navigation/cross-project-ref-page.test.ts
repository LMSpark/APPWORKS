import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { RuntimeNavigation } from '@spark-appworks/spark-app'
import { CrossProjectRefPage, createCrossProjectRefRouteProps } from '../../../../packages/spark-app/src/router/cross-project-ref-page'

const navState = vi.hoisted((): { tree: RuntimeNavigation | null } => ({ tree: null }))
vi.mock('../../../../packages/spark-app/src/navigation/nav-access', () => ({ getNavTree: () => navState.tree }))

async function setup(target?: string) {
  navState.tree = { projectId: 'HOST', id: 'root', title: 'root', childPlacement: 'sidebar', items: [{ id: 'ref-node', title: 'Orders', itemKind: 'ref', ...(target ? { refPath: target } : {}) }] }
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/apps/:projectId/__ref/:refNodeId', component: CrossProjectRefPage, props: createCrossProjectRefRouteProps(), meta: { type: 'cross-project-ref' } },
    { path: '/apps/:projectId/__tool/:pageId', component: { template: '<div />' } },
  ] })
  await router.push('/apps/HOST/__ref/ref-node?scenarioId=CALL&additionalScenarioIds=A&additionalScenarioIds=B&bare&blank=#caller')
  await router.isReady()
  return { router, open: () => mount(CrossProjectRefPage, { props: { route: router.currentRoute.value }, global: { plugins: [router] } }) }
}

describe('CrossProjectRefPage uses the shared route factory', () => {
  beforeEach(() => { navState.tree = null })
  it('redirects to the explicit tool, preserving call parameters and target overrides', async () => {
    const { router, open } = await setup('@app:TARGET/__tool/orders?scenarioId=TARGET-SCENE#target')
    const wrapper = open()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/apps/TARGET/__tool/orders')
    expect(router.currentRoute.value.query).toEqual({ scenarioId: 'TARGET-SCENE', additionalScenarioIds: ['A', 'B'], bare: null, blank: '' })
    expect(router.currentRoute.value.hash).toBe('#target')
    wrapper.unmount()
  })
  it.each(['removed', 'duplicate', 'disabled parent', 'broken', 'wrong host', 'changed kind', 'stale route'])(
    'does not open a stale reference from route metadata: %s', async mode => {
      const target = '@app:TARGET/__tool/orders'
      const {router, open} = await setup(target)
      const tree = navState.tree!
      const node = tree.items[0]!
      router.currentRoute.value.meta['refPath'] = target
      if (mode === 'removed') tree.items = []
      if (mode === 'duplicate') tree.items.push({...node})
      if (mode === 'disabled parent') tree.items = [{id: 'group', title: '菜单', disabled: true, children: [node]}]
      if (mode === 'broken') node.refBroken = true
      if (mode === 'wrong host') tree.projectId = 'OTHER'
      if (mode === 'changed kind') node.itemKind = 'page'
      if (mode === 'stale route') node.refPath = '@app:OTHER/__tool/orders'
      const replace = vi.spyOn(router, 'replace')
      const wrapper = open()
      await flushPromises()
      expect(replace).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('引用')
      expect(router.currentRoute.value.params['projectId']).toBe('HOST')
      wrapper.unmount()
    },
  )

  it('uses the registered explicit project and keeps the target query and hash', async () => {
    const {router, open} = await setup('@app:OLD/__tool/orders?scenarioId=FORMAL#target')
    navState.tree!.items[0]!.refProjectId = 'FORMAL'
    const wrapper = open()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/apps/FORMAL/__tool/orders')
    expect(router.currentRoute.value.query['scenarioId']).toBe('FORMAL')
    expect(router.currentRoute.value.hash).toBe('#target')
    wrapper.unmount()
  })

  it('keeps a local tool in its original application', async () => {
    const {router, open} = await setup('/__tool/orders')
    const wrapper = open()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/apps/HOST/__tool/orders')
    expect(router.currentRoute.value.query['scenarioId']).toBe('CALL')
    expect(router.currentRoute.value.hash).toBe('#caller')
    wrapper.unmount()
  })

  it('fails without guessing a tool from the reference ID', async () => {
    const { router, open } = await setup()
    const wrapper = open()
    await flushPromises()
    expect(wrapper.text()).toContain('缺少明确调用目标')
    expect(router.currentRoute.value.path).toBe('/apps/HOST/__ref/ref-node')
    wrapper.unmount()
  })
  it('keeps the original route when navigation is rejected', async () => {
    const { router, open } = await setup('@app:TARGET/__tool/orders')
    router.beforeEach(to => to.params['projectId'] === 'TARGET' ? false : undefined)
    const wrapper = open()
    await flushPromises()
    expect(wrapper.text()).toContain('引用导航未完成')
    expect(router.currentRoute.value.params['projectId']).toBe('HOST')
    wrapper.unmount()
  })
})
