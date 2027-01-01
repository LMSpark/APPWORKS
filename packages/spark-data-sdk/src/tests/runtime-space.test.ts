import { expect, it, vi } from 'vitest'
import { createDataSdk, openRuntimeSpace, type OpenRuntimeSpace } from '../index'

it('缺少正式表清单时不进入宿主传输', () => {
  const currentContext = vi.fn(() => ({principalId: 'u', tenantId: 'T', projectId: null, generation: 1}))
  const input: OpenRuntimeSpace = {
    sdk: createDataSdk({currentContext}),
    config: {scenarioId: 'S', dataSetName: 'Space', tables: {Orders: {tableName: 'Orders', columns: [], views: {default: {}}}}},
    models: {},
    port: {
      get http(): never {throw new Error('unexpected transport')},
      readScope(): never {throw new Error('unexpected scope')},
    },
    assertAuthorized: vi.fn(),
  }
  expect(() => openRuntimeSpace(input)).toThrow('清单不完整')
  expect(currentContext).not.toHaveBeenCalled()
  if (false) {
    // @ts-expect-error 模型版本与权限必须复核
    openRuntimeSpace({...input, assertAuthorized: undefined})
    // @ts-expect-error 不接受快照代替按次取域函数
    openRuntimeSpace({...input, port: {...input.port, readScope: {token: '', headers: {}}}})
  }
})
