import { expect, expectTypeOf, it } from 'vitest'
import { createDataSdk, type DataSdkContext } from '@spark-appworks/spark-data-sdk'
import { DataSet, DataView } from '@spark-appworks/spark-data'

it('宿主通过 SDK 公共入口取得同一内核的目录视图，切企后释放旧视图', () => {
  let context: DataSdkContext = {principalId: 'u', tenantId: 'first', projectId: null, generation: 1}
  const sdk = createDataSdk({currentContext: () => context})
  const handle = sdk.openDataSpace({
    dataSetName: 'Directory',
    tables: {Apps: {tableName: 'Apps', columns: [{name: 'id', type: 'string', isPrimaryKey: true}], views: {default: {}}}},
  })
  try {
    expect(handle.dataSet).toBeInstanceOf(DataSet)
    const view = handle.dataSet.getView('Apps', 'default')
    expect(view).toBeInstanceOf(DataView)
    context = {...context, tenantId: 'second'}
    expect(handle.assertCurrent).toThrow('已失效')
    expect(view?.destroyed).toBe(true)
  } finally {
    handle.release()
  }
})

// 两个实际消费者的构建配置均必须满足各自正式类型，禁止只验证源码别名。
it('编译应用构建和测试消费配置', () => {
  expectTypeOf<typeof import('../../../../vite.config').default>().toMatchTypeOf<import('vite').UserConfigExport>()
  expectTypeOf<typeof import('../../../../vitest.config').default>().toMatchTypeOf<import('vitest/config').ViteUserConfigExport>()
})
