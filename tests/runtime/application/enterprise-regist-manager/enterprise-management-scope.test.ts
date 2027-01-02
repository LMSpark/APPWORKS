import {flushPromises} from '@vue/test-utils'
import {expect, it, vi} from 'vitest'
import {buildDataViewKey} from '@spark-appworks/spark-data'
import {clickDialogAction, mountEnterpriseWorkspace, scenarioId, wrapper} from './enterprise-regist-manager-page.fixture'

const configKey = buildDataViewKey('Base_Enterprise_Info', 'currentEnterprise', scenarioId)
const internalKey = buildDataViewKey('Base_Enterprise_Info', 'tenantEnterprise', scenarioId)
const candidateKey = buildDataViewKey('Base_AppSystemList', 'enterpriseApplications', scenarioId)
const eligibilityKey = buildDataViewKey('Base_AppSystemList', 'availableDefaultApplication', scenarioId)

it.each(['内部配置', '资格视图', '读取期间换绑'] as const)('管理目标不得复用其他视图：%s', async mode => {
  const {runtime, row, backend} = await mountEnterpriseWorkspace()
  const resolve = runtime.resolveView.bind(runtime)
  const internal = resolve(internalKey)!
  internal.queryContext = {enterpriseId: 'E-FIRST'}
  await internal.refresh()
  const original = internal.captureReadResult()
  const eligibility = resolve(eligibilityKey)!
  const previous = {...eligibility.queryContext}
  const start = backend.reads.length
  let switched = mode !== '读取期间换绑'
  backend.beforeDefinitionRead = async () => {switched = true}
  const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key => {
    if (switched && mode !== '资格视图' && key === configKey) return internal
    if (mode === '资格视图' && key === candidateKey) return eligibility
    return resolve(key)
  })
  const configure = row.findAll('button').find(item => item.text() === '配置')!
  await configure.trigger('click')
  await flushPromises()
  expect(document.body.textContent).not.toContain('企业配置 - 乙企业')
  expect(document.body.textContent).toContain('企业配置无法打开')
  if (mode !== '读取期间换绑') expect(backend.reads).toHaveLength(start)
  expect(eligibility.queryContext).toEqual(previous)
  expect(internal.queryContext['enterpriseId']).toBe('E-FIRST')
  expect(original).not.toThrow()
  binding.mockRestore()
  await configure.trigger('click')
  await flushPromises()
  expect(document.body.textContent).toContain('企业配置 - 乙企业')
  expect(resolve(configKey)?.rows.map(item => item['rowid'])).toEqual(['E-SECOND'])
  expect(resolve(candidateKey)?.rows.map(item => item['rowid'])).toEqual(['APP-SECOND'])
  expect(original).not.toThrow()
  expect(backend.saves).toEqual([])
})

it.each(['授权视图错绑内部视图', '应用目录错绑候选视图', '读取期间授权视图换绑'] as const)(
  '应用授权窗口不改写错绑视图：%s', async mode => {
    const {runtime, row, backend} = await mountEnterpriseWorkspace()
    const resolve = runtime.resolveView.bind(runtime)
    const internal = resolve(internalKey)!
    internal.queryContext = {enterpriseId: 'E-FIRST'}
    await internal.refresh()
    const original = internal.captureReadResult()
    const candidate = resolve(candidateKey)!
    const candidateContext = {...candidate.queryContext}, candidatePage = candidate.page
    const appKey = buildDataViewKey('Base_AppSystemList', 'default', scenarioId)
    const authKey = buildDataViewKey('enterprise_app_auth', 'default', scenarioId)
    const auths = resolve(authKey)!
    let switched = mode !== '读取期间授权视图换绑'
    const load = auths.refresh.bind(auths)
    const loading = vi.spyOn(auths, 'refresh').mockImplementationOnce(async () => {
      switched = true
      return load()
    })
    const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key => {
      if (switched && mode !== '应用目录错绑候选视图' && key === authKey) return internal
      if (mode === '应用目录错绑候选视图' && key === appKey) return candidate
      return resolve(key)
    })
    const reads = backend.reads.length
    const open = () => row.findAll('button').find(item => item.text() === '应用授权')!.trigger('click')
    try {
      await open()
      await vi.waitFor(() => expect(document.body.textContent).toContain('应用授权读取失败：应用授权视图绑定已变化'))
    } finally {binding.mockRestore(); loading.mockRestore()}
    if (mode !== '读取期间授权视图换绑') expect(backend.reads).toHaveLength(reads)
    expect(internal.queryContext['enterpriseId']).toBe('E-FIRST')
    expect(candidate.queryContext).toEqual(candidateContext)
    expect(candidate.page).toBe(candidatePage)
    expect(original).not.toThrow()
    expect(document.body.textContent).not.toContain('甲企业应用')
    await clickDialogAction('关闭')
    await open()
    await vi.waitFor(() => expect(document.body.textContent).toContain('甲企业应用'))
    expect(auths.queryContext['enterpriseId']).toBe('E-SECOND')
    expect(backend.saves).toEqual([])
  })

