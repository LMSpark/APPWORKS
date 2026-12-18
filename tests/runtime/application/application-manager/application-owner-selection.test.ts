import {expect, it} from 'vitest'
import {PERSON_SCENARIO} from '@/views/features/application/application-manager/model/application-owner-candidates'
import {bodyText, click, fillCreate, http, open, pickReference, rowButtonFor} from './application-manager-page-test-setup'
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

it.each(['create', 'resume', 'readback', 'missing'])('checks the owner application at %s', async phase => {
  const {view} = await open()
  await fillCreate(view)
  const owner = view('Base_MainBody_RoleUser')
  const id = owner.getPkKey(owner.currentRow!)
  if (id === undefined) throw Error('缺少负责人关系')
  const appId = owner.getEditingRow(id)?.['sysId']
  expect(appId).toBeTruthy()
  if (phase === 'resume') {
    let calls = 0
    http.beforeSave = async () => {if (++calls === 1) http.rejectNextSave = true}
    await click('保存')
    expect(http.saves.map(save => save.table)).toEqual(['Base_AppSystemList'])
  }
  if (phase === 'readback' || phase === 'missing') {
    http.beforeDefinitionRead = async table => {
      if (table !== 'Base_MainBody_RoleUser') return
      const saved = http.records[table]?.find(row => row['EntityPKValue'] === appId)
      if (saved && phase === 'missing') delete saved['sysId']
      else if (saved) saved['sysId'] = 'OTHER-APP'
    }
  } else owner.updateEditingValue(id, 'sysId', 'OTHER-APP')
  await click('保存')
  expect(bodyText()).toContain('负责人关系与原应用')
  if (phase === 'readback' || phase === 'missing') {
    const saved = http.records['Base_MainBody_RoleUser']?.find(row => row['EntityPKValue'] === appId)
    if (!saved) throw Error('缺少已保存关系')
    delete http.beforeDefinitionRead
    saved['sysId'] = appId
    await click('核验负责人')
  } else {
    expect(http.saves).toHaveLength(phase === 'create' ? 0 : 1)
    owner.updateEditingValue(id, 'sysId', appId)
    await click('保存')
  }
  expect(http.saves.filter(save => save.table === 'Base_AppSystemList')).toHaveLength(1)
  expect(http.saves.filter(save => save.table === 'Base_MainBody_RoleUser')).toHaveLength(1)
  expect(bodyText()).not.toContain('新增应用系统')
})

it.each(['', 'OTHER-APP'])('checks an existing owner system reference (%s)', async system => {
  const {wrapper} = await open()
  const relation = http.records['Base_MainBody_RoleUser']?.find(row => row['rowid'] === 'OWNER-1')
  if (!relation) throw Error('缺少原应用负责人')
  relation['sysId'] = system
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  if (system) {
    expect(bodyText()).toContain('负责人关系与原应用不一致')
    expect(bodyText()).not.toContain('编辑应用系统')
  } else {
    expect(bodyText()).toContain('编辑应用系统')
    expect(bodyText()).not.toContain('负责人关系与原应用不一致')
  }
  expect(http.saves).toHaveLength(0)
})

it.each(['RoleIdField', 'CategoryID'].flatMap(field => ['edit', 'create'].map(mode => ({field, mode}))))(
  'rejects a substituted owner scope $field before $mode dispatch', async ({field, mode}) => {
    const {wrapper, view} = await open()
    if (mode === 'create') await fillCreate(view)
    else {
      rowButtonFor(wrapper, 'needle description', '编辑').click()
      await settle()
      await click('选择负责人')
      await pickReference('李四')
    }
    const owner = view('Base_MainBody_RoleUser')
    const id = mode === 'create' ? owner.getPkKey(owner.currentRow!)! : 'OWNER-1'
    const prior = owner.getEditingRow(id)?.[field]
    expect(prior).toEqual(expect.any(String))
    owner.updateEditingValue(id, field, 'OTHER')
    expect(owner.getEditingRow(id)?.[field]).toBe('OTHER')
    await click('保存')
    expect(http.saves).toHaveLength(0)
    expect(bodyText()).toContain('负责人关系的角色或分类与本次范围不一致')
    owner.updateEditingValue(id, field, prior)
    await click('保存')
    expect(http.saves.filter(save => save.table === 'Base_MainBody_RoleUser')).toHaveLength(1)
  },
)

it.each(['choose', 'save', 'readback'])('rejects a narrowed lookup hiding a duplicate owner reference at %s', async phase => {
  const {wrapper, view, observed} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  await click('选择负责人')
  const lookup = [...observed].find(runtime => runtime.getDataSet(PERSON_SCENARIO))?.getDataSet(PERSON_SCENARIO)
    ?.getView('Base_UserInfo', 'applicationOwnerByKey')
  if (!lookup) throw Error('缺少负责人核验视图')
  const reads = () => http.reads.filter(read => read.table === 'Base_UserInfo').length
  let before = reads()
  const narrow = () => {
    before = reads()
    http.records['Base_UserInfo']?.push({ID: 'OTHER-ID', rowid: 'USER-2', UserName: '另一档案'})
    lookup.filterExpression = {field: 'UserName', operator: 'eq', value: '李四'}
  }
  if (phase === 'choose') narrow()
  await pickReference('李四')
  if (phase === 'save') narrow()
  if (phase === 'readback') http.beforeSave = async () => {narrow()}
  if (phase !== 'choose') await click('保存')
  expect(http.saves).toHaveLength(phase === 'readback' ? 1 : 0)
  expect(bodyText()).toContain('负责人核验范围已变化')
  expect(reads()).toBe(before)
  if (phase === 'choose') expect(view('Base_MainBody_RoleUser').getEditingRow('OWNER-1')?.['UserIdField']).toBe('USER-1')
  if (phase === 'readback') {
    expect(bodyText()).toContain('负责人写入已确认')
    lookup.filterExpression = undefined
    await click('核验负责人')
    expect(bodyText()).toContain('未能按原键读取唯一可用的负责人')
    http.records['Base_UserInfo']?.pop()
    await click('核验负责人')
    expect(bodyText()).not.toContain('编辑应用系统')
    expect(http.saves).toHaveLength(1)
  }
})
