import {expect, it, vi} from 'vitest'
import {isDataRow} from '@spark-appworks/spark-data'
import {open, http, ApplyPage, MyPage, ReviewPage, bindRequestScope, login} from './enterprise-app-auth-pages.fixture'
import {api, APPLY, click, formalModels, MY, typeInput, REVIEW} from './enterprise-app-auth.fixture'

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
    [expect.objectContaining({id: 'R1', auth_status: 'APPROVED'})],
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

/** 每次装配仍走真实 DataView。只调整本例外部模型与原始行，不替换主键解析。 */
function useIntegerRelation() {
  const pending = http.records['enterprise_app_auth']?.find(row => row['id'] === 'R1')
  if (!pending) throw Error('缺少待审申请')
  http.records['enterprise_app_auth'] = [{...pending, id: 0}]
  api.service.readModelBatch.mockImplementation(({dataSpaceId, metaNames}: {dataSpaceId: string; metaNames: string[]}) =>
    Promise.resolve(formalModels(dataSpaceId).filter(model => metaNames.includes(model.metaName)).map(model =>
      model.metaName !== 'enterprise_app_auth' ? model : {...model,
        fields: model.fields.map(field => field.name === 'id' ? {...field, type: 'int'} : field),
      })))
  bindRequestScope()
}

/** 查询仍按原始数字过滤。仅将本次返回的原行改成同值文本，区分缺行与读错行。 */
function replaceNextRelationKey() {
  let replaced = false
  http.interceptors.response.use({onResponse(response) {
    const result = isDataRow(response.data) ? response.data['Result'] : undefined
    const data = isDataRow(result) ? result['data'] : undefined
    const items = isDataRow(data) ? data['Items'] : undefined
    const row: unknown = Array.isArray(items) && items.length === 1 ? items[0] : undefined
    if (!replaced && isDataRow(row) && row['id'] === 0 && row['app_id'] === 'APP-M') {
      row['id'] = '0'
      replaced = true
    }
    return response
  }})
  return () => replaced
}

const recordReads = () => http.reads.filter(read => read.table === 'enterprise_app_auth'
  && JSON.stringify(read.data).includes('"Name":"recordId"'))

it('数字零贯穿审核、决定复核和申请人独立重开，拒绝同值文本替代', async () => {
  useIntegerRelation()
  const reviewer = await open(ReviewPage, REVIEW)
  const list = reviewer.runtime().resolveView(`${REVIEW}@enterprise_app_auth@default`)
  const original = list?.rows[0]
  if (!list || !original) throw Error('缺少审核原行')
  expect(original['id']).toBe(0)
  expect(list.getPkKey(original)).toBe(0)
  await click('审核')
  await typeInput('可选，拒绝时将写入审批意见', '本次缺少凭据')
  await click('不通过')
  expect(http.saves.map(save => save.changed)).toEqual([
    [expect.objectContaining({id: 0, auth_status: 'REJECTED', review_comment: '本次缺少凭据'})],
  ])
  expect(decisionReads().at(-1)).toContain('"Name":"decisionRecordId","Value":0')
  expect(reviewer.wrapper.get('.app-auth-submission-result').text()).toContain('当前拒绝意见与本次提交一致')
  expect(recordReads().length).toBeGreaterThanOrEqual(2)
  reviewer.wrapper.unmount()
  login(false)
  const applicant = await open(MyPage, MY)
  expect(applicant.rows(`${MY}@enterprise_app_auth@default`)).toEqual([0])
  const replaced = replaceNextRelationKey()
  await click('查看当前结果')
  const text = () => document.querySelector('[role="dialog"]')?.textContent ?? ''
  expect(replaced()).toBe(true)
  expect(text()).toContain('未能按原申请关系键确认唯一详情')
  expect(text()).not.toContain('本次缺少凭据')
  expect(text()).not.toContain('已拒绝')
  await click('关闭')
  await click('查看当前结果')
  expect(text()).toContain('已拒绝')
  expect(text()).toContain('本次缺少凭据')
  for (const read of recordReads()) {
    expect(JSON.stringify(read.data)).toContain('"Name":"recordId","Value":0')
    expect(read.data).toMatchObject({Table: [{Filter: {Filters: expect.arrayContaining([
      expect.objectContaining({Field: 'id', Operator: 'equal', ValueFun: {Type: 'GetConstValue', Value: 0}}),
    ])}}]})
  }
  expect(http.saves).toHaveLength(1)
})

