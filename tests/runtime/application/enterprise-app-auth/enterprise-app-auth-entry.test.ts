import {expect, it, vi} from 'vitest'
import {defineComponent, h, KeepAlive, nextTick, ref} from 'vue'
import {flushPromises} from '@vue/test-utils'
import {open, http, MyPage, ApplyPage, openBusinessHome, replaceLogin} from './enterprise-app-auth-pages.fixture'
import {MY, click, buttons, typeInput} from './enterprise-app-auth.fixture'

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
