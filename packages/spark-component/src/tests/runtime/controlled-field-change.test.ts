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

it.each(['accepted', 'cancelled', 'invalid'])('keeps an older callback from taking over a newer %s change', async mode => {
  let release!: () => void
  const pending = new Promise<void>(resolve => {release = resolve})
  const syncValue = vi.fn(), emitUpdate = vi.fn(), afterDefault = vi.fn()
  const onChange = vi.fn(async (value: string, _previous: string, control: {cancel: boolean}) => {
    if (value === 'old') await pending
    else if (mode === 'cancelled') control.cancel = true
  })
  const field = useControlledFieldChange<string>({
    getValue: () => 'initial', syncValue, emitUpdate, afterDefault, handlerSource: {onChange},
  })
  const old = field.handleControlledChange('old')
  expect(await field.handleControlledChange('new', () => mode !== 'invalid')).toBe(mode === 'accepted')
  release()
  expect(await old).toBe(mode === 'invalid')
  expect(onChange).toHaveBeenCalledTimes(mode === 'invalid' ? 1 : 2)
  const expected = mode === 'cancelled' ? [] : [mode === 'accepted' ? 'new' : 'old']
  expect(syncValue.mock.calls.map(([value]) => value)).toEqual(expected)
  expect(emitUpdate.mock.calls.map(([value]) => value)).toEqual(expected)
  expect(afterDefault.mock.calls.map(([value]) => value)).toEqual(expected)
})
