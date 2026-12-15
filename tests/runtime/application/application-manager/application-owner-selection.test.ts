import {expect, it} from 'vitest'
import {bodyText, click, http, open, pickReference, rowButtonFor} from './application-manager-page-test-setup'
import {settle} from './application-manager-page-harness'

it('rejects a substituted owner reference after selection until a new choice is made', async () => {
  const {wrapper, view} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  await click('选择负责人')
  await pickReference('李四')
  http.records['Base_UserInfo']?.push({ID: 'OTHER-PERSON', rowid: 'USER-3', UserName: '李四'})
  const owner = view('Base_MainBody_RoleUser')
  owner.updateEditingValue('OWNER-1', 'UserIdField', 'USER-3')
  await click('保存')
  expect(http.saves).toHaveLength(0)
  expect(bodyText()).toContain('本次负责人选择已变化')
  expect(owner.getEditingRow('OWNER-1')?.['UserIdField']).toBe('USER-3')
  await click('选择负责人')
  expect(bodyText()).toContain('人员编号')
  await pickReference('USER-2')
  await click('保存')
  expect(http.saves).toEqual([expect.objectContaining({table: 'Base_MainBody_RoleUser',
    changed: [{rowid: 'OWNER-1', UserIdField: 'USER-2'}]})])
})

it('does not expose a hidden owner number or accept that candidate', async () => {
  const {wrapper, view} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  http.hiddenFieldsById['Base_UserInfo'] = {'USER-2': ['rowid']}
  await click('选择负责人')
  expect(bodyText()).not.toContain('USER-2')
  await pickReference('李四')
  expect(view('Base_MainBody_RoleUser').getEditingRow('OWNER-1')?.['UserIdField']).toBe('USER-1')
  expect(http.saves).toHaveLength(0)
})
