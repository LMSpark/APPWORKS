import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h, onScopeDispose} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {expect, it} from 'vitest'
import {Spark} from '@spark-appworks/spark-component'
import {createDynamicRouter, setDynamicRouter, useTabPages} from '@spark-appworks/spark-app'
import AppTabBar from '@/layout/AppTabBar.vue'
import {withTestPageService} from '../../support/helpers/page-service-host'

const TabHost = defineComponent({setup() {
  const {tabs, activeTab} = useTabPages()
  onScopeDispose(() => {
    tabs.value = []
    activeTab.value = ''
  })
  return () => h(AppTabBar)
}})

it('does not reuse a context menu for a replacement call at the same path', async () => {
  const component = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: ['home','review','other'].map(name => ({
    path: `/${name}`, component, meta: {title: name, pageId: name},
  }))})
  await router.push('/home')
  const wrapper = mount(withTestPageService(TabHost, router), {global: {plugins: [router, Spark.createPlugin()]}})
  try {
    await router.push('/other')
    await router.push('/review?status=0')
    await flushPromises()
    await wrapper.get('.app-tab-bar__tab--active').trigger('contextmenu')
    const close = document.querySelectorAll<HTMLElement>('.app-tab-bar__ctx-item')[2]
    if (!close) throw Error('missing context menu')
    await router.push('/review?status=1')
    await flushPromises()
    close.click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/review?status=1')
    expect(wrapper.findAll('.app-tab-bar__tab')).toHaveLength(3)
    const other = wrapper.findAll('.app-tab-bar__tab').find(tab => tab.text().includes('other'))
    if (!other) throw Error('missing other tab')
    await other.trigger('contextmenu')
    const keep = document.querySelectorAll<HTMLElement>('.app-tab-bar__ctx-item')[1]
    if (!keep) throw Error('missing close others command')
    keep.click()
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/other')
    expect(wrapper.findAll('.app-tab-bar__tab')).toHaveLength(2)
  } finally {wrapper.unmount()}
})

it.each(['native', 'configured'])('closes the extra %s call from the tab bar and restores the original home', async kind => {
  const page = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const native = kind === 'native'
  const path = native ? '/orders' : '/__page/orders'
  const homePath = path + (native ? '?__sparkNavigationId=orders' : '?scenarioId=WORK')
  const owner = createDynamicRouter({router, pageComponent: page, applicationPathPrefix: '/apps/:projectId',
    componentMap: {'/orders': page},
    loadNavigation: async () => ({title: 'App', projectId: 'APP', childPlacement: 'header', homePath,
      items: [native
        ? {id: 'orders', title: 'Orders', path, itemKind: 'system-page'}
        : {id: 'orders', title: 'Orders', path, itemKind: 'page', tool: {projectId: 'APP', pageId: 'orders'}}]}),
  })
  await owner.registerRoutes()
  setDynamicRouter(owner)
  const address = `/apps/APP${homePath}`
  await router.push(address)
  const current = () => native ? owner.getSystemPageInstance(router.currentRoute.value) : owner.getPageRuntime(router.currentRoute.value)
  const first = current()?.instanceId
  expect(first).toBeTruthy()
  const wrapper = mount(withTestPageService(TabHost, router), {global: {plugins: [router, Spark.createPlugin()]}})
  try {
    await router.push(`${address}&orderId=50`)
    await flushPromises()
    const extra = current()?.instanceId
    if (!extra || extra === first) throw Error('missing separate detail instance')
    expect(wrapper.findAll('.app-tab-bar__tab')).toHaveLength(2)
    expect(wrapper.findAll('.app-tab-bar__tab-close')).toHaveLength(1)
    await wrapper.get('.app-tab-bar__tab--active .app-tab-bar__tab-close').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe(address)
    expect(current()?.instanceId).toBe(first)
    expect(native ? owner.getSystemPageInstanceById(extra) : owner.getPageRuntimeById(extra)).toBeUndefined()
    expect(wrapper.findAll('.app-tab-bar__tab')).toHaveLength(1)
    expect(wrapper.find('.app-tab-bar__tab-close').exists()).toBe(false)
  } finally {wrapper.unmount()}
})
