import {describe, expect, it, vi} from 'vitest'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {defineComponent, h, KeepAlive, nextTick, ref} from 'vue'
import {flushPromises} from '@vue/test-utils'
import {open, http, MyPage, ReviewPage, ApplyPage, openBusinessHome, replaceLogin, useFeaturePageRuntime} from './enterprise-app-auth-pages.fixture'
import {APPLY, MY, REVIEW, click, buttons, typeInput} from './enterprise-app-auth.fixture'

it.each(['enterprise_app_auth', 'Base_Enterprise_Info'])('审核页收到已换企业的 %s 时不发首读', async table => {
  const original = PageRuntime.prototype.resolveView
  let attached = false
  const switched = vi.fn()
  vi.spyOn(PageRuntime.prototype, 'resolveView').mockImplementation(function(this: PageRuntime, key) {
    const view = original.call(this, key)
    if (!attached && view && key === `${REVIEW}@${table}@default`) {
      attached = true
      const replace = () => {
        if (view.queryContext['entShortName'] !== 'ME') return
        view.events.off('configChanged', replace)
        switched()
        view.queryContext = {...view.queryContext, entShortName: 'OTHER'}
      }
      view.events.on('configChanged', replace)
    }
    return view
  })
  const {wrapper} = await open(ReviewPage, REVIEW)
  expect(switched).toHaveBeenCalledOnce()
  expect.soft(http.reads.map(item => item.table)).toEqual([])
  expect.soft(wrapper.text()).toContain('共有查询参数已变化')
  expect(buttons('审核')).toHaveLength(0)
  expect(http.saves).toHaveLength(0)
})

async function showActiveRequest(surface: '详情' | '回执') {
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
  row['auth_status'] = 'ACTIVE'
  if (surface === '详情') {
    await open(MyPage, MY)
    await click('查看当前结果')
  } else {
    await open(ApplyPage, MY)
    await click('申请')
    http.confirmRequest = () => ({...row})
    await click('提交申请')
  }
  expect(buttons('进入应用')).toHaveLength(1)
  return http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
}

const reads = () => http.reads.filter(item => item.table === 'enterprise_app_auth')

it.each(['详情', '回执'] as const)('%s 已开后撤销原关系，即使另一关系生效也不能从旧入口进入', async surface => {
  const row = await showActiveRequest(surface)
  const before = reads().length
  http.records['enterprise_app_auth']!.push({...row, id: 'NEWER'})
  row['auth_status'] = 'REVOKED'
  await click('进入应用')
  expect(openBusinessHome).not.toHaveBeenCalled()
  expect(reads()).toHaveLength(before + 1)
  expect(JSON.stringify(reads().at(-1)?.data)).toContain('"Name":"recordId","Value":"A1"')
  expect(document.body.textContent).toContain('原申请关系当前未生效')
  expect(buttons('进入应用')).toHaveLength(0)
  const result = () => document.querySelector(surface === '详情' ? '[role="dialog"]' : '.app-auth-submission-result')?.textContent
  expect(result()).not.toContain('已生效')
  if (surface === '详情') {
    await click('关闭')
    await click('查看当前结果')
  } else await click('重新核对关系')
  expect(result()).toContain('已撤销')
  expect(buttons('进入应用')).toHaveLength(0)
  expect(http.saves).toHaveLength(surface === '详情' ? 0 : 1)
})

it.each(['应用改指', '来源变化', '同键异企', '状态不可读', '重复', '换人', '读取失败'])('进入前复核遇到%s不导航', async change => {
  const row = await showActiveRequest('详情')
  if (change === '应用改指') row['app_id'] = 'APP-Y'
  if (change === '来源变化') row['source_ent'] = 'THIRD'
  if (change === '同键异企') row['enterprise_id'] = 'OTHER'
  if (change === '状态不可读') http.hiddenFieldsById['enterprise_app_auth'] = {A1: ['auth_status']}
  if (change === '重复') http.records['enterprise_app_auth']!.push({...row})
  http.beforeDefinitionRead = async table => {
    if (table !== 'enterprise_app_auth') return
    if (change === '换人') replaceLogin()
    if (change === '读取失败') throw Error('暂时无法查证')
  }
  const before = reads().length
  await click('进入应用')
  expect(openBusinessHome).not.toHaveBeenCalled()
  expect(reads()).toHaveLength(before + 1)
  expect(http.saves).toHaveLength(0)
})

