import {expect, it, vi} from 'vitest'
import {DataSet} from '@spark-appworks/spark-data'
import {readByKey} from '../index'

it('非正式表或已撤权的原次不得派发按键查询', async () => {
  const ds = DataSet.fromJson({scenarioId: 'S', tables: {Apps: {columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
    views: {default: {pageSize: 2, queryConfig: {allPages: true, maxRows: 2}}}}}})
  try {
    const view = ds.getView('Apps', 'default')!
    const refresh = vi.spyOn(view, 'requestRefresh')
    const input = {view, keyField: 'id', key: 'A', assertCurrent: vi.fn(), project: vi.fn()}
    await expect(readByKey(input)).rejects.toThrow('正式模型')
    await expect(readByKey({...input, assertCurrent() {throw new Error('revoked')}})).rejects.toThrow('revoked')
    expect(refresh).not.toHaveBeenCalled()
    expect(input.project).not.toHaveBeenCalled()
    if (false) {
      // @ts-expect-error 不能由调用方省略原次复核
      void readByKey({...input, assertCurrent: undefined})
      // @ts-expect-error 不隐式转换非字符串身份
      void readByKey({...input, key: 1})
    }
  } finally {ds.destroy()}
})
