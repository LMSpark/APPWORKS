import {expect, it, vi} from 'vitest'
import {executeActionDescriptor} from '../../../packages/spark-component/src/page/actions/action-executor'
import {navigationFixture} from './zero-code-events.fixture'

it.each(['original', 'query', 'router', 'field', 'cursor'])('reports a navigation rejection only to its original target (%s)', async mode => {
  const {ds, view, router, ctx, service} = await navigationFixture('Bob')
  try {
    const row = view.rows[1]!
    router.push.mockImplementation(async () => {
      if (mode === 'query') await view.loadFromServer()
      if (mode === 'router') ctx.getRouter = () => ({push: vi.fn()})
      if (mode === 'field') row['name'] = 'changed'
      if (mode === 'cursor') view.setCurrentRowById(42)
      throw Error('无法打开原详情')
    })
    await executeActionDescriptor({action: 'navigate', path: '/ticket/{id}/{name}',
      then: {action: 'show-message', message: 'done'}}, ctx, {eventArgs: [row]})
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/ticket/42/Bob')
    if (mode === 'original' || mode === 'cursor') {
      expect(service.showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('无法打开原详情'), 'error')
    } else expect(service.showMessage).not.toHaveBeenCalled()
  } finally {ds.destroy()}
})