it.each(['详情', '回执'] as const)('%s 复核明确失效后撤下旧结论，恢复只重读原关系', async surface => {
  const row = await showActiveRequest(surface)
  const original = row['source_ent']
  const detail = surface === '详情'
  const panel = () => document.querySelector(detail ? '[role="dialog"]' : '.app-auth-submission-result')?.textContent
  expect(panel()).toContain('已生效')
  if (detail) http.hiddenFieldsById['enterprise_app_auth'] = {A1: ['auth_status']}
  else row['source_ent'] = 'THIRD'
  await click('进入应用')
  expect(openBusinessHome).not.toHaveBeenCalled()
  expect(buttons('进入应用')).toHaveLength(0)
  expect(panel()).not.toContain('已生效')
  expect(panel()).toContain('无法核对原申请关系')
  if (!detail) expect(panel()).toContain('已收到保存回执')
  delete http.hiddenFieldsById['enterprise_app_auth']
  row['source_ent'] = original
  if (detail) {
    await click('关闭')
    await click('查看当前结果')
  } else await click('重新核对关系')
  expect(panel()).toContain('已生效')
  expect(buttons('进入应用')).toHaveLength(1)
  expect(http.saves).toHaveLength(detail ? 0 : 1)
})

it('目录加载期间明确拒读原关系，撤下旧入口并保留申请回执', async () => {
  await showActiveRequest('回执')
  const before = reads().length
  const commit = vi.fn()
  openBusinessHome.mockImplementationOnce(async (_router, _appId, source: {verifyRelation: () => Promise<void>}) => {
    const release = http.interceptors.response.use({onResponse: response => {
      Object.assign(response, {data: {Code: 403, Message: '原申请读取被拒绝', Result: null}})
      return response
    }})
    try {await source.verifyRelation()} finally {release()}
    commit()
  })
  await click('进入应用')
  expect(openBusinessHome).toHaveBeenCalledOnce()
  expect(commit).not.toHaveBeenCalled()
  expect(reads()).toHaveLength(before + 2)
  expect(buttons('进入应用')).toHaveLength(0)
  const card = document.querySelector('.app-auth-submission-result')
  expect(card?.textContent).not.toContain('已生效')
  expect(card?.textContent).toContain('已收到保存回执')
  await click('重新核对关系')
  expect(buttons('进入应用')).toHaveLength(1)
  expect(http.saves).toHaveLength(1)
})

it('原关系读取失败后重试仍按原键复核，交由个人业务入口裁决', async () => {
  await showActiveRequest('回执')
  http.beforeDefinitionRead = async () => {throw Error('暂时无法查证')}
  await click('进入应用')
  expect(openBusinessHome).not.toHaveBeenCalled()
  delete http.beforeDefinitionRead
  openBusinessHome.mockRejectedValueOnce(Error('个人业务入口未获准'))
  await click('进入应用')
  expect(openBusinessHome).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'APP-X', {assertSourceCurrent: expect.any(Function), verifyRelation: expect.any(Function)})
  expect(document.body.textContent).toContain('个人业务入口未获准')
  expect(http.saves).toHaveLength(1)
})

it.each(['关系复核', '路由提交'])('申请详情缓存切走再返回，旧%s不能续办', async phase => {
  const visible = ref(true)
  const host = defineComponent({setup: () => () => h(KeepAlive, null, () => visible.value ? h(MyPage) : null)})
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
  row['auth_status'] = 'ACTIVE'
  await open(host, MY)
  await click('查看当前结果')
  let release = () => {}
  const hold = new Promise<void>(resolve => {release = resolve})
  const waiting = vi.fn(() => hold)
  const committed = vi.fn()
  if (phase === '关系复核') http.beforeDefinitionRead = async table => {
    if (table === 'enterprise_app_auth') await waiting()
  }
  openBusinessHome.mockImplementationOnce(async (_router, _appId, {assertSourceCurrent: assertCurrent}: {assertSourceCurrent: () => void}) => {
    if (phase === '路由提交') await waiting()
    assertCurrent()
    committed()
    throw Error('旧页面的业务入口错误')
  })
  buttons('进入应用')[0]!.click()
  try {
    await vi.waitFor(() => expect(waiting).toHaveBeenCalledOnce())
    visible.value = false
    await nextTick()
    visible.value = true
    await nextTick()
  } finally { release() }
  await flushPromises()
  expect(committed).not.toHaveBeenCalled()
  expect(openBusinessHome).toHaveBeenCalledTimes(phase === '关系复核' ? 0 : 1)
  expect(document.body.textContent).not.toContain('旧页面的业务入口错误')
  row['auth_status'] = 'INITIALIZING'
  await click('进入应用')
  expect(document.body.textContent).toContain('原申请关系当前未生效')
  expect(openBusinessHome).toHaveBeenCalledTimes(phase === '关系复核' ? 0 : 1)
  expect(http.saves).toHaveLength(0)
})

