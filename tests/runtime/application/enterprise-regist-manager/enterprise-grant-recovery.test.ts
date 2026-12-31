import {expect, it, vi} from 'vitest'
import {authorizationTableRow, clickDialogAction, mountEnterpriseWorkspace, scenarioId} from './enterprise-regist-manager-page.fixture'

it.each(['无关系', '他人已停用', '他人已开通', '新增权限收回'] as const)('首次直授新增被拒后，按重读结果办理：%s', async state => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const model = 'enterprise_app_auth'
  const foreign = {id: 'FOREIGN', enterprise_id: 'E-FIRST', app_id: 'APP-FIRST', authorized: 1}
  backend.records[model] = [{...foreign}]
  backend.assignNewRelationId = 'REFUSED'
  const auth = runtime.resolveView(`${scenarioId}@${model}@default`)!
  const dataSet = auth.dataSet!
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  const saveRecord = dataSet.saveRecord.bind(dataSet)
  const save = vi.spyOn(dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
    try {return await saveRecord(...args)}
    finally {
      if (state === '新增权限收回') backend.denyAdd.add(model)
      else if (state !== '无关系') backend.records[model]!.push({
        id: 'OTHER', enterprise_id: 'E-SECOND', app_id: 'APP-FIRST', authorized: state === '他人已开通' ? 1 : 0,
      })
    }
  })
  backend.rejectNextSave = true
  await clickDialogAction('授权')
  await clickDialogAction('确定')
  expect(document.body.textContent).toContain('保存失败')
  expect(document.body.textContent).not.toContain('应用授权成功')
  expect(save).toHaveBeenCalledOnce()
  expect(backend.saves).toHaveLength(0)
  expect(auth.hasEditingChanges()).toBe(false)
  expect(auth.hasUnconfirmedSave).toBe(false)
  expect(auth.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(auth.rows.map(item => item['id'])).toEqual(state === '无关系' || state === '新增权限收回' ? [] : ['OTHER'])
  const app = () => authorizationTableRow('甲企业应用')
  expect(backend.records[model]).toContainEqual(foreign)
  if (state === '他人已开通') {
    expect(app()?.textContent).toContain('已授权')
    expect(app()?.querySelector('button')?.textContent?.trim()).toBe('撤销')
    return
  }
  expect(app()?.textContent).toContain('未授权')
  if (state === '新增权限收回') {
    expect(app()?.querySelector('button')).toBeNull()
    return
  }
  backend.assignNewRelationId = 'ACCEPTED'
  const previous = new Set(document.querySelectorAll('.el-message-box'))
  await clickDialogAction('授权')
  expect(save).toHaveBeenCalledOnce()
  const confirm = await vi.waitFor(() => {
    const box = [...document.querySelectorAll('.el-message-box')].find(item => !previous.has(item)
      && item.textContent?.includes('甲企业应用'))
    const button = [...box?.querySelectorAll('button') ?? []].find(item => item.textContent?.trim() === '确定')
    if (!button || button.disabled) throw Error('未打开本次人工授权确认框')
    return button
  })
  let start = 0
  backend.beforeSave = async () => {start = backend.reads.length}
  confirm.click()
  await vi.waitFor(() => expect(document.body.textContent).toContain('应用授权成功'))
  const id = state === '无关系' ? 'ACCEPTED' : 'OTHER'
  expect(save).toHaveBeenCalledTimes(2)
  expect(backend.saves).toHaveLength(1)
  expect(backend.saves[0]).toMatchObject({table: model, deleted: [],
    added: state === '无关系' ? [{id, enterprise_id: 'E-SECOND', app_id: 'APP-FIRST'}] : [],
    changed: state === '无关系' ? [] : [{id, authorized: 1}]})
  expect(start).toBeGreaterThan(0)
  expect(backend.reads.slice(start).some(read => read.table === model
    && [id, 'E-SECOND', 'APP-FIRST'].every(key => JSON.stringify(read.data).includes(key)))).toBe(true)
  expect(backend.records[model]).toHaveLength(2)
  expect(backend.records[model]).toContainEqual(foreign)
  expect(app()?.textContent).toContain('已授权')
})