it('打开后候选视图换绑时不提交原配置，也不改写替代视图', async () => {
  const {runtime, row, backend} = await mountEnterpriseWorkspace()
  await row.findAll('button').find(item => item.text() === '配置')!.trigger('click')
  await flushPromises()
  const resolve = runtime.resolveView.bind(runtime)
  const config = resolve(configKey)!
  const replacement = resolve(eligibilityKey)!
  const previous = {...replacement.queryContext}
  config.updateEditingValue('E-SECOND', 'loginPolicy', 'CLOSED')
  const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key => key === candidateKey ? replacement : resolve(key))
  try {
    await clickDialogAction('保存配置')
    expect(document.body.textContent).toContain('受管企业配置或应用候选视图绑定已变化')
    expect(backend.saves).toEqual([])
    expect(replacement.queryContext).toEqual(previous)
  } finally {binding.mockRestore()}
})

it('资格核验错绑自有应用列表时保留原查询，恢复后只保存一次', async () => {
  const {runtime, row, backend} = await mountEnterpriseWorkspace()
  await row.findAll('button').find(item => item.text() === '配置')!.trigger('click')
  await flushPromises()
  const resolve = runtime.resolveView.bind(runtime)
  const choices = resolve(candidateKey)!
  const original = choices.captureReadResult()
  const previous = {...choices.queryContext}
  const start = backend.reads.length
  resolve(configKey)!.updateEditingMember('E-SECOND', {
    field: 'ent_config', path: ['defaultApplicationId'], value: 'APP-SECOND',
  })
  const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key => key === eligibilityKey ? choices : resolve(key))
  try {
    await clickDialogAction('保存配置')
    expect(backend.reads).toHaveLength(start)
    expect(backend.saves).toEqual([])
    expect(choices.queryContext).toEqual(previous)
    expect(original).not.toThrow()
    expect(document.body.textContent).toContain('默认应用资格视图绑定已变化')
  } finally {binding.mockRestore()}
  await clickDialogAction('保存配置')
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('企业配置 - 乙企业'))
  expect(backend.saves).toHaveLength(1)
})

