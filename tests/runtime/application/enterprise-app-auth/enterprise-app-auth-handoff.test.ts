import {expect, it} from 'vitest'
import {open, http, MyPage, ReviewPage, bindRequestScope, login} from './enterprise-app-auth-pages.fixture'
import {click, MY, typeInput, REVIEW} from './enterprise-app-auth.fixture'

const decisionReads = () => http.reads.filter(read => read.table === 'enterprise_app_auth')
  .map(read => JSON.stringify(read.data)).filter(query => query.includes('"Name":"decisionRecordId"'))

it('同企同应用两笔申请分别通过和拒绝，申请人逆序按原键独立重开', async () => {
  const first = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')
  if (!first) throw Error('缺少待审申请')
  http.records['enterprise_app_auth']?.push({...first, id: 'R4', review_comment: '第二笔申请'})
  bindRequestScope()
  const reviewer = await open(ReviewPage, REVIEW)
  await click('审核')
  await click('通过')
  expect(reviewer.wrapper.get('.app-auth-submission-result').text()).toContain('初始化中')
  expect(decisionReads().at(-1)).toContain('"Name":"decisionRecordId","Value":"R1"')
  await click('审核')
  await typeInput('可选，拒绝时将写入审批意见', '第二笔暂不开放')
  await click('不通过')
  expect(reviewer.wrapper.get('.app-auth-submission-result').text()).toContain('已拒绝')
  expect(decisionReads().at(-1)).toContain('"Name":"decisionRecordId","Value":"R4"')
  expect(http.saves.map(save => save.changed)).toEqual([
    [expect.objectContaining({id: 'R1', auth_status: 'INITIALIZING'})],
    [expect.objectContaining({id: 'R4', auth_status: 'REJECTED', review_comment: '第二笔暂不开放'})],
  ])
  reviewer.wrapper.unmount()
  login(false)
  for (const [key, expected, excluded] of [
    ['R4', ['已拒绝', '第二笔暂不开放'], ['初始化中', '请批准']],
    ['R1', ['初始化中'], ['已拒绝', '第二笔暂不开放']],
  ] as const) {
    const applicant = await open(MyPage, MY)
    await typeInput('输入申请关系键', key)
    await click('查询')
    expect(applicant.rows(`${MY}@enterprise_app_auth@default`)).toEqual([key])
    await click('查看当前结果')
    const filters = Object.entries({id: key, enterprise_id: 'E-OTHER', ent_shortname: 'OTHER', request_type: 'REQUEST'})
      .map(([Field, Value]) => expect.objectContaining({Field, Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value}}))
    const query = http.reads.filter(read => read.table === 'enterprise_app_auth').at(-1)?.data
    expect(query).toMatchObject({Table: [{Filter: {Type: 'and', Filters: expect.arrayContaining(filters)}}], PageParam: {index: 1, size: 2}})
    expect(JSON.stringify(query)).not.toContain('"Value":"PENDING"')
    const detail = document.querySelector('[role="dialog"]')?.textContent ?? ''
    for (const text of [key, ...expected]) expect(detail).toContain(text)
    for (const text of excluded) expect(detail).not.toContain(text)
    applicant.wrapper.unmount()
  }
  expect(http.saves).toHaveLength(2)
})

it.each(['隐藏', '缺失', '空白', '带空格'] as const)('按原键重开遇到状态%s时不将备注当作决定', async mode => {
  await open(MyPage, MY)
  const row = http.records['enterprise_app_auth']?.find(item => item['id'] === 'A1')
  if (!row) throw Error('缺少申请样本')
  row['review_comment'] = '旧决定备注'
  if (mode === '隐藏') http.hiddenFieldsById['enterprise_app_auth'] = {A1: ['auth_status']}
  else if (mode === '缺失') delete row['auth_status']
  else row['auth_status'] = mode === '空白' ? '   ' : ' ACTIVE '
  await click('查看当前结果')
  const detail = document.querySelector('[role="dialog"]')?.textContent ?? ''
  expect(detail).toContain('未取得可读的当前关系状态')
  for (const text of ['旧决定备注', '待审批', '已生效', '进入应用']) expect(detail).not.toContain(text)
  expect(http.saves).toHaveLength(0)
})

