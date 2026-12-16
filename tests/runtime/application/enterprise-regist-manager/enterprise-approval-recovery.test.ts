import {expect, it, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import {api, scenarioId, mountEnterpriseWorkspace, clickDialogAction} from './enterprise-regist-manager-page.fixture'

it('keeps the selected enterprise audit open when SPARK Data returns a failed save result', async () => {
  const {row, runtime} = await mountEnterpriseWorkspace()
  const dataSet = runtime.resolveView(`${scenarioId}@EnterpriseInitializationRequest@default`)?.dataSet
  if (!dataSet) throw Error('缺少原初始化数据空间')
  const audit = row.findAll('button').find(button => button.text() === '审核')
  if (!audit) throw Error('缺少当前记录审核操作')
  const save = vi.spyOn(dataSet, 'saveChanges').mockResolvedValueOnce({success: false, message: '隔离回执拒绝'})
  await audit.trigger('click')
  await clickDialogAction('通过')
  await clickDialogAction('确定')
  expect(save, [...document.body.querySelectorAll('[role="alert"]')].map(alert => alert.textContent).join(' / ')).toHaveBeenCalledTimes(1)
  expect(document.body.textContent).toContain('企业审核 - 乙企业')
  expect(document.body.textContent).toContain('隔离回执拒绝')
  expect(document.body.textContent).not.toContain('企业初始化已完成')
  expect(api.state.http.saves).toEqual([])
})

it.each(['batch','command','extra','result','count','partial','incomplete'] as const)('keeps initialization verification on the original command and batch: %s', async mismatch => {
  const {row,runtime,backend} = await mountEnterpriseWorkspace()
  const command = runtime.resolveView(`${scenarioId}@EnterpriseInitializationRequest@default`)
  const ds = command?.dataSet
  const audit = row.findAll('button').find(button => button.text() === '审核')
  const target = backend.records['Base_Enterprise_Info']?.find(item => item['rowid'] === 'E-SECOND')
  if (!ds || !target || !audit) throw Error('Missing enterprise initialization')
  await audit.trigger('click')
  await clickDialogAction('通过')
  await clickDialogAction('确定')
  await vi.waitFor(() => expect(document.body.textContent).toContain('核验初始化结果'))
  const original = ds.saveJournal
  const item = original.views[0]!
  const verify = vi.spyOn(ds,'verifySaveJournalAndRead')
  target['CheckState'] = '1'
  if (['result','count','partial','incomplete'].includes(mismatch)) {
    verify.mockResolvedValueOnce({journal:{...original,batchId:mismatch === 'result' ? 'other' : original.batchId,
      completed:mismatch !== 'incomplete',views:[{...item,state:'applied',completed:true,confirmedCount:mismatch === 'count' ? 0 : 1}]},
      settlement:mismatch === 'partial' ? 'partial' : 'confirmed',draftCleanup:'untouched',journalReleased:false,readbacks:[]})
    await clickDialogAction('核验初始化结果')
  } else {
    const journal = vi.spyOn(ds,'saveJournal','get').mockReturnValue({...original,
      batchId:mismatch === 'batch' ? 'other' : original.batchId,
      views:mismatch === 'extra' ? [item,item] : [{...item,ids:mismatch === 'command' ? ['other'] : item.ids}]})
    try {await clickDialogAction('核验初始化结果')} finally {journal.mockRestore()}
    expect(verify).not.toHaveBeenCalled()
  }
  expect(document.body.textContent).not.toContain('企业开通仍待核验')
  expect(document.body.textContent).toContain('原初始化批次')
  expect(ds.saveJournal.completed).toBe(false)
  await clickDialogAction('核验初始化结果')
  await vi.waitFor(() => expect(document.body.textContent).toContain('企业开通仍待核验'))
  expect(ds.saveJournal.completed).toBe(true)
  expect(backend.initializationRequests).toEqual([{entShortName:'SECOND'}])
})

it.each(['received', 'lost'] as const)('keeps task acceptance and enterprise status distinct when the receipt is %s', async receipt => {
  const {row, runtime, backend} = await mountEnterpriseWorkspace()
  backend.loseInitializationReceipt = receipt === 'lost'
  const dataSet = runtime.resolveView(`${scenarioId}@EnterpriseInitializationRequest@default`)?.dataSet
  if (!dataSet) throw Error('缺少原初始化数据空间')
  const audit = row.findAll('button').find(button => button.text() === '审核')
  if (!audit) throw Error('缺少当前记录审核操作')
  const save = vi.spyOn(dataSet, 'saveChanges')
  await audit.trigger('click')
  await clickDialogAction('通过')
  const beforeApproval = backend.reads.length
  await clickDialogAction('确定')
  await vi.waitFor(() => expect(document.body.textContent).toContain('核验初始化结果'))
  expect(dataSet.saveJournal).toMatchObject({currentRecoverableAction: 'verify-original-receipt'})
  expect(backend.initializationRequests).toEqual([{entShortName: 'SECOND'}])
  const target = backend.records['Base_Enterprise_Info']?.find(item => item['rowid'] === 'E-SECOND')
  if (!target) throw Error('未找到夹具企业记录')
  target['CheckState'] = '1'
  await clickDialogAction('核验初始化结果')
  if (receipt === 'received') {
    await vi.waitFor(() => expect(document.body.textContent).toContain('企业开通仍待核验'))
    expect(dataSet.saveJournal).toMatchObject({completed: true, views: [{state: 'applied'}]})
  } else {
    await vi.waitFor(() => expect(document.body.textContent).toContain('原企业审核状态为已入驻，本次任务受理结果仍未知'))
    expect(document.body.textContent).toContain('核验初始化结果')
    expect(dataSet.saveJournal).toMatchObject({currentRecoverableAction: 'verify-original-receipt', views: [{state: 'unknown'}]})
  }
  expect(backend.reads.slice(beforeApproval).map(read => read.data)).toContainEqual(expect.objectContaining({
    Table: [expect.objectContaining({Name: 'Base_Enterprise_Info', Fields: expect.arrayContaining([
      expect.objectContaining({Name: 'ShortName'}), expect.objectContaining({Name: 'rowid'}), expect.objectContaining({Name: 'CheckState'}),
    ])})],
  }))
  expect(document.body.textContent).not.toContain('企业初始化已完成')
  expect(save).toHaveBeenCalledTimes(1)
  expect(backend.initializationRequests).toEqual([{entShortName: 'SECOND'}])
})

it.each(['通过','不通过'])('stops %s when the original enterprise key becomes ambiguous during confirmation',async action=>{
  const {row,runtime,backend}=await mountEnterpriseWorkspace()
  const list=runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const audit=row.findAll('button').find(button=>button.text()==='审核')
  if(!list||!audit)throw Error('Missing enterprise review')
  await audit.trigger('click')
  await clickDialogAction(action)
  const edit=vi.spyOn(list,'updateEditingValue')
  list.rows.push({rowid:'E-SECOND',ShortName:'OTHER',CheckState:'0'})
  await clickDialogAction('确定')
  expect(edit).not.toHaveBeenCalled()
  expect(backend.initializationRequests).toEqual([])
  expect(backend.saves).toEqual([])
  expect(document.body.textContent).toContain('企业记录身份不唯一')
})

it('requires a unique enterprise before opening the audit and permits a fresh selection after repair',async()=>{
  const {row,runtime,backend}=await mountEnterpriseWorkspace()
  const list=runtime.resolveView(`${scenarioId}@Base_Enterprise_Info@default`)
  const audit=row.findAll('button').find(button=>button.text()==='审核')
  if(!list||!audit)throw Error('Missing enterprise review')
  list.rows.push({rowid:'E-SECOND',ShortName:'OTHER',CheckState:'0'})
  await audit.trigger('click')
  expect(document.body.textContent).toContain('企业记录身份不唯一')
  expect(document.body.textContent).not.toContain('企业审核 - 乙企业')
  list.rows.pop()
  await audit.trigger('click')
  await vi.waitFor(()=>expect(document.body.textContent).toContain('企业审核 - 乙企业'))
  expect(backend.initializationRequests).toEqual([])
  expect(backend.saves).toEqual([])
})
