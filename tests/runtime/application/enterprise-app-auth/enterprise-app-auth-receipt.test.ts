import {expect, it, vi} from 'vitest'
import {open, http, MyPage, ApplyPage, ReviewPage} from './enterprise-app-auth-pages.fixture'
import {APPLY, MY, REVIEW, buttons, click, settle} from './enterprise-app-auth.fixture'

const operations = [
  {page: ApplyPage, scope: MY, scenario: APPLY, viewId: 'default', start: '申请', submit: '提交申请', verify: '核验原申请'},
  {page: MyPage, scope: MY, scenario: MY, viewId: 'default', start: '', submit: '取消申请', verify: '核验原申请'},
  {page: ReviewPage, scope: REVIEW, scenario: REVIEW, viewId: 'audit', start: '审核', submit: '不通过', verify: '核验原审核'},
] as const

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

const outcomes = [
  {draftCleanup: 'retained', journalReleased: true, message: '已保留后续修改，请先核对草稿'},
  {draftCleanup: 'retained', journalReleased: false, message: '已保留后续修改，原批次尚未释放'},
  {draftCleanup: 'untouched', journalReleased: false, message: '草稿尚未清理，原批次尚未释放'},
  {draftCleanup: 'discarded', journalReleased: false, message: '未生效，可重新'},
] as const

const cases = operations.flatMap(operation => outcomes.map(result => ({...operation, ...result, failRefresh: false})))
it.each([...cases, {...operations[1], ...outcomes[3], failRefresh: true, message: '原操作未生效，列表刷新失败'}])(
  'handles $submit with $draftCleanup and released=$journalReleased failure=$failRefresh', async operation => {
    const {runtime, wrapper} = await open(operation.page, operation.scope)
    if (operation.start) await click(operation.start)
    http.failAfterWrite = true
    await click(operation.submit)
    http.failAfterWrite = false
    const view = runtime().resolveView(`${operation.scenario}@enterprise_app_auth@${operation.viewId}`)
    const dataSet = view?.dataSet
    if (!view || !dataSet || !view.hasUnconfirmedSave) throw Error('原提交未保留待核回执')
    const journal = dataSet.saveJournal
    vi.spyOn(dataSet, 'verifySaveJournalAndRead').mockResolvedValueOnce({
      journal: {...journal, views: journal.views.map(item => ({...item, state: 'not-applied' as const}))},
      settlement: 'not-applied', draftCleanup: operation.draftCleanup, journalReleased: operation.journalReleased, readbacks: [],
    })
    const refresh = vi.spyOn(view, 'requestRefresh')
    if (operation.failRefresh) refresh.mockRejectedValueOnce(Error('网络异常'))
    else refresh.mockResolvedValueOnce({success: true, refreshStatus: 'read'})
    await click(operation.verify)
    expect(document.body.textContent).toContain(operation.message)
    if (operation.draftCleanup !== 'discarded') expect(refresh).not.toHaveBeenCalled()
    expect(http.saves).toHaveLength(1)
    expect(wrapper.find('.app-auth-submission-result').exists()).toBe(false)
  })

it.each([operations[1], operations[2], {...operations[2], submit: '通过'}])('keeps confirmed $submit distinct from failed list reload', async operation => {
  const {runtime} = await open(operation.page, operation.scope)
  if (operation.start) await click(operation.start)
  const list = runtime().resolveView(`${operation.scope}@enterprise_app_auth@default`)
  if (!list) throw Error('缺少申请列表')
  const refresh = vi.spyOn(list, 'requestRefresh').mockResolvedValueOnce({
    success: false, refreshStatus: 'failed', message: '网络异常',
  })
  await click(operation.submit)
  expect(http.saves).toHaveLength(1)
  expect(document.body.textContent).toContain('保存已确认，列表刷新失败')
  expect(document.body.textContent).not.toContain('已生效，列表刷新失败')
  if (operation.submit === '通过') {
    expect(document.body.textContent).toContain('已收到「通过」的保存回执')
    expect(document.body.textContent).toContain('初始化中')
  }
  expect(refresh).toHaveBeenCalledWith({defer: false})
  const label = operation.scope === REVIEW ? '审核' : '重新申请'
  expect(buttons(label).filter(button => !button.disabled)).toHaveLength(0)
  expect((await list.requestRefresh({defer: false})).refreshStatus).toBe('read')
  await settle()
  expect(document.body.textContent).not.toContain('列表刷新失败')
  if (operation.scope === MY) expect(buttons(label).some(button => !button.disabled)).toBe(true)
  expect(http.saves).toHaveLength(1)
})
