import {expect, it, vi} from 'vitest'
import {open, http, ReviewPage, MyPage, bindRequestScope, login, confirmBox} from './enterprise-app-auth-pages.fixture'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {api, MY, REVIEW, buttons, click, settle, typeInput} from './enterprise-app-auth.fixture'

it.each(['取消申请', '重新申请'].flatMap(action =>
  ['auth_status', 'operator', 'requested_at', 'review_comment', '备注收回'].map(change => ({action, change}))),
)('$action 确认后原关系的 $change 变化应在暂存前拒绝，刷新后重新确认只提交一次', async ({action, change}) => {
  const {runtime} = await open(MyPage, MY)
  const id = action === '取消申请' ? 'A1' : 'A2'
  const view = runtime().resolveView(`${MY}@enterprise_app_auth@default`)!
  const original = http.records['enterprise_app_auth']!.find(row => row['id'] === id)!
  const save = vi.spyOn(view.dataSet!, 'saveRecord')
  const before = http.reads.length
  confirmBox.mockImplementationOnce(async () => {
    if (change === 'auth_status' || change === 'operator') http.readonlyFields['enterprise_app_auth'] = [change]
    if (change === 'requested_at') original['requested_at'] = '2026-11-01 10:00:00.1'
    if (change === 'review_comment') original['review_comment'] = '另一轮申请'
    if (change === '备注收回') http.hiddenFieldsById['enterprise_app_auth'] = {[id]: ['review_comment']}
    return 'confirm'
  })
  await click(action)
  expect(confirmBox).toHaveBeenCalledOnce()
  const latest = http.reads.slice(before).filter(read => read.table === 'enterprise_app_auth')
  expect(JSON.stringify(latest[0]?.data)).toContain(`"Name":"recordId","Value":"${id}"`)
  expect(save).not.toHaveBeenCalled()
  expect(http.saves).toHaveLength(0)
  expect(view.hasEditingChanges(id)).toBe(false)
  expect(view.dirtyTracking.hasPendingChanges(id)).toBe(false)
  expect(view.hasUnconfirmedSave).toBe(false)
  expect(document.body.textContent).toContain('请刷新申请列表后重新确认')
  delete http.readonlyFields['enterprise_app_auth']
  delete http.hiddenFieldsById['enterprise_app_auth']
  await click('查询')
  await click(action)
  await vi.waitFor(() => expect(http.saves).toHaveLength(1))
  expect(confirmBox).toHaveBeenCalledTimes(2)
  expect(save).toHaveBeenCalledOnce()
  expect(http.saves[0]?.changed).toEqual([expect.objectContaining({
    id, operator: 'U1', auth_status: action === '取消申请' ? 'CANCELLED' : 'PENDING',
  })])
})

it.each([
  ['不通过', 'review_comment', '后来改写的意见'],
  ['不通过', 'auth_status', 'INITIALIZING'],
  ['不通过', 'operator', 'U2'],
  ['通过', 'review_comment', '额外意见'],
  ['取消申请', 'auth_status', 'ACTIVE'],
  ['取消申请', 'operator', 'U2'],
  ['取消申请', 'review_comment', '额外修改'],
  ['重新申请', 'auth_status', 'CANCELLED'],
])('%s 保存前 %s 被改写时不提交替代操作', async (action, field, value) => {
  const review = action === '不通过' || action === '通过'
  const {runtime} = await open(review ? ReviewPage : MyPage, review ? REVIEW : MY)
  if (review) {
    await click('审核')
    if (action === '不通过') await typeInput('可选，拒绝时将写入审批意见', '原拒绝意见')
  }
  const view = runtime().resolveView(review ? `${REVIEW}@enterprise_app_auth@audit` : `${MY}@enterprise_app_auth@default`)
  const dataSet = view?.dataSet
  if (!view || !dataSet) throw Error('缺少原申请关系视图')
  const save = dataSet.saveRecord.bind(dataSet)
  const dispatch = vi.spyOn(dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
    view.updateEditingValue(args[1], field, value)
    return save(...args)
  })
  await click(action)
  expect(dispatch).toHaveBeenCalledOnce()
  expect(http.saves).toHaveLength(0)
  expect(view.hasUnconfirmedSave).toBe(false)
  expect(document.body.textContent).not.toContain('已收到「')
  if (action === '不通过' && field === 'review_comment') {
    expect(view.getEditingRow('R1')?.['review_comment']).toBe(value)
    expect(document.body.textContent).toContain('原申请的办理内容已变化')
    await click('取消')
    await click('审核')
    await typeInput('可选，拒绝时将写入审批意见', value)
    await click('不通过')
    expect(http.saves, document.querySelector('[role="dialog"]')?.textContent ?? '').toHaveLength(1)
    expect(http.saves[0]?.changed).toEqual([expect.objectContaining({id: 'R1', review_comment: value, auth_status: 'REJECTED'})])
  }
})

