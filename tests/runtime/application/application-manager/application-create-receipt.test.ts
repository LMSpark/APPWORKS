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

it.each([
  {table: 'Base_AppAndSource_Relation', error: '默认数据库回读未确认', retry: '核验开通关联'},
  {table: 'Base_NavigationInfo', error: '导航根回读未确认', retry: '核验开通关联'},
  {table: 'Base_MainBody_RoleUser', error: '原关系回读未确认', retry: '核验负责人'},
])('开通分项 $table 新增同时报告删除时不认领成功且不重发', async ({table, error, retry}) => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const ds = dataSet(), dispatch = ds.saveChangesInPhases.bind(ds)
  vi.spyOn(ds, 'saveChangesInPhases').mockImplementationOnce(dispatch).mockImplementationOnce(async phases => {
    const result = await dispatch(phases)
    const receipts = result.results.flatMap(item => item.data?.viewResults ?? [])
    const receipt = receipts.find(item => item.tableName === table)
    if (!receipt) throw Error('缺少原开通分项')
    receipt.deletedCount = 1
    return result
  })
  await click('保存')
  expect(http.saves).toHaveLength(4)
  expect(bodyText()).toContain(error)
  await click(retry)
  expect(bodyText()).toContain(error)
  expect(http.saves).toHaveLength(4)
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('新增成功', 'success')
})
