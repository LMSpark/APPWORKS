import {describe, expect, it} from 'vitest'
import {compareSaveTargets, hasConsistentSaveTotals, type DataSetSaveChangesResult} from '@spark-appworks/spark-data'

const header = {tableName: 'Form@items', viewId: 'current', createdCount: 0, savedCount: 1, deletedCount: 0}
const items = {tableName: 'Form', viewId: 'items@current', createdCount: 2, savedCount: 0, deletedCount: 1}
const targets = [header, items]

function successfulBatch(): DataSetSaveChangesResult {
  return {
    viewCount: 2, createdCount: 2, savedCount: 1, deletedCount: 1, appliedEditingRows: 1,
    failedCount: 0, failedEditingRows: 0, failedViews: [],
    viewResults: [items, header].map(item => ({...item, appliedEditingRows: item.savedCount,
      failedCount: 0, failedEditingRows: 0, failedIds: [], failedErrors: {}})),
  }
}

describe('原批次要求每个指定视图产生写入', () => {
  it('接受分项乱序及名称中的分隔符，原回执保留给独立回读', () => {
    const batch = successfulBatch()
    const original = structuredClone(batch)
    expect(compareSaveTargets(batch, targets)).toEqual({status: 'matched'})
    expect(batch).toEqual(original)
    expect(compareSaveTargets(batch, [items, header])).toEqual({status: 'matched'})
  })

  it('总数相同不能抵消视图间的动作错配或重复使用一个目标', () => {
    const batch = successfulBatch()
    const mismatch = {status: 'mismatch', tableName: header.tableName, viewId: header.viewId}
    expect(compareSaveTargets(batch, [{...header, savedCount: 0, deletedCount: 1},
      {...items, deletedCount: 0, savedCount: 1}])).toEqual(mismatch)
    expect(compareSaveTargets(batch, [header, header])).toEqual(mismatch)
    expect(compareSaveTargets(batch, [items]).status).toBe('invalid')
    expect(compareSaveTargets(batch, [items, {...header, viewId: 'other'}]).status).toBe('mismatch')
  })

  it('不接受多报视图、重复分项、失败明细和错误汇总', () => {
    const batch = successfulBatch()
    const [first, second] = batch.viewResults
    if (!first || !second) throw Error('缺少测试回执')
    expect(compareSaveTargets({...batch, viewCount: 3}, targets).status).toBe('invalid')
    expect(compareSaveTargets({...batch, savedCount: 0}, targets).status).toBe('invalid')
    expect(compareSaveTargets({...batch, viewResults: [first, {...second, failedIds: ['K']}]}, targets).status).toBe('invalid')
    const duplicate = {...second, tableName: first.tableName, viewId: first.viewId}
    expect(compareSaveTargets({...batch, viewResults: [first, duplicate]}, targets).status).toBe('invalid')
  })

  it('无改动允许合法零回执，不能据此确认目标已经写入', () => {
    const empty = {...successfulBatch(), viewResults: [], createdCount: 0, savedCount: 0, deletedCount: 0, appliedEditingRows: 0}
    expect(hasConsistentSaveTotals(empty)).toBe(true)
    expect(compareSaveTargets(empty, targets)).toEqual({status: 'empty'})
  })
})