// 夹具指定第一笔被拒绝，检验两个页面各自消费回执。服务端的竞争裁决须单独验收。
it.each([
  ['通过', '不通过', 'REJECTED', false],
  ['通过', '不通过', 'REJECTED', true],
  ['不通过', '通过', 'APPROVED', false],
] as const)('同一申请并发办理，%s 被拒绝时只由 %s 页面接纳回执，状态 %s，隐藏意见 %s', async (first, second, status, hidden) => {
  bindRequestScope()
  const losing = await open(ReviewPage, REVIEW)
  await click('审核')
  if (first === '不通过') await typeInput('可选，拒绝时将写入审批意见', '落败方意见')
  // 两个页面各自持有执行方，避免同一执行方按资源串行调度而掩盖竞争。
  api.state.runtime = new DataSpaceRuntimeApi({http, readScope: api.service.readRequestScope})
  const winning = await open(ReviewPage, REVIEW)
  await click('审核', 1)
  if (second === '不通过') {
    const input = document.querySelectorAll<HTMLTextAreaElement>('[placeholder="可选，拒绝时将写入审批意见"]')[1]
    if (!input) throw Error('缺少第二方意见框')
    input.value = '有效拒绝意见'
    input.dispatchEvent(new Event('input'))
    await settle()
  }
  const key = `${REVIEW}@enterprise_app_auth@audit`
  const left = losing.runtime().resolveView(key)
  const right = winning.runtime().resolveView(key)
  if (!left?.dataSet || !right?.dataSet) throw Error('缺少独立审核视图')
  expect(left.dataSet).not.toBe(right.dataSet)
  for (const view of [left, right]) expect(view.currentRow?.['id']).toBe('R1')
  const other = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R2')
  if (!other) throw Error('缺少同企业同应用的另一笔申请')
  const unchanged = {...other}
  const firstSave = vi.spyOn(left.dataSet, 'saveRecord')
  const secondSave = vi.spyOn(right.dataSet, 'saveRecord')
  let release = () => {}
  const held = new Promise<void>(resolve => {release = resolve})
  const arrived = vi.fn(() => held)
  http.beforeDeclinedWrite = arrived
  const submit = buttons(first)[0]
  const competing = buttons(second)[1]
  if (!submit || !competing) throw Error('缺少两个审核入口')
  try {
    submit.click()
    submit.click()
    await vi.waitFor(() => expect(arrived).toHaveBeenCalledOnce())
    competing.click()
    await vi.waitFor(() => expect(winning.wrapper.get('.app-auth-submission-result').text()).toContain(`已收到「${second}」的保存回执`))
    release()
    await vi.waitFor(() => expect(document.body.textContent).toContain('保存失败'))
    await settle()
    expect(losing.wrapper.find('.app-auth-submission-result').exists()).toBe(false)
    expect(left.hasUnconfirmedSave).toBe(false)
    expect(document.body.textContent).toContain('请关闭窗口后重新审核')
    for (const label of ['通过', '不通过']) {
      const action = buttons(label)[0]
      expect(action?.disabled).toBe(true)
      action?.click()
    }
    await click('取消')
    expect(losing.rows(`${REVIEW}@enterprise_app_auth@default`)).not.toContain('R1')
    expect(firstSave).toHaveBeenCalledOnce()
    expect(secondSave).toHaveBeenCalledOnce()
    expect(http.saves).toHaveLength(1)
    expect(http.saves[0]?.changed).toEqual([expect.objectContaining({id: 'R1', auth_status: status})])
    expect(other).toEqual(unchanged)
  } finally {release()}
  losing.wrapper.unmount()
  winning.wrapper.unmount()
  login(false)
  if (hidden) http.hiddenFieldsById['enterprise_app_auth'] = {R1: ['review_comment']}
  const applicant = await open(MyPage, MY)
  await typeInput('输入申请关系键', 'R1')
  await click('查询')
  expect(applicant.rows(`${MY}@enterprise_app_auth@default`)).toEqual(['R1'])
  await click('查看当前结果')
  const detail = document.querySelector('[role="dialog"]')?.textContent ?? ''
  expect(detail).toContain('R1')
  expect(detail).toContain(status === 'REJECTED' ? '已拒绝' : '初始化中')
  expect(detail).not.toContain('落败方意见')
  expect(detail.includes('有效拒绝意见')).toBe(status === 'REJECTED' && !hidden)
  expect(http.saves).toHaveLength(1)
  expect(other).toEqual(unchanged)
})

