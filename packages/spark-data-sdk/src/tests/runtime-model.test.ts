import { expect, it, vi } from 'vitest'
import { DataSpaceQueryContext, DataSpaceQueryTable, resolveFormalOutputFields, resolveFormalNewRowFields,
  type DataSpaceQueryIdentity } from '@spark-appworks/spark-data'
import { resolveRuntimeModel } from '../index'

type Fault = 'key' | 'hidden' | 'stale' | 'duplicate' | 'partial' | 'tenant' | 'binding' | 'alias' | 'scope'

function fixture(fault?: Fault) {
  const fields = Array.from({length: 23}, (_, i) => ({
    rowid: `F${i}`, dataSetId: 'S', dataModelId: 'M', type: 'dataModel',
    Name: i === 0 ? 'rowid' : i === 1 ? 'AppType' : `Field${i}`,
    AsName: i === 0 ? 'AppKey' : '', FieldType: 'varchar', IsOutput: i < 10 ? 1 : 0,
    ValueFun: null, Group: null, DISTINCT: 0, Order: i, OrderType: '',
  }))
  const tables = new Map<string, readonly Record<string, unknown>[]>([
    ['Base_DataSet', [{rowid: 'S', Name: 'Space'}]],
    ['Base_DataModel', [{rowid: fault === 'binding' ? 'Other' : 'M', dataSetId: 'S', Name: 'Apps',
      MetaName: 'AppTable', DbId: 'DB', Type: '数据库表', PrimaryKeyFields: 'lingma_sys_ent,AppKey', IsBusinessMain: 1}]],
    ['Base_DataModel_Field', fields],
    ['View_TblList', [{rowid: 'T', dbid: fault === 'scope' ? 'Other' : 'DB', tblname: 'AppTable'}]],
    ['Base_TblField', [
      {rowid: 'E', tblid: 'T', enname: 'lingma_sys_ent', IsPKey: 1},
      {rowid: 'K', tblid: 'T', enname: fault === 'key' ? 'Foreign' : 'rowid', IsPKey: fault === 'tenant' ? 0 : 1,
        ...(fault === 'alias' ? {ispkey: 0} : {})},
    ]],
  ])
  let token = 'original'
  const query = vi.fn(async (identity: DataSpaceQueryIdentity) => {
    expect(identity.scenarioId).toBe('D')
    const rows = tables.get(identity.metaName)
    if (!rows) throw Error('Unexpected metadata model')
    const readingFields = identity.metaName === 'Base_DataModel_Field'
    const items = readingFields && fault === 'duplicate' ? [...rows, ...rows.slice(0, 1)] : rows
    const snapshot = new DataSpaceQueryTable(identity).applyResult({Result: {
      primaryKeyField: 'rowid', allowAdd: false,
      data: {Count: readingFields && fault === 'partial' ? items.length + 1 : items.length,
        Items: items.map(row => ({...row, lingma_sys_params: {
          h: fault === 'hidden' && identity.metaName === 'Base_TblField' ? ['IsPKey'] : [],
        }}))},
    }})
    const context = new DataSpaceQueryContext({identity, snapshot, scope: token, readScope: () => token})
    if (fault === 'stale' && readingFields) token = 'revoked'
    return context
  })
  return {query, resolve: () => resolveRuntimeModel({
    api: {query}, designScenarioId: 'D', dataSpaceId: 'S', modelId: 'M', metaName: 'Apps',
    assertCurrent: () => { if (token !== 'original') throw Error('Access revoked') },
  })}
}

it('保留完整模型、独立输出与新增输入，物理键映射到正式别名', async () => {
  const {resolve, query} = fixture()
  const model = await resolve()
  expect(model).toMatchObject({id: 'M', sourceTableId: 'T', primaryKey: 'AppKey'})
  expect(model.fields).toHaveLength(23)
  expect(resolveFormalOutputFields(model)).toHaveLength(10)
  expect(resolveFormalNewRowFields(model, ['Field22'])).toMatchObject([{name: 'Field22'}])
  expect(query).toHaveBeenCalledTimes(5)
})

const faults: readonly Fault[] = ['key', 'hidden', 'duplicate', 'partial', 'tenant', 'binding', 'alias', 'scope']
it.each(faults)('拒绝错误的来源证据 %s', async fault => {
  await expect(fixture(fault).resolve()).rejects.toThrow()
})

it('撤权后不得交付模型或补发查询', async () => {
  const {resolve, query} = fixture('stale')
  await expect(resolve()).rejects.toThrow('Access revoked')
  expect(query).toHaveBeenCalledTimes(5)
})
