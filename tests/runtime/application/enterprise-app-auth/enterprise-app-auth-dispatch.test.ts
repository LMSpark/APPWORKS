import {expect, it, vi} from 'vitest'
import {open, http, ReviewPage, MyPage} from './enterprise-app-auth-pages.fixture'
import {MY, REVIEW, click, typeInput} from './enterprise-app-auth.fixture'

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
