import {expect, expectTypeOf, it} from 'vitest'
import type {verifyEnterpriseConfig} from '@/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback'
import {flushPromises} from '@vue/test-utils'
import {scenarioId, mountEnterpriseWorkspace, clickDialogAction} from './enterprise-regist-manager-page.fixture'

it.each(['hidden-policy', 'empty-edit', 'hidden-rules', 'invalid-range'])('isolates enterprise configuration checks (%s)', async mode => {
  const {row, backend, runtime} = await mountEnterpriseWorkspace()
  const table = 'Base_Enterprise_Info'
  const target = backend.records[table]?.find(item => item['rowid'] === 'E-SECOND')
  if (!target) throw Error('缺少原企业记录')
  if (mode === 'hidden-policy') {
    backend.hiddenFieldsById[table] = {'E-SECOND': ['loginPolicy']}
    delete target['loginPolicy']
  } else if (mode === 'hidden-rules') {
    backend.hiddenFieldsById[table] = {'E-SECOND': ['ent_config']}
    target['ent_config'] = '{"pwd_min_length":12,"pwd_max_length":8}'
  }
  await row.findAll('button').find(button => button.text() === '配置')?.trigger('click')
  await flushPromises()
  const view = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)
  if (!view) throw Error('缺少原企业配置视图')
  if (mode === 'hidden-policy') await clickDialogAction('无需审核')
  else if (mode === 'invalid-range') {
    view.updateEditingMember('E-SECOND', {field: 'ent_config', path: ['pwd_min_length'], value: 12})
    view.updateEditingMember('E-SECOND', {field: 'ent_config', path: ['pwd_max_length'], value: 8})
  } else view.updateEditingValue('E-SECOND', 'loginPolicy', mode === 'empty-edit' ? '' : 'RESTRICTED')
  await clickDialogAction('保存配置')
  if (mode === 'empty-edit' || mode === 'invalid-range') {
    expect(backend.saves).toHaveLength(0)
    expect(document.body.textContent).toContain(mode === 'empty-edit' ? '请选择登录策略' : '密码最大长度必须大于最小长度')
    return
  }
  const editsConfig = mode === 'hidden-policy'
  expect(backend.saves).toHaveLength(1)
  expect(backend.saves[0]?.changed[0]).not.toHaveProperty(editsConfig ? 'loginPolicy' : 'ent_config')
  expect(target[editsConfig ? 'ent_config' : 'loginPolicy']).toBe(editsConfig ? '{"user_audit":false}' : 'RESTRICTED')
  expect(backend.reads.filter(read => read.table === table).at(-1)?.data).toMatchObject({
    Table: [{Fields: [{Name: 'rowid'}, {Name: editsConfig ? 'ent_config' : 'loginPolicy'}]}],
  })
})

it.each([
  {before: '{}', concurrent: null, conflict: true},
  {before: '{}', concurrent: '', conflict: true},
  {before: null, concurrent: '', conflict: true},
  {before: '', concurrent: '{}', conflict: true},
  {before: null, concurrent: null, conflict: false},
  {before: '', concurrent: '', conflict: false},
  {before: '{}', concurrent: '{ }', conflict: false},
])('checks the enterprise configuration before saving ($before to $concurrent)', async ({before, concurrent, conflict}) => {
  const {row, backend} = await mountEnterpriseWorkspace()
  const records = backend.records['Base_Enterprise_Info']
  const target = records?.find(item => item['rowid'] === 'E-SECOND')
  if (!target) throw Error('缺少原企业记录')
  target['ent_config'] = before
  await row.findAll('button').find(button => button.text() === '配置')?.trigger('click')
  await flushPromises()
  await clickDialogAction('无需审核')
  target['ent_config'] = concurrent
  await clickDialogAction('保存配置')
  expect(backend.saves).toHaveLength(conflict ? 0 : 1)
  expect(target['ent_config']).toBe(conflict ? concurrent : '{"user_audit":false}')
  expect(records?.find(item => item['rowid'] === 'E-FIRST')?.['ent_config']).toBe('{}')
  if (conflict) expect(document.body.textContent).toContain('原企业配置已在其他操作中更新')
})

it('企业配置须区分派发前与回读，守卫必须同步生效', () => {
  type Check = Parameters<typeof verifyEnterpriseConfig>[2]
  expectTypeOf<Check['against']>().toEqualTypeOf<'original' | 'submitted'>()
  expectTypeOf<Omit<Check, 'against'>>().not.toExtend<Check>()
  expectTypeOf<() => Promise<void>>().not.toMatchTypeOf<Check['assertCurrent']>()
})

it.each(['策略撤权', '配置撤权', '两项撤一', '整行撤权', '未改字段', '保存后撤权'] as const)(
  '保存配置按本次实改字段核对新查询写权 %s', async mode => {
    const table = 'Base_Enterprise_Info'
    const {row, backend, runtime} = await mountEnterpriseWorkspace()
    await row.findAll('button').find(button => button.text() === '配置')?.trigger('click')
    await flushPromises()
    const view = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)
    if (!view) throw Error('缺少原企业配置视图')
    const changePolicy = mode !== '配置撤权'
    const changeConfig = mode === '配置撤权' || mode === '两项撤一'
    if (changePolicy) view.updateEditingValue('E-SECOND', 'loginPolicy', 'RESTRICTED')
    if (changeConfig) await clickDialogAction('无需审核')
    if (mode === '保存后撤权') {
      backend.beforeSave = async () => {backend.readonlyFields[table] = ['loginPolicy']}
    } else if (mode === '整行撤权') {
      backend.readonlyFields[table] = ['rowid', 'loginPolicy', 'ent_config']
    } else {
      backend.readonlyFields[table] = [mode === '策略撤权' ? 'loginPolicy' : 'ent_config']
    }
    await clickDialogAction('保存配置')
    if (mode !== '未改字段' && mode !== '保存后撤权') {
      expect(backend.saves).toHaveLength(0)
      expect(document.body.textContent).toContain('实改字段写权')
      const draft = view.getEditingRow('E-SECOND')
      if (changePolicy) expect(draft?.['loginPolicy']).toBe('RESTRICTED')
      if (changeConfig) expect(draft?.['ent_config']).toBe('{"user_audit":false}')
      backend.readonlyFields[table] = []
      await clickDialogAction('保存配置')
    }
    expect(backend.saves).toHaveLength(1)
    expect(backend.saves[0]?.changed[0]).toMatchObject({rowid: 'E-SECOND',
      ...(changePolicy ? {loginPolicy: 'RESTRICTED'} : {}),
      ...(changeConfig ? {ent_config: '{"user_audit":false}'} : {})})
    expect(document.body.textContent).not.toContain('核对保存后的配置')
  },
)
