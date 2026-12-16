import {expect, it} from 'vitest'
import {DataSpaceRowPermission} from '../../query/formal-owner/model/row-permission'

it.each(['allow', 'deny', 'deny-when-system-key', 'visible-readonly'] as const)(
  '格式错误的权限不能回落到缺载荷策略 %s', missingAuthPolicy => {
    for (const raw of [false, true, 0, 1, '', '{}', [], [{e: ['name']}]]) {
      expect(() => new DataSpaceRowPermission({row: {lingma_sys_params: raw}, missingAuthPolicy}))
        .toThrow('SPARK_ROW_PERMISSION_FORMAT')
    }
  })
