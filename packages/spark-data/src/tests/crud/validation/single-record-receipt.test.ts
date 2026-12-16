import {expect, it, vi} from 'vitest'
import {resourceOwners} from './query-save.fixture'

it.each(['operation', 'count', 'failed-view', 'failed-id', 'failed-error', 'created-key', 'original'])(
  '原记录更新只接纳批次与唯一分项一致的回执 %s', async mode => {
    const f = await resourceOwners()
    try {
      const save = f.dataSet.saveChanges.bind(f.dataSet)
      vi.spyOn(f.dataSet, 'saveChanges').mockImplementationOnce(async options => {
        const result = await save(options)
        const batch = result.data!
        const item = batch.viewResults[0]!
        if (mode === 'operation') {
          batch.createdCount = item.createdCount = 1
          batch.savedCount = item.savedCount = 0
        }
        if (mode === 'count') batch.savedCount = 2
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
