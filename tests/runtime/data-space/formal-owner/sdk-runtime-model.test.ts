import { expect, it, vi } from 'vitest'
import { resolveRuntimeModel, type RuntimeModelRequest } from '@spark-appworks/spark-data-sdk'
import { DataSpaceQueryContext, DataSpaceQueryTable, type DataSpaceQueryIdentity } from '@spark-appworks/spark-data'

it('运行模型引导独立于业务数据集，元数据身份失效后不读取来源表', async () => {
  let active = true
  const query = vi.fn(async (identity: DataSpaceQueryIdentity) => {
    const row = identity.metaName === 'Base_DataSet'
      ? {rowid: 'S', Name: 'Directory'}
      : {rowid: 'M', dataSetId: 'S', Name: 'Apps', MetaName: 'app', DbId: 'DB',
        Type: '数据库表', PrimaryKeyFields: '', IsBusinessMain: 1}
    const snapshot = new DataSpaceQueryTable(identity).applyResult({Result: {
      primaryKeyField: 'rowid', allowAdd: false, data: {Count: 1, Items: [{...row, lingma_sys_params: {h: []}}]},
    }})
    if (identity.metaName === 'Base_DataModel') active = false
    return new DataSpaceQueryContext({identity, snapshot, scope: 'scope', readScope: () => 'scope'})
  })
  const input: RuntimeModelRequest = {
    api: {query}, designScenarioId: 'metadata', dataSpaceId: 'S', modelId: 'M', metaName: 'Apps',
    assertCurrent: () => { if (!active) throw new Error('原发布版本已失效') },
  }
  await expect(resolveRuntimeModel(input)).rejects.toThrow('原发布版本已失效')
  expect(query.mock.calls.map(([key]) => key.metaName)).toEqual(['Base_DataSet', 'Base_DataModel'])
  if (false) {
    // @ts-expect-error 正式模型不能只传名称代替标识
    resolveRuntimeModel({...input, modelId: undefined})
    // @ts-expect-error 不能略过执行域及版本守卫
    resolveRuntimeModel({...input, assertCurrent: undefined})
  }
})