it('甲企业清除内部默认应用时保留乙企业配置草稿，分别提交后独立重开', async () => {
  const {EnterpriseDefaultApplication} = await import('@/services/tenant/enterprise-landing')
  const {runtime, row, backend} = await mountEnterpriseWorkspace()
  const first = backend.records['Base_Enterprise_Info']!.find(item => item['rowid'] === 'E-FIRST')!
  first['ent_config'] = JSON.stringify({defaultApplicationId: 'APP-FIRST', pwd_min_length: 8})
  const internal = await EnterpriseDefaultApplication.load(() => {})
  const openTarget = async () => {
    await row.findAll('button').find(item => item.text() === '配置')!.trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('企业配置 - 乙企业')
    return runtime.resolveView(configKey)!
  }
  const member = {field: 'ent_config', path: ['defaultApplicationId']}
  try {
    expect(internal.applicationId).toBe('APP-FIRST')
    const target = await openTarget()
    target.updateEditingMember('E-SECOND', {...member, value: 'APP-SECOND'})
    await internal.save(null, 'APP-FIRST')
    expect(internal.applicationId).toBe('')
    expect(backend.saves.map(save => save.changed)).toEqual([[{rowid: 'E-FIRST', ent_config: expect.any(String)}]])
    expect(JSON.parse(String(backend.saves[0]?.changed[0]?.['ent_config']))).toEqual({pwd_min_length: 8})
    await clickDialogAction('保存配置')
    await vi.waitFor(() => expect(document.body.textContent).not.toContain('企业配置 - 乙企业'))
    expect(backend.saves[1]?.changed).toEqual([{rowid: 'E-SECOND', ent_config: expect.any(String)}])
  } finally {internal.destroy()}
  const reopened = await EnterpriseDefaultApplication.load(() => {})
  try {
    const managed = await openTarget()
    expect(managed.readFieldMember(managed.rows[0]!, member)).toBe('APP-SECOND')
    expect(reopened.applicationId).toBe('')
    expect(backend.saves).toHaveLength(2)
  } finally {reopened.destroy()}
})

it('管理列表换绑内部视图后拒绝保存，恢复原入口后只提交一次', async () => {
  const {runtime, row, backend} = await mountEnterpriseWorkspace()
  await row.findAll('button').find(item => item.text() === '配置')!.trigger('click')
  await flushPromises()
  const resolve = runtime.resolveView.bind(runtime)
  const config = resolve(configKey)!
  const internal = resolve(internalKey)!
  const original = {...internal.queryContext}
  config.updateEditingValue('E-SECOND', 'loginPolicy', 'CLOSED')
  const listKey = buildDataViewKey('Base_Enterprise_Info', 'default', scenarioId)
  const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key => key === listKey ? internal : resolve(key))
  try {
    await clickDialogAction('保存配置')
    expect(backend.saves).toHaveLength(0)
    expect(document.body.textContent).toContain('企业列表查询已更新')
    expect(internal.queryContext).toEqual(original)
    expect(config.getEditingRow('E-SECOND')?.['loginPolicy']).toBe('CLOSED')
  } finally {binding.mockRestore()}
  await clickDialogAction('保存配置')
  expect(backend.saves).toHaveLength(1)
  expect(backend.saves[0]?.changed).toEqual([expect.objectContaining({rowid: 'E-SECOND', loginPolicy: 'CLOSED'})])
})

it.each(['配置', '应用授权'])('企业记录同键冲突时不读取目标%s', async action => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  const list = runtime.resolveView(buildDataViewKey('Base_Enterprise_Info', 'default', scenarioId))!
  const reads = backend.reads.length
  list.rows.push({rowid: 'E-SECOND', ShortName: 'OTHER'})
  await row.findAll('button').find(button => button.text() === action)!.trigger('click')
  await flushPromises()
  expect(document.body.textContent).toContain('企业记录身份不唯一')
  expect(backend.reads).toHaveLength(reads)
  expect(backend.saves).toEqual([])
})

it.each(['配置', '授权', '撤销'])('企业记录同键冲突时不提交已打开的%s', async action => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace(action === '撤销' ? 'module' : undefined)
  if (action === '授权') backend.records['enterprise_app_auth'] = []
  const list = runtime.resolveView(buildDataViewKey('Base_Enterprise_Info', 'default', scenarioId))!
  const label = action === '配置' ? '配置' : '应用授权'
  await row.findAll('button').find(button => button.text() === label)!.trigger('click')
  await flushPromises()
  if (action === '配置') runtime.resolveView(configKey)!.updateEditingValue('E-SECOND', 'loginPolicy', 'CLOSED')
  else await clickDialogAction(action)
  list.rows.push({rowid: 'E-SECOND', ShortName: 'OTHER'})
  await clickDialogAction(action === '配置' ? '保存配置' : action === '授权' ? '确定' : '确定撤销')
  expect(backend.saves).toEqual([])
  expect(document.body.textContent).toContain('企业记录身份不唯一')
})

