import {expect, it, vi} from 'vitest'
import {clickDialogAction, mountEnterpriseWorkspace, scenarioId} from './enterprise-regist-manager-page.fixture'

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
  const app = () => [...document.querySelectorAll('.el-table__body tr')].find(item => item.textContent?.includes('甲企业应用'))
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
