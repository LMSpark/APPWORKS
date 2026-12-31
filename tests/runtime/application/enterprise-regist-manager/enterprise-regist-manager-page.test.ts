import {expect, it, vi} from 'vitest'
import {DOMWrapper, flushPromises} from '@vue/test-utils'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {delayOriginalSaveReceipt} from './original-save-receipt.fixture'
import {api, authentication, wrapper, scenarioId, isAuditReadback, mountEnterpriseWorkspace, clickDialogAction} from './enterprise-regist-manager-page.fixture'

async function selectDefaultProject(label: string): Promise<void> {
  const select = [...document.querySelectorAll<HTMLElement>('.el-select__wrapper')]
    .find(item => item.textContent?.includes('未设置时登录后进入应用列表'))
  if (!select) throw Error('默认应用选择框未打开')
  select.click()
  const option = await vi.waitFor(() => {
    const match = [...document.querySelectorAll<HTMLElement>('.el-select-dropdown__item')]
      .find(item => item.textContent?.trim() === label)
    if (!match) throw Error(`缺少应用选项 ${label}`)
    return match
  })
  option.click()
  await flushPromises()
}

it('requires original receipts for application and module authorization writes', async () => {
  const {runtime} = await mountEnterpriseWorkspace('module')
  for (const model of ['enterprise_app_auth', 'enterprise_module_auth']) {
    expect(runtime.resolveView(`${scenarioId}@${model}@default`)?.crudConfig).toMatchObject({requireOriginalReceipt: true})
  }
})

it('opens configuration for the selected enterprise under separate scenario table keys', async () => {
  const {row, runtime} = await mountEnterpriseWorkspace()
  const configure = row?.findAll('button').find(item => item.text() === '配置')
  if (!configure) throw new Error('企业记录缺少配置操作')
  await configure.trigger('click')
  await flushPromises()
  expect(document.body.textContent).toContain('企业配置 - 乙企业')
  const enterprise = runtime?.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)
  const applications = runtime?.resolveView(`${scenarioId}@Base_AppSystemList@enterpriseApplications`)
  expect(enterprise?.rows.map(item => item['rowid'])).toEqual(['E-SECOND'])
  expect(applications?.rows.map(item => item['rowid'])).toEqual(['APP-SECOND'])
  expect(api.state.http.saves).toHaveLength(0)
})

it('does not expose a credential editor on the ordinary enterprise list', async () => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const list = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const enterprise = list?.rows.find(item => item['rowid'] === 'E-SECOND')
  if (!list || !enterprise) throw Error('缺少入驻列表原企业')
  expect(list.fieldAccess(enterprise, 'super_admin_pwd').write).toBe('denied')
  expect(row.findAll('button').map(button => button.text())).not.toContain('密码修改')
  expect(row.findAll('button').map(button => button.text())).toEqual(expect.arrayContaining(['应用授权', '审核', '配置']))
  expect(runtime.getDataSet(scenarioId)?.getTable('EnterprisePasswordConfirmation')).toBeUndefined()
  expect(backend.saves).toHaveLength(0)
})

it.each([false, true])('discards an outstanding configuration open after refreshing its original list (read fails=%s)', async failed => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const configure = row.findAll('button').find(item => item.text() === '配置')
  const list = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  if (!configure || !list) throw Error('缺少原企业配置入口')
  let entered = false
  let release = (): void => undefined
  const held = new Promise<void>(resolve => {release = resolve})
  backend.beforeDefinitionRead = async table => {
    if (table !== 'Base_AppSystemList') return
    entered = true
    await held
    if (failed) throw Error('旧企业应用读取失败')
  }
  try {
    await configure.trigger('click')
    await vi.waitFor(() => expect(entered).toBe(true))
    expect((await list.requestRefresh({defer: false})).refreshStatus).toBe('read')
    release()
    await vi.waitFor(() => expect(document.body.textContent).toContain('企业列表查询已更新'))
    expect(document.body.textContent).not.toContain('旧企业应用读取失败')
    expect(document.body.textContent).not.toContain('企业配置 - 乙企业')
    expect(backend.saves).toHaveLength(0)
  } finally {release()}
})

it.each([{}, {extensions: {keep: true}, pwd_max_length: 40}])(
  'saves only the chosen default project and rereads it after reopening (%j)', async original => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const configure = row.findAll('button').find(item => item.text() === '配置')
  const target = backend.records['Base_Enterprise_Info']?.find(item => item['rowid'] === 'E-SECOND')
  if (!configure || !target) throw Error('缺少乙企业配置入口或记录')
  target['ent_config'] = JSON.stringify(original)

  await configure.trigger('click')
  await flushPromises()
  const view = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)
  expect(view?.hasEditingChanges()).toBe(false)
  await selectDefaultProject('乙企业应用')
  await clickDialogAction('保存配置')
  const expected = {...original, defaultApplicationId: 'APP-SECOND'}
  await vi.waitFor(() => expect(target['ent_config']).toBe(JSON.stringify(expected)))
  expect(backend.saves).toMatchObject([{table: 'Base_Enterprise_Info', changed: [{rowid: 'E-SECOND'}]}])

  wrapper?.unmount()
  vi.mocked(PageRuntime.prototype.load).mockRestore()
  const reopened = await mountEnterpriseWorkspace(undefined, backend)
  await reopened.row.findAll('button').find(button => button.text() === '配置')?.trigger('click')
  await vi.waitFor(() => expect(document.body.textContent).toContain('乙企业应用'))
  expect(reopened.runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)?.rows)
    .toMatchObject([{rowid: 'E-SECOND', ent_config: JSON.stringify(expected)}])
  expect(backend.saves).toHaveLength(1)
})

it.each(['no-count', 'multiple', 'missing', 'wrong-key', 'different-value', 'failed', 'hidden-field'] as const)(
  'retries only the original enterprise configuration read after a confirmed write (%s)', async failure => {
  const {row, backend} = await mountEnterpriseWorkspace()
  const configure = row.findAll('button').find(button => button.text() === '配置')
  if (!configure) throw Error('缺少原企业配置入口')
  await configure.trigger('click')
  await flushPromises()
  await selectDefaultProject('乙企业应用')
  backend.configReadbackFailure = failure

  await clickDialogAction('保存配置')
  expect(backend.saves).toMatchObject([{table: 'Base_Enterprise_Info', changed: [{rowid: 'E-SECOND'}]}])
  expect(document.body.textContent).toContain('配置保存已确认，原企业回读未完成')
  expect(document.body.textContent).not.toContain('配置保存成功')
  expect(backend.reads.filter(read => read.table === 'Base_Enterprise_Info').at(-1)?.data).toMatchObject({
    Table: [{Fields: [{Name: 'rowid'}, {Name: 'ent_config'}], Filter: {
      Field: 'rowid', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 'E-SECOND'},
    }}],
  })

  backend.configReadbackFailure = null
  await clickDialogAction('核对保存后的配置')
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('企业配置 - 乙企业'))
  expect(backend.saves).toHaveLength(1)
})

it('keeps an unknown configuration receipt pending until an original terminal receipt exists', async () => {
  const {row, backend, runtime} = await mountEnterpriseWorkspace()
  await row.findAll('button').find(button => button.text() === '配置')?.trigger('click')
  await flushPromises()
  await selectDefaultProject('乙企业应用')
  backend.failAfterWrite = true

  await clickDialogAction('保存配置')
  const view = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)
  expect(view?.hasUnconfirmedSave).toBe(true)
  expect(backend.saves).toHaveLength(1)

  await clickDialogAction('核验原保存结果')

  await vi.waitFor(() => expect(document.body.textContent).toContain('仍缺少原请求终态'))
  expect(document.body.textContent).toContain('企业配置 - 乙企业')
  expect(view?.hasUnconfirmedSave).toBe(true)
  expect(backend.saves).toHaveLength(1)
  expect(backend.reads.filter(read => read.table === 'Base_Enterprise_Info').at(-1)?.data).toMatchObject({
    Table: [{Fields: [{Name: 'rowid'}, {Name: 'ent_config'}], Filter: {
      Field: 'rowid', Operator: 'in', ValueFun: {Type: 'GetConstValue', Value: ['E-SECOND']},
    }}],
  })
})

it.each(['before', 'qualifying', 'sent'])('binds enterprise edits to the original list until dispatch (%s)', async phase => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const list = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  if (!list) throw Error('缺少原企业列表')
  await row.findAll('button').find(button => button.text() === '配置')?.trigger('click')
  await flushPromises()
  await selectDefaultProject('乙企业应用')
  let refreshed = false
  const refresh = async () => {
    refreshed = true
    expect((await list.requestRefresh({defer: false})).refreshStatus).toBe('read')
  }
  if (phase === 'before') await refresh()
  backend.beforeDefinitionRead = async table => {
    if (refreshed) return
    if (phase === 'qualifying' && table === 'Base_AppSystemList') await refresh()
    if (phase === 'sent' && backend.saves.length) await refresh()
  }
  await clickDialogAction('保存配置')
  expect(refreshed).toBe(true)
  if (phase === 'sent') {
    expect(backend.saves).toHaveLength(1)
    await vi.waitFor(() => expect(document.body.textContent).not.toContain('企业配置 - 乙企业'))
    return
  }
  expect(backend.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('企业列表查询已更新')
  expect(document.body.textContent).toContain('企业配置 - 乙企业')
})

it('does not acknowledge a readback or query again after the original login identity changes', async () => {
  const {row, backend} = await mountEnterpriseWorkspace()
  await row.findAll('button').find(button => button.text() === '配置')?.trigger('click')
  await flushPromises()
  await selectDefaultProject('乙企业应用')
  backend.beforeDefinitionRead = async table => {
    if (table === 'Base_Enterprise_Info' && backend.saves.length) authentication.revision++
  }

  await clickDialogAction('保存配置')
  expect(document.body.textContent).toContain('原企业配置办理范围已失效')
  expect(document.body.textContent).not.toContain('配置保存成功')
  const readCount = backend.reads.length

  await clickDialogAction('核对保存后的配置')

  expect(backend.reads).toHaveLength(readCount)
  expect(backend.saves).toHaveLength(1)
})