it('文本模型收到数字关系键时拒绝审核，不借转换后的主键查询', async () => {
  const row = http.records['enterprise_app_auth']?.find(item => item['id'] === 'R1')
  if (!row) throw Error('缺少原申请')
  http.records['enterprise_app_auth'] = [{...row, id: 0}]
  await open(ReviewPage, REVIEW)
  await click('审核')
  expect(recordReads()).toHaveLength(0)
  expect(http.saves).toHaveLength(0)
})

it.each([false, true])('申请说明在首次派发前变化，保留最新草稿且需再次确认，内嵌 %s', async embedded => {
  const page = await open(embedded ? MyPage : ApplyPage, MY)
  if (embedded) await click('申请应用授权')
  await click('申请')
  if (!embedded) await typeInput('请填写申请说明（可选）', '本次确认的说明')
  const view = [...page.observed].map(runtime => runtime.resolveView(`${APPLY}@enterprise_app_auth@default`))
    .find(candidate => candidate?.rows.length === 1)
  const dataSet = view?.dataSet, row = view?.rows[0]
  if (!dataSet || !view || !row) throw Error('缺少首次申请表单')
  const id = view.getPkKey(row)
  if (id === undefined) throw Error('缺少申请草稿键')
  const save = dataSet.saveRecord.bind(dataSet)
  const change = vi.spyOn(dataSet, 'saveRecord').mockImplementationOnce(async (...args) => {
    view.updateEditingValue(args[1], 'review_comment', '后来修改的说明')
    return save(...args)
  })
  const request = vi.spyOn(http, 'request')
  const writes = () => request.mock.calls.filter(([entry]) => entry.url === '/api/DataOperation/BatchTableOperateRequestByCRUD')
  await click('提交申请')
  expect(change).toHaveBeenCalledOnce()
  expect(writes()).toHaveLength(0)
  expect(http.saves).toHaveLength(0)
  expect(view.hasUnconfirmedSave).toBe(false)
  expect(view.dirtyTracking.isPendingCreate(id)).toBe(true)
  expect(view.getEditingRow(id)?.['review_comment']).toBe('后来修改的说明')
  expect(document.body.textContent).toContain('申请内容已变化')
  expect(document.body.textContent).not.toContain('已收到保存回执')
  await click('提交申请')
  expect(writes()).toHaveLength(1)
  expect(http.saves.map(item => item.added)).toEqual([[expect.objectContaining({review_comment: '后来修改的说明'})]])
})

it('审核回读拒绝整数模型返回同值文本，不能进入提交', async () => {
  useIntegerRelation()
  await open(ReviewPage, REVIEW)
  const replaced = replaceNextRelationKey()
  await click('审核')
  expect(replaced()).toBe(true)
  expect(document.body.textContent).toContain('未读取到当前待审范围内唯一可读的原申请记录')
  expect(http.saves).toHaveLength(0)
})

it.each(['派发前', '返回时', '设置当前行时'])('决定重查%s换绑，撤下旧结论并仅补读原关系', async phase => {
  const {wrapper, runtime} = await open(ReviewPage, REVIEW)
  await click('审核')
  await typeInput('可选，拒绝时将写入审批意见', '本次拒绝说明')
  await click('不通过')
  const result = () => wrapper.get('.app-auth-submission-result').text()
  expect(result()).toContain('当前拒绝意见与本次提交一致')
  const page = runtime(), key = `${REVIEW}@enterprise_app_auth@byDecisionId` as const
  const resolve = page.resolveView.bind(page)
  const view = resolve(key), other = resolve(`${REVIEW}@enterprise_app_auth@default`)
  if (!view || !other) throw Error('缺少决定查询或审核列表')
  const before = decisionReads().length
  let changed = phase === '派发前'
  const binding = vi.spyOn(page, 'resolveView').mockImplementation(name => changed && name === key ? other : resolve(name))
  if (phase === '返回时') http.beforeDefinitionRead = async table => {
    if (table === 'enterprise_app_auth') changed = true
  }
  if (phase === '设置当前行时') {
    const select = view.setCurrentRow.bind(view)
    vi.spyOn(view, 'setCurrentRow').mockImplementationOnce((...args) => {
      const result = select(...args)
      changed = true
      return result
    })
  }
  try {
    await click('重新核对关系')
    expect(changed).toBe(true)
    expect(decisionReads()).toHaveLength(before + (phase === '派发前' ? 0 : 1))
    expect(result()).toContain('已收到「不通过」的保存回执')
    expect(result()).toContain('原申请结果视图已失效，请重新核对关系')
    expect(result()).not.toContain('当前拒绝意见与本次提交一致')
    expect(http.saves).toHaveLength(1)
  } finally {
    binding.mockRestore()
    delete http.beforeDefinitionRead
  }
  const failedReads = decisionReads().length
  await click('重新核对关系')
  expect(decisionReads()).toHaveLength(failedReads + 1)
  expect(result()).toContain('当前拒绝意见与本次提交一致')
  expect(http.saves).toHaveLength(1)
})

