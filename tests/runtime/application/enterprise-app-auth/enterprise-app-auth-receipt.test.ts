import {expect, it, vi} from 'vitest'
import {open, http, MyPage, ApplyPage, ReviewPage} from './enterprise-app-auth-pages.fixture'
import {APPLY, MY, REVIEW, click} from './enterprise-app-auth.fixture'

const operations = [
  {page: ApplyPage, scope: MY, scenario: APPLY, viewId: 'default', start: '申请', submit: '提交申请', verify: '核验原申请'},
  {page: MyPage, scope: MY, scenario: MY, viewId: 'default', start: '', submit: '取消申请', verify: '核验原申请'},
  {page: ReviewPage, scope: REVIEW, scenario: REVIEW, viewId: 'audit', start: '审核', submit: '不通过', verify: '核验原审核'},
]

it.each(operations)('only verifies the captured $submit batch and record', async operation => {
  const {runtime, wrapper} = await open(operation.page, operation.scope)
  if (operation.start) await click(operation.start)
  http.failAfterWrite = true
  await click(operation.submit)
  http.failAfterWrite = false
  const view = runtime().resolveView(`${operation.scenario}@enterprise_app_auth@${operation.viewId}`)
  const dataSet = view?.dataSet
  if (!view || !dataSet || !view.hasUnconfirmedSave) throw Error('原提交未保留待核回执')
  const journal = dataSet.saveJournal
  expect(journal.batchId).toEqual(expect.any(String))
  const verify = vi.spyOn(dataSet, 'verifySaveJournalAndRead')
  const current = vi.spyOn(dataSet, 'saveJournal', 'get')
  try {
    current.mockReturnValue({...journal, batchId: 'different-batch'})
    await click(operation.verify)
    expect(verify).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('原授权提交范围已变化')
    current.mockReturnValue({...journal, views: journal.views.map(item => ({...item, ids: ['OTHER']}))})
    await click(operation.verify)
    expect(verify).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('原授权提交范围已变化')
  } finally {
    current.mockRestore()
  }
  await click(operation.verify)
  expect(verify).toHaveBeenCalledExactlyOnceWith({
    batchId: journal.batchId, receiptViews: [view], readbackViews: [], discardNotApplied: true, requireOriginalReceipt: true,
  })
  expect(http.saves).toHaveLength(1)
  expect(view.hasUnconfirmedSave).toBe(true)
  expect(wrapper.find('.app-auth-submission-result').exists()).toBe(false)
})
