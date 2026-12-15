import {expect, it, vi} from 'vitest'
import {bodyText, click, fillCreate, http, open, pageUi} from './application-manager-page-test-setup'

it.each(['重复回执', '混入删除'])('应用主记录新增遇到%s时不派发后继操作，也不重复创建', async mode => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const ds = dataSet(), dispatch = ds.saveChangesInPhases.bind(ds)
  vi.spyOn(ds, 'saveChangesInPhases').mockImplementationOnce(async phases => {
    const result = await dispatch(phases)
    const receipts = result.results[0]?.data?.viewResults
    const receipt = receipts?.[0]
    if (!receipts || !receipt) throw Error('缺少主记录回执')
    if (mode === '重复回执') receipts.push({...receipt})
    else receipts[0] = {...receipt, deletedCount: 1}
    return result
  })
  await click('保存')
  expect(http.saves.map(save => save.table)).toEqual(['Base_AppSystemList'])
  expect(bodyText()).toContain('应用主记录缺少原键新增回执')
  await click('保存')
  expect(http.saves).toHaveLength(1)
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')
})