it('reads back only the login policy when ent_config is unreadable and was not edited', async () => {
  const {row, backend, runtime} = await mountEnterpriseWorkspace()
  backend.hiddenFieldsById['Base_Enterprise_Info'] = {'E-SECOND': ['ent_config']}
  await row.findAll('button').find(button => button.text() === '配置')?.trigger('click')
  await flushPromises()
  const view = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)
  if (!view) throw Error('缺少原企业配置视图')
  view.updateEditingValue('E-SECOND', 'loginPolicy', 'RESTRICTED')

  await clickDialogAction('保存配置')

  await vi.waitFor(() => expect(document.body.textContent).not.toContain('企业配置 - 乙企业'))
  expect(backend.saves).toMatchObject([{table: 'Base_Enterprise_Info', changed: [{rowid: 'E-SECOND', loginPolicy: 'RESTRICTED'}]}])
  expect(backend.saves[0]?.changed[0]).not.toHaveProperty('ent_config')
  expect(backend.reads.filter(read => read.table === 'Base_Enterprise_Info').at(-1)?.data).toMatchObject({
    Table: [{Fields: [{Name: 'rowid'}, {Name: 'loginPolicy'}]}],
  })
})

it('rejects the catalog scope in the enterprise configuration drawer', async () => {
  const {row, backend} = await mountEnterpriseWorkspace()
  const configure = row.findAll('button').find(button => button.text() === '配置')
  const candidate = backend.records['Base_AppSystemList']?.find(item => item['rowid'] === 'APP-SECOND')
  if (!configure || !candidate) throw Error('缺少原企业配置入口或候选项目')
  candidate['rowid'] = 'homepage'
  await configure.trigger('click')
  await flushPromises()
  await selectDefaultProject('乙企业应用')
  await clickDialogAction('保存配置')
  expect(document.body.textContent).toContain('应用目录不能设为企业默认项目')
  expect(backend.saves).toHaveLength(0)
})

it.each([
  {AppType: '6'}, {AppType: ''}, {AppType: null}, {EntId: 'E-FIRST'},
])('preserves the draft and sends no write when a selected default project becomes ineligible (%j)', async change => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const configure = row.findAll('button').find(button => button.text() === '配置')
  const candidate = backend.records['Base_AppSystemList']?.find(item => item['rowid'] === 'APP-SECOND')
  if (!configure || !candidate) throw Error('缺少原企业配置入口或候选项目')
  await configure.trigger('click')
  await flushPromises()
  await selectDefaultProject('乙企业应用')
  Object.assign(candidate, change)

  await clickDialogAction('保存配置')

  expect(backend.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('目标项目已不符合默认应用候选条件')
  const config = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)
  const draft = config?.getEditingRow('E-SECOND')
  expect(draft && config?.readFieldMember(draft, {field: 'ent_config', path: ['defaultApplicationId']})).toBe('APP-SECOND')
})

it.each([false, true])('can save other configuration or clear an original stopped default project (clear=%s)', async clear => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const configure = row.findAll('button').find(button => button.text() === '配置')
  const candidate = backend.records['Base_AppSystemList']?.find(item => item['rowid'] === 'APP-SECOND')
  const enterprise = backend.records['Base_Enterprise_Info']?.find(item => item['rowid'] === 'E-SECOND')
  if (!configure || !candidate || !enterprise) throw Error('缺少原企业配置入口、记录或候选项目')
  candidate['AppType'] = '6'
  enterprise['ent_config'] = '{"defaultApplicationId":"APP-SECOND"}'
  await configure.trigger('click')
  await clickDialogAction('无需审核')
  if (clear) runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)?.updateEditingMember('E-SECOND', {
    field: 'ent_config', path: ['defaultApplicationId'], value: undefined,
  })
  await clickDialogAction('保存配置')

  expect(enterprise['ent_config']).toBe(clear ? '{"user_audit":false}' : '{"defaultApplicationId":"APP-SECOND","user_audit":false}')
  expect(backend.reads.filter(read => read.table === 'Base_AppSystemList')).toHaveLength(1)
  expect(backend.saves).toHaveLength(1)
})

it('persists an explicit false and clears an existing numeric policy without filling inherited members', async () => {
  const {row, backend} = await mountEnterpriseWorkspace()
  const configure = row.findAll('button').find(item => item.text() === '配置')
  const target = backend.records['Base_Enterprise_Info']?.find(item => item['rowid'] === 'E-SECOND')
  if (!configure || !target) throw Error('缺少乙企业配置入口或记录')
  target['ent_config'] = '{"pwd_min_length":12,"extensions":{"keep":true}}'

  await configure.trigger('click')
  await flushPromises()
  await clickDialogAction('无需审核')
  const passwordInput = [...document.querySelectorAll<HTMLInputElement>('input[type="number"]')]
    .find(input => input.value === '12')
  if (!passwordInput) throw Error('缺少已设置的密码最小长度')
  await new DOMWrapper(passwordInput).setValue('')
  await clickDialogAction('保存配置')

  await vi.waitFor(() => expect(target['ent_config']).toBe('{"extensions":{"keep":true},"user_audit":false}'))
  expect(backend.saves).toHaveLength(1)
})

it.each(['reused', 'hidden', 'no-owned-projects'] as const)('uses the original enterprise key for default project choices (%s)', async mode => {
  const {runtime, backend} = await mountEnterpriseWorkspace()
  backend.records['Base_AppSystemList'] = [
    {rowid: 'APP-OTHER', EntId: 'E-FIRST', EntShortName: 'SECOND', AppName: '其他企业项目'},
  ]
  if (mode !== 'no-owned-projects') backend.records['Base_AppSystemList'].push(
    {rowid: 'APP-OWN', EntId: 'E-SECOND', EntShortName: '', AppName: '本企业项目'},
  )
  if (mode === 'hidden') {
    backend.hiddenFieldsById['Base_Enterprise_Info'] = {'E-SECOND': ['ShortName']}
    const main = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
    expect((await main?.requestRefresh({defer: false}))?.refreshStatus).toBe('read')
  }
  await flushPromises()
  const selected = wrapper?.findAll('.el-table__body tr').find(item => item.text().includes('乙企业'))
  const configure = selected?.findAll('button').find(item => item.text() === '配置')
  if (!configure) throw new Error('企业记录缺少配置操作')
  await configure.trigger('click')
  await flushPromises()
  expect(document.body.textContent).toContain('企业配置 - 乙企业')
  const candidates = runtime.resolveView(`${scenarioId}@Base_AppSystemList@enterpriseApplications`)
  expect(candidates?.rows.map(item => item['rowid'])).toEqual(mode === 'no-owned-projects' ? [] : ['APP-OWN'])
  const candidateReads = backend.reads.filter(read => read.table === 'Base_AppSystemList')
  expect(candidateReads).toHaveLength(1)
  expect(JSON.stringify(candidateReads[0]?.data)).toContain('"EntId"')
  expect(JSON.stringify(candidateReads[0]?.data)).toContain('E-SECOND')
  expect(JSON.stringify(candidateReads[0]?.data)).not.toContain('"EntShortName"')
  expect(backend.saves).toHaveLength(0)
})