it('重新登录按键打开同一应用的已撤销与有效关系，只有有效关系能发起导航', async () => {
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
  row['auth_status'] = 'ACTIVE'
  const original = await open(MyPage, MY)
  await click('查看当前结果')
  expect(buttons('进入应用')).toHaveLength(1)
  http.records['enterprise_app_auth']!.push({...row, id: 'NEWER'})
  row['auth_status'] = 'REVOKED'
  original.wrapper.unmount()
  replaceLogin()
  for (const key of ['A1', 'NEWER']) {
    const page = await open(MyPage, MY)
    await typeInput('输入申请关系键', key)
    await click('查询')
    expect(page.rows(`${MY}@enterprise_app_auth@default`)).toEqual([key])
    await click('查看当前结果')
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(key === 'A1' ? '已撤销' : '已生效')
    expect(buttons('进入应用')).toHaveLength(key === 'A1' ? 0 : 1)
    if (key === 'NEWER') await click('进入应用')
    page.wrapper.unmount()
  }
  expect(openBusinessHome).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'APP-X', {assertSourceCurrent: expect.any(Function), verifyRelation: expect.any(Function)})
  expect(http.saves).toHaveLength(0)
})

it.each(['撤销', '读取失败', '仍有效'])('目录加载期间%s，应用会话提交前再次按原申请键核对', async mode => {
  const row = await showActiveRequest('详情')
  const before = reads().length
  const commit = vi.fn()
  openBusinessHome.mockImplementationOnce(async (_router, _appId, source: {verifyRelation: () => Promise<void>}) => {
    if (mode === '撤销') row['auth_status'] = 'REVOKED'
    if (mode === '读取失败') http.beforeDefinitionRead = async () => {throw Error('原关系读取失败')}
    await source.verifyRelation()
    commit()
  })
  await click('进入应用')
  expect(reads()).toHaveLength(before + 2)
  for (const request of reads().slice(before)) expect(JSON.stringify(request.data)).toContain('"Name":"recordId","Value":"A1"')
  expect(commit).toHaveBeenCalledTimes(mode === '仍有效' ? 1 : 0)
  expect(buttons('进入应用')).toHaveLength(mode === '撤销' ? 0 : 1)
  expect(http.saves).toHaveLength(0)
})

it.each(['独立', '内嵌'])('%s申请首次回读后，原键跟踪初始化失败、字段收回及生效，不重新申请', async surface => {
  const embedded = surface === '内嵌'
  const {wrapper} = await open(embedded ? MyPage : ApplyPage, MY)
  if (embedded) await click('申请应用授权')
  await click('申请')
  http.confirmRequest = () => ({id: 'INIT-1', enterprise_id: 'E-ME', ent_shortname: 'ME', app_id: 'APP-X',
    source_ent: 'OTHER', request_type: 'REQUEST', auth_status: 'INITIALIZING', operator: null})
  await click('提交申请')
  const card = () => wrapper.get('.app-auth-submission-result').text()
  expect(card()).toContain('初始化中')
  expect(card()).not.toContain('进入应用')
  expect(card()).toContain('重新核对关系')
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'INIT-1')!
  http.records['enterprise_app_auth']!.push({...row, id: 'INIT-2', auth_status: 'ACTIVE'})
  Object.assign(row, {auth_status: 'FAILED', init_error: '初始化样本超时'})
  await click('重新核对关系')
  expect(card()).toContain('初始化失败')
  expect(card()).toContain('初始化样本超时')
  expect(card()).not.toContain('进入应用')
  http.hiddenFieldsById['enterprise_app_auth'] = {'INIT-1': ['init_error']}
  await click('重新核对关系')
  expect(card()).toContain('初始化失败')
  expect(card()).not.toContain('初始化样本超时')
  delete http.hiddenFieldsById['enterprise_app_auth']
  row['auth_status'] = 'ACTIVE'
  await click('重新核对关系')
  expect(card()).toContain('已生效')
  expect(card()).toContain('进入应用')
  expect(card()).not.toContain('初始化样本超时')
  expect(reads().filter(item => JSON.stringify(item.data).includes('"Name":"recordId","Value":"INIT-1"'))).toHaveLength(4)
  expect(http.saves).toHaveLength(1)
})

