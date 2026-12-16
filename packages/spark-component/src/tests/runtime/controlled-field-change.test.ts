import {expect, it, vi} from 'vitest'
import {useControlledFieldChange} from '../../components/fields/data-components/composables/value/useControlledFieldChange'

it.each(['binding', 'intent'] as const)('checks %s before reading and after an async callback', async reason => {
  let active = false
  const getValue = vi.fn(() => 'previous')
  const syncValue = vi.fn(), emitUpdate = vi.fn(), afterDefault = vi.fn()
  const onChange = vi.fn(async () => {
    await Promise.resolve()
    active = false
  })
  const field = useControlledFieldChange<string>({
    getValue, syncValue, emitUpdate, afterDefault, handlerSource: {onChange},
    captureWriteGuard: () => () => reason !== 'binding' || active,
  })
  const change = () => field.handleControlledChange('next', () => reason !== 'intent' || active)
  expect(await change()).toBe(false)
  expect(getValue).not.toHaveBeenCalled()
  expect(onChange).not.toHaveBeenCalled()
  active = true
  expect(await change()).toBe(false)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(syncValue).not.toHaveBeenCalled()
  expect(emitUpdate).not.toHaveBeenCalled()
  expect(afterDefault).not.toHaveBeenCalled()
})