it.each(['Base_Enterprise_Info', 'Base_AppSystemList'])('甲企业 %s 迟到后只保存乙企业，内部配置仍读甲企业', async delayed => {
  const {EnterpriseDefaultApplication} = await import('@/services/tenant/enterprise-landing')
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const first = backend.records['Base_Enterprise_Info']!.find(item => item['rowid'] === 'E-FIRST')!
  first['ent_config'] = JSON.stringify({defaultApplicationId: 'APP-FIRST'})
  const rowA = wrapper?.findAll('.el-table__body tr').find(item => item.text().includes('甲企业'))
  const oldAction = rowA?.findAll('button').find(item => item.text() === '配置')
  const newAction = row.findAll('button').find(item => item.text() === '配置')
  if (!oldAction || !newAction) throw new Error('缺少两个企业的配置入口')
  let release = (): void => undefined
  const old = new Promise<void>(resolve => {release = resolve})
  let readsStarted = 0
  backend.beforeDefinitionRead = async table => {
    if (table === delayed && ++readsStarted === 1) await old
  }
  try {
    await oldAction.trigger('click')
    await vi.waitFor(() => expect(readsStarted).toBe(1))
    await newAction.trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain('企业配置 - 乙企业'))
    release()
    await flushPromises()
    const candidates = runtime.resolveView(`${scenarioId}@Base_AppSystemList@enterpriseApplications`)
    expect(candidates?.queryContext['enterpriseId']).toBe('E-SECOND')
    expect(candidates?.rows.map(item => item['rowid'])).toEqual(['APP-SECOND'])
    const target = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@currentEnterprise`)!
    expect(target.rows.map(item => item['rowid'])).toEqual(['E-SECOND'])
    target.updateEditingValue('E-SECOND', 'loginPolicy', 'CLOSED')
    await clickDialogAction('保存配置')
    expect(backend.saves.map(save => save.changed)).toEqual([[{rowid: 'E-SECOND', loginPolicy: 'CLOSED'}]])
    const internal = await EnterpriseDefaultApplication.load(() => {})
    try {expect(internal.applicationId).toBe('APP-FIRST')} finally {internal.destroy()}
    expect(document.body.textContent).not.toContain('企业配置 - 甲企业')
    expect(backend.saves).toHaveLength(1)
  } finally {release()}
})

async function originalConfirmation(title: string): Promise<HTMLButtonElement> {
  return vi.waitFor(() => {
    const box = [...document.querySelectorAll('.el-message-box')].find(item =>
      item.querySelector('.el-message-box__title')?.textContent?.trim() === title)
    const confirm = [...box?.querySelectorAll('button') ?? []].find(button => button.textContent?.trim() === '确定')
    if (!confirm || confirm.disabled) throw Error(`未打开原确认框 ${title}`)
    return confirm
  })
}

it.each(['newer-review', 'closed-review', 'obsolete-error'] as const)(
  'ignores a configuration read superseded by a different enterprise review (%s)', async outcome => {
    const {row, runtime, backend} = await mountEnterpriseWorkspace()
    const first = wrapper?.findAll('.el-table__body tr').find(item => item.text().includes('甲企业'))
    const configure = first?.findAll('button').find(button => button.text() === '配置')
    const review = row.findAll('button').find(button => button.text() === '审核')
    if (!configure || !review) throw Error('缺少原企业办理入口')
    let entered = false
    let release: () => void = () => undefined
    const reading = new Promise<void>(resolve => {release = resolve})
    backend.beforeDefinitionRead = async table => {
      if (table !== 'Base_AppSystemList') return
      entered = true
      await reading
      if (outcome === 'obsolete-error') throw Error('旧候选读取失败')
    }
    try {
      await configure.trigger('click')
      await vi.waitFor(() => expect(entered).toBe(true))
      await review.trigger('click')
      await vi.waitFor(() => expect(document.body.textContent).toContain('企业审核 - 乙企业'))
      if (outcome === 'closed-review') await clickDialogAction('关闭')
      release()
      const candidates = runtime.resolveView(`${scenarioId}@Base_AppSystemList@enterpriseApplications`)
      await vi.waitFor(() => {
        if (outcome === 'obsolete-error') expect(candidates?.loadingError?.message).toContain('旧候选读取失败')
        else expect(candidates?.rows.map(item => item['rowid'])).toEqual(['APP-FIRST'])
      })
      await flushPromises()
      expect(document.body.textContent).not.toContain('企业配置 - 甲企业')
      expect(document.body.textContent).not.toContain('旧候选读取失败')
      if (outcome === 'closed-review') expect(document.body.textContent).not.toContain('企业审核 - 乙企业')
      else expect(document.body.textContent).toContain('企业审核 - 乙企业')
      expect(backend.saves).toEqual([])
    } finally {release()}
  },
)

it.each([
  {action: '通过', title: '审核通过确认'},
  {action: '不通过', title: '审核不通过确认'},
])('does not apply an old $action confirmation to the next enterprise read', async ({action, title}) => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const enterprises = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const entry = row.findAll('button').find(button => button.text() === '审核')
  const original = enterprises?.rows.find(item => item['rowid'] === 'E-SECOND')
  if (!entry || !enterprises || !original) throw Error('Missing original enterprise audit row')
  const assertOriginal = enterprises.captureReadRow(original, ['rowid', 'CheckState'])
  await entry.trigger('click')
  await clickDialogAction(action)
  const confirm = await originalConfirmation(title)
  expect((await enterprises.requestRefresh({defer: false})).refreshStatus).toBe('read')
  const successor = enterprises.rows.find(item => item['rowid'] === 'E-SECOND')
  expect(successor?.['CheckState']).toBe('0')
  expect(assertOriginal).toThrow()
  const edit = vi.spyOn(enterprises, 'updateEditingValue')
  confirm.click()
  await flushPromises()
  expect.soft(edit).not.toHaveBeenCalled()
  expect.soft(enterprises.hasEditingChanges('E-SECOND')).toBe(false)
  expect.soft(backend.initializationRequests).toEqual([])
  expect(backend.saves).toEqual([])
})

it.each(['confirmed', 'read-failure', 'other-state', 'hidden-state', 'wrong-enterprise'] as const)(
  'checks the original rejection once and only rereads on recovery (%s)', async mode => {
    const {row, backend} = await mountEnterpriseWorkspace()
    const entry = row.findAll('button').find(button => button.text() === '审核')
    if (!entry) throw Error('Missing original enterprise review')
    const readbacks = () => backend.reads.filter(read => isAuditReadback(read.data))
    let first = true
    backend.beforeDefinitionRead = async () => {
      if (!first || !isAuditReadback(backend.reads.at(-1)?.data)) return
      first = false
      if (mode === 'read-failure') throw Error('原企业状态读取失败')
      const stored = backend.records['Base_Enterprise_Info']?.find(item => item['rowid'] === 'E-SECOND')
      if (!stored) throw Error('Missing original enterprise')
      if (mode === 'other-state') stored['CheckState'] = '0'
      if (mode === 'hidden-state') backend.hiddenFieldsById['Base_Enterprise_Info'] = {'E-SECOND': ['CheckState']}
      if (mode === 'wrong-enterprise') backend.replaceAuditReadbackKey = true
    }
    await entry.trigger('click')
    await clickDialogAction('不通过')
    const confirm = await originalConfirmation('审核不通过确认')
    confirm.click()
    await vi.waitFor(() => expect(readbacks()).toHaveLength(1), {timeout: 4000})
    expect(JSON.stringify(readbacks()[0]?.data)).toContain('E-SECOND')
    expect(backend.saves).toMatchObject([{table:'Base_Enterprise_Info',changed:[{rowid:'E-SECOND',CheckState:'2'}]}])
    if (mode !== 'confirmed') {
      await vi.waitFor(() => expect(document.body.textContent).toContain('审核保存已确认'))
      const actions = [...document.body.querySelectorAll('.el-dialog__footer button')]
      expect(actions.some(button => button.textContent?.trim() === '不通过')).toBe(false)
      const saved = backend.records['Base_Enterprise_Info']?.find(item => item['rowid'] === 'E-SECOND')
      if (!saved) throw Error('Missing original enterprise')
      saved['CheckState'] = '2'
      backend.hiddenFieldsById['Base_Enterprise_Info'] = {}
      backend.replaceAuditReadbackKey = false
      await clickDialogAction('重新核验审核状态')
      expect(readbacks()).toHaveLength(2)
      expect(JSON.stringify(readbacks()[1]?.data)).toContain('E-SECOND')
    }
    await vi.waitFor(() => expect(document.body.textContent).toContain('已核实该企业审核状态为未通过'))
    expect(backend.saves).toHaveLength(1)
    expect(backend.initializationRequests).toEqual([])
  },
)

it.each([
  {operation: 'grant', table: 'enterprise_app_auth', oldId: 'AUTH-SECOND', action: '授权', title: '应用授权确认'},
  {operation: 'remove', table: 'enterprise_module_auth', oldId: 'MODULE-SECOND', action: '取消授权', title: '取消模块授权'},
])('does not apply a pending $operation confirmation to a replacement relation', async ({operation, table, oldId, action, title}) => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace(operation === 'remove' ? 'module' : undefined)
  const relations = runtime.resolveView(`${scenarioId}@${table}@default`)
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!relations || !entry) throw Error('Missing relation authorization workspace')
  await entry.trigger('click')
  await vi.waitFor(() => expect(document.body.textContent).toContain('甲企业应用'))
  if (operation === 'remove') {
    const apps = runtime.resolveView(`${scenarioId}@Base_AppSystemList@default`)
    const selected = apps?.rows.find(item => item['rowid'] === 'APP-FIRST')
    if (!apps || !selected) throw Error('Missing selected application')
    apps.setCurrentRow(selected)
    await vi.waitFor(() => expect(document.body.textContent).toContain('夹具子模块'))
  }
  await clickDialogAction(action)
  const confirm = await originalConfirmation(title)
  const original = relations.rows.find(item => item['id'] === oldId)
  const records = backend.records[table]
  const stored = records?.find(item => item['id'] === oldId)
  if (!original || !records || !stored) throw Error('Missing original authorization relation')
  const assertOriginal = relations.captureReadRow(original, ['id', 'enterprise_id'])
  const replacement = {...stored, id: `${oldId}-REPLACED`}
  const expectedRows = records.map(item => item === stored ? replacement : item)
  backend.records[table] = structuredClone(expectedRows)
  expect((await relations.requestRefresh({defer: false})).refreshStatus).toBe('read')
  expect(relations.rows.some(item => item['id'] === replacement.id)).toBe(true)
  expect(assertOriginal).toThrow()
  const edit = vi.spyOn(relations, 'updateEditingValue')
  const remove = vi.spyOn(relations, 'removeRow')
  const add = vi.spyOn(relations, 'addRow')
  confirm.click()
  await flushPromises()
  expect.soft(edit).not.toHaveBeenCalled()
  expect.soft(remove).not.toHaveBeenCalled()
  expect.soft(add).not.toHaveBeenCalled()
  expect.soft(backend.saves).toEqual([])
  expect(backend.records[table]).toEqual(expectedRows)
})

function authorizationTableRow(text: string): HTMLTableRowElement | undefined {
  return [...document.body.querySelectorAll<HTMLTableRowElement>('.el-table__body tr')].find(row => row.textContent?.includes(text))
}

async function openModuleAuthorization(fixture: Awaited<ReturnType<typeof mountEnterpriseWorkspace>>) {
  const {row, runtime} = fixture
  const apps = runtime.resolveView(`${scenarioId}@Base_AppSystemList@default`)
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!entry || !apps) throw Error('Missing original application authorization view')
  await entry.trigger('click')
  await vi.waitFor(() => expect(document.body.textContent).toContain('甲企业应用'))
  const selected = apps.rows.find(row => row['rowid'] === 'APP-FIRST')
  if (!selected) throw Error('Missing original selected application')
  apps.setCurrentRow(selected)
  await vi.waitFor(() => expect(authorizationTableRow('夹具子模块')).toBeDefined())
}

it.each(['empty-active-list', 'inactive-relation', 'hidden-key', 'hidden-status', 'different-parent'] as const)(
  'keeps module authority pending when the active projection has %s', async variant => {
    const fixture = await mountEnterpriseWorkspace('module')
    const {backend, runtime} = fixture
    const rows = backend.records['enterprise_module_auth']
    const relation = rows?.find(row => row['id'] === 'MODULE-SECOND')
    if (!rows || !relation) throw Error('Missing module authorization fixture')
    if (variant === 'empty-active-list') backend.records['enterprise_module_auth'] = rows.filter(item => item !== relation)
    if (variant === 'inactive-relation') relation['authorized'] = 0
    if (variant === 'different-parent') relation['parent_nav_id'] = 'OTHER-PARENT'
    if (variant === 'hidden-key' || variant === 'hidden-status') {
      backend.hiddenFieldsById['enterprise_module_auth'] = {'MODULE-SECOND': [variant === 'hidden-key' ? 'nav_id' : 'authorized']}
    }
    await openModuleAuthorization(fixture)
    const view = runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)
    if (!view) throw Error('Missing original module authority view')
    const tableRow = authorizationTableRow('夹具子模块')
    expect(tableRow?.textContent).toContain('待确认')
    expect([...tableRow?.querySelectorAll('button') ?? []].map(button => button.textContent?.trim())).toEqual([])
    expect(view.dirtyTracking.hasPendingChanges()).toBe(false)
    expect(backend.saves).toEqual([])
  },
)

it.each(['inactive', 'hidden'] as const)('stops an existing module cancellation if parent authority becomes %s', async variant => {
  const fixture = await mountEnterpriseWorkspace('module')
  const {backend, runtime} = fixture
  await openModuleAuthorization(fixture)
  await clickDialogAction('取消授权')
  const confirm = await originalConfirmation('取消模块授权')
  const auths = runtime.resolveView(`${scenarioId}@enterprise_app_auth@default`)
  const modules = runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)
  const parent = backend.records['enterprise_app_auth']?.find(row => row['id'] === 'AUTH-SECOND')
  if (!auths || !modules || !parent) throw Error('Missing original parent relation')
  if (variant === 'inactive') parent['authorized'] = 0
  else backend.hiddenFieldsById['enterprise_app_auth'] = {'AUTH-SECOND':['authorized']}
  expect((await auths.requestRefresh({defer:false})).refreshStatus).toBe('read')
  const remove = vi.spyOn(modules, 'removeRow')
  confirm.click()
  await flushPromises()
  expect(remove).not.toHaveBeenCalled()
  expect(backend.saves).toEqual([])
  expect(backend.records['enterprise_module_auth']?.some(row => row['id'] === 'MODULE-SECOND')).toBe(true)
})

it.each(['app_id', 'authorized'] as const)('keeps an application authorization pending when %s is hidden', async field => {
  const {row, backend} = await mountEnterpriseWorkspace('module')
  backend.hiddenFieldsById['enterprise_app_auth'] = {'AUTH-SECOND':[field]}
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!entry) throw Error('Missing application authorization entry')
  await entry.trigger('click')
  await vi.waitFor(() => expect(authorizationTableRow('甲企业应用')).toBeDefined())
  const tableRow = authorizationTableRow('甲企业应用')
  expect(tableRow?.textContent).toContain('待确认')
  expect([...tableRow?.querySelectorAll('button') ?? []].map(button => button.textContent?.trim())).toEqual([])
  expect(backend.saves).toEqual([])
})

it.each(['login', 'parent-query', 'enterprise-list'] as const)('模块撤销在首次派发前失去原范围 %s 时零写入', async change => {
  const fixture = await mountEnterpriseWorkspace('module')
  await openModuleAuthorization(fixture)
  const {runtime, backend} = fixture
  const modules = runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)
  const auths = runtime.resolveView(`${scenarioId}@enterprise_app_auth@default`)
  const dataSet = modules?.dataSet
  if (!auths || !dataSet) throw Error('缺少原授权查询')
  const save = dataSet.saveRecord.bind(dataSet)
  const dispatch = vi.spyOn(dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
    if (change === 'login') authentication.revision++
    else if (change === 'enterprise-list') await runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)?.requestRefresh({defer: false})
    else await auths.requestRefresh({defer: false})
    return save(...args)
  })
  await clickDialogAction('取消授权')
  const confirm = await originalConfirmation('取消模块授权')
  confirm.click()
  await vi.waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1))
  await dispatch.mock.results[0]?.value?.catch(() => undefined)
  expect(backend.saves).toHaveLength(0)
  expect(backend.records['enterprise_module_auth']?.some(row => row['id'] === 'MODULE-SECOND')).toBe(true)
})

it('discards only the staged module removal when parent authority changes before saving', async () => {
  const fixture = await mountEnterpriseWorkspace('module')
  const {backend,runtime} = fixture
  await openModuleAuthorization(fixture)
  const auths = runtime.resolveView(`${scenarioId}@enterprise_app_auth@default`)
  const modules = runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)
  const parent = backend.records['enterprise_app_auth']?.find(row => row['id'] === 'AUTH-SECOND')
  if (!auths || !modules || !parent) throw Error('Missing original authorization views')
  const remove = modules.removeRow.bind(modules)
  const save = vi.spyOn(modules.dataSet!, 'saveRecord')
  vi.spyOn(modules, 'removeRow').mockImplementationOnce(async id => {
    const result = await remove(id)
    parent['authorized'] = 0
    await auths.requestRefresh({defer:false})
    return result
  })
  await clickDialogAction('取消授权')
  const confirm = await originalConfirmation('取消模块授权')
  confirm.click()
  await vi.waitFor(() => expect(document.querySelector('[role="alert"]')?.textContent).toMatch(/原查询|原企业或父应用/))
  expect(save).not.toHaveBeenCalled()
  expect(modules.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(backend.saves).toEqual([])
})

it.each(['授权', '撤销', '撤销后读取失败'] as const)('明确拒绝应用%s后读取原企业最新关系，不自动重发', async action => {
  const revoke = action !== '授权'
  const {row, runtime, backend} = await mountEnterpriseWorkspace(revoke ? 'module' : undefined)
  const auth = runtime.resolveView(`${scenarioId}@enterprise_app_auth@default`)!
  const dataSet = auth.dataSet!
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  await clickDialogAction(revoke ? '撤销' : '授权')
  const saveRecord = dataSet.saveRecord.bind(dataSet)
  const save = vi.spyOn(dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
    try {return await saveRecord(...args)}
    finally {
      const relation = backend.records['enterprise_app_auth']![0]!
      relation['authorized'] = revoke ? 0 : 1
      relation['description'] = '其他人已办理'
      if (action === '撤销后读取失败') backend.beforeDefinitionRead = async () => {throw Error('暂时无法读取')}
    }
  })
  backend.rejectNextSave = true
  await clickDialogAction(revoke ? '确定撤销' : '确定')
  expect(save).toHaveBeenCalledOnce()
  expect(backend.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('保存失败')
  expect(auth.hasUnconfirmedSave).toBe(false)
  expect(auth.hasEditingChanges()).toBe(false)
  expect(auth.dirtyTracking.hasPendingChanges()).toBe(false)
  const app = authorizationTableRow('甲企业应用')
  if (action === '撤销后读取失败') {
    expect(document.body.textContent).toContain('授权列表尚未重新读取')
    expect(app).toBeUndefined()
    expect(document.querySelector('textarea[placeholder="请输入撤销说明"]')).toBeNull()
    return
  }
  expect(app?.textContent).toContain('其他人已办理')
  expect(app?.textContent).toContain(revoke ? '未授权' : '已授权')
  expect(app?.querySelector('button')?.textContent?.trim()).toBe(revoke ? '授权' : '撤销')
  expect(document.querySelector('textarea[placeholder="请输入撤销说明"]')).toBeNull()
})

it('撤销结果未知时暂停应用和模块办理，核验失败后仍只核对原次', async () => {
  const fixture = await mountEnterpriseWorkspace('module')
  const {runtime, backend} = fixture
  await openModuleAuthorization(fixture)
  const auth = runtime.resolveView(`${scenarioId}@enterprise_app_auth@default`)!
  const dataSet = auth.dataSet!
  backend.failAfterWrite = true
  await clickDialogAction('撤销')
  await clickDialogAction('确定撤销')
  const batchId = dataSet.saveJournal.batchId
  expect(batchId).toBeTruthy()
  const checkPending = () => {
    expect(dataSet.saveJournal).toMatchObject({batchId, views: [{ids: ['AUTH-SECOND'], state: 'unknown'}]})
    expect(backend.saves).toHaveLength(1)
    const app = authorizationTableRow('甲企业应用')
    expect(app?.textContent).toContain('待确认')
    expect(app?.textContent).not.toContain('撤销')
    expect(authorizationTableRow('夹具子模块')).toBeUndefined()
    expect(document.body.textContent).not.toContain('已撤销应用授权')
  }
  checkPending()
  backend.beforeDefinitionRead = async table => {
    if (table === 'enterprise_app_auth') throw Error('暂时无法核验')
  }
  await clickDialogAction('核验原授权结果')
  checkPending()
  delete backend.beforeDefinitionRead
  const start = backend.reads.length
  await clickDialogAction('核验原授权结果')
  checkPending()
  expect(auth.hasUnconfirmedSave).toBe(true)
  expect(backend.reads.slice(start).some(read => read.table === 'enterprise_app_auth'
    && JSON.stringify(read.data).includes('AUTH-SECOND'))).toBe(true)
  await clickDialogAction('核验原授权结果')
  checkPending()
})

it.each(['no-op', 'unknown', 'late', 'readback-failure'] as const)('uses only the original authorization receipt (%s)', async mode => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const auth = runtime.resolveView(`${scenarioId}@enterprise_app_auth@default`)
  const dataSet = auth?.dataSet
  if (!auth || !dataSet) throw Error('Missing original authorization view')
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!entry) throw Error('Missing authorization entry')
  await entry.trigger('click')
  const originalSave = dataSet.saveChanges.bind(dataSet)
  const save = vi.spyOn(dataSet, 'saveChanges')
  if (mode === 'no-op') save.mockImplementationOnce(options => {
    auth.discardPendingChanges(['AUTH-SECOND'])
    return originalSave(options)
  })
  else if (mode === 'unknown') backend.failAfterWrite = true
  else if (mode === 'late') delayOriginalSaveReceipt(api.state.runtime)
  else backend.beforeDefinitionRead = async table => {
    if (table === 'enterprise_app_auth' && backend.saves.length > 0) throw Error('隔离列表读取失败')
  }
  await clickDialogAction('授权')
  await clickDialogAction('确定')
  expect(save).toHaveBeenCalledTimes(1)
  if (mode === 'no-op') {
    expect(backend.saves).toEqual([])
    expect(document.body.textContent).not.toContain('应用授权成功')
    expect(document.body.textContent).toContain('没有已确认的保存回执')
    return
  }
  if (mode === 'readback-failure') {
    expect(dataSet.saveJournal).toMatchObject({completed:true,views:[{ids:['AUTH-SECOND'],state:'applied'}]})
    expect(document.body.textContent).not.toContain('应用授权成功')
    expect(document.body.textContent).toContain('保存已确认，原应用授权回读未完成')
    delete backend.beforeDefinitionRead
    await clickDialogAction('核验原授权结果')
    await vi.waitFor(() => expect(document.body.textContent).toContain('应用授权成功'))
    expect(save).toHaveBeenCalledTimes(1)
    expect(backend.saves).toHaveLength(1)
    return
  }
  expect(backend.saves, document.body.querySelector('[role="alert"]')?.textContent ?? "").toHaveLength(1)
  expect(dataSet.saveJournal.currentRecoverableAction).toBe('verify-original-receipt')
  expect(authorizationTableRow('甲企业应用')?.textContent).toContain('待确认')
  expect(authorizationTableRow('甲企业应用')?.querySelector('button')).toBeNull()
  const enterprises = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  expect((await enterprises?.requestRefresh({defer: false}))?.refreshStatus).toBe('read')
  const originalReadCount = backend.reads.length
  const batchId = dataSet.saveJournal.batchId
  await clickDialogAction('核验原授权结果')
  if (mode === 'unknown') {
    expect(backend.reads.slice(originalReadCount).some(read => read.table === 'enterprise_app_auth'
      && JSON.stringify(read.data).includes('AUTH-SECOND'))).toBe(true)
    expect(auth.hasUnconfirmedSave).toBe(true)
    expect(dataSet.saveJournal).toMatchObject({batchId, currentRecoverableAction: 'verify-original-receipt',
      views: [{ids: ['AUTH-SECOND'], state: 'unknown'}]})
    expect(authorizationTableRow('甲企业应用')?.textContent).toContain('待确认')
    expect(document.body.textContent).not.toContain('应用授权成功')
    expect(save).toHaveBeenCalledTimes(1)
    expect(backend.saves).toHaveLength(1)
    return
  }
  await vi.waitFor(() => expect(document.body.textContent).toContain('应用授权成功'))
  expect(save).toHaveBeenCalledTimes(1)
  expect(backend.saves, document.body.querySelector('[role="alert"]')?.textContent ?? "").toHaveLength(1)
  expect(backend.reads.slice(originalReadCount).some(read => read.table==='enterprise_app_auth'
    &&JSON.stringify(read.data).includes('AUTH-SECOND'))).toBe(true)
  expect(dataSet.saveJournal).toMatchObject({completed:true,views:[{ids:['AUTH-SECOND'],state:'applied'}]})
})

it.each(['wrong-enterprise', 'other-relation', 'still-inactive', 'hidden-status', 'duplicate-active'] as const)(
  'keeps a confirmed application grant pending when exact readback finds %s', async variant => {
    const {row, backend} = await mountEnterpriseWorkspace()
    const entry = row.findAll('button').find(button => button.text() === '应用授权')
    if (!entry) throw Error('Missing application authorization entry')
    await entry.trigger('click')
    const official = {id:'AUTH-SECOND', enterprise_id:'E-SECOND', app_id:'APP-FIRST', authorized:1}
    backend.beforeDefinitionRead = async table => {
      if (table !== 'enterprise_app_auth' || backend.saves.length === 0) return
      const row = {...official}
      if (variant === 'wrong-enterprise') row.enterprise_id = 'E-FIRST'
      if (variant === 'other-relation') row.id = 'NEW-RELATION'
      if (variant === 'still-inactive') row.authorized = 0
      if (variant === 'hidden-status') backend.hiddenFieldsById['enterprise_app_auth'] = {'AUTH-SECOND':['authorized']}
      backend.records['enterprise_app_auth'] = variant === 'duplicate-active' ? [row, {...row, id: 'CONCURRENT'}] : [row]
    }
    await clickDialogAction('授权')
    await clickDialogAction('确定')
    await vi.waitFor(() => expect(document.body.textContent).toContain('保存已确认，原应用授权回读未完成'))
    expect(document.body.textContent).not.toContain('应用授权成功')
    expect(authorizationTableRow('甲企业应用')?.textContent).toContain('待确认')
    const exactRead = backend.reads.filter(read => read.table === 'enterprise_app_auth').at(-1)
    expect(JSON.stringify(exactRead?.data)).toContain('AUTH-SECOND')
    expect(JSON.stringify(exactRead?.data)).toContain('E-SECOND')
    expect(JSON.stringify(exactRead?.data)).toContain('APP-FIRST')
    delete backend.beforeDefinitionRead
    delete backend.hiddenFieldsById['enterprise_app_auth']
    backend.records['enterprise_app_auth'] = [official, {...official, id: 'FOREIGN', enterprise_id: 'E-FIRST'},
      {...official, id: 'OTHER-APP', app_id: 'APP-SECOND'}]
    await clickDialogAction('核验原授权结果')
    await vi.waitFor(() => expect(document.body.textContent).toContain('应用授权成功'))
    expect(backend.saves).toHaveLength(1)
  },
)

it.each(['授权', '撤销'] as const)('企业列表重查后不沿用原窗口确认%s', async action => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace(action === '撤销' ? 'module' : undefined)
  if (action === '授权') backend.records['enterprise_app_auth'] = []
  const list = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!list || !entry) throw Error('缺少原企业授权入口')
  await entry.trigger('click')
  await clickDialogAction(action)
  expect((await list.requestRefresh({defer: false})).refreshStatus).toBe('read')
  await clickDialogAction(action === '授权' ? '确定' : '确定撤销')
  expect(backend.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('企业列表查询已更新')
})

it('reads a new grant by the server-assigned relation key', async () => {
  const {row, backend} = await mountEnterpriseWorkspace()
  backend.records['enterprise_app_auth'] = []
  backend.assignNewRelationId = 'AUTH-SERVER'
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!entry) throw Error('Missing application authorization entry')
  await entry.trigger('click')
  await clickDialogAction('授权')
  await clickDialogAction('确定')
  await vi.waitFor(() => expect(document.body.textContent).toContain('应用授权成功'))
  expect(backend.saves).toHaveLength(1)
  expect(backend.reads.some(read => read.table === 'enterprise_app_auth' && JSON.stringify(read.data).includes('AUTH-SERVER')
    && JSON.stringify(read.data).includes('APP-FIRST'))).toBe(true)
})

it.each(['original', 'replacement'] as const)('keeps a revoked application pending while an active relation remains (%s)', async mode => {
  const {row, backend} = await mountEnterpriseWorkspace('module')
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!entry) throw Error('Missing application authorization entry')
  await entry.trigger('click')
  const relation = {id: 'AUTH-SECOND', enterprise_id: 'E-SECOND', app_id: 'APP-FIRST', authorized: 1}
  const replacement = {...relation, id:'AUTH-OTHER'}
  if (mode === 'replacement') relation.authorized = 0
  backend.beforeDefinitionRead = async table => {
    if (table === 'enterprise_app_auth' && backend.saves.length > 0) {
      backend.records['enterprise_app_auth'] = mode === 'replacement' && replacement.authorized === 1 ? [relation, replacement] : [relation]
    }
  }
  await clickDialogAction('撤销')
  await clickDialogAction('确定撤销')
  await vi.waitFor(() => expect(document.body.textContent).toContain('保存已确认，原应用授权回读未完成'))
  expect(document.body.textContent).not.toContain('已撤销应用授权')
  const query = backend.reads.filter(read => read.table === 'enterprise_app_auth').at(-1)
  const wire = JSON.stringify(query?.data)
  expect(wire).toContain('AUTH-SECOND')
  expect(wire).toMatch(/"or"/i)
  relation.authorized = 0
  replacement.authorized = 0
  await clickDialogAction('核验原授权结果')
  await vi.waitFor(() => expect(document.body.textContent).toContain('已撤销应用授权'))
  expect(backend.saves).toHaveLength(1)
})

it.each(['no-op','unknown','late','readback-failure','replacement'] as const)('uses only the original module deletion receipt (%s)', async mode => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace('module')
  const apps = runtime.resolveView(`${scenarioId}@Base_AppSystemList@default`)
  const modules = runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)
  const dataSet = modules?.dataSet
  if (!apps || !modules || !dataSet) throw Error('Missing original module authorization views')
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!entry) throw Error('Missing authorization entry')
  await entry.trigger('click')
  await vi.waitFor(() => expect(document.body.textContent).toContain('甲企业应用'))
  const target = apps.rows.find(item => item['rowid'] === 'APP-FIRST')
  if (!target) throw Error('Missing first application')
  apps.setCurrentRow(target)
  await vi.waitFor(() => expect(document.body.textContent).toContain('夹具子模块'))
  const originalSave = dataSet.saveChanges.bind(dataSet)
  const save = vi.spyOn(dataSet, 'saveChanges')
  if (mode === 'no-op') save.mockImplementationOnce(options => {
    modules.discardPendingChanges(['MODULE-SECOND'])
    return originalSave(options)
  })
  else if (mode === 'unknown') backend.failAfterWrite = true
  else if (mode === 'late') delayOriginalSaveReceipt(api.state.runtime)
  else backend.beforeDefinitionRead = async table => {
    if (table !== 'enterprise_module_auth' || !backend.saves.length) return
    if (mode === 'readback-failure') throw Error('模块回读失败')
    backend.records['enterprise_module_auth'] = [
      {id:'MODULE-REPLACEMENT',enterprise_id:'E-SECOND',nav_id:'CHILD',parent_nav_id:'PARENT',authorized:1},
    ]
  }
  await clickDialogAction('取消授权')
  await clickDialogAction('确定')
  expect(save).toHaveBeenCalledTimes(1)
  if (mode === 'no-op') {
    expect(backend.saves).toEqual([])
    expect(document.body.textContent).not.toContain('已取消模块授权')
    expect(document.body.textContent).toContain('没有已确认的保存回执')
    return
  }
  expect(backend.saves).toMatchObject([{table:'enterprise_module_auth',added:[],changed:[],deleted:[{id:'MODULE-SECOND'}]}])
  if (mode === 'readback-failure' || mode === 'replacement') {
    expect(dataSet.saveJournal).toMatchObject({completed:true,views:[{ids:['MODULE-SECOND'],state:'applied'}]})
    expect(document.body.textContent).not.toContain('已取消模块授权')
    expect(document.body.textContent).toContain('保存已确认，原模块授权回读未完成')
    delete backend.beforeDefinitionRead
    backend.records['enterprise_module_auth'] = []
    const previousReads = backend.reads.length
    await clickDialogAction('核验原授权结果')
    await vi.waitFor(() => expect(document.body.textContent).toContain('已取消模块授权'))
    const probe = backend.reads.slice(previousReads).find(read => read.table === 'enterprise_module_auth')
    for (const key of ['MODULE-SECOND','CHILD','E-SECOND']) expect(JSON.stringify(probe?.data)).toContain(key)
    expect(save).toHaveBeenCalledTimes(1)
    expect(backend.saves).toHaveLength(1)
    return
  }
  expect(dataSet.saveJournal).toMatchObject({currentRecoverableAction:'verify-original-receipt',views:[{ids:['MODULE-SECOND'],state:'unknown'}]})
  expect(authorizationTableRow('夹具子模块')?.textContent).toContain('待确认')
  expect(authorizationTableRow('甲企业应用')?.textContent).not.toContain('撤销')
  const enterprises = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  expect((await enterprises?.requestRefresh({defer: false}))?.refreshStatus).toBe('read')
  const originalReadCount = backend.reads.length
  const batchId = dataSet.saveJournal.batchId
  await clickDialogAction('核验原授权结果')
  if (mode === 'unknown') {
    expect(backend.reads.slice(originalReadCount).some(read => read.table === 'enterprise_module_auth'
      && JSON.stringify(read.data).includes('MODULE-SECOND'))).toBe(true)
    expect(modules.hasUnconfirmedSave).toBe(true)
    expect(dataSet.saveJournal).toMatchObject({batchId, currentRecoverableAction: 'verify-original-receipt',
      views: [{ids: ['MODULE-SECOND'], state: 'unknown'}]})
    expect(authorizationTableRow('夹具子模块')?.textContent).toContain('待确认')
    expect(document.body.textContent).not.toContain('已取消模块授权')
    expect(save).toHaveBeenCalledTimes(1)
    expect(backend.saves).toHaveLength(1)
    return
  }
  await vi.waitFor(() => expect(document.body.textContent).toContain('已取消模块授权'))
  expect(save).toHaveBeenCalledTimes(1)
  expect(backend.saves).toHaveLength(1)
  expect(backend.reads.slice(originalReadCount).some(read => read.table==='enterprise_module_auth'
    &&JSON.stringify(read.data).includes('MODULE-SECOND'))).toBe(true)
  expect(dataSet.saveJournal).toMatchObject({completed:true,views:[{ids:['MODULE-SECOND'],state:'applied'}]})
  expect(backend.records['enterprise_module_auth']).toEqual([{id:'MODULE-OTHER',enterprise_id:'E-FIRST',nav_id:'CHILD',parent_nav_id:'PARENT',authorized:1}])
  await clickDialogAction('关闭')
  wrapper?.unmount()
  vi.mocked(PageRuntime.prototype.load).mockRestore()
  const reopened = await mountEnterpriseWorkspace('module', backend)
  const reopenedApps = reopened.runtime.resolveView(`${scenarioId}@Base_AppSystemList@default`)
  const reopenedModules = reopened.runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)
  expect(reopenedModules?.dataSet).not.toBe(dataSet)
  const reopenEntry = reopened.row.findAll('button').find(button => button.text() === '应用授权')
  if (!reopenEntry || !reopenedApps || !reopenedModules) throw Error('Missing independent authorization workspace')
  await reopenEntry.trigger('click')
  await vi.waitFor(() => expect(document.body.textContent).toContain('甲企业应用'))
  const reopenedApp = reopenedApps.rows.find(item => item['rowid'] === 'APP-FIRST')
  if (!reopenedApp) throw Error('Missing authorized application in independent workspace')
  reopenedApps.setCurrentRow(reopenedApp)
  await vi.waitFor(() => expect(document.body.textContent).toContain('夹具子模块'))
  expect(reopenedModules.rows).toEqual([])
  expect(backend.saves).toHaveLength(1)
})

it('retries an explicitly refused module removal after the original batch is settled', async () => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace('module')
  const apps = runtime.resolveView(`${scenarioId}@Base_AppSystemList@default`)
  const modules = runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)
  const entry = row.findAll('button').find(button => button.text() === '应用授权')
  if (!apps || !modules || !entry) throw Error('Missing original authorization workspace')
  await entry.trigger('click')
  await vi.waitFor(() => expect(document.body.textContent).toContain('甲企业应用'))
  const target = apps.rows.find(item => item['rowid'] === 'APP-FIRST')
  if (!target) throw Error('Missing first application')
  apps.setCurrentRow(target)
  await vi.waitFor(() => expect(document.body.textContent).toContain('夹具子模块'))
  backend.rejectNextSave = true
  await clickDialogAction('取消授权')
  const firstConfirmation = await originalConfirmation('取消模块授权')
  firstConfirmation.click()
  await flushPromises()
  expect(backend.saves).toHaveLength(0)
  expect(modules.hasUnconfirmedSave).toBe(false)
  expect(document.body.textContent).toContain('保存失败')
  const recovered = modules.rows.find(item => item['id'] === 'MODULE-SECOND')
  if (!recovered) throw Error('Missing original authorized relation after rejection')
  expect(() => modules.captureReadRow(recovered, ['id', 'nav_id'])).not.toThrow()
  await vi.waitFor(() => expect(firstConfirmation.isConnected).toBe(false))
  await clickDialogAction('取消授权')
  const retryConfirmation = await originalConfirmation('取消模块授权')
  retryConfirmation.click()
  await vi.waitFor(() => expect(document.body.textContent).toContain('已取消模块授权'))
  expect(backend.saves).toMatchObject([{table:'enterprise_module_auth',added:[],changed:[],deleted:[{id:'MODULE-SECOND'}]}])
})

it.each(['success', 'error'])('preserves the latest same-enterprise candidate query after a late %s', async outcome => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const configure = row.findAll('button').find(button => button.text() === '配置')
  if (!configure) throw Error('缺少企业配置入口')
  let release = (): void => undefined
  const pending = new Promise<void>(resolve => {release = resolve})
  let reads = 0
  backend.beforeDefinitionRead = async table => {
    if (table !== 'Base_AppSystemList' || ++reads !== 1) return
    await pending
    if (outcome === 'error') throw Error('首次候选读取失败')
  }
  try {
    await configure.trigger('click')
    await vi.waitFor(() => expect(reads).toBe(1))
    await configure.trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain('企业配置 - 乙企业'))
    expect(reads).toBe(2)
    const candidates = runtime.resolveView(`${scenarioId}@Base_AppSystemList@enterpriseApplications`)
    if (!candidates) throw Error('缺少应用候选视图')
    const assertLatest = candidates.captureReadResult()
    backend.records['Base_AppSystemList'] = []
    release()
    await flushPromises()
    expect(assertLatest).not.toThrow()
    expect(candidates.loadingError).toBeFalsy()
    expect(candidates.rows.map(item => item['rowid'])).toEqual(['APP-SECOND'])
    expect(document.body.textContent).not.toContain('首次候选读取失败')
    expect(document.body.textContent).toContain('企业配置 - 乙企业')
    expect(backend.saves).toHaveLength(0)
  } finally {release()}
})

it.each(['submit','verify'])('does not refresh a replacement enterprise list on late admission after %s', async phase=>{
  const {row,runtime,backend}=await mountEnterpriseWorkspace()
  const list=runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const dataSet=runtime.resolveView(`${scenarioId}@EnterpriseInitializationRequest@default`)?.dataSet
  const target=backend.records['Base_Enterprise_Info']?.find(item=>item['rowid']==='E-SECOND')
  const audit=row.findAll('button').find(button=>button.text()==='审核')
  if(!list||!dataSet||!target||!audit)throw Error('Missing enterprise review')
  await audit.trigger('click')
  await clickDialogAction('通过')
  const refresh=vi.spyOn(list,'requestRefresh')
  const replaceList=async()=>{
    expect((await list.requestRefresh({defer:false})).refreshStatus).toBe('read')
  }
  if(phase==='verify'){
    await clickDialogAction('确定')
    await vi.waitFor(()=>expect(document.body.textContent).toContain('核验初始化结果'))
    const verify=dataSet.verifySaveJournalAndRead.bind(dataSet)
    vi.spyOn(dataSet,'verifySaveJournalAndRead').mockImplementationOnce(async options=>{
      const result=await verify(options)
      await replaceList()
      return result
    })
  }else{
    const save=dataSet.saveChanges.bind(dataSet)
    vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(async options=>{
      const result=await save(options)
      await replaceList()
      return result
    })
  }
  target['CheckState']='1'
  await clickDialogAction(phase==='verify'?'核验初始化结果':'确定')
  await vi.waitFor(()=>expect(refresh).toHaveBeenCalled())
  await flushPromises()
  expect(backend.initializationRequests).toEqual([{entShortName:'SECOND'}])
  expect(dataSet.saveJournal.completed).toBe(true)
  expect(refresh).toHaveBeenCalledOnce()
  expect(document.body.textContent).not.toContain('企业开通仍待核验')
})

it.each(['count','context','list','handoff'])('rechecks the original rejection without writing twice after %s drift',async mode=>{
  const {row,runtime,backend}=await mountEnterpriseWorkspace()
  const list=runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const readback=runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@rejectionReadback`)
  const audit=row.findAll('button').find(button=>button.text()==='审核')
  if(!list||!readback||!audit)throw Error('Missing enterprise review')
  const read=readback.requestRefresh.bind(readback)
  vi.spyOn(readback,'requestRefresh').mockImplementationOnce(async options=>{
    const result=await read(options)
    if(mode==='list')await list.requestRefresh({defer:false})
    if(mode==='context')readback.queryContext={...readback.queryContext,enterpriseId:'E-FIRST'}
    return result
  })
  if(mode==='handoff'){
    const capture=readback.captureReadRow.bind(readback)
    vi.spyOn(readback,'captureReadRow').mockImplementationOnce((row,fields)=>{
      const proof=capture(row,fields)
      queueMicrotask(()=>{readback.rows.push({...row})})
      return proof
    })
  }
  backend.omitAuditCount=mode==='count'
  await audit.trigger('click')
  await clickDialogAction('不通过')
  await clickDialogAction('确定')
  await vi.waitFor(()=>expect(backend.saves).toHaveLength(1))
  await flushPromises()
  expect(document.body.textContent).not.toContain('已核实该企业审核状态为未通过')
  await vi.waitFor(()=>expect(document.body.textContent).toContain('重新核验审核状态'))
  backend.omitAuditCount=false
  await clickDialogAction('重新核验审核状态')
  await vi.waitFor(()=>expect(document.body.textContent).toContain('已核实该企业审核状态为未通过'))
  expect(backend.saves).toHaveLength(1)
  expect(backend.initializationRequests).toEqual([])
})

