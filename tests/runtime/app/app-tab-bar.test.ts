import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {expect, it} from 'vitest'
import {Spark} from '@spark-appworks/spark-component'
import AppTabBar from '@/layout/AppTabBar.vue'
import {withTestPageService} from '../../support/helpers/page-service-host'

it('does not reuse a context menu for a replacement call at the same path', async () => {
  const component = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: ['home','review','other'].map(name => ({
    path: `/${name}`, component, meta: {title: name, pageId: name},
  }))})
  await router.push('/home')
  const wrapper = mount(withTestPageService(AppTabBar, router), {global: {plugins: [router, Spark.createPlugin()]}})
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
