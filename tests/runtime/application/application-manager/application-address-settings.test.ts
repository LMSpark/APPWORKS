import {expect, it} from 'vitest'
import {bodyText, click, http, open, rowButtonFor} from './application-manager-page-test-setup'
import {settle} from './application-manager-page-harness'

it.each([false, 0, '   '])('运行地址 %j 不得当作显式清空或有效路径保存', async value => {
  const {wrapper, view} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  const form = view('Base_AppSystemList', 'form')
  form.updateEditingValue('APP-1', 'WebUrl', value)
  await click('保存')
  expect(http.saves).toHaveLength(0)
  expect(bodyText()).toContain('站点运行')
  expect(form.getEditingRow('APP-1')?.['WebUrl']).toBe(value)
})

it('运行地址按校验后的路径写入并回读，保留其他应用的配置', async () => {
  const {wrapper, view} = await open()
  const other = () => http.records['Base_AppSystemList']?.find(row => row['rowid'] === 'APP-2')
  const original = {...other()}
  expect(original['rowid']).toBe('APP-2')
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  view('Base_AppSystemList', 'form').updateEditingValue('APP-1', 'WebUrl', '  /new-route  ')
  await click('保存')
  expect(http.saves).toMatchObject([{changed: [{rowid: 'APP-1', WebUrl: '/new-route'}]}])
  expect(other()).toEqual(original)
  expect(bodyText()).not.toContain('编辑应用系统')
})
