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
    vi.spyOn(dataSet, 'verifySaveJournalAndRead').mockImplementationOnce(async () => {
      if (operation.journalReleased) vi.spyOn(dataSet, 'saveJournal', 'get').mockReturnValue({...journal, batchId: null, views: []})
      return {
        journal: {...journal, views: journal.views.map(item => ({...item, state: 'not-applied' as const}))},
        settlement: 'not-applied', draftCleanup: operation.draftCleanup, journalReleased: operation.journalReleased, readbacks: [],
      }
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

it.each(['batch', 'duplicate', 'settlement', 'replaced', 'no-count', 'other-view', 'wrong-action',
  'failed-id', 'failed-error', 'extra-create', 'conflicting-receipt', 'original'])('原审核核验返回时重新核对批次及唯一分项 %s', async mode => {
  const {runtime, wrapper} = await open(ReviewPage, REVIEW)
  await click('审核')
  http.failAfterWrite = true
  await click('不通过')
  http.failAfterWrite = false
  const view = runtime().resolveView(`${REVIEW}@enterprise_app_auth@audit`)
  const ds = view?.dataSet
  if (!view || !ds || !view.hasUnconfirmedSave) throw Error('原审核未保留待核批次')
  const journal = ds.saveJournal
  const applied = journal.views.map(item => ({...item, state: mode === 'conflicting-receipt' ? 'not-applied' as const : 'applied' as const,
    confirmedCount: mode === 'no-count' || mode === 'conflicting-receipt' ? 0 : 1}))
  const reads = http.reads.length
  const verify = vi.spyOn(ds, 'verifySaveJournalAndRead').mockImplementationOnce(async () => {
    await Promise.resolve()
    if (mode === 'replaced') vi.spyOn(ds, 'saveJournal', 'get').mockReturnValue({...journal, batchId: 'later'})
    return {
      journal: {...journal, batchId: mode === 'batch' ? 'other' : journal.batchId,
        views: mode === 'duplicate' ? [...applied, ...applied] : applied},
      settlement: mode === 'settlement' ? 'unknown' : mode === 'conflicting-receipt' ? 'not-applied' : 'confirmed',
      confirmedViewResults: [{tableName: view.tableName, viewId: mode === 'other-view' ? 'other' : view.viewId,
        createdCount: mode === 'wrong-action' ? 1 : 0, savedCount: mode === 'wrong-action' ? 0 : 1,
        deletedCount: 0, failedCount: 0, failedIds: mode === 'failed-id' ? ['R1'] : [],
        failedErrors: mode === 'failed-error' ? {R1: '拒绝'} : {},
        createdIdentities: mode === 'extra-create' ? [{submittedId: 'R1', savedId: 'R2'}] : [], appliedEditingRows: 0, failedEditingRows: 0}],
      draftCleanup: mode === 'conflicting-receipt' ? 'discarded' : 'untouched', journalReleased: false, readbacks: [],
    }
  })
  await click('核验原审核')
  expect(verify).toHaveBeenCalledOnce()
  expect(http.saves).toHaveLength(1)
  if (mode === 'original') {
    expect(wrapper.get('.app-auth-submission-result').text()).toContain('已收到「不通过」的保存回执')
  } else {
    expect(wrapper.find('.app-auth-submission-result').exists()).toBe(false)
    expect(document.body.textContent).toContain('原授权提交范围已变化')
    expect(http.reads).toHaveLength(reads)
  }
})

it.each(['foreign', 'duplicate', 'invalid', 'missing', 'original'])('申请原次查证只接受对应的新增键映射 %s', async mode => {
  const {runtime, wrapper} = await open(ApplyPage, MY)
  await click('申请')
  http.failAfterWrite = true
  await click('提交申请')
  http.failAfterWrite = false
  const view = runtime().resolveView(`${APPLY}@enterprise_app_auth@default`)
  const ds = view?.dataSet
  if (!view || !ds || !view.hasUnconfirmedSave) throw Error('原申请未保留待核批次')
  const journal = ds.saveJournal
  const id = journal.views[0]?.ids[0]
  if (id === undefined) throw Error('缺少原提交键')
  const identity = {submittedId: mode === 'foreign' ? 'another-request' : id, savedId: mode === 'invalid' ? ' A1 ' : 'A1'}
  const reads = http.reads.length
  vi.spyOn(ds, 'verifySaveJournalAndRead').mockResolvedValueOnce({
    journal: {...journal, views: journal.views.map(item => ({...item, state: 'applied', confirmedCount: 1}))},
    settlement: 'confirmed', draftCleanup: 'untouched', journalReleased: false, readbacks: [],
    confirmedViewResults: [{tableName: view.tableName, viewId: view.viewId, createdCount: 1, savedCount: 0,
      deletedCount: 0, failedCount: 0, failedIds: [], failedErrors: {}, appliedEditingRows: 0, failedEditingRows: 0,
      ...(mode === 'missing' ? {} : {createdIdentities: mode === 'duplicate' ? [identity, identity] : [identity]})}],
  })
  await click('核验原申请')
  expect(http.saves).toHaveLength(1)
  if (mode === 'original' || mode === 'missing') {
    const card = wrapper.get('.app-auth-submission-result').text()
    expect(card).toContain(mode === 'missing' ? '未取得可核对的关系键' : '已收到保存回执')
    const probes = http.reads.slice(reads).filter(read => read.table === 'enterprise_app_auth'
      && JSON.stringify(read.data).includes('"Name":"recordId","Value":"A1"'))
    expect(probes).toHaveLength(mode === 'original' ? 1 : 0)
  } else {
    expect(wrapper.find('.app-auth-submission-result').exists()).toBe(false)
    expect(document.body.textContent).toContain('原授权提交范围已变化')
    expect(buttons('核验原申请')).toHaveLength(1)
    expect(http.reads).toHaveLength(reads)
  }
})

it.each(operations)('同笔 $submit 状态码互相矛盾时只核验原提交', async operation => {
  const {runtime, wrapper} = await open(operation.page, operation.scope)
  if (operation.start) await click(operation.start)
  let injected = false
  http.interceptors.response.use({onResponse(response) {
    if (!injected && http.saves.length === 1 && response.data && typeof response.data === 'object') {
      injected = true
      Object.assign(response.data, {Code: 200, code: 403})
    }
    return response
  }})
  await click(operation.submit)
  expect(injected).toBe(true)
  const view = runtime().resolveView(`${operation.scenario}@enterprise_app_auth@${operation.viewId}`)
  expect(view?.hasUnconfirmedSave).toBe(true)
  const batch = view?.dataSet?.saveJournal.batchId
  expect(batch).toBeTruthy()
  expect(wrapper.find('.app-auth-submission-result').exists()).toBe(false)
  await click(operation.verify)
  expect(view?.dataSet?.saveJournal.batchId).toBe(batch)
  expect(view?.hasUnconfirmedSave).toBe(true)
  expect(http.saves).toHaveLength(1)
  expect(wrapper.find('.app-auth-submission-result').exists()).toBe(false)
})