it.each(['absent','multiple'] as const)('blocks incomplete configuration on open with %s count',async count=>{
  const {row,backend}=await mountEnterpriseWorkspace()
  const configure=row.findAll('button').find(button=>button.text()==='配置')
  if(!configure)throw Error('缺少原企业配置入口')
  backend.configCount=count
  await configure.trigger('click')
  await flushPromises()
  expect(document.body.textContent).toContain(count==='absent'?'数据资源分页缺少后端总数':'未读取到唯一的企业配置记录')
  expect(document.body.textContent).not.toContain('企业配置 - 乙企业')
  backend.configCount=null
  await configure.trigger('click')
  await vi.waitFor(()=>expect(document.body.textContent).toContain('企业配置 - 乙企业'))
  expect(backend.saves).toHaveLength(0)
})

it.each(['foreign','missing'] as const)('requires returned enterprise ownership before showing candidates (%s)',async failure=>{
  const {row,backend}=await mountEnterpriseWorkspace()
  backend.candidateOwnerFailure=failure
  await row.findAll('button').find(button=>button.text()==='配置')!.trigger('click')
  await flushPromises()
  expect(document.body.textContent).toContain('企业配置无法打开')
  expect(document.body.textContent).not.toContain('企业配置 - 乙企业')
  expect(backend.saves).toHaveLength(0)
})