it.each(['改写', '不可读', '重新申请', '取消'] as const)('拒绝后按原键核对本次意见，%s后只补读', async mode => {
  const {wrapper} = await open(ReviewPage, REVIEW)
  await click('审核')
  await typeInput('可选，拒绝时将写入审批意见', '本次拒绝说明')
  const row = http.records['enterprise_app_auth']?.find(item => item['id'] === 'R1')
  if (!row) throw Error('缺少原申请')
  http.beforeDefinitionRead = async table => {
    if (table !== 'enterprise_app_auth' || !decisionReads().length) return
    const saved = http.records[table]?.find(item => item['id'] === 'R1')
    if (!saved) throw Error('缺少原决定')
    if (mode === '不可读') http.hiddenFieldsById[table] = {R1: ['review_comment']}
    else if (mode === '改写') saved['review_comment'] = '另一轮的备注'
    else saved['auth_status'] = mode === '取消' ? 'CANCELLED' : 'PENDING'
  }
  await click('不通过')
  const result = () => wrapper.get('.app-auth-submission-result').text()
  expect(result()).toContain('已收到「不通过」的保存回执')
  expect(result()).toContain('未能核对本次拒绝意见')
  expect(result()).not.toContain('本次拒绝说明')
  expect(result()).not.toContain('另一轮的备注')
  expect(decisionReads().at(-1)).toContain('"Name":"review_comment"')
  delete http.beforeDefinitionRead
  delete http.hiddenFieldsById['enterprise_app_auth']
  http.records['enterprise_app_auth'] = [{...row, auth_status: 'REJECTED', review_comment: '本次拒绝说明'}]
  await click('重新核对关系')
  expect(result()).toContain('当前拒绝意见与本次提交一致')
  expect(result()).not.toContain('未能核对本次拒绝意见')
  expect(http.saves).toHaveLength(1)
})

it('同一申请取消再重申，由来源企业拒绝后按原键重开，另一笔有效关系保持不变', async () => {
  const relation = (id: string) => http.records['enterprise_app_auth']?.find(row => row['id'] === id)
  const other = {...relation('R2')}
  expect(other).toMatchObject({auth_status: 'ACTIVE', app_id: 'APP-M'})
  bindRequestScope()
  login(false)
  const applicant = await open(MyPage, MY)
  await typeInput('输入申请关系键', 'R1')
  await click('查询')
  for (const [action, label, state] of [['取消申请', '已取消', 'CANCELLED'], ['重新申请', '待审批', 'PENDING']] as const) {
    expect(applicant.rows(`${MY}@enterprise_app_auth@default`)).toEqual(['R1'])
    await click(action)
    const card = applicant.wrapper.get('.app-auth-submission-result').text()
    expect(card).toContain(`已收到「${action}」的保存回执`)
    expect(card).toContain(label)
    expect(card).toContain('R1')
    expect(relation('R1')).toMatchObject({auth_status: state, operator: 'U-APPLICANT', review_comment: '请批准'})
    expect(relation('R2')).toEqual(other)
  }
  applicant.wrapper.unmount()
  login(true)
  const reviewer = await open(ReviewPage, REVIEW)
  await click('审核')
  await typeInput('可选，拒绝时将写入审批意见', '重申后资料仍缺失')
  await click('不通过')
  expect(reviewer.wrapper.get('.app-auth-submission-result').text()).toContain('当前拒绝意见与本次提交一致')
  reviewer.wrapper.unmount()
  login(false)
  const reopened = await open(MyPage, MY)
  await typeInput('输入申请关系键', 'R1')
  await click('查询')
  expect(reopened.rows(`${MY}@enterprise_app_auth@default`)).toEqual(['R1'])
  await click('查看当前结果')
  const detail = document.querySelector('[role="dialog"]')?.textContent ?? ''
  for (const text of ['R1', '已拒绝', '重申后资料仍缺失']) expect(detail).toContain(text)
  for (const text of ['请批准', '已生效', '进入应用']) expect(detail).not.toContain(text)
  expect(http.saves.map(save => save.changed)).toEqual([
    [expect.objectContaining({id: 'R1', auth_status: 'CANCELLED', operator: 'U-APPLICANT'})],
    [expect.objectContaining({id: 'R1', auth_status: 'PENDING'})],
    [expect.objectContaining({id: 'R1', auth_status: 'REJECTED', operator: 'U1', review_comment: '重申后资料仍缺失'})],
  ])
  expect(relation('R2')).toEqual(other)
})