it.each(['改指', '字段收回'])('初始化后同键申请来源%s，不展示替代状态或开放入口', async mode => {
  const {wrapper} = await open(ApplyPage, MY)
  await click('申请')
  http.confirmRequest = () => ({id: 'INIT-X', enterprise_id: 'E-ME', ent_shortname: 'ME', app_id: 'APP-X',
    source_ent: 'OTHER', request_type: 'REQUEST', auth_status: 'INITIALIZING', operator: null})
  await click('提交申请')
  const card = () => wrapper.get('.app-auth-submission-result').text()
  expect(card()).toContain('初始化中')
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'INIT-X')!
  row['auth_status'] = 'ACTIVE'
  if (mode === '改指') row['source_ent'] = 'THIRD'
  else http.hiddenFieldsById['enterprise_app_auth'] = {'INIT-X':['source_ent']}
  await click('重新核对关系')
  expect(card()).not.toContain('已生效')
  expect(buttons('进入应用')).toHaveLength(0)
  expect(card()).toContain('重新核对关系')
  row['source_ent'] = 'OTHER'
  delete http.hiddenFieldsById['enterprise_app_auth']
  await click('重新核对关系')
  expect(card()).toContain('已生效')
  expect(buttons('进入应用')).toHaveLength(1)
  expect(http.saves).toHaveLength(1)
})

it('回执视图同键换源后旧入口不得发起核验，重新核对原关系后恢复', async () => {
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
  const {runtime} = await open(ApplyPage, MY)
  await click('申请')
  http.confirmRequest = () => ({...row, auth_status: 'ACTIVE'})
  await click('提交申请')
  const button = buttons('进入应用')[0]!
  const view = runtime().resolveView(`${MY}@enterprise_app_auth@bySubmittedId`)!
  const record = http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
  const source = record['source_ent']
  record['source_ent'] = 'THIRD'
  expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
  view.setCurrentRow(view.rows[0]!)
  expect(view.currentRow?.['source_ent']).toBe('THIRD')
  await nextTick()
  const before = reads().length
  button.click()
  await flushPromises()
  expect(reads()).toHaveLength(before)
  expect(openBusinessHome).not.toHaveBeenCalled()
  record['source_ent'] = source
  await click('重新核对关系')
  openBusinessHome.mockRejectedValueOnce(Error('个人业务入口未获准'))
  await click('进入应用')
  expect(openBusinessHome).toHaveBeenCalledTimes(1)
  expect(http.saves).toHaveLength(1)
})

it.each([
  ['详情', '点击前'], ['回执', '点击前'], ['详情', '目录加载期间'], ['回执', '目录加载期间'],
])('%s 在%s换绑后旧入口不再读取或提交导航', async (surface, phase) => {
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
  row['auth_status'] = 'ACTIVE'
  const detail = surface === '详情'
  const {runtime} = await open(detail ? MyPage : ApplyPage, MY)
  if (detail) await click('查看当前结果')
  else {
    await click('申请')
    http.confirmRequest = () => ({...row})
    await click('提交申请')
  }
  const page = runtime()
  const key = `${MY}@enterprise_app_auth@${detail ? 'byId' : 'bySubmittedId'}`
  const resolve = page.resolveView.bind(page)
  const other = resolve(`${MY}@enterprise_app_auth@default`)!
  expect(other).toBeDefined()
  const before = reads().length
  let changed = phase === '点击前'
  const binding = vi.spyOn(page, 'resolveView').mockImplementation(name => changed && name === key ? other : resolve(name))
  const commit = vi.fn()
  openBusinessHome.mockImplementationOnce(async (_router, _appId, source: {verifyRelation: () => Promise<void>}) => {
    changed = true
    await source.verifyRelation()
    commit()
  })
  try {await click('进入应用')} finally {binding.mockRestore()}
  expect(commit).not.toHaveBeenCalled()
  expect(openBusinessHome).toHaveBeenCalledTimes(phase === '点击前' ? 0 : 1)
  expect(reads()).toHaveLength(before + (phase === '点击前' ? 0 : 1))
  expect(buttons('进入应用')).toHaveLength(0)
  expect(http.saves).toHaveLength(detail ? 0 : 1)
})