it.each([
  ['授权', 'Base_AppSystemList'], ['撤销', 'Base_AppSystemList'],
  ['取消授权', 'Base_AppSystemList'], ['取消授权', 'enterprise_app_auth'], ['取消授权', 'Base_NavigationInfo'],
])('%s 首派前 %s 换绑时不写入原关系', async (action, model) => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace(action === '授权' ? undefined : 'module')
  const resolve = runtime.resolveView.bind(runtime)
  const apps = resolve(buildDataViewKey('Base_AppSystemList', 'default', scenarioId))!
  const ds = apps.dataSet!
  await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
  await vi.waitFor(() => expect(document.body.textContent).toContain('甲企业应用'))
  if (action === '取消授权') {
    apps.setCurrentRow(apps.rows.find(item => item['rowid'] === 'APP-FIRST')!)
    await vi.waitFor(() => expect(document.body.textContent).toContain('夹具子模块'))
  }
  await clickDialogAction(action)
  const save = ds.saveChanges.bind(ds)
  const saving = vi.spyOn(ds, 'saveChanges').mockImplementationOnce(async options => {
    const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key =>
      key === buildDataViewKey(model, 'default', scenarioId) ? resolve(candidateKey) : resolve(key))
    try {return await save(options)} finally {binding.mockRestore()}
  })
  await clickDialogAction(action === '撤销' ? '确定撤销' : '确定')
  expect(saving).toHaveBeenCalledOnce()
  expect(backend.saves).toEqual([])
  expect(document.body.textContent).not.toContain('保存结果未知')
})

it.each([['通过', '换绑'], ['不通过', '换绑'], ['通过', '改名'], ['不通过', '改名']])(
  '审核确认期间停止%s（%s）', async (action, mode) => {
    const {row, runtime, backend} = await mountEnterpriseWorkspace()
    const resolve = runtime.resolveView.bind(runtime)
    const key = buildDataViewKey('Base_Enterprise_Info', 'default', scenarioId)
    const list = resolve(key)!
    const target = list.rows.find(item => item['rowid'] === 'E-SECOND')!
    const internal = resolve(internalKey)!
    const save = vi.spyOn(list.dataSet!, 'saveChanges')
    await row.findAll('button').find(button => button.text() === '审核')!.trigger('click')
    await clickDialogAction(action)
    if (mode === '改名') target['CName'] = '变更后的企业'
    const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(id => mode === '换绑' && id === key ? internal : resolve(id))
    try {await clickDialogAction('确定')} finally {binding.mockRestore()}
    expect(save).not.toHaveBeenCalled()
    expect(backend.saves).toEqual([])
    expect(list.getEditingRow('E-SECOND')?.['CheckState']).toBe('0')
    expect(document.body.textContent).toContain('企业列表查询已更新')
  })

it.each(['应用授权', '配置'])('乙企业配置打开后甲企业旧列表动作不能抢占办理目标（%s）', async action => {
  const {runtime, row, backend} = await mountEnterpriseWorkspace()
  const first = wrapper?.findAll('.el-table__body tr').find(item => item.text().includes('甲企业'))
  const other = first?.findAll('button').find(item => item.text() === action)
  if (!other) throw Error('缺少甲企业入口')
  await row.findAll('button').find(item => item.text() === '配置')!.trigger('click')
  await vi.waitFor(() => expect(document.body.textContent).toContain('企业配置 - 乙企业'))
  const target = runtime.resolveView(configKey)!
  if (action === '应用授权') target.updateEditingValue('E-SECOND', 'loginPolicy', 'CLOSED')
  const before = backend.reads.length
  await other.trigger('click')
  await flushPromises()
  expect(backend.reads).toHaveLength(before)
  expect(document.body.textContent).toContain('企业配置 - 乙企业')
  expect(target.queryContext['enterpriseId']).toBe('E-SECOND')
  expect(backend.saves).toEqual([])
  if (action === '应用授权') {
    expect(target.getEditingRow('E-SECOND')?.['loginPolicy']).toBe('CLOSED')
    await clickDialogAction('保存配置')
    expect(backend.saves.map(save => save.changed)).toEqual([[{rowid: 'E-SECOND', loginPolicy: 'CLOSED'}]])
  } else {
    await clickDialogAction('取消')
    await other.trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain('企业配置 - 甲企业'))
    expect(target.queryContext['enterpriseId']).toBe('E-FIRST')
    expect(backend.saves).toEqual([])
  }
})

