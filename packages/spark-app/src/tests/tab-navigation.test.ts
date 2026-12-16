import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {expect, it} from 'vitest'
import {useTabPages} from '../navigation/useTabPages'

it.each(['retired','redirect','current'])('keeps the requested tab when closing others (%s)', async mode => {
  const component = defineComponent({render: () => null})
  const router = createRouter({history: createMemoryHistory(), routes: ['home','review','other','redirect'].map(name => ({
    path: `/${name}`, component, meta: {title: name, pageId: name},
  }))})
  await router.push('/home')
  let controls: ReturnType<typeof useTabPages> | undefined
  const wrapper = mount(defineComponent({setup() {
    controls = useTabPages()
    return () => null
  }}), {global: {plugins: [router]}})
  if (!controls) throw Error('missing tab controls')
  try {
    await router.push('/review?status=0')
    await router.push('/other')
    await flushPromises()
    if (mode === 'redirect') router.beforeEach(to => to.path === '/review' ? '/redirect' : true)
    const close = controls.closeOthers(mode === 'retired' ? '/missing' : '/review')
    if (mode === 'redirect') await expect(close).rejects.toThrow('导航未完成')
    else await close
    expect(router.currentRoute.value.fullPath).toBe(mode === 'current' ? '/review?status=0' : mode === 'redirect' ? '/redirect' : '/other')
    expect(controls.tabs.value.some(tab => tab.id === '/other')).toBe(mode !== 'current')
    expect(controls.tabs.value.map(tab => tab.id)).toEqual(expect.arrayContaining(['/home','/review']))
  } finally {
    controls.tabs.value = []
    controls.activeTab.value = ''
    wrapper.unmount()
  }
})
