import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PageLoadError from '@/components/page-loading/PageLoadError.vue'
import ErrorFallback from '@/components/ErrorFallback.vue'

describe('host error reload', () => {
  afterEach(() => {
    document.querySelectorAll('.r-location').forEach(node => node.remove())
    vi.restoreAllMocks()
  })

  it('reloads the page load error through the standard location component', async () => {
    const reload = vi.fn()
    const original = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        get href() { return original.href },
        origin: original.origin,
        pathname: original.pathname,
        assign: original.assign.bind(original),
        replace: original.replace.bind(original),
        reload,
      },
    })
    const wrapper = mount(PageLoadError, { props: { error: new Error('load failed') } })
    try {
      await wrapper.get('button').trigger('click')
      expect(document.querySelector('.r-location')).not.toBeNull()
      expect(reload).toHaveBeenCalledOnce()
    } finally {
      wrapper.unmount()
      Object.defineProperty(window, 'location', { configurable: true, value: original })
    }
  })

  it('reloads the application error fallback through the standard location component', async () => {
    const reload = vi.fn()
    const original = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        get href() { return original.href },
        origin: original.origin,
        pathname: original.pathname,
        assign: original.assign.bind(original),
        replace: original.replace.bind(original),
        reload,
      },
    })
    const wrapper = mount(ErrorFallback, { props: { error: new Error('boot failed') } })
    try {
      await wrapper.get('.reload-button').trigger('click')
      expect(document.querySelector('.r-location')).not.toBeNull()
      expect(reload).toHaveBeenCalledOnce()
    } finally {
      wrapper.unmount()
      Object.defineProperty(window, 'location', { configurable: true, value: original })
    }
  })
})