it.each(['应用授权', '审核'])('乙企业%s期间不得被甲企业配置抢占办理目标', async action => {
  const {row, backend} = await mountEnterpriseWorkspace()
  const first = wrapper?.findAll('.el-table__body tr').find(item => item.text().includes('甲企业'))
  const other = first?.findAll('button').find(item => item.text() === '配置')
  if (!other) throw Error('缺少甲企业配置入口')
  await row.findAll('button').find(item => item.text() === action)!.trigger('click')
  const title = action === '审核' ? '企业审核 - 乙企业' : '应用授权 - 乙企业'
  await vi.waitFor(() => expect(document.body.textContent).toContain(title))
  await flushPromises()
  const before = backend.reads.length
  await other.trigger('click')
  await flushPromises()
  expect(backend.reads).toHaveLength(before)
  expect(document.body.textContent).toContain(title)
  expect(document.body.textContent).not.toContain('企业配置 - 甲企业')
  expect(backend.saves).toEqual([])
})

const directActions = ['新增', '恢复', '撤销', '取消模块'] as const
type DirectAction = typeof directActions[number]

/** 从乙企业预览原应用或其子模块，分别在确认前、原次保存准备后引入冲突。 */
async function previewDirectAction(action: DirectAction) {
  const {row, runtime, backend} = await mountEnterpriseWorkspace(action === '撤销' || action === '取消模块' ? 'module' : undefined)
  if (action === '新增') {
    backend.records['enterprise_app_auth'] = []
    backend.assignNewRelationId = 'AUTH-NEW'
  }
  const appKey = buildDataViewKey('Base_AppSystemList', 'default', scenarioId)
  const apps = runtime.resolveView(appKey)!
  const nodes = runtime.resolveView(buildDataViewKey('Base_NavigationInfo', 'default', scenarioId))!
  const model = action === '取消模块' ? 'enterprise_module_auth' : 'enterprise_app_auth'
  const relations = runtime.resolveView(buildDataViewKey(model, 'default', scenarioId))!
  const open = async () => {
    await row.findAll('button').find(button => button.text() === '应用授权')!.trigger('click')
    await flushPromises()
    expect(document.body.textContent).not.toContain('上一次应用授权尚未保存或取消')
    await vi.waitFor(() => expect(document.body.textContent).toContain('甲企业应用'))
  }
  await open()
  if (action === '取消模块') {
    apps.setCurrentRow(apps.rows.find(item => item['rowid'] === 'APP-FIRST')!)
    await vi.waitFor(() => expect(document.body.textContent).toContain('夹具子模块'))
  }
  await clickDialogAction(action === '撤销' ? '撤销' : action === '取消模块' ? '取消授权' : '授权')
  const confirm = () => clickDialogAction(action === '撤销' ? '确定撤销' : '确定')
  const dataSet = relations.dataSet!
  const beforeDispatch = (change: (id: string | number) => void | Promise<void>) => {
    const save = dataSet.saveChanges.bind(dataSet)
    return vi.spyOn(dataSet, 'saveChanges').mockImplementationOnce(async options => {
      const id = options?.views?.[0]?.ids?.[0]
      if (id === undefined) throw Error('原授权提交缺少目标键')
      await change(id)
      return save(options)
    })
  }
  return {runtime, backend, appKey, apps, nodes, relations, dataSet, open, confirm, beforeDispatch}
}

