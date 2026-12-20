import {expect, it, vi} from 'vitest'
import {DataView} from '../../../data-view/data-view'
import {resourceOwners} from './query-save.fixture'

it.each(['operation', 'count', 'failed-view', 'failed-id', 'failed-error', 'created-key', 'edited-total', 'edited-excess', 'edited-fraction', 'invalid-failed', 'invalid-edit-failure', 'invalid-success', 'original'])(
  '原记录更新只接纳批次与唯一分项一致的回执 %s', async mode => {
    const f = await resourceOwners()
    try {
      const save = f.dataSet.saveChanges.bind(f.dataSet)
      vi.spyOn(f.dataSet, 'saveChanges').mockImplementationOnce(async options => {
        const result = await save(options)
        const batch = result.data!
        const item = batch.viewResults[0]!
        if (mode === 'invalid-success') Reflect.set(result, 'success', 'false')
        if (mode === 'operation') {
          batch.createdCount = item.createdCount = 1
          batch.savedCount = item.savedCount = 0
        }
        if (mode === 'count') batch.savedCount = 2
        if (mode === 'edited-total') batch.appliedEditingRows = item.appliedEditingRows === 0 ? 1 : 0
        if (mode === 'edited-excess') batch.appliedEditingRows = item.appliedEditingRows = 2
        if (mode === 'edited-fraction') batch.appliedEditingRows = item.appliedEditingRows = 0.5
        if (mode === 'invalid-failed') item.failedCount = Number.NaN
        if (mode === 'invalid-edit-failure') item.failedEditingRows = Number.NaN
        if (mode === 'failed-view') batch.failedViews.push({tableName: item.tableName, viewId: item.viewId})
        if (mode === 'failed-id') item.failedIds.push('1')
        if (mode === 'failed-error') item.failedErrors['1'] = '未生效'
        if (mode === 'created-key') item.createdIdentities = [{submittedId: '1', savedId: '2'}]
        return result
      })
      f.items.updateEditingValue('1', 'title', 'Updated')
      const pending = f.dataSet.saveRecord(f.items, '1')
      if (mode === 'original') await expect(pending).resolves.toMatchObject({savedCount: 1})
      else await expect(pending).rejects.toThrow('原记录没有已确认的保存回执')
      expect(f.database.save).toHaveBeenCalledOnce()
      expect(f.stored.get('Items')).toEqual([{id: '1', title: 'Updated'}])
    } finally {f.dataSet.destroy()}
  })

it.each(['summary', 'detail', 'success', 'original'])('单视图原提交只确认一致的成功分项 %s', async mode => {
  const f = await resourceOwners()
  try {
    const save = f.dataSet.saveChanges.bind(f.dataSet)
    vi.spyOn(f.dataSet, 'saveChanges').mockImplementationOnce(async options => {
      const result = await save(options)
      const batch = result.data!
      if (mode === 'summary') batch.savedCount++
      if (mode === 'detail') batch.viewResults[0]!.failedErrors['1'] = '待核'
      if (mode === 'success') Reflect.set(result, 'success', 'false')
      return result
    })
    f.items.updateEditingValue('1', 'title', 'Updated')
    const outcome = await f.dataSet.saveView(f.items)
    expect(outcome.state).toBe(mode === 'original' ? 'confirmed' : 'unknown')
    expect(f.database.save).toHaveBeenCalledOnce()
  } finally { f.dataSet.destroy() }
})

it.each(['detail', 'fraction', 'success', 'identity', 'extra', 'original'])('汇总回执矛盾时不执行保存后续操作 %s', async mode => {
  const f = await resourceOwners()
  const completed = vi.fn(), recovered = vi.fn()
  const release = f.dataSet.setSaveCompletionHandler(completed, recovered)
  const save = DataView.saveQueryViews.bind(DataView)
  const spy = vi.spyOn(DataView, 'saveQueryViews').mockImplementationOnce(async targets => {
    const results = await save(targets)
    const result = results[0]!
    if (mode === 'detail') result.data!.failedErrors['1'] = '未确认'
    if (mode === 'fraction') result.data!.savedCount = 0.5
    if (mode === 'success') Reflect.set(result, 'success', 'false')
    if (mode === 'identity') Reflect.set(result.data!, 'viewId', 'other')
    if (mode === 'extra') results.push(result)
    return results
  })
  try {
    f.items.updateEditingValue('1', 'title', 'Updated')
    const outcome = await f.dataSet.saveView(f.items)
    expect(completed).toHaveBeenCalledTimes(mode === 'original' ? 1 : 0)
    expect(recovered).not.toHaveBeenCalled()
    expect(outcome.state).toBe(mode === 'original' ? 'confirmed' : 'unknown')
    expect(f.dataSet.saveJournal.views[0]?.state).toBe('applied')
    expect(f.database.save).toHaveBeenCalledOnce()
    expect(f.stored.get('Items')).toEqual([{id: '1', title: 'Updated'}])
  } finally { spy.mockRestore(); release(); f.dataSet.destroy() }
})