it.each(['foreign','missing'] as const)('requires returned enterprise ownership at qualification (%s)',async failure=>{
  const {row,backend}=await mountEnterpriseWorkspace()
  await row.findAll('button').find(button=>button.text()==='配置')!.trigger('click')
  await flushPromises()
  await selectDefaultProject('乙企业应用')
  backend.candidateOwnerFailure=failure
  await clickDialogAction('保存配置')
  expect(backend.saves).toHaveLength(0)
  expect(document.body.textContent).toContain('企业配置 - 乙企业')
  backend.candidateOwnerFailure=null
  await clickDialogAction('保存配置')
  expect(backend.saves).toHaveLength(1)
})

it.each(['choices','qualification','context','sent'])('checks the default candidate query until dispatch (%s)',async phase=>{
  const {row,runtime,backend}=await mountEnterpriseWorkspace()
  await row.findAll('button').find(button=>button.text()==='配置')!.trigger('click')
  await flushPromises()
  await selectDefaultProject('乙企业应用')
  const name=phase==='choices'?'enterpriseApplications':'availableDefaultApplication'
  const target=runtime.resolveView(`${scenarioId}@Base_AppSystemList@${name}`)
  if(!target)throw Error('缺少候选查询视图')
  let changed=false
  backend.beforeDefinitionRead=async table=>{
    if(changed||table!=='Base_Enterprise_Info'||(phase==='sent')!==(backend.saves.length>0))return
    changed=true
    if(phase==='context')target.queryContext={...target.queryContext,enterpriseId:'E-FIRST'}
    else await target.requestRefresh({defer:false})
  }
  await clickDialogAction('保存配置')
  expect(changed).toBe(true)
  if(phase!=='sent'){
    expect(backend.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('企业配置 - 乙企业')
    await clickDialogAction('保存配置')
  }
  await vi.waitFor(()=>expect(document.body.textContent).not.toContain('企业配置 - 乙企业'))
  expect(backend.saves).toHaveLength(1)
})

it.each(['nav_id', 'parent_nav_id', 'id'])('模块授权 %s 带空白时不匹配原节点', async field => {
  const fixture = await mountEnterpriseWorkspace('module')
  const relation = fixture.backend.records['enterprise_module_auth']![0]!
  relation[field] = ` ${String(relation[field])} `
  await openModuleAuthorization(fixture)
  const row = authorizationTableRow('夹具子模块')
  expect(row?.textContent).toContain('待确认')
  expect(row?.textContent).not.toContain('取消授权')
  expect(fixture.backend.saves).toHaveLength(0)
})

it.each(['app_id', 'id'])('应用授权 %s 带空白时不匹配原应用', async field => {
  const {row, backend} = await mountEnterpriseWorkspace('module')
  const relation = backend.records['enterprise_app_auth']![0]!
  relation[field] = ` ${String(relation[field])} `
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  await vi.waitFor(() => expect(authorizationTableRow('甲企业应用')).toBeDefined())
  expect(authorizationTableRow('甲企业应用')?.textContent).toContain('待确认')
  expect(authorizationTableRow('甲企业应用')?.textContent).not.toContain('撤销')
  expect(backend.saves).toHaveLength(0)
})

it('文本关系模型返回数字键时不沿用转换后的授权身份', async () => {
  const {row, backend} = await mountEnterpriseWorkspace('module')
  backend.records['enterprise_app_auth']![0]!['id'] = 0
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  await vi.waitFor(() => expect(authorizationTableRow('甲企业应用')?.textContent).toContain('待确认'))
  expect(authorizationTableRow('甲企业应用')?.textContent).not.toContain('撤销')
  expect(backend.saves).toHaveLength(0)
})

it('应用撤销按数字零关系键提交，回读同值文本键不得签收', async () => {
  const {row, backend} = await mountEnterpriseWorkspace('module', undefined, 'int')
  const relation = backend.records['enterprise_app_auth']![0]!
  relation['id'] = 0
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  await clickDialogAction('撤销')
  backend.beforeDefinitionRead = async table => {
    if (table === 'enterprise_app_auth' && backend.saves.length) backend.records[table] = [{...relation, id:'0', authorized:0}]
  }
  await clickDialogAction('确定撤销')
  expect(backend.saves).toMatchObject([{changed:[{id:0, authorized:0}]}])
  await vi.waitFor(() => expect(document.body.textContent).toContain('保存已确认，原应用授权回读未完成'))
  delete backend.beforeDefinitionRead
  backend.records['enterprise_app_auth'] = [{...relation, id:0, authorized:0}]
  await clickDialogAction('核验原授权结果')
  await vi.waitFor(() => expect(document.body.textContent).toContain('已撤销应用授权'))
  expect(backend.saves).toHaveLength(1)
})

it.each([
  ['新增', 'enterprise_id', 'E-FIRST'],
  ['新增', 'app_id', 'APP-SECOND'],
  ['新增', 'ent_shortname', 'FIRST'],
  ['新增', 'description', '额外说明'],
  ['重新授权', 'app_id', 'APP-SECOND'],
  ['重新授权', 'operator', 'OTHER'],
  ['撤销', 'enterprise_id', 'E-FIRST'],
  ['撤销', 'description', '后来修改的说明'],
  ['撤销', 'operator', 'OTHER'],
])('%s应用授权保存前改写 %s 不派发', async (action, field, value) => {
  const revoke = action === '撤销'
  const {row, runtime, backend} = await mountEnterpriseWorkspace(revoke ? 'module' : undefined)
  if (action === '新增') backend.records['enterprise_app_auth'] = []
  const view = runtime.resolveView(`${scenarioId}@enterprise_app_auth@default`)
  const dataSet = view?.dataSet
  if (!view || !dataSet) throw Error('缺少原授权关系视图')
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  await clickDialogAction(revoke ? '撤销' : '授权')
  if (revoke) {
    view.updateEditingValue('AUTH-SECOND', 'description', '原撤销说明')
    await flushPromises()
  }
  const save = dataSet.saveRecord.bind(dataSet)
  const dispatch = vi.spyOn(dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
    view.updateEditingValue(args[1], field, value)
    return save(...args)
  })
  await clickDialogAction(revoke ? '确定撤销' : '确定')
  await flushPromises()
  expect(dispatch).toHaveBeenCalledOnce()
  expect(backend.saves).toHaveLength(0)
  expect(view.hasUnconfirmedSave).toBe(false)
  expect(document.body.textContent).not.toContain('已撤销应用授权')
  expect(document.body.textContent).not.toContain('应用授权成功')
})

