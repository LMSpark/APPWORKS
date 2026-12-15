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

it.each(['错批次', '错主键', '少分项'])('应用原次核验遇到%s不接纳，下一次仍只核原请求', async mode => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const ds = dataSet()
  let phase = 0
  http.beforeSave = async () => {if (++phase === (mode === '错批次' ? 1 : 2)) http.failAfterWrite = true}
  await click('保存')
  const count = http.saves.length, batchId = ds.saveJournal.batchId
  expect(batchId).toBeTruthy()
  const verify = ds.verifySaveJournalAndRead.bind(ds)
  const calls = vi.spyOn(ds, 'verifySaveJournalAndRead').mockImplementationOnce(async options => {
    const result = await verify(options)
    const {journal} = result
    if (mode === '错批次') return {...result, journal: {...journal, batchId: 'OTHER'}}
    const views = mode === '少分项' ? journal.views.slice(1)
      : journal.views.map((item, index) => index ? item : {...item, ids: ['OTHER']})
    return {...result, journal: {...journal, views}}
  })
  await click('核验原提交')
  expect(bodyText()).toContain('原保存批次或办理对象已变化')
  expect(ds.saveJournal.batchId).toBe(batchId)
  await click('核验原提交')
  expect(bodyText()).toContain('原请求终态')
  expect(calls.mock.calls.map(([options]) => options.batchId)).toEqual([batchId, batchId])
  expect(http.saves).toHaveLength(count)
})

it('原次核验缺少批次时不调用保存，恢复批次后只核验原主记录', async () => {
  const {view, dataSet} = await open()
  await fillCreate(view)
  const ds = dataSet()
  http.failAfterWrite = true
  await click('保存')
  const original = ds.saveJournal
  const save = vi.spyOn(ds, 'saveChanges')
  const verify = vi.spyOn(ds, 'verifySaveJournalAndRead')
  const journal = vi.spyOn(ds, 'saveJournal', 'get').mockReturnValue({...original, batchId: null})
  try {
    await click('核验原提交')
    expect(bodyText()).toContain('原保存批次或办理对象已变化')
    expect(save).not.toHaveBeenCalled()
    expect(verify).not.toHaveBeenCalled()
  } finally {journal.mockRestore()}
  await click('核验原提交')
  expect(verify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({batchId: original.batchId}))
  expect(http.saves).toHaveLength(1)
})