it.each(directActions)('直授预览后收回许可，%s 不派发', async action => {
  const {backend, dataSet, confirm} = await previewDirectAction(action)
  if (action === '新增') backend.denyAdd.add('enterprise_app_auth')
  else if (action === '取消模块') backend.denyDelete.add('enterprise_module_auth')
  else backend.readonlyFields['enterprise_app_auth'] = ['authorized']
  const save = vi.spyOn(dataSet, 'saveChanges')
  await confirm()
  expect(save).not.toHaveBeenCalled()
  expect(backend.saves).toEqual([])
})

it.each([
  ...directActions.flatMap(action => (['目录重键', '无关目录'] as const).map(change => [action, change] as const)),
  ['取消模块', '导航重键'],
] as const)('直授预览后 %s 遇到%s，确认时核目录原键', async (action, change) => {
  const {backend, apps, nodes, dataSet, confirm} = await previewDirectAction(action)
  if (change === '导航重键') nodes.rows.push({rowid: 'CHILD', SysId: 'APP-SECOND', prowid: 'OTHER'})
  else apps.rows.push({rowid: change === '目录重键' ? 'APP-FIRST' : 'OTHER', AppName: '其他应用'})
  const save = vi.spyOn(dataSet, 'saveChanges')
  await confirm()
  const count = change === '无关目录' ? 1 : 0
  expect(save).toHaveBeenCalledTimes(count)
  expect(backend.saves).toHaveLength(count)
})

it.each([
  ...directActions.flatMap(action => (['目录重键', '关系重键', '目标重键', '无关目标'] as const).map(change => [action, change] as const)),
  ['取消模块', '导航重键'],
] as const)('直授首派前 %s 遇到%s，核原关系和目标', async (action, change) => {
  const {backend, apps, nodes, relations, beforeDispatch, confirm} = await previewDirectAction(action)
  const save = beforeDispatch(id => {
    if (change === '目录重键') apps.rows.push({rowid: 'APP-FIRST', AppName: '另一个应用'})
    else if (change === '导航重键') nodes.rows.push({rowid: 'CHILD', SysId: 'APP-SECOND', prowid: 'OTHER'})
    else {
      const extra = {id: change === '关系重键' ? id : 'EXTRA', enterprise_id: 'E-SECOND', authorized: 1}
      relations.rows.push(action === '取消模块'
        ? {...extra, nav_id: change === '目标重键' ? 'CHILD' : 'OTHER', parent_nav_id: 'PARENT'}
        : {...extra, app_id: change === '目标重键' ? 'APP-FIRST' : 'APP-SECOND'})
    }
  })
  await confirm()
  expect(save).toHaveBeenCalledOnce()
  expect(backend.saves).toHaveLength(change === '无关目标' ? 1 : 0)
  expect(relations.hasUnconfirmedSave).toBe(false)
  expect(document.body.textContent).not.toContain('保存结果未知')
})

it.each(directActions)('直授首派前目录换绑，%s 按原草稿恢复后可重开', async action => {
  const {backend, appKey, runtime, open, relations, beforeDispatch, confirm} = await previewDirectAction(action)
  if (action === '撤销') relations.updateEditingValue('AUTH-SECOND', 'description', '用户撤销说明')
  const resolve = runtime.resolveView.bind(runtime)
  const save = beforeDispatch(() => {
    vi.spyOn(runtime, 'resolveView').mockImplementation(key => key === appKey ? resolve(candidateKey) : resolve(key))
  })
  await confirm()
  vi.mocked(runtime.resolveView).mockRestore()
  expect(save).toHaveBeenCalledOnce()
  expect(backend.saves).toEqual([])
  expect(relations.hasUnconfirmedSave).toBe(false)
  if (action === '撤销') {
    expect(relations.getEditingRow('AUTH-SECOND')?.['description']).toBe('用户撤销说明')
    await clickDialogAction('取消')
  }
  expect(relations.dirtyTracking.hasPendingChanges()).toBe(false)
  expect(relations.hasEditingChanges()).toBe(false)
  await clickDialogAction('关闭')
  await open()
  expect(backend.saves).toEqual([])
})