it.each(['正常', '说明不符', '状态异常'])('撤销应用授权只提交原关系、撤销值和已确认说明，回读%s', async mode => {
  const {row, backend} = await mountEnterpriseWorkspace('module')
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  await clickDialogAction('撤销')
  const field = document.querySelector<HTMLTextAreaElement>('textarea[placeholder="请输入撤销说明"]')
  if (!field) throw Error('缺少原撤销说明输入框')
  await new DOMWrapper(field).setValue('本次撤销')
  await flushPromises()
  backend.beforeDefinitionRead = async table => {
    if (table !== 'enterprise_app_auth' || !backend.saves.length) return
    if (mode === '说明不符') backend.records[table]![0]!['description'] = '旧说明'
    if (mode === '状态异常') backend.records[table]![0]!['authorized'] = [0]
  }
  await clickDialogAction('确定撤销')
  if (mode !== '正常') {
    await vi.waitFor(() => expect(document.body.textContent).toContain('保存已确认，原应用授权回读未完成'))
    expect(document.body.textContent).not.toContain('已撤销应用授权')
    delete backend.beforeDefinitionRead
    Object.assign(backend.records['enterprise_app_auth']![0]!, {authorized: 0, description: '本次撤销'})
    await clickDialogAction('核验原授权结果')
  }
  await vi.waitFor(() => expect(document.body.textContent).toContain('已撤销应用授权'))
  expect(backend.saves).toHaveLength(1)
  expect(backend.saves[0]?.changed).toEqual([{id: 'AUTH-SECOND', authorized: 0, description: '本次撤销'}])
})