it('审核回执视图刷新为同键新申请时立即撤下原决定核对结论', async () => {
  const {wrapper, runtime} = await open(ReviewPage, REVIEW)
  await click('审核')
  await typeInput('可选，拒绝时将写入审批意见', '本次拒绝说明')
  await click('不通过')
  const result = () => wrapper.get('.app-auth-submission-result').text()
  expect(result()).toContain('当前拒绝意见与本次提交一致')
  const view = runtime().resolveView(`${REVIEW}@enterprise_app_auth@byDecisionId`)!
  const record = http.records['enterprise_app_auth']!.find(item => item['id'] === 'R1')!
  record['auth_status'] = 'PENDING'
  expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
  await wrapper.vm.$nextTick()
  expect(result()).not.toContain('当前拒绝意见与本次提交一致')
  expect(result()).toContain('已收到「不通过」的保存回执')
  await click('重新核对关系')
  expect(result()).toContain('未能核对本次拒绝意见')
  expect(result()).toContain('待审批')
  expect(http.saves).toHaveLength(1)
})

it.each(['REVOKED', 'PENDING'])('申请方详情同键刷新为 %s 后撤下原入口，重开按新状态展示', async status => {
  const row = http.records['enterprise_app_auth']!.find(item => item['id'] === 'A1')!
  row['auth_status'] = 'ACTIVE'
  const {wrapper, runtime} = await open(MyPage, MY)
  await click('查看当前结果')
  const text = () => document.querySelector('[role="dialog"]')?.textContent ?? ''
  expect(text()).toContain('进入应用')
  const view = runtime().resolveView(`${MY}@enterprise_app_auth@byId`)!
  row['auth_status'] = status
  expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
  await wrapper.vm.$nextTick()
  expect(text()).not.toContain('进入应用')
  expect(text()).not.toContain('已生效')
  expect(text()).toContain('原申请读取已失效')
  await click('关闭')
  await click('查看当前结果')
  expect(text()).toContain(status === 'PENDING' ? '待审批' : '已撤销')
  expect(text()).not.toContain('进入应用')
  expect(http.saves).toHaveLength(0)
})

it('审核查询条件改变后撤下原拒绝意见结论，保留回执并按原键重读', async () => {
  const {wrapper, runtime} = await open(ReviewPage, REVIEW)
  await click('审核')
  await typeInput('可选，拒绝时将写入审批意见', '待补材料')
  await click('不通过')
  const result = () => wrapper.get('.app-auth-submission-result').text()
  expect(result()).toContain('当前拒绝意见与本次提交一致')
  const view = runtime().resolveView(`${REVIEW}@enterprise_app_auth@byDecisionId`)!
  const before = decisionReads().length
  view.filterExpression = {field: 'id', operator: 'eq', value: 'R2'}
  await wrapper.vm.$nextTick()
  expect(result()).not.toContain('当前拒绝意见与本次提交一致')
  expect(result()).toContain('已收到「不通过」的保存回执')
  expect(decisionReads()).toHaveLength(before)
  view.filterExpression = undefined
  await click('重新核对关系')
  expect(result()).toContain('当前拒绝意见与本次提交一致')
  expect(decisionReads().at(-1)).toContain('"Name":"decisionRecordId","Value":"R1"')
  expect(http.saves).toHaveLength(1)
})