it.each([true, false].flatMap(embedded => (['下架', '本企业发布', '撤销键读权', '重复原键', '目录拒读', '另改意见', '仅另一下架', '仍可申请'] as const)
  .map(change => ({embedded, change}))))('首申确认时按原键独立复查可申请范围，内嵌 $embedded、$change', async ({embedded, change}) => {
  const page = await open(embedded ? MyPage : ApplyPage, MY)
  if (embedded) await click('申请应用授权')
  await click('申请')
  const view = [...page.observed].map(runtime => runtime.resolveView(`${APPLY}@enterprise_app_auth@default`)).find(form => form?.rows.length === 1)
  const row = view?.rows[0], apps = http.records['Base_AppSystemList']
  const target = apps?.find(app => app['rowid'] === 'APP-X')
  if (!view || !row || !apps || !target) throw Error('缺少原申请或发布记录')
  const id = view.getPkKey(row)
  if (id === undefined) throw Error('缺少原申请键')
  if (change === '下架') target['app_status'] = 'DRAFT'
  if (change === '本企业发布') target['publisher_ent'] = 'ME'
  if (change === '撤销键读权') http.hiddenFieldsById['Base_AppSystemList'] = {'APP-X': ['rowid']}
  if (change === '重复原键') apps.push({...target})
  if (change === '仅另一下架') {
    const other = apps.find(app => app['rowid'] === 'APP-Y')
    if (!other) throw Error('缺少对照应用')
    other['app_status'] = 'DRAFT'
  }
  if (change === '目录拒读' || change === '另改意见') http.beforeDefinitionRead = async model => {
    if (model !== 'Base_AppSystemList') return
    if (change === '目录拒读') throw Error('拒读')
    view.updateEditingValue(id, 'review_comment', '复核期间的新说明')
  }
  try {await click('提交申请')} finally {delete http.beforeDefinitionRead}
  if (change === '仍可申请' || change === '仅另一下架') {
    expect(http.saves).toHaveLength(1)
    expect(http.saves[0]?.added).toEqual([expect.objectContaining({app_id: 'APP-X'})])
  } else {
    expect(http.saves).toHaveLength(0)
    expect(view.dirtyTracking.isPendingCreate(id)).toBe(true)
    if (change === '另改意见') expect(view.getEditingRow(id)?.['review_comment']).toBe('复核期间的新说明')
  }
})

it.each(['改次', '拒读', '同次'] as const)('审核后同键同意见只在原申请时间可核对时比较 %s', async mode => {
  const {wrapper} = await open(ReviewPage, REVIEW)
  await click('审核')
  await typeInput('可选，拒绝时将写入审批意见', '资料不齐')
  await click('不通过')
  const result = () => wrapper.get('.app-auth-submission-result').text()
  expect(result()).toContain('当前拒绝意见与本次提交一致')
  const row = http.records['enterprise_app_auth']?.find(item => item['id'] === 'R1')
  if (!row) throw Error('缺少原审核关系')
  const original = row['requested_at']
  if (mode === '改次') row['requested_at'] = '2026-11-01 10:00:00.9'
  if (mode === '拒读') http.hiddenFieldsById['enterprise_app_auth'] = {R1: ['requested_at']}
  await click('重新核对关系')
  expect(result()).toContain('已收到「不通过」的保存回执')
  if (mode === '同次') expect(result()).toContain('当前拒绝意见与本次提交一致')
  else {
    expect.soft(result()).not.toContain('当前拒绝意见与本次提交一致')
    expect.soft(result()).toContain('未能核对本次拒绝意见')
    expect(result()).not.toContain('2026-11-01')
  }
  expect.soft(decisionReads().at(-1)).toContain('"Name":"requested_at"')
  delete http.hiddenFieldsById['enterprise_app_auth']
  row['requested_at'] = original
  await click('重新核对关系')
  expect(result()).toContain('当前拒绝意见与本次提交一致')
  expect(http.saves).toHaveLength(1)
})
