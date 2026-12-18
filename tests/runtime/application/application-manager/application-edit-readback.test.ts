import {expect, it} from 'vitest'
import {bodyText, click, defaultApp, http, open, pageUi, rowButtonFor} from './application-manager-page-test-setup'
import {settle} from './application-manager-page-harness'

it.each([
  ['AppName', '更新名称'], ['AppDesc', '新简称'], ['Memo', '更新描述'], ['IsProjectRelation', true],
  ['isSass', true], ['isWeChat', true], ['Icon', 'document'], ['WeChatUrl', '/mini'], ['WeChartimg', '/image.png'],
] as const)('应用资料 %s 回读原值时保留门户意图，恢复只读不重写', async (field, value) => {
  const {wrapper, view} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  const table = 'Base_AppSystemList', form = view(table, 'form')
  const prior = form.getEditingRow('APP-1')?.[field]
  form.updateEditingValue('APP-1', field, value)
  const portal = [...document.body.querySelectorAll('.el-form-item')].find(item => item.textContent?.includes('租户门户'))
  portal?.querySelector<HTMLElement>('.el-switch')?.click()
  await settle()
  http.amendReadResult = (name, data) => {
    if (name !== table || !http.saves.length || !Array.isArray(data['Items'])) return
    for (const row of data['Items']) if (row['rowid'] === 'APP-1') row[field] = prior
  }
  try {await click('保存')} finally {delete http.amendReadResult}
  expect(http.saves.map(save => save.changed)).toEqual([[{rowid: 'APP-1', [field]: value === true ? 1 : value}]])
  expect(defaultApp.save).not.toHaveBeenCalled()
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('保存成功', 'success')
  expect(bodyText()).toContain('应用资料回读未确认')
  await click('核验应用资料')
  expect(http.saves).toHaveLength(1)
  expect(defaultApp.save).toHaveBeenCalledExactlyOnceWith('APP-1', '')
  expect(pageUi.showMessage).toHaveBeenCalledWith('保存成功', 'success')
})

it.each(['漏空值', '零值变成布尔', '隐藏简称'])('应用资料联改核对显式清空、零值和读权，%s', async mode => {
  const table = 'Base_AppSystemList'
  const {wrapper, view} = await open()
  const row = http.records[table]?.find(item => item['rowid'] === 'APP-1')
  if (!row) throw Error('缺少原应用')
  row['Memo'] = '原描述'
  row['isSass'] = 1
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  const form = view(table, 'form')
  form.updateEditingValue('APP-1', 'AppDesc', '更新简称')
  form.updateEditingValue('APP-1', 'Memo', '')
  form.updateEditingValue('APP-1', 'isSass', false)
  if (mode === '隐藏简称') http.hiddenFieldsById = {[table]: {'APP-1': ['AppDesc']}}
  http.amendReadResult = (name, data) => {
    if (name !== table || !http.saves.length || !Array.isArray(data['Items'])) return
    for (const item of data['Items']) {
      if (mode === '漏空值') delete item['Memo']
      if (mode === '零值变成布尔') item['isSass'] = false
    }
  }
  try {await click('保存')} finally {
    http.hiddenFieldsById = {}
    delete http.amendReadResult
  }
  expect(http.saves.map(save => save.changed)).toEqual([[{rowid: 'APP-1', AppDesc: '更新简称', Memo: '', isSass: 0}]])
  expect(bodyText()).toContain('应用资料回读未确认')
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('保存成功', 'success')
  await click('核验应用资料')
  expect(pageUi.showMessage).toHaveBeenCalledWith('保存成功', 'success')
  expect(http.saves).toHaveLength(1)
})
