import {expect, it, vi} from 'vitest'
import {computed, effectScope} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {useFileFieldActions} from '../../components/fields/actions/useFileFieldActions'
import {buildPageService} from '../../page/services/buildPageService'

it('releases only the originating field feedback when two scopes share a message service', () => {
  const pageService = buildPageService(createRouter({history: createMemoryHistory(), routes: []}))
  const messages = vi.spyOn(pageService, 'showMessage').mockImplementation(() => {})
  const field = () => useFileFieldActions({pageService, isEditable: computed(() => true)})
  const first = effectScope(), second = effectScope()
  const a = first.run(field)!, b = second.run(field)!
  first.stop()
  a.showError(new Error('expired'))
  b.showError(new Error('current'))
  second.stop()
  expect(messages).toHaveBeenCalledTimes(1)
  expect(messages).toHaveBeenCalledWith('current', 'error')
})