it.each(['编辑', 'enterprise_id', 'nav_id', 'parent_nav_id', 'authorized'])('模块取消保存前待删除记录改为 %s 时零派发', async change => {
  const fixture = await mountEnterpriseWorkspace('module')
  const {runtime, backend} = fixture
  await openModuleAuthorization(fixture)
  const view = runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)
  const dataSet = view?.dataSet
  if (!view || !dataSet) throw Error('缺少原模块关系视图')
  const save = dataSet.saveRecord.bind(dataSet)
  const dispatch = vi.spyOn(dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
    const id = args[1]
    const snapshot = view.dirtyTracking.getPendingDeleteSnapshot(id)
    if (!snapshot) throw Error('未取得待删除的模块关系')
    if (change === '编辑') {
      view.discardPendingChanges([id])
      view.updateEditingValue(id, 'description', '后来的编辑')
    } else snapshot[change] = change === 'authorized' ? 0 : 'OTHER'
    return save(...args)
  })
  await clickDialogAction('取消授权')
  await clickDialogAction('确定')
  expect(dispatch).toHaveBeenCalledOnce()
  expect(backend.saves).toHaveLength(0)
  expect(view.hasUnconfirmedSave).toBe(false)
  expect(document.body.textContent).not.toContain('已取消模块授权')
  expect(document.body.textContent).toContain('原模块授权删除目标已变化')
  if (change === '编辑') {
    expect(view.getEditingRow('MODULE-SECOND')?.['description']).toBe('后来的编辑')
    return
  }
  expect(view.dirtyTracking.isPendingDelete('MODULE-SECOND')).toBe(false)
  const original = view.rows.find(row => row['id'] === 'MODULE-SECOND')
  expect(original).toMatchObject({enterprise_id:'E-SECOND', nav_id:'CHILD', parent_nav_id:'PARENT', authorized:1})
  if (!original) throw Error('缺少重新读取的授权关系')
  expect(() => view.captureReadRow(original, ['id', 'nav_id'])()).not.toThrow()
})