describe('功能页运行实例的伙伴空间', () => {
  const probe = (options: Partial<Parameters<typeof useFeaturePageRuntime>[0]>) => defineComponent({setup() {
    const state = useFeaturePageRuntime({scenarioId: MY, modelName: 'enterprise_app_auth', componentType: 'probe', title: '探针',
      queryContext: () => ({enterpriseId: 'E-ME', entShortName: 'ME'}), ...options})
    return () => h('p', state.error.value || (state.ready.value ? 'ready' : ''))
  }})

  it.each([[[MY]], [[APPLY, APPLY]], [['']]])('拒绝与主空间相同、重复或空的伙伴空间 %j', async peers => {
    await open(probe({peerScenarioIds: peers}), MY)
    expect(document.body.textContent).toContain('探针伙伴数据空间身份无效或重复')
    expect(reads()).toHaveLength(0)
  })

  it('选项视图缺失时入口失败，不提供运行实例', async () => {
    await open(probe({peerScenarioIds: [APPLY], optionViews: [`${APPLY}@Base_Enterprise_Info@missing`]}), MY)
    expect(document.body.textContent).toContain(`探针缺少正式选项视图 ${APPLY}@Base_Enterprise_Info@missing`)
  })
})

it.each(['独立', '内嵌'])('%s申请回读拒绝记录只展示原键本次可见的记录备注', async surface => {
  const embedded = surface === '内嵌'
  const {wrapper} = await open(embedded ? MyPage : ApplyPage, MY)
  if (embedded) await click('申请应用授权')
  await click('申请')
  http.confirmRequest = () => ({id: 'NOTE-1', enterprise_id: 'E-ME', ent_shortname: 'ME', app_id: 'APP-X',
    source_ent: 'OTHER', request_type: 'REQUEST', auth_status: 'PENDING', operator: null})
  await click('提交申请')
  const card = () => wrapper.get('.app-auth-submission-result').text()
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'NOTE-1')!
  Object.assign(row, {auth_status: 'REJECTED', review_comment: '需补齐材料'})
  http.records['enterprise_app_auth']!.push({...row, id: 'NOTE-2', review_comment: '其他记录'})
  await click('重新核对关系')
  expect(card()).toContain('已拒绝')
  expect(card()).toContain('记录备注')
  expect(card()).toContain('需补齐材料')
  expect(card()).not.toContain('其他记录')
  http.hiddenFieldsById['enterprise_app_auth'] = {'NOTE-1': ['review_comment']}
  await click('重新核对关系')
  expect(card()).not.toContain('记录备注')
  expect(card()).not.toContain('需补齐材料')
  delete http.hiddenFieldsById['enterprise_app_auth']
  row['auth_status'] = 'PENDING'
  await click('重新核对关系')
  expect(card()).not.toContain('需补齐材料')
  expect(http.saves).toHaveLength(1)
})

it.each(['详情', '回执'])('%s 查询条件改变后立即撤下旧入口，重读原键接受撤销', async surface => {
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
  row['auth_status'] = 'ACTIVE'
  const detail = surface === '详情'
  const {runtime} = await open(detail ? MyPage : ApplyPage, MY)
  if (detail) await click('查看当前结果')
  else {
    await click('申请')
    http.confirmRequest = () => ({...row})
    await click('提交申请')
  }
  const view = runtime().resolveView(`${MY}@enterprise_app_auth@${detail ? 'byId' : 'bySubmittedId'}`)!
  const button = buttons('进入应用')[0]!
  expect(button).toBeDefined()
  const before = reads().length
  view.filterExpression = {field: 'id', operator: 'eq', value: 'A2'}
  await nextTick()
  expect(buttons('进入应用')).toHaveLength(0)
  expect(document.body.textContent).toContain('原申请读取已失效')
  button.click()
  await flushPromises()
  expect(reads()).toHaveLength(before)
  expect(openBusinessHome).not.toHaveBeenCalled()
  view.filterExpression = undefined
  http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!['auth_status'] = 'REVOKED'
  if (detail) {
    await click('关闭')
    await click('查看当前结果')
  } else await click('重新核对关系')
  const result = document.querySelector(detail ? '[role="dialog"]' : '.app-auth-submission-result')
  expect(result?.textContent).toContain('已撤销')
  expect(buttons('进入应用')).toHaveLength(0)
  expect(http.saves).toHaveLength(detail ? 0 : 1)
})