it.each([
  ['通过', '同键'], ['不通过', '同键'], ['通过', '列表'], ['不通过', '列表'], ['通过', '审核'], ['不通过', '审核'],
])('%s 前待审列表同键或视图换绑时不派发原决定：%s', async (action, change) => {
  const {runtime} = await open(ReviewPage, REVIEW)
  const page = runtime()
  const listKey = `${REVIEW}@enterprise_app_auth@default`
  const auditKey = `${REVIEW}@enterprise_app_auth@audit`
  const list = page.resolveView(listKey)!
  const audit = page.resolveView(auditKey)!
  const ds = audit.dataSet!
  await click('审核')
  const save = ds.saveRecord.bind(ds)
  const dispatch = vi.spyOn(ds, 'saveRecord').mockImplementationOnce(async (...args) => {
    const resolve = page.resolveView.bind(page)
    const binding = vi.spyOn(page, 'resolveView').mockImplementation(key => {
      if (change === '审核' && key === auditKey) return list
      if (change === '列表' && key === listKey) return audit
      return resolve(key)
    })
    if (change === '同键') list.rows.push({...list.rows.find(row => row['id'] === 'R1'), enterprise_id: 'THIRD'})
    try {return await save(...args)} finally {binding.mockRestore()}
  })
  await click(action)
  expect(dispatch).toHaveBeenCalledOnce()
  expect(http.saves).toHaveLength(0)
  expect(audit.hasUnconfirmedSave).toBe(false)
  expect(document.body.textContent).toContain('原审核记录已变化')
})

it.each([
  ['通过', 'requested_at', '2026-11-01 10:00:00.9'],
  ['不通过', 'requested_at', '2026-11-01 10:00:00.9'],
  ['通过', 'review_comment', '另一轮申请'],
  ['不通过', 'review_comment', '另一轮申请'],
] as const)('审核详情隐藏后复核可见值冲突不派发 %s %s', async (label, field, value) => {
  await open(ReviewPage, REVIEW)
  http.hiddenFieldsById['enterprise_app_auth'] = {R1: [field]}
  await click('审核')
  expect(buttons(label).filter(button => !button.disabled)).toHaveLength(1)
  const row = http.records['enterprise_app_auth']?.find(item => item['id'] === 'R1')
  if (!row) throw Error('缺少原申请')
  delete http.hiddenFieldsById['enterprise_app_auth']
  row[field] = value
  await click(label)
  expect.soft(http.saves).toHaveLength(0)
  expect.soft(http.reads.filter(read => JSON.stringify(read.data).includes('"Name":"decisionRecordId"'))).toHaveLength(0)
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('原待审关系复核失败')
  expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain(value)
  await click('取消')
  await click('审核')
  expect(buttons(label).filter(button => !button.disabled)).toHaveLength(1)
})

it.each(['requested_at', 'review_comment'] as const)('复核重新可见且原值一致时只派发一次 %s', async field => {
  await open(ReviewPage, REVIEW)
  http.hiddenFieldsById['enterprise_app_auth'] = {R1: [field]}
  await click('审核')
  delete http.hiddenFieldsById['enterprise_app_auth']
  await click('通过')
  expect(http.saves).toHaveLength(1)
  expect(http.saves[0]?.changed).toEqual([expect.objectContaining({id: 'R1', auth_status: 'APPROVED'})])
})