it.each(['新增遇到已有关系', '新增被禁止', '恢复遇到替换', '恢复遇到重复', '恢复已生效', '恢复只读', '正常新增', '正常恢复'])(
  '直接授权确认期间%s，只按当前企业和应用的原关系办理', async mode => {
    const {row, backend, runtime} = await mountEnterpriseWorkspace()
    const model = 'enterprise_app_auth'
    const original = backend.records[model]![0]!
    const other = {...original, id: 'OTHER', enterprise_id: 'E-OTHER', authorized: 1}
    const adding = mode.includes('新增')
    backend.records[model] = adding ? [other] : [original, other]
    backend.assignNewRelationId = 'AUTH-SERVER'
    await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
    await clickDialogAction('授权')
    if (mode === '新增遇到已有关系') backend.records[model]!.push(original)
    if (mode === '新增被禁止') backend.denyAdd.add(model)
    if (mode === '恢复遇到替换') original['id'] = 'REPLACED'
    if (mode === '恢复遇到重复') backend.records[model]!.push({...original, id: 'ANOTHER'})
    if (mode === '恢复已生效') original['authorized'] = 1
    if (mode === '恢复只读') backend.readonlyFields[model] = ['authorized']
    await clickDialogAction('确定')
    expect(backend.records[model]).toContainEqual(other)
    if (mode.startsWith('正常')) {
      expect(backend.saves).toHaveLength(1)
      expect(backend.saves[0]?.[adding ? 'added' : 'changed']).toHaveLength(1)
      expect(document.body.textContent).toContain('应用授权成功')
    } else {
      expect(backend.saves).toHaveLength(0)
      expect(runtime.resolveView(`${scenarioId}@enterprise_app_auth@default`)?.hasEditingChanges()).toBe(false)
      expect(document.body.textContent).not.toContain('应用授权成功')
      const app = authorizationTableRow('甲企业应用')
      if (mode === '恢复已生效') expect(app?.textContent).toContain('已授权')
      if (mode === '恢复遇到重复') expect(app?.textContent).toContain('待确认')
      if (mode === '恢复只读' || mode === '新增被禁止') {
        expect([...app!.querySelectorAll('button')].some(button => button.textContent?.trim() === '授权' && !button.disabled)).toBe(false)
      }
    }
  },
)

it.each(['changed', 'hidden'])('rechecks the submitted enterprise short name for a new grant: %s', async mode => {
  const {row, backend} = await mountEnterpriseWorkspace()
  const model = 'enterprise_app_auth'
  backend.records[model] = []
  backend.assignNewRelationId = 'AUTH-SERVER'
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  backend.beforeDefinitionRead = async table => {
    if (table !== model || !backend.saves.length) return
    if (mode === 'changed') backend.records[model]![0]!['ent_shortname'] = 'FIRST'
    else backend.hiddenFieldsById[model] = {'AUTH-SERVER':['ent_shortname']}
  }
  await clickDialogAction('授权')
  await clickDialogAction('确定')
  expect(backend.saves[0]?.added[0]).toMatchObject({enterprise_id:'E-SECOND', ent_shortname:'SECOND', app_id:'APP-FIRST'})
  expect(document.body.textContent).not.toContain('应用授权成功')
  expect(document.body.textContent).toContain('保存已确认，原应用授权回读未完成')
  expect(authorizationTableRow('甲企业应用')?.textContent).toContain('待确认')
  delete backend.beforeDefinitionRead
  delete backend.hiddenFieldsById[model]
  backend.records[model]![0]!['ent_shortname'] = 'SECOND'
  await clickDialogAction('核验原授权结果')
  expect(document.body.textContent).toContain('应用授权成功')
  expect(backend.saves).toHaveLength(1)
})