it('blocks a contradictory rejection after observed admission on a lagging list', async()=>{
  const {row,runtime,backend}=await mountEnterpriseWorkspace()
  const list=runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const target=backend.records['Base_Enterprise_Info']?.find(item=>item['rowid']==='E-SECOND')
  const audit=row.findAll('button').find(button=>button.text()==='审核')
  if(!list||!target||!audit)throw Error('Missing enterprise review')
  await audit.trigger('click')
  await clickDialogAction('通过')
  const refresh=list.requestRefresh.bind(list)
  vi.spyOn(list,'requestRefresh').mockImplementationOnce(options=>{
    target['CheckState']='0'
    return refresh(options)
  })
  target['CheckState']='1'
  await clickDialogAction('确定')
  await vi.waitFor(()=>expect(document.body.textContent).toContain('企业开通仍待核验'))
  await vi.waitFor(()=>expect(document.querySelector('.el-dialog__footer')).toBeNull())
  expect(list.rows.find(item=>item['rowid']==='E-SECOND')?.['CheckState']).toBe('0')
  const reopened=wrapper?.findAll('.el-table__body tr').find(item=>item.text().includes('乙企业'))
  const review=reopened?.findAll('button').find(button=>button.text()==='审核')
  if(!review)throw Error('Missing review on lagging list')
  await review.trigger('click')
  await vi.waitFor(()=>expect(document.querySelector('.el-dialog__footer')).toBeTruthy())
  const actions=[...document.querySelectorAll('.el-dialog__footer button')].map(item=>item.textContent?.trim())
  expect(actions).not.toContain('不通过')
  expect(actions).not.toContain('通过')
  expect(document.body.textContent).toContain('原企业已入驻')
  expect(backend.initializationRequests).toEqual([{entShortName:'SECOND'}])
  expect(backend.saves).toEqual([])
})

it.each(['ShortName', 'rowid'])('rejects padded enterprise %s before opening application authorization', async field => {
  const {runtime, backend} = await mountEnterpriseWorkspace()
  const enterprises = runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const target = backend.records['Base_Enterprise_Info']?.find(item => item['rowid'] === 'E-SECOND')
  if (!target || !enterprises) throw Error('Missing enterprise')
  target[field] = field === 'ShortName' ? ' SECOND ' : ' E-SECOND '
  expect((await enterprises.requestRefresh({defer:false})).refreshStatus).toBe('read')
  await flushPromises()
  const row = wrapper?.findAll('.el-table__body tr').find(item => item.text().includes('乙企业'))
  const action = row?.findAll('button').find(button => button.text() === '应用授权')
  if (!action) throw Error('Missing enterprise authorization action')
  const before = backend.reads.length
  await action.trigger('click')
  await flushPromises()
  expect(wrapper?.text()).toContain('应用授权无法打开')
  expect(backend.reads.slice(before).filter(read => read.table === 'enterprise_app_auth')).toEqual([])
  expect(backend.saves).toEqual([])
})

it.each(['父应用撤销', '模块改挂', '同节点新增授权', '模块不可读', '列表刷新失败', '原关系有效'])('模块取消确认期间服务端%s，核对原关系及其他企业', async change => {
  const fixture = await mountEnterpriseWorkspace('module')
  const {backend, runtime} = fixture
  await openModuleAuthorization(fixture)
  await clickDialogAction('取消授权')
  const confirm = await originalConfirmation('取消模块授权')
  const moduleRows = backend.records['enterprise_module_auth']!
  const original = moduleRows.find(item => item['id'] === 'MODULE-SECOND')!
  const other = {...moduleRows.find(item => item['id'] === 'MODULE-OTHER')}
  const parent = backend.records['enterprise_app_auth']![0]!
  if (change === '父应用撤销') parent['authorized'] = 0
  if (change === '模块改挂') original['parent_nav_id'] = 'NEW-PARENT'
  if (change === '同节点新增授权') moduleRows.push({...original, id: 'NEW'})
  if (change === '模块不可读') backend.hiddenFieldsById['enterprise_module_auth'] = {'MODULE-SECOND': ['nav_id']}
  const modules = runtime.resolveView(`${scenarioId}@enterprise_module_auth@default`)!
  if (change === '列表刷新失败') {
    original['parent_nav_id'] = 'NEW-PARENT'
    vi.spyOn(modules, 'requestRefresh').mockRejectedValueOnce(new Error('列表刷新失败'))
  }
  const remove = vi.spyOn(modules, 'removeRow')
  confirm.click()
  await flushPromises()
  const expected = change === '原关系有效' ? 1 : 0
  expect(remove).toHaveBeenCalledTimes(expected)
  expect(backend.saves).toHaveLength(expected)
  expect(backend.records['enterprise_module_auth']).toContainEqual(other)
  if (expected) expect(backend.saves[0]?.deleted).toMatchObject([{id: 'MODULE-SECOND'}])
  else {
    expect(backend.records['enterprise_module_auth']).toContainEqual(original)
    if (change === '列表刷新失败') {
      expect(document.body.textContent).toContain('列表刷新失败')
      expect(authorizationTableRow('夹具子模块')).toBeUndefined()
    } else if (change === '父应用撤销') {
      expect(authorizationTableRow('甲企业应用')?.textContent).toContain('未授权')
      expect(authorizationTableRow('夹具子模块')).toBeUndefined()
    } else {
      const moduleRow = authorizationTableRow('夹具子模块')
      expect(moduleRow?.textContent).toContain('待确认')
      expect(moduleRow?.textContent).not.toContain('取消授权')
    }
  }
})

it.each(['关系替换', '已撤销', '授权只读', '说明只读', '说明改写', '说明未改'])('撤销确认期间%s，按原授权和实改字段核对', async mode => {
  const {row, backend} = await mountEnterpriseWorkspace('module')
  const relation = backend.records['enterprise_app_auth']![0]!
  relation['description'] = '原授权说明'
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  await clickDialogAction('撤销')
  const field = document.querySelector<HTMLTextAreaElement>('textarea[placeholder="请输入撤销说明"]')
  if (!field) throw Error('缺少撤销说明')
  if (mode !== '说明未改') await new DOMWrapper(field).setValue('本次输入')
  await flushPromises()
  if (mode === '关系替换') relation['id'] = 'REPLACED'
  if (mode === '已撤销') relation['authorized'] = 0
  if (mode === '授权只读') backend.readonlyFields['enterprise_app_auth'] = ['authorized']
  if (mode === '说明只读') backend.readonlyFields['enterprise_app_auth'] = ['description']
  if (mode === '说明改写' || mode === '说明未改') relation['description'] = '另一人已保存'
  await clickDialogAction('确定撤销')
  if (mode === '说明未改') {
    expect(backend.saves).toMatchObject([{changed: [{id: 'AUTH-SECOND', authorized: 0}]}])
    expect(backend.saves[0]?.changed[0]).not.toHaveProperty('description')
    expect(backend.records['enterprise_app_auth']![0]?.['description']).toBe('另一人已保存')
  } else {
    expect(backend.saves).toHaveLength(0)
    expect(field.value).toBe('本次输入')
    expect(document.body.textContent).not.toContain('已撤销应用授权')
    await clickDialogAction('取消')
    expect(backend.saves).toHaveLength(0)
    const app = authorizationTableRow('甲企业应用')
    if (mode === '已撤销') expect(app?.textContent).toContain('未授权')
    if (mode === '授权只读' || mode === '已撤销') expect(app?.textContent).not.toContain('撤销')
    if (mode === '说明改写') expect(app?.textContent).toContain('另一人已保存')
  }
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
