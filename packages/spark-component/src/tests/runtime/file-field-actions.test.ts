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

it('reports a missing page service instead of silently dropping file field errors', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const scope = effectScope()
  try {
    const field = scope.run(() => useFileFieldActions({pageService: null, isEditable: computed(() => true)}))!
    field.showError(new Error('upload failed'))
    expect(error.mock.calls.flat().join(' ')).toMatch(/PAGE_SERVICE|页面服务/)
  } finally {
    scope.stop()
    error.mockRestore()
  }
})

it('rejects browse and upload when the page service lacks file capabilities', async () => {
  const scope = effectScope()
  try {
    const field = scope.run(() => useFileFieldActions({pageService: null, isEditable: computed(() => true)}))!
    await expect(field.browseFiles()).rejects.toThrow(/PAGE_SERVICE|文件/)
    await expect(field.uploadFiles({action: '/upload', files: []})).rejects.toThrow(/PAGE_SERVICE|文件/)
  } finally {scope.stop()}
})