it.each([
  ['新增', '后改说明'], ['恢复', '后改说明'], ['撤销', '后改说明'], ['恢复', '同值替换'],
] as const)('直授首派前 %s 遇到%s，原次不提交也不清理后来草稿', async (action, change) => {
  const {backend, relations, beforeDispatch, confirm} = await previewDirectAction(action)
  const save = beforeDispatch(async id => {
    if (change === '后改说明') relations.updateEditingValue(id, 'description', '后来修改')
    else {
      relations.discardPendingChanges([id])
      await relations.editRowById(id, {authorized: 1})
    }
  })
  await confirm()
  expect(save).toHaveBeenCalledOnce()
  expect(backend.saves).toEqual([])
  expect(relations.hasUnconfirmedSave).toBe(false)
  expect(relations.dirtyTracking.hasPendingChanges() || relations.hasEditingChanges()).toBe(true)
  const target = relations.rows.find(item => item['app_id'] === 'APP-FIRST')!
  const draft = relations.getEditingRow(relations.getPkKey(target)!)
  if (change === '后改说明') expect(draft?.['description']).toBe('后来修改')
  else expect(draft?.['authorized']).toBe(1)
})

it('直授首派后目录重键，未知结果仅按原批次核验', async () => {
  const {backend, apps, relations, dataSet, confirm} = await previewDirectAction('恢复')
  backend.failAfterWrite = true
  await confirm()
  expect(relations.hasUnconfirmedSave).toBe(true)
  const batchId = dataSet.saveJournal.batchId
  apps.rows.push({rowid: 'APP-FIRST', AppName: '另一应用'})
  const before = backend.reads.length
  await clickDialogAction('核验原授权结果')
  expect(backend.reads.slice(before).some(read => read.table === 'enterprise_app_auth'
    && JSON.stringify(read.data).includes('AUTH-SECOND'))).toBe(true)
  expect(dataSet.saveJournal).toMatchObject({batchId, currentRecoverableAction: 'verify-original-receipt',
    views: [{ids: ['AUTH-SECOND'], state: 'unknown'}]})
  expect(backend.saves).toHaveLength(1)
})

it.each(['原目标失效', '候选被换绑', '配置目标被切换', '写配置时切换', '写候选时切换', '写候选时换配置', '操作仍有效'] as const)(
  '读取企业配置期间核对后续目标 %s', async mode => {
    const {row, runtime, backend} = await mountEnterpriseWorkspace()
    const resolve = runtime.resolveView.bind(runtime)
    const list = resolve(buildDataViewKey('Base_Enterprise_Info', 'default', scenarioId))
    const config = resolve(configKey), choices = resolve(candidateKey), other = resolve(eligibilityKey)
    const action = row.findAll('button').find(item => item.text() === '配置')
    if (!list || !config || !choices || !other || !action) throw Error('缺少目标视图或入口')
    const previous = {...other.queryContext}, initial = {...choices.queryContext}
    const start = backend.reads.length
    const writingChoices = mode === '写候选时切换' || mode === '写候选时换配置'
    const triggered = writingChoices ? choices : config
    const event = writingChoices || mode === '写配置时切换' ? 'configChanged' : 'requestStateChanged'
    let changed = false
    const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key =>
      changed && key === candidateKey ? other : resolve(key))
    const change = vi.fn(() => {
      triggered.events.off(event, change)
      if (mode === '原目标失效') list.rows.push({rowid: 'E-SECOND', ShortName: 'OTHER'})
      if (mode === '候选被换绑') changed = true
      if (mode === '配置目标被切换' || mode === '写配置时切换' || mode === '写候选时换配置') {
        config.queryContext = {...config.queryContext, enterpriseId: 'E-FIRST'}
      }
      if (mode === '写候选时切换') choices.queryContext = {...choices.queryContext, enterpriseId: 'E-FIRST'}
    })
    triggered.events.on(event, change)
    const refresh = vi.spyOn(config, 'refresh'), read = vi.spyOn(choices, 'refresh')
    try {
      await action.trigger('click')
      await flushPromises()
      const valid = mode === '操作仍有效'
      expect(change).toHaveBeenCalledOnce()
      if (mode === '写配置时切换') expect(backend.reads).toHaveLength(start)
      expect.soft(refresh).toHaveBeenCalledTimes(mode === '写配置时切换' ? 0 : 1)
      expect.soft(backend.reads.slice(start).filter(item => item.table === 'Base_AppSystemList')).toHaveLength(valid ? 1 : 0)
      expect.soft(read).toHaveBeenCalledTimes(valid ? 1 : 0)
      expect(other.queryContext).toEqual(previous)
      if (!valid && !writingChoices) expect(choices.queryContext).toEqual(initial)
      expect(document.body.textContent).toContain(valid ? '企业配置 - 乙企业' : '企业配置无法打开')
      expect(backend.saves).toEqual([])
    } finally {
      triggered.events.off(event, change)
      read.mockRestore()
      refresh.mockRestore()
      binding.mockRestore()
    }
  },
)

