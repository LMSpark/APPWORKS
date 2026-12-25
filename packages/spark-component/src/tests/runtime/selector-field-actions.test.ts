import {expect, it} from 'vitest'
import {computed, effectScope} from 'vue'
import {useSelectorFieldActions} from '../../components/fields/actions/useSelectorFieldActions'

it('rejects entity selection when the page service lacks selector capability', async () => {
  const scope = effectScope()
  try {
    const field = scope.run(() => useSelectorFieldActions({pageService: null, isEditable: computed(() => true)}))!
    await expect(field.selectEntities({})).rejects.toThrow(/PAGE_SERVICE|选择/)
  } finally {scope.stop()}
})
