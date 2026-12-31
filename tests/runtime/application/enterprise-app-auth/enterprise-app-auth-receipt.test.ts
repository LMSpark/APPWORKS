import {expect, it, vi} from 'vitest'
import {open, http, MyPage, ApplyPage, ReviewPage} from './enterprise-app-auth-pages.fixture'
import {APPLY, MY, REVIEW, buttons, click, session, settle} from './enterprise-app-auth.fixture'
import type {DataSet, DataSetSaveJournalView} from '@spark-appworks/spark-data'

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
      const settled = projectVerification(dataSet, journal.views.map(item => ({...item, state: 'not-applied'})), operation.journalReleased)
      return {
        journal: settled,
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
    const settled = projectVerification(ds, applied, mode === 'replaced' ? 'replaced' : false)
    return {
      journal: {...settled, batchId: mode === 'batch' ? 'other' : journal.batchId,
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

it.each(['foreign', 'duplicate', 'invalid', 'empty', 'missing', 'original'])('申请原次查证只接受对应的新增键映射 %s', async mode => {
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
  vi.spyOn(ds, 'verifySaveJournalAndRead').mockImplementationOnce(async () => ({
    journal: projectVerification(ds, journal.views.map(item => ({...item, state: 'applied', confirmedCount: 1}))),
    settlement: 'confirmed', draftCleanup: 'untouched', journalReleased: false, readbacks: [],
    confirmedViewResults: [{tableName: view.tableName, viewId: view.viewId, createdCount: 1, savedCount: 0,
      deletedCount: 0, failedCount: 0, failedIds: [], failedErrors: {}, appliedEditingRows: 0, failedEditingRows: 0,
      ...(mode === 'missing' ? {} : {createdIdentities: mode === 'empty' ? [] : mode === 'duplicate' ? [identity, identity] : [identity]})}],
  }))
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

const ambiguousReceipts = ['状态码互相矛盾', '多出删除结果', '同一动作有两份结果', '分项明确失败'] as const
const receiptCases = operations.flatMap(operation => ambiguousReceipts.map(problem => ({...operation, problem})))
it.each(receiptCases)('同笔 $submit $problem 时只核验原提交', async operation => {
  const {runtime, wrapper} = await open(operation.page, operation.scope)
  if (operation.start) await click(operation.start)
  let injected = false
  http.interceptors.response.use({onResponse(response) {
    if (!injected && http.saves.length === 1 && response.data && typeof response.data === 'object') {
      if (operation.problem === '状态码互相矛盾') Object.assign(response.data, {Code: 200, code: 403})
      else {
        if (!('Result' in response.data) || !response.data.Result || typeof response.data.Result !== 'object') {
          throw Error('缺授权保存回执')
        }
        const other = [{enterprise_app_auth: [{id: 'OTHER'}]}]
        const action = operation.scenario === APPLY ? 'maplistadd' : 'maplistedit'
        if (operation.problem === '分项明确失败') {
          Object.assign(response.data, {Result: {data: {result: {...response.data.Result, Success: false}}}})
        } else {
          Object.assign(response.data.Result, operation.problem === '多出删除结果'
            ? {maplistdelete: other} : {data: {[action]: other}})
        }
      }
      injected = true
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

const conflicts = ['before-owner', 'before-state', 'live-row', 'live-state', 'result-owner', 'phase-row', 'released', 'edited', 'missing-detail', 'empty-detail', 'tenant-switch'] as const
it.each(operations.flatMap(operation => conflicts.map(conflict => ({...operation, conflict}))))(
  '同批次 $submit 核验不接纳 $conflict', async operation => {
    const {runtime, wrapper} = await open(operation.page, operation.scope)
    if (operation.start) await click(operation.start)
    http.failAfterWrite = true
    await click(operation.submit)
    http.failAfterWrite = false
    const view = runtime().resolveView(`${operation.scenario}@enterprise_app_auth@${operation.viewId}`)
    const ds = view?.dataSet
    if (!view || !ds || !view.hasUnconfirmedSave) throw Error('缺原提交')
    const journal = ds.saveJournal
    const original = journal.views[0]!
    const key = original.ids[0]!
    const reads = http.reads.length
    const mode = operation.conflict
    const live = vi.spyOn(ds, 'saveJournal', 'get')
    const projection = (item: DataSetSaveJournalView) => ({
      ...journal, views: [item], phases: journal.phases.map(phase => ({...phase, views: [item]})),
    })
    if (mode === 'before-owner') live.mockReturnValue(projection({...original, owner: 'file'}))
    if (mode === 'before-state') live.mockReturnValue(projection({...original, state: 'pending'}))
    const verify = vi.spyOn(ds, 'verifySaveJournalAndRead').mockImplementationOnce(async () => {
      await Promise.resolve()
      const applied = {...original, state: 'applied' as const, confirmedCount: 1, completed: true}
      if (mode === 'tenant-switch') session.enterprise.id = session.identity.enterpriseId = 'ANOTHER-ENTERPRISE'
      const settled = projection(applied)
      if (mode === 'live-row') live.mockReturnValue(projection({...applied, ids: ['OTHER']}))
      else if (mode !== 'live-state') live.mockReturnValue(settled)
      const creating = operation.scenario === APPLY
      return {
        journal: {...settled, views: mode === 'result-owner' ? [{...applied, owner: 'command'}] : [applied],
          phases: mode === 'phase-row' ? journal.phases.map(phase => ({...phase, views: [{...applied, ids: ['OTHER']}]})) : settled.phases},
        settlement: 'confirmed', draftCleanup: 'untouched', journalReleased: mode === 'released', readbacks: [],
        ...(mode === 'missing-detail' ? {} : {confirmedViewResults: mode === 'empty-detail' ? [] : [{
          tableName: view.tableName, viewId: view.viewId, createdCount: creating ? 1 : 0,
          savedCount: creating ? 0 : 1, deletedCount: 0, failedCount: 0, failedIds: [], failedErrors: {},
          appliedEditingRows: mode === 'edited' ? 1 : 0, failedEditingRows: 0,
          createdIdentities: creating ? [{submittedId: key, savedId: 'A1'}] : []}] }),
      }
    })
    const button = buttons(operation.verify)[0]!
    button.click()
    if (mode === 'tenant-switch') button.click()
    await settle()
    expect(verify).toHaveBeenCalledTimes(mode.startsWith('before-') ? 0 : 1)
    expect(http.saves).toHaveLength(1)
    expect(wrapper.find('.app-auth-submission-result').exists()).toBe(false)
    expect(http.reads).toHaveLength(reads)
    if (mode !== 'tenant-switch') {
      expect(document.body.textContent).toContain('原授权提交范围已变化')
      expect(buttons(operation.verify)).toHaveLength(1)
    }
  })

/** 同步核验返回值和 DataSet 当前投影，明确释放时清空批次及阶段。 */
function projectVerification(
  ds: DataSet,
  views: readonly DataSetSaveJournalView[],
  disposition: boolean | 'replaced' = false,
) {
  const journal = ds.saveJournal
  const result = {...journal, views, phases: journal.phases.map(phase => ({...phase, views}))}
  const current = disposition === 'replaced' ? {...result, batchId: 'later'}
    : disposition ? {...result, batchId: null, views: [], phases: []} : result
  vi.spyOn(ds, 'saveJournal', 'get').mockReturnValue(current)
  return result
}

it.each([operations[1], operations[2], {...operations[2], submit: '通过'}])(
  '已收到 $submit 回执时列表读取标记与失败结论冲突仍暂停操作', async operation => {
    const {runtime, wrapper} = await open(operation.page, operation.scope)
    if (operation.start) await click(operation.start)
    const list = runtime().resolveView(`${operation.scope}@enterprise_app_auth@default`)
    if (!list) throw Error('缺少办理列表')
    vi.spyOn(list, 'requestRefresh').mockResolvedValueOnce({success: false, refreshStatus: 'read', message: '读取失败'})
    await click(operation.submit)
    expect(wrapper.find('.app-auth-submission-result').exists()).toBe(true)
    expect(document.body.textContent).toContain('保存已确认，列表刷新失败')
    const label = operation.scope === REVIEW ? '审核' : '重新申请'
    expect(buttons(label).filter(button => !button.disabled)).toHaveLength(0)
    expect(await list.requestRefresh({defer: false})).toMatchObject({success: true, refreshStatus: 'read'})
    await settle()
    expect(document.body.textContent).not.toContain('列表刷新失败')
    expect(http.saves).toHaveLength(1)
  })

it.each(['conflict', 'throw', 'deferred', 'stale'].flatMap(mode => [false, true].map(embedded => ({mode, embedded}))))(
  '确认申请后原表单 $mode 不开放旧新增，内嵌=$embedded', async ({mode, embedded}) => {
    const {runtime, observed, wrapper} = await open(embedded ? MyPage : ApplyPage, MY)
    if (embedded) await click('申请应用授权')
    const child = embedded ? [...observed].find(page => page !== runtime()) : runtime()
    const form = child?.resolveView(`${APPLY}@enterprise_app_auth@default`)
    if (!form) throw Error('缺少申请表单')
    await click('申请')
    const refresh = vi.spyOn(form, 'requestRefresh')
    if (mode === 'throw') refresh.mockRejectedValueOnce(Error('刷新中断'))
    else if (mode === 'stale') refresh.mockImplementationOnce(async () => {
      vi.spyOn(form, 'captureReadResult').mockReturnValueOnce(() => {throw Error('结果失效')})
      return {success: true, refreshStatus: 'read'}
    })
    else refresh.mockResolvedValueOnce({success: mode === 'deferred', refreshStatus: mode === 'deferred' ? 'deferred' : 'read'})
    await click('提交申请')
    expect(http.saves).toHaveLength(1)
    expect(form.hasUnconfirmedSave).toBe(false)
    expect(wrapper.find('.app-auth-submission-result').exists()).toBe(true)
    expect(refresh).toHaveBeenCalledExactlyOnceWith({defer: false})
    if (embedded) {
      await click('申请应用授权')
      expect(refresh).toHaveBeenCalledTimes(2)
      expect(buttons('申请').some(button => !button.disabled)).toBe(true)
    } else {
      expect(document.body.textContent).toContain('申请已提交，申请表单刷新失败')
      expect(buttons('申请').filter(button => !button.disabled)).toHaveLength(0)
    }
    expect(http.saves).toHaveLength(1)
  })
