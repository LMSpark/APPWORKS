import {expect, it, vi} from 'vitest'
import {bodyText, click, http, open, pageUi, rowButtonFor} from './application-manager-page-test-setup'
import {settle} from './application-manager-page-harness'

it.each(['停用', '字段不可见', '同时更新地址', '原提交未知'])('应用状态原键核验只读不重写，%s', async mode => {
  const {wrapper, view} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  const table = 'Base_AppSystemList', form = view(table, 'form')
  form.updateEditingValue('APP-1', 'AppType', '6')
  if (mode === '同时更新地址') form.updateEditingValue('APP-1', 'WebUrl', '/different')
  if (mode === '原提交未知') http.failAfterWrite = true
  http.amendReadResult = (name, data) => {
    if (mode === '字段不可见' || name !== table || !http.saves.length || !Array.isArray(data['Items'])) return
    for (const row of data['Items']) if (row['rowid'] === 'APP-1') row['AppType'] = '1'
  }
  if (mode === '字段不可见') http.beforeSave = async () => {http.hiddenFieldsById = {[table]: {'APP-1': ['AppType']}}}
  try {await click('保存')} finally {
    delete http.amendReadResult
    delete http.beforeSave
    http.hiddenFieldsById = {}
  }
  expect(http.saves).toHaveLength(1)
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('保存成功', 'success')
  if (mode === '原提交未知') {
    await click('核验原提交')
    expect(form.hasUnconfirmedSave).toBe(true)
  } else {
    expect(bodyText()).toContain('应用状态回读未确认')
    await click('核验应用状态')
    expect(pageUi.showMessage).toHaveBeenCalledWith('保存成功', 'success')
  }
  expect(http.saves).toHaveLength(1)
})

it('应用停用回执缺项时再次保存不能绕开原提交', async () => {
  const {wrapper, view, dataSet} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  view('Base_AppSystemList', 'form').updateEditingValue('APP-1', 'AppType', '6')
  const ds = dataSet(), dispatch = ds.saveChangesInPhases.bind(ds)
  vi.spyOn(ds, 'saveChangesInPhases').mockImplementationOnce(async phases => {
    const result = await dispatch(phases)
    result.results[0]?.data?.viewResults?.splice(0)
    return result
  })
  for (let attempt = 0; attempt < 2; attempt++) {
    await click('保存')
    expect(bodyText()).toContain('应用状态没有原应用保存回执')
    expect(http.saves).toHaveLength(1)
    expect(pageUi.showMessage).not.toHaveBeenCalledWith('保存成功', 'success')
  }
})

it.each(['原次返回', '负责人未写入', '新地址尚未填完'])('保留后来编辑，原状态未核对前不派发新修改，%s', async mode => {
  const {wrapper, view, dataSet} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  const table = 'Base_AppSystemList', form = view(table, 'form')
  form.updateEditingValue('APP-1', 'AppType', '6')
  const later = mode === '新地址尚未填完' ? '   ' : '/later'
  const owner = view('Base_MainBody_RoleUser')
  if (mode !== '原次返回') {
    owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-2')
    vi.spyOn(owner, 'applyEditingRows').mockResolvedValueOnce({
      success: false,
      data: {appliedCount: 0, failedCount: 1, failedIds: ['OWNER-1'], failedErrors: {'OWNER-1': '未写入'}},
    })
  }
  const ds = dataSet(), dispatch = ds.saveChangesInPhases.bind(ds)
  vi.spyOn(ds, 'saveChangesInPhases').mockImplementationOnce(async phases => {
    const result = await dispatch(phases)
    form.updateEditingValue('APP-1', 'WebUrl', later)
    return result
  })
  http.beforeSave = async () => {http.hiddenFieldsById = {[table]: {'APP-1': ['AppType']}}}
  try {
    await click('保存')
    if (mode !== '原次返回') await click('保存')
    expect(http.saves.map(item => item.table)).toEqual([table])
    expect(bodyText()).toContain('应用状态回读未确认')
  } finally {
    delete http.beforeSave
    http.hiddenFieldsById = {}
  }
  await click('核验应用状态')
  expect(bodyText()).toContain('仍有未提交')
  expect(form.getEditingPatch('APP-1')).toEqual({WebUrl: later})
  expect(http.saves).toHaveLength(1)
  await click('保存')
  if (mode !== '原次返回') {
    expect(http.saves.map(item => item.table)).toEqual([table, 'Base_MainBody_RoleUser'])
    expect(bodyText()).toContain('仍有未提交')
    expect(form.getEditingPatch('APP-1')).toEqual({WebUrl: later})
    if (mode === '新地址尚未填完') form.updateEditingValue('APP-1', 'WebUrl', '/later')
    await click('保存')
  }
  expect(http.saves.filter(item => item.table === table).map(item => item.changed)).toEqual([
    [{rowid: 'APP-1', AppType: '6'}], [{rowid: 'APP-1', WebUrl: '/later'}],
  ])
  expect(http.saves.filter(item => item.table === 'Base_MainBody_RoleUser')).toHaveLength(mode !== '原次返回' ? 1 : 0)
  expect(pageUi.showMessage).toHaveBeenCalledWith('保存成功', 'success')
})
