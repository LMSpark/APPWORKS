import { describe, expect, it, vi } from 'vitest'
import { DataSet, DataTable, DataView, type DataSetMetadata } from '@spark-appworks/spark-data'
import { createDataSdk, type DataSdkContext } from '../index'

const base = {principalId: 'U', tenantId: 'T', projectId: null, generation: 1}
const config: DataSetMetadata = {dataSetName: 'Directory', tables: {Apps: {tableName: 'Apps', columns: [{name: 'id', type: 'string', isPrimaryKey: true}], views: {default: {}}}}}

describe('独立 SDK 入口', () => {
  it('复用构造器但各自释放', () => {
    const sdk = createDataSdk({currentContext: () => base})
    const a = sdk.openDataSpace(config)
    const b = sdk.openDataSpace(config)
    const destroy = vi.spyOn(a.dataSet, 'destroy')
    expect(a.dataSet).toBeInstanceOf(DataSet)
    expect(a.dataSet.getTable('Apps')).toBeInstanceOf(DataTable)
    const view = a.dataSet.getView('Apps', 'default')!
    expect(view).toBeInstanceOf(DataView)
    expect(a.dataSet).not.toBe(b.dataSet)
    a.release()
    a.release()
    expect(destroy).toHaveBeenCalledTimes(1)
    expect(view.destroyed).toBe(true)
    expect(a.assertCurrent).toThrow('已释放')
    b.assertCurrent()
    b.release()
  })

  it.each([null, {...base, generation: 2}, {...base, tenantId: 'B'}, {...base, principalId: 'V'},
    {...base, projectId: 'App'}])('撤销原代次后不复活 %j', next => {
    let current: DataSdkContext | null = base
    const handle = createDataSdk({currentContext: () => current}).openDataSpace(config)
    current = next
    expect(handle.assertCurrent).toThrow('已失效')
    current = base
    expect(handle.assertCurrent).toThrow('已释放')
  })

  it('拒绝缺失和错误身份', () => {
    for (const value of [null, {...base, tenantId: ' '}, {...base, generation: NaN}, {...base, projectId: ''}]) {
      expect(() => createDataSdk({currentContext: () => value}).openDataSpace(config)).toThrow('执行域')
    }
  })
})

if (false) {
  // @ts-expect-error 必须提供会话读取方
  createDataSdk({})
  // @ts-expect-error 代次必须是数值
  createDataSdk({currentContext: () => ({...base, generation: '1'})})
  // @ts-expect-error 必须显式区分目录和应用
  createDataSdk({currentContext: () => ({principalId: 'U', tenantId: 'T', generation: 1})})
}