it.each(['原企业冲突', '资格视图换绑', '应用原键变化', '停用条件变化', '候选失效', '正常'] as const)(
  '写入资格查询条件后再核有效范围 %s', async mode => {
    const {runtime, row, backend} = await mountEnterpriseWorkspace()
    const configure = row.findAll('button').find(item => item.text() === '配置')
    if (!configure) throw Error('缺少配置入口')
    await configure.trigger('click')
    await flushPromises()
    const resolve = runtime.resolveView.bind(runtime)
    const config = resolve(configKey), choices = resolve(candidateKey), qualification = resolve(eligibilityKey)
    const list = resolve(buildDataViewKey('Base_Enterprise_Info', 'default', scenarioId))
    if (!config || !choices || !qualification || !list) throw Error('未装配原企业资格视图')
    const member = {field: 'ent_config', path: ['defaultApplicationId']}
    config.updateEditingMember('E-SECOND', {...member, value: 'APP-SECOND'})
    const start = backend.reads.length
    let switched = false
    const binding = vi.spyOn(runtime, 'resolveView').mockImplementation(key =>
      switched && key === eligibilityKey ? choices : resolve(key))
    const read = vi.spyOn(qualification, 'requestRefresh')
    const change = vi.fn(() => {
      qualification.events.off('configChanged', change)
      if (mode === '原企业冲突') list.rows.push({rowid: 'E-SECOND', ShortName: 'OTHER'})
      if (mode === '资格视图换绑') switched = true
      if (mode === '应用原键变化') qualification.queryContext = {...qualification.queryContext, applicationId: 'APP-FIRST'}
      if (mode === '停用条件变化') Object.assign(qualification.queryContext, {stoppedStatus: 'changed'})
      if (mode === '候选失效') choices.queryContext = {...choices.queryContext, enterpriseId: 'E-FIRST'}
    })
    qualification.events.on('configChanged', change)
    try {
      await clickDialogAction('保存配置')
      const valid = mode === '正常'
      expect(change).toHaveBeenCalledOnce()
      expect.soft(backend.reads.slice(start).filter(item => item.table === 'Base_AppSystemList')).toHaveLength(valid ? 1 : 0)
      expect.soft(read).toHaveBeenCalledTimes(valid ? 1 : 0)
      expect.soft(backend.saves).toHaveLength(valid ? 1 : 0)
      if (!valid) {
        const edited = config.getEditingRow('E-SECOND')
        if (!edited) throw Error('丢失乙企业配置草稿')
        expect(config.readFieldMember(edited, member)).toBe('APP-SECOND')
        expect(document.body.textContent).toContain('企业配置 - 乙企业')
      }
    } finally {
      qualification.events.off('configChanged', change)
      read.mockRestore()
      binding.mockRestore()
    }
  },
)
